import pg from 'npm:pg@8.16.3';
export const pool = new pg.Pool({connectionString:Deno.env.get('SUPABASE_DB_URL'),max:2,connectionTimeoutMillis:5000,statement_timeout:10000});
export async function tx<T>(work:(c:pg.PoolClient)=>Promise<T>):Promise<T>{
 const c=await pool.connect();
 try {await c.query('BEGIN');const result=await work(c);await c.query('COMMIT');return result}
 catch(e){await c.query('ROLLBACK');throw e}finally{c.release()}
}
