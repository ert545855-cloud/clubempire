// Season-end ceremony: a once-per-season reveal of the league's awards, plus the club's trophy cabinet.
import React,{useCallback,useEffect,useRef,useState} from 'react';
import {AccessibilityInfo,ActivityIndicator,Animated,Easing,Modal,Pressable,ScrollView,StyleSheet,Text,View} from 'react-native';
import {Icon,Panel,SectionHead,T} from './ui-kit';
import {AthleteFace} from './athlete-face';

type Request=<R>(path:string,token:string,body?:object)=>Promise<R>;
type Stat=Record<string,number>;
type Award={award:string;slot:number;club_id:string;athlete_id:string|null;name:string;club_name:string;position:string|null;stat:Stat;reward:string;mine:boolean};
type Ceremony={seasonId:string;endsAt:string;division:number;seen:boolean;awards:Award[];mine:{rank:number;peers:number;amount:string;divisionBefore:number;divisionNow:number;board:{target:string;status:string}|null}};
type Cabinet={season_id:string;ends_at:string;division:number;award:string;name:string;position:string|null;stat:Stat;reward:string};
export type AwardsData={ceremony:Ceremony|null;cabinet:Cabinet[];titles:number;names:Record<string,string>};

const money=(v:string)=>(Number(v)/100).toLocaleString('tr-TR')+' ₺';
const seasonName=(iso:string)=>new Date(iso).toLocaleDateString('tr-TR',{month:'long',year:'numeric'})+' sezonu';
function statLine(a:{award:string;stat:Stat}){
 const s=a.stat;if(a.award==='champion')return (s.points??0)+' puan · '+(s.won??0)+'G '+(s.drawn??0)+'B '+(s.lost??0)+'M · averaj '+((s.gf??0)-(s.ga??0));
 const parts=[(s.apps??0)+' maç'];
 if(a.award==='golden_glove')parts.push((s.saves??0)+' kurtarış');else{if(s.goals)parts.push(s.goals+' gol');if(s.assists)parts.push(s.assists+' asist')}
 if(s.rating)parts.push('ort. '+Number(s.rating).toFixed(1));return parts.join(' · ');
}
function fateText(m:Ceremony['mine']){
 if(m.divisionNow<m.divisionBefore)return 'Üst lige yükseldin: artık '+m.divisionNow+'. Lig.';
 if(m.divisionNow>m.divisionBefore)return 'Alt lige düştün: yeni sezonda '+m.divisionNow+'. Lig.';
 return m.divisionBefore+'. Ligde kalıyorsun.';
}

/** Loads the ceremony; opens itself once per season, and on demand from the awards card. */
export function useAwards(sport:string,token:string,request:Request){
 const [data,setData]=useState<AwardsData|null>(null),[error,setError]=useState('');
 const load=useCallback(async()=>{try{setData(await request<AwardsData>('/awards/'+sport,token));setError('')}catch(e){setError(e instanceof Error?e.message:'Ödüller alınamadı')}},[sport,token,request]);
 useEffect(()=>{setData(null);void load()},[load]);
 const markSeen=useCallback(async(seasonId:string)=>{try{await request('/awards/'+sport+'/seen',token,{seasonId});setData(d=>d&&d.ceremony?{...d,ceremony:{...d.ceremony,seen:true}}:d)}catch{}},[sport,token,request]);
 return {data,error,reload:load,markSeen};
}

