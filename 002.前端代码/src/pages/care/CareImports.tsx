import {useMemo,useRef,useState} from 'react';
import {useAuth} from '../../hooks/useAuth';
import {useNavigate} from 'react-router-dom';
import {Alert,Button,Modal,Progress,Select,Space,Steps,Table,Tag,Upload,message} from 'antd';
import {FolderOpenOutlined,UploadOutlined,DownOutlined,UpOutlined} from '@ant-design/icons';
import {CareMetric} from './CareUI';
import dayjs from 'dayjs';
import {unzipSync} from 'fflate';
import unrarWasm from 'node-unrar-js/esm/js/unrar.wasm?url';
import {createExtractorFromData} from 'node-unrar-js/esm/index.esm.js';
import ProfilePageHeader from '../analysis/ProfilePageHeader';
import {CARE} from './model';
import {useReviewRecords,exampleFiles} from './useReviewRecords';
import ImportHistory,{businessBatches,makeBatch,ImportBatch} from './ImportHistory';
import {importCategories,Sheet,Imported,parseWorkbook,validateSheet,validateFile,counts,failedRows,identifyPeriod,buildImportedRecords,fileKey,mergeRetriedFile} from './importData';
import {useStored,storeBatch} from './useStored';
import '../analysis/profiles.css';
import './care.css';
const cols=(keys:string[])=>keys.map(key=>({title:key,dataIndex:key,key,render:(v:unknown)=>String(v??'—')}));
const timestamp=()=>dayjs().format('YYYY-MM-DD HH:mm:ss');
const parents=[{title:'长护险监管',to:CARE}];

const listPath=CARE+'/imports';
function useImportHistory(){
 const [history]=useStored<ImportBatch[]>('import-history',[]);
 const [files]=useStored('files',exampleFiles);
 const [sample]=useStored('sample',true);
 const [time]=useStored('uploadTime','—');
 const [log]=useStored<{identified:string[];confirmed:string[];operator:string;time:string}[]>('confirmation-log',[]);
 // Before batch tracking, only the most recent set of files was retained.
 const batches=useMemo(()=>{
  if(history.length)return businessBatches(history);
  const last=log[log.length-1];
  return businessBatches([makeBatch(files,last?.operator||'—',last?.time||time,last?.confirmed||identifyPeriod(files).period,sample)]);
 },[files,history,log,sample,time]);
 return {batches,log};
}

export default function CareImports(){
 const {batches}=useImportHistory();
 const [phase]=useStored('phase',4);
 const navigate=useNavigate();
 return <div className="profiles-page care-page">
  <ProfilePageHeader parents={parents} title="疑点数据导入" meta={<Button type="primary" icon={<UploadOutlined/>} disabled={phase<4} onClick={()=>navigate(listPath+'/new')}>新建导入</Button>}/>
  <div className="profiles-body">
   {phase<4&&<Alert type="info" message="当前批次正在核对" action={<Button type="link" onClick={()=>navigate(CARE+'/review')}>查看进度</Button>}/>}
   <ImportHistory batches={batches}/>
  </div>
 </div>
}

