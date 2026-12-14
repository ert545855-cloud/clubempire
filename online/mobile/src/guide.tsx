// First-run guide: a small bar above the bottom navigation that walks a new president through six
// steps, takes him to the right screen and highlights the button to press. Progress lives on the server.
import React,{createContext,useCallback,useContext,useEffect,useState} from 'react';
import {Pressable,StyleSheet,Text,View} from 'react-native';

type Request=<T>(path:string,token?:string,body?:object)=>Promise<T>;
type Step={key:string;title:string;body:string;page:string;tab?:string;target:string;done:boolean};
export type GuideState={steps:Step[];current:number|null;done:number;total:number;skipped:boolean;completed:boolean;rewarded:boolean;gold:number;visible:boolean};
type Ctx={state:GuideState|null;target:string|null;clubTab:{tab:string;at:number}|null;page:string;refresh:()=>Promise<void>;restart:()=>Promise<void>;skip:()=>Promise<void>;go:()=>void;openClub:(page:string,tab:string)=>void};
const GuideContext=createContext<Ctx>({state:null,target:null,clubTab:null,page:'',refresh:async()=>{},restart:async()=>{},skip:async()=>{},go:()=>{},openClub:()=>{}});
export const useGuide=()=>useContext(GuideContext);
const GOLD='#f0d38c';
const currentStep=(state:GuideState|null)=>state?.visible&&state.current!==null?state.steps[state.current]:null;

export function GuideProvider({token,request,page,navigate,children}:{token:string|null;request:Request;page:string;navigate:(page:string)=>void;children:React.ReactNode}){
 const [state,setState]=useState<GuideState|null>(null),[clubTab,setClubTab]=useState<{tab:string;at:number}|null>(null);
 const refresh=useCallback(async()=>{if(!token)return;try{setState(await request<GuideState>('/onboarding',token))}catch{}},[request,token]);
 useEffect(()=>{void refresh()},[refresh,page]);
 useEffect(()=>{if(!state?.visible)return;const t=setInterval(()=>void refresh(),8000);return()=>clearInterval(t)},[state?.visible,refresh]);
 const step=currentStep(state);
 const go=()=>{if(!step)return;navigate(step.page);if(step.tab)setClubTab({tab:step.tab,at:Date.now()})};
 const skip=async()=>{if(token)setState(await request<GuideState>('/onboarding/skip',token,{}))};
 const restart=useCallback(async()=>{if(token)setState(await request<GuideState>('/onboarding/restart',token,{}))},[request,token]);
 // Highlight only on the step's own screen, so other screens are not cluttered.
 const target=step&&page===step.page?step.target:null;
 const openClub=useCallback((to:string,tab:string)=>{navigate(to);setClubTab({tab,at:Date.now()})},[navigate]);
 return <GuideContext.Provider value={{state,target,clubTab,page,refresh,restart,skip,go,openClub}}>{children}</GuideContext.Provider>;
}

