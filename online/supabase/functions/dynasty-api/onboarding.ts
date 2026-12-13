import type pg from 'npm:pg@8.16.3';
import {Router} from 'npm:express@5.1.0';
import {z} from 'npm:zod@4.1.12';
import {tx} from './db.ts';

// First-run guide: six steps, each done when the game data shows it, so a player who already did
// something never has to repeat it and the guide resumes where he left off on any device.
export type Step={key:string;title:string;body:string;page:string;tab?:string;target:string};
export const STEPS:Step[]=[
 {key:'club',title:'Kulübünü kur',body:'Futbol branşını aç ve kulübüne bir ad ver. Başlangıç kadrosu ve beş temel tesis hazır gelir.',page:'Branş:football',tab:'Genel',target:'found-club'},
 {key:'lineup',title:'İlk 11\'ini kur',body:'Taktik sekmesinde dizilişini seç; "En iyi 11\'i diz" ile başla, istersen mevkilere dokunup değiştir ve kaydet.',page:'Branş:football',tab:'Taktik',target:'save-lineup'},
 {key:'pack',title:'İlk kart paketini aç',body:'Market\'ten bir oyuncu paketi aç; gelen kart doğrudan kadrona katılır.',page:'Market',target:'open-pack'},
 {key:'match',title:'İlk maçını oyna',body:'Dostluk sekmesinde bir hazırlık maçı oyna. Maç sunucuda oynanır; sonucu ve anlatımı hemen görürsün.',page:'Branş:football',tab:'Dostluk',target:'play-practice'},
 {key:'training',title:'Antrenman ve tesisler',body:'Kadro sekmesinde bir oyuncuyu antrenmana gönder ya da Tesisler\'den bir tesisi geliştir.',page:'Branş:football',tab:'Kadro',target:'train'},
 {key:'daily',title:'Günlük ödülünü al',body:'Her gün giriş ödülünü al; 7 gün üst üste gelirsen en büyük ödül seni bekler.',page:'Ana Sayfa',target:'daily-reward'},
];
export const GUIDE_GOLD=50;

export async function progress(c:pg.PoolClient,userId:string){
 const {rows:[r]}=await c.query(`WITH co AS (SELECT id FROM dynasty.companies WHERE owner_id=$1), my AS (SELECT id FROM dynasty.clubs WHERE company_id IN (SELECT id FROM co))
  SELECT EXISTS(SELECT 1 FROM my) AS club,
   EXISTS(SELECT 1 FROM dynasty.lineups WHERE club_id IN (SELECT id FROM my)) AS lineup,
   EXISTS(SELECT 1 FROM dynasty.financial_ledger WHERE company_id IN (SELECT id FROM co) AND kind='card_pack') OR EXISTS(SELECT 1 FROM dynasty.athletes WHERE club_id IN (SELECT id FROM my) AND card_rarity<>'standard') AS pack,
   EXISTS(SELECT 1 FROM dynasty.practice_matches WHERE club_id IN (SELECT id FROM my)) OR EXISTS(SELECT 1 FROM dynasty.matches WHERE status='finished' AND (home_id IN (SELECT id FROM my) OR away_id IN (SELECT id FROM my))) AS match,
   EXISTS(SELECT 1 FROM dynasty.training_sessions WHERE club_id IN (SELECT id FROM my)) OR EXISTS(SELECT 1 FROM dynasty.timed_training WHERE company_id IN (SELECT id FROM co)) OR EXISTS(SELECT 1 FROM dynasty.facility_upgrades u JOIN dynasty.company_facilities f ON f.id=u.facility_id WHERE f.club_id IN (SELECT id FROM my)) AS training,
   EXISTS(SELECT 1 FROM dynasty.daily_logins WHERE company_id IN (SELECT id FROM co)) AS daily,
   (SELECT id FROM co) AS company_id`,[userId]);
 return r as Record<string,boolean>&{company_id:string|null};
}

const router=Router();
async function state(c:pg.PoolClient,userId:string){
 const p=await progress(c,userId);
 const {rows:[o]}=await c.query('SELECT skipped_at,completed_at FROM dynasty.onboarding WHERE user_id=$1',[userId]);
 const steps=STEPS.map(s=>({...s,done:!!p[s.key]}));
 const current=steps.findIndex(s=>!s.done);
 let completed=o?.completed_at??null,rewarded=false;
 if(current<0&&!completed&&p.company_id){
  // All six done: the guide closes for good and pays its gold once.
  await c.query('INSERT INTO dynasty.onboarding(user_id,completed_at) VALUES($1,clock_timestamp()) ON CONFLICT(user_id) DO UPDATE SET completed_at=coalesce(dynasty.onboarding.completed_at,clock_timestamp())',[userId]);
  const {rowCount}=await c.query("INSERT INTO dynasty.reward_claims(company_id,code,period,gold) VALUES($1,'onboarding','all',$2) ON CONFLICT DO NOTHING",[p.company_id,GUIDE_GOLD]);
  if(rowCount){await c.query('UPDATE dynasty.company_finances SET gold=gold+$2 WHERE company_id=$1',[p.company_id,GUIDE_GOLD]);rewarded=true}
  completed=new Date().toISOString();
 }
 return {steps,current:current<0?null:current,done:steps.filter(s=>s.done).length,total:steps.length,skipped:!!o?.skipped_at&&!completed,completed:!!completed,rewarded,gold:GUIDE_GOLD,
  visible:!completed&&!o?.skipped_at&&!!p.company_id};
}
router.get('/onboarding',async(_req,res)=>res.json(await tx(c=>state(c,res.locals.user.id))));
router.post('/onboarding/skip',async(req,res)=>{z.object({}).strict().parse(req.body);res.json(await tx(async c=>{await c.query('INSERT INTO dynasty.onboarding(user_id,skipped_at) VALUES($1,clock_timestamp()) ON CONFLICT(user_id) DO UPDATE SET skipped_at=clock_timestamp()',[res.locals.user.id]);return state(c,res.locals.user.id)}))});
router.post('/onboarding/restart',async(req,res)=>{z.object({}).strict().parse(req.body);res.json(await tx(async c=>{await c.query('UPDATE dynasty.onboarding SET skipped_at=NULL WHERE user_id=$1 AND completed_at IS NULL',[res.locals.user.id]);return state(c,res.locals.user.id)}))});
export default router;
