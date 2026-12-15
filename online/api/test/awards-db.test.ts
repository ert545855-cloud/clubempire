import test from 'node:test';import assert from 'node:assert/strict';
import {pool} from '../src/db.js';
import {migrate} from '../src/migrate.js';
import {presentDueAwards} from '../src/awards.js';

test('database: a settled season gets one ceremony with awards, prize money, morale and news',{skip:!process.env.TEST_DATABASE_URL},async()=>{
 assert.equal(process.env.DATABASE_URL,process.env.TEST_DATABASE_URL);
 await migrate();
 const tag=Math.random().toString(36).slice(2,8);
 const {rows:[season]}=await pool.query("INSERT INTO dynasty.seasons(sport,starts_at,ends_at) VALUES('football',now()-interval '520 days',now()-interval '490 days') RETURNING id");
 try{
  const mk=async(n:string,ai:boolean)=>{const {rows:[u]}=await pool.query("INSERT INTO dynasty.users(email,password_hash) VALUES($1,'test') RETURNING id",[n+tag+'@example.test']);
   const {rows:[co]}=await pool.query("INSERT INTO dynasty.companies(owner_id,name,logo) VALUES($1,$2,'crown') RETURNING id",[u.id,n+' '+tag]);
   await pool.query('INSERT INTO dynasty.company_finances(company_id,cash) VALUES($1,1000000)',[co.id]);await pool.query("INSERT INTO dynasty.company_branches(company_id,sport) VALUES($1,'football')",[co.id]);
   const {rows:[cl]}=await pool.query("INSERT INTO dynasty.clubs(company_id,sport,name,ai_strength,division) VALUES($1,'football',$2,$3,2) RETURNING id",[co.id,n+' FK '+tag,ai?60:null]);
   await pool.query('INSERT INTO dynasty.competition_entries(season_id,club_id,division) VALUES($1,$2,2)',[season.id,cl.id]);
   const ids:string[]=[];for(const [i,pos] of ['GK','CB','CM','ST'].entries()){const {rows:[a]}=await pool.query("INSERT INTO dynasty.athletes(club_id,name,age,position,rating,potential,attributes,value,morale) VALUES($1,$2,$3,$4,70,75,'{}',1000000,50) RETURNING id",[cl.id,n+' '+pos,i===2?20:27,pos]);ids.push(a.id)}
   return {user:u.id,company:co.id,club:cl.id,ids}};
  const me=await mk('Tören',false),ai=await mk('Robot',true);
  // Me 2-0 and 1-1 against the AI club; my striker scores 3, my keeper is the best.
  for(const [h,a,hs,as] of [[me.club,ai.club,2,0],[ai.club,me.club,1,1]] as const)
   await pool.query("INSERT INTO dynasty.matches(season_id,home_id,away_id,scheduled_at,status,started_at,finished_at,home_score,away_score,events) VALUES($1,$2,$3,now()-interval '500 days','finished',now()-interval '500 days',now()-interval '500 days',$4,$5,'[]')",[season.id,h,a,hs,as]);
  const stat=(club:string,id:string,apps:number,goals:number,assists:number,saves:number,rs:number)=>pool.query('INSERT INTO dynasty.athlete_season_stats(season_id,athlete_id,club_id,apps,goals,assists,saves,motm,rating_sum) VALUES($1,$2,$3,$4,$5,$6,$7,0,$8)',[season.id,id,club,apps,goals,assists,saves,rs]);
  await stat(me.club,me.ids[0],4,0,0,9,32.4);await stat(me.club,me.ids[3],4,3,0,0,32.8);await stat(me.club,me.ids[2],4,0,2,0,30);await stat(ai.club,ai.ids[3],4,1,0,0,26);await stat(ai.club,ai.ids[0],4,0,0,5,25.2);
  assert.equal(await presentDueAwards(2,season.id),0,'no ceremony before season rewards are settled');
  for(const [club,rank] of [[me.club,1],[ai.club,2]] as const)await pool.query('INSERT INTO dynasty.season_rewards(season_id,club_id,rank,amount) VALUES($1,$2,$3,0)',[season.id,club,rank]);
  const before=BigInt((await pool.query('SELECT cash FROM dynasty.company_finances WHERE company_id=$1',[me.company])).rows[0].cash);
  assert.equal(await presentDueAwards(2,season.id),1);assert.equal(await presentDueAwards(2,season.id),0,'presented once');
  const {rows:awards}=await pool.query('SELECT award,slot,club_id,athlete_id,reward::bigint AS reward FROM dynasty.season_awards WHERE season_id=$1 ORDER BY award,slot',[season.id]);
  const one=(k:string)=>awards.find(a=>a.award===k);
  assert.equal(one('champion').club_id,me.club);assert.equal(one('top_scorer').athlete_id,me.ids[3]);assert.equal(one('golden_glove').athlete_id,me.ids[0]);assert.equal(one('young').athlete_id,me.ids[2]);assert.equal(one('top_assists').athlete_id,me.ids[2]);
  const paid=awards.filter(a=>a.club_id===me.club).reduce((s,a)=>s+BigInt(a.reward),0n);
  const after=BigInt((await pool.query('SELECT cash FROM dynasty.company_finances WHERE company_id=$1',[me.company])).rows[0].cash);
  assert.ok(paid>=2000000n&&after-before>=paid-1000n,'human club receives the prize money: '+paid+' / '+(after-before));
  assert.ok(awards.filter(a=>a.club_id===ai.club).every(a=>BigInt(a.reward)===0n),'AI clubs get no money');
  assert.ok((await pool.query('SELECT morale FROM dynasty.athletes WHERE id=$1',[me.ids[3]])).rows[0].morale>50);
  assert.ok((await pool.query("SELECT 1 FROM dynasty.sports_news WHERE event_key=$1",['award:'+season.id+':2:top_scorer'])).rowCount);
  assert.ok((await pool.query("SELECT 1 FROM dynasty.notifications WHERE user_id=$1 AND body LIKE 'Sezon sonu töreni%'",[me.user])).rowCount);
 }finally{for(const t of ['matches','season_rewards','competition_entries','board_goals'])await pool.query('DELETE FROM dynasty.'+t+' WHERE season_id=$1',[season.id]);await pool.query('DELETE FROM dynasty.seasons WHERE id=$1',[season.id])}
});
