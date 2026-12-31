import {useCallback,useRef,useState} from 'react';
import type {SetStateAction} from 'react';

const keyFor=(key:string)=>'care-demo-document-v3-'+key;

// Import and review are separate routes. Persist the entire batch before the
// review page reads it, rolling back any partial writes on quota errors.
export function storeBatch(values:Record<string,unknown>){
 const previous=new Map<string,string|null>();
 try{
  for(const [key,value] of Object.entries(values)){
   const storageKey=keyFor(key);
   const old=localStorage.getItem(storageKey);
   localStorage.setItem(storageKey,JSON.stringify(value));
   previous.set(storageKey,old);
  }
 }catch(error){
  for(const [key,old] of Array.from(previous).reverse()){
   if(old===null)localStorage.removeItem(key);
   else localStorage.setItem(key,old);
  }
  throw error;
 }
}

export function useStored<T>(key:string, initial:T) {
 const storageKey=keyFor(key);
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
