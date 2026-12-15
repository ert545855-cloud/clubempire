// Weekly challenges (home card) and the alliance screen.
import React,{useCallback,useEffect,useState} from 'react';
import {ActivityIndicator,Pressable,StyleSheet,Text,TextInput,View} from 'react-native';
import {Bar,Icon,Panel,SectionHead,T} from './ui-kit';

type Request=<R>(path:string,token:string,body?:object)=>Promise<R>;
type Challenge={code:string;title:string;description:string;target:number;gold:number;progress:number;done:boolean;claimed:boolean};
type Weekly={week:{key:string;endsAt:string};challenges:Challenge[];bonus:{gold:number;ready:boolean;claimed:boolean}};
type Member={company_id:string;role:'leader'|'officer'|'member';company:string;club:string|null;username:string|null;level:number;weekly:number;me:boolean};
type Tier={tier:number;need:number;gold:number;ready?:boolean;claimed?:boolean};
type Mine={id:string;name:string;tag:string;description:string;open:boolean;member_limit:number;invite_code:string|null;role:Member['role'];members:Member[];weekly:number;canClaimFrom:string;tiers:Tier[];feed:{body:string;created_at:string}[]};
type Listed={id:string;name:string;tag:string;description:string;open:boolean;member_limit:number;members:number;weekly:number};
type Alliances={week:{key:string;endsAt:string};mine:Mine|null;list:Listed[];createCost:string;tiers:Tier[]};

const left=(iso:string)=>{const ms=Date.parse(iso)-Date.now(),d=Math.floor(ms/86400000),h=Math.floor(ms%86400000/3600000);return d>0?d+' gün '+h+' saat':h+' saat'};
const ROLE={leader:'Lider',officer:'Yardımcı',member:'Üye'};

export function WeeklyChallengesCard({token,request,onOpenAlliance,onChanged}:{token:string;request:Request;onOpenAlliance?:()=>void;onChanged?:()=>void}){
 const [d,setD]=useState<Weekly|null>(null),[error,setError]=useState(''),[busy,setBusy]=useState('');
 const load=useCallback(async()=>{try{setD(await request<Weekly>('/challenges',token));setError('')}catch(e){setError(e instanceof Error?e.message:'Görevler alınamadı')}},[token,request]);
 useEffect(()=>{void load()},[load]);
 const claim=async(code:string)=>{setBusy(code);try{await request('/challenges/'+code+'/claim',token,{});await load();onChanged?.()}catch(e){setError(e instanceof Error?e.message:'Ödül alınamadı')}finally{setBusy('')}};
 const done=d?.challenges.filter(x=>x.done).length??0;
 return <Panel>
  <SectionHead icon="star" title="Haftalık görevler" detail={d?done+'/'+d.challenges.length+' · '+left(d.week.endsAt):undefined}/>
  {error?<Text style={s.error}>{error}</Text>:null}
  {!d?<ActivityIndicator color={T.gold}/>:<>
   {d.challenges.map(ch=><View key={ch.code} style={s.ch}>
    <View style={{flex:1,gap:4}}>
     <View style={s.rowBetween}><Text style={[s.chTitle,ch.claimed&&s.dim]}>{ch.title}</Text><Text style={s.gold}>◆ {ch.gold}</Text></View>
     <Text style={s.muted}>{ch.description}</Text>
     <Bar value={ch.progress/ch.target*100} color={ch.done?T.green:T.gold}/>
    </View>
    {ch.claimed?<Icon name="star" size={18} color={T.green}/>:ch.done?<Pressable accessibilityRole="button" disabled={!!busy} onPress={()=>void claim(ch.code)} style={s.claim}><Text style={s.claimText}>{busy===ch.code?'…':'Al'}</Text></Pressable>
     :<Text style={s.count}>{ch.progress}/{ch.target}</Text>}
   </View>)}
   <View style={s.bonus}>
    <Text style={[s.muted,{flex:1}]}>{d.bonus.claimed?'Haftanın büyük ödülünü aldın.':'Beş ödülü de alınca ek ◆ '+d.bonus.gold+'. Görevlerin ittifakının haftalık hedefine de sayılır.'}</Text>
    {d.bonus.ready&&!d.bonus.claimed&&<Pressable accessibilityRole="button" disabled={!!busy} onPress={()=>void claim('all')} style={s.claim}><Text style={s.claimText}>◆ {d.bonus.gold}</Text></Pressable>}
   </View>
   {onOpenAlliance&&<Pressable accessibilityRole="button" onPress={onOpenAlliance} style={s.link}><Text style={s.linkText}>İttifak ve ortak hedef</Text></Pressable>}
  </>}
 </Panel>;
}

