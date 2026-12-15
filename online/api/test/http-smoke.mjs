import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
const host='http://localhost:8080/api/v1';
async function call(path,body,token,expected=200){
 const res=await fetch(host+path,{method:body?'POST':'GET',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},...(body?{body:JSON.stringify(body)}:{})});
 const raw=await res.text();assert.equal(res.status,expected,path+' '+raw);return JSON.parse(raw);
}
const id=randomUUID().slice(0,8), creds={email:id+'@example.test',password:'test-password-123456'};
const {token}=await call('/auth/register',creds,undefined,201);
assert.equal((await call('/me',undefined,token)).company,null);
await call('/company',{username:'test_'+id,ceoName:'Test CEO',companyName:'Test Holdings '+id,country:'TR',avatar:'executive',logo:'crown',cash:999999999},token,400);
const body={username:'test_'+id,ceoName:'Test CEO',companyName:'Test Holdings '+id,country:'TR',avatar:'executive',logo:'crown'};
const [a,b]=await Promise.all([call('/company',body,token,201),call('/company',body,token,201)]);assert.equal(a.id,b.id);
const me=await call('/me',undefined,token);assert.equal(me.finances.cash,'100000000');assert.equal(me.ledger.length,1);
const second=await call('/auth/login',creds);assert.equal((await call('/me',undefined,second.token)).company.id,a.id);
const other=await call('/auth/register',{email:'other'+creds.email,password:creds.password},undefined,201);
assert.equal((await call('/me',undefined,other.token)).company,null);
assert.ok((await call('/world',undefined,other.token)).companies.some(x=>x.id===a.id));
await call('/auth/logout',{},token);await call('/me',undefined,token,401);
assert.equal((await call('/me',undefined,second.token)).company.id,a.id);
console.log('HTTP smoke passed: register, validation, concurrent onboarding, two devices, isolation, world and logout');

const suffix=randomUUID().slice(0,8);
const register=async n=>{const {token}=await call('/auth/register',{email:n+suffix+'@example.test',password:creds.password},undefined,201);await call('/company',{username:n+'_'+suffix,ceoName:'Test CEO',companyName:n+' '+suffix,country:'TR',avatar:'executive',logo:'crown'},token,201);return token};
const seller=await register('seller'),buyer=await register('buyer');
const before=await call('/sports/football',undefined,seller);assert.equal(before.club,null);
const [f1,f2]=await Promise.all([call('/sports/football/found',{name:'FC '+suffix},seller,201),call('/sports/football/found',{name:'FC '+suffix},seller,201)]);assert.equal(f1.id,f2.id);
let fc=await call('/sports/football',undefined,seller);assert.equal(fc.athletes.length,20);assert.equal(fc.facilities.length,5);assert.ok(fc.facilities.some(f=>f.kind==='residence'));
assert.equal((await call('/me',undefined,seller)).ledger.filter(l=>l.kind==='club_foundation').length,1);
const a1=fc.athletes[0];await call('/sports/football/train',{athleteId:a1.id},seller);await call('/sports/football/train',{athleteId:a1.id},seller,409);
const afterTrain=await call('/sports/football',undefined,seller);assert.ok(afterTrain.athletes.find(x=>x.id===a1.id).rating>a1.rating);
await call('/sports/football/hire',{role:'coach'},seller);await call('/sports/football/hire',{role:'coach'},seller,409);
await call('/sports/football/upgrade',{facilityId:fc.facilities[0].id},seller);await call('/sports/football/upgrade',{facilityId:fc.facilities[0].id},seller,409);
await call('/sports/football/practice',{opponentId:randomUUID()},seller,404);
const practice=await call('/sports/football/practice',{},seller);
assert.ok(practice.events.length>10);
assert.ok(Number.isInteger(practice.events[0].lineups[0].chemistry.score));
assert.ok(Math.abs(practice.events[0].lineups[0].chemistry.effectPercent)<=5);assert.ok(practice.events.some(e=>e.frames?.length>1));
assert.equal(practice.events.at(-1).home,practice.own_score);assert.equal(practice.events.at(-1).away,practice.opponent_score);
const practiceHistory=(await call('/sports/football',undefined,seller)).matches.find(m=>m.id===practice.id);assert.deepEqual(practiceHistory.events,practice.events);
assert.ok((await call('/news',undefined,seller)).news.some(n=>n.event_key==='practice:'+practice.id));
await call('/sports/football/practice',{},seller,409);
for(const [sport,n] of [['basketball',10],['esports',7],['boxing',1]]){await call('/sports/'+sport+'/found',{name:sport+' '+suffix},seller,201);assert.equal((await call('/sports/'+sport,undefined,seller)).athletes.length,n)}
await call('/sports/football/found',{name:'Buyer FC '+suffix},buyer,201);
const friendlyOpponent=(await call('/sports/football',undefined,buyer)).club.id;
const invitation=await call('/friendlies/football/invite',{opponentId:friendlyOpponent,delay:5},seller);
assert.equal((await call('/friendlies/football/invite',{opponentId:friendlyOpponent,delay:5},seller)).id,invitation.id);
assert.equal((await call('/friendlies/football',undefined,buyer)).matches.find(x=>x.id===invitation.id).outgoing,false);
await call('/friendly/'+invitation.id+'/respond',{action:'accept'},seller,403);
assert.equal((await call('/friendly/'+invitation.id+'/respond',{action:'accept'},buyer)).status,'scheduled');
const planned=(await call('/friendlies/football',undefined,buyer)).matches.find(x=>x.id===invitation.id);assert.equal(planned.home_score,null);assert.deepEqual(planned.events,[]);

await call('/sports/football/train',{athleteId:a1.id},buyer,404);
const offerAthlete=afterTrain.athletes.find(x=>x.id===a1.id);
await call('/sports/football/list',{athleteId:a1.id,price:'1'},seller,400);
const listing=await call('/sports/football/list',{athleteId:a1.id,price:offerAthlete.value},seller,201);
assert.ok((await call('/market?sport=football',undefined,buyer)).listings.some(x=>x.id===listing.id));
await call('/market/'+listing.id+'/buy',{},seller,409);
const [purchase1,purchase2]=await Promise.all([call('/market/'+listing.id+'/buy',{},buyer),call('/market/'+listing.id+'/buy',{},buyer)]);
assert.equal(purchase1.id,purchase2.id);
const buyerAfter=await call('/me',undefined,buyer),sellerAfter=await call('/me',undefined,seller);
assert.equal(buyerAfter.ledger.filter(l=>l.kind==='transfer_purchase').length,1);
assert.equal(sellerAfter.ledger.filter(l=>l.kind==='transfer_sale').length,1);
assert.equal(BigInt(buyerAfter.ledger.find(l=>l.kind==='transfer_purchase').amount),-BigInt(offerAthlete.value));
assert.equal(BigInt(sellerAfter.ledger.find(l=>l.kind==='transfer_sale').amount),BigInt(offerAthlete.value)-BigInt(offerAthlete.value)*5n/100n);
assert.equal((await call('/sports/football',undefined,buyer)).athletes.length,21);
assert.equal((await call('/sports/football',undefined,seller)).athletes.length,19);
assert.ok(!(await call('/market?sport=football',undefined,buyer)).listings.some(x=>x.id===listing.id));
console.log('Sports smoke passed: all four clubs, training, staff, upgrades, practice, protected ownership, concurrent purchase');

const sellerFootball=await call('/sports/football',undefined,seller);
const buyerFootball=await call('/sports/football',undefined,buyer);
await call('/management/football/tactic',{tactic:'attack'},seller);
assert.equal((await call('/management/football',undefined,seller)).tactic,'attack');
await call('/management/football/sponsor',{code:'vertex'},seller);
await call('/management/football/sponsor',{code:'vertex'},seller,409);
await call('/sports/football/hire',{role:'scout'},seller);
await call('/management/football/scout',{},seller);
const scout=(await call('/management/football',undefined,seller)).scout;
assert.equal(scout.candidate,null);
await call('/management/football/scout/resolve',{id:scout.id,sign:true},seller,409);
assert.ok(BigInt((await call('/holding',undefined,seller)).value)>0n);
const candidate=sellerFootball.athletes[0];
const listing2=await call('/sports/football/list',{athleteId:candidate.id,price:candidate.value},seller,201);
const proposal=await call('/market/'+listing2.id+'/offer',{price:(BigInt(candidate.value)*90n/100n).toString()},buyer);
await call('/offers/'+proposal.id+'/respond',{action:'accept'},buyer,409);
await call('/offers/'+proposal.id+'/respond',{action:'counter',price:candidate.value},seller);
assert.equal((await call('/offers',undefined,buyer)).offers.find(o=>o.id===proposal.id).turn,'buyer');
await call('/offers/'+proposal.id+'/respond',{action:'accept'},buyer);
assert.equal((await call('/offers',undefined,seller)).offers.find(o=>o.id===proposal.id).status,'accepted');
const people=(await call('/social/people',undefined,seller)).people;
const buyerUser=people.find(p=>p.company_name==='buyer '+suffix).user_id;
const sellerUser=(await call('/social/people',undefined,buyer)).people.find(p=>p.company_name==='seller '+suffix).user_id;
await call('/social/'+buyerUser+'/messages',{body:'Hello'},seller,403);
await call('/social/'+buyerUser+'/friend',{},seller);
await call('/social/'+sellerUser+'/friend/respond',{accept:true},buyer);
const sent=await call('/social/'+buyerUser+'/messages',{body:'Merhaba spor dostum'},seller);
assert.equal((await call('/social/'+sellerUser+'/messages',undefined,buyer)).messages[0].body,'Merhaba spor dostum');
await call('/social/messages/'+sent.id+'/report',{reason:'test report'},buyer);
assert.ok((await call('/notifications',undefined,buyer)).notifications.length>0);
await call('/notifications/read',{},buyer);
assert.ok((await call('/notifications',undefined,buyer)).notifications.every(n=>n.read_at));

const rooms=await call('/community/rooms',undefined,seller);assert.equal(rooms.rooms.length,6);
const {default:WebSocket}=await import('ws');
const ws=new WebSocket('ws://localhost:8080/realtime');
const waitWs=(type)=>new Promise((resolve,reject)=>{const timeout=setTimeout(()=>{ws.off('message',on);reject(Error('Missing websocket '+type))},8000);function on(raw){const v=JSON.parse(String(raw));if(v.type===type){clearTimeout(timeout);ws.off('message',on);resolve(v)}}ws.on('message',on)});
let message,post;
try{
 const ready=waitWs('ready');ws.on('open',()=>ws.send(JSON.stringify({type:'auth',token:buyer})));await ready;
 const event=waitWs('community');message=await call('/community/rooms/football/messages',{body:'Yeni sezon heyecanı'},seller,201);
 assert.ok((await event).changes.some(x=>x.scope==='room'&&x.room==='football'));
 assert.ok((await call('/community/rooms/football/messages',undefined,buyer)).messages.some(x=>x.id===message.id));
 post=await call('/community/posts',{body:'Yeni lig #DynastyTest'},seller,201);
 await call('/community/profiles/'+sellerUser+'/follow',{enabled:true},buyer);
 assert.ok((await call('/community/feed?mode=following',undefined,buyer)).posts.some(x=>x.id===post.id));
 await call('/community/posts/'+post.id+'/like',{enabled:true},buyer);
 await call('/community/posts/'+post.id+'/like',{enabled:true},buyer);
 await call('/community/posts/'+post.id+'/repost',{enabled:true},buyer);
 const reply=await call('/community/posts/'+post.id+'/replies',{body:'Başarılar'},buyer,201);
 const feed=(await call('/community/feed?q=DynastyTest',undefined,buyer)).posts.find(x=>x.id===post.id);
 assert.equal(feed.likes,1);assert.equal(feed.reposts,1);assert.equal(feed.replies,1);
 assert.ok((await call('/community/trends',undefined,buyer)).trends.some(x=>x.tag==='dynastytest'));
 assert.ok((await call('/community/posts/'+post.id+'/replies',undefined,seller)).replies.some(x=>x.id===reply.id));
 await call('/community/entries/'+post.id+'/delete',{},buyer,404);
 await call('/community/entries/'+post.id+'/report',{reason:'spam'},buyer);
 await call('/community/moderation',undefined,buyer,403);
 await call('/community/entries/'+reply.id+'/delete',{},buyer);
 assert.equal((await call('/community/posts/'+post.id+'/replies',undefined,seller)).replies.length,0);
}finally{ws.close()}

