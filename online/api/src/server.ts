import achievementsRouter,{checkAchievementBatch} from './achievements.js';
import onboardingRouter from './onboarding.js';
import boardRouter from './board.js';
import friendLeaguesRouter,{processFriendLeagues} from './friend-leagues.js';
import transferTalksRouter,{aiTransferBids,expireTalks} from './transfer-talks.js';
import academyRouter,{processAcademies} from './academy.js';
import matchdayRouter from './matchday.js';
import cardMarketRouter,{processTimedTraining} from './card-market.js';
import operationsRouter,{processStaffContracts} from './operations.js';
import governanceRouter from './governance.js';
import express from 'express';
import helmet from 'helmet';
import {rateLimit} from 'express-rate-limit';
import {z} from 'zod';
import nodemailer from 'nodemailer';
import {pool,tx} from './db.js';
import {migrate} from './migrate.js';
import {authenticate,digest,hashPassword,newSession,token,verifyPassword} from './auth.js';
import {settle} from './economy.js';
import sportsRouter,{GameError} from './sports.js';
import managementRouter from './management.js';
import leagueRouter,{processMatches} from './leagues.js';
import socialRouter from './social.js';
import communityRouter from './community.js';
import expansionRouter,{processCups} from './expansion.js';
import mediaRouter from './media.js';
import voiceRouter,{reconcileVoice} from './voice.js';
import completionRouter,{releaseExpiredContracts} from './completion.js';
import {completeDueFacilities} from './sports.js';
import worldPlusRouter from './world-plus.js';
import {manageAiClubs} from './ai-management.js';
import {forecast} from './fiscal.js';
import estatesRouter from './estates.js';
import investmentsRouter from './investments.js';
import financeWorldRouter,{collectBankLoans} from './finance-world.js';
import playerLoanRouter,{returnPlayerLoans} from './player-loans.js';
import friendlyRouter,{processFriendlies} from './friendlies.js';
import {ensureAiLeague} from './ai-league.js';
import {attachRealtime} from './realtime.js';
import {recoverCondition,topUpSquads} from './squad-depth.js';
import liveMatchRouter from './live-match.js';
import identityRouter from './identity.js';
import cosmeticsRouter from './cosmetics.js';
import museumRouter from './museum.js';
import adminRouter,{liftSuspensions} from './admin.js';
import liveConfigRouter,{liveGate,publicConfig} from './live-config.js';
import otaRouter,{manifest as otaManifest} from './ota.js';
import supportRouter from './support.js';
import packStudioRouter from './pack-studio.js';
import rivalriesRouter from './rivalries.js';
import lifecycleRouter,{lifecycleTick} from './lifecycle.js';
import awardsRouter,{presentDueAwards} from './awards.js';
import continentalRouter,{ensureContinental,processContinental} from './continental.js';
import challengesRouter from './challenges.js';
import alliancesRouter from './alliances.js';
import seasonPassRouter from './season-pass.js';
import eventsRouter,{ensureAutoEvent} from './events.js';
import liveOpsRouter from './live-ops.js';
if(!process.env.DATABASE_URL)throw new Error('DATABASE_URL is required');
const app=express();
if(process.env.RENDER==='true')app.set('trust proxy',1);
app.disable('x-powered-by');
// The browser control panel may use only the existing auth and privileged operations API.
// Authentication and authorization still run on every non-preflight request.
app.use((req,res,next)=>{
 const origin=req.get('Origin');
 const panelOrigin=origin==='https://yigitoperasyon.store'||origin==='https://admin.yigitoperasyon.store'||origin==='https://www.yigitoperasyon.store'||origin==='https://sports-dynasty-admin.onrender.com';
 const path=req.path,allowed=path==='/health'||path==='/api/v1/auth/login'||path==='/api/v1/auth/logout'||path.startsWith('/api/v1/operations/admin/');
 if(panelOrigin&&allowed){res.set('Access-Control-Allow-Origin',origin!);res.set('Vary','Origin');res.set('Access-Control-Allow-Methods','GET, POST, OPTIONS');res.set('Access-Control-Allow-Headers','Content-Type, Authorization');res.set('Access-Control-Max-Age','300');if(req.method==='OPTIONS'){res.sendStatus(204);return}}
 next();
});
app.use(helmet(),express.json({limit:'16kb'}),rateLimit({windowMs:60000,limit:process.env.NODE_ENV==='test'&&process.env.TEST_DATABASE_URL===process.env.DATABASE_URL?1000:120,handler:(_req,res)=>res.status(429).json({error:'Çok fazla istek, daha sonra dene'})}));
app.use((_req,res,next)=>{res.set('Cache-Control','no-store');next()});
const authLimit=rateLimit({windowMs:15*60000,limit:process.env.NODE_ENV==='test'&&process.env.TEST_DATABASE_URL===process.env.DATABASE_URL?200:20});
const email=z.string().trim().email().max(254).transform(s=>s.toLowerCase());
const password=z.string().min(12).max(128);
const credentials=z.object({email,password}).strict();
const profile=z.object({username:z.string().trim().regex(/^[a-zA-Z0-9_]{3,24}$/),ceoName:z.string().trim().min(2).max(40),country:z.string().regex(/^[A-Z]{2}$/),companyName:z.string().trim().min(3).max(48),avatar:z.enum(['classic','executive','sport']),logo:z.enum(['crown','shield','star'])}).strict();
const dummy=await hashPassword('unusable-dummy-password');
app.get('/health',async(_q,res)=>{await pool.query('SELECT 1 FROM dynasty.migrations WHERE version=26');res.json({ok:true,game:'SPORTS DYNASTY'})});
app.get('/',(_q,res)=>res.json({game:'SPORTS DYNASTY',api:'/api/v1',health:'/health'}));
// Live settings (maintenance, closed markets, forced update) are enforced before every route.
app.get('/ota/:channel',otaManifest);
app.use('/api/v1',liveGate);
app.get('/api/v1/config',publicConfig);
app.post('/api/v1/auth/register',authLimit,async(req,res)=>{
 const v=credentials.parse(req.body);const hash=await hashPassword(v.password);
 const result=await tx(async c=>{const {rows:[u]}=await c.query('INSERT INTO dynasty.users(email,password_hash) VALUES($1,$2) RETURNING id',[v.email,hash]);return {token:await newSession(c,u.id)}});
 res.status(201).json(result);
});
app.post('/api/v1/auth/login',authLimit,async(req,res)=>{
 const v=credentials.parse(req.body);const {rows:[u]}=await pool.query('SELECT id,password_hash,suspended FROM dynasty.users WHERE email=$1',[v.email]);
 const ok=await verifyPassword(v.password,u?.password_hash??dummy);
 if(!u||!ok||u.suspended){res.status(401).json({error:'E-posta veya şifre geçersiz'});return}
 const raw=await tx(async c=>{const {rows:[current]}=await c.query('SELECT password_hash,suspended FROM dynasty.users WHERE id=$1 FOR UPDATE',[u.id]);if(!current||current.suspended||current.password_hash!==u.password_hash)return null;return newSession(c,u.id)});
 if(!raw){res.sendStatus(401);return}res.json({token:raw});
});
app.post('/api/v1/auth/reset-request',authLimit,async(req,res)=>{
 const v=z.object({email}).strict().parse(req.body);
 if(!process.env.SMTP_URL||!process.env.MAIL_FROM){res.status(503).json({error:'Şifre sıfırlama e-postası henüz yapılandırılmadı'});return}
 const {rows:[u]}=await pool.query('SELECT id FROM dynasty.users WHERE email=$1 AND NOT suspended',[v.email]);
 if(u){const raw=token();await tx(async c=>{await c.query('SELECT id FROM dynasty.users WHERE id=$1 FOR UPDATE',[u.id]);await c.query('DELETE FROM dynasty.password_resets WHERE user_id=$1',[u.id]);await c.query("INSERT INTO dynasty.password_resets(token_hash,user_id,expires_at) VALUES($1,$2,now()+interval '20 minutes')",[digest(raw),u.id])});
 try{await nodemailer.createTransport(process.env.SMTP_URL).sendMail({from:process.env.MAIL_FROM,to:v.email,subject:'SPORTS DYNASTY şifre sıfırlama',text:'Uygulamadaki sıfırlama ekranına şu kodu girin: '+raw})}catch{console.error('reset mail failed')}}
 res.json({ok:true});
});
app.post('/api/v1/auth/reset',authLimit,async(req,res)=>{
 const v=z.object({code:z.string().regex(/^[A-Za-z0-9_-]{43}$/),password}).strict().parse(req.body);
 const hash=await hashPassword(v.password);
 const ok=await tx(async c=>{const {rows:[r]}=await c.query('SELECT user_id FROM dynasty.password_resets WHERE token_hash=$1 AND expires_at>now()',[digest(v.code)]);if(!r)return false;
 await c.query('SELECT id FROM dynasty.users WHERE id=$1 FOR UPDATE',[r.user_id]);
 const gone=await c.query('DELETE FROM dynasty.password_resets WHERE token_hash=$1 AND expires_at>now() RETURNING user_id',[digest(v.code)]);if(!gone.rowCount)return false;
 await c.query('UPDATE dynasty.users SET password_hash=$2 WHERE id=$1',[r.user_id,hash]);await c.query('DELETE FROM dynasty.sessions WHERE user_id=$1',[r.user_id]);await c.query('DELETE FROM dynasty.password_resets WHERE user_id=$1',[r.user_id]);return true});
 if(!ok){res.status(400).json({error:'Kod geçersiz veya süresi doldu'});return}res.json({ok:true});
});
app.use('/api/v1',async(req,res,next)=>{const user=await authenticate(req.headers.authorization);if(!user){res.status(401).json({error:'Oturum gerekli'});return}res.locals.user=user;next()});
app.post('/api/v1/auth/logout',async(_req,res)=>{await pool.query('DELETE FROM dynasty.sessions WHERE token_hash=$1',[res.locals.user.hash]);res.json({ok:true})});
app.post('/api/v1/company',async(req,res)=>{
 const v=profile.parse(req.body);const uid=res.locals.user.id;
 const company=await tx(async c=>{
  await c.query('SELECT id FROM dynasty.users WHERE id=$1 FOR UPDATE',[uid]);
  const {rows:[existing]}=await c.query('SELECT id FROM dynasty.companies WHERE owner_id=$1',[uid]);if(existing)return existing;
  await c.query('INSERT INTO dynasty.user_profiles(user_id,username,ceo_name,avatar,country) VALUES($1,$2,$3,$4,$5) ON CONFLICT(user_id) DO NOTHING',[uid,v.username,v.ceoName,v.avatar,v.country]);
  const {rows:[co]}=await c.query('INSERT INTO dynasty.companies(owner_id,name,logo) VALUES($1,$2,$3) RETURNING id',[uid,v.companyName,v.logo]);
  await c.query('INSERT INTO dynasty.company_finances(company_id,cash,gold) VALUES($1,100000000,0)',[co.id]);
  await c.query("INSERT INTO dynasty.financial_ledger(company_id,event_key,kind,amount,balance_after) VALUES($1,'founding','founding_capital',100000000,100000000)",[co.id]);return co;
 });res.status(201).json(company);
});
app.get('/api/v1/me',async(_req,res)=>{
 const uid=res.locals.user.id;
 const result=await tx(async c=>{
  const {rows:[company]}=await c.query('SELECT id,name,logo,level,reputation,fans FROM dynasty.companies WHERE owner_id=$1',[uid]);if(!company)return {company:null};
  const finances=await settle(c,company.id);
  const {rows:[profile]}=await c.query('SELECT username,ceo_name,avatar,country,ceo_level FROM dynasty.user_profiles WHERE user_id=$1',[uid]);
  const {rows:ledger}=await c.query('SELECT id,kind,amount,balance_after,created_at,period_start,period_end FROM dynasty.financial_ledger WHERE company_id=$1 ORDER BY id DESC LIMIT 30',[company.id]);
  const {rows:branches}=await c.query("SELECT b.sport,c.name AS club_name,c.crest,EXISTS(SELECT 1 FROM dynasty.entitlements WHERE company_id=$1 AND sku='premium' AND expires_at>now()) AS vip FROM dynasty.company_branches b LEFT JOIN dynasty.clubs c USING(company_id,sport) WHERE b.company_id=$1 ORDER BY (b.sport='football') DESC,b.sport",[company.id]);
  const {rows:[rent]}=await c.query('SELECT clock_timestamp() AS at,coalesce(sum(hourly_rent),0) AS hourly FROM dynasty.estates WHERE company_id=$1 AND ready_at<=clock_timestamp()',[company.id]);
  return {company,profile,finances:{...finances,forecast:forecast(finances,rent.at.getTime(),rent.hourly)},ledger,branches};
 });res.json(result);
});
app.get('/api/v1/world',async(_req,res)=>{
 // Snapshot estimates use database time and never mutate another player's balance.
 const {rows}=await pool.query("SELECT c.id,c.name,c.logo,c.level,p.country,p.username,dynasty.projected_cash(f,now())::text AS net_cash FROM dynasty.companies c JOIN dynasty.user_profiles p ON p.user_id=c.owner_id JOIN dynasty.company_finances f ON f.company_id=c.id JOIN dynasty.users u ON u.id=c.owner_id WHERE NOT u.suspended ORDER BY dynasty.projected_cash(f,now()) DESC,c.id LIMIT 100");
 res.json({companies:rows});
});
app.use('/api/v1',sportsRouter,managementRouter,leagueRouter,socialRouter,communityRouter,expansionRouter,mediaRouter,voiceRouter,completionRouter,worldPlusRouter,matchdayRouter,estatesRouter,investmentsRouter,financeWorldRouter,playerLoanRouter,friendlyRouter,governanceRouter,operationsRouter,cardMarketRouter,liveMatchRouter,academyRouter,transferTalksRouter,friendLeaguesRouter,boardRouter,achievementsRouter,onboardingRouter,identityRouter,cosmeticsRouter,museumRouter,adminRouter,liveConfigRouter,supportRouter,packStudioRouter,rivalriesRouter,lifecycleRouter,awardsRouter,continentalRouter,challengesRouter,alliancesRouter,seasonPassRouter,eventsRouter,liveOpsRouter,otaRouter);
app.use((_req,res)=>res.status(404).json({error:'Özellik bulunamadı'}));
app.use((err:unknown,_req:express.Request,res:express.Response,_next:express.NextFunction)=>{
 if(err instanceof GameError){res.status(err.status).json({error:err.message});return}
 if(err instanceof z.ZodError){res.status(400).json({error:'Geçersiz giriş',fields:err.issues.map(i=>i.path.join('.'))});return}
 if((err as {code?:string})?.code==='23514'){res.status(409).json({error:'Kadro veya işlem sınırı aşıldı'});return}
 if((err as {code?:string})?.code==='23505'){res.status(409).json({error:'Bu e-posta, kullanıcı adı veya şirket adı kullanılıyor'});return}
 console.error('request failed',err instanceof Error?err.name:'unknown');res.status(500).json({error:'Sunucu hatası'});
});
await migrate();
const server=app.listen(Number(process.env.PORT??8080),'0.0.0.0',()=>console.log('SPORTS DYNASTY API ready'));
const realtime=attachRealtime(server);
let running=false;const tick=async()=>{if(running)return;running=true;try{await collectBankLoans();await ensureAiLeague();await completeDueFacilities();await returnPlayerLoans();await releaseExpiredContracts();await manageAiClubs();await processMatches();await processFriendlies();await processCups();await processStaffContracts();await processTimedTraining();await recoverCondition();await topUpSquads();await processAcademies();await expireTalks();await checkAchievementBatch();await liftSuspensions();await lifecycleTick();await presentDueAwards();await ensureContinental();await processContinental();await ensureAutoEvent();await aiTransferBids();await processFriendLeagues()}catch(e){console.error('match worker error',e instanceof Error?e.message:'unknown')}finally{running=false}};
const timer=setInterval(()=>void tick(),15000);void tick();
let voiceRunning=false;const voiceTimer=setInterval(()=>{if(voiceRunning)return;voiceRunning=true;void reconcileVoice().catch(e=>console.error('voice reconciliation failed',e instanceof Error?e.name:'unknown')).finally(()=>{voiceRunning=false})},15000);
for(const signal of ['SIGTERM','SIGINT'] as const)process.on(signal,()=>{clearInterval(timer);clearInterval(voiceTimer);realtime.close();server.close(()=>{void pool.end().then(()=>process.exit(0))})});
