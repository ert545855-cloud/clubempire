// Club identity: crest (shape, emblem, colours, initials) and kits, drawn as original vector art.
import React from 'react';
import Svg,{Circle,ClipPath,Defs,G,Line,Path,Polygon,Rect,Text as SvgText} from 'react-native-svg';

export type Crest={shape:string;icon:string;primary:string;secondary:string;accent:string;initials:string;pattern:string};
export type KitSide={pattern:string;primary:string;secondary:string;shorts:string};
export type Kit={home:KitSide;away:KitSide};

export const PALETTE=['#0b0b0f','#f4f4f2','#c8102e','#7a1020','#f28c1b','#f2c230','#1f9d55','#0f5132','#1e5aa8','#0b2a5b','#5bc0eb','#6b2fa3','#d4af37','#8a8d93','#7b4a2a','#e94f8a'];
export const SHAPES:{key:string;name:string}[]=[{key:'shield',name:'Kalkan'},{key:'round',name:'Yuvarlak'},{key:'classic',name:'Klasik'},{key:'diamond',name:'Elmas'},{key:'modern',name:'Modern'}];
export const ICONS:{key:string;name:string}[]=[{key:'none',name:'Yok'},{key:'star',name:'Yıldız'},{key:'crown',name:'Taç'},{key:'ball',name:'Top'},{key:'bolt',name:'Şimşek'},{key:'tower',name:'Kule'},{key:'anchor',name:'Çapa'},{key:'wave',name:'Dalga'},{key:'wing',name:'Kanat'},{key:'leaf',name:'Yaprak'}];
export const CREST_PATTERNS:{key:string;name:string}[]=[{key:'plain',name:'Düz'},{key:'vertical',name:'Dikey şerit'},{key:'diagonal',name:'Çapraz'},{key:'half',name:'İki renk'},{key:'band',name:'Kuşak'}];
export const KIT_PATTERNS:{key:string;name:string}[]=[{key:'plain',name:'Düz'},{key:'stripes',name:'Çubuklu'},{key:'hoops',name:'Yatay çizgili'},{key:'halves',name:'İki renk'},{key:'sash',name:'Çapraz kuşak'},{key:'pinstripes',name:'İnce çubuk'}];

/** Every club gets a distinct crest and kit from its name until the president designs his own. */
export function hashOf(s:string){let h=2166136261;for(const ch of s){h^=ch.charCodeAt(0);h=Math.imul(h,16777619)}return h>>>0}
export function initialsOf(name:string){const words=name.replace(/\[AI\]/g,'').trim().split(/\s+/).filter(Boolean);return (words.length>1?words.slice(0,3).map(w=>w[0]):[...(words[0]??'K').slice(0,2)]).join('').toLocaleUpperCase('tr-TR')}
export function defaultCrest(name:string):Crest{
 const h=hashOf(name),p=PALETTE[2+h%14];let s=PALETTE[(h>>>4)%PALETTE.length];if(s===p)s=PALETTE[1];
 return {shape:SHAPES[(h>>>8)%SHAPES.length].key,icon:ICONS[1+(h>>>11)%(ICONS.length-1)].key,primary:p,secondary:s,accent:'#d4af37',initials:initialsOf(name),pattern:CREST_PATTERNS[(h>>>14)%CREST_PATTERNS.length].key};
}
export function defaultKit(name:string):Kit{
 const c=defaultCrest(name),h=hashOf(name);
 return {home:{pattern:KIT_PATTERNS[h%KIT_PATTERNS.length].key,primary:c.primary,secondary:c.secondary,shorts:c.secondary},away:{pattern:'plain',primary:c.secondary===PALETTE[1]?PALETTE[0]:PALETTE[1],secondary:c.primary,shorts:c.primary}};
}
/** Readable text colour on a background. */
export function onColor(hex:string){const n=parseInt(hex.slice(1),16),r=n>>16,g=(n>>8)&255,b=n&255;return (r*299+g*587+b*114)/1000>150?'#0b0b0f':'#ffffff'}
/** Away kit when the home kits of two clubs look alike, so dots on the pitch stay apart. */
export function colorDistance(a:string,b:string){const x=parseInt(a.slice(1),16),y=parseInt(b.slice(1),16);return Math.hypot((x>>16)-(y>>16),((x>>8)&255)-((y>>8)&255),(x&255)-(y&255))}
export function matchColors(home:Kit,away:Kit){const awayKit=colorDistance(home.home.primary,away.home.primary)<110?away.away:away.home;return {home:home.home,away:awayKit}}

