import * as SecureStore from 'expo-secure-store';
const KEY='dynasty-api-origin';
const configured=(process.env.EXPO_PUBLIC_API_URL||'').replace(/\/$/,'');
let api=configured;
export function apiOrigin(){return api}
export async function loadApiOrigin(){const stored=await SecureStore.getItemAsync(KEY);if(stored)api=stored;return api}
export async function saveApiOrigin(value:string){const u=new URL(value.trim());if(u.protocol!=='https:'||u.username||u.password||u.search||u.hash||u.pathname!=='/')throw Error('Yalnız HTTPS sunucu adresi gir (yol veya parametre olmadan).');const origin=u.origin;const response=await fetch(origin+'/health',{headers:{Accept:'application/json'}});if(!response.ok)throw Error('Sunucu sağlık kontrolü başarısız');const health=await response.json();if(!health||health.ok!==true||health.game!=='SPORTS DYNASTY')throw Error('Geçersiz sunucu yanıtı');await SecureStore.deleteItemAsync('sports-dynasty-session-v1');await SecureStore.setItemAsync(KEY,origin);api=origin;return origin}
