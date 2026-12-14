// Player support: help answers first, then tickets with a conversation, closing and a satisfaction rating.
import React,{useCallback,useEffect,useState} from 'react';
import {ActivityIndicator,Platform,Pressable,StyleSheet,Text,TextInput,View} from 'react-native';
import {palette as C,SectionTitle} from './premium-ui';
import {APP_VERSION} from './live-config';

type Request=<T>(path:string,token?:string,body?:object)=>Promise<T>;
type Ticket={id:string;category:string;subject:string;status:string;priority:string;player_unread:boolean;rating:number|null;created_at:string;updated_at:string;last_message?:string};
type Message={id:string;staff:boolean;body:string;created_at:string;author:string|null};
type Faq={categories:Record<string,string>;faq:{category:string;q:string;a:string}[];maxOpen:number};
const STATUS:Record<string,[string,string]>={open:['Destek ekibinde',C.blue],waiting_player:['Cevabın bekleniyor',C.gold],resolved:['Çözüldü',C.green],closed:['Kapandı',C.muted]};
const when=(d:string)=>new Date(d).toLocaleString('tr-TR',{day:'2-digit',month:'short',hour:'2-digit',minute:'2-digit'});

export function SupportScreen({token,request}:{token:string;request:Request}){
 const [view,setView]=useState<{kind:'list'}|{kind:'new'}|{kind:'ticket';id:string}>({kind:'list'});
 const [tickets,setTickets]=useState<Ticket[]|null>(null),[faq,setFaq]=useState<Faq|null>(null),[error,setError]=useState('');
 const load=useCallback(async()=>{try{const [t,f]=await Promise.all([request<{tickets:Ticket[]}>('/support/tickets',token),request<Faq>('/support/faq',token)]);setTickets(t.tickets);setFaq(f);setError('')}catch(e){setError(e instanceof Error?e.message:'Yüklenemedi')}},[request,token]);
 useEffect(()=>{void load()},[load]);
 if(view.kind==='new')return <NewTicket faq={faq} token={token} request={request} onDone={id=>{void load();setView(id?{kind:'ticket',id}:{kind:'list'})}}/>;
 if(view.kind==='ticket')return <TicketView id={view.id} token={token} request={request} categories={faq?.categories??{}} onBack={()=>{void load();setView({kind:'list'})}}/>;
 const open=tickets?.filter(t=>t.status==='open'||t.status==='waiting_player').length??0;
 return <View style={{gap:12}}>
  <View style={s.hero}><Text style={s.heroTitle}>Destek merkezi</Text><Text style={s.heroText}>Bir sorun mu var? Önce sık sorulanlara göz at; çözülmezse ekibimize yaz, cevap geldiğinde bildirim alırsın.</Text>
   <Pressable accessibilityRole="button" disabled={!faq||open>=(faq?.maxOpen??3)} onPress={()=>setView({kind:'new'})} style={[s.primary,(!faq||open>=(faq?.maxOpen??3))&&{opacity:.5}]}><Text style={s.primaryText}>Yeni destek talebi</Text></Pressable>
   {faq&&open>=faq.maxOpen&&<Text style={s.small}>Aynı anda en fazla {faq.maxOpen} açık talebin olabilir. Mevcut taleplerine yazabilirsin.</Text>}
  </View>
  {!!error&&<Text accessibilityRole="alert" style={s.err}>{error}</Text>}
  <SectionTitle title="Taleplerim" icon="chat"/>
  {!tickets?<ActivityIndicator color={C.gold}/>:tickets.length===0?<Text style={s.muted}>Henüz destek talebin yok.</Text>:tickets.map(t=>{const [label,color]=STATUS[t.status]??[t.status,C.muted];
   return <Pressable key={t.id} accessibilityRole="button" accessibilityLabel={t.subject+', '+label+(t.player_unread?', yeni cevap var':'')} onPress={()=>setView({kind:'ticket',id:t.id})} style={s.row}>
    <View style={{flex:1,gap:3}}><View style={{flexDirection:'row',alignItems:'center',gap:6}}>{t.player_unread&&<View style={s.dot}/>}<Text style={s.rowTitle} numberOfLines={1}>{t.subject}</Text></View>
     {!!t.last_message&&<Text style={s.small} numberOfLines={1}>{t.last_message}</Text>}<Text style={s.small}>{faq?.categories[t.category]??t.category} · {when(t.updated_at)}</Text></View>
    <Text style={[s.badge,{color,borderColor:color}]}>{label}</Text></Pressable>})}
  {faq&&<><SectionTitle title="Sık sorulanlar" icon="news"/>{faq.faq.map(f=><Answer key={f.q} q={f.q} a={f.a}/>)}</>}
 </View>;
}
function Answer({q,a}:{q:string;a:string}){const [open,setOpen]=useState(false);
 return <Pressable accessibilityRole="button" accessibilityState={{expanded:open}} onPress={()=>setOpen(o=>!o)} style={s.faq}><Text style={s.rowTitle}>{open?'▾':'▸'} {q}</Text>{open&&<Text style={s.body}>{a}</Text>}</Pressable>}

