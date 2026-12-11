// FM-style football transfer centre: market & scouting, negotiations, incoming offers, contracts, budget.
import * as E from '../engine.js';
import { esc, money, btn, card, segmented, stars } from '../ui/dom.js';
import { app } from '../ui/state.js';
import { portrait } from '../ui/widgets.js';
import { attributeGrid } from './football.js';

const T = E.TRANSFER;
const FM = E.FM;
const TABS = [
  ['market', 'Oyuncu pazarı'],
  ['deals', 'Görüşmeler'],
  ['offers', 'Gelen teklifler'],
  ['contracts', 'Sözleşmeler'],
  ['scouts', 'Scout ağı'],
  ['loans', 'Kiralıklar'],
  ['budget', 'Bütçe'],
];
const STAGE = {
  open: ['Teklif bekleniyor', ''],
  club: ['Kulüp yanıtı bekleniyor', 'wait'],
  counter: ['Karşı teklif geldi', 'act'],
  terms: ['Kişisel şartlar', 'act'],
  agent: ['Menajer düşünüyor', 'wait'],
  medical: ['Sağlık kontrolü', 'wait'],
  medicalIssue: ['Sağlık riski: karar ver', 'act'],
  player: ['Oyuncu onayı bekleniyor', 'act'],
  done: ['Tamamlandı', 'ok'],
  collapsed: ['Çöktü', 'bad'],
};
const GROUPS = {
  all: null,
  gk: ['GK'],
  def: ['DC', 'DR', 'DL', 'WBR', 'WBL'],
  mid: ['DM', 'MC', 'MR', 'ML', 'AMC'],
  att: ['AMR', 'AML', 'ST'],
};
const ref = () => Math.max(...(app.s.teams.football?.roster || []).map((p) => p.rating), 50);
const posLabel = (p) => FM.POSITIONS[FM.bestPosition(p)].label;
const range = (v, k) => {
  if (k >= 60) return money(v);
  const w = (100 - k) / 140;
  return (
    money(Math.round(v * (1 - w) * 10) / 10) +
    '–' +
    money(Math.round(v * (1 + w) * 10) / 10).replace(' Mn €', '') +
    ' Mn €'
  );
};
const loanForm = (p, d) => {
  const s = app.s,
    L = d?.loan;
  return (
    '<div class="form-grid">' +
    sel('l-dur', 'Süre', T.loanDurations(s), L?.duration || T.loanDurations(s).at(-1)[0]) +
    sel(
      'l-pct',
      'Maaşın bizim ödeyeceğimiz kısmı',
      T.LOAN_SHARES.map((v) => [v, '%' + v + ' (' + money(r2((p.wage * v) / 100)) + '/hf)']),
      L?.wagePct || 50,
    ) +
    num('l-fee', 'Kiralama bedeli (Mn €)', L?.fee ?? 0, 0.05) +
    num('l-opt', 'Satın alma opsiyonu (Mn €, boş = yok)', L?.option ?? '', 0.1) +
    sel(
      'l-obl',
      'Opsiyon',
      [
        ['0', 'İsteğe bağlı'],
        ['1', 'Zorunlu satın alma'],
      ],
      L?.obligation ? '1' : '0',
    ) +
    sel(
      'l-role',
      'Forma süresi sözü',
      T.ROLES_PROMISE.map(([k, l]) => [k, l]),
      L?.role || 'rotation',
    ) +
    '</div><div class="row">' +
    btn('loanBid', 'Kiralama teklifi gönder', p.id, 'gold') +
    (d && !['done', 'collapsed'].includes(d.stage)
      ? btn('withdraw', 'Görüşmeden çekil', d.id, 'ghost')
      : '') +
    '</div><p class="hint">Kulüp gelecek hafta yanıt verir. Genç oyuncular için kulüpler düzenli forma süresi ister; kilit oyuncular kiralık verilmez. Söz verilen süre tutulmazsa kulüp oyuncuyu geri çağırır.</p>'
  );
};
const tag = (text, cls = '') => '<span class="tag ' + cls + '">' + esc(text) + '</span>';
const stageTag = (d) =>
  d.stage === 'open' && d.attempts
    ? tag('Reddedildi · yeni teklif yap', 'bad')
    : tag(STAGE[d.stage][0], STAGE[d.stage][1] === 'act' ? 'gold' : STAGE[d.stage][1] === 'bad' ? 'bad' : '');
const num = (id, label, value, step = 0.01, min = 0) =>
  '<label>' +
  label +
  '<input id="' +
  id +
  '" type="number" inputmode="decimal" step="' +
  step +
  '" min="' +
  min +
  '" value="' +
  value +
  '"></label>';
