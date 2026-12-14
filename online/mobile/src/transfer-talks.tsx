// Transfer talks: bid for a player at any club, negotiate the fee with the club, then personal terms
// with the player and his agent. Also where the user answers AI clubs' bids for his own players.
import React,{useCallback,useEffect,useState} from 'react';
import {Modal,Pressable,ScrollView,StyleSheet,Text,TextInput,View} from 'react-native';

type Request=<T>(path:string,token?:string,body?:object)=>Promise<T>;
type Line={at:string;by:string;text:string};
export type Talk={id:string;stage:'club'|'player';status:'open'|'completed'|'rejected'|'withdrawn'|'expired'|'collapsed';turn:'buyer'|'seller'|'player';round:number;
 fee:string;ask:string|null;wage:string|null;days:number|null;agent_fee:string|null;history:Line[];expires_at:string;incoming:boolean;
 athlete_id:string;athlete_name:string;position:string;age:number;rating:number;value:string;buyer_name:string;seller_name:string;sport:string;is_buyer:boolean;current_wage:string|null;
 needs:{days:number;wage:string;agent:string}[]|null;my_turn:boolean};

const GOLD='#f0d38c';
const tl=(kurus:string|number|bigint)=>new Intl.NumberFormat('tr-TR',{maximumFractionDigits:0}).format(Number(kurus)/100)+' ₺';
/** ₺ typed by the user → kuruş string for the API; empty or invalid gives ''. */
export const toKurus=(lira:string)=>{const n=Number(lira.replace(/\./g,'').replace(',','.'));return Number.isFinite(n)&&n>0?String(Math.round(n*100)):''};
const lira=(kurus:string|number|bigint)=>String(Math.round(Number(kurus)/100));
/** Wages are per minute on the server; people think per day. */
export const perDay=(perMin:string|number|bigint)=>BigInt(perMin)*1440n;
export const perMinFromDayLira=(dayLira:string)=>{const k=toKurus(dayLira);return k?String((BigInt(k)+1439n)/1440n):''};
const STATUS:Record<Talk['status'],string>={open:'Görüşülüyor',completed:'Transfer tamamlandı',rejected:'Reddedildi',withdrawn:'Geri çekildi',expired:'Süresi doldu',collapsed:'Oyuncu çekildi'};

function Money({label,value,set}:{label:string;value:string;set:(v:string)=>void}){
 return <View style={{gap:4,flex:1}}><Text style={s.small}>{label}</Text><View style={s.inputRow}><TextInput value={value} onChangeText={t=>set(t.replace(/[^0-9]/g,''))} keyboardType="number-pad" style={s.input} accessibilityLabel={label}/><Text style={s.unit}>₺</Text></View></View>;
}

