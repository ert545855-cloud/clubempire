// Live settings from the admin panel, applied without an APK: maintenance screen, forced or optional
// update, closed markets and feature flags. The server enforces every rule; this only explains it.
import React,{createContext,useCallback,useContext,useEffect,useRef,useState} from 'react';
import {ActivityIndicator,Linking,Pressable,StyleSheet,Text,View} from 'react-native';
import app from '../app.json';
const T={bg:'#060d1a',text:'#eef2f9',muted:'#8d9cb7',gold:'#e0ad45',goldSoft:'#f5d27e'};

export const APP_VERSION:string=app.expo.version;
type Config={maintenance:{enabled:boolean;message:string};registrations:{open:boolean};transfers:{open:boolean};packs:{open:boolean};shop:{open:boolean};dailyRewards:{enabled:boolean};
 app:{minVersion:string;latestVersion:string;forceUpdate:boolean;message:string;storeUrl:string};features:Record<string,boolean>;admin:boolean;testing:boolean};
type Ctx={config:Config|null;flag:(name:string)=>boolean;refresh:()=>void};
const LiveCtx=createContext<Ctx>({config:null,flag:()=>false,refresh:()=>{}});
export const useLiveConfig=()=>useContext(LiveCtx);
export const cmpVersion=(a:string,b:string)=>{const x=a.split('.').map(Number),y=b.split('.').map(Number);for(let i=0;i<3;i++){if((x[i]??0)!==(y[i]??0))return (x[i]??0)<(y[i]??0)?-1:1}return 0};

// The request helper reports gate answers (503 maintenance, 426 update) so the screen changes at once.
let listener:(()=>void)|null=null,currentToken:string|null=null;
export function reportGate(code:unknown){if(code==='maintenance'||code==='update_required'||(typeof code==='string'&&code.endsWith('_closed')))listener?.()}
export function setConfigToken(token:string|null){if(token!==currentToken){currentToken=token;listener?.()}}

export function LiveConfigProvider({origin,children}:{origin:()=>string;children:React.ReactNode}){
 const [config,setConfig]=useState<Config|null>(null),busy=useRef(false);
 const refresh=useCallback(()=>{
  const api=origin();if(!api||busy.current)return;busy.current=true;
  fetch(api+'/api/v1/config',{headers:{'X-App-Version':APP_VERSION,...(currentToken?{Authorization:'Bearer '+currentToken}:{})}})
   .then(r=>r.ok?r.json():null).then(d=>{if(d&&d.app)setConfig(d)}).catch(()=>{}).finally(()=>{busy.current=false});
 },[origin]);
 useEffect(()=>{listener=refresh;refresh();const t=setInterval(refresh,60_000);return()=>{clearInterval(t);if(listener===refresh)listener=null}},[refresh]);
 const flag=useCallback((name:string)=>!!config?.features[name],[config]);
 const admin=!!config?.admin;
 const blocked=config&&!admin?(config.maintenance.enabled?'maintenance':config.app.forceUpdate&&cmpVersion(APP_VERSION,config.app.minVersion)<0?'update':null):null;
 return <LiveCtx.Provider value={{config,flag,refresh}}>
  {blocked==='maintenance'?<Maintenance message={config!.maintenance.message} retry={refresh}/>:blocked==='update'?<Update config={config!} force/>:children}
 </LiveCtx.Provider>;
}

