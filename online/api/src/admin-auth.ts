import {pool} from './db.js';
const configured=(uid:string)=>(process.env.DYNASTY_ADMIN_IDS??'').split(',').map(s=>s.trim()).filter(Boolean).includes(uid);

export const ADMIN_ROLES=['founder','super_admin','game_admin','economy_admin','design_admin','moderator','support','analyst','read_only'] as const;
export type AdminRole=typeof ADMIN_ROLES[number];
export const ROLE_LABELS:Record<AdminRole,string>={founder:'Kurucu',super_admin:'Süper yönetici',game_admin:'Oyun yöneticisi',economy_admin:'Ekonomi yöneticisi',design_admin:'Grafik tasarım yöneticisi',moderator:'Moderatör',support:'Destek personeli',analyst:'Analist',read_only:'Salt okunur'};
export const PERMISSIONS=['view','export','users.moderate','users.notify','economy.grant','athletes.write','assets.write','team.manage','sanctions.decide','config.edit','config.publish','support.handle','content.publish','community.moderate'] as const;
export type Permission=typeof PERMISSIONS[number];
const GRANTS:Record<AdminRole,readonly Permission[]>={
 founder:PERMISSIONS,
 super_admin:PERMISSIONS,
 game_admin:['view','export','users.moderate','users.notify','athletes.write','sanctions.decide','config.edit','config.publish','support.handle','content.publish','community.moderate'],
 economy_admin:['view','export','economy.grant','content.publish'],
 design_admin:['view','export','athletes.write','assets.write'],
 moderator:['view','users.moderate','users.notify','support.handle','community.moderate'],
 support:['view','users.notify','support.handle','content.publish'],
 analyst:['view','export'],
 read_only:['view'],
};
export const permissionsOf=(role:AdminRole|null)=>role?[...GRANTS[role]]:[];

/** Server-side role of a user; no client claim is trusted. Legacy ops_admins grants and DYNASTY_ADMIN_IDS count as founder. */
export async function adminRole(uid:string):Promise<AdminRole|null>{
 const {rows:[u]}=await pool.query('SELECT u.suspended,r.role,EXISTS(SELECT 1 FROM dynasty.ops_admins a WHERE a.user_id=u.id) AS legacy FROM dynasty.users u LEFT JOIN dynasty.admin_roles r ON r.user_id=u.id WHERE u.id=$1',[uid]);
 if(!u||u.suspended)return null;
 if(configured(uid))return 'founder';
 return (u.role as AdminRole|null)??(u.legacy?'founder':null);
}
// Both admin surfaces use the same server-side grants.
export async function hasAdminRole(uid:string){if(configured(uid))return true;return !!(await pool.query('SELECT 1 FROM dynasty.ops_admins WHERE user_id=$1 UNION ALL SELECT 1 FROM dynasty.admin_roles WHERE user_id=$1',[uid])).rowCount}
/** Legacy full-access check used by older admin screens (media, expansion): only roles with broad write powers. */
export async function isOpsAdmin(uid:string){const r=await adminRole(uid);return r==='founder'||r==='super_admin'||r==='game_admin'}
export async function can(uid:string,perm:Permission){const r=await adminRole(uid);return !!r&&GRANTS[r].includes(perm)}
