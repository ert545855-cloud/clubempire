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
let parsed;try{parsed=new URL(cleaned)}catch{throw Error('SUPABASE_DB_URL is not a URL. Paste the Session pooler URI from Supabase > Connect (postgresql://postgres.<ref>:<password>@<region>.pooler.supabase.com:5432/postgres)')}
if(!['postgres:','postgresql:'].includes(parsed.protocol))throw Error('SUPABASE_DB_URL starts with "'+parsed.protocol+'//" but must start with postgresql:// (use the Session pooler URI from Supabase > Connect, not the project https URL or an API key)');
const pooler=parsed.hostname.endsWith('.pooler.supabase.com');
const direct=parsed.hostname===`db.${ref}.supabase.co`;
if(!pooler&&!direct)throw Error('DATABASE_URL must target the expected Supabase project');
if(pooler&&!decodeURIComponent(parsed.username).endsWith('.'+ref))throw Error('Pooler username does not match project');
if(!parsed.password||/YOUR[-_ ]DATABASE[-_ ]PASSWORD|\[.*PASSWORD.*\]/i.test(decodeURIComponent(parsed.password)))throw Error('Replace the database password placeholder');
const port=parsed.port||'5432';
console.log('Connection mode:',pooler?(port==='5432'?'session pooler':'other pooler'):'direct IPv6');
const {default:pg}=await import('pg');
const verify=new pg.Pool({connectionString:process.env.DATABASE_URL,max:1,connectionTimeoutMillis:20000,statement_timeout:20000});
let reachable=false;
try{await verify.query('SELECT 1');reachable=true}catch(e){console.warn('Database transport preflight failed:',e.code||e.name)}finally{await verify.end()}
if(reachable){
 const {migrate}=await import('../src/migrate.ts');
 const {pool}=await import('../src/db.ts');
 try{await migrate();const {rows}=await pool.query('SELECT version FROM dynasty.migrations ORDER BY version');if(expected.some(v=>!rows.some(r=>r.version===v)))throw Error('Migration verification failed');console.log('Verified schema',expected.at(-1));}finally{await pool.end()}
}else{
 // HTTPS fallback is read-only: deploy code only if every required migration is already applied.
 // Never skip a pending migration or change network restrictions.
 const response=await fetch(`https://api.supabase.com/v1/projects/${ref}/database/query`,{method:'POST',headers:{Authorization:'Bearer '+process.env.SUPABASE_ACCESS_TOKEN,'Content-Type':'application/json'},body:JSON.stringify({query:'SELECT version FROM dynasty.migrations ORDER BY version',read_only:true}),signal:AbortSignal.timeout(20000)});
 if(!response.ok)throw Error('HTTPS schema verification failed (HTTP '+response.status+'); verify Session pooler URI');
 const result=await response.json();if(!Array.isArray(result)||expected.some(v=>!result.some(r=>Number(r.version)===v)))throw Error('Pending migrations or unexpected HTTPS result; fix Session pooler connection before deployment');
 console.warn('::warning::SQL connection unavailable. HTTPS verified all required migrations; code-only deployment can proceed. Fix Session pooler before future migrations.');
 console.log('Verified schema',expected.at(-1));
}
