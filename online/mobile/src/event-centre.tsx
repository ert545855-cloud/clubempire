// Event centre (time-limited events) and the 20-level season pass.
import React,{useCallback,useEffect,useState} from 'react';
import {ActivityIndicator,Pressable,ScrollView,StyleSheet,Text,View} from 'react-native';
import {Bar,Icon,Panel,SectionHead,T} from './ui-kit';

type Request=<R>(path:string,token:string,body?:object)=>Promise<R>;
type Tier={tier:number;need:number;gold:number;cash:string;xp:number;done:boolean;claimed:boolean};
type GameEvent={id:string;metric:string;title:string;description:string;starts_at:string;ends_at:string;status:'live'|'upcoming'|'ended';progress:number;auto:boolean;claimableUntil:string;tiers:Tier[]};
type Prize={cash:string|null;gold:number;name:string|null;claimed:boolean};
type Pass={period:string;endsAt:string;xp:number;level:number;xpPerLevel:number;active:boolean;levels:{level:number;xp:number;free:Prize;premium:Prize}[];sources:{source:string;xp:number}[]};

const money=(v:string)=>{const tl=Number(v)/100;return tl>=1e6?(tl/1e6).toLocaleString('tr-TR',{maximumFractionDigits:1})+' Mn ₺':tl>=1e4?(tl/1e3).toLocaleString('tr-TR',{maximumFractionDigits:1})+' bin ₺':tl.toLocaleString('tr-TR')+' ₺'};
const until=(iso:string)=>{const ms=Date.parse(iso)-Date.now();if(ms<=0)return 'bitti';const d=Math.floor(ms/86400000),h=Math.floor(ms%86400000/3600000),m=Math.floor(ms%3600000/60000);return d?d+'g '+h+'s':h?h+'s '+m+'dk':m+'dk'};
const SOURCE:Record<string,string>={rewards:'Görev ve giriş ödülleri',league:'Lig maçları',continental:'Kıta Kupası',event:'Etkinlikler'};

export function EventsPanel({token,request,compact,onOpen,onChanged}:{token:string;request:Request;compact?:boolean;onOpen?:()=>void;onChanged?:()=>void}){
 const [list,setList]=useState<GameEvent[]|null>(null),[error,setError]=useState(''),[busy,setBusy]=useState('');
 const load=useCallback(async()=>{try{setList((await request<{events:GameEvent[]}>('/events',token)).events);setError('')}catch(e){setError(e instanceof Error?e.message:'Etkinlikler alınamadı')}},[token,request]);
 useEffect(()=>{void load()},[load]);
 const claim=async(e:GameEvent,t:Tier)=>{setBusy(e.id+t.tier);try{setList((await request<{events:GameEvent[]}>('/events/'+e.id+'/claim/'+t.tier,token,{})).events);onChanged?.()}catch(x){setError(x instanceof Error?x.message:'Ödül alınamadı')}finally{setBusy('')}};
 const shown=(list??[]).filter(e=>compact?e.status==='live':true);
 return <Panel>
  <SectionHead icon="bolt" title={compact?'Etkinlik':'Etkinlik merkezi'} detail={compact&&shown[0]?until(shown[0].ends_at)+' kaldı':undefined}/>
  {error?<Text style={s.error}>{error}</Text>:null}
  {!list?<ActivityIndicator color={T.gold}/>:!shown.length?<Text style={s.muted}>Şu an etkinlik yok.</Text>:shown.map(e=>{const max=e.tiers[e.tiers.length-1].need;
   return <View key={e.id} style={s.event}>
    <View style={s.rowBetween}><Text style={s.title}>{e.title}</Text><Text style={[s.badge,e.status==='live'?s.live:e.status==='upcoming'?s.soon:s.ended]}>{e.status==='live'?'Canlı · '+until(e.ends_at):e.status==='upcoming'?until(e.starts_at)+' sonra':'Bitti'}</Text></View>
    <Text style={s.muted}>{e.description}</Text>
    {e.status!=='upcoming'&&<><View style={s.track}><Bar value={Math.min(100,e.progress/max*100)} color={T.gold}/>
     {e.tiers.map(t=><View key={t.tier} style={[s.mark,{left:`${t.need/max*100}%` as `${number}%`}]}/>)}</View>
     <Text style={s.progress}>{e.progress} / {max}</Text></>}
    {!compact&&e.tiers.map(t=><View key={t.tier} style={s.tier}>
     <Text style={[s.need,t.done&&{color:T.green}]}>{t.need}</Text>
     <Text style={s.prize} numberOfLines={1}>◆ {t.gold} · {money(t.cash)} · {t.xp} XP</Text>
     {t.claimed?<Icon name="star" size={16} color={T.green}/>:t.done&&e.status!=='upcoming'?<Pressable accessibilityRole="button" disabled={!!busy} onPress={()=>void claim(e,t)} style={s.claim}><Text style={s.claimText}>{busy===e.id+t.tier?'…':'Al'}</Text></Pressable>:<Text style={s.dim}>—</Text>}
    </View>)}
    {!compact&&e.status==='ended'&&<Text style={s.dim}>Ödüller {until(e.claimableUntil)} içinde alınabilir.</Text>}
   </View>})}
  {compact&&onOpen&&<Pressable accessibilityRole="button" onPress={onOpen} style={s.link}><Text style={s.linkText}>Etkinlik merkezi ve sezon kartı</Text></Pressable>}
 </Panel>;
}

