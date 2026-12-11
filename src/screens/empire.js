import * as E from '../engine.js';
import { esc, money, btn, img, card, metric, metrics, hero } from '../ui/dom.js';
import { app } from '../ui/state.js';

export function competitions() {
  const s = app.s;
  const e = E.initEmpire(s);
  return (
    hero('trophy', 'Organizasyon merkezi', 'LİGLER VE KUPALAR') +
    metrics(
      metric('Futbol ligi', e.division + '. kademe', esc(e.region)),
      metric('Uluslararası kupa', e.international ? 'Katılım' : 'Hedef ilk 3', 'Son sezon'),
      metric('Basketbol play-off', e.playoff ? 'Katılım' : 'Hedef ilk 4', 'Son sezon'),
    ) +
    card(
      'Bölge seçimi',
      '<div class="tabs">' +
        ['Türkiye', 'Avrupa', 'Amerika', 'Asya']
          .map((x) => btn('region', x, x, x === e.region ? 'gold' : ''))
          .join('') +
        '</div><p>Bölge kariyer başlangıcında değiştirilebilir. Ligler kurgusal takımlar kullanır.</p>',
    ) +
    card(
      'Kupa ve turnuvalar',
      [
        ['national', 'Ulusal kupa'],
        ['international', 'Uluslararası kupa'],
        ['playoff', 'Basketbol play-off'],
        ['esportsCup', 'E-spor turnuvası'],
      ]
        .map(
          ([id, n]) =>
            '<div class="line"><div><b>' +
            n +
            '</b><small>' +
            (E.cupAvailable(s, id) ? 'Katılıma açık' : 'Katılım koşulları veya takvim bekleniyor') +
            '</small></div>' +
            (E.cupAvailable(s, id) ? btn('cup', 'Turnuvayı oyna', id, 'gold') : '') +
            '</div>',
        )
        .join(''),
    ) +
    card(
      'Turnuva geçmişi',
      e.cups
        .map(
          (c) =>
            '<div class="news"><b>' +
            esc(c.name) +
            ' · S' +
            c.season +
            (c.won ? ' 🏆' : '') +
            '</b>' +
            c.stages
              .map(
                (x, k) =>
                  '<p>' +
                  esc(x.round) +
                  ' · ' +
                  esc(x.opponent) +
                  ' · ' +
                  (x.us !== undefined
                    ? x.us +
                      '–' +
                      x.them +
                      (x.pens ? ' (pen. ' + x.pens[0] + '–' + x.pens[1] + ')' : '') +
                      ' · '
                    : '') +
                  (x.won ? 'Galibiyet' : 'Mağlubiyet') +
                  (x.report ? ' ' + btn('cupReport', 'Rapor', e.cups.indexOf(c) + ':' + k, 'ghost') : '') +
                  '</p>',
              )
              .join('') +
            '</div>',
        )
        .join('') || '<p>Henüz turnuva oynanmadı.</p>',
    )
  );
}
export function businessScreen() {
  const s = app.s;
  const e = E.initEmpire(s);
  return (
    hero('shop', 'Ticari yatırımlar', 'KULÜP ŞİRKETLERİ') +
    card(
      'Haftalık işletme getirisi',
      '<strong class="positive">' +
        money(E.businesses.reduce((a, b) => a + b.weekly * (e.businesses[b.id] || 0), 0)) +
        '</strong><p>Getiriler haftalık kulüp hesabına işlenir.</p>',
    ) +
    '<div class="facilities">' +
    E.businesses
      .map((b) => {
        const l = e.businesses[b.id] || 0;
        return (
          '<section class="card facility">' +
          img(b.asset, b.name) +
          '<div><h2>' +
          b.name +
          '</h2><small>Seviye ' +
          l +
          ' / 5 · ' +
          money(b.weekly * l) +
          '/hf</small><p>Sonraki yatırım ' +
          money(b.cost * (1 + l * 0.5)) +
          '</p>' +
          (l < 5 ? btn('commercial', 'Yatırım yap', b.id, 'gold') : 'Maksimum seviye') +
          '</div></section>'
        );
      })
      .join('') +
    '</div>'
  );
}
export function personalScreen() {
  const s = app.s;
  const e = E.initEmpire(s),
    p = e.personal;
  return (
    hero('boardroom', 'Başkanın kariyeri', 'KİŞİSEL HESAP') +
    metrics(
      metric('Kişisel kasa', money(p.cash), 'Kulüpten ayrı'),
      metric('Yaş', p.age, 'Kariyer yılı'),
      metric('İş bağlantıları', p.connections, '100 üzerinden'),
      metric('Dönem kazancı', money(p.termIncome), 'Kişisel gelir'),
    ) +
    card(
      'Kişisel mülk ve yatırımlar',
      E.personalAssets
        .map(
          (a) =>
            '<div class="line"><div><b>' +
            a.name +
            '</b><small>' +
            money(a.cost) +
            '</small></div>' +
            (p.assets[a.id]
              ? '<span class="positive">Sahipsin</span>'
              : btn('personalBuy', 'Satın al', a.id, 'gold')) +
            '</div>',
        )
        .join(''),
    ) +
    card(
      'İş dünyası ve federasyon',
      '<p>İş bağlantıları federasyon adaylığını etkiler. Kulüp kasası kullanılmaz.</p>' +
        btn('network', 'İş buluşması · 0,1 Mn €', '', 'gold') +
        ' ' +
        (e.federation
          ? '<b class="positive">Federasyon yönetimindesin</b>'
          : btn('federation', 'Federasyon adaylığı')),
    )
  );
}
