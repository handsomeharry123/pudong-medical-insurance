import { useSearchParams } from 'react-router-dom';
import { CARE } from '../model';
import { latest, quarters, samples } from './sample';
const root = CARE + '/institutions';
export const label = '护理机构监管';
const listKeys = ['q', 'name', 'code', 'type', 'rule', 'page', 'size', 'sort', 'hit'];
export function useView() {
  const [params, setParams] = useSearchParams();
  function update(changes: Record<string, string | number>) {
    const next = new URLSearchParams(params);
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
  const q = quarters[Number(params.get('q') ?? latest)] ? Number(params.get('q') ?? latest) : latest;
  return {
    q,
    period: quarters[q],
    ...samples[q],
    params,
    update,
    list: link(root, listKeys),
    institution: (code: string) => link(root + '/' + code, undefined),
    person: (code: string, id: string, focus?: number) =>
      link(root + '/' + code + '/' + id, undefined, focus),
  };
}
