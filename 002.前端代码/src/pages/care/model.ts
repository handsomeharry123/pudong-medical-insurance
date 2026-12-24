import {institutions as registry} from '../home/regulator/data';
import requirements from './requirements.json';
export const CARE = '/app/modules/care';
export const categories = ['疑似误报','新增线索','待补数据'] as const;
export type Category = typeof categories[number];
export const groups = ['服务时长异常','签到行为异常','服务记录异常','服务结算异常','就医与服务时间冲突'];

// The document establishes the five primary categories, but does not provide
// a complete mapping from city-level numbers to those categories.
const documentedGroups: Record<string,string> = {'01':groups[0],'03':groups[1]};
export const types = requirements.types.flatMap(([name, fields, method]) => {
 const code = name.slice(0,2);
 const entry = {id:code,label:name.slice(2),fields,method,group:documentedGroups[code]||''};
 if(code==='05') return [{...entry,id:'05-1',label:'有签到无服务确认'},{...entry,id:'05-2',label:'有服务确认无签到'}];
 if(code==='17') return [{...entry,id:name.startsWith('172')?'17-1':'17-2'}];
 return [entry];
});
// Short names are the headings immediately preceding each example in the
// document's exclusion-rule table.
const ruleNames:Record<string,string>={
 '01-1':'服务不足60分钟','02':'签到、签退位置相同','03':'深夜签到','04-1':'住院期间结算护理费',
 '05-1':'有签到，找不到确认单','05-2':'有确认单，找不到签到','06':'日服务时长达9小时',
 '07-2':'原评估到期，新结果未生效','07-3':'新结论已生效，仍看旧日期','08':'评估员一天上门超过10次',
 '10-1':'软件和集体评审等级不同','12-1':'ZT为1且没有签到','14-1':'同一户被当成两户',
 '14-2':'两户间隔不超过2分钟','19-1':'编号不同，可能是同一人','19-2':'上午签到错配下午结算'
};
export const rules = requirements.rules.map(([example,condition])=>{
 const [id,description]=example.split('  ');
 return {id,name:ruleNames[id],example,description,condition};
});
// Keep the 50-institution warning sample, using the analysis registry for identity.
export const institutions = ['护理院','养老内设']
 .flatMap(category=>registry.filter(inst=>inst.category===category))
 .slice(0,50).map(({code,name},i)=>({
 code,name,
 email:'hl'+String(i+1).padStart(3,'0')+'@example.org',
 contact:'待提供'
}));
export type Source = {file:string;sheet:string;row:number;values:Record<string,unknown>};
export type Comparison = [string,string,string];
export type RecordItem = {
 id:string; type:string; institution:string; institutionLabel?:string; date:string; person:string; personId:string; object:string;
 origin:boolean; dateEnd?:string; category?:Category; rule?:string; summary:string; conclusion?:'通过'|'不通过'; remark?:string; reviewer?:string;
 reviewedAt?:string; savedAt?:string; source?:Source; supplement?:Source; candidates?:Source[]; correctionReason?:string;
 example?:'duration'|'night'|'duration-correction'|'night-correction'|'split-duration'|'missing-location'|'rule-example';
 comparison?:Comparison[]; primaryType?:string; secondaryType?:string; occurrence?:string; businessNumber?:string;
 exampleDetails?:Record<string,string>; exampleReference?:string; evidence?:string; missing?:string; originalCategory?:Category; reviewHistory?:{conclusion:string;remark:string;reviewer:string;time:string;reason?:string}[];
};
export const pending = (r:RecordItem)=>!r.conclusion;
export const getType = (id:string)=>types.find(t=>t.id===id) || {id,label:id?('市级原编号 '+id):'疑点类型待确认',fields:'待提供',method:'核对方式待确认。',group:''};
export const institutionName = (id:string)=>institutions.find(x=>x.code===id)?.name || id;
export const recordInstitution = (r:RecordItem)=>r.institutionLabel||institutionName(r.institution);
export const primaryType = (r:RecordItem)=>r.primaryType || getType(r.type).group;
export const secondaryType = (r:RecordItem)=>r.secondaryType || (r.type==='01'?'单次服务时长不足':r.type==='17-1'?'周结算时长超限':getType(r.type).label);
export const maskName=(value:unknown)=>{
 const name=String(value??'').trim();
 if(!name||name==='—')return '—';
 if(name.includes('*'))return name;
 return name.length===1?'*':name[0]+'*'+(name.length>2?name.at(-1):'');
};
export function matchType(value:unknown):string {
 const raw=String(value??'').trim();
 const text=/^\d$/.test(raw)?raw.padStart(2,'0'):raw;
 const exact=types.find(t=>text===t.id||text===t.label||text===t.id+' '+t.label||text===t.id+t.label);
 if(exact)return exact.id;
 if(text==='单次服务时长不足'||text==='单次服务不足60分钟')return '01';
 if(text==='周结算时长超限')return '17-1';
 if(text==='有签到无确认')return '05-1';
 if(text==='有确认无签到')return '05-2';
 return ['09','13','16'].includes(text)?text:'';
}

