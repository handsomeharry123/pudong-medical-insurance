import {useState} from 'react';
import {Button,DatePicker,Descriptions,Input,Modal,Select,Table,Tag,Tooltip} from 'antd';
import {ReloadOutlined,FileExcelOutlined} from '@ant-design/icons';
import {importCategories,Imported,counts,failedRows,fileKey} from './importData';
import './imports.css';

const colors={'成功':'green','部分成功':'orange','失败':'red','跳过':'default'};
function describeFiles(files:Imported[]){

 return files.map((file,index)=>({
  index,
  name:fileKey(file),status:file.status,rows:counts([file]),failed:failedRows(file),
  reason:file.reason,sheets:file.sheets.map(sheet=>({
   name:sheet.name,category:sheet.category,rows:sheet.validRows.length,
   failed:sheet.rows.length-sheet.validRows.length,
   errors:sheet.errors.map(e=>'第'+e.row+'行 '+e.column+'：'+e.reason)
  }))
 }));
}
type BatchInfo={id:string;operator:string;time:string;period:string[];sample:boolean};
function summarize(info:BatchInfo,items:ReturnType<typeof describeFiles>,accepted:boolean){
 const categories=Array.from(new Set(items.flatMap(f=>f.sheets.map(s=>s.category))));
 const status=!accepted?'失败':items.some(f=>f.status==='失败'||f.status==='部分成功')?'部分成功':'成功';

 const summary=!accepted?items.find(f=>f.reason)?.reason||'无可核对的疑点数据':[
  '成功 '+items.filter(f=>f.status==='成功').length,
  ...['部分成功','失败','跳过'].map(key=>{
   const count=items.filter(f=>f.status===key).length;
   return count?key+' '+count:'';
  }).filter(Boolean)
 ].join('，');
 return {...info,items,categories,status,summary,rows:accepted?items.reduce((sum,f)=>sum+f.rows,0):0};
}
export function makeBatch(files:Imported[],operator:string,time:string,period:string[],sample=false,accepted=true){
 return summarize({id:sample?'示例批次':time+'-'+Math.random().toString(36).slice(2,8),operator,time,period,sample},describeFiles(files),accepted);
}

export type ImportBatch=ReturnType<typeof makeBatch>;

// Old batches include the built-in rule workbook in their totals.
export function businessBatches(history:ImportBatch[]){
 return history.flatMap(batch=>{
  if(!batch.categories.includes('规则数据'))return [batch];
  const items=batch.items.flatMap(file=>{
   const sheets=file.sheets.filter(sheet=>sheet.category!=='规则数据');
   if(sheets.length===file.sheets.length)return [file];
   if(!sheets.length)return [];
   const rows=sheets.reduce((total,sheet)=>total+sheet.rows,0);
   const failed=sheets.reduce((total,sheet)=>total+sheet.failed,0);
   const status=!rows?'失败':failed||sheets.some(s=>!s.rows)?'部分成功':'成功';
   return [{...file,sheets,rows,failed,status,reason:sheets.flatMap(s=>s.errors).join('；')}];
  });
  if(!items.length)return [];
  const {id,operator,time,period,sample}=batch;
  return [summarize({id,operator,time,period,sample},items,batch.status!=='失败')];
 });
}

