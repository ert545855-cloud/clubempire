import {ART} from './visuals';
import {GameIcon,SectionTitle,palette as P} from './premium-ui';
// Live match screen: 2D pitch drawn from the engine's frames, running commentary, and the touchline
// (tactics and substitutions) for the manager's own team while the match is live.
import React,{useCallback,useEffect,useMemo,useState,useRef} from 'react';
import {ActivityIndicator,Modal,Pressable,ScrollView,StyleSheet,Text,View,useWindowDimensions,ImageBackground} from 'react-native';
import Svg,{Circle,G,Line,Rect,Defs,LinearGradient,RadialGradient,Stop,Path,Polyline,Ellipse,Text as SvgText} from 'react-native-svg';
import {clockedTimeline,sampleTimeline} from './match-trace';
import {LiveMatchScene} from './scene-screen';
import {CrestView,defaultCrest,defaultKit,matchColors,onColor,type Crest,type Kit} from './club-identity';

type Request=<T>(path:string,token?:string,body?:object)=>Promise<T>;
type Athlete={id:string|null;name:string;position:string;condition:number;rating:number;unavailable?:boolean};
type Squad={formation:string;tactic:string;starters:Athlete[];bench:Athlete[]};
type Incident={kind:'yellow'|'red'|'injury'|'substitution';side:0|1;slot:number;athlete:Athlete;replacement?:Athlete;manager?:boolean};
type LiveTelemetry={side:0|1;possessionSeconds:number;shots:number;onTarget:number;passes:number;completedPasses:number;threat:number};
export type LiveEvent={telemetry?:LiveTelemetry;telemetryBatch?:LiveTelemetry[];phase:string;home:number;away:number;text:string;frames?:number[][];frameTimes?:number[];frameCuts?:number[];simulation?:string;lineups?:[Squad,Squad];incident?:Incident;elapsedSeconds?:number;dismissed?:number[];condition?:[number,number];order?:{side:0|1;tactic:string}};
type Order={clock:number;side:0|1;tactic?:string;subs?:{slot:number;athleteId:string}[]};
export type LiveMatchData={home_crest?:Crest|null;away_crest?:Crest|null;home_kit?:Kit|null;away_kit?:Kit|null;id:string;kind:'league'|'friendly';status:'scheduled'|'live'|'finished';home_name:string;away_name:string;my_side:0|1;clock:number;live_seconds:number;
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
 const [data,setData]=useState<LiveMatchData|null>(null),[error,setError]=useState(''),[speed,setSpeed]=useState(1),[cursor,setCursor]=useState(0),[playing,setPlaying]=useState(true),[view,setView]=useState<'2d'|'3d'>('2d');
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
 const metrics=[{possession:0,shots:0},{possession:0,shots:0}];for(const e of (live?data.events:shown))for(const t of e.telemetryBatch??(e.telemetry?[e.telemetry]:[])){if(t.side===0||t.side===1){metrics[t.side].possession+=t.possessionSeconds||0;metrics[t.side].shots+=t.shots||0}}const possession=metrics[0].possession+metrics[1].possession;const stats=[{label:'Topa sahip olma',a:possession?Math.round(metrics[0].possession/possession*100):0,b:possession?100-Math.round(metrics[0].possession/possession*100):0,pct:true},{label:'Şut',a:metrics[0].shots,b:metrics[1].shots,pct:false}];
 const teams:[ReturnType<typeof sideState>,ReturnType<typeof sideState>]=[sideState(shown,0),sideState(shown,1)],dismissed=shown.findLast(e=>Array.isArray(e.dismissed))?.dismissed??[];
 const trail=sample?frames.slice(Math.max(0,sample.index-3),sample.index+1).filter(f=>f.event===sample.event&&!f.cut).map(f=>f.frame):[];
 const kits=matchColors(data.home_kit??defaultKit(data.home_name),data.away_kit??defaultKit(data.away_name));
 const mine=sideState(data.events,data.my_side),pendingSubs=data.pending.flatMap(o=>o.subs??[]),pendingIds=new Set(pendingSubs.map(x=>x.athleteId)),pendingSlots=new Set(pendingSubs.map(x=>x.slot));
 const subsLeft=Math.max(0,MAX_SUBS-Math.max(mine?.subs??0,data.subs_used)-queue.length-pendingSubs.length);
 const minuteAt=Math.ceil((data.clock+30)/60);
 const send=async()=>{if(!queue.length&&!tactic)return;setBusy(true);setNote('');try{const r=await request<{minute:number;requested:number;applied:number}>(path+'/orders',token,{...(tactic?{tactic}:{}),...(queue.length?{subs:queue}:{})});setNote(r.minute+'. dakikada uygulanacak'+(r.requested>r.applied?' · '+(r.requested-r.applied)+' değişiklik yapılamadı (oyuncu oyunda değil)':'')+'.');setQueue([]);setTactic(null);setOut(null);await load()}catch(e){setNote(e instanceof Error?e.message:'Talimat gönderilemedi')}finally{setBusy(false)}};
 const nameOf=(id:string)=>mine?.bench.find(a=>a.id===id)?.name??'';
 return <Modal visible animationType="slide" onRequestClose={onClose}><View style={s.screen}><ScrollView contentContainerStyle={{padding:14,gap:12}}>
  <View style={s.head}><Pressable accessibilityRole="button" onPress={onClose} style={s.close}><Text style={s.gold}>‹ Kapat</Text></Pressable><Text style={[s.badge,live&&{color:'#ff8f86'}]}>{live?'● CANLI':data.status==='finished'?'MAÇ SONU · TEKRAR':'BAŞLAMADI'}</Text></View>
  <ImageBackground source={ART.football} imageStyle={{borderRadius:12}} style={s.board}><View pointerEvents="none" style={[StyleSheet.absoluteFill,{backgroundColor:'#061020b9'}]}/><View style={{flex:1,alignItems:"center",gap:4}}><CrestView crest={data.home_crest??defaultCrest(data.home_name)} size={40}/><Text numberOfLines={2} style={[s.team,{color:"#fff"}]}>{data.home_name}</Text></View><View style={{alignItems:'center'}}><Text style={s.score}>{score[0]} : {score[1]}</Text><Text style={s.meta}>{Math.min(90,displayClock)}′ · {live?'CANLI':now?.phase??'TEKRAR'}</Text></View><View style={{flex:1,alignItems:"center",gap:4}}><CrestView crest={data.away_crest??defaultCrest(data.away_name)} size={40}/><Text numberOfLines={2} style={[s.team,{color:"#fff"}]}>{data.away_name}</Text></View></ImageBackground>
  {(possession>0||metrics.some(m=>m.shots>0))&&<View style={s.panel}>{stats.map(m=><View key={m.label} style={{gap:5}}><View style={{flexDirection:'row',justifyContent:'space-between'}}><Text style={s.gold}>{m.pct?'%':''}{m.a}</Text><Text style={s.meta}>{m.label}</Text><Text style={s.gold}>{m.pct?'%':''}{m.b}</Text></View><View style={{flexDirection:'row',height:6,overflow:'hidden',borderRadius:4,backgroundColor:'#263c55'}}><View style={{flex:Math.max(.01,m.a),backgroundColor:P.blue}}/><View style={{flex:Math.max(.01,m.b),backgroundColor:P.gold}}/></View></View>)}</View>}
  <View style={s.row}><Pressable accessibilityRole="button" onPress={()=>setView('2d')} style={[s.chip,view==='2d'&&s.chipOn]}><Text style={s.gold}>Taktik 2D</Text></Pressable><Pressable accessibilityRole="button" onPress={()=>setView('3d')} style={[s.chip,view==='3d'&&s.chipOn]}><Text style={s.gold}>Stadyum 3D</Text></Pressable></View>
  {view==='3d'?<LiveMatchScene events={data.events} live={live} width={pitchWidth} kits={kits} homeName={data.home_name} awayName={data.away_name}/>:frames.length?<Pitch2D frame={frame} width={pitchWidth} mySide={data.my_side} teams={teams} dismissed={dismissed} trail={trail} colors={[kits.home.primary,kits.away.primary]}/>:<View style={[s.panel,{alignItems:'center'}]}><Text style={s.meta}>Bu maç için saha görüntüsü yok; anlatım aşağıda.</Text></View>}
  {live&&view==='2d'&&frames.length>0&&<Text style={s.small}>Saha görüntüsü: {Math.min(90,Math.floor(cursor/60))}′ · Son doğrulanmış karelerden oynatılıyor.</Text>}
  <Text style={s.body}>{((live?scoreEvent:now)?.text??'Takımlar sahada.').replaceAll('Ev sahibi',data.home_name).replaceAll('Deplasman',data.away_name)}</Text>
  {data.status==='finished'&&view==='2d'&&<View style={s.row}>{[1,2,4].map(v=><Pressable key={v} accessibilityRole="button" onPress={()=>{setSpeed(v);setPlaying(true)}} style={[s.chip,speed===v&&playing&&s.chipOn]}><Text style={s.gold}>{v}x</Text></Pressable>)}<Pressable accessibilityRole="button" onPress={()=>setPlaying(p=>!p)} style={s.chip}><Text style={s.gold}>{playing?'Duraklat':'Oynat'}</Text></Pressable><Pressable accessibilityRole="button" onPress={()=>setCursor(end)} style={s.chip}><Text style={s.gold}>Sonuca atla</Text></Pressable><Pressable accessibilityRole="button" onPress={()=>{setCursor(start);setPlaying(true)}} style={s.chip}><Text style={s.gold}>Baştan</Text></Pressable></View>}
  {live&&mine&&<View style={s.panel}>
   <Text style={s.label}>KENAR ÇİZGİSİ · {data.my_side===0?data.home_name:data.away_name}</Text>
   {!data.can_order?<Text style={s.meta}>Bu maçta artık talimat verilemez.</Text>:<>
    <Text style={s.meta}>Taktik şu an: {tacticName(mine.tactic)}{data.pending.some(o=>o.tactic)?' · bekleyen: '+tacticName(data.pending.filter(o=>o.tactic).at(-1)!.tactic!):''}</Text>
    <View style={s.row}>{TACTICS.map(([k,label])=><Pressable key={k} accessibilityRole="button" onPress={()=>setTactic(tactic===k?null:k)} style={[s.chip,(tactic??'')===k&&s.chipOn]}><Text style={s.gold}>{label}</Text></Pressable>)}</View>
    <Text style={s.meta}>Oyuncu değişikliği · kalan hak {subsLeft}</Text>
    <Text style={s.small}>{out===null?'1) Çıkacak oyuncuyu seç':'2) Yerine girecek yedeği seç'}</Text>
    <View style={s.wrap}>{out===null?mine.onPitch.map((a,slot)=>a&&!pendingSlots.has(slot)&&!queue.some(q=>q.slot===slot)?<Pressable key={slot} accessibilityRole="button" disabled={!subsLeft} onPress={()=>setOut(slot)} style={[s.player,!subsLeft&&{opacity:.4}]}><Text style={s.pos}>{a.position}</Text><Text numberOfLines={1} style={s.pname}>{a.name}</Text></Pressable>:null)
     :mine.bench.filter(a=>a.id&&!pendingIds.has(a.id)&&!queue.some(q=>q.athleteId===a.id)).map(a=><Pressable key={a.id!} accessibilityRole="button" onPress={()=>{setQueue(q=>[...q,{slot:out,athleteId:a.id!}]);setOut(null)}} style={s.player}><Text style={s.pos}>{a.position}</Text><Text numberOfLines={1} style={s.pname}>{a.name}</Text><Text style={s.small}>{a.rating} · %{Math.round(a.condition)}</Text></Pressable>)}
     {out!==null&&<Pressable accessibilityRole="button" onPress={()=>setOut(null)} style={s.player}><Text style={s.gold}>Vazgeç</Text></Pressable>}</View>
    {queue.map(q=><View key={q.slot} style={s.queued}><Text style={s.body}>⇄ {mine.onPitch[q.slot]?.name} → {nameOf(q.athleteId)}</Text><Pressable accessibilityRole="button" onPress={()=>setQueue(x=>x.filter(y=>y!==q))}><Text style={s.err}>Kaldır</Text></Pressable></View>)}
    {pendingSubs.map(q=><Text key={q.athleteId} style={s.small}>Bekliyor: {mine.onPitch[q.slot]?.name??'–'} → {nameOf(q.athleteId)||'yedek'}</Text>)}
    <Pressable accessibilityRole="button" disabled={busy||(!queue.length&&!tactic)} onPress={()=>void send()} style={[s.send,(busy||(!queue.length&&!tactic))&&{opacity:.45}]}><Text style={s.sendText}>{busy?'Gönderiliyor…':'Talimatı gönder · '+minuteAt+'. dakikada'}</Text></Pressable>
    <Text style={s.small}>Kalan talimat hakkı {data.orders_left}. Talimat bir sonraki tam dakikada uygulanır; o ana kadar olanlar değişmez.</Text>
   </>}
   {!!note&&<Text style={s.note}>{note}</Text>}
  </View>}
  <View style={s.panel}><SectionTitle title="Maç olayları" icon="calendar"/>{(live?data.events:shown).slice(-10).reverse().map((e,k)=><View key={k} style={s.event}><Text style={s.minute}>{e.phase}</Text><Text style={[s.body,{flex:1},e.incident?.manager&&{color:GOLD}]}>{e.text.replaceAll('Ev sahibi',data.home_name).replaceAll('Deplasman',data.away_name)}</Text></View>)}</View>
  {!!error&&<Text style={s.err}>{error}</Text>}
 </ScrollView></View></Modal>;
}

