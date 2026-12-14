import test from 'node:test';
import assert from 'node:assert/strict';
import {pool} from '../src/db.js';
import {migrate} from '../src/migrate.js';
import {adminRole,can,isOpsAdmin} from '../src/admin-auth.js';
import {liftSuspensions} from '../src/admin.js';

test('database: legacy admins are founders, roles gate permissions, suspended admins lose access, timed suspensions lift',{skip:!process.env.TEST_DATABASE_URL},async()=>{
 assert.equal(process.env.DATABASE_URL,process.env.TEST_DATABASE_URL);
 await migrate();
 const mk=async()=>(await pool.query("INSERT INTO dynasty.users(email,password_hash) VALUES(gen_random_uuid()::text,'test') RETURNING id")).rows[0].id as string;
 const legacy=await mk(),analyst=await mk(),player=await mk();
 await pool.query('INSERT INTO dynasty.ops_admins(user_id) VALUES($1)',[legacy]);
 await pool.query("INSERT INTO dynasty.admin_roles(user_id,role) VALUES($1,'analyst')",[analyst]);
 assert.equal(await adminRole(legacy),'founder');assert.equal(await adminRole(analyst),'analyst');assert.equal(await adminRole(player),null);
 assert.equal(await can(analyst,'export'),true);assert.equal(await can(analyst,'economy.grant'),false);
 assert.equal(await isOpsAdmin(analyst),false,'legacy full-access screens stay closed to narrow roles');assert.equal(await isOpsAdmin(legacy),true);
 await pool.query('UPDATE dynasty.users SET suspended=true WHERE id=$1',[legacy]);assert.equal(await adminRole(legacy),null);
 await pool.query("UPDATE dynasty.users SET suspended=true,suspended_until=now()-interval '1 second' WHERE id=$1",[player]);
 await pool.query("UPDATE dynasty.users SET suspended=true,suspended_until=now()+interval '1 day' WHERE id=$1",[analyst]);
 await liftSuspensions();
 const {rows}=await pool.query('SELECT id,suspended FROM dynasty.users WHERE id=ANY($1)',[[legacy,player,analyst]]);
 const by=Object.fromEntries(rows.map(r=>[r.id,r.suspended]));
 assert.equal(by[player],false);assert.equal(by[analyst],true);assert.equal(by[legacy],true,'permanent suspension stays');
});