export function SeasonPassPanel({token,request,onChanged}:{token:string;request:Request;onChanged?:()=>void}){
 const [p,setP]=useState<Pass|null>(null),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 const load=useCallback(async()=>{try{setP(await request<Pass>('/season-pass',token));setError('')}catch(e){setError(e instanceof Error?e.message:'Sezon kartı alınamadı')}},[token,request]);
 useEffect(()=>{void load()},[load]);
 const claim=async(body:object)=>{setBusy(true);try{setP(await request<Pass>('/season-pass/claim',token,body));setError('');onChanged?.()}catch(e){setError(e instanceof Error?e.message:'Ödül alınamadı')}finally{setBusy(false)}};
 if(!p)return <Panel>{error?<Text style={s.error}>{error}</Text>:<ActivityIndicator color={T.gold}/>}</Panel>;
 const into=p.xp-p.level*p.xpPerLevel,pending=p.levels.filter(l=>l.level<=p.level&&(!l.free.claimed||(p.active&&!l.premium.claimed))).length;
 const prize=(x:Prize)=>[x.name,x.gold?'◆ '+x.gold:null,x.cash?money(x.cash):null].filter(Boolean).join(' · ');
 return <Panel>
  <SectionHead icon="trophy" title="Sezon kartı" detail={until(p.endsAt)+' kaldı'}/>
  <View style={s.levelRow}><Text style={s.level}>{p.level}</Text><View style={{flex:1,gap:4}}><Text style={s.muted}>Seviye · {p.xp} XP</Text>{p.level<20&&<Bar value={into/p.xpPerLevel*100} color={T.gold}/>}<Text style={s.dim}>{p.level<20?(p.xpPerLevel-into)+' XP sonra seviye '+(p.level+1):'En üst seviye'}</Text></View></View>
  <Text style={s.muted}>XP kaynakları: {p.sources.filter(x=>x.xp>0).map(x=>(SOURCE[x.source]??x.source)+' '+x.xp).join(' · ')||'henüz yok'}. Lig galibiyeti 15, beraberlik 6; Kıta Kupası galibiyeti 25 XP.</Text>
  {!p.active&&<Text style={s.note}>Premium yol için mağazadan sezon kartını aç (100 altın). Premium ödüller yalnızca altın ve sezonluk kozmetiklerdir.</Text>}
  {error?<Text style={s.error}>{error}</Text>:null}
  {pending>0&&<Pressable accessibilityRole="button" disabled={busy} onPress={()=>void claim({all:true})} style={s.all}><Text style={s.claimText}>Tüm ödülleri al ({pending})</Text></Pressable>}
  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{gap:8,paddingVertical:10}}>
   {p.levels.map(l=>{const reached=l.level<=p.level;return <View key={l.level} style={[s.col,reached&&s.colOn]}>
    <Text style={[s.colNo,reached&&{color:T.gold}]}>{l.level}</Text>
    {(['free','premium'] as const).map(t=>{const x=l[t],locked=t==='premium'&&!p.active;return <Pressable key={t} accessibilityRole="button" accessibilityLabel={(t==='free'?'Ücretsiz':'Premium')+' seviye '+l.level+': '+prize(x)} disabled={busy||!reached||x.claimed||locked} onPress={()=>void claim({level:l.level,track:t})} style={[s.cell,t==='premium'&&s.cellPremium,x.claimed&&s.cellDone,reached&&!x.claimed&&!locked&&s.cellReady]}>
     <Text style={s.cellTrack}>{t==='free'?'Ücretsiz':'Premium'}</Text>
     <Text style={s.cellPrize} numberOfLines={3}>{prize(x)}</Text>
     <Text style={s.cellState}>{x.claimed?'Alındı':!reached?'—':locked?'Kilitli':'Al'}</Text>
    </Pressable>})}
   </View>})}
  </ScrollView>
 </Panel>;
}