/** Opening bid for a player at another club. */
export function TalkStart({athlete,token,request,onClose}:{athlete:{id:string;name:string;value:string|number;rating:number;position:string};token:string;request:Request;onClose:()=>void}){
 const [fee,setFee]=useState(lira(athlete.value)),[busy,setBusy]=useState(false),[msg,setMsg]=useState(''),[done,setDone]=useState(false);
 const send=async()=>{const k=toKurus(fee);if(!k)return;setBusy(true);setMsg('');try{const r=await request<{status:string;counter?:string;reason?:string;stage?:string;waiting?:string}>('/transfer-talks',token,{athleteId:athlete.id,fee:k});
  setDone(true);setMsg(r.status==='rejected'?(r.reason??'Kulüp teklifi reddetti.'):r.stage==='player'?'Kulüp kabul etti! Şimdi Transfer pazarı › Transfer görüşmeleri bölümünden oyuncuyla kişisel şartları konuş.':r.counter?'Kulüp '+tl(r.counter)+' istiyor. Transfer pazarı › Transfer görüşmeleri bölümünden yanıtla.':r.waiting==='seller'?'Teklif kulüp başkanına iletildi; yanıtı 24 saat içinde gelir.':'Teklif gönderildi.')}
  catch(e){setMsg(e instanceof Error?e.message:'Teklif gönderilemedi')}finally{setBusy(false)}};
 return <Modal visible transparent animationType="fade" onRequestClose={onClose}><View style={s.wrap}><View style={s.sheet}>
  <Text style={s.label}>TRANSFER TEKLİFİ</Text>
  <Text style={s.title}>{athlete.name}</Text><Text style={s.small}>{athlete.position} · Güç {athlete.rating} · Piyasa değeri {tl(athlete.value)}</Text>
  {!done&&<><Money label="Bonservis teklifi" value={fee} set={setFee}/>
   <View style={s.row}>{[80,100,120,150].map(p=><Pressable key={p} accessibilityRole="button" onPress={()=>setFee(lira(Math.round(Number(athlete.value)*p/100)))} style={s.chip}><Text style={s.gold}>%{p}</Text></Pressable>)}</View>
   <Text style={s.small}>Önemli oyuncular ve genç yetenekler daha pahalıdır. Değerin %60'ının altındaki teklifler kulübü kızdırır; o oyuncu için 3 gün görüşmezler. Anlaşmak için 3 tur hakkın var.</Text>
   <Pressable accessibilityRole="button" disabled={busy||!toKurus(fee)} onPress={()=>void send()} style={[s.primary,(busy||!toKurus(fee))&&{opacity:.5}]}><Text style={s.primaryText}>{busy?'Gönderiliyor…':'Teklifi gönder'}</Text></Pressable></>}
  {!!msg&&<Text style={done?s.ok:s.err}>{msg}</Text>}
  <Pressable accessibilityRole="button" onPress={onClose} style={s.secondary}><Text style={s.gold}>Kapat</Text></Pressable>
 </View></View></Modal>;
}

