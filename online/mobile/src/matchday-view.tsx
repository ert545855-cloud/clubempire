import React,{useState} from 'react';
import {View,Text,Pressable,StyleSheet} from 'react-native';
import Svg,{Rect,Path,Circle,G} from 'react-native-svg';
import {cash} from './treasury-view';

type Gate={level:number;capacity:number;seats:number;vip:number;crowd:number;tickets:number;boxes:number;shop:number;expenses:number;net:number;ticket:number;suite_price:number;support:number;fan_day:boolean};
export type DayData={estimate:Gate;history:{id:string;gate:Gate;home_score:number;away_score:number;finished_at:string}[];live:Gate|null};
type Policy=Pick<Gate,'ticket'|'suite_price'|'fan_day'>;
const mint='#58e6c0',gold='#f6ce89';
function Pill({title,on,go}:{title:string;on:boolean;go:()=>void}){
 return <Pressable accessibilityRole="button" accessibilityState={{selected:on}} onPress={go} style={[s.pill,on&&{borderColor:mint,backgroundColor:'#154046'}]}><Text style={[s.txt,{color:on?mint:'#b6cee6'}]}>{title}</Text></Pressable>
}
export function DayPanel({data,busy,save}:{data:DayData;busy:boolean;save:(v:Policy)=>void}){
 const g=data.estimate,[edit,set]=useState<Policy|null>(null),v=edit??g;
 const load=Math.round(g.crowd/g.capacity*100);
 return <View style={s.card}>
  <Text style={s.tag}>İÇ SAHA   /   MAÇ GÜNÜ</Text>
  <View style={s.line}><Text style={s.title}>Tribün yönetimi</Text><Text style={s.tag}>SV {g.level}</Text></View>
  <View style={s.line}>
   <View style={{width:'52%',height:114}}>
    <Svg width="100%" height="100%" viewBox="0 0 180 126">
     <Rect x="5" y="5" width="170" height="116" rx="43" fill="#253b58"/>
     {Array.from({length:44},(_,i)=>{
      const t=i*Math.PI/22,x=90+73*Math.cos(t),y=63+48*Math.sin(t);
      return <G key={i} transform={'translate('+x+' '+y+') rotate('+(i*360/44)+')'}><Rect x="-9" y="-2.4" width="18" height="4.8" rx="1" fill={i<Math.round(load*.44)?mint:'#4c6077'}/></G>
     })}
     <Rect x="47" y="36" width="86" height="54" rx="3" fill="#175847" stroke="#8ccbb4"/>
     <Path d="M90 36V90M47 49H59V77H47M133 49H121V77H133" stroke="#9cdcc2" fill="none"/>
     <Circle cx="90" cy="63" r="9" fill="none" stroke="#9cdcc2"/>
    </Svg>
   </View>
   <View style={{flex:1,gap:5}}><Text style={s.small}>Beklenen doluluk</Text><Text style={[s.title,{color:mint}]}>%{load}</Text><Text style={s.txt}>{g.crowd} / {g.capacity}</Text><Text style={s.small}>VIP · {g.vip} kişi</Text></View>
  </View>
  <View style={s.line}><Text style={s.txt}>Taraftar desteği</Text><Text style={s.tag}>{g.support} / 100</Text></View>
  <View style={{height:6,borderRadius:4,backgroundColor:'#2b4668'}}><View style={{backgroundColor:gold,height:6,borderRadius:4,width:(g.support+'%') as `${number}%`}}/></View>
  <Text style={s.tag}>KAYITLI TARİFEYLE TAHMİN</Text>
  {(['tickets','boxes','shop','expenses','net'] as const).map((k,i)=><View style={s.line} key={k}><Text style={s.small}>{['Biletler','VIP localar','Mağaza','Masraflar','Net maç geliri'][i]}</Text><Text style={[s.txt,{color:i===4?mint:i===3?'#ffad96':'#eaf1ff'}]}>{cash((i===3?-1:1)*g[k])}</Text></View>)}
  <Text style={s.txt}>Bilet fiyatı</Text>
  <View style={s.tabs}>{[20,40,70,100,150].map(n=><Pill key={n} title={n+' ₺'} on={v.ticket===n} go={()=>set({...v,ticket:n})}/>)}</View>
  <Text style={s.txt}>VIP loca fiyatı</Text>
  <View style={s.tabs}>{[150,250,500,900].map(n=><Pill key={n} title={n+' ₺'} on={v.suite_price===n} go={()=>set({...v,suite_price:n})}/>)}</View>
  <Pill title={'Taraftar günü · '+(v.fan_day?'Açık':'Kapalı')} on={v.fan_day} go={()=>set({...v,fan_day:!v.fan_day})}/>
  <Text style={s.small}>Taraftar günü talebi ve mağaza satışını artırır. Ek etkinlik gideri oluşur. Kapasite için Tesisler’den arenayı büyüt.</Text>
  <Pressable accessibilityRole="button" disabled={busy||!edit} style={[s.save,{opacity:(busy||!edit)?0.55:1}]} onPress={()=>save({ticket:v.ticket,suite_price:v.suite_price,fan_day:v.fan_day})}><Text style={{color:'#0d1a30',fontWeight:'900'}}>Tarifeyi kaydet</Text></Pressable>
  {data.live&&<Text style={s.small}>Devam eden maçta {data.live.crowd} kişi var. Değişiklikler sonraki iç saha maçına uygulanır.</Text>}
  <Text style={s.tag}>SON İÇ SAHA MAÇLARI</Text>
  {data.history.length===0?<Text style={s.small}>Henüz tamamlanan lig maçı yok.</Text>:data.history.map(m=><View key={m.id} style={s.line}><Text style={s.txt}>{m.home_score} – {m.away_score}</Text><Text style={s.small}>{m.gate.crowd} seyirci</Text><Text style={s.txt}>{cash(m.gate.net)}</Text></View>)}
 </View>
}
export type Terms={days:number;agent:string;signing:string;daily:string;total:string};
export function AgentPanel({options,choose,busy}:{options:Terms[];choose:(o:Terms)=>void;busy:boolean}){
 const [day,select]=useState(90),o=options.find(x=>x.days===day)!;
 return <View style={s.card}>
  <Text style={s.tag}>MENAJER   /   DOĞRUDAN TRANSFER</Text>
  <View style={s.tabs}>{options.map(x=><Pill key={x.days} title={x.days+' gün'} on={day===x.days} go={()=>select(x.days)}/>)}</View>
  {(['agent','signing','daily','total'] as const).map((k,i)=><View key={k} style={s.line}><Text style={s.small}>{['Menajer komisyonu','İmza parası','Günlük maaş','Peşin toplam'][i]}</Text><Text style={[s.txt,i===3&&{color:mint}]}>{cash(o[k])}</Text></View>)}
  <Pressable accessibilityRole="button" style={s.save} disabled={busy} onPress={()=>choose(o)}><Text style={{fontWeight:'900',color:'#0d1a30'}}>Transferi incele</Text></Pressable>
 </View>
}
const s=StyleSheet.create({
 card:{backgroundColor:'#0d1d34',borderRadius:18,padding:14,borderWidth:1,borderColor:'#2b4668',gap:11},
 tag:{fontSize:11,fontWeight:'900',color:gold,letterSpacing:1.1},
 title:{fontSize:21,fontWeight:'900',color:'#f0f5ff'},line:{flexDirection:'row',justifyContent:'space-between',alignItems:'center',gap:7,flexWrap:'wrap'},
 small:{fontSize:12,lineHeight:17,color:'#b5c9dc'},txt:{fontSize:13,fontWeight:'800',color:'#eff6ff'},
 tabs:{flexDirection:'row',gap:5,flexWrap:'wrap'},pill:{borderRadius:9,paddingVertical:10,paddingHorizontal:8,alignItems:'center',borderWidth:1,borderColor:'#37536e',backgroundColor:'#142942'},
 save:{backgroundColor:gold,borderRadius:10,alignItems:'center',paddingVertical:13}
});
