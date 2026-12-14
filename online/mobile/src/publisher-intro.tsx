import React,{useEffect,useRef} from 'react';
import {AccessibilityInfo,ActivityIndicator,Animated,Easing,Image,ImageBackground,Pressable,ScrollView,StyleSheet,Text,View} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {BrandMark} from './visuals';
const ODD=require('../assets/publishers/odd-sparrow.jpg'),SWIPE=require('../assets/publishers/swipeverse.jpg'),STADIUM=require('../assets/premium/stadium.webp');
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
export function LoginScaffold({mode,children}:{mode:'login'|'register'|'forgot'|'reset';children:React.ReactNode}){
 const titles={login:'İmparatorluğuna dön',register:'İmparatorluğunu kur',forgot:'Şifreni kurtar',reset:'Yeni şifreni belirle'};
 return <ImageBackground source={STADIUM} resizeMode="cover" style={s.background}><View pointerEvents="none" style={s.shade}/><SafeAreaView style={s.safe}><ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={s.scroll}>
 <View style={s.header}><BrandMark/><Text style={s.gameTitle}>SPORTS DYNASTY</Text><View style={s.rule}/><Text style={s.tagline}>SAHA SENİN. KARAR SENİN.</Text><Text style={s.sub}>Bir kulüpten dünya çapında bir spor imparatorluğuna.</Text></View>
 <View style={s.sports}>{['FUTBOL','BASKETBOL','BOKS','E-SPOR'].map(x=><Text key={x} style={s.sport}>{x}</Text>)}</View>
 <View style={s.panel}><Text style={s.smallCaps}>{mode==='register'?'YENİ KARİYER':'BAŞKANLIK MERKEZİ'}</Text><Text style={s.title}>{titles[mode]}</Text>{children}</View>
 <View style={s.footer}><Image source={ODD} resizeMode="contain" style={s.footerLogo}/><Text style={s.sub}>×</Text><Image source={SWIPE} resizeMode="contain" style={s.footerLogo}/></View>
 </ScrollView></SafeAreaView></ImageBackground>
}
const s=StyleSheet.create({intro:{flex:1,backgroundColor:ink,justifyContent:'center',alignItems:'center',gap:18},orbit:{position:'absolute',width:300,height:300,borderRadius:150,borderWidth:1,borderColor:'#7556c5'},studioGroup:{alignItems:'center',gap:20,width:'100%',padding:20},logos:{width:'100%',maxWidth:490,flexDirection:'row',alignItems:'center',justifyContent:'center',gap:10},logoBox:{flex:1,maxWidth:190,aspectRatio:1,backgroundColor:'#090c14',borderRadius:14,overflow:'hidden'},logo:{width:'100%',height:'100%'},times:{color:'#f3e5fd',fontSize:26,fontWeight:'300'},studioNames:{color:'#e0d8e7',fontWeight:'700',fontSize:10,letterSpacing:1.4,textAlign:'center'},smallCaps:{color:gold,fontSize:11,fontWeight:'800',letterSpacing:2,textAlign:'center'},skip:{position:'absolute',right:20,bottom:32,paddingHorizontal:18,paddingVertical:12,borderWidth:1,borderColor:'#625677',borderRadius:24},skipText:{color:'#eee6fa',fontWeight:'700'},background:{flex:1,backgroundColor:ink},shade:{...StyleSheet.absoluteFillObject,backgroundColor:'#050b16c9'},safe:{flex:1},scroll:{flexGrow:1,justifyContent:'center',alignItems:'center',padding:20,gap:18,paddingBottom:30},header:{width:'100%',alignItems:'center',gap:9},gameTitle:{fontSize:28,fontWeight:'900',letterSpacing:2,color:gold,textAlign:'center'},rule:{width:66,height:2,backgroundColor:gold},tagline:{color:'#f6f2e8',fontSize:16,fontWeight:'900',letterSpacing:1.2,textAlign:'center'},sub:{color:'#c2ccdb',fontSize:12,textAlign:'center',lineHeight:18},sports:{flexDirection:'row',flexWrap:'wrap',justifyContent:'center',gap:7},sport:{fontSize:9,fontWeight:'800',letterSpacing:.8,color:gold,borderColor:'#7f6b48',borderWidth:1,borderRadius:6,paddingHorizontal:8,paddingVertical:5,backgroundColor:'#0b1627cc'},panel:{width:'100%',maxWidth:480,borderWidth:1,borderColor:'#95794d',borderRadius:20,backgroundColor:'#081421f5',padding:20,gap:13},title:{fontSize:24,color:'#f6f4ef',fontWeight:'900',textAlign:'center',marginBottom:5},footer:{flexDirection:'row',alignItems:'center',justifyContent:'center',gap:15},footerLogo:{width:60,height:40,borderRadius:5}});