function Maintenance({message,retry}:{message:string;retry:()=>void}){
 const [checking,setChecking]=useState(false);
 return <View style={s.screen}><View style={s.badge}><Text style={s.emoji}>🛠️</Text></View>
  <Text style={s.title}>Kısa bir mola</Text><Text style={s.body}>{message||'Oyun bakımda. Birazdan geri döneceğiz.'}</Text>
  <Text style={s.small}>Kulübün, kadron ve paran güvende; bakım bitince kaldığın yerden devam edersin.</Text>
  <Pressable accessibilityRole="button" onPress={()=>{setChecking(true);retry();setTimeout(()=>setChecking(false),1500)}} style={s.button}>{checking?<ActivityIndicator color="#2a1a02"/>:<Text style={s.buttonText}>Tekrar dene</Text>}</Pressable>
 </View>;
}
function Update({config,force}:{config:Config;force:boolean}){
 return <View style={s.screen}><View style={s.badge}><Text style={s.emoji}>⬆️</Text></View>
  <Text style={s.title}>{force?'Güncelleme gerekli':'Yeni sürüm hazır'}</Text><Text style={s.body}>{config.app.message}</Text>
  <Text style={s.small}>Yüklü sürüm {APP_VERSION} · Gerekli sürüm {config.app.minVersion}</Text>
  {!!config.app.storeUrl&&<Pressable accessibilityRole="button" onPress={()=>void Linking.openURL(config.app.storeUrl)} style={s.button}><Text style={s.buttonText}>Güncelle</Text></Pressable>}
 </View>;
}

/** Thin notices under the top bar: newer version, closed markets, the version under test (admins). */
export function LiveNotices(){
 const {config}=useLiveConfig();const [hide,setHide]=useState(false);
 if(!config)return null;
 const items:string[]=[];
 if(config.testing)items.push('Test sürümündeki ayarları görüyorsun (yalnız yöneticiler).');
 if(config.admin&&config.maintenance.enabled)items.push('Bakım modu açık: oyuncular oyuna giremiyor.');
 if(!config.transfers.open)items.push('Transfer piyasası şu an kapalı.');
 if(!config.packs.open)items.push('Paket satışları şu an kapalı.');
 if(!config.shop.open)items.push('Mağaza şu an kapalı.');
 const newer=cmpVersion(APP_VERSION,config.app.latestVersion)<0;
 if(!items.length&&(!newer||hide))return null;
 return <View style={s.notices}>
  {items.map(t=><Text key={t} style={s.notice}>• {t}</Text>)}
  {newer&&!hide&&<View style={s.updateRow}><Text style={[s.notice,{flex:1}]}>Yeni sürüm ({config.app.latestVersion}) hazır.</Text>
   {!!config.app.storeUrl&&<Pressable accessibilityRole="button" onPress={()=>void Linking.openURL(config.app.storeUrl)}><Text style={s.link}>Güncelle</Text></Pressable>}
   <Pressable accessibilityRole="button" accessibilityLabel="Kapat" onPress={()=>setHide(true)} hitSlop={10}><Text style={s.link}>✕</Text></Pressable></View>}
 </View>;
}

const s=StyleSheet.create({
 screen:{flex:1,backgroundColor:T.bg,alignItems:'center',justifyContent:'center',padding:28,gap:14},
 badge:{width:96,height:96,borderRadius:28,alignItems:'center',justifyContent:'center',backgroundColor:'#16120a',borderWidth:1.5,borderColor:'#9c7a32'},
 emoji:{fontSize:42},
 title:{color:T.text,fontSize:26,fontWeight:'900',textAlign:'center'},
 body:{color:'#dbe5f5',fontSize:15,lineHeight:22,textAlign:'center'},
 small:{color:T.muted,fontSize:12,lineHeight:18,textAlign:'center'},
 button:{marginTop:8,minWidth:180,minHeight:50,paddingHorizontal:20,borderRadius:14,alignItems:'center',justifyContent:'center',backgroundColor:T.gold},
 buttonText:{color:'#2a1a02',fontWeight:'900',fontSize:16},
 notices:{gap:4,paddingHorizontal:14,paddingVertical:8,backgroundColor:'#16120a',borderBottomWidth:1,borderColor:'#5c4a1c'},
 notice:{color:T.goldSoft,fontSize:12,fontWeight:'700'},
 updateRow:{flexDirection:'row',alignItems:'center',gap:12},
 link:{color:T.gold,fontWeight:'900',fontSize:12.5},
});
