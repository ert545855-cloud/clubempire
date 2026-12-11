import type {ImageSourcePropType} from 'react-native';
const portraits:ImageSourcePropType[]=[require('../assets/portraits/athlete-0.jpg'),require('../assets/portraits/athlete-1.jpg'),require('../assets/portraits/athlete-2.jpg'),require('../assets/portraits/athlete-3.jpg'),require('../assets/portraits/athlete-4.jpg'),require('../assets/portraits/athlete-5.jpg'),require('../assets/portraits/athlete-6.jpg'),require('../assets/portraits/athlete-7.jpg'),require('../assets/portraits/athlete-8.jpg'),require('../assets/portraits/athlete-9.jpg'),require('../assets/portraits/athlete-10.jpg'),require('../assets/portraits/athlete-11.jpg')];
export function athletePortrait(id:string,sport:string){
 let hash=2166136261;for(let i=0;i<id.length;i++)hash=Math.imul(hash^id.charCodeAt(i),16777619);
 const [offset,count]=sport==='basketball'?[4,4]:sport==='esports'?[8,2]:sport==='boxing'?[10,2]:[0,4];
 return portraits[offset+((hash>>>0)%count)];
}
