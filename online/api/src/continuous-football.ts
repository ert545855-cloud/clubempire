import type {FootballEvent,FootballTelemetry,MatchAthlete,MatchSquad,MatchIncident,PhysicsFrame} from './football-physics.js';
// Simulated game clock advances through all 5400 regulation seconds.
// State remains continuous except for legal restarts. Client gets sampled frames, not every physics tick.
const DT=.25,END=5400,MAX_X=25,MAX_Z=16;
const clamp=(x:number,a:number,b:number)=>Math.max(a,Math.min(b,x)),round=(x:number)=>Math.round(x*100)/100;
const rng=(seed:number)=>{let v=seed>>>0;return()=>{v=(Math.imul(v,1664525)+1013904223)>>>0;return v/4294967296}};
type Side=0|1;
type P={side:Side;slot:number;athlete:MatchAthlete;x:number;z:number;vx:number;vz:number;active:boolean;yellow:boolean};
type Ball={x:number;z:number;y:number;vx:number;vz:number;vy:number};
const formations:Record<string,number[][]>={'4-3-3':[[-23,0],[-14,-11],[-15,-4],[-15,4],[-14,11],[-6,0],[-2,-5],[-2,5],[10,-10],[12,0],[10,10]],'4-4-2':[[-23,0],[-14,-11],[-15,-4],[-15,4],[-14,11],[-3,-11],[-4,-4],[-4,4],[-3,11],[11,-4],[11,4]],'3-5-2':[[-23,0],[-15,-9],[-16,0],[-15,9],[-4,-12],[-7,0],[-2,-4],[-2,4],[-4,12],[11,-4],[11,4]]};
const blank=(side:Side):FootballTelemetry=>({side,possessionSeconds:0,shots:0,onTarget:0,passes:0,completedPasses:0,threat:0,action:'pass',actorSlot:0});
/** A touchline decision by a manager: from `clock` (match seconds) on, use this tactic and/or make these substitutions. */
export type MatchOrder={clock:number;side:Side;tactic?:string;subs?:{slot:number;athleteId:string}[]};
export const MAX_SUBS=5;
export const FOOTBALL_ENGINE_VERSION=2 as const;
export function simulateContinuousFootball(homeStrength:number,awayStrength:number,seed:number,squads:[MatchSquad,MatchSquad],orders:MatchOrder[]=[],engineVersion:1|2=FOOTBALL_ENGINE_VERSION){
 const improved=engineVersion===2;
 const tactics=[squads[0].tactic,squads[1].tactic],pending=[...orders].sort((a,b)=>a.clock-b.clock);
 const random=rng(seed),strength=[clamp(homeStrength,0,100),clamp(awayStrength,0,100)],bench=squads.map(s=>s.bench.map(a=>({...a}))),subs=[0,0],spent=new Map<string,number>();
 const people:P[]=squads.flatMap((s,i)=>s.starters.map((a,slot)=>{const [x,z]=(formations[s.formation]??formations['4-3-3'])[slot];return {side:i as Side,slot,athlete:{...a},x:x*(i===0?1:-1),z,vx:0,vz:0,active:!a.unavailable,yellow:false}}));
 let home=0,away=0,decision=0,clock=0,restartAt=0,header=false;
 const state:{owner:P|null;release:P|null;passTarget:P|null;flight:'pass'|'shot'|null}={owner:null,release:null,passTarget:null,flight:null};
 let lastActor:P|null=null,lastAction:FootballTelemetry['action']='pass',lastHeader=false,lastText='Takımlar pas bağlantısı arıyor.',lastGoal:P|null=null,shotTarget=false;
 const ball:Ball={x:0,z:0,y:.19,vx:0,vz:0,vy:0};
 let metrics:[FootballTelemetry,FootballTelemetry]=[blank(0),blank(1)],frames:PhysicsFrame[]=[],frameTimes:number[]=[],frameCuts:number[]=[],cutNext=false;
 const events:FootballEvent[]=[{phase:'0′',home,away,text:'Hakemin düdüğüyle maç başladı.',lineups:squads,simulation:'continuous',elapsedSeconds:0,...(improved?{engineVersion,dismissed:people.filter(p=>!p.active).map(p=>p.side*11+p.slot)}:{})}];
 const sideName=(s:Side)=>s===0?'Ev sahibi':'Deplasman';
 const dismissed=()=>people.filter(p=>!p.active).map(p=>p.side*11+p.slot);
 const mean=(s:Side)=>{const list=people.filter(p=>p.side===s&&p.active);return list.length?round(list.reduce((a,p)=>a+p.athlete.condition,0)/list.length):0};
 const snapshot=()=>[round(ball.x),round(ball.y),round(ball.z),...people.flatMap(p=>[round(p.x),round(p.z)])];
 // Additional capture is presentation-only; never consume RNG or change the old live-engine outcome.
 const capture=()=>{if(improved){if(frameTimes.at(-1)===clock&&!cutNext){frames[frames.length-1]=snapshot();return}if(cutNext&&frames.length)frameCuts.push(frames.length);frameTimes.push(round(clock));cutNext=false}frames.push(snapshot())};
 const restartFrames=()=>{frames=[];frameTimes=[];frameCuts=[];cutNext=false;capture()};
 const remember=(p:P)=>{if(p.athlete.id)spent.set(p.athlete.id,p.athlete.condition)};
 const pushIncident=(incident:MatchIncident,text:string)=>events.push({phase:Math.ceil(clock/60)+'′',home,away,text,incident,simulation:'continuous',elapsedSeconds:clock,dismissed:dismissed(),condition:[mean(0),mean(1)]});
 const contributions:NonNullable<FootballEvent['contributions']>={};
 let assistFor:string|null=null,passer:string|null=null;
 const credit=(id:string|null,kind:'goals'|'assists'|'saves')=>{if(id)(contributions[id]??={goals:0,assists:0,saves:0})[kind]++};
 const reset=(side:Side,x=0,z=0,full=false)=>{if(improved)cutNext=true;assistFor=passer=null;if(full)for(const p of people){const [px,pz]=(formations[squads[p.side].formation]??formations['4-3-3'])[p.slot];p.x=px*(p.side===0?1:-1);p.z=pz;p.vx=p.vz=0}
 const candidates=people.filter(p=>p.side===side&&p.active&&p.slot!==0);const p=(candidates.length?candidates:people.filter(p=>p.side===side&&p.active)).sort((a,b)=>Math.hypot(a.x-x,a.z-z)-Math.hypot(b.x-x,b.z-z))[0];state.owner=p??null;if(p){p.x=clamp(x,-24.4,24.4);p.z=clamp(z,-15.4,15.4)}Object.assign(ball,{x,y:.19,z,vx:0,vz:0,vy:0});state.release=null;state.passTarget=null;state.flight=null;restartAt=clock+2;decision=clock+3+random()*5;};
 const attach=(p:P)=>{assistFor=passer=null;if(state.flight==='pass'&&state.release&&p.side===state.release.side&&p!==state.release){metrics[p.side].completedPasses++;passer=state.release.athlete.id;assistFor=p.athlete.id;}state.owner=p;state.flight=null;state.release=null;state.passTarget=null;decision=clock+2+random()*7;ball.vx=ball.vz=ball.vy=0;ball.y=.19};
 const minuteEvent=()=>{const actor=lastGoal??lastActor,action=lastGoal?'goal':lastAction;const e:FootballEvent={phase:Math.ceil(clock/60)+'′',home,away,text:lastGoal?'GOL! '+sideName(lastGoal.side)+' · '+lastGoal.athlete.name:lastText,frames,...(improved?{frameTimes,frameCuts,engineVersion}:{}),telemetryBatch:metrics.map(m=>({...m,possessionSeconds:round(m.possessionSeconds),threat:round(m.threat)})),simulation:'continuous',elapsedSeconds:clock,dismissed:dismissed(),condition:[mean(0),mean(1)]};
 if(actor){e.athlete={...actor.athlete};e.telemetry={...blank(actor.side),action,actorSlot:actor.slot};e.header=lastHeader;}events.push(e);metrics=[blank(0),blank(1)];restartFrames();lastGoal=null;lastActor=null;lastAction='pass';lastHeader=false;lastText='Oyun devam ediyor.'};
 reset(0,0,0,true);capture();
 // Orders never touch the random generator, so everything before an order is identical with or without it.
 const applyOrder=(o:MatchOrder)=>{
  const side=o.side;
  if(o.tactic&&o.tactic!==tactics[side]){tactics[side]=o.tactic;events.push({phase:Math.ceil(clock/60)+'′',home,away,text:sideName(side)+' taktik değiştirdi: '+(({attack:'Hücum',defense:'Savunma',balanced:'Dengeli'} as Record<string,string>)[o.tactic]??o.tactic)+'.',simulation:'continuous',elapsedSeconds:clock,order:{side,tactic:o.tactic}})}
  for(const sub of o.subs??[]){
   const p=people.find(x=>x.side===side&&x.slot===sub.slot),ix=bench[side].findIndex(a=>a.id===sub.athleteId);
   if(!p||!p.active||ix<0||subs[side]>=MAX_SUBS)continue;
   const old={...p.athlete};remember(p);const replacement=bench[side].splice(ix,1)[0];p.athlete=replacement;p.yellow=false;subs[side]++;
   pushIncident({kind:'substitution',side,slot:p.slot,athlete:old,replacement:{...replacement},manager:true},'Teknik direktör kararı: '+old.name+' çıktı · '+replacement.name+' girdi.');
  }
 };
 for(let tick=1;tick<=END/DT;tick++){
 clock=tick*DT;const shotWasFlying=state.flight==='shot';
 while(pending.length&&pending[0].clock<=clock)applyOrder(pending.shift()!);
 if(clock>=restartAt){
 const target=(state.owner??state.passTarget) as P|null;const pressing:P[]=[],nearest=[Infinity,Infinity];
 // Only the nearest active outfield player on each team can press.
 for(const p of people){
  if(!p.active||p.slot===0)continue;
  const distance=Math.hypot(p.x-ball.x,p.z-ball.z);
  if(distance<nearest[p.side]){pressing[p.side]=p;nearest[p.side]=distance}
 }
 for(const p of people){if(!p.active)continue;const dir=p.side===0?1:-1,[fx,fz]=(formations[squads[p.side].formation]??formations['4-3-3'])[p.slot];let tx=fx*dir+ball.x*.32,tz=fz*.9+ball.z*.22;
 const tactic=tactics[p.side];tx+=dir*(tactic==='attack'?2:tactic==='defense'?-2:0);
 if(p.slot===0){tx=-dir*23.7;tz=clamp(ball.z*.32,-1.65,1.65)}
 else if(p===state.owner){tx=dir*23;tz=clamp(p.z*.91,-12,12)}
 else if(p===state.passTarget){tx=ball.x+ball.vx*.4;tz=ball.z+ball.vz*.4}
 else if(p===pressing[p.side]&&(!state.owner||state.owner.side!==p.side)){tx=ball.x;tz=ball.z}
 else if(target&&target.side===p.side){tx+=dir*2}
 // Wide players offer passing lanes; backs hold shape, and only the nearest player presses.
 if(improved&&p.slot!==0&&p!==state.owner&&p!==state.passTarget&&p!==pressing[p.side]){
  const own=target?.side===p.side,wide=Math.abs(fz)>=8,progress=clamp(ball.x*dir/25,-1,1);
  if(own){tz=clamp(fz*(wide?1.15:1.02)+ball.z*.16,-14.5,14.5);tx+=dir*(fx>5?2.8:fx<-10?-.8:1.2)*(tactic==='attack'?1.3:tactic==='defense'?.6:1);if(fx>5&&progress>.3)tx=Math.min(22.7,Math.max(-22.7,tx));}
  else{tz=clamp(fz*.82+ball.z*.25,-14,14);if(fx<-10)tx=clamp(tx-dir*1.3,-22,22);}
 }
 const dx=tx-p.x,dz=tz-p.z,len=Math.hypot(dx,dz)||1,pace=(2.1+p.athlete.rating*.017)*(.65+p.athlete.condition*.0035)*(improved?clamp(1+(strength[p.side]-strength[1-p.side])*.0015,.92,1.08):1),v=Math.min(pace,len*1.6);
 p.vx+=clamp(dx/len*v-p.vx,-DT*6,DT*6);p.vz+=clamp(dz/len*v-p.vz,-DT*6,DT*6);p.x=clamp(p.x+p.vx*DT,-24.6,24.6);p.z=clamp(p.z+p.vz*DT,-15.6,15.6);
 p.athlete.condition=Math.max(20,p.athlete.condition-(Math.hypot(p.vx,p.vz)/pace)*DT*.0035);
 }
 for(let i=0;i<people.length;i++)for(let j=i+1;j<people.length;j++){const a=people[i],b=people[j];if(!a.active||!b.active)continue;const dx=b.x-a.x;if(Math.abs(dx)>=.55)continue;const dz=b.z-a.z;if(Math.abs(dz)>=.55)continue;const d=Math.hypot(dx,dz);if(d>0.0001&&d<.55){const correction=(.55-d)*.5/d;a.x=clamp(a.x-dx*correction,-24.6,24.6);b.x=clamp(b.x+dx*correction,-24.6,24.6);a.z=clamp(a.z-dz*correction,-15.6,15.6);b.z=clamp(b.z+dz*correction,-15.6,15.6)}}
 const currentOwner=state.owner as P|null;if(currentOwner){const p=currentOwner,dir=p.side===0?1:-1,m=metrics[p.side];m.possessionSeconds+=DT;ball.x=clamp(p.x+dir*.35,-24.8,24.8);ball.z=p.z;ball.y=.19;
 const challenger=pressing[1-p.side];
 if(challenger&&Math.hypot(challenger.x-p.x,challenger.z-p.z)<.8&&clock>=decision-1&&random()<.13){
 if(random()<.09&&challenger.slot!==0){const red=challenger.yellow||random()<.025;if(red)challenger.active=false;else challenger.yellow=true;pushIncident({kind:red?'red':'yellow',side:challenger.side,slot:challenger.slot,athlete:{...challenger.athlete}},challenger.athlete.name+(red?' kırmızı kart':' sarı kart'));decision=clock+2;}
 else {attach(challenger);}
 }else if(clock>=decision){
 const distance=Math.hypot(dir*25-p.x,p.z),canShoot=distance<16&&p.slot!==0,pressure=improved?people.filter(q=>q.active&&q.side!==p.side).reduce((d,q)=>Math.min(d,Math.hypot(p.x-q.x,p.z-q.z)),8):0,
 shotChance=improved?clamp((.018+(16-distance)*.004)*(1-Math.min(.65,Math.abs(p.z)/21))*(.72+Math.min(4,pressure)*.12)*(tactics[p.side]==='attack'?1.18:tactics[p.side]==='defense'?.82:1),.012,.085):clamp(.015+(16-distance)*.002,.015,.045),
 shoot=canShoot&&random()<shotChance;
 if(shoot){const accuracy=clamp(.32+(p.athlete.rating-60)/350+(strength[p.side]-strength[1-p.side])/350+(improved?clamp((pressure-1.5)*.035,-.06,.07)-Math.abs(p.z)*.006:0),.18,.60);shotTarget=random()<accuracy;const goalZ=shotTarget?(random()-.5)*2.65:(random()<.5?-1:1)*(2.1+random()*4.8);header=random()<.1;ball.y=header?1.65:.19;const travel=clamp(distance/16,.3,1.1);ball.vx=(dir*26-ball.x)/travel;ball.vz=(goalZ-ball.z)/travel;ball.vy=header?-.3:1.2+random()*2.2;m.shots++;m.onTarget+=Number(shotTarget);m.threat+=clamp(.42*Math.exp(-distance/12)*(1-Math.min(.8,Math.abs(p.z)/19)),.005,.4);state.flight='shot';lastActor=p;lastAction='shot';lastHeader=header;lastText=sideName(p.side)+(header?' kafa vuruşu':' şut')+' denedi.';state.release=p;state.owner=null;state.passTarget=null;if(improved)capture();
 }else{const options=people.filter(q=>q.active&&q.side===p.side&&q!==p&&q.slot!==0&&Math.hypot(q.x-p.x,q.z-p.z)<22).map(q=>{const base=(q.x-p.x)*dir*.7-Math.abs(q.z-p.z)*.18+random()*8;if(!improved)return {q,score:base};
 const dx=q.x-p.x,dz=q.z-p.z,d2=dx*dx+dz*dz||1;
 let clearance=6,space=6;for(const o of people)if(o.active&&o.side!==p.side){const k=clamp(((o.x-p.x)*dx+(o.z-p.z)*dz)/d2,0,1);if(k>.1&&k<.95)clearance=Math.min(clearance,Math.hypot(o.x-p.x-k*dx,o.z-p.z-k*dz));space=Math.min(space,Math.hypot(o.x-q.x,o.z-q.z))}
 const score=base+Math.min(4,clearance)*1.7+Math.min(4,space)*.8-Math.sqrt(d2)*.12+(tactics[p.side]==='defense'?-(dx*dir)*.16:tactics[p.side]==='attack'?(dx*dir)*.12:0);
 return {q,score}}).sort((a,b)=>b.score-a.score);
 const q=options[0]?.q;if(q){const d=Math.hypot(q.x-p.x,q.z-p.z),travel=clamp(d/9,.4,2.5);ball.vx=(q.x+q.vx*.2-ball.x)/travel;ball.vz=(q.z+q.vz*.2-ball.z)/travel;ball.vy=.6;state.passTarget=q;state.release=p;state.flight='pass';m.passes++;lastActor=p;if(!lastGoal){lastAction='pass';lastHeader=false;lastText=sideName(p.side)+' paslarla ilerliyor.'}state.owner=null;}else decision=clock+3;}
 }
 }else{
 const ox=ball.x,oz=ball.z;ball.x+=ball.vx*DT;ball.z+=ball.vz*DT;ball.y+=ball.vy*DT;ball.vy-=9.81*DT;
 if(ball.y<.19){ball.y=.19;ball.vy=Math.abs(ball.vy)>1?-ball.vy*.25:0;ball.vx*=.92;ball.vz*=.92;}
 const crossed=Math.abs(ball.x)>=25&&Math.abs(ox)<25,ratio=crossed?(Math.sign(ball.x)*25-ox)/(ball.x-ox):0,crossZ=oz+(ball.z-oz)*ratio;
 const shooter=state.release as P|null,shootSide=shooter?.side;
 // A fast shot can cross the keeper and goal line within the same physics step.
 const keeper=state.flight==='shot'&&shooter?people.find(p=>p.active&&p.slot===0&&p.side!==shooter.side):null;
 const reachAt=keeper&&ox!==ball.x?(keeper.x-ox)/(ball.x-ox):-1;
 if(keeper&&shooter&&reachAt>=0&&reachAt<=1&&ball.y<1.85&&
    Math.abs(oz+(ball.z-oz)*reachAt-keeper.z)<1.25&&random()<clamp(.74+(keeper.athlete.rating-shooter.athlete.rating)/150,.45,.92)){
  credit(keeper.athlete.id,'saves');lastAction='save';lastActor=shooter;lastHeader=header;
  lastText=sideName(shooter.side)+' şutunda kaleci kurtardı.';
  ball.x=keeper.x;ball.z=keeper.z;attach(keeper);
 }
 else if(crossed&&Math.abs(crossZ)<=1.69&&ball.y<=1.91&&state.flight==='shot'&&shooter&&Math.sign(ball.x)===(shooter.side===0?1:-1)){
 if(shooter.side===0)home++;else away++;credit(shooter.athlete.id,'goals');if(assistFor===shooter.athlete.id)credit(passer,'assists');lastGoal=shooter;lastActor=shooter;lastAction='goal';lastHeader=header;lastText='GOL! '+sideName(shooter.side)+' · '+shooter.athlete.name;ball.x=Math.sign(ball.x)*25.35;ball.z=crossZ;capture();minuteEvent();reset((1-shooter.side) as Side,0,0,true);restartFrames();}
 else if(Math.abs(ball.x)>25.1||Math.abs(ball.z)>16.1){const restartSide=(1-(shootSide??0)) as Side;reset(restartSide,clamp(ball.x,-24.3,24.3),clamp(ball.z,-15.3,15.3));}
 else{
 const candidates=people.filter(p=>p.active&&p!==state.release&&ball.y<(p.slot===0?1.7:.75)).map(p=>({p,d:Math.hypot(p.x-ball.x,p.z-ball.z)})).filter(v=>v.d<(v.p.slot===0?1.05:.82)).sort((a,b)=>a.d-b.d);
 const hit=candidates[0]?.p;if(hit){if(state.flight==='shot'&&hit.slot===0&&shooter&&hit.side!==shooter.side){credit(hit.athlete.id,'saves');lastAction='save';lastActor=shooter;lastHeader=header;lastText=sideName(shooter.side)+' şutunda kaleci kurtardı.';}attach(hit);}
 else if(Math.hypot(ball.vx,ball.vz)<.6&&ball.y<.4){const nearest=people.filter(p=>p.active).sort((a,b)=>Math.hypot(a.x-ball.x,a.z-ball.z)-Math.hypot(b.x-ball.x,b.z-ball.z))[0];if(nearest&&Math.hypot(nearest.x-ball.x,nearest.z-ball.z)<1.3)attach(nearest);else if(clock%8===0&&nearest)reset(nearest.side,ball.x,ball.z);}
 }
 }
 }
 if(tick%240===0){for(const side of [0,1] as const){
 const active=people.filter(p=>p.side===side&&p.active&&p.slot!==0).sort((a,b)=>a.athlete.condition-b.athlete.condition);
 const low=active[0];if(!low)continue;let injured=false;
 if(clock>900&&random()<.007&&low.athlete.condition<85){injured=true;low.athlete.condition=Math.max(20,low.athlete.condition-18);pushIncident({kind:'injury',side,slot:low.slot,athlete:{...low.athlete}},low.athlete.name+' sakatlık yaşadı.');}
 if((injured||clock>=3300&&clock%300===0&&low.athlete.condition<82)&&subs[side]<5&&bench[side].length){let ix=bench[side].findIndex(a=>a.position===low.athlete.position);if(ix<0)ix=bench[side].findIndex(a=>a.position!=='GK');if(ix>=0){const old={...low.athlete};remember(low);const replacement=bench[side].splice(ix,1)[0];low.athlete=replacement;low.yellow=false;subs[side]++;pushIncident({kind:'substitution',side,slot:low.slot,athlete:old,replacement:{...replacement}},old.name+' çıktı · '+replacement.name+' oyunda');}}
 else if(injured){remember(low);low.active=false;if(state.owner===low)state.owner=null;}
 }}
 if(improved?(tick%10===0||state.flight==='shot'||shotWasFlying||cutNext):tick%20===0)capture();
 if(tick%240===0){if(frames.length>1)minuteEvent();if(clock===2700){events.push({phase:'45′',home,away,text:'DEVRE ARASI',simulation:'continuous',elapsedSeconds:clock});reset(1,0,0,true);restartFrames();}}
 }
 for(const p of people)remember(p);
 events.push({phase:'90′',home,away,text:'MAÇ BİTTİ · Hakem son düdüğü çaldı.',simulation:'continuous',elapsedSeconds:END,condition:[mean(0),mean(1)],dismissed:dismissed(),contributions,playerConditions:[...spent].map(([id,condition])=>({id,condition:round(condition)}))});
 return {home,away,events};
}
