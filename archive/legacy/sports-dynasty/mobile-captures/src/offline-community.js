// Local-only sports media and cosmetic progression, saved with the career.
export function localSocial(s){
 s.localSocial??={posts:[],gold:0,xp:0,claims:{},owned:[],next:1};
 return s.localSocial;
}
export function publishLocal(s,body,type='press',options=[]){
 const d=localSocial(s),text=String(body).trim();
 if(!text||text.length>280)throw Error('1–280 karakter yaz.');
 if(!['press','journalism','poll'].includes(type))throw Error('Geçersiz tür.');
 if(d.posts.filter(p=>p.season===s.season&&p.week===s.week).length>=4)throw Error('Bu oyun haftasında en fazla dört gönderi.');
 const opts=options.map(x=>String(x).trim());
 if(type==='poll'&&(opts.length!==2||opts.some(x=>!x||x.length>60)||opts[0]===opts[1]))throw Error('İki farklı anket seçeneği gir.');
 if(type==='journalism'&&!(s.facilities.media>0))throw Error('Önce medya stüdyosunu aç.');
 // Virtual supporters only, not real users.
 const reach=Math.min(5000,Math.max(10,Math.floor(s.fans*(0.003+s.reputation/20000))));
 const a=Math.round(reach*(.40+Math.min(20,Math.max(0,s.support))/100));
 d.posts.unshift({id:d.next++,body:text,type,season:s.season,week:s.week,reach,options:type==='poll'?opts:[],votes:type==='poll'?[a,reach-a]:[]});
 d.posts=d.posts.slice(0,60);
 return d.posts[0];
}
export function localMissions(s){
 const d=localSocial(s),key=s.season+':'+s.week;
 return [{id:'press:'+key,title:'Haftanın paylaşımı',done:d.posts.some(p=>p.season===s.season&&p.week===s.week),gold:10},{id:'branch',title:'İki spor branşı',done:Object.keys(s.teams).length>=2,gold:25},{id:'media',title:'Medya stüdyosu',done:s.facilities.media>=2,gold:25},{id:'fans',title:'50 bin taraftar',done:s.fans>=50000,gold:50}].map(m=>({...m,claimed:!!d.claims[m.id]}));
}
export function claimLocal(s,id){
 const d=localSocial(s),m=localMissions(s).find(x=>x.id===id);
 if(!m||!m.done||m.claimed)throw Error('Ödül alınamaz.');
 d.claims[id]=true;d.gold+=m.gold;d.xp+=m.gold;
}
export const localShop=[{id:'gold',name:'Altın yönetici rozeti',cost:25},{id:'premium',name:'Dynasty Premium kozmetik',cost:75},{id:'season',name:'Sezon kartı',cost:100}];
export function buyLocal(s,id){
 const d=localSocial(s),i=localShop.find(x=>x.id===id);
 if(!i||d.owned.includes(id)||d.gold<i.cost)throw Error('Satın alma mümkün değil.');
 d.gold-=i.cost;d.owned.push(id);
}
export function mediaBonus(s){const d=localSocial(s);return Math.min(.20,d.posts.filter(p=>p.season===s.season&&p.week>=s.week-4).length*.02)}
