import React,{useEffect,useRef,useState} from 'react';
import {View,Text,TextInput,Pressable,ScrollView,StyleSheet,useWindowDimensions,Alert} from 'react-native';
import {BUBBLES,TITLE_TIER,frameStyle,nameColor,type Loadout} from './cosmetics';

export type ChatMessage={id:string;body:string;own:boolean;created_at:string;username?:string;company_name?:string;level?:number;author_id?:string;cosmetics?:Loadout|null};
const GROUP_MS=5*60000;
const dayKey=(d:Date)=>d.getFullYear()+'-'+d.getMonth()+'-'+d.getDate();
/** "Bugün", "Dün" or a date, for the separators between days. */
export function dayLabel(iso:string,now=new Date()){
 const d=new Date(iso),y=new Date(now);y.setDate(now.getDate()-1);
 if(dayKey(d)===dayKey(now))return 'Bugün';
 if(dayKey(d)===dayKey(y))return 'Dün';
 return d.toLocaleDateString('tr-TR',{day:'numeric',month:'long',...(d.getFullYear()!==now.getFullYear()?{year:'numeric'}:{})});
}
/** A message starts a new group when the author changes, the day changes or five minutes pass. */
export function layout(messages:ChatMessage[]){
 return messages.map((m,i)=>{
  const prev=messages[i-1],next=messages[i+1],t=Date.parse(m.created_at);
  const sameAs=(o?:ChatMessage)=>!!o&&o.own===m.own&&(o.author_id??o.username)===(m.author_id??m.username)&&dayKey(new Date(o.created_at))===dayKey(new Date(m.created_at))&&Math.abs(Date.parse(o.created_at)-t)<GROUP_MS;
  return {m,day:!prev||dayKey(new Date(prev.created_at))!==dayKey(new Date(m.created_at)),first:!sameAs(prev),last:!sameAs(next)};
 });
}
const initials=(m:ChatMessage)=>(m.username??m.company_name??'K').replace(/[^\p{L}\p{N}]/gu,'').slice(0,2).toUpperCase()||'K';
const hue=(s:string)=>{let h=0;for(const ch of s)h=(h*31+ch.charCodeAt(0))%360;return h};

