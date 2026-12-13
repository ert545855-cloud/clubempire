import {app} from '../ui/state.js';
import {esc,card,btn,metric,metrics} from '../ui/dom.js';
import {localSocial,localMissions,localShop,mediaBonus} from '../offline-community.js';
export function offlineCommunity(){
 const s=app.s,d=localSocial(s);
 const official=(s.news||[]).slice(0,35).map(n=>'<div class="news"><small>RESMÎ OYUN HABERİ · S'+n.season+' H'+n.week+'</small><p>'+esc(n.msg)+'</p></div>').join('');
 return '<div class="hero"><img src="./assets/dynasty/office.jpg" alt=""><div><small>DYNASTY CONNECT · ÇEVRİMDIŞI</small><h2>Medya ve taraftar merkezi</h2></div></div>'+
 '<p>Bu tek kişilik kariyerde haberler oyun içinden, taraftar tepkileri simülasyondan gelir. Gerçek kullanıcılar, canlı ses ve çevrimiçi paylaşım yoktur.</p>'+
 metrics(metric('Altın',d.gold,'Oyun ödülü'),metric('XP',d.xp,'Görev deneyimi'),metric('Sponsor etkisi','%'+Math.round(mediaBonus(s)*100),'Yeni anlaşma bonusu'))+
 '<div class="two">'+card('Basın merkezi','<label>Tür<select id="local-post-type"><option value="press">Basın açıklaması</option><option value="journalism">Spor gazeteciliği</option><option value="poll">Taraftar anketi</option></select></label><label>Gönderi<textarea id="local-post-body" maxlength="280" placeholder="Kulübünden haberler"></textarea></label><label>Anket için iki seçenek<input id="local-option-a" maxlength="60" placeholder="Birinci seçenek"><input id="local-option-b" maxlength="60" placeholder="İkinci seçenek"></label>'+btn('localPost','Yayımla','','gold')+
 d.posts.map(p=>'<div class="news"><small>'+({press:'BASIN',journalism:'MEDYA',poll:'ANKET'}[p.type]||'GÖNDERİ')+' · S'+p.season+' H'+p.week+'</small><p>'+esc(p.body)+'</p><small>'+p.reach+' sanal taraftar erişimi</small>'+p.options.map((o,i)=>'<p>'+esc(o)+' · '+p.votes[i]+' sanal oy</p>').join('')+'</div>').join(''))+card('Otomatik maç ve transfer gündemi',official||'<p>Henüz haber yok.</p>')+'</div>'+
 '<div class="two">'+card('Kariyer görevleri',localMissions(s).map(m=>'<div class="line"><div><b>'+esc(m.title)+'</b><small>'+m.gold+' altın / XP</small></div>'+(m.claimed?'Alındı':m.done?btn('localClaim','Ödülü al',m.id,'gold'):'Bekliyor')+'</div>').join(''))+
 card('Kozmetik mağaza',localShop.map(i=>'<div class="line"><div><b>'+esc(i.name)+'</b><small>'+i.cost+' altın</small></div>'+(d.owned.includes(i.id)?'Sahipsin':btn('localBuy','Satın al',i.id,'gold'))+'</div>').join('')+'<p>Gerçek para kullanılmaz. Sezon kartı: '+(d.owned.includes('season')?[20,50,100,150,220].map((xp,i)=>' '+(d.xp>=xp?'✓':'○')+' '+(i+1)+'. basamak ('+xp+' XP)').join(' · '):'Kilitli')+'</p>')+'</div>';
}
