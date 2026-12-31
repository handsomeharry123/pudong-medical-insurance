import { useState } from 'react';
import dayjs from 'dayjs';
import { Button, DatePicker, Empty, Input, Select, Table, Tooltip, Typography } from 'antd';
import { BankOutlined, UserOutlined } from '@ant-design/icons';
import { Link, useParams } from 'react-router-dom';
import ProfilePageHeader from '../../analysis/ProfilePageHeader';
import { CARE } from '../model';
import {
  Agency,
  latest,
  missing,
  periods,
  quarters,
  rules,
  ruleTitle,
  selectHits,
  totals,
  types,
  workerProfile,
  Worker,
} from './sample';
import InstitutionTabs from './InstitutionTabs';
import { RuleTable } from './RuleTable';
import '../../analysis/profiles.css';
import './supervision.css';

import { label, useView } from './view';
function Period() {
  const { period, update } = useView();
  return (
    <Select
      aria-label="统计周期"
      title={period}
      value={period}
      options={[
        ...(!quarters.includes(period) ? [{ value: period, disabled: true }] : []),
        ...quarters.map((value) => ({ value })).reverse(),
      ]}
      onChange={(v) => update({ q: String(quarters.indexOf(v)), page: 1, p: 1 })}
    />
  );
}
function Copy({ value }: { value: string }) {
  return <Typography.Text copyable={{ text: value, tooltips: ['复制', '已复制'] }}>{value}</Typography.Text>;
}
function Metrics({
  data,
  level,
  onClick,
  active,
  hitCount,
}: {
  data: ReturnType<typeof totals>;
  level: 'district' | 'agency' | 'person';
  hitCount?: number;
  onClick?: () => void;
  active?: boolean;
}) {
  const items = [
    { name: '疑点护理人员数', value: data.people, unit: '人' },
    { name: '命中规则数', value: data.ids.length, unit: '条' },
    { name: '规则命中合计', value: data.count, unit: '次', tip: '按各规则的业务粒度统计后汇总' },
    { name: '涉及服务对象数', value: data.clients, unit: '人' },
  ];
  if (hitCount !== undefined) {
    const tip = !onClick
      ? '当前仅显示命中所选规则的机构'
      : active ? '点击查看全部机构' : '统计周期内至少命中一条规则的机构，点击仅查看命中机构';
    items.splice(0, 2, { name: '命中机构数', value: hitCount, unit: '家', tip }, items[0]);
  }
  if (level === 'person') items.shift();
  return (
    <div className="cs-metrics">
      {items.map(({ name, value, unit, tip }, i) => {
        const actionable = i === 0 ? onClick : undefined;
        return (
          <Tooltip key={name} title={tip}>
            <button
              type="button"
              className="cs-card"
              aria-disabled={!actionable}
              tabIndex={actionable || tip ? 0 : -1}
              onClick={actionable}
              aria-pressed={actionable ? active : undefined}
            >
              {name}
              <strong>
                {value.toLocaleString('en-US')} <small>{unit}</small>
              </strong>
            </button>
          </Tooltip>
        );
      })}
    </div>
  );
}

