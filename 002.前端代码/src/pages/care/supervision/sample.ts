import dayjs from 'dayjs';
import { agencyTypes, careAgencies } from '../institutions';

export type Rule = {
  id: number;
  name: string;
  unit: string;
  note?: string;
  parts?: string[];
};
export const rules: Rule[] = [
  { id: 1, name: '服务签到签退时间间隔小于60分钟', unit: '条服务记录', note: '实际服务时长少于58分钟' },
  { id: 2, name: '签到经纬度与签退经纬度一致', unit: '组', note: '按记录比对组计数，参与比对的坐标待核实' },
  { id: 3, name: '居家机构护理员在23点至次日5点签到', unit: '条签到记录' },
  { id: 4, name: '住院期间发生长护险服务结算', unit: '条', note: '按业务单据计数，判定日期待核实' },
  {
    id: 5,
    name: '签到数据与服务确认日期数据不匹配',
    unit: '条',
    parts: ['有签到无确认', '有确认无签到'],
    note: '分别统计有签到无确认、有确认无签到的记录',
  },
  {
    id: 6,
    name: '护理人员日服务时长大于等于9小时',
    unit: '人日',
    note: '按护理人员与疑点日期去重，同日多笔服务只计一次',
  },
  { id: 7, name: '服务超评估有效期结算', unit: '条服务记录' },
  {
    id: 12,
    name: '服务内容表 ZT=1 且无相应服务签到',
    unit: '条护理内容记录',
    note: 'ZT=1 为源规则条件，字段含义待确认',
  },
  {
    id: 14,
    name: '同一护理人员同日上家签退与下家签到间隔不超过2分钟',
    unit: '组',
    note: '一组接续服务计一次，上下家配对规则待核实',
  },
  {
    id: 15,
    name: '长护险结算当天发生门急诊或药店购药',
    unit: '条',
    note: '按长护险结算记录统计，暂缺人员关联',
  },
  {
    id: 17,
    name: '结算时长超过规则阈值',
    unit: '个周期',
    parts: ['2级3级当周结算超过4小时', '5级6级当月结算超过日均1小时'],
    note: '按服务对象与结算周期去重',
  },
  {
    id: 18,
    name: '护理服务人员就诊日发生长护险结算',
    unit: '人日',
    note: '按疑点天数统计，三表关联关系待核实',
  },
  {
    id: 19,
    name: '护理内容表结算护理员与当天签到护理员不一致',
    unit: '条',
    note: '同一疑点涉及两名护理员，机构只计一次',
  },
];
export const ruleTitle = (r: Rule) => '规则' + r.id + ' · ' + r.name;
export const missing = '暂缺人员关联';
export const quarters = [
  '2025年第一季度',
  '2025年第二季度',
  '2025年第三季度',
  '2025年第四季度',
  '2026年第一季度',
];
export const latest = quarters.length - 1;
const quarterStartDate = (q: number) => dayjs('2025-01-01').add(q * 3, 'month');
export const periods = quarters.map((_, q) => ({
  start: quarterStartDate(q).format('YYYY-MM-DD'),
  end: quarterStartDate(q + 1).subtract(1, 'day').format('YYYY-MM-DD'),
}));
export const types = agencyTypes;
export type Worker = { id: string; name: string };
export type Hit = {
  id: string;
  rule: number;
  part?: string;
  staff: Worker[];
  clients: string[];
  date: string;
};
export type Agency = { name: string; code: string; type: string; hits: Hit[] };
export const distinct = <T>(values: T[]) => Array.from(new Set(values));
export function totals(hits: Hit[]) {
  return {
    people: distinct(hits.flatMap((h) => h.staff.map((w) => w.id))).length,
    count: hits.length,
    clients: distinct(hits.flatMap((h) => h.clients)).length,
    ids: distinct(hits.map((h) => h.rule)).sort((a, b) => a - b),
  };
}
export function selectHits(hits: Hit[], id: number, part?: string) {
  return hits.filter((h) => h.rule === id && (!part || part === h.part));
}
export function byWorker(hits: Hit[]) {
  const rows = new Map<string, Worker & { hits: Hit[] }>();
  for (const hit of hits)
    for (const person of hit.staff) {
      if (!rows.has(person.id)) rows.set(person.id, { ...person, hits: [] });
      rows.get(person.id)!.hits.push(hit);
    }
  return Array.from(rows.values(), (row) => ({ ...row, ...totals(row.hits) })).sort(
    (a, b) => b.ids.length - a.ids.length || b.count - a.count
  );
}
export function association(hits: Hit[]) {
  const linked = hits.filter((h) => h.staff.length).length;
  if (!hits.length) return '—';
  if (!linked) return missing;
  return linked === hits.length ? '已全部关联' : '部分已关联';
}

