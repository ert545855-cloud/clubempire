import {ChatTimeline,ChatInput} from './chat-ui';
import {VoiceScreen} from './voice-screen';
import {MediaScreen,MediaPreview} from './media-screen';
import {NewsScreen,EditorialScreen,PollCard,GroupCreate} from './expansion-screens';
import React,{useCallback,useEffect,useRef,useState} from 'react';
import {ActivityIndicator,Alert,Pressable,StyleSheet,Text,TextInput,View} from 'react-native';
import {ART,ArtHero,PORTFOLIO} from './visuals';
import {CrestView,defaultCrest,type Crest} from './club-identity';
import {Banner,TITLE_TIER,frameStyle,nameColor,type Loadout} from './cosmetics';
import {TrophyMuseum} from './museum';
type Request=<T>(path:string,token?:string,body?:object)=>Promise<T>;
type Props={token:string;request:Request;revision:number;online:number|null;connected?:boolean;onFriends:()=>void};
type Entry={cosmetics?:Loadout|null;season_title?:string|null;premium?:boolean;gold_frame?:boolean;media_mime?:string|null;post_type?:string;verified?:boolean;has_poll?:boolean;id:string;author_id:string;username:string;company_name:string;logo:string;level:number;body:string;created_at:string;own:boolean;following?:boolean;liked?:boolean;reposted?:boolean;likes?:number;reposts?:number;replies?:number};
type Profile={cosmetics?:Loadout|null;season_title?:string|null;premium?:boolean;gold_frame?:boolean;verified?:boolean;user_id:string;username:string;company_name:string;logo:string;country:string;level:number;own:boolean;following:boolean;followers:number;following_count:number;clubs?:{id:string;name:string;sport:string;division:number;crest?:Crest|null}[];friendship?:'friends'|'sent'|'received'|'declined'|null;joined_at?:string;badges?:{count:number;total:number;top:{code:string;title:string;icon:string;tier:'bronze'|'silver'|'gold'}[]}|null};
type Room={code:string;name:string;description:string};
const seasonTitle:Record<string,string>={season_badge:'SEZON',season_silver:'GÜMÜŞ',season_gold:'ALTIN',season_platinum:'PLATİN',season_champion:'ŞAMPİYON'};
const gold='#f2c14e',white='#f2f6ff',muted='#99aac0',green='#63d5a4';
const date=(x:string)=>new Date(x).toLocaleString('tr-TR',{month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'});
const unique=(entries:Entry[])=>Array.from(new Map(entries.map(x=>[x.id,x])).values());
function Button({label,onPress,disabled=false,quiet=false}:{label:string;onPress:()=>void;disabled?:boolean;quiet?:boolean}){return <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress} style={[s.button,quiet&&s.quiet,disabled&&{opacity:.45}]}><Text style={[s.buttonText,quiet&&{color:gold}]}>{label}</Text></Pressable>}
function Mini({label,onPress,active=false,disabled=false}:{label:string;onPress:()=>void;active?:boolean;disabled?:boolean}){return <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress} style={[s.mini,active&&s.miniActive,disabled&&{opacity:.45}]}><Text style={{fontSize:12,fontWeight:'700',color:active?gold:muted}}>{label}</Text></Pressable>}
function Tabs({items,value,set}:{items:{key:string;label:string}[];value:string;set:(v:string)=>void}){return <View style={s.tabs}>{items.map(i=><Pressable key={i.key} accessibilityRole="tab" accessibilityState={{selected:value===i.key}} onPress={()=>set(i.key)} style={[s.tab,value===i.key&&s.tabActive]}><Text style={[s.tabText,value===i.key&&{color:gold}]}>{i.label}</Text></Pressable>)}</View>}
function Composer({label,max,placeholder,onSend,busy}:{label:string;max:number;placeholder:string;onSend:(body:string)=>Promise<boolean>;busy:boolean}){
 const [body,setBody]=useState('');return <View style={s.card}><Text style={s.kicker}>{label}</Text><TextInput accessibilityLabel={placeholder} multiline maxLength={max} placeholder={placeholder} placeholderTextColor={muted} value={body} onChangeText={setBody} style={s.composer}/><View style={s.between}><Text style={s.note}>{body.length}/{max}</Text><Button label="Gönder" disabled={busy||!body.trim()} onPress={()=>{const sent=body;void onSend(sent.trim()).then(ok=>{if(ok)setBody(current=>current===sent?'':current)})}}/></View></View>
}
function useResource<T>(path:string,props:Props,interval=15000){
 const {request,token,revision}=props;const [data,setData]=useState<T|null>(null),[error,setError]=useState('');
 const generation=useRef(0),last=useRef(0);
 const load=useCallback(async()=>{const g=++generation.current;try{const next=await request<T>(path,token);if(g===generation.current){setData(next);setError('')}}catch(e){if(g===generation.current)setError(e instanceof Error?e.message:'Bağlantı hatası')}},[path,request,token]);
 useEffect(()=>{setData(null);void load();const t=setInterval(()=>void load(),interval);return()=>{generation.current++;clearInterval(t)}},[load,interval]);
 useEffect(()=>{const now=Date.now();const wait=Math.max(0,1800-(now-last.current));const t=setTimeout(()=>{last.current=Date.now();void load()},wait);return()=>clearTimeout(t)},[revision,load]);
 return {data,error,load};
}
function useAction(props:Props,after:()=>Promise<void>){const [busy,setBusy]=useState(false),[error,setError]=useState('');const lock=useRef(false);
 const run=async(path:string,body:object)=>{if(lock.current)return false;lock.current=true;setBusy(true);setError('');try{await props.request(path,props.token,body);await after();return true}catch(e){setError(e instanceof Error?e.message:'İşlem başarısız');return false}finally{lock.current=false;setBusy(false)}};
 return {run,busy,error};
}
function ErrorText({error}:{error:string}){return error?<Text accessibilityRole="alert" style={s.error}>{error}</Text>:null}
function Avatar({e}:{e:{username:string;logo:string;gold_frame?:boolean;cosmetics?:Loadout|null}}){return <View style={[s.avatar,e.cosmetics?.frame?frameStyle(e.cosmetics.frame):e.gold_frame&&{borderWidth:3,borderColor:'#f2ce7c'}]}><Text style={s.avatarMark}>{e.logo==='crown'?'♛':e.logo==='shield'?'⬟':e.logo==='star'?'✦':e.username.slice(0,2).toUpperCase()}</Text></View>}
function Identity({e,onOpen}:{e:Entry;onOpen:()=>void}){return <Pressable accessibilityRole="button" onPress={onOpen} style={s.identity}><Avatar e={e}/><View style={{flex:1,gap:2}}><Text style={[s.name,e.cosmetics?.name_color?{color:nameColor(e.cosmetics.name_color)}:null]} numberOfLines={1}>{e.company_name}{e.verified?' ✓':''}{e.premium?' · PREMIUM':''}{e.season_title?' · '+seasonTitle[e.season_title]:''}</Text><Text style={s.note} numberOfLines={1}>@{e.username} · LVL {e.level}</Text></View><Text style={s.time}>{date(e.created_at)}</Text></Pressable>}
function report(entry:Entry,run:(p:string,b:object)=>Promise<boolean>){Alert.alert('İçeriği bildir','Bildirim moderasyon kuyruğuna gönderilecek.',[{text:'Spam',onPress:()=>void run('/community/entries/'+entry.id+'/report',{reason:'spam'})},{text:'Hakaret / kötüye kullanım',onPress:()=>void run('/community/entries/'+entry.id+'/report',{reason:'abuse'})},{text:'Vazgeç',style:'cancel'}])}
function remove(entry:Entry,run:(p:string,b:object)=>Promise<boolean>){Alert.alert('İçeriği sil','Bu içerik artık diğer kullanıcılara görünmeyecek.',[{text:'Vazgeç',style:'cancel'},{text:'Sil',style:'destructive',onPress:()=>void run('/community/entries/'+entry.id+'/delete',{})}])}
function EntryCard({e,open,profile,run,busy,post=true}:{e:Entry;open?:()=>void;profile:()=>void;run:(p:string,b:object)=>Promise<boolean>;busy:boolean;post?:boolean}){
 return <View style={[s.card,!post&&e.own&&s.own]}><Identity e={e} onOpen={profile}/>{e.post_type&&e.post_type!=='ordinary'&&<Text style={s.kicker}>{e.post_type==='press'?'BASIN AÇIKLAMASI':'SPOR GAZETECİLİĞİ'}</Text>}<Text selectable style={s.body}>{e.body}</Text>{post&&<View style={s.actions}><Mini label={'♡ '+(e.likes??0)} active={e.liked} disabled={busy} onPress={()=>void run('/community/posts/'+e.id+'/like',{enabled:!e.liked})}/><Mini label={'↻ '+(e.reposts??0)} active={e.reposted} disabled={busy} onPress={()=>void run('/community/posts/'+e.id+'/repost',{enabled:!e.reposted})}/><Mini label={'Yorum '+(e.replies??0)} onPress={()=>open?.()}/>{!e.own&&<Mini label={e.following?'Takipte':'+ Takip'} active={e.following} disabled={busy} onPress={()=>void run('/community/profiles/'+e.author_id+'/follow',{enabled:!e.following})}/>}</View>}<View style={s.actions}><Mini disabled={busy} label={e.own?'Sil':'Bildir'} onPress={()=>e.own?remove(e,run):report(e,run)}/></View></View>
}
function Feed(props:Props&{onProfile:(id:string)=>void;onPost:(e:Entry)=>void;author?:string;emptyText?:string}){
 const [mode,setMode]=useState('latest'),[search,setSearch]=useState(''),[query,setQuery]=useState(''),[older,setOlder]=useState<Entry[]>([]),[cursor,setCursor]=useState<string|null>(null),[paging,setPaging]=useState(false);
 const path='/community/feed?mode='+mode+(query?'&q='+encodeURIComponent(query):'')+(props.author?'&author='+props.author:'');
 const resource=useResource<{posts:Entry[];next:string|null}>(path,props);
 const trends=useResource<{trends:{tag:string;posts:number}[]}>('/community/trends',props,30000);
 const action=useAction(props,async()=>{setOlder([]);setCursor(null);await resource.load()});
 useEffect(()=>{setOlder([]);setCursor(null)},[path]);
 const loadMore=async()=>{if(paging)return;const c=cursor??resource.data?.next;if(!c)return;setPaging(true);try{const d=await props.request<{posts:Entry[];next:string|null}>(path+'&before='+c,props.token);setOlder(x=>unique([...x,...d.posts]));setCursor(d.next??'end')}finally{setPaging(false)}};
 return <>{!props.author&&<><Composer label="YENİ PAYLAŞIM" max={280} placeholder="Spor dünyasında neler oluyor?" busy={action.busy} onSend={body=>action.run('/community/posts',{body})}/><Tabs items={[{key:'latest',label:'Son gönderiler'},{key:'following',label:'Takip edilenler'},{key:'popular',label:'Popüler'}]} value={mode} set={setMode}/><View style={s.between}><TextInput accessibilityLabel="Gönderi ara" value={search} onChangeText={setSearch} placeholder="Kullanıcı, şirket, #etiket" placeholderTextColor={muted} style={[s.input,{flex:1}]} onSubmitEditing={()=>setQuery(search.trim())}/><Button quiet label="Ara" onPress={()=>setQuery(search.trim())}/></View>{query&&<Mini label={'Arama: '+query+' ×'} onPress={()=>{setQuery('');setSearch('')}}/>}{!!trends.data?.trends.length&&<View style={s.card}><Text style={s.kicker}>GÜNDEM / SON 7 GÜN</Text><View style={s.actions}>{trends.data.trends.map(t=><Mini key={t.tag} label={'#'+t.tag+' · '+t.posts} onPress={()=>{setSearch('#'+t.tag);setQuery('#'+t.tag);setMode('latest')}}/>)}</View></View>}</>}
 {!props.author&&mode==='latest'&&!query&&<NewsScreen {...props} compact/>}<ErrorText error={resource.error||action.error}/>{!resource.data&&!resource.error&&<ActivityIndicator color={gold}/>}
 {resource.data?.posts.length===0&&<View style={s.card}><Text style={s.note}>{props.emptyText??'Henüz gönderi yok. İlk paylaşımı sen yap veya başka şirketleri takip et.'}</Text></View>}
 {unique([...(resource.data?.posts??[]),...older]).map(e=><View key={e.id} style={{gap:6}}><EntryCard e={e} profile={()=>props.onProfile(e.author_id)} open={()=>props.onPost(e)} run={action.run} busy={action.busy}/>{e.media_mime&&<MediaPreview id={e.id} mime={e.media_mime} token={props.token}/>} {e.has_poll&&<PollCard {...props} id={e.id}/>}</View>)}
 {(cursor!=='end'&&(cursor||resource.data?.next))&&<Button quiet label={paging?'Yükleniyor…':'Daha eski gönderiler'} disabled={paging} onPress={()=>void loadMore().catch(()=>{})}/>}</>
}
function Thread(props:Props&{post:Entry;onBack:()=>void;onProfile:(id:string)=>void}){
 const path='/community/posts/'+props.post.id+'/replies';const resource=useResource<{replies:Entry[];next:string|null}>(path,props);
 const action=useAction(props,resource.load);
 if(resource.error)return <><Button quiet label="Akışa dön" onPress={props.onBack}/><ErrorText error={resource.error}/></>;
 if(!resource.data)return <ActivityIndicator color={gold}/>;
 return <><Button quiet label="Akışa dön" onPress={props.onBack}/><View style={s.card}><Identity e={props.post} onOpen={()=>props.onProfile(props.post.author_id)}/><Text selectable style={s.body}>{props.post.body}</Text></View><Composer label="YANIT YAZ" max={500} placeholder="Görüşünü paylaş" busy={action.busy} onSend={body=>action.run(path,{body})}/><ErrorText error={resource.error||action.error}/><Text style={s.kicker}>SON YORUMLAR</Text>{resource.data?.replies.map(e=><EntryCard key={e.id} e={e} post={false} profile={()=>props.onProfile(e.author_id)} run={action.run} busy={action.busy}/>)}{resource.data?.replies.length===0&&<Text style={s.note}>Henüz yorum yok.</Text>}</>
}
function RoomChat(props:Props&{room:Room;onBack?:()=>void;onProfile:(id:string)=>void}){
 const path='/community/rooms/'+props.room.code+'/messages';const resource=useResource<{messages:Entry[];next:string|null}>(path,props,10000);
 const action=useAction(props,resource.load);
 const [older,setOlder]=useState<Entry[]>([]),[cursor,setCursor]=useState<string|null>(null),[paging,setPaging]=useState(false);
 // Only a different room resets loaded history; new messages (realtime revisions) must not throw it away.
 useEffect(()=>{setOlder([]);setCursor(null)},[path]);
 const more=async()=>{if(paging)return;const c=cursor??resource.data?.next;if(!c||c==='end')return;setPaging(true);try{const d=await props.request<{messages:Entry[];next:string|null}>(path+'?before='+c,props.token);setOlder(x=>unique([...d.messages,...x]));setCursor(d.next??'end')}catch{}finally{setPaging(false)}};
 const all=unique([...older,...(resource.data?.messages??[])]).sort((a,b)=>Date.parse(a.created_at)-Date.parse(b.created_at)||a.id.localeCompare(b.id));
 const byId=(id:string)=>all.find(x=>x.id===id);
 return <>
  <View style={s.between}><View style={{flex:1,gap:2}}><Text style={s.name}>{props.room.name}</Text><Text style={s.note} numberOfLines={2}>{props.room.description}</Text>
   <View style={s.online}><View style={[s.dot,{backgroundColor:props.connected?green:'#d9a441'}]}/><Text style={s.note}>{props.connected?'Canlı':'Bağlanıyor'}{props.online!=null?' · '+props.online+' yönetici çevrimiçi':''}</Text></View></View>
   {props.onBack&&<Mini label="Tüm odalar" onPress={props.onBack}/>}</View>
  <VoiceScreen compact roomCode={props.room.code} token={props.token} request={props.request}/>
  <ErrorText error={resource.error||action.error}/>
  {!resource.data&&!resource.error?<ActivityIndicator color={gold}/>:<ChatTimeline messages={all}
   hasOlder={cursor!=='end'&&!!(cursor||resource.data?.next)} loadingOlder={paging} onOlder={()=>void more()}
   onProfile={m=>{const e=byId(m.id);if(e)props.onProfile(e.author_id)}}
   onReport={m=>{const e=byId(m.id);if(e)report(e,action.run)}}
   onDelete={m=>Alert.alert('Mesajı sil','Bu mesaj sohbetten kaldırılacak.',[{text:'Vazgeç',style:'cancel'},{text:'Sil',style:'destructive',onPress:()=>void action.run('/community/entries/'+m.id+'/delete',{})}])}/>}
  <ChatInput busy={action.busy} placeholder={props.room.name+' odasına yaz…'} onSend={body=>action.run(path,{body})}/>
  <Text style={[s.note,{textAlign:'center'}]}>Mesaja basılı tutarak profili açabilir veya bildirebilirsin. Saygılı ol; kurallara aykırı mesajlar kaldırılır.</Text>
 </>;
}
function Rooms(props:Props&{onRoom:(r:Room)=>void}){
 const {data,error,load}=useResource<{rooms:Room[]}>('/community/rooms',props,15000);
 return <><ErrorText error={error}/>{!data&&!error&&<ActivityIndicator color={gold}/>}<GroupCreate {...props} onChanged={load}/><Text style={s.kicker}>SOHBET ODALARI</Text>{data?.rooms.map(r=><Pressable key={r.code} accessibilityRole="button" onPress={()=>{if(r.code.startsWith('group-'))void props.request('/groups/'+r.code+'/join',props.token,{}).then(()=>props.onRoom(r)).catch(e=>Alert.alert('Katılım',String(e)));else props.onRoom(r)}} style={s.card}><View style={s.between}><View style={{flex:1,gap:4}}><Text style={s.name}>{r.name}</Text><Text style={s.note}>{r.description}</Text></View><Text style={s.gold}>Katıl ›</Text></View></Pressable>)}</>
}
const SPORT_NAMES:Record<string,string>={football:'⚽ Futbol',basketball:'🏀 Basketbol',esports:'🎮 E-spor',boxing:'🥊 Boks'};
const flag=(cc:string)=>/^[A-Z]{2}$/.test(cc)?String.fromCodePoint(...[...cc].map(ch=>0x1f1e6+ch.charCodeAt(0)-65)):'';
function DirectMessages(props:Props&{id:string;username:string}){
 const path='/social/'+props.id+'/messages';const resource=useResource<{messages:{id:string;own:boolean;body:string;created_at:string}[]}>(path,props,8000);const action=useAction(props,resource.load);
 return <View style={{gap:8}}><ErrorText error={resource.error||action.error}/>{!resource.data&&!resource.error?<ActivityIndicator color={gold}/>:<ChatTimeline messages={(resource.data?.messages??[]).map(m=>({...m,id:String(m.id),username:m.own?undefined:props.username}))} empty={'@'+props.username+' ile henüz mesajlaşmadın.'} height={320}/>}<ChatInput busy={action.busy} placeholder={'@'+props.username+' kullanıcısına yaz…'} onSend={body=>action.run(path,{body})}/></View>;
}
function PublicProfile(props:Props&{id:string;onBack:()=>void;onPost:(e:Entry)=>void;onProfile:(id:string)=>void}){
 const path='/community/profiles/'+props.id;const resource=useResource<Profile>(path,props);const d=resource.data;
 const action=useAction(props,resource.load),[dm,setDm]=useState(false),[museum,setMuseum]=useState(false);
 const friend=d?.friendship??null;
 const block=()=>d&&Alert.alert('@'+d.username+' engellensin mi?','Birbirinizin gönderilerini ve mesajlarını göremezsiniz. Engeli Sosyal ekranından kaldırabilirsin.',[{text:'Vazgeç',style:'cancel'},{text:'Engelle',style:'destructive',onPress:()=>void action.run('/social/'+d.user_id+'/block',{}).then(ok=>{if(ok)props.onBack()})}]);
 return <><Mini label="‹ Geri" onPress={props.onBack}/><ErrorText error={resource.error||action.error}/>{!d&&!resource.error&&<ActivityIndicator color={gold}/>}{d&&<>
  <View style={[s.card,{gap:12,overflow:'hidden'}]}>
   <Banner sku={d.cosmetics?.banner} height={96}/>
   <View style={s.identity}><View style={[s.bigAvatar,d.cosmetics?.frame?frameStyle(d.cosmetics.frame):d.gold_frame&&{borderWidth:3,borderColor:'#f2ce7c'}]}><Text style={[s.avatarMark,{fontSize:30}]}>{d.logo==='crown'?'♛':d.logo==='shield'?'⬟':d.logo==='star'?'✦':d.username.slice(0,2).toUpperCase()}</Text></View>
    <View style={{flex:1,gap:3}}><Text style={[s.name,{fontSize:18},d.cosmetics?.name_color?{color:nameColor(d.cosmetics.name_color)}:null]} numberOfLines={2}>{d.company_name}{d.verified?' ✓':''}</Text>{!!d.cosmetics?.title_label&&<Text style={[s.chip,{color:TITLE_TIER[d.cosmetics.title_tier??'bronze'],borderColor:TITLE_TIER[d.cosmetics.title_tier??'bronze'],alignSelf:'flex-start'}]}>{d.cosmetics.title_label}</Text>}<Text style={s.note}>@{d.username} · {flag(d.country)} {d.country}</Text>
     <View style={s.chips}><Text style={s.chip}>LVL {d.level}</Text>{d.premium&&<Text style={[s.chip,{color:'#f2ce7c',borderColor:'#8a6b3c'}]}>PREMIUM</Text>}{!!d.season_title&&<Text style={[s.chip,{color:'#f2ce7c',borderColor:'#8a6b3c'}]}>{seasonTitle[d.season_title]}</Text>}</View></View></View>
   <View style={s.stats}>{[[String(d.followers),'Takipçi'],[String(d.following_count),'Takip'],[String(d.clubs?.length??0),'Kulüp'],[d.joined_at?new Date(d.joined_at).toLocaleDateString('tr-TR',{month:'short',year:'numeric'}):'—','Katılım']].map(([v,l])=><View key={l} style={s.stat}><Text style={s.statValue}>{v}</Text><Text style={s.note}>{l}</Text></View>)}</View>
   {d.own?<Text style={s.note}>Bu senin profilin. Diğer yöneticiler seni böyle görüyor.</Text>:<View style={s.actionRow}>
    <View style={{flex:1}}><Button label={d.following?'Takipten çık':'Takip et'} quiet={d.following} disabled={action.busy} onPress={()=>void action.run(path+'/follow',{enabled:!d.following})}/></View>
    <View style={{flex:1}}>{friend==='friends'?<Button label={dm?'Mesajları gizle':'Özel mesaj'} quiet={dm} onPress={()=>setDm(!dm)}/>:friend==='received'?<Button label="İsteği kabul et" disabled={action.busy} onPress={()=>void action.run('/social/'+d.user_id+'/friend/respond',{accept:true})}/>:friend==='sent'?<Button quiet label="İstek gönderildi" disabled onPress={()=>{}}/>:friend==='declined'?<Button quiet label="Arkadaş değil" disabled onPress={()=>{}}/>:<Button quiet label="Arkadaş ekle" disabled={action.busy} onPress={()=>void action.run('/social/'+d.user_id+'/friend',{})}/>}</View>
   </View>}
   {!d.own&&friend!=='friends'&&<Text style={s.note}>Özel mesaj için arkadaş olmanız gerekir.</Text>}
  </View>
  <Pressable accessibilityRole="button" onPress={()=>setMuseum(true)} style={[s.card,s.between,{borderColor:'#806a45',backgroundColor:'#16120a'}]}><Text style={s.name}>🏆 Kupa müzesi</Text><Text style={s.gold}>Gez ›</Text></Pressable>
  {museum&&<TrophyMuseum userId={d.user_id} token={props.token} request={props.request} onClose={()=>setMuseum(false)}/>}
  {!!d.badges&&<View style={s.card}><View style={s.between}><Text style={s.kicker}>ROZET VİTRİNİ</Text><Text style={s.gold}>{d.badges.count}/{d.badges.total}</Text></View>{d.badges.top.length?<View style={s.chips}>{d.badges.top.map(b=><View key={b.code} style={[s.badgeChip,{borderColor:b.tier==='gold'?'#f2ce7c':b.tier==='silver'?'#c9d4e0':'#d29a6a'}]}><Text style={{fontSize:15}}>{b.icon}</Text><Text style={s.badgeText}>{b.title}</Text></View>)}</View>:<Text style={s.note}>Henüz açılmış başarım yok.</Text>}</View>}
  {dm&&friend==='friends'&&<DirectMessages {...props} id={d.user_id} username={d.username}/>}
  {!!d.clubs?.length&&<View style={s.card}><Text style={s.kicker}>KULÜPLERİ</Text>{d.clubs.map(cl=><View key={cl.id} style={s.clubRow}><CrestView crest={cl.crest??defaultCrest(cl.name)} size={30}/><Text style={s.clubSport}>{SPORT_NAMES[cl.sport]??cl.sport}</Text><Text style={[s.name,{flex:1,fontSize:14}]} numberOfLines={1}>{cl.name}</Text><Text style={s.gold}>{cl.division}. Lig</Text></View>)}</View>}
  <Text style={s.kicker}>GÖNDERİLER</Text><Feed {...props} author={d.user_id} emptyText={d.own?'Henüz paylaşım yapmadın.':'@'+d.username+' henüz paylaşım yapmadı.'}/>
  {!d.own&&<Pressable accessibilityRole="button" onPress={block} style={{alignSelf:'center',padding:12}}><Text style={[s.note,{color:'#ff9994'}]}>@{d.username} kullanıcısını engelle</Text></Pressable>}
 </>}</>;
}
const GENERAL:Room={code:'general',name:'Genel sohbet',description:'Tüm spor yöneticilerinin buluşma noktası'};
export function CommunityScreen(props:Props){
 const [tab,setTab]=useState('general'),[room,setRoom]=useState<Room|null>(null),[profile,setProfile]=useState<string|null>(null);
 const select=(v:string)=>{setTab(v);setRoom(null);setProfile(null)};
 return <><View style={s.between}><View><Text style={s.name}>Mesajlar</Text><Text style={[s.note,{color:props.connected?green:'#d9a441'}]}>{props.connected?'● Canlı bağlantı aktif':'● Bağlantı kuruluyor'}</Text></View><Mini label="Özel mesajlar" onPress={props.onFriends}/></View><Tabs items={[{key:'general',label:'Genel'},{key:'rooms',label:'Gruplar'},{key:'news',label:'Haberler'}]} value={tab} set={select}/>
 {profile?<PublicProfile key={profile} {...props} id={profile} onBack={()=>setProfile(null)} onPost={()=>{}} onProfile={setProfile}/>:tab==='news'?<NewsScreen {...props}/>:tab==='general'?<RoomChat key="general" {...props} room={GENERAL} onProfile={setProfile}/>:room?<RoomChat key={room.code} {...props} room={room} onBack={()=>setRoom(null)} onProfile={setProfile}/>:<Rooms {...props} onRoom={setRoom}/>}
 </>;
}
const s=StyleSheet.create({badgeChip:{flexDirection:'row',alignItems:'center',gap:5,borderWidth:1,borderRadius:16,paddingHorizontal:9,paddingVertical:5,backgroundColor:'#0d1828'},badgeText:{color:white,fontSize:11,fontWeight:'800'},bigAvatar:{width:64,height:64,backgroundColor:'#202b3c',borderColor:'#907341',borderWidth:1,borderRadius:16,alignItems:'center',justifyContent:'center'},chips:{flexDirection:'row',flexWrap:'wrap',gap:5,marginTop:2},chip:{color:'#c7d3e0',fontSize:10,fontWeight:'900',borderWidth:1,borderColor:'#35445b',borderRadius:6,paddingHorizontal:6,paddingVertical:2,overflow:'hidden'},stats:{flexDirection:'row',borderTopWidth:1,borderColor:'#22344a',paddingTop:10},stat:{flex:1,alignItems:'center',gap:2},statValue:{color:white,fontWeight:'900',fontSize:16},actionRow:{flexDirection:'row',gap:8},clubRow:{flexDirection:'row',alignItems:'center',gap:10,paddingVertical:6,borderTopWidth:1,borderColor:'#1d2c3e'},clubSport:{color:muted,fontSize:12,width:96},card:{backgroundColor:'#0c1a31',borderWidth:1,borderColor:'#1f3a66',borderRadius:12,padding:13,gap:10},own:{borderColor:'#8a6b3c',backgroundColor:'#182333'},identity:{flexDirection:'row',alignItems:'center',gap:9},avatar:{width:42,height:42,backgroundColor:'#202b3c',borderColor:'#907341',borderWidth:1,borderRadius:11,alignItems:'center',justifyContent:'center'},avatarMark:{color:gold,fontSize:22,fontWeight:'800'},name:{color:white,fontSize:15,fontWeight:'800'},note:{color:muted,fontSize:11,lineHeight:16},time:{fontSize:10,color:muted,maxWidth:72,textAlign:'right'},body:{color:white,fontSize:15,lineHeight:23},kicker:{color:gold,fontSize:11,letterSpacing:1.2,fontWeight:'800'},actions:{flexDirection:'row',flexWrap:'wrap',gap:6},mini:{borderColor:'#35445b',borderWidth:1,borderRadius:7,paddingVertical:7,paddingHorizontal:9},miniActive:{borderColor:gold,backgroundColor:'#342a1b'},button:{backgroundColor:gold,borderRadius:8,paddingVertical:10,paddingHorizontal:14,alignItems:'center'},quiet:{backgroundColor:'#172335',borderWidth:1,borderColor:'#6c5637'},buttonText:{color:'#0a101a',fontSize:13,fontWeight:'800'},composer:{minHeight:90,textAlignVertical:'top',color:white,backgroundColor:'#0a121e',borderWidth:1,borderColor:'#1f3a66',padding:12,borderRadius:8,fontSize:15},input:{color:white,backgroundColor:'#0a121e',borderWidth:1,borderColor:'#1f3a66',padding:12,borderRadius:8,fontSize:14},between:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:8},tabs:{flexDirection:'row',flexWrap:'wrap',gap:5,backgroundColor:'#0c1a31',padding:4,borderRadius:9},tab:{flex:1,minWidth:76,alignItems:'center',paddingVertical:11,borderRadius:6},tabActive:{backgroundColor:'#28313d',borderBottomWidth:2,borderColor:gold},tabText:{fontSize:12,fontWeight:'700',color:muted,textAlign:'center'},gold:{color:gold,fontWeight:'800',fontSize:13},error:{color:'#ff8b8b',fontSize:13},online:{flexDirection:'row',alignItems:'center',gap:5,flex:1},dot:{width:7,height:7,borderRadius:4}});
