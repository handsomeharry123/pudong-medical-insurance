import type { ReactNode } from 'react';
import { Button, Input, Tag } from 'antd';
import { ArrowUpOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import { CARE, recordInstitution, type RecordItem } from './model';
import ProfilePageHeader from '../analysis/ProfilePageHeader';
import './nightDetail.css';

type NightProps = {
  record: RecordItem;
  remark: string;
  onRemark: (text: string) => void;
  onSave: () => void;
  onOpen: (name: '原始记录' | '服务计划') => void;
  correcting: boolean;
  reviewInfo: ReactNode;
  actions: ReactNode;
};

function Facts({ rows }: { rows: string[][] }) {
  return <dl>{rows.map(([label, value]) =>
    <div key={label}><dt>{label}</dt><dd>{value}</dd></div>
  )}</dl>;
}

function NightTimeline({ start, checkIn }: { start: dayjs.Dayjs; checkIn: dayjs.Dayjs }) {
  const axisStart = start.subtract(1, 'hour');
  const position = checkIn.diff(axisStart, 'minute') / (8 * 60);
  const ticks = Array.from({length: 9}, (_, i) => axisStart.add(i, 'hour'));
  return <>
    <div className="night-heading">
      <h2>签到时间与夜间时段对照</h2>
      <div className="night-legend"><span>夜间签到预警时段</span><span>实际签到时间</span></div>
    </div>
    <div className="night-axis">
      <span>{start.format('M 月 D 日')}</span>
      <span className="night-midnight">{start.add(1,'day').format('M 月 D 日')}</span>
      <div className="night-track">
        <b style={{left: position * 100 + '%'}}>{checkIn.format('HH:mm')} 签到</b>
      </div>
      {ticks.map((tick, i) =>
        <time key={tick.valueOf()} style={{left: i * 12.5 + '%'}}>{tick.format('HH:mm')}</time>
      )}
    </div>
  </>;
}

export default function NightDetail({record, remark, onRemark, onSave, onOpen, correcting, reviewInfo, actions}: NightProps) {
  const time = record.comparison!.find(([field]) => field === '签到时间')![1];
  const start = dayjs(record.date).hour(23);
  const end = start.add(6, 'hour');
  const checkIn = dayjs(record.date + ' ' + time);
  const elapsed = checkIn.diff(start, 'minute');
  const remaining = end.diff(checkIn, 'minute');
  return <div className="night-detail">
    <ProfilePageHeader parents={[{title:'长护险监管',to:CARE},{title:'疑点数据处理',to:CARE+'/review'}]} title="长护险预警详情"
      meta={<><Tag color="blue">签到行为异常</Tag><Tag color={record.conclusion?record.conclusion==='通过'?'green':'red':'orange'}>{record.conclusion ? '审核' + record.conclusion : '核查中'}</Tag></>}/>
    <section className="night-summary">
      <Facts rows={[
        ['护理机构',recordInstitution(record)],['护理人员',record.person],['服务对象',record.object],
        ['服务日期',record.date],['签到记录编号',record.businessNumber!]
      ]}/>
    </section>
    <div className="night-columns">
      <section>
        <h2>疑点数据与原始数据比对</h2>
        <table>
          <thead><tr><th>核对字段</th><th>疑点数据</th><th>原始数据</th></tr></thead>
          <tbody>{record.comparison?.map(([field, suspect, original]) =>
            <tr key={field}><th>{field}</th><td>{suspect}</td><td>{original}</td></tr>
          )}</tbody>
        </table>
      </section>
      <section>
        <div className="night-heading"><h2>适用规则</h2>规则 3</div>
        <div className="night-highlight">
          <strong>23:00 至次日 05:00</strong>居家机构护理员在该时段签到时触发预警
        </div>
        <Facts rows={[
          ['核验对象','居家机构护理员'],['核验字段','签到日期及时间'],
          ['本次判定',time+' 落在夜间时段内'],['判定结果','命中规则 3']
        ]}/>
      </section>
      <section>
        <div className="night-heading"><h2>差异分析</h2>签到时点核对</div>
        <div className="night-highlight">
          <strong>{time} 夜间签到</strong>签到时夜间时段已开始 {elapsed} 分钟
        </div>
        <Facts rows={[
          ['时段开始',start.format('M 月 D 日  HH:mm')],['时段结束',end.format('M 月 D 日  HH:mm')],
          ['距时段起点',time+' − 23:00 = '+elapsed+' 分钟'],['距时段结束',Math.floor(remaining/60)+' 小时 '+remaining%60+' 分钟']
        ]}/>
      </section>
    </div>
    <section className="night-chart">
      <NightTimeline start={start} checkIn={checkIn}/>
      <div className="night-guide">
        <strong>核查建议</strong>请核对当日服务计划与原始签到时间，确认是否存在补签或延迟上传。
        <Button type="link" onClick={()=>onOpen('原始记录')}>查看签到记录<ArrowUpOutlined rotate={45} aria-hidden="true"/></Button>
        <Button type="link" onClick={()=>onOpen('服务计划')}>查看服务计划<ArrowUpOutlined rotate={45} aria-hidden="true"/></Button>
      </div>
    </section>
    <section className="night-remark">
      <div className="night-heading">
        <h2>审核备注</h2>
        {!record.conclusion && <Button type="link" onClick={onSave}>保存备注</Button>}
      </div>
      <Input.TextArea aria-label="审核备注" placeholder="请输入核查情况、判断依据或需补充的材料（选填）"
        value={remark} onChange={event=>onRemark(event.target.value)} maxLength={500} showCount rows={3}
        readOnly={!!record.conclusion&&!correcting}/>
      {reviewInfo}
    </section>
    <footer>{actions}</footer>
  </div>;
}
