import { useState } from 'react';
import { Button, Select, Table, Tooltip } from 'antd';
import { InfoCircleOutlined } from '@ant-design/icons';
import {
  Agency,
  association,
  Hit,
  missing,
  Rule,
  rules,
  ruleTitle,
  selectHits,
  totals,
  Worker,
} from './sample';
import Evidence, { Selection } from './Evidence';
import { useView } from './view';

export const ruleOptions = rules.map((rule) => ({ label: ruleTitle(rule), value: rule.id }));
function ratioInfo(rule: Rule, part?: string) {
  if (rule.id === 15) return missing;
  if (rule.id === 6 || rule.id === 18) return '疑点服务天数／实际服务天数，缺少完整服务天数';
  if (rule.id === 17 && !part) return '周、月按子项分别统计，缺少完整服务周期';
  if (rule.id === 17)
    return part?.includes('当月')
      ? '超出阈值的月数／服务期全部月数，缺少完整服务月份'
      : '超出阈值的周数／服务期全部周数，缺少完整服务周数';
  return '涉及的去重服务次数／全部服务次数，缺少完整服务记录';
}
export function RuleTable({ agency, hits, worker }: { agency: Agency; hits: Hit[]; worker?: Worker }) {
  const { params, update, period } = useView();
  const [selection, setSelection] = useState<Selection>();
  const expanded = worker ? ['5', '17'] : params.get('expanded')?.split(',') || [];
  const key = worker ? 'focus' : 'detail';
  const value = Number(params.get(key) ?? params.get('rule')) || 0;
  const data = rules
    .map((rule) => {
      function row(part?: string) {
        const selected = selectHits(hits, rule.id, part);
        return { key: part || String(rule.id), rule, part, hits: selected, people: totals(selected).people };
      }
      return { ...row(), children: rule.parts?.map(row) };
    })
    .filter((row) => value === -1 || (value ? row.rule.id === value : row.hits.length > 0));
  const options = [{ value: 0, label: '仅看命中规则' }, { value: -1, label: '全部适用规则' }, ...ruleOptions];
  const personView = !!worker;
  return (
    <>
      <div className="cs-row cs-rule-filter">
        <Select
          aria-label="规则选择范围"
          showSearch
          optionFilterProp="label"
          options={options}
          value={value}
          onChange={(v) => update({ [key]: v || 'all' })}
        />
      </div>
      <Table
        size="small"
        rowKey="key"
        dataSource={data}
        pagination={false}
        scroll={{ x: personView ? 690 : 810 }}
        expandable={{
          expandedRowKeys: expanded,
          onExpandedRowsChange: (keys) => update({ expanded: keys.join(',') }),
          showExpandColumn: !worker,
          indentSize: 0,
        }}
        columns={[
          {
            title: personView ? '规则指标序号' : '规则编号',
            width: 118,
            render: (_, row) => '规则' + row.rule.id,
          },
          {
            title: personView ? '规则指标名称' : '规则名称',
            render: (_, row) => (
              <>
                {row.part || row.rule.name}{' '}
                <Tooltip title={row.rule.note || '按' + row.rule.unit + '计数'}>
                  <InfoCircleOutlined className="cs-info" />
                </Tooltip>
              </>
            ),
          },
          {
            title: '命中数量',
            width: 124,
            align: 'right',
            render: (_, row) => {
              const n = row.hits.length;
              if (personView && row.rule.id === 15) return missing;
              if (personView && row.rule.id === 2) return n + ' 组记录比对';
              if (personView && [6, 18].includes(row.rule.id)) return n + ' 个疑点日';
              if (personView && row.rule.id === 14) return n + ' 组接续服务';
              return (
                n +
                ' ' +
                (row.part?.includes('当周') ? '周' : row.part?.includes('当月') ? '个月' : row.rule.unit)
              );
            },
          },
          ...(personView
            ? [
                {
                  title: '疑点占比',
                  width: 99,
                  render: (_, row) => (
                    <Tooltip title={period + ' · ' + ratioInfo(row.rule, row.part)}>
                      <span className="cs-calc" tabIndex={0}>
                        —
                      </span>
                    </Tooltip>
                  ),
                },
              ]
            : [
                {
                  title: '涉及护理人员数',
                  width: 118,
                  render: (_, row) => (row.hits.length && !row.people ? '—' : row.people + '人'),
                },
                {
                  title: '人员关联状态',
                  width: 120,
                  render: (_, row) => (
                    <Tooltip
                      title={
                        row.hits.length
                          ? '已关联 ' +
                            row.hits.filter((h) => h.staff.length).length +
                            ' / ' +
                            row.hits.length +
                            ' 条记录'
                          : undefined
                      }
                    >
                      {association(row.hits)}
                    </Tooltip>
                  ),
                },
              ]),
          {
            title: '操作',
            width: personView ? 95 : 162,
            fixed: 'right',
            render: (_, row) => (
              <div className="cs-actions">
                {!personView && (
                  <Button
                    type="link"
                    disabled={!row.people}
                    onClick={() =>
                      update({
                        tab: 'people',
                        filter: row.rule.id,
                        part: row.part || '',
                        p: 1,
                        search: '',
                        group: '',
                      })
                    }
                  >
                    查看人员
                  </Button>
                )}
                {row.hits.length > 0 && (
                  <Button type="link" onClick={() => setSelection(row)}>
                    查看明细
                  </Button>
                )}
              </div>
            ),
          },
        ]}
      />
      {selection && (
        <Evidence
          agency={agency}
          worker={worker}
          selection={selection}
          close={() => setSelection(undefined)}
        />
      )}
    </>
  );
}
