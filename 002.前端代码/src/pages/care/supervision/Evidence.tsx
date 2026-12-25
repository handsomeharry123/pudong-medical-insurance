import { Modal, Table } from 'antd';
import { Link } from 'react-router-dom';
import dayjs from 'dayjs';
import { Agency, clientName, Hit, missing, Rule, ruleTitle, Worker } from './sample';
import { useView } from './view';

type Fields = Record<string, React.ReactNode>;
function FieldsTable({ rows }: { rows: Fields[] }) {
  return (
    <Table
      size="small"
      pagination={false}
      rowKey="key"
      dataSource={rows.map((row, key) => ({ ...row, key }))}
      scroll={{ x: 'max-content' }}
      columns={Object.keys(rows[0])
        .filter((k) => k !== 'hit')
        .map((key) => ({ title: key, dataIndex: key }))}
    />
  );
}
function Group({ title, rows }: { title: string; rows: Fields[] }) {
  return (
    <section className="cs-evidence">
      <strong>{title}</strong>
      <FieldsTable rows={rows} />
    </section>
  );
}

// Source-like records are illustrative. Keep unverified links and timestamps
// separate, without inferring conclusions from the sample.
function evidence(hit: Hit, worker?: Worker): Fields {
  const { id, date, clients, rule, staff } = hit;
  const elder = clientName(clients[0]);
  const sign = date + ' 08:30:00',
    end = date + ' 09:30:00';
  const name = { 老人姓名: elder };
  const application = { 评估申请号: 'PG' + clients[0] };
  const signTimes = { 签到时间: sign, 签出时间: end };
  const confirm = { 服务确认单号: 'QR' + id };
  const level = { 评估等级: '3级' };
  const content = { 服务对象姓名: elder, 确认日期: date, 确认单号: 'QR' + id, 护理内容流水号: 'HL' + id };
  switch (rule) {
    case 1:
      return {
        ...name,
        签到时间: sign,
        签出时间: date + ' 09:25:00',
        ...confirm,
        服务日期: date,
        签到签退间隔: '55分钟',
      };
    case 2: {
      const pair = (n: number, time: string) => ({
        老人姓名: clientName(clients[n]),
        签到时间: time,
        签出时间: dayjs(time).add(1, 'hour').format('YYYY-MM-DD HH:mm:ss'),
        签到经纬度: '121.51, 31.22',
        签出经纬度: '121.51, 31.22',
        服务确认单号: 'QR' + id + n,
      });
      return {
        第一组: <FieldsTable rows={[pair(0, sign)]} />,
        第二组: <FieldsTable rows={[pair(1, date + ' 10:00:00')]} />,
      };
    }
    case 3:
      return {
        ...name,
        签到时间: <b className="cs-blue">{date} 23:16:00</b>,
        签出时间: dayjs(date).add(1, 'day').format('YYYY-MM-DD') + ' 00:16:00',
        签到方式: '移动端签到',
        服务时长: '60分钟',
        ...confirm,
      };
    case 4:
      return {
        ...name,
        入院日期: dayjs(date).subtract(2, 'day').format('YYYY-MM-DD'),
        出院日期: dayjs(date).add(1, 'day').format('YYYY-MM-DD'),
        住院医院名称: '浦东新区示例医院',
        签到时间: sign,
        确认日期: date,
        结算日期: date,
        确认单号: 'QR' + id,
        长护险流水号: 'CH' + id,
      };
    case 5:
      return hit.part === '有签到无确认'
        ? { ...name, ...application, ...signTimes, 确认日期: '无匹配确认记录' }
        : { ...name, ...application, 确认日期: date, 签到时间: '—', 签出时间: '—' };
    case 6:
      return { 确认日期: date, 当日累计护理项目时长: '540分钟' };
    case 7:
      return {
        ...name,
        ...application,
        ...level,
        评估有效期:
          dayjs(date).subtract(1, 'year').format('YYYY-MM-DD') +
          ' 至 ' +
          dayjs(date).subtract(1, 'day').format('YYYY-MM-DD'),
        签到时间: sign,
        服务确认时间: end,
        ...confirm,
        服务确认单结算状态: '已结算',
      };
    case 12:
      return {
        ...name,
        ...application,
        ...level,
        服务类型: '生活照料',
        确认日期: date,
        签到时间: '无匹配签到记录',
        签出时间: '—',
      };
    case 14:
      return {
        服务日期: date,
        上家老人姓名: elder,
        上家签出时间: end,
        上家确认单号: 'QR' + id + 'A',
        下家老人姓名: clientName(clients[1]),
        下家签到时间: date + ' 09:31:30',
        下家确认单号: 'QR' + id + 'B',
        接续间隔秒数: 90,
      };
    case 15:
      return {
        交易记录姓名: '张*华（角色待核对）',
        交易日期: date,
        交易机构名称: '浦东新区示例医院',
        结算类别代码: '—',
        长护险结算日期: '—',
        结算流水号: '—',
      };
    case 17: {
      const monday = dayjs(date).subtract((dayjs(date).day() + 6) % 7, 'day');
      return hit.part?.includes('当周')
        ? {
            服务对象: elder,
            ...level,
            周起止日期: monday.format('YYYY-MM-DD') + ' 至 ' + monday.add(6, 'day').format('YYYY-MM-DD'),
            当周累计结算时长: '5小时',
            阈值: '4小时',
          }
        : {
            服务对象: elder,
            评估等级: '5级',
            规则判定月份: date.slice(0, 7),
            当月累计结算时长: '38小时',
            日均结算时长: '—（分母待确认）',
            阈值: '日均1小时',
          };
    }
    case 18:
      return {
        就诊日期时间: date + ' 13:00:00',
        就诊机构名称: '浦东新区示例医院',
        就诊侧流水号: 'JZ' + id,
        ...content,
        交易结算日期时间: date + ' 16:00:00',
        交易侧流水号: 'JY' + id,
      };
    case 19:
      return {
        ...(worker ? { 本人角色: staff[0]?.id === worker.id ? '结算侧' : '签到侧' } : {}),
        服务对象姓名: elder,
        护理内容侧护理员姓名: staff[0]?.name || missing,
        护理内容侧护理员编号: staff[0]?.id || '—',
        签到侧护理员姓名: staff[1]?.name || missing,
        签到侧护理员工号: staff[1]?.id || '—',
        ...signTimes,
        确认单号: 'QR' + id,
        服务日期: date,
      };
    default:
      return {};
  }
}

