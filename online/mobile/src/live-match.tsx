// Live match screen: 2D pitch drawn from the engine's frames, running commentary, and the touchline
// (tactics and substitutions) for the manager's own team while the match is live.
import React,{useCallback,useEffect,useMemo,useState,useRef} from 'react';
import {ActivityIndicator,ImageBackground,Modal,Pressable,ScrollView,StyleSheet,Text,View,useWindowDimensions} from 'react-native';
import {ART} from './visuals';
import {ChipTabs,Icon,Panel,SectionHead,T} from './ui-kit';
import {MatchAnalysisView} from './match-analysis-view';
import Svg,{Circle,G,Line,Rect,Defs,LinearGradient,RadialGradient,Stop,Path,Polyline,Ellipse,Text as SvgText} from 'react-native-svg';
import {clockedTimeline,sampleTimeline} from './match-trace';
import {LiveMatchScene} from './scene-screen';
import {CrestView,defaultCrest,defaultKit,matchColors,onColor,type Crest,type Kit} from './club-identity';

type Request=<T>(path:string,token?:string,body?:object)=>Promise<T>;
type Athlete={id:string|null;name:string;position:string;condition:number;rating:number;unavailable?:boolean};
type Squad={formation:string;tactic:string;starters:Athlete[];bench:Athlete[]};
type Incident={kind:'yellow'|'red'|'injury'|'substitution';side:0|1;slot:number;athlete:Athlete;replacement?:Athlete;manager?:boolean};
type Telemetry={side:0|1;possessionSeconds:number;shots:number;onTarget:number;passes:number;completedPasses:number;threat:number};
export type LiveEvent={telemetry?:Telemetry;telemetryBatch?:Telemetry[];phase:string;home:number;away:number;text:string;frames?:number[][];frameTimes?:number[];frameCuts?:number[];simulation?:string;lineups?:[Squad,Squad];incident?:Incident;elapsedSeconds?:number;dismissed?:number[];condition?:[number,number];order?:{side:0|1;tactic:string}};
type Order={clock:number;side:0|1;tactic?:string;subs?:{slot:number;athleteId:string}[]};
export type LiveMatchData={sport?:string;home_crest?:Crest|null;away_crest?:Crest|null;home_kit?:Kit|null;away_kit?:Kit|null;id:string;kind:'league'|'friendly';status:'scheduled'|'live'|'finished';home_name:string;away_name:string;my_side:0|1;clock:number;live_seconds:number;
 home_score:number|null;away_score:number|null;events:LiveEvent[];can_order:boolean;orders_left:number;pending:Order[];subs_used:number};

export const TACTICS:[string,string][]=[['attack','Hücum'],['balanced','Dengeli'],['defense','Savunma']];
const tacticName=(t:string)=>TACTICS.find(x=>x[0]===t)?.[1]??t;
const HOME='#36b8e4',AWAY='#e0b975',GOLD='#f0d38c';
const MAX_SUBS=5;

/** Who is on the pitch for one side after the revealed events: substitutions replace a slot, red cards and injuries without a change empty it. */
export function sideState(events:LiveEvent[],side:0|1){
 const lineups=events.find(e=>e.lineups)?.lineups;
 if(!lineups)return null;
 const onPitch:(Athlete|null)[]=lineups[side].starters.map(a=>a.unavailable?null:a);
 const came=new Set<string>();let tactic=lineups[side].tactic,subs=0;
 for(const e of events){
  const i=e.incident;
  if(i&&i.side===side&&i.kind==='substitution'&&i.replacement){onPitch[i.slot]=i.replacement;if(i.replacement.id)came.add(i.replacement.id);subs++}
  if(i&&i.side===side&&i.kind==='red')onPitch[i.slot]=null;
  if(e.order&&e.order.side===side)tactic=e.order.tactic;
 }
 const gone=new Set((events.filter(e=>e.dismissed).at(-1)?.dismissed??[]).filter(n=>Math.floor(n/11)===side).map(n=>n%11));
 for(const slot of gone)onPitch[slot]=null;
 const bench=lineups[side].bench.filter(a=>a.id&&!came.has(a.id));
 return {onPitch,bench,tactic,subs,formation:lineups[side].formation};
}