export function AllianceScreen({token,request,onChanged}:{token:string;request:Request;onChanged?:()=>void}){
 const [d,setD]=useState<Alliances|null>(null),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 const [form,setForm]=useState({name:'',tag:'',description:'',open:true}),[creating,setCreating]=useState(false),[code,setCode]=useState<Record<string,string>>({});
 const load=useCallback(async()=>{try{setD(await request<Alliances>('/alliances',token));setError('')}catch(e){setError(e instanceof Error?e.message:'İttifaklar alınamadı')}},[token,request]);
 useEffect(()=>{void load()},[load]);
 const act=async(path:string,body:object)=>{setBusy(true);try{setD(await request<Alliances>(path,token,body));setError('');onChanged?.()}catch(e){setError(e instanceof Error?e.message:'İşlem yapılamadı')}finally{setBusy(false)}};
 if(!d)return <Panel>{error?<Text style={s.error}>{error}</Text>:<ActivityIndicator color={T.gold}/>}</Panel>;
 const m=d.mine;
 if(m){const staff=m.role!=='member';return <>
  <Panel>
   <View style={s.head}><View style={s.tag}><Text style={s.tagText}>{m.tag}</Text></View><View style={{flex:1}}><Text style={s.title}>{m.name}</Text><Text style={s.muted}>{m.members.length}/{m.member_limit} üye · {m.open?'Herkese açık':'Davetle'} · Sen: {ROLE[m.role]}</Text></View></View>
   {!!m.description&&<Text style={s.body}>{m.description}</Text>}
   {error?<Text style={s.error}>{error}</Text>:null}
   <Text style={s.sub}>Bu haftanın ortak hedefi · {left(d.week.endsAt)} kaldı</Text>
   <Text style={s.big}>{m.weekly} görev</Text>
   <Bar value={Math.min(100,m.weekly/m.tiers[m.tiers.length-1].need*100)} color={T.gold}/>
   {m.tiers.map(t=><View key={t.tier} style={s.tier}>
    <Text style={[s.tierText,m.weekly>=t.need&&{color:T.green}]}>{t.need} görev</Text><Text style={s.gold}>◆ {t.gold}</Text>
    {t.claimed?<Text style={s.muted}>Alındı</Text>:t.ready?<Pressable accessibilityRole="button" disabled={busy} onPress={()=>void act('/alliances/claim/'+t.tier,{})} style={s.claim}><Text style={s.claimText}>Al</Text></Pressable>:<Text style={s.muted}>{m.weekly>=t.need?'Yeni üyeler 24 saat sonra':'—'}</Text>}
   </View>)}
   <Text style={s.muted}>Üyelerin tamamladığı her haftalık görev ortak hedefe sayılır. Her basamağın ödülünü her üye kendisi alır.</Text>
  </Panel>
  <Panel>
   <SectionHead icon="people" title="Üyeler"/>
   {m.members.map(x=><View key={x.company_id} style={s.member}>
    <View style={{flex:1}}><Text style={[s.name,x.me&&{color:T.gold}]} numberOfLines={1}>{x.company}{x.me?' (sen)':''}</Text><Text style={s.muted} numberOfLines={1}>{ROLE[x.role]} · {x.club??'Kulüp yok'} · bu hafta {x.weekly} görev</Text></View>
    {!x.me&&m.role==='leader'&&x.role!=='leader'&&<Pressable accessibilityRole="button" disabled={busy} onPress={()=>void act('/alliances/members/'+x.company_id,{action:x.role==='officer'?'demote':'promote'})} style={s.small}><Text style={s.smallText}>{x.role==='officer'?'Üye yap':'Yardımcı yap'}</Text></Pressable>}
    {!x.me&&staff&&(m.role==='leader'?x.role!=='leader':x.role==='member')&&<Pressable accessibilityRole="button" disabled={busy} onPress={()=>void act('/alliances/members/'+x.company_id,{action:'kick'})} style={s.small}><Text style={[s.smallText,{color:T.red}]}>Çıkar</Text></Pressable>}
   </View>)}
  </Panel>
  {staff&&<Panel>
   <SectionHead icon="edit" title="Ayarlar"/>
   <Text style={s.muted}>Davet kodu: <Text style={s.code}>{m.invite_code}</Text></Text>
   <View style={s.rowWrap}>
    <Pressable accessibilityRole="button" disabled={busy} onPress={()=>void act('/alliances/settings',{open:!m.open})} style={s.small}><Text style={s.smallText}>{m.open?'Davetle yap':'Herkese aç'}</Text></Pressable>
    <Pressable accessibilityRole="button" disabled={busy} onPress={()=>void act('/alliances/settings',{newCode:true})} style={s.small}><Text style={s.smallText}>Yeni davet kodu</Text></Pressable>
   </View>
  </Panel>}
  <Panel>
   <SectionHead icon="news" title="İttifak günlüğü"/>
   {m.feed.map((f,i)=><Text key={i} style={s.muted}>{new Date(f.created_at).toLocaleDateString('tr-TR',{day:'numeric',month:'short'})} · {f.body}</Text>)}
   <Pressable accessibilityRole="button" disabled={busy} onPress={()=>void act('/alliances/leave',{})} style={[s.link,{borderColor:T.red}]}><Text style={[s.linkText,{color:T.red}]}>{m.role==='leader'&&m.members.length===1?'İttifakı dağıt':'İttifaktan ayrıl'}</Text></Pressable>
  </Panel>
 </>}
 return <>
  <Panel>
   <SectionHead icon="people" title="İttifaklar"/>
   <Text style={s.body}>Başka başkanlarla ittifak kur. Üyelerin tamamladığı her haftalık görev ortak hedefe sayılır: {d.tiers.map(t=>t.need+' görevde ◆ '+t.gold).join(', ')}, her üyeye.</Text>
   {error?<Text style={s.error}>{error}</Text>:null}
   {!creating?<Pressable accessibilityRole="button" onPress={()=>setCreating(true)} style={s.primary}><Text style={s.primaryText}>İttifak kur · {(Number(d.createCost)/100).toLocaleString('tr-TR')} ₺</Text></Pressable>:<View style={{gap:8,marginTop:8}}>
    <TextInput placeholder="İttifak adı" placeholderTextColor={T.dim} value={form.name} onChangeText={name=>setForm({...form,name})} style={s.input} maxLength={32}/>
    <TextInput placeholder="Kısaltma (2-4)" placeholderTextColor={T.dim} value={form.tag} onChangeText={tag=>setForm({...form,tag:tag.toUpperCase()})} style={s.input} maxLength={4} autoCapitalize="characters"/>
    <TextInput placeholder="Kısa tanıtım (isteğe bağlı)" placeholderTextColor={T.dim} value={form.description} onChangeText={description=>setForm({...form,description})} style={s.input} maxLength={200}/>
    <Pressable accessibilityRole="switch" accessibilityState={{checked:form.open}} onPress={()=>setForm({...form,open:!form.open})} style={s.small}><Text style={s.smallText}>{form.open?'Herkese açık':'Yalnızca davet koduyla'}</Text></Pressable>
    <Pressable accessibilityRole="button" disabled={busy||form.name.trim().length<3||form.tag.length<2} onPress={()=>void act('/alliances',form)} style={[s.primary,(busy||form.name.trim().length<3||form.tag.length<2)&&{opacity:.5}]}><Text style={s.primaryText}>Kur</Text></Pressable>
   </View>}
  </Panel>
  <Panel>
   <SectionHead icon="trophy" title="Bu haftanın ittifakları"/>
   {!d.list.length?<Text style={s.muted}>Henüz ittifak yok. İlkini sen kur.</Text>:d.list.map(a=><View key={a.id} style={s.listed}>
    <View style={s.tag}><Text style={s.tagText}>{a.tag}</Text></View>
    <View style={{flex:1}}><Text style={s.name} numberOfLines={1}>{a.name}</Text><Text style={s.muted} numberOfLines={1}>{a.members}/{a.member_limit} üye · bu hafta {a.weekly} görev</Text></View>
    {a.members<a.member_limit&&(a.open?<Pressable accessibilityRole="button" disabled={busy} onPress={()=>void act('/alliances/'+a.id+'/join',{})} style={s.small}><Text style={s.smallText}>Katıl</Text></Pressable>
     :<View style={{flexDirection:'row',gap:6}}><TextInput placeholder="Kod" placeholderTextColor={T.dim} value={code[a.id]??''} onChangeText={v=>setCode({...code,[a.id]:v})} style={[s.input,{width:84,paddingVertical:6}]} autoCapitalize="characters"/>
      <Pressable accessibilityRole="button" disabled={busy||!code[a.id]} onPress={()=>void act('/alliances/'+a.id+'/join',{code:code[a.id]})} style={s.small}><Text style={s.smallText}>Katıl</Text></Pressable></View>)}
   </View>)}
  </Panel>
 </>;
}