export default function ImportHistory({batches}:{batches:ImportBatch[]}){
 const [keyword,setKeyword]=useState('');
 const [category,setCategory]=useState<string>();
 const [status,setStatus]=useState<string>();
 const [dates,setDates]=useState<React.ComponentProps<typeof DatePicker.RangePicker>['value']>(null);
 const [detail,setDetail]=useState<ImportBatch>();
 const [page,setPage]=useState(1);
 const filtered=batches.filter(batch=>
  (!keyword||[batch.operator,...batch.items.map(f=>f.name)].some(value=>value.toLowerCase().includes(keyword.trim().toLowerCase())))&&
  (!category||batch.categories.includes(category))&&(!status||batch.status===status)&&
  (!dates||batch.time.slice(0,10)>=dates[0]!.format('YYYY-MM-DD')&&batch.time.slice(0,10)<=dates[1]!.format('YYYY-MM-DD')));
 const reset=()=>{
  setKeyword('');setCategory(undefined);setStatus(undefined);setDates(null);setPage(1);
 };
 return <>
  <section className="care-panel import-filters">
   <label>文件名 / 操作人<Input placeholder="输入文件名或操作人" allowClear value={keyword} onChange={e=>{setKeyword(e.target.value);setPage(1)}}/></label>
   <label>数据类别<Select allowClear placeholder="全部类别" value={category} options={importCategories.map(value=>({value}))} onChange={v=>{setCategory(v);setPage(1)}}/></label>
   <label>导入状态<Select allowClear placeholder="全部状态" value={status} options={['成功','部分成功','失败'].map(value=>({value}))} onChange={v=>{setStatus(v);setPage(1)}}/></label>
   <label>导入时间<DatePicker.RangePicker placeholder={['开始日期','结束日期']} value={dates} onChange={range=>{setDates(range);setPage(1)}}/></label>
   <Button icon={<ReloadOutlined/>} onClick={reset}>重置</Button>
  </section>
  <section className="care-panel">
   <div className="care-section-heading"><h2>导入记录</h2><span className="care-muted">共 {filtered.length} 个批次</span></div>
   <Table<ImportBatch> className="care-table import-list" dataSource={filtered} rowKey="id" size="small"
    scroll={{x:1020}} pagination={{current:page,onChange:setPage,pageSize:10,showSizeChanger:false,hideOnSinglePage:true}}
    locale={{emptyText:'暂无符合条件的导入记录'}} columns={[
     {title:'文件名称',width:205,render:(_,b)=><div className="import-name">
      <Tooltip title={b.items.map(f=>f.name).join('、')}><span><FileExcelOutlined/> {b.items[0]?.name||'—'}</span></Tooltip>
      {b.items.length>1&&<Tag>+{b.items.length-1}</Tag>}
     </div>},
     {title:'操作人',dataIndex:'operator',width:92,render:(v,b)=>b.sample?'示例数据':v},
     {title:'导入时间',dataIndex:'time',width:115,render:v=><>{v.slice(0,10)}<div className="care-muted">{v.slice(11)}</div></>},
     {title:'数据时间段',width:120,render:(_,b)=>b.period.length?Array.from(new Set(b.period)).map((d,i)=><div key={i}>{d}</div>):'—'},
     {title:'文件数',width:70,align:'right',render:(_,b)=>b.items.length},
     {title:'导入行数',width:88,align:'right',dataIndex:'rows'},
     {title:'状态',width:98,dataIndex:'status',render:v=><Tag color={colors[v]}>{v}</Tag>},
     {title:'结果摘要',dataIndex:'summary',width:140,ellipsis:{showTitle:true}},
     {title:'操作',width:92,fixed:'right',render:(_,b)=><Button type="link" onClick={()=>setDetail(b)}>查看详情</Button>}
    ]}/>
  </section>
  <Modal className="care-modal" title="导入详情" width={920} destroyOnHidden open={!!detail} onCancel={()=>setDetail(undefined)} footer={null}>
   {detail&&<>
    <Descriptions column={3} size="small">
     <Descriptions.Item label="操作人">{detail.sample?'示例数据':detail.operator}</Descriptions.Item>
     <Descriptions.Item label="导入时间">{detail.time}</Descriptions.Item>
     <Descriptions.Item label="导入状态"><Tag color={colors[detail.status]}>{detail.status}</Tag></Descriptions.Item>
     <Descriptions.Item label="数据时间段">{Array.from(new Set(detail.period)).join(' 至 ')||'—'}</Descriptions.Item>
     <Descriptions.Item label="数据类别">{detail.categories.join('、')||'—'}</Descriptions.Item>
     <Descriptions.Item label="导入行数">{detail.rows}</Descriptions.Item>
    </Descriptions>
    <Table className="care-table" size="small" rowKey="index" dataSource={detail.items} pagination={{hideOnSinglePage:true}} scroll={{x:660}}
     columns={[
      {title:'文件名',dataIndex:'name',width:'32%'},
      {title:'校验状态',dataIndex:'status',width:100,render:v=><Tag color={colors[v]}>{v}</Tag>},
      {title:'有效行数',dataIndex:'rows',width:84},{title:'失败行数',dataIndex:'failed',width:84},
      {title:'原因',dataIndex:'reason',render:v=>v||'—'}
     ]} expandable={{rowExpandable:f=>!!f.sheets.length,expandedRowRender:f=>
      <Table size="small" rowKey="name" pagination={false} dataSource={f.sheets} columns={[
       {title:'工作表',dataIndex:'name'},{title:'数据类别',dataIndex:'category'},
       {title:'有效行数',dataIndex:'rows'},{title:'失败行数',dataIndex:'failed'},
       {title:'校验结果',render:(_,s)=>s.errors.join('；')||'—'}
      ]}/>}}/>
   </>}
  </Modal>
 </>
}
