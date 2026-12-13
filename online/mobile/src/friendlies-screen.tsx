import React,{useEffect,useState,useCallback,useRef} from 'react';
import {ActivityIndicator,Pressable,Text,View,StyleSheet} from 'react-native';
import {MatchCentre} from './match-centre';
type Request=<T>(path:string,token?:string,body?:object)=>Promise<T>;
type Event={phase:string;home:number;away:number;text:string;frames?:number[][]};
type Gain={id:string;name:string;age:number;minutes:number;xp:number;balance:number;factor:number;goals:number;assists:number;saves:number;up:number};
function Growth({rows}:{rows:Gain[]}){
 const [expanded,toggle]=useState(false);
 const sorted=[...rows].sort((a,b)=>b.xp-a.xp);
 return <View style={s.card}>
  <Text style={s.gold}>MAÇ SONU · {rows.filter(a=>a.xp>0).length} OYUNCU GELİŞTİ</Text>
  {sorted.slice(0,expanded?rows.length:3).map(a=><View key={a.id} style={{gap:4}}>
   <View style={s.row}><Text numberOfLines={1} style={[s.title,{flex:1}]}>{a.name}</Text>
    <Text style={{color:'#70e6b6',fontWeight:'900'}}>+{a.xp} XP{a.up?' · +1 GEN':''}</Text></View>
   <Text style={s.note}>{a.minutes} dk · {a.age} yaş ×{a.factor}{a.goals?' · '+a.goals+' gol':''}{a.assists?' · '+a.assists+' asist':''}{a.saves?' · '+a.saves+' kurtarış':''} · {a.xp?a.balance+'/100':'Potansiyel sınırı'}</Text>
   <View style={{backgroundColor:'#243d53',height:4,borderRadius:3}}><View style={{height:4,borderRadius:3,width:(a.xp?a.balance:100)+'%' as `${number}%`,backgroundColor:'#59cbab'}}/></View>
  </View>)}
  {rows.length>3&&<Btn title={expanded?'Daralt':'Tüm oyuncular ('+rows.length+')'} onPress={()=>toggle(!expanded)}/>}
 </View>
}
type Friendly={development?:Gain[];id:string;home_name:string;away_name:string;status:'pending'|'declined'|'cancelled'|'scheduled'|'live'|'finished';delay_minutes:number;created_at:string;scheduled_at:string|null;home_score:number|null;away_score:number|null;events:Event[];outgoing:boolean};
type Data={matches:Friendly[];opponents:{id:string;name:string}[]};
function Btn({title,onPress,active=false,disabled=false}:{title:string;onPress:()=>void;active?:boolean;disabled?:boolean}){return <Pressable disabled={disabled} onPress={onPress} style={[s.btn,active&&s.active,disabled&&{opacity:.45}]}><Text style={s.gold}>{title}</Text></Pressable>}
export function FriendliesScreen({sport,token,request}:{sport:string;token:string;request:Request}){
 const [data,setData]=useState<Data|null>(null),[error,setError]=useState(''),[busy,setBusy]=useState(false),[opponent,setOpponent]=useState(''),[delay,setDelay]=useState<5|15|60>(5),[open,setOpen]=useState<string|null>(null);const lock=useRef(false);
 const load=useCallback(async()=>{try{setData(await request<Data>('/friendlies/'+sport,token));setError('')}catch(e){setError(String(e))}},[request,sport,token]);
 useEffect(()=>{setData(null);setOpponent('');void load();const t=setInterval(load,5000);return()=>clearInterval(t)},[load]);
 const act=async(path:string,body:object)=>{if(lock.current)return;lock.current=true;setBusy(true);try{await request(path,token,body);await load()}catch(e){setError(String(e))}finally{lock.current=false;setBusy(false)}};
 return <><View style={s.card}><Text style={s.title}>ONLINE DOSTLUK MAÇLARI</Text><Text style={s.note}>Rakip daveti kabul edince maç seçilen süre sonra sunucuda başlar. İki başkanın da oyunda olması gerekmez.</Text>{data?.opponents.length?<View style={s.row}>{data.opponents.map(o=><Btn key={o.id} title={o.name} active={opponent===o.id} onPress={()=>setOpponent(o.id)}/>)}</View>:<Text style={s.note}>Uygun gerçek rakip yok.</Text>}<View style={s.row}>{([5,15,60] as const).map(x=><Btn key={x} title={x+' dk'} active={delay===x} onPress={()=>setDelay(x)}/>)}</View><Btn title="Dostluk daveti gönder" disabled={!opponent||busy} onPress={()=>void act('/friendlies/'+sport+'/invite',{opponentId:opponent,delay})}/></View>{error&&<Text style={s.err}>{error}</Text>}{!data&&!error&&<ActivityIndicator color="#e7c783"/>}{data?.matches.map(m=>m.status==='scheduled'||m.status==='live'||m.status==='finished'?<View key={m.id} style={{gap:6}}><MatchCentre sport={sport} live={{kind:'friendly',token,request}} match={{...m,status:m.status,scheduled_at:m.scheduled_at??m.created_at}} open={open===m.id} onOpen={()=>setOpen(open===m.id?null:m.id)}/>{m.status==="finished"&&!!m.development?.length&&<Growth rows={m.development}/>}</View>:<View key={m.id} style={s.card}><Text style={s.title}>{m.home_name} / {m.away_name}</Text><Text style={s.note}>{m.status==='pending'?(m.outgoing?'Davet gönderildi':'Gelen davet')+' · Kabulden '+m.delay_minutes+' dk sonra':m.status==='declined'?'Reddedildi':'İptal edildi'}</Text>{m.status==='pending'&&<View style={s.row}>{m.outgoing?<Btn title="İptal et" disabled={busy} onPress={()=>void act('/friendly/'+m.id+'/respond',{action:'cancel'})}/>:<><Btn title="Kabul et" disabled={busy} onPress={()=>void act('/friendly/'+m.id+'/respond',{action:'accept'})}/><Btn title="Reddet" disabled={busy} onPress={()=>void act('/friendly/'+m.id+'/respond',{action:'decline'})}/></>}</View>}</View>)}</>;
}
const s=StyleSheet.create({card:{padding:13,borderWidth:1,borderColor:'#77633f',backgroundColor:'#112237',borderRadius:12,gap:9},title:{fontSize:15,fontWeight:'900',color:'#f2e3c5'},note:{fontSize:12,lineHeight:18,color:'#bac8db'},err:{color:'#ffafa0'},row:{flexDirection:'row',flexWrap:'wrap',gap:7},btn:{padding:10,borderRadius:8,backgroundColor:'#1a2f44',borderWidth:1,borderColor:'#6f6046'},active:{borderColor:'#edc97b',backgroundColor:'#57482c'},gold:{color:'#f3d494',fontWeight:'800',fontSize:12}});