export function NewImport(){
 const navigate=useNavigate();
 const {batches,log}=useImportHistory();
 const [history,setHistory]=useState(batches);
 const [records]=useReviewRecords();
 const folder=useRef<HTMLInputElement>(null);
 const [step,setStep]=useState(0);
 const [groups,setGroups]=useState<Imported[][]>([[],[]]);
 const [importedCandidates,setCandidates]=useState<typeof records>([]);
 const lastReviewed=useRef<Imported[][]>();
 const [files,setFiles]=useState<Imported[]>([]);
 const selectedFiles=groups[step]||[];
 const [uploadTime,setUploadTime]=useState('');
 const [modal,contextHolder]=Modal.useModal();
 const {currentUser}=useAuth();
 const operator=currentUser?.name||'—';
 const [phase]=useStored('phase',4);
 const [storageError,setStorageError]=useState('');
 const [preview,setPreview]=useState<{file:string;sheet:Sheet}>();
 const [loading,setLoading]=useState<{name:string;percent:number}[]>([]);
 const [draftCategories,setDraftCategories]=useState<Record<string,string>>({});
 const [expandedFiles,setExpandedFiles]=useState<string[]>([]);
 const [expanded,setExpanded]=useState(true);
 const usable=importedCandidates.length>0;
 const running=phase>=0&&phase<4;

 const failedFiles=files.filter(f=>f.status==='失败'||f.status==='部分成功');
 const importHint=loading.length?'正在读取文件…'
  :Object.keys(draftCategories).length?'请先重新校验已修改类别的文件'
  :!usable?'请上传可核对的疑点数据'
  :'';
 const canBegin=!running&&!importHint;

 async function importFiles(incoming:File[],replace?:Imported){
  setStorageError('');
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
     for(const [name,data] of entries) results.push({...(/\.xlsx?$/i.test(name)?parseWorkbook(name,data):{name,status:'跳过',reason:'非业务文件',sheets:[]}),archive:file.webkitRelativePath||file.name});
     if(!entries.length)results.push({name:file.name,status:'失败',reason:'压缩包内无文件',sheets:[],unknownCount:false});
    }else if(/\.rar$/i.test(file.name)){
     const wasmBinary=await (await fetch(unrarWasm)).arrayBuffer();
     const extractor=await createExtractorFromData({data:bytes,wasmBinary});
     let count=0;
     for(const entry of extractor.extract().files){
      if(entry.fileHeader.flags.directory)continue;
      count++;
      const name=entry.fileHeader.name;
      results.push({...(/\.xlsx?$/i.test(name)&&entry.extraction?parseWorkbook(name,entry.extraction):{name,status:'跳过',reason:'非业务文件',sheets:[]}),archive:file.webkitRelativePath||file.name});
     }
     if(!count)results.push({name:file.name,status:'失败',reason:'压缩包内无文件',sheets:[],unknownCount:false});
    }else if(/\.xlsx?$/i.test(file.name))results.push(parseWorkbook(file.webkitRelativePath||file.name,bytes));
    else results.push({name:file.name,status:'跳过',reason:'非业务文件',sheets:[]});
   }catch{
    const archive=/\.(zip|rar)$/i.test(file.name);
    results.push({name:file.name,status:'失败',reason:archive?'压缩包无法解压，内部文件数未知':'无法读取文件',sheets:[],unknownCount:archive});
   }
   updateProgress(100);
  }
  const group=replace?groups.findIndex(items=>items.includes(replace)):step;
  const retained=replace?groups[group].filter(f=>f!==replace&&(!replace.unknownCount||f.archive!==replace.name)):[];
  const repaired=replace&&results.length===1?[mergeRetriedFile(replace,results[0])]:results;
  const incomingFiles=repaired.filter(file=>!file.rulesOnly);
  setLoading([]);
  if(!incomingFiles.length){
   message.info('系统已内置核对规则，请选择业务数据文件。');
   return;
  }
  const sheets=incomingFiles.flatMap(file=>file.sheets);
  const expected=group===0?'基础数据':'疑点数据';
  if(sheets.length&&sheets.every(sheet=>sheet.category!=='待指定'&&sheet.category!==expected)){
   message.warning(group===0?'识别为疑点数据，请在第二步导入。':'识别为机构原始数据，请返回第一步导入。');
   return;
  }
  const other=groups[1-group];
  const keys=new Set([...other,...retained].map(fileKey));
  for(const file of incomingFiles){
   if(keys.has(fileKey(file))){
    message.warning('文件名重复，请重命名后再上传：'+fileKey(file));
    return;
   }
   keys.add(fileKey(file));
  }
  const next=groups.map((items,i)=>i===group?[...retained,...incomingFiles]:items);
  if(replace)review(next);
  else{
   setGroups(next);
   setUploadTime(timestamp());
  }
 }

 function review(uploads:Imported[][]){
  if(uploads===lastReviewed.current){
   setStep(2);
   return;
  }
  const seen=new Map<string,string>();
  const next=uploads.flat().map(file=>{
   if(!file.sheets.length)return file;
   const signature=JSON.stringify(file.sheets.map(s=>s.rows));
   if(seen.has(signature))return {...file,status:'跳过',reason:'内容重复，原文件：'+seen.get(signature)+'；重复对象：工作表及记录内容',sheets:[]};
   seen.set(signature,file.name);
   return file;
  });
  const candidates=buildImportedRecords(next,records);
  if(!candidates.length){
   try{
    const failure=makeBatch(next,operator,timestamp(),identifyPeriod(next).period,false,false);
    storeBatch({'import-history':[failure,...history]});
    setHistory([failure,...history]);
   }catch{
    setStorageError('浏览器存储空间不足或不可用，未能保存失败记录。');
   }
  }
  lastReviewed.current=uploads;
  setGroups(uploads);
  setFiles(next);
  setCandidates(candidates);
  setStep(2);
  setDraftCategories({});
  setExpanded(true);
  setExpandedFiles(next.filter(f=>['失败','部分成功'].includes(f.status)).map(fileKey));
 }

 function revalidate(file:Imported){
  const validated=validateFile({...file,sheets:file.sheets.map(s=>validateSheet(s.name,draftCategories[fileKey(file)+'|'+s.name]||s.category,s.rows,s.rowNumbers,s.rowFiles))});
  const next=groups.map(items=>items.map(f=>f===file?validated:f));
  const updated=files.map(f=>f===file?validated:f);
  lastReviewed.current=next;
  setGroups(next);
  setFiles(updated);
  setCandidates(buildImportedRecords(updated,records));
  setDraftCategories(old=>Object.fromEntries(Object.entries(old).filter(([key])=>!key.startsWith(fileKey(file)+'|'))));
  setExpandedFiles(updated.filter(f=>['失败','部分成功'].includes(f.status)).map(fileKey));
 }
 function begin(){
  if(!canBegin)return;
  const run=()=>{
   const dates=importedCandidates.flatMap(r=>[r.date,r.dateEnd||r.date]).filter(Boolean).sort();
   const period=dates.length?[dates[0],dates[dates.length-1]]:[];
   const time=timestamp();
   const entry=makeBatch(files,operator,time,period);
   try{
    storeBatch({
     files,records:importedCandidates,sample:false,uploadTime,confirmed:period,
     'confirmation-log':[...log,{identified:identifyPeriod(files).period,confirmed:period,operator,time}],
     'import-history':[entry,...history],
     institution:'',type:'','review-focus':'',page:1,'category-filter':'','rule-filter':'',
     started:Date.now(),processed:0,phase:0
    });
   }catch{
    setStorageError('浏览器存储空间不足或不可用，导入未完成。请检查存储空间或缩小批次后重试。');
    return;
   }
   navigate(CARE+'/review',{replace:true});
  };
  if(failedFiles.length)modal.confirm({title:'部分数据可用',content:'缺失文件及受影响类型请查看导入结果。仅核对可用范围？',okText:'先核对可用范围',cancelText:'补传',onOk:run});
  else run();
 }

 return <div className="profiles-page care-page care-new-import">
 {contextHolder}
 <ProfilePageHeader parents={[...parents,{title:'疑点数据导入',to:listPath}]} title="新建导入"
  meta={<Button disabled={!!loading.length} onClick={()=>navigate(listPath)}>返回导入记录</Button>}/>
 <div className="profiles-body">
 <section className="care-panel"><Steps current={step} items={[
  {title:'机构原始数据导入',description:'选择护理机构原始文件'},
  {title:'市级疑点数据导入',description:'选择市级下发的疑点文件'},
  {title:'数据校验与确认',description:'核对类别与导入结果'}
 ]}/></section>
 {running?<Alert type="info" message="当前批次正在核对，请完成后再导入" action={<Button onClick={()=>navigate(CARE+'/review')}>查看进度</Button>}/>:<>
 {step<2&&<section className="care-panel care-upload">
 <h2>{step===0?'选择机构原始数据':'选择市级疑点数据'}</h2>
 <div className="import-drop"><Upload.Dragger multiple accept=".xls,.xlsx,.zip,.rar" showUploadList={false} disabled={running||!!loading.length} beforeUpload={(file,fileList)=>{if(file.uid===fileList[0].uid)void importFiles(fileList);return false;}}>
  <div className="care-upload-content">
   <UploadOutlined className="care-upload-icon"/>
   <strong>将文件拖至此处，或点击选择文件</strong>
   <p className="care-muted">支持多选 Excel（.xls、.xlsx）、ZIP、RAR 文件</p>
   <Button type="primary" disabled={running||!!loading.length}>选择文件</Button>
  </div>
 </Upload.Dragger>
 <input hidden type="file" multiple ref={folder} {...{webkitdirectory:''}} onChange={event=>{
  const input=event.currentTarget;
  const selected=Array.from(input.files||[]).filter(file=>/\.(xlsx?|zip|rar)$/i.test(file.name));
  input.value='';
  if(selected.length)void importFiles(selected);
  else message.warning('文件夹中没有支持的文件');
 }}/>
 <Button icon={<FolderOpenOutlined/>} disabled={!!loading.length} onClick={()=>folder.current?.click()}>选择文件夹</Button></div>
 {loading.map(file=><div className="care-upload-progress" key={file.name}><span>{file.name}</span><Progress percent={file.percent} status="active"/></div>)}
 {selectedFiles.length>0&&<div className="import-selection">
  {selectedFiles.map(file=><div key={fileKey(file)}>{fileKey(file)} {file.reason&&!file.sheets.length&&<Tag>{file.reason}</Tag>}</div>)}
 </div>}
 <div className="care-spread import-actions">
  <span className="care-muted">{selectedFiles.length?'已选择 '+selectedFiles.length+' 个文件，重新选择将替换本步文件。':step===0?'暂无机构原始数据时可跳过，疑点记录将缺少关联依据。':'请选择市级疑点文件后继续。'}</span>
  <Space>
   {!!selectedFiles.length&&<Button disabled={!!loading.length} onClick={()=>setGroups(groups.map((items,i)=>i===step?[]:items))}>清空本步</Button>}
   {step===1&&<Button disabled={!!loading.length} onClick={()=>setStep(0)}>上一步</Button>}
   {step===0&&!selectedFiles.length&&<Button disabled={!!loading.length} onClick={()=>setStep(1)}>跳过</Button>}
   <Button type="primary" disabled={!!loading.length||!selectedFiles.length} onClick={()=>step===0?setStep(1):review(groups)}>下一步</Button>
  </Space>
 </div>
 </section>}
 {storageError&&<Alert type="error" showIcon message={storageError}/>}
 {step===2&&<>
 {loading.map(file=><Progress key={file.name} percent={file.percent} status="active"/>)}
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
      {title:'类别',dataIndex:'category',width:116,render:(v,s)=><Select value={draftCategories[fileKey(f)+'|'+s.name]||v} disabled={!!loading.length} options={importCategories.map(value=>({value}))} onChange={value=>setDraftCategories(old=>({...old,[fileKey(f)+'|'+s.name]:value}))}/>},
      {title:'日期字段',dataIndex:'dateField',render:v=>v||'—'},
      {title:'所属期候选',hidden:!hasCandidates,width:120,render:(_,s)=>
       (s.periodCandidates||[]).map(p=>p.join(' 至 ')).join('；')||'—'},
      {title:'最早日期',width:104,render:(_,s)=>s.dates[0]||'—'},
      {title:'最晚日期',width:104,render:(_,s)=>s.dates.at(-1)||'—'},
      {title:'导入行数',width:72,align:'right',render:(_,s)=>s.validRows.length},
      {title:'失败行数',width:72,align:'right',render:(_,s)=>s.rows.length-s.validRows.length},
      {title:'原因',hidden:!hasErrors,width:180,render:(_,s)=>s.errors.map(e=>'第'+e.row+'行 '+e.column+'：'+e.reason).join('；')||'—'},
      {title:'操作',width:80,render:()=>
       <Button type="link" disabled={!!loading.length} onClick={()=>revalidate(f)}>重新校验</Button>}
     ]}/>;
   }
  }}/>}
  {Object.keys(draftCategories).length>0&&<Alert style={{marginTop:12}} type="warning" message="文件类别已修改，请重新校验"/>}{!usable&&<Alert style={{marginTop:12}} type="warning" message="无可核对的业务记录，请修正导入错误或补传疑点数据及基础数据"/>}{failedFiles.length>0&&<Alert style={{marginTop:12}} type="warning" message={usable?'部分数据可用':'缺少可用数据'} description={'缺失文件：'+failedFiles.map(f=>f.name).join('、')+'；受影响类型：'+failedFiles.flatMap(f=>f.sheets.map(s=>s.category)).join('、')+'；可核对范围：'+files.filter(f=>f.status==='成功').map(f=>f.name).join('、')}/>}

 <div className="care-spread import-actions">
  <span className="care-muted">{importHint||'确认后，疑点数据处理列表将切换至本批次并开始核对。'}</span>
  <Space><Button disabled={!!loading.length} onClick={()=>{setStep(1);setDraftCategories({});setStorageError('')}}>上一步</Button>
  <Button type="primary" disabled={!canBegin} onClick={begin}>确认导入</Button></Space>
 </div>
 </section></>}
 </>}
 </div><Modal centered className="care-modal" open={!!preview} title={preview?.file} onCancel={()=>setPreview(undefined)} footer={null} width={900}>{preview&&<div className="care-row" style={{marginBottom:12}}><span>工作表</span><Select style={{minWidth:220}} value={preview.sheet.name} onChange={name=>{const sheet=files.find(f=>fileKey(f)===preview.file)?.sheets.find(s=>s.name===name);if(sheet)setPreview({...preview,sheet})}} options={files.find(f=>fileKey(f)===preview.file)?.sheets.map(s=>({value:s.name}))}/><Tag>识别类别：{preview.sheet.category}</Tag></div>}<Table className="care-table" size="small" rowKey={(_,i)=>String(i)} dataSource={preview?.sheet.rows||[]} columns={cols(Object.keys(preview?.sheet.rows[0]||{}))} scroll={{x:'max-content'}} pagination={{pageSize:10,simple:true,showSizeChanger:false}}/></Modal></div>;
}
