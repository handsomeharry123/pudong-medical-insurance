import {useEffect,useMemo,useRef,useState} from 'react';
import {useAuth} from '../../hooks/useAuth';
import {Link,useNavigate,useParams} from 'react-router-dom';
import {Alert,Button,Collapse,DatePicker,Descriptions,Input,Modal,Pagination,Progress,Select,Space,Steps,Table,Tabs,Tag,TreeSelect,Upload,message} from 'antd';
import {UploadOutlined,DownOutlined,UpOutlined} from '@ant-design/icons';
import {CareMetric} from './CareUI';
import dayjs from 'dayjs';
import {unzipSync} from 'fflate';
import unrarWasm from 'node-unrar-js/esm/js/unrar.wasm?url';
import {createExtractorFromData} from 'node-unrar-js/esm/index.esm.js';
import ProfilePageHeader from '../analysis/ProfilePageHeader';
import {CARE,categories,types,rules,initialRecords,pending,getType,sampleInstitutionCode,restoreSampleInstitution,recordInstitution,RecordItem} from './model';
import {Sheet,Imported,parseWorkbook,validateSheet,validateFile,counts,failedRows,identifyPeriod,buildImportedRecords,fileKey,mergeRetriedFile} from './importData';
import {useStored} from './useStored';
import '../analysis/profiles.css';
import './care.css';
import NightDetail from './NightDetail';
import DurationDetail,{durationInfo} from './DurationDetail';

function useReviewRecords(){
 const [sample,saveSample]=useStored('sample',true);
 const [records,setRecords]=useStored('records',initialRecords);
 // Refresh cached sample fields while retaining saved remarks and review history.
 const defaults=new Map(initialRecords.map(item=>[item.id,item]));
 return [useMemo(()=>records.map(saved=>{
  const item=sample?restoreSampleInstitution(saved):saved;
  const preset=item.example && defaults.get(item.id);
  if(!preset)return item;
  if(item.example==='night' && !item.businessNumber)return {...item,...preset};
  return {...item,person:preset.person,object:preset.object,category:preset.category||item.category,exampleDetails:preset.exampleDetails,missing:preset.missing,summary:item.candidates?.length?item.summary:preset.summary,exampleReference:preset.exampleReference,comparison:preset.comparison,institutionLabel:preset.institutionLabel};
 }),[records,sample]),setRecords,sample,saveSample] as const;
}