const editorial=await call('/editorial',{type:'press',body:'Yeni sezon basın açıklaması',options:['Evet','Hayır']},seller,201);
await call('/polls/'+editorial.id+'/vote',{choice:0},buyer);
assert.equal((await call('/polls/'+editorial.id,undefined,buyer)).own_choice,0);
const group=await call('/groups',{name:'Test Taraftar',description:'Test grubu'},seller);
await call('/groups/'+group.code+'/join',{},buyer);
await call('/community/rooms/'+group.code+'/messages',{body:'Merhaba grup'},buyer,201);
assert.ok((await call('/community/rooms/'+group.code+'/messages',undefined,seller)).messages.length);
const newsDesk=await call('/news',undefined,buyer);assert.ok(newsDesk.news.some(n=>n.kind==='transfer'));assert.ok(newsDesk.news.some(n=>n.kind==='club'));assert.ok(Array.isArray(newsDesk.live)&&Array.isArray(newsDesk.upcoming)&&Array.isArray(newsDesk.editorials));assert.ok(newsDesk.live.every(m=>m.home_score===null&&m.away_score===null));
await call('/rewards/club/claim',{},seller);
await call('/rewards/club/claim',{},seller,409);
await call('/rewards/holding/claim',{},seller);
await call('/rewards/train/claim',{},seller);await call('/rewards/practice/claim',{},seller);await call('/rewards/post/claim',{},seller);
await call('/shop/season_pass/buy',{},seller);
const pass=await call('/season-pass',undefined,seller);assert.equal(pass.active,true);assert.ok(pass.xp>=125);assert.equal(pass.tiers[0].xp,160,'legacy tier 1 is premium level 4');
if(pass.level>=4){await call('/season-pass/1/claim',{},seller);await call('/season-pass/1/claim',{},seller,409);assert.ok((await call('/season-pass',undefined,seller)).tiers[0].claimed)}else await call('/season-pass/1/claim',{},seller,409);
await call('/shop/gold_frame/buy',{},seller);
assert.ok((await call('/shop',undefined,seller)).owned.some(x=>x.sku==='gold_frame'));
await call('/admin/overview',undefined,buyer,403);
const upload=await fetch(host+'/media/posts',{method:'POST',headers:{Authorization:'Bearer '+seller,'Content-Type':'application/vnd.dynasty.media+json'},body:JSON.stringify({caption:'Test image',mime:'image/png',base64:'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aWZkAAAAASUVORK5CYII='})});
assert.equal(upload.status,201);const media=await upload.json();
assert.equal(media.status,'pending');
assert.ok((await call('/media/mine',undefined,seller)).items.some(x=>x.entry_id===media.id));
assert.ok(!(await call('/community/feed',undefined,buyer)).posts.some(x=>x.id===media.id));
assert.equal((await fetch(host+'/media/'+media.id+'/file',{headers:{Authorization:'Bearer '+buyer}})).status,404);
assert.equal((await fetch(host+'/media/'+media.id+'/file',{headers:{Authorization:'Bearer '+seller}})).status,200);
await call('/media/moderation',undefined,buyer,403);
assert.equal((await call('/voice/status',undefined,buyer)).enabled,false);
assert.ok(Array.isArray((await call('/free-agents',undefined,buyer)).athletes));
await call('/news-moderation',undefined,buyer,403);
await call('/voice/general/join',{},buyer,503);
await call('/voice/moderation',undefined,buyer,403);
await call('/cups/football/join',{},seller);
assert.ok((await call('/cups/football',undefined,seller)).entries.some(x=>x.own));
const career=await call('/career/football',undefined,buyer);
const lineup=career.formations['4-3-3'].map((_,slot)=>({slot,athleteId:career.athletes[slot].id,instruction:'balanced'}));
await call('/career/football/lineup',{formation:'4-3-3',players:lineup},buyer);
assert.equal((await call('/career/football',undefined,buyer)).lineup.players.length,11);
const chemistryPath='/career/football/chemistry',chemistryInput={formation:'4-3-3',players:lineup.map(({athleteId,slot})=>({athleteId,slot}))};
const chemistry=await call(chemistryPath,chemistryInput,buyer);assert.ok(chemistry.score>=0&&chemistry.score<=100);assert.ok(Math.abs(chemistry.effectPercent)<=5);assert.equal(chemistry.missing,0);
const partialChemistry=await call(chemistryPath,{...chemistryInput,players:chemistryInput.players.slice(0,5)},buyer);assert.equal(partialChemistry.missing,6);assert.ok(partialChemistry.score<chemistry.score);
await call(chemistryPath,{...chemistryInput,players:[chemistryInput.players[0],{...chemistryInput.players[0],slot:1}]},buyer,400);
await call(chemistryPath,{...chemistryInput,players:[{athleteId:randomUUID(),slot:0}]},buyer,409);
console.log('Team chemistry smoke: server preview, match snapshot, missing slots and eligibility');
await call('/social/'+sellerUser+'/block',{},buyer);
assert.ok(!(await call('/community/feed',undefined,buyer)).posts.some(x=>x.id===post.id));
assert.ok(!(await call('/community/rooms/football/messages',undefined,buyer)).messages.some(x=>x.id===message.id));
await call('/social/'+buyerUser+'/messages',{body:'blocked'},seller,403);
const currentLeague=await call('/leagues/football',undefined,seller);
if(new Date(currentLeague.season.ends_at).getTime()-Date.now()>3*86400000+60000){
 await call('/leagues/football/join',{},seller);
 await call('/leagues/football/join',{},buyer);
 const league=await call('/leagues/football',undefined,seller);
 assert.equal(league.standings.length,2);
 assert.equal(league.fixtures.length,1);
 assert.equal(league.fixtures[0].status,'scheduled');
 const fixture=league.fixtures[0],info=await call('/matches/'+fixture.id+'/scout',undefined,seller);
 assert.equal(info.report,null);assert.equal(info.cost,50);
 const publicClub=await call('/clubs/'+info.opponentId+'/public',undefined,seller);
 assert.equal(publicClub.club.tactic,undefined);assert.equal(publicClub.athletes.length>0,true);
 await call('/matches/'+fixture.id+'/scout',undefined,second.token,404);
 assert.ok((await call('/rankings',undefined,seller)).clubs.some(c=>c.id===publicClub.club.id));
 assert.ok((await call('/clubs/directory?sport=football',undefined,seller)).clubs.some(c=>c.id===publicClub.club.id));
 
 // Isolated CI database only: advance scheduled game and scout deadlines without sleeping.
 if(process.env.TEST_DATABASE_URL&&process.env.DATABASE_URL===process.env.TEST_DATABASE_URL){
  const {default:pg}=await import('pg');const db=new pg.Pool({connectionString:process.env.TEST_DATABASE_URL});
  try{
   const sid=(await call('/me',undefined,seller)).company.id;
   await db.query('UPDATE dynasty.company_finances SET gold=100 WHERE company_id=$1',[sid]);
   const buys=await Promise.all([call('/matches/'+fixture.id+'/scout',{},seller),call('/matches/'+fixture.id+'/scout',{},seller)]);
   assert.equal(buys[0].report.tactic,buys[1].report.tactic);assert.equal((await call('/me',undefined,seller)).finances.gold,'50');
   assert.equal((await call('/matches/'+fixture.id+'/scout',undefined,buyer)).report,null);
   const injury=(await call('/sports/football',undefined,seller)).athletes[0];
   await db.query("UPDATE dynasty.athletes SET injured_until=clock_timestamp()+interval '6 hours' WHERE id=$1",[injury.id]);
   assert.ok((await call('/news',undefined,seller)).news.some(n=>n.kind==='injury'&&n.title.includes(injury.name)));
   await db.query("UPDATE dynasty.athletes SET injured_until=injured_until-interval '1 hour' WHERE id=$1",[injury.id]);
   assert.equal((await call('/news',undefined,seller)).news.filter(n=>n.kind==='injury'&&n.event_key.startsWith('injury:'+injury.id+':')).length,1);
   await db.query("UPDATE dynasty.matches SET scheduled_at=clock_timestamp()-interval '1 second' WHERE id=$1",[league.fixtures[0].id]);
   await db.query("UPDATE dynasty.scout_assignments SET completes_at=clock_timestamp()-interval '1 second' WHERE id=$1",[scout.id]);
   const discovered=(await call('/management/football',undefined,seller)).scout;assert.ok(discovered.candidate);
   await call('/management/football/scout/resolve',{id:scout.id,sign:true},seller);
   // Worker ticks at 15 seconds. Poll up to 35s for first phase, then advance 90s.
   const waitFor=async status=>{for(let i=0;i<20;i++){const f=(await call('/leagues/football',undefined,seller)).fixtures[0];if(f.status===status)return f;await new Promise(r=>setTimeout(r,2000))}throw Error('match did not reach '+status)};
   const live=await waitFor('live');assert.equal(live.home_score,null);assert.equal(live.away_score,null);
   await db.query("UPDATE dynasty.matches SET started_at=clock_timestamp()-(live_seconds+1)*interval '1 second' WHERE id=$1",[live.id]);
   const result=await waitFor('finished');assert.ok(Number.isInteger(result.home_score));assert.ok(result.events.length>0);
   assert.equal((await call('/leagues/football',undefined,seller)).standings.reduce((n,x)=>n+x.played,0),2);
  }finally{await db.end()}
 }
}
console.log('Advanced smoke passed: management, sponsors, scouting, holding, negotiated transfer, friendship, chat, reports, blocks and notifications');

if(process.env.TEST_DATABASE_URL&&process.env.DATABASE_URL===process.env.TEST_DATABASE_URL){
 const {default:pg}=await import('pg');const db=new pg.Pool({connectionString:process.env.TEST_DATABASE_URL});
 try{
 const a=(await call('/sports/basketball',undefined,seller)).athletes[0];
 await call('/sports/basketball/list',{athleteId:a.id,price:a.value},seller,201);
 await db.query("UPDATE dynasty.athlete_contracts SET expires_at=clock_timestamp()-interval '1 second' WHERE athlete_id=$1 AND ended_at IS NULL",[a.id]);
 let found=false;for(let i=0;i<20;i++){if((await call('/free-agents?sport=basketball',undefined,buyer)).athletes.some(x=>x.id===a.id)){found=true;break}await new Promise(r=>setTimeout(r,2000))}
 assert.ok(found,'expired athlete enters free agent market');
 assert.ok(!(await call('/market?sport=basketball',undefined,buyer)).listings.some(x=>x.athlete_id===a.id));
 await call('/sports/basketball/found',{name:'Buyer Basket '+suffix},buyer,201);
 await call('/free-agents/'+a.id+'/sign',{},buyer);
 assert.ok((await call('/sports/basketball',undefined,buyer)).athletes.some(x=>x.id===a.id));
 assert.ok((await call('/news',undefined,buyer)).news.some(n=>n.event_key.startsWith('free-agent:')&&n.title.includes(a.name)));
 await call('/free-agents/'+a.id+'/sign',{},buyer,409);
 console.log('Contract expiry and free-agent signing passed');
 }finally{await db.end()}
}

// New economy and loans, independent of the calendar.
const creditKey=randomUUID(),credit={requestId:creditKey,amount:'1000000'};
const creditBefore=await call('/me',undefined,seller);
const credits=await Promise.all([call('/bank/borrow',credit,seller),call('/bank/borrow',credit,seller)]);
assert.equal(credits[0].id,credits[1].id);
assert.equal((await call('/bank',undefined,seller)).debt,'1050000');
await call('/bank/repay',{requestId:randomUUID(),amount:'1050000'},seller);
assert.equal((await call('/bank',undefined,seller)).debt,'0');
const order={requestId:randomUUID(),symbol:'ARENA',side:'buy',shares:3};
const trades=await Promise.all([call('/exchange/trade',order,seller),call('/exchange/trade',order,seller)]);
assert.equal(trades[0].id,trades[1].id);assert.equal((await call('/exchange',undefined,seller)).quotes.find(x=>x.symbol==='ARENA').shares,3);
await call('/exchange/trade',{requestId:randomUUID(),symbol:'ARENA',side:'sell',shares:4},seller,409);
await call('/exchange/trade',{requestId:randomUUID(),symbol:'ARENA',side:'sell',shares:3},seller);
const fed=await call('/federations/football/create',{name:'Federation '+suffix},seller);
await call('/federation/'+fed.id+'/join',{},buyer);assert.equal((await call('/federation/'+fed.id,undefined,buyer)).members.length,2);
await call('/federation/'+fed.id+'/leave',{},seller);assert.equal((await call('/federation/'+fed.id,undefined,buyer)).members.length,1);
const loanAthlete=(await call('/sports/football',undefined,seller)).athletes.find(x=>!x.listing_id);
const oldCount=(await call('/sports/football',undefined,buyer)).athletes.length;
const loan=await call('/player-loans/create',{sport:'football',athleteId:loanAthlete.id,days:7,fee:(BigInt(loanAthlete.value)/10n).toString()},seller);
await call('/sports/football/list',{athleteId:loanAthlete.id,price:loanAthlete.value},seller,409);
const accepted=await Promise.all([call('/player-loans/'+loan.id+'/accept',{},buyer),call('/player-loans/'+loan.id+'/accept',{},buyer)]);
assert.equal(accepted[0].id,accepted[1].id);
assert.equal((await call('/sports/football',undefined,buyer)).athletes.length,oldCount+1);
await call('/sports/football/list',{athleteId:loanAthlete.id,price:loanAthlete.value},buyer,409);
if(process.env.TEST_DATABASE_URL&&process.env.DATABASE_URL===process.env.TEST_DATABASE_URL){const {default:pg}=await import('pg');const db=new pg.Pool({connectionString:process.env.TEST_DATABASE_URL});try{await db.query("UPDATE dynasty.player_loans SET ends_at=clock_timestamp()-interval '1 second' WHERE id=$1",[loan.id]);let returned=false;for(let i=0;i<20;i++){if((await call('/sports/football',undefined,seller)).athletes.some(x=>x.id===loanAthlete.id)){returned=true;break}await new Promise(r=>setTimeout(r,2000))}assert.ok(returned,'loan returns');}finally{await db.end()}}
console.log('Bank idempotency, exchange, federation succession and player loan return verified');

