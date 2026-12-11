import pg from 'pg';
export const pool = new pg.Pool({connectionString:process.env.DATABASE_URL,max:10,connectionTimeoutMillis:5000,statement_timeout:10000});
export async function tx<T>(work:(c:pg.PoolClient)=>Promise<T>):Promise<T>{
 const c=await pool.connect();
 try {await c.query('BEGIN');const result=await work(c);await c.query('COMMIT');return result}
 catch(e){await c.query('ROLLBACK');throw e}finally{c.release()}
}
