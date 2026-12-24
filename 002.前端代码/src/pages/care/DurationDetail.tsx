import type { ReactNode } from 'react';
import { Input, Tag } from 'antd';
import { ArrowUpOutlined } from '@ant-design/icons';
import { CARE, recordInstitution, type RecordItem } from './model';
import ProfilePageHeader from '../analysis/ProfilePageHeader';
import './durationDetail.css';

type Props = {
  record: RecordItem;
  remark: string;
  onRemark: (text: string) => void;
  onSave: () => void;
  onOpen: (name: '原始记录' | '服务确认单') => void;
  readOnly: boolean;
  history: ReactNode;
  actions: ReactNode;
};

// Existing browser sessions may still hold the earlier SL-01 fixture.
export function durationInfo(record:RecordItem){
  const figure = record.id==='SL-01';
  return {
    institution:recordInstitution(record),
    number:record.businessNumber||(figure?'QR-20261218-001':record.id),
    object:figure&&record.object==='—'?'李*芳':record.object,
  };
}

function Facts({items}: {items: [string, string][]}) {
  return <dl className="duration-facts">{items.map(([name,value]) =>
    <div key={name}><dt>{name}</dt><dd>{value}</dd></div>
  )}</dl>;
}

export default function DurationDetail({record,remark,onRemark,onSave,onOpen,readOnly,history,actions}: Props) {
  const status = record.conclusion ? '审核'+record.conclusion : record.savedAt ? '核查中' : '待核查';
  const info=durationInfo(record);
  const fields = [
    ['护理机构',info.institution],['护理人员',record.person],['服务对象',info.object],
    ['服务日期',record.date],['服务确认单号',info.number]
  ];
  const rows = [...(record.comparison||[]).map(row=>row.map(cell=>cell.replace(/(\d)分钟/g,'$1 分钟'))),['数据来源',record.origin?'市级疑点表':'未列入原清单','签到记录、服务确认单']];
  return <div className="duration-shell"><div className="duration-layout">
    <ProfilePageHeader parents={[{title:'长护险监管',to:CARE},{title:'疑点数据处理',to:CARE+'/review'}]} title="长护险预警详情"
      meta={<><Tag color="blue">服务时长异常</Tag><Tag color={record.conclusion?record.conclusion==='通过'?'green':'red':'orange'}>{status}</Tag></>}/>
    <dl className="duration-info">
      {fields.map(([name,value])=><div key={name}><dt>{name}</dt><dd>{value}</dd></div>)}
    </dl>
    <div className="duration-evidence">
      <section>
        <h2>疑点数据与原始数据比对</h2>
        <table>
          <thead><tr><th>核对字段</th><th>疑点数据</th><th>原始数据</th></tr></thead>
          <tbody>{rows.map(([key,suspect,original])=><tr key={key}>
            <th scope="row">{key}</th><td>{suspect}</td><td>{original}</td>
          </tr>)}</tbody>
        </table>
      </section>
      <section>
        <h2>适用规则<small>规则 1</small></h2>
        <div className="duration-highlight"><strong>签到至签出 ＜ 60 分钟</strong><span>单次服务时长不足触发预警</span></div>
        <Facts items={[['核验对象','单次护理服务'],['计算方法','签出时间 − 签到时间'],['本次判定','28 分钟 < 60 分钟'],['判定结果','命中规则 1']]}/>
      </section>
      <section>
        <h2>差异分析<small>单位：分钟</small></h2>
        <div className="duration-highlight duration-diff"><strong>相差 32 分钟</strong><span>填报时长比打卡时长多 32 分钟</span></div>
        <Facts items={[['计算时长','08:38 − 08:10 = 28 分钟'],['填报与计算差值','60 − 28 = 32 分钟'],['距规则阈值','还差 32 分钟'],['核查状态',status]]}/>
      </section>
    </div>
    <section className="duration-graph">
      <h2>服务时长对比<small><i/>规则阈值　60 分钟</small></h2>
      {([['打卡时长',28],['填报时长',60]] as const).map(([label,minutes])=>
        <div className="duration-bar" key={label}>
          <span>{label}</span><div><i style={{width:minutes/60*100+'%'}}/></div><strong>{minutes} 分钟</strong>
        </div>
      )}
      <div className="duration-advice">
        <strong>核查建议</strong>
        <span>请核对原始打卡记录和服务确认单，查看有无补签、更正或填报错误。</span>
        <button onClick={()=>onOpen('原始记录')}>查看签到记录 <ArrowUpOutlined rotate={45}/></button>
        <button onClick={()=>onOpen('服务确认单')}>查看服务确认单 <ArrowUpOutlined rotate={45}/></button>
      </div>
    </section>
    <section className="duration-remark">
      <h2>审核备注{!record.conclusion&&<button onClick={onSave}>保存备注</button>}</h2>
      <Input.TextArea aria-label="审核备注" placeholder="请输入核查情况、判断依据或需补充的材料（选填）"
        value={remark} onChange={event=>onRemark(event.target.value)} maxLength={500} readOnly={readOnly}
        showCount={{formatter:({count,maxLength})=>count+' / '+maxLength}}/>
      {history}
    </section>
    <footer className="duration-footer">{actions}</footer>
  </div></div>;
}
