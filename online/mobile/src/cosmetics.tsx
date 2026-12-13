// Appearance items: how frames, name colours, chat bubbles, banners and titles look, and the shop to
// buy and equip them with gold.
import React,{useCallback,useEffect,useState} from 'react';
import {Pressable,StyleSheet,Text,View} from 'react-native';
import Svg,{Defs,LinearGradient,Rect,Stop,Circle} from 'react-native-svg';

type Request=<T>(path:string,token?:string,body?:object)=>Promise<T>;
export type Loadout={frame?:string|null;name_color?:string|null;bubble?:string|null;banner?:string|null;title?:string|null;title_label?:string|null;title_tier?:string|null};
export const FRAMES:Record<string,{color:string;width:number;glow?:string}>={
 frame_silver:{color:'#c9d4e0',width:3},gold_frame:{color:'#f2ce7c',width:3},frame_emerald:{color:'#2fd08a',width:3},
 frame_ruby:{color:'#e0475b',width:3},frame_neon:{color:'#5ff3ff',width:3,glow:'#5ff3ff'},frame_champion:{color:'#f2ce7c',width:4,glow:'#ffcf5a'},
};
export const NAME_COLORS:Record<string,string>={name_gold:'#f2ce7c',name_ice:'#8fe3ff',name_emerald:'#55e0a0',name_fire:'#ff8a4c'};
export const BUBBLES:Record<string,{bg:string;text:string}>={bubble_gold:{bg:'#5a4520',text:'#fff7e0'},bubble_emerald:{bg:'#14513d',text:'#eafff5'},bubble_crimson:{bg:'#5b1824',text:'#fff0f2'},bubble_midnight:{bg:'#1b1f4d',text:'#eef0ff'}};
export const BANNERS:Record<string,[string,string,string]>={banner_stadium:['#0d3b2e','#1f6f4a','#e8f7d0'],banner_night:['#060b1f','#1b2a6b','#9fb6ff'],banner_sunrise:['#3d1530','#d9663b','#ffd58a'],banner_marble:['#2b2b33','#8d8a86','#f1efe9'],banner_trophy:['#2a1d06','#a8781c','#ffe08a']};
export const TITLE_TIER:Record<string,string>={bronze:'#d29a6a',silver:'#c9d4e0',gold:'#f2ce7c'};
const GOLD='#f0d38c';
const SLOT_NAMES:Record<string,string>={frame:'Avatar çerçevesi',name_color:'İsim rengi',bubble:'Sohbet balonu',banner:'Profil arka planı'};

export const frameStyle=(sku?:string|null)=>{const f=sku?FRAMES[sku]:undefined;return f?{borderWidth:f.width,borderColor:f.color,...(f.glow?{shadowColor:f.glow,shadowOpacity:.9,shadowRadius:6,shadowOffset:{width:0,height:0}}:{})}:{}};
export const nameColor=(sku?:string|null,fallback='#efd396')=>sku?NAME_COLORS[sku]??fallback:fallback;

/** Profile background: a soft gradient with a floodlight glow. */
export function Banner({sku,height=90}:{sku?:string|null;height?:number}){
 const b=sku?BANNERS[sku]:undefined;if(!b)return null;
 return <Svg width="100%" height={height} style={{position:'absolute',top:0,left:0,right:0}} preserveAspectRatio="none" viewBox="0 0 100 40">
  <Defs><LinearGradient id={'b'+sku} x1="0" y1="0" x2="1" y2="1"><Stop offset="0" stopColor={b[0]}/><Stop offset="1" stopColor={b[1]}/></LinearGradient></Defs>
  <Rect x={0} y={0} width={100} height={40} fill={`url(#b${sku})`}/>
  <Circle cx={82} cy={6} r={16} fill={b[2]} opacity={0.18}/><Circle cx={18} cy={4} r={10} fill={b[2]} opacity={0.12}/>
 </Svg>;
}

type Item={sku:string;slot:string;name:string;price:number;requires?:string;owned:boolean;requires_title:string|null};
type Shop={gold:number;equipped:Loadout;items:Item[];titles:{code:string;title:string;icon:string;tier:string}[]};