const s=StyleSheet.create({
 screen:{flex:1,backgroundColor:'#061020'},
 head:{flexDirection:'row',justifyContent:'space-between',alignItems:'center'},
 close:{paddingVertical:10,paddingRight:14,minHeight:44,justifyContent:'center'},
 badge:{color:GOLD,fontWeight:'900',fontSize:12,letterSpacing:1},
 board:{overflow:'hidden',minHeight:120,flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:8,padding:12,borderRadius:12,borderWidth:1,borderColor:'#806a45',backgroundColor:'#0d1d34'},
 team:{flex:1,fontWeight:'900',fontSize:14,textAlign:'center'},
 score:{color:'#fff',fontSize:30,fontWeight:'900'},
 meta:{color:'#afc0d5',fontSize:12,lineHeight:17},
 small:{color:'#a6bbd3',fontSize:11,lineHeight:16},
 body:{color:'#e9eff7',fontSize:13,lineHeight:19},
 gold:{color:GOLD,fontWeight:'800',fontSize:12},
 label:{color:GOLD,fontWeight:'900',fontSize:12,letterSpacing:.6},
 panel:{gap:8,padding:12,borderRadius:12,borderWidth:1,borderColor:'#2b4668',backgroundColor:'#0d1d34'},
 row:{flexDirection:'row',gap:8,flexWrap:'wrap'},
 wrap:{flexDirection:'row',flexWrap:'wrap',gap:6},
 chip:{minHeight:44,minWidth:56,paddingHorizontal:12,justifyContent:'center',alignItems:'center',borderWidth:1,borderColor:'#6e5c3d',borderRadius:9,backgroundColor:'#142942'},
 chipOn:{backgroundColor:'#493c23',borderColor:'#dfbe78'},
 player:{minHeight:44,width:'31%',padding:7,borderWidth:1,borderColor:'#2b4668',borderRadius:8,backgroundColor:'#142942',justifyContent:'center'},
 pos:{color:'#9de4bd',fontSize:10,fontWeight:'900'},
 pname:{color:'#fff',fontSize:12,fontWeight:'700'},
 queued:{flexDirection:'row',justifyContent:'space-between',alignItems:'center',padding:8,borderRadius:8,backgroundColor:'#1d2f22'},
 send:{minHeight:48,borderRadius:10,backgroundColor:'#f2c45e',justifyContent:'center',alignItems:'center'},
 sendText:{color:'#10151c',fontWeight:'900',fontSize:14},
 note:{color:'#9de4bd',fontSize:12,fontWeight:'700'},
 err:{color:'#ff9994',fontSize:12,fontWeight:'700'},
 event:{flexDirection:'row',gap:8,paddingVertical:6,borderBottomWidth:1,borderColor:'#1f3044'},
 minute:{width:36,color:'#dfc481',fontWeight:'900',fontSize:11},
 btn:{marginTop:12,padding:12,borderWidth:1,borderColor:'#6e5c3d',borderRadius:9},
});
