import { useMemo } from 'react';
import dayjs from 'dayjs';
import { useSearchParams } from 'react-router-dom';
import { CARE } from '../model';
import { latest, periods, quarters, rangeSample, samples } from './sample';
const root = CARE + '/institutions';
export const label = '护理机构监管';
const listKeys = ['q', 'start', 'end', 'name', 'code', 'type', 'rule', 'page', 'size', 'sort', 'hit'];
export function useView() {
  const [params, setParams] = useSearchParams();
  function update(changes: Record<string, string | number>) {
    const next = new URLSearchParams(params);
    if ('q' in changes) {
      next.delete('start');
      next.delete('end');
    }
    Object.entries(changes).forEach(([key, value]) =>
      value ? next.set(key, String(value)) : next.delete(key)
    );
    setParams(next, { replace: true, preventScrollReset: true });
  }
  function link(path: string, keys?: string[], focus?: number) {
    const next = new URLSearchParams(params);
    if (keys)
      params.forEach((_, key) => {
        if (!keys.includes(key)) next.delete(key);
      });
    // Only the third level uses the preselected personal rule.
    next.delete('focus');
    if (focus) next.set('focus', String(focus));
    return next.size ? path + '?' + next.toString() : path;
  }
  const requested = Number(params.get('q') ?? latest);
  const fallback = periods[requested] ?? periods[latest];
  const start = params.get('start') || '';
  const end = params.get('end') || '';
  const valid = (date: string) => dayjs(date).format('YYYY-MM-DD') === date;
  const range = valid(start) && valid(end) && start <= end ? { start, end } : fallback;
  const quarter = periods.findIndex((p) => p.start === range.start && p.end === range.end);
  const data = useMemo(
    () => quarter >= 0 ? samples[quarter] : rangeSample(range.start, range.end),
    [quarter, range.start, range.end]
  );
  const endQuarter = periods.findIndex((p) => range.end <= p.end);
  return {
    q: endQuarter < 0 ? latest : endQuarter,
    range,
    period: quarters[quarter] ?? range.start + ' 至 ' + range.end,
    ...data,
    params,
    update,
    list: link(root, listKeys),
    institution: (code: string) => link(root + '/' + code, undefined),
    person: (code: string, id: string, focus?: number) =>
      link(root + '/' + code + '/' + id, undefined, focus),
  };
}
