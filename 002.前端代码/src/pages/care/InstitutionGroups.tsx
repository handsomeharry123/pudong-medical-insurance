import {useState} from 'react';
import {Button,Checkbox,Empty,Input,Modal,Popconfirm,Space,message} from 'antd';
import {PlusOutlined} from '@ant-design/icons';
import {sampleInstitutionCode} from './model';
import {useStored} from './useStored';

type Group={name:string;codes:string[]};
type Props={
 sample:boolean;
 roster:{code:string;name:string}[];
 chosen:string[];
 onUse:(codes:string[])=>void;
};

export default function InstitutionGroups({sample,roster,chosen,onUse}:Props){
 const [saved,setSaved]=useStored<Group[]>(sample?'registry-institution-groups':'actual-institution-groups',[]);
 const [draft,setDraft]=useState<Group|null>(null);
 const [originalName,setOriginalName]=useState<string|null>(null);
 const [search,setSearch]=useState('');
 const [membersOnly,setMembersOnly]=useState(false);
 const groups=saved.map(group=>({
  name:group.name,
  codes:Array.from(new Set(sample?group.codes.map(sampleInstitutionCode):group.codes))
 }));
 const available=new Set(roster.map(i=>i.code));
 const members=new Set(draft?.codes);
 const results=roster.filter(i=>(!membersOnly||members.has(i.code))&&(i.code+i.name).includes(search.trim()));
 const missing=draft?.codes.filter(code=>!available.has(code)&&code.includes(search.trim()))??[];
 const name=draft?.name.trim()||'';
 const duplicate=groups.some(g=>g.name!==originalName&&g.name.trim()===name);

 function openEditor(group?:Group){
  setOriginalName(group?.name??null);
  setDraft(group??{name:'',codes:[]});
  setSearch('');
  setMembersOnly(false);
 }
 function save(){
  if(!draft||!name||duplicate)return;
  const group={name,codes:draft.codes};
  setSaved(originalName===null?[...groups,group]:groups.map(g=>g.name===originalName?group:g));
  setDraft(null);
  message.success('已保存常用机构组');
 }
 function toggleMembers(codes:string[],checked:boolean){
  if(!draft)return;
  const next=new Set(members);
  for(const code of codes){
   if(checked)next.add(code);
   else next.delete(code);
  }
  setDraft({...draft,codes:Array.from(next)});
 }

 return <>
  <Button type="primary" icon={<PlusOutlined/>} onClick={()=>openEditor()}>创建机构组</Button>
  {!groups.length&&<Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="暂无常用机构组"/>}
  <div className="care-group-list">
   {groups.map(group=>{
    const usable=group.codes.filter(code=>available.has(code));
    return <div key={group.name} className="care-group-row">
     <div><strong>{group.name}</strong> <span>{group.codes.length} 家</span></div>
     <Space size={12}>
      <Button type="link" disabled={!usable.length} onClick={()=>onUse(usable)}>加入已选</Button>
      <Button type="link" onClick={()=>openEditor(group)}>编辑</Button>
      <Popconfirm title="删除机构组" description={<>确认删除“{group.name}”吗？</>}
       okText="确认删除" cancelText="取消" okButtonProps={{danger:true}}
       onConfirm={()=>setSaved(old=>old.filter(g=>g.name!==group.name))}>
       <Button type="link" danger>删除</Button>
      </Popconfirm>
     </Space>
    </div>;
   })}
  </div>
  <Modal centered title={originalName===null?'创建机构组':'编辑机构组'} open={!!draft} width={560}
   onCancel={()=>setDraft(null)} onOk={save} okText="保存机构组" cancelText="取消"
   okButtonProps={{disabled:!name||duplicate}}>
   {draft&&<Space direction="vertical" size={12} style={{width:'100%'}}>
    <Input placeholder="常用机构组名称" value={draft.name} status={duplicate?'error':undefined}
     onChange={e=>setDraft({...draft,name:e.target.value})}/>
    {duplicate&&<span role="alert" style={{color:'#cf1322'}}>机构组名称已存在</span>}
    <div className="care-spread">
     <strong>组内机构 {members.size} 家</strong>
     <Button size="small" disabled={!chosen.some(code=>available.has(code)&&!members.has(code))}
      onClick={()=>toggleMembers(chosen.filter(code=>available.has(code)),true)}>添加当前已选机构</Button>
    </div>
    <Input allowClear placeholder="搜索机构代码或名称" value={search} onChange={e=>setSearch(e.target.value)}/>
    <Checkbox checked={membersOnly} onChange={e=>setMembersOnly(e.target.checked)}>仅看组内机构</Checkbox>
    <div className="care-selection" style={{height:280,marginTop:0}}>
     {results.map(i=><Checkbox key={i.code} checked={members.has(i.code)}
      onChange={e=>toggleMembers([i.code],e.target.checked)}>{i.code}　{i.name}</Checkbox>)}
     {missing.map(code=>
      <Checkbox key={code} checked onChange={()=>toggleMembers([code],false)}>{code}（当前名录外）</Checkbox>)}
     {!results.length&&!missing.length&&
      <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="暂无匹配机构"/>}
    </div>
   </Space>}
  </Modal>
 </>;
}