export function CeremonyModal({ceremony,names,visible,onClose}:{ceremony:Ceremony;names:Record<string,string>;visible:boolean;onClose:()=>void}){
 const solo=ceremony.awards.filter(a=>a.award!=='best_xi'),xi=ceremony.awards.filter(a=>a.award==='best_xi');
 const steps=1+solo.length+(xi.length?1:0);
 const [step,setStep]=useState(0),fade=useRef(new Animated.Value(0)).current,[reduce,setReduce]=useState(false);
 useEffect(()=>{if(visible)setStep(0)},[visible]);
 useEffect(()=>{let on=true;AccessibilityInfo.isReduceMotionEnabled().then(v=>{if(on)setReduce(v)}).catch(()=>{});return()=>{on=false}},[]);
 useEffect(()=>{fade.setValue(reduce?1:0);if(!reduce)Animated.timing(fade,{toValue:1,duration:520,easing:Easing.out(Easing.cubic),useNativeDriver:true}).start()},[step,reduce,fade]);
 const last=step>=steps-1,m=ceremony.mine;
 const scale=fade.interpolate({inputRange:[0,1],outputRange:[.94,1]});
 const award=step>0&&step<=solo.length?solo[step-1]:null;
 return <Modal visible={visible} animationType="fade" onRequestClose={onClose} transparent={false}>
  <View style={c.stage}>
   <View style={c.top}><Text style={c.season}>{seasonName(ceremony.endsAt)} · {ceremony.division}. Lig</Text>
    <Pressable accessibilityRole="button" accessibilityLabel="Töreni kapat" onPress={onClose} hitSlop={12}><Text style={c.skip}>Kapat</Text></Pressable></View>
   <Animated.View style={[c.body,{opacity:fade,transform:[{scale}]}]}>
    {step===0&&<>
     <Text style={c.kicker}>Sezon sonu töreni</Text>
     <Text style={c.rank}>{m.rank}.</Text>
     <Text style={c.rankSub}>{m.peers} takım arasında</Text>
     <Text style={c.line}>{fateText(m)}</Text>
     {Number(m.amount)>0&&<Text style={c.prize}>Sıralama ödülü {money(m.amount)}</Text>}
     {m.board&&<Text style={c.line}>Yönetim hedefi: {m.board.target} · {m.board.status==='met'?'başarıldı':m.board.status==='missed'?'kaçırıldı':'değerlendiriliyor'}</Text>}
     <Text style={c.hint}>{solo.length?'Şimdi ödüller:':'Bu ligde bu sezon bireysel ödül çıkmadı.'}</Text>
    </>}
    {award&&<>
     <Text style={c.kicker}>{names[award.award]??award.award}</Text>
     {award.athlete_id?<View style={c.face}><AthleteFace id={award.athlete_id} size={132} hero/></View>:<View style={c.cup}><Icon name="trophy" size={84} color={T.gold} width={1.4}/></View>}
     <Text style={c.winner}>{award.name}</Text>
     {award.athlete_id&&<Text style={c.club}>{award.position} · {award.club_name}</Text>}
     <Text style={c.line}>{statLine(award)}</Text>
     {award.mine&&<Text style={c.mine}>{award.award==='champion'?'Şampiyon sensin!':'Senin oyuncun'}{Number(award.reward)>0?' · '+money(award.reward)+' ödül':''}</Text>}
    </>}
    {step===steps-1&&xi.length>0&&step>solo.length&&<>
     <Text style={c.kicker}>{names.best_xi}</Text>
     <XI players={xi}/>
    </>}
   </Animated.View>
   <View style={c.foot}>
    <View style={c.dots}>{Array.from({length:steps},(_,i)=><View key={i} style={[c.dot,i===step&&c.dotOn]}/>)}</View>
    <Pressable accessibilityRole="button" onPress={()=>last?onClose():setStep(step+1)} style={c.next}><Text style={c.nextText}>{last?'Töreni bitir':step===0?'Ödülleri göster':'Sıradaki ödül'}</Text></Pressable>
   </View>
  </View>
 </Modal>;
}

function XI({players}:{players:Award[]}){
 // 4-3-3 from the back: GK, defenders, midfielders, forwards (slots are ordered that way on the server).
 const rows=[players.slice(8,11),players.slice(5,8),players.slice(1,5),players.slice(0,1)].filter(r=>r.length);
 return <View style={c.pitch}>{rows.map((r,i)=><View key={i} style={c.xiRow}>{r.map(p=><View key={p.slot} style={c.xiCell}>
  {p.athlete_id&&<AthleteFace id={p.athlete_id} size={44}/>}
  <Text style={[c.xiName,p.mine&&{color:T.gold}]} numberOfLines={1}>{p.name.split(' ').slice(-1)[0]}</Text>
  <Text style={c.xiRating}>{p.stat.rating?Number(p.stat.rating).toFixed(1):''}</Text>
 </View>)}</View>)}</View>;
}

/** Opens the ceremony automatically the first time after a season ends. */
export function CeremonyHost({sport,token,request}:{sport:string;token:string;request:Request}){
 const {data,markSeen}=useAwards(sport,token,request),[open,setOpen]=useState(false);
 useEffect(()=>{if(data?.ceremony&&!data.ceremony.seen)setOpen(true)},[data?.ceremony?.seasonId,data?.ceremony?.seen]);
 if(!data?.ceremony)return null;const cer=data.ceremony;
 return <CeremonyModal ceremony={cer} names={data.names} visible={open} onClose={()=>{setOpen(false);void markSeen(cer.seasonId)}}/>;
}

