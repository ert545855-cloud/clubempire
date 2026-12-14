import React,{useEffect,useState,useCallback,useRef} from 'react';
import {ActivityIndicator,Alert,Pressable,StyleSheet,Text,View} from 'react-native';
import Svg,{Polyline,Circle,Line} from 'react-native-svg';
type Prospect={id:string;name:string;position:string;age:number;rating:number;potential:{min:number;max:number};history:{week:number;rating:number}[];value:string;wage:string};
type Data={level:number;scout:number;nextIntake:string;prospects:Prospect[]};
type Props={token:string;request:<T>(path:string,token?:string,body?:object)=>Promise<T>;onChanged?:()=>Promise<void>};
const money=(n:string|number)=>new Intl.NumberFormat('tr-TR').format(Number(n)/100)+' ₺';
export function AcademyScreen({token,request,onChanged}:Props){
 const [data,setData]=useState<Data|null>(null),[error,setError]=useState(''),[busy,setBusy]=useState(false);const lock=useRef(false);
 const load=useCallback(async()=>{try{setData(await request<Data>('/academy/football',token));setError('')}catch(e){setError(e instanceof Error?e.message:'Akademi yüklenemedi.')}},[request,token]);
 useEffect(()=>{void load()},[load]);
 async function act(id:string,action:string){if(lock.current)return;lock.current=true;setBusy(true);try{await request('/academy/football/'+id+'/action',token,{action});await load();await onChanged?.()}catch(e){setError(e instanceof Error?e.message:'İşlem başarısız.')}finally{lock.current=false;setBusy(false)}}
 function confirm(a:Prospect,action:string){const text=action==='release'?'Oyuncu kalıcı olarak serbest bırakılacak.':action==='list'?'A takıma alınacak ve mevcut transfer pazarında '+money(a.value)+' bedelle listelenecek. Satış garantisi yok.':'90 günlük sözleşme · günlük maaş '+money(Number(a.wage)*1440);Alert.alert(a.name,text,[{text:'Vazgeç',style:'cancel'},{text:'Onayla',onPress:()=>void act(a.id,action)}])}
 return <View style={{gap:12}}><View style={s.card}><Text style={s.title}>DYNASTY · ALTYAPI AKADEMİSİ</Text>{data&&<><Text style={s.gold}>Tesis {data.level}/10 · Scout {data.scout||'Yok'}</Text><Text style={s.note}>Yeni sezon: {new Date(data.nextIntake).toLocaleDateString('tr-TR')}</Text><Text style={s.note}>Her sezon 3–5 genç yetenek. Oyuncular haftalık gelişir; scout potansiyel tahminini daraltır.</Text></>}</View>
 {!!error&&<Text style={s.error}>{error}</Text>}{(!data&&!error||busy)&&<ActivityIndicator color="#e2bc76"/>}
 {data?.prospects.map(a=><View key={a.id} style={s.card}><Text style={s.title}>{a.name} · {a.position}</Text><Text style={s.gold}>{a.age} yaş · Güç {a.rating} · Potansiyel {a.potential.min}–{a.potential.max}</Text><Text style={s.note}>Gelişim geçmişi · {a.history.length-1} hafta</Text>
 <Svg viewBox="0 0 280 80" width="100%" height={80}><Line x1="8" x2="272" y1="72" y2="72" stroke="#42616b"/><Polyline fill="none" stroke="#83d9ac" strokeWidth={2.5} points={a.history.map((p,i)=>[8+264*i/Math.max(1,a.history.length-1),72-p.rating*.64].join(',')).join(' ')}/>{a.history.map((p,i)=><Circle key={p.week} cx={8+264*i/Math.max(1,a.history.length-1)} cy={72-p.rating*.64} r={3} fill="#d5bd7e"/>)}</Svg>
 <Text style={s.note}>Değer {money(a.value)} · A takım maaşı {money(Number(a.wage)*1440)}/gün</Text>
 {([['promote','A takıma al'],['list','Transfer pazarına çıkar'],['release','Serbest bırak']] as const).map(([action,label])=><Pressable key={action} disabled={busy} accessibilityRole="button" onPress={()=>confirm(a,action)} style={[s.btn,busy&&{opacity:.5}]}><Text style={s.gold}>{label}</Text></Pressable>)}<Text style={s.note}>Akademide tutmak için işlem yapmana gerek yok.</Text></View>)}
 {data?.prospects.length===0&&<Text style={s.note}>Akademide bekleyen genç oyuncu yok.</Text>}<Pressable accessibilityRole="button" style={s.btn} disabled={busy} onPress={()=>void load()}><Text style={s.gold}>Yenile</Text></Pressable></View>
}
const s=StyleSheet.create({card:{backgroundColor:'#0d1d34',borderColor:'#2b4668',borderWidth:1,borderRadius:12,padding:13,gap:8},title:{color:'#f3dfb2',fontSize:16,fontWeight:'900'},gold:{color:'#f2c45e',fontWeight:'700'},note:{color:'#a6bbd3',fontSize:12,lineHeight:18},error:{color:'#ff9b8e'},btn:{minHeight:44,alignItems:'center',justifyContent:'center',borderRadius:8,borderWidth:1,borderColor:'#8d774c',backgroundColor:'#142942',padding:9}});