function NewTicket({faq,token,request,onDone}:{faq:Faq|null;token:string;request:Request;onDone:(id?:string)=>void}){
 const [category,setCategory]=useState(''),[subject,setSubject]=useState(''),[body,setBody]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const hints=faq?.faq.filter(f=>f.category===category)??[];
 const valid=!!category&&subject.trim().length>=3&&body.trim().length>=10;
 const send=async()=>{if(!valid||busy)return;setBusy(true);setError('');try{const r=await request<{id:string}>('/support/tickets',token,{category,subject:subject.trim(),body:body.trim(),context:{appVersion:APP_VERSION,platform:Platform.OS}});onDone(r.id)}catch(e){setError(e instanceof Error?e.message:'Gönderilemedi')}finally{setBusy(false)}};
 return <View style={{gap:12}}>
  <Pressable accessibilityRole="button" onPress={()=>onDone()} style={s.back}><Text style={s.link}>‹ Destek merkezi</Text></Pressable>
  <Text style={s.heroTitle}>Yeni destek talebi</Text>
  <Text style={s.label}>Konu</Text>
  <View style={s.chips}>{Object.entries(faq?.categories??{}).map(([k,v])=><Pressable key={k} accessibilityRole="radio" accessibilityState={{selected:k===category}} onPress={()=>setCategory(k)} style={[s.chip,k===category&&s.chipOn]}><Text style={[s.chipText,k===category&&{color:C.bg}]}>{v}</Text></Pressable>)}</View>
  {hints.length>0&&<View style={s.hint}><Text style={s.label}>Belki bu cevap işine yarar</Text>{hints.map(f=><Answer key={f.q} q={f.q} a={f.a}/>)}</View>}
  <Text style={s.label}>Başlık</Text>
  <TextInput accessibilityLabel="Başlık" value={subject} onChangeText={setSubject} maxLength={120} placeholder="Kısaca sorun nedir?" placeholderTextColor={C.muted} style={s.input}/>
  <Text style={s.label}>Ayrıntı</Text>
  <TextInput accessibilityLabel="Ayrıntı" value={body} onChangeText={setBody} maxLength={2000} multiline placeholder="Ne oldu, ne zaman oldu, hangi ekrandaydın? Şifreni asla yazma." placeholderTextColor={C.muted} style={[s.input,{minHeight:130,textAlignVertical:'top'}]}/>
  <Text style={s.small}>{body.trim().length}/2000 · Uygulama sürümün ({APP_VERSION}) talebe eklenir.</Text>
  {!!error&&<Text accessibilityRole="alert" style={s.err}>{error}</Text>}
  <Pressable accessibilityRole="button" disabled={!valid||busy} onPress={()=>void send()} style={[s.primary,(!valid||busy)&&{opacity:.5}]}>{busy?<ActivityIndicator color={C.bg}/>:<Text style={s.primaryText}>Gönder</Text>}</Pressable>
 </View>;
}

function TicketView({id,token,request,categories,onBack}:{id:string;token:string;request:Request;categories:Record<string,string>;onBack:()=>void}){
 const [data,setData]=useState<{ticket:Ticket;messages:Message[]}|null>(null),[reply,setReply]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const load=useCallback(async()=>{try{setData(await request(`/support/tickets/${id}`,token))}catch(e){setError(e instanceof Error?e.message:'Yüklenemedi')}},[id,request,token]);
 useEffect(()=>{void load();const t=setInterval(()=>void load(),20000);return()=>clearInterval(t)},[load]);
 const act=async(path:string,body:object,after?:()=>void)=>{if(busy)return;setBusy(true);setError('');try{await request(`/support/tickets/${id}${path}`,token,body);after?.();await load()}catch(e){setError(e instanceof Error?e.message:'İşlem başarısız')}finally{setBusy(false)}};
 if(!data)return <View style={{gap:12}}><Pressable accessibilityRole="button" onPress={onBack} style={s.back}><Text style={s.link}>‹ Taleplerim</Text></Pressable>{error?<Text style={s.err}>{error}</Text>:<ActivityIndicator color={C.gold}/>}</View>;
 const t=data.ticket,[label,color]=STATUS[t.status]??[t.status,C.muted],done=t.status==='resolved'||t.status==='closed';
 return <View style={{gap:12}}>
  <Pressable accessibilityRole="button" onPress={onBack} style={s.back}><Text style={s.link}>‹ Taleplerim</Text></Pressable>
  <View style={s.ticketHead}><Text style={s.heroTitle}>{t.subject}</Text><View style={{flexDirection:'row',gap:8,alignItems:'center'}}><Text style={[s.badge,{color,borderColor:color}]}>{label}</Text><Text style={s.small}>{categories[t.category]??t.category} · {when(t.created_at)}</Text></View></View>
  {data.messages.map(m=><View key={m.id} style={[s.bubble,m.staff?s.staff:s.mine]}><Text style={[s.author,m.staff&&{color:C.gold}]}>{m.staff?'Destek ekibi':'Sen'} · {when(m.created_at)}</Text><Text style={s.body}>{m.body}</Text></View>)}
  {done&&!t.rating&&<View style={s.rate}><Text style={s.label}>Destek deneyimini puanla</Text><View style={{flexDirection:'row',gap:6}}>{[1,2,3,4,5].map(n=><Pressable key={n} accessibilityRole="button" accessibilityLabel={n+' yıldız'} disabled={busy} onPress={()=>void act('/rate',{rating:n})} style={s.star}><Text style={{fontSize:28,color:C.gold}}>★</Text></Pressable>)}</View></View>}
  {!!t.rating&&<Text style={s.small}>Puanın: {'★'.repeat(t.rating)}{'☆'.repeat(5-t.rating)} · Teşekkürler!</Text>}
  {t.status!=='closed'&&<>
   <TextInput accessibilityLabel="Cevabın" value={reply} onChangeText={setReply} maxLength={2000} multiline placeholder={t.status==='resolved'?'Sorun devam ediyorsa yaz; talep yeniden açılır':'Cevabını yaz'} placeholderTextColor={C.muted} style={[s.input,{minHeight:90,textAlignVertical:'top'}]}/>
   <View style={{flexDirection:'row',gap:8}}>
    <Pressable accessibilityRole="button" disabled={busy||!reply.trim()} onPress={()=>void act('/messages',{body:reply.trim()},()=>setReply(''))} style={[s.primary,{flex:1},(busy||!reply.trim())&&{opacity:.5}]}><Text style={s.primaryText}>Gönder</Text></Pressable>
    <Pressable accessibilityRole="button" disabled={busy} onPress={()=>void act('/close',{})} style={s.secondary}><Text style={s.link}>Talebi kapat</Text></Pressable>
   </View></>}
  {!!error&&<Text accessibilityRole="alert" style={s.err}>{error}</Text>}
 </View>;
}

