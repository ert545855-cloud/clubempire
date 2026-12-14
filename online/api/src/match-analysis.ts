// Post-match analysis from stored match events: xG, possession, momentum, player ratings,
// heat maps, key moments and a plain-Turkish verdict ("why we won/lost" + what to change).
// Pure: no database, so the same analysis feeds the match screen and generated news.
import type {FootballEvent,MatchAthlete} from './football-physics.js';

type Side=0|1;
const r1=(x:number)=>Math.round(x*10)/10,r2=(x:number)=>Math.round(x*100)/100,clamp=(x:number,a:number,b:number)=>Math.max(a,Math.min(b,x));
const pct=(a:number,b:number)=>a+b>0?Math.round(100*a/(a+b)):50;
const minuteOf=(e:FootballEvent)=>typeof e.elapsedSeconds==='number'?Math.min(90,Math.max(0,e.elapsedSeconds/60)):Number(String(e.phase).replace(/\D/g,''))||0;
const DEFENSIVE=new Set(['GK','CB','LB','RB','DM']);
export const HEAT_COLS=8,HEAT_ROWS=5;

export type PlayerRating={id:string;name:string;side:Side;position:string;rating:number;goals:number;assists:number;saves:number;minutes:number;yellow:boolean;red:boolean;starter:boolean};
export type Moment={minute:number;kind:'goal'|'red'|'penalty'|'injury';side:Side;text:string};
export type Analysis=ReturnType<typeof analyzeMatch>;

