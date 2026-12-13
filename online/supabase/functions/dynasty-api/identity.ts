import {Router} from 'npm:express@5.1.0';
import {z} from 'npm:zod@4.1.12';
import {tx} from './db.ts';
import {company,club} from './sports.ts';
import {SPORTS,type Sport} from './game-rules.ts';

const hex=z.string().regex(/^#[0-9a-fA-F]{6}$/);
export const crestSchema=z.object({
 shape:z.enum(['shield','round','classic','diamond','modern']),
 icon:z.enum(['none','star','crown','ball','bolt','tower','anchor','wave','wing','leaf']),
 primary:hex,secondary:hex,accent:hex,
 initials:z.string().trim().max(4).regex(/^[\p{L}\p{N}]*$/u),
 pattern:z.enum(['plain','vertical','diagonal','half','band']),
}).strict();
const side=z.object({pattern:z.enum(['plain','stripes','hoops','halves','sash','pinstripes']),primary:hex,secondary:hex,shorts:hex}).strict();
export const kitSchema=z.object({home:side,away:side}).strict();

const router=Router();
router.post('/sports/:sport/identity',async(req,res)=>{
 const sport=z.enum(SPORTS).parse(req.params.sport);
 const v=z.object({crest:crestSchema.optional(),kit:kitSchema.optional()}).strict().refine(x=>x.crest||x.kit,'Arma ya da forma gerekli').parse(req.body);
 res.json(await tx(async c=>{
  const id=await company(c,res.locals.user.id),cl=await club(c,id,sport as Sport);
  const crest=v.crest?{...v.crest,initials:v.crest.initials.toLocaleUpperCase('tr-TR')}:undefined;
  const {rows:[r]}=await c.query('UPDATE dynasty.clubs SET crest=coalesce($2,crest),kit=coalesce($3,kit) WHERE id=$1 RETURNING crest,kit',[cl.id,crest?JSON.stringify(crest):null,v.kit?JSON.stringify(v.kit):null]);
  return r;
 }));
});
export default router;
