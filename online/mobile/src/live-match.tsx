// Live match screen: 2D pitch drawn from the engine's frames, running commentary, and the touchline
// (tactics and substitutions) for the manager's own team while the match is live.
import React,{useCallback,useEffect,useMemo,useState} from 'react';
import {ActivityIndicator,Modal,Pressable,ScrollView,StyleSheet,Text,View,useWindowDimensions} from 'react-native';
import Svg,{Circle,G,Line,Rect,Text as SvgText} from 'react-native-svg';
import {CrestView,defaultCrest,defaultKit,matchColors,type Crest,type Kit} from './club-identity';

type Request=<T>(path:string,token?:string,body?:object)=>Promise<T>;
type Athlete={id:string|null;name:string;position:string;condition:number;rating:number};
type Squad={formation:string;tactic:string;starters:Athlete[];bench:Athlete[]};
type Incident={kind:'yellow'|'red'|'injury'|'substitution';side:0|1;slot:number;athlete:Athlete;replacement?:Athlete;manager?:boolean};
export type LiveEvent={phase:string;home:number;away:number;text:string;frames?:number[][];lineups?:[Squad,Squad];incident?:Incident;elapsedSeconds?:number;dismissed?:number[];condition?:[number,number];order?:{side:0|1;tactic:string}};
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
 const onPitch:(Athlete|null)[]=lineups[side].starters.map(a=>a);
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

/** Frames of the events in order, each tagged with the event it belongs to. */
function timeline(events:LiveEvent[]){
 const out:{frame:number[];event:number}[]=[];
 events.forEach((e,i)=>{for(const f of e.frames??[])out.push({frame:f,event:i})});
 return out;
}
const lerp=(a:number[],b:number[],t:number)=>a.map((v,i)=>v+((b[i]??v)-v)*t);

export function Pitch2D({frame,width,mySide,colors=[HOME,AWAY]}:{frame?:number[];width:number;mySide:0|1;colors?:[string,string]}){
 const h=Math.round(width*32/50),X=(x:number)=>(x+25)/50*width,Y=(z:number)=>(z+16)/32*h;
 return <Svg width={width} height={h} viewBox={`0 0 ${width} ${h}`} accessibilityLabel="2D saha görünümü">
  <Rect x={0} y={0} width={width} height={h} rx={8} fill="#0f3b33"/>
  {Array.from({length:10},(_,i)=><Rect key={i} x={i*width/10} y={0} width={width/20} height={h} fill="#ffffff" opacity={0.03}/>)}
  <G stroke="#cfe9df" strokeOpacity={0.55} strokeWidth={1.2} fill="none">
   <Rect x={2} y={2} width={width-4} height={h-4} rx={6}/>
   <Line x1={width/2} y1={2} x2={width/2} y2={h-2}/>
   <Circle cx={width/2} cy={h/2} r={h*0.14}/>
   <Rect x={2} y={h*0.22} width={width*0.16} height={h*0.56}/>
   <Rect x={width-2-width*0.16} y={h*0.22} width={width*0.16} height={h*0.56}/>
   <Rect x={2} y={h*0.38} width={width*0.055} height={h*0.24}/>
   <Rect x={width-2-width*0.055} y={h*0.38} width={width*0.055} height={h*0.24}/>
  </G>
  {frame&&Array.from({length:22},(_,i)=>{const side=i<11?0:1,x=frame[3+i*2],z=frame[4+i*2];if(!Number.isFinite(x)||!Number.isFinite(z))return null;const mine=side===mySide;
   return <G key={i}><Circle cx={X(x)} cy={Y(z)} r={mine?6.5:5.5} fill={colors[side]} stroke={mine?'#ffffff':'#0b1a24'} strokeWidth={mine?1.5:1}/>
   {i%11===0&&<SvgText x={X(x)} y={Y(z)+3} fontSize={7} fontWeight="900" fill="#0b1a24" textAnchor="middle">K</SvgText>}</G>})}
  {frame&&<Circle cx={X(frame[0])} cy={Y(frame[2])} r={3.2+Math.min(3,Math.max(0,frame[1])*0.8)} fill="#ffffff" stroke="#111" strokeWidth={0.8}/>}
 </Svg>;
}