// Only examples present in sections 1.4 and 1.12 are represented here.
// IDs and a common year/institution are demonstration identifiers, not source facts.
const exampleBase={institution:institutions[0].code,person:'张*华',personId:'000137',object:'李*芳',origin:true};
export const initialRecords:RecordItem[]=[
 {...exampleBase,id:'SL-01',businessNumber:'QR-20261218-001',type:'01',date:'2026-12-18',category:'待补数据',occurrence:'12-18 08:10 至 08:38',example:'duration',exampleReference:'相应原始记录',summary:'填报60分钟，打卡28分钟，相差32分钟。',comparison:[
  ['签到时间','08:10','08:10'],['签出时间','08:38','08:38'],['打卡时长','28分钟','28分钟'],['填报时长','60分钟','60分钟']
 ]},
 {...exampleBase,id:'SL-03',type:'03',institution:institutions[1].code,person:'李*梅',object:'陈*兰',businessNumber:'QD-20261217-002',date:'2026-12-17',category:'待补数据',occurrence:'12-17 23:16',example:'night',exampleReference:'相应原始记录',summary:'12月17日23:16签到，命中规则3。',comparison:[
  ['签到日期','2026-12-17','2026-12-17'],['签到时间','23:16','23:16'],['机构类型','居家护理机构','居家护理机构'],['签到方式','移动端签到','移动端签到'],['数据来源','市级疑点表','护理服务签到表']
 ]},
 {...exampleBase,id:'SL-01-1',object:'周*兰',type:'01',date:'2026-12-18',category:'疑似误报',rule:'01-1',example:'duration-correction',exampleReference:'服务签到及服务时长，01-1',summary:'原记录50分钟；更正后有效时段08:30至09:30，单次60分钟，仅结算一次。',comparison:[
  ['签到时间','08:30','08:30'],['签退时间','09:20','09:30'],['单次服务时长','50分钟','60分钟'],['记录状态','原记录已作废','更正记录有效'],['机构、老人和护理员','一致','一致'],['结算次数','按原记录计时','1次']
 ]},
 {...exampleBase,id:'SL-03-P',object:'孙*华',type:'03',date:'2026-12-17',category:'疑似误报',rule:'03',example:'night-correction',exampleReference:'服务签到及服务时长，03',summary:'实际签到15:00，23:30为上传时间。',comparison:[
  ['疑点表显示时间','23:30','23:30 为上传时间'],['实际签到时间','23:30','15:00'],['上传时间','按签到时间取数','23:30']
 ]},
 {...exampleBase,id:'SL-01-2',object:'赵*梅',type:'01',date:'2026-12-18',category:'待补数据',example:'split-duration',exampleReference:'相应原始记录',summary:'两次有效打卡分别为50分钟和80分钟，合并计时适用条件待确认。',missing:'合并计时的适用条件',comparison:[
  ['有效打卡1','单次不足60分钟','50分钟'],['有效打卡2','分次统计','80分钟'],['合并计时适用条件','分次统计','同日两次打卡，共 130 分钟']
 ]},
 {...exampleBase,id:'SL-02',object:'钱*明',exampleDetails:{签到经度:'0.000000',签退经度:'0.000000',坐标精度:'小数点后 6 位',定位时间:'08:30 / 09:30',采集方式:'移动端 GPS',定位状态:'签到、签退均失败'},type:'02',date:'2026-12-18',category:'待补数据',example:'missing-location',exampleReference:'相应原始记录',summary:'两次定位失败，需补充定位日志。',missing:'原始定位日志、坐标精度及采集方式',comparison:[
  ['签到定位','经度 0.0000','定位失败'],['签退定位','经度 0.0000','定位失败'],['定位日志','两次坐标相同','GPS-1218-02，设备定位超时']
 ]},
 // This is the document's 28-minute example presented as a base-only record,
 // to demonstrate the explicitly required new-lead review workflow.
 {...exampleBase,id:'SL-NEW-01',type:'01',date:'2026-12-18',origin:false,category:'新增线索',example:'duration',occurrence:'12-18 08:10 至 08:38',exampleReference:'相应原始记录',summary:'基础数据中单次打卡28分钟，命中单次服务不足60分钟。',comparison:[
  ['签到时间','未列入原清单','08:10'],['签出时间','未列入原清单','08:38'],['打卡时长','未列入原清单','28分钟'],['填报时长','未列入原清单','60分钟']
 ]}
];
// The remaining exclusion-rule examples describe situations to investigate.
// They provide candidate evidence, not a confirmed finding that every
// exclusion condition has been met. Keep them pending until reviewed.
const additionalExamples:{
 id:string;type:string;rule:string;date:string;object:string;summary?:string;exampleDetails?:Record<string,string>;comparison:Comparison[];missing:string;
}[]=[
 {id:'SL-02-P',object:'吴*芳',exampleDetails:{坐标精度:'小数点后 6 位',定位时间:'10:00 / 11:00',采集方式:'移动端 GPS',定位状态:'两次均返回坐标'},
  type:'02',rule:'02',date:'2026-12-18',comparison:[
  ['签到经度','121.5235','121.523461'],['签退经度','121.5235','121.523464'],['纬度','导出值相同','31.231152 / 31.231154'],['定位状态','签到、签退位置相同','设备返回两组坐标']
 ],missing:'原始定位精度、两次定位成功日志'},
 {id:'SL-04-1',summary:'护理服务和结算均发生在同名人员住院期间。护理与住院记录中的参保人编号不同，疑点表可能误关联了两位老人。',
  object:'王*琴',exampleDetails:{参保人唯一编号:'CB-001862',住院人编号:'CB-007513',入院时间:'2026-12-16 14:20',出院时间:'2026-12-20 10:00',
  服务起止:'2026-12-18 09:00 至 10:00',结算时间:'2026-12-18 11:15'},
  type:'04',rule:'04-1',date:'2026-12-18',comparison:[
  ['姓名','王*琴','王*琴'],['参保人编号','按姓名关联','护理 CB-001862，住院 CB-007513'],
  ['服务时段','住院期间结算','12月18日 09:00 至 10:00'],['住院时段','12月16日至20日','同名人员住院，编号与服务对象不同']
 ],missing:'服务对象本人的住院流水及同名人员身份核验凭证'},
 {id:'SL-05-1',object:'陆*莲',exampleDetails:{服务时段:'11-01 09:00 至 10:00',任务及确认时限:'RW-1101-01，次日确认'},
  type:'05-1',rule:'05-1',date:'2026-11-01',comparison:[
  ['服务签到','11月1日','11月1日'],['服务确认单','当天未找到','11月2日'],['任务及确认时限','仅按自然日匹配','RW-1101-01，次日 10:30 确认']
 ],missing:'同一任务、机构、老人、护理员、服务时段及确认时限'},
 {id:'SL-05-2',object:'陆*莲',exampleDetails:{任务号:'RW-1101-01',服务日:'2026-11-01',签到签退时段:'09:00 至 10:00'},
  type:'05-2',rule:'05-2',date:'2026-11-01',comparison:[
  ['确认单日期','11月2日','11月2日'],['服务日','11月2日','11月1日'],['签到签退时段','当天未找到','11月1日 09:00 至 10:00']
 ],missing:'确认单与同一任务有效签到签退、机构、老人及护理员对应关系'},
 {id:'SL-06',object:'许*珍',type:'06',rule:'06',date:'2026-12-18',comparison:[
  ['日汇总时长','10小时','10小时'],['疑似重复服务','一笔2小时出现两次','流水 FW-1218-06 在汇总中出现两次'],['去重后时长','含重复记录 10 小时','确认重复后8小时']
 ],missing:'全天明细与重复服务流水是否为同一笔'},
 {id:'SL-07-2',object:'张*梅',exampleDetails:{结算等级:'3级'},
  type:'07',rule:'07-2',date:'2026-07-05',comparison:[
  ['原评估有效期截止','6月30日','6月30日'],['期末申请日','按原有效期判断','6月20日'],['服务结算日','7月5日','7月5日'],['新结论生效状态','原评估已到期','7月5日仍在评估中']
 ],missing:'实际申请、评估状态、新结论生效时间、结算等级及当时规定'},
 {id:'SL-07-3',object:'陈*平',exampleDetails:{期末申请日:'6月25日',结算等级:'4级'},
  type:'07',rule:'07-3',date:'2026-07-15',comparison:[
  ['原评估有效期截止','6月30日','6月30日'],['新结论生效日','沿用原有效期','7月10日'],['服务日','7月15日','7月15日'],['结算等级','按原评估结算','4级']
 ],missing:'新结论有效期及结算等级'},
 {id:'SL-08',object:'胡*萍',exampleDetails:{任务状态:'12 项已完成',参与角色:'主评估员'},
  type:'08',rule:'08',date:'2026-12-18',comparison:[
  ['集中录入时间','周二','周二'],['原统计次数','12次','周一 6 次，周二 6 次'],['周一/周二到访次数','周二集中统计','各6次']
 ],missing:'现场记录、已完成任务编号、每个任务到访日及状态'},
 {id:'SL-10-1',object:'高*文',exampleDetails:{调整理由:'更正调查表后重新评分',评分版本与更正:'V2.1，评审前重算'},
  type:'10',rule:'10-1',date:'2026-12-18',comparison:[
  ['软件评分等级','3级','4级'],['集体评审等级','4级','4级'],['调查表更正与评分版本','采用初次评分','评审前更正，V2.1 重算为 4 级']
 ],missing:'同一评估申请、调查记录、评审前更正及评分版本'},
 {id:'SL-12-1',object:'杜*英',exampleDetails:{签到编号:'QD-20261218-012',状态变更时间:'2026-12-18 14:35'},
  type:'12',rule:'12-1',date:'2026-12-18',comparison:[
  ['ZT取数时原值','1','取数快照为 1'],['当前ZT值','取数时为 1','0'],['状态历史及字段含义','按取数快照判断','14:35 由 1 变为 0']
 ],missing:'市级取数时点ZT历史值、释义与状态变更时间'},
 {id:'SL-14-1',object:'郭*安',exampleDetails:{位置:'川沙新镇，同一户'},
  type:'14',rule:'14-1',date:'2026-12-18',comparison:[
  ['上次签退','08:40','08:40'],['下次签到','08:41','08:41'],['间隔','1分钟','1分钟'],['任务、确认单、服务对象','按两次服务统计','同户，确认单 QR-1218-14，结算 1 次']
 ],missing:'同一机构、护理员、老人、任务、确认单及结算次数'},
 {id:'SL-14-2',object:'周*君',exampleDetails:{位置:'花木街道，前后两户'},
  type:'14',rule:'14-2',date:'2026-12-18',comparison:[
  ['上家签退','09:00','09:00'],['下家签到','09:01','09:15'],['间隔','1分钟','更正后15分钟']
 ],missing:'更正后的有效记录与全天真实相邻任务'},
 {id:'SL-19-1',summary:'结算表记录护理员编号 A001，签到表记录工号 10086。两条记录的姓名相同，需核对工号与护理员编号的对应关系。',object:'朱*珍',exampleDetails:{人员唯一标识:'000137',任务号:'RW-1218-19'},
  type:'19',rule:'19-1',date:'2026-12-18',comparison:[
  ['结算护理员编号','A001','A001'],['签到工号','10086','10086'],['签到姓名','按工号匹配','王*姨，工号 10086']
 ],missing:'同一任务与服务当日机构人员档案、唯一身份对应关系'},
 {id:'SL-19-2',object:'王*姨',exampleDetails:{结算护理员编号:'A001',签到工号:'10086',人员唯一标识:'000137'},
  type:'19',rule:'19-2',date:'2026-12-18',comparison:[
  ['上午护理','王*姨','08:30 签到，任务 RW-19-AM'],['下午护理','李*姨','14:30 签到，任务 RW-19-PM'],['疑点配对','上午签到与下午结算错配','上午任务对应上午结算，下午另有任务']
 ],missing:'上午、下午各任务号、确认单及原始打卡记录'}
];
for(const example of additionalExamples){
 const exclusion=rules.find(rule=>rule.id===example.rule)!;
 initialRecords.push({...exampleBase,id:example.id,
  ...(example.type==='19'?{person:'王*姨'}:{}),object:example.object,exampleDetails:example.exampleDetails,type:example.type,date:example.date,category:'待补数据',rule:example.rule,example:'rule-example',
  exampleReference:'排除规则 '+exclusion.id+' '+exclusion.name,
  summary:example.summary||exclusion.description,missing:example.missing,comparison:example.comparison});
}
export const warningInstitutions=institutions.map((inst,index)=>{
 const number=String(index+1).padStart(3,'0');
 return {...inst,name:'浦东护理机构'+number,email:'hl'+number+'@example.org',contact:'王*'};
});
// The first 16 sample institutions are pending, the next 18 have receipts.
const sampleCounts = [26,10,8,7,6,5,5,4,3,3, ...Array(6).fill(1), ...Array(17).fill(2), 1];
const samplePeople = [9,4,3,3,3,2,2,2,1,1, ...Array(6).fill(1), ...Array(8).fill(2), ...Array(10).fill(1)];
const sampleTypes = [
 ['01',32,'单次服务时长不足'], ['03',26,'深夜签到'], ['05-1',24,'有签到无服务确认'],
 ['07',20,'超评估有效期结算'], ['04',16,'住院期间发生服务结算']
] as const;
const distribution = sampleTypes.flatMap(([,count],index)=>Array<number>(count).fill(index));
export const historicalRecords:RecordItem[]=sampleCounts.flatMap((count,i)=>{
 const inst=warningInstitutions[i];
 const offset=sampleCounts.slice(0,i).reduce((sum,n)=>sum+n,0);
 return Array.from({length:count},(_,j)=>{
  // Interleave categories across institutions while retaining the overall distribution.
  const category=distribution[(offset+j)*31 % distribution.length];
  const [type,,secondaryType]=sampleTypes[category];
  const personIndex=j%samplePeople[i];
  const date='2026-12-'+String(1+(offset+j)%20).padStart(2,'0');
  return {
   id:'YJ-SL-'+inst.code+'-'+j,type,institution:inst.code,institutionLabel:inst.name,date,
   person:['张*华','李*梅','赵*兰','黄*英','沈*平','徐*红','孙*芳','周*敏','王*军'][personIndex],
   personId:String(137+i*10+personIndex).padStart(6,'0'),
   object:['周*英','孙*华','赵*兰','钱*芳','吴*明','黄*珍','徐*平','陈*梅'][j%8],
   origin:true,summary:'长护险一键预警',conclusion:'通过',reviewer:'admin',
   reviewedAt:'2026-12-22 09:00',primaryType:groups[category],secondaryType,occurrence:date
  };
 });
});
// Older demo sessions stored three-digit codes and sometimes a separate label.
export function sampleInstitutionCode(code:string){
 return /^\d{3}$/.test(code)?institutions[Number(code)-1]?.code??code:code;
}
export function restoreSampleInstitution(record:RecordItem){
 const institution=sampleInstitutionCode(record.institution);
 return institution===record.institution?record:{...record,institution,institutionLabel:undefined};
}