const OUTLINES:Record<string,string>={
 shield:'M50 4 L92 16 L90 58 C86 82 68 94 50 100 C32 94 14 82 10 58 L8 16 Z',
 classic:'M8 6 L92 6 L92 52 C92 78 72 94 50 100 C28 94 8 78 8 52 Z',
 diamond:'M50 2 L96 50 L50 100 L4 50 Z',
 modern:'M14 4 L86 4 L96 30 L80 96 L20 96 L4 30 Z',
};
function Emblem({icon,color}:{icon:string;color:string}){
 const p={fill:color};
 switch(icon){
  case 'star':return <Polygon {...p} points="50,26 56,42 73,42 59,52 64,68 50,58 36,68 41,52 27,42 44,42"/>;
  case 'crown':return <Path {...p} d="M28 64 L28 40 L39 50 L50 32 L61 50 L72 40 L72 64 Z M28 67 H72 V72 H28 Z"/>;
  case 'ball':return <G><Circle cx={50} cy={50} r={19} fill="#ffffff" stroke={color} strokeWidth={3}/><Polygon fill={color} points="50,41 58,47 55,57 45,57 42,47"/><Line x1={50} y1={41} x2={50} y2={31} stroke={color} strokeWidth={2.5}/><Line x1={58} y1={47} x2={67} y2={44} stroke={color} strokeWidth={2.5}/><Line x1={42} y1={47} x2={33} y2={44} stroke={color} strokeWidth={2.5}/><Line x1={55} y1={57} x2={61} y2={65} stroke={color} strokeWidth={2.5}/><Line x1={45} y1={57} x2={39} y2={65} stroke={color} strokeWidth={2.5}/></G>;
  case 'bolt':return <Polygon {...p} points="55,26 34,54 48,54 43,74 66,44 52,44"/>;
  case 'tower':return <Path {...p} d="M34 72 V44 H38 V38 H43 V44 H47 V38 H53 V44 H57 V38 H62 V44 H66 V72 H56 V60 C56 54 44 54 44 60 V72 Z"/>;
  case 'anchor':return <G fill="none" stroke={color} strokeWidth={4.5} strokeLinecap="round"><Circle cx={50} cy={33} r={5}/><Line x1={50} y1={38} x2={50} y2={72}/><Line x1={39} y1={46} x2={61} y2={46}/><Path d="M32 60 C34 70 44 74 50 74 C56 74 66 70 68 60"/></G>;
  case 'wave':return <G fill="none" stroke={color} strokeWidth={4.5} strokeLinecap="round"><Path d="M28 44 C34 38 40 38 46 44 S58 50 64 44 S72 40 74 42"/><Path d="M28 56 C34 50 40 50 46 56 S58 62 64 56 S72 52 74 54"/><Path d="M28 68 C34 62 40 62 46 68 S58 74 64 68"/></G>;
  case 'wing':return <Path {...p} d="M30 66 C30 46 44 32 70 30 C62 36 60 40 60 42 C66 40 70 41 72 42 C64 46 62 49 62 51 C66 50 69 51 70 52 C60 58 46 62 30 66 Z"/>;
  case 'leaf':return <G><Path {...p} d="M50 28 C66 38 70 56 50 74 C30 56 34 38 50 28 Z"/><Line x1={50} y1={34} x2={50} y2={72} stroke="#ffffff" strokeOpacity={0.6} strokeWidth={2}/></G>;
  default:return null;
 }
}
export function CrestView({crest,size=48}:{crest:Crest;size?:number}){
 const id='c'+hashOf(JSON.stringify(crest)).toString(36),round=crest.shape==='round';
 const clip=round?<Circle cx={50} cy={50} r={47}/>:<Path d={OUTLINES[crest.shape]??OUTLINES.shield}/>;
 const text=onColor(crest.primary),hasIcon=crest.icon!=='none';
 // Busy backgrounds (stripes, diagonals) get a medallion behind the emblem so it stays readable.
 const busy=crest.pattern==='vertical'||crest.pattern==='diagonal';
 const label=crest.pattern==='band'&&hasIcon?onColor(crest.secondary):text;
 return <Svg width={size} height={size} viewBox="0 0 100 104" accessibilityLabel="Kulüp arması">
  <Defs><ClipPath id={id}>{clip}</ClipPath></Defs>
  <G clipPath={`url(#${id})`}>
   <Rect x={0} y={0} width={100} height={104} fill={crest.primary}/>
   {crest.pattern==='vertical'&&[18,42,66].map(x=><Rect key={x} x={x} y={0} width={12} height={104} fill={crest.secondary}/>)}
   {crest.pattern==='diagonal'&&<Polygon points="0,30 30,0 50,0 0,50" fill={crest.secondary}/>}
   {crest.pattern==='diagonal'&&<Polygon points="50,104 100,54 100,74 70,104" fill={crest.secondary}/>}
   {crest.pattern==='half'&&<Rect x={50} y={0} width={50} height={104} fill={crest.secondary}/>}
   {crest.pattern==='band'&&<Rect x={0} y={hasIcon?74:40} width={100} height={hasIcon?14:22} fill={crest.secondary}/>}
   {hasIcon&&busy&&<Circle cx={50} cy={50} r={25} fill={crest.primary} stroke={crest.accent} strokeWidth={2.5}/>}
   {hasIcon&&<Emblem icon={crest.icon} color={crest.pattern==='half'?crest.accent:crest.secondary===crest.primary?text:crest.secondary}/>}
   {!!crest.initials&&[true,false].map(outline=><SvgText key={String(outline)} x={50} y={hasIcon?(crest.shape==='diamond'?84:90):60} fontSize={hasIcon?(crest.initials.length>3?11:13):(crest.initials.length>3?22:28)} fontWeight="900" fill={label} stroke={outline?onColor(label)==='#ffffff'?'#ffffff':'#0b0b0f':'none'} strokeWidth={outline?3:0} strokeLinejoin="round" textAnchor="middle" letterSpacing={1}>{crest.initials}</SvgText>)}
  </G>
  {round?<Circle cx={50} cy={50} r={47} fill="none" stroke={crest.accent} strokeWidth={4}/>:<Path d={OUTLINES[crest.shape]??OUTLINES.shield} fill="none" stroke={crest.accent} strokeWidth={4}/>}
 </Svg>;
}