const managerAccount=await call('/auth/register',{email:'manager'+suffix+'@example.test',password:creds.password},undefined,201),chairAccount=await call('/auth/register',{email:'chair'+suffix+'@example.test',password:creds.password},undefined,201);
const managerToken=managerAccount.token,chairToken=chairAccount.token;
await call('/governance/profile',{username:'manager_'+suffix,name:'Branch Manager',country:'TR'},managerToken);
await call('/governance/profile',{username:'chair_'+suffix,name:'League President',country:'TR'},chairToken);
assert.equal((await call('/me',undefined,managerToken)).company,null);
assert.equal((await call('/governance',undefined,managerToken)).profile.username,'manager_'+suffix);
const govSeller=(await call('/sports/football',undefined,seller)).club.id,govBuyer=(await call('/sports/football',undefined,buyer)).club.id;
const govBranch='/governance/branches/'+govBuyer;
await call(govBranch,undefined,managerToken,403);
await call(govBranch+'/invite',{username:'manager_'+suffix},seller,403);
const govInvite=await call(govBranch+'/invite',{username:'manager_'+suffix},buyer);
await call('/governance/invites/'+govInvite.id+'/respond',{accept:true},chairToken,404);
await call('/governance/invites/'+govInvite.id+'/respond',{accept:true},managerToken);
assert.ok((await call('/governance',undefined,managerToken)).jobs.some(c=>c.id===govBuyer));
await call(govBranch+'/tactic',{tactic:'defense'},managerToken);
assert.equal((await call('/management/football',undefined,buyer)).tactic,'defense');
await call('/governance/branches/'+govSeller+'/tactic',{tactic:'attack'},managerToken,403);
await call(govBranch+'/invite',{username:'chair_'+suffix},buyer,409);
const managerClub=await call(govBranch,undefined,managerToken);
const availableManagerPlayers=managerClub.athletes.filter(a=>!a.suspension_matches&&(!a.injured_until||Date.parse(a.injured_until)<=Date.now())&&Date.parse(a.expires_at)>Date.now());
if(availableManagerPlayers.length>=11){
 const picks=availableManagerPlayers.slice(0,11).map((a,slot)=>({athleteId:a.id,slot,instruction:'balanced'}));
 await call(govBranch+'/lineup',{formation:'4-3-3',players:picks},managerToken);
 assert.equal((await call(govBranch,undefined,managerToken)).lineup.players.length,11);
 await call(govBranch+'/lineup',{formation:'4-3-3',players:picks.map((a,i)=>i===0?{...a,athleteId:randomUUID()}:a)},managerToken,409);
}
const govAvailable=(await call('/sports/football',undefined,seller)).athletes.find(a=>!a.listing_id&&a.id!==loanAthlete.id);
assert.ok(govAvailable);
const govListing=await call('/sports/football/list',{athleteId:govAvailable.id,price:govAvailable.value},seller,201);
const govReq=await call(govBranch+'/request-transfer',{listingId:govListing.id},managerToken);
await call('/governance/transfer/'+govReq.id+'/respond',{approve:true},managerToken,404);
assert.equal((await call('/governance/transfer/'+govReq.id+'/respond',{approve:true},buyer)).status,'approved');
assert.ok((await call('/sports/football',undefined,buyer)).athletes.some(a=>a.id===govAvailable.id));
await call('/governance/transfer/'+govReq.id+'/respond',{approve:true},buyer,409);
if(process.env.TEST_DATABASE_URL&&process.env.DATABASE_URL===process.env.TEST_DATABASE_URL){
 const {default:pg}=await import('pg');const db=new pg.Pool({connectionString:process.env.TEST_DATABASE_URL});
 try{
 const {rows:[season]}=await db.query("SELECT id FROM dynasty.seasons WHERE sport='football' AND starts_at<=now() AND ends_at>now() ORDER BY starts_at DESC LIMIT 1");
 assert.ok(season);
 await db.query("INSERT INTO dynasty.competition_entries(season_id,club_id,division) VALUES($1,$2,5),($1,$3,5) ON CONFLICT(season_id,club_id) DO UPDATE SET division=5",[season.id,govSeller,govBuyer]);
 const leagueKey={seasonId:season.id,division:5};
 await call('/governance/leagues/stand',leagueKey,managerToken,403);
 await call('/governance/leagues/stand',leagueKey,buyer,403);
 await call('/governance/leagues/stand',leagueKey,chairToken);
 const gd=await call('/governance/leagues/'+season.id+'/5',undefined,buyer),candidate=gd.candidates.find(x=>x.username==='chair_'+suffix);
 assert.ok(candidate);await call('/governance/leagues/vote',{...leagueKey,candidateId:candidate.user_id},managerToken,403);
 assert.equal((await call('/governance/leagues/vote',{...leagueKey,candidateId:candidate.user_id},buyer)).elected,false);
 assert.equal((await call('/governance/leagues/vote',{...leagueKey,candidateId:candidate.user_id},seller)).elected,true);
 const inspect={...leagueKey,clubId:govBuyer,outcome:'warning',note:'Test inspection warning'};
 await call('/governance/leagues/inspect',inspect,buyer,403);
 await call('/governance/leagues/inspect',inspect,chairToken);
 assert.ok((await call('/governance/leagues/'+season.id+'/5',undefined,chairToken)).inspections.some(i=>i.note===inspect.note));
 }finally{await db.end()}
}
await call('/operations/staff/'+govBuyer+'/offer',{days:7,dailySalary:'10000',targetWins:2,bonus:'50000'},managerToken,403);
const staffOffer=await call('/operations/staff/'+govBuyer+'/offer',{days:7,dailySalary:'10000',targetWins:2,bonus:'50000'},buyer);
await call('/operations/staff/contracts/'+staffOffer.id+'/respond',{accept:true},chairToken,404);
await call('/operations/staff/contracts/'+staffOffer.id+'/respond',{accept:true},managerToken);
await call('/operations/staff/contracts/'+staffOffer.id+'/respond',{accept:true},managerToken,409);
assert.equal((await call('/operations/staff',undefined,managerToken)).contracts.find(x=>x.id===staffOffer.id).status,'active');
assert.equal((await call('/me',undefined,buyer)).ledger.filter(l=>l.kind==='staff_escrow').length,1);
await call('/operations/admin/overview',undefined,managerToken,403);
if(process.env.TEST_DATABASE_URL&&process.env.DATABASE_URL===process.env.TEST_DATABASE_URL){
 const {default:pg}=await import('pg');const db=new pg.Pool({connectionString:process.env.TEST_DATABASE_URL});try{
 await db.query("UPDATE dynasty.staff_contracts SET starts_at=now()-interval '2 days 1 hour',ends_at=now()+interval '4 days 23 hours' WHERE id=$1",[staffOffer.id]);
 const {rows:[season]}=await db.query("SELECT id FROM dynasty.seasons WHERE sport='football' AND starts_at<=now() AND ends_at>now() ORDER BY starts_at DESC LIMIT 1");
 const {rows:[admin]}=await db.query("SELECT user_id FROM dynasty.user_profiles WHERE username=$1",['test_'+id]);assert.ok(admin);
 await db.query('INSERT INTO dynasty.ops_admins(user_id) VALUES($1)',[admin.user_id]);
 assert.equal((await call('/operations/admin/access',undefined,second.token)).allowed,true);
 assert.equal((await call('/admin/access',undefined,second.token)).allowed,true);
 assert.equal((await call('/admin/access',undefined,managerToken)).allowed,false);
 await call('/admin/overview',undefined,managerToken,403);
 await call('/media/moderation',undefined,managerToken,403);
 assert.ok(Array.isArray((await call('/admin/overview',undefined,second.token)).users));
 assert.ok(Array.isArray((await call('/media/moderation',undefined,second.token)).items));
 await call('/admin/users/'+admin.user_id,{action:'suspend',reason:'Admin protection test'},second.token,403);

 const panel=await call('/operations/admin/overview',undefined,second.token);assert.ok(panel.stats.users>=4);
 const gd=await call('/governance/leagues/'+season.id+'/5',undefined,chairToken);
 const inspection=gd.inspections.find(x=>x.note==='Test inspection warning');assert.ok(inspection);
 await call('/operations/sanctions/propose',{inspectionId:inspection.id,points:2,fine:'10000',reason:'Confirmed rule violation'},buyer,403);
 const sanction=await call('/operations/sanctions/propose',{inspectionId:inspection.id,points:2,fine:'10000',reason:'Confirmed rule violation'},chairToken);
 await call('/operations/admin/sanctions/'+sanction.id,{approve:true,reason:'Independent review'},chairToken,403);
 const beforePoints=(await call('/leagues/football',undefined,buyer)).standings.find(x=>x.id===govBuyer).points;
 await call('/operations/admin/sanctions/'+sanction.id,{approve:true,reason:'Independent review'},second.token);
 await call('/operations/admin/sanctions/'+sanction.id,{approve:true,reason:'Independent review'},second.token,409);
 assert.equal((await call('/leagues/football',undefined,buyer)).standings.find(x=>x.id===govBuyer).points,beforePoints-2);
 assert.equal((await call('/me',undefined,buyer)).ledger.filter(l=>l.kind==='league_fine').length,1);
 }finally{await db.end()}
}
await call('/operations/staff/contracts/'+staffOffer.id+'/end',{},buyer);
const wallet=await call('/operations/staff',undefined,managerToken);
assert.equal(wallet.contracts.find(x=>x.id===staffOffer.id).status,'cancelled');
if(process.env.TEST_DATABASE_URL&&process.env.DATABASE_URL===process.env.TEST_DATABASE_URL){assert.equal(wallet.balance,'20000');assert.equal(wallet.contracts.find(x=>x.id===staffOffer.id).refunded,'100000')}
await call('/operations/staff/contracts/'+staffOffer.id+'/end',{},buyer,409);
console.log('Operations HTTP smoke: salary escrow, worker wallet, contract end and refund, admin permissions, fine and standings deduction');
await call(govBranch+'/remove',{},buyer);
await call(govBranch+'/tactic',{tactic:'attack'},managerToken,403);
assert.equal((await call('/governance',undefined,managerToken)).jobs.length,0);
console.log('Governance HTTP smoke: real worker profile, scoped invitation, forbidden access, tactics, transfer approval, election, inspection, revocation');

const packOwner=await register('packowner');await call('/sports/football/found',{name:'Packs '+suffix},packOwner,201);
let bought;
for(const [rarity,min,max] of [['standard',55,69],['epic',75,84],['mythic',85,94],['legendary',95,99]]){
 const key={requestId:randomUUID(),sport:'football'};
 const [p1,p2]=await Promise.all([call('/card-market/packs/'+rarity,key,packOwner),call('/card-market/packs/'+rarity,key,packOwner)]);
 assert.equal(p1.card.id,p2.card.id);assert.equal(p1.card.card_rarity,rarity);assert.ok(p1.card.rating>=min&&p1.card.rating<=max);if(rarity==='standard')bought=p1.card;
}
assert.equal((await call('/sports/football',undefined,packOwner)).athletes.length,24);
assert.equal((await call('/me',undefined,packOwner)).ledger.filter(x=>x.kind==='card_pack').length,4);
await call('/card-market/packs/standard',{requestId:randomUUID(),sport:'basketball'},packOwner,404);
assert.ok((await call('/card-market',undefined,packOwner)).cards.some(x=>x.id===bought.id));
const trainBase='/training-centre/football';
let training=await call(trainBase,undefined,packOwner);assert.equal(training.durationMinutes,240);
const target=training.athletes.find(x=>x.id===bought.id),focus='passing';
let job=await call(trainBase+'/start',{athleteId:target.id,focus},packOwner);
assert.equal(Math.round((Date.parse(job.completes_at)-Date.parse(job.started_at))/60000),240);
await call(trainBase+'/start',{athleteId:target.id,focus},packOwner,409);
await call('/sports/football/train',{athleteId:target.id},packOwner,409);
await call('/training-centre/jobs/'+job.id+'/action',{action:'claim'},packOwner,409);
await call('/training-centre/jobs/'+job.id+'/action',{action:'instant'},buyer,404);
if(process.env.TEST_DATABASE_URL&&process.env.DATABASE_URL===process.env.TEST_DATABASE_URL){
 const {default:pg}=await import('pg');const db=new pg.Pool({connectionString:process.env.TEST_DATABASE_URL});
 try{
 const own=await call('/me',undefined,packOwner);await db.query('UPDATE dynasty.company_finances SET gold=500 WHERE company_id=$1',[own.company.id]);
 const vipKey={requestId:randomUUID()};const [vip1,vip2]=await Promise.all([call('/card-market/vip',vipKey,packOwner),call('/card-market/vip',vipKey,packOwner)]);assert.equal(vip1.expiresAt,vip2.expiresAt);
 assert.equal((await call(trainBase,undefined,packOwner)).durationMinutes,180);
 await call('/card-market/daily',{},packOwner);await call('/card-market/daily',{},packOwner,409);
 const speedKey={requestId:randomUUID()};await call('/card-market/goods/speed30',speedKey,packOwner);await call('/card-market/goods/speed30',speedKey,packOwner);
 assert.equal((await call('/card-market',undefined,packOwner)).inventory.find(x=>x.sku==='speed30').quantity,1);
 const sped=await call('/training-centre/jobs/'+job.id+'/action',{action:'speed30'},packOwner);
 assert.equal(Date.parse(job.completes_at)-Date.parse(sped.completes_at),30*60000);
 const action='/training-centre/jobs/'+job.id+'/action';await call(action,{action:'gold-instant'},packOwner);await call(action,{action:'claim'},packOwner);
 const updated=(await call(trainBase,undefined,packOwner)).athletes.find(x=>x.id===target.id);assert.ok(updated.rating>target.rating);assert.ok(updated.attributes.passing>=target.attributes.passing);
 const vipTarget=(await call(trainBase,undefined,packOwner)).athletes.find(x=>x.id!==target.id&&x.rating<x.potential);
 const vjob=await call(trainBase+'/start',{athleteId:vipTarget.id,focus},packOwner);
 assert.equal(Math.round((Date.parse(vjob.completes_at)-Date.parse(vjob.started_at))/60000),180);
 assert.equal(Number((await call('/card-market',undefined,packOwner)).gold),320);
 }finally{await db.end()}
}
console.log('Market HTTP smoke: all four guaranteed card packs, concurrent idempotency, roster entries, timed training, VIP, speed-up inventory and completion');