export function AwardsCard({sport,token,request}:{sport:string;token:string;request:Request}){
 const {data,error,markSeen}=useAwards(sport,token,request),[open,setOpen]=useState(false);
 if(sport!=='football')return null;
 const cer=data?.ceremony,mine=data?.cabinet??[];
 const counts=mine.reduce<Record<string,number>>((m,x)=>{m[x.award]=(m[x.award]??0)+1;return m},{});
 return <Panel>
  <SectionHead icon="trophy" title="Ödüller ve kupa dolabı" detail={data?data.titles+' şampiyonluk':undefined}/>
  {error?<Text style={c.muted}>{error}</Text>:!data?<ActivityIndicator color={T.gold}/>:<>
   {!cer?<Text style={c.muted}>Lig sezonu bitip bütün maçlar oynanınca sezon sonu töreni yapılır: şampiyon, sezonun oyuncusu, gol ve asist kralı, altın eldiven, sezonun genci ve sezonun 11'i gerçek maç istatistiklerinden seçilir.</Text>:<>
    <Text style={c.sub}>{seasonName(cer.endsAt)} · {cer.division}. Lig · {cer.mine.rank}. sıra</Text>
    {cer.awards.filter(a=>a.award!=='best_xi').map(a=><View key={a.award} style={c.row}>
     <Text style={c.rowAward}>{data.names[a.award]}</Text>
     <View style={{flex:1}}><Text style={[c.rowName,a.mine&&{color:T.gold}]} numberOfLines={1}>{a.name}</Text><Text style={c.muted} numberOfLines={1}>{a.athlete_id?a.club_name+' · ':''}{statLine(a)}</Text></View>
    </View>)}
    <Pressable accessibilityRole="button" onPress={()=>setOpen(true)} style={c.replay}><Text style={c.replayText}>Töreni izle</Text></Pressable>
    <CeremonyModal ceremony={cer} names={data.names} visible={open} onClose={()=>{setOpen(false);if(!cer.seen)void markSeen(cer.seasonId)}}/>
   </>}
   <Text style={c.sub}>Kupa dolabı</Text>
   {!mine.length?<Text style={c.muted}>Henüz kulübüne ödül gelmedi.</Text>:<>
    <View style={c.chips}>{Object.entries(counts).map(([k,n])=><View key={k} style={c.chip}><Text style={c.chipText}>{data.names[k]??k} ×{n}</Text></View>)}</View>
    {mine.slice(0,8).map((x,i)=><Text key={x.season_id+x.award+i} style={c.muted}>{new Date(x.ends_at).toLocaleDateString('tr-TR',{month:'short',year:'numeric'})} · {data.names[x.award]} · {x.name}</Text>)}
   </>}
  </>}
 </Panel>;
}

const c=StyleSheet.create({
 stage:{flex:1,backgroundColor:'#040a16',paddingHorizontal:22,paddingTop:52,paddingBottom:30},
 top:{flexDirection:'row',justifyContent:'space-between',alignItems:'center'},
 season:{color:T.muted,fontSize:13,fontWeight:'700'},
 skip:{color:T.muted,fontSize:14,fontWeight:'800'},
 body:{flex:1,alignItems:'center',justifyContent:'center',gap:10},
 kicker:{color:T.gold,fontSize:15,fontWeight:'900',letterSpacing:.4,textAlign:'center'},
 rank:{color:T.text,fontSize:120,fontWeight:'900',lineHeight:126},
 rankSub:{color:T.muted,fontSize:15,marginTop:-6},
 line:{color:T.text,fontSize:15,lineHeight:22,textAlign:'center',fontWeight:'600'},
 prize:{color:T.gold,fontSize:16,fontWeight:'900'},
 hint:{color:T.muted,fontSize:13,marginTop:16},
 face:{borderRadius:20,borderWidth:2,borderColor:T.gold,overflow:'hidden',marginVertical:6},
 cup:{width:150,height:150,borderRadius:75,alignItems:'center',justifyContent:'center',backgroundColor:'rgba(242,193,78,.08)',borderWidth:1,borderColor:T.goldDeep},
 winner:{color:T.text,fontSize:30,fontWeight:'900',textAlign:'center'},
 club:{color:T.muted,fontSize:14,fontWeight:'700'},
 mine:{color:T.gold,fontSize:14,fontWeight:'900',marginTop:4,paddingHorizontal:12,paddingVertical:6,borderRadius:999,borderWidth:1,borderColor:T.gold},
 foot:{gap:16},
 dots:{flexDirection:'row',justifyContent:'center',gap:6},
 dot:{width:6,height:6,borderRadius:3,backgroundColor:T.lineSoft},
 dotOn:{backgroundColor:T.gold,width:18},
 next:{backgroundColor:T.gold,borderRadius:14,paddingVertical:15,alignItems:'center'},
 nextText:{color:'#1a1405',fontSize:16,fontWeight:'900'},
 pitch:{alignSelf:'stretch',gap:14,paddingVertical:16,paddingHorizontal:6,borderRadius:16,backgroundColor:'#0b2a1c',borderWidth:1,borderColor:'#1d5a3c'},
 xiRow:{flexDirection:'row',justifyContent:'space-evenly'},
 xiCell:{alignItems:'center',width:74,gap:3},
 xiName:{color:T.text,fontSize:12,fontWeight:'800'},
 xiRating:{color:T.goldSoft,fontSize:11,fontWeight:'800'},
 muted:{color:T.muted,fontSize:12.5,lineHeight:18},
 sub:{color:T.gold,fontSize:13,fontWeight:'900',marginTop:10,marginBottom:4},
 row:{flexDirection:'row',alignItems:'center',gap:10,borderTopWidth:1,borderColor:T.lineSoft,paddingVertical:8},
 rowAward:{width:118,color:T.muted,fontSize:12,fontWeight:'800'},
 rowName:{color:T.text,fontSize:14,fontWeight:'800'},
 replay:{marginTop:8,borderWidth:1,borderColor:T.gold,borderRadius:12,paddingVertical:11,alignItems:'center'},
 replayText:{color:T.gold,fontWeight:'900',fontSize:14},
 chips:{flexDirection:'row',flexWrap:'wrap',gap:6,marginBottom:4},
 chip:{borderRadius:999,borderWidth:1,borderColor:T.goldDeep,paddingHorizontal:10,paddingVertical:4},
 chipText:{color:T.goldSoft,fontSize:12,fontWeight:'800'},
});