function Overview() {
  const { params, update, institution, agencies, range } = useView();
  const read = () => ({
    ...range,
    name: params.get('name') || '',
    code: params.get('code') || '',
    type: params.get('type') || '',
    rule: Number(params.get('rule')),
  });
  const [form, setForm] = useState(read);
  const query = read();
  const selected = rules.find((r) => r.id === query.rule);
  const sort = params.get('sort') || 'people-descend';
  const [field, direction] = sort.split('-');
  const active = params.has('hit');
  const matches = agencies
    .filter(
      (a) =>
        a.name.includes(query.name) && a.code.includes(query.code) && (!query.type || a.type === query.type)
    )
    .map((a) => {
      const hits = selected ? selectHits(a.hits, selected.id) : a.hits;
      const stats = totals(hits);
      return { ...a, ...stats, hits, ids: selected ? totals(a.hits).ids : stats.ids };
    });
  const matched = matches.filter((a) => a.count > 0);
  const district = totals(matched.flatMap((a) => a.hits));
  const rows = (active || selected ? matched : matches).sort((a, b) => {
    if (field === 'people' && (!a.people || !b.people)) return b.people - a.people || b.count - a.count;
    const diff = field === 'people' ? a.people - b.people : a.count - b.count;
    return (direction === 'ascend' ? diff : -diff) || b.count - a.count;
  });
  const sortBy = (key: string) => ({
    key,
    sorter: true,
    sortOrder: field === key ? (direction as 'ascend' | 'descend') : null,
    sortDirections: ['descend', 'ascend', 'descend'] as ('ascend' | 'descend')[],
  });
  function reset() {
    const defaults = { ...periods[latest], name: '', code: '', type: '', rule: 0 };
    setForm(defaults);
    update({ ...defaults, q: '', sort: '', page: 1, hit: 0 });
  }
  return (
    <>
      <ProfilePageHeader title={label} parents={[{ title: '长护险监管', to: CARE }]} />
      <Metrics
        level="district"
        data={district}
        hitCount={matched.length}
        active={active}
        onClick={selected ? undefined : () => update({ hit: active ? 0 : 1, page: 1 })}
      />
      <form
        className="cs-card cs-search"
        onSubmit={(e) => {
          e.preventDefault();
          update({ ...form, q: '', name: form.name.trim(), code: form.code.trim(), hit: 0, page: 1 });
        }}
      >
        <label>
          机构名称
          <Input
            placeholder="请输入机构名称"
            allowClear
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
          />
        </label>
        <label>
          机构代码
          <Input
            placeholder="请输入机构代码"
            allowClear
            value={form.code}
            onChange={(e) => setForm({ ...form, code: e.target.value })}
          />
        </label>
        <label>
          机构类型
          <Select
            value={form.type}
            options={['全部机构类型', ...types].map((label, i) => ({ label, value: i ? label : '' }))}
            onChange={(type) => setForm({ ...form, type })}
          />
        </label>
        <label>
          命中规则
          <Select
            showSearch
            optionFilterProp="label"
            popupMatchSelectWidth={420}
            value={form.rule}
            options={[
              { label: '全部规则', value: 0 },
              ...rules.map((r) => ({ label: ruleTitle(r), value: r.id })),
            ]}
            onChange={(rule) => setForm({ ...form, rule })}
          />
        </label>
        <div className="cs-period">
          <label htmlFor="cs-start">统计周期</label>
          <DatePicker.RangePicker
            id={{ start: 'cs-start', end: 'cs-end' }}
            placeholder={['开始日期', '结束日期']}
            separator="至"
            allowClear={false}
            value={[dayjs(form.start), dayjs(form.end)]}
            onChange={(_, [start, end]) => setForm({ ...form, start, end })}
          />
        </div>
        <div className="cs-search-actions">
          <Button onClick={reset}>重置</Button>
          <Button type="primary" htmlType="submit">
            查询
          </Button>
        </div>
      </form>
      <section className="cs-card cs-results">
        <div className="cs-row">
          <h3>共 {rows.length} 家机构</h3>
          {selected && <span>当前按{ruleTitle(selected)}统计</span>}
        </div>
        <Table
          size="small"
          rowKey="code"
          dataSource={rows}
          scroll={{ x: 1000 }}
          locale={{ emptyText: matches.length ? '所选周期暂无符合条件的命中记录' : '暂无符合条件的机构' }}
          pagination={{
            current: Number(params.get('page')) || 1,
            pageSize: Number(params.get('size')) || 10,
            showSizeChanger: true,
            pageSizeOptions: [10, 20],
          }}
          onChange={({ current, pageSize }, _, sorter, extra) => {
            const order = Array.isArray(sorter) ? sorter[0] : sorter;
            update({
              page: extra.action === 'sort' ? 1 : current,
              size: pageSize,
              sort: order.order ? order.columnKey + '-' + order.order : '',
            });
          }}
          columns={[
            {
              title: '机构名称',
              width: 226,
              render: (_, a) => (
                <div className="cs-name">
                  <BankOutlined />
                  {a.name}
                </div>
              ),
            },
            { title: '机构代码', width: 155, render: (_, a) => <Copy value={a.code} /> },
            { title: '机构类型', width: 112, dataIndex: 'type' },
            {
              title: selected ? '命中规则数（全规则）' : '命中规则数',
              align: 'center',
              render: (_, a) => (
                <Tooltip
                  title={rules
                    .filter((r) => a.ids.includes(r.id))
                    .map((r) => (
                      <div key={r.id}>{ruleTitle(r)}</div>
                    ))}
                >
                  {a.ids.length}条
                </Tooltip>
              ),
            },
            {
              title: '疑点护理人员数',
              width: 150,
              align: 'center',
              ...sortBy('people'),
              render: (_, a) => (a.people || !a.count ? a.people + '人' : missing),
            },
            {
              title: selected ? '该规则命中数量' : '规则命中合计',
              width: 145,
              align: 'center',
              ...sortBy('count'),
              render: (_, a) => a.count + (selected?.unit || '次'),
            },
            { title: '涉及服务对象数', width: 127, align: 'center', render: (_, a) => a.clients + '人' },
            {
              title: '操作',
              align: 'center',
              fixed: 'right',
              width: 90,
              render: (_, a) => <Link to={institution(a.code)}>查看详情</Link>,
            },
          ]}
        />
      </section>
    </>
  );
}

