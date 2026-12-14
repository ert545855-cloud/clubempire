// Crest and kit editor with a live preview.
import React,{useState} from 'react';
import {Modal,Pressable,ScrollView,StyleSheet,Text,TextInput,View} from 'react-native';
import {CREST_PATTERNS,CrestView,ICONS,KIT_PATTERNS,KitView,PALETTE,SHAPES,defaultCrest,defaultKit,type Crest,type Kit,type KitSide} from './club-identity';

type Request=<T>(path:string,token?:string,body?:object)=>Promise<T>;
const GOLD='#f0d38c';

function Swatches({value,set,label}:{value:string;set:(c:string)=>void;label:string}){
 return <View style={{gap:5}}><Text style={s.small}>{label}</Text><View style={s.swatches}>{PALETTE.map(c=><Pressable key={c} accessibilityRole="button" accessibilityLabel={label+' '+c} accessibilityState={{selected:value===c}} onPress={()=>set(c)} style={[s.swatch,{backgroundColor:c},value===c&&s.swatchOn]}/>)}</View></View>;
}
function Chips<T extends {key:string;name:string}>({items,value,set,render}:{items:T[];value:string;set:(k:string)=>void;render?:(i:T)=>React.ReactNode}){
 return <View style={s.chips}>{items.map(i=><Pressable key={i.key} accessibilityRole="button" accessibilityState={{selected:value===i.key}} onPress={()=>set(i.key)} style={[s.chip,value===i.key&&s.chipOn]}>{render?.(i)}<Text style={[s.chipText,value===i.key&&{color:GOLD}]}>{i.name}</Text></Pressable>)}</View>;
}

/** Card on the club screen: current crest and kits, and the button that opens the editor. */
export function ClubIdentityCard({sport,name,crest,kit,token,request,onSaved}:{sport:string;name:string;crest:Crest|null;kit:Kit|null;token:string;request:Request;onSaved:()=>void|Promise<void>}){
 const [open,setOpen]=useState(false);
 const c=crest??defaultCrest(name),k=kit??defaultKit(name);
 return <View style={s.card}>
  <Text style={s.label}>KULÜP KİMLİĞİ</Text>
  <View style={s.previewRow}><CrestView crest={c} size={72}/><KitView kit={k.home} size={46} number="10"/><KitView kit={k.away} size={46} number="7"/>
   <View style={{flex:1,gap:4}}><Text style={s.name} numberOfLines={2}>{name}</Text><Text style={s.small}>{crest?'Arma ve formalar senin tasarımın.':'Şu an isminden üretilmiş arma kullanılıyor. Kendi armanı ve formalarını tasarla.'}</Text></View></View>
  <Pressable accessibilityRole="button" onPress={()=>setOpen(true)} style={s.primary}><Text style={s.primaryText}>Arma ve formaları düzenle</Text></Pressable>
  {open&&<IdentityEditor sport={sport} name={name} crest={c} kit={k} token={token} request={request} onClose={()=>setOpen(false)} onSaved={async()=>{setOpen(false);await onSaved()}}/>}
 </View>;
}