const sel = (id, label, opts, cur) =>
  '<label>' +
  label +
  '<select id="' +
  id +
  '">' +
  opts
    .map(
      ([v, l]) =>
        '<option value="' +
        esc(v) +
        '"' +
        (String(v) === String(cur) ? ' selected' : '') +
        '>' +
        esc(l) +
        '</option>',
    )
    .join('') +
  '</select></label>';
const r2 = (n) => Math.round(n * 100) / 100;

function windowBanner(s) {
  const w = T.windowState(s);
  return (
    '<div class="window-banner ' +
    (w.open ? 'open' : '') +
    '"><b>' +
    (w.open ? w.name + ' transfer dönemi açık' : 'Transfer dönemi kapalı') +
    '</b><span>' +
    (w.open
      ? w.weeksLeft === 1
        ? 'Son hafta! Bu hafta bitmeyen görüşmeler çöker.'
        : w.weeksLeft + ' hafta kaldı'
      : w.name +
        ' dönemi ' +
        w.opensIn +
        ' hafta sonra açılıyor. Scout çalışması ve sözleşme yenileme her zaman açık.') +
    '</span><span>Transfer bütçesi <b>' +
    money(T.remainingTransfer(s)) +
    '</b> · maaş boşluğu <b>' +
    money(Math.max(0, s.tw.budget.wage - T.footballWages(s))) +
    '/hf</b></span></div>'
  );
}

export function footballTransfers() {
  const s = app.s;
  if (!s.teams.football?.tactic) return '<p>Futbol takımı yok.</p>';
  T.initTransfers(s);
  app.trTab ??= 'market';
  const badge = (k) => {
    const n =
      k === 'deals'
        ? s.tw.deals.filter((d) => STAGE[d.stage][1] === 'act').length
        : k === 'offers'
          ? s.tw.incoming.filter((o) => o.status === 'pending').length
          : k === 'contracts'
            ? s.teams.football.roster.filter((p) => p.contract <= 1).length
            : 0;
    return n ? ' <i class="count">' + n + '</i>' : '';
  };
  const body = { market, deals, offers, contracts, scouts, loans, budget }[app.trTab]();
  return (
    '<div class="page-head"><div><h1>Transfer merkezi</h1><p>Scout et, kulüple pazarlık yap, menajeri ikna et, sağlık kontrolünü geç.</p></div></div>' +
    '<div class="tabs sport-tabs">' +
    E.sports
      .filter((x) => s.teams[x.id])
      .map((x) => btn('transferSport', x.icon + ' ' + x.name, x.id, x.id === 'football' ? 'gold' : ''))
      .join('') +
    '</div>' +
    windowBanner(s) +
    '<div class="tabbar" role="tablist">' +
    TABS.map(
      ([k, l]) =>
        '<button type="button" role="tab" data-action="trTab" data-id="' +
        k +
        '" aria-selected="' +
        (app.trTab === k) +
        '">' +
        l +
        badge(k) +
        '</button>',
    ).join('') +
    '</div>' +
    body
  );
}

// ---- market ---------------------------------------------------------------------------------------
function market() {
  const s = app.s;
  const f = (app.trFilter ??= { group: 'all', sort: 'rating' });
  const q = app.marketQuery.toLocaleLowerCase('tr');
  let list = s.market.filter(
    (p) =>
      p.sport === 'football' &&
      (!GROUPS[f.group] || GROUPS[f.group].includes(FM.bestPosition(p))) &&
      p.name.toLocaleLowerCase('tr').includes(q) &&
      (!app.marketOnly || s.shortlist.includes(p.id)),
  );
  const est = (p) => (T.knowledge(s, p.id) >= 40 ? p.rating : Math.round(p.rating / 5) * 5);
  list.sort((a, b) =>
    f.sort === 'value'
      ? T.askingPrice(s, b) - T.askingPrice(s, a)
      : f.sort === 'age'
        ? a.age - b.age
        : est(b) - est(a),
  );
  const chosen =
    list.find((p) => p.id === app.marketPlayer) ||
    s.market.find((p) => p.id === app.marketPlayer && p.sport === 'football') ||
    list[0];
  app.marketPlayer = chosen?.id || '';
  const rows = list
    .map((p) => {
      const k = T.knowledge(s, p.id),
        d = T.activeDeal(s, p.id),
        scouting = s.tw.scouting.some((x) => x.id === p.id);
      return (
        '<button type="button" class="target ' +
        (chosen?.id === p.id ? 'chosen' : '') +
        '" data-action="profile" data-id="' +
        esc(p.id) +
        '">' +
        portrait(p) +
        '<div><b>' +
        esc(p.name) +
        (s.shortlist.includes(p.id) ? ' ★' : '') +
        '</b><small>' +
        posLabel(p) +
        ' · ' +
        p.age +
        ' yaş · ' +
        esc(p.nation) +
        ' · ' +
        esc(p.club) +
        '</small><small>' +
        (p.club === 'Serbest' ? 'Bonservissiz' : range(T.askingPrice(s, p), k)) +
        ' · ' +
        T.interestLabel(T.interest(s, p)) +
        '</small>' +
        (d ? (d.kind === 'loan' ? tag('Kiralık') : '') + stageTag(d) : scouting ? tag('Scout izliyor') : '') +
        (p.loanListed ? tag('Kiralık listesinde') : '') +
        '</div><strong>' +
        (k >= 40 ? stars(p.rating, ref()) : '<span class="unknown" title="Scout raporu gerekli">?</span>') +
        '</strong></button>'
      );
    })
    .join('');
  return (
    '<div class="filterbar"><input id="market-query" placeholder="Oyuncu ara" value="' +
    esc(app.marketQuery) +
    '">' +
    segmented(
      'trFilter',
      'group',
      [
        ['all', 'Tümü'],
        ['gk', 'Kaleci'],
        ['def', 'Defans'],
        ['mid', 'Orta saha'],
        ['att', 'Hücum'],
      ],
      f.group,
    ) +
    segmented(
      'trFilter',
      'sort',
      [
        ['rating', 'Güç'],
        ['value', 'Bedel'],
        ['age', 'Yaş'],
      ],
      f.sort,
    ) +
    btn(
      'marketFilter',
      app.marketOnly ? '★ Kısa liste' : 'Tüm oyuncular',
      '',
      app.marketOnly ? 'gold' : 'ghost',
    ) +
    '</div><div class="market-grid">' +
    card('Oyuncular (' + list.length + ')', rows || '<p>Filtreye uyan oyuncu yok.</p>', 'market-list') +
    (chosen ? playerPanel(chosen) : card('Oyuncu seç', '<p>Listeden bir oyuncu seç.</p>')) +
    '</div>'
  );
}