if(process.env.TEST_DATABASE_URL&&process.env.DATABASE_URL===process.env.TEST_DATABASE_URL){
 const {default:pg}=await import('pg');const db=new pg.Pool({connectionString:process.env.TEST_DATABASE_URL});
 try{
  const [home,away,outsider]=[await register('livehome'),await register('liveaway'),await register('liveguest')];
  await call('/sports/football/found',{name:'Canli Ev '+suffix},home,201);await call('/sports/football/found',{name:'Canli Dep '+suffix},away,201);
  const awayClub=(await call('/sports/football',undefined,away)).club.id;
  const invite=await call('/friendlies/football/invite',{opponentId:awayClub,delay:5},home);
  await call('/friendly/'+invite.id+'/respond',{action:'accept'},away);
  await db.query("UPDATE dynasty.friendly_matches SET scheduled_at=clock_timestamp()-interval '1 second' WHERE id=$1",[invite.id]);
  let live;for(let i=0;i<40;i++){live=await call('/live-matches/friendly/'+invite.id,undefined,away);if(live.status==='live')break;await new Promise(r=>setTimeout(r,1000))}
  assert.equal(live.status,'live');assert.equal(live.my_side,1);assert.equal(live.live_seconds,270);assert.equal(live.can_order,true);
  assert.equal((await call('/live-matches/friendly/'+invite.id,undefined,home)).my_side,0);
  await call('/live-matches/friendly/'+invite.id,undefined,outsider,404);
  // Jump to minute 30 and make a change: everything up to then must stay as it was.
  await db.query("UPDATE dynasty.friendly_matches SET started_at=clock_timestamp()-interval '90 seconds' WHERE id=$1",[invite.id]);
  const seen=(await call('/live-matches/friendly/'+invite.id,undefined,away)).events;
  const {rows:[row]}=await db.query('SELECT sim,events FROM dynasty.friendly_matches WHERE id=$1',[invite.id]);
  // Select legal participants in the isolated test fixture, not an already-dismissed starter or used reserve.
  const beforeOrder=row.events.filter(e=>(e.elapsedSeconds??0)<=2100);
  const dismissed=new Set(beforeOrder.flatMap(e=>e.dismissed??[]));
  const usedBench=new Set(beforeOrder.filter(e=>e.incident?.side===1&&e.incident.kind==='substitution').map(e=>e.incident.replacement?.id));
  const slot=[9,10,8,7,6,5,4,3,2,1].find(i=>!dismissed.has(11+i)&&!row.sim.squads[1].starters[i].unavailable);
  const benchId=row.sim.squads[1].bench.find(a=>!usedBench.has(a.id)&&!a.unavailable)?.id;
  assert.ok(slot!==undefined&&benchId,'fixture contains an eligible starter and reserve');
  await call('/live-matches/friendly/'+invite.id+'/orders',{subs:[{slot:9,athleteId:'not-on-bench'}]},away,400);
  await call('/live-matches/friendly/'+invite.id+'/orders',{tactic:'attack'},outsider,404);
  const done=await call('/live-matches/friendly/'+invite.id+'/orders',{tactic:'attack',subs:[{slot,athleteId:benchId}]},away);
  assert.equal(done.applied,1);assert.ok(done.minute>=31&&done.minute<=35,JSON.stringify(done));
  await call('/live-matches/friendly/'+invite.id+'/orders',{subs:[{slot:8,athleteId:benchId}]},away,400);
  const after=(await call('/live-matches/friendly/'+invite.id,undefined,away)).events;
  assert.deepEqual(after.slice(0,seen.length).map(e=>JSON.stringify(e)),seen.map(e=>JSON.stringify(e)),'revealed events unchanged');
  // Finish the match: the change is part of the final record.
  await db.query("UPDATE dynasty.friendly_matches SET started_at=clock_timestamp()-interval '280 seconds' WHERE id=$1",[invite.id]);
  let fin;for(let i=0;i<40;i++){fin=await call('/live-matches/friendly/'+invite.id,undefined,home);if(fin.status==='finished')break;await new Promise(r=>setTimeout(r,1000))}
  assert.equal(fin.status,'finished');assert.equal(fin.can_order,false);
  // Post-match analysis from each side; outsiders cannot read it.
  const ah=await call('/live-matches/friendly/'+invite.id+'/analysis',undefined,home),aa=await call('/live-matches/friendly/'+invite.id+'/analysis',undefined,away);
  assert.equal(ah.available,true);assert.equal(ah.partial,false);assert.equal(ah.my_side,0);assert.equal(aa.my_side,1);
  assert.deepEqual(ah.score,[fin.home_score,fin.away_score]);assert.equal(ah.stats.possession[0]+ah.stats.possession[1],100);
  assert.ok(ah.players.length>=22&&ah.verdict.reasons.length>=2&&ah.heat.team[0].length===40);
  if(fin.home_score!==fin.away_score)assert.notEqual(ah.verdict.result,aa.verdict.result,'each side gets its own verdict');
  await call('/live-matches/friendly/'+invite.id+'/analysis',undefined,outsider,404);
  console.log('Match analysis HTTP smoke: both sides, verdict per side, ratings, heat map, privacy');
  assert.ok(fin.events.some(e=>e.incident?.manager&&e.incident.replacement?.id===benchId));
  assert.ok(fin.events.some(e=>e.order?.tactic==='attack'));
  console.log('Live match HTTP smoke: live window, manager substitution and tactic, unchanged history, access control');
 }finally{await db.end()}
}

if(process.env.TEST_DATABASE_URL&&process.env.DATABASE_URL===process.env.TEST_DATABASE_URL){
 const {default:pg}=await import('pg');const db=new pg.Pool({connectionString:process.env.TEST_DATABASE_URL});
 try{
  const boss=await register('talkboss');await call('/sports/football/found',{name:'Pazarlik '+suffix},boss,201);
  const me=(await call('/me',undefined,boss)).company.id,myClub=(await call('/sports/football',undefined,boss)).club.id;
  await db.query('UPDATE dynasty.company_finances SET cash=cash+50000000000 WHERE company_id=$1',[me]);
  // Isolated tests have no bot league: add one AI club with a full squad.
  await db.query(`WITH u AS (INSERT INTO dynasty.users(email,password_hash,suspended) VALUES('talk-ai-'||$1||'@example.invalid','disabled',true) RETURNING id),
   co AS (INSERT INTO dynasty.companies(owner_id,name,logo) SELECT id,'Talk AI '||$1,'shield' FROM u RETURNING id),
   f AS (INSERT INTO dynasty.company_finances(company_id,cash,income_per_min,expense_per_min) SELECT id,1000000000000,0,0 FROM co),
   b AS (INSERT INTO dynasty.company_branches(company_id,sport) SELECT id,'football' FROM co RETURNING company_id),
   cl AS (INSERT INTO dynasty.clubs(company_id,sport,name,division,ai_strength,tactic) SELECT company_id,'football','Talk AI '||$1||' [AI]',5,60,'balanced' FROM b RETURNING id),
   a AS (INSERT INTO dynasty.athletes(club_id,name,age,position,rating,potential,attributes,value) SELECT cl.id,'Bot Oyuncu '||g,24,(ARRAY['GK','CB','CB','LB','RB','DM','CM','AM','LW','RW','ST','ST'])[g],54+g,70+g,'{}',(54+g)*100000 FROM cl,generate_series(1,12) g RETURNING id,club_id,rating)
   INSERT INTO dynasty.athlete_contracts(athlete_id,club_id,wage_per_min) SELECT id,club_id,ceil(rating/5.0)*5 FROM a`,[suffix]);
  const aiPlayers=async()=>(await db.query(`SELECT a.id,a.value::text AS value FROM dynasty.athletes a JOIN dynasty.clubs cl ON cl.id=a.club_id JOIN dynasty.athlete_contracts ac ON ac.athlete_id=a.id AND ac.ended_at IS NULL AND ac.expires_at>now()
   WHERE cl.ai_strength IS NOT NULL AND cl.sport='football' AND (SELECT count(*) FROM dynasty.athletes x WHERE x.club_id=cl.id)>=11 ORDER BY a.rating,a.id LIMIT 3`)).rows;
  let pool=[];for(let i=0;i<40&&pool.length<2;i++){pool=await aiPlayers();if(pool.length<2)await new Promise(r=>setTimeout(r,1000))}
  assert.ok(pool.length>=2,'AI squads exist');
  const [target,other]=pool,pctOf=(v,p)=>String(BigInt(v)*BigInt(p)/100n);
  // 1) Fee: the AI club counters, we accept its ask, then agree personal terms
  const first=await call('/transfer-talks',{athleteId:target.id,fee:pctOf(target.value,80)},boss);
  assert.equal(first.status,'open');assert.ok(BigInt(first.counter)>BigInt(pctOf(target.value,80)));
  await call('/transfer-talks',{athleteId:target.id,fee:pctOf(target.value,90)},boss,409);
  const agreed=await call('/transfer-talks/'+first.id+'/club',{action:'accept'},boss);assert.equal(agreed.stage,'player');
  const talk=(await call('/transfer-talks',undefined,boss)).talks.find(t=>t.id===first.id);
  assert.equal(talk.my_turn,true);const need=talk.needs.find(n=>n.days===90);
  const low=await call('/transfer-talks/'+first.id+'/terms',{wage:String(BigInt(need.wage)/2n),days:90,agentFee:'0'},boss);assert.equal(low.status,'open');
  const again=(await call('/transfer-talks',undefined,boss)).talks.find(t=>t.id===first.id).needs.find(n=>n.days===120);
  assert.equal((await call('/transfer-talks/'+first.id+'/terms',{wage:again.wage,days:120,agentFee:again.agent},boss)).status,'completed');
  const {rows:[moved]}=await db.query("SELECT a.club_id,ac.expires_at>now()+interval '119 days' AS long FROM dynasty.athletes a JOIN dynasty.athlete_contracts ac ON ac.athlete_id=a.id AND ac.ended_at IS NULL WHERE a.id=$1",[target.id]);
  assert.equal(moved.club_id,myClub);assert.equal(moved.long,true);
  assert.equal((await db.query('SELECT count(*)::int AS n FROM dynasty.transfers WHERE talk_id=$1',[first.id])).rows[0].n,1);
  // 2) An insulting bid ends talks and the club refuses to talk for a while
  const insult=await call('/transfer-talks',{athleteId:other.id,fee:pctOf(other.value,31)},boss);assert.equal(insult.status,'rejected');
  await call('/transfer-talks',{athleteId:other.id,fee:pctOf(other.value,150)},boss,409);
  // 3) An AI club bids for our best player; we ask for more and it pays
  const {rows:[aiClub]}=await db.query("SELECT id FROM dynasty.clubs WHERE ai_strength IS NOT NULL AND sport='football' ORDER BY id LIMIT 1");
  const {rows:[star]}=await db.query('SELECT id,value::text AS value FROM dynasty.athletes WHERE club_id=$1 ORDER BY rating DESC,id LIMIT 1',[myClub]);
  const {rows:[bid]}=await db.query("INSERT INTO dynasty.transfer_talks(athlete_id,buyer_club_id,seller_club_id,fee,turn,incoming) VALUES($1,$2,$3,$4,'seller',true) RETURNING id",[star.id,aiClub.id,myClub,star.value]);
  const before=BigInt((await call('/me',undefined,boss)).finances.cash);
  const incoming=(await call('/transfer-talks',undefined,boss)).talks.find(t=>t.id===bid.id);assert.equal(incoming.is_buyer,false);assert.equal(incoming.my_turn,true);
  await call('/transfer-talks/'+bid.id+'/club',{action:'offer',fee:pctOf(star.value,120)},boss,400);
  assert.equal((await call('/transfer-talks/'+bid.id+'/club',{action:'counter',fee:pctOf(star.value,120)},boss)).status,'completed');
  assert.equal((await db.query('SELECT club_id FROM dynasty.athletes WHERE id=$1',[star.id])).rows[0].club_id,aiClub.id);
  const after=BigInt((await call('/me',undefined,boss)).finances.cash);
  assert.ok(after-before>=BigInt(pctOf(star.value,110)),'sale money arrived (fee minus 5%)');
  console.log('Transfer talks HTTP smoke: AI counter-offer, personal terms, insult cooldown, AI bid with counter, money and contracts');
 }finally{await db.end()}
}

const academy=await call('/academy/football',undefined,buyer);assert.ok(academy.prospects.length>=3&&academy.prospects.length<=5);
assert.ok(academy.prospects.every(a=>a.age>=15&&a.age<=17&&typeof a.potential.min==='number'));
const again=await call('/academy/football',undefined,buyer);assert.deepEqual(again.prospects.map(a=>a.id),academy.prospects.map(a=>a.id));
const youth=academy.prospects[0],path='/academy/football/'+youth.id+'/action';
await call(path,{action:'promote'},seller,404);
const promoted=await call(path,{action:'promote'},buyer);assert.equal(promoted.status,'promoted');
assert.ok((await call('/sports/football',undefined,buyer)).athletes.some(a=>a.id===promoted.athleteId));
await call(path,{action:'promote'},buyer,409);
await call('/academy/football/'+academy.prospects[1].id+'/action',{action:'release'},buyer);
const listed=await call('/academy/football/'+academy.prospects[2].id+'/action',{action:'list'},buyer);assert.ok(listed.listingId);
assert.equal((await call('/academy/football',undefined,buyer)).prospects.length,academy.prospects.length-3);
console.log('Youth academy: season intake, idempotency, scoped promotion, release and existing transfer listing');

const privateLeague=await call('/friend-leagues',{name:'Dostluk '+suffix,capacity:5},seller);
assert.equal(privateLeague.teams.length,1);assert.equal(privateLeague.owner,true);
await call('/friend-leagues/'+privateLeague.id,undefined,buyer,404);
const privateJoin=await call('/friend-leagues/join',{code:privateLeague.inviteCode},buyer);assert.equal(privateJoin.teams.length,2);
await call('/friend-leagues/'+privateLeague.id+'/start',{},buyer,403);
await call('/friend-leagues/'+privateLeague.id+'/remove',{teamId:privateJoin.teams.find(t=>t.club_id===friendlyOpponent).id},seller);
await call('/friend-leagues/'+privateLeague.id,undefined,buyer,404);
await call('/friend-leagues/join',{code:privateLeague.inviteCode},buyer);
const privateStart=await call('/friend-leagues/'+privateLeague.id+'/start',{},seller);assert.equal(privateStart.teams.length,5);assert.equal(privateStart.fixtures.length,10);assert.equal(privateStart.teams.filter(t=>t.ai_strength!==null).length,3);
assert.equal((await call('/friend-leagues/'+privateLeague.id+'/start',{},seller)).fixtures.length,10);
assert.ok(privateStart.standings.every(t=>t.points===0));
console.log('Friend league smoke: invite, ownership, removal, odd capacity, AI fill, fixtures and idempotent start');


{
 const owners=[];for(const n of ['boarda','boardb','boardc','boardd']){const t=await register(n);await call('/sports/football/found',{name:'Yonetim '+n+' '+suffix},t,201);await call('/leagues/football/join',{},t);owners.push(t)}
 const boss=owners[0];
 const first=await call('/board/football',undefined,boss);
 assert.equal(first.goal.status,'proposed');assert.ok(first.options.length>=2);assert.ok(first.options.some(o=>o.board));
 assert.ok(first.satisfaction>=0&&first.satisfaction<=100);assert.equal(typeof first.mood,'string');
 const pick=first.options.at(-1),cash=BigInt((await call('/me',undefined,boss)).finances.cash);
 const agreed=await call('/board/football/goal',{target:pick.target},boss);assert.equal(agreed.grant,pick.grant);
 assert.ok(BigInt((await call('/me',undefined,boss)).finances.cash)>=cash+BigInt(pick.grant)-100000n,'grant paid');
 await call('/board/football/goal',{target:pick.target},boss,409);
 const after=await call('/board/football',undefined,boss);assert.equal(after.goal.status,'agreed');assert.equal(after.goal.target,pick.target);assert.equal(after.options,null);
 console.log('Board HTTP smoke: board expectation, negotiated goal, grant, locked goal');
}


