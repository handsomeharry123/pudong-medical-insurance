import { useState } from 'react';
import { Button, Empty, Input, Popover, Select, Table, Tag, Tooltip } from 'antd';
import { Link } from 'react-router-dom';
import { Agency, byWorker, missing, rules, ruleTitle, selectHits, totals } from './sample';
import { RuleTable, ruleOptions } from './RuleTable';
import Evidence, { Selection } from './Evidence';
import History from './History';
import { useView } from './view';

function Projects({ agency }: { agency: Agency }) {
  const { update } = useView();
  const [selection, setSelection] = useState<Selection>();
  const rows = rules
    .map((rule) => {
      const hits = selectHits(agency.hits, rule.id);
      return { rule, hits, people: totals(hits).people, unlinked: hits.filter((h) => !h.staff.length) };
    })
    .filter((row) => row.hits.length)
    .sort((a, b) => b.people - a.people || a.rule.id - b.rule.id);
  const max = Math.ceil(rows[0]?.people / 4) * 4;
  return (
    <>
      <div className="cs-row">
        <h3>各疑点项目涉及护理人员数</h3>
        <small>单位：人</small>
      </div>
      {max ? (
        <div className="cs-bars">
          {rows
            .filter((r) => r.people)
            .map(({ rule, people, hits, unlinked }) => (
              <Tooltip
                key={rule.id}
                title={
                  <>
                    {ruleTitle(rule)}
                    <br />
                    涉及 {people} 人 · 命中 {hits.length} {rule.unit}
                    <br />
                    {unlinked.length ? '部分记录暂缺人员关联' : '已全部关联'}
                    {rule.parts?.map((part) => (
                      <div key={part}>
                        {part} · {selectHits(hits, rule.id, part).length} {rule.unit}
                      </div>
                    ))}
                  </>
                }
              >
                <button type="button" onClick={() => update({ tab: 'rules', detail: rule.id })}>
                  <span>
                    规则{rule.id} · {rule.name}
                  </span>
                  <span className="cs-track">
                    <i style={{ width: (people / max) * 100 + '%' }} />
                    <b>{people}</b>
                  </span>
                </button>
              </Tooltip>
            ))}
          <div className="cs-scale">
            {[0, 1, 2, 3, 4].map((t) => (
              <span key={t}>{(max * t) / 4}</span>
            ))}
          </div>
        </div>
      ) : (
        <Empty description={rows.length ? '暂无可展示的人员关联数据' : '本季度暂无疑点项目'} />
      )}
      {rows
        .filter((r) => r.unlinked.length)
        .map(({ rule, hits, people, unlinked }) => (
          <div className="cs-note" key={rule.id}>
            规则{rule.id} {people ? unlinked.length + '条记录' : ''}
            {missing}
            <Button type="link" onClick={() => setSelection({ rule, hits })}>
              查看明细
            </Button>
          </div>
        ))}
      {selection && <Evidence selection={selection} close={() => setSelection(undefined)} agency={agency} />}
    </>
  );
}

const groups = ['命中1条规则', '命中2条规则', '命中3条及以上规则'];
function Distribution({ agency }: { agency: Agency }) {
  const { params, update } = useView();
  const people = byWorker(agency.hits);
  const group = Number(params.get('group'));
  const sizes = groups.map((_, i) => people.filter((w) => Math.min(3, w.ids.length) === i + 1).length);
  const max = Math.max(...sizes, 1);
  return (
    <>
      <div className="cs-row">
        <h3>疑点护理人员命中分布</h3>
        <small>单位：人</small>
      </div>
      {people.length > 0 && (
        <div className="cs-dist">
          <div className="cs-y">
            {[4, 3, 2, 1, 0].map((i) => (
              <span key={i}>{Math.ceil(max / 4) * i}</span>
            ))}
          </div>
          {sizes.map((n, i) => (
            <Tooltip
              key={i}
              title={groups[i] + ' · ' + n + '人 · ' + ((100 * n) / people.length).toFixed(2) + '%'}
            >
              <button aria-pressed={group === i + 1} onClick={() => update({ group: i + 1, p: 1 })}>
                <i style={{ height: (100 * n) / (4 * Math.ceil(max / 4)) + '%' }}>
                  <b>{n}</b>
                </i>
                <span>{groups[i]}</span>
              </button>
            </Tooltip>
          ))}
        </div>
      )}
      <People agency={agency} analysis />
    </>
  );
}

function Names({ ids }: { ids: number[] }) {
  const names = rules.filter((r) => ids.includes(r.id)).map((r) => <div key={r.id}>{ruleTitle(r)}</div>);
  return (
    <>
      {names.slice(0, 2)}
      {names.length > 2 && (
        <Popover trigger="click" content={names}>
          <Button type="link">+{names.length - 2}</Button>
        </Popover>
      )}
    </>
  );
}

