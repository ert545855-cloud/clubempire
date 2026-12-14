import * as SecureStore from 'expo-secure-store';
const KEY='dynasty-api-origin';
export const DEFAULT_API='https://qeprqyhtxumrmemnwmct.supabase.co/functions/v1/dynasty-api';
const configured=(process.env.EXPO_PUBLIC_API_URL||DEFAULT_API).replace(/\/$/,'');
let api=configured;
export function apiOrigin(){return api}
export function isEdgeApi(value:string){return /\/functions\/v1\/dynasty-api$/.test(value)}
function validApi(value:string){const u=new URL(value.trim());if(u.protocol!=='https:'||u.username||u.password||u.search||u.hash||!['/','/functions/v1/dynasty-api','/functions/v1/dynasty-api/'].includes(u.pathname))throw Error('Geçerli HTTPS oyun sunucusu adresi gir.');return (u.origin+u.pathname).replace(/\/$/,'')}
export async function loadApiOrigin(){const stored=await SecureStore.getItemAsync(KEY);api=configured;if(stored){let previous:string|null=null;try{previous=validApi(stored)}catch{}if(previous&&previous!==configured)await SecureStore.deleteItemAsync('sports-dynasty-session-v1');await SecureStore.deleteItemAsync(KEY)}return api}
export async function saveApiOrigin(value:string){const origin=validApi(value);const response=await fetch(origin+'/health',{headers:{Accept:'application/json'}});if(!response.ok)throw Error('Sunucu sağlık kontrolü başarısız');const health=await response.json();if(!health||health.ok!==true||health.game!=='SPORTS DYNASTY')throw Error('Geçersiz sunucu yanıtı');await SecureStore.deleteItemAsync('sports-dynasty-session-v1');await SecureStore.setItemAsync(KEY,origin);api=origin;return origin}