{
 const fan=await register('rozet');await call('/sports/football/found',{name:'Rozet '+suffix},fan,201);
 const goldOf=async()=>Number((await call('/me',undefined,fan)).finances.gold);
 const g0=await goldOf();
 const ach=await call('/achievements',undefined,fan);
 assert.ok(ach.total>=20);const first=ach.achievements.find(a=>a.code==='first_club');assert.ok(first.unlocked_at);
 const g1=await goldOf();assert.ok(g1>=first.gold,'gold paid on unlock (the worker may have unlocked it first)');
 assert.equal((await call('/achievements',undefined,fan)).fresh.length,0,'unlocked only once');assert.equal(await goldOf(),g1);
 const daily=await call('/daily-reward',undefined,fan);assert.equal(daily.claimed,false);assert.equal(daily.day,1);assert.equal(daily.rewards.length,7);
 const got=await call('/daily-reward/claim',{},fan);assert.equal(got.streak,1);assert.equal(got.gold,5);
 await call('/daily-reward/claim',{},fan,409);
 assert.equal((await call('/daily-reward',undefined,fan)).claimed,true);
 await call('/community/posts',{body:'Rozet avcısı '+suffix},fan,201);
 const mine=(await call('/community/feed?mode=latest&q='+encodeURIComponent('Rozet avcısı '+suffix),undefined,fan)).posts[0];
 const prof=await call('/community/profiles/'+mine.author_id,undefined,fan);
 assert.ok(prof.badges.count>=1);assert.ok(prof.badges.top.some(b=>b.code==='first_club'));assert.ok(prof.clubs.length>=1);
 console.log('Achievements HTTP smoke: unlock once with gold, daily reward streak and single claim per day');
}

{
 const {token:fresh}=await call('/auth/register',{email:'guide'+suffix+'@example.test',password:creds.password},undefined,201);
 assert.equal((await call('/onboarding',undefined,fresh)).visible,false,'no guide before the company exists');
 await call('/company',{username:'guide_'+suffix,ceoName:'Test CEO',companyName:'Rehber '+suffix,country:'TR',avatar:'executive',logo:'crown'},fresh,201);
 let g=await call('/onboarding',undefined,fresh);assert.equal(g.visible,true);assert.equal(g.current,0);assert.equal(g.total,6);
 await call('/sports/football/found',{name:'Rehber FC '+suffix},fresh,201);
 g=await call('/onboarding',undefined,fresh);assert.equal(g.steps[0].done,true);assert.equal(g.current,1);
 assert.equal((await call('/onboarding/skip',{},fresh)).visible,false);
 assert.equal((await call('/onboarding/restart',{},fresh)).visible,true);
 const career=await call('/career/football',undefined,fresh);
 await call('/career/football/lineup',{formation:'4-3-3',players:career.formations['4-3-3'].map((_,slot)=>({slot,athleteId:career.athletes[slot].id,instruction:'balanced'}))},fresh);
 await call('/card-market/packs/standard',{requestId:randomUUID(),sport:'football'},fresh);
 await call('/sports/football/practice',{},fresh);
 await call('/sports/football/train',{athleteId:career.athletes[0].id},fresh);
 await call('/daily-reward/claim',{},fresh);
 const goldBefore=Number((await call('/me',undefined,fresh)).finances.gold);
 g=await call('/onboarding',undefined,fresh);
 assert.equal(g.done,6);assert.equal(g.completed,true);assert.equal(g.visible,false);
 const goldAfter=Number((await call('/me',undefined,fresh)).finances.gold);
 assert.ok(g.rewarded?goldAfter>=goldBefore+50:goldAfter>=goldBefore,'guide reward paid');
 assert.equal((await call('/onboarding',undefined,fresh)).rewarded,false);
 console.log('Onboarding HTTP smoke: steps from game data, skip and restart, completion reward once');
}

{
 const owner=await register('arma');await call('/sports/football/found',{name:'Arma Spor '+suffix},owner,201);
 const crest={shape:'round',icon:'bolt',primary:'#1e5aa8',secondary:'#f2c230',accent:'#d4af37',initials:'as',pattern:'band'};
 const kit={home:{pattern:'hoops',primary:'#1e5aa8',secondary:'#f2c230',shorts:'#0b2a5b'},away:{pattern:'plain',primary:'#f4f4f2',secondary:'#1e5aa8',shorts:'#f4f4f2'}};
 await call('/sports/football/identity',{crest:{...crest,primary:'blue'}},owner,400);
 const saved=await call('/sports/football/identity',{crest,kit},owner);assert.equal(saved.crest.initials,'AS');assert.equal(saved.kit.home.pattern,'hoops');
 const mine=await call('/sports/football',undefined,owner);assert.equal(mine.club.crest.icon,'bolt');
 const pub=await call('/clubs/'+mine.club.id+'/public',undefined,owner);assert.equal(pub.club.kit.away.primary,'#f4f4f2');
 assert.equal((await call('/me',undefined,owner)).branches.find(b=>b.sport==='football').crest.shape,'round');
 console.log('Club identity HTTP smoke: validated crest and kits, saved and shown on club, public profile and header data');
}

if(process.env.TEST_DATABASE_URL&&process.env.DATABASE_URL===process.env.TEST_DATABASE_URL){
 const {default:pg}=await import('pg');const db=new pg.Pool({connectionString:process.env.TEST_DATABASE_URL});
 try{
  const shopper=await register('vitrin');await call('/sports/football/found',{name:'Vitrin '+suffix},shopper,201);
  const cid=(await call('/me',undefined,shopper)).company.id;
  await call('/achievements',undefined,shopper);
  await db.query('UPDATE dynasty.company_finances SET gold=200 WHERE company_id=$1',[cid]);
  const shop=await call('/cosmetics',undefined,shopper);assert.equal(shop.gold,200);assert.ok(shop.titles.some(t=>t.code==='first_club'));
  const bought=await call('/cosmetics/frame_silver/buy',{},shopper);assert.equal(bought.gold,170);assert.equal(bought.equipped,'frame_silver');
  await call('/cosmetics/frame_silver/buy',{},shopper,409);
  await call('/cosmetics/frame_champion/buy',{},shopper,409);
  await call('/cosmetics/equip',{slot:'name_color',value:'name_gold'},shopper,400);
  await call('/cosmetics/name_gold/buy',{},shopper);
  await call('/cosmetics/equip',{slot:'title',value:'champion'},shopper,400);
  const eq=(await call('/cosmetics/equip',{slot:'title',value:'first_club'},shopper)).equipped;assert.equal(eq.frame,'frame_silver');assert.equal(eq.name_color,'name_gold');assert.ok(eq.title_label.includes('İlk adım'));
  await call('/community/posts',{body:'Yeni çerçeve '+suffix},shopper,201);
  const post=(await call('/community/feed?mode=latest&q='+encodeURIComponent('Yeni çerçeve '+suffix),undefined,shopper)).posts[0];
  assert.equal(post.cosmetics.frame,'frame_silver');
  assert.equal((await call('/community/profiles/'+post.author_id,undefined,shopper)).cosmetics.name_color,'name_gold');
  assert.equal((await call('/cosmetics/equip',{slot:'frame',value:null},shopper)).equipped.frame,null);
  console.log('Cosmetics HTTP smoke: buy with gold once, locked items, equip and unequip, titles, shown on posts and profiles');
 }finally{await db.end()}
}

{
 const host=packOwner;
 await call('/community/posts',{body:'Müze açılışı '+suffix},host,201);
 const post=(await call('/community/feed?mode=latest&q='+encodeURIComponent('Müze açılışı '+suffix),undefined,host)).posts[0];
 const m=await call('/community/profiles/'+post.author_id+'/museum',undefined,host);
 assert.ok(Array.isArray(m.league)&&Array.isArray(m.cups));assert.equal(m.records.length,6);assert.ok(m.badges.total>=20);
 await call('/community/profiles/'+randomUUID()+'/museum',undefined,host,404);
 console.log('Trophy museum HTTP smoke: honours, cups, records and badges for a visible profile; unknown profiles are 404');
}


if(process.env.TEST_DATABASE_URL&&process.env.DATABASE_URL===process.env.TEST_DATABASE_URL){
 const {default:pg}=await import('pg');const db=new pg.Pool({connectionString:process.env.TEST_DATABASE_URL});
 try{
  const adminToken=second.token;
  const studio=await call('/operations/admin/character-studio',undefined,adminToken);
  assert.ok(studio.rules.football.positions.includes('ST'));
  const draft={requestId:randomUUID(),sport:'football',clubId:null,name:'Studio '+suffix,age:21,position:'ST',rating:72,potential:85,attributes:Object.fromEntries(studio.rules.football.stats.map(k=>[k,72])),reason:'Character studio integration test'};
  await call('/operations/admin/character-studio',draft,managerToken,403);
  await call('/operations/admin/character-studio',{...draft,potential:20},adminToken,400);
  const created=await call('/operations/admin/character-studio',draft,adminToken,201);
  assert.equal(created.athlete.id,draft.requestId);assert.equal(created.destination,'free_agents');
  await call('/operations/admin/character-studio',draft,adminToken,409);
  const {rows:[row]}=await db.query('SELECT a.free_agent_sport,a.club_id,j.status FROM dynasty.athletes a JOIN dynasty.portrait_jobs j ON j.athlete_id=a.id WHERE a.id=$1',[draft.requestId]);
  assert.equal(row.free_agent_sport,'football');assert.equal(row.club_id,null);assert.equal(row.status,'pending');
  const {rows:[auditRow]}=await db.query("SELECT count(*)::int AS n FROM dynasty.admin_audit WHERE action='character_create' AND target=$1",[draft.requestId]);assert.equal(auditRow.n,1);
  await call('/operations/admin/character-studio/'+draft.requestId+'/portrait-retry',{reason:'Pending must not restart'},adminToken,409);
  await db.query("UPDATE dynasty.portrait_jobs SET status='failed',attempts=3 WHERE athlete_id=$1",[draft.requestId]);
  await call('/operations/admin/character-studio/'+draft.requestId+'/portrait-retry',{reason:'Retry failed job'},adminToken);
  const {rows:[job]}=await db.query('SELECT status,attempts FROM dynasty.portrait_jobs WHERE athlete_id=$1',[draft.requestId]);assert.equal(job.status,'pending');assert.equal(job.attempts,0);
  console.log('Character Studio HTTP smoke: admin-only, valid game athlete, no duplicate, audit and portrait queue');
 }finally{await db.end()}
}