export function IdentityEditor({sport,name,crest:initialCrest,kit:initialKit,token,request,onClose,onSaved}:{sport:string;name:string;crest:Crest;kit:Kit;token:string;request:Request;onClose:()=>void;onSaved:()=>void|Promise<void>}){
 const [tab,setTab]=useState<'crest'|'home'|'away'>('crest'),[crest,setCrest]=useState(initialCrest),[kit,setKit]=useState(initialKit),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const c=(patch:Partial<Crest>)=>setCrest(x=>({...x,...patch}));
 const side=tab==='away'?'away':'home',k=(patch:Partial<KitSide>)=>setKit(x=>({...x,[side]:{...x[side],...patch}}));
 const save=async()=>{setBusy(true);setError('');try{await request('/sports/'+sport+'/identity',token,{crest,kit});await onSaved()}catch(e){setError(e instanceof Error?e.message:'Kaydedilemedi')}finally{setBusy(false)}};
 return <Modal visible animationType="slide" onRequestClose={onClose}><View style={s.screen}>
  <View style={s.top}><Pressable accessibilityRole="button" onPress={onClose} style={s.close}><Text style={s.gold}>‹ Vazgeç</Text></Pressable><Text style={s.label}>KULÜP KİMLİĞİ</Text><View style={{width:70}}/></View>
  <View style={s.stage}><CrestView crest={crest} size={110}/><View style={{gap:4,alignItems:'center'}}><KitView kit={kit.home} size={56} number="10"/><Text style={s.small}>İç saha</Text></View><View style={{gap:4,alignItems:'center'}}><KitView kit={kit.away} size={56} number="7"/><Text style={s.small}>Deplasman</Text></View></View>
  <View style={s.tabs}>{([['crest','Arma'],['home','İç saha'],['away','Deplasman']] as const).map(([key,label])=><Pressable key={key} accessibilityRole="tab" accessibilityState={{selected:tab===key}} onPress={()=>setTab(key)} style={[s.tab,tab===key&&s.tabOn]}><Text style={[s.chipText,tab===key&&{color:GOLD}]}>{label}</Text></Pressable>)}</View>
  <ScrollView contentContainerStyle={{padding:14,gap:14}} keyboardShouldPersistTaps="handled">
   {tab==='crest'?<>
    <Text style={s.small}>Şekil</Text><Chips items={SHAPES} value={crest.shape} set={v=>c({shape:v})}/>
    <Text style={s.small}>Simge</Text><Chips items={ICONS} value={crest.icon} set={v=>c({icon:v})} render={i=><CrestView crest={{...crest,icon:i.key,initials:'',pattern:'plain'}} size={26}/>}/>
    <Text style={s.small}>Desen</Text><Chips items={CREST_PATTERNS} value={crest.pattern} set={v=>c({pattern:v})}/>
    <View style={{gap:5}}><Text style={s.small}>Baş harfler (en fazla 4)</Text><TextInput value={crest.initials} onChangeText={t=>c({initials:t.replace(/[^\p{L}\p{N}]/gu,'').slice(0,4).toLocaleUpperCase('tr-TR')})} placeholder="Örn. KFK" placeholderTextColor="#6f8299" style={s.input} accessibilityLabel="Armadaki baş harfler"/></View>
    <Swatches label="Ana renk" value={crest.primary} set={v=>c({primary:v})}/>
    <Swatches label="İkinci renk" value={crest.secondary} set={v=>c({secondary:v})}/>
    <Swatches label="Çerçeve rengi" value={crest.accent} set={v=>c({accent:v})}/>
   </>:<>
    <Text style={s.small}>Desen</Text><Chips items={KIT_PATTERNS} value={kit[side].pattern} set={v=>k({pattern:v})}/>
    <Swatches label="Forma rengi" value={kit[side].primary} set={v=>k({primary:v})}/>
    <Swatches label="Desen rengi" value={kit[side].secondary} set={v=>k({secondary:v})}/>
    <Swatches label="Şort rengi" value={kit[side].shorts} set={v=>k({shorts:v})}/>
    <Text style={s.small}>Deplasmanda rakibin forması seninkine çok benzerse maç ekranında deplasman forması kullanılır.</Text>
   </>}
   <Pressable accessibilityRole="button" onPress={()=>{setCrest(defaultCrest(name));setKit(defaultKit(name))}}><Text style={[s.small,{textAlign:'center',padding:8}]}>İsimden üretilen tasarıma dön</Text></Pressable>
  </ScrollView>
  <View style={s.footer}>{!!error&&<Text style={s.err}>{error}</Text>}<Pressable accessibilityRole="button" disabled={busy} onPress={()=>void save()} style={[s.primary,busy&&{opacity:.5}]}><Text style={s.primaryText}>{busy?'Kaydediliyor…':'Kaydet'}</Text></Pressable></View>
 </View></Modal>;
}

const s=StyleSheet.create({
 card:{gap:10,padding:14,borderRadius:12,borderWidth:1,borderColor:'#806a45',backgroundColor:'#0d1d34'},
 label:{color:GOLD,fontWeight:'900',fontSize:12,letterSpacing:.6},
 name:{color:'#fff',fontWeight:'900',fontSize:16},
 small:{color:'#a6bbd3',fontSize:11,lineHeight:16},
 gold:{color:GOLD,fontWeight:'800',fontSize:13},
 err:{color:'#ff9994',fontSize:12,fontWeight:'700'},
 previewRow:{flexDirection:'row',alignItems:'center',gap:10},
 primary:{minHeight:48,borderRadius:10,backgroundColor:'#f2c45e',justifyContent:'center',alignItems:'center'},
 primaryText:{color:'#10151c',fontWeight:'900',fontSize:14},
 screen:{flex:1,backgroundColor:'#061020'},
 top:{flexDirection:'row',justifyContent:'space-between',alignItems:'center',paddingHorizontal:12,paddingTop:10},
 close:{minHeight:44,justifyContent:'center',width:70},
 stage:{flexDirection:'row',justifyContent:'space-evenly',alignItems:'center',paddingVertical:16,backgroundColor:'#0d1d34',borderBottomWidth:1,borderColor:'#2b4668'},
 tabs:{flexDirection:'row',gap:6,paddingHorizontal:14,paddingTop:10},
 tab:{flex:1,minHeight:44,justifyContent:'center',alignItems:'center',borderRadius:9,borderWidth:1,borderColor:'#2b4668'},
 tabOn:{backgroundColor:'#493c23',borderColor:'#dfbe78'},
 chips:{flexDirection:'row',flexWrap:'wrap',gap:6},
 chip:{minHeight:40,paddingHorizontal:10,flexDirection:'row',alignItems:'center',gap:6,borderRadius:9,borderWidth:1,borderColor:'#2b4668',backgroundColor:'#142942'},
 chipOn:{backgroundColor:'#2a2414',borderColor:GOLD},
 chipText:{color:'#c7d3e0',fontWeight:'800',fontSize:12},
 swatches:{flexDirection:'row',flexWrap:'wrap',gap:8},
 swatch:{width:34,height:34,borderRadius:17,borderWidth:2,borderColor:'#ffffff33'},
 swatchOn:{borderColor:GOLD,borderWidth:3,transform:[{scale:1.08}]},
 input:{minHeight:44,borderRadius:9,borderWidth:1,borderColor:'#2b4668',backgroundColor:'#061020',color:'#fff',fontSize:18,fontWeight:'900',paddingHorizontal:12,letterSpacing:2},
 footer:{padding:14,gap:6,borderTopWidth:1,borderColor:'#2b4668'},
});
