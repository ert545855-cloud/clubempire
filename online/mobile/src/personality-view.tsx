// Character profile and scouted potential for athletes.
import React from 'react';
import {StyleSheet,Text,View} from 'react-native';
import {Bar,T} from './ui-kit';

export type Trait={key:string;label:string;text:string};
export type Personality={professionalism:number;ambition:number;temperament:number;loyalty:number;pressure:number};
export type PotentialRange={min:number;max:number;exact:boolean};
export type Scouted={potential?:number;potentialRange?:PotentialRange;trait?:Trait|null;personality?:Personality};

const LABELS:[keyof Personality,string][]=[['professionalism','Profesyonellik'],['ambition','Hırs'],['temperament','Soğukkanlılık'],['loyalty','Sadakat'],['pressure','Baskıya dayanıklılık']];
const GOOD=new Set(['model','bigGame','loyal','driven','calm']),BAD=new Set(['hothead','lazy','mercenary','nervous']);
export const traitColor=(t?:Trait|null)=>!t?T.dim:GOOD.has(t.key)?T.green:BAD.has(t.key)?T.red:T.muted;

/** "Potansiyel 82" for own players, "Potansiyel 76–88" when it is a scout's estimate. */
export function potentialText(a:Scouted){
 const r=a.potentialRange;if(!r||r.exact||r.min===r.max)return 'Potansiyel '+(a.potential??'—');
 return 'Potansiyel '+r.min+'–'+r.max;
}

export function TraitBadge({trait}:{trait?:Trait|null}){
 if(!trait)return null;const color=traitColor(trait);
 return <View accessibilityLabel={'Karakter: '+trait.label} style={[s.badge,{borderColor:color}]}><Text style={[s.badgeText,{color}]}>{trait.label}</Text></View>;
}

/** Full profile for own players; the scout's view for everyone else. */
export function PersonalityPanel({a}:{a:Scouted}){
 if(a.personality)return <View style={s.panel}>
  <View style={s.head}><Text style={s.title}>Karakter</Text><TraitBadge trait={a.trait}/></View>
  {a.trait&&<Text style={s.note}>{a.trait.text}</Text>}
  {LABELS.map(([k,label])=>{const v=a.personality![k];return <View key={k} style={s.line}>
   <Text style={s.label}>{label}</Text><View style={{flex:1}}><Bar value={v*5} color={v>=15?T.green:v<=5?T.red:T.gold}/></View><Text style={s.value}>{v}</Text></View>})}
 </View>;
 return <View style={s.panel}>
  <View style={s.head}><Text style={s.title}>Scout raporu</Text>{a.trait?<TraitBadge trait={a.trait}/>:null}</View>
  <Text style={s.note}>{a.potentialRange&&!a.potentialRange.exact?potentialText(a)+'. Scout\'un ne kadar iyiyse aralık o kadar daralır.':potentialText(a)}</Text>
  <Text style={s.note}>{a.trait?a.trait.text:'Karakterini görmek için en az 50 yetenekli bir scout gerekir. Kadrona katılınca tüm profili görürsün.'}</Text>
 </View>;
}

const s=StyleSheet.create({
 panel:{gap:6,paddingVertical:8},
 head:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:8},
 title:{color:T.gold,fontSize:13,fontWeight:'900'},
 note:{color:T.muted,fontSize:12.5,lineHeight:18},
 line:{flexDirection:'row',alignItems:'center',gap:10},
 label:{width:140,color:T.text,fontSize:12.5,fontWeight:'700'},
 value:{width:22,textAlign:'right',color:T.text,fontSize:12.5,fontWeight:'900'},
 badge:{alignSelf:'flex-start',borderWidth:1,borderRadius:999,paddingHorizontal:9,paddingVertical:3},
 badgeText:{fontSize:11.5,fontWeight:'900'},
});
