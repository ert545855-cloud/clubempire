import {pool} from './db.ts';
const configured=(uid:string)=>(process.env.DYNASTY_ADMIN_IDS??'').split(',').map(s=>s.trim()).filter(Boolean).includes(uid);
// Both admin surfaces use the same server-side grants. No client profile claim is trusted.
export async function hasAdminRole(uid:string){if(configured(uid))return true;return !!(await pool.query('SELECT 1 FROM dynasty.ops_admins WHERE user_id=$1',[uid])).rowCount}
export async function isOpsAdmin(uid:string){const {rows:[u]}=await pool.query('SELECT u.suspended,EXISTS(SELECT 1 FROM dynasty.ops_admins a WHERE a.user_id=u.id) AS granted FROM dynasty.users u WHERE u.id=$1',[uid]);return !!u&&!u.suspended&&(configured(uid)||u.granted===true)}