function TalkCard({t,act,busy}:{t:Talk;act:(path:string,body:object)=>Promise<void>;busy:boolean}){
 const [fee,setFee]=useState(lira(t.ask??t.fee)),[days,setDays]=useState(90);
 const need=t.needs?.find(n=>n.days===days);
 const [wageDay,setWageDay]=useState(need?lira(perDay(need.wage)):''),[agent,setAgent]=useState(need?lira(need.agent):'');
 useEffect(()=>{if(need){setWageDay(lira(perDay(need.wage)));setAgent(lira(need.agent))}},[need?.wage,need?.agent]);
 const open=t.status==='open',buyer=t.is_buyer,path='/transfer-talks/'+t.id;
 const headline=buyer?(t.incoming?'':t.seller_name+' kulübünden'):t.buyer_name+' teklifi';
 return <View style={[s.card,open&&t.my_turn&&{borderColor:GOLD}]}>
  <View style={{flexDirection:'row',justifyContent:'space-between',gap:8}}><View style={{flex:1}}><Text style={s.title}>{t.athlete_name}</Text><Text style={s.small}>{t.position} · {t.age} yaş · Güç {t.rating} · Değer {tl(t.value)}</Text><Text style={s.small}>{headline}</Text></View>
   <Text style={[s.badge,!open&&{color:t.status==='completed'?'#9de4bd':'#ff9994'}]}>{open?(t.my_turn?'SIRA SENDE':'BEKLENİYOR'):STATUS[t.status]}</Text></View>
  {t.history.slice(-3).map((h,i)=><Text key={i} style={s.line}>· {h.text}</Text>)}
  {open&&t.stage==='club'&&<Text style={s.meta}>Bonservis teklifi {tl(t.fee)}{t.ask?' · İstenen '+tl(t.ask):''} · Tur {t.round}/3</Text>}
  {open&&buyer&&t.stage==='club'&&t.turn==='buyer'&&<>
   <Money label="Yeni teklif" value={fee} set={setFee}/>
   <View style={s.row}>
    {t.ask&&<Pressable accessibilityRole="button" disabled={busy} onPress={()=>void act(path+'/club',{action:'accept'})} style={s.chip}><Text style={s.gold}>İsteği kabul et · {tl(t.ask)}</Text></Pressable>}
    <Pressable accessibilityRole="button" disabled={busy||!toKurus(fee)} onPress={()=>void act(path+'/club',{action:'offer',fee:toKurus(fee)})} style={s.chip}><Text style={s.gold}>Teklifi yükselt</Text></Pressable>
   </View></>}
  {open&&buyer&&t.stage==='player'&&<>
   <Text style={s.meta}>Kulüpler {tl(t.fee)} bonservise anlaştı. Oyuncunun şimdiki maaşı günlük {t.current_wage?tl(perDay(t.current_wage)):'—'}.</Text>
   <View style={s.row}>{[60,90,120].map(d=><Pressable key={d} accessibilityRole="button" onPress={()=>setDays(d)} style={[s.chip,days===d&&s.chipOn]}><Text style={s.gold}>{d} gün</Text></Pressable>)}</View>
   {need&&<Text style={s.small}>Oyuncu {days} gün için günlük {tl(perDay(need.wage))}, menajeri {tl(need.agent)} istiyor. Uzun sözleşmede günlük maaş isteği düşer. Tur {t.round}/3.</Text>}
   <View style={s.row}><Money label="Günlük maaş" value={wageDay} set={setWageDay}/><Money label="Menajer ücreti" value={agent} set={setAgent}/></View>
   <Pressable accessibilityRole="button" disabled={busy||!perMinFromDayLira(wageDay)} onPress={()=>void act(path+'/terms',{wage:perMinFromDayLira(wageDay),days,agentFee:toKurus(agent)||'0'})} style={[s.primary,busy&&{opacity:.5}]}><Text style={s.primaryText}>Şartları sun</Text></Pressable>
  </>}
  {open&&!buyer&&t.turn==='seller'&&<>
   <Money label="Karşı teklif" value={fee} set={setFee}/>
   <View style={s.row}>
    <Pressable accessibilityRole="button" disabled={busy} onPress={()=>void act(path+'/club',{action:'accept'})} style={s.chip}><Text style={s.gold}>Kabul et · {tl(t.fee)}</Text></Pressable>
    <Pressable accessibilityRole="button" disabled={busy||!toKurus(fee)} onPress={()=>void act(path+'/club',{action:'counter',fee:toKurus(fee)})} style={s.chip}><Text style={s.gold}>Karşı teklif ver</Text></Pressable>
    <Pressable accessibilityRole="button" disabled={busy} onPress={()=>void act(path+'/club',{action:'reject'})} style={s.chip}><Text style={s.err}>Reddet</Text></Pressable>
   </View></>}
  {open&&buyer&&<Pressable accessibilityRole="button" disabled={busy} onPress={()=>void act(path+'/club',{action:'withdraw'})}><Text style={s.small}>Görüşmeden çekil</Text></Pressable>}
 </View>;
}

