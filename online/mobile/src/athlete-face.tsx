import React,{memo,useEffect,useState} from 'react';
import {Image,View} from 'react-native';
const PORTRAITS=[require('../assets/ai-faces/face-00.jpg'),
require('../assets/ai-faces/face-01.jpg'),
require('../assets/ai-faces/face-02.jpg'),
require('../assets/ai-faces/face-03.jpg'),
require('../assets/ai-faces/face-04.jpg'),
require('../assets/ai-faces/face-05.jpg'),
require('../assets/ai-faces/face-06.jpg'),
require('../assets/ai-faces/face-07.jpg'),
require('../assets/ai-faces/face-08.jpg'),
require('../assets/ai-faces/face-09.jpg'),
require('../assets/ai-faces/face-10.jpg'),
require('../assets/ai-faces/face-11.jpg'),
require('../assets/ai-faces/face-12.jpg'),
require('../assets/ai-faces/face-13.jpg'),
require('../assets/ai-faces/face-14.jpg'),
require('../assets/ai-faces/face-15.jpg'),
require('../assets/ai-faces/face-16.jpg'),
require('../assets/ai-faces/face-17.jpg'),
require('../assets/ai-faces/face-18.jpg'),
require('../assets/ai-faces/face-19.jpg'),
require('../assets/ai-faces/face-20.jpg'),
require('../assets/ai-faces/face-21.jpg'),
require('../assets/ai-faces/face-22.jpg'),
require('../assets/ai-faces/face-23.jpg'),
require('../assets/ai-faces/face-24.jpg'),
require('../assets/ai-faces/face-25.jpg'),
require('../assets/ai-faces/face-26.jpg'),
require('../assets/ai-faces/face-27.jpg'),
require('../assets/ai-faces/face-28.jpg'),
require('../assets/ai-faces/face-29.jpg'),
require('../assets/ai-faces/face-30.jpg'),
require('../assets/ai-faces/face-31.jpg'),
require('../assets/ai-faces/face-32.jpg'),
require('../assets/ai-faces/face-33.jpg'),
require('../assets/ai-faces/face-34.jpg'),
require('../assets/ai-faces/face-35.jpg')];
// Original AI-generated fictional portraits, bundled offline. Stable UUID-based selection.
export function portraitIndex(id:string){let h=2166136261;for(const ch of id)h=Math.imul(h^ch.charCodeAt(0),16777619);h=Math.imul(h^(h>>>16),0x7feb352d);return ((h^(h>>>15))>>>0)%PORTRAITS.length}
const cdn=(process.env.EXPO_PUBLIC_PORTRAIT_CDN??'https://qeprqyhtxumrmemnwmct.supabase.co/storage/v1/object/public/dynasty-portraits').replace(/\/$/,'');
const HEROES:Record<number,number>={0:require('../assets/premium/portrait-a.webp'),1:require('../assets/premium/portrait-b.webp')};
export const AthleteFace=memo(function AthleteFace({id,size=64,hero=false}:{id:string;size?:number;hero?:boolean}){
 const [failed,setFailed]=useState(false),[attempt,setAttempt]=useState(0),[loaded,setLoaded]=useState<string|null>(null);
 const remote=/^https:\/\//.test(cdn)&&/^[0-9a-f-]{36}$/i.test(id)?cdn+'/'+id+'.jpg':null;
 useEffect(()=>{setFailed(false);setAttempt(0);setLoaded(null)},[id,remote]);
 useEffect(()=>{if(!remote||!failed)return;const t=setTimeout(()=>{setAttempt(v=>v+1);setFailed(false)},120000);return()=>clearTimeout(t)},[failed,remote]);
 const idx=portraitIndex(id),heroArt=HEROES[idx],localHero=!!heroArt,showRemote=!!remote&&!failed;return <View style={{width:size,height:hero?Math.round(size*1.16):size,borderRadius:hero?3:8,backgroundColor:hero?'transparent':'#152539',overflow:'hidden'}}><Image source={heroArt??PORTRAITS[idx]} fadeDuration={0} resizeMethod="resize" accessibilityLabel="Sporcu portresi" resizeMode={hero&&localHero?'contain':'cover'} style={localHero&&!hero?{position:'absolute',width:size*2.2,height:size*2.93,left:-size*.60,top:-size*.10}:{width:'100%',height:'100%'}}/>{showRemote&&remote&&<Image key={id+':'+attempt} source={{uri:remote,cache:'default'}} fadeDuration={0} resizeMethod="resize" onLoad={()=>setLoaded(remote)} onError={()=>{setLoaded(null);setFailed(true)}} accessible={false} resizeMode="cover" style={{position:'absolute',top:0,left:0,width:'100%',height:'100%',opacity:loaded===remote?1:0}}/>}</View>
});
