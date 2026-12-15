import type {TeamChemistry} from './team-chemistry.js';
// Authoritative, deterministic compressed football highlight simulation.
// Field units match the mobile renderer. A goal requires physical goal-line crossing.
// Each 3-minute game interval contains a 4.6-second simulated action (not 90 minutes of tracking).
export type PhysicsFrame=number[];
export type FootballTelemetry={side:0|1;possessionSeconds:number;shots:number;onTarget:number;passes:number;completedPasses:number;threat:number;action:'goal'|'save'|'shot'|'pass'|'out';actorSlot:number};
export type MatchAthlete={id:string|null;name:string;position:string;condition:number;rating:number;unavailable?:boolean;shooting?:number;passing?:number;physical?:number};
export type MatchSquad={formation:string;tactic:string;starters:MatchAthlete[];bench:MatchAthlete[];chemistry?:TeamChemistry;setPieces?:{penalty?:string;freeKick?:string;corner?:string}};
export type MatchIncident={kind:'yellow'|'red'|'injury'|'substitution'|'penalty'|'free_kick';side:0|1;slot:number;athlete:MatchAthlete;replacement?:MatchAthlete;manager?:boolean};
export type FootballEvent={contributions?:Record<string,{goals:number;assists:number;saves:number}>;phase:string;home:number;away:number;text:string;frames?:PhysicsFrame[];frameTimes?:number[];frameCuts?:number[];engineVersion?:1|2|3;weather?:{code:number;label:string};setPieces?:{fouls:number[];corners:number[];freeKicks:number[];penalties:number[];penaltiesScored:number[]};telemetry?:FootballTelemetry;lineups?:[MatchSquad,MatchSquad];athlete?:MatchAthlete;incident?:MatchIncident;header?:boolean;dismissed?:number[];condition?:[number,number];telemetryBatch?:FootballTelemetry[];simulation?:'continuous';elapsedSeconds?:number;order?:{side:0|1;tactic:string};playerConditions?:{id:string;condition:number}[]};
type Player={x:number;z:number;vx:number;vz:number;side:number;i:number};
const clamp=(v:number,a:number,b:number)=>Math.max(a,Math.min(b,v)),round=(v:number)=>Math.round(v*100)/100;
function rng(seed:number){let s=seed>>>0;return()=>{s=(Math.imul(s,1664525)+1013904223)>>>0;return s/4294967296}}
const lineup=[[-23.4,0],[-14,-10],[-14,-3.3],[-14,3.3],[-14,10],[-4,-8],[-4,0],[-4,8],[7,-10],[9,0],[7,10]];
export function simulateFootball(homeStrength:number,awayStrength:number,homeTactic:string,awayTactic:string,seed:number,squads?:[MatchSquad,MatchSquad]){
 const random=rng(seed),strength=[clamp(homeStrength,0,100),clamp(awayStrength,0,100)],tactics=[homeTactic,awayTactic];let home=0,away=0;
 const events:FootballEvent[]=[{phase:'0′',home,away,text:'Hakemin düdüğüyle maç başladı.',...(squads?{lineups:squads,dismissed:squads.flatMap((s,i)=>s.starters.flatMap((a,j)=>a.unavailable?[i*11+j]:[]))}:{})}];
 const rulesRandom=rng(seed^0x5d0c1a2b),active=squads?.map(s=>s.starters.map(a=>({...a}))),bench=squads?.map(s=>s.bench.map(a=>({...a}))),dismissed=new Set<number>(),booked=new Set<number>(),subs=[0,0];
 for(const s of [0,1])for(let i=0;i<11;i++)if(active?.[s]?.[i]?.unavailable)dismissed.add(s*11+i);
 const isActive=(s:number,i:number)=>!dismissed.has(s*11+i);
 const avgCondition=(s:number)=>{const a=active?.[s]?.filter((_,i)=>isActive(s,i));return a?.length?round(a.reduce((n,p)=>n+p.condition,0)/a.length):0};
 const record=(minute:number,incident:MatchIncident,text:string)=>events.push({phase:minute+'′',home,away,text,incident,dismissed:[...dismissed],...(active?{condition:[avgCondition(0),avgCondition(1)] as [number,number]}:{})});
 const DT=.05,steps=92;
 for(let minute=3;minute<=90;minute+=3){
 const attack=clamp(.5+(strength[0]-strength[1])/145+(homeTactic==='attack'?.07:homeTactic==='defense'?-.06:0)-(awayTactic==='attack'?.07:awayTactic==='defense'?-.06:0),.12,.88);
 const side:0|1=random()<attack?0:1,dir=side===0?1:-1,def=1-side,sideLabel=side===0?'Ev sahibi':'Deplasman';
 const shooting=random()<.31,header=shooting&&rulesRandom()<.19,passLane=(random()-.5)*15,approach=shooting?12+random()*5:-6+random()*12;
 const players:Player[]=[];
 for(let s=0;s<2;s++)for(let i=0;i<11;i++){const d=s===0?1:-1,[fx,fz]=lineup[i];const shift=i===0?0:(tactics[s]==='attack'?2:tactics[s]==='defense'?-2:0);players.push({x:clamp((fx+shift)*d+(i===0?0:(random()-.5)*2),-24,24),z:clamp(fz+(i===0?0:(random()-.5)*2),-15,15),vx:0,vz:0,side:s,i})}
 const actorSlot=[9,8,10,7,6,5,4,3,2,1,0].find(i=>isActive(side,i))??9;const kicker=players[side*11+actorSlot];kicker.x=approach*dir;kicker.z=passLane;
 const ball={x:kicker.x+.4*dir,z:kicker.z,y:.19,vx:0,vz:0,vy:0};let owner:Player|null=kicker,goal=false,shot=false,save=false,out=false,frames:PhysicsFrame[]=[];
 let contactSlot:number|null=null;let possession=0,passes=0,completedPasses=0,threat=0,onTarget=false;const keeper=players[def*11];keeper.z=clamp(passLane*.15+(random()-.5)*.9,-1.3,1.3);
 const snap=()=>frames.push([round(ball.x),round(ball.y),round(ball.z),...players.flatMap(p=>[round(p.x),round(p.z)])]);
 snap();
 for(let step=1;step<=steps;step++){
 if(!goal&&!out){
 for(const p of players){
 if(!isActive(p.side,p.i))continue;
 const d=p.side===0?1:-1,[fx,fz]=lineup[p.i];let tx=fx*d+ball.x*.22,tz=fz*.9+ball.z*.18;
 if(p.i===0){tx=-d*23.6;tz=clamp(ball.z*.48,-1.55,1.55)}
 else if(p===owner){tx=p.x+d*3;tz=p.z*.78}
 else if(p.side!==side&&p.i===8){tx=ball.x;tz=ball.z}
 else if(p.side===side&&p.i===actorSlot){tx=ball.x-d*.6;tz=ball.z}
 const speed=(1.9+strength[p.side]*.024)*(active?.[p.side]?.[p.i]?(0.7+active[p.side][p.i].condition*.003):1),dx=tx-p.x,dz=tz-p.z,len=Math.hypot(dx,dz)||1;
 const vx=dx/len*Math.min(speed,len*2.4),vz=dz/len*Math.min(speed,len*2.4);p.vx+=clamp(vx-p.vx,-DT*9,DT*9);p.vz+=clamp(vz-p.vz,-DT*9,DT*9);p.x=clamp(p.x+p.vx*DT,-24.5,24.5);p.z=clamp(p.z+p.vz*DT,-15.5,15.5);
 }
 // Resolve inter-player contacts with bounded positional correction.
 for(let i=0;i<players.length;i++)for(let j=i+1;j<players.length;j++){const a=players[i],b=players[j];if(!isActive(a.side,a.i)||!isActive(b.side,b.i))continue;const dx=b.x-a.x,dz=b.z-a.z,d=Math.hypot(dx,dz);if(d>1e-5&&d<.56){if(owner&&a.side!==b.side&&(a===owner||b===owner))contactSlot=(a===owner?b:a).i;const v=(.56-d)*.5/d;a.x=clamp(a.x-dx*v,-24.5,24.5);b.x=clamp(b.x+dx*v,-24.5,24.5);a.z=clamp(a.z-dz*v,-15.5,15.5);b.z=clamp(b.z+dz*v,-15.5,15.5)}}
 if(owner){possession+=DT;ball.x=owner.x+dir*.38;ball.z=owner.z;ball.y=header?(.19+1.35*Math.max(0,1-Math.abs(step-25)/12)):.19;if(step===25){const accurate=clamp(.47+(strength[side]-strength[def])/180,.18,.78),target=shooting?(random()<accurate?(random()-.5)*2.8:(random()<.5?-1:1)*(2.5+random()*4)):clamp(passLane+(random()-.5)*10,-13,13),tx=shooting?dir*26:ball.x+dir*(5+random()*5);const travel=shooting?.85:1.15;ball.vx=(tx-ball.x)/travel;ball.vz=(target-ball.z)/travel;ball.vy=shooting?(header?1.2+random()*.9:2.8+random()*1.1):1.6;if(shooting){const distance=Math.hypot(dir*25-ball.x,ball.z);threat=clamp(.48*Math.exp(-distance/15)*(1-Math.min(.75,Math.abs(ball.z)/20)),.01,.45);onTarget=Math.abs(target)<=1.69}else passes++;owner=null;shot=shooting}}
 else {
 const oldX=ball.x;ball.x+=ball.vx*DT;ball.z+=ball.vz*DT;ball.y+=ball.vy*DT;ball.vy-=9.81*DT;
 if(ball.y<.19){ball.y=.19;ball.vy=Math.abs(ball.vy)>.8?-ball.vy*.28:0;ball.vx*=.976;ball.vz*=.976}else{ball.vx*=.997;ball.vz*=.997}
 // Keeper interception, including height and reach; no arbitrary score injection.
 if(shot&&isActive(def,0)&&Math.abs(ball.x-keeper.x)<.55&&Math.abs(ball.z-keeper.z)<.72&&ball.y<1.7&&dir*ball.vx>0){ball.vx*=-.28;ball.vz+=(random()-.5)*2;ball.vy=1;save=true}
 if(dir*oldX<25&&dir*ball.x>=25&&Math.abs(ball.z)<=1.69&&ball.y<=1.91){goal=true;ball.x=dir*25.35;ball.vx=ball.vz=ball.vy=0;if(side===0)home++;else away++}
 else if(Math.abs(ball.x)>25.4||Math.abs(ball.z)>16.1){out=true;ball.x=clamp(ball.x,-25.5,25.5);ball.z=clamp(ball.z,-16.2,16.2);ball.vx=ball.vz=ball.vy=0}
 // A non-shooting pass can be collected by the nearest player once slowed.
 if(!shot&&!out&&step>35&&Math.hypot(ball.vx,ball.vz)<4){const candidates=players.filter(p=>p.side===side&&isActive(p.side,p.i)&&Math.hypot(p.x-ball.x,p.z-ball.z)<.7);if(candidates.length){owner=candidates[0];if(owner!==kicker)completedPasses=1}}
 }
 }
 if(step%10===0||step===steps)snap();
 }
 const text=goal?'GOL! '+sideLabel+(header?' kafa vuruşuyla':'')+' topu ağlarla buluşturdu.':save?sideLabel+(header?' kafa vuruşu yaptı':' şut çekti')+', kaleci kurtardı.':shot?sideLabel+(header?' kafa vuruşu yaptı':' şut çekti')+', top '+(out?'dışarı çıktı.':'savunma bölgesinde kaldı.'):out?sideLabel+' hücumunda top oyun dışına çıktı.':sideLabel+' paslaşarak pozisyon arıyor.';
 events.push({phase:minute+'′',home,away,text,frames,telemetry:{side,possessionSeconds:round(possession),shots:Number(shot),onTarget:Number(shot&&(goal||save||onTarget)),passes,completedPasses,threat:round(threat),action:goal?'goal':save?'save':shot?'shot':out?'out':'pass',actorSlot},header,dismissed:[...dismissed],...(active?{athlete:{...active[side][actorSlot]},condition:[avgCondition(0),avgCondition(1)] as [number,number]}:{})});
 if(active&&bench){
 for(let s=0;s<2;s++){for(let i=0;i<active[s].length;i++)if(isActive(s,i))active[s][i].condition=Math.max(0,active[s][i].condition-(i===0?0.35:0.8+rulesRandom()*.55))}
 const defending=def as 0|1;
 if(contactSlot!==null&&contactSlot>0&&active[defending][contactSlot]&&rulesRandom()<.32&&dismissed.size<6){
 const key=defending*11+contactSlot,athlete={...active[defending][contactSlot]},red=booked.has(key)||rulesRandom()<.035;
 if(red)dismissed.add(key);else booked.add(key);
 record(minute,{kind:red?'red':'yellow',side:defending,slot:contactSlot,athlete},(defending===0?'Ev sahibi':'Deplasman')+' faul · '+athlete.name+(red?' kırmızı kart':' sarı kart'));
 }
 for(const s of [0,1] as const){const injuredSlot=minute>15&&rulesRandom()<.025?[...active[s].keys()].find(i=>i>0&&isActive(s,i)&&active[s][i].condition<80):undefined;
 if(injuredSlot!==undefined){const a=active[s][injuredSlot];a.condition=Math.max(0,a.condition-20);record(minute,{kind:'injury',side:s,slot:injuredSlot,athlete:{...a}},a.name+' sakatlık yaşadı (maç içi model).')}
 if(subs[s]>=5||!bench[s].length)continue;
 const eligible=active[s].map((a,i)=>({a,i})).filter(v=>v.i>0&&isActive(s,v.i)).sort((a,b)=>a.a.condition-b.a.condition);
 const target=injuredSlot!==undefined?eligible.find(v=>v.i===injuredSlot):minute>=60&&minute%6===0?eligible[0]:undefined;
 if(target&&(injuredSlot!==undefined||target.a.condition<75)){let next=bench[s].findIndex(a=>a.position===target.a.position);if(next<0)next=bench[s].findIndex(a=>a.position!=='GK');if(next>=0){const incoming=bench[s].splice(next,1)[0],outgoing={...target.a};active[s][target.i]=incoming;booked.delete(s*11+target.i);subs[s]++;record(minute,{kind:'substitution',side:s,slot:target.i,athlete:outgoing,replacement:{...incoming}},outgoing.name+' çıktı · '+incoming.name+' oyunda')}}
 }
 }
 if(minute===45)events.push({phase:'45′',home,away,text:'DEVRE ARASI · Takımlar soyunma odasına gidiyor.'});
 }
 events.push({phase:'90′',home,away,text:'MAÇ BİTTİ · Hakem son düdüğü çaldı.'});
 return {home,away,events};
}
