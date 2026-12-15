// Set-piece takers (football): penalty, direct free kick and corner. Empty = the match engine picks the best.
import React,{useState} from 'react';
import {Modal,Pressable,ScrollView,StyleSheet,Text,View} from 'react-native';
import {Icon,Panel,SectionHead,T} from './ui-kit';

type Kind='penalty'|'freeKick'|'corner';
export type SetPieces=Partial<Record<Kind,string>>;
type Athlete={id:string;name:string;position:string;rating:number};
const ROWS:{kind:Kind;label:string;hint:string}[]=[
 {kind:'penalty',label:'Penaltı',hint:'Soğukkanlı bir bitirici seç.'},
 {kind:'freeKick',label:'Serbest vuruş',hint:'Kaleye yakın fauller doğrudan şuta döner.'},
 {kind:'corner',label:'Korner',hint:'İyi pasör, ceza sahasına kafa topu gönderir.'},
];

export function SetPiecesPanel({value,xi,busy,onSave}:{value:SetPieces;xi:Athlete[];busy:boolean;onSave:(next:SetPieces)=>Promise<unknown>}){
 const [open,setOpen]=useState<Kind|null>(null);
 const name=(id?:string)=>xi.find(a=>a.id===id)?.name;
 const choose=(kind:Kind,id:string|null)=>{setOpen(null);const next:Record<string,string|null>={penalty:value.penalty??null,freeKick:value.freeKick??null,corner:value.corner??null,[kind]:id};void onSave(next as SetPieces)};
 return <Panel>
  <SectionHead icon="ball" title="Duran toplar"/>
  <Text style={s.note}>Seçilen oyuncu sahadaysa vuruşu o kullanır; değilse ya da seçim yoksa motor en uygun oyuncuyu seçer.</Text>
  {ROWS.map(r=>{const chosen=name(value[r.kind]);const missing=!!value[r.kind]&&!chosen;
   return <Pressable key={r.kind} accessibilityRole="button" accessibilityLabel={r.label+' atıcısı: '+(chosen??'otomatik')} disabled={busy} onPress={()=>setOpen(r.kind)} style={s.row}>
    <View style={{flex:1}}><Text style={s.label}>{r.label}</Text><Text style={s.note}>{missing?'Seçilen oyuncu ilk 11\'de değil · otomatik':r.hint}</Text></View>
    <Text style={[s.value,!chosen&&{color:T.muted}]} numberOfLines={1}>{chosen??'Otomatik'}</Text><Icon name="chevron" size={16} color={T.muted}/>
   </Pressable>})}
  <Modal visible={open!==null} transparent animationType="fade" onRequestClose={()=>setOpen(null)}>
   <Pressable style={s.wrap} onPress={()=>setOpen(null)}><Pressable style={s.sheet} onPress={()=>{}}>
    <Text style={s.sheetTitle}>{ROWS.find(r=>r.kind===open)?.label.toLocaleUpperCase('tr-TR')} ATICISI</Text>
    <ScrollView style={{maxHeight:420}} contentContainerStyle={{gap:6}}>
     <Pressable accessibilityRole="button" onPress={()=>open&&choose(open,null)} style={[s.choice,open&&!value[open]&&s.picked]}><Text style={s.label}>Otomatik</Text><Text style={s.note}>Motor her maçta en uygununu seçer</Text></Pressable>
     {[...xi].filter(a=>a.position!=='GK').sort((a,b)=>b.rating-a.rating).map(a=><Pressable key={a.id} accessibilityRole="button" onPress={()=>open&&choose(open,a.id)} style={[s.choice,open&&value[open]===a.id&&s.picked]}>
      <View style={{flexDirection:'row',justifyContent:'space-between'}}><Text style={s.label}>{a.name}</Text><Text style={s.value}>{a.rating}</Text></View><Text style={s.note}>{a.position}</Text></Pressable>)}
    </ScrollView>
   </Pressable></Pressable>
  </Modal>
 </Panel>;
}
const s=StyleSheet.create({
 note:{color:T.muted,fontSize:12,lineHeight:17},
 row:{flexDirection:'row',alignItems:'center',gap:10,paddingVertical:10,borderTopWidth:1,borderColor:T.lineSoft},
 label:{color:T.text,fontSize:14.5,fontWeight:'800'},
 value:{color:T.gold,fontSize:13.5,fontWeight:'800',maxWidth:150},
 wrap:{flex:1,backgroundColor:'rgba(2,8,18,.72)',justifyContent:'center',padding:18},
 sheet:{backgroundColor:T.panel,borderRadius:16,borderWidth:1,borderColor:T.line,padding:14,gap:10},
 sheetTitle:{color:T.gold,fontSize:12.5,fontWeight:'900',letterSpacing:1},
 choice:{borderWidth:1,borderColor:T.line,borderRadius:10,padding:10,gap:2},
 picked:{borderColor:T.gold,backgroundColor:'rgba(242,193,78,.08)'},
});