export function LiveMatch({kind,id,token,request,onClose}:{kind:'league'|'friendly';id:string;token:string;request:Request;onClose:()=>void}){
 const {width}=useWindowDimensions(),pitchWidth=Math.min(width-28,640);
 const [data,setData]=useState<LiveMatchData|null>(null),[error,setError]=useState(''),[speed,setSpeed]=useState(1),[cursor,setCursor]=useState(0),[playing,setPlaying]=useState(true);
 const [out,setOut]=useState<number|null>(null),[queue,setQueue]=useState<{slot:number;athleteId:string}[]>([]),[tactic,setTactic]=useState<string|null>(null),[busy,setBusy]=useState(false),[note,setNote]=useState('');
 const path='/live-matches/'+kind+'/'+id;
 const load=useCallback(async()=>{try{const v=await request<LiveMatchData>(path,token);setData(v);setError('')}catch(e){setError(e instanceof Error?e.message:'Bağlantı hatası')}},[path,request,token]);
 useEffect(()=>{void load()},[load]);
 // While live, ask the server every 3 seconds (one match minute); reconnecting picks up at the current minute.
 useEffect(()=>{if(data?.status!=='live')return;const t=setInterval(()=>void load(),3000);return()=>clearInterval(t)},[data?.status,load]);
 const frames=useMemo(()=>timeline(data?.events??[]),[data?.events]);
 const live=data?.status==='live';
 // One match minute has about 12 frames; at 1x a minute takes 3 seconds, like the live window.
 const tickMs=100,perTick=useMemo(()=>(12/30)*speed,[speed]);
 useEffect(()=>{if(!frames.length)return;const t=setInterval(()=>{setCursor(c=>{const end=frames.length-1;if(live){const target=end;if(target-c>24)return Math.max(0,target-12);return Math.min(target,c+12/30)}if(!playing)return c;return Math.min(end,c+perTick)})},tickMs);return()=>clearInterval(t)},[frames.length,live,playing,perTick]);
 if(!data)return <Modal visible animationType="slide" onRequestClose={onClose}><View style={[s.screen,{justifyContent:'center',alignItems:'center'}]}>{error?<Text style={s.err}>{error}</Text>:<ActivityIndicator color={GOLD}/>}<Pressable onPress={onClose} style={s.btn}><Text style={s.gold}>Kapat</Text></Pressable></View></Modal>;
 const i=Math.floor(cursor),here=frames[Math.min(i,frames.length-1)],next=frames[Math.min(i+1,frames.length-1)];
 const frame=here?(next&&next.event===here.event?lerp(here.frame,next.frame,cursor-i):here.frame):undefined;
 const shownUpTo=data.status==='finished'&&cursor>=frames.length-1?data.events.length-1:here?here.event:data.events.length-1;
 const shown=data.events.slice(0,shownUpTo+1),now=shown.at(-1);
 const score=data.status==='finished'&&shownUpTo>=data.events.length-1?[data.home_score??now?.home??0,data.away_score??now?.away??0]:[now?.home??0,now?.away??0];
 const kits=matchColors(data.home_kit??defaultKit(data.home_name),data.away_kit??defaultKit(data.away_name));
 const mine=sideState(data.events,data.my_side),pendingSubs=data.pending.flatMap(o=>o.subs??[]),pendingIds=new Set(pendingSubs.map(x=>x.athleteId)),pendingSlots=new Set(pendingSubs.map(x=>x.slot));
 const subsLeft=Math.max(0,MAX_SUBS-Math.max(mine?.subs??0,data.subs_used)-queue.length-pendingSubs.length);
 const minuteAt=Math.ceil((data.clock+30)/60);
 const send=async()=>{if(!queue.length&&!tactic)return;setBusy(true);setNote('');try{const r=await request<{minute:number;requested:number;applied:number}>(path+'/orders',token,{...(tactic?{tactic}:{}),...(queue.length?{subs:queue}:{})});setNote(r.minute+'. dakikada uygulanacak'+(r.requested>r.applied?' · '+(r.requested-r.applied)+' değişiklik yapılamadı (oyuncu oyunda değil)':'')+'.');setQueue([]);setTactic(null);setOut(null);await load()}catch(e){setNote(e instanceof Error?e.message:'Talimat gönderilemedi')}finally{setBusy(false)}};
 const nameOf=(id:string)=>mine?.bench.find(a=>a.id===id)?.name??'';
 return <Modal visible animationType="slide" onRequestClose={onClose}><View style={s.screen}><ScrollView contentContainerStyle={{padding:14,gap:12}}>
  <View style={s.head}><Pressable accessibilityRole="button" onPress={onClose} style={s.close}><Text style={s.gold}>‹ Kapat</Text></Pressable><Text style={[s.badge,live&&{color:'#ff8f86'}]}>{live?'● CANLI':data.status==='finished'?'MAÇ SONU · TEKRAR':'BAŞLAMADI'}</Text></View>
  <View style={s.board}><View style={{flex:1,alignItems:'center',gap:4}}><CrestView crest={data.home_crest??defaultCrest(data.home_name)} size={40}/><Text numberOfLines={2} style={[s.team,{color:'#fff'}]}>{data.home_name}</Text></View><View style={{alignItems:'center'}}><Text style={s.score}>{score[0]} : {score[1]}</Text><Text style={s.meta}>{now?.phase??'0′'}</Text></View><View style={{flex:1,alignItems:'center',gap:4}}><CrestView crest={data.away_crest??defaultCrest(data.away_name)} size={40}/><Text numberOfLines={2} style={[s.team,{color:'#fff'}]}>{data.away_name}</Text></View></View>
  {frames.length?<Pitch2D frame={frame} width={pitchWidth} mySide={data.my_side} colors={[kits.home.primary,kits.away.primary]}/>:<View style={[s.panel,{alignItems:'center'}]}><Text style={s.meta}>Bu maç için saha görüntüsü yok; anlatım aşağıda.</Text></View>}
  <Text style={s.body}>{(now?.text??'Takımlar sahada.').replaceAll('Ev sahibi',data.home_name).replaceAll('Deplasman',data.away_name)}</Text>
  {data.status==='finished'&&<View style={s.row}>{[1,2,4].map(v=><Pressable key={v} accessibilityRole="button" onPress={()=>{setSpeed(v);setPlaying(true)}} style={[s.chip,speed===v&&playing&&s.chipOn]}><Text style={s.gold}>{v}x</Text></Pressable>)}<Pressable accessibilityRole="button" onPress={()=>setPlaying(p=>!p)} style={s.chip}><Text style={s.gold}>{playing?'Duraklat':'Oynat'}</Text></Pressable><Pressable accessibilityRole="button" onPress={()=>setCursor(frames.length-1)} style={s.chip}><Text style={s.gold}>Sonuca atla</Text></Pressable><Pressable accessibilityRole="button" onPress={()=>{setCursor(0);setPlaying(true)}} style={s.chip}><Text style={s.gold}>Baştan</Text></Pressable></View>}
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
  <View style={s.panel}><Text style={s.label}>ANLATIM</Text>{shown.slice(-10).reverse().map((e,k)=><View key={k} style={s.event}><Text style={s.minute}>{e.phase}</Text><Text style={[s.body,{flex:1},e.incident?.manager&&{color:GOLD}]}>{e.text.replaceAll('Ev sahibi',data.home_name).replaceAll('Deplasman',data.away_name)}</Text></View>)}</View>
  {!!error&&<Text style={s.err}>{error}</Text>}
 </ScrollView></View></Modal>;
}

