import dayjs from 'dayjs';
import * as XLSX from 'xlsx';
import {matchType,maskName,groups,getType,RecordItem,Source} from './model';

export type Row = Record<string,unknown>;
export type RowError={row:number;column:string;reason:string};
export type Sheet={
 name:string;category:string;rows:Row[];rowNumbers:number[];dateField:string;dates:string[];rowFiles?:string[];
 period?:[string,string];periodCandidates:[string,string][];errors:RowError[];validRows:Row[];validIndexes:number[];
};
export type Imported={name:string;rulesOnly?:boolean;status:string;reason:string;sheets:Sheet[];unknownCount?:boolean;archive?:string};

const dateFields=['业务日期','服务日期','实际服务日期','结算日期','评估日期','签到日期','实际签到日期','业务发生日期','发生日期','服务日','结算日','评估日'];
const periodFields=['所属期','统计期间','统计期'];
const stringValue=(value:unknown)=>String(value??'').trim();
export function validDate(value:unknown):string {
 if(value instanceof Date)return dayjs(value).isValid()?dayjs(value).format('YYYY-MM-DD'):'';
 const text=stringValue(value);
 if(!text)return '';
 const match=text.match(/^(\d{4})[-/.年](\d{1,2})[-/.月](\d{1,2})(?:日|$|[ T])/);
 if(!match)return '';
 const [,y,m,d]=match;
 const date=dayjs(new Date(Number(y),Number(m)-1,Number(d)));
 return date.isValid()&&date.year()===Number(y)&&date.month()+1===Number(m)&&date.date()===Number(d)?date.format('YYYY-MM-DD'):'';
}
function parsePeriod(value:unknown):[string,string]|undefined{
 const text=stringValue(value);
 const parts=text.match(/\d{4}[-/.年]\d{1,2}[-/.月]\d{1,2}/g);
 if(parts?.length===2){
  const a=validDate(parts[0]),b=validDate(parts[1]);if(a&&b&&a<=b)return [a,b];
 }
 const month=text.match(/^(\d{4})[-/.年](\d{1,2})月?$/);
 if(month&&Number(month[2])>=1&&Number(month[2])<=12){
  const d=dayjs(new Date(Number(month[1]),Number(month[2])-1,1));
  return [d.format('YYYY-MM-DD'),d.endOf('month').format('YYYY-MM-DD')];
 }
 return undefined;
}
const fieldsFor=(rows:Row[])=>Array.from(new Set(rows.flatMap(row=>Object.keys(row))));
export const rowType=(row:Row,sheetName:string)=>matchType(row['疑点类型编号']||row['市级原编号']||row['二级疑点类型']||row['疑点类型']||sheetName);
export const importCategories=['疑点数据','基础数据','待指定'];
export function classifySheet(file:string,name:string,rows:Row[]):string{
 const fields=fieldsFor(rows);
 if(fields.includes('规则编号')&&fields.some(f=>/条件|规则/.test(f))||/规则库|排除规则/.test(file.split('/').pop()||'')||/规则库|排除规则/.test(name))return '规则数据';
 if(fields.some(f=>['疑点类型','疑点类型编号','市级原编号','二级疑点类型'].includes(f))||/疑点数据|市级疑点|疑点表/.test(file+name)||matchType(name))return '疑点数据';
 if(fields.some(f=>['任务号','服务流水','签到记录编号','服务确认单号','评估编号','住院流水','护理记录编号'].includes(f))||/护理服务签到表|服务确认单|服务结算表|机构人员档案|评估记录/.test(file+name))return '基础数据';
 return '待指定';
}
export function validateSheet(name:string,category:string,rows:Row[],rowNumbers=rows.map((_,i)=>i+2),rowFiles?:string[]):Sheet{
 const fields=fieldsFor(rows);
 const dateField=dateFields.find(f=>fields.includes(f))||'';
 const periodField=periodFields.find(f=>fields.includes(f));
 const periods=!periodField?[]:rows.map(r=>parsePeriod(r[periodField])).filter((v):v is [string,string]=>!!v);
 const distinct=Array.from(new Set(periods.map(p=>p.join('|'))));
 const period=distinct.length===1?periods[0]:undefined;
 const periodCandidates=distinct.map(value=>value.split('|') as [string,string]);
 const errors:RowError[]=[];
 const validIndexes:number[]=[];
 rows.forEach((row,i)=>{
  const before=errors.length;
  if(category==='待指定')errors.push({row:rowNumbers[i],column:'工作表类别',reason:'类型不明，请指定类型后重新校验'});
  if(category==='疑点数据'){
   if(!rowType(row,name))errors.push({row:rowNumbers[i],column:'疑点类型',reason:'无法识别文档规定的疑点类型'});
   if(!validDate(row[dateField])&&!parsePeriod(periodField?row[periodField]:undefined)&&!period)errors.push({row:rowNumbers[i],column:dateField||'业务日期/所属期',reason:'无法归期，请修正日期或所属期'});
  }
  if(errors.length===before)validIndexes.push(i);
 });
 const dates=rows.map(row=>validDate(row[dateField])).filter(Boolean).sort();
 return {name,category,rows,rowNumbers,rowFiles,dateField:dateField||periodField||'',dates,period,periodCandidates,errors,validIndexes,validRows:validIndexes.map(i=>rows[i])};
}
export function validateFile(file:Imported):Imported{
 if(!file.sheets.length)return file;
 const valid=file.sheets.reduce((n,s)=>n+s.validRows.length,0);
 const errors=file.sheets.flatMap(s=>s.errors.map(e=>s.name+' 第'+e.row+'行 '+e.column+'：'+e.reason));
 const empty=file.sheets.filter(s=>!s.rows.length).map(s=>s.name+' 无可导入记录');
 return {...file,status:valid===0?'失败':errors.length||empty.length?'部分成功':'成功',reason:[...empty,...errors].join('；')};
}
export function parseWorkbook(name:string,bytes:ArrayBuffer|Uint8Array):Imported{
 try{
  const book=XLSX.read(bytes,{type:'array',cellDates:true});
  const sheets=book.SheetNames.map(sheetName=>{
   // Read original row positions and preserve text identifiers (including leading zeroes).
   const table=book.Sheets[sheetName];
   const rows=XLSX.utils.sheet_to_json<Row>(table,{defval:'',raw:false});
   const typedRows=XLSX.utils.sheet_to_json<Row>(table,{defval:'',raw:true});
   for(let i=0;i<rows.length;i++){
    for(const [field,value] of Object.entries(typedRows[i]||{}))if(value instanceof Date)rows[i][field]=dayjs(value).format(/时间|时点/.test(field)?'YYYY-MM-DD HH:mm:ss':'YYYY-MM-DD');
   }
   const rowNumbers=rows.map((row,i)=>Number((row as Row & {__rowNum__?:number}).__rowNum__??i+1)+1);
   const category=classifySheet(name,sheetName,rows);
   if(category==='规则数据')return;
   return validateSheet(sheetName,category,rows,rowNumbers);
  }).filter((sheet):sheet is Sheet=>!!sheet);
  if(!sheets.length&&book.SheetNames.length)return {name,sheets:[],status:'跳过',rulesOnly:true,reason:'系统使用内置规则'};
  return validateFile({name,sheets,status:'失败',reason:'无可导入工作表'});
 }catch{return {name,sheets:[],status:'失败',reason:'无法读取文件或工作表'};}
}
export function mergeRetriedFile(previous:Imported,replacement:Imported):Imported{
 if(previous.status!=='部分成功'||!replacement.sheets.length)return replacement;
 const sheets=[...replacement.sheets];
 for(const old of previous.sheets){
  const index=sheets.findIndex(s=>s.name===old.name);
  if(index<0){if(old.validRows.length)sheets.push({...old,rowFiles:old.rows.map((_,i)=>old.rowFiles?.[i]||fileKey(previous))});continue;}
  const fresh=sheets[index];
  // Full re-uploads supersede the old sheet. For a repair subset, retain
  // valid rows from the previous sheet and deduplicate using explicit IDs
  // (or identical rows), never the row position alone.
  if(fresh.rows.length>=old.rows.length)continue;
  const key=(row:Row)=>stringValue(row['记录编号']||row['疑点标识']||row['业务编号']||row['任务号']||row['服务流水'])||JSON.stringify(row);
  const repaired=new Set(fresh.rows.map(key));
  const kept=old.rows.map((row,i)=>({row,i})).filter(x=>!repaired.has(key(x.row)));
  sheets[index]=validateSheet(fresh.name,fresh.category,[...kept.map(x=>x.row),...fresh.rows],[...kept.map(x=>old.rowNumbers[x.i]),...fresh.rowNumbers],[...kept.map(x=>old.rowFiles?.[x.i]||fileKey(previous)),...fresh.rows.map((_,i)=>fresh.rowFiles?.[i]||fileKey(replacement))]);
 }
 return validateFile({...replacement,sheets});
}
export const fileKey=(file:Imported)=>file.archive?file.archive+' / '+file.name:file.name;
export const counts=(files:Imported[])=>files.reduce((sum,f)=>sum+f.sheets.reduce((n,s)=>n+s.validRows.length,0),0);
export const failedRows=(file:Imported)=>file.sheets.length?file.sheets.reduce((n,s)=>n+s.rows.length-s.validRows.length,0):file.status==='跳过'?0:'未知';
export function identifyPeriod(files:Imported[]){
 const sheets=files.flatMap(f=>f.sheets.filter(s=>s.category!=='规则数据'&&s.category!=='待指定'));
 const explicit=sheets.filter(s=>s.category==='疑点数据').flatMap(s=>s.periodCandidates||[]);
 const unique=Array.from(new Set(explicit.map(p=>p.join('|'))));
 const dates=sheets.flatMap(s=>s.dates).sort();
 if(unique.length>1||unique.length===1&&sheets.some(s=>s.category==='疑点数据'&&s.dates.some(d=>d<explicit[0][0]||d>explicit[0][1])))return {basis:'期间冲突',period:[] as string[],candidates:explicit};
 if(unique.length===1)return {basis:'所属期',period:[...explicit[0]],candidates:explicit};
 if(dates.length)return {basis:'根据明细推算',period:[dates[0],dates[dates.length-1]],candidates:[]};
 return {basis:'无法识别',period:[] as string[],candidates:[]};
}
const identityFields=['任务号','服务流水','服务确认单号','签到记录编号','护理记录编号','评估编号','住院流水','业务编号','记录编号'];
const identifiers=(row:Row)=>identityFields.map(key=>[key,stringValue(row[key])] as const).filter(([,value])=>value);
const org=(row:Row)=>stringValue(row['机构代码']||row['护理机构代码']||row['机构名称']||row['护理机构']);
const source=(file:Imported,sheet:Sheet,index:number):Source=>({file:sheet.rowFiles?.[index]||fileKey(file),sheet:sheet.name,row:sheet.rowNumbers[index],values:sheet.rows[index]});
export function buildImportedRecords(files:Imported[],previous:RecordItem[]):RecordItem[]{
 const original:RecordItem[]=[];
 const base:Source[]=files.flatMap(f=>f.sheets.filter(s=>s.category==='基础数据').flatMap(s=>s.validIndexes.map(i=>source(f,s,i))));
 for(const f of files){
  for(const s of f.sheets.filter(s=>s.category==='疑点数据')){
   for(const i of s.validIndexes){
    const row=s.rows[i],type=rowType(row,s.name),identities=identifiers(row);
    const institution=org(row);
    const institutionLabel=stringValue(row['机构名称']||row['护理机构'])||institution||'待补充';
    const explicitNumber=stringValue(row['记录编号']||row['疑点标识']);
    const number=explicitNumber||identities[0]?.[1]||'';
    const detailDate=validDate(row[s.dateField]);
    const rowPeriod=periodFields.map(field=>parsePeriod(row[field])).find(Boolean)||s.period;
    const date=detailDate||rowPeriod?.[0]||'';
    const dateEnd=detailDate?undefined:rowPeriod?.[1];
    const from=stringValue(row['服务开始时间']||row['实际签到时间']||row['签到时间']);
    const to=stringValue(row['服务结束时间']||row['签退时间']||row['签出时间']);
    const actualPoint=stringValue(row['实际签到时间']||row['发生时间']);
    const occurrence=stringValue(row['发生时间或周期']||row['统计期']||row['所属期'])||(dateEnd?date+' 至 '+dateEnd:from&&to?date+' '+from+' 至 '+to:type==='03'&&actualPoint?date+' '+actualPoint:['06','08'].includes(type)?date:'');
    const id=number?[institution,type,number,...(explicitNumber?[]:[date])].join('|'):[fileKey(f),s.name,s.rowNumbers[i]].join('|');
    const candidates=identities.length?base.filter(b=>identities.some(([key,value])=>stringValue(b.values[key])===value)&&(!institution||!org(b.values)||org(b.values)===institution)): [];
    const unique=candidates.length===1?candidates[0]:undefined;
    const missing=[
     !number?'业务编号':'',
     !institution?'机构代码或名称':'',
     !date?'业务日期':'',
     !candidates.length?'关联基础数据':candidates.length>1?'唯一关联依据':'',
     '业务发生时适用的规则版本及条件核验依据'
    ].filter(Boolean).join('、');
    const explicitPrimary=stringValue(row['一级疑点类型']||row['疑点类型']);
    original.push({id,type,institution:institution||'待补充',institutionLabel,date,dateEnd,occurrence,
      person:maskName(row['护理人员姓名']||row['护理人员']||row['评估人员']),personId:stringValue(row['护理人员编号']||row['评估人员编号'])||'—',
      object:maskName(row['服务对象']),businessNumber:number||undefined,origin:true,category:'待补数据',
      summary:'缺少 '+missing,missing,source:source(f,s,i),supplement:unique,candidates,
      primaryType:groups.includes(explicitPrimary)?explicitPrimary:undefined,
      secondaryType:type==='01'?'单次服务时长不足':type==='17-1'?'周结算时长超限':getType(type).label});
   }
  }
 }
 // A base-only record can be a candidate only where the document provides
 // an explicit threshold and the actual values can be read. Without a
 // verified policy version, keep the candidate in pending data.
 const parseClock=(value:unknown)=>{
  const text=stringValue(value);
  const match=text.match(/(?:^|[ T])(\d{1,2}):(\d{2})(?::(\d{2}))?$/);
  if(!match)return undefined;
  const hours=Number(match[1]),minutes=Number(match[2]),seconds=Number(match[3]||0);
  return hours<24&&minutes<60&&seconds<60?hours*60+minutes+seconds/60:undefined;
 };
 for(const item of base){
  const row=item.values,identities=identifiers(row),institution=org(row);
  if(!institution||!identities.length)continue;
  const date=dateFields.map(f=>validDate(row[f])).find(Boolean);
  if(!date)continue;
  const actualStart=parseClock(row['实际签到时间']||row['签到时间']);
  const end=parseClock(row['签退时间']||row['签出时间']);
  const actualNight=parseClock(row['实际签到时间']);
  let type='',summary='',occurrence='';
  if(row['记录状态']==='有效'&&actualStart!==undefined&&end!==undefined&&end>=actualStart&&end-actualStart<60){
   type='01';summary='基础记录显示单次打卡 '+Number((end-actualStart).toFixed(2))+' 分钟；需核验适用规则、有效记录及更正关系';
   occurrence=date+' '+stringValue(row['实际签到时间']||row['签到时间'])+' 至 '+stringValue(row['签退时间']||row['签出时间']);
  }else if((row['机构类别']==='居家护理'||row['机构类型']==='居家护理')&&actualNight!==undefined&&(actualNight>=23*60||actualNight<=5*60)){
   type='03';summary='实际签到时间 '+stringValue(row['实际签到时间'])+' 落入文档夜间核查范围；需核验适用版本、排班及补录';
   occurrence=date+' '+stringValue(row['实际签到时间']);
  }
  if(!type)continue;
  const already=original.some(r=>r.type===type&&r.institution===institution&&identities.some(([key,value])=>String(r.source?.values[key]??'')===value));
  if(already)continue;
  const number=identities[0][1];
  original.push({id:[institution,type,number,date].join('|'),type,institution,institutionLabel:stringValue(row['机构名称']||row['护理机构'])||institution,
    date,occurrence,person:maskName(row['护理人员姓名']||row['护理人员']),personId:stringValue(row['护理人员编号'])||'—',object:maskName(row['服务对象']),
    businessNumber:number,origin:false,category:'待补数据',summary,missing:'实际适用规则版本、有效业务记录及完整核验依据',supplement:item,candidates:[item]});
 }
 // Preserve confirmed decisions on an unchanged re-run; do not count duplicate
 // input records twice. A conflicting duplicate remains a pending data item.
 const dedup=new Map<string,RecordItem>();
 for(const r of original){
  const existing=dedup.get(r.id);
  if(!existing){dedup.set(r.id,r);continue;}
  if(JSON.stringify(existing.source?.values)!==JSON.stringify(r.source?.values)){
   dedup.set(r.id,{...existing,missing:'重复标识对应多条不一致记录',summary:'重复标识对应多条不一致记录',candidates:[...(existing.candidates||[]),r.source!]});
  }
 }
 return [...dedup.values()].map(r=>{
  const old=previous.find(x=>x.id===r.id&&x.origin===r.origin&&JSON.stringify(x.source?.values)===JSON.stringify(r.source?.values)&&JSON.stringify(x.supplement?.values)===JSON.stringify(r.supplement?.values)&&JSON.stringify(x.candidates)===JSON.stringify(r.candidates));
  return old?{...r,conclusion:old.conclusion,remark:old.remark,savedAt:old.savedAt,reviewedAt:old.reviewedAt,reviewer:old.reviewer,reviewHistory:old.reviewHistory,originalCategory:old.originalCategory}:r;
 });
}