function Profile({ agency, person }: { agency: Agency; person?: Worker }) {
  return (
    <aside className="cs-card cs-profile">
      <h2>{person ? '护理人员基础信息' : '机构档案'}</h2>
      {person ? (
        <UserOutlined className="cs-avatar" />
      ) : (
        <img alt="护理机构" src="/images/hospital-default.png" />
      )}
      <dl>
        {person ? (
          <>
            <dt>姓名</dt>
            <dd>{person.name}</dd>
            <dt>工号</dt>
            <dd>
              <Copy value={person.id} />
            </dd>
            <dt>本次查看机构</dt>
            <dd>{agency.name}</dd>
          </>
        ) : (
          <>
            <dt>机构名称</dt>
            <dd>{agency.name}</dd>
            <dt>机构代码</dt>
            <dd>
              <Copy value={agency.code} />
            </dd>
            <dt>机构类型</dt>
            <dd>{agency.type}</dd>
          </>
        )}
        <dt>统计周期</dt>
        <dd>
          <Period />
        </dd>
      </dl>
    </aside>
  );
}

function Detail({ agency, worker }: { agency: Agency; worker?: string }) {
  const { params, list, institution, update } = useView();
  const person = worker ? workerProfile(agency, worker) : undefined;
  const title = person ? '护理人员详情' : agency.name;
  const parents = [{ title: label, to: list }];
  if (person) parents.push({ title: agency.name, to: institution(agency.code) });
  const showPeople = () => update({ tab: 'people', group: '', search: '', filter: '', part: '', p: 1 });
  return (
    <>
      <ProfilePageHeader parents={parents} title={title} />
      {worker && !person ? (
        <Empty description="暂无符合条件的护理人员" />
      ) : (
        <div className="cs-layout">
          <Profile agency={agency} person={person} />
          <div className="cs-main">
            <Metrics
              data={person || totals(agency.hits)}
              level={person ? 'person' : 'agency'}
              onClick={person ? undefined : showPeople}
            />
            <section className="cs-card cs-detail">
              {person ? (
                <>
                  <div className="cs-row">
                    <h2>规则指标详情</h2>
                  </div>
                  <RuleTable agency={agency} worker={person} hits={person.hits} />
                </>
              ) : (
                <InstitutionTabs agency={agency} />
              )}
            </section>
          </div>
        </div>
      )}
    </>
  );
}

export default function CareSupervision() {
  const { code, worker } = useParams();
  const { agencies, period } = useView();
  const agency = agencies.find((a) => a.code === code);
  return (
    <main className="profiles-page cs-page">
      {!code ? (
        <Overview />
      ) : agency ? (
        <Detail key={[code, worker, period].join('/')} agency={agency} worker={worker} />
      ) : (
        <Empty description="暂无符合条件的机构" />
      )}
    </main>
  );
}