const s=StyleSheet.create({
 screen:{flex:1,backgroundColor:'#08111c'},
 head:{flexDirection:'row',justifyContent:'space-between',alignItems:'center'},
 close:{paddingVertical:10,paddingRight:14,minHeight:44,justifyContent:'center'},
 badge:{color:GOLD,fontWeight:'900',fontSize:12,letterSpacing:1},
 board:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:8,padding:12,borderRadius:12,borderWidth:1,borderColor:'#806a45',backgroundColor:'#0c1929'},
 team:{flex:1,fontWeight:'900',fontSize:14,textAlign:'center'},
 score:{color:'#fff',fontSize:30,fontWeight:'900'},
 meta:{color:'#afc0d5',fontSize:12,lineHeight:17},
 small:{color:'#8fa3ba',fontSize:11,lineHeight:16},
 body:{color:'#e9eff7',fontSize:13,lineHeight:19},
 gold:{color:GOLD,fontWeight:'800',fontSize:12},
 label:{color:GOLD,fontWeight:'900',fontSize:12,letterSpacing:.6},
 panel:{gap:8,padding:12,borderRadius:12,borderWidth:1,borderColor:'#2c3e55',backgroundColor:'#0c1726'},
 row:{flexDirection:'row',gap:8,flexWrap:'wrap'},
 wrap:{flexDirection:'row',flexWrap:'wrap',gap:6},
 chip:{minHeight:44,minWidth:56,paddingHorizontal:12,justifyContent:'center',alignItems:'center',borderWidth:1,borderColor:'#6e5c3d',borderRadius:9,backgroundColor:'#182b40'},
 chipOn:{backgroundColor:'#493c23',borderColor:'#dfbe78'},
 player:{minHeight:44,width:'31%',padding:7,borderWidth:1,borderColor:'#34495f',borderRadius:8,backgroundColor:'#102033',justifyContent:'center'},
 pos:{color:'#9de4bd',fontSize:10,fontWeight:'900'},
 pname:{color:'#fff',fontSize:12,fontWeight:'700'},
 queued:{flexDirection:'row',justifyContent:'space-between',alignItems:'center',padding:8,borderRadius:8,backgroundColor:'#1d2f22'},
 send:{minHeight:48,borderRadius:10,backgroundColor:'#d9b46a',justifyContent:'center',alignItems:'center'},
 sendText:{color:'#10151c',fontWeight:'900',fontSize:14},
 note:{color:'#9de4bd',fontSize:12,fontWeight:'700'},
 err:{color:'#ff9994',fontSize:12,fontWeight:'700'},
 event:{flexDirection:'row',gap:8,paddingVertical:6,borderBottomWidth:1,borderColor:'#1f3044'},
 minute:{width:36,color:'#dfc481',fontWeight:'900',fontSize:11},
 btn:{marginTop:12,padding:12,borderWidth:1,borderColor:'#6e5c3d',borderRadius:9},
});