function People({ agency, analysis = false }: { agency: Agency; analysis?: boolean }) {
  const { params, update, person } = useView();
  const group = Number(params.get('group'));
  const filter = analysis ? 0 : Number(params.get('filter'));
  const part = params.get('part') || undefined;
  const search = analysis ? '' : params.get('search') || '';
  const people = byWorker(agency.hits);
  const rows = people.filter(
    (w) =>
      (!group || group === Math.min(w.ids.length, 3)) &&
      (!filter || selectHits(w.hits, filter, part).length) &&
      (!search || w.name.includes(search.trim()) || w.id === search.trim())
  );
  const openRules = () => update({ tab: 'rules', detail: filter });
  const unlinked = filter && !totals(selectHits(agency.hits, filter, part)).people;
  const empty = !people.length
    ? '本季度暂无可关联的疑点护理人员'
    : unlinked
      ? missing
      : '暂无符合条件的护理人员，请调整筛选条件';
  return (
    <>
      <div className="cs-row cs-people">
        {!analysis && (
          <>
            <Input
              allowClear
              placeholder="姓名或工号"
              value={search}
              onChange={(e) => update({ search: e.target.value, p: 1 })}
            />
            <Select
              aria-label="命中规则"
              value={filter}
              showSearch
              optionFilterProp="label"
              popupMatchSelectWidth={410}
              options={[{ value: 0, label: '全部规则' }, ...ruleOptions]}
              onChange={(v) => update({ filter: v, part: '', p: 1 })}
            />
            <Select
              aria-label="人员分组"
              value={group}
              options={['全部分组', ...groups].map((label, value) => ({ label, value }))}
              onChange={(v) => update({ group: v, p: 1 })}
            />
          </>
        )}
        {group > 0 && (
          <Tag closable onClose={() => update({ group: '', p: 1 })}>
            {groups[group - 1]}
          </Tag>
        )}
        {filter > 0 && (
          <Tag closable onClose={() => update({ filter: '', part: '', p: 1 })}>
            规则{filter} {part}
          </Tag>
        )}
        <span>共 {rows.length} 人</span>
        {analysis && (
          <Button
            type="link"
            onClick={() => update({ tab: 'people', p: 1, filter: '', part: '', search: '', group: '' })}
          >
            查看全部人员
          </Button>
        )}
      </div>
      {filter > 0 && <p>以下为命中该规则的护理人员，指标按当季全部规则统计。</p>}
      <Table
        size="small"
        dataSource={rows}
        rowKey="id"
        scroll={{ x: analysis ? 660 : 730 }}
        locale={{
          emptyText: (
            <Empty description={empty}>
              {(!people.length || unlinked) && <Button onClick={openRules}>查看规则命中明细</Button>}
            </Empty>
          ),
        }}
        pagination={{
          current: Number(params.get('p')) || 1,
          pageSize: 10,
          showSizeChanger: false,
          onChange: (p) => update({ p }),
        }}
        columns={[
          { title: '姓名', dataIndex: 'name', width: 72 },
          { title: '工号', dataIndex: 'id', width: 85 },
          { title: '命中规则数', width: 91, render: (_, row) => row.ids.length + '条' },
          { title: '命中规则', render: (_, row) => <Names ids={row.ids} /> },
          { title: '规则命中合计', width: 106, render: (_, row) => row.count + '次' },
          ...(!analysis
            ? [{ title: '涉及服务对象数', width: 118, render: (_, row) => row.clients + '人' }]
            : []),
          {
            title: '操作',
            width: analysis ? 118 : 92,
            fixed: 'right',
            render: (_, row) => (
              <Link to={person(agency.code, row.id, filter)}>{analysis ? '查看人员详情' : '查看详情'}</Link>
            ),
          },
        ]}
      />
    </>
  );
}

export default function InstitutionTabs({ agency }: { agency: Agency }) {
  const { params, update } = useView();
  const tab = params.get('tab') || (params.get('rule') ? 'rules' : 'analysis');
  const section = params.get('section') || 'projects';
  const tabs = [
    ['analysis', '违规分析'],
    ['rules', '规则命中明细'],
    ['people', '人员记录（' + totals(agency.hits).people + '）'],
  ];
  return (
    <>
      <div className="cs-tabs" role="tablist">
        {tabs.map(([key, title]) => (
          <button role="tab" aria-selected={tab === key} key={key} onClick={() => update({ tab: key, p: 1 })}>
            {title}
          </button>
        ))}
      </div>
      {tab === 'analysis' && (
        <>
          <div className="cs-switch" role="tablist">
            {[
              ['projects', '当季疑点项目分析'],
              ['distribution', '当季违规人员分析'],
              ['history', '历史趋势'],
            ].map(([key, title]) => (
              <button
                role="tab"
                aria-selected={section === key}
                key={key}
                onClick={() => update({ section: key, p: 1, group: '', search: '', filter: '', part: '' })}
              >
                {title}
              </button>
            ))}
          </div>
          {section === 'projects' ? (
            <Projects agency={agency} />
          ) : section === 'distribution' ? (
            <Distribution agency={agency} />
          ) : (
            <History agency={agency} />
          )}
        </>
      )}
      {tab === 'rules' && <RuleTable agency={agency} hits={agency.hits} />}
      {tab === 'people' && <People agency={agency} />}
    </>
  );
}