// ---------- Live operations centre ----------
if(process.env.TEST_DATABASE_URL&&process.env.DATABASE_URL===process.env.TEST_DATABASE_URL){
 const {default:pg}=await import('pg');const db=new pg.Pool({connectionString:process.env.TEST_DATABASE_URL});
 try{
  const tag=randomUUID().slice(0,6);
  const reg=async n=>{const t=await register(n+tag);const {rows:[u]}=await db.query('SELECT user_id FROM dynasty.user_profiles WHERE username=$1',[n+tag+'_'+suffix]);return {t,id:u.user_id,username:n+tag+'_'+suffix}};
  const founder=await reg('fo'),player=await reg('pl'),mod=await reg('mo'),viewer=await reg('vi');
  await db.query("INSERT INTO dynasty.admin_roles(user_id,role) VALUES($1,'founder')",[founder.id]);
  // Normal players never reach the panel.
  await call('/operations/admin/me',undefined,player.t,403);await call('/operations/admin/dashboard',undefined,player.t,403);
  assert.equal((await call('/operations/admin/access',undefined,player.t)).allowed,false);
  const me=await call('/operations/admin/me',undefined,founder.t);assert.equal(me.role,'founder');assert.ok(me.permissions.includes('team.manage'));
  await call('/operations/admin/updates',undefined,player.t,403);
  const ota=await call('/operations/admin/updates',undefined,founder.t);assert.equal(ota.configured,false);assert.deepEqual(ota.candidates,[]);
  const invalid={operation:'preview',runtimeVersion:'dynasty-'+'a'.repeat(40),candidateId:randomUUID(),reason:'Test candidate',confirm:false};
  await call('/operations/admin/updates',invalid,founder.t,400);
  await call('/operations/admin/updates',{...invalid,confirm:true},player.t,403);
  await call('/operations/admin/updates',{...invalid,confirm:true},founder.t,503);
  const proto={'expo-protocol-version':'1','expo-platform':'android','expo-runtime-version':'dynasty-'+'a'.repeat(40),Accept:'multipart/mixed'};
  const updateRoot=host.replace('/api/v1','')+'/ota/';
  const noUpdate=await fetch(updateRoot+'preview',{headers:proto});assert.equal(noUpdate.status,204);assert.equal(noUpdate.headers.get('expo-protocol-version'),'1');
  assert.equal((await fetch(updateRoot+'production',{headers:{...proto,'expo-platform':'ios'}})).status,404);
  assert.equal((await fetch(updateRoot+'unknown',{headers:proto})).status,404);
  assert.equal((await fetch(updateRoot+'preview',{headers:{...proto,'expo-protocol-version':'0'}})).status,406);

  const dash=await call('/operations/admin/dashboard',undefined,founder.t);
  for(const k of ['users_total','online','dau','wau','mau','clubs_active','athletes','matches_live','transfers','cash_total','gold_total','reports_pending','portrait_queue'])assert.ok(k in dash.metrics,k);
  assert.ok(dash.metrics.dau>=1,'activity is tracked on authenticated requests');assert.equal(dash.daily.length,30);
  await call('/operations/admin/dashboard?from=2020-01-01&to=2026-01-01',undefined,founder.t,400);
  const csv=await fetch(host+'/operations/admin/dashboard.csv',{headers:{Authorization:'Bearer '+founder.t}});assert.equal(csv.status,200);assert.match(csv.headers.get('content-type'),/text\/csv/);assert.match(await csv.text(),/users_total/);
  const found=await call('/operations/admin/search?q='+encodeURIComponent(player.username),undefined,founder.t);assert.ok(found.users.some(u=>u.id===player.id));
  assert.ok((await call('/operations/admin/users?q='+encodeURIComponent(player.username),undefined,founder.t)).users.some(u=>u.id===player.id));
  const detail=await call('/operations/admin/users/'+player.id,undefined,founder.t);assert.equal(detail.user.username,player.username);assert.ok(Array.isArray(detail.ledger));
  // Rewards: limited, once per request id, logged and visible to the player.
  const gift={requestId:randomUUID(),gold:120,cash:'500000',reason:'Turnuva telafisi testi'};
  const before=await call('/me',undefined,player.t);
  const paid=await call('/operations/admin/users/'+player.id+'/reward',gift,founder.t);assert.equal(BigInt(paid.balance.gold),BigInt(before.finances.gold)+120n);
  await call('/operations/admin/users/'+player.id+'/reward',gift,founder.t,409);
  await call('/operations/admin/users/'+player.id+'/reward',{...gift,requestId:randomUUID(),gold:5001},founder.t,400);
  await call('/operations/admin/users/'+founder.id+'/reward',{...gift,requestId:randomUUID()},founder.t,403);
  assert.equal((await db.query("SELECT count(*)::int AS n FROM dynasty.notifications WHERE user_id=$1 AND kind='reward' AND body LIKE '%120 altın%'",[player.id])).rows[0].n,1);
  // Team: founder grants roles; a moderator can suspend but not pay out or touch admins.
  await call('/operations/admin/team',{username:mod.username,role:'moderator',reason:'Moderatör ekleme testi'},founder.t);
  await call('/operations/admin/team',{username:viewer.username,role:'read_only',reason:'Salt okunur ekleme testi'},founder.t);
  await call('/operations/admin/team',{username:founder.username,role:'analyst',reason:'Kendi yetkisini değiştirme'},founder.t,403);
  const modT=(await call('/auth/login',{email:'mo'+tag+suffix+'@example.test',password:creds.password})).token;// role change closed the old session
  await call('/operations/admin/me',undefined,mod.t,401);
  assert.equal((await call('/operations/admin/me',undefined,modT)).role,'moderator');
  await call('/operations/admin/users/'+player.id+'/reward',{...gift,requestId:randomUUID()},modT,403);
  await call('/operations/admin/team',{username:player.username,role:'founder',reason:'Yetkisiz yetki verme'},modT,403);
  await call('/operations/admin/users/'+founder.id+'/suspend',{days:1,reason:'Yöneticiyi uzaklaştırma denemesi'},modT,403);
  await call('/operations/admin/users/'+player.id+'/suspend',{days:7,reason:'Hile şüphesiyle geçici uzaklaştırma'},modT);
  await call('/me',undefined,player.t,401);
  const {rows:[s]}=await db.query('SELECT suspended,suspended_until>now()+interval \'6 days\' AS week FROM dynasty.users WHERE id=$1',[player.id]);assert.equal(s.suspended,true);assert.equal(s.week,true);
  await call('/operations/admin/users/'+player.id+'/unsuspend',{reason:'İtiraz kabul edildi'},modT);
  await call('/operations/admin/users/'+player.id+'/flag',{flagged:true,note:'Çoklu hesap şüphesi',reason:'Rapor üzerine işaretlendi'},modT);
  assert.ok((await call('/operations/admin/users?status=flagged',undefined,founder.t)).users.some(u=>u.id===player.id));
  await call('/operations/admin/users/'+player.id+'/notify',{body:'Hesabın incelendi '+tag,reason:'İnceleme sonucu bildirimi'},modT,201);
  await call('/operations/admin/users/'+player.id+'/notify',{body:'Hesabın incelendi '+tag,reason:'İnceleme sonucu bildirimi'},modT,409);
  // Timed suspensions lift themselves.
  await db.query("UPDATE dynasty.users SET suspended=true,suspended_until=now()-interval '1 minute' WHERE id=$1",[player.id]);
  for(let i=0;i<40;i++){const {rows:[l]}=await db.query('SELECT suspended FROM dynasty.users WHERE id=$1',[player.id]);if(!l.suspended)break;assert.ok(i<39,'worker lifts expired suspension');await new Promise(r=>setTimeout(r,1000))}
  // Athletes: read-only cannot write; bulk generate, edit, archive with audit.
  const viewT=(await call('/auth/login',{email:'vi'+tag+suffix+'@example.test',password:creds.password})).token;
  const bulk={requestId:randomUUID(),reason:'Toplu üretim testi',mode:'generate',generate:{sport:'basketball',count:3,minRating:50,maxRating:60,minAge:18,maxAge:24}};
  await call('/operations/admin/athletes/bulk',bulk,viewT,403);
  const made=await call('/operations/admin/athletes/bulk',bulk,founder.t,201);assert.equal(made.created,3);
  await call('/operations/admin/athletes/bulk',bulk,founder.t,409);
  const imported=await call('/operations/admin/athletes/bulk',{requestId:randomUUID(),reason:'CSV içe aktarma testi',mode:'import',rows:[{sport:'boxing',name:'Import '+tag,age:24,position:'BOXER',rating:66,potential:70,attributes:{power:70,speed:60,technique:66,stamina:64,defense:62,reflex:65,experience:58}}]},founder.t,201);
  await call('/operations/admin/athletes/bulk',{requestId:randomUUID(),reason:'Hatalı CSV testi',mode:'import',rows:[{sport:'boxing',name:'Bad '+tag,age:24,position:'ST',rating:66,potential:70,attributes:{power:70}}]},founder.t,400);
  const one=(await call('/operations/admin/athletes/'+made.ids[0],undefined,founder.t)).athlete;assert.equal(one.sport,'basketball');assert.equal(one.club_id,null);
  await call('/operations/admin/athletes/'+one.id,{name:one.name,age:25,position:one.position,rating:80,potential:84,attributes:one.attributes,reason:'Sporcu düzenleme testi'},founder.t);
  const {rows:[ed]}=await db.query('SELECT rating,card_rarity FROM dynasty.athletes WHERE id=$1',[one.id]);assert.equal(ed.rating,80);assert.equal(ed.card_rarity,'epic');
  await call('/operations/admin/athletes/'+imported.ids[0]+'/archive',{reason:'Arşivleme testi'},founder.t);
  await call('/operations/admin/athletes/'+imported.ids[0],{name:'X '+tag,age:24,position:'BOXER',rating:66,potential:70,attributes:{power:70,speed:60,technique:66,stamina:64,defense:62,reflex:65,experience:58},reason:'Arşivli sporcu düzenleme'},founder.t,400);
  // A player's own squad is never moved from the panel.
  const own=(await call('/sports/football',undefined,seller)).athletes[1];
  await call('/operations/admin/athletes/'+own.id+'/move',{clubId:null,reason:'Oyuncu kadrosu taşıma denemesi'},founder.t,409);
  const log=await call('/operations/admin/audit?q='+player.id,undefined,founder.t);
  for(const a of ['user_reward','user_suspend','user_unsuspend','user_flag','user_notify'])assert.ok(log.rows.some(r=>r.action===a),a);
  assert.equal((await call('/operations/admin/roadmap',undefined,viewT)).phases.length,12);
  console.log('Live operations HTTP smoke: roles, dashboard, CSV, search, rewards, suspensions, flags, notifications, athletes and audit');
 }finally{await db.end()}
}

// ---------- Live settings ----------
if(process.env.TEST_DATABASE_URL&&process.env.DATABASE_URL===process.env.TEST_DATABASE_URL){
 const {default:pg}=await import('pg');const db=new pg.Pool({connectionString:process.env.TEST_DATABASE_URL});
 try{
  const tag=randomUUID().slice(0,6),adminT=await register('lc'+tag),playerT=await register('lp'+tag);
  await db.query("INSERT INTO dynasty.admin_roles(user_id,role) SELECT user_id,'founder' FROM dynasty.user_profiles WHERE username=$1",['lc'+tag+'_'+suffix]);
  const base=(await call('/operations/admin/live-config',undefined,adminT)).defaults;
  await call('/operations/admin/live-config/draft',{config:base,note:'test'},playerT,403);
  const pub=await call('/config',undefined,playerT);assert.equal(pub.maintenance.enabled,false);assert.equal(pub.testing,false);
  // Draft → testing: admins see the test version, players still the live one.
  const closed={...base,transfers:{open:false},features:{newBoard:{enabled:true,audience:'admins',percent:100,note:''}}};
  await call('/operations/admin/live-config/draft',{config:closed,note:'Transfer dönemi kapanışı'},adminT);
  await call('/operations/admin/live-config/publish',{reason:'Testsiz yayın denemesi'},adminT,409);
  await call('/operations/admin/live-config/test',{reason:'Yöneticilerle deneme'},adminT);
  assert.equal((await call('/config',undefined,adminT)).transfers.open,false);assert.equal((await call('/config',undefined,adminT)).features.newBoard,true);
  assert.equal((await call('/config',undefined,playerT)).transfers.open,true);assert.equal((await call('/config',undefined,playerT)).features.newBoard,undefined);
  await call('/operations/admin/live-config/publish',{reason:'Transfer dönemi kapandı'},adminT);
  const listing=(await call('/market',undefined,playerT)).listings.find(l=>!l.own);
  if(listing){const r=await fetch(host+'/market/'+listing.id+'/buy',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+playerT},body:'{}'});assert.equal(r.status,403);assert.equal((await r.json()).code,'transfers_closed')}
  await call('/market',undefined,playerT);// reading stays open
  // Emergency maintenance: players get 503, admins and sign-in keep working.
  await call('/operations/admin/live-config/maintenance',{enabled:true,message:'Sunucu bakımı '+tag,reason:'Acil veritabanı bakımı'},adminT);
  const m=await fetch(host+'/me',{headers:{Authorization:'Bearer '+playerT}});assert.equal(m.status,503);const mb=await m.json();assert.equal(mb.code,'maintenance');assert.match(mb.error,new RegExp(tag));
  await call('/me',undefined,adminT);assert.equal((await call('/config',undefined,playerT)).maintenance.enabled,true);
  await call('/operations/admin/live-config/maintenance',{enabled:false,reason:'Bakım bitti'},adminT);
  await call('/me',undefined,playerT);
  // Forced update applies to builds that report an older version; old builds without the header pass.
  await call('/operations/admin/live-config/draft',{config:{...base,app:{...base.app,minVersion:'9.0.0',latestVersion:'9.0.0',forceUpdate:true}},note:'Zorunlu güncelleme'},adminT);
  await call('/operations/admin/live-config/test',{reason:'Deneme'},adminT);await call('/operations/admin/live-config/publish',{reason:'Zorunlu sürüm'},adminT);
  const old=await fetch(host+'/me',{headers:{Authorization:'Bearer '+playerT,'X-App-Version':'0.10.14'}});assert.equal(old.status,426);assert.equal((await old.json()).code,'update_required');
  await call('/me',undefined,playerT);
  // Closed registrations, then roll back to the first version so later runs start open.
  await call('/operations/admin/live-config/draft',{config:{...base,registrations:{open:false}},note:'Kayıt kapama'},adminT);
  await call('/operations/admin/live-config/test',{reason:'Deneme'},adminT);await call('/operations/admin/live-config/publish',{reason:'Kayıtlar kapalı'},adminT);
  const reg=await fetch(host+'/auth/register',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:'closed'+tag+'@example.test',password:'test-password-123456'})});assert.equal(reg.status,403);
  const state=await call('/operations/admin/live-config',undefined,adminT);const first=state.history.at(-1);
  await call('/operations/admin/live-config/draft',{config:base,note:'Tam açık'},adminT);await call('/operations/admin/live-config/test',{reason:'Deneme'},adminT);await call('/operations/admin/live-config/publish',{reason:'Her şey açık'},adminT);
  await call('/operations/admin/live-config/rollback',{versionId:first.id,reason:'Geri alma denemesi'},adminT);
  assert.equal((await call('/config',undefined,playerT)).transfers.open,false,'rollback republished the first version (transfers closed)');
  await call('/operations/admin/live-config/draft',{config:base,note:'Temizlik'},adminT);await call('/operations/admin/live-config/test',{reason:'Temizlik'},adminT);await call('/operations/admin/live-config/publish',{reason:'Temizlik'},adminT);
  assert.equal((await call('/config',undefined,playerT)).transfers.open,true);
  const log=await call('/operations/admin/audit?q=live-config',undefined,adminT);for(const a of ['config_draft','config_test','config_publish','maintenance_on','maintenance_off','config_rollback'])assert.ok(log.rows.some(r=>r.action===a),a);
  console.log('Live settings HTTP smoke: draft, admin-only test, publish, closed market, maintenance, forced update, closed sign-ups, rollback');
 }finally{await db.end()}
}

// ---------- Support ----------
if(process.env.TEST_DATABASE_URL&&process.env.DATABASE_URL===process.env.TEST_DATABASE_URL){
 const {default:pg}=await import('pg');const db=new pg.Pool({connectionString:process.env.TEST_DATABASE_URL});
 try{
  const tag=randomUUID().slice(0,6),playerT=await register('sp'+tag),otherT=await register('so'+tag),agentT=await register('sa'+tag),analystT=await register('sn'+tag);
  const role=(n,r)=>db.query('INSERT INTO dynasty.admin_roles(user_id,role) SELECT user_id,$2 FROM dynasty.user_profiles WHERE username=$1',[n+tag+'_'+suffix,r]);
  await role('sa','support');await role('sn','analyst');
  const faq=await call('/support/faq',undefined,playerT);assert.ok(faq.faq.length>=5&&faq.categories.payment);
  await call('/support/tickets',{category:'payment',subject:'Altın gelmedi',body:'kısa'},playerT,400);
  const t1=(await call('/support/tickets',{category:'payment',subject:'Altın gelmedi '+tag,body:'Dün 500 altınlık paket aldım ama hesabıma gelmedi.',context:{appVersion:'0.10.14',platform:'android'}},playerT,201)).id;
  await call('/support/tickets',{category:'bug',subject:'Ekran donuyor',body:'Transfer ekranında uygulama donuyor.'},playerT,201);
  await call('/support/tickets',{category:'suggestion',subject:'Yeni lig önerisi',body:'Kadın futbol ligi eklenmesini öneriyorum.'},playerT,201);
  await call('/support/tickets',{category:'other',subject:'Dördüncü talep',body:'Bu talep açılmamalı çünkü sınır üç.'},playerT,409);
  await call('/support/tickets/'+t1,undefined,otherT,404);
  // Staff queue: payment tickets come in high priority; analysts can read but not answer.
  const q=await call('/operations/admin/support?q='+tag,undefined,agentT);const row=q.tickets.find(t=>t.id===t1);assert.equal(row.priority,'high');assert.equal(row.status,'open');
  await call('/support/tickets',undefined,agentT);// staff are players too
  await call('/operations/admin/support/'+t1+'/reply',{body:'Bakıyorum'},analystT,403);
  await call('/operations/admin/support/'+t1+'/reply',{body:'Ödeme sağlayıcısında kaydı var, iade süreci başlatılacak.',internal:true},agentT,201);
  await call('/operations/admin/support/'+t1+'/reply',{body:'Merhaba, kaydını gördüm. Makbuz numaranı paylaşır mısın?'},agentT,201);
  const seen=await call('/support/tickets/'+t1,undefined,playerT);assert.equal(seen.ticket.status,'waiting_player');assert.equal(seen.messages.length,2,'internal note is hidden');assert.equal(seen.messages[1].author,'Destek ekibi');
  assert.equal((await db.query("SELECT count(*)::int AS n FROM dynasty.notifications n JOIN dynasty.user_profiles p ON p.user_id=n.user_id WHERE p.username=$1 AND n.kind='support'",['sp'+tag+'_'+suffix])).rows[0].n,1);
  await call('/support/tickets/'+t1+'/rate',{rating:5},playerT,409);
  await call('/support/tickets/'+t1+'/messages',{body:'Makbuz: GPA.1234-5678'},playerT,201);
  const detail=await call('/operations/admin/support/'+t1,undefined,agentT);assert.equal(detail.ticket.status,'open');assert.equal(detail.messages.length,4);assert.ok(detail.messages.some(m=>m.internal));
  assert.ok(detail.ticket.first_response_at,'first response time is recorded');
  await call('/operations/admin/support/'+t1+'/update',{priority:'urgent',assignee:'me',reason:'Ödeme sorunu öne alındı'},agentT);
  await call('/operations/admin/support/'+t1+'/reply',{body:'Altınların hesabına tanımlandı.',status:'resolved'},agentT,201);
  await call('/support/tickets/'+t1+'/rate',{rating:5},playerT);
  const stats=(await call('/operations/admin/support?status=all&q='+tag,undefined,agentT)).stats;assert.ok(Number(stats.rating)>=1);
  await call('/support/tickets/'+t1+'/close',{},playerT);await call('/support/tickets/'+t1+'/messages',{body:'tekrar'},playerT,409);
  assert.ok((await call('/operations/admin/audit?q='+t1,undefined,agentT)).rows.some(r=>r.action==='support_update'));
  console.log('Support HTTP smoke: help articles, limits, privacy, staff queue, internal notes, notifications, reopen, resolve, rating');
 }finally{await db.end()}
}

