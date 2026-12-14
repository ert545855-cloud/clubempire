// Daily login reward (7-day cycle) and achievements with badges.
import React,{useCallback,useEffect,useState} from 'react';
import {Pressable,StyleSheet,Text,View} from 'react-native';

type Request=<T>(path:string,token?:string,body?:object)=>Promise<T>;
type Daily={today:string;claimed:boolean;streak:number;best:number;day:number;rewards:{day:number;gold:number;cash:string;label:string}[]};
type Achievement={code:string;title:string;description:string;icon:string;tier:'bronze'|'silver'|'gold';target:number;gold:number;progress:number;unlocked_at:string|null;metric:string};
const GOLD='#f0d38c';
export const TIER:Record<Achievement['tier'],{name:string;color:string}>={bronze:{name:'Bronz',color:'#d29a6a'},silver:{name:'Gümüş',color:'#c9d4e0'},gold:{name:'Altın',color:'#f2ce7c'}};
const fmt=(a:Achievement,v:number)=>a.metric==='cash'||a.metric==='big_buy'?new Intl.NumberFormat('tr-TR',{maximumFractionDigits:0}).format(v/100)+' ₺':String(v);

export function DailyRewardCard({token,request,onChanged,compact=false}:{token:string;request:Request;onChanged?:()=>void|Promise<void>;compact?:boolean}){
 const [d,setD]=useState<Daily|null>(null),[busy,setBusy]=useState(false),[msg,setMsg]=useState('');
 const load=useCallback(async()=>{try{setD(await request<Daily>('/daily-reward',token))}catch{}},[request,token]);
 useEffect(()=>{void load()},[load]);
 if(!d||(compact&&d.claimed))return null;
 const claim=async()=>{setBusy(true);setMsg('');try{const r=await request<{label:string;streak:number;achievements:{title:string;icon:string;gold:number}[]}>('/daily-reward/claim',token,{});
  setMsg('+'+r.label+' · '+r.streak+'. gün'+(r.achievements.length?' · '+r.achievements.map(a=>a.icon+' '+a.title).join(', '):''));await load();await onChanged?.()}catch(e){setMsg(e instanceof Error?e.message:'Alınamadı')}finally{setBusy(false)}};
 const shown=d.claimed?((d.streak-1)%7)+1:d.day;
 return <View style={s.card}>
  <View style={s.between}><Text style={s.label}>GÜNLÜK GİRİŞ ÖDÜLÜ</Text><Text style={s.small}>Seri {d.streak} gün · En iyi {d.best}</Text></View>
  <View style={s.strip}>{d.rewards.map(r=>{const done=r.day<shown||(d.claimed&&r.day===shown),today=!d.claimed&&r.day===d.day;
   return <View key={r.day} accessibilityLabel={r.day+'. gün '+r.label+(done?' alındı':today?' bugün':'')} style={[s.day,done&&s.dayDone,today&&s.dayToday,r.day===7&&{flex:1.4}]}>
    <Text style={[s.dayNo,today&&{color:'#10151c'}]}>{r.day}. gün</Text><Text style={s.dayIcon}>{done?'✓':r.gold&&r.cash!=='0'?'🎁':r.gold?'🪙':'💵'}</Text><Text numberOfLines={2} style={[s.dayText,today&&{color:'#10151c'}]}>{r.label}</Text></View>})}</View>
  {d.claimed?<Text style={s.small}>Bugünün ödülü alındı. Yarın {d.rewards[shown%7].label} seni bekliyor; bir gün kaçırırsan seri baştan başlar.</Text>
   :<Pressable accessibilityRole="button" disabled={busy} onPress={()=>void claim()} style={[s.button,busy&&{opacity:.5}]}><Text style={s.buttonText}>{busy?'Alınıyor…':'Ödülü al · '+d.rewards[d.day-1].label}</Text></Pressable>}
  {!!msg&&<Text style={s.ok}>{msg}</Text>}
 </View>;
}

