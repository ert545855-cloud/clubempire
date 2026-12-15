import test from 'node:test';import assert from 'node:assert/strict';
import {pool} from '../src/db.js';
import {migrate} from '../src/migrate.js';
import {ensureContinental,processContinental} from '../src/continental.js';

test('database: qualified clubs get an edition, groups, knockouts with a winner every time and paid prizes',{skip:!process.env.TEST_DATABASE_URL},async()=>{
 assert.equal(process.env.DATABASE_URL,process.env.TEST_DATABASE_URL);
 await migrate();
 const tag=Math.random().toString(36).slice(2,8);
 const {rows:[prev]}=await pool.query("INSERT INTO dynasty.seasons(sport,starts_at,ends_at) VALUES('football',now()-interval '941 days',now()-interval '911 days') RETURNING id");
 const {rows:[cur]}=await pool.query("INSERT INTO dynasty.seasons(sport,starts_at,ends_at) VALUES('football',now()-interval '910 days',now()-interval '880 days') RETURNING id,starts_at");
 const clubs:{club:string;company:string;user:string;human:boolean}[]=[];
 try{
  const pos=['GK','LB','CB','CB','RB','DM','CM','AM','LW','ST','RW','GK','CM'];
  for(let i=0;i<8;i++){const human=i<3;const {rows:[u]}=await pool.query("INSERT INTO dynasty.users(email,password_hash) VALUES($1,'test') RETURNING id",['kk'+i+tag+'@example.test']);
   const {rows:[co]}=await pool.query("INSERT INTO dynasty.companies(owner_id,name,logo) VALUES($1,$2,'crown') RETURNING id",[u.id,'Kıta '+i+' '+tag]);
   await pool.query('INSERT INTO dynasty.company_finances(company_id,cash) VALUES($1,1000000)',[co.id]);await pool.query("INSERT INTO dynasty.company_branches(company_id,sport) VALUES($1,'football')",[co.id]);
   const {rows:[cl]}=await pool.query("INSERT INTO dynasty.clubs(company_id,sport,name,ai_strength) VALUES($1,'football',$2,$3) RETURNING id",[co.id,'Kıta FK '+i+' '+tag,human?null:55+i]);
   for(const [j,p] of pos.entries()){const {rows:[a]}=await pool.query("INSERT INTO dynasty.athletes(club_id,name,age,position,rating,potential,attributes,value) VALUES($1,$2,25,$3,$4,80,'{\"shooting\":65,\"passing\":65,\"pace\":65,\"defense\":65,\"physical\":65,\"stamina\":65,\"dribbling\":65}',1000000) RETURNING id",[cl.id,'K'+i+' Oyuncu '+j,p,60+i]);
    await pool.query("INSERT INTO dynasty.athlete_contracts(athlete_id,club_id,wage_per_min,expires_at) VALUES($1,$2,1,now()+interval '90 days')",[a.id,cl.id])}
   await pool.query('INSERT INTO dynasty.competition_entries(season_id,club_id,division) VALUES($1,$2,1)',[prev.id,cl.id]);await pool.query('INSERT INTO dynasty.season_rewards(season_id,club_id,rank,amount) VALUES($1,$2,$3,0)',[prev.id,cl.id,i+1]);
   clubs.push({club:cl.id,company:co.id,user:u.id,human})}
  const at=new Date(cur.starts_at).getTime()+86400000;
  const ed=await ensureContinental(at,{season:cur.id,previous:prev.id});assert.ok(ed);
  assert.equal(await ensureContinental(at,{season:cur.id,previous:prev.id}),null,'one edition per season');
  const {rows:entries}=await pool.query('SELECT club_id,grp,seed,qualified_as FROM dynasty.continental_entries WHERE edition_id=$1 ORDER BY seed',[ed]);
  assert.equal(entries.length,8);assert.equal(entries[0].club_id,clubs[0].club);assert.equal(entries[0].grp,'A');assert.equal(entries[1].grp,'B');assert.equal(entries[0].qualified_as,'1. Lig 1.');
  const ledger=async(co:string)=>(await pool.query("SELECT coalesce(sum(amount),0)::bigint AS s FROM dynasty.financial_ledger WHERE company_id=$1 AND kind='continental_prize'",[co])).rows[0].s;
  assert.equal(BigInt(await ledger(clubs[0].company)),1000000n,'entry prize for human clubs');assert.equal(BigInt(await ledger(clubs[5].company)),0n,'AI clubs are not paid');
  const run=async()=>{await pool.query("UPDATE dynasty.continental_games SET scheduled_at=now()-interval '1 minute' WHERE edition_id=$1 AND status='scheduled'",[ed]);let n=0;for(let k=0;k<8;k++)n+=await processContinental(8);return n};
  assert.equal(await run(),12,'group stage');
  const {rows:semis}=await pool.query("SELECT home_id,away_id FROM dynasty.continental_games WHERE edition_id=$1 AND stage='semi' ORDER BY slot",[ed]);assert.equal(semis.length,2);
  assert.equal(await run(),2,'semi-finals');assert.equal(await run(),1,'final');
  const {rows:[done]}=await pool.query('SELECT status,champion_id FROM dynasty.continental_editions WHERE id=$1',[ed]);assert.equal(done.status,'finished');assert.ok(done.champion_id);
  const {rows:ko}=await pool.query("SELECT home_score,away_score,shootout,winner_id,home_id,away_id FROM dynasty.continental_games WHERE edition_id=$1 AND stage<>'group'",[ed]);
  for(const g of ko){assert.ok([g.home_id,g.away_id].includes(g.winner_id));if(g.home_score===g.away_score){assert.ok(g.shootout&&g.shootout.home!==g.shootout.away,'level knockout games go to penalties');assert.equal(g.winner_id,g.shootout.home>g.shootout.away?g.home_id:g.away_id)}else assert.equal(g.shootout,null)}
  const {rows:[gs]}=await pool.query("SELECT count(*)::int AS n FROM dynasty.continental_games WHERE edition_id=$1 AND status='finished' AND jsonb_array_length(events)>0",[ed]);assert.equal(gs.n,15);
  assert.ok((await pool.query("SELECT 1 FROM dynasty.sports_news WHERE event_key=$1",['continental:champion:'+ed])).rowCount);
  assert.ok((await pool.query("SELECT 1 FROM dynasty.athlete_club_stats WHERE club_id=$1",[clubs[0].club])).rowCount,'appearances count toward careers');
 }finally{
  await pool.query('DELETE FROM dynasty.continental_editions WHERE season_id=$1',[cur.id]);
  for(const t of ['season_rewards','competition_entries'])await pool.query('DELETE FROM dynasty.'+t+' WHERE season_id=$1',[prev.id]);
  await pool.query('DELETE FROM dynasty.seasons WHERE id=ANY($1::uuid[])',[[prev.id,cur.id]]);
 }
});