const exampleFiles:Imported[]=[
 validateFile({
  name:'市级疑点表.xlsx',status:'成功',reason:'',
  sheets:types.filter(t=>initialRecords.some(r=>r.type===t.id&&r.origin)).map(t=>{
   const rows=initialRecords.filter(r=>r.type===t.id&&r.origin).map(r=>({
    '记录编号':r.id,'业务日期':r.date,'疑点类型编号':t.id,'护理机构':recordInstitution(r),'护理人员':r.person,'服务对象':r.object,
    ...Object.fromEntries((r.comparison||[]).map(([field,value])=>[field,value]))
   }));
   return validateSheet(t.id+' '+t.label,'疑点数据',rows);
  })
 }),
 validateFile({
  name:'相应原始记录.xlsx',status:'成功',reason:'',
  sheets:types.filter(t=>initialRecords.some(r=>r.type===t.id)).map(t=>validateSheet(t.id+' '+t.label,'基础数据',initialRecords.filter(r=>r.type===t.id).map(r=>({
   '业务编号':r.id,'服务日期':r.date,'服务对象':r.object,...r.exampleDetails,...Object.fromEntries((r.comparison||[]).map(([field,_,value])=>[field,value]))
  }))))
 }),
 validateFile({name:'长护险疑点排除规则库.xlsx',status:'成功',reason:'',sheets:[validateSheet('排除规则','规则数据',rules.map(r=>({'规则编号':r.id,'判断条件':r.condition})))]})
];
const cols=(keys:string[])=>keys.map(key=>({title:key,dataIndex:key,key,render:(v:unknown)=>String(v??'—')}));
const timestamp=()=>dayjs().format('YYYY-MM-DD HH:mm:ss');
const parents=[{title:'长护险监管',to:CARE}];
export default function CareReview(){
 const [modal,contextHolder]=Modal.useModal();
 const {currentUser}=useAuth();
 const operator=currentUser?.name||'—';
 const [importOpen,setImportOpen]=useState(false);
 const [records,setRecords,currentSample,saveSample]=useReviewRecords();
 const [storedFiles,saveFiles]=useStored('files',exampleFiles);
 const currentFiles=useMemo(()=>currentSample?storedFiles.map(file=>
  exampleFiles.find(f=>f.name===file.name.replace('（文档示例）.xlsx','.xlsx'))||file
 ):storedFiles,[currentSample,storedFiles]);
 const [files,setFiles]=useState(currentFiles);
 const [period,setPeriod]=useState<string[]>([]);
 const [confirmed,setConfirmed]=useStored<string[]>('confirmed',[]);
 const [phase,setPhase]=useStored('phase',-1);
 const [,setConfirmationLog]=useStored<{identified:string[];confirmed:string[];operator:string;time:string}[]>('confirmation-log',[]);
 const [currentUploadTime,saveUploadTime]=useStored('uploadTime','—');
 const [uploadTime,setUploadTime]=useState(currentUploadTime);
 const [sample,setSample]=useState(currentSample);
 const [tab,setTab]=useStored('tab','待处理');
 const [type,setType]=useStored('type','');
 const [draftInstitution,setDraftInstitution]=useState('');
 const [storedInstitution,setInstitution]=useStored('institution','');
 const institution=currentSample?sampleInstitutionCode(storedInstitution):storedInstitution;
 const [category,setCategory]=useStored('category-filter','');
 const [rule,setRule]=useStored('rule-filter','');
 const listPanel=useRef<HTMLElement>(null);
 const [page,setPage]=useStored('page',1);
 const [pageSize,setPageSize]=useStored('page-size',10);
 const [focus,setFocus]=useStored('review-focus','');
 const [preview,setPreview]=useState<{file:string;sheet:Sheet}>();
 const [loading,setLoading]=useState<{name:string;percent:number}[]>([]);
 const [draftCategories,setDraftCategories]=useState<Record<string,string>>({});
 const [expandedFiles,setExpandedFiles]=useState<string[]>(files.filter(f=>['失败','部分成功'].includes(f.status)).map(fileKey));
 const [expanded,setExpanded]=useState(true);
 const [startTime,setStartTime]=useStored('started',0);
 const importedCandidates=useMemo(()=>sample?[]:buildImportedRecords(files,records),[sample,files,records]);
 const usable=sample?files.some(f=>f.sheets.some(s=>s.category==='疑点数据'&&s.validRows.length)):importedCandidates.length>0;
 const running=phase>=0&&phase<4;
 const identified=identifyPeriod(files);
 const failedFiles=files.filter(f=>f.status==='失败'||f.status==='部分成功');
 const scopeRecords=sample?records:importedCandidates;
 const institutions=new Map(scopeRecords.map(r=>[r.institution,recordInstitution(r)]));
 const importHint=loading.length?'正在读取文件…'
  :Object.keys(draftCategories).length?'请先重新校验已修改类别的文件'
  :!usable?'请上传可核对的疑点数据'
  :period.length!==2||period[0]>period[1]?'请选择数据时间段'
  :'';
 const canBegin=!running&&!importHint;

 function openImport(){
  setFiles(currentFiles);
  setSample(currentSample);
  setUploadTime(currentUploadTime);
  setPeriod([]);
  setDraftInstitution(institution);
  setDraftCategories({});
  setExpanded(true);
  setExpandedFiles(currentFiles.filter(f=>['失败','部分成功'].includes(f.status)).map(fileKey));
  setImportOpen(true);
 }
 const [processed,setProcessed]=useStored('processed',0);
 const workSheets=files.flatMap(f=>f.sheets.filter(s=>(s.category==='疑点数据'||s.category==='基础数据')&&s.validRows.length).map(s=>({file:fileKey(f),sheet:s})));
 const totalTables=workSheets.length;
 const [elapsed,setElapsed]=useState(0);
 useEffect(()=>{
  if(!running)return;
  const timer=window.setInterval(()=>setElapsed(Math.floor((Date.now()-startTime)/1000)),500);
  return ()=>clearInterval(timer);
 },[running,startTime]);
 useEffect(()=>{
  if(!running)return;
  const timer=window.setTimeout(()=>{
   if(phase===2&&processed<totalTables){setProcessed(processed+1);return;}
   setPhase(phase+1);
   if(phase===3){setTab('待处理');setPage(1);}
  },phase===2?230:850);
  return ()=>clearTimeout(timer);
 },[phase,running,processed,totalTables,setPhase,setProcessed,setTab,setPage]);
 async function importFiles(incoming:File[],replace?:Imported){
  setLoading(incoming.map(f=>({name:f.name,percent:0})));
  const results:Imported[]=[];
  for(const file of incoming){
   const updateProgress=(percent:number)=>setLoading(old=>old.map(x=>x.name===file.name?{...x,percent}:x));
   try{
    const bytes=await new Promise<ArrayBuffer>((resolve,reject)=>{
     const reader=new FileReader();
     reader.onprogress=e=>{if(e.lengthComputable)updateProgress(Math.round(e.loaded/e.total*100));};
     reader.onload=()=>resolve(reader.result as ArrayBuffer);reader.onerror=()=>reject(reader.error);
     reader.readAsArrayBuffer(file);
    });
    if(/\.zip$/i.test(file.name)){
     const entries=Object.entries(unzipSync(new Uint8Array(bytes))).filter(([name])=>!name.endsWith('/'));
     for(const [name,data] of entries) results.push({...(/\.xlsx?$/i.test(name)?parseWorkbook(name,data):{name,status:'跳过',reason:'非业务文件',sheets:[]}),archive:file.name});
     if(!entries.length)results.push({name:file.name,status:'失败',reason:'压缩包内无文件',sheets:[],unknownCount:false});
    }else if(/\.rar$/i.test(file.name)){
     const wasmBinary=await (await fetch(unrarWasm)).arrayBuffer();
     const extractor=await createExtractorFromData({data:bytes,wasmBinary});
     let count=0;
     for(const entry of extractor.extract().files){
      if(entry.fileHeader.flags.directory)continue;
      count++;
      const name=entry.fileHeader.name;
      results.push({...(/\.xlsx?$/i.test(name)&&entry.extraction?parseWorkbook(name,entry.extraction):{name,status:'跳过',reason:'非业务文件',sheets:[]}),archive:file.name});
     }
     if(!count)results.push({name:file.name,status:'失败',reason:'压缩包内无文件',sheets:[],unknownCount:false});
    }else if(/\.xlsx?$/i.test(file.name))results.push(parseWorkbook(file.name,bytes));
    else results.push({name:file.name,status:'跳过',reason:'非业务文件',sheets:[]});
   }catch{
    const archive=/\.(zip|rar)$/i.test(file.name);
    results.push({name:file.name,status:'失败',reason:archive?'压缩包无法解压，内部文件数未知':'无法读取文件',sheets:[],unknownCount:archive});
   }
   updateProgress(100);
  }
  // New uploads define a new scope. A retry replaces only that file (or its
  // archive contents), retaining all successful files from the same upload.
  const retained=replace?files.filter(f=>fileKey(f)!==fileKey(replace)&&(!replace.unknownCount||f.archive!==replace.name)):[];
  const repaired=replace&&results.length===1? [mergeRetriedFile(replace,results[0])] : results;
  const next=[...retained.map(file=>({...file})),...repaired];
  const seen=new Map<string,string>();
  for(const f of next){
   const signature=JSON.stringify(f.sheets.map(s=>s.rows));
   if(f.sheets.length&&seen.has(signature)){f.status='跳过';f.reason='内容重复，原文件：'+seen.get(signature)+'；重复对象：工作表及记录内容';f.sheets=[];}
   else if(f.sheets.length)seen.set(signature,f.name);
  }
  setFiles(next);setPeriod([]);setDraftInstitution('');
  setSample(false);
  if(!replace)setUploadTime(timestamp());
  setLoading([]);setDraftCategories({});setExpanded(true);setExpandedFiles(next.filter(f=>['失败','部分成功'].includes(f.status)).map(fileKey));

 }
 function revalidate(file:Imported){
  const next=files.map(f=>fileKey(f)===fileKey(file)?validateFile({...f,sheets:f.sheets.map(s=>validateSheet(s.name,draftCategories[fileKey(f)+'|'+s.name]||s.category,s.rows,s.rowNumbers,s.rowFiles))}):f);
  setFiles(next);setDraftCategories(old=>Object.fromEntries(Object.entries(old).filter(([key])=>!key.startsWith(fileKey(file)+'|'))));setPeriod([]);setDraftInstitution('');
  setExpandedFiles(next.filter(f=>['失败','部分成功'].includes(f.status)).map(fileKey));
 }
 function begin(){
  if(!canBegin)return;
  const run=()=>{
   saveFiles(files);
   saveSample(sample);
   saveUploadTime(uploadTime);
   setInstitution(draftInstitution);
   setType('');setFocus('');setPage(1);
   setImportOpen(false);
   if(!sample)setRecords(importedCandidates);
   setConfirmationLog(old=>[...old,{identified:identified.period,confirmed:period,operator,time:timestamp()}]);
   setConfirmed(period);setStartTime(Date.now());setElapsed(0);setProcessed(0);setPhase(0);setCategory('');setRule('');
  };
  if(failedFiles.length)modal.confirm({title:'部分数据可用',content:'缺失文件及受影响类型请查看导入结果。仅核对可用范围？',okText:'先核对可用范围',cancelText:'补传',onOk:run});
  else run();
 }
 const scoped=records.filter(r=>(!institution||r.institution===institution)&&(!confirmed.length||r.date>=confirmed[0]&&(r.dateEnd||r.date)<=confirmed[1]));
 const matchesType=(r:RecordItem,value:string)=>!value||r.type===value||(['05','17'].includes(value)&&r.type.startsWith(value+'-'));
 const selected=scoped.filter(r=>matchesType(r,type));
 const tabRows=(rows:RecordItem[],key:string)=>{
  if(key==='疑点数据')return rows;
  return key==='待处理'?rows.filter(pending):rows.filter(r=>!pending(r));
 };
 const all=tabRows(selected,tab);
 const filtered=all.filter(r=>(!category||r.category===category)&&(!rule||r.rule===rule)).sort((a,b)=>tab==='已处理'?(b.reviewedAt||'').localeCompare(a.reviewedAt||''):b.date.localeCompare(a.date)||a.id.localeCompare(b.id));
 useEffect(()=>{
  if(phase!==4||!focus)return;
  const index=filtered.findIndex(r=>r.id===focus);
  if(index<0)return;
  const target=Math.floor(index/pageSize)+1;
  if(page!==target)setPage(target);
  const timer=window.setTimeout(()=>document.querySelector('.care-focused-row')?.scrollIntoView({block:'nearest'}),100);
  return ()=>clearTimeout(timer);
 },[phase,focus,pageSize,tab,type,institution,category,rule,page,setPage]);
 const stats=[selected.length,...categories.map(c=>selected.filter(r=>pending(r)&&r.category===c).length)];
 const currentPage=Math.min(page,Math.max(1,Math.ceil(filtered.length/pageSize)));
 const compactText=(value:unknown)=><span className="care-cell-text" title={String(value??'—')}>{String(value??'—')}</span>;
 const typeOption=({id,label}:{id:string;label:string})=>({
  value:id,
  title:[id,label||'（待定义）'].filter(Boolean).join(' ')+'（'+tabRows(scoped.filter(r=>matchesType(r,id)),tab).length+'）'
 });
 const typeOptions=[
  ...types.filter(t=>!t.id.includes('-')).map(typeOption),
  ...['09','13','16'].map(id=>typeOption({id,label:''})),
  ...[{id:'05',label:'签到与服务确认不匹配'},{id:'17',label:'结算时长超限'}].map(group=>({
   ...typeOption(group),
   children:types.filter(t=>t.id.startsWith(group.id+'-')).map(typeOption)
  }))
 ].sort((a,b)=>a.value.localeCompare(b.value));
 const baseCols=[
  {title:'记录编号 / 日期',dataIndex:'id',width:108,render:(v:string,r:RecordItem)=>
   <>{compactText(r.source?.values['记录编号']||r.source?.values['疑点标识']||v)}
    <span className="care-record-date">{r.date}{r.dateEnd&&' 至 '+r.dateEnd}</span></>},
  {title:'机构',dataIndex:'institution',width:124,render:(_:string,r:RecordItem)=>compactText(recordInstitution(r))},
  {title:'服务对象',dataIndex:'object',width:68,render:compactText},
  {title:'护理员或评估人员',dataIndex:'person',width:114,render:compactText},
  {title:'疑点类型',dataIndex:'type',width:143,render:(v:string)=>{const t=getType(v);return compactText(types.find(x=>x.id===v)?v+' '+t.label:t.label)}}
 ];
 const specific=tab==='待处理'?[
  {title:'待处理类别',dataIndex:'category',width:82,render:(v:string)=>v?<Tag color={v==='待补数据'?'orange':v==='新增线索'?'blue':'gold'}>{v}</Tag>:'—'},
  {title:'判断规则',dataIndex:'rule',width:170,render:(v:string,r:RecordItem)=>{
   // 列表按规范仅显示规则编号和简称；完整判断条件见悬浮提示及详情页适用规则。
   const rule=rules.find(x=>x.id===v);
   const code=v||r.type;
   const name=rule?.name||getType(r.type).label;
   const basis=rule?rule.condition:getType(r.type).method;
   return <span className="care-cell-text" title={code+' '+name+'\n'+basis}>{code+' '+name}</span>;
  }},
  {title:'命中摘要',dataIndex:'summary',width:132,render:compactText}
 ]:tab==='疑点数据'?[
  {title:'原有/新增',width:90,render:(_:unknown,r:RecordItem)=>r.origin?'原有':'新增'},
  {title:'待处理/已处理',width:110,render:(_:unknown,r:RecordItem)=><Tag color={pending(r)?'orange':'green'}>{pending(r)?'待处理':'已处理'}</Tag>}
 ]:[
  {title:'原类别',dataIndex:'category',width:82,render:(v:string,r:RecordItem)=>r.originalCategory||v||'—'},
  {title:'审核结论',dataIndex:'conclusion',width:78,render:(v:string)=><Tag color={v==='通过'?'green':'red'}>{v}</Tag>},
  {title:'审核人 / 审核时间',dataIndex:'reviewer',width:154,render:(v:string,r:RecordItem)=>
   <>{compactText(v)}<span className="care-record-date">{r.reviewedAt}</span></>},
  {title:'备注',dataIndex:'remark',width:144,render:compactText}
 ];
 const actionWidth=82;
 const reviewTableWidth=[...baseCols,...specific].reduce((sum,col)=>sum+col.width,actionWidth);
 return <div className="profiles-page care-page care-review">
 {contextHolder}
 <ProfilePageHeader parents={parents} title="疑点数据处理" meta={<div className="care-row care-results-scope">
  {phase===4&&<>
   <span className="care-review-period">已确认时间段　{confirmed.join(' 至 ')}</span>
   <label className="care-scope-field">机构<Select value={institution} onChange={v=>{setInstitution(v);setPage(1);setFocus('')}} options={[{value:'',label:'全部机构'},...Array.from(new Set(records.map(r=>r.institution))).map(value=>({value,label:recordInstitution(records.find(r=>r.institution===value)!)}))]}/></label>
  </>}
  <Button type="primary" icon={<UploadOutlined/>} disabled={running} onClick={openImport}>导入数据</Button>
 </div>}/>
 <div className="profiles-body">
 {phase<0&&<section className="care-panel care-import-empty">点击「导入数据」，上传文件并选择数据时间段，开始核对。</section>}
 <Modal centered className="care-modal care-import-modal" title="导入数据" width={1040}
  open={importOpen} maskClosable={false} closable={!loading.length} keyboard={!loading.length}
  onCancel={()=>setImportOpen(false)} onOk={begin} okText="确认" cancelText="取消"
  cancelButtonProps={{disabled:!!loading.length,autoInsertSpace:false}} okButtonProps={{disabled:!canBegin,autoInsertSpace:false}}
  footer={(_, {CancelBtn,OkBtn})=><div className="care-spread">
   <span className="care-muted">{importHint}</span>
   <Space><CancelBtn/><OkBtn/></Space>
  </div>}>
 <section className="care-upload">
 <Upload.Dragger multiple accept=".xls,.xlsx,.zip,.rar" showUploadList={false} disabled={running||!!loading.length} beforeUpload={(file,fileList)=>{if(file.uid===fileList[0].uid)void importFiles(fileList);return false;}}>
  <div className="care-upload-content">
   <UploadOutlined className="care-upload-icon"/>
   <strong>将数据文件或压缩包拖至此处</strong>
   <p className="care-muted">支持多选 Excel（.xls、.xlsx）、ZIP、RAR 文件</p>
   <Button type="primary" disabled={running||!!loading.length}>导入数据</Button>
  </div>
 </Upload.Dragger>
 {loading.map(file=><div className="care-upload-progress" key={file.name}><span>{file.name}</span><Progress percent={file.percent} status="active"/></div>)}
 </section>
 <section className="care-panel">
  <div className="care-section-heading"><h2>本次导入结果</h2><Button size="small" type="link" icon={expanded?<UpOutlined/>:<DownOutlined/>} aria-expanded={expanded} onClick={()=>setExpanded(!expanded)}>{expanded?'收起明细':'展开明细'}</Button></div>
  <div className="care-metric-strip care-import-metrics">
   <CareMetric label="导入文件数" value={files.filter(f=>!f.unknownCount).length} unit="个"/>
   <CareMetric label="成功" value={files.filter(f=>f.status==='成功').length} unit="个" tone="green"/>
   <CareMetric label="部分成功" value={files.filter(f=>f.status==='部分成功').length} unit="个" tone="amber"/>
   <CareMetric label="失败" value={files.filter(f=>f.status==='失败').length} unit="个" tone="red"/>
   <CareMetric label="跳过" value={files.filter(f=>f.status==='跳过').length} unit="个" tone="muted"/>
   <CareMetric label="导入行数" value={counts(files)} unit="条"/>
  </div>
  {files.some(f=>f.unknownCount)&&<p className="care-muted" style={{marginTop:8}}>另有压缩包内部文件数未知</p>}
 {expanded&&<Table<Imported> className="care-table care-file-results" size="small" scroll={{x:failedFiles.length?760:520}}
  rowKey={fileKey} dataSource={files} pagination={false}
  columns={[
   {title:'文件名',dataIndex:'name',render:(_,f)=>
    <Button type="link" disabled={!f.sheets.length} onClick={()=>setPreview({file:fileKey(f),sheet:f.sheets[0]})}>
     {fileKey(f)}
    </Button>},
   {title:'导入状态',dataIndex:'status',width:110,render:v=><Tag color={v==='成功'?'green':v==='失败'?'red':'orange'}>{v}</Tag>},
   {title:'导入行数',width:110,align:'right',render:(_,f)=>counts([f])},
   {title:'失败行数',width:110,align:'right',render:(_,f)=>failedRows(f)},
   {title:'原因',dataIndex:'reason',hidden:!files.some(f=>f.reason),width:'26%',render:v=>v||'—'},
   {title:'操作',width:90,hidden:!failedFiles.length,render:(_,f)=>f.status==='成功'||f.status==='跳过'?null:
    <Upload disabled={!!loading.length} showUploadList={false} accept=".xls,.xlsx,.zip,.rar"
     beforeUpload={file=>{void importFiles([file],f);return false}}>
     <Button type="link">重新上传</Button>
    </Upload>}
  ]}
  expandable={{
   rowExpandable:f=>f.sheets.length>0,
   expandedRowKeys:expandedFiles,
   onExpandedRowsChange:keys=>setExpandedFiles(keys.map(String)),
   expandedRowRender:f=>{
    const hasCandidates=f.sheets.some(s=>s.periodCandidates?.length);
    const hasErrors=f.sheets.some(s=>s.errors.length);
    return <Table className="care-table" size="small" rowKey="name" pagination={false} dataSource={f.sheets}
     scroll={{x:920+(hasCandidates?120:0)+(hasErrors?180:0)}}
     columns={[
      {title:'工作表',dataIndex:'name',fixed:'left',width:184,render:(v,s)=>
       <Button type="link" onClick={()=>setPreview({file:fileKey(f),sheet:s})}>{v}</Button>},
      {title:'类别',dataIndex:'category',width:116,render:(v,s)=><Select value={draftCategories[fileKey(f)+'|'+s.name]||v} disabled={!!loading.length} options={['疑点数据','基础数据','规则数据','待指定'].map(value=>({value}))} onChange={value=>setDraftCategories(old=>({...old,[fileKey(f)+'|'+s.name]:value}))}/>},
      {title:'日期字段',dataIndex:'dateField',render:v=>v||'—'},
      {title:'所属期候选',hidden:!hasCandidates,width:120,render:(_,s)=>
       (s.periodCandidates||[]).map(p=>p.join(' 至 ')).join('；')||'—'},
      {title:'最早日期',width:104,render:(_,s)=>s.dates[0]||'—'},
      {title:'最晚日期',width:104,render:(_,s)=>s.dates.at(-1)||'—'},
      {title:'范围外记录数',width:96,align:'right',render:(_,s)=>
       period.length===2?s.dates.filter(d=>d<period[0]||d>period[1]).length:'—'},
      {title:'导入行数',width:72,align:'right',render:(_,s)=>s.validRows.length},
      {title:'失败行数',width:72,align:'right',render:(_,s)=>s.rows.length-s.validRows.length},
      {title:'原因',hidden:!hasErrors,width:180,render:(_,s)=>s.errors.map(e=>'第'+e.row+'行 '+e.column+'：'+e.reason).join('；')||'—'},
      {title:'操作',width:80,render:()=>
       <Button type="link" disabled={!!loading.length} onClick={()=>revalidate(f)}>重新校验</Button>}
     ]}/>;
   }
  }}/>}
 </section>
 <section className="care-panel care-period-panel">
  <div className="care-section-heading">
   <h2>确认数据范围</h2>
   {uploadTime!=='—'&&<span className="care-muted">上传时间：{uploadTime}</span>}
  </div>
  <div className="care-period-controls">
   <div>
    <div className="care-period-label">
     <label htmlFor="care-period-start">数据时间段 <span className="care-required">*</span></label>
     {identified.period.length===2&&
      <Button type="link" size="small" disabled={!!loading.length} onClick={()=>setPeriod(identified.period)}>使用识别时间段</Button>
     }
    </div>
    <DatePicker.RangePicker id={{start:'care-period-start',end:'care-period-end'}} allowClear value={period.length?[dayjs(period[0]),dayjs(period[1])]:null}
     disabled={!!loading.length} onChange={(_,v)=>setPeriod(v[0]&&v[1]?[v[0],v[1]]:[])}/>
   </div>
   <label>机构
    <Select value={draftInstitution} disabled={!!loading.length}
     onChange={setDraftInstitution} options={[{value:'',label:'全部机构'},...Array.from(institutions,([value,label])=>({value,label}))]}/>
   </label>
  </div>
  {Object.keys(draftCategories).length>0&&<Alert style={{marginTop:12}} type="warning" message="文件类别已修改，请重新校验"/>}{!usable&&!sample&&<Alert style={{marginTop:12}} type="warning" message="无可核对的业务记录，请修正导入错误或补传疑点数据及基础数据"/>}{failedFiles.length>0&&<Alert style={{marginTop:12}} type="warning" message={usable?'部分数据可用':'缺少可用数据'} description={'缺失文件：'+failedFiles.map(f=>f.name).join('、')+'；受影响类型：'+failedFiles.flatMap(f=>f.sheets.map(s=>s.category)).join('、')+'；可核对范围：'+files.filter(f=>f.status==='成功').map(f=>f.name).join('、')}/>}{identified.basis==='期间冲突'&&<Alert style={{marginTop:12}} type="warning" message="期间冲突，请选择实际核对范围" description={identified.candidates.map(p=>p.join(' 至 ')).join('；')}/>}{identified.basis==='无法识别'&&<Alert type="warning" style={{marginTop:12}} message="无法识别数据时间段，请手工填写并修正无法归期的记录"/>}
 </section>
 </Modal>
 {running&&<section className="care-panel care-progress-panel"><div className="care-section-heading"><h2>智能体核对进度</h2></div><p className="care-muted">数据时间段：{confirmed.join(' 至 ')}</p><Steps size="small" current={phase} items={['读取规则库','关联基础数据','逐表核对','汇总结果'].map(title=>({title}))}/>
 <div className="care-progress-info">{phase===0?<p>读取规则库：{files.filter(f=>f.sheets.some(s=>s.category==='规则数据')).map(f=>f.name).join('、')||'未导入规则库'}。{sample?'排除规则 '+rules.length+' 条':'实际适用版本及匹配规则数待核验'}</p>:phase===1?<p>关联基础表：{files.flatMap(f=>f.sheets.filter(s=>s.category==='基础数据').map(s=>s.name)).join('、')||'缺少基础数据'}。已关联记录数 {records.filter(r=>sample?r.comparison?.length:r.supplement).length}{!sample&&'；缺失规则版本及核验依据'}</p>:phase===2?<><p>当前疑点类型及工作表：{workSheets[Math.min(processed,totalTables-1)]?.file||'—'} / {workSheets[Math.min(processed,totalTables-1)]?.sheet.name||'—'}</p><p>已完成表数 {processed} / {totalTables}　当前表处理行数 {processed===totalTables?workSheets.at(-1)?.sheet.validRows.length||0:0} / {workSheets[Math.min(processed,totalTables-1)]?.sheet.validRows.length||0}</p><Progress percent={processed===totalTables?100:0}/></>:<p>汇总结果：合并重复标识，生成缺失依据提示。</p>}</div><span className="care-muted">已用时间 {elapsed} 秒</span></section>}
 {phase===4&&<>
 <div className="care-grid">
 {['疑点数据总量',...categories].map((label,i)=><CareMetric key={label} label={label} value={stats[i]} unit="条" tone={i===0?undefined:i===1?'amber':i===2?'blue':'amber'} selected={i===0?tab==='疑点数据':tab==='待处理'&&category===label} onClick={()=>{setTab(i?'待处理':'疑点数据');setCategory(i?label:'');setRule('');setPage(1);setFocus('')}}/>)}
 </div>
  <section ref={listPanel} className="care-panel care-list-panel">
   <Tabs activeKey={tab} onChange={v=>{setTab(v);setCategory('');setRule('');setPage(1);setFocus('')}} items={['疑点数据','待处理','已处理'].map(key=>({key,label:key+'（'+tabRows(selected,key).length+'）'}))}/>
   <div className="care-list-content">
    <div className="care-list-toolbar">
     <div className="care-row">
      <TreeSelect className="care-review-type" aria-label="疑点类型" showSearch treeNodeFilterProp="title" treeDefaultExpandAll
       popupMatchSelectWidth={340} placeholder="全部疑点类型" allowClear value={type||undefined}
       treeData={typeOptions} onChange={v=>{setType(v||'');setPage(1);setFocus('')}}/>
      {tab==='待处理'&&<>
       <Select aria-label="待处理类别" value={category} onChange={v=>{setCategory(v);setPage(1);setFocus('')}} options={[{value:'',label:'全部类别'},...categories.map(value=>({value}))]}/>
       <Select className="care-review-rule" aria-label="判断规则" showSearch optionFilterProp="label" value={rule} onChange={v=>{setRule(v);setPage(1);setFocus('')}} options={[{value:'',label:'全部规则'},...rules.map(r=>({value:r.id,label:r.id+' '+r.name}))]}/>
      </>}
     </div>
     {(category||rule)&&<span className="care-muted">符合条件 {filtered.length} 条，共 {all.length} 条</span>}
    </div>
    <Table className="care-table care-review-table" size="small" rowKey="id" dataSource={filtered} rowClassName={r=>r.id===focus?'care-focused-row':''} scroll={{x:reviewTableWidth}} tableLayout="fixed" sticky={{offsetHeader:0,getContainer:()=>document.querySelector<HTMLElement>('.platform-content')||window}} pagination={{current:currentPage,pageSize,position:['none'],total:filtered.length}} locale={{emptyText:tab==='待处理'?'当前范围内暂无待处理记录':'暂无记录'}} columns={[...baseCols,...specific,{title:'操作',fixed:'right',width:actionWidth,render:(_,r)=><Link className="profile-detail-link" to={CARE+'/review/'+encodeURIComponent(r.id)} onClick={()=>{const index=filtered.findIndex(x=>x.id===r.id);setFocus(tab==='待处理'?(filtered[index+1]?.id||filtered[index-1]?.id||''):r.id)}}>查看详情</Link>}]}/>
    <footer className="care-list-pagination">
     <span className="care-muted">共 {filtered.length} 条</span>
     <div className="care-row">
      <Select aria-label="每页条数" size="small" value={pageSize} onChange={v=>{setPageSize(v);setPage(1);setFocus('')}} options={[10,20,50,100].map(value=>({value,label:value+' 条/页'}))}/>
      <Pagination size="small" current={currentPage} pageSize={pageSize} total={filtered.length} showSizeChanger={false} onChange={p=>{
       setPage(p);
       setFocus('');
       listPanel.current?.scrollIntoView({block:'start'});
      }}/>
     </div>
    </footer>
   </div>
  </section>
 </>}
 </div><Modal centered className="care-modal" open={!!preview} title={preview?.file} onCancel={()=>setPreview(undefined)} footer={null} width={900}>{preview&&<div className="care-row" style={{marginBottom:12}}><span>工作表</span><Select style={{minWidth:220}} value={preview.sheet.name} onChange={name=>{const sheet=files.find(f=>fileKey(f)===preview.file)?.sheets.find(s=>s.name===name);if(sheet)setPreview({...preview,sheet})}} options={files.find(f=>fileKey(f)===preview.file)?.sheets.map(s=>({value:s.name}))}/><Tag>识别类别：{preview.sheet.category}</Tag></div>}<Table className="care-table" size="small" rowKey={(_,i)=>String(i)} dataSource={preview?.sheet.rows||[]} columns={cols(Object.keys(preview?.sheet.rows[0]||{}))} scroll={{x:'max-content'}} pagination={{pageSize:10,simple:true,showSizeChanger:false}}/></Modal></div>;
}
function ValueBars({values,threshold}:{values:[string,number][];threshold:number}){
 const max=Math.max(threshold,...values.map(v=>v[1]));
 return <><div className="care-bar-chart">{values.map(([name,value])=><div className="care-chart-row" key={name}><span>{name}</span><div className="care-bar care-threshold-track"><span style={{width:value/max*100+'%'}}/><i style={{left:threshold/max*100+'%'}}/></div><span>{value}分钟</span></div>)}</div><p className="care-muted">虚线：{threshold}分钟阈值</p></>;
}
function RelatedEvidence({record,comparison,onOpen}:{record:RecordItem;comparison:string[][];onOpen:()=>void}){
 const value=(...fields:string[])=>{
  for(const field of fields){
   const row=comparison.find(x=>x[0]===field);
   const original=record.supplement?.values[field]??record.exampleDetails?.[field]??row?.[2];
   if(original!==undefined&&String(original)!=='—'&&String(original)!=='')return String(original);
   const suspect=row?.[1]??record.source?.values[field];
   if(suspect!==undefined&&String(suspect)!=='—'&&String(suspect)!=='')return String(suspect);
  }
  return '待补充';
 };
 const definitions:Record<string,{title:string;fields:[string,string[]][]}> = {
  '02':{title:'签到及签退定位',fields:[['签到经度',['签到经度']],['签退经度',['签退经度']],['坐标精度',['坐标精度']],['定位时间',['定位时间']],['采集方式',['采集方式']],['定位状态',['定位状态']]]},
  '04':{title:'住院及服务时间对照',fields:[['参保人唯一编号',['参保人唯一编号']],['住院人编号',['住院人编号','住院参保人编号']],['入院时间',['入院时间']],['出院时间',['出院时间']],['服务起止',['服务起止']],['结算时间',['结算时间']]]},
  '05-1':{title:'从签到反查服务确认',fields:[['签到记录',['服务签到','签到记录编号']],['确认单',['服务确认单','确认时间']],['服务时段',['服务时段']],['任务及确认时限',['任务及确认时限']]]},
  '05-2':{title:'从确认单反查签到',fields:[['确认单',['确认单日期','服务确认单号']],['服务日',['服务日','服务日期']],['签到签退',['签到签退时段','签到时间']],['任务号',['任务号']]]},
  '06':{title:'日服务汇总及重复流水',fields:[['日汇总时长',['日汇总时长','原汇总值']],['疑似重复服务',['疑似重复服务','服务流水']],['复算值',['去重后时长','复算值']]]},
  '07':{title:'评估、服务及新结论时间',fields:[['期末申请日',['期末申请日']],['原评估有效期',['原评估有效期截止','评估有效期']],['新结论生效日期',['新结论生效日','新结论生效状态']],['服务日',['服务结算日','服务日','服务日期']],['结算等级',['结算等级']]]},
  '08':{title:'评估任务次数',fields:[['录入时间',['集中录入时间']],['原统计次数',['原统计次数']],['实际到访次数',['周一/周二到访次数']],['任务状态',['任务状态']],['参与角色',['参与角色']]]},
  '10':{title:'软件评分与集体评审等级',fields:[['软件评分等级',['软件评分等级','软件等级']],['集体评审等级',['集体评审等级','评审等级']],['评分版本与更正',['调查表更正与评分版本','评分版本']],['调整理由',['调整理由']]]},
  '12':{title:'ZT历史状态及对应签到',fields:[['市级取数时ZT',['ZT取数时原值','ZT原值']],['当前状态',['当前ZT值']],['状态变更时间',['状态变更时间','状态历史及字段含义']],['签到编号',['签到编号']]]},
  '14':{title:'前后两次服务及间隔',fields:[['上家签退',['上家签退','上次签退']],['下家签到',['下家签到','下次签到']],['间隔',['间隔']],['对象及位置',['任务、确认单、服务对象','对象标识','位置']]]},
  '15':{title:'结算与就医、购药事件',fields:[['关联对象',['对象身份','参保人唯一编号']],['结算时间',['结算时间']],['就医时间',['就医时间','门急诊时间']],['购药时间',['购药时间']],['代办信息',['代办信息']]]},
  '17-1':{title:'当周结算及逐日护理',fields:[['等级有效期',['等级有效期']],['周起止',['周起止','统计期']],['结算时长',['结算时长']],['签到时长',['签到时长']]]},
  '17-2':{title:'当月结算及日均时长',fields:[['等级',['等级']],['月结算总时长',['当月结算总时长']],['计入天数',['计入天数']],['日均时长',['日均时长']]]},
  '18':{title:'护理服务、交易与就诊',fields:[['护理内容',['护理内容']],['服务时段',['服务时段']],['交易时间',['交易时间']],['就诊时点',['就诊时点','就诊日期']]]},
  '19':{title:'结算及签到人员对应关系',fields:[['结算护理员编号',['结算护理员编号']],['签到工号',['签到工号']],['人员唯一标识',['人员唯一标识','签到姓名','上午护理']],['任务及更正情况',['疑点配对','任务号','更正记录']]]}
 };
 const def=definitions[record.type];
 if(!def)return <Table size="small" pagination={false} dataSource={comparison.map(([field,suspect,source])=>({field,suspect,source}))} rowKey="field" columns={[{title:'核对字段',dataIndex:'field'},{title:'疑点数据',dataIndex:'suspect'},{title:'原始数据',dataIndex:'source'}]}/>;
 const candidates=record.candidates||[];
 const monthTotal=value('当月结算总时长'),days=value('计入天数');
 const numeric=(input:string)=>/^\d+(?:\.\d+)?$/.test(input)?Number(input):undefined;
 const monthHours=numeric(monthTotal),monthDays=numeric(days);
 const clock=(v:string)=>{const m=v.match(/^(\d{1,2}):(\d{2})$/);return m&&Number(m[1])<24&&Number(m[2])<60?Number(m[1])*60+Number(m[2]):undefined;};
 const finish=clock(value('上家签退','上次签退')),start=clock(value('下家签到','下次签到'));
 const gap=finish!==undefined&&start!==undefined?start-finish:undefined;
 return <>
 <h3>{def.title}</h3>
 <dl className="care-facts">{def.fields.map(([label,fields])=>
  <div key={label}><dt>{label}</dt><dd>{value(...fields)}</dd></div>
 )}</dl>
 {(record.type==='05-1'||record.type==='05-2')?<Button type="link" onClick={onOpen}>{candidates.length?'候选记录 '+candidates.length+' 条':'查看关联记录'}</Button>:null}
 {['06','08','14','17-1','17-2','18'].includes(record.type)&&<Button type="link" onClick={onOpen}>{record.type==='08'?'查看评估任务':record.type==='17-2'?'查看计入日期及原因':record.type==='17-1'?'查看逐日护理内容及签到':record.type==='14'?'查看同日完整顺序':record.type==='18'?'查看服务及交易记录':'查看当日全部应计明细'}</Button>}
 {record.type==='17-2'&&<p className="care-muted">计算方式：当月结算总时长 ÷ 计入天数；分母缺失或为零时不计算。{monthHours!==undefined&&monthDays!==undefined&&monthDays>0&&' '+monthHours+' ÷ '+monthDays+' = '+(monthHours/monthDays).toFixed(2)+'（沿用原始时长单位）'}</p>}{record.type==='14'&&gap!==undefined&&<p>间隔：{start===undefined?'—':value('下家签到','下次签到')} − {value('上家签退','上次签退')} = {gap}分钟{gap<0?'（时间重叠）':''}</p>}
 {record.type==='15'&&<p className="care-muted">仅有日期时需核实具体时段，代办信息缺失时无法判断本人是否到场。</p>}
 </>;
}
export function CareDetail(){
 const [modal,contextHolder]=Modal.useModal();
 const {id}=useParams(),navigate=useNavigate();
 const {currentUser}=useAuth();
 const operator=currentUser?.name||'—';
 const [records,setRecords]=useReviewRecords();
 const r=records.find(r=>r.id===id);
 const [remark,setRemark]=useState(r?.remark||'');
 const [raw,setRaw]=useState<'原始记录'|'服务确认单'|'服务计划'|''>('');
 const [reason,setReason]=useState('');
 const [correct,setCorrect]=useState(false);
 if(!r)return <div className="care-panel">记录不存在 <Link to={CARE+'/review'}>返回预警清单</Link></div>;
 const t=getType(r.type),rule=rules.find(x=>x.id===r.rule);
 const durationExample=r.example==='duration',nightExample=r.example==='night';
 const correctedDuration=r.example==='duration-correction',correctedNight=r.example==='night-correction',split=r.example==='split-duration';
 const isDuration=r.type==='01',isNight=r.type==='03';
 const businessField=isDuration?'服务确认单号':isNight?'签到记录编号':'业务编号';
 const businessValue=r.exampleReference?r.id:String(r.source?.values[businessField]||r.supplement?.values[businessField]||(!isDuration&&!isNight?r.businessNumber:'')||'未提供');
 const comparison=r.source?Array.from(new Set([...Object.keys(r.source.values),...Object.keys(r.supplement?.values||{})])).map(field=>[field,String(r.source?.values[field]??'—'),String(r.supplement?.values[field]??'待补充')]):r.comparison||Object.entries(r.supplement?.values||{}).map(([field,value])=>[field,'未列入原疑点清单',String(value??'—')]);
 const sourceLabel=r.source?r.source.file+' / '+r.source.sheet+' / 第'+r.source.row+'行':r.origin?'市级疑点表':'未列入原疑点清单';
 const originalLabel=r.supplement?r.supplement.file+' / '+r.supplement.sheet+' / 第'+r.supplement.row+'行':r.exampleReference?'相应原始记录.xlsx / '+t.label:'待补充';
 const applicable=rules.filter(x=>x.id===r.type||x.id.startsWith(r.type+'-'));
 const facts=[['护理机构',recordInstitution(r)],['护理人员',r.person],['服务对象',r.object],['服务日期',r.dateEnd?r.date+' 至 '+r.dateEnd:r.date],[businessField,businessValue]];
 const diffText=correctedDuration?'原记录 09:20 − 08:30 = 50 分钟，更正后 09:30 − 08:30 = 60 分钟。'
  :correctedNight?'实际签到时间为 15:00，疑点表采用了上传时间 23:30。'
  :split?'两次有效打卡分别为 50 分钟和 80 分钟，需核实是否允许合并计时。'
  :r.summary;
 function submit(conclusion:'通过'|'不通过'){
  const text=durationExample?durationInfo(r!).number:r!.businessNumber||r!.id;
  modal.confirm({title:'审核'+conclusion,content:text+'：'+(conclusion==='通过'?(r!.origin?'保留原有疑点':'新增至疑点清单'):(r!.origin?'移出疑点清单':'不予纳入疑点清单')),okText:'确认',cancelText:'取消',onOk:()=>{
   const time=timestamp();
   setRecords(old=>old.map(x=>x.id===id?{...x,conclusion,remark,originalCategory:x.originalCategory||x.category,correctionReason:correct?reason:x.correctionReason,reviewer:operator,reviewedAt:time,reviewHistory:[...(x.reviewHistory||[]),{conclusion,remark,reviewer:operator,time,reason:correct?reason:undefined}]}:x));
   navigate(CARE+'/review');
  }});
 }
 async function supplement(file:File){
  const parsed=parseWorkbook(file.name,await file.arrayBuffer());
  const keys=['记录编号','疑点标识','业务编号','任务号','服务流水','签到记录编号','服务确认单号','护理记录编号','评估编号'];
  const ref=r!.source?.values;
  const found=parsed.sheets.flatMap(s=>s.validIndexes.filter(i=>{
   const row=s.rows[i];
   return keys.some(key=>ref&&ref[key]&&String(ref[key])===String(row[key]))||keys.some(key=>(r!.businessNumber||r!.id)===String(row[key]??''));
  }).map(i=>({file:file.name,sheet:s.name,row:s.rowNumbers[i],values:s.rows[i]})));
  if(!found.length){message.warning('仍需补充：未找到对应业务记录');return;}
  // A matching identifier alone cannot prove identity, validity or rule
  // applicability. Preserve every candidate and the outstanding conditions.
  const unique=found.length===1?found[0]:undefined;
  setRecords(old=>old.map(x=>x.id===id?{...x,supplement:unique,candidates:[...(x.candidates||[]),...found],summary:found.length===1?'已取得关联候选记录，仍需核对完整条件':'存在多条候选记录，仍需补充唯一关联依据'}:x));
  message.info('已保存候选记录，仍需补充核验依据');
 }
 function saveRemark(){
  setRecords(old=>old.map(x=>x.id===id?{...x,remark,savedAt:timestamp(),reviewer:operator}:x));
  message.success('备注已保存');
 }
 const reviewInfo=<>
 {r.conclusion&&<p>审核结论：{r.conclusion}　审核人：{r.reviewer}　审核时间：{r.reviewedAt}{r.correctionReason&&'　更正原因：'+r.correctionReason}</p>}
 {r.reviewHistory&&r.reviewHistory.length>0&&<Collapse ghost items={[{key:'history',label:'审核过程',children:<Table size="small" rowKey={(_,i)=>String(i)} pagination={false} dataSource={r.reviewHistory} columns={[{title:'审核结论',dataIndex:'conclusion'},{title:'备注',dataIndex:'remark'},{title:'审核人',dataIndex:'reviewer'},{title:'审核时间',dataIndex:'time'},{title:'更正原因',dataIndex:'reason'}]}/>} ]}/>}
 {correct&&<Input.TextArea style={{marginTop:12}} placeholder="更正原因" value={reason} onChange={e=>setReason(e.target.value)} maxLength={500} showCount/>}
 </>;
 const actions=<Space><Button onClick={()=>navigate(CARE+'/review')}>返回</Button>{!r.conclusion||correct?<><Button danger disabled={correct&&!reason.trim()} onClick={()=>submit('不通过')}>认定为非疑点</Button><Button type="primary" disabled={correct&&!reason.trim()} onClick={()=>submit('通过')}>认定为疑点</Button></>:<Button onClick={()=>setCorrect(true)}>更正结论</Button>}</Space>;
 return <>{contextHolder}
 {durationExample?<DurationDetail record={r} remark={remark} onRemark={setRemark} onSave={saveRemark}
   onOpen={setRaw} readOnly={!!r.conclusion&&!correct} history={reviewInfo} actions={actions}/>
 :nightExample?<NightDetail record={r} remark={remark} onRemark={setRemark} onSave={saveRemark}
   onOpen={setRaw} correcting={correct} reviewInfo={reviewInfo} actions={actions}/>
 :<div className="profiles-page care-page care-detail">
 <ProfilePageHeader parents={[...parents,{title:'疑点数据处理',to:CARE+'/review'}]} title="长护险预警详情" meta={<><Tag color="blue">{t.label}</Tag><Tag color={r.conclusion?'green':'orange'}>{r.conclusion?'审核'+r.conclusion:r.savedAt?'核查中':'待核查'}</Tag></>}/>
 <div className="profiles-body">
 <section className="care-panel care-basic-info">
  <h2>基本信息</h2>
  <dl>{facts.map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
 </section>
 <div className="care-review-grid">
 <section className="care-panel">
  <h2>疑点数据与原始数据比对</h2>
  <Table className="care-table care-evidence-table" size="small" tableLayout="fixed" pagination={false} rowKey="field"
   dataSource={comparison.map(([field,suspect,source])=>({field,suspect,source}))}
   columns={[{title:'核对字段',dataIndex:'field',width:'24%'},{title:'疑点数据',dataIndex:'suspect',width:'31%'},{title:'原始数据',dataIndex:'source'}]}/>
  <div className="care-sources">疑点来源　{sourceLabel}<br/>原始来源　{originalLabel}</div>
 </section>
 <section className="care-panel">
  <h2>适用规则<small>{r.rule||t.id}</small></h2>
  <div className="care-highlight"><strong>{rule?.name||t.label}</strong><span>{rule?rule.condition:t.method}</span></div>
  <dl className="care-rule-facts">
   <div><dt>核验对象</dt><dd>{t.fields}</dd></div>
   <div><dt>规则版本</dt><dd>{r.exampleReference?'模拟版 V1.0':'待核验业务发生时适用版本'}</dd></div>
   {rule&&<div><dt>{r.category==='疑似误报'?'排除依据':'排除条件'}</dt><dd>{rule.condition}</dd></div>}
  </dl>
  {applicable.some(x=>x!==rule)&&<Collapse ghost items={[{key:'conditions',label:rule?'查看其他排除条件':'查看排除规则条件',children:applicable.filter(x=>x!==rule).map(x=><p key={x.id}><b>{x.id}</b> {x.condition}</p>)}]}/>}
 </section>
 <section className="care-panel">
  <h2>差异分析<small>差异摘要</small></h2>
  <div className="care-highlight care-diff"><strong>{diffText}</strong></div>
  <dl className="care-analysis-facts">
   <div><dt>待处理类别</dt><dd>{r.category||'—'}</dd></div>
   {r.missing&&<div><dt>待核实</dt><dd>{r.missing}</dd></div>}
   <div><dt>核查状态</dt><dd>{r.conclusion?'审核'+r.conclusion:r.savedAt?'核查中':'待核查'}</dd></div>
  </dl>
  {r.category==='疑似误报'&&<p>核实符合排除条件后，建议排除。</p>}
 </section>
 </div>
 <section className="care-panel care-evidence-analysis">
  <h2>{correctedDuration||split?'服务时长对比':correctedNight?'签到时间轴':'关联明细'}</h2>
 {correctedDuration?<ValueBars values={[['原记录（已作废）',50],['更正后的有效记录',60]]} threshold={60}/>
 :split?<ValueBars values={[['第一次有效打卡',50],['第二次有效打卡',80]]} threshold={60}/>
 :correctedNight?<><div className="care-day-timeline"><i style={{left:'62.5%'}}/><b style={{left:'62.5%'}}>15:00 实际签到</b><i style={{left:'97.9%'}}/><b style={{right:0,top:37}}>23:30 上传</b></div><div className="care-time-label"><span>00:00</span><span>24:00</span></div></>
 :<RelatedEvidence record={r} comparison={comparison} onOpen={()=>setRaw('原始记录')}/>}
  <h2>核查建议</h2>
  <p>{r.example==='rule-example'&&r.type==='04'?'先核对护理和住院记录的参保人编号，再调取服务对象本人的住院流水，确认服务和结算时是否住院。':t.method}</p>
 <div className="care-guidance-actions"><Button onClick={()=>setRaw('原始记录')}>核查原始记录</Button>
  {isDuration&&<Button onClick={()=>setRaw('服务确认单')}>服务确认单</Button>}
  {isNight&&<Button onClick={()=>setRaw('服务计划')}>服务计划</Button>}
  {r.category==='待补数据'&&!r.conclusion&&<Upload showUploadList={false} accept=".xls,.xlsx" beforeUpload={file=>{void supplement(file);return false}}><Button>补充数据</Button></Upload>}</div>
 </section>
 <section className="care-panel care-review-remark">
  <div className="care-remark-title"><h2>审核备注</h2>{!r.conclusion&&<Button onClick={saveRemark}>保存备注</Button>}</div>
  <Input.TextArea placeholder="填写核查依据或需跟进的事项" value={remark} onChange={e=>setRemark(e.target.value)} maxLength={500} showCount rows={3} readOnly={!!r.conclusion&&!correct}/>
  {reviewInfo}
 </section>
 <footer className="care-detail-footer">{actions}</footer>
 </div></div>}
 <Modal centered className="care-modal" title={raw==='原始记录'?(durationExample||nightExample?'查看签到记录':'核查原始记录'):raw} open={!!raw} footer={null} onCancel={()=>setRaw('')} width={900}>
 {raw==='原始记录'?<>
 {r.source&&<><p>疑点数据：{sourceLabel}</p><Table size="small" pagination={false} rowKey="field" dataSource={Object.entries(r.source.values).map(([field,value])=>({field,value}))} columns={cols(['field','value']).map((c,i)=>({...c,title:['字段','值'][i]}))}/></>}
 {Array.from(new Map([...(r.candidates||[]),...(r.supplement?[r.supplement]:[])].map(s=>[s.file+'|'+s.sheet+'|'+s.row,s])).values()).map(s=><div key={s.file+s.sheet+s.row} style={{marginTop:16}}><p>文件：{s.file}　工作表：{s.sheet}　行号：{s.row}</p><Table size="small" pagination={false} rowKey="field" dataSource={Object.entries(s.values).map(([field,value])=>({field,value}))} columns={cols(['field','value']).map((c,i)=>({...c,title:['原始字段','原始值'][i]}))}/></div>)}
 {r.exampleReference&&<><p>来源：{originalLabel}</p><Table size="small" pagination={false} rowKey="field" dataSource={[...comparison.map(([field,_,source])=>({field,source})),...Object.entries(r.exampleDetails||{}).map(([field,source])=>({field,source}))]} columns={[{title:'核对字段',dataIndex:'field'},{title:'原始数据',dataIndex:'source'}]}/></>}
 {!r.exampleReference&&!r.supplement&&!r.candidates?.length&&<Alert message="未取得对应原始记录，请补充数据" type="warning"/>}
 </>:durationExample&&raw==='服务确认单'?<Descriptions column={1} items={[
   {key:'number',label:'服务确认单号',children:durationInfo(r).number},
   {key:'institution',label:'护理机构',children:durationInfo(r).institution},
   {key:'date',label:'服务日期',children:r.date},
   {key:'duration',label:'填报时长',children:comparison.find(([field])=>field==='填报时长')?.[2]||'—'},
   {key:'source',label:'来源',children:'服务确认单'}
 ]}/>:<Alert type="info" message={raw+'：未取得对应原始业务记录，请核查实际数据'}/>}
 </Modal></>;
}
