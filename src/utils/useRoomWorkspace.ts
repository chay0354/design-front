import { useEffect, useRef, useState, type SetStateAction } from 'react'
import { supabase } from '../lib/supabase'

/** Local cache stays available offline. A failed server read must never overwrite server data. */
export function useRoomWorkspace<T>(userId:string, roomKey:string, kind:'notes'|'basket'|'story'|'checklist'|'mix', cacheKey:string, initial:()=>T) {
  const [value,setValue] = useState<T>(initial)
  const [status,setStatus] = useState<'loading'|'saved'|'local'>('loading')
  const current=useRef(value)
  const dirty=useRef(false)
  const hydrated=useRef(false)
  const queue=useRef<Promise<void>>(Promise.resolve())
  const saveLocal=(next:T)=>{try{localStorage.setItem(cacheKey,JSON.stringify(next))}catch{}}
  const saveRemote=(next:T)=>{
    queue.current=queue.current.catch(()=>{}).then(async()=>{
      const {error}=await supabase.from('room_workspace').upsert({user_id:userId,room_key:roomKey,kind,payload:next,updated_at:new Date().toISOString()},{onConflict:'user_id,room_key,kind'})
      if (!error) { try { if(localStorage.getItem(cacheKey)===JSON.stringify(next)) localStorage.removeItem(cacheKey+':pending') } catch {} }
      setStatus(error?'local':'saved')
    }).catch(()=>setStatus('local'))
  }
  useEffect(()=>{
    let cancelled=false
    void supabase.from('room_workspace').select('payload').eq('user_id',userId).eq('room_key',roomKey).eq('kind',kind).maybeSingle().then(({data,error})=>{
      if(cancelled)return
      if(error){setStatus('local');return}
      hydrated.current=true
      if(data&&!dirty.current){try{const local=localStorage.getItem(cacheKey);if(local&&local!==JSON.stringify(data.payload))localStorage.setItem(cacheKey+':backup',local)}catch{};current.current=data.payload as T;setValue(current.current);saveLocal(current.current);setStatus('saved')}
      else saveRemote(current.current)
    },()=>{if(!cancelled)setStatus('local')})
    return()=>{cancelled=true}
  },[userId,roomKey,kind])
  const update=(action:SetStateAction<T>)=>{
    const next=typeof action==='function'?(action as (previous:T)=>T)(current.current):action
    current.current=next;dirty.current=true;setValue(next);saveLocal(next);try{localStorage.setItem(cacheKey+':pending','1')}catch{}
    if(hydrated.current)saveRemote(next)
  }
  return [value,update,status] as const
}