const clip=(n:number,a:number,b:number)=>Math.max(a,Math.min(b,n));
export const Pitch2D=React.memo(function Pitch2D({frame,width,mySide,teams,dismissed=[],trail=[],colors=[HOME,AWAY]}:{frame?:number[];width:number;mySide:0|1;teams?:[ReturnType<typeof sideState>,ReturnType<typeof sideState>];dismissed?:number[];trail?:number[][];colors?:[string,string]}){
 const h=Math.round(width*.66),margin=12,w=width-margin*2,hh=h-margin*2,X=(x:number)=>margin+(x+25)/50*w,Y=(z:number)=>margin+(z+16)/32*hh;
 const x0=X(-25),x1=X(25),y0=Y(-16),y1=Y(16),mid=X(0),cy=Y(0),gone=new Set(dismissed);
 const nearest=frame?[0,1].map(side=>{let best=-1,d=Infinity;for(let i=side*11;i<side*11+11;i++){if(gone.has(i)||teams?.[side]?.onPitch[i%11]===null)continue;const n=Math.hypot(frame[3+i*2]-frame[0],frame[4+i*2]-frame[2]);if(n<d){best=i;d=n}}return best}):[];
 return <Svg width={width} height={h} viewBox={`0 0 ${width} ${h}`} accessibilityLabel="Yayın tarzı taktik saha görünümü">
 <Defs><LinearGradient id="grass" x1="0" y1="0" x2="1" y2="1"><Stop offset="0" stopColor="#32865b"/><Stop offset=".53" stopColor="#24734c"/><Stop offset="1" stopColor="#155238"/></LinearGradient><RadialGradient id="light" cx=".5" cy=".45" r=".75"><Stop offset="0" stopColor="#c6edb8" stopOpacity=".12"/><Stop offset="1" stopColor="#001712" stopOpacity=".24"/></RadialGradient><LinearGradient id="blue" x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor="#d3f5ff"/><Stop offset=".32" stopColor="#2fa7e7"/><Stop offset="1" stopColor="#176ba7"/></LinearGradient><LinearGradient id="red" x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor="#ffe4bf"/><Stop offset=".3" stopColor="#f18a51"/><Stop offset="1" stopColor="#b93e38"/></LinearGradient></Defs>
 <Rect width={width} height={h} rx={12} fill="#0a2630"/><Rect x={margin-5} y={margin-5} width={w+10} height={hh+10} rx={3} fill="#173e32"/>
 <Rect x={x0} y={y0} width={w} height={hh} fill="url(#grass)"/>
 {Array.from({length:10},(_,i)=><Rect key={i} x={x0+i*w/10} y={y0} width={w/20} height={hh} fill="#ddf7c0" opacity={.085}/>)}
 <Rect x={x0} y={y0} width={w} height={hh} fill="url(#light)"/>
 <G stroke="#e7f6e8" strokeOpacity={.9} strokeWidth={1.15} fill="none"><Rect x={x0} y={y0} width={w} height={hh}/><Line x1={mid} y1={y0} x2={mid} y2={y1}/><Circle cx={mid} cy={cy} r={w*3.6/50}/>
 {[0,1].map(side=>{const left=side===0,edge=left?x0:x1,dir=left?1:-1,boxW=w*7.5/50,small=w*2.65/50,goalH=hh*3.6/32;return <G key={side}><Rect x={left?edge:edge-boxW} y={Y(-8.6)} width={boxW} height={Y(8.6)-Y(-8.6)}/><Rect x={left?edge:edge-small} y={Y(-3.8)} width={small} height={Y(3.8)-Y(-3.8)}/><Path d={`M ${edge+dir*boxW} ${Y(-3.7)} Q ${edge+dir*(boxW+5)} ${cy} ${edge+dir*boxW} ${Y(3.7)}`}/><Rect x={left?edge-7:edge} y={cy-goalH/2} width={7} height={goalH} fill="#d9e9dd" fillOpacity=".19"/>{[1,2,3].map(n=><Line key={n} x1={edge-dir*7*n/4} x2={edge-dir*7*n/4} y1={cy-goalH/2} y2={cy+goalH/2} strokeOpacity={.4}/>)}<Circle cx={edge+dir*w*5.3/50} cy={cy} r={1.4} fill="#f4fff7"/></G>})}
 <Circle cx={mid} cy={cy} r={1.5} fill="#f4fff7"/></G>
 {trail.length>1&&<Polyline points={trail.map(f=>X(f[0])+','+Y(f[2])).join(' ')} fill="none" stroke="#fff7c6" strokeWidth={1.2} strokeOpacity={.4} strokeLinecap="round"/>}
 {frame&&Array.from({length:22},(_,i)=>{const side=i<11?0:1,x=frame[3+i*2],z=frame[4+i*2],athlete=teams?.[side]?.onPitch[i%11];if(!Number.isFinite(x)||!Number.isFinite(z)||gone.has(i)||athlete===null)return null;const mine=side===mySide,r=clip(w/53,5,8),focus=nearest.includes(i),px=X(x),py=Y(z),name=athlete?.name?.split(' ').at(-1);
 return <G key={i}><Ellipse cx={px+1.5} cy={py+2.5} rx={r+1} ry={r*.68} fill="#091a18" opacity={.55}/>{focus&&<Circle cx={px} cy={py} r={r+3} stroke={mine?'#fff3b2':'#f6f5ed'} strokeWidth={1.2} strokeOpacity={.85} fill="none"/>}<Circle cx={px} cy={py} r={r} fill={colors[side]} stroke={mine?'#e2faff':'#591c22'} strokeWidth={mine?1.4:1}/><SvgText x={px} y={py+2.8} fontSize={Math.max(7,r*.95)} fontWeight="900" fill={onColor(colors[side])} textAnchor="middle">{i%11===0?'K':i%11+1}</SvgText>{focus&&name&&<><Rect x={px-Math.min(34,name.length*3.3+4)} y={py+r+3} width={Math.min(68,name.length*6.6+8)} height={12} rx={3} fill="#071b25" opacity={.9}/><SvgText x={px} y={py+r+12} fontSize={8} fontWeight="700" fill="#fff" textAnchor="middle">{name.slice(0,11)}</SvgText></>}</G>})}
 {frame&&<G><Ellipse cx={X(frame[0])+1.2} cy={Y(frame[2])+1.5} rx={4.3} ry={2.8} fill="#081919" opacity={.48}/><Circle cx={X(frame[0])} cy={Y(frame[2])-Math.min(5,Math.max(0,frame[1]-0.19)*1.8)} r={3.7} fill="#fff" stroke="#142631" strokeWidth={1}/><Circle cx={X(frame[0])-.8} cy={Y(frame[2])-Math.min(5,Math.max(0,frame[1]-.19)*1.8)-.8} r={1.15} fill="#344554"/></G>}
 </Svg>
});