export function AchievementsList({token,request}:{token:string;request:Request}){
 const [data,setData]=useState<{achievements:Achievement[];unlocked:number;total:number;fresh:string[]}|null>(null),[error,setError]=useState(''),[filter,setFilter]=useState<'all'|'open'|'done'>('all');
 useEffect(()=>{request<typeof data>('/achievements',token).then(v=>{setData(v);setError('')}).catch(e=>setError(e instanceof Error?e.message:'Yüklenemedi'))},[request,token]);
 if(error)return <Text style={s.err}>{error}</Text>;
 if(!data)return null;
 const list=data.achievements.filter(a=>filter==='all'||(filter==='done'?a.unlocked_at:!a.unlocked_at)).sort((a,b)=>Number(!!b.unlocked_at)-Number(!!a.unlocked_at)||b.progress/b.target-a.progress/a.target);
 return <View style={{gap:8}}>
  <View style={s.between}><Text style={s.label}>BAŞARIMLAR</Text><Text style={s.gold}>{data.unlocked}/{data.total}</Text></View>
  <View style={s.track}><View style={{width:`${Math.round(data.unlocked/data.total*100)}%`,height:6,backgroundColor:GOLD,borderRadius:3}}/></View>
  {data.fresh.length>0&&<Text style={s.ok}>Yeni açıldı: {data.fresh.map(c=>data.achievements.find(a=>a.code===c)?.title).join(', ')}</Text>}
  <View style={s.row}>{([['all','Tümü'],['open','Devam eden'],['done','Açılan']] as const).map(([k,l])=><Pressable key={k} accessibilityRole="button" onPress={()=>setFilter(k)} style={[s.chip,filter===k&&s.chipOn]}><Text style={s.gold}>{l}</Text></Pressable>)}</View>
  {list.map(a=>{const done=!!a.unlocked_at,t=TIER[a.tier];return <View key={a.code} style={[s.item,done&&{borderColor:t.color}]}>
   <View style={[s.badge,{borderColor:t.color,opacity:done?1:.45}]}><Text style={{fontSize:22}}>{a.icon}</Text></View>
   <View style={{flex:1,gap:3}}><View style={s.between}><Text style={[s.title,!done&&{color:'#c7d3e0'}]}>{a.title}</Text><Text style={[s.tier,{color:t.color}]}>{t.name} · {a.gold} altın</Text></View>
    <Text style={s.small}>{a.description}</Text>
    {done?<Text style={[s.small,{color:'#9de4bd'}]}>Açıldı · {new Date(a.unlocked_at!).toLocaleDateString('tr-TR')}</Text>:<View style={{gap:3}}><View style={s.track}><View style={{width:`${Math.min(100,Math.round(a.progress/a.target*100))}%`,height:6,backgroundColor:t.color,borderRadius:3}}/></View><Text style={s.small}>{fmt(a,a.progress)} / {fmt(a,a.target)}</Text></View>}</View>
  </View>})}
 </View>;
}

const s=StyleSheet.create({
 card:{gap:10,padding:14,borderRadius:12,borderWidth:1,borderColor:'#806a45',backgroundColor:'#0c1a31'},
 between:{flexDirection:'row',justifyContent:'space-between',alignItems:'center',gap:8},
 label:{color:GOLD,fontWeight:'900',fontSize:12,letterSpacing:.6},
 small:{color:'#8fa3ba',fontSize:11,lineHeight:16},
 gold:{color:GOLD,fontWeight:'800',fontSize:12},
 ok:{color:'#9de4bd',fontSize:12,fontWeight:'700',lineHeight:17},
 err:{color:'#ff9994',fontSize:12,fontWeight:'700'},
 strip:{flexDirection:'row',gap:4},
 day:{flex:1,minHeight:82,borderRadius:8,borderWidth:1,borderColor:'#1f3a66',backgroundColor:'#0a1420',alignItems:'center',justifyContent:'center',padding:3,gap:2},
 dayDone:{backgroundColor:'#163126',borderColor:'#2f6b52'},
 dayToday:{backgroundColor:'#d9b46a',borderColor:GOLD},
 dayNo:{color:'#9fb2c7',fontSize:9,fontWeight:'900'},
 dayIcon:{fontSize:16},
 dayText:{color:'#e9eff7',fontSize:9,fontWeight:'700',textAlign:'center'},
 button:{minHeight:48,borderRadius:10,backgroundColor:'#d9b46a',justifyContent:'center',alignItems:'center'},
 buttonText:{color:'#10151c',fontWeight:'900',fontSize:14},
 track:{height:6,borderRadius:3,backgroundColor:'#ffffff1a',overflow:'hidden'},
 row:{flexDirection:'row',gap:8,flexWrap:'wrap'},
 chip:{minHeight:40,paddingHorizontal:12,justifyContent:'center',borderWidth:1,borderColor:'#6e5c3d',borderRadius:9,backgroundColor:'#182b40'},
 chipOn:{backgroundColor:'#493c23',borderColor:'#dfbe78'},
 item:{flexDirection:'row',gap:10,padding:11,borderRadius:12,borderWidth:1,borderColor:'#1f3a66',backgroundColor:'#0c1a31'},
 badge:{width:48,height:48,borderRadius:24,borderWidth:2,alignItems:'center',justifyContent:'center',backgroundColor:'#101d2c'},
 title:{color:'#fff',fontWeight:'900',fontSize:14,flexShrink:1},
 tier:{fontSize:10,fontWeight:'900'},
});