function playerPanel(p) {
  const s = app.s;
  const k = T.knowledge(s, p.id),
    d = T.activeDeal(s, p.id) || s.tw.deals.find((x) => x.player === p.id),
    scouting = s.tw.scouting.some((x) => x.id === p.id);
  const int = T.interest(s, p);
  const rec = k >= 60 ? T.recommendation(s, p) : null;
  const tr = p.traits;
  const word = (v) => (v >= 16 ? 'çok yüksek' : v >= 12 ? 'yüksek' : v >= 8 ? 'orta' : 'düşük');
  return card(
    esc(p.name),
    '<div class="player-profile">' +
      portrait(p) +
      '<div><small>' +
      FM.POSITIONS[FM.bestPosition(p)].name +
      ' · ' +
      p.age +
      ' yaş · ' +
      esc(p.nation) +
      ' · ' +
      (p.foot || 'Sağ') +
      ' ayak</small><strong>' +
      esc(p.club) +
      (p.club !== 'Serbest'
        ? ' · ' + T.importanceLabel(p.importance) + ' · ' + p.contract + ' yıl sözleşme'
        : '') +
      '</strong></div></div>' +
      '<div class="know"><span>Scout bilgisi</span><progress max="100" value="' +
      k +
      '"></progress><b>%' +
      k +
      '</b>' +
      (scouting
        ? btn('scoutCancel', 'İzlemeyi bırak', p.id, 'ghost')
        : k < 100
          ? btn('scout', 'Scout gönder', p.id, 'gold')
          : '') +
      btn('shortlist', s.shortlist.includes(p.id) ? '★ Listede' : '☆ Kısa liste', p.id, 'ghost') +
      '</div>' +
      '<dl class="facts"><dt>İstenen bedel</dt><dd>' +
      (p.club === 'Serbest' ? 'Bonservissiz' : range(T.askingPrice(s, p, d), k)) +
      '</dd><dt>Tahmini maaş beklentisi</dt><dd>' +
      money(r2(p.wage * 1.15)) +
      '/hf</dd><dt>Kulübümüze ilgisi</dt><dd>' +
      T.interestLabel(int) +
      '</dd>' +
      (rec ? '<dt>Scout notu</dt><dd><b>' + rec[0] + '</b> · ' + rec[1] + '</dd>' : '') +
      (k >= 70
        ? '<dt>Karakter</dt><dd>Hırs ' +
          word(tr.ambition) +
          ', sadakat ' +
          word(tr.loyalty) +
          ', profesyonellik ' +
          word(tr.professionalism) +
          ', sakatlık eğilimi ' +
          word(tr.injury) +
          '</dd>'
        : '<dt>Karakter</dt><dd>Scout bilgisi %70 olunca görünür</dd>') +
      '</dl>' +
      dealPanel(p, d) +
      '<details' +
      (k >= 60 ? ' open' : '') +
      '><summary>Özellikler</summary>' +
      attributeGrid(p, T.fuzzFor(s, p.id)) +
      '</details>',
    'player-panel',
  );
}

