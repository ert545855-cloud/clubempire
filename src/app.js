import * as E from './engine.js';
import { mountScene } from './scene.js';
import { matchAudio } from './audio.js';
const root = document.querySelector('#app'),
  KEY = 'clubempire-v1',
  esc = (v) =>
    String(v ?? '').replace(
      /[&<>"']/g,
      (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
    ),
  money = (v) => new Intl.NumberFormat('tr-TR', { maximumFractionDigits: 2 }).format(v) + ' Mn €';
let s = null,
  page = 'home',
  selected = 'football',
  message = '',
  marketQuery = '',
  marketOnly = false,
  marketPlayer = '';
try {
  const p = JSON.parse(localStorage.getItem(KEY));
  if (p?.version === 1 && p.teams && p.facilities) s = E.migrate(p);
} catch {}
const save = () => {
    try {
      localStorage.setItem(KEY, JSON.stringify(s));
    } catch {
      message = 'Cihaz kaydı başarısız.';
    }
  },
  btn = (a, t, id = '', cls = '') =>
    '<button class="btn ' + cls + '" data-action="' + a + '" data-id="' + esc(id) + '">' + t + '</button>',
  img = (id, alt = '') => '<img src="./assets/' + id + '.svg" alt="' + esc(alt) + '">',
  card = (t, b) => '<section class="card"><h2>' + t + '</h2>' + b + '</section>',
  metric = (t, v, d) =>
    '<div class="metric"><small>' + t + '</small><strong>' + v + '</strong><small>' + d + '</small></div>',
  metrics = (...m) => '<div class="metrics">' + m.join('') + '</div>',
  hero = (id, t, d) =>
    '<div class="hero">' +
    img(id, t) +
    '<div><small>CLUB EMPIRE / ' +
    d +
    '</small><h2>' +
    t +
    '</h2></div></div>';
const nav = [
  ['home', '⌂', 'Merkez'],
  ['sports', '⚽', 'Branşlar'],
  ['finance', '€', 'Finans'],
  ['campus', '▧', 'Tesisler'],
  ['transfers', '⇄', 'Transfer'],
  ['board', '♜', 'Yönetim'],
  ['goals', '★', 'Hedefler'],
  ['honors', '🏆', 'Kupalar'],
  ['competitions', '◎', 'Turnuva'],
  ['business', '▥', 'Yatırım'],
  ['personal', '♟', 'Başkan'],
];
function start() {
  root.innerHTML =
    '<div class="start">' +
    img('stadium') +
    '<form id="new">' +
    img('crest', 'Club Empire') +
    '<div class="eyebrow">SPOR İMPARATORLUĞUNU KUR</div><h1>CLUB <span>EMPIRE</span></h1><p>Her karar bir miras bırakır.</p><label>Başkan adı<input name="president" maxlength="40" value="Başkan" required></label><label>Kulüp adı<input name="club" maxlength="40" value="İstanbul United" required></label><label>Senaryo<select name="mode"><option value="career">Başkanlık kariyeri · 85 Mn €</option><option value="found">Sıfırdan kulüp · 30 Mn €</option><option value="crisis">Krizde kulüp · 12 Mn € / 75 Mn € borç</option></select></label><button class="btn gold" type="submit">Başkanlık görevine başla →</button></form></div>';
}
const menu = () =>
  nav
    .map(
      ([id, i, t]) =>
        '<button class="' +
        (page === id ? 'active' : '') +
        '" data-action="nav" data-id="' +
        id +
        '"><i>' +
        i +
        '</i>' +
        t +
        '</button>',
    )
    .join('');
function layout(content) {
  root.innerHTML =
    '<div class="shell"><aside><div class="brand">' +
    img('crest') +
    '<b>CLUB<br><span>EMPIRE</span></b></div>' +
    menu() +
    '<small class="version">ALPHA 0.8</small></aside><main><header><div class="club-title">' +
    img('crest') +
    '<div><div class="eyebrow">CLUB EMPIRE · SEZON ' +
    s.season +
    ' / HAFTA ' +
    s.week +
    ' / 18</div><h1>' +
    esc(s.club) +
    '</h1><small>Başkan: ' +
    esc(s.president) +
    '</small></div></div><div class="cash"><small>KASA</small><b>' +
    money(s.cash) +
    '</b></div>' +
    btn('next', s.ended ? 'Görev sona erdi' : 'Haftayı ilerlet →', '', 'gold') +
    '</header>' +
    (message ? '<div class="notice" role="status">' + esc(message) + '</div>' : '') +
    '<div class="content">' +
    content +
    '</div><footer>Club Empire • Kurgusal kulüp ve sporcular • Yerel kayıt</footer></main><nav>' +
    menu() +
    '</nav></div>';
}
function home() {
  return (
    decisionCard() +
    hero('stadium', 'İmparatorluğun senin kararlarınla büyür.', 'BAŞKANLIK OFİSİ') +
    metrics(
      metric('Kulüp değeri', money(E.value(s)), 'Tahmini varlık değeri'),
      metric('Toplam borç', money(s.debt), 'Banka yükümlülüğü'),
      metric('Taraftar', s.fans.toLocaleString('tr-TR'), 'Kulüp topluluğu'),
      metric('Başkanlık desteği', '%' + s.support, 'Kongre güveni'),
    ) +
    dashboardExtras() +
    '<div class="two">' +
    card(
      'Branşların',
      E.sports
        .map(
          (sp) =>
            '<div class="line sport">' +
            img(sp.asset, sp.name) +
            '<div><b>' +
            sp.icon +
            ' ' +
            sp.name +
            '</b><small>' +
            (s.teams[sp.id]
              ? 'Kadro gücü ' +
                E.strength(s.teams[sp.id]) +
                ' · ' +
                (E.standings(s.teams[sp.id]).findIndex((x) => x.id === 'us') + 1) +
                '. sıra'
              : 'Henüz kurulmadı') +
            '</small></div>' +
            btn('sport', 'Yönet', sp.id) +
            '</div>',
        )
        .join(''),
    ) +
    card(
      'Başkanın gündemi',
      s.news
        .slice(0, 10)
        .map(
          (n) =>
            '<div class="news"><small>S' +
            n.season +
            ' · H' +
            n.week +
            '</small><p>' +
            esc(n.msg) +
            '</p></div>',
        )
        .join(''),
    ) +
    '</div>'
  );
}
function decisionCard() {
  return s.pending
    ? card(
        'Başkanın kararı',
        '<h3>' +
          esc(s.pending.title) +
          '</h3><p>' +
          esc(s.pending.body) +
          '</p>' +
          s.pending.choices
            .map((c, i) =>
              btn('decide', esc(c.label) + ' · ' + (c.cash >= 0 ? '+' : '') + money(c.cash), i, 'gold'),
            )
            .join(' '),
      )
    : '';
}
function sport() {
  const sp = E.sports.find((x) => x.id === selected),
    t = s.teams[sp.id];
  return (
    '<div class="tabs">' +
    E.sports.map((x) => btn('sport', x.icon + ' ' + x.name, x.id, x.id === selected ? 'gold' : '')).join('') +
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
function finance() {
  const inc = s.ledger.filter((l) => l.amount > 0).reduce((a, l) => a + l.amount, 0),
    out = -s.ledger.filter((l) => l.amount < 0).reduce((a, l) => a + l.amount, 0);
  return (
    hero('stadium', 'Finans merkezi', 'MALİ YÖNETİM') +
    metrics(
      metric('Nakit', money(s.cash), 'Kullanılabilir kasa'),
      metric('Borç', money(s.debt), 'Ana para'),
      metric('Kayıtlı gelir', money(inc), 'Son 250 işlem'),
      metric('Kayıtlı gider', money(out), 'Son 250 işlem'),
    ) +
    cashChart() +
    '<div class="two">' +
    card(
      'Banka',
      '<p>100 Mn € kredi sınırı. Haftalık faiz ve taksit.</p><div class="tabs">' +
        [5, 10, 20].map((n) => btn('loan', '+' + n + ' Mn', n)).join('') +
        '</div>' +
        btn('repay', '5 Mn € erken ödeme'),
    ) +
    card(
      'Sponsor',
      s.sponsor
        ? '<p>' +
            esc(s.sponsor.name) +
            ' · ' +
            money(s.sponsor.weekly) +
            '/hf · ' +
            s.sponsor.left +
            ' hafta kaldı</p>'
        : '<p>18 haftalık sözleşme. İtibar ve pazarlama teklifi etkiler.</p>' +
            btn('sponsor', 'Sözleşme yap', '', 'gold'),
    ) +
    '</div>' +
    card(
      'Hesap hareketleri',
      '<div class="scroll"><table><thead><tr><th>Dönem</th><th>İşlem</th><th>Tutar</th></tr></thead><tbody>' +
        s.ledger
          .slice(0, 80)
          .map(
            (l) =>
              '<tr><td>S' +
              l.season +
              ' H' +
              l.week +
              '</td><td>' +
              esc(l.label) +
              '</td><td class="' +
              (l.amount < 0 ? 'negative' : 'positive') +
              '">' +
              (l.amount > 0 ? '+' : '') +
              money(l.amount) +
              '</td></tr>',
          )
          .join('') +
        '</tbody></table></div>',
    )
  );
}
function campus() {
  return (
    hero('campus', 'Kulüp şehri', 'YATIRIM MERKEZİ') +
    campusVisual() +
    '<div class="facilities">' +
    E.facilities
      .map((f) => {
        const p = s.projects.find((x) => x.id === f.id);
        return (
          '<section id="facility-' +
          f.id +
          '" class="card facility">' +
          img(f.id, f.name) +
          '<div><small>SEVİYE ' +
          s.facilities[f.id] +
          ' / 5</small><h2>' +
          f.name +
          '</h2>' +
          (p
            ? '<progress max="' +
              p.total +
              '" value="' +
              (p.total - p.left) +
              '"></progress><small>' +
              p.left +
              ' hafta kaldı</small>'
            : s.facilities[f.id] === 5
              ? 'Maksimum seviye'
              : btn('invest', money(E.cost(s, f)) + ' · ' + f.weeks + ' hf', f.id, 'gold')) +
          '</div></section>'
        );
      })
      .join('') +
    '</div>'
  );
}
function board() {
  return (
    hero('boardroom', 'Kulüp yönetimi', 'BAŞKANLIK VE KONGRE') +
    decisionCard() +
    metrics(
      metric('Başkanlık dönemi', s.term, '2 sezonda bir seçim'),
      metric('Kongre desteği', '%' + s.support, 'Güvenoyu %50'),
      metric('İtibar', s.reputation, 'Tanınırlık'),
      metric('Kupalar', s.trophies.length, 'Şampiyonluk'),
    ) +
    card(
      'Yönetim kurulu',
      Object.entries({ finance: 'Mali işler', scout: 'Scout ekibi', marketing: 'Pazarlama' })
        .map(
          ([id, n]) =>
            '<div class="line"><div><b>' +
            n +
            '</b><small>Seviye ' +
            s.staff[id] +
            ' · 2 Mn €</small></div>' +
            btn('staff', 'Geliştir', id) +
            '</div>',
        )
        .join(''),
    ) +
    card(
      'Kongre kampanyası',
      '<p>İkinci sezonda üye toplantılarıyla seçim desteğini artır. Kampanya katkısı: +' +
        (s.campaign || 0) +
        ' puan.</p>' +
        btn('campaign', 'Üye toplantısı · 1 Mn €', '', 'gold'),
    ) +
    card(
      'Sezon geçmişi',
      s.history
        .map(
          (h) =>
            '<div class="news"><b>Sezon ' +
            h.season +
            '</b><p>' +
            h.results.join(' · ') +
            ' | ' +
            money(h.cash) +
            '</p></div>',
        )
        .join('') || '<p>Henüz tamamlanmış sezon yok.</p>',
    ) +
    card(
      'Kayıt ve ayarlar',
      '<label>Bilet fiyatı (€)<input id="ticket" type="number" min="5" max="100" value="' +
        s.ticket +
        '"></label>' +
        btn('ticket', 'Fiyatı güncelle') +
        ' ' +
        btn('export', 'Kayıt indir') +
        ' <label class="import">Kayıt yükle<input id="import-save" type="file" accept="application/json,.json"></label>' +
        ' ' +
        btn('reset', 'Yeni kariyer'),
    )
  );
}
function replay(id) {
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
root.addEventListener('change', async (e) => {
  if (e.target.id !== 'import-save') return;
  try {
    const file = e.target.files[0];
    if (!file || file.size > 2000000) throw Error('Kayıt dosyası geçersiz.');
    const v = E.migrate(JSON.parse(await file.text()));
    if (
      !v.club ||
      !Number.isFinite(v.cash) ||
      !v.news ||
      !v.ledger ||
      !v.market ||
      !v.projects ||
      !v.staff ||
      !v.history ||
      !v.trophies ||
      !Number.isInteger(v.week) ||
      !Number.isInteger(v.season)
    )
      throw Error('Eksik kayıt.');
    if (!confirm('Mevcut kayıt değiştirilsin mi?')) return;
    s = v;
    page = 'home';
    save();
    message = 'Kayıt yüklendi.';
    render();
  } catch (err) {
    message = err.message;
    render();
  }
});
function render() {
  if (!s) return start();
  layout(
    {
      home,
      sports: sport,
      finance,
      campus,
      board,
      transfers,
      goals: goalScreen,
      honors,
      competitions,
      business: businessScreen,
      personal: personalScreen,
    }[page](),
  );
  if (page === 'campus') {
    const c = document.querySelector('#campus3d');
    if (c) mountScene(c, { kind: 'campus', levels: s.facilities });
  }
}
root.addEventListener('submit', (e) => {
  if (e.target.id !== 'new') return;
  e.preventDefault();
  s = E.migrate(E.newGame(Object.fromEntries(new FormData(e.target))));
  page = 'home';
  save();
  render();
});
root.addEventListener('click', (e) => {
  const b = e.target.closest('[data-action]');
  if (!b || !s) return;
  const a = b.dataset.action,
    id = b.dataset.id;
  message = '';
  try {
    if (a === 'nav') page = id;
    else if (a === 'sport') {
      page = 'sports';
      selected = id;
    } else if (a === 'transferSport') {
      selected = id;
      marketPlayer = '';
      page = 'transfers';
    } else if (a === 'profile') {
      marketPlayer = id;
      page = 'transfers';
    } else if (a === 'marketFilter') {
      marketOnly = !marketOnly;
    } else if (a === 'live') {
      openLive(id || 'football');
      return;
    } else if (a === 'replay') {
      replay(id);
      return;
    } else if (a === 'facility') {
      document.getElementById('facility-' + id)?.scrollIntoView({ behavior: 'smooth' });
      return;
    } else if (a === 'reset') {
      if (confirm('Mevcut kariyer silinsin mi?')) {
        localStorage.removeItem(KEY);
        s = null;
        render();
        return;
      }
    } else if (a === 'export') {
      const u = URL.createObjectURL(new Blob([JSON.stringify(s)], { type: 'application/json' }));
      const l = document.createElement('a');
      l.href = u;
      l.download = 'club-empire-save.json';
      l.click();
      setTimeout(() => URL.revokeObjectURL(u), 1000);
    } else {
      if (s.ended) throw Error('Başkanlık görevin sona erdi.');
      switch (a) {
        case 'commercial':
          E.businessInvest(s, id);
          break;
        case 'personalBuy':
          E.personalBuy(s, id);
          break;
        case 'network':
          E.network(s);
          break;
        case 'federation':
          message = E.federationRun(s) ? 'Federasyon yönetimine seçildin.' : 'Seçim kaybedildi.';
          break;
        case 'cup':
          E.playCup(s, id);
          break;
        case 'region':
          E.setRegion(s, id);
          break;
        case 'camp':
          E.preseasonCamp(s, selected);
          break;
        case 'academy':
          E.academyGraduate(s, selected);
          break;
        case 'offerTerms': {
          const fee = Number(document.querySelector('#fee').value),
            wage = Number(document.querySelector('#wage').value),
            years = Number(document.querySelector('#years').value),
            result = E.transferTalk(s, marketPlayer, fee, wage, years);
          message =
            result.status === 'accepted'
              ? 'Sözleşme imzalandı.'
              : 'Karşı teklif geldi: bedel %' +
                result.feePercent +
                ', maaş %' +
                result.wagePercent +
                ', ' +
                result.years +
                ' sezon.';
          if (result.status === 'accepted') marketPlayer = '';
          break;
        }
        case 'training':
          E.training(s, selected, id);
          break;
        case 'plan':
          E.setPlan(s, selected, id);
          break;
        case 'shortlist':
          E.toggleShortlist(s, id);
          break;
        case 'offer': {
          const ok = E.negotiate(s, marketPlayer, Number(id));
          message = ok ? 'Transfer tamamlandı.' : 'Teklif reddedildi.';
          if (ok) marketPlayer = '';
          break;
        }
        case 'claim':
          E.claim(s, id);
          break;
        case 'decide':
          E.decide(s, Number(id));
          break;
        case 'budget':
          E.budget(s, selected, Number(id));
          break;
        case 'campaign':
          E.campaign(s);
          break;
        case 'next':
          E.advance(s);
          message = s.ended ? 'Seçimi kaybettin.' : 'Hafta tamamlandı.';
          break;
        case 'open':
          E.openBranch(s, id);
          break;
        case 'invest':
          E.invest(s, id);
          break;
        case 'sign':
          E.sign(s, id);
          break;
        case 'sell':
          if (confirm('Sporcu satılsın mı?')) E.sell(s, selected, id);
          break;
        case 'sponsor':
          E.sponsor(s);
          break;
        case 'loan':
          E.loan(s, Number(id));
          break;
        case 'repay':
          E.repay(s);
          break;
        case 'staff':
          E.upgrade(s, id);
          break;
        case 'coach':
          E.coach(s, id);
          break;
        case 'ticket': {
          const n = Number(document.querySelector('#ticket').value);
          if (!Number.isFinite(n) || n < 5 || n > 100) throw Error('5–100 € arasında fiyat gir.');
          s.ticket = n;
          break;
        }
      }
      save();
    }
  } catch (err) {
    message = err.message;
  }
  render();
  if (a === 'nav' || a === 'sport') scrollTo(0, 0);
});
render();
function formStrip(t) {
  return (
    '<div class="form-strip">' +
    (t?.form?.length
      ? t.form.map((v) => '<span class="form-' + v + '">' + v + '</span>').join('')
      : '<small>Sezon yeni başladı</small>') +
    '</div>'
  );
}
function dashboardExtras() {
  const o = E.nextOpponent(s),
    t = s.teams.football;
  return (
    '<div class="two feature-grid">' +
    card(
      '⚽ Sıradaki maç',
      '<div class="fixture">' +
        img('stadium') +
        '<div>' +
        img('crest') +
        '<b>' +
        esc(s.club) +
        '</b></div><strong>VS</strong><div>' +
        img('rival') +
        '<b>' +
        esc(o?.name || 'Rakip') +
        '</b></div></div><div class="line"><div><small>Sezon ' +
        s.season +
        ' · Hafta ' +
        s.week +
        '</small>' +
        formStrip(t) +
        '</div>' +
        btn('live', s.live ? 'Maça dön' : 'Maç merkezine git', s.live?.sport || 'football', 'gold') +
        '</div>',
    ) +
    card(
      '🎯 Yönetim beklentileri',
      E.goals(s)
        .map(
          (g) =>
            '<div class="objective ' +
            (g.done ? 'done' : '') +
            '"><i>' +
            (g.done ? '✓' : '○') +
            '</i>' +
            esc(g.name) +
            '</div>',
        )
        .join('') + btn('nav', 'Hedefleri aç', 'goals'),
    ) +
    '</div><div class="branch-grid">' +
    E.sports
      .filter((x) => x.id !== 'football')
      .map(
        (sp) =>
          '<button class="branch-tile" data-action="sport" data-id="' +
          sp.id +
          '">' +
          img(sp.asset) +
          '<div><b>' +
          sp.icon +
          ' ' +
          sp.name +
          '</b><small>' +
          (s.teams[sp.id]
            ? 'Güç ' +
              E.strength(s.teams[sp.id]) +
              ' · ' +
              (E.standings(s.teams[sp.id]).findIndex((x) => x.id === 'us') + 1) +
              '. sıra'
            : 'Branş açılabilir') +
          '</small>' +
          formStrip(s.teams[sp.id]) +
          '</div></button>',
      )
      .join('') +
    '</div>' +
    cashChart()
  );
}
function cashChart() {
  const h = s.cashHistory || [],
    v = h.length ? h.map((x) => x.cash) : [s.cash],
    lo = Math.min(...v) - 1,
    hi = Math.max(...v) + 1,
    pts = v.map(
      (x, i) => (i / Math.max(1, v.length - 1)) * 290 + 5 + ',' + (100 - ((x - lo) / (hi - lo)) * 90),
    );
  const rows = s.ledger.filter((l) => l.season === s.season && l.week === Math.max(1, s.week - 1)),
    income = rows.filter((x) => x.amount > 0).reduce((a, x) => a + x.amount, 0),
    out = -rows.filter((x) => x.amount < 0).reduce((a, x) => a + x.amount, 0);
  return card(
    '◈ Finans özeti',
    '<div class="finance-visual"><div><small>Son hafta kayıtlı gelir</small><strong class="positive">' +
      money(income) +
      '</strong><small>Kayıtlı gider</small><strong class="negative">' +
      money(out) +
      '</strong><small>Net nakit hareketi</small><strong class="' +
      (income - out >= 0 ? 'positive' : 'negative') +
      '">' +
      money(income - out) +
      '</strong></div><div><small>Nakit geçmişi</small><svg class="spark" viewBox="0 0 300 110" role="img" aria-label="Nakit geçmişi"><defs><linearGradient id="cashgrad" x2="0" y2="1"><stop stop-color="#41e4bb" stop-opacity=".45"/><stop offset="1" stop-color="#41e4bb" stop-opacity="0"/></linearGradient></defs>' +
      [15, 45, 75, 105]
        .map((y) => '<path d="M0 ' + y + 'H300" stroke="#38515b" stroke-dasharray="3 4"/>')
        .join('') +
      '<polygon points="5,105 ' +
      pts.join(' ') +
      ' ' +
      (v.length === 1 ? 5 : 295) +
      ',105" fill="url(#cashgrad)"/><polyline points="' +
      pts.join(' ') +
      '" fill="none" stroke="#55efc7" stroke-width="2.5"/>' +
      pts
        .map(
          (x) => '<circle cx="' + x.split(',')[0] + '" cy="' + x.split(',')[1] + '" r="3" fill="#aaffdf"/>',
        )
        .join('') +
      '</svg><small>' +
      money(v[v.length - 1]) +
      ' · ' +
      v.length +
      ' dönem</small></div></div>',
  );
}
function teamOverview(sp, t) {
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
function transfers() {
  const sp = E.sports.find((x) => x.id === selected),
    all = s.market.filter((p) => p.sport === selected),
    list = all
      .filter(
        (p) =>
          (!marketOnly || s.shortlist.includes(p.id)) &&
          p.name.toLocaleLowerCase('tr').includes(marketQuery.toLocaleLowerCase('tr')),
      )
      .sort((a, b) => b.rating - a.rating),
    p = list.find((x) => x.id === marketPlayer) || list[0];
  marketPlayer = p?.id || '';
  const profile = p ? E.profile(p, selected) : null;
  return (
    hero(sp.asset, 'Transfer merkezi', 'SCOUT VE SÖZLEŞMELER') +
    '<div class="tabs">' +
    E.sports
      .map((x) => btn('transferSport', x.icon + ' ' + x.name, x.id, x.id === selected ? 'gold' : ''))
      .join('') +
    '</div><div class="filterbar"><input id="market-query" placeholder="Sporcu ara" value="' +
    esc(marketQuery) +
    '">' +
    btn('marketFilter', marketOnly ? '★ Kısa liste' : 'Tüm hedefler', '', 'gold') +
    '</div><div class="two">' +
    card(
      'Scout hedefleri (' + list.length + ')',
      list
        .map(
          (x) =>
            '<button class="target ' +
            (p?.id === x.id ? 'chosen' : '') +
            '" data-action="profile" data-id="' +
            esc(x.id) +
            '">' +
            portrait(x) +
            '<div><b>' +
            esc(x.name) +
            '</b><small>' +
            x.age +
            ' yaş · ' +
            E.profile(x, selected).position +
            ' · ' +
            money(x.value) +
            '</small></div><strong>' +
            x.rating +
            '</strong></button>',
        )
        .join('') || '<p>Sonuç bulunamadı.</p>',
    ) +
    card(
      'Sporcu raporu',
      p
        ? '<div class="player-profile">' +
            portrait(p) +
            '<div><h2>' +
            esc(p.name) +
            '</h2><small>' +
            profile.position +
            ' · ' +
            p.age +
            ' yaş</small><strong>OVR ' +
            p.rating +
            ' / POT ' +
            profile.potential +
            '</strong></div></div><div class="metrics">' +
            metric('Transfer değeri', money(p.value), 'Tahmini bedel') +
            metric('Ücret', money(p.wage), 'Haftalık') +
            '</div>' +
            profile.attrs
              .map(
                (a) =>
                  '<div class="attr"><span>' +
                  a.name +
                  '</span><progress max="100" value="' +
                  a.value +
                  '"></progress><b>' +
                  a.value +
                  '</b></div>',
              )
              .join('') +
            '<p>Scout seviyesi ' +
            s.staff.scout +
            ' · Öznitelikler kurgusal profil tahminidir.</p>' +
            btn('shortlist', s.shortlist.includes(p.id) ? '★ Listeden çıkar' : '☆ Kısa listeye ekle', p.id) +
            '<h3>Sözleşme masası</h3>' +
            offerForm(p)
        : '<p>Hedef seç.</p>',
    ) +
    '</div>'
  );
}
function portrait(p) {
  let n = 0;
  for (const c of p.id) n = (n * 31 + c.charCodeAt(0)) >>> 0;
  return (
    '<span class="portrait photo-portrait" role="img" aria-label="Kurgusal sporcu portresi" style="--face:' +
    (n % 5) * 25 +
    '%"></span>'
  );
}
root.addEventListener('input', (e) => {
  if (e.target.id !== 'market-query') return;
  marketQuery = e.target.value;
  const pos = e.target.selectionStart;
  render();
  const x = document.getElementById('market-query');
  x?.focus();
  x?.setSelectionRange(pos, pos);
});
function campusVisual() {
  const coords = {
    stadium: [50, 30],
    academy: [20, 23],
    arena: [81, 27],
    medical: [16, 53],
    esports: [82, 57],
    shop: [28, 78],
    media: [69, 80],
    hotel: [50, 61],
  };
  return card(
    '3D kampüs önizlemesi',
    '<canvas id="campus3d" width="680" height="420" aria-label="Üç boyutlu tesis kampüsü"></canvas><p>Seviye arttıkça bina boyutu ve kat sayısı değişir.</p><div class="campus-scene">' +
      img('campus-map', 'Kulüp kampüsü') +
      E.facilities
        .map(
          (f) =>
            '<button style="left:' +
            coords[f.id][0] +
            '%;top:' +
            coords[f.id][1] +
            '%" data-action="facility" data-id="' +
            f.id +
            '">' +
            esc(f.name) +
            '<small>SV ' +
            s.facilities[f.id] +
            '</small></button>',
        )
        .join('') +
      '</div>',
  );
}
function goalScreen() {
  const g = E.goals(s),
    n = g.filter((x) => x.done).length;
  return (
    hero('stadium', 'Başkanlık hedefleri', 'SEZON YOL HARİTASI') +
    card(
      'Sezon ilerlemesi',
      '<progress max="18" value="' +
        (s.week - 1) +
        '"></progress><p>Hafta ' +
        s.week +
        ' / 18 · ' +
        n +
        ' / ' +
        g.length +
        ' hedef tamamlandı</p>',
    ) +
    card(
      'Kulüp görevleri',
      g
        .map(
          (x) =>
            '<div class="line"><div><b>' +
            (x.done ? '✓ ' : '○ ') +
            esc(x.name) +
            '</b><small>Ödül ' +
            money(x.reward) +
            '</small></div>' +
            (s.claimed[x.id]
              ? '<span class="positive">Alındı</span>'
              : x.done
                ? btn('claim', 'Ödülü al', x.id, 'gold')
                : '<small>Devam ediyor</small>') +
            '</div>',
        )
        .join(''),
    )
  );
}
function honors() {
  return (
    hero('trophy', 'Kupa odası', 'KULÜP MİRASI') +
    metrics(
      metric('Toplam kupa', s.trophies.length, 'Şampiyonluk'),
      metric('Başarılar', Object.keys(s.claimed).length, 'Alınan hedefler'),
      metric('Başkanlık dönemi', s.term, 'Kongre'),
      metric('İtibar', s.reputation, 'Kulüp prestiji'),
    ) +
    card(
      'Branş başarıları',
      '<div class="honor-grid">' +
        E.sports
          .map(
            (sp) =>
              '<div>' +
              img('trophy') +
              '<b>' +
              sp.icon +
              ' ' +
              sp.name +
              '</b><strong>' +
              s.trophies.filter((t) => t.sport === sp.name).length +
              ' kupa</strong></div>',
          )
          .join('') +
        '</div>',
    ) +
    card(
      'Şampiyonluk geçmişi',
      s.trophies
        .map((t) => '<div class="line"><b>🏆 Sezon ' + t.season + ' · ' + esc(t.sport) + '</b></div>')
        .join('') || '<p>İlk kupanı kazan ve kulüp tarihine adını yazdır.</p>',
    )
  );
}

function openLive(id) {
  try {
    E.startLive(s, id);
    save();
  } catch (e) {
    message = e.message;
    render();
    return;
  }
  const d = document.createElement('dialog');
  d.className = 'live-dialog';
  document.body.append(d);
  let timer = null,
    dispose = null;
  const audio = matchAudio();
  if (s.audio !== false) audio.start();
  function stop() {
    clearInterval(timer);
    timer = null;
  }
  function draw() {
    dispose?.();
    const m = s.live;
    if (!m) return;
    const sport = m.sport || 'football',
      q = E.matchRules[sport],
      sp = E.sports.find((x) => x.id === sport),
      t = s.teams[sport],
      ordered = [...t.roster].sort((a, b) => b.rating - a.rating),
      used = new Set((m.substitutions || []).flatMap((x) => [x.out, x.in]));
    d.innerHTML =
      '<div class="live-head"><small>' +
      sp.name.toUpperCase() +
      ' · ' +
      ({ clear: 'Güneşli', rain: 'Yağmur', snow: 'Kar', night: 'Gece' }[m.weather] || 'Güneşli') +
      ' · ' +
      m.minute +
      ' ' +
      q.unit +
      (E.isFinal(m) ? ' · TAMAMLANDI' : ' · CANLI') +
      '</small><div class="score">' +
      esc(s.club) +
      ' <strong>' +
      m.us +
      ' : ' +
      m.them +
      '</strong> ' +
      esc(m.opponent) +
      '</div></div><div class="match-tools"><button class="btn" data-live="audio">' +
      (s.audio === false ? 'Sesi aç' : 'Sesi kapat') +
      '</button><button class="btn" data-live="camera">Kamera açısı</button></div><canvas class="match3d" width="680" height="410" aria-label="3D müsabaka görünümü"></canvas><div class="live-metrics"><div><small>OYUN KONTROLÜ</small><b>%' +
      m.possession +
      ' / %' +
      (100 - m.possession) +
      '</b><progress max="100" value="' +
      m.possession +
      '"></progress></div><div><small>' +
      (sport === 'football' ? 'BEKLENEN GOL' : 'MÜSABAKA İLERLEMESİ') +
      '</small><b>' +
      (sport === 'football'
        ? m.xg[0].toFixed(2) + ' – ' + m.xg[1].toFixed(2)
        : m.minute + ' / ' + q.limit + ' ' + q.unit) +
      '</b></div></div><div class="tabs">' +
      [
        ['defend', 'Savunma'],
        ['balanced', 'Dengeli'],
        ['attack', 'Hücum'],
      ]
        .map(
          ([k, n]) =>
            '<button class="btn ' +
            (m.plan === k ? 'gold' : '') +
            '" data-plan="' +
            k +
            '">' +
            n +
            '</button>',
        )
        .join('') +
      '</div>' +
      (sport === 'football'
        ? '<div class="match-analysis"><label>Diziliş<select id="live-formation">' +
          ['4-3-3', '4-2-3-1', '3-5-2', '4-4-2']
            .map(
              (v) => '<option ' + (v === (m.formation || '4-3-3') ? 'selected' : '') + '>' + v + '</option>',
            )
            .join('') +
          '</select></label><div><small>Başarılı pas</small><b>' +
          (m.passes || [0, 0]).join(' – ') +
          '</b></div><div><small>Top kesme</small><b>' +
          (m.tackles || [0, 0]).join(' – ') +
          '</b></div></div>'
        : '') +
      '<div class="live-events">' +
      m.events
        .slice(0, 5)
        .map(
          (e) =>
            '<div class="news ' +
            (e.goal ? 'positive' : '') +
            '"><b>' +
            e.minute +
            ' ' +
            q.unit +
            ' · ' +
            esc(e.text) +
            '</b></div>',
        )
        .join('') +
      '</div>' +
      (!E.isFinal(m) && ordered.length > sp.min
        ? '<details><summary>Oyuncu değişikliği (' +
          (m.substitutions || []).length +
          '/5)</summary><label>Çıkan<select id="out">' +
          ordered
            .slice(0, sp.min)
            .filter((p) => !used.has(p.id))
            .map((p) => '<option value="' + esc(p.id) + '">' + esc(p.name) + '</option>')
            .join('') +
          '</select></label><label>Giren<select id="in">' +
          ordered
            .slice(sp.min)
            .filter((p) => !used.has(p.id) && !p.injury)
            .map((p) => '<option value="' + esc(p.id) + '">' + esc(p.name) + '</option>')
            .join('') +
          '</select></label><button class="btn" data-live="sub">Değiştir</button></details>'
        : '') +
      '<div class="tabs">' +
      (E.isFinal(m)
        ? '<button class="btn gold" data-live="finish">Sonucu kaydet</button>'
        : '<button class="btn gold" data-live="step">+' +
          q.step +
          ' ' +
          q.unit +
          '</button><button class="btn" data-live="auto">' +
          (timer ? 'Duraklat' : 'Otomatik oynat') +
          '</button>') +
      '<button class="btn" data-live="close">Çık / kaydet</button></div>';
    dispose = mountScene(d.querySelector('canvas'), { kind: 'match', sport, count: sp.min, match: m });
    if (E.isFinal(m)) stop();
  }
  function tick() {
    try {
      E.liveStep(s, s.live.plan);
      if (s.audio !== false) audio.event(s.live.events[0], s.live.sport);
      save();
      if (E.isFinal(s.live)) stop();
      draw();
    } catch (e) {
      stop();
      message = e.message;
      d.close();
    }
  }
  d.addEventListener('change', (e) => {
    if (e.target.id === 'live-formation') {
      E.setFormation(s, e.target.value);
      save();
      draw();
    }
  });
  d.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.plan) {
      s.live.plan = b.dataset.plan;
      save();
      draw();
    }
    switch (b.dataset.live) {
      case 'audio':
        s.audio = s.audio === false;
        save();
        if (s.audio) audio.start();
        else audio.stop();
        draw();
        break;
      case 'camera':
        s.live.camera = ((s.live.camera || 0) + 1) % 3;
        save();
        draw();
        break;
      case 'step':
        tick();
        break;
      case 'auto':
        if (timer) stop();
        else timer = setInterval(tick, 900);
        draw();
        break;
      case 'sub':
        try {
          E.substitute(s, d.querySelector('#out').value, d.querySelector('#in').value);
          save();
          draw();
        } catch (e) {
          alert(e.message);
        }
        break;
      case 'finish':
        try {
          E.finishLive(s);
          save();
          message = 'Müsabaka sonucu ve haftanın diğer branşları kaydedildi.';
          d.close();
        } catch (e) {
          stop();
          message = e.message;
          d.close();
        }
        break;
      case 'close':
        d.close();
        break;
    }
  });
  d.onclose = () => {
    stop();
    audio.close();
    dispose?.();
    d.remove();
    render();
  };
  draw();
  d.showModal();
}

function offerForm(p) {
  const q = s.talks?.[p.id];
  const opts = (v, chosen) =>
    v
      .map((n) => '<option value="' + n + '" ' + (n === chosen ? 'selected' : '') + '>' + n + '</option>')
      .join('');
  return (
    (q
      ? '<div class="notice">Karşı teklif: bonservis %' +
        q.feePercent +
        ' · maaş %' +
        q.wagePercent +
        ' · ' +
        q.years +
        ' sezon</div>'
      : '') +
    '<div class="contract-form"><label>Bonservis (% değer)<select id="fee">' +
    opts([85, 95, 100, 110, 120], q?.feePercent || 100) +
    '</select></label><label>Maaş (% beklenti)<select id="wage">' +
    opts([90, 100, 110, 125], q?.wagePercent || 100) +
    '</select></label><label>Sözleşme (sezon)<select id="years">' +
    opts([1, 2, 3, 4], q?.years || 3) +
    '</select></label></div>' +
    btn('offerTerms', 'Resmî teklif gönder', '', 'gold')
  );
}

function competitions() {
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
                (x) =>
                  '<p>' +
                  esc(x.round) +
                  ' · ' +
                  esc(x.opponent) +
                  ' · ' +
                  (x.won ? 'Galibiyet' : 'Mağlubiyet') +
                  '</p>',
              )
              .join('') +
            '</div>',
        )
        .join('') || '<p>Henüz turnuva oynanmadı.</p>',
    )
  );
}
function businessScreen() {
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
function personalScreen() {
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
