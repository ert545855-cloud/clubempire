import React,{useCallback,useEffect,useRef,useState} from 'react';
import {ActivityIndicator,Alert,Pressable,StyleSheet,Text,TextInput,View} from 'react-native';
import {ART,ArtHero,PORTFOLIO} from './visuals';
type Request=<T>(path:string,token?:string,body?:object)=>Promise<T>;
type Props={token:string;request:Request;revision:number;online:number|null;onFriends:()=>void};
type Entry={id:string;author_id:string;username:string;company_name:string;logo:string;level:number;body:string;created_at:string;own:boolean;following?:boolean;liked?:boolean;reposted?:boolean;likes?:number;reposts?:number;replies?:number};
type Profile={user_id:string;username:string;company_name:string;logo:string;country:string;level:number;own:boolean;following:boolean;followers:number;following_count:number};
type Room={code:string;name:string;description:string};
const gold='#d9b36a',white='#f2f6ff',muted='#99aac0',green='#63d5a4';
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
function Avatar({e}:{e:{username:string;logo:string}}){return <View style={s.avatar}><Text style={s.avatarMark}>{e.logo==='crown'?'♛':e.logo==='shield'?'⬟':e.logo==='star'?'✦':e.username.slice(0,2).toUpperCase()}</Text></View>}
function Identity({e,onOpen}:{e:Entry;onOpen:()=>void}){return <Pressable accessibilityRole="button" onPress={onOpen} style={s.identity}><Avatar e={e}/><View style={{flex:1,gap:2}}><Text style={s.name} numberOfLines={1}>{e.company_name}</Text><Text style={s.note} numberOfLines={1}>@{e.username} · LVL {e.level}</Text></View><Text style={s.time}>{date(e.created_at)}</Text></Pressable>}
function report(entry:Entry,run:(p:string,b:object)=>Promise<boolean>){Alert.alert('İçeriği bildir','Bildirim moderasyon kuyruğuna gönderilecek.',[{text:'Spam',onPress:()=>void run('/community/entries/'+entry.id+'/report',{reason:'spam'})},{text:'Hakaret / kötüye kullanım',onPress:()=>void run('/community/entries/'+entry.id+'/report',{reason:'abuse'})},{text:'Vazgeç',style:'cancel'}])}
function remove(entry:Entry,run:(p:string,b:object)=>Promise<boolean>){Alert.alert('İçeriği sil','Bu içerik artık diğer kullanıcılara görünmeyecek.',[{text:'Vazgeç',style:'cancel'},{text:'Sil',style:'destructive',onPress:()=>void run('/community/entries/'+entry.id+'/delete',{})}])}
function EntryCard({e,open,profile,run,busy,post=true}:{e:Entry;open?:()=>void;profile:()=>void;run:(p:string,b:object)=>Promise<boolean>;busy:boolean;post?:boolean}){
 return <View style={[s.card,!post&&e.own&&s.own]}><Identity e={e} onOpen={profile}/><Text selectable style={s.body}>{e.body}</Text>{post&&<View style={s.actions}><Mini label={'♡ '+(e.likes??0)} active={e.liked} disabled={busy} onPress={()=>void run('/community/posts/'+e.id+'/like',{enabled:!e.liked})}/><Mini label={'↻ '+(e.reposts??0)} active={e.reposted} disabled={busy} onPress={()=>void run('/community/posts/'+e.id+'/repost',{enabled:!e.reposted})}/><Mini label={'Yorum '+(e.replies??0)} onPress={()=>open?.()}/>{!e.own&&<Mini label={e.following?'Takipte':'+ Takip'} active={e.following} disabled={busy} onPress={()=>void run('/community/profiles/'+e.author_id+'/follow',{enabled:!e.following})}/>}</View>}<View style={s.actions}><Mini disabled={busy} label={e.own?'Sil':'Bildir'} onPress={()=>e.own?remove(e,run):report(e,run)}/></View></View>
}
function Feed(props:Props&{onProfile:(id:string)=>void;onPost:(e:Entry)=>void;author?:string}){
 const [mode,setMode]=useState('latest'),[search,setSearch]=useState(''),[query,setQuery]=useState(''),[older,setOlder]=useState<Entry[]>([]),[cursor,setCursor]=useState<string|null>(null),[paging,setPaging]=useState(false);
 const path='/community/feed?mode='+mode+(query?'&q='+encodeURIComponent(query):'')+(props.author?'&author='+props.author:'');
 const resource=useResource<{posts:Entry[];next:string|null}>(path,props);
 const trends=useResource<{trends:{tag:string;posts:number}[]}>('/community/trends',props,30000);
 const action=useAction(props,async()=>{setOlder([]);setCursor(null);await resource.load()});
 useEffect(()=>{setOlder([]);setCursor(null)},[path,props.revision]);
 const loadMore=async()=>{if(paging)return;const c=cursor??resource.data?.next;if(!c)return;setPaging(true);try{const d=await props.request<{posts:Entry[];next:string|null}>(path+'&before='+c,props.token);setOlder(x=>unique([...x,...d.posts]));setCursor(d.next??'end')}finally{setPaging(false)}};
 return <>{!props.author&&<><Composer label="YENİ PAYLAŞIM" max={280} placeholder="Spor dünyasında neler oluyor?" busy={action.busy} onSend={body=>action.run('/community/posts',{body})}/><Tabs items={[{key:'latest',label:'Son gönderiler'},{key:'following',label:'Takip edilenler'},{key:'popular',label:'Popüler'}]} value={mode} set={setMode}/><View style={s.between}><TextInput accessibilityLabel="Gönderi ara" value={search} onChangeText={setSearch} placeholder="Kullanıcı, şirket, #etiket" placeholderTextColor={muted} style={[s.input,{flex:1}]} onSubmitEditing={()=>setQuery(search.trim())}/><Button quiet label="Ara" onPress={()=>setQuery(search.trim())}/></View>{query&&<Mini label={'Arama: '+query+' ×'} onPress={()=>{setQuery('');setSearch('')}}/>}{!!trends.data?.trends.length&&<View style={s.card}><Text style={s.kicker}>GÜNDEM / SON 7 GÜN</Text><View style={s.actions}>{trends.data.trends.map(t=><Mini key={t.tag} label={'#'+t.tag+' · '+t.posts} onPress={()=>{setSearch('#'+t.tag);setQuery('#'+t.tag);setMode('latest')}}/>)}</View></View>}</>}
 <ErrorText error={resource.error||action.error}/>{!resource.data&&!resource.error&&<ActivityIndicator color={gold}/>}
 {resource.data?.posts.length===0&&<View style={s.card}><Text style={s.note}>Henüz gönderi yok. İlk paylaşımı sen yap veya başka şirketleri takip et.</Text></View>}
 {unique([...(resource.data?.posts??[]),...older]).map(e=><EntryCard key={e.id} e={e} profile={()=>props.onProfile(e.author_id)} open={()=>props.onPost(e)} run={action.run} busy={action.busy}/>)}
 {(cursor!=='end'&&(cursor||resource.data?.next))&&<Button quiet label={paging?'Yükleniyor…':'Daha eski gönderiler'} disabled={paging} onPress={()=>void loadMore().catch(()=>{})}/>}</>
}
function Thread(props:Props&{post:Entry;onBack:()=>void;onProfile:(id:string)=>void}){
 const path='/community/posts/'+props.post.id+'/replies';const resource=useResource<{replies:Entry[];next:string|null}>(path,props);
 const action=useAction(props,resource.load);
 if(resource.error)return <><Button quiet label="Akışa dön" onPress={props.onBack}/><ErrorText error={resource.error}/></>;
 if(!resource.data)return <ActivityIndicator color={gold}/>;
 return <><Button quiet label="Akışa dön" onPress={props.onBack}/><View style={s.card}><Identity e={props.post} onOpen={()=>props.onProfile(props.post.author_id)}/><Text selectable style={s.body}>{props.post.body}</Text></View><Composer label="YANIT YAZ" max={500} placeholder="Görüşünü paylaş" busy={action.busy} onSend={body=>action.run(path,{body})}/><ErrorText error={resource.error||action.error}/><Text style={s.kicker}>SON YORUMLAR</Text>{resource.data?.replies.map(e=><EntryCard key={e.id} e={e} post={false} profile={()=>props.onProfile(e.author_id)} run={action.run} busy={action.busy}/>)}{resource.data?.replies.length===0&&<Text style={s.note}>Henüz yorum yok.</Text>}</>
}
function RoomChat(props:Props&{room:Room;onBack:()=>void;onProfile:(id:string)=>void}){
 const path='/community/rooms/'+props.room.code+'/messages';const resource=useResource<{messages:Entry[];next:string|null}>(path,props,10000);
 const action=useAction(props,resource.load);
 const [older,setOlder]=useState<Entry[]>([]),[cursor,setCursor]=useState<string|null>(null),[paging,setPaging]=useState(false);
 useEffect(()=>{setOlder([]);setCursor(null)},[path,props.revision]);
 const more=async()=>{if(paging)return;const c=cursor??resource.data?.next;if(!c)return;setPaging(true);try{const d=await props.request<{messages:Entry[];next:string|null}>(path+'?before='+c,props.token);setOlder(x=>unique([...d.messages,...x]));setCursor(d.next??'end')}finally{setPaging(false)}};
 const art=PORTFOLIO.find(p=>p.key===props.room.code)?.source??ART.office;
 return <><Button quiet label="Odalara dön" onPress={props.onBack}/><ArtHero source={art} kicker="CANLI SOHBET" title={props.room.name} subtitle={props.room.description}/><Text style={s.note}>Herkese açık oda · Mesajlar topluluk kurallarına tabidir.</Text><ErrorText error={resource.error||action.error}/>
 {(cursor!=='end'&&(cursor||resource.data?.next))&&<Button quiet label="Eski mesajları yükle" disabled={paging} onPress={()=>void more().catch(()=>{})}/>}
 {!resource.data&&!resource.error&&<ActivityIndicator color={gold}/>}
 {resource.data?.messages.length===0&&<Text style={s.note}>Henüz mesaj yok. Sohbeti başlat.</Text>}
 {unique([...older,...(resource.data?.messages??[])]).map(e=><EntryCard key={e.id} e={e} post={false} profile={()=>props.onProfile(e.author_id)} run={action.run} busy={action.busy}/>)}
 <Composer label="ODA MESAJI" max={500} placeholder="Mesajını yaz…" busy={action.busy} onSend={body=>action.run(path,{body})}/></>
}
function Rooms(props:Props&{onRoom:(r:Room)=>void}){
 const {data,error}=useResource<{rooms:Room[]}>('/community/rooms',props,60000);
 return <><ErrorText error={error}/>{!data&&!error&&<ActivityIndicator color={gold}/>}<Text style={s.kicker}>SOHBET ODALARI</Text>{data?.rooms.map(r=><Pressable key={r.code} accessibilityRole="button" onPress={()=>props.onRoom(r)} style={s.card}><View style={s.between}><View style={{flex:1,gap:4}}><Text style={s.name}>{r.name}</Text><Text style={s.note}>{r.description}</Text></View><Text style={s.gold}>Katıl ›</Text></View></Pressable>)}</>
}
function PublicProfile(props:Props&{id:string;onBack:()=>void;onPost:(e:Entry)=>void;onProfile:(id:string)=>void}){
 const path='/community/profiles/'+props.id;const resource=useResource<Profile>(path,props);const d=resource.data;
 const action=useAction(props,resource.load);
 return <><Button quiet label="Geri dön" onPress={props.onBack}/><ErrorText error={resource.error||action.error}/>{d&&<><View style={s.card}><View style={s.identity}><Avatar e={d}/><View style={{flex:1}}><Text style={s.name}>{d.company_name}</Text><Text style={s.note}>@{d.username} · {d.country} · LVL {d.level}</Text></View></View><View style={s.between}><Text style={s.gold}>{d.followers} takipçi</Text><Text style={s.gold}>{d.following_count} takip</Text></View>{!d.own&&<><Button label={d.following?'Takipten çık':'Takip et'} disabled={action.busy} onPress={()=>void action.run(path+'/follow',{enabled:!d.following})}/><Button quiet label="Engelle" disabled={action.busy} onPress={()=>Alert.alert('Kullanıcıyı engelle','İçerik ve mesaj erişimi karşılıklı kapanır.',[{text:'Vazgeç',style:'cancel'},{text:'Engelle',style:'destructive',onPress:()=>void action.run('/social/'+d.user_id+'/block',{}).then(ok=>{if(ok)props.onBack()})}])}/></>}</View><Text style={s.kicker}>ŞİRKET GÖNDERİLERİ</Text><Feed {...props} author={d.user_id}/></>}</>
}
export function CommunityScreen(props:Props){
 const [tab,setTab]=useState('feed'),[room,setRoom]=useState<Room|null>(null),[post,setPost]=useState<Entry|null>(null),[profile,setProfile]=useState<string|null>(null);
 const select=(v:string)=>{setTab(v);setRoom(null);setPost(null);setProfile(null)};
 const openPost=(e:Entry)=>{setProfile(null);setPost(e);setRoom(null);setTab('feed')};
 return <><ArtHero source={ART.office} kicker="DYNASTY CONNECT" title="Spor dünyasının sesi" subtitle="Şirketler · Taraftar sohbeti · Küresel gündem"/><View style={s.between}><View style={s.online}><View style={[s.dot,{backgroundColor:props.online===null?muted:green}]}/><Text style={s.note}>{props.online===null?'Canlı bağlantı bekleniyor':props.online+' çevrimiçi bağlantı'}</Text></View><Mini label="Arkadaşlar / DM" onPress={props.onFriends}/></View><Tabs items={[{key:'feed',label:'Akış'},{key:'rooms',label:'Sohbet odaları'}]} value={tab} set={select}/>
 {profile?<PublicProfile key={profile} {...props} id={profile} onBack={()=>setProfile(null)} onPost={openPost} onProfile={setProfile}/>:post?<Thread key={post.id} {...props} post={post} onBack={()=>setPost(null)} onProfile={setProfile}/>:tab==='rooms'?(room?<RoomChat key={room.code} {...props} room={room} onBack={()=>setRoom(null)} onProfile={setProfile}/>:<Rooms {...props} onRoom={setRoom}/>):<Feed {...props} onProfile={setProfile} onPost={openPost}/>}
 </>;
}
const s=StyleSheet.create({card:{backgroundColor:'#101a29',borderWidth:1,borderColor:'#28364a',borderRadius:12,padding:13,gap:10},own:{borderColor:'#8a6b3c',backgroundColor:'#182333'},identity:{flexDirection:'row',alignItems:'center',gap:9},avatar:{width:42,height:42,backgroundColor:'#202b3c',borderColor:'#907341',borderWidth:1,borderRadius:11,alignItems:'center',justifyContent:'center'},avatarMark:{color:gold,fontSize:22,fontWeight:'800'},name:{color:white,fontSize:15,fontWeight:'800'},note:{color:muted,fontSize:11,lineHeight:16},time:{fontSize:10,color:muted,maxWidth:72,textAlign:'right'},body:{color:white,fontSize:15,lineHeight:23},kicker:{color:gold,fontSize:11,letterSpacing:1.2,fontWeight:'800'},actions:{flexDirection:'row',flexWrap:'wrap',gap:6},mini:{borderColor:'#35445b',borderWidth:1,borderRadius:7,paddingVertical:7,paddingHorizontal:9},miniActive:{borderColor:gold,backgroundColor:'#342a1b'},button:{backgroundColor:gold,borderRadius:8,paddingVertical:10,paddingHorizontal:14,alignItems:'center'},quiet:{backgroundColor:'#172335',borderWidth:1,borderColor:'#6c5637'},buttonText:{color:'#0a101a',fontSize:13,fontWeight:'800'},composer:{minHeight:90,textAlignVertical:'top',color:white,backgroundColor:'#0a121e',borderWidth:1,borderColor:'#28364a',padding:12,borderRadius:8,fontSize:15},input:{color:white,backgroundColor:'#0a121e',borderWidth:1,borderColor:'#28364a',padding:12,borderRadius:8,fontSize:14},between:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:8},tabs:{flexDirection:'row',flexWrap:'wrap',gap:5,backgroundColor:'#101a29',padding:4,borderRadius:9},tab:{flex:1,minWidth:76,alignItems:'center',paddingVertical:11,borderRadius:6},tabActive:{backgroundColor:'#28313d',borderBottomWidth:2,borderColor:gold},tabText:{fontSize:12,fontWeight:'700',color:muted,textAlign:'center'},gold:{color:gold,fontWeight:'800',fontSize:13},error:{color:'#ff8b8b',fontSize:13},online:{flexDirection:'row',alignItems:'center',gap:5,flex:1},dot:{width:7,height:7,borderRadius:4}});