function bidForm(p, d) {
  const s = app.s;
  const k = T.knowledge(s, p.id);
  const ask = T.askingPrice(s, p, d);
  const guess = k >= 60 ? ask : Math.round(ask * 0.9 * 10) / 10;
  const last = d?.bid;
  return (
    '<div class="form-grid">' +
    num('bid-fee', 'Bonservis (Mn €)', last ? last.fee : guess, 0.1) +
    sel(
      'bid-inst',
      'Ödeme',
      [
        [0, 'Peşin'],
        [1, '%70 peşin + 1 sezon'],
        [2, '%50 peşin + 2 sezon'],
        [3, '%40 peşin + 3 sezon'],
      ],
      last?.installments || 0,
    ) +
    num('bid-addon', 'Bonus (10 maç sonrası, Mn €)', last?.addOn || 0, 0.1) +
    sel(
      'bid-sellon',
      'Sonraki satıştan pay',
      [
        [0, 'Yok'],
        [10, '%10'],
        [15, '%15'],
        [20, '%20'],
        [25, '%25'],
      ],
      last?.sellOn || 0,
    ) +
    sel(
      'bid-swap',
      'Takas oyuncusu',
      [
        ['', 'Yok'],
        ...s.teams.football.roster.map((x) => [
          x.id,
          x.name + ' (' + posLabel(x) + ', ' + money(x.value) + ')',
        ]),
      ],
      last?.swap || '',
    ) +
    '</div><div class="row">' +
    btn('bid', d?.rival ? 'Teklifi yükselt' : 'Resmi teklif gönder', p.id, 'gold') +
    (d && !['done', 'collapsed'].includes(d.stage)
      ? btn('withdraw', 'Görüşmeden çekil', d.id, 'ghost')
      : '') +
    '</div>' +
    '<p class="hint">Kulüp gelecek hafta yanıt verir. Çok düşük teklifler kulübü kızdırır; üç başarısız denemede görüşme bu dönem için kapanır.</p>'
  );
}
function termsForm(p, d) {
  const dem = d.demands;
  const t = d.terms || {
    wage: r2(dem.wage * 0.9),
    years: dem.years[0],
    signOn: r2(dem.signOn * 0.7),
    agentFee: r2(dem.agentFee * 0.8),
    release: dem.release,
    role: dem.role,
  };
  return (
    '<div class="agent"><b>Menajerin talepleri</b><p>Maaş yaklaşık ' +
    money(dem.wage) +
    '/hf · ' +
    dem.years[0] +
    '–' +
    dem.years[1] +
    ' yıl · imza parası ' +
    money(dem.signOn) +
    ' · menajer ücreti ' +
    money(dem.agentFee) +
    ' · beklenen rol: ' +
    T.ROLES_PROMISE.find(([k]) => k === dem.role)[1] +
    (dem.release ? ' · serbest kalma maddesi en fazla ' + money(dem.release) : '') +
    '</p><p>Menajerin sabrı: ' +
    '●'.repeat(Math.max(0, d.patience)) +
    '○'.repeat(Math.max(0, 3 - d.patience)) +
    '</p></div>' +
    '<div class="form-grid">' +
    num('t-wage', 'Haftalık maaş (Mn €)', t.wage, 0.001) +
    sel(
      't-years',
      'Süre',
      [
        [1, '1 yıl'],
        [2, '2 yıl'],
        [3, '3 yıl'],
        [4, '4 yıl'],
        [5, '5 yıl'],
      ],
      t.years,
    ) +
    num('t-signon', 'İmza parası (Mn €)', t.signOn, 0.01) +
    num('t-agent', 'Menajer ücreti (Mn €)', t.agentFee, 0.01) +
    num('t-release', 'Serbest kalma bedeli (Mn €, boş = yok)', t.release ?? '', 0.1) +
    sel(
      't-role',
      'Kadro rolü sözü',
      T.ROLES_PROMISE.map(([k, l]) => [k, l]),
      t.role,
    ) +
    '</div><div class="row">' +
    btn('terms', 'Sözleşme teklif et', d.id, 'gold') +
    btn('withdraw', 'Görüşmeden çekil', d.id, 'ghost') +
    '</div>' +
    '<p class="hint">Verilen rol sözü tutulmazsa oyuncunun morali çöker ve ayrılmak ister.</p>'
  );
}
function dealPanel(p, d) {
  const s = app.s;
  const w = T.windowState(s);
  let html = '';
  const loanMode =
    p.club !== 'Serbest' &&
    (d && !['done', 'collapsed'].includes(d.stage) ? d.kind === 'loan' : app.dealMode === 'loan');
  const form = (deal) => (loanMode ? loanForm(p, deal) : bidForm(p, deal));
  const modes =
    p.club !== 'Serbest'
      ? segmented(
          'dealMode',
          'mode',
          [
            ['buy', 'Bonservisle al'],
            ['loan', 'Kirala'],
          ],
          loanMode ? 'loan' : 'buy',
        )
      : '';
  if (!d || ['done', 'collapsed'].includes(d.stage))
    html = w.open
      ? modes + form(null)
      : '<p class="hint">Teklif yalnızca transfer döneminde yapılabilir.</p>';
  else if (d.stage === 'open') html = form(d);
  else if (d.stage === 'player')
    html =
      '<div class="agent"><b>Oyuncu ikna edilmeli</b><p>' +
      esc(p.name) +
      ' kiralık gelmek için forma süresi güvencesi istiyor. Beklenen rol: ' +
      T.ROLES_PROMISE.find(([k]) => k === T.expectedRole(s, p))[1] +
      '. Kalan şans: ' +
      d.patience +
      '.</p></div><div class="form-grid">' +
      sel(
        'lp-role',
        'Rol sözü',
        T.ROLES_PROMISE.map(([k, l]) => [k, l]),
        d.loan.role,
      ) +
      '</div><div class="row">' +
      btn('loanPlayer', 'Oyuncuya sun', d.id, 'gold') +
      btn('withdraw', 'Görüşmeden çekil', d.id, 'ghost') +
      '</div>';
  else if (d.stage === 'club' || d.stage === 'agent' || d.stage === 'medical')
    html =
      '<p class="waiting">' +
      STAGE[d.stage][0] +
      '. Sonuç hafta sonunda gelecek.</p>' +
      (d.rival
        ? bidForm(p, d)
        : '<div class="row">' + btn('withdraw', 'Görüşmeden çekil', d.id, 'ghost') + '</div>');
  else if (d.stage === 'counter')
    html =
      '<div class="agent"><b>' +
      esc(p.club) +
      ' karşı teklifi</b><p>' +
      esc(d.counter.text) +
      '</p></div><div class="row">' +
      btn('acceptCounter', 'Karşı teklifi kabul et', d.id, 'gold') +
      '</div><h3>ya da yeni teklif</h3>' +
      form(d);
  else if (d.stage === 'terms')
    html =
      (d.rival
        ? '<p class="negative">' +
          esc(d.rival.club) +
          ' de devrede: ' +
          money(d.rival.fee) +
          '. Hızlı ol ya da teklifi yükselt.</p>'
        : '') + termsForm(p, d);
  else if (d.stage === 'medicalIssue')
    html =
      '<p class="negative">Sağlık kontrolünde risk bulundu.</p><div class="row">' +
      btn('medical', 'Riski al, transferi tamamla', d.id + ':1', 'gold') +
      btn('medical', 'Vazgeç', d.id + ':0', 'ghost') +
      '</div>';
  return (
    '<h3>Görüşme ' +
    (d ? stageTag(d) : '') +
    '</h3>' +
    html +
    (d?.history?.length
      ? '<ol class="history">' +
        d.history
          .map((h) => '<li><small>S' + h.season + ' H' + h.week + '</small> ' + esc(h.text) + '</li>')
          .join('') +
        '</ol>'
      : '')
  );
}