function Preview({item,equipped}:{item:Item;equipped:Loadout}){
 if(item.slot==='frame')return <View style={[s.avatar,frameStyle(item.sku)]}><Text style={{color:GOLD,fontSize:18}}>♛</Text></View>;
 if(item.slot==='name_color')return <Text style={{color:NAME_COLORS[item.sku],fontWeight:'900',fontSize:14}}>@başkan</Text>;
 if(item.slot==='bubble')return <View style={[s.bubble,{backgroundColor:BUBBLES[item.sku].bg}]}><Text style={{color:BUBBLES[item.sku].text,fontSize:12}}>Merhaba!</Text></View>;
 return <View style={s.bannerBox}><Banner sku={item.sku} height={44}/></View>;
}

export function CosmeticsShop({token,request,onChanged}:{token:string;request:Request;onChanged?:()=>void|Promise<void>}){
 const [d,setD]=useState<Shop|null>(null),[busy,setBusy]=useState(false),[msg,setMsg]=useState(''),[slot,setSlot]=useState('frame');
 const load=useCallback(async()=>{try{setD(await request<Shop>('/cosmetics',token))}catch(e){setMsg(e instanceof Error?e.message:'Yüklenemedi')}},[request,token]);
 useEffect(()=>{void load()},[load]);
 const act=async(path:string,body:object,ok:string)=>{setBusy(true);setMsg('');try{await request(path,token,body);setMsg(ok);await load();await onChanged?.()}catch(e){setMsg(e instanceof Error?e.message:'İşlem yapılamadı')}finally{setBusy(false)}};
 if(!d)return msg?<Text style={s.err}>{msg}</Text>:null;
 const eq=d.equipped,items=d.items.filter(i=>i.slot===slot);
 return <View style={s.card}>
  <View style={s.between}><Text style={s.label}>GÖRÜNÜM</Text><Text style={s.gold}>◆ {d.gold} altın</Text></View>
  <View style={s.previewCard}><Banner sku={eq.banner} height={110}/>
   <View style={{flexDirection:'row',alignItems:'center',gap:10}}><View style={[s.avatarBig,frameStyle(eq.frame)]}><Text style={{color:GOLD,fontSize:24}}>♛</Text></View>
    <View style={{flex:1,gap:3}}><Text style={{color:nameColor(eq.name_color,'#ffffff'),fontWeight:'900',fontSize:16}}>@sen</Text>{eq.title&&(()=>{const t=d.titles.find(x=>x.code===eq.title);return t?<Text style={[s.titleChip,{color:TITLE_TIER[t.tier],borderColor:TITLE_TIER[t.tier]}]}>{t.icon} {t.title}</Text>:null})()}</View></View>
   <View style={[s.bubble,{alignSelf:'flex-start',backgroundColor:eq.bubble?BUBBLES[eq.bubble]?.bg:'#1a3044'}]}><Text style={{color:eq.bubble?BUBBLES[eq.bubble]?.text:'#f4f7fb',fontSize:13}}>Sohbette mesajların böyle görünür.</Text></View>
  </View>
  <View style={s.tabs}>{[...Object.keys(SLOT_NAMES),'title'].map(k=><Pressable key={k} accessibilityRole="tab" accessibilityState={{selected:slot===k}} onPress={()=>setSlot(k)} style={[s.tab,slot===k&&s.tabOn]}><Text style={[s.small,slot===k&&{color:GOLD,fontWeight:'900'}]}>{k==='title'?'Unvan':SLOT_NAMES[k]}</Text></Pressable>)}</View>
  {slot==='title'?<>
   {!d.titles.length&&<Text style={s.small}>Başarım açtıkça unvanlar burada belirir. Unvanın sohbette ve profilinde isminin yanında görünür.</Text>}
   {d.titles.map(t=>{const on=eq.title===t.code;return <View key={t.code} style={s.row}><Text style={[s.titleChip,{color:TITLE_TIER[t.tier],borderColor:TITLE_TIER[t.tier]}]}>{t.icon} {t.title}</Text><View style={{flex:1}}/>
    <Pressable accessibilityRole="button" disabled={busy} onPress={()=>void act('/cosmetics/equip',{slot:'title',value:on?null:t.code},on?'Unvan çıkarıldı':'Unvan takıldı')} style={[s.btn,on&&s.btnOn]}><Text style={s.btnText}>{on?'Çıkar':'Tak'}</Text></Pressable></View>})}
  </>:items.map(i=>{const on=(eq as Record<string,string|null|undefined>)[i.slot]===i.sku;return <View key={i.sku} style={s.row}>
   <Preview item={i} equipped={eq}/><View style={{flex:1,gap:2}}><Text style={s.name}>{i.name}</Text><Text style={s.small}>{i.requires?('“'+(i.requires_title??'')+'” başarımıyla açılır'):i.owned?'Sende':i.price+' altın'}</Text></View>
   {i.owned?<Pressable accessibilityRole="button" disabled={busy} onPress={()=>void act('/cosmetics/equip',{slot:i.slot,value:on?null:i.sku},on?'Çıkarıldı':'Takıldı')} style={[s.btn,on&&s.btnOn]}><Text style={s.btnText}>{on?'Çıkar':'Tak'}</Text></Pressable>
    :i.requires?<Text style={s.small}>🔒</Text>
    :<Pressable accessibilityRole="button" disabled={busy||d.gold<i.price} onPress={()=>void act('/cosmetics/'+i.sku+'/buy',{},i.name+' alındı ve takıldı')} style={[s.buy,(busy||d.gold<i.price)&&{opacity:.45}]}><Text style={s.buyText}>◆ {i.price}</Text></Pressable>}
  </View>})}
  {!!msg&&<Text style={s.ok}>{msg}</Text>}
  <Text style={s.small}>Altın; başarımlardan, günlük ödülden ve görevlerden kazanılır. Görünüm ürünleri oyunun gücünü değiştirmez.</Text>
 </View>;
}

