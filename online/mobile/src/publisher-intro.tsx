import React,{useEffect,useRef} from 'react';
import Svg,{Defs,LinearGradient,Rect,Stop} from 'react-native-svg';
import {AccessibilityInfo,ActivityIndicator,Animated,Easing,Image,ImageBackground,Pressable,ScrollView,StyleSheet,Text,View} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {BrandMark} from './visuals';
const ODD=require('../assets/publishers/odd-sparrow.png'),SWIPE=require('../assets/publishers/swipeverse.png'),STADIUM=require('../assets/premium/stadium.webp');
const gold='#efd195',ink='#050912';
export function PublisherIntro({onFinish}:{onFinish:()=>void}){
 const p=useRef(new Animated.Value(0)).current,finished=useRef(false),cb=useRef(onFinish);cb.current=onFinish;
 const finish=()=>{if(finished.current)return;finished.current=true;p.stopAnimation();cb.current()};
 useEffect(()=>{let active=true;let motion:Animated.CompositeAnimation|undefined;let timer:ReturnType<typeof setTimeout>|undefined;
 const start=(reduce:boolean)=>{if(!active||finished.current)return;if(reduce){p.setValue(1);timer=setTimeout(finish,1100);return}motion=Animated.timing(p,{toValue:1,duration:3800,easing:Easing.linear,useNativeDriver:true,isInteraction:false});motion.start(({finished:ok})=>{if(ok)finish()})};
 AccessibilityInfo.isReduceMotionEnabled().then(start).catch(()=>start(false));const failsafe=setTimeout(finish,4800);
 return()=>{active=false;clearTimeout(failsafe);if(timer)clearTimeout(timer);motion?.stop()};},[p]);
 const i=(inputRange:number[],outputRange:number[])=>p.interpolate({inputRange,outputRange,extrapolate:'clamp'});
 return <SafeAreaView style={s.intro}>
 <Animated.View pointerEvents="none" style={[s.orbit,{opacity:i([0,.16,.8,1],[0,.8,.45,0]),transform:[{scale:i([0,.18,1],[.45,1,1.35])},{rotate:p.interpolate({inputRange:[0,1],outputRange:['0deg','100deg']})}]}]}>{Array.from({length:20},(_,n)=>{const a=n*Math.PI/10;return <View key={n} style={{position:'absolute',left:145+Math.cos(a)*136,top:145+Math.sin(a)*136,width:n%3===0?5:2,height:n%3===0?5:2,borderRadius:4,backgroundColor:n%2?'#a47cff':'#f2e3ff'}}/>})}</Animated.View>
 <Animated.View style={[s.studioGroup,{opacity:i([0,.12,.92,1],[0,1,1,0]),transform:[{translateY:i([0,.2],[16,0])}]}]}>
 <Text style={s.smallCaps}>A JOINT PRODUCTION</Text><View style={s.logos}><Animated.View style={[s.logoBox,{opacity:i([.08,.27],[0,1])}]}><Image source={ODD} resizeMode="contain" fadeDuration={0} style={s.logo}/></Animated.View><Text style={s.times}>×</Text><Animated.View style={[s.logoBox,{opacity:i([.23,.48],[0,1])}]}><Image source={SWIPE} resizeMode="contain" fadeDuration={0} style={s.logo}/></Animated.View></View>
 <Animated.Text style={[s.studioNames,{opacity:i([.42,.66],[0,1])}]}>ODD SPARROW STUDIOS  ×  SWIPEVERSE</Animated.Text>
 <Animated.Text style={[s.smallCaps,{opacity:i([.53,.72],[0,1])}]}>SPORTS DYNASTY</Animated.Text></Animated.View>
 <Pressable accessibilityRole="button" accessibilityLabel="Açılışı geç" onPress={finish} style={s.skip}><Text style={s.skipText}>Geç ›</Text></Pressable>
 </SafeAreaView>
}
export function StartupLoading(){return <SafeAreaView style={s.intro}><BrandMark/><Text style={s.gameTitle}>SPORTS DYNASTY</Text><ActivityIndicator color={gold}/><Text style={s.sub}>Spor dünyan hazırlanıyor…</Text></SafeAreaView>}
type Mode='login'|'register'|'forgot'|'reset';
/** Sign-in: the stadium fades into the form sheet; one switch for sign in / sign up, studios at the foot. */
export function LoginScaffold({mode,onMode,children}:{mode:Mode;onMode?:(m:Mode)=>void;children:React.ReactNode}){
 const titles={login:'Tekrar hoş geldin, başkan',register:'Kulübünü kur',forgot:'Şifreni kurtar',reset:'Yeni şifreni belirle'};
 const notes={login:'Kulübün, kadron ve şirketin seni bekliyor.',register:'Ücretsiz hesap aç, ilk kulübünü dakikalar içinde kur.',forgot:'E-postana bir doğrulama kodu göndereceğiz.',reset:'E-postana gelen kodu ve yeni şifreni gir.'};
 const tabs=mode==='login'||mode==='register';
 return <View style={l.root}>
  <ImageBackground source={STADIUM} resizeMode="cover" style={l.hero} imageStyle={{opacity:.9}}>
   <Svg style={StyleSheet.absoluteFill} preserveAspectRatio="none" viewBox="0 0 1 1"><Defs><LinearGradient id="fade" x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor={ink} stopOpacity=".25"/><Stop offset=".55" stopColor={ink} stopOpacity=".55"/><Stop offset="1" stopColor={ink} stopOpacity="1"/></LinearGradient></Defs><Rect x="0" y="0" width="1" height="1" fill="url(#fade)"/></Svg>
  </ImageBackground>
  <SafeAreaView style={l.safe}><ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={l.scroll}>
   <View style={l.brand}>
    <BrandMark/>
    <Text style={l.title} accessibilityRole="header">SPORTS{'\n'}DYNASTY</Text>
    <Text style={l.tagline}>Bir kulüpten dünya çapında bir spor imparatorluğuna.</Text>
    <Text style={l.sports}>Futbol  ·  Basketbol  ·  Boks  ·  E-spor</Text>
   </View>
   <View style={l.sheet}>
    {tabs&&onMode?<View style={l.tabs} accessibilityRole="tablist">{(['login','register'] as const).map(m=><Pressable key={m} accessibilityRole="tab" accessibilityState={{selected:mode===m}} onPress={()=>onMode(m)} style={[l.tab,mode===m&&l.tabOn]}><Text style={[l.tabText,mode===m&&l.tabTextOn]}>{m==='login'?'Giriş yap':'Kayıt ol'}</Text></Pressable>)}</View>
     :onMode?<Pressable accessibilityRole="button" onPress={()=>onMode('login')} hitSlop={10} style={l.back}><Text style={l.backText}>‹  Girişe dön</Text></Pressable>:null}
    <Text style={l.sheetTitle}>{titles[mode]}</Text>
    <Text style={l.note}>{notes[mode]}</Text>
    <View style={l.form}>{children}</View>
   </View>
   <View style={l.footer}><Image source={ODD} resizeMode="contain" style={l.footerLogo} accessibilityLabel="Odd Sparrow Studios"/><Text style={l.x}>×</Text><Image source={SWIPE} resizeMode="contain" style={[l.footerLogo,{width:78}]} accessibilityLabel="Swipeverse"/></View>
  </ScrollView></SafeAreaView>
 </View>;
}
const l=StyleSheet.create({
 root:{flex:1,backgroundColor:ink},
 hero:{position:'absolute',left:0,right:0,top:0,height:'58%'},
 safe:{flex:1},
 scroll:{flexGrow:1,justifyContent:'flex-end',paddingHorizontal:18,paddingTop:28,paddingBottom:22,gap:22,alignItems:'center'},
 brand:{width:'100%',maxWidth:480,gap:10,alignItems:'flex-start',paddingHorizontal:6},
 title:{color:'#fbf4e4',fontSize:46,lineHeight:46,fontWeight:'900',letterSpacing:1},
 tagline:{color:'#e9e3d6',fontSize:15,lineHeight:21,fontWeight:'600',maxWidth:320},
 sports:{color:gold,fontSize:12,fontWeight:'800',letterSpacing:.6},
 sheet:{width:'100%',maxWidth:480,backgroundColor:'#0a1626',borderRadius:24,borderWidth:1,borderColor:'#22344f',padding:20,gap:8},
 tabs:{flexDirection:'row',backgroundColor:'#050d19',borderRadius:14,padding:4,marginBottom:8},
 tab:{flex:1,paddingVertical:11,borderRadius:11,alignItems:'center'},
 tabOn:{backgroundColor:'#16263d'},
 tabText:{color:'#8d9bb3',fontWeight:'800',fontSize:14},
 tabTextOn:{color:'#fbf4e4'},
 back:{alignSelf:'flex-start',paddingVertical:4,marginBottom:6},
 backText:{color:gold,fontWeight:'800',fontSize:14},
 sheetTitle:{color:'#fbf4e4',fontSize:22,fontWeight:'900'},
 note:{color:'#9fadc4',fontSize:13,lineHeight:19,marginBottom:6},
 form:{gap:13},
 footer:{flexDirection:'row',alignItems:'center',justifyContent:'center',gap:12,opacity:.85},
 footerLogo:{width:44,height:44},
 x:{color:'#7f8aa0',fontSize:16},
});
const s=StyleSheet.create({intro:{flex:1,backgroundColor:ink,justifyContent:'center',alignItems:'center',gap:18},orbit:{position:'absolute',width:300,height:300,borderRadius:150,borderWidth:1,borderColor:'#7556c5'},studioGroup:{alignItems:'center',gap:20,width:'100%',padding:20},logos:{width:'100%',maxWidth:490,flexDirection:'row',alignItems:'center',justifyContent:'center',gap:10},logoBox:{flex:1,maxWidth:190,aspectRatio:1},logo:{width:'100%',height:'100%'},times:{color:'#f3e5fd',fontSize:26,fontWeight:'300'},studioNames:{color:'#e0d8e7',fontWeight:'700',fontSize:10,letterSpacing:1.4,textAlign:'center'},smallCaps:{color:gold,fontSize:11,fontWeight:'800',letterSpacing:2,textAlign:'center'},skip:{position:'absolute',right:20,bottom:32,paddingHorizontal:18,paddingVertical:12,borderWidth:1,borderColor:'#625677',borderRadius:24},skipText:{color:'#eee6fa',fontWeight:'700'},background:{flex:1,backgroundColor:ink},shade:{...StyleSheet.absoluteFillObject,backgroundColor:'#050b16c9'},safe:{flex:1},scroll:{flexGrow:1,justifyContent:'center',alignItems:'center',padding:20,gap:18,paddingBottom:30},header:{width:'100%',alignItems:'center',gap:9},gameTitle:{fontSize:28,fontWeight:'900',letterSpacing:2,color:gold,textAlign:'center'},rule:{width:66,height:2,backgroundColor:gold},tagline:{color:'#f6f2e8',fontSize:16,fontWeight:'900',letterSpacing:1.2,textAlign:'center'},sub:{color:'#c2ccdb',fontSize:12,textAlign:'center',lineHeight:18},sports:{flexDirection:'row',flexWrap:'wrap',justifyContent:'center',gap:7},sport:{fontSize:9,fontWeight:'800',letterSpacing:.8,color:gold,borderColor:'#7f6b48',borderWidth:1,borderRadius:6,paddingHorizontal:8,paddingVertical:5,backgroundColor:'#0b1627cc'},panel:{width:'100%',maxWidth:480,borderWidth:1,borderColor:'#95794d',borderRadius:20,backgroundColor:'#081421f5',padding:20,gap:13},title:{fontSize:24,color:'#f6f4ef',fontWeight:'900',textAlign:'center',marginBottom:5},footer:{flexDirection:'row',alignItems:'center',justifyContent:'center',gap:15},footerLogo:{width:60,height:40,borderRadius:5}});
