import { useState } from 'react';
import { Button, Select, Table, Tooltip } from 'antd';
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip as ChartTip,
  XAxis,
  YAxis,
} from 'recharts';
import { Agency, missing, quarters, rules, samples, selectHits, totals } from './sample';
import { ruleOptions } from './RuleTable';
import { useView } from './view';

function change(current: number, previous: number, unit: string) {
  if (current == null || previous == null) return <Tooltip title="缺少可比数据">—</Tooltip>;
  const diff = current - previous;
  const rate = previous ? (diff > 0 ? '+' : '') + ((100 * diff) / previous).toFixed(2) + '%' : '—';
  return (diff === 0 ? '持平' : (diff > 0 ? '增加' : '减少') + Math.abs(diff) + unit) + '（' + rate + '）';
}
export default function History({ agency }: { agency: Agency }) {
  const { q, update, params } = useView();
  const [point, setPoint] = useState<number>();
  const rule = rules.find((r) => r.id === Number(params.get('historyRule')));
  const metrics = rule
    ? [
        ['涉及护理人员数', '人'],
        ['规则命中数量', rule.unit],
      ]
    : [
        ['疑点护理人员数', '人'],
        ['命中规则数', '条'],
        ['规则命中合计', '次'],
        ['涉及服务对象数', '人'],
      ];
  const metric = metrics[Number(params.get('metric'))] ? Number(params.get('metric')) : 0;
  const [name, unit] = metrics[metric];
  const series = samples.slice(0, q + 1).map(({ agencies }, index) => {
    const hits = agencies.find((a) => a.code === agency.code)?.hits;
    const selected = hits && (rule ? selectHits(hits, rule.id) : hits);
    const data = selected && totals(selected);
    const value = data
      ? (rule ? [data.people, data.count] : [data.people, data.ids.length, data.count, data.clients])[metric]
      : null;
    const status = !data ? '数据缺失' : !data.people && data.count && metric === 0 ? missing : '已覆盖';
    return { index, period: quarters[index], value: status === '已覆盖' ? value : null, status };
  });
  const now = series[q].value;
  const last = series[q - 1]?.value;
  const year = series[q - 4]?.value;
  const show = (v: number) => (v == null ? <Tooltip title="暂无可比数据">—</Tooltip> : v + unit);
  return (
    <>
      <div className="cs-row cs-trend">
        <h3>{name}趋势</h3>
        <Select
          aria-label="指标选择"
          value={metric}
          options={metrics.map(([label], value) => ({ label, value }))}
          onChange={(metric) => {
            setPoint(undefined);
            update({ metric });
          }}
        />
        <Select
          aria-label="规则筛选"
          showSearch
          optionFilterProp="label"
          popupMatchSelectWidth={410}
          value={rule?.id || 0}
          options={[{ value: 0, label: '全部规则' }, ...ruleOptions]}
          onChange={(historyRule) => {
            setPoint(undefined);
            update({ historyRule, metric: 0 });
          }}
        />
        <span>单位：{unit}</span>
      </div>
      <ResponsiveContainer width="100%" height={240}>
        <LineChart
          onClick={(state) => setPoint(state?.activePayload?.[0]?.payload?.index)}
          data={series.slice(-4)}
          margin={{ top: 28, right: 55, left: 12, bottom: 14 }}
        >
          <CartesianGrid vertical={false} stroke="#dce6f9" />
          <XAxis
            interval={0}
            dataKey="period"
            tickMargin={11}
            stroke="#667690"
            tickLine={false}
            fontSize={12}
          />
          <YAxis width={46} allowDecimals={false} stroke="#667690" tickLine={false} fontSize={12} />
          <ChartTip
            content={({ payload }) => {
              const row = payload?.[0]?.payload;
              return row ? (
                <div className="cs-card">
                  {row.period} · {show(row.value)} · {row.status}
                </div>
              ) : null;
            }}
          />
          <Line
            type="linear"
            dataKey="value"
            stroke="#115eff"
            strokeWidth={3}
            isAnimationActive={false}
            label={{ position: 'top', fill: '#172b4e', fontSize: 12, fontWeight: 600, offset: 10 }}
            dot={(props) => (
              <circle
                key={props.index}
                cx={props.cx}
                cy={props.cy}
                r={props.cy == null ? 0 : 6}
                fill={props.index === series.slice(-4).length - 1 ? '#115eff' : 'white'}
                stroke="#115eff"
                strokeWidth={2}
              />
            )}
            activeDot={{ r: 7, cursor: 'pointer' }}
          />
        </LineChart>
      </ResponsiveContainer>
      {series.length === 1 && <p>当前仅有 1 个季度数据</p>}
      {series
        .slice(-4)
        .filter((r) => r.value == null)
        .map((r) => (
          <p key={r.index}>
            {r.period} · {r.status}
          </p>
        ))}
      {point != null && (
        <div className="cs-note">
          {quarters[point]}
          <Button
            type="link"
            onClick={() => {
              setPoint(undefined);
              update({ q: String(point), tab: 'rules', detail: rule?.id || 'all', p: 1 });
            }}
          >
            查看该季度明细
          </Button>
        </div>
      )}
      <h3>{quarters[q]}对比</h3>
      <Table
        size="small"
        bordered
        pagination={false}
        dataSource={[{ name }]}
        rowKey="name"
        scroll={{ x: 730 }}
        columns={[
          { title: '指标', dataIndex: 'name' },
          { title: '本季度', render: () => show(now) },
          { title: '上季度', render: () => show(last) },
          { title: '上年同季度', render: () => show(year) },
          { title: '环比变化', render: () => change(now, last, unit) },
          { title: '同比变化', render: () => change(now, year, unit) },
        ]}
      />
    </>
  );
}