// ---------- Pack studio ----------
if(process.env.TEST_DATABASE_URL&&process.env.DATABASE_URL===process.env.TEST_DATABASE_URL){
 const {default:pg}=await import('pg');const db=new pg.Pool({connectionString:process.env.TEST_DATABASE_URL});
 try{
  const tag=randomUUID().slice(0,6),key='smoke_'+tag.replace(/-/g,''),adminT=await register('pa'+tag),analystT=await register('pn'+tag),playerT=await register('pp'+tag);
  const role=(n,r)=>db.query('INSERT INTO dynasty.admin_roles(user_id,role) SELECT user_id,$2 FROM dynasty.user_profiles WHERE username=$1',[n+tag+'_'+suffix,r]);
  await role('pa','game_admin');await role('pn','analyst');
  const pack={name:'Smoke Paketi',tier:'epic',minRating:80,maxRating:82,cost:'1000000',salePct:0,saleEndsAt:null,startsAt:null,endsAt:null,dailyLimit:2,active:true,featured:true,sortOrder:0,description:'Test paketi'};
  await call('/operations/admin/store/packs',{key,reason:'Smoke testi paketi',...pack},analystT,403);
  await call('/operations/admin/store/packs',{key,reason:'Smoke testi paketi',...pack,minRating:90},adminT,400);
  await call('/operations/admin/store/packs',{key,reason:'Smoke testi paketi',...pack,salePct:20},adminT,400);
  await call('/operations/admin/store/packs',{key,reason:'Smoke testi paketi',...pack},adminT,201);
  await call('/operations/admin/store/packs',{key,reason:'Smoke testi paketi',...pack},adminT,409);
  await call('/sports/football/found',{name:'Studio '+suffix+tag},playerT,201);
  let market=await call('/card-market',undefined,playerT),offer=market.packs.find(x=>x.key===key);
  assert.ok(offer&&offer.featured&&offer.tier==='epic'&&offer.stars===3&&offer.odds.each===33.33&&offer.cost==='1000000');
  assert.equal(market.packs[0].key,key,'featured packs are listed first');
  assert.ok(market.packs.some(x=>x.key==='standard'&&x.cost==='500000'),'seeded launch packs keep their prices');
  await call('/operations/admin/store/packs/'+key+'/sale',{pct:50,reason:'Hafta sonu indirimi'},adminT,400);
  await call('/operations/admin/store/packs/'+key+'/sale',{pct:50,hours:2,reason:'Hafta sonu indirimi'},adminT);
  offer=(await call('/card-market',undefined,playerT)).packs.find(x=>x.key===key);
  assert.equal(offer.cost,'500000');assert.equal(offer.listCost,'1000000');assert.equal(offer.salePct,50);assert.ok(Date.parse(offer.saleEndsAt)>Date.now());
  const buy=()=>call('/card-market/packs/'+key,{requestId:randomUUID(),sport:'football'},playerT);
  const first=await buy();assert.ok(first.card.rating>=80&&first.card.rating<=82);assert.equal(first.card.card_rarity,'epic');assert.equal(first.cost,'500000');
  assert.ok((await call('/me',undefined,playerT)).ledger.some(x=>x.kind==='card_pack'&&x.amount==='-500000'),'the sale price is what gets charged');
  await buy();
  await call('/card-market/packs/'+key,{requestId:randomUUID(),sport:'football'},playerT,429);
  assert.equal((await call('/card-market',undefined,playerT)).packs.find(x=>x.key===key).boughtToday,2);
  const studio=await call('/operations/admin/store',undefined,analystT),row=studio.offers.find(x=>x.key===key);
  assert.equal(row.stats.week,2);assert.equal(row.stats.revenue,'1000000');assert.equal(row.distribution.reduce((a,b)=>a+b.n,0),2);assert.equal(row.status,'live');
  await call('/operations/admin/store/packs/'+key,{...pack,active:false,reason:'Satışı durdur'},analystT,403);
  await call('/operations/admin/store/packs/'+key,{...pack,salePct:50,saleEndsAt:row.sale_ends_at,reason:'Değişiklik yok'},adminT,409);
  await call('/operations/admin/store/packs/'+key,{...pack,active:false,reason:'Satışı durdur'},adminT);
  assert.ok(!(await call('/card-market',undefined,playerT)).packs.some(x=>x.key===key),'inactive packs are hidden');
  await call('/card-market/packs/'+key,{requestId:randomUUID(),sport:'football'},playerT,410);
  await call('/operations/admin/store/packs/'+key,{...pack,dailyLimit:null,startsAt:new Date(Date.now()+3600e3).toISOString(),reason:'Yarın satışa çıkacak'},adminT);
  await call('/card-market/packs/'+key,{requestId:randomUUID(),sport:'football'},playerT,409);
  assert.equal((await call('/operations/admin/store',undefined,adminT)).offers.find(x=>x.key===key).status,'scheduled');
  await call('/card-market/packs/nope_'+tag.replace(/-/g,''),{requestId:randomUUID(),sport:'football'},playerT,404);
  const actions=(await call('/operations/admin/audit?q=pack:'+key,undefined,adminT)).rows.map(r=>r.action);
  for(const a of ['pack_create','pack_sale_start','pack_update'])assert.ok(actions.includes(a),a+' audited');
  console.log('Pack studio HTTP smoke: create, validation, permissions, featured order, timed sale price, odds, daily limit, stats, deactivate, schedule, audit');
 }finally{await db.end()}
}