const s=StyleSheet.create({
 muted:{color:T.muted,fontSize:12.5,lineHeight:18},
 dim:{color:T.dim,fontSize:12},
 note:{color:T.goldSoft,fontSize:12.5,lineHeight:18,marginTop:6},
 error:{color:T.red,fontSize:12.5,marginVertical:4},
 rowBetween:{flexDirection:'row',justifyContent:'space-between',alignItems:'center',gap:8},
 event:{gap:6,paddingVertical:10,borderTopWidth:1,borderColor:T.lineSoft},
 title:{color:T.text,fontSize:16,fontWeight:'900',flexShrink:1},
 badge:{fontSize:11.5,fontWeight:'900',paddingHorizontal:8,paddingVertical:3,borderRadius:999,overflow:'hidden'},
 live:{color:'#06111f',backgroundColor:T.green},soon:{color:T.text,backgroundColor:T.panelHi},ended:{color:T.muted,backgroundColor:T.panel},
 track:{position:'relative',justifyContent:'center',marginTop:4},
 mark:{position:'absolute',width:2,height:12,marginLeft:-1,backgroundColor:T.text,opacity:.6},
 progress:{color:T.text,fontSize:13,fontWeight:'900'},
 tier:{flexDirection:'row',alignItems:'center',gap:10,paddingVertical:6},
 need:{width:34,color:T.text,fontSize:14,fontWeight:'900'},
 prize:{flex:1,color:T.goldSoft,fontSize:12.5,fontWeight:'700'},
 claim:{backgroundColor:T.gold,borderRadius:10,paddingHorizontal:14,paddingVertical:7},
 claimText:{color:'#1a1405',fontWeight:'900',fontSize:13},
 link:{marginTop:10,borderWidth:1,borderColor:T.gold,borderRadius:12,paddingVertical:11,alignItems:'center'},
 linkText:{color:T.gold,fontWeight:'900',fontSize:14},
 levelRow:{flexDirection:'row',alignItems:'center',gap:14,marginBottom:8},
 level:{color:T.gold,fontSize:44,fontWeight:'900',minWidth:52,textAlign:'center'},
 all:{backgroundColor:T.gold,borderRadius:12,paddingVertical:11,alignItems:'center',marginTop:10},
 col:{width:104,gap:6,padding:6,borderRadius:12,backgroundColor:T.panel,borderWidth:1,borderColor:T.lineSoft},
 colOn:{borderColor:T.goldDeep},
 colNo:{color:T.dim,fontSize:13,fontWeight:'900',textAlign:'center'},
 cell:{minHeight:86,borderRadius:9,padding:7,gap:3,backgroundColor:'rgba(255,255,255,.03)',borderWidth:1,borderColor:T.lineSoft},
 cellPremium:{backgroundColor:'rgba(242,193,78,.06)'},
 cellReady:{borderColor:T.gold},
 cellDone:{opacity:.55},
 cellTrack:{color:T.dim,fontSize:10.5,fontWeight:'800'},
 cellPrize:{color:T.text,fontSize:11.5,fontWeight:'800',flex:1},
 cellState:{color:T.gold,fontSize:11,fontWeight:'900'},
});
