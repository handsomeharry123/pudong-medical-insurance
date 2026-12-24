import {useCallback,useRef,useState} from 'react';
import type {SetStateAction} from 'react';

export function useStored<T>(key:string, initial:T) {
 const storageKey='care-demo-document-v3-'+key;
 const [value,setValue]=useState<T>(()=>{
  try {
   const raw=localStorage.getItem(storageKey);
   return raw?JSON.parse(raw):initial;
  }catch{return initial;}
 });
 const current=useRef(value);
 const update=useCallback((action:SetStateAction<T>)=>{
  const next=typeof action==='function'?(action as (previous:T)=>T)(current.current):action;
  current.current=next;
  try{localStorage.setItem(storageKey,JSON.stringify(next));}catch{/* Retain the current demonstration state if storage is unavailable. */}
  setValue(next);
 },[storageKey]);
 return [value,update] as const;
}
