import test from 'node:test';import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {pool,tx} from '../src/db.js';
import {migrate} from '../src/migrate.js';
import {pickChallenges,weeklyState,currentWeek} from '../src/challenges.js';
import {weeklyDone} from '../src/alliances.js';

test('database: progress comes from real records this week; alliance goal sums its members',{skip:!process.env.TEST_DATABASE_URL},async()=>{
 assert.equal(process.env.DATABASE_URL,process.env.TEST_DATABASE_URL);
 await migrate();
 const week=await tx(c=>currentWeek(c));
 let id=randomUUID();while(!pickChallenges(id,week.key,true).some(x=>x.code==='post'))id=randomUUID();
 const tag=id.slice(0,6);
 const {rows:[u]}=await pool.query("INSERT INTO dynasty.users(email,password_hash) VALUES($1,'test') RETURNING id",['ch'+tag+'@example.test']);
 await pool.query("INSERT INTO dynasty.companies(id,owner_id,name,logo) VALUES($1,$2,$3,'crown')",[id,u.id,'Görev '+tag]);
 await pool.query('INSERT INTO dynasty.company_finances(company_id,cash) VALUES($1,1000000)',[id]);await pool.query("INSERT INTO dynasty.company_branches(company_id,sport) VALUES($1,'football')",[id]);
 await pool.query("INSERT INTO dynasty.clubs(company_id,sport,name) VALUES($1,'football',$2)",[id,'Görev FK '+tag]);
 const before=await tx(c=>weeklyState(c,id,u.id));assert.equal(before.challenges.length,5);assert.equal(before.challenges.find(x=>x.code==='post')!.done,false);
 await pool.query("INSERT INTO dynasty.community_entries(author_id,kind,body,created_at) VALUES($1,'post','Geçen haftadan',now()-interval '8 days')",[u.id]);
 assert.equal((await tx(c=>weeklyState(c,id,u.id))).challenges.find(x=>x.code==='post')!.done,false,'last week does not count');
 await pool.query("INSERT INTO dynasty.community_entries(author_id,kind,body) VALUES($1,'post','Bu hafta')",[u.id]);
 const after=await tx(c=>weeklyState(c,id,u.id));assert.equal(after.challenges.find(x=>x.code==='post')!.done,true);assert.equal(after.bonus.ready,false);
 // Alliance goal: two members' claims this week are added up; last week's claims are not.
 const {rows:[a]}=await pool.query("INSERT INTO dynasty.alliances(name,tag,invite_code) VALUES($1,$2,$3) RETURNING id",['Birlik '+tag,'T'+tag.slice(0,3).toUpperCase().replace(/[^A-Z0-9]/g,'X'),'C'+tag]);
 const {rows:[co2]}=await pool.query("INSERT INTO dynasty.companies(owner_id,name,logo) VALUES($1,$2,'crown') RETURNING id",[u.id,'Görev 2 '+tag]).catch(async()=>{const {rows:[u2]}=await pool.query("INSERT INTO dynasty.users(email,password_hash) VALUES($1,'test') RETURNING id",['ch2'+tag+'@example.test']);return pool.query("INSERT INTO dynasty.companies(owner_id,name,logo) VALUES($1,$2,'crown') RETURNING id",[u2.id,'Görev 2 '+tag])});
 await pool.query("INSERT INTO dynasty.alliance_members(company_id,alliance_id,role) VALUES($1,$2,'leader'),($3,$2,'member')",[id,a.id,co2.id]);
 for(const [co,codes] of [[id,['weekly:post','weekly:training','weekly:all']],[co2.id,['weekly:goals']]] as const)for(const code of codes)await pool.query('INSERT INTO dynasty.reward_claims(company_id,code,period,gold) VALUES($1,$2,$3,5)',[co,code,week.key]);
 await pool.query("INSERT INTO dynasty.reward_claims(company_id,code,period,gold) VALUES($1,'weekly:signing','2000-01-03',5)",[co2.id]);
 const d=await tx(c=>weeklyDone(c,a.id,week.key));assert.equal(d.total,3,'the all-done bonus and old weeks are not counted');assert.equal(d.by[id],2);
 await pool.query('DELETE FROM dynasty.alliances WHERE id=$1',[a.id]);
});
