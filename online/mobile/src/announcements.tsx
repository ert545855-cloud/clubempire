// Announcements from the operations team, shown at the top of the home screen.
import React,{useCallback,useEffect,useState} from 'react';
import {Pressable,StyleSheet,Text,View} from 'react-native';
import {Icon,T} from './ui-kit';

type Request=<R>(path:string,token:string,body?:object)=>Promise<R>;
type Announcement={id:string;title:string;body:string;kind:'info'|'event'|'update'|'maintenance';pinned:boolean;ends_at:string};
const KIND={info:{label:'Duyuru',color:T.blue},event:{label:'Etkinlik',color:T.gold},update:{label:'Güncelleme',color:T.green},maintenance:{label:'Bakım',color:T.red}};

export function AnnouncementsBanner({token,request}:{token:string;request:Request}){
 const [list,setList]=useState<Announcement[]>([]);
 const load=useCallback(async()=>{try{setList((await request<{announcements:Announcement[]}>('/announcements',token)).announcements)}catch{}},[token,request]);
 useEffect(()=>{void load();const t=setInterval(()=>void load(),5*60000);return()=>clearInterval(t)},[load]);
 if(!list.length)return null;
 const a=list[0],k=KIND[a.kind]??KIND.info;
 const close=async()=>{setList(l=>l.slice(1));try{await request('/announcements/'+a.id+'/read',token,{})}catch{}};
 return <View accessibilityRole="summary" style={[s.box,{borderColor:k.color}]}>
  <View style={s.head}><Icon name="bell" size={16} color={k.color}/><Text style={[s.kind,{color:k.color}]}>{k.label}</Text>
   {list.length>1&&<Text style={s.more}>+{list.length-1}</Text>}
   {!a.pinned&&<Pressable accessibilityRole="button" accessibilityLabel="Duyuruyu kapat" onPress={()=>void close()} hitSlop={10} style={{marginLeft:'auto'}}><Text style={s.close}>Kapat</Text></Pressable>}
  </View>
  <Text style={s.title}>{a.title}</Text>
  <Text style={s.body}>{a.body}</Text>
 </View>;
}

const s=StyleSheet.create({
 box:{borderWidth:1,borderRadius:14,padding:14,gap:6,backgroundColor:T.panel},
 head:{flexDirection:'row',alignItems:'center',gap:6},
 kind:{fontSize:12,fontWeight:'900'},
 more:{color:T.muted,fontSize:12,fontWeight:'800'},
 close:{color:T.muted,fontSize:13,fontWeight:'800'},
 title:{color:T.text,fontSize:16,fontWeight:'900'},
 body:{color:T.text,fontSize:13.5,lineHeight:20},
});