// Demo fixtures contain one row per business hit. Related staff and evidence
// are nested so joining them cannot inflate the institution's hit count.
const examples = [
  { headcount: 24, count: 136, clients: 57 },
  { headcount: 21, count: 112, clients: 48 },
  { headcount: 18, count: 95, clients: 42 },
  { headcount: 16, count: 79, clients: 38 },
];
// Rule, distinct staff, hits and starting staff index in the reference quarter.
const firstRules = [
  [5, 15, 30, 0],
  [19, 10, 18, 14],
  [1, 9, 16, 4],
  [6, 8, 21, 7],
  [4, 5, 11, 10],
  [3, 3, 8, 0],
  [17, 2, 14, 12],
  [15, 0, 18, 0],
];
const surnames = '王李张陈周刘吴徐孙赵郑许林何杨';
const given = '芳华敏娟丽琴燕霞梅兰静英萍玲洁莹珍';
const pad = (n: number) => String(n).padStart(3, '0');
export const clientName = (code: string) => {
  const index = Number(code.slice(-3));
  return surnames[Math.floor(index / given.length)] + '*' + given[index % given.length];
};

function sample(index: number, q: number): Agency {
  // Rotate the demo agencies with no hits each quarter, keeping the detail examples available.
  if (index >= examples.length && (index * 7 + q * 3) % 10 < 3) {
    return { ...careAgencies[index], hits: [] };
  }
  const example = examples[index];
  const suffix = pad(index + 1);
  const headcount = example?.headcount ?? (index === 37 ? 0 : 6 + Number(index < 13));
  const size = index === 0 ? [15, 12, 16, 18, 24][q] : Math.max(0, headcount - (latest - q));
  // Some agencies have only a few records, so shorter ranges can exclude them.
  const count = example?.count ?? (index < 38 ? 32 + Number(index < 18) : 1 + ((index * 13 + q) % 32));
  const clients = example?.clients ?? 21 + Number(index < 18);
  const staff = Array.from({ length: size }, (_, i) => ({
    id: pad(index + 1) + pad(i + 1),
    name: surnames[i % surnames.length] + '*' + given[(i + index) % given.length],
  }));
  const plan = rules.filter((r) => r.id !== 15).map((r) => r.id);
  const ids = size
    ? Array.from(
        { length: Math.max(3, Math.min(9 - index, 7)) },
        (_, i) => plan[(i + index - 1) % plan.length]
      )
    : [15];
  const distribution: number[][] =
    index === 0
      ? firstRules.map(([rule, n, total, start]) => [
          rule,
          Math.ceil((n * size) / 24),
          Math.ceil((total * size) / 24),
          q === latest ? start : undefined,
        ])
      : ids.map((id, i) => [
          id,
          Math.min(size, Math.ceil(size / ids.length) + 1),
          Math.floor(count / ids.length) + Number(i < count % ids.length),
        ]);
  const quarterStart = quarterStartDate(q);
  const hits: Hit[] = [];
  let offset = 0;
  let client = 0;
  for (const [rule, involved, n, firstStaff] of distribution) {
    const parts = rules.find((r) => r.id === rule)!.parts;
    const start = firstStaff ?? offset;
    for (let i = 0; i < n; i++) {
      const people: Worker[] = [];
      if (involved && !(index === 5 && i === n - 1)) {
        people.push(staff[(start + (i % involved)) % size]);
        if (rule === 19) people.push(staff[(start + ((i + 1) % involved)) % size]);
      }
      const day = quarterStart.add((index + i * 7) % 90, 'day');
      const objects = Array.from(
        { length: rule === 6 ? 6 : [2, 14].includes(rule) ? 2 : 1 },
        () => suffix + pad((client++ % clients) + 1)
      );
      hits.push({
        rule,
        part: parts?.[i % 2],
        staff: people,
        clients: objects,
        date: day.format('YYYY-MM-DD'),
        id: q + suffix + pad(hits.length + 1),
      });
    }
    offset += involved;
  }
  return { ...careAgencies[index], hits };
}
export const samples = quarters.map((_, q) => {
  const agencies = careAgencies.map((_, i) => sample(i, q));
  return { agencies };
});

export function rangeSample(start: string, end: string) {
  const agencies = samples[latest].agencies.map((agency, index) => ({
    ...agency,
    hits: samples.flatMap((quarter) =>
      quarter.agencies[index].hits.filter((hit) => hit.date >= start && hit.date <= end)
    ),
  }));
  return { agencies };
}

// A known worker may have no hits in another covered quarter.
export function workerProfile(agency: Agency, id: string) {
  const current = byWorker(agency.hits).find((worker) => worker.id === id);
  if (current) return current;
  for (const quarter of samples) {
    const org = quarter.agencies.find((a) => a.code === agency.code);
    const person = org?.hits.flatMap((h) => h.staff).find((w) => w.id === id);
    if (person) return { ...person, hits: [], ...totals([]) };
  }
}
