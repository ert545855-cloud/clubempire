import {Buffer} from 'node:buffer';
import {randomBytes,createHash,scrypt,timingSafeEqual} from 'node:crypto';
import {promisify} from 'node:util';
import {pool} from './db.ts';
import type pg from 'npm:pg@8.16.3';
const derive=promisify(scrypt);
export const digest=(s:string)=>createHash('sha256').update(s).digest('hex');
export const token=()=>randomBytes(32).toString('base64url');
export async function hashPassword(password:string){
 const salt=randomBytes(16).toString('hex');
 const key=await derive(password,salt,64) as Buffer;
 return salt+':'+key.toString('hex');
}
export async function verifyPassword(password:string,stored:string){
 const [salt,hex]=stored.split(':');if(!salt||!hex)return false;
 const expected=Buffer.from(hex,'hex');const actual=await derive(password,salt,64) as Buffer;
 return expected.length===actual.length&&timingSafeEqual(expected,actual);
}
export async function newSession(c:pg.PoolClient,user:string){
 const raw=token();await c.query("INSERT INTO dynasty.sessions(token_hash,user_id,expires_at) VALUES($1,$2,now()+interval '30 days')",[digest(raw),user]);return raw;
}
export async function authenticate(header:string|undefined){
 const raw=header?.match(/^Bearer ([A-Za-z0-9_-]{43})$/)?.[1];if(!raw)return null;
 const {rows:[u]}=await pool.query('SELECT u.id FROM dynasty.sessions s JOIN dynasty.users u ON u.id=s.user_id WHERE s.token_hash=$1 AND s.expires_at>now() AND NOT u.suspended',[digest(raw)]);
 if(!u)return null;
 // Activity for the live operations dashboard: one cheap write at most every two minutes per player.
 await pool.query("WITH t AS (UPDATE dynasty.users SET last_seen_at=now() WHERE id=$1 AND (last_seen_at IS NULL OR last_seen_at<now()-interval '2 minutes') RETURNING id) INSERT INTO dynasty.user_activity(user_id,day) SELECT id,current_date FROM t ON CONFLICT DO NOTHING",[u.id]).catch(()=>{});
 return {id:u.id as string,hash:digest(raw)};
}
