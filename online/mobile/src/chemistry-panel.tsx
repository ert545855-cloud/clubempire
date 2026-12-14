import React,{useEffect,useState} from 'react';
import {ActivityIndicator,Modal,Pressable,StyleSheet,Text,View} from 'react-native';
type TeamChemistry={score:number;effectPercent:number;repeatedXI:number;historyCount:number;rotationChanges:number;outOfPosition:number;missing:number;averageTenureDays:number;reasons:string[]};
type Props={token:string;request:<T>(path:string,token?:string,body?:object)=>Promise<T>;formation:string;players:{athleteId:string;slot:number}[];refreshKey:unknown;variant?:'panel'|'tile'};
export function ChemistryPanel({token,request,formation,players,refreshKey,variant='panel'}:Props){
 const [open,setOpen]=useState(false);
 const key=JSON.stringify({formation,players:players.map(({athleteId,slot})=>({athleteId,slot})).sort((a,b)=>a.slot-b.slot)});
 const [data,setData]=useState<TeamChemistry|null>(null),[error,setError]=useState(''),[loading,setLoading]=useState(false),[reload,setReload]=useState(0);
 useEffect(()=>{let active=true;setData(null);setError('');if(!formation)return;setLoading(true);
 const t=setTimeout(()=>{request<TeamChemistry>('/career/football/chemistry',token,JSON.parse(key)).then(v=>{if(active)setData(v)}).catch(e=>{if(active)setError(e instanceof Error?e.message:'Uyum hesaplanamadı.')}).finally(()=>{if(active)setLoading(false)})},250);
 return()=>{active=false;clearTimeout(t)}},[key,formation,request,token,refreshKey,reload]);
 const color=!data?'#a6b7c2':data.score>=75?'#83dbb1':data.score>=50?'#efd29a':'#f0a06c';
 if(variant==='tile')return <View style={{flex:1}}><Pressable accessibilityRole="button" accessibilityLabel={data?'Takım uyumu yüzde '+data.score+', ayrıntılar':'Takım uyumu hesaplanıyor'} onPress={()=>setOpen(true)} style={s.tile}>
  <Text style={s.tileLabel}>Takım uyumu</Text><Text style={[s.tileValue,{color:data?color:'#a6bbd3'}]}>{data?'%'+data.score:loading?'…':'—'}</Text>
  <View style={s.track}><View style={[s.fill,{width:((data?.score??0)+'%') as `${number}%`,backgroundColor:color}]}/></View></Pressable>
  <Modal visible={open} transparent animationType="fade" onRequestClose={()=>setOpen(false)}><Pressable style={s.backdrop} onPress={()=>setOpen(false)}><View style={s.sheet}>
   <View style={s.row}><Text style={s.title}>TAKIM UYUMU</Text><Text style={[s.score,{color}]}>{data?data.score+'/100':'—'}</Text></View>
   {!!error&&<Text style={s.note}>{error}</Text>}
   {data&&<><Text style={[s.title,{color}]}>Maç gücü etkisi: {data.effectPercent>0?'+':''}{data.effectPercent.toLocaleString('tr-TR')}%</Text>
   <Text style={s.note}>Son {data.historyCount} maçın {data.repeatedXI} tanesinde aynı ilk 11 · Ortalama kulüpte kalış {data.averageTenureDays} gün</Text>
   {data.reasons.length?data.reasons.map(x=><Text key={x} style={s.note}>• {x}</Text>):<Text style={s.note}>Kadro birlikte oynamaya alışmış ve mevki uyumu yüksek.</Text>}</>}
   <Text style={s.note}>Sunucuda hesaplanır; kart gücü değişmez. Maç gücü en fazla %5 etkilenir.</Text></View></Pressable></Modal></View>;
 return <View style={s.panel}><View style={s.row}><Text style={s.title}>TAKIM UYUMU</Text><Text accessibilityLabel={data?'Takım uyumu '+data.score+' / 100':'Takım uyumu hesaplanıyor'} style={[s.score,{color}]}>{data?data.score+'/100':'—'}</Text></View>
 {loading&&<ActivityIndicator color="#e2bf7c"/>}{!!error&&<><Text style={s.note}>{error}</Text><Pressable accessibilityRole="button" style={s.button} onPress={()=>setReload(x=>x+1)}><Text style={s.title}>Tekrar hesapla</Text></Pressable></>}
 {data&&<><View accessibilityRole="progressbar" accessibilityValue={{min:0,max:100,now:data.score}} style={s.track}><View style={[s.fill,{width:(data.score+'%') as `${number}%`,backgroundColor:color}]}/></View>
 <Text style={[s.title,{color}]}>Maç gücü etkisi: {data.effectPercent>0?'+':''}{data.effectPercent.toLocaleString('tr-TR')}%</Text>
 <Text style={s.note}>Son {data.historyCount} maçın {data.repeatedXI} tanesinde aynı ilk 11 · Ortalama kulüpte kalış {data.averageTenureDays} gün</Text>
 {data.reasons.length?data.reasons.map(x=><Text key={x} style={s.note}>• {x}</Text>):<Text style={s.note}>Kadro birlikte oynamaya alışmış ve mevki uyumu yüksek.</Text>}</>}
 <Text style={s.note}>Sunucuda hesaplanır; kart gücü değişmez. Maç gücü en fazla %5 etkilenir.</Text></View>
}
const s=StyleSheet.create({tile:{flex:1,gap:6,padding:10,borderRadius:13,borderWidth:1,borderColor:'#2b4668',backgroundColor:'#0a1730'},tileLabel:{color:'#a6bbd3',fontSize:11,fontWeight:'700'},tileValue:{fontSize:20,fontWeight:'900'},backdrop:{flex:1,backgroundColor:'rgba(0,0,0,.6)',justifyContent:'center',padding:20},sheet:{backgroundColor:'#0d1d34',borderColor:'#2b4668',borderWidth:1,borderRadius:16,padding:16,gap:10},panel:{backgroundColor:'#0c2230',borderColor:'#40616a',borderWidth:1,borderRadius:10,padding:12,gap:9},row:{flexDirection:'row',alignItems:'center',justifyContent:'space-between'},title:{fontSize:13,fontWeight:'800',color:'#e5c58c'},score:{fontSize:23,fontWeight:'900'},note:{fontSize:12,color:'#aac0cf',lineHeight:18},track:{height:9,borderRadius:5,backgroundColor:'#26424f',overflow:'hidden'},fill:{height:9,borderRadius:5},button:{minHeight:44,alignItems:'center',justifyContent:'center',borderWidth:1,borderColor:'#907951',borderRadius:7}});
