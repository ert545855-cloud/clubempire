import {randomUUID} from 'node:crypto';
import {pool,tx} from './db.js';
import {migrate} from './migrate.js';
import {portraitPrompt} from './portrait-prompt.js';
const required=(name:string)=>{const v=process.env[name];if(!v)throw Error('Missing '+name);return v};
async function main(){
 if(process.env.PORTRAIT_WORKER_ENABLED!=='true')throw Error('Portrait generation disabled; explicit budget/configuration required.');
 const apiKey=required('OPENAI_API_KEY'),model=required('PORTRAIT_IMAGE_MODEL'),storageKey=required('PORTRAIT_STORAGE_SERVICE_KEY');
 const origin=new URL(required('PORTRAIT_STORAGE_ORIGIN'));
 if(origin.protocol!=='https:'||origin.username||origin.password||origin.pathname!=='/'||origin.search||origin.hash)throw Error('Invalid storage origin');
 const limit=Number(process.env.PORTRAIT_BATCH_LIMIT??'1');
 if(!Number.isInteger(limit)||limit<1||limit>20)throw Error('PORTRAIT_BATCH_LIMIT must be 1–20');
 await migrate();
 await pool.query("INSERT INTO dynasty.portrait_jobs(athlete_id,face_seed) SELECT id,id::text FROM dynasty.athletes ON CONFLICT DO NOTHING");
 await pool.query("UPDATE dynasty.portrait_jobs SET status='failed',lease_until=NULL,lease_token=NULL WHERE status='running' AND attempts>=3 AND lease_until<now()");
 for(let i=0;i<limit;i++){
  const token=randomUUID();
  const job=await tx(async c=>{
   const {rows:[j]}=await c.query("SELECT j.athlete_id,j.face_seed,a.age,a.position FROM dynasty.portrait_jobs j JOIN dynasty.athletes a ON a.id=j.athlete_id WHERE j.attempts<3 AND (j.status='pending' OR (j.status='running' AND j.lease_until<now())) ORDER BY j.created_at,j.athlete_id LIMIT 1 FOR UPDATE OF j SKIP LOCKED");
   if(!j)return null;
   await c.query("UPDATE dynasty.portrait_jobs SET status='running',attempts=attempts+1,lease_until=now()+interval '15 minutes',lease_token=$2,updated_at=now() WHERE athlete_id=$1",[j.athlete_id,token]);return j;
  });
  if(!job)break;
  try{
   const path=job.athlete_id+'.jpg',publicUrl=origin.origin+'/storage/v1/object/public/dynasty-portraits/'+path;
   const existing=await fetch(publicUrl,{method:'HEAD',signal:AbortSignal.timeout(20000)});
   if(!existing.ok){
    if(existing.status!==404&&existing.status!==400)throw Error('Storage lookup '+existing.status);
    const result=await fetch('https://api.openai.com/v1/images/generations',{method:'POST',headers:{Authorization:'Bearer '+apiKey,'Content-Type':'application/json'},body:JSON.stringify({model,prompt:portraitPrompt(job.face_seed,job.age,job.position),size:'1024x1024',quality:'medium',output_format:'jpeg',output_compression:82,n:1}),signal:AbortSignal.timeout(180000)});
    if(!result.ok)throw Error('Image provider '+result.status);
    const body=await result.json() as {data?:{b64_json?:string}[]};
    const encoded=body.data?.[0]?.b64_json;if(!encoded)throw Error('Missing image');
    const bytes=Buffer.from(encoded,'base64');if(bytes.length<1000||bytes.length>6*1024*1024||bytes[0]!==255||bytes[1]!==216)throw Error('Invalid JPEG');
    const upload=await fetch(origin.origin+'/storage/v1/object/dynasty-portraits/'+path,{method:'POST',headers:{Authorization:'Bearer '+storageKey,apikey:storageKey,'Content-Type':'image/jpeg','Cache-Control':'max-age=31536000','x-upsert':'false'},body:new Uint8Array(bytes),signal:AbortSignal.timeout(30000)});
    if(!upload.ok){const check=await fetch(publicUrl,{method:'HEAD',signal:AbortSignal.timeout(20000)});if(!check.ok)throw Error('Storage upload '+upload.status)}
   }
   await pool.query("UPDATE dynasty.portrait_jobs SET status='ready',asset_path=$3,lease_until=NULL,lease_token=NULL,updated_at=now() WHERE athlete_id=$1 AND lease_token=$2",[job.athlete_id,token,path]);
  }catch(e){
   await pool.query("UPDATE dynasty.portrait_jobs SET status=CASE WHEN attempts>=3 THEN 'failed' ELSE 'pending' END,lease_until=NULL,lease_token=NULL,updated_at=now() WHERE athlete_id=$1 AND lease_token=$2",[job.athlete_id,token]);
   console.error('Portrait job failed:',e instanceof Error?e.message:'unknown');break;
  }
 }
}
try{await main()}finally{await pool.end()}