// ---------- Rivalries ----------
if(process.env.TEST_DATABASE_URL&&process.env.DATABASE_URL===process.env.TEST_DATABASE_URL){
 const {default:pg}=await import('pg');const db=new pg.Pool({connectionString:process.env.TEST_DATABASE_URL});
 try{
  const tag=randomUUID().slice(0,6),meT=await register('rv'+tag),themT=await register('ro'+tag);
  await call('/sports/football/found',{name:'Rival Home '+suffix+tag},meT,201);await call('/sports/football/found',{name:'Rival Away '+suffix+tag},themT,201);
  const empty=await call('/rivalries/football',undefined,meT);assert.deepEqual(empty.rivals,[]);assert.equal(empty.derbyHeat,60);
  const mine=(await call('/sports/football',undefined,meT)).club.id,theirs=(await call('/sports/football',undefined,themT)).club.id;
  const [a,b]=[mine,theirs].sort(),meA=a===mine;
  await db.query("INSERT INTO dynasty.rivalries(club_a,club_b,sport,heat,meetings,a_wins,b_wins,draws,a_goals,b_goals,last_result,last_met_at) VALUES($1,$2,'football',72,5,3,1,1,9,5,'{}'::jsonb,now())",[a,b]);
  const r=(await call('/rivalries/football',undefined,meT)).rivals[0];
  assert.equal(r.opponent.id,theirs);assert.equal(r.derby,true);assert.equal(r.label,'Derbi');assert.equal(r.wins,meA?3:1);assert.equal(r.losses,meA?1:3);assert.equal(r.goalsFor,meA?9:5);
  const other=(await call('/rivalries/football',undefined,themT)).rivals[0];assert.equal(other.wins,r.losses,'the other side sees the mirror record');
  const h2h=await call('/rivalries/football/'+theirs,undefined,meT);assert.equal(h2h.rival.meetings,5);assert.ok(Array.isArray(h2h.history));
  assert.equal((await call('/rivalries/football/'+randomUUID(),undefined,meT)).rival,null);
  const league=await call('/leagues/football',undefined,meT);assert.equal(league.rivals[theirs]?.derby,true,'league view carries derby badges per opponent');
  console.log('Rivalries HTTP smoke: empty state, derby label, mirrored records, head-to-head, league badges');
  // Lifecycle: career stats per club and the legends wall.
  const lg=await call('/legends/football',undefined,meT);assert.deepEqual(lg.legends,[]);assert.ok(lg.squad.length>=11&&lg.squad.every(p=>typeof p.age==='number'&&'retiring' in p));assert.ok(Date.parse(lg.nextSeasonAt)>Date.now());
  const star=lg.squad[0];await db.query('INSERT INTO dynasty.athlete_club_stats(athlete_id,club_id,apps,goals,assists,saves,motm,rating_sum) VALUES($1,$2,4,3,1,0,1,30)',[star.id,mine]);
  await db.query("INSERT INTO dynasty.club_legends(club_id,athlete_id,name,position,apps,goals,assists,saves,motm,avg_rating,peak_rating,title) VALUES($1,$2,'Eski Kaptan','CB',80,6,4,0,5,7.2,84,'Sadakat simgesi')",[mine,lg.squad.at(-1).id]);
  const lg2=await call('/legends/football',undefined,meT);assert.equal(lg2.legends[0].title,'Sadakat simgesi');const s2=lg2.squad.find(p=>p.id===star.id);assert.equal(s2.apps,4);assert.equal(s2.avg_rating,7.5);
  assert.equal((await call('/legends/football',undefined,themT)).legends.length,0,'legends are per club');
  console.log('Lifecycle HTTP smoke: squad career stats, legends wall, per-club privacy');
  // Personality: owners see the full profile, others only a scouted range and no numbers.
  const keys=['professionalism','ambition','temperament','loyalty','pressure'];
  const mySquad=(await call('/sports/football',undefined,meT)).athletes;
  assert.ok(mySquad.every(a=>a.potentialRange.exact&&keys.every(k=>a.personality[k]>=1&&a.personality[k]<=20)&&a.trait.label));
  const pub=await call('/clubs/'+mine+'/public',undefined,themT);assert.equal('company_id' in pub.club,false);
  assert.ok(pub.athletes.length&&pub.athletes.every(a=>a.potentialRange.exact===false&&a.potentialRange.min<=a.potential&&a.potential<=a.potentialRange.max&&keys.every(k=>!(k in a))&&a.trait===null&&!a.personality));
  assert.ok((await call('/clubs/'+mine+'/public',undefined,meT)).athletes.every(a=>a.potentialRange.exact),'own public profile stays exact');
  const fa=(await call('/free-agents?sport=football',undefined,meT)).athletes;assert.ok(fa.every(a=>keys.every(k=>!(k in a))&&a.potentialRange&&!a.potentialRange.exact));
  console.log('Personality HTTP smoke: own profile, scouted ranges, no personality leak on public and free-agent views');
  // Season-end ceremony: empty state, then a presented season with my award, watched once.
  const none=await call('/awards/football',undefined,meT);assert.equal(none.ceremony,null);assert.deepEqual(none.cabinet,[]);assert.equal(none.titles,0);assert.equal(none.names.player,'Sezonun Oyuncusu');
  const {rows:[old]}=await db.query("INSERT INTO dynasty.seasons(sport,starts_at,ends_at) VALUES('football',now()-interval '700 days',now()-interval '670 days') RETURNING id");
  try{
   await db.query('INSERT INTO dynasty.competition_entries(season_id,club_id,division) VALUES($1,$2,3)',[old.id,mine]);await db.query('INSERT INTO dynasty.season_rewards(season_id,club_id,rank,amount) VALUES($1,$2,1,3000000)',[old.id,mine]);
   await db.query('INSERT INTO dynasty.season_ceremonies(season_id) VALUES($1)',[old.id]);
   await db.query("INSERT INTO dynasty.season_awards(season_id,division,award,slot,club_id,athlete_id,name,club_name,position,stat,reward) VALUES($1,3,'champion',0,$2,NULL,'Rival Home','Rival Home',NULL,'{\"points\":30}',0),($1,3,'top_scorer',0,$2,$3,'Golcü','Rival Home','ST','{\"goals\":14}',750000)",[old.id,mine,star.id]);
   const cer=await call('/awards/football',undefined,meT);
   assert.equal(cer.ceremony.seasonId,old.id);assert.equal(cer.ceremony.seen,false);assert.equal(cer.ceremony.mine.rank,1);assert.equal(cer.ceremony.mine.amount,'3000000');
   assert.deepEqual(cer.ceremony.awards.map(a=>a.award),['champion','top_scorer']);assert.ok(cer.ceremony.awards.every(a=>a.mine));assert.equal(cer.titles,1);assert.equal(cer.cabinet.length,2);
   await call('/awards/football/seen',{seasonId:old.id},meT);assert.equal((await call('/awards/football',undefined,meT)).ceremony.seen,true);
   await call('/awards/football/seen',{seasonId:old.id,extra:1},meT,400);
   assert.equal((await call('/awards/football',undefined,themT)).ceremony,null,'clubs outside that league see no ceremony');
  }finally{for(const t of ['season_rewards','competition_entries'])await db.query('DELETE FROM dynasty.'+t+' WHERE season_id=$1',[old.id]);await db.query('DELETE FROM dynasty.seasons WHERE id=$1',[old.id])}
  console.log('Awards HTTP smoke: empty state, ceremony with my awards and rank, seen once, strict body, league privacy');
  // Continental cup: public state, prize table, analysis only for participants.
  const cc=await call('/continental/football',undefined,meT);assert.equal(cc.name,'Kıta Kupası');assert.equal(cc.prizes.champion,'5000000');assert.ok(Array.isArray(cc.history));
  if(cc.edition){assert.equal(cc.edition.entries.length,8);assert.ok(cc.edition.tables.A.length===4&&cc.edition.tables.B.length===4)}else assert.equal(cc.qualified,undefined);
  await call('/live-matches/continental/'+randomUUID()+'/analysis',undefined,meT,404);
  await call('/live-matches/continental/'+randomUUID(),undefined,meT,400);
  console.log('Continental HTTP smoke: state, prizes, analysis-only kind');
  // Weekly challenges and alliances.
  const wk=await call('/challenges',undefined,meT);assert.equal(wk.challenges.length,5);assert.ok(wk.week.key&&Date.parse(wk.week.endsAt)>Date.now());
  const open=wk.challenges.find(x=>!x.done);if(open)await call('/challenges/'+open.code+'/claim',{},meT,409);
  await call('/challenges/all/claim',{},meT,409);await call('/challenges/nonexistent/claim',{},meT,404);
  const thirdT=await register('al'+tag);
  const aTag='Q'+tag.replace(/[^a-z0-9]/gi,'').slice(0,3).toUpperCase();
  const made=await call('/alliances',{name:'Birlik '+tag,tag:aTag,description:'Test ittifakı',open:true},meT);
  assert.equal(made.mine.role,'leader');assert.ok(made.mine.invite_code);assert.equal(made.mine.members.length,1);assert.equal(made.mine.tiers.length,3);
  await call('/alliances',{name:'birlik '+tag,tag:'ZZ'},themT,409);
  await call('/alliances',{name:'Başka '+tag,tag:'X'},themT,400);
  const joined=await call('/alliances/'+made.mine.id+'/join',{},themT);assert.equal(joined.mine.members.length,2);assert.equal(joined.mine.invite_code,null,'members do not see the invite code');
  await call('/alliances/'+made.mine.id+'/join',{},themT,409);
  await call('/alliances/settings',{open:false},themT,403);
  const closed=await call('/alliances/settings',{open:false,newCode:true},meT);assert.equal(closed.mine.open,false);assert.notEqual(closed.mine.invite_code,made.mine.invite_code);
  await call('/alliances/'+made.mine.id+'/join',{},thirdT,403);await call('/alliances/'+made.mine.id+'/join',{code:'WRONG'},thirdT,403);
  const three=await call('/alliances/'+made.mine.id+'/join',{code:closed.mine.invite_code.toLowerCase()},thirdT);assert.equal(three.mine.members.length,3);
  const them=three.mine.members.find(x=>x.role==='member'&&!x.me&&x.company_id!==three.mine.members.find(y=>y.me).company_id);
  const themId=joined.mine.members.find(x=>x.me).company_id,thirdId=three.mine.members.find(x=>x.me).company_id,meId=made.mine.members[0].company_id;assert.ok(them);
  await call('/alliances/members/'+themId,{action:'promote'},thirdT,403);
  await call('/alliances/members/'+themId,{action:'promote'},meT);
  await call('/alliances/members/'+meId,{action:'kick'},themT,403);
  const kicked=await call('/alliances/members/'+thirdId,{action:'kick'},themT);assert.equal(kicked.mine.members.length,2);
  assert.equal((await call('/alliances',undefined,thirdT)).mine,null);
  await call('/alliances/claim/1',{},meT,409);
  const listed=(await call('/alliances',undefined,thirdT)).list.find(x=>x.id===made.mine.id);assert.equal(listed.members,2);assert.equal(listed.open,false);
  const left=await call('/alliances/leave',{},meT);assert.equal(left.mine,null);
  const after=await call('/alliances',undefined,themT);assert.equal(after.mine.role,'leader','leadership passes on');assert.ok(after.mine.feed.some(x=>/liderlik/i.test(x.body)));
  await call('/alliances/leave',{},themT);assert.equal((await call('/alliances',undefined,themT)).list.some(x=>x.id===made.mine.id),false,'empty alliance is dissolved');
  console.log('Challenges and alliances HTTP smoke: weekly list, claim guards, create, join, invite code, roles, kick, leave, dissolve');
  // Season pass v2 and the event centre.
  const sp=await call('/season-pass',undefined,meT);assert.equal(sp.levels.length,20);assert.equal(sp.xpPerLevel,40);assert.equal(sp.tiers.length,5,'legacy tiers stay for older clients');
  await call('/season-pass/claim',{level:20,track:'free'},meT,409);await call('/season-pass/claim',{level:1},meT,400);
  const {rows:[myCo]}=await db.query('SELECT company_id FROM dynasty.clubs WHERE id=$1',[mine]);
  await db.query("INSERT INTO dynasty.pass_xp(company_id,key,period,xp,source) VALUES($1,'smoke:'||$2,floor(extract(epoch FROM now())/2592000)::text,90,'league')",[myCo.company_id,tag]);
  const sp2=await call('/season-pass',undefined,meT);assert.ok(sp2.level>=2);assert.ok(sp2.sources.some(x=>x.source==='league'&&x.xp>=90));
  const cashBefore=BigInt((await call('/me',undefined,meT)).finances.cash);
  const sp3=await call('/season-pass/claim',{level:1,track:'free'},meT);assert.equal(sp3.levels[0].free.claimed,true);
  assert.ok(BigInt((await call('/me',undefined,meT)).finances.cash)>cashBefore,'free track pays cash');
  await call('/season-pass/claim',{level:1,track:'free'},meT,409);await call('/season-pass/claim',{level:1,track:'premium'},meT,403);
  const sp4=await call('/season-pass/claim',{all:true},meT);assert.ok(sp4.levels.filter(l=>l.level<=sp4.level).every(l=>l.free.claimed));await call('/season-pass/claim',{all:true},meT,409);
  const ev=await call('/events',undefined,meT);const live=ev.events.find(e=>e.status==='live'&&e.auto);assert.ok(live,'an automatic event is always running');assert.equal(live.tiers.length,3);
  await call('/events/'+live.id+'/claim/3',{},meT,409);await call('/events/'+randomUUID()+'/claim/1',{},meT,404);
  const evBody={metric:'friendlies',title:'Smoke etkinliği',description:'Test',startsAt:new Date(Date.now()-60000).toISOString(),endsAt:new Date(Date.now()+86400000).toISOString(),tiers:[{need:1,gold:5,cash:'1000',xp:5}]};
  const E='/operations/admin/events';
  await call(E,{...evBody,reason:'smoke etkinliği'},meT,403);
  await call(E,{...evBody,reason:'smoke etkinliği',tiers:[{need:2,gold:5,cash:'1000',xp:5},{need:1,gold:5,cash:'1000',xp:5}]},second.token,400);
  await call(E,{...evBody,reason:'smoke etkinliği',endsAt:new Date(Date.now()+20*86400000).toISOString()},second.token,400);
  await call(E,evBody,second.token,400);
  const made2=await call(E,{...evBody,reason:'smoke etkinliği'},second.token,201);
  assert.ok((await call('/events',undefined,meT)).events.some(e=>e.id===made2.id&&e.status==='live'));
  await call(E+'/'+made2.id+'/cancel',{reason:'smoke bitti'},second.token);await call(E+'/'+made2.id+'/cancel',{reason:'smoke bitti'},second.token,404);
  await call(E+'/'+live.id+'/cancel',{reason:'otomatik iptal'},second.token,404);
  assert.equal((await call('/events',undefined,meT)).events.some(e=>e.id===made2.id),false,'cancelled events disappear');
  console.log('Season pass and events HTTP smoke: 20 levels, XP sources, free claim pays, premium needs pass, claim all, live auto event, admin schedule/validate/cancel');
  // Live ops panel: announcements, moderation, economy.
  const AN='/operations/admin/announcements',ends=new Date(Date.now()+86400000).toISOString();
  await call(AN,{title:'Smoke duyurusu',body:'Merhaba başkanlar',endsAt:ends,reason:'smoke duyurusu'},meT,403);
  await call(AN,{title:'x',body:'Merhaba',endsAt:ends,reason:'smoke duyurusu'},second.token,400);
  await call(AN,{title:'Smoke duyurusu',body:'Merhaba başkanlar',endsAt:new Date(Date.now()-1000).toISOString(),reason:'smoke duyurusu'},second.token,400);
  const an=await call(AN,{title:'Smoke duyurusu '+tag,body:'Merhaba başkanlar',kind:'event',endsAt:ends,notify:true,reason:'smoke duyurusu'},second.token,201);assert.ok(an.notified>=1);
  await call(AN,{title:'İkinci bildirim',body:'Tekrar',endsAt:ends,notify:true,reason:'smoke duyurusu'},second.token,409);
  const pinnedAn=await call(AN,{title:'Sabit duyuru '+tag,body:'Bakım yok',pinned:true,endsAt:ends,reason:'smoke duyurusu'},second.token,201);assert.equal(pinnedAn.notified,0);
  let mineAn=(await call('/announcements',undefined,meT)).announcements;assert.ok(mineAn.some(x=>x.id===an.id)&&mineAn[0].pinned);
  await call('/announcements/'+an.id+'/read',{},meT);await call('/announcements/'+pinnedAn.id+'/read',{},meT);
  mineAn=(await call('/announcements',undefined,meT)).announcements;assert.equal(mineAn.some(x=>x.id===an.id),false,'read announcements are hidden');assert.ok(mineAn.some(x=>x.id===pinnedAn.id),'pinned ones stay');
  const list=await call(AN,undefined,second.token);const row=list.announcements.find(x=>x.id===an.id);assert.equal(row.status,'live');assert.ok(row.reads>=1);
  await call(AN+'/'+an.id+'/cancel',{reason:'smoke bitti'},second.token);await call(AN+'/'+pinnedAn.id+'/cancel',{reason:'smoke bitti'},second.token);
  assert.equal((await call('/announcements',undefined,meT)).announcements.some(x=>x.id===pinnedAn.id),false);
  // Moderation: a reported post is hidden from the panel; alliances can be renamed and disbanded.
  await call('/community/posts',{body:'Şikâyet edilecek paylaşım '+tag},themT,201);
  const post=(await call('/community/feed?mode=latest&q='+encodeURIComponent('Şikâyet edilecek paylaşım '+tag),undefined,meT)).posts[0];
  await call('/community/entries/'+post.id+'/report',{reason:'abuse'},meT);
  const mod=await call('/operations/admin/moderation',undefined,second.token);const rep=mod.community.find(x=>String(x.entry_id)===String(post.id));assert.ok(rep&&rep.reports>=1);
  await call('/operations/admin/moderation/community/'+post.id,{action:'hide',reason:'kural ihlali'},meT,403);
  await call('/operations/admin/moderation/community/'+post.id,{action:'hide',reason:'kural ihlali'},second.token);
  await call('/operations/admin/moderation/community/'+post.id,{action:'hide',reason:'kural ihlali'},second.token,404);
  const al=await call('/alliances',{name:'Kötü İsim '+tag,tag:'K'+tag.replace(/[^a-z0-9]/gi,'').slice(0,2).toUpperCase(),open:true},themT);
  await call('/operations/admin/moderation/alliances/'+al.mine.id,{action:'rename',name:'Temiz İsim '+tag,tag:'TMZ',reason:'uygunsuz isim'},second.token);
  const renamed=await call('/alliances',undefined,themT);assert.equal(renamed.mine.name,'Temiz İsim '+tag);assert.ok(renamed.mine.feed.some(f=>/Yönetim/.test(f.body)));
  await call('/operations/admin/moderation/alliances/'+al.mine.id,{action:'disband',reason:'kural ihlali'},second.token);
  assert.equal((await call('/alliances',undefined,themT)).mine,null);
  assert.ok((await call('/operations/admin/moderation',undefined,second.token)).log.some(x=>x.action==='moderation_alliance_disband'));
  // Economy centre.
  const eco=await call('/operations/admin/economy?days=7',undefined,second.token);assert.equal(eco.days,7);assert.ok(BigInt(eco.totals.cash)>0n);assert.ok(eco.flows.length>0&&eco.richest.length>0);assert.ok(eco.events.some(e=>e.auto));
  await call('/operations/admin/economy?days=3',undefined,second.token,400);await call('/operations/admin/economy',undefined,meT,403);
  console.log('Live ops HTTP smoke: announcements (validation, notify cooldown, pinned, reads, cancel), moderation (report, hide, rename, disband, log), economy centre');
 }finally{await db.end()}
}

// ---------- Set pieces ----------
{
 const tag=randomUUID().slice(0,6),t=await register('sp'+tag),other=await register('sq'+tag);
 await call('/sports/football/found',{name:'Set Piece '+suffix+tag},t,201);await call('/sports/football/found',{name:'Other SP '+suffix+tag},other,201);
 const career=await call('/career/football',undefined,t),ids=career.athletes.map(a=>a.id);assert.ok(ids.length>=3);
 const foreign=(await call('/career/football',undefined,other)).athletes[0].id;
 await call('/career/football/set-pieces',{penalty:foreign},t,409);
 await call('/career/football/set-pieces',{penalty:ids[0],extra:1},t,400);
 await call('/career/basketball/set-pieces',{penalty:ids[0]},t,400);
 const saved=await call('/career/football/set-pieces',{penalty:ids[0],freeKick:ids[1],corner:ids[2]},t);
 assert.deepEqual(saved.setPieces,{penalty:ids[0],freeKick:ids[1],corner:ids[2]});
 assert.equal((await call('/career/football',undefined,t)).lineup.set_pieces.freeKick,ids[1]);
 assert.deepEqual((await call('/career/football/set-pieces',{penalty:null,freeKick:ids[1]},t)).setPieces,{freeKick:ids[1]},'null clears a taker');
 console.log('Set pieces HTTP smoke: own athletes only, strict body, football only, save, read back, clear');
}