// ---- other tabs ------------------------------------------------------------------------------------
function deals() {
  const s = app.s;
  const list = s.tw.deals;
  if (!list.length)
    return card('Görüşmeler', '<p>Henüz bir görüşme yok. Oyuncu pazarından bir hedef seçip teklif yap.</p>');
  return card(
    'Görüşmeler',
    list
      .map((d) => {
        const p =
          s.market.find((x) => x.id === d.player) || s.teams.football.roster.find((x) => x.id === d.player);
        return (
          '<div class="line"><div><b>' +
          esc(p?.name || 'Oyuncu') +
          '</b> ' +
          stageTag(d) +
          '<small>' +
          esc(d.club) +
          ' · ' +
          (d.kind === 'loan'
            ? 'kiralık, maaşın %' + d.loan.wagePct + "'i"
            : d.bid?.fee
              ? money(d.bid.fee)
              : 'serbest') +
          ' · ' +
          esc(d.history[0]?.text || '') +
          '</small></div>' +
          (p && s.market.includes(p)
            ? btn('profile', 'Aç', p.id, STAGE[d.stage][1] === 'act' ? 'gold' : 'ghost')
            : '') +
          '</div>'
        );
      })
      .join(''),
  );
}
function offers() {
  const s = app.s,
    team = s.teams.football;
  const pending = s.tw.incoming.filter((o) => ['pending', 'countered'].includes(o.status));
  const listed = team.roster.filter((p) => p.listed || p.wantsOut);
  return (
    card(
      'Oyuncularımıza gelen teklifler',
      pending.length
        ? pending
            .map((o) => {
              const p = team.roster.find((x) => x.id === o.player);
              if (!p) return '';
              if (o.kind === 'loan')
                return (
                  '<div class="line offer"><div><b>' +
                  esc(o.club) +
                  ' → ' +
                  esc(p.name) +
                  ' (kiralık)</b><small>' +
                  T.loanDurationLabel(o) +
                  ' · maaşın %' +
                  o.wagePct +
                  "'ini onlar öder" +
                  (o.fee ? ' · ' + money(o.fee) + ' kiralama bedeli' : '') +
                  (o.recall ? ' · kışın geri çağırma hakkı' : '') +
                  ' · kulüp seviyesi ' +
                  o.level +
                  '</small></div><div class="row">' +
                  btn('incoming', 'Kiraya ver', o.id + ':accept', 'gold') +
                  btn('incoming', 'Reddet', o.id + ':reject', 'danger') +
                  '</div></div>'
                );
              return (
                '<div class="line offer"><div><b>' +
                esc(o.club) +
                ' → ' +
                esc(p.name) +
                '</b><small>Teklif ' +
                money(o.fee) +
                ' · piyasa değeri ' +
                money(p.value) +
                (p.wantsOut ? ' · oyuncu gitmek istiyor' : '') +
                (o.text ? ' · ' + esc(o.text) : '') +
                '</small></div>' +
                (o.status === 'countered'
                  ? tag('Yanıt bekleniyor')
                  : '<div class="row">' +
                    btn('incoming', 'Kabul et', o.id + ':accept', 'gold') +
                    btn('incoming', '%10 fazlasını iste', o.id + ':counter:110') +
                    btn('incoming', '%25', o.id + ':counter:125', 'ghost') +
                    btn('incoming', '%50', o.id + ':counter:150', 'ghost') +
                    btn('incoming', 'Reddet', o.id + ':reject', 'danger') +
                    '</div>') +
                '</div>'
              );
            })
            .join('')
        : '<p>Bekleyen teklif yok. Transfer listesine koyduğun oyuncular daha çok teklif alır.</p>',
    ) +
    card(
      'Transfer listesi ve ayrılmak isteyenler',
      (listed.length
        ? listed
            .map(
              (p) =>
                '<div class="line"><div><b>' +
                esc(p.name) +
                '</b><small>' +
                posLabel(p) +
                ' · ' +
                money(p.value) +
                (p.wantsOut ? ' · ayrılmak istiyor' : '') +
                '</small></div>' +
                btn('transferList', p.listed ? 'Listeden çıkar' : 'Listeye koy', p.id, 'ghost') +
                '</div>',
            )
            .join('')
        : '<p>Listede oyuncu yok.</p>') +
        '<p class="hint">Oyuncuyu kadro ekranındaki profilinden de listeye koyabilirsin. Serbest kalma maddesi olan oyuncular bu bedel ödendiğinde reddedemeyeceğin şekilde ayrılır.</p>',
    )
  );
}
function contracts() {
  const s = app.s,
    team = s.teams.football;
  const list = [...team.roster].sort((a, b) => a.contract - b.contract || b.rating - a.rating);
  const chosen = team.roster.find((p) => p.id === app.renewPlayer);
  let form = '';
  if (chosen) {
    const dem = T.renewalDemand(s, chosen);
    form = card(
      esc(chosen.name) + ' ile sözleşme',
      '<p>Talep: yaklaşık ' +
        money(dem.wage) +
        '/hf, ' +
        dem.years[0] +
        '–' +
        dem.years[1] +
        ' yıl, rol: ' +
        T.ROLES_PROMISE.find(([k]) => k === dem.role)[1] +
        '.' +
        (dem.refuses ? ' <b class="negative">Oyuncu ayrılmak istiyor.</b>' : '') +
        (chosen.renewTalks?.season === s.season ? ' Sabır: ' + chosen.renewTalks.patience + '/3.' : '') +
        '</p>' +
        '<div class="form-grid">' +
        num('r-wage', 'Haftalık maaş (Mn €)', r2(dem.wage * 0.95), 0.001) +
        sel(
          'r-years',
          'Süre',
          [
            [1, '1 yıl'],
            [2, '2 yıl'],
            [3, '3 yıl'],
            [4, '4 yıl'],
            [5, '5 yıl'],
          ],
          dem.years[0],
        ) +
        sel(
          'r-role',
          'Rol sözü',
          T.ROLES_PROMISE.map(([k, l]) => [k, l]),
          dem.role,
        ) +
        '</div>' +
        '<div class="row">' +
        btn('renew', 'Teklif et', chosen.id, 'gold') +
        btn('renewClose', 'Kapat', '', 'ghost') +
        '</div>',
    );
  }
  return (
    form +
    card(
      'Kadro sözleşmeleri',
      '<div class="table-wrap"><table class="mini"><thead><tr><th>Oyuncu</th><th>Mevki</th><th>Yaş</th><th>Kalan</th><th>Maaş</th><th>Rol sözü</th><th></th></tr></thead><tbody>' +
        list
          .map(
            (p) =>
              '<tr class="' +
              (p.contract <= 1 ? 'warn' : '') +
              '"><td>' +
              esc(p.name) +
              (p.caps ? ' <small>(' + p.caps + ' milli maç)</small>' : '') +
              '</td><td><span class="pos">' +
              posLabel(p) +
              '</span></td><td>' +
              p.age +
              '</td><td>' +
              (p.contract <= 1 ? '<b class="negative">Sezon sonu</b>' : p.contract + ' yıl') +
              '</td><td>' +
              money(p.wage) +
              '</td><td>' +
              (p.promise
                ? T.ROLES_PROMISE.find(([k]) => k === p.promise.role)?.[1] +
                  (p.promise.broken ? ' <b class="negative">(tutulmadı)</b>' : '')
                : '–') +
              '</td><td>' +
              btn('renewOpen', 'Yenile', p.id, 'ghost') +
              '</td></tr>',
          )
          .join('') +
        '</tbody></table></div><p class="hint">Sözleşmesi sezon sonunda biten oyuncu yenilenmezse bedelsiz ayrılır.</p>',
    )
  );
}
function scouts() {
  const s = app.s;
  const slots = T.scoutSlots(s);
  return card(
    'Scout ağı (' + s.tw.scouting.length + '/' + slots + ')',
    "<p>Her scout bir oyuncuyu haftalarca izler. Bilgi arttıkça özellik aralıkları daralır, %60'ta not, %70'te karakter raporu gelir. Scout başına haftalık 0,02 Mn € masraf. Daha fazla scout için Yönetim ekranında scout ekibini geliştir.</p>" +
      (s.tw.scouting.length
        ? s.tw.scouting
            .map((a) => {
              const p = s.market.find((x) => x.id === a.id);
              return p
                ? '<div class="line"><div><b>' +
                    esc(p.name) +
                    '</b><small>' +
                    posLabel(p) +
                    ' · ' +
                    esc(p.club) +
                    '</small><progress max="100" value="' +
                    T.knowledge(s, p.id) +
                    '"></progress></div>' +
                    btn('profile', 'Aç', p.id, 'ghost') +
                    btn('scoutCancel', 'Bırak', p.id, 'ghost') +
                    '</div>'
                : '';
            })
            .join('')
        : '<p class="hint">Şu anda izlenen oyuncu yok.</p>'),
  );
}
function loans() {
  const s = app.s,
    team = s.teams.football;
  const ins = team.roster.filter((p) => p.loan);
  const outs = s.tw.loanedOut;
  const avg = team.roster.reduce((a, p) => a + p.rating, 0) / team.roster.length;
  // Loan candidates: young players, fringe players and anyone already on the list.
  const listable = team.roster.filter((p) => !p.loan && (p.loanList || p.age <= 23 || p.rating < avg - 5));
  const w = T.windowState(s);
  return (
    card(
      'Kiraladığımız oyuncular',
      ins.length
        ? ins
            .map(
              (p) =>
                '<div class="line"><div><b>' +
                esc(p.name) +
                '</b> ' +
                (p.promise?.broken ? tag('Söz tutulmadı', 'bad') : '') +
                '<small>' +
                esc(p.loan.from) +
                ' · ' +
                T.loanDurationLabel(p.loan) +
                ' · maaşın %' +
                p.loan.wagePct +
                "'i bizde · " +
                (p.stats?.apps || 0) +
                ' maç · söz: ' +
                (T.ROLES_PROMISE.find(([k]) => k === p.promise?.role)?.[1] || '–') +
                (p.loan.option
                  ? ' · ' + (p.loan.obligation ? 'zorunlu alım ' : 'opsiyon ') + money(p.loan.option)
                  : '') +
                '</small></div>' +
                (p.loan.option && !p.loan.obligation && w.open
                  ? btn('loanOption', 'Opsiyonu kullan', p.id, 'gold')
                  : '') +
                btn('player', 'Profil', p.id, 'ghost') +
                '</div>',
            )
            .join('')
        : '<p>Kiralık oyuncu yok. Oyuncu pazarında bir oyuncu seçip "Kirala" ile teklif yapabilirsin.</p>',
    ) +
    card(
      'Kiraya verdiklerimiz',
      outs.length
        ? outs
            .map(
              (e) =>
                '<div class="line"><div><b>' +
                esc(e.player.name) +
                '</b><small>' +
                esc(e.club) +
                ' (seviye ' +
                e.level +
                ') · ' +
                T.loanDurationLabel(e) +
                ' · ' +
                e.apps +
                ' maç, ' +
                e.goals +
                ' gol' +
                (e.apps ? ', ort. ' + (e.ratingSum / e.apps).toFixed(2) : '') +
                ' · güç ' +
                e.start +
                ' → ' +
                e.player.rating +
                ' · maaşın %' +
                (100 - e.wagePct) +
                "'i bizde</small></div>" +
                (e.recall ? btn('loanRecall', 'Geri çağır', e.player.id, 'ghost') : '') +
                '</div>',
            )
            .join('')
        : '<p>Kiraya verilmiş oyuncu yok.</p>',
    ) +
    card(
      'Kiralık listesi',
      '<p class="hint">Listeye koyduğun oyunculara transfer dönemlerinde kiralık teklifleri gelir. Gençler başka kulüpte oynayarak daha hızlı gelişir.</p>' +
        listable
          .sort((a, b) => a.age - b.age)
          .map(
            (p) =>
              '<div class="line"><div><b>' +
              esc(p.name) +
              '</b><small>' +
              posLabel(p) +
              ' · ' +
              p.age +
              ' yaş · ' +
              (p.stats?.apps || 0) +
              ' maç</small></div>' +
              btn(
                'loanList',
                p.loanList ? 'Listeden çıkar' : 'Kiralık listesine koy',
                p.id,
                p.loanList ? 'gold' : 'ghost',
              ) +
              '</div>',
          )
          .join(''),
    )
  );
}
function budget() {
  const s = app.s,
    b = s.tw.budget;
  const wages = T.footballWages(s);
  return (
    '<div class="two">' +
    card(
      'Transfer bütçesi',
      '<dl class="facts"><dt>Ayrılan</dt><dd>' +
        money(b.transfer) +
        '</dd><dt>Bekleyen anlaşmalar</dt><dd>' +
        money(T.committed(s)) +
        '</dd><dt>Kullanılabilir</dt><dd><b>' +
        money(T.remainingTransfer(s)) +
        '</b></dd></dl>' +
        '<p class="hint">Satışlardan gelen paranın %50\'si transfer bütçesine eklenir.</p><div class="row">' +
        btn('budgetRequest', 'Yönetimden ek bütçe iste', '', b.requested ? 'ghost' : 'gold') +
        '</div>',
    ) +
    card(
      'Maaş bütçesi',
      '<dl class="facts"><dt>Haftalık limit</dt><dd>' +
        money(b.wage) +
        '</dd><dt>Mevcut maaşlar</dt><dd>' +
        money(wages) +
        '</dd><dt>Boşluk</dt><dd><b>' +
        money(Math.max(0, b.wage - wages)) +
        '</b></dd></dl>' +
        '<div class="row">' +
        btn('budgetShift', '1 Mn transfer → +0,04 maaş', 'toWage') +
        btn('budgetShift', '0,04 maaş → +0,8 Mn transfer', 'toTransfer', 'ghost') +
        '</div>',
    ) +
    '</div>' +
    card(
      'Gelecek ödemeler',
      s.tw.payables.length
        ? s.tw.payables
            .map(
              (x) =>
                '<div class="line"><div><b>' +
                esc(x.label) +
                '</b><small>' +
                esc(x.club) +
                ' · sezon ' +
                x.season +
                ' başında</small></div><span class="negative">' +
                money(x.amount) +
                '</span></div>',
            )
            .join('')
        : '<p>Taksitli ödeme yok.</p>',
    )
  );
}