export function LiveMatch({kind,id,token,request,onClose}:{kind:'league'|'friendly';id:string;token:string;request:Request;onClose:()=>void}){
 const {width}=useWindowDimensions(),pitchWidth=Math.min(width-28,640);
 const [data,setData]=useState<LiveMatchData|null>(null),[error,setError]=useState(''),[speed,setSpeed]=useState(1),[cursor,setCursor]=useState(0),[playing,setPlaying]=useState(true),[view,setView]=useState<'2d'|'3d'>('2d'),[tab,setTab]=useState<'live'|'stats'|'analysis'|'bench'>('live');
 const [out,setOut]=useState<number|null>(null),[queue,setQueue]=useState<{slot:number;athleteId:string}[]>([]),[tactic,setTactic]=useState<string|null>(null),[busy,setBusy]=useState(false),[note,setNote]=useState('');
 const path='/live-matches/'+kind+'/'+id;
 const load=useCallback(async()=>{try{const v=await request<LiveMatchData>(path,token);setData(v);setError('')}catch(e){setError(e instanceof Error?e.message:'Bağlantı hatası')}},[path,request,token]);
 useEffect(()=>{void load()},[load]);
 // While live, ask the server every 3 seconds (one match minute); reconnecting picks up at the current minute.
 useEffect(()=>{if(!data||data.status==='finished')return;const t=setInterval(()=>void load(),data.status==='live'?2000:5000);return()=>clearInterval(t)},[data?.status,load]);
 const frames=useMemo(()=>clockedTimeline(data?.events??[]),[data?.events]);
 const live=data?.status==='live',end=frames.at(-1)?.clock??0,start=frames[0]?.clock??0,clockRate=live?5400/Math.max(1,data?.live_seconds??270):20*speed;
 const activeClock=useRef<number|null>(null);
 useEffect(()=>{if(!frames.length)return;if(live&&activeClock.current===null){const at=Math.max(start,end-45);activeClock.current=at;setCursor(at)}},[live,start,end,frames.length]);
 useEffect(()=>{if(!frames.length||view==='3d')return;let last=Date.now();const t=setInterval(()=>{const now=Date.now(),dt=Math.min(.12,(now-last)/1000);last=now;
 setCursor(old=>{if(live){const behind=end-old;if(behind>90)return Math.max(start,end-45);return Math.min(end,Math.max(start,old)+dt*clockRate)}return playing?Math.min(end,Math.max(start,old)+dt*clockRate):old})},50);return()=>clearInterval(t)},[end,start,frames.length,live,playing,clockRate,view]);
 if(!data)return <Modal visible animationType="slide" onRequestClose={onClose}><View style={[s.screen,{justifyContent:'center',alignItems:'center'}]}>{error?<Text style={s.err}>{error}</Text>:<ActivityIndicator color={GOLD}/>}<Pressable onPress={onClose} style={s.btn}><Text style={s.gold}>Kapat</Text></Pressable></View></Modal>;
 const sample=sampleTimeline(frames,cursor),frame=sample?.frame;
 const shownUpTo=data.status==='finished'&&cursor>=end?data.events.length-1:sample?.event??data.events.length-1;
 const shown=data.events.slice(0,shownUpTo+1),now=shown.at(-1),scoreEvent=live?data.events.at(-1):now;
 const score=data.status==='finished'&&shownUpTo>=data.events.length-1?[data.home_score??now?.home??0,data.away_score??now?.away??0]:[scoreEvent?.home??0,scoreEvent?.away??0];
 const displayClock=live?Math.floor(data.clock/60):Math.floor(cursor/60);
 const teams:[ReturnType<typeof sideState>,ReturnType<typeof sideState>]=[sideState(shown,0),sideState(shown,1)],dismissed=shown.findLast(e=>Array.isArray(e.dismissed))?.dismissed??[];
 const trail=sample?frames.slice(Math.max(0,sample.index-3),sample.index+1).filter(f=>f.event===sample.event&&!f.cut).map(f=>f.frame):[];
 const kits=matchColors(data.home_kit??defaultKit(data.home_name),data.away_kit??defaultKit(data.away_name));
 const mine=sideState(data.events,data.my_side),pendingSubs=data.pending.flatMap(o=>o.subs??[]),pendingIds=new Set(pendingSubs.map(x=>x.athleteId)),pendingSlots=new Set(pendingSubs.map(x=>x.slot));
 const subsLeft=Math.max(0,MAX_SUBS-Math.max(mine?.subs??0,data.subs_used)-queue.length-pendingSubs.length);
 const minuteAt=Math.ceil((data.clock+30)/60);
 const send=async()=>{if(!queue.length&&!tactic)return;setBusy(true);setNote('');try{const r=await request<{minute:number;requested:number;applied:number}>(path+'/orders',token,{...(tactic?{tactic}:{}),...(queue.length?{subs:queue}:{})});setNote(r.minute+'. dakikada uygulanacak'+(r.requested>r.applied?' · '+(r.requested-r.applied)+' değişiklik yapılamadı (oyuncu oyunda değil)':'')+'.');setQueue([]);setTactic(null);setOut(null);await load()}catch(e){setNote(e instanceof Error?e.message:'Talimat gönderilemedi')}finally{setBusy(false)}};
 const nameOf=(id:string)=>mine?.bench.find(a=>a.id===id)?.name??'';
 const goals=(live?data.events:shown).map((e,k)=>({e,k,prev:k?(live?data.events:shown)[k-1]:undefined})).filter(({e,prev})=>prev?(e.home!==prev.home||e.away!==prev.away):(e.home>0||e.away>0));
 const keyEvents=(live?data.events:shown).map((e,k,arr)=>{const prev=arr[k-1],goal=prev?(e.home!==prev.home||e.away!==prev.away):(e.home>0||e.away>0);const kind=goal?'goal':e.incident?.kind;return kind?{e,kind,k}:null}).filter((x):x is {e:LiveEvent;kind:string;k:number}=>!!x).reverse();
 const count=(side:0|1,kind:string)=>(live?data.events:shown).filter(e=>e.incident?.side===side&&e.incident.kind===kind).length;
 const cond=(live?data.events:shown).findLast(e=>e.condition)?.condition;
 const metrics=[{possession:0,shots:0,onTarget:0,passes:0,complete:0},{possession:0,shots:0,onTarget:0,passes:0,complete:0}];for(const e of (live?data.events:shown))for(const t of e.telemetryBatch??(e.telemetry?[e.telemetry]:[])){if(t.side===0||t.side===1){const m=metrics[t.side];m.possession+=t.possessionSeconds||0;m.shots+=t.shots||0;m.onTarget+=t.onTarget||0;m.passes+=t.passes||0;m.complete+=t.completedPasses||0}}const total=metrics[0].possession+metrics[1].possession;const homePoss=total?Math.round(metrics[0].possession/total*100):0;const stat=[...(total?[{label:'Topa sahip olma %',a:homePoss,b:100-homePoss}]:[]),...(metrics.some(m=>m.shots>0||m.passes>0)?[{label:'Şut',a:metrics[0].shots,b:metrics[1].shots},{label:'İsabetli şut',a:metrics[0].onTarget,b:metrics[1].onTarget},{label:'Pas',a:metrics[0].passes,b:metrics[1].passes},{label:'Başarılı pas',a:metrics[0].complete,b:metrics[1].complete}]:[]),{label:'Gol',a:score[0],b:score[1]},{label:'Sarı kart',a:count(0,'yellow'),b:count(1,'yellow')},{label:'Kırmızı kart',a:count(0,'red'),b:count(1,'red')},{label:'Oyuncu değişikliği',a:count(0,'substitution'),b:count(1,'substitution')},{label:'Sakatlık',a:count(0,'injury'),b:count(1,'injury')},...(cond?[{label:'Ortalama kondisyon %',a:Math.round(cond[0]),b:Math.round(cond[1])}]:[])];
 const canOrder=live&&!!mine&&data.can_order;
 const tx=(t:string)=>t.replaceAll('Ev sahibi',data.home_name).replaceAll('Deplasman',data.away_name);
 const ICON:Record<string,{name:'ball'|'card'|'medical'|'swap';color:string;fill?:string}>={goal:{name:'ball',color:'#fff'},yellow:{name:'card',color:'#f5c518',fill:'#f5c518'},red:{name:'card',color:'#ff4d4d',fill:'#ff4d4d'},injury:{name:'medical',color:'#ff8b8b'},substitution:{name:'swap',color:'#73b8ff'}};
 return <Modal visible animationType="slide" onRequestClose={onClose}><View style={s.screen}><ScrollView contentContainerStyle={{padding:14,gap:12,paddingBottom:canOrder?96:24}}>
  <View style={s.head}><Pressable accessibilityRole="button" accessibilityLabel="Kapat" onPress={onClose} style={s.close}><Icon name="back" size={22} color={T.text} width={2.2}/></Pressable><Text style={s.title}>Maç Merkezi</Text><View style={[s.status,live&&s.statusLive]}><Text style={[s.statusText,live&&{color:'#fff'}]}>{live?'● Canlı':data.status==='finished'?'Maç sonu':'Başlamadı'}</Text></View></View>
  <ImageBackground source={ART.football} resizeMode="cover" style={s.board} imageStyle={{borderRadius:16,opacity:.55}}><View style={s.boardShade}/>
   <Text style={s.boardKicker}>{data.kind==='league'?'Lig maçı':'Dostluk maçı'}{data.status==='finished'&&!live?' · tekrar':''}</Text>
   <View style={{flexDirection:'row',alignItems:'center',gap:6}}>
    <View style={s.side}><CrestView crest={data.home_crest??defaultCrest(data.home_name)} size={54}/><Text numberOfLines={2} style={s.team}>{data.home_name}</Text></View>
    <View style={{alignItems:'center',gap:6}}><Text style={s.score} accessibilityLabel={'Skor '+score[0]+' '+score[1]}>{score[0]} – {score[1]}</Text><View style={s.clock}><Text style={s.clockText}>{Math.min(90,displayClock)}′</Text></View></View>
    <View style={s.side}><CrestView crest={data.away_crest??defaultCrest(data.away_name)} size={54}/><Text numberOfLines={2} style={s.team}>{data.away_name}</Text></View>
   </View>
  </ImageBackground>
  <ChipTabs value={tab} onChange={setTab} items={[{value:'live',label:'Canlı',icon:'whistle'},{value:'stats',label:'İstatistik',icon:'chart'},...(data.status!=='scheduled'&&(data.sport??'football')==='football'?[{value:'analysis' as const,label:'Analiz',icon:'star' as const}]:[]),...(live&&mine?[{value:'bench' as const,label:'Kenar',icon:'tactic' as const}]:[])]}/>
  {(tab==='live'||(tab==='bench'&&!live))&&<>
   <View style={s.row}><Pressable accessibilityRole="button" onPress={()=>setView('2d')} style={[s.chip,view==='2d'&&s.chipOn]}><Text style={[s.chipText,view==='2d'&&{color:T.gold}]}>Taktik 2D</Text></Pressable><Pressable accessibilityRole="button" onPress={()=>setView('3d')} style={[s.chip,view==='3d'&&s.chipOn]}><Text style={[s.chipText,view==='3d'&&{color:T.gold}]}>Stadyum 3D</Text></Pressable></View>
   {view==='3d'?<LiveMatchScene events={data.events} live={live} width={pitchWidth} kits={kits} homeName={data.home_name} awayName={data.away_name}/>:frames.length?<View style={s.pitchWrap}><Pitch2D frame={frame} width={pitchWidth} mySide={data.my_side} teams={teams} dismissed={dismissed} trail={trail} colors={[kits.home.primary,kits.away.primary]}/></View>:<View style={[s.panel,{alignItems:'center'}]}><Text style={s.meta}>Bu maç için saha görüntüsü yok; olaylar aşağıda.</Text></View>}
   {live&&view==='2d'&&frames.length>0&&<Text style={s.small}>Saha görüntüsü: {Math.min(90,Math.floor(cursor/60))}′ · Son doğrulanmış karelerden oynatılıyor.</Text>}
   <View style={s.now}><Icon name="bolt" size={18}/><Text style={[s.body,{flex:1}]}>{tx((live?scoreEvent:now)?.text??'Takımlar sahada.')}</Text></View>
   {data.status==='finished'&&view==='2d'&&<View style={s.row}>{[1,2,4].map(v=><Pressable key={v} accessibilityRole="button" onPress={()=>{setSpeed(v);setPlaying(true)}} style={[s.chip,speed===v&&playing&&s.chipOn]}><Text style={s.chipText}>{v}x</Text></Pressable>)}<Pressable accessibilityRole="button" onPress={()=>setPlaying(p=>!p)} style={s.chip}><Text style={s.chipText}>{playing?'Duraklat':'Oynat'}</Text></Pressable><Pressable accessibilityRole="button" onPress={()=>setCursor(end)} style={s.chip}><Text style={s.chipText}>Sonuca atla</Text></Pressable><Pressable accessibilityRole="button" onPress={()=>{setCursor(start);setPlaying(true)}} style={s.chip}><Text style={s.chipText}>Baştan</Text></Pressable></View>}
   <Panel><SectionHead icon="clock" title="Maç olayları" detail={keyEvents.length?keyEvents.length+' olay':undefined}/>
    {keyEvents.length?keyEvents.slice(0,12).map(({e,kind,k})=>{const ic=ICON[kind]??ICON.goal;return <View key={k} style={[s.event,k===keyEvents[0]?.k&&s.eventNew]}><Text style={s.minute}>{e.phase}</Text><Icon name={ic.name} size={17} color={ic.color} fill={ic.fill}/><Text style={[s.body,{flex:1},e.incident?.manager&&{color:T.gold}]} numberOfLines={2}>{tx(e.text)}</Text>{kind==='goal'&&<Text style={s.evScore}>{e.home} – {e.away}</Text>}</View>})
     :<Text style={s.meta}>Henüz gol, kart ya da değişiklik yok.</Text>}
   </Panel>
   <Panel><SectionHead icon="news" title="Anlatım"/>{(live?data.events:shown).slice(-8).reverse().map((e,k)=><View key={k} style={s.event}><Text style={s.minute}>{e.phase}</Text><Text style={[s.body,{flex:1},e.incident?.manager&&{color:T.gold}]}>{tx(e.text)}</Text></View>)}</Panel>
  </>}
  {tab==='analysis'&&<MatchAnalysisView path={path} token={token} request={request} status={data.status}/>}
  {tab==='stats'&&<Panel><SectionHead icon="chart" title="Maç istatistikleri"/>
   <View style={s.statHead}><Text style={[s.statTeam,{color:kits.home.primary==='#ffffff'?T.text:T.green}]} numberOfLines={1}>{data.home_name}</Text><Text style={[s.statTeam,{textAlign:'right',color:T.blue}]} numberOfLines={1}>{data.away_name}</Text></View>
   {stat.map(r=>{const tot=Math.max(1,r.a+r.b);return <View key={r.label} style={{gap:4}}><View style={{flexDirection:'row'}}><Text style={s.statVal}>{r.a}</Text><Text style={s.statLabel}>{r.label}</Text><Text style={[s.statVal,{textAlign:'right'}]}>{r.b}</Text></View><View style={s.statBar}><View style={{flex:r.a/tot||0.0001,backgroundColor:T.green,borderRadius:4}}/><View style={{width:4}}/><View style={{flex:r.b/tot||0.0001,backgroundColor:T.blue,borderRadius:4}}/></View></View>})}
   {teams[0]&&teams[1]&&<Text style={s.meta}>Diziliş: {teams[0].formation} ({tacticName(teams[0].tactic)}) · {teams[1].formation} ({tacticName(teams[1].tactic)})</Text>}
   <Text style={s.small}>Goller {goals.length?goals.map(g=>g.e.phase).join(', '):'yok'}.</Text>
  </Panel>}
  {tab==='bench'&&live&&mine&&<View style={s.panel}>
   <Text style={s.label}>KENAR ÇİZGİSİ · {data.my_side===0?data.home_name:data.away_name}</Text>
   {!data.can_order?<Text style={s.meta}>Bu maçta artık talimat verilemez.</Text>:<>
    <Text style={s.meta}>Taktik şu an: {tacticName(mine.tactic)}{data.pending.some(o=>o.tactic)?' · bekleyen: '+tacticName(data.pending.filter(o=>o.tactic).at(-1)!.tactic!):''}</Text>
    <View style={s.row}>{TACTICS.map(([k,label])=><Pressable key={k} accessibilityRole="button" onPress={()=>setTactic(tactic===k?null:k)} style={[s.chip,(tactic??'')===k&&s.chipOn]}><Text style={[s.chipText,(tactic??'')===k&&{color:T.gold}]}>{label}</Text></Pressable>)}</View>
    <Text style={s.meta}>Oyuncu değişikliği · kalan hak {subsLeft}</Text>
    <Text style={s.small}>{out===null?'1) Çıkacak oyuncuyu seç':'2) Yerine girecek yedeği seç'}</Text>
    <View style={s.wrap}>{out===null?mine.onPitch.map((a,slot)=>a&&!pendingSlots.has(slot)&&!queue.some(q=>q.slot===slot)?<Pressable key={slot} accessibilityRole="button" disabled={!subsLeft} onPress={()=>setOut(slot)} style={[s.player,!subsLeft&&{opacity:.4}]}><Text style={s.pos}>{a.position}</Text><Text numberOfLines={1} style={s.pname}>{a.name}</Text></Pressable>:null)
     :mine.bench.filter(a=>a.id&&!pendingIds.has(a.id)&&!queue.some(q=>q.athleteId===a.id)).map(a=><Pressable key={a.id!} accessibilityRole="button" onPress={()=>{setQueue(q=>[...q,{slot:out,athleteId:a.id!}]);setOut(null)}} style={s.player}><Text style={s.pos}>{a.position}</Text><Text numberOfLines={1} style={s.pname}>{a.name}</Text><Text style={s.small}>{a.rating} · %{Math.round(a.condition)}</Text></Pressable>)}
     {out!==null&&<Pressable accessibilityRole="button" onPress={()=>setOut(null)} style={s.player}><Text style={s.chipText}>Vazgeç</Text></Pressable>}</View>
    {queue.map(q=><View key={q.slot} style={s.queued}><Text style={s.body}>⇄ {mine.onPitch[q.slot]?.name} → {nameOf(q.athleteId)}</Text><Pressable accessibilityRole="button" onPress={()=>setQueue(x=>x.filter(y=>y!==q))}><Text style={s.err}>Kaldır</Text></Pressable></View>)}
    {pendingSubs.map(q=><Text key={q.athleteId} style={s.small}>Bekliyor: {mine.onPitch[q.slot]?.name??'–'} → {nameOf(q.athleteId)||'yedek'}</Text>)}
    <Text style={s.small}>Kalan talimat hakkı {data.orders_left}. Talimat bir sonraki tam dakikada ({minuteAt}′) uygulanır; o ana kadar olanlar değişmez.</Text>
   </>}
   {!!note&&<Text style={s.note}>{note}</Text>}
  </View>}
  {!!error&&<Text style={s.err}>{error}</Text>}
 </ScrollView>
 {canOrder&&<View style={s.dock}>
  <Pressable accessibilityRole="button" onPress={()=>setTab('bench')} style={s.dockBtn}><Icon name="tactic" size={20} color={T.text}/><Text style={s.dockText}>Taktik değiştir</Text></Pressable>
  <Pressable accessibilityRole="button" accessibilityLabel={'Hamle yap, '+minuteAt+'. dakikada uygulanır'} disabled={busy||(!queue.length&&!tactic)} onPress={()=>void send()} style={[s.dockBtn,s.dockGold,(busy||(!queue.length&&!tactic))&&s.dockOff]}><Icon name="swap" size={20} color="#2a1a02" width={2.2}/><Text style={[s.dockText,{color:'#2a1a02'}]}>{busy?'Gönderiliyor…':'Hamle yap'}</Text></Pressable>
  <Pressable accessibilityRole="button" onPress={()=>{setTab('bench');setOut(null)}} style={s.dockBtn}><Icon name="squad" size={20} color={T.text}/><Text style={s.dockText}>Oyuncu değişikliği</Text></Pressable>
 </View>}
 </View></Modal>;
}
const s=StyleSheet.create({
 screen:{flex:1,backgroundColor:T.bg},
 head:{flexDirection:'row',alignItems:'center',gap:8},
 close:{width:44,height:44,justifyContent:'center'},
 title:{flex:1,color:T.text,fontSize:20,fontWeight:'900'},
 status:{paddingHorizontal:10,paddingVertical:5,borderRadius:12,borderWidth:1,borderColor:T.line},
 statusLive:{backgroundColor:'#c62828',borderColor:'#ff6b6b'},
 statusText:{color:T.muted,fontWeight:'900',fontSize:12},
 board:{padding:14,gap:8,borderRadius:16,borderWidth:1,borderColor:'#5c4a1c',overflow:'hidden'},
 boardShade:{...StyleSheet.absoluteFillObject,backgroundColor:'rgba(5,13,28,.55)'},
 boardKicker:{color:'#dbe5f5',fontSize:12,fontWeight:'800',textAlign:'center'},
 side:{flex:1,alignItems:'center',gap:6},
 team:{color:T.text,fontWeight:'900',fontSize:14,textAlign:'center'},
 score:{color:'#fff',fontSize:40,fontWeight:'900',letterSpacing:1},
 clock:{paddingHorizontal:12,paddingVertical:3,borderRadius:10,backgroundColor:'#1f7a3a',borderWidth:1,borderColor:'#3fd17f'},
 clockText:{color:'#fff',fontWeight:'900',fontSize:14},
 pitchWrap:{borderRadius:14,overflow:'hidden',borderWidth:1,borderColor:'#2c5a3a'},
 now:{flexDirection:'row',gap:8,alignItems:'flex-start',padding:12,borderRadius:13,backgroundColor:'#16120a',borderWidth:1,borderColor:'#5c4a1c'},
 meta:{color:T.muted,fontSize:12,lineHeight:17},
 small:{color:T.dim,fontSize:11,lineHeight:16},
 body:{color:'#e9eff7',fontSize:13,lineHeight:19},
 label:{color:T.goldSoft,fontWeight:'900',fontSize:12,letterSpacing:.6},
 panel:{gap:8,padding:12,borderRadius:14,borderWidth:1,borderColor:T.line,backgroundColor:T.panel},
 row:{flexDirection:'row',gap:8,flexWrap:'wrap'},
 wrap:{flexDirection:'row',flexWrap:'wrap',gap:6},
 chip:{minHeight:40,minWidth:56,paddingHorizontal:12,justifyContent:'center',alignItems:'center',borderWidth:1,borderColor:T.line,borderRadius:10,backgroundColor:'#0c1a31'},
 chipOn:{backgroundColor:'#2a2208',borderColor:T.gold},
 chipText:{color:T.text,fontWeight:'800',fontSize:12},
 player:{minHeight:44,width:'31%',padding:7,borderWidth:1,borderColor:T.line,borderRadius:9,backgroundColor:'#0f2142',justifyContent:'center'},
 pos:{color:'#9de4bd',fontSize:10,fontWeight:'900'},
 pname:{color:'#fff',fontSize:12,fontWeight:'700'},
 queued:{flexDirection:'row',justifyContent:'space-between',alignItems:'center',padding:8,borderRadius:8,backgroundColor:'#1d2f22'},
 note:{color:'#9de4bd',fontSize:12,fontWeight:'700'},
 err:{color:'#ff9994',fontSize:12,fontWeight:'700'},
 event:{flexDirection:'row',alignItems:'center',gap:8,paddingVertical:7,paddingHorizontal:6,borderTopWidth:1,borderColor:T.lineSoft},
 eventNew:{backgroundColor:'#2a2208',borderRadius:8,borderTopWidth:0},
 minute:{width:34,color:T.goldSoft,fontWeight:'900',fontSize:11.5},
 evScore:{color:T.text,fontWeight:'900',fontSize:13},
 statHead:{flexDirection:'row',gap:8},
 statTeam:{flex:1,fontWeight:'900',fontSize:13},
 statVal:{width:44,color:T.text,fontWeight:'900',fontSize:14},
 statLabel:{flex:1,textAlign:'center',color:T.muted,fontSize:12,fontWeight:'700'},
 statBar:{flexDirection:'row',height:7,borderRadius:4,backgroundColor:'#1a2a45'},
 dock:{position:'absolute',left:0,right:0,bottom:0,flexDirection:'row',gap:8,padding:12,paddingBottom:16,backgroundColor:T.bg,borderTopWidth:1,borderColor:T.line},
 dockBtn:{flex:1,minHeight:58,borderRadius:13,alignItems:'center',justifyContent:'center',gap:3,borderWidth:1,borderColor:T.line,backgroundColor:'#0f2142'},
 dockGold:{backgroundColor:'#e9b440',borderColor:'#ffe7a6'},
 dockOff:{backgroundColor:'#3a3216',borderColor:'#5c4a1c'},
 dockText:{color:T.text,fontWeight:'800',fontSize:11.5,textAlign:'center'},
 btn:{marginTop:12,padding:12,borderWidth:1,borderColor:T.line,borderRadius:9},
 gold:{color:T.gold,fontWeight:'800',fontSize:12},
});