const s=StyleSheet.create({
 muted:{color:T.muted,fontSize:12.5,lineHeight:18},
 body:{color:T.text,fontSize:13.5,lineHeight:20},
 error:{color:T.red,fontSize:12.5,marginVertical:4},
 gold:{color:T.gold,fontSize:12.5,fontWeight:'900'},
 dim:{color:T.dim},
 rowBetween:{flexDirection:'row',justifyContent:'space-between',alignItems:'center',gap:8},
 rowWrap:{flexDirection:'row',flexWrap:'wrap',gap:8,marginTop:8},
 ch:{flexDirection:'row',alignItems:'center',gap:12,paddingVertical:10,borderTopWidth:1,borderColor:T.lineSoft},
 chTitle:{color:T.text,fontSize:14,fontWeight:'800'},
 count:{color:T.muted,fontSize:12.5,fontWeight:'800',minWidth:38,textAlign:'right'},
 claim:{backgroundColor:T.gold,borderRadius:10,paddingHorizontal:14,paddingVertical:8},
 claimText:{color:'#1a1405',fontWeight:'900',fontSize:13},
 bonus:{flexDirection:'row',alignItems:'center',gap:10,paddingTop:10,borderTopWidth:1,borderColor:T.lineSoft},
 link:{marginTop:10,borderWidth:1,borderColor:T.gold,borderRadius:12,paddingVertical:11,alignItems:'center'},
 linkText:{color:T.gold,fontWeight:'900',fontSize:14},
 head:{flexDirection:'row',alignItems:'center',gap:12,marginBottom:6},
 tag:{minWidth:46,paddingHorizontal:8,height:46,borderRadius:12,backgroundColor:T.panelHi,borderWidth:1,borderColor:T.goldDeep,alignItems:'center',justifyContent:'center'},
 tagText:{color:T.gold,fontSize:14,fontWeight:'900',letterSpacing:1},
 title:{color:T.text,fontSize:19,fontWeight:'900'},
 sub:{color:T.gold,fontSize:13,fontWeight:'900',marginTop:12,marginBottom:2},
 big:{color:T.text,fontSize:30,fontWeight:'900',marginBottom:6},
 tier:{flexDirection:'row',alignItems:'center',gap:10,paddingVertical:8,borderTopWidth:1,borderColor:T.lineSoft},
 tierText:{flex:1,color:T.text,fontSize:13.5,fontWeight:'800'},
 member:{flexDirection:'row',alignItems:'center',gap:8,paddingVertical:9,borderTopWidth:1,borderColor:T.lineSoft},
 name:{color:T.text,fontSize:14,fontWeight:'800'},
 small:{borderWidth:1,borderColor:T.line,borderRadius:9,paddingHorizontal:10,paddingVertical:6},
 smallText:{color:T.text,fontSize:12,fontWeight:'800'},
 code:{color:T.gold,fontWeight:'900',letterSpacing:1.5},
 primary:{backgroundColor:T.gold,borderRadius:12,paddingVertical:13,alignItems:'center',marginTop:10},
 primaryText:{color:'#1a1405',fontWeight:'900',fontSize:15},
 input:{borderWidth:1,borderColor:T.line,borderRadius:10,paddingHorizontal:12,paddingVertical:10,color:T.text,backgroundColor:T.panel,fontSize:14},
 listed:{flexDirection:'row',alignItems:'center',gap:10,paddingVertical:9,borderTopWidth:1,borderColor:T.lineSoft},
});
