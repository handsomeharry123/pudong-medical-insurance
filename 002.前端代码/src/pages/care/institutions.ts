import names from './institutionNames.json';

// 上海护理机构名称.xlsx supplies names in serial order. Codes and types are for demo use.
export const agencyTypes = ['养老机构', '居家护理机构', '未分类'];
function agencyType(name: string) {
  if (/护理站|居家养老/.test(name)) return agencyTypes[1];
  if (/养老院|养护院|敬老院|颐养院|老年公寓|养老公寓|长者照护之家/.test(name)) return agencyTypes[0];
  return agencyTypes[2];
}

export const careAgencies = names.map((name, index) => ({
  code: 'HL-310115-' + String(index + 1).padStart(3, '0'),
  name,
  type: agencyType(name),
}));