/** The guide bar; place it right above the bottom navigation. */
export function GuideBar(){
 const {state,page,go,skip}=useGuide(),[min,setMin]=useState(false),[thanks,setThanks]=useState(false),[error,setError]=useState('');
 useEffect(()=>{if(state?.rewarded)setThanks(true)},[state?.rewarded]);
 const step=currentStep(state);
 if(thanks)return <View style={s.bar}><Text style={s.title}>🎉 Rehber tamamlandı!</Text><Text style={s.body}>Kulübünü kurdun, ilk 11'ini dizdin, paket açtın, maç oynadın ve antrenman yaptın. Ödülün: {state?.gold??50} altın.</Text><Pressable accessibilityRole="button" onPress={()=>setThanks(false)} style={s.primary}><Text style={s.primaryText}>Harika</Text></Pressable></View>;
 if(!step||!state)return null;
 return <View style={s.bar} accessibilityLiveRegion="polite">
  <Pressable accessibilityRole="button" accessibilityLabel={min?'Rehberi aç':'Rehberi küçült'} onPress={()=>setMin(!min)} style={s.head}>
   <Text style={s.kicker}>REHBER {state.done+1}/{state.total}</Text><Text style={s.title} numberOfLines={1}>{step.title}</Text><Text style={s.gold}>{min?'▲':'▼'}</Text></Pressable>
  <View style={s.dots}>{state.steps.map((x,i)=><View key={x.key} style={[s.dot,x.done&&{backgroundColor:'#5fd39a'},i===state.current&&{backgroundColor:GOLD}]}/>)}</View>
  {!min&&<><Text style={s.body}>{step.body}</Text>
   <View style={s.row}><Pressable accessibilityRole="button" onPress={()=>{go();setMin(true)}} style={s.primary}><Text style={s.primaryText}>{page===step.page?'Göster':'Oraya git'}</Text></Pressable>
    <Pressable accessibilityRole="button" onPress={()=>void skip().catch(e=>setError(e instanceof Error?e.message:'Kaydedilemedi'))} style={s.secondary}><Text style={s.gold}>Rehberi geç</Text></Pressable></View>
   <Text style={s.small}>Altı adımı bitirince {state.gold} altın kazanırsın. Rehberi Ayarlar'dan yeniden açabilirsin.</Text>
   {!!error&&<Text style={s.err}>{error}</Text>}</>}
 </View>;
}

/** Wrap the button a guide step points at; it gets a gold outline and a short hint while that step is active. */
export function GuideSpot({id,hint='Buraya dokun',children}:{id:string;hint?:string;children:React.ReactNode}){
 const {target}=useGuide();
 if(target!==id)return <>{children}</>;
 return <View style={s.spot}><Text style={s.hint}>👇 {hint}</Text>{children}</View>;
}

const s=StyleSheet.create({
 bar:{marginHorizontal:10,marginBottom:6,padding:12,gap:7,borderRadius:14,borderWidth:1,borderColor:GOLD,backgroundColor:'#101b2bf5'},
 head:{flexDirection:'row',alignItems:'center',gap:8,minHeight:28},
 kicker:{color:GOLD,fontWeight:'900',fontSize:10,letterSpacing:.6},
 title:{flex:1,color:'#fff',fontWeight:'900',fontSize:14},
 gold:{color:GOLD,fontWeight:'800',fontSize:12},
 dots:{flexDirection:'row',gap:4},
 dot:{flex:1,height:4,borderRadius:2,backgroundColor:'#2b4668'},
 body:{color:'#d9e3ef',fontSize:13,lineHeight:19},
 small:{color:'#8fa3ba',fontSize:11,lineHeight:15},
 err:{color:'#ff9994',fontSize:12,fontWeight:'700'},
 row:{flexDirection:'row',gap:8},
 primary:{flex:1,minHeight:44,borderRadius:10,backgroundColor:'#d9b46a',justifyContent:'center',alignItems:'center'},
 primaryText:{color:'#10151c',fontWeight:'900',fontSize:13},
 secondary:{minHeight:44,paddingHorizontal:14,borderRadius:10,borderWidth:1,borderColor:'#6e5c3d',justifyContent:'center',alignItems:'center'},
 spot:{borderWidth:2,borderColor:GOLD,borderRadius:12,padding:4,gap:4,backgroundColor:'#f0d38c14'},
 hint:{color:GOLD,fontWeight:'900',fontSize:11,paddingHorizontal:4},
});

/** Settings: bring the guide back after skipping it. */
export function GuideRestart(){
 const {state,restart}=useGuide(),[msg,setMsg]=useState('');
 if(!state||state.completed)return null;
 return <View style={[s.bar,{marginHorizontal:0}]}><Text style={s.title}>İlk adımlar rehberi</Text><Text style={s.small}>{state.done}/{state.total} adım tamamlandı{state.skipped?' · rehber kapalı':''}.</Text>
  {state.skipped&&<Pressable accessibilityRole="button" onPress={()=>void restart().then(()=>setMsg('Rehber yeniden açıldı.')).catch(()=>setMsg('Açılamadı'))} style={s.primary}><Text style={s.primaryText}>Rehberi yeniden başlat</Text></Pressable>}
  {!!msg&&<Text style={s.small}>{msg}</Text>}</View>;
}
