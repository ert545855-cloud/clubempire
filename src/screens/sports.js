import * as E from '../engine.js';
import { esc, money, btn, card, metric, metrics, hero } from '../ui/dom.js';
import { app } from '../ui/state.js';
import { formStrip } from '../ui/widgets.js';

export function sport() {
  const s = app.s;
  const sp = E.sports.find((x) => x.id === app.selected),
    t = s.teams[sp.id];
  return (
    '<div class="tabs">' +
    E.sports
      .map((x) => btn('sport', x.icon + ' ' + x.name, x.id, x.id === app.selected ? 'gold' : ''))
      .join('') +
    '</div>' +
    hero(sp.asset, sp.name, 'BRANŞ YÖNETİMİ') +
    (!t
      ? card(
          'Branş açılışı',
          '<p>Kuruluş bütçesi ' +
            money(sp.cost) +
            '. Yalnız sezon başında açılabilir.</p>' +
            btn('open', 'Branşı kur', sp.id, 'gold'),
        )
      : metrics(
          metric('Kadro gücü', E.strength(t), 'Ortalama performans'),
          metric('Teknik ekip', t.coach, 'Koç seviyesi'),
          metric('Galibiyet', t.wins, 'Kariyer toplamı'),
          metric('Kadro', t.roster.length + '/' + sp.max, 'Sporcu sayısı'),
        ) +
        teamOverview(sp, t) +
        (t.last
          ? card(
              'Son müsabaka',
              '<div class="score">' +
                esc(s.club) +
                ' <strong>' +
                t.last.us +
                ' : ' +
                t.last.them +
                '</strong> ' +
                esc(t.last.opponent) +
                '</div>' +
                btn('replay', 'Müsabaka özeti', sp.id, 'gold'),
            )
          : '') +
        card(
          'Branş bütçesi',
          '<p>Öncelik seviyesi: ' +
            (s.budgets?.[sp.id] || 0) +
            ' · Seviye başına 0,15 Mn €/hafta, +2 takım gücü.</p><div class="tabs">' +
            [0, 1, 2, 3]
              .map((n) => btn('budget', 'Seviye ' + n, n, (s.budgets?.[sp.id] || 0) === n ? 'gold' : ''))
              .join('') +
            '</div>',
        ) +
        '<div class="two">' +
        card(
          'Lig tablosu',
          '<div class="scroll"><table><thead><tr><th>#</th><th>Kulüp</th><th>O</th><th>G</th><th>AV</th><th>P</th></tr></thead><tbody>' +
            E.standings(t)
              .map(
                (r, i) =>
                  '<tr class="' +
                  (r.id === 'us' ? 'ours' : '') +
                  '"><td>' +
                  (i + 1) +
                  '</td><td>' +
                  esc(r.name) +
                  '</td><td>' +
                  r.p +
                  '</td><td>' +
                  r.w +
                  '</td><td>' +
                  (r.f - r.a) +
                  '</td><td>' +
                  r.pts +
                  '</td></tr>',
              )
              .join('') +
            '</tbody></table></div>',
        ) +
        card(
          'Transfer pazarı',
          '<p>Teknik ekip geliştirme: 2,5 Mn €</p>' +
            btn('coach', 'Koçu geliştir', sp.id) +
            s.market
              .filter((p) => p.sport === sp.id)
              .map(
                (p) =>
                  '<div class="line"><div><b>' +
                  esc(p.name) +
                  '</b><small>' +
                  p.age +
                  ' yaş · ' +
                  p.rating +
                  ' OVR · ' +
                  money(p.value) +
                  '</small></div>' +
                  btn('sign', 'Al', p.id) +
                  '</div>',
              )
              .join(''),
        ) +
        '</div>' +
        card(
          'Sporcu kadrosu',
          '<div class="roster">' +
            t.roster
              .map(
                (p) =>
                  '<div class="line"><div class="avatar">' +
                  esc(p.name[0]) +
                  '</div><div><b>' +
                  esc(p.name) +
                  '</b><small>' +
                  p.rating +
                  ' OVR · ' +
                  p.age +
                  ' yaş · ' +
                  (p.injury ? 'Sakat ' + p.injury + ' hf' : 'Kondisyon %' + (p.fitness ?? 90)) +
                  ' · ' +
                  money(p.wage) +
                  '/hf</small></div>' +
                  btn('sell', 'Sat', p.id) +
                  '</div>',
              )
              .join('') +
            '</div>',
        ))
  );
}
export function teamOverview(sp, t) {
  const s = app.s;
  const count = sp.min,
    roster = [...t.roster].sort((a, b) => b.rating - a.rating).slice(0, count),
    plan = t.plan || 'balanced';
  const rows =
    sp.id === 'football'
      ? [1, 4, 3, 3]
      : sp.id === 'basketball' || sp.id === 'esports' || sp.id === 'moba'
        ? [2, 1, 2]
        : [Math.ceil(count / 2), Math.floor(count / 2)];
  let k = 0;
  const field =
    '<div class="formation ' +
    (sp.id === 'football'
      ? 'football-field'
      : sp.id === 'esports' || sp.id === 'moba'
        ? 'fps-field'
        : 'court-field') +
    '">' +
    rows
      .map(
        (n, i) =>
          '<div class="formation-row">' +
          Array.from({ length: n }, () => {
            const p = roster[k++];
            return p
              ? '<div class="shirt"><b>' +
                  p.rating +
                  '</b><small>' +
                  esc(p.name.split(' ').at(-1)) +
                  '</small></div>'
              : '';
          }).join('') +
          '</div>',
      )
      .join('') +
    '</div>';
  return (
    '<div class="two">' +
    card('İlk kadro ve diziliş', field) +
    card(
      'Oyun planı',
      '<p>Teknik ekibe sportif öncelik bildir. Plan takım gücünü ve canlı futbol maçındaki riskleri etkiler.</p><div class="tabs">' +
        [
          ['balanced', 'Dengeli'],
          ['attack', 'Hücum'],
          ['defend', 'Savunma'],
        ]
          .map(([id, n]) => btn('plan', n, id, id === plan ? 'gold' : ''))
          .join('') +
        '</div><h3>Son 5 müsabaka</h3>' +
        formStrip(t) +
        '<p>Ortalama yaş: ' +
        (t.roster.reduce((a, p) => a + p.age, 0) / t.roster.length).toFixed(1) +
        ' · Haftalık ücret: ' +
        money(t.roster.reduce((a, p) => a + p.wage, 0)) +
        '</p>' +
        '<h3>Antrenman ve sağlık</h3><p>Moral %' +
        (t.morale ?? 65) +
        ' · Sakat ' +
        t.roster.filter((p) => p.injury).length +
        ' · Kondisyon %' +
        Math.round(t.roster.reduce((a, p) => a + (p.fitness ?? 90), 0) / t.roster.length) +
        '</p><div class="tabs">' +
        [
          ['rest', 'Dinlenme'],
          ['balanced', 'Dengeli'],
          ['intense', 'Yoğun'],
        ]
          .map(([id, n]) => btn('training', n, id, (t.training || 'balanced') === id ? 'gold' : ''))
          .join('') +
        '</div>' +
        btn('live', 'Canlı müsabaka', sp.id, 'gold') +
        ' ' +
        btn('transferSport', 'Transfer merkezi', sp.id) +
        ' ' +
        btn('academy', 'Akademiden yükselt · 0,3 Mn €', sp.id) +
        ' ' +
        btn('camp', 'Sezon öncesi kamp · 0,5 Mn €', sp.id),
    ) +
    '</div>'
  );
}
export function replay(id) {
  const s = app.s;
  const t = s.teams[id],
    sp = E.sports.find((x) => x.id === id);
  if (!t?.last) return;
  const d = document.createElement('dialog');
  d.className = 'replay';
  d.innerHTML =
    '<h2>' +
    sp.name +
    ' · Maç özeti</h2><div class="replay-field ' +
    (id === 'football' ? 'pitch' : ['esports', 'moba'].includes(id) ? 'arena-fps' : 'court') +
    '">' +
    Array.from(
      { length: 10 },
      (_, i) =>
        '<i style="--x:' + (12 + (i % 5) * 18) + '%;--y:' + (i < 5 ? 30 : 70) + '%;--i:' + i + '"></i>',
    ).join('') +
    '</div><div class="score">' +
    esc(s.club) +
    ' <strong>' +
    t.last.us +
    ' : ' +
    t.last.them +
    '</strong> ' +
    esc(t.last.opponent) +
    '</div><p>Simüle edilmiş sonucun görsel özeti; canlı pozisyon kaydı değildir.</p><button class="btn gold">Kapat</button>';
  document.body.append(d);
  d.querySelector('button').onclick = () => d.close();
  d.onclose = () => d.remove();
  d.showModal();
}