const s=StyleSheet.create({
 card:{gap:10,padding:14,borderRadius:12,borderWidth:1,borderColor:'#806a45',backgroundColor:'#0c1929'},
 between:{flexDirection:'row',justifyContent:'space-between',alignItems:'center'},
 label:{color:GOLD,fontWeight:'900',fontSize:12,letterSpacing:.6},
 gold:{color:GOLD,fontWeight:'900',fontSize:13},
 small:{color:'#8fa3ba',fontSize:11,lineHeight:16},
 name:{color:'#fff',fontWeight:'800',fontSize:13},
 ok:{color:'#9de4bd',fontSize:12,fontWeight:'700'},
 err:{color:'#ff9994',fontSize:12,fontWeight:'700'},
 previewCard:{gap:10,padding:12,borderRadius:12,overflow:'hidden',borderWidth:1,borderColor:'#2c3e55',backgroundColor:'#0a1420',minHeight:110},
 avatar:{width:40,height:40,borderRadius:10,backgroundColor:'#202b3c',alignItems:'center',justifyContent:'center',borderWidth:1,borderColor:'#907341'},
 avatarBig:{width:54,height:54,borderRadius:14,backgroundColor:'#202b3c',alignItems:'center',justifyContent:'center',borderWidth:1,borderColor:'#907341'},
 bubble:{borderRadius:12,paddingHorizontal:10,paddingVertical:6},
 bannerBox:{width:64,height:40,borderRadius:8,overflow:'hidden',backgroundColor:'#0a1420'},
 titleChip:{alignSelf:'flex-start',fontSize:11,fontWeight:'900',borderWidth:1,borderRadius:10,paddingHorizontal:8,paddingVertical:2,overflow:'hidden'},
 tabs:{flexDirection:'row',flexWrap:'wrap',gap:6},
 tab:{minHeight:38,paddingHorizontal:10,justifyContent:'center',borderRadius:9,borderWidth:1,borderColor:'#34495f'},
 tabOn:{backgroundColor:'#2a2414',borderColor:GOLD},
 row:{flexDirection:'row',alignItems:'center',gap:10,paddingVertical:6,borderTopWidth:1,borderColor:'#1d2c3e'},
 btn:{minHeight:40,minWidth:64,paddingHorizontal:12,borderRadius:9,borderWidth:1,borderColor:'#6e5c3d',justifyContent:'center',alignItems:'center'},
 btnOn:{backgroundColor:'#493c23',borderColor:'#dfbe78'},
 btnText:{color:GOLD,fontWeight:'800',fontSize:12},
 buy:{minHeight:40,minWidth:64,paddingHorizontal:12,borderRadius:9,backgroundColor:'#d9b46a',justifyContent:'center',alignItems:'center'},
 buyText:{color:'#10151c',fontWeight:'900',fontSize:12},
});
