import './chart-tooltip.css';
import { createPortal } from 'react-dom';
import ProfilePageHeader from './ProfilePageHeader';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import dayjs from 'dayjs';
import { AutoComplete, Drawer, Button, DatePicker, Empty, Table, Tabs, Typography, Segmented, Select, Tooltip } from 'antd';
import { QuestionCircleOutlined, SearchOutlined } from '@ant-design/icons';
import { ComposedChart, Bar, CartesianGrid, Cell, LabelList, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip as ChartTooltip, XAxis, YAxis } from 'recharts';
import { hasProfileResult, profileStages, formatMoney, getProfileChecks, PROFILE_PATH, profileInstitutions, profileVisits } from './profileData';
import { getCheckItems, checkBehaviors, checkColors } from './checkData';
import './profiles.css';
import './detail.css';

const emptyFilter={batch:'',type:'',start:'',end:'',risk:'',stage:[] as string[]};
const types=['飞行检查','专项检查','日常检查'];
function Section({title,extra,children,id}:{title?:string;extra?:ReactNode;children:ReactNode;id?:string}){return <section className="institution-section" id={id}>{title&&<header className="institution-section-title"><h2>{title}</h2>{extra}</header>}{children}</section>}
function RiskTag({risk}:{risk:string}){return <span className={`profile-risk-tag risk-${risk}`}><i/>{risk}</span>}
function CheckTick({x,y,payload}:any){const [date,type]=String(payload.value).split('|');return <g transform={`translate(${x},${y})`}><text textAnchor="middle" fill="#8a9ab1" fontSize={10}><tspan x={0} dy={14}>{date}</tspan><tspan x={0} dy={16}>{type}</tspan></text></g>}
export default function InstitutionDetail(){
 const [selectedBehavior,setSelectedBehavior]=useState<string|null>(null);
 const [feeTooltipPosition,setFeeTooltipPosition]=useState({x:0,y:0});
 const {code=''}=useParams();
 const {hash}=useLocation();
 const institution=profileInstitutions.find(r=>r.code===code);
 const checks=useMemo(()=>getProfileChecks(code),[code]);
 const [projectTop,setProjectTop]=useState(5),[selectedProject,setSelectedProject]=useState('');
 const [moreFilters,setMoreFilters]=useState(false);
 const [recordPage,setRecordPage]=useState(1),[recordSize,setRecordSize]=useState(10);
 const [mainTab,setMainTab]=useState('analysis'),[analysisTab,setAnalysisTab]=useState('fees'),[loading,setLoading]=useState(false);
 const [draft,setDraft]=useState(emptyFilter),[filter,setFilter]=useState(emptyFilter),[error,setError]=useState('');
 const [feeMode,setFeeMode]=useState('次均'),[matrixMode,setMatrixMode]=useState('总体占比'),[trendType,setTrendType]=useState('');
 const layoutRef=useRef<HTMLDivElement>(null);
 useEffect(()=>{
  const layout=layoutRef.current;if(!layout)return;
  const resize=()=>layout.style.setProperty('--overview-height',`${Math.max(320,window.innerHeight-layout.getBoundingClientRect().top-20)}px`);
  resize();const observer=new ResizeObserver(resize);
  if(layout.parentElement)observer.observe(layout.parentElement);
  window.addEventListener('resize',resize);
  return ()=>{observer.disconnect();window.removeEventListener('resize',resize);};
 },[code]);
 const checkRef=useRef<HTMLDivElement>(null),feeRef=useRef<HTMLDivElement>(null);
 useEffect(()=>{window.scrollTo(0,0);setDraft(emptyFilter);setFilter(emptyFilter);setFeeMode('次均');setMatrixMode('总体占比');setTrendType('');setError('');},[code]);
 useEffect(()=>{
  if(hash!=='#checks'||!institution)return;setMainTab('checks');
  const frame=requestAnimationFrame(()=>checkRef.current?.scrollIntoView({block:'start'}));
  return ()=>cancelAnimationFrame(frame);
 },[code,hash,institution]);
 const update=(key:keyof typeof emptyFilter,value:string|string[])=>setDraft(p=>({...p,[key]:value}));
 if(!institution)return <div className="profiles-page"><div className="profiles-body"><section className="institution-section"><Empty description="未找到该医疗机构"/><Link to={PROFILE_PATH}>返回机构列表</Link></section></div></div>;
 const valid=checks.filter(hasProfileResult).sort((a,b)=>b.date.localeCompare(a.date)||b.created.localeCompare(a.created));
 const latest=valid[0],total=valid.reduce((n,c)=>n+c.fee,0),average=valid.length?total/valid.length:0;
 const resultItems=valid.flatMap(c=>getCheckItems(code,c.batch));
 const resultTotal=resultItems.reduce((n,r)=>n+r.amount,0);
 const feeData=checkBehaviors.map((name,index)=>{
  const items=resultItems.filter(r=>r.behavior===name);
  const grouped=new Map<string,{code:string;name:string;amount:number}>();
  items.forEach(r=>{const previous=grouped.get(r.code);grouped.set(r.code,{code:r.code,name:r.name,amount:(previous?.amount||0)+r.amount});});
  return {name,color:checkColors[index],amount:items.reduce((n,r)=>n+r.amount,0)/(feeMode==='次均'?valid.length||1:1),topProjects:[...grouped.values()].filter(r=>r.amount>0).sort((a,b)=>b.amount-a.amount||a.code.localeCompare(b.code)).slice(0,5)};
 }).sort((a,b)=>b.amount-a.amount);
 const selectedFee=feeData.find(r=>r.name===selectedBehavior);
 const feeTotal=feeMode==='总体'?resultTotal:resultTotal/(valid.length||1);

 const filtered=checks.filter(c=>c.batch.toLowerCase().includes(filter.batch.trim().toLowerCase())&&(!filter.type||c.type===filter.type)&&(!filter.start||c.start>=filter.start)&&(!filter.end||c.end<=filter.end)&&(!filter.risk||(hasProfileResult(c)&&c.risk===filter.risk))&&(!filter.stage.length||filter.stage.includes(c.stage)));
 const trend=valid.slice().reverse().filter(c=>!trendType||c.type===trendType).map(c=>({...c,label:`${c.date}|${c.type}`}));
 const decline=trend.length?trend[trend.length-1].score-trend[0].score:0;
 const trendWord=decline>0?'上升':decline<0?'下降':'持平';
 const pending=checks.filter(c=>!hasProfileResult(c)).length;
 const checkPath=(batch:string)=>`${PROFILE_PATH}/${code}/checks/${batch}`;
 const behaviors=checkBehaviors.map(name=>({name,amount:resultItems.filter(r=>r.behavior===name).reduce((n,r)=>n+r.amount,0)})).filter(r=>r.amount>0).sort((a,b)=>b.amount-a.amount);
 const projectMap=new Map<string,{code:string;name:string;amount:number}>();
 resultItems.forEach(r=>{const old=projectMap.get(r.code);projectMap.set(r.code,{code:r.code,name:r.name,amount:(old?.amount||0)+r.amount});});
 let cumulative=0;const projects=[...projectMap.values()].filter(r=>r.amount>0).sort((a,b)=>b.amount-a.amount).map(r=>{cumulative+=r.amount;return {...r,ratio:resultTotal?r.amount/resultTotal*100:0,cumulative:resultTotal?cumulative/resultTotal*100:0};});
 const topBehaviors=behaviors.slice(0,3);

 const pendingChecks=checks.filter(c=>!hasProfileResult(c));
 const showChecks=(pendingOnly=false)=>{const next={...emptyFilter,stage:pendingOnly?['数据筛查','网审分工','实施网审','任务派发','检查实施','调查取证']:[]};setDraft(next);setFilter(next);setRecordPage(1);setMainTab('checks');setMoreFilters(true);setError('');};
 const summary=valid.length?[`该机构综合风险值为${institution.hasScore?institution.score.toFixed(2):'—'}分，当前为${institution.risk}。在${valid.map(c=>c.start).sort()[0]}至${valid.map(c=>c.end).sort().at(-1)}内，违规费用合计${formatMoney(resultTotal)}元，其中本地${formatMoney(resultItems.filter(r=>r.region==='本地').reduce((n,r)=>n+r.amount,0))}元、异地${formatMoney(resultItems.filter(r=>r.region==='异地').reduce((n,r)=>n+r.amount,0))}元；另有${pending}次检查尚未形成结果。`]:['该机构的检查尚未结束，暂无可分析数据。可从检查记录中查看检查进度。'];

 return <div className="profiles-page institution-detail institution-profile-detail">
  <ProfilePageHeader parents={[{title:'医疗机构监管履历画像',to:PROFILE_PATH}]} title={institution.name}/>
  <div className="profiles-body">
   <div className="institution-metrics">
    <article className="institution-risk-summary"><div><h3>风险等级</h3><p className={`institution-risk-value risk-text-${institution.risk}`}><strong className="institution-risk-label">{institution.risk}</strong></p></div><div><h3>机构综合风险值 <Tooltip placement="top" title={<><div>当前有效且已出分检查记录的平均分。（未出分的记录不参与计算）</div><div style={{marginTop:8,color:'#bfbfbf'}}>单位：分</div></>}><QuestionCircleOutlined className="institution-metric-help" tabIndex={0} aria-label="机构综合风险值计算口径" /></Tooltip></h3><p><strong>{institution.hasScore?institution.score.toFixed(2):'—'}</strong>{institution.hasScore&&<span>分</span>}</p></div></article>
    <article className="institution-latest"><h3>最新有效检查风险值</h3><div><p><strong>{latest?latest.score.toFixed(2):'—'}</strong>{latest&&<span>分</span>}</p>{latest?<Link className="institution-outline-link" to={checkPath(latest.batch)}>查看详情</Link>:<span className="institution-no-valid-check">暂无有效检查</span>}</div></article>
   </div>
   <div ref={layoutRef} className="institution-detail-layout"><aside className="institution-business-card"><div className="institution-default-cover"><img src="/images/hospital-default.png" alt="通用医疗机构建筑封面"/></div><h2>{institution.name}</h2><dl><dt>机构代码</dt><dd><Typography.Text copyable>{institution.code}</Typography.Text></dd><dt>机构类型</dt><dd>{institution.category}</dd><dt>机构性质</dt><dd>{institution.nature}</dd><dt>结算等级</dt><dd>{['','一级','二级','三级'][institution.level]}</dd><dt>机构地址</dt><dd>{institution.address}</dd></dl></aside><div className="institution-right-panel"><Tabs className="institution-primary-tabs" activeKey={mainTab} onChange={setMainTab} items={[{key:'analysis',label:'数据分析'},{key:'checks',label:`检查记录（${checks.length}）`}]}/>{mainTab==='analysis'&&<Tabs className="institution-secondary-tabs" activeKey={analysisTab} onChange={setAnalysisTab} items={[{key:'fees',label:'违规行为分析'},{key:'matrix',label:'行为与就医类型分析'},{key:'projects',label:'违规项目分析'},{key:'trend',label:'风险值趋势分析'},{key:'advice',label:'监管关注建议'}]}/>}
   <div style={{display:mainTab==='checks'?'block':'none'}} ref={checkRef} id="checks" className="institution-scroll-target"><Section>
    <form className={`profile-filters institution-check-filters compact-record-filters${moreFilters?' is-expanded':''}`} onSubmit={e=>{e.preventDefault();if(draft.start&&draft.end&&draft.start>draft.end){setError('开始日期不能晚于结束日期');return;}setError('');setLoading(true);setFilter({...draft});setRecordPage(1);setTimeout(()=>setLoading(false),150);}}>
     <label className="record-filter-field"><AutoComplete aria-label="批次号" value={draft.batch} options={checks.map(c=>({value:c.batch}))} filterOption={(s,o)=>String(o?.value).toLowerCase().includes(s.toLowerCase())} onChange={v=>update('batch',v)} placeholder="批次号" allowClear/></label>
     <label className="record-filter-field"><Select aria-label="检查类型" value={draft.type} onChange={v=>update('type',v)} options={[{value:'',label:'检查类型：全部'},...types.map(value=>({value,label:`检查类型：${value}`}))]}/></label>
     <label className="record-filter-field"><DatePicker aria-label="数据开始日期" format="YYYY/MM/DD" placeholder="数据开始日期" value={draft.start?dayjs(draft.start):null} onChange={date=>update('start',date?.format('YYYY-MM-DD')||'')}/></label>
     <label className="record-filter-field"><DatePicker aria-label="数据结束日期" format="YYYY/MM/DD" placeholder="数据结束日期" value={draft.end?dayjs(draft.end):null} onChange={date=>update('end',date?.format('YYYY-MM-DD')||'')}/></label>
     <label className="record-filter-field"><Select aria-label="风险等级" value={draft.risk} onChange={v=>update('risk',v)} options={[{value:'',label:'风险等级：全部'},...['高风险','中风险','低风险'].map(value=>({value,label:`风险等级：${value}`}))]}/></label>
     <label className="record-filter-field"><Select aria-label="监管阶段" mode="multiple" allowClear maxTagCount="responsive" placeholder="监管阶段：全部" value={draft.stage} onChange={v=>update('stage',v)} options={profileStages.map(value=>({value,label:value}))}/></label>
     <div className="profile-filter-actions"><Button type="link" aria-expanded={moreFilters} aria-controls="checks" onClick={()=>setMoreFilters(v=>!v)}>{moreFilters?'收起':'更多筛选'}{[draft.start,draft.end,draft.risk,draft.stage.length].filter(Boolean).length?`（${[draft.start,draft.end,draft.risk,draft.stage.length].filter(Boolean).length}）`:''}</Button><Button aria-label="重置检查筛选" onClick={()=>{setDraft(emptyFilter);setFilter(emptyFilter);setRecordPage(1);setError('')}}>重置</Button><Button type="primary" htmlType="submit" loading={loading} aria-label="查询检查记录" icon={<SearchOutlined/>}>查询</Button></div>
    </form>{error&&<p className="institution-filter-error" role="alert">{error}</p>}
    <Table rowKey="batch" size="small" loading={loading} dataSource={filtered} scroll={{x:1550,y:560}} onChange={(p)=>{setRecordPage(p.current||1);setRecordSize(p.pageSize||10);}} pagination={{current:recordPage,pageSize:recordSize,pageSizeOptions:[10,20],showSizeChanger:true}} locale={{emptyText:'暂无符合条件的检查记录，请调整筛选条件'}} columns={[
 {title:'序号',width:65,fixed:'left',render:(_,c,index)=>(recordPage-1)*recordSize+index+1},
 {title:'批次号',dataIndex:'batch',width:180,fixed:'left',render:v=><Link to={checkPath(v)}>{v}</Link>},
 {title:'检查类型',dataIndex:'type',width:100},
 {title:'数据开始日期',dataIndex:'start',width:130,defaultSortOrder:'descend',sorter:(a,b)=>a.start.localeCompare(b.start)||a.created.localeCompare(b.created)},
 {title:'数据结束日期',dataIndex:'end',width:130},
 ...(['fee','score'] as const).map(key=>({title:key==='fee'?'违规费用总额':'单次检查风险值',width:150,sorter:(a:typeof checks[number],b:typeof checks[number],order?:string)=>!hasProfileResult(a)||!hasProfileResult(b)?(hasProfileResult(a)?-1:hasProfileResult(b)?1:0)*(order==='descend'?-1:1):a[key]-b[key],render:(_:unknown,c:typeof checks[number])=>hasProfileResult(c)?(key==='fee'?`${formatMoney(c.fee)}元`:c.score.toFixed(2)):<Tooltip title={key==='fee'?'当前检查尚未形成结果，暂未产生违规费用数据':'当前检查尚未形成结果，尚未具备风险值计算条件'}>—</Tooltip>})),
 {title:'单次检查风险等级',width:150,render:(_,c)=>hasProfileResult(c)?<RiskTag risk={c.risk}/>: '—'},
 {title:'最新操作时间',dataIndex:'updated',width:130},{title:'监管阶段',dataIndex:'stage',width:120,render:(value:string)=><span className={`institution-stage ${hasProfileResult({stage:value})?'is-closed':''}`}>{value}</span>},
 {title:'查看详情',width:100,fixed:'right',render:(_,c)=><Link to={checkPath(c.batch)}>查看详情</Link>}
 ]}/>
   </Section></div>
   <div className={`institution-analysis-grid active-${analysisTab}`} style={{display:mainTab==='analysis'?'grid':'none'}} >
    <div ref={feeRef} className="institution-scroll-target"><Section title="主要违规费用结构" extra={<div className="institution-controls"><span>按行为认定</span><Segmented aria-label="费用统计口径" options={['次均','总体']} value={feeMode} onChange={v=>setFeeMode(String(v))}/></div>}>
     <p className="institution-fee-total">{feeMode}违规费用 <strong data-testid="institution-fee-total">{formatMoney(feeTotal)}</strong> 元</p>
     {!valid.length&&<Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="暂无有效检查费用数据"/>}<div className="institution-fee-layout"><div className="institution-donut" onMouseMove={event=>{
       const box=event.currentTarget.getBoundingClientRect();
       const card=document.querySelector('.institution-behavior-tooltip');
       const width=card?.getBoundingClientRect().width||314,height=card?.getBoundingClientRect().height||300;
       const gap=18,px=event.clientX,py=event.clientY;
       const panel=event.currentTarget.closest('.institution-right-panel')?.getBoundingClientRect();
       const bounds={left:Math.max(12,panel?.left||12),right:Math.min(window.innerWidth-12,panel?.right||window.innerWidth-12),top:Math.max(12,panel?.top||12),bottom:Math.min(window.innerHeight-12,panel?.bottom||window.innerHeight-12)};
       const candidates=[{x:px+gap,y:py+gap},{x:px-width-gap,y:py+gap},{x:px+gap,y:py-height-gap},{x:px-width-gap,y:py-height-gap}];
       const clamp=(value:number,min:number,max:number)=>Math.max(min,Math.min(value,Math.max(min,max)));
       const ranked=candidates.map((candidate,index)=>{
        const x=clamp(candidate.x,bounds.left,bounds.right-width),y=clamp(candidate.y,bounds.top,bounds.bottom-height);
        const overlap=Math.max(0,Math.min(x+width,box.right)-Math.max(x,box.left))*Math.max(0,Math.min(y+height,box.bottom)-Math.max(y,box.top));
        const coversCursor=px>=x-6&&px<=x+width+6&&py>=y-6&&py<=y+height+6;
        return {x,y,score:overlap+(coversCursor?width*height*2:0)+index*100};
       }).sort((a,b)=>a.score-b.score);
       setFeeTooltipPosition({x:ranked[0].x,y:ranked[0].y});
      }}><ResponsiveContainer width="100%" height="100%" minHeight={180}><PieChart><Pie onClick={(data:any)=>setSelectedBehavior(data.name)} style={{cursor:"pointer"}} isAnimationActive={false} data={feeData} dataKey="amount" nameKey="name" innerRadius="59%" outerRadius="90%" stroke="#fff" strokeWidth={1}>{feeData.map(b=><Cell key={b.name} fill={b.color}/>)}</Pie><ChartTooltip position={feeTooltipPosition} offset={16} allowEscapeViewBox={{x:true,y:true}} wrapperStyle={{fontSize:12,lineHeight:1.7,zIndex:20,pointerEvents:'none'}} content={({active,payload})=>{const r=payload?.[0]?.payload as typeof feeData[number]|undefined;return active&&r?createPortal(<div className="analysis-tooltip-card institution-behavior-tooltip" style={{position:'fixed',left:feeTooltipPosition.x,top:feeTooltipPosition.y,zIndex:1100,pointerEvents:'none'}} role="status"><header><i style={{background:r.color}}/><strong>{r.name}</strong><span>{feeMode}</span></header><div className="institution-tooltip-metrics"><div><span>违规费用（元）</span><b>{formatMoney(r.amount)}</b></div><div><span>费用占比</span><b>{(feeTotal?r.amount/feeTotal*100:0).toFixed(2)}%</b></div></div><section><h4>违规项目 Top5 <small>按违规金额降序</small></h4>{r.topProjects.length?<ol>{r.topProjects.map((item,index)=><li key={item.code}><span>{index+1}</span><div>{item.name}</div></li>)}</ol>:<p>暂无违规项目</p>}</section></div>,document.body):null;}}/></PieChart></ResponsiveContainer><div className="institution-donut-center"><strong style={{fontSize:18}}>{formatMoney(feeTotal)}</strong><span>违规费用合计（元）</span></div></div>
     <ul className="institution-fee-legend">{feeData.map(b=>{const percent=feeTotal?b.amount/feeTotal*100:0;return <li key={b.name} role="button" tabIndex={0} onClick={()=>setSelectedBehavior(b.name)} onKeyDown={event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();setSelectedBehavior(b.name);}}} title={`${b.name}：${formatMoney(b.amount)}元 · ${percent.toFixed(2)}% · ${feeMode}`}><span><i style={{background:b.color}}/>{b.name}</span><span>{formatMoney(b.amount)}元 · {percent.toFixed(2)}%</span></li>})}</ul></div>
     <Drawer title="违规行为分析" open={!!selectedFee} onClose={()=>setSelectedBehavior(null)} width="min(720px, 100vw)" className="behavior-detail-drawer fee-analysis-drawer" destroyOnClose>
      {selectedFee&&<div className="fee-detail"><h2>{selectedFee.name}</h2><div className="fee-detail-stats"><div><span>{feeMode}违规费用（元）</span><strong>{formatMoney(selectedFee.amount)}</strong></div><div><span>占全部违规费用</span><strong>{(feeTotal?selectedFee.amount/feeTotal*100:0).toFixed(2)}%</strong></div></div><h3>违规项目 Top5</h3>{selectedFee.topProjects.length?<><Table size="small" pagination={false} rowKey="code" dataSource={selectedFee.topProjects} columns={[{title:'排名',width:52,render:(_,r,index)=>index+1},{title:'违规项目',dataIndex:'name',render:(name,row)=><div>{name}<div className="fee-project-code">{row.code}</div></div>},{title:`${feeMode}违规费用（元）`,align:'right',render:(_,r)=>formatMoney(r.amount/(feeMode==='次均'?valid.length||1:1))},{title:'行为内占比',align:'right',render:(_,r)=>`${(selectedFee.amount?r.amount/(feeMode==='次均'?valid.length||1:1)/selectedFee.amount*100:0).toFixed(2)}%`}]}/><h3 className="fee-chart-title">Top5 费用分布（元）</h3><ResponsiveContainer className="fee-detail-chart" width="100%" height={190}><ComposedChart layout="vertical" data={selectedFee.topProjects.map(r=>({...r,amount:r.amount/(feeMode==='次均'?valid.length||1:1)}))} margin={{left:10,right:24}}><CartesianGrid horizontal={false} stroke="#edf0f5"/><XAxis type="number" tick={{fontSize:11}}/><YAxis type="category" dataKey="name" width={150} tick={{fontSize:12}}/><ChartTooltip formatter={(v:number)=>[`${formatMoney(v)}元`,'违规费用']}/><Bar dataKey="amount" fill={selectedFee.color} barSize={22} radius={[0,4,4,0]}/></ComposedChart></ResponsiveContainer></>:<Empty description="暂无违规项目"/>}</div>}
     </Drawer>
    </Section></div>
    <Section title="行为认定×就医类型热力矩阵" extra={<div className="institution-controls"><span>单位：{matrixMode==='总体占比'?'%':'元'}</span><Segmented aria-label="矩阵统计口径" options={['总体占比','总体金额']} value={matrixMode} onChange={v=>setMatrixMode(String(v))}/></div>}>
     <div className="institution-matrix-wrap"><table className="institution-matrix"><thead><tr><th>行为认定</th>{profileVisits.map(v=><th key={v}>{v}</th>)}</tr></thead><tbody>{[1,4,2,3,5,6,7,0].map(index=>{const row={name:checkBehaviors[index],cells:profileVisits.map(visit=>resultItems.filter(r=>r.behavior===checkBehaviors[index]&&r.visit===visit).reduce((n,r)=>n+r.amount,0))};return <tr key={row.name}><th>{row.name}</th>{row.cells.map((cell,i)=>{const value=cell,ratio=resultTotal?cell/resultTotal:0;const background=!cell?'#f7f9fd':ratio>.5?'#d9531e':ratio>.04?'#f9c58d':ratio>.002?'#fce6cc':'#fff4e7';return <td key={i} style={{background,color:ratio>.5?'white':undefined}}><Tooltip title={`${row.name} / ${profileVisits[i]}：${formatMoney(value)}元 · ${(ratio*100).toFixed(2)}% · ${matrixMode}`}><span>{cell===0?'-':matrixMode==='总体占比'?(ratio*100).toFixed(2):formatMoney(value)}</span></Tooltip></td>})}</tr>})}</tbody></table></div>
     <p className="institution-note">占比为当前组合违规费用占本机构全部有效检查违规费用的比例；颜色越深表示占比越高；“-”表示违规费用为0。</p>
    </Section>
    <Section title="风险值趋势" extra={<div className="institution-controls"><span>检查类型</span><Select aria-label="走势检查类型" value={trendType} onChange={setTrendType} options={[{value:'',label:'全部检查'},...types.map(value=>({value,label:value}))]}/></div>}>
     <div className="institution-line-chart">{!trend.length&&<Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="暂无符合条件的有效检查记录"/>}<ResponsiveContainer width="100%" height="100%" minHeight={180}><LineChart data={trend} margin={{left:0,right:24,top:30,bottom:20}}><CartesianGrid vertical={false} stroke="#e9eef7"/><XAxis dataKey="label" tick={<CheckTick/>} height={48} interval={0} tickLine={false} axisLine={{stroke:'#e3eaf5'}} padding={{left:18,right:18}}/><YAxis domain={[0,100]} ticks={[0,20,40,60,80,100]} tick={{fill:'#91a1b9',fontSize:11}} width={35} tickLine={false} axisLine={false}/><ChartTooltip wrapperStyle={{fontSize:12,lineHeight:1.7}} labelFormatter={v=>String(v).replace('|',' ')} content={({active,payload})=>{const c=payload?.[0]?.payload;return active&&c?<div className="analysis-tooltip-card">{c.batch}<br/>{c.date} · {c.type}<br/>{c.start} 至 {c.end}<br/>{c.score.toFixed(2)}分 · {c.risk}</div>:null;}}/><Line isAnimationActive={false} type="linear" dataKey="score" name="单次检查风险值" stroke="#0156ff" strokeWidth={2.5} dot={{fill:'#fff',strokeWidth:2,r:4}} activeDot={{r:6}}><LabelList dataKey="score" formatter={(value:number)=>value.toFixed(2)} position="top" fill="#415a80" fontSize={11}/></Line></LineChart></ResponsiveContainer></div>
     <div className="institution-trend-summary"><span>共 {trend.length} 次检查</span><strong>{decline===0?'区间持平':`区间${trendWord} ${Math.abs(decline).toFixed(2)} 分`}</strong></div>
    </Section>
    <Section><div className="institution-advice-content">
 <div className="institution-advice-summary"><h3 className="institution-advice-summary-title">医小保监管摘要</h3><p className="institution-advice-summary-text">{summary.join('')}</p></div>
 <div className="institution-advice-list">
 {!valid.length&&<Button onClick={()=>showChecks(false)}>查看检查进度</Button>}
 {topBehaviors.length>0&&<article className="institution-advice-row"><header><h3>复核重点违规行为</h3></header><p>按违规费用从高到低排序，主要的违规行为有以下{topBehaviors.length}类。</p>{topBehaviors.map(behavior=>{const items=resultItems.filter(r=>r.behavior===behavior.name);const visits=profileVisits.map(name=>({name,amount:items.filter(r=>r.visit===name).reduce((n,r)=>n+r.amount,0)})).sort((a,b)=>b.amount-a.amount);const grouped=new Map<string,{name:string,amount:number}>();items.forEach(r=>{const item=grouped.get(r.code)||{name:r.name,amount:0};item.amount+=r.amount;grouped.set(r.code,item);});const focusProjects=[...grouped.values()].filter(r=>r.amount>0).sort((a,b)=>b.amount-a.amount).slice(0,3);return <details key={behavior.name}><summary><strong>{behavior.name}｜{formatMoney(behavior.amount)}元</strong>，占同期违规费用总额的{(resultTotal?behavior.amount/resultTotal*100:0).toFixed(2)}%，主要集中于{visits[0]?.name}。</summary><p>重点项目：{focusProjects.map(r=>`${r.name}（${formatMoney(r.amount)}元、${(behavior.amount?r.amount/behavior.amount*100:0).toFixed(2)}%）`).join('、')}。</p></details>;})}<footer><Button onClick={()=>setAnalysisTab('fees')}>查看违规行为分析</Button><Button onClick={()=>setAnalysisTab('matrix')}>查看行为与就医类型分析</Button></footer></article>}
 {projects.length>0&&<article className="institution-advice-row"><header><h3>关注重点违规项目</h3></header><p>综合来看，违规费用主要集中于{projects.slice(0,3).map(r=>`${r.name}，金额为${formatMoney(r.amount)}元，占比${r.ratio.toFixed(2)}%`).join('、')}。</p><footer><Button onClick={()=>setAnalysisTab('projects')}>查看违规项目分析</Button></footer></article>}
 {valid.length>0&&pending>0&&<article className="institution-advice-row"><header><h3>跟踪检查办理进度</h3></header><p>当前共有{pending}次检查尚未形成结果，其中{pendingChecks.map(c=>`${c.batch}检查在${c.stage}阶段`).join('；')}。建议跟踪未完成检查，推动检查结果及时形成。</p><footer><Button onClick={()=>showChecks(true)}>查看检查进度</Button></footer></article>}

 </div><p className="institution-advice-disclaimer">智能生成，仅供监管研判参考。</p></div></Section>
    <Section title="违规项目分析" extra={<div className="institution-controls"><span>单位：元</span><Segmented aria-label="项目排名范围" options={[{label:'前5',value:5},{label:'前10',value:10}]} value={projectTop} onChange={v=>{setProjectTop(Number(v));setSelectedProject('');}}/></div>}>
    {projects.length?<><div className="institution-project-chart"><ResponsiveContainer><ComposedChart data={projects.slice(0,projectTop)} margin={{top:24,right:12,bottom:8,left:4}} barCategoryGap="35%"><CartesianGrid vertical={false} stroke="#edf1f7"/><XAxis dataKey="name" interval={0} height={58} tickLine={false} axisLine={{stroke:"#e2e8f0"}} tick={({x,y,payload}:any)=><g transform={`translate(${x},${y})`}><text textAnchor="middle" fill="#7e90ab" fontSize={11}><title>{payload.value}</title>{[String(payload.value).slice(0,7),String(payload.value).slice(7,14)+(String(payload.value).length>14?"…":"")].map((line,i)=><tspan key={i} x={0} dy={i?16:18}>{line}</tspan>)}</text></g>}/><YAxis yAxisId="amount" width={70} tick={{fontSize:11,fill:"#8a9ab1"}} tickLine={false} axisLine={false} tickFormatter={v=>Number(v).toLocaleString()}/><YAxis yAxisId="ratio" orientation="right" width={48} ticks={[0,25,50,75,100]} tick={{fontSize:11,fill:"#8a9ab1"}} tickLine={false} axisLine={false} domain={[0,100]} tickFormatter={v=>`${v}%`}/><ChartTooltip wrapperStyle={{fontSize:12,lineHeight:1.7}} content={({active,payload})=>{const r=payload?.[0]?.payload;return active&&r?<div className="institution-project-tooltip">{r.name}<br/>违规费用：{formatMoney(r.amount)}元<br/>项目费用占比：{r.ratio.toFixed(2)}%<br/>累计费用占比：{r.cumulative.toFixed(2)}%</div>:null;}}/><Bar isAnimationActive={false} maxBarSize={56} radius={[4,4,0,0]} style={{cursor:"pointer"}} yAxisId="amount" dataKey="amount" name="项目违规费用" onClick={r=>setSelectedProject(selectedProject===r.code?'':r.code)}>{projects.slice(0,projectTop).map(r=><Cell key={r.code} fill={!selectedProject||selectedProject===r.code?'#2878ef':'#dce3ee'}/>)}</Bar><Line isAnimationActive={false} yAxisId="ratio" dataKey="cumulative" name="累计费用占比" stroke="#f59a23" strokeWidth={2} dot={{r:4}}/></ComposedChart></ResponsiveContainer></div><p className="institution-note">蓝色柱形：项目违规费用　｜　橙色折线：累计费用占比</p></>:<Empty description="暂无有效违规项目数据"/>}
    </Section>
   </div></div></div>
  </div>

 </div>;
}