const s=StyleSheet.create({
 hero:{gap:10,padding:16,borderRadius:14,borderWidth:1,borderColor:'#7a6330',backgroundColor:C.panel},
 heroTitle:{color:C.text,fontSize:21,fontWeight:'900'},heroText:{color:C.muted,fontSize:13.5,lineHeight:20},
 primary:{minHeight:48,borderRadius:12,alignItems:'center',justifyContent:'center',backgroundColor:C.gold,paddingHorizontal:16},
 primaryText:{color:C.bg,fontWeight:'900',fontSize:15},
 secondary:{minHeight:48,borderRadius:12,alignItems:'center',justifyContent:'center',paddingHorizontal:14,borderWidth:1,borderColor:C.border},
 row:{flexDirection:'row',alignItems:'center',gap:10,padding:12,borderRadius:12,borderWidth:1,borderColor:C.border,backgroundColor:C.panel},
 rowTitle:{color:C.text,fontWeight:'800',fontSize:14,flexShrink:1},
 badge:{fontSize:11,fontWeight:'900',paddingHorizontal:8,paddingVertical:3,borderRadius:8,borderWidth:1,overflow:'hidden'},
 dot:{width:8,height:8,borderRadius:4,backgroundColor:C.red},
 faq:{gap:6,padding:12,borderRadius:12,backgroundColor:C.raised},
 body:{color:'#dfe8f5',fontSize:13.5,lineHeight:20},
 small:{color:C.muted,fontSize:11.5},muted:{color:C.muted,fontSize:13},
 err:{color:C.red,fontWeight:'700',fontSize:13},
 label:{color:C.goldLight,fontWeight:'800',fontSize:12.5},
 link:{color:C.goldLight,fontWeight:'800',fontSize:14},
 back:{minHeight:40,justifyContent:'center',alignSelf:'flex-start'},
 chips:{flexDirection:'row',flexWrap:'wrap',gap:6},
 chip:{minHeight:38,paddingHorizontal:12,justifyContent:'center',borderRadius:19,borderWidth:1,borderColor:C.border},
 chipOn:{backgroundColor:C.gold,borderColor:C.gold},chipText:{color:C.text,fontWeight:'700',fontSize:12.5},
 hint:{gap:8,padding:12,borderRadius:12,borderWidth:1,borderColor:'#7a6330',backgroundColor:'#16120a'},
 input:{minHeight:46,borderRadius:12,borderWidth:1,borderColor:C.border,backgroundColor:C.panel,color:C.text,paddingHorizontal:12,paddingVertical:10,fontSize:14},
 ticketHead:{gap:6},
 bubble:{maxWidth:'88%',gap:4,padding:12,borderRadius:14},
 mine:{alignSelf:'flex-end',backgroundColor:'#1d3550',borderTopRightRadius:4},
 staff:{alignSelf:'flex-start',backgroundColor:C.raised,borderTopLeftRadius:4,borderWidth:1,borderColor:'#7a6330'},
 author:{color:C.muted,fontSize:11,fontWeight:'800'},
 rate:{gap:6,padding:12,borderRadius:12,backgroundColor:C.panel,alignItems:'center'},
 star:{width:44,height:44,alignItems:'center',justifyContent:'center'},
});
