// Rivalries in the game: a strip on the next-match card and a "Rakipler" card on the club screen.
import React,{useCallback,useEffect,useState} from 'react';
import {ActivityIndicator,Pressable,StyleSheet,Text,View} from 'react-native';
import {Bar,Icon,Panel,SectionHead,T} from './ui-kit';
import {CrestView,defaultCrest,type Crest} from './club-identity';

type Request=<R>(path:string,token:string,body?:object)=>Promise<R>;
export type RivalSummary={heat:number;label:string;derby:boolean;wins:number;draws:number;losses:number};
type Rival=RivalSummary&{opponent:{id:string;name:string;crest:Crest|null;human:boolean};meetings:number;goalsFor:number;goalsAgainst:number;lastResult:{home:string;homeScore:number;awayScore:number;late?:boolean}|null;biggest:{margin:number;winner:string;homeScore:number;awayScore:number}|null};
type History={id:string;home_id:string;away_id:string;home_name:string;away_name:string;home_score:number;away_score:number;finished_at:string};

export const heatColor=(heat:number)=>heat>=85?'#ff5a4f':heat>=60?'#ff8a3d':heat>=25?T.gold:T.dim;
const record=(r:RivalSummary)=>r.wins+'G '+r.draws+'B '+r.losses+'M';

/** Under the next-match card: only shown once a fixture has real history. */
export function RivalryStrip({rival}:{rival?:RivalSummary|null}){
 if(!rival||rival.heat<25)return null;
 const color=heatColor(rival.heat);
 return <View accessibilityLabel={rival.label+', rekabet ateşi '+Math.round(rival.heat)} style={[s.strip,{borderColor:color}]}>
  <Icon name="bolt" size={16} color={color}/>
  <Text style={[s.stripLabel,{color}]}>{rival.derby?'DERBİ':rival.label.toUpperCase()}</Text>
  <Text style={s.stripText} numberOfLines={1}>Ateş {Math.round(rival.heat)} · {record(rival)}{rival.derby?' · Tribünler dolacak':''}</Text>
 </View>;
}

export function RivalsCard({sport,token,request,clubId}:{sport:string;token:string;request:Request;clubId:string}){
 const [rivals,setRivals]=useState<Rival[]|null>(null),[error,setError]=useState(''),[open,setOpen]=useState<string|null>(null),[history,setHistory]=useState<Record<string,History[]>>({});
 const load=useCallback(async()=>{try{const d=await request<{rivals:Rival[]}>('/rivalries/'+sport,token);setRivals(d.rivals);setError('')}catch(e){setError(e instanceof Error?e.message:'Rakipler alınamadı')}},[sport,token,request]);
 useEffect(()=>{setRivals(null);setOpen(null);void load()},[load]);
 const toggle=async(id:string)=>{if(open===id){setOpen(null);return}setOpen(id);if(history[id])return;
  try{const d=await request<{history:History[]}>('/rivalries/'+sport+'/'+id,token);setHistory(h=>({...h,[id]:d.history}))}catch{setHistory(h=>({...h,[id]:[]}))}};
 return <Panel>
  <SectionHead icon="bolt" title="Rakipler" detail={rivals?.some(r=>r.derby)?'Derbi var':undefined}/>
  {error?<Text style={s.muted}>{error}</Text>:!rivals?<ActivityIndicator color={T.gold}/>:!rivals.length?
   <Text style={s.muted}>Henüz bir rekabet yok. Aynı rakiple oynadıkça, özellikle çekişmeli, kırmızı kartlı ve son dakika golü olan maçlarda rekabet ateşi yükselir. 60'ı geçince maç derbi olur: tribün dolar, sonuç moral ve taraftarı çok daha fazla etkiler.</Text>:
   rivals.slice(0,5).map(r=>{const color=heatColor(r.heat),h=history[r.opponent.id],last=r.lastResult;
    const lastText=last?(last.home===clubId?last.homeScore+' - '+last.awayScore:last.awayScore+' - '+last.homeScore)+(last.late?' · son dakika':''):'';
    return <View key={r.opponent.id} style={s.rival}>
     <Pressable accessibilityRole="button" accessibilityState={{expanded:open===r.opponent.id}} onPress={()=>void toggle(r.opponent.id)} style={s.rivalHead}>
      <CrestView crest={r.opponent.crest??defaultCrest(r.opponent.name)} size={38}/>
      <View style={{flex:1,gap:4}}>
       <View style={s.rowBetween}><Text style={s.name} numberOfLines={1}>{r.opponent.name}</Text><Text style={[s.label,{color}]}>{r.label}</Text></View>
       <Bar value={r.heat} color={color}/>
       <Text style={s.muted}>{r.meetings} maç · {record(r)} · Gol {r.goalsFor}-{r.goalsAgainst}{lastText?' · Son: '+lastText:''}</Text>
      </View>
     </Pressable>
     {open===r.opponent.id&&<View style={s.history}>
      {!h?<ActivityIndicator color={T.gold}/>:!h.length?<Text style={s.muted}>Lig maçı geçmişi bulunamadı.</Text>:h.map(m=>{const home=m.home_id===clubId,mine=home?m.home_score:m.away_score,theirs=home?m.away_score:m.home_score,res=mine>theirs?'G':mine===theirs?'B':'M';
       return <View key={m.id} style={s.historyRow}><Text style={[s.badge,{backgroundColor:res==='G'?T.green:res==='B'?T.dim:T.red}]}>{res}</Text><Text style={s.historyText} numberOfLines={1}>{m.home_name} {m.home_score}-{m.away_score} {m.away_name}</Text><Text style={s.muted}>{new Date(m.finished_at).toLocaleDateString('tr-TR',{day:'numeric',month:'short'})}</Text></View>})}
      {r.biggest&&<Text style={s.muted}>En farklı sonuç: {r.biggest.homeScore}-{r.biggest.awayScore} ({r.biggest.winner===clubId?'senin lehine':'rakip lehine'})</Text>}
     </View>}
    </View>})}
 </Panel>;
}

const s=StyleSheet.create({
 strip:{flexDirection:'row',alignItems:'center',gap:8,marginTop:10,paddingHorizontal:12,paddingVertical:8,borderRadius:10,borderWidth:1,backgroundColor:'rgba(255,120,60,.08)'},
 stripLabel:{fontSize:12,fontWeight:'900',letterSpacing:.8},
 stripText:{flex:1,color:T.text,fontSize:12.5,fontWeight:'700'},
 muted:{color:T.muted,fontSize:12.5,lineHeight:18},
 rival:{borderTopWidth:1,borderColor:T.lineSoft,paddingVertical:10,gap:8},
 rivalHead:{flexDirection:'row',alignItems:'center',gap:12},
 rowBetween:{flexDirection:'row',justifyContent:'space-between',alignItems:'center',gap:8},
 name:{color:T.text,fontSize:15,fontWeight:'800',flexShrink:1},
 label:{fontSize:12,fontWeight:'900'},
 history:{gap:6,paddingLeft:50},
 historyRow:{flexDirection:'row',alignItems:'center',gap:8},
 badge:{color:'#06111f',fontSize:11,fontWeight:'900',width:20,textAlign:'center',borderRadius:5,overflow:'hidden',paddingVertical:2},
 historyText:{flex:1,color:T.text,fontSize:12.5},
});