function Expanded({ hit }: { hit: Hit }) {
  const { rule, clients, date, id } = hit;
  if (rule === 6)
    return (
      <Group
        title="服务明细"
        rows={clients.map((c, i) => ({
          服务对象姓名: clientName(c),
          确认日期: date,
          单笔护理项目时长: '90分钟',
          确认单号: 'QR' + id + i,
          护理内容流水号: 'HL' + id + i,
        }))}
      />
    );
  if (rule === 18)
    return (
      <Group title="交易明细" rows={[{ 明细项目名称: '诊查费', 明细项目数量: 1, 明细项目金额: '25.00元' }]} />
    );
  const level = hit.part?.includes('当周') ? '3级' : '5级';
  return (
    <>
      <Group
        title="护理内容"
        rows={[
          {
            服务对象姓名: clientName(clients[0]),
            确认日期: date,
            护理项目时长: '60分钟',
            确认单号: 'QR' + id,
            护理内容流水号: 'HL' + id,
          },
        ]}
      />
      <Group
        title="签到数据"
        rows={[
          {
            评定等级: level,
            服务日期: date,
            签到侧确认时间: date + ' 08:30:00',
            签出时间: date + ' 09:30:00',
          },
        ]}
      />
    </>
  );
}
export type Selection = { rule: Rule; part?: string; hits: Hit[] };
export default function Evidence({
  agency,
  worker,
  selection,
  close,
}: {
  agency: Agency;
  worker?: Worker;
  selection: Selection;
  close: () => void;
}) {
  const { person, period } = useView();
  const { rule, part, hits } = selection;
  const expand = [6, 17, 18].includes(rule.id);
  const rows = hits.map((h) => ({
    hit: h,
    ...(worker
      ? {}
      : {
          护理人员姓名: h.staff.length
            ? h.staff.map((w) => (
                <div key={w.id}>
                  <Link to={person(agency.code, w.id, rule.id)}>{w.name}</Link>
                </div>
              ))
            : missing,
          工号: h.staff.length ? h.staff.map((w) => <div key={w.id}>{w.id}</div>) : '—',
        }),
    ...(rule.parts && !part ? { 子项: h.part } : {}),
    ...evidence(h, worker),
  }));
  const staff = worker?.name;
  return (
    <Modal
      open
      onCancel={close}
      width="92vw"
      footer={null}
      title={ruleTitle(rule) + (part ? ' · ' + part : '')}
    >
      <div className="cs-scope">
        {[agency.name, staff, worker?.id, period, hits.length + rule.unit].filter(Boolean).join(' · ')}
      </div>
      <Table
        size="small"
        pagination={{ pageSize: 8, showSizeChanger: false }}
        rowKey={(row) => row.hit.id}
        scroll={{ x: 'max-content', y: '55vh' }}
        dataSource={rows}
        columns={Object.keys(rows[0])
          .filter((k) => k !== 'hit')
          .map((key) => ({ title: key, dataIndex: key }))}
        expandable={
          expand
            ? {
                expandedRowRender: (row) => <Expanded hit={row.hit} />,
                expandIcon: ({ expanded, onExpand, record }) => (
                  <a onClick={(e) => onExpand(record, e)}>
                    {expanded ? '收起明细' : rule.id === 18 ? '展开项目' : '展开明细'}
                  </a>
                ),
                columnWidth: 98,
              }
            : undefined
        }
      />
    </Modal>
  );
}
