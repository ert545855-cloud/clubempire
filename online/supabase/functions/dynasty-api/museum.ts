import {Router} from 'npm:express@5.1.0';
import {z} from 'npm:zod@4.1.12';
import {tx} from './db.ts';
import {GameError} from './sports.ts';
import {metrics,badges} from './achievements.ts';

// Trophy room of a president: league honours, cups, board goals met, records and badges.
const router=Router();
router.get('/community/profiles/:id/museum',async(req,res)=>{
 const viewer=res.locals.user.id,owner=z.string().uuid().parse(req.params.id);
 res.json(await tx(async c=>{
  const {rows:[co]}=await c.query(`SELECT co.id,co.name FROM dynasty.companies co JOIN dynasty.users u ON u.id=co.owner_id
   WHERE co.owner_id=$2 AND NOT u.suspended AND NOT EXISTS(SELECT 1 FROM dynasty.blocks b WHERE (b.blocker_id=$1 AND b.blocked_id=$2) OR (b.blocker_id=$2 AND b.blocked_id=$1))`,[viewer,owner]);
  if(!co)throw new GameError(404,'Profil bulunamadı');
  const {rows:league}=await c.query(`SELECT r.rank,s.sport,s.ends_at,cl.name AS club,cl.crest,coalesce(e.division,cl.division) AS division,
    (SELECT count(*)::int FROM dynasty.competition_entries x WHERE x.season_id=r.season_id AND x.division=coalesce(e.division,cl.division)) AS peers
   FROM dynasty.season_rewards r JOIN dynasty.seasons s ON s.id=r.season_id JOIN dynasty.clubs cl ON cl.id=r.club_id
   LEFT JOIN dynasty.competition_entries e ON e.season_id=r.season_id AND e.club_id=r.club_id
   WHERE cl.company_id=$1 AND r.rank<=3 AND r.amount>0 ORDER BY s.ends_at DESC LIMIT 40`,[co.id]);
  const {rows:cups}=await c.query(`SELECT cu.sport,cu.week_start,cl.name AS club,cl.crest FROM dynasty.cups cu JOIN dynasty.clubs cl ON cl.id=cu.champion_id WHERE cl.company_id=$1 ORDER BY cu.week_start DESC LIMIT 40`,[co.id]);
  const {rows:[board]}=await c.query(`SELECT count(*) FILTER(WHERE g.status='met')::int AS met,count(*) FILTER(WHERE g.status IN ('met','missed'))::int AS total FROM dynasty.board_goals g JOIN dynasty.clubs cl ON cl.id=g.club_id WHERE cl.company_id=$1`,[co.id]);
  const m=await metrics(c,co.id,owner);
  return {company:co.name,league,cups,board,
   records:[{key:'wins',label:'Lig galibiyeti',value:m.wins},{key:'streak',label:'En uzun galibiyet serisi',value:m.streak},{key:'goals',label:'Futbolda atılan gol',value:m.goals},
    {key:'big_buy',label:'En pahalı transfer',value:m.big_buy,money:true},{key:'max_rating',label:'En güçlü oyuncu',value:m.max_rating},{key:'titles',label:'Şampiyonluk',value:m.titles}],
   badges:await badges(c,co.id,40)};
 }));
});
export default router;
