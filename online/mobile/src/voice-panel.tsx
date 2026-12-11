import React,{useEffect,useState,useRef} from 'react';
import {ActivityIndicator,Alert,Pressable,Text,View,StyleSheet,AppState} from 'react-native';
import {AudioSession,registerGlobals} from '@livekit/react-native';
import {Room,RoomEvent,Track} from 'livekit-client';
let globals=false;
type Props={url:string;accessToken:string;roomCode:string;token:string;request:<T>(path:string,token?:string,body?:object)=>Promise<T>;onExit:()=>void};
type Person={id:string;name:string;muted:boolean};
export default function VoicePanel(p:Props){
 const roomRef=useRef<Room|null>(null),muted=useRef(new Set<string>());
 const [ready,setReady]=useState(false),[mic,setMic]=useState(false),[people,setPeople]=useState<Person[]>([]),[error,setError]=useState('');
 useEffect(()=>{let stopped=false;let room:Room|null=null;const update=()=>{if(!stopped&&room)setPeople([...room.remoteParticipants.values()].map(x=>({id:x.identity,name:x.name||x.identity,muted:muted.current.has(x.identity)})))};
 void (async()=>{try{if(!globals){registerGlobals();globals=true}await AudioSession.startAudioSession();if(stopped){await AudioSession.stopAudioSession();return}room=new Room();roomRef.current=room;room.on(RoomEvent.ParticipantConnected,update).on(RoomEvent.ParticipantDisconnected,update).on(RoomEvent.TrackPublished,(pub,participant)=>{if(muted.current.has(participant.identity))pub.setSubscribed(false)}).on(RoomEvent.Disconnected,()=>{if(!stopped){setReady(false);setMic(false);setError('Ses bağlantısı kapandı')}});
 await room.connect(p.url,p.accessToken);if(stopped){await room.disconnect();return}setReady(true);update()}catch(e){if(!stopped)setError(e instanceof Error?e.message:String(e))}})();
 const sub=AppState.addEventListener('change',state=>{if(state!=='active'&&room){void room.localParticipant.setMicrophoneEnabled(false).catch(()=>{});setMic(false)}});
 return()=>{stopped=true;sub.remove();roomRef.current=null;if(room)void room.disconnect();void AudioSession.stopAudioSession()};
 },[p.url,p.accessToken]);
 const toggle=async()=>{if(!roomRef.current)return;try{await roomRef.current.localParticipant.setMicrophoneEnabled(!mic);setMic(!mic)}catch(e){setError(String(e))}};
 const mute=(id:string)=>{const x=roomRef.current?.remoteParticipants.get(id);if(!x)return;const shouldMute=!muted.current.has(id);if(shouldMute)muted.current.add(id);else muted.current.delete(id);for(const pub of x.trackPublications.values())if(pub.kind===Track.Kind.Audio)pub.setSubscribed(!shouldMute);setPeople(a=>a.map(y=>y.id===id?{...y,muted:shouldMute}:y))};
 return <View style={s.card}><Text style={s.head}>CANLI SESLİ SOHBET</Text><Text style={s.note}>{ready?'Bağlandı · '+(people.length+1)+' katılımcı':'Ses sunucusuna bağlanılıyor'}</Text>{!ready&&!error&&<ActivityIndicator/>}{!!error&&<Text style={{color:'#ff8b8b'}}>{error}</Text>}<Text style={s.note}>Mikrofon başlangıçta kapalı. Kamera ve kayıt yok.</Text><Pressable disabled={!ready} onPress={()=>void toggle()} style={s.btn}><Text style={s.bt}>{mic?'Mikrofonu kapat':'Mikrofonu aç'}</Text></Pressable>{people.map(x=><View key={x.id} style={s.card}><Text style={s.note}>@{x.name}</Text><Pressable style={s.btn} onPress={()=>mute(x.id)}><Text style={s.bt}>{x.muted?'Sesi aç':'Sustur (yalnızca bende)'}</Text></Pressable><Pressable style={s.btn} onPress={()=>Alert.alert('Sesli sohbet bildirimi','Bu katılımcıyı moderasyona bildir?',[{text:'Vazgeç',style:'cancel'},{text:'Bildir',onPress:()=>void p.request('/voice/'+p.roomCode+'/report',p.token,{userId:x.id,reason:'Sesli sohbet kötüye kullanım bildirimi'}).then(()=>Alert.alert('Bildirim alındı')).catch(e=>setError(String(e)))}])}><Text style={s.bt}>Bildir</Text></Pressable></View>)}<Pressable style={s.btn} onPress={p.onExit}><Text style={s.bt}>Ses odasından ayrıl</Text></Pressable></View>
}
const s=StyleSheet.create({card:{backgroundColor:'#101a29',borderColor:'#28364a',borderWidth:1,borderRadius:12,padding:12,gap:8},head:{color:'#d9b36a',fontSize:14,fontWeight:'800'},note:{color:'#aab7cc',fontSize:12},btn:{backgroundColor:'#d9b36a',borderRadius:8,padding:10,alignItems:'center'},bt:{color:'#080f1b',fontWeight:'800'}});
