import {useMemo} from 'react';
import {useStored} from './useStored';
import {initialRecords,restoreSampleInstitution,recordInstitution,types} from './model';
import {Imported,validateFile,validateSheet} from './importData';

export function useReviewRecords(){
 const [sample,saveSample]=useStored('sample',true);
 const [records,setRecords]=useStored('records',initialRecords);
 // Refresh cached sample fields while retaining saved remarks and review history.
 const defaults=new Map(initialRecords.map(item=>[item.id,item]));
 return [useMemo(()=>records.map(saved=>{
  const item=sample?restoreSampleInstitution(saved):saved;
  const preset=item.example && defaults.get(item.id);
  if(!preset)return item;
  if(item.example==='night' && !item.businessNumber)return {...item,...preset};
  return {...item,person:preset.person,object:preset.object,category:preset.category||item.category,exampleDetails:preset.exampleDetails,missing:preset.missing,summary:item.candidates?.length?item.summary:preset.summary,exampleReference:preset.exampleReference,comparison:preset.comparison,institutionLabel:preset.institutionLabel};
 }),[records,sample]),setRecords,sample,saveSample] as const;
}

export const exampleFiles:Imported[]=[
 validateFile({
  name:'市级疑点表.xlsx',status:'成功',reason:'',
  sheets:types.filter(t=>initialRecords.some(r=>r.type===t.id&&r.origin)).map(t=>{
   const rows=initialRecords.filter(r=>r.type===t.id&&r.origin).map(r=>({
    '记录编号':r.id,'业务日期':r.date,'疑点类型编号':t.id,'护理机构':recordInstitution(r),'护理人员':r.person,'服务对象':r.object,
    ...Object.fromEntries((r.comparison||[]).map(([field,value])=>[field,value]))
   }));
   return validateSheet(t.id+' '+t.label,'疑点数据',rows);
  })
 }),
 validateFile({
  name:'相应原始记录.xlsx',status:'成功',reason:'',
  sheets:types.filter(t=>initialRecords.some(r=>r.type===t.id)).map(t=>validateSheet(t.id+' '+t.label,'基础数据',initialRecords.filter(r=>r.type===t.id).map(r=>({
   '业务编号':r.id,'服务日期':r.date,'服务对象':r.object,...r.exampleDetails,...Object.fromEntries((r.comparison||[]).map(([field,_,value])=>[field,value]))
  }))))
 }),
];