const SHIRT='M30 8 L42 4 C44 10 56 10 58 4 L70 8 L92 22 L84 38 L74 32 L74 92 L26 92 L26 32 L16 38 L8 22 Z';
export function KitView({kit,size=64,number}:{kit:KitSide;size?:number;number?:string}){
 const id='k'+hashOf(JSON.stringify(kit)).toString(36);
 return <Svg width={size} height={size*1.25} viewBox="0 0 100 125" accessibilityLabel="Forma">
  <Defs><ClipPath id={id}><Path d={SHIRT}/></ClipPath></Defs>
  <G clipPath={`url(#${id})`}>
   <Rect x={0} y={0} width={100} height={100} fill={kit.primary}/>
   {kit.pattern==='stripes'&&[30,46,62].map(x=><Rect key={x} x={x} y={0} width={8} height={100} fill={kit.secondary}/>)}
   {kit.pattern==='pinstripes'&&[28,36,44,52,60,68].map(x=><Rect key={x} x={x} y={0} width={2.2} height={100} fill={kit.secondary}/>)}
   {kit.pattern==='hoops'&&[28,48,68].map(y=><Rect key={y} x={0} y={y} width={100} height={10} fill={kit.secondary}/>)}
   {kit.pattern==='halves'&&<Rect x={50} y={0} width={50} height={100} fill={kit.secondary}/>}
   {kit.pattern==='sash'&&<Polygon points="20,20 34,10 84,80 70,92" fill={kit.secondary}/>}
  </G>
  <Path d={SHIRT} fill="none" stroke="#00000055" strokeWidth={2}/>
  <Path d="M42 4 C44 12 56 12 58 4" fill="none" stroke={kit.secondary} strokeWidth={3}/>
  {!!number&&(()=>{const fill=onColor(kit.pattern==='halves'?kit.secondary:kit.primary);return [true,false].map(o=><SvgText key={String(o)} x={50} y={62} fontSize={22} fontWeight="900" fill={fill} stroke={o?(fill==='#ffffff'?'#0b0b0f':'#ffffff'):'none'} strokeWidth={o?3:0} strokeLinejoin="round" textAnchor="middle">{number}</SvgText>)})()}
  <Path d="M26 94 L74 94 L76 122 L54 122 L50 108 L46 122 L24 122 Z" fill={kit.shorts} stroke="#00000055" strokeWidth={2}/>
 </Svg>;
}