export function ChatTimeline({messages,onProfile,onReport,onDelete,onOlder,hasOlder=false,loadingOlder=false,empty='Henüz mesaj yok. İlk mesajı sen yaz.',height:fixed}:{height?:number;messages:ChatMessage[];onProfile?:(m:ChatMessage)=>void;onReport?:(m:ChatMessage)=>void;onDelete?:(m:ChatMessage)=>void;onOlder?:()=>void;hasOlder?:boolean;loadingOlder?:boolean;empty?:string}){
 const {height}=useWindowDimensions(),scroll=useRef<ScrollView>(null),nearBottom=useRef(true),lastId=useRef<string|undefined>(undefined),[unseen,setUnseen]=useState(0);
 const newest=messages.at(-1)?.id;
 // Count messages that arrive while the reader is scrolled up; jump down when he was at the bottom.
 useEffect(()=>{if(!newest||newest===lastId.current)return;const first=lastId.current===undefined;lastId.current=newest;if(!first&&!nearBottom.current&&!messages.at(-1)?.own)setUnseen(n=>n+1)},[newest]);
 const toBottom=()=>{scroll.current?.scrollToEnd({animated:true});setUnseen(0)};
 const menu=(m:ChatMessage)=>{
  if(m.own){if(onDelete)onDelete(m);return}
  Alert.alert(m.username?'@'+m.username:'Mesaj','',[...(onProfile?[{text:'Profili aç',onPress:()=>onProfile(m)}]:[]),...(onReport?[{text:'Bildir',onPress:()=>onReport(m)}]:[]),{text:'Vazgeç',style:'cancel' as const}]);
 };
 return <View style={c.panel}>
  <ScrollView ref={scroll} nestedScrollEnabled keyboardShouldPersistTaps="handled" style={{height:fixed??Math.max(300,Math.min(640,height*.6))}} contentContainerStyle={{padding:12,gap:2}}
   onScroll={e=>{const n=e.nativeEvent;nearBottom.current=n.contentSize.height-n.layoutMeasurement.height-n.contentOffset.y<80;if(nearBottom.current&&unseen)setUnseen(0)}} scrollEventThrottle={100}
   onContentSizeChange={()=>{if(nearBottom.current)scroll.current?.scrollToEnd({animated:false})}}>
   {hasOlder&&onOlder&&<Pressable accessibilityRole="button" disabled={loadingOlder} onPress={onOlder} style={c.older}><Text style={c.olderText}>{loadingOlder?'Yükleniyor…':'Daha eski mesajlar'}</Text></Pressable>}
   {messages.length===0&&<Text style={[c.meta,{textAlign:'center',paddingVertical:30,fontSize:13}]}>{empty}</Text>}
   {layout(messages).map(({m,day,first,last})=><View key={m.id}>
    {day&&<View style={c.day}><View style={c.rule}/><Text style={c.dayText}>{dayLabel(m.created_at)}</Text><View style={c.rule}/></View>}
    <View style={[c.line,m.own&&{justifyContent:'flex-end'},{marginTop:first?8:2}]}>
     {!m.own&&(last?<Pressable accessibilityRole="button" accessibilityLabel={(m.username??'Kullanıcı')+' profilini aç'} onPress={()=>onProfile?.(m)} style={[c.avatar,{backgroundColor:`hsl(${hue(m.username??m.company_name??'k')},38%,30%)`},frameStyle(m.cosmetics?.frame)]}><Text style={c.avatarText}>{initials(m)}</Text></Pressable>:<View style={{width:34}}/>)}
     <Pressable onLongPress={()=>menu(m)} delayLongPress={350} style={[c.bubble,m.own&&c.own,m.cosmetics?.bubble&&BUBBLES[m.cosmetics.bubble]?{backgroundColor:BUBBLES[m.cosmetics.bubble].bg}:null,!m.own&&!last&&{borderBottomLeftRadius:14},m.own&&!last&&{borderBottomRightRadius:14}]}>
      {!m.own&&first&&<Pressable onPress={()=>onProfile?.(m)} style={c.nameRow}><Text style={[c.name,{color:nameColor(m.cosmetics?.name_color)}]} numberOfLines={1}>{m.username?'@'+m.username:'Kullanıcı'}</Text>{!!m.cosmetics?.title_label&&<Text style={[c.title,{color:TITLE_TIER[m.cosmetics.title_tier??'bronze'],borderColor:TITLE_TIER[m.cosmetics.title_tier??'bronze']}]} numberOfLines={1}>{m.cosmetics.title_label}</Text>}{!!m.company_name&&<Text style={c.company} numberOfLines={1}>{m.company_name}{m.level?' · LVL '+m.level:''}</Text>}</Pressable>}
      <Text selectable style={[c.body,m.cosmetics?.bubble&&BUBBLES[m.cosmetics.bubble]?{color:BUBBLES[m.cosmetics.bubble].text}:null]}>{m.body}</Text>
      <View style={c.footer}><Text style={c.meta}>{new Date(m.created_at).toLocaleTimeString('tr-TR',{hour:'2-digit',minute:'2-digit'})}</Text>
       {(m.own?onDelete:onReport)&&<Pressable accessibilityRole="button" accessibilityLabel={m.own?'Mesajı sil':'Mesaj seçenekleri'} hitSlop={12} onPress={()=>menu(m)}><Text style={c.more}>⋯</Text></Pressable>}</View>
     </Pressable>
    </View>
   </View>)}
  </ScrollView>
  {unseen>0&&<Pressable accessibilityRole="button" onPress={toBottom} style={c.pill}><Text style={c.pillText}>↓ {unseen} yeni mesaj</Text></Pressable>}
 </View>;
}
export function ChatInput({busy,onSend,placeholder='Mesaj yaz…',max=500}:{busy:boolean;onSend:(body:string)=>Promise<boolean>;placeholder?:string;max?:number}){
 const [body,setBody]=useState(''),left=max-body.length;
 const send=()=>{const sent=body.trim();if(!sent||busy)return;void onSend(sent).then(ok=>{if(ok)setBody(v=>v.trim()===sent?'':v)})};
 return <View style={{gap:4}}><View style={c.composer}><TextInput accessibilityLabel="Mesaj yaz" multiline maxLength={max} value={body} onChangeText={setBody} placeholder={placeholder} placeholderTextColor="#91a5bb" style={c.input} blurOnSubmit={false} onSubmitEditing={send}/>
  <Pressable accessibilityRole="button" accessibilityLabel="Mesaj gönder" disabled={busy||!body.trim()} onPress={send} style={[c.send,(busy||!body.trim())&&{opacity:.45}]}><Text style={{fontSize:20,color:'#101b27',fontWeight:'900'}}>{busy?'…':'➤'}</Text></Pressable></View>
  {left<=80&&<Text style={[c.meta,{textAlign:'right',color:left<=20?'#ff9994':'#acbdd0'}]}>{left} karakter kaldı</Text>}</View>;
}
const c=StyleSheet.create({
 panel:{backgroundColor:'#0a1522',borderRadius:14,borderColor:'#27384a',borderWidth:1,overflow:'hidden'},
 older:{alignSelf:'center',paddingVertical:8,paddingHorizontal:14,borderRadius:16,borderWidth:1,borderColor:'#1f3a66',marginBottom:6,minHeight:36,justifyContent:'center'},
 olderText:{color:'#c7d3e0',fontSize:12,fontWeight:'700'},
 day:{flexDirection:'row',alignItems:'center',gap:8,marginTop:12,marginBottom:4},
 rule:{flex:1,height:1,backgroundColor:'#22344a'},
 dayText:{color:'#9fb2c7',fontSize:11,fontWeight:'800'},
 line:{flexDirection:'row',alignItems:'flex-end',gap:7},
 avatar:{width:34,height:34,borderRadius:17,alignItems:'center',justifyContent:'center'},
 avatarText:{color:'#f6e3b5',fontWeight:'900',fontSize:12},
 bubble:{maxWidth:'80%',backgroundColor:'#1a3044',borderRadius:14,borderBottomLeftRadius:4,paddingHorizontal:11,paddingVertical:7,gap:3},
 own:{backgroundColor:'#22524a',borderBottomLeftRadius:14,borderBottomRightRadius:4},
 nameRow:{flexDirection:'row',alignItems:'baseline',gap:6,flexWrap:'wrap'},
 name:{color:'#efd396',fontWeight:'800',fontSize:12},
 company:{color:'#9fb2c7',fontSize:10,flexShrink:1},
 title:{fontSize:9,fontWeight:'900',borderWidth:1,borderRadius:8,paddingHorizontal:5,paddingVertical:1,overflow:'hidden'},
 body:{color:'#f4f7fb',fontSize:15,lineHeight:21},
 meta:{color:'#a9bacd',fontSize:10},
 more:{color:'#c7d3e0',fontSize:14,fontWeight:'900',lineHeight:14},
 footer:{flexDirection:'row',gap:10,justifyContent:'flex-end',alignItems:'center'},
 pill:{position:'absolute',bottom:12,alignSelf:'center',backgroundColor:'#eac987',borderRadius:16,paddingHorizontal:14,paddingVertical:8},
 pillText:{color:'#101b27',fontWeight:'900',fontSize:12},
 composer:{flexDirection:'row',gap:8,alignItems:'flex-end',padding:6,borderRadius:16,backgroundColor:'#16283a',borderWidth:1,borderColor:'#344c62'},
 input:{flex:1,minHeight:44,maxHeight:120,paddingHorizontal:10,paddingVertical:10,color:'#fff',fontSize:15},
 send:{width:44,height:44,borderRadius:22,backgroundColor:'#eac987',alignItems:'center',justifyContent:'center'},
});
