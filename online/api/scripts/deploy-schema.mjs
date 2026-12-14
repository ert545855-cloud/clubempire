// Never print connection URLs, passwords, tokens or raw API response bodies.
import {readdir} from 'node:fs/promises';
const ref=process.env.PROJECT_REF;
if(!/^[a-z0-9]{20}$/.test(ref??''))throw Error('Invalid project reference');
const files=(await readdir(new URL('../sql/',import.meta.url))).filter(x=>/^\d{3}_.*\.sql$/.test(x)).sort();
const expected=files.map(x=>Number(x.slice(0,3)));
if(!expected.length||expected.some((v,i)=>v!==i+1))throw Error('Non-contiguous migration files');
// Tolerate common copy-paste wrappers around the secret: whitespace, quotes and a 'DATABASE_URL=' prefix.
const unquote=(x)=>x.trim().replace(/^['"]|['"]$/g,'').trim();
const cleaned=unquote(unquote(process.env.DATABASE_URL??'').replace(/^(export\s+)?[A-Z_]+=/,''));
process.env.DATABASE_URL=cleaned;
/** Why the SQL connection cannot be used, or null when the URI looks right. Never includes the secret itself. */
function uriProblem(){
 let parsed;try{parsed=new URL(cleaned)}catch{return 'SUPABASE_DB_URL is not a URL'}
 if(!['postgres:','postgresql:'].includes(parsed.protocol))return 'SUPABASE_DB_URL starts with "'+parsed.protocol+'//" but must start with postgresql:// (Session pooler URI from Supabase > Connect)';
 const pooler=parsed.hostname.endsWith('.pooler.supabase.com'),direct=parsed.hostname===`db.${ref}.supabase.co`;
 if(!pooler&&!direct)return 'SUPABASE_DB_URL does not target this Supabase project';
 if(pooler&&!decodeURIComponent(parsed.username).endsWith('.'+ref))return 'Pooler username does not match project';
 if(!parsed.password||/YOUR[-_ ]DATABASE[-_ ]PASSWORD|\[.*PASSWORD.*\]/i.test(decodeURIComponent(parsed.password)))return 'Replace the database password placeholder';
 console.log('Connection mode:',pooler?((parsed.port||'5432')==='5432'?'session pooler':'other pooler'):'direct IPv6');
 return null;
}
const problem=uriProblem();
if(problem)console.warn('::warning::'+problem+'. Falling back to the Supabase Management API with SUPABASE_ACCESS_TOKEN.');
const {default:pg}=await import('pg');
const verify=problem?null:new pg.Pool({connectionString:process.env.DATABASE_URL,max:1,connectionTimeoutMillis:20000,statement_timeout:20000});
let reachable=false;
if(verify){try{await verify.query('SELECT 1');reachable=true}catch(e){console.warn('Database transport preflight failed:',e.code||e.name)}finally{await verify.end()}}
if(reachable){
 const {migrate}=await import('../src/migrate.ts');
 const {pool}=await import('../src/db.ts');
 try{await migrate();const {rows}=await pool.query('SELECT version FROM dynasty.migrations ORDER BY version');if(expected.some(v=>!rows.some(r=>r.version===v)))throw Error('Migration verification failed');console.log('Verified schema',expected.at(-1));}finally{await pool.end()}
}else{
 // Management API path: the same migration files, in order, each in its own transaction under the
 // migrator's advisory lock, recorded in dynasty.migrations exactly like src/migrate.ts does.
 if(!/^sbp_[A-Za-z0-9]{20,}$/.test(process.env.SUPABASE_ACCESS_TOKEN??''))throw Error('No usable SQL connection and SUPABASE_ACCESS_TOKEN is not a Supabase personal access token (sbp_...)');
 const sql=async(query,read_only=false)=>{
  const r=await fetch(`https://api.supabase.com/v1/projects/${ref}/database/query`,{method:'POST',headers:{Authorization:'Bearer '+process.env.SUPABASE_ACCESS_TOKEN,'Content-Type':'application/json'},body:JSON.stringify({query,read_only}),signal:AbortSignal.timeout(120000)});
  if(!r.ok)throw Error('Management API query failed (HTTP '+r.status+')');return r.json();
 };
 await sql('CREATE SCHEMA IF NOT EXISTS dynasty; CREATE TABLE IF NOT EXISTS dynasty.migrations (version int PRIMARY KEY, applied_at timestamptz DEFAULT now())');
 const applied=new Set((await sql('SELECT version FROM dynasty.migrations',true)).map(r=>Number(r.version)));
 const {readFile}=await import('node:fs/promises');
 for(const file of files){const version=Number(file.slice(0,3));if(applied.has(version))continue;
  const body=await readFile(new URL('../sql/'+file,import.meta.url),'utf8');
  console.log('Applying',file,'through the Management API');
  await sql(`BEGIN;\nSELECT pg_advisory_xact_lock(78124001);\n${body}\n;\nINSERT INTO dynasty.migrations(version) VALUES(${version});\nCOMMIT;`);
 }
 const after=(await sql('SELECT version FROM dynasty.migrations ORDER BY version',true)).map(r=>Number(r.version));
 if(expected.some(v=>!after.includes(v)))throw Error('Migration verification failed after Management API run');
 console.log('Verified schema',expected.at(-1),'(Management API)');
}
