// Publish immutable content-addressed assets, then register a candidate. No live channel is changed.
import {readFile,stat} from 'node:fs/promises';
import {resolve,basename,sep} from 'node:path';
import {createHash} from 'node:crypto';
const ref='qeprqyhtxumrmemnwmct',token=process.env.SUPABASE_ACCESS_TOKEN,runtime=process.env.DYNASTY_OTA_RUNTIME,commit=process.env.GITHUB_SHA;
if(!token||!/^dynasty-[a-f0-9]{32,128}$/.test(runtime||'')||!(/^[a-f0-9]{40}$/).test(commit||''))throw Error('Missing trusted release environment');
const management='https://api.supabase.com/v1/projects/'+ref,origin='https://'+ref+'.supabase.co',bucket='dynasty-ota-assets';
const headers={Authorization:'Bearer '+token};
const keys=await fetch(management+'/api-keys?reveal=true',{headers,signal:AbortSignal.timeout(30000)});
if(!keys.ok)throw Error('Storage credential unavailable: HTTP '+keys.status);
const allKeys=await keys.json();const key=allKeys.find(k=>k.name==='service_role'&&k.api_key)?.api_key||allKeys.find(k=>k.type==='secret'&&typeof k.api_key==='string'&&k.api_key.startsWith('sb_secret_'))?.api_key;
if(!key)throw Error('Existing project service credential unavailable');
const storageHeaders={apikey:key,...(key.startsWith('sb_secret_')?{}:{Authorization:'Bearer '+key})};
let b=await fetch(origin+'/storage/v1/bucket/'+bucket,{headers:storageHeaders,signal:AbortSignal.timeout(30000)});
if(b.status===404||b.status===400){const created=await fetch(origin+'/storage/v1/bucket',{method:'POST',headers:{...storageHeaders,'Content-Type':'application/json'},body:JSON.stringify({id:bucket,name:bucket,public:true}),signal:AbortSignal.timeout(30000)});if(!created.ok&&created.status!==409)throw Error('OTA bucket creation failed: HTTP '+created.status);b=await fetch(origin+'/storage/v1/bucket/'+bucket,{headers:storageHeaders,signal:AbortSignal.timeout(30000)})}
if(!b.ok||!(await b.json()).public)throw Error('OTA asset bucket is not publicly readable');
const root=resolve('ota-dist'),metadata=JSON.parse(await readFile(resolve(root,'metadata.json'),'utf8')),android=metadata.fileMetadata?.android;
if(!android||!Array.isArray(android.assets)||typeof android.bundle!=='string')throw Error('Android export metadata missing');
const mime={png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',webp:'image/webp',gif:'image/gif',svg:'image/svg+xml',ttf:'font/ttf',otf:'font/otf',mp3:'audio/mpeg',mp4:'video/mp4',json:'application/json',hbc:'application/javascript',js:'application/javascript',html:'text/html',bin:'application/octet-stream',glb:'model/gltf-binary',txt:'text/plain'};
const seen=new Map(),hash=(x,encoding)=>createHash('sha256').update(x).digest(encoding);
async function asset(file,extension,launch=false){
 const full=resolve(root,file);if(!full.startsWith(root+sep))throw Error('Export asset path escaped root');
 const ext=String(extension||'bin').replace(/^\./,'').toLowerCase();if(!/^[a-z0-9]{1,12}$/.test(ext))throw Error('Invalid asset extension');
 const size=(await stat(full)).size;if(size>50*1024*1024)throw Error('Asset exceeds 50 MB; reduce asset or review existing storage quota');
 const bytes=await readFile(full),hex=hash(bytes,'hex'),object=hex+'.'+ext,url=origin+'/storage/v1/object/public/'+bucket+'/'+object,contentType=launch?'application/javascript':mime[ext]||'application/octet-stream';
 if(!seen.has(object)){
  let check=await fetch(url,{method:'HEAD',signal:AbortSignal.timeout(30000)});
  if(!check.ok){const r=await fetch(origin+'/storage/v1/object/'+bucket+'/'+object,{method:'POST',headers:{...storageHeaders,'Content-Type':contentType,'cache-control':'31536000','x-upsert':'false'},body:bytes,signal:AbortSignal.timeout(120000)});if(!r.ok&&r.status!==409)throw Error('Asset upload failed HTTP '+r.status);check=await fetch(url,{method:'HEAD',signal:AbortSignal.timeout(30000)})}
  if(!check.ok)throw Error('Uploaded asset unavailable');const downloaded=await fetch(url,{signal:AbortSignal.timeout(120000)});if(!downloaded.ok)throw Error('Published asset download failed HTTP '+downloaded.status);const publicBytes=Buffer.from(await downloaded.arrayBuffer());if(hash(publicBytes,'hex')!==hex)throw Error('Published asset hash mismatch');
  seen.set(object,true);
 }
 const metro=basename(file);const assetKey=launch?hex:metro.replace(/\.[^.]+$/,'');
 if(!/^[a-f0-9]{32,64}$/.test(assetKey))throw Error('Unexpected Metro asset key');
 return {hash:hash(bytes,'base64url'),key:assetKey,contentType,...(launch?{}:{fileExtension:'.'+ext}),url};
}
const launchAsset=await asset(android.bundle,android.bundle.endsWith('.hbc')?'hbc':'js',true);
const assets=[];for(let i=0;i<android.assets.length;i+=6)assets.push(...await Promise.all(android.assets.slice(i,i+6).map(a=>asset(a.path,a.ext))));
const payload=Buffer.from(JSON.stringify({launchAsset,assets})).toString('base64');
const query="INSERT INTO dynasty.ota_candidates(runtime_version,platform,commit_sha,note,payload) VALUES('"+runtime+"','android','"+commit+"','GitHub CI "+commit.slice(0,12)+"',convert_from(decode('"+payload+"','base64'),'UTF8')::jsonb) ON CONFLICT(runtime_version,platform,commit_sha) DO NOTHING";
const r=await fetch(management+'/database/query',{method:'POST',headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify({query}),signal:AbortSignal.timeout(120000)});
if(!r.ok)throw Error('Candidate registration failed HTTP '+r.status);
console.log('Registered tested candidate '+commit.slice(0,12)+', runtime '+runtime+', '+assets.length+' assets. No live publication.');
