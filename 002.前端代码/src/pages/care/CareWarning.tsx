import {useEffect,useMemo,useRef,useState} from 'react';
import {useAuth} from '../../hooks/useAuth';
import {Alert,Button,Checkbox,DatePicker,Descriptions,Input,Modal,Pagination,Select,Space,Table,Tabs,Tag,message} from 'antd';
import dayjs from 'dayjs';
import {BankOutlined,DownOutlined,UpOutlined} from '@ant-design/icons';
import {CareMetric} from './CareUI';
import ProfilePageHeader from '../analysis/ProfilePageHeader';
import * as XLSX from 'xlsx';
import {CARE,groups,warningInstitutions as institutions,historicalRecords,initialRecords,restoreSampleInstitution,primaryType,secondaryType,recordInstitution,RecordItem} from './model';
import {useStored} from './useStored';
import './care.css';
import '../analysis/profiles.css';
import './warning.css';
type Institution={code:string;name:string;email:string;contact:string};
type Mail={
 code:string;name:string;contact:string;email:string;records:RecordItem[];status:string;time:string;updatedAt:string;
 attempts:number;logs:string[];subject:string;body:string;messageId:string;version:number;period?:string;failureReason?:string;acceptedAt?:string;
 previousVersions?:{time?:string;status?:string;email:string;contact:string;subject:string;body:string;version:number;records:RecordItem[]}[];
};
type Batch={id:string;time:string;period:string;operator:string;mails:Mail[];example?:boolean};
const time=()=>dayjs().format('YYYY-MM-DD HH:mm:ss');
type Filter={period:string[];codes:string[];people:string[];type:string};
const initialFilter:Filter={period:['2026-12-01','2026-12-20'],codes:institutions.map(x=>x.code),people:[],type:''};
const personKey=(r:RecordItem)=>r.personId&&r.personId!=='—'?r.institution+'|'+r.personId:'';
const attachment=(rs:RecordItem[])=>rs.map(r=>({
 '机构名称':r.institutionLabel||recordInstitution(r),'护理人员编号':String(r.personId||'—'),'护理人员姓名':r.person,
 '发生时间或周期':r.occurrence||'未提供','疑点类型':primaryType(r)||'待确认','二级疑点类型':secondaryType(r)
}));
const download=(rs:RecordItem[],fileName='疑点数据表.xlsx')=>{
 const wb=XLSX.utils.book_new(),sheet=XLSX.utils.json_to_sheet(attachment(rs));
 // Explicit text format prevents loss of leading zeroes in the staff number.
 for(let row=2;row<=rs.length+1;row++){const cell=sheet['B'+row];if(cell){cell.t='s';cell.v=String(cell.v);cell.z='@';}}
 XLSX.utils.book_append_sheet(wb,sheet,'疑点数据表');XLSX.writeFile(wb,fileName);
};
const dayLabel=(value:string,spaced:boolean)=>{
 const m=value.match(/^(\d{4})-(\d{2})-(\d{2})$/);
 if(!m)return value;
 return m[1]+(spaced?' 年 ':'年')+Number(m[2])+(spaced?' 月 ':'月')+Number(m[3])+(spaced?' 日':'日');
};
const periodText=(period:string)=>{
 const [start,end]=period.split(' 至 ');
 if(!end)return dayLabel(start,true);
 const a=start.match(/^(\d{4})-(\d{2})-(\d{2})$/),b=end.match(/^(\d{4})-(\d{2})-(\d{2})$/);
 if(!a||!b)return start+' 至 '+end;
 if(a[1]===b[1]&&a[2]===b[2])return a[1]+' 年 '+Number(a[2])+' 月 '+Number(a[3])+' 日至 '+Number(b[3])+' 日';
 return dayLabel(start,true)+'至'+dayLabel(end,true);
};
const mailPeriod=(m:Mail)=>{
 if(m.period)return m.period;
 const dates=(m.subject.split(/[|—]/).pop()||'').match(/\d{4}-\d{2}-\d{2}/g);
 return dates&&dates.length>1?dates.join(' 至 '):dates&&dates.length?dates[0]:'';
};
const attachmentName=(m:Mail)=>{
 const [start,end]=mailPeriod(m).split(' 至 '),compact=(v:string)=>v.replace(/-/g,'');
 return m.name+'_疑点数据表_'+(compact(start)||'期间未提供')+(end?'-'+compact(end):'')+'.xlsx';
};
const recipientLine=(m:Mail)=>{
 const contact=m.contact&&m.contact!=='待提供'?m.contact+'（机构联系人）':'联系人待提供';
 return m.name+'　'+contact+'　'+(m.email?'<'+m.email+'>':'邮箱待提供');
};
const mailFor=(inst:Institution,records:RecordItem[],period:string,issued=dayjs().format('YYYY-MM-DD'),demo=true):Mail=>({
 code:inst.code,name:inst.name,contact:inst.contact,email:inst.email,records:records.filter(r=>r.institution===inst.code),
 status:'发送中',time:time(),updatedAt:time(),attempts:1,logs:[],messageId:'',version:1,period,
 subject:'长护险服务疑点提示｜'+inst.name+'｜'+periodText(period),
 body:inst.name+'：\n'+periodText(period)+'，贵机构共有 '+records.filter(r=>r.institution===inst.code).length+' 条长护险服务疑点。请查阅附件《疑点数据表》，核对相关服务记录。疑点仅供核对，不代表违规认定。\n如需核对清单，请联系浦东新区医保中心长护险业务联系人'+(demo?'陈*，电话 021-XXXX XXXX':'')+'。\n\n浦东新区医保中心　'+periodText(issued)
});
const historicMails=institutions.slice(16,34).map(x=>({
 ...mailFor(x,historicalRecords.filter(r=>r.institution===x.code),'2026-12-01 至 2026-12-20','2026-12-21'),
 status:'服务器已接收',time:'2026-12-21 10:00',updatedAt:'2026-12-21 10:00',acceptedAt:'2026-12-21 10:00',
 messageId:'SL-20261221-'+x.code,logs:['收件服务器已接收']
}));
const progressExample:Batch={
 id:'YJ-20261222-001',time:'2026-12-22 09:30',period:'2026-12-01 至 2026-12-22',operator:'admin',example:true,
 mails:institutions.slice(0,10).map((inst,i)=>{
  const code=inst.code;
  const records=historicalRecords.filter(r=>r.institution===code).map(r=>({...r,id:'YJ-20261222-'+r.id}));
  const at='2026-12-22 09:'+ [31,50,31,32,33,34,35,36,37,38][i];
  const status=i===3?'已退信':'服务器已接收';
  return {
   ...mailFor(inst,records,'2026-12-01 至 2026-12-22','2026-12-22'),
   status,time:at,updatedAt:at,messageId:'YJ-20261222-001-'+code,
   acceptedAt:i===3?undefined:at,failureReason:i===3?'收件地址无效':undefined,
   logs:[at+' '+status]
  };
 })
};
const initialBatches:Batch[]=[
 {id:'SL-20261221-001',time:'2026-12-21 10:00',period:'2026-12-01 至 2026-12-20',operator:'admin',example:true,mails:historicMails},
 {id:'SL-20261130-001',time:'2026-11-30 10:00',period:'2026-11-01 至 2026-11-30',operator:'admin',example:true,
  mails:historicMails.slice(0,4).map((m,i)=>({
   ...mailFor(institutions[i+16],m.records.map(r=>({...r,id:'NOV-'+r.id,date:'2026-11-18',occurrence:'文档未提供'})),'2026-11-01 至 2026-11-30','2026-11-30'),
   status:i===3?'已退信':'服务器已接收',time:'2026-11-30 10:00',updatedAt:'2026-11-30 10:00',
   messageId:'SL-20261130-'+m.code,acceptedAt:i===3?undefined:'2026-11-30 10:00',
   failureReason:i===3?'退信原因未提供':undefined,
   logs:[i===3?'已退信':'服务器已接收']
  }))
 }
];
const progressStatuses=['服务器已接收','提交失败','已退信','发送中'];
const canRetry=(m:Mail)=>['提交失败','已退信'].includes(m.status);
const batchStatus=(b:Batch)=>b.mails.every(m=>m.status==='服务器已接收')?'全部接收':b.mails.some(m=>m.status==='已退信')?'部分退信':b.mails.some(m=>m.status==='提交失败')?'部分失败':'发送中';
const emailValid=(value:string)=>/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
export default function CareWarning(){
 const {currentUser}=useAuth();
 const operator=currentUser?.name||'—';
 const [storedRecords]=useStored('records',initialRecords);
 const [sample]=useStored('sample',true);
 const records=sample?storedRecords.map(row=>{
  const record=restoreSampleInstitution(row);
  return {...record,institutionLabel:institutions.find(i=>i.code===record.institution)?.name||record.institutionLabel};
 }):storedRecords;
 const [uploadTime]=useStored('uploadTime','—');
 const [confirmedPeriod]=useStored<string[]>('confirmed',[]);
 const roster:Institution[]=sample?institutions:Array.from(new Map(records.filter(r=>r.institution!=='待补充').map(r=>{
  const row=r.source?.values||{},base=r.supplement?.values||{};
  return [r.institution,{code:r.institution,name:recordInstitution(r),email:String(row['收件邮箱']||base['收件邮箱']||''),contact:String(row['机构联系人']||base['机构联系人']||'待提供')}];
 })).values());
 const lookup=(code:string)=>roster.find(i=>i.code===code);
 const displayName=(code:string)=>lookup(code)?.name||code;
 const names=roster.map(x=>({value:x.code,label:x.code+' '+x.name}));
 const defaultFilter:Filter=sample?initialFilter:{period:confirmedPeriod,codes:roster.map(x=>x.code),people:[],type:''};
 const scope=sample?'sample-dec20':'actual-'+uploadTime;
 const [storedBatches,setBatches]=useStored<Batch[]>(sample?'warning-dec20-batches':'actual-batches',sample?initialBatches:[]);
 const batches=useMemo(()=>{
  if(!sample)return storedBatches;
  const list=storedBatches.some(b=>b.id===progressExample.id)?storedBatches:[progressExample,...storedBatches];
  // Earlier sessions saved institution names inside mail snapshots and attachments.
  const rename=(text:string)=>text.replace(/浦东示例护理机构/g,'浦东护理机构');
  const updateMailText=(mail:Pick<Mail,'subject'|'body'|'records'>)=>({
   subject:rename(mail.subject),body:rename(mail.body),
   records:mail.records.map(r=>({...r,institutionLabel:r.institutionLabel&&rename(r.institutionLabel)}))
  });
  return list.map(batch=>({...batch,mails:batch.mails.map(m=>({
   ...m,...updateMailText(m),name:rename(m.name),
   previousVersions:m.previousVersions?.map(v=>({...v,...updateMailText(v)})),
   failureReason:m.failureReason?.replace('文档示例未提供退信原因','退信原因未提供'),
   logs:m.logs.map(line=>line.replace(/^文档2\.[15]示例：/,'').replace('（演示状态）','').replace('提交演示批次','提交本地批次'))
  }))}));
 },[sample,storedBatches]);
 const [filter,setFilter]=useStored<Filter>('warning-filter-'+(sample?'dec20':scope),defaultFilter);
 const [tab,setTab]=useStored('warning-tab-'+scope,'机构发送清单');
 const listRef=useRef<HTMLElement>(null);
 const lastTab=useRef(tab);
 function scrollToList(){
  window.requestAnimationFrame(()=>listRef.current?.scrollIntoView({block:'start'}));
 }
 useEffect(()=>{
  if(lastTab.current!==tab){lastTab.current=tab;scrollToList();}
 },[tab]);


 const [selection,setSelection]=useState(false),[chosen,setChosen]=useState<string[]>([]);
 const [search,setSearch]=useState(''),[selectedSearch,setSelectedSearch]=useState(''),[paste,setPaste]=useState('');
 const [matches,setMatches]=useState(''),[sameNameChoices,setSameNameChoices]=useState<Institution[][]>([]);
 const [groupsSaved,setGroupsSaved]=useStored<{name:string;codes:string[]}[]>(sample?'registry-institution-groups':'actual-institution-groups',[]);
 const [groupName,setGroupName]=useState('');
 const [chart,setChart]=useState('');
 const [preview,setPreview]=useState<Mail[]>([]),[mailIndex,setMailIndex]=useState(0),[batchConfirm,setBatchConfirm]=useState(false),[attachmentOpen,setAttachmentOpen]=useState(true),[attachmentPage,setAttachmentPage]=useState(1);
 const mailContent=useRef<HTMLDivElement>(null);
 const switchMail=(index:number)=>{
  mailContent.current?.parentElement?.scrollTo(0,0);
  setMailIndex(index);
  setSnapshotVersion(undefined);
  setAttachmentPage(1);
  setAttachmentOpen(true);
 };
 const [snapshot,setSnapshot]=useState(false);
 const [snapshotVersion,setSnapshotVersion]=useState<number>();
 const [retryMail,setRetryMail]=useState<Mail>();
 const [retryAddress,setRetryAddress]=useState('');
 const [activeBatch,setActiveBatch]=useStored(sample?'warning-dec20-active-batch':'actual-active-batch',sample?progressExample.id:'');
 const [log,setLog]=useState<Mail>();
 const [historyDate,setHistoryDate]=useState<string[]>([]),[historyInst,setHistoryInst]=useState(''),[historyStatus,setHistoryStatus]=useState('');
 const [historyQuery,setHistoryQuery]=useState({date:[] as string[],institution:'',status:''});
 const [page,setPage]=useStored('warning-page-'+scope,1);

 const confirmed=Array.from(new Map([...(sample?historicalRecords:[]),...records.filter(r=>r.conclusion==='通过')].map(r=>[r.id,r])).values());
 const submitted=new Set(batches.flatMap(b=>b.mails.flatMap(m=>m.records.map(r=>r.id))));
 const filtered=confirmed.filter(r=>filter.codes.includes(r.institution)&&(!filter.period.length||r.date>=filter.period[0]&&(r.dateEnd||r.date)<=filter.period[1])&&(!filter.people.length||filter.people.includes(personKey(r)))&&(!filter.type||primaryType(r)===filter.type||r.type===filter.type));
 const chartRecords=filtered.filter(r=>!chart||primaryType(r)===chart||r.institution===chart);
 const ready=(r:RecordItem)=>sample?!!primaryType(r):!!(primaryType(r)&&r.personId&&r.personId!=='—'&&r.occurrence&&emailValid(lookup(r.institution)?.email||''));
 const rows=filter.codes.map(code=>{
  const rs=chartRecords.filter(r=>r.institution===code);
  const inst=lookup(code);
  return {code,name:inst?.name||code,records:rs,unsent:rs.filter(r=>!submitted.has(r.id)&&ready(r)),people:new Set(rs.map(personKey).filter(Boolean)).size,email:inst?.email||''};
 }).filter(r=>r.records.length).sort((a,b)=>Number(!!b.unsent.length)-Number(!!a.unsent.length)||(sample?b.records.length-a.records.length:a.code.localeCompare(b.code)));
 const available=rows.filter(r=>r.unsent.length);
 const firstPage=rows.slice(0,10).filter(r=>r.unsent.length).map(r=>r.code);
 const [checked,setChecked]=useState<string[]>(()=>sample&&page===1&&filter.period.join()===initialFilter.period.join()&&filter.codes.length===institutions.length&&!filter.people.length&&!filter.type?firstPage:[]);
 const allSelected=available.length>0&&available.every(r=>checked.includes(r.code));
 const selected=rows.filter(r=>checked.includes(r.code)&&r.unsent.length);
 const period=filter.period.join(' 至 ')||'全部期间';
 const waitingCount=new Set(filtered.filter(r=>!submitted.has(r.id)&&ready(r)).map(r=>r.institution)).size;
 const selectedCount=selected.reduce((n,r)=>n+r.unsent.length,0);
 const matchedInstitutions=new Set(filtered.map(r=>r.institution)).size;
 const receivedInstitutions=new Set(filtered.filter(r=>batches.some(b=>b.mails.some(m=>m.status==='服务器已接收'&&m.records.some(x=>x.id===r.id)))).map(r=>r.institution)).size;
 const currentPage=Math.min(page,Math.max(1,Math.ceil(rows.length/10)));

 const batch=batches.find(b=>b.id===activeBatch)||batches[0];
 const failures=batch?.mails.filter(canRetry)??[];
 const update=(value:Partial<Filter>)=>{setFilter(old=>({...old,...value}));setChecked([]);setChart('');setPage(1);};
 const previewMails=(mails:Mail[],confirm:boolean,isSnapshot=false,index=0)=>{
  setPreview(mails);
  setBatchConfirm(confirm);
  setSnapshot(isSnapshot);
  switchMail(index);
 };
 const forRow=(r:typeof rows[number])=>mailFor(lookup(r.code)||{code:r.code,name:r.name,email:r.email,contact:'待提供'},r.unsent.length?r.unsent:r.records,period,dayjs().format('YYYY-MM-DD'),sample);
 const send=()=>{
  if(!batchConfirm||!preview.length)return;
  const currentIds=new Set(confirmed.map(r=>r.id));
  const mails=preview.map(m=>({...m,records:m.records.filter(r=>currentIds.has(r.id)&&r.institution===m.code&&!submitted.has(r.id)&&ready(r))})).filter(m=>m.records.length);
  if(mails.length!==preview.length||mails.some((m,i)=>m.records.length!==preview[i].records.length)){message.warning('清单已变更，请重新生成并预览');setPreview([]);return;}
  const id='YJ-'+dayjs().format('YYYYMMDD-HHmmss-SSS'),at=time();
  setBatches([{id,time:at,period,operator,mails:mails.map(m=>({...m,time:at,updatedAt:at,messageId:id+'-'+m.code,logs:[at+' '+operator+' 确认提交本地批次；未连接邮件通道']}))},...batches]);
  setActiveBatch(id);setPreview([]);setChecked([]);setPage(1);setTab('机构发送进度');
 };
 const refresh=()=>{
  if(!batch)return;
  // No mail connector is present, so an unconfirmed status must remain pending.
  message.info('未取得邮件通道的确定结果，保持当前投递状态');
 };
 const retry=(m:Mail)=>{setRetryMail(m);setRetryAddress(m.email);};
 const confirmRetry=()=>{
  if(!retryMail||!batch||!emailValid(retryAddress))return;
  const m=retryMail,at=time();
  setBatches(batches.map(b=>b.id!==batch.id?b:{...b,mails:b.mails.map(x=>x.code!==m.code?x:{
   ...x,email:retryAddress,status:'发送中',attempts:x.attempts+1,version:x.version+1,time:at,updatedAt:at,failureReason:undefined,
   previousVersions:[...(x.previousVersions||[]),{time:x.time,status:x.status,email:x.email,contact:x.contact,subject:x.subject,body:x.body,version:x.version,records:x.records}],
   logs:[...x.logs,at+' '+operator+' 重试提交本地批次；未连接邮件通道']
  })}));
  setRetryMail(undefined);
 };
 const chartGroup=groups.map(name=>({name,count:filtered.filter(r=>primaryType(r)===name).length})).filter(x=>x.count>0);
 const rank=filter.codes.map(code=>({code,count:filtered.filter(r=>r.institution===code).length})).filter(x=>x.count>0).sort((a,b)=>b.count-a.count).slice(0,4);
 const latestMail=preview[mailIndex];
 const previous=latestMail?.previousVersions?.find(x=>x.version===snapshotVersion);
 const current=latestMail&&previous?{...latestMail,...previous}:latestMail;
 const attachmentRows=attachment(current?.records||[]);
 const previewPages=Math.max(1,Math.ceil(attachmentRows.length/5));
 const previewPage=Math.min(attachmentPage,previewPages);
 const previewStart=(previewPage-1)*5;
 const dataChanged=snapshot&&current?.records.some(r=>{
  const latest=records.find(x=>x.id===r.id);
  return latest&&(latest.conclusion!=='通过'||JSON.stringify(attachment([latest]))!==JSON.stringify(attachment([r])));
 });
 const bodyLines=current?.body.trimEnd().split(/\r?\n/).filter(line=>line.trim())||[];
 const closePreview=()=>setPreview([]);
 const personOptions=Array.from(new Map(confirmed.filter(r=>personKey(r)).map(r=>[personKey(r),{value:personKey(r),label:r.personId+' '+r.person+'（'+displayName(r.institution)+'）'}])).values());
 const setPeople=(values:string[])=>{
  const resolved=values.flatMap(v=>personOptions.some(o=>o.value===v)?[v]:personOptions.filter(o=>o.value.endsWith('|'+v)).map(o=>o.value));
  const unknown=values.filter(v=>!personOptions.some(o=>o.value===v||o.value.endsWith('|'+v)));
  if(unknown.length)message.info('未匹配人员编号：'+unknown.join('、'));
  update({people:Array.from(new Set([...resolved,...unknown.map(v=>'未匹配:'+v)]))});
 };
 const typeOptions=[{label:'全部疑点类型',value:''},...groups.map(g=>({label:g,options:[{label:g,value:g},...Array.from(new Map(confirmed.filter(r=>primaryType(r)===g).map(r=>[r.type,{label:secondaryType(r),value:r.type}])).values())]}))];
 const originalBatch=(r:typeof rows[number])=>batches.find(b=>b.mails.some(m=>m.records.some(x=>r.records.some(y=>y.id===x.id))));
 const columns=[
  {title:'护理机构',dataIndex:'name',width:'23.2%'},
  {title:'疑点记录',width:'10.75%',render:(_:unknown,r:typeof rows[number])=>r.records.length+' 条'},
  {title:'涉及护理人员',dataIndex:'people',width:'14.6%',render:(v:number)=>v+' 人'},
  {title:'收件邮箱',dataIndex:'email',width:'21.8%',render:(v:string)=>v||'待提供'},
  {title:'发送状态',width:'11.4%',render:(_:unknown,r:typeof rows[number])=>{
   const old=originalBatch(r);
   if(r.unsent.length)return <Tag color="blue">待发送</Tag>;
   return old?<Button type="link" onClick={()=>{setActiveBatch(old.id);setTab('机构发送进度')}}>{old.mails.find(m=>m.code===r.code)?.status}</Button>:<Tag>待补充</Tag>;
  }},
  {title:'操作',render:(_:unknown,r:typeof rows[number])=><Button type="link" onClick={()=>{
   const old=originalBatch(r)?.mails.find(m=>m.code===r.code);
   if(!r.unsent.length&&old)previewMails([old],false,true);
   else previewMails([forRow(r)],false);
  }}>预览邮件</Button>}
 ];
 const updated=confirmed.reduce((latest,r)=>r.reviewedAt&&r.reviewedAt>latest?r.reviewedAt:latest,'')||uploadTime;
 return <div className="profiles-page care-page care-warning">
 <ProfilePageHeader
  parents={[{title:'长护险监管',to:CARE}]}
  title="一键预警"
  meta={<span>数据更新时间　{updated}</span>}
 />
 <div className="profiles-body">
 <section className="care-panel care-filter-panel">
  <div className="care-fields">
   <label>统计期间<DatePicker.RangePicker separator="至" allowClear={false} value={filter.period.length?[dayjs(filter.period[0]),dayjs(filter.period[1])]:null} onChange={(_,v)=>update({period:v[0]&&v[1]?v:[]})}/></label>
   <label>护理机构（多选）<Button className="care-institution-picker" aria-label={'已选 '+filter.codes.length+' 家，管理护理机构'} onClick={()=>{setChosen(filter.codes);setSelection(true)}}><span>已选 {filter.codes.length} 家　管理</span><span><DownOutlined/></span></Button></label>
   <label>护理人员编号<Select mode="tags" maxTagCount="responsive" tokenSeparators={[',',' ','\n']} value={filter.people} options={personOptions} onChange={setPeople} placeholder="输入或粘贴编号"/></label>
   <label>护理人员姓名<Select mode="multiple" showSearch maxTagCount="responsive" optionFilterProp="label" value={filter.people} options={personOptions} onChange={people=>update({people})} placeholder="输入姓名或多选"/></label>
   <label>疑点类型<Select value={filter.type} onChange={type=>update({type})} options={typeOptions}/></label>
   <div className="care-filter-actions"><Button onClick={()=>update(defaultFilter)}>重置</Button><Button type="primary" onClick={()=>{setTab('机构发送清单');setChecked(sample?firstPage:[]);setPage(1);scrollToList();message.success('机构发送清单已生成')}}>生成清单</Button></div>
  </div>
 </section>
 <section className="care-panel care-overview">
  <div className="care-section-heading">
   <h2>本次预警概况</h2>
   <span>筛选 {filter.codes.length} 家　·　{filter.codes.length-matchedInstitutions} 家无匹配记录，{matchedInstitutions} 家有确认疑点　｜　收件服务器已接收 {receivedInstitutions} 家，待发送 {waitingCount} 家</span>
  </div>
  {!sample&&filtered.some(r=>!ready(r))&&<Alert style={{marginBottom:12}} type="warning" message="部分确认疑点缺少一级类型、人员编号、发生时间或收件邮箱，待补充后方可生成对应邮件。"/>}
  {filtered.some(r=>!primaryType(r))&&<Alert style={{marginBottom:12}} type="warning" message="存在未确认一级分类的疑点，待明确类别后纳入对应邮件。"/>}
  <div className="warning-metrics">
   <div><span>疑点记录</span><strong>{filtered.length}</strong>条</div>
   <div><span>有疑点的护理机构</span><strong>{matchedInstitutions}</strong>家</div>
   <div><span>涉及护理人员</span><strong>{new Set(filtered.map(personKey).filter(Boolean)).size}</strong>人</div>
   <div><span>待发送机构</span><strong>{waitingCount}</strong>家</div>
  </div>
  <div className="care-two care-charts">
   <div className="care-chart-panel">
    <h3>疑点类型分布<small>按主要疑点类型统计 · 共 {chartGroup.length} 类</small></h3>
    {!chartGroup.length&&<p className="care-muted">暂无匹配疑点</p>}
    {chartGroup.map(x=><button type="button" key={x.name} aria-pressed={chart===x.name} className={'care-chart-row '+(chart===x.name?'selected':'')} onClick={()=>{setChart(chart===x.name?'':x.name);setChecked([]);setPage(1);setTab('机构发送清单')}}><span>{x.name}</span><span className="care-bar"><span style={{width:x.count/Math.max(1,...chartGroup.map(x=>x.count))*100+'%'}}/></span><span>{x.count} 条</span></button>)}
   </div>
   <div className="care-chart-panel">
    <h3>疑点记录较多的护理机构<small>按疑点记录数排序 · 前 {rank.length} 家</small></h3>
    {rank.map(x=><button type="button" key={x.code} aria-pressed={chart===x.code} className={'care-chart-row '+(chart===x.code?'selected':'')} onClick={()=>{setChart(chart===x.code?'':x.code);setChecked([]);setPage(1);setTab('机构发送清单')}}><span>{displayName(x.code)}</span><span className="care-bar"><span style={{width:x.count/Math.max(1,...rank.map(x=>x.count))*100+'%'}}/></span><span>{x.count} 条</span></button>)}
    {!rank.length&&<p className="care-muted">暂无符合筛选条件的护理机构</p>}
   </div>
  </div>
  {chart&&<div className="care-chart-filter" style={{marginTop:12}}><span>当前筛选</span><Tag color="blue">{chartGroup.some(x=>x.name===chart)?chart:displayName(chart)}</Tag><Button type="link" onClick={()=>{setChart('');setChecked([]);setPage(1)}}>取消选择</Button></div>}
 </section>
 <section ref={listRef} className={'care-panel care-list-panel'+(tab==='机构发送进度'?' care-delivery-panel':'')}>
  <Tabs activeKey={tab} onChange={setTab} items={['机构发送清单','机构发送进度','历史发送记录'].map(key=>({key,label:key}))}/>
  <div className="care-list-content">
   {tab==='机构发送清单'&&<>
    <div className="warning-summary">
     <b aria-live="polite">已选 {selected.length} 家机构　·　{selectedCount} 条疑点</b>
     <span>确认后生成 {selected.length?1:0} 个批次、{selected.length} 封独立邮件</span>
     <Button type="link" disabled={!selected.length} onClick={()=>previewMails(selected.map(forRow),false)}>预览智能体生成的邮件</Button>
     <Button type="link" disabled={!available.length} onClick={()=>setChecked(allSelected?[]:available.map(r=>r.code))}>{allSelected?'取消跨页全选':'跨页全选可发机构'}（{available.length} 家）</Button>
    </div>
    <Table className="care-table warning-table" rowKey="code" dataSource={rows} columns={columns}
     rowSelection={{columnTitle:'选择',columnWidth:'6.9%',selectedRowKeys:checked,preserveSelectedRowKeys:true,
      onChange:keys=>setChecked(keys.map(String)),getCheckboxProps:r=>({disabled:!r.unsent.length,'aria-label':'选择'+r.name})}}
     pagination={{current:currentPage,pageSize:10,total:rows.length,position:['none']}} scroll={{x:920}}/>
    <footer className="warning-footer">
     <span>共 {rows.length} 家机构　·　每页 10 家　｜　每家机构仅接收本机构的疑点清单。</span>
     <Pagination current={currentPage} pageSize={10} total={rows.length} onChange={n=>{
      setPage(n);
      listRef.current?.scrollIntoView({block:'start'});
     }} showSizeChanger={false}/>
     <Button type="primary" disabled={!selected.length} onClick={()=>previewMails(selected.map(forRow),true)}>确认发送{selected.length}封邮件</Button>
    </footer>
   </>}
   {tab==='机构发送进度'&&!batch&&<Alert type="info" message="暂无发送批次"/>}
   {tab==='机构发送进度'&&batch&&<>
    <div className="care-delivery">
     <div className="care-batch-meta">
      <strong>批次 {batch.id}　·　{batch.mails.length} 家机构 / {batch.mails.reduce((sum,m)=>sum+m.records.length,0)} 条疑点</strong>
      <div><span>发送时间　{dayjs(batch.time).format('YYYY-MM-DD HH:mm')}</span><span>共 {batch.mails.length} 封独立邮件</span></div>
     </div>
     <div className="care-progress-metrics" aria-live="polite">
      {progressStatuses.map(status=><div key={status} className={status==='提交失败'?'is-failed':''}>
       <span>{status==='已退信'?'退信':status}</span>
       <span>{batch.mails.filter(m=>m.status===status).length}{status==='服务器已接收'?' / '+batch.mails.length:''} 家</span>
      </div>)}
     </div>
     <div className="care-delivery-table">
      <table aria-label="机构发送进度">
       <thead><tr>{['护理机构','疑点记录','邮件状态','状态时间','收件邮箱','最近更新','操作'].map(label=><th key={label}>{label}</th>)}</tr></thead>
       <tbody>{batch.mails.map(m=><tr key={m.code}>
        <td>{m.name}</td><td>{m.records.length} 条</td>
        <td><span className="care-delivery-status" data-status={m.status}>{m.status}</span></td>
        <td title={m.time}>{dayjs(m.time).format('MM-DD HH:mm')}</td>
        <td>{m.email}</td>
        <td title={m.updatedAt}>{dayjs(m.updatedAt).format('MM-DD HH:mm')}</td>
        <td>{canRetry(m)?<button onClick={()=>retry(m)}>重试发送</button>:<button onClick={()=>setLog(m)}>查看投递日志</button>}</td>
       </tr>)}</tbody>
      </table>
     </div>
     <footer>
      <div role="status">{failures.map(m=><div key={m.code}>{m.name} 的{m.failureReason||'投递失败'}，请核对邮箱后重试。</div>)}</div>
      <button onClick={refresh}>刷新投递状态</button>
     </footer>
    </div>
   </>}
   {tab==='历史发送记录'&&<>
    <div className="care-history-filters">
     <label>发送日期<DatePicker.RangePicker onChange={(_,v)=>setHistoryDate(v[0]&&v[1]?v:[])}/></label>
     <label>护理机构<Select allowClear placeholder="全部机构" options={names} onChange={v=>setHistoryInst(v||'')}/></label>
     <label>批次状态<Select allowClear placeholder="全部状态" options={['全部接收','部分退信','部分失败','发送中'].map(value=>({value}))} onChange={v=>setHistoryStatus(v||'')}/></label>
     <Button type="primary" aria-label="查询" onClick={()=>setHistoryQuery({date:historyDate,institution:historyInst,status:historyStatus})}>查询</Button>
    </div>
    <Table className="care-table" rowKey="id" tableLayout="fixed" scroll={{x:1150}} dataSource={batches.filter(b=>(!historyQuery.institution||b.mails.some(m=>m.code===historyQuery.institution))&&(!historyQuery.status||batchStatus(b)===historyQuery.status)&&(!historyQuery.date.length||dayjs(b.time).format('YYYY-MM-DD')>=historyQuery.date[0]&&dayjs(b.time).format('YYYY-MM-DD')<=historyQuery.date[1]))} columns={[
     {title:'批次编号',dataIndex:'id',width:202,render:v=><span className="care-number" title={v}>{v}</span>},
     {title:'发送时间',dataIndex:'time',width:156,render:v=><span className="care-nowrap">{v}</span>},
     {title:'统计期间',dataIndex:'period',width:190},
     {title:'经办人',dataIndex:'operator',width:78},
     {title:'疑点记录',width:90,align:'center',render:(_,b)=>b.mails.reduce((s,m)=>s+m.records.length,0)},
     {title:'接收/应发',width:95,align:'center',render:(_,b)=>b.mails.filter(m=>m.status==='服务器已接收').length+'/'+b.mails.length},
     {title:'退信数',width:80,align:'center',render:(_,b)=>b.mails.filter(m=>m.status==='已退信').length},
     {title:'批次状态',width:110,render:(_,b)=><Tag color={batchStatus(b)==='全部接收'?'green':batchStatus(b)==='发送中'?'blue':'orange'}>{batchStatus(b)}</Tag>},
     {title:'操作',width:100,fixed:'right',render:(_,b)=><Button type="link" onClick={()=>{setActiveBatch(b.id);setTab('机构发送进度')}}>定位批次</Button>}
    ]} pagination={{pageSize:10,simple:true,showSizeChanger:false}} expandable={{expandedRowRender:b=><Table className="care-table" size="small" rowKey="code" dataSource={b.mails} columns={[
     {title:'护理机构',dataIndex:'name'},{title:'投递时间',dataIndex:'time'},{title:'操作人',render:()=>b.operator},
     {title:'投递状态',dataIndex:'status',render:v=><Tag color={v==='服务器已接收'?'green':v==='发送中'?'blue':'red'}>{v}</Tag>},
     {title:'操作记录',render:(_,m)=><Button type="link" onClick={()=>setLog(m)}>查看日志</Button>},
     {title:'邮件快照',render:(_,m)=><Button type="link" onClick={()=>previewMails(b.mails,false,true,b.mails.indexOf(m))}>查看邮件快照</Button>}
    ]} pagination={{pageSize:5,simple:true,showSizeChanger:false}}/>}}/>
    <div className="care-list-return"><Button onClick={()=>setTab('机构发送清单')}>返回清单</Button></div>
   </>}
 </div></section></div>
 <Modal centered className="care-modal" title="选择护理机构" open={selection} width={1000} onCancel={()=>setSelection(false)} onOk={()=>{update({codes:chosen});setSelection(false)}} okText="应用筛选" cancelText="取消"><div className="care-two"><div className="care-dialog-panel"><Tabs items={[{key:'search',label:'搜索勾选',children:<><Input.Search placeholder="机构代码或名称" value={search} onChange={e=>setSearch(e.target.value)}/><div className="care-selection">{roster.filter(x=>(x.code+x.name).includes(search)).map(x=><Checkbox key={x.code} checked={chosen.includes(x.code)} onChange={e=>setChosen(old=>e.target.checked?[...old,x.code]:old.filter(c=>c!==x.code))}>{x.code}　{x.name}</Checkbox>)}</div></>},{key:'paste',label:'批量粘贴',children:<><Input.TextArea rows={7} value={paste} onChange={e=>setPaste(e.target.value)} placeholder="粘贴机构代码或机构全称，每行一家"/><p>输入行数：{paste.split(/\n/).filter(x=>x.trim()).length}</p><Space><Button type="primary" onClick={()=>{const list=paste.split(/\n/).map(x=>x.trim()).filter(Boolean);const uniqueInput=Array.from(new Set(list));const resolved=uniqueInput.map(x=>{const code=roster.find(i=>i.code===x);return code?[code]:roster.filter(i=>i.name===x)});const found=resolved.filter(x=>x.length===1).map(x=>x[0].code);const unique=Array.from(new Set(found));const ambiguous=resolved.filter(x=>x.length>1);setSameNameChoices(ambiguous);setChosen(old=>Array.from(new Set([...old,...unique])));setMatches('已匹配 '+unique.length+'，重复 '+(list.length-uniqueInput.length+found.length-unique.length)+'，同名待选 '+ambiguous.length+'，未匹配 '+resolved.filter(x=>!x.length).length);}}>重新匹配</Button><Button onClick={()=>{setPaste('');setMatches('');setSameNameChoices([])}}>清空输入</Button></Space><p>{matches}</p>{sameNameChoices.map((items,i)=><div key={i}><span>同名待选：</span>{items.map(x=><Checkbox key={x.code} checked={chosen.includes(x.code)} onChange={e=>setChosen(old=>e.target.checked?Array.from(new Set([...old,x.code])):old.filter(c=>c!==x.code))}>{x.code} {x.name}</Checkbox>)}</div>)}</>},{key:'group',label:'常用机构组',children:<>{groupsSaved.map(g=><Button key={g.name} onClick={()=>setChosen(old=>Array.from(new Set([...old,...g.codes])))}>{g.name}</Button>)}<Input placeholder="常用机构组名称" value={groupName} onChange={e=>setGroupName(e.target.value)}/><Button disabled={!groupName||!chosen.length} onClick={()=>{setGroupsSaved(old=>[...old.filter(g=>g.name!==groupName),{name:groupName,codes:chosen}]);setGroupName('');message.success('已保存常用机构组')}}>保存为常用机构组</Button></>} ]}/></div><div className="care-dialog-panel"><div className="care-spread"><h3>已选机构 {chosen.length} 家</h3><Button type="link" onClick={()=>setChosen([])}>全部清空</Button></div><Input.Search placeholder="搜索已选机构" value={selectedSearch} onChange={e=>setSelectedSearch(e.target.value)}/><Table className="care-table" size="small" rowKey="code" dataSource={roster.filter(i=>chosen.includes(i.code)&&(i.name+i.code).includes(selectedSearch))} pagination={{pageSize:6,simple:true,showSizeChanger:false}} columns={[{title:'机构代码',dataIndex:'code'},{title:'机构名称',dataIndex:'name'},{title:'操作',render:(_,i)=><Button type="link" onClick={()=>setChosen(old=>old.filter(c=>c!==i.code))}>移除</Button>}]}/></div></div></Modal>
 <Modal centered className="care-modal care-mail-modal" open={!!current} width={1254} onCancel={closePreview}
  title={<div className="care-mail-head">
   <div className="care-mail-head-main">
    <b>{batchConfirm?'发送前确认':snapshot?'邮件快照':'预览邮件'}</b>
    {snapshot?<span className="care-muted">{previous&&!previous.time?'版本 '+previous.version:current?.time+'　'+current?.status}</span>:
     <span className="care-muted">智能体已自动填写主题、正文及联系人</span>}
    {preview.length>1&&<span className="care-muted" aria-live="polite">｜　{mailIndex+1} / {preview.length}</span>}
    {snapshot&&latestMail?.previousVersions?.length?(
     <Select size="small" aria-label="邮件版本" value={current?.version} onChange={version=>{setSnapshotVersion(version);setAttachmentPage(1)}}
      options={[...latestMail.previousVersions,latestMail].map(v=>({value:v.version,label:'版本 '+v.version}))}/>
    ):null}
    {dataChanged&&<Tag color="orange">数据变更</Tag>}
   </div>
   {preview.length>1&&<Space className="care-mail-head-nav">
    <Button type="link" disabled={!mailIndex} onClick={()=>switchMail(mailIndex-1)}>上一家</Button>
    <Button type="link" disabled={mailIndex===preview.length-1} onClick={()=>switchMail(mailIndex+1)}>下一家 →</Button>
   </Space>}
  </div>}
  footer={<div className="care-footer care-mail-footer">
   <span className="care-muted">{batchConfirm?'仅在本地生成批次，邮件不会发出。本批次共 '+preview.length+' 封邮件，每封附 1 份对应机构的疑点数据表，合计 '+preview.reduce((s,m)=>s+m.records.length,0)+' 条。':''}</span>
   <Space><Button onClick={closePreview}>{snapshot?'关闭':'返回修改'}</Button>
    {batchConfirm&&<Button type="primary" onClick={send}>确认发送 {preview.length} 封邮件</Button>}
   </Space>
  </div>}>
  {current&&<div ref={mailContent} key={current.code} className="care-mail-content">
   <div className="care-mail-meta">
    <div className="care-mail-meta-row">
     <span className="care-mail-meta-label">收件人</span>
     <span className="care-mail-meta-value">{recipientLine(current)}</span>
     {emailValid(current.email)?<Tag color="green">地址格式正确</Tag>:<Tag color="orange">地址待核对</Tag>}
    </div>
    <div className="care-mail-meta-row"><span className="care-mail-meta-label">邮件主题</span><span className="care-mail-meta-value">{current.subject}</span></div>
   </div>
   <div className="care-mail-body">{bodyLines.map((line,i)=>
    <p key={i} className={line.startsWith('浦东新区医保中心')||(i===bodyLines.length-1&&/^20\d{2}[- 年]/.test(line))?'care-mail-sign':''}>{line}</p>
   )}</div>
   <div className="care-mail-attachment-card">
    <div className="care-mail-file">
     <span className="care-file-icon">XLSX</span>
     <div className="care-mail-attachment-text">
      <b>附件　{attachmentName(current)}</b>
      <span className="care-muted">仅含本机构数据　·　{current.records.length} 条记录　·　6 个字段</span>
     </div>
    </div>
    <Space>
     <Button type="link" onClick={()=>download(current.records,attachmentName(current))}>下载附件</Button>
     <Button type="link" aria-expanded={attachmentOpen} onClick={()=>setAttachmentOpen(v=>!v)}>
      {attachmentOpen?'收起预览':'展开预览'}{attachmentOpen?<UpOutlined/>:<DownOutlined/>}
     </Button>
    </Space>
   </div>
   {attachmentOpen&&<>
    <div className="care-spread care-mail-preview-head">
     <b>附件预览</b>
     <Space>
      <span className="care-muted" aria-live="polite">{attachmentRows.length?'第 '+(previewStart+1)+'–'+Math.min(previewStart+5,attachmentRows.length)+' 条，共 '+attachmentRows.length+' 条':'共 0 条'}</span>
      {previewPage>1&&<Button type="link" onClick={()=>setAttachmentPage(previewPage-1)}>上一页</Button>}
      {previewPage<previewPages&&<Button type="link" onClick={()=>setAttachmentPage(previewPage+1)}>下一页 →</Button>}
     </Space>
    </div>
    <Table className="care-table" size="small" rowKey={(_,i)=>String(i)}
     dataSource={attachmentRows.slice(previewStart,previewStart+5)}
     columns={Object.keys(attachmentRows[0]||{}).map((key,i)=>({title:key,dataIndex:key,width:['20%','13%','13%','20%','16%','18%'][i]}))}
     pagination={false} scroll={{x:960}}/>
   </>}
  </div>}
 </Modal>
 <Modal centered className="care-modal" title="投递日志" open={!!log} onCancel={()=>setLog(undefined)} footer={null}>{log&&<><Descriptions column={1} items={[{key:'1',label:'邮件标识',children:log.messageId},{key:'2',label:'邮件状态',children:log.status},{key:'3',label:'尝试次数',children:log.attempts},{key:'4',label:'收件邮箱',children:log.email},{key:'5',label:'接收时间',children:log.acceptedAt||'—'},{key:'6',label:'失败原因',children:log.failureReason||'—'}]}/>{log.logs.map((s,i)=><p key={i}>{s}</p>)}</>}</Modal>
 <Modal centered className="care-modal" title="重试发送" open={!!retryMail} onCancel={()=>setRetryMail(undefined)} onOk={confirmRetry} okText="确认重试" cancelText="取消" okButtonProps={{disabled:!emailValid(retryAddress)}} width={800}>{retryMail&&<>
 <Button type="link" onClick={()=>setLog(retryMail)}>查看投递日志</Button>
 <Alert type="warning" message={retryMail.failureReason||'投递失败原因待确认'}/>
 <Descriptions column={1} items={[{key:'1',label:'护理机构',children:retryMail.name},{key:'2',label:'收件邮箱',children:<Input value={retryAddress} onChange={e=>setRetryAddress(e.target.value)}/>},{key:'3',label:'邮件主题',children:retryMail.subject}]}/>
 <div className="care-mail">{retryMail.body}</div><Table size="small" rowKey={(_,i)=>String(i)} dataSource={attachment(retryMail.records)} columns={Object.keys(attachment(retryMail.records)[0]||{}).map(key=>({title:key,dataIndex:key}))} pagination={{pageSize:5,simple:true,showSizeChanger:false}} scroll={{x:700}}/>
 </>}</Modal>
 </div>;
}
