import {readFile} from 'node:fs/promises';
import {pool,tx} from './db.js';
export async function migrate(){
 await tx(async c=>{
  await c.query('SELECT pg_advisory_xact_lock(78124001)');
  await c.query('CREATE SCHEMA IF NOT EXISTS dynasty; CREATE TABLE IF NOT EXISTS dynasty.migrations (version int PRIMARY KEY, applied_at timestamptz DEFAULT now())');
  if(!(await c.query('SELECT 1 FROM dynasty.migrations WHERE version=1')).rowCount){
   await c.query(await readFile(new URL('../sql/001_foundation.sql',import.meta.url),'utf8'));
   await c.query('INSERT INTO dynasty.migrations(version) VALUES(1)');
  }
 });
}
if(process.argv[1]?.endsWith('migrate.ts')){try{await migrate();console.log('migration ok')}finally{await pool.end()}}
