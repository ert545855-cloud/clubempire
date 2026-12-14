// Runs ONLY in the trusted main branch workflow. Provision once in the serialized deploy workflow; private key goes only to Edge Function secrets.
import {mkdtemp,readFile,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
import {X509Certificate} from 'node:crypto';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const ref='qeprqyhtxumrmemnwmct',token=process.env.SUPABASE_ACCESS_TOKEN;
if(!token)throw Error('Existing Supabase deployment credential missing');
async function sql(query,read_only=false){
 const r=await fetch('https://api.supabase.com/v1/projects/'+ref+'/database/query',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({query,read_only}),signal:AbortSignal.timeout(120000)});
 if(!r.ok)throw Error('OTA database request failed: HTTP '+r.status);return r.json();
}
const secretName='DYNASTY_OTA_SIGNING_KEY_B64',provision=process.argv.includes('--provision');
const management='https://api.supabase.com/v1/projects/'+ref;
let rows=[];
if(provision){
 rows=await sql('SELECT certificate FROM dynasty.ota_identity WHERE id=1',true);
 const response=await fetch(management+'/secrets',{headers:{Authorization:'Bearer '+token},signal:AbortSignal.timeout(30000)});
 if(!response.ok)throw Error('Secret metadata lookup failed: HTTP '+response.status);
 const exists=(await response.json()).some(x=>x.name===secretName);
 if(rows.length&&!exists)throw Error('OTA signing secret missing; restore the existing key, do not rotate it.');
 if(!rows.length&&exists)throw Error('Unpaired signing secret; recover before building any APK.');
 if(!rows.length){
  const dir=await mkdtemp(join(tmpdir(),'dynasty-ota-'));
  try{
   const cert=join(dir,'certificate.pem'),key=join(dir,'private.pem');
   execFileSync('openssl',['req','-x509','-newkey','rsa:3072','-sha256','-nodes','-days','3650','-subj','/CN=SPORTS DYNASTY OTA/','-addext','keyUsage=critical,digitalSignature','-addext','extendedKeyUsage=codeSigning','-addext','basicConstraints=critical,CA:FALSE','-keyout',key,'-out',cert],{stdio:'ignore'});
   const c=(await readFile(cert)).toString('base64'),k=(await readFile(key)).toString('base64');
   // Use the secret-management endpoint, never a SQL statement containing the private key.
   const set=await fetch(management+'/secrets',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify([{name:secretName,value:k}]),signal:AbortSignal.timeout(30000)});
   if(!set.ok)throw Error('Signing secret provisioning failed: HTTP '+set.status);
   await sql("INSERT INTO dynasty.ota_identity(id,certificate) VALUES(1,convert_from(decode('"+c+"','base64'),'UTF8'))");
  }finally{await rm(dir,{recursive:true,force:true})}
  rows=await sql('SELECT certificate FROM dynasty.ota_identity WHERE id=1',true);
 }
}else{
 for(let i=0;i<60;i++){
  try{rows=await sql('SELECT certificate FROM dynasty.ota_identity WHERE id=1',true);if(rows.length)break}catch{}
  if(i===59)throw Error('OTA signing identity not yet provisioned by the deployment workflow.');
  await new Promise(r=>setTimeout(r,6000));
 }
}
const cert=rows[0]?.certificate;if(!cert)throw Error('Missing OTA certificate');const x=new X509Certificate(cert);if(Date.parse(x.validTo)<=Date.now())throw Error('OTA certificate expired');
await writeFile('ota-public-certificate.pem',cert,{mode:0o644});
if(process.argv.includes('--runtime')){
 // Normalize channel and unset the runtime before hashing, so both native channel builds agree.
 delete process.env.DYNASTY_OTA_RUNTIME;process.env.DYNASTY_OTA_CHANNEL='production';
 const {createFingerprintAsync}=require('@expo/fingerprint');
 const result=await createFingerprintAsync(process.cwd(),{platforms:['android']});
 if(!/^[a-f0-9]{32,128}$/.test(result.hash))throw Error('Invalid native fingerprint');
 const runtime='dynasty-'+result.hash;
 if(process.env.GITHUB_ENV)await writeFile(process.env.GITHUB_ENV,'DYNASTY_OTA_RUNTIME='+runtime+'\n',{flag:'a'});
 else console.log(runtime);
}
console.log('Self-hosted OTA certificate ready (public fingerprint '+x.fingerprint256.slice(0,17)+')');