/** Reads the forms of the transfer centre. */
export function readBid() {
  const v = (id) => document.getElementById(id)?.value;
  return {
    fee: Number(v('bid-fee')),
    installments: Number(v('bid-inst')),
    addOn: Number(v('bid-addon')) || 0,
    sellOn: Number(v('bid-sellon')) || 0,
    swap: v('bid-swap') || null,
  };
}
export function readTerms() {
  const v = (id) => document.getElementById(id)?.value;
  return {
    wage: Number(v('t-wage')),
    years: Number(v('t-years')),
    signOn: Number(v('t-signon')) || 0,
    agentFee: Number(v('t-agent')) || 0,
    release: v('t-release') ? Number(v('t-release')) : null,
    role: v('t-role'),
  };
}
export function readRenewal() {
  const v = (id) => document.getElementById(id)?.value;
  return { wage: Number(v('r-wage')), years: Number(v('r-years')), role: v('r-role') };
}
export function readLoan() {
  const v = (id) => document.getElementById(id)?.value;
  return {
    duration: v('l-dur'),
    wagePct: Number(v('l-pct')),
    fee: Number(v('l-fee')) || 0,
    option: v('l-opt') ? Number(v('l-opt')) : null,
    obligation: v('l-obl') === '1',
    role: v('l-role'),
  };
}