/** All of the user's talks: outgoing bids and incoming offers. */
export function TransferTalks({token,request,sport,onChanged}:{token:string;request:Request;sport?:string;onChanged?:()=>Promise<void>}){
 const [talks,setTalks]=useState<Talk[]|null>(null),[error,setError]=useState(''),[busy,setBusy]=useState(false),[openList,setOpenList]=useState(true),[showClosed,setShowClosed]=useState(false);
 const path='/transfer-talks'+(sport?'?sport='+sport:'');
 const load=useCallback(async()=>{try{setTalks((await request<{talks:Talk[]}>(path,token)).talks);setError('')}catch(e){setError(e instanceof Error?e.message:'Yüklenemedi')}},[path,request,token]);
 useEffect(()=>{void load();const t=setInterval(()=>void load(),15000);return()=>clearInterval(t)},[load]);
 const act=async(p:string,body:object)=>{setBusy(true);setError('');try{await request(p,token,body);await load();await onChanged?.()}catch(e){setError(e instanceof Error?e.message:'İşlem yapılamadı')}finally{setBusy(false)}};
 const open=(talks??[]).filter(t=>t.status==='open'),closed=(talks??[]).filter(t=>t.status!=='open'),mine=open.filter(t=>t.my_turn).length;
 return <View style={{gap:8}}>
  <Pressable accessibilityRole="button" onPress={()=>setOpenList(!openList)} style={s.header}><Text style={s.label}>TRANSFER GÖRÜŞMELERİ ({open.length}){mine?' · '+mine+' yanıt bekliyor':''}</Text><Text style={s.gold}>{openList?'▲':'▼'}</Text></Pressable>
  {openList&&<>
   {!!error&&<Text style={s.err}>{error}</Text>}
   {talks&&!open.length&&<Text style={s.small}>Açık görüşme yok. Rakip kulüp profillerinde bir oyuncuya dokunup "Transfer teklifi yap" ile başlayabilirsin.</Text>}
   {open.map(t=><TalkCard key={t.id+':'+t.round+':'+t.stage+':'+t.turn} t={t} act={act} busy={busy}/>)}
   {closed.length>0&&<Pressable accessibilityRole="button" onPress={()=>setShowClosed(!showClosed)}><Text style={s.small}>{showClosed?'Biten görüşmeleri gizle':'Biten görüşmeler ('+closed.length+')'}</Text></Pressable>}
   {showClosed&&closed.map(t=><TalkCard key={t.id} t={t} act={act} busy={busy}/>)}
  </>}
 </View>;
}

const s=StyleSheet.create({
 wrap:{flex:1,backgroundColor:'#000c',justifyContent:'center',padding:16},
 sheet:{backgroundColor:'#0d1d34',borderColor:GOLD,borderWidth:1,borderRadius:14,padding:16,gap:10},
 card:{gap:7,padding:12,borderRadius:12,borderWidth:1,borderColor:'#2b4668',backgroundColor:'#0d1d34'},
 header:{flexDirection:'row',justifyContent:'space-between',alignItems:'center',minHeight:44},
 label:{color:GOLD,fontWeight:'900',fontSize:12,letterSpacing:.6},
 title:{color:'#fff',fontWeight:'900',fontSize:16},
 badge:{color:GOLD,fontWeight:'900',fontSize:10,letterSpacing:.5},
 meta:{color:'#d9e3ef',fontSize:12,lineHeight:18,fontWeight:'700'},
 small:{color:'#a6bbd3',fontSize:11,lineHeight:16},
 line:{color:'#c3d0de',fontSize:12,lineHeight:17},
 gold:{color:GOLD,fontWeight:'800',fontSize:12},
 err:{color:'#ff9994',fontSize:12,fontWeight:'700'},
 ok:{color:'#9de4bd',fontSize:13,fontWeight:'700',lineHeight:19},
 row:{flexDirection:'row',gap:8,flexWrap:'wrap'},
 chip:{minHeight:44,paddingHorizontal:12,justifyContent:'center',alignItems:'center',borderWidth:1,borderColor:'#6e5c3d',borderRadius:9,backgroundColor:'#142942'},
 chipOn:{backgroundColor:'#493c23',borderColor:'#dfbe78'},
 inputRow:{flexDirection:'row',alignItems:'center',borderWidth:1,borderColor:'#2b4668',borderRadius:9,backgroundColor:'#061020',paddingHorizontal:10},
 input:{flex:1,minHeight:44,color:'#fff',fontSize:16,fontWeight:'800'},
 unit:{color:'#a6bbd3',fontWeight:'800'},
 primary:{minHeight:48,borderRadius:10,backgroundColor:'#f2c45e',justifyContent:'center',alignItems:'center'},
 primaryText:{color:'#10151c',fontWeight:'900',fontSize:14},
 secondary:{minHeight:44,justifyContent:'center',alignItems:'center',borderWidth:1,borderColor:'#6e5c3d',borderRadius:9},
});
