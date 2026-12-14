// Board of directors: the season goal (with room to negotiate), how satisfied the board is now,
// and what happens when goals are missed.
import React,{useCallback,useEffect,useState} from 'react';
import {Pressable,StyleSheet,Text,View} from 'react-native';

type Request=<T>(path:string,token?:string,body?:object)=>Promise<T>;
type Option={target:string;name:string;grant:string;bonus:string;confidence:number;board:boolean};
export type Board={season:{season_id:string;ends_at:string;division:number}|null;
 goal:null|{status:'proposed'|'agreed'|'met'|'missed';target:string;board_target:string;name:string;board_name:string;target_rank:number;expected_rank:number;peers:number;grant_paid:string};
 options:Option[]|null;table:{rank:number|null;peers:number;played:number}|null;form:('W'|'D'|'L')[];satisfaction:number;mood:string;confidence:number;failures:number;
 history:{season_id:string;name:string;status:'met'|'missed';final_rank:number;peers:number;ends_at:string}[];vote:{yes:number;passed:boolean;created_at:string}|null};

const GOLD='#f0d38c';
const tl=(k:string|number)=>new Intl.NumberFormat('tr-TR',{maximumFractionDigits:0}).format(Number(k)/100)+' ₺';
const barColor=(v:number)=>v>=60?'#5fd39a':v>=40?'#e8c15a':'#ff7a6e';

/** One line telling the owner where he stands against the goal. */
export function progressLine(b:Board){
 if(!b.goal||b.goal.status==='proposed'||!b.table?.rank||!b.table.played)return null;
 const gap=b.table.rank-b.goal.target_rank;
 return gap<=0?'Hedefin içindesin: '+b.table.rank+'. sıradasın (hedef en kötü '+b.goal.target_rank+'.).':'Hedefin '+gap+' sıra gerisindesin: '+b.table.rank+'. sıradasın, en az '+b.goal.target_rank+'. olmalısın.';
}