/** `finished` should come from the match row; without it the final whistle event is used. */
export function analyzeMatch(events:FootballEvent[],names:[string,string],perspective:Side|null=null,finishedHint?:boolean){
 const lineups=events.find(e=>e.lineups)?.lineups,last=events.at(-1),detailed=!!lineups&&events.some(e=>e.telemetryBatch);
 const score:[number,number]=[last?.home??0,last?.away??0];
 const weather=(events[0]?.weather??last?.weather)??null;
 const finished=finishedHint??!!last?.text?.startsWith('MAÇ BİTTİ');
 if(!detailed)return {available:false as const,score,names,weather,partial:!finished};
 // ---- team stats from per-minute telemetry ----
 const sum=(k:'possessionSeconds'|'shots'|'onTarget'|'passes'|'completedPasses'|'threat')=>[0,1].map(s=>events.reduce((a,e)=>a+(e.telemetryBatch?.[s]?.[k]??0),0)) as [number,number];
 // The engine counts on-target by aim; a goal is always on target, so keep the counts consistent.
 const poss=sum('possessionSeconds'),onTarget=sum('onTarget').map((v,s)=>Math.max(v,score[s])) as [number,number],shots=sum('shots').map((v,s)=>Math.max(v,onTarget[s])) as [number,number],passes=sum('passes'),completed=sum('completedPasses'),xg=sum('threat').map(r2) as [number,number];
 const incidents=events.filter(e=>e.incident);
 const count=(kind:string)=>[0,1].map(s=>incidents.filter(e=>e.incident!.kind===kind&&e.incident!.side===s).length) as [number,number];
 const sp=last?.setPieces;
 const stats={possession:[pct(poss[0],poss[1]),100-pct(poss[0],poss[1])] as [number,number],xg,shots,onTarget,passes,passAccuracy:[0,1].map(s=>passes[s]?Math.round(100*completed[s]/passes[s]):0) as [number,number],
  yellows:count('yellow'),reds:count('red'),fouls:(sp?.fouls??[0,0]) as [number,number],corners:(sp?.corners??[0,0]) as [number,number],penalties:(sp?.penalties??count('penalty')) as [number,number],penaltiesScored:(sp?.penaltiesScored??[0,0]) as [number,number]};
 // ---- momentum: 10-minute buckets ----
 const momentum=Array.from({length:9},(_,i)=>({from:i*10,to:i*10+10,xg:[0,0] as [number,number],possession:[0,0] as [number,number],goals:[0,0] as [number,number]}));
 let prev:[number,number]=[0,0];
 for(const e of events){const b=momentum[Math.min(8,Math.floor(Math.max(0,minuteOf(e)-.001)/10))];
  for(const s of [0,1] as const){b.xg[s]+=e.telemetryBatch?.[s]?.threat??0;b.possession[s]+=e.telemetryBatch?.[s]?.possessionSeconds??0}
  if(e.home>prev[0])b.goals[0]+=e.home-prev[0];if(e.away>prev[1])b.goals[1]+=e.away-prev[1];prev=[e.home,e.away]}
 for(const b of momentum){b.xg=[r2(b.xg[0]),r2(b.xg[1])];const p=pct(b.possession[0],b.possession[1]);b.possession=[p,100-p]}
 // ---- who played where and when ----
 const slotTimeline=[0,1].map(s=>lineups![s].starters.map(a=>[{from:0,athlete:a}] as {from:number;athlete:MatchAthlete}[]));
 for(const e of incidents){const i=e.incident!;if(i.kind==='substitution'&&i.replacement&&slotTimeline[i.side][i.slot])slotTimeline[i.side][i.slot].push({from:minuteOf(e),athlete:i.replacement})}
 const athleteAt=(side:Side,slot:number,minute:number)=>{const t=slotTimeline[side][slot];let cur=t?.[0]?.athlete;for(const x of t??[])if(x.from<=minute)cur=x.athlete;return cur};
 // ---- heat maps from sampled frames (both teams shown attacking to the right) ----
 const heat=new Map<string,number[]>(),team=[new Array(HEAT_COLS*HEAT_ROWS).fill(0),new Array(HEAT_COLS*HEAT_ROWS).fill(0)];
 for(const e of events){if(!e.frames?.length)continue;const minute=minuteOf(e);
  for(const f of e.frames){for(let k=0;k<22;k++){const x=f[3+k*2],z=f[4+k*2];if(typeof x!=='number'||typeof z!=='number')continue;const side=(k<11?0:1) as Side,slot=k%11,dir=side===0?1:-1;
   const col=clamp(Math.floor((x*dir+25)/50*HEAT_COLS),0,HEAT_COLS-1),row=clamp(Math.floor((z+16)/32*HEAT_ROWS),0,HEAT_ROWS-1),cell=row*HEAT_COLS+col;
   if(slot!==0)team[side][cell]++;const a=athleteAt(side,slot,minute);if(a?.id){const h=heat.get(a.id)??new Array(HEAT_COLS*HEAT_ROWS).fill(0);h[cell]++;heat.set(a.id,h)}}}}
 // Square-root scale: one cell where a player stands a lot would otherwise wash out the rest.
 const norm=(h:number[])=>{const m=Math.sqrt(Math.max(1,...h));return h.map(v=>r2(Math.sqrt(v)/m))};
 // The team map leaves the goalkeeper out, so it shows how the outfield shape used the pitch.
 // ---- player ratings ----
 const contributions=last?.contributions??{},end=finished?90:Math.max(1,minuteOf(last!));
 const players:PlayerRating[]=[];
 for(const side of [0,1] as const){
  const conceded=score[1-side],won=score[side]>score[1-side],lost=score[side]<score[1-side];
  const seen=new Map<string,{a:MatchAthlete;from:number;to:number;starter:boolean}>();
  slotTimeline[side].forEach(t=>t.forEach((x,i)=>{if(!x.athlete.id||x.athlete.unavailable)return;seen.set(x.athlete.id,{a:x.athlete,from:x.from,to:t[i+1]?.from??end,starter:i===0})}));
  for(const e of incidents){const i=e.incident!;if(i.side!==side||!i.athlete.id)continue;const p=seen.get(i.athlete.id);if(p&&(i.kind==='red'||(i.kind==='injury'&&!incidents.some(x=>x.incident!.kind==='substitution'&&x.incident!.athlete.id===i.athlete.id))))p.to=Math.min(p.to,minuteOf(e))}
  const actions=new Map<string,number>();for(const e of events)if(e.athlete?.id&&e.telemetry?.side===side)actions.set(e.athlete.id,(actions.get(e.athlete.id)??0)+1);
  for(const [id,p] of seen){
   const c=contributions[id]??{goals:0,assists:0,saves:0},minutes=Math.max(0,Math.round(p.to-p.from)),pos=p.a.position;
   const yellow=incidents.some(e=>e.incident!.kind==='yellow'&&e.incident!.athlete.id===id),red=incidents.some(e=>e.incident!.kind==='red'&&e.incident!.athlete.id===id);
   let r=6.4+c.goals*1.1+c.assists*.7+(pos==='GK'?c.saves*.35-Math.max(0,conceded-1)*.45+(conceded===0?.5:0):0)+(DEFENSIVE.has(pos)&&pos!=='GK'?(conceded===0?.35:-Math.max(0,conceded-1)*.25):0)
    +(won?.3:lost?-.3:0)+Math.min(.6,(actions.get(id)??0)*.04)-(yellow?.4:0)-(red?1.5:0);
   const weight=clamp(minutes/60,.25,1);r=6+(r-6)*weight;
   players.push({id,name:p.a.name,side,position:pos,rating:r1(clamp(r,3,10)),goals:c.goals,assists:c.assists,saves:c.saves,minutes,yellow,red,starter:p.starter});
  }
 }
 players.sort((a,b)=>b.rating-a.rating||b.goals-a.goals||b.minutes-a.minutes);
 const winner:Side|null=score[0]>score[1]?0:score[1]>score[0]?1:null;
 const motm=players.find(p=>winner===null||p.side===winner)??players[0]??null;
 // ---- key moments ----
 const moments:Moment[]=[];prev=[0,0];
 for(const e of events){const minute=Math.max(1,Math.ceil(minuteOf(e)));
  if(e.home>prev[0]||e.away>prev[1]){const side:Side=e.home>prev[0]?0:1;moments.push({minute,kind:'goal',side,text:e.text.replace(/^GOL! (Ev sahibi|Deplasman) · /,'')})}
  prev=[e.home,e.away];const i=e.incident;if(!i)continue;
  if(i.kind==='red')moments.push({minute,kind:'red',side:i.side,text:i.athlete.name+' kırmızı kart gördü'});
  if(i.kind==='penalty')moments.push({minute,kind:'penalty',side:i.side,text:'Penaltı · '+i.athlete.name});
  if(i.kind==='injury')moments.push({minute,kind:'injury',side:i.side,text:i.athlete.name+' sakatlandı'})}
 moments.sort((a,b)=>a.minute-b.minute);
 const verdict=explain({names,score,stats,momentum,players,motm,moments,weather,events,perspective,finished});
 return {available:true as const,partial:!finished,names,score,weather,stats,momentum,players,motm,moments,verdict,
  heat:{cols:HEAT_COLS,rows:HEAT_ROWS,team:[norm(team[0]),norm(team[1])] as [number[],number[]],players:Object.fromEntries([...heat].map(([id,h])=>[id,norm(h)]))}};
}

