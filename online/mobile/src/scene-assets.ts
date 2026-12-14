// Loads 3D models, the offline scene engine and the turf texture on demand.
// They are separate Metro assets (content-hashed), so an OTA update only downloads
// the ones that changed and nothing is held in memory until a 3D view opens.
import {useEffect,useState} from 'react';
import {Platform} from 'react-native';
import {Asset} from 'expo-asset';
import {readAsStringAsync,EncodingType} from 'expo-file-system/legacy';
import {FACILITY_MODELS} from './generated/stadium-models';
import {SCENE_ENGINE} from './generated/scene-runtime';

const GRASS:number=require('../assets/premium/grass.webp');
const MODEL_CACHE_LIMIT=24;
const cache=new Map<string,Promise<string>>();

function base64(bytes:Uint8Array){let out='';for(let i=0;i<bytes.length;i+=0x8000)out+=String.fromCharCode(...bytes.subarray(i,i+0x8000));return btoa(out)}

async function read(module:number,encoding:'base64'|'utf8'){
 const asset=Asset.fromModule(module);
 if(Platform.OS==='web'){
  const response=await fetch(asset.uri);if(!response.ok)throw new Error('3D dosyası alınamadı');
  return encoding==='utf8'?response.text():base64(new Uint8Array(await response.arrayBuffer()));
 }
 await asset.downloadAsync();
 const uri=asset.localUri??asset.uri;if(!uri)throw new Error('3D dosyası bulunamadı');
 return readAsStringAsync(uri,{encoding:encoding==='base64'?EncodingType.Base64:EncodingType.UTF8});
}

function once(key:string,load:()=>Promise<string>,evict=false){
 const hit=cache.get(key);if(hit){cache.delete(key);cache.set(key,hit);return hit}
 const task=load().catch(e=>{cache.delete(key);throw e});
 cache.set(key,task);
 if(evict){const models=[...cache.keys()].filter(k=>k.startsWith('glb:'));for(const k of models.slice(0,Math.max(0,models.length-MODEL_CACHE_LIMIT)))cache.delete(k)}
 return task;
}

export function modelIndex(kind:string,level:number,fallback='hq'){const list=FACILITY_MODELS[kind]?kind:fallback;return {kind:list,index:Math.max(0,Math.min(9,Math.round(level)-1))}}
// Escaped once for inline <script> use; doing it per open re-scanned ~9 MB of text every time a 3D view appeared.
export const sceneEngine=()=>once('engine',async()=>(await read(SCENE_ENGINE,'utf8')).replace(/<\/script/gi,'<\\/script'));
export const facilityGrass=()=>once('grass',async()=>'data:image/webp;base64,'+await read(GRASS,'base64'));
export function facilityModel(kind:string,level:number,fallback='hq'){
 const m=modelIndex(kind,level,fallback),module=FACILITY_MODELS[m.kind]?.[m.index];
 if(module===undefined)return Promise.reject(new Error('3D model bulunamadı'));
 return once('glb:'+m.kind+':'+m.index,()=>read(module,'base64'),true);
}

/** Resolves an async 3D resource; `key` must change whenever the resource changes. */
export function useLoaded<T>(key:string|null,load:()=>Promise<T>){
 const [state,setState]=useState<{key:string|null;value?:T;error?:string}>({key:null});
 useEffect(()=>{
  if(key===null)return;let live=true;setState(s=>s.key===key?s:{key});
  load().then(value=>{if(live)setState({key,value})},e=>{if(live)setState({key,error:e instanceof Error?e.message:'3D dosyası yüklenemedi'})});
  return()=>{live=false};
 // eslint-disable-next-line react-hooks/exhaustive-deps
 },[key]);
 return state.key===key?{value:state.value,error:state.error}:{value:undefined,error:undefined};
}