export function BoardCard({sport,token,request}:{sport:string;token:string;request:Request}){
 const [b,setB]=useState<Board|null>(null),[error,setError]=useState(''),[busy,setBusy]=useState(false),[msg,setMsg]=useState('');
 const load=useCallback(async()=>{try{setB(await request<Board>('/board/'+sport,token));setError('')}catch(e){setError(e instanceof Error?e.message:'Yüklenemedi')}},[request,sport,token]);
 useEffect(()=>{setB(null);void load();const t=setInterval(()=>void load(),30000);return()=>clearInterval(t)},[load]);
 const agree=async(o:Option)=>{setBusy(true);setMsg('');try{await request('/board/'+sport+'/goal',token,{target:o.target});setMsg('Anlaşıldı: '+o.name+'. Yönetim '+tl(o.grant)+' bütçe aktardı; hedef tutarsa sezon sonunda '+tl(o.bonus)+' prim.');await load()}catch(e){setMsg(e instanceof Error?e.message:'Kaydedilemedi')}finally{setBusy(false)}};
 if(error)return <View style={s.card}><Text style={s.label}>YÖNETİM KURULU</Text><Text style={s.err}>{error}</Text></View>;
 if(!b)return null;
 const line=progressLine(b);
 return <View style={s.card}>
  <View style={s.rowBetween}><Text style={s.label}>YÖNETİM KURULU</Text><Text style={[s.mood,{color:barColor(b.satisfaction)}]}>{b.mood}</Text></View>
  <View accessibilityLabel={'Yönetim memnuniyeti yüzde '+b.satisfaction} style={s.track}><View style={{width:`${b.satisfaction}%`,height:8,borderRadius:4,backgroundColor:barColor(b.satisfaction)}}/></View>
  <Text style={s.small}>Memnuniyet %{b.satisfaction} · Güven %{b.confidence}{b.form.length?' · Son maçlar '+b.form.map(f=>f==='W'?'G':f==='D'?'B':'M').join(' '):''}</Text>
  {!b.season&&<Text style={s.body}>Lige kayıt olunca yönetim bu sezon için hedef koyar.</Text>}
  {b.season&&!b.goal&&<Text style={s.body}>Ligde en az 4 kulüp olunca yönetim sezon hedefini açıklar.</Text>}
  {b.goal?.status==='proposed'&&b.options&&<>
   <Text style={s.body}>Yönetim kadronu ligde {b.goal.expected_rank}. sırada görüyor ve beklentisi: <Text style={s.strong}>{b.goal.board_name}</Text>. Daha iddialı bir hedefe söz verirsen şimdi daha çok bütçe alırsın; daha düşük hedef bütçeyi yarıya indirir ve güveni azaltır.</Text>
   {b.options.map(o=><View key={o.target} style={[s.option,o.board&&{borderColor:GOLD}]}>
    <View style={s.rowBetween}><Text style={s.strong}>{o.name}</Text>{o.board&&<Text style={s.tag}>YÖNETİMİN ÖNERİSİ</Text>}</View>
    <Text style={s.small}>Şimdi {tl(o.grant)} · Tutarsa {tl(o.bonus)} prim{o.confidence?' · Güven '+(o.confidence>0?'+':'')+o.confidence:''}</Text>
    <Pressable accessibilityRole="button" disabled={busy} onPress={()=>void agree(o)} style={[s.button,busy&&{opacity:.5}]}><Text style={s.buttonText}>Bu hedefe söz ver</Text></Pressable>
   </View>)}
  </>}
  {b.goal&&b.goal.status!=='proposed'&&<>
   <Text style={s.body}>Sezon hedefi: <Text style={s.strong}>{b.goal.name}</Text>{b.goal.target!==b.goal.board_target?' (yönetimin önerisi: '+b.goal.board_name+')':''}</Text>
   {line&&<Text style={[s.body,{color:b.table!.rank!<=b.goal.target_rank?'#9de4bd':'#f0b45a'}]}>{line}</Text>}
  </>}
  {b.failures>0&&<Text style={s.warn}>Geçen sezon hedef tutmadı. Bu sezon da tutmazsa olağanüstü kongre toplanır ve üyeler güvenoyu verir ya da vermez.</Text>}
  {b.vote&&<Text style={b.vote.passed?s.ok:s.err}>Son kongre: üyelerin %{b.vote.yes}'i {b.vote.passed?'güvenoyu verdi.':'güvenoyu vermedi; itibar ve taraftar kaybı yaşandı.'}</Text>}
  {b.history.length>0&&<View style={{gap:3}}><Text style={s.small}>Geçmiş sezonlar</Text>{b.history.map(h=><Text key={h.season_id} style={[s.small,{color:h.status==='met'?'#9de4bd':'#ff9994'}]}>{h.status==='met'?'✓':'✗'} {h.name} · {h.final_rank}/{h.peers}</Text>)}</View>}
  {!!msg&&<Text style={s.ok}>{msg}</Text>}
 </View>;
}

const s=StyleSheet.create({
 card:{gap:8,padding:14,borderRadius:12,borderWidth:1,borderColor:'#806a45',backgroundColor:'#0d1d34'},
 rowBetween:{flexDirection:'row',justifyContent:'space-between',alignItems:'center',gap:8},
 label:{color:GOLD,fontWeight:'900',fontSize:12,letterSpacing:.6},
 mood:{fontWeight:'900',fontSize:13},
 track:{height:8,borderRadius:4,backgroundColor:'#ffffff1f',overflow:'hidden'},
 small:{color:'#a6bbd3',fontSize:11,lineHeight:16},
 body:{color:'#f5f8ff',fontSize:13,lineHeight:19},
 strong:{color:'#fff',fontWeight:'900'},
 tag:{color:GOLD,fontSize:9,fontWeight:'900'},
 option:{gap:6,padding:10,borderRadius:10,borderWidth:1,borderColor:'#2b4668',backgroundColor:'#061020'},
 button:{minHeight:44,borderRadius:9,backgroundColor:'#f2c45e',justifyContent:'center',alignItems:'center'},
 buttonText:{color:'#10151c',fontWeight:'900',fontSize:13},
 warn:{color:'#f0b45a',fontSize:12,fontWeight:'700',lineHeight:17},
 ok:{color:'#9de4bd',fontSize:12,fontWeight:'700',lineHeight:17},
 err:{color:'#ff9994',fontSize:12,fontWeight:'700',lineHeight:17},
});