type Ctx={names:[string,string];score:[number,number];stats:any;momentum:{from:number;to:number;xg:[number,number];possession:[number,number];goals:[number,number]}[];players:PlayerRating[];motm:PlayerRating|null;moments:Moment[];weather:{code:number;label:string}|null;events:FootballEvent[];perspective:Side|null;finished:boolean};
/** Rule-based explanation, ranked by how much each factor decided the game. */
export function explain(c:Ctx){
 const me:Side=c.perspective??(c.score[0]>=c.score[1]?0:1),op=(1-me) as Side,my=c.names[me],their=c.names[op];
 const g=c.score[me],og=c.score[op],x=c.stats.xg[me],ox=c.stats.xg[op],res=g>og?'win':g<og?'loss':'draw',f=(n:number)=>n.toLocaleString('tr-TR',{minimumFractionDigits:1,maximumFractionDigits:1});
 const lines:{weight:number;text:string}[]=[],advice:string[]=[];
 const headline=!c.finished?'Maç sürüyor: '+my+' '+g+'-'+og+' '+their
  :res==='win'?(x>=ox?'Hak edilmiş galibiyet':x+.6<ox?'Verimlilik kazandırdı':'Dişe diş bir galibiyet')
  :res==='loss'?(x>ox+.4?'Şanssız yenilgi: pozisyonlar gole dönmedi':x+.6<ox?'Rakip açık ara daha iyiydi':'Küçük farklar kaybettirdi')
  :(Math.abs(x-ox)<.4?'Dengeli bir beraberlik':x>ox?'Kazanılabilecek maç berabere bitti':'Değerli bir puan');
 // chance quality
 lines.push({weight:Math.abs(x-ox)*2,text:'Pozisyon kalitesi (xG) '+f(x)+' - '+f(ox)+'. '+my+' '+c.stats.shots[me]+' şutun '+c.stats.onTarget[me]+' tanesini çerçeveye gönderdi; rakipte bu '+c.stats.shots[op]+'/'+c.stats.onTarget[op]+'.'});
 // control
 const pm=c.stats.possession[me];
 if(Math.abs(pm-50)>=8)lines.push({weight:Math.abs(pm-50)/12,text:pm>50?'Oyunun kontrolü sendeydi: topa %'+pm+' sahip oldun, pas isabetin %'+c.stats.passAccuracy[me]+'.':'Top çoğunlukla rakipteydi (%'+(100-pm)+'); '+their+' pas isabetinde %'+c.stats.passAccuracy[op]+' ile öndeydi.'});
 // finishing
 const fin=g-x,ofin=og-ox;
 if(fin>=.8)lines.push({weight:fin*1.6,text:'Bitiricilik farkı yarattı: '+f(x)+' xG\'den '+g+' gol çıktı.'});
 if(fin<=-.8){lines.push({weight:-fin*1.6,text:f(x)+' xG üretmene rağmen '+(g?g+' gol':'gol yok')+'; son vuruşlar kötüydü.'});advice.push('Bitirici bir forvet al ya da forvetlerin şut antrenmanını artır.')}
 if(ofin>=.8)lines.push({weight:ofin*1.4,text:their+' '+f(ox)+' xG\'den '+og+' gol buldu; rakip forvetler çok etkiliydi.'});
 // discipline
 const reds=c.moments.filter(m=>m.kind==='red');
 for(const r of reds){const after=c.momentum.filter(b=>b.from>=Math.floor(r.minute/10)*10),xa=after.reduce((a,b)=>a+b.xg[r.side],0),xb=after.reduce((a,b)=>a+b.xg[1-r.side],0);
  lines.push({weight:2.2,text:r.minute+'. dakikadaki kırmızı kart ('+r.text.replace(' kırmızı kart gördü','')+') '+(r.side===me?'takımını 10 kişi bıraktı':'rakibi 10 kişi bıraktı')+'; sonrasında xG '+f(r.side===me?xa:xb)+' - '+f(r.side===me?xb:xa)+'.'});
  if(r.side===me)advice.push('Sert oynayan oyuncuları uyar; kartlı oyuncuyu riskli dakikalarda oyundan al.')}
 if(c.stats.yellows[me]>=4)advice.push(c.stats.yellows[me]+' sarı kart gördün; agresif oyun ceza riskini büyütüyor.');
 // set pieces
 const spGoals=c.moments.filter(m=>m.kind==='goal'&&/penaltıdan|serbest vuruştan|kornerden/.test(m.text));
 if(spGoals.length)lines.push({weight:(Math.abs(g-og)<=1?1.4:.5)*spGoals.length,text:'Duran toplar belirleyiciydi: '+spGoals.map(m=>m.minute+'\' '+m.text).join(', ')+'.'});
 const pens=c.stats.penalties,ps=c.stats.penaltiesScored;
 if(pens[me]>ps[me]){lines.push({weight:1.6,text:'Kaçan penaltı pahalıya patladı.'});advice.push('Penaltı atıcını Roller sekmesinden değiştirmeyi düşün.')}
 // momentum & fatigue
 const late=c.momentum.slice(7),lateMe=late.reduce((a,b)=>a+b.xg[me],0),lateOp=late.reduce((a,b)=>a+b.xg[op],0);
 const cond=c.events.at(-1)?.condition?.[me];
 if(lateOp-lateMe>.6){lines.push({weight:1.3+(lateOp-lateMe),text:'Son 20 dakikada rakip bastırdı (xG '+f(lateMe)+' - '+f(lateOp)+')'+(typeof cond==='number'?'; takımın kondisyonu %'+Math.round(cond)+'\'e düştü':'')+'.'});advice.push('Yorgun oyuncular için 60-70. dakikalarda değişiklik yap; maç öncesi kondisyonu %80\'in üstünde tut.')}
 else if(lateMe-lateOp>.6)lines.push({weight:1.1,text:'Son bölümde baskı sendeydi; değişiklikler ve kondisyon fark yarattı.'});
 // goalkeeper
 const gk=c.players.find(p=>p.side===me&&p.position==='GK'&&p.saves>=4),ogk=c.players.find(p=>p.side===op&&p.position==='GK'&&p.saves>=4);
 if(gk)lines.push({weight:1+gk.saves*.2,text:gk.name+' '+gk.saves+' kurtarışla takımını ayakta tuttu.'});
 if(ogk)lines.push({weight:1+ogk.saves*.2,text:'Rakip kaleci '+ogk.name+' '+ogk.saves+' kurtarış yaptı.'});
 // weather
 if(c.weather&&c.weather.code>=2)lines.push({weight:.8,text:c.weather.label+' havada pas isabeti %'+c.stats.passAccuracy[me]+' - %'+c.stats.passAccuracy[op]+' oldu; zemin oyunu yavaşlattı.'});
 // star
 if(c.motm)lines.push({weight:.9,text:'Maçın oyuncusu: '+c.motm.name+' ('+c.names[c.motm.side]+', '+f(c.motm.rating)+')'+(c.motm.goals?' · '+c.motm.goals+' gol':'')+(c.motm.assists?' · '+c.motm.assists+' asist':'')+'.'});
 // tactical advice from shape
 if(res!=='win'&&pm<45)advice.push('Orta sahaya pas gücü yüksek bir oyuncu ekle ya da Dengeli plana geç; top rakipte kaldı.');
 if(res!=='win'&&x<.8&&c.stats.shots[me]<8)advice.push('Hücumda üretkenlik düşük: Hücum planını ya da kanat oyuncularını dene.');
 if(res==='loss'&&ox>2)advice.push('Savunma çok pozisyon verdi; Savunma planı ve fizik gücü yüksek stoperler yardımcı olur.');
 const reasons=lines.sort((a,b)=>b.weight-a.weight).slice(0,5).map(l=>l.text);
 return {headline,result:res,summary:my+' '+g+'-'+og+' '+their+(c.finished?'':' (maç sürüyor)'),reasons,advice:[...new Set(advice)].slice(0,3)};
}
