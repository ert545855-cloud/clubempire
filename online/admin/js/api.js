// API client for the existing dynasty-api (Supabase Edge Function). Only the player session token is
// held in the browser; every permission is checked again on the server.
export const ORIGIN='https://qeprqyhtxumrmemnwmct.supabase.co/functions/v1/dynasty-api';
export const API=ORIGIN+'/api/v1';
export const ADMIN='/operations/admin';
const KEY='sd-admin-session';
let token=sessionStorage.getItem(KEY);
let onExpired=()=>{};
export const session={get token(){return token},set(t){token=t;t?sessionStorage.setItem(KEY,t):sessionStorage.removeItem(KEY)},onExpired(fn){onExpired=fn}};

export class ApiError extends Error{constructor(message,status){super(message);this.status=status}}
export async function api(path,body,{method}={}){
 const headers={'Content-Type':'application/json'};
 if(token)headers.Authorization='Bearer '+token;
 let r;
 try{r=await fetch(API+path,{method:method??(body===undefined?'GET':'POST'),headers,body:body===undefined?undefined:JSON.stringify(body),cache:'no-store'})}
 catch{throw new ApiError('Sunucuya ulaşılamadı. Bağlantını kontrol et.',0)}
 const d=await r.json().catch(()=>({}));
 if(!r.ok){if(r.status===401&&token){session.set(null);onExpired()}throw new ApiError(d.error||'Sunucu hatası ('+r.status+')',r.status)}
 return d;
}
/** Downloads a server-generated file (CSV) with the session header. */
export async function download(path,fallbackName){
 const r=await fetch(API+path,{headers:{Authorization:'Bearer '+token},cache:'no-store'});
 if(!r.ok){const d=await r.json().catch(()=>({}));throw new ApiError(d.error||'İndirilemedi ('+r.status+')',r.status)}
 const name=/filename="([^"]+)"/.exec(r.headers.get('Content-Disposition')||'')?.[1]||fallbackName;
 const url=URL.createObjectURL(await r.blob()),a=document.createElement('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000);
}
/** Reachability of the API itself (no session needed). */
export async function health(){const t=performance.now();try{const r=await fetch(ORIGIN+'/health',{cache:'no-store'});const d=await r.json().catch(()=>({}));return {ok:r.ok&&d.ok===true,ms:Math.round(performance.now()-t),schema:d.schema??null,version:d.version??null}}catch{return {ok:false,ms:null}}}
export const uuid=()=>crypto.randomUUID();
