// FM-style football screens: squad list, player profile, tactics board and matchday hub.
import * as E from '../engine.js';
import {
  esc,
  money,
  btn,
  card,
  segmented,
  attrClass,
  ratingClass,
  stars,
  metric,
  metrics,
} from '../ui/dom.js';
import { app } from '../ui/state.js';
import { portrait } from '../ui/widgets.js';

const FM = E.FM;
const team = () => app.s.teams.football;
// Stars are relative to the best current player in the squad, as in FM.
const ref = () => Math.max(...(team()?.roster || []).map((p) => p.rating), 50);
const shortName = (n) => {
  const parts = String(n).split(' ');
  return parts.length > 1 ? parts[0][0] + '. ' + parts.slice(1).join(' ') : n;
};
const posLabel = (p) => FM.POSITIONS[FM.bestPosition(p)].label;
const allPositions = (p) =>
  Object.entries(p.positions || {})
    .filter(([, v]) => v >= 13)
    .sort((a, b) => b[1] - a[1])
    .map(([k]) => FM.POSITIONS[k].label)
    .join(', ');
const condBar = (v) =>
  '<span class="cond" title="Kondisyon %' +
  Math.round(v) +
  '"><i style="--v:' +
  Math.round(v) +
  '%"></i></span>';
const status = (p) =>
  (p.loan ? '<span class="tag">Kiralık · ' + esc(p.loan.from) + '</span> ' : '') +
  (p.injury
    ? '<span class="tag bad">Sakat ' + p.injury + ' hf</span>'
    : p.suspended
      ? '<span class="tag bad">Cezalı</span>'
      : '');
const moraleWord = (m = 70) =>
  m >= 85 ? 'Çok iyi' : m >= 70 ? 'İyi' : m >= 55 ? 'Normal' : m >= 40 ? 'Düşük' : 'Çok düşük';
const noFootball = () =>
  card(
    'Futbol takımı yok',
    '<p>Bu kariyerde futbol branşı açık değil. Branşlar ekranından açabilirsin.</p>' +
      btn('sport', 'Branşları aç', 'football', 'gold'),
  );

// ---- Squad -------------------------------------------------------------------------------------
const POS_ORDER = ['GK', 'DR', 'DC', 'DL', 'WBR', 'WBL', 'DM', 'MR', 'MC', 'ML', 'AMR', 'AMC', 'AML', 'ST'];
export function squad() {
  const t = team();
  if (!t?.tactic) return noFootball();
  const xi = new Set(t.tactic.slots.map((x) => x.player));
  const sorters = {
    pos: (a, b) =>
      POS_ORDER.indexOf(FM.bestPosition(a)) - POS_ORDER.indexOf(FM.bestPosition(b)) || b.rating - a.rating,
    rating: (a, b) => b.rating - a.rating,
    potential: (a, b) => (b.potential || 0) - (a.potential || 0),
    age: (a, b) => a.age - b.age,
    form: (a, b) => (E.avgRating(b) || 0) - (E.avgRating(a) || 0),
    goals: (a, b) => (b.stats?.goals || 0) - (a.stats?.goals || 0),
  };
  const list = [...t.roster].sort(sorters[app.squadSort] || sorters.pos);
  const th = (k, label, cls = '') =>
    '<th class="' +
    cls +
    '"><button type="button" data-action="squadSort" data-id="' +
    k +
    '"' +
    (app.squadSort === k ? ' aria-pressed="true"' : '') +
    '>' +
    label +
    '</button></th>';
  const wages = t.roster.reduce((a, p) => a + p.wage, 0);
  return (
    '<div class="page-head"><div><h1>Kadro</h1><p>' +
    t.roster.length +
    ' oyuncu · ortalama yaş ' +
    (t.roster.reduce((a, p) => a + p.age, 0) / t.roster.length).toFixed(1) +
    ' · haftalık maaş ' +
    money(wages) +
    '</p></div>' +
    btn('nav', 'Taktiğe git', 'tactics', 'gold') +
    '</div>' +
    '<div class="table-wrap"><table class="squad"><thead><tr>' +
    th('pos', 'Mevki') +
    '<th>Oyuncu</th>' +
    th('age', 'Yaş', 'hide-s') +
    th('rating', 'Güç') +
    th('potential', 'Potansiyel', 'hide-s') +
    '<th>Kond.</th><th class="hide-s">Moral</th><th class="hide-s">Maç</th>' +
    th('goals', 'Gol') +
    '<th class="hide-s">Asist</th>' +
    th('form', 'Ort.') +
    '</tr></thead><tbody>' +
    list
      .map((p) => {
        const avg = E.avgRating(p);
        return (
          '<tr class="' +
          (xi.has(p.id) ? 'xi' : '') +
          '" data-action="player" data-id="' +
          esc(p.id) +
          '" tabindex="0">' +
          '<td><span class="pos">' +
          posLabel(p) +
          '</span></td>' +
          '<td><b>' +
          esc(p.name) +
          '</b> ' +
          status(p) +
          '<small class="show-s">' +
          p.age +
          ' yaş · ' +
          allPositions(p) +
          '</small></td>' +
          '<td class="hide-s">' +
          p.age +
          '</td>' +
          '<td>' +
          stars(p.rating, ref()) +
          '</td>' +
          '<td class="hide-s">' +
          stars(p.potential || p.rating, ref()) +
          '</td>' +
          '<td>' +
          condBar(p.fitness ?? 90) +
          '</td>' +
          '<td class="hide-s">' +
          moraleWord(p.morale) +
          '</td>' +
          '<td class="hide-s num">' +
          (p.stats?.apps || 0) +
          '</td>' +
          '<td class="num">' +
          (p.stats?.goals || 0) +
          '</td>' +
          '<td class="hide-s num">' +
          (p.stats?.assists || 0) +
          '</td>' +
          '<td class="num">' +
          (avg ? '<span class="rt ' + ratingClass(avg) + '">' + avg.toFixed(2) + '</span>' : '–') +
          '</td></tr>'
        );
      })
      .join('') +
    '</tbody></table></div>' +
    '<p class="hint">İlk on bir koyu satırla gösterilir. Satıra dokunarak oyuncu profilini aç.</p>'
  );
}

// ---- Player profile ------------------------------------------------------------------------------
export function attributeGrid(p, fuzz = 0) {
  const gk = FM.bestPosition(p) === 'GK';
  const groups = gk
    ? [
        ['Kalecilik', FM.ATTRIBUTES.goalkeeping],
        ['Zihinsel', FM.ATTRIBUTES.mental],
        ['Fiziksel', FM.ATTRIBUTES.physical],
      ]
    : [
        ['Teknik', FM.ATTRIBUTES.technical],
        ['Zihinsel', FM.ATTRIBUTES.mental],
        ['Fiziksel', FM.ATTRIBUTES.physical],
      ];
  const key = new Set(
    Object.keys(FM.POSITION_WEIGHTS[FM.bestPosition(p)] || {}).filter(
      (k) => FM.POSITION_WEIGHTS[FM.bestPosition(p)][k] >= 3,
    ),
  );
  return (
    '<div class="attrs">' +
    groups
      .map(
        ([title, list]) =>
          '<div><h3>' +
          title +
          '</h3>' +
          list
            .map(([k, l], i) => {
              const v = p.attrs[k];
              let shown = String(v);
              if (fuzz) {
                const off = (p.id.charCodeAt(i % p.id.length) + i) % (fuzz + 1);
                shown = Math.max(1, v - off) + '–' + Math.min(20, v - off + fuzz);
              }
              return (
                '<div class="attr-row' +
                (key.has(k) ? ' key' : '') +
                '"><span>' +
                l +
                '</span><b class="' +
                attrClass(v) +
                (fuzz ? ' range' : '') +
                '">' +
                shown +
                '</b></div>'
              );
            })
            .join('') +
          '</div>',
      )
      .join('') +
    '</div><p class="hint">Vurgulu özellikler oyuncunun en iyi mevkisi için kilit özelliklerdir.' +
    (fuzz ? ' Aralıklar scout raporu tahminidir; scout ekibini geliştirdikçe netleşir.' : '') +
    '</p>'
  );
}
export function positionMap(p) {
  return (
    '<div class="pos-map" aria-label="Oynayabildiği mevkiler">' +
    Object.entries(FM.POSITIONS)
      .map(([k, v]) => {
        const f = FM.familiarity(p, k);
        const cls = f >= 18 ? 'natural' : f >= 13 ? 'good' : f >= 9 ? 'ok' : '';
        return cls
          ? '<i class="' +
              cls +
              '" style="left:' +
              v.x +
              '%;top:' +
              (100 - v.y) +
              '%" title="' +
              v.name +
              '">' +
              v.label +
              '</i>'
          : '';
      })
      .join('') +
    '</div>'
  );
}
export function player() {
  const t = team(),
    p = t?.roster.find((x) => x.id === app.player);
  if (!p) return squad();
  const st = p.stats || {},
    avg = E.avgRating(p);
  const best = FM.bestPosition(p);
  const history = (p.history || []).filter((h) => h.apps);
  return (
    '<div class="page-head"><div>' +
    btn('nav', '‹ Kadro', 'squad', 'ghost') +
    '<h1>' +
    esc(p.name) +
    '</h1><p>' +
    FM.POSITIONS[best].name +
    ' · ' +
    p.age +
    ' yaş · ' +
    (p.foot || 'Sağ') +
    ' ayak ' +
    status(p) +
    '</p></div></div>' +
    '<div class="profile-grid">' +
    card(
      'Genel',
      '<div class="dynasty-player-hero">'+portrait(p)+'<div><small>KURGUSAL SPORCU</small><h2>'+esc(p.name)+'</h2><strong>'+p.rating+' OVR</strong></div></div><dl class="facts"><dt>Mevcut yetenek</dt><dd>' +
        stars(p.rating, ref()) +
        ' <small>' +
        p.rating +
        '</small></dd><dt>Potansiyel</dt><dd>' +
        stars(p.potential || p.rating, ref()) +
        '</dd><dt>Değer</dt><dd>' +
        money(p.value) +
        '</dd><dt>Maaş</dt><dd>' +
        money(p.wage) +
        ' / hafta</dd><dt>Sözleşme</dt><dd>' +
        p.contract +
        ' sezon</dd><dt>Kondisyon</dt><dd>' +
        condBar(p.fitness ?? 90) +
        ' %' +
        Math.round(p.fitness ?? 90) +
        '</dd><dt>Moral</dt><dd>' +
        moraleWord(p.morale) +
        (p.wantsOut ? ' <span class="tag bad">Ayrılmak istiyor</span>' : '') +
        (p.listed ? ' <span class="tag">Transfer listesinde</span>' : '') +
        '</dd><dt>Uyruk</dt><dd>' +
        esc(p.nation || '') +
        (p.caps ? ' · ' + p.caps + ' milli maç' + (p.intGoals ? ', ' + p.intGoals + ' gol' : '') : '') +
        '</dd>' +
        (p.promise
          ? '<dt>Rol sözü</dt><dd>' +
            esc(E.TRANSFER.ROLES_PROMISE.find(([k]) => k === p.promise.role)?.[1] || '') +
            (p.promise.broken ? ' <span class="tag bad">Tutulmadı</span>' : '') +
            '</dd>'
          : '') +
        (p.release ? '<dt>Serbest kalma</dt><dd>' + money(p.release) + '</dd>' : '') +
        '</dl>' +
        positionMap(p) +
        '<div class="row">' +
        (p.loan
          ? ''
          : btn('renewOpen', 'Sözleşme yenile', p.id, 'ghost') +
            btn(
              'transferList',
              p.listed ? 'Transfer listesinden çıkar' : 'Transfer listesine koy',
              p.id,
              'ghost',
            ) +
            btn(
              'loanList',
              p.loanList ? 'Kiralık listesinden çıkar' : 'Kiralık listesine koy',
              p.id,
              'ghost',
            )) +
        (p.loan ? '' : btn('sellPlayer', 'Hemen sat · ' + money(p.value * 0.8), p.id, 'danger')) +
        '</div>',
    ) +
    card('Özellikler', attributeGrid(p), 'span2') +
    talkCard(p) +
    card(
      'Bu sezon',
      metrics(
        metric('Maç', st.apps || 0, (st.minutes || 0) + ' dk'),
        metric('Gol', st.goals || 0, (st.assists || 0) + ' asist'),
        metric('Ort. reyting', avg ? avg.toFixed(2) : '–', (st.motm || 0) + ' kez maçın oyuncusu'),
        metric('Kart', (st.yellow || 0) + ' / ' + (st.red || 0), 'sarı / kırmızı'),
      ) +
        (history.length
          ? '<h3>Geçmiş sezonlar</h3><table class="mini"><thead><tr><th>Sezon</th><th>Maç</th><th>Gol</th><th>Asist</th><th>Ort.</th></tr></thead><tbody>' +
            history
              .map(
                (h) =>
                  '<tr><td>' +
                  h.season +
                  '</td><td>' +
                  h.apps +
                  '</td><td>' +
                  h.goals +
                  '</td><td>' +
                  h.assists +
                  '</td><td>' +
                  (h.ratingSum / h.apps).toFixed(2) +
                  '</td></tr>',
              )
              .join('') +
            '</tbody></table>'
          : ''),
    ) +
    '</div>'
  );
}

// ---- Tactics -------------------------------------------------------------------------------------
const DUTY_SHORT = { D: 'Sv', S: 'Ds', A: 'Hc' };
function suitability(p, pos) {
  const f = FM.familiarity(p, pos);
  return f >= 18 ? 'natural' : f >= 13 ? 'good' : f >= 9 ? 'ok' : 'poor';
}
export function tactics() {
  const t = team();
  if (!t?.tactic) return noFootball();
  FM.validateTactic(t.tactic, t.roster);
  const tac = t.tactic,
    byId = new Map(t.roster.map((p) => [p.id, p])),
    coords = FM.slotCoords(tac.formation);
  const sel = app.tacticSlot;
  const pitch =
    '<div class="pitch" role="group" aria-label="Diziliş ' +
    tac.formation +
    '"><div class="pitch-lines"></div>' +
    tac.slots
      .map((slot, i) => {
        const p = byId.get(slot.player),
          r = FM.roleFor(slot.pos, slot.role);
        return (
          '<button type="button" class="token ' +
          (p ? suitability(p, slot.pos) : 'empty') +
          (sel === i ? ' sel' : '') +
          '" style="--x:' +
          coords[i].x +
          ';--y:' +
          coords[i].y +
          '" data-action="slot" data-id="' +
          i +
          '">' +
          '<span class="shirt-no">' +
          FM.POSITIONS[slot.pos].label +
          '</span><b>' +
          (p ? esc(shortName(p.name)) : 'Boş') +
          '</b><small>' +
          esc(r.name) +
          ' · ' +
          DUTY_SHORT[slot.duty] +
          '</small>' +
          (p ? condBar(p.fitness ?? 90) : '') +
          '</button>'
        );
      })
      .join('') +
    '</div>';
  let panel;
  if (sel !== null && tac.slots[sel]) {
    const slot = tac.slots[sel],
      roles = FM.ROLES[slot.pos] || [],
      role = FM.roleFor(slot.pos, slot.role);
    const candidates = t.roster
      .map((p) => ({ p, v: FM.slotRating(p, slot.pos) }))
      .sort((a, b) => b.v - a.v)
      .slice(0, 12);
    panel = card(
      FM.POSITIONS[slot.pos].name + ' (' + FM.POSITIONS[slot.pos].label + ')',
      '<h3>Rol</h3>' +
        segmented(
          'slotRole',
          String(sel),
          roles.map((r) => [r.id, r.name]),
          slot.role,
        ) +
        '<h3>Görev</h3>' +
        segmented(
          'slotDuty',
          String(sel),
          role.duties.map((d) => [d, FM.DUTIES[d]]),
          slot.duty,
        ) +
        '<h3>Oyuncu</h3><div class="pick-list">' +
        candidates
          .map(({ p, v }) => {
            const blocked = p.injury || p.suspended;
            return (
              '<button type="button" class="pick ' +
              (p.id === slot.player ? 'on' : '') +
              '" data-action="slotPlayer" data-id="' +
              sel +
              ':' +
              esc(p.id) +
              '"' +
              (blocked ? ' disabled' : '') +
              '>' +
              '<span class="fit ' +
              suitability(p, slot.pos) +
              '"></span><b>' +
              esc(p.name) +
              '</b><small>' +
              allPositions(p) +
              ' · ' +
              p.age +
              ' yaş ' +
              status(p) +
              '</small>' +
              condBar(p.fitness ?? 90) +
              '<strong>' +
              v +
              '</strong></button>'
            );
          })
          .join('') +
        '</div><div class="row">' +
        btn('slotClose', 'Kapat', '', 'ghost') +
        '</div>',
      'slot-panel',
    );
  } else {
    panel = card(
      'Takım talimatları',
      Object.entries(FM.INSTRUCTIONS)
        .filter(([k]) => k !== 'mentality')
        .map(
          ([k, v]) =>
            '<div class="ins"><span>' +
            v.label +
            '</span>' +
            segmented('instruction', k, v.options, tac.instructions[k]) +
            '</div>',
        )
        .join(''),
      'ins-panel',
    );
  }
  const xi = new Set(tac.slots.map((x) => x.player));
  const bench = t.roster.filter((p) => !xi.has(p.id)).sort((a, b) => b.rating - a.rating);
  const strength = FM.xiStrength(t);
  return (
    '<div class="page-head"><div><h1>Taktik</h1><p>Diziliş, roller ve talimatlar maç motorunu doğrudan etkiler.</p></div>' +
    btn('autoPick', 'En iyi kadroyu seç', '', 'ghost') +
    '</div>' +
    '<div class="tactic-bar"><label>Diziliş<select id="formation">' +
    Object.keys(FM.FORMATIONS)
      .map((f) => '<option' + (f === tac.formation ? ' selected' : '') + '>' + f + '</option>')
      .join('') +
    '</select></label>' +
    '<div class="meter"><span>Taktik uyumu</span><progress max="100" value="' +
    Math.round(tac.familiarity ?? 70) +
    '"></progress><b>%' +
    Math.round(tac.familiarity ?? 70) +
    '</b></div>' +
    '<div class="meter"><span>İlk 11 gücü</span><b>' +
    strength +
    '</b></div></div>' +
    '<div class="ins wide"><span>Mentalite</span>' +
    segmented('instruction', 'mentality', FM.INSTRUCTIONS.mentality.options, tac.instructions.mentality) +
    '</div>' +
    '<div class="tactic-grid">' +
    pitch +
    '<div>' +
    panel +
    '</div></div>' +
    '<div class="legend"><span class="fit natural"></span>Doğal mevki <span class="fit good"></span>Yetkin <span class="fit ok"></span>Yabancı değil <span class="fit poor"></span>Uygun değil</div>' +
    card(
      'Yedekler ve kadro dışı',
      '<div class="bench">' +
        bench
          .map(
            (p) =>
              '<button type="button" class="bench-p" data-action="player" data-id="' +
              esc(p.id) +
              '"><span class="pos">' +
              posLabel(p) +
              '</span><b>' +
              esc(p.name) +
              '</b>' +
              stars(p.rating, ref()) +
              condBar(p.fitness ?? 90) +
              status(p) +
              '</button>',
          )
          .join('') +
        '</div>',
    ) +
    setPieces(t) +
    opponentCard()
  );
}

// ---- Matchday ------------------------------------------------------------------------------------
const STYLE = { short: 'kısa pas', mixed: 'karışık pas', direct: 'direkt oyun' };
const PRESS = { low: 'düşük pres', mid: 'orta blok', high: 'yüksek pres' };
export function opponentCard() {
  const o = E.opponentPreview(app.s);
  if (!o) return '';
  const diff = o.ours - o.strength;
  return card(
    'Sıradaki rakip: ' + esc(o.name),
    '<p>' +
      (o.home ? 'İç saha' : 'Deplasman') +
      ' · ligde ' +
      o.rank +
      '. sırada · ' +
      esc(o.form) +
      '</p>' +
      '<div class="versus"><div><small>Bizim ilk 11</small><b>' +
      o.ours +
      '</b></div><div class="vs-bar"><i style="--a:' +
      Math.round(50 + diff * 2.5) +
      '%"></i></div><div><small>Rakip ilk 11</small><b>' +
      o.strength +
      '</b></div></div>' +
      '<p>Rakip genelde <b>' +
      o.formation +
      '</b> ile, ' +
      STYLE[o.passing] +
      ' ve ' +
      PRESS[o.press] +
      ' ile oynuyor.</p>' +
      '<h3>Dikkat edilecek oyuncular</h3>' +
      o.key
        .map(
          (k) =>
            '<div class="line"><span class="pos">' +
            k.pos +
            '</span><b>' +
            esc(k.name) +
            '</b>' +
            stars(k.rating, ref()) +
            '</div>',
        )
        .join('') +
      '<p class="hint">Yardımcı antrenör: ' +
      (diff > 4
        ? 'Kağıt üzerinde daha güçlüyüz; pozitif mentalite ile oyunu kontrol edebiliriz.'
        : diff < -4
          ? 'Rakip daha güçlü; temkinli mentalite ve kontra atak işe yarayabilir.'
          : 'Dengeli bir maç bekliyorum; detaylar belirleyecek.') +
      '</p>',
  );
}
export function matchday() {
  const s = app.s,
    t = team();
  if (!t?.tactic) return noFootball();
  const table = E.standings(t);
  const scorers = [...t.roster]
    .filter((p) => p.stats?.goals)
    .sort((a, b) => b.stats.goals - a.stats.goals)
    .slice(0, 5);
  const top = [...t.roster]
    .filter((p) => p.stats?.apps >= 2)
    .sort((a, b) => E.avgRating(b) - E.avgRating(a))
    .slice(0, 5);
  return (
    '<div class="page-head"><div><h1>Maç günü</h1><p>Sezon ' +
    s.season +
    ', hafta ' +
    s.week +
    ' / ' +
    E.SEASON_WEEKS +
    '</p></div></div>' +
    '<div class="two">' +
    opponentCard() +
    card(
      'Maça hazırlık',
      '<p>Maçı canlı yönetebilir ya da sonucu yardımcı antrenörüne bırakabilirsin. Hızlı sonuçta takımı mevcut taktiğinle o yönetir.</p>' +
        '<div class="row">' +
        btn('live', s.live ? 'Maça dön' : 'Maçı canlı yönet', 'football', 'gold') +
        btn('next', 'Hızlı sonuç ve haftayı bitir', '', '') +
        '</div>' +
        '<div class="row">' +
        btn('nav', 'Taktiği düzenle', 'tactics', 'ghost') +
        btn('nav', 'Kadroyu gör', 'squad', 'ghost') +
        '</div>',
    ) +
    '</div><div class="two">' +
    pressCard() +
    preTalkCard() +
    '</div><div class="two">' +
    card(
      'Son maçlar',
      (t.results || []).length
        ? t.results
            .map((r, i) => {
              const res = r.us > r.them ? 'G' : r.us < r.them ? 'M' : 'B';
              return (
                '<div class="line result"><span class="form-' +
                res +
                '">' +
                res +
                '</span><div><b>' +
                esc(s.club) +
                ' ' +
                r.us +
                '–' +
                r.them +
                ' ' +
                esc(r.opponent) +
                '</b><small>Sezon ' +
                r.season +
                ', hafta ' +
                r.week +
                (r.report?.home ? ' · iç saha' : ' · deplasman') +
                '</small></div>' +
                btn('report', 'Rapor', String(i), 'ghost') +
                '</div>'
              );
            })
            .join('')
        : '<p>Bu sezon henüz maç oynanmadı.</p>',
    ) +
    card(
      (s.world ? E.DIVISIONS[E.ourDivision(s)] : 'Lig tablosu') +
        '<small class="zone-legend">' +
        (E.ourDivision(s) === 1
          ? 'İlk 3: Avrupa kupası · son 3: küme düşme'
          : "İlk 3: Süper Lig'e yükselme") +
        '</small>',
      '<div class="table-wrap"><table class="mini"><thead><tr><th>#</th><th>Kulüp</th><th>O</th><th>G</th><th>B</th><th>M</th><th>AV</th><th>P</th></tr></thead><tbody>' +
        table
          .map(
            (r, i) =>
              '<tr class="' +
              (r.id === 'us' ? 'ours ' : '') +
              (i < 3 ? 'zone-up' : E.ourDivision(s) === 1 && i >= table.length - 3 ? 'zone-down' : '') +
              '"><td>' +
              (i + 1) +
              '</td><td>' +
              esc(r.name) +
              '</td><td>' +
              r.p +
              '</td><td>' +
              r.w +
              '</td><td>' +
              r.d +
              '</td><td>' +
              r.l +
              '</td><td>' +
              (r.f - r.a) +
              '</td><td><b>' +
              r.pts +
              '</b></td></tr>',
          )
          .join('') +
        '</tbody></table></div>',
    ) +
    '</div><div class="two">' +
    card(
      'Gol krallığı',
      scorers.length
        ? scorers
            .map(
              (p) =>
                '<div class="line"><b>' +
                esc(p.name) +
                '</b><span>' +
                p.stats.goals +
                ' gol · ' +
                p.stats.assists +
                ' asist</span></div>',
            )
            .join('')
        : '<p>Henüz gol yok.</p>',
    ) +
    card(
      'Formdaki oyuncular',
      top.length
        ? top
            .map(
              (p) =>
                '<div class="line"><b>' +
                esc(p.name) +
                '</b><span class="rt ' +
                ratingClass(E.avgRating(p)) +
                '">' +
                E.avgRating(p).toFixed(2) +
                '</span></div>',
            )
            .join('')
        : '<p>İki maç sonra burada formdaki oyuncular listelenir.</p>',
    ) +
    '</div>' +
    ((t.progress || []).length
      ? card(
          'Gelişim raporu',
          t.progress
            .slice(0, 6)
            .map(
              (c) =>
                '<div class="line"><b>' +
                esc(c.name) +
                '</b><span class="positive">' +
                c.from +
                ' → ' +
                c.to +
                '</span><small>S' +
                c.season +
                ' H' +
                c.week +
                '</small></div>',
            )
            .join(''),
        )
      : '')
  );
}

// ---- Training ----------------------------------------------------------------------------------
const INTENSITY = [
  ['rest', 'Dinlenme'],
  ['balanced', 'Dengeli'],
  ['intense', 'Yoğun'],
];
export function training() {
  const t = team();
  if (!t?.tactic) return noFootball();
  const focus = t.focus || 'general';
  const F = E.TRAINING_FOCUS;
  const attrOptions = (p) =>
    '<option value="">Genel</option>' +
    Object.entries(FM.ATTRIBUTES)
      .filter(([g]) => (FM.bestPosition(p) === 'GK' ? g !== 'technical' || true : g !== 'goalkeeping'))
      .map(
        ([g, list]) =>
          '<optgroup label="' +
          { technical: 'Teknik', mental: 'Zihinsel', physical: 'Fiziksel', goalkeeping: 'Kalecilik' }[g] +
          '">' +
          list
            .map(
              ([k, l]) =>
                '<option value="' +
                k +
                '"' +
                (p.trainFocus === k ? ' selected' : '') +
                '>' +
                l +
                ' (' +
                p.attrs[k] +
                ')</option>',
            )
            .join('') +
          '</optgroup>',
      )
      .join('');
  const posOptions = (p) =>
    '<option value="">Yok</option>' +
    Object.entries(FM.POSITIONS)
      .filter(([k]) => FM.familiarity(p, k) < 18)
      .map(
        ([k, v]) =>
          '<option value="' +
          k +
          '"' +
          (p.trainPos === k ? ' selected' : '') +
          '>' +
          v.label +
          ' · ' +
          v.name +
          ' (' +
          FM.familiarity(p, k) +
          '/20)</option>',
      )
      .join('');
  const list = [...t.roster].sort((a, b) => a.age - b.age);
  return (
    '<div class="page-head"><div><h1>Antrenman</h1><p>Haftalık odak, yoğunluk ve bireysel çalışma oyuncuların gelişimini belirler.</p></div></div>' +
    '<div class="two">' +
    card(
      'Haftalık program',
      '<div class="ins"><span>Odak</span>' +
        segmented(
          'trainFocus',
          '',
          Object.entries(F).map(([k, v]) => [k, v.label]),
          focus,
        ).replaceAll('data-id=":', 'data-id="') +
        '</div>' +
        '<p class="hint">' +
        esc(F[focus].text) +
        '</p>' +
        '<div class="ins"><span>Yoğunluk</span>' +
        segmented('trainIntensity', '', INTENSITY, t.training || 'balanced').replaceAll(
          'data-id=":',
          'data-id="',
        ) +
        '</div>' +
        '<p class="hint">Yoğun antrenman gelişimi hızlandırır ama sakatlık riskini artırır ve kondisyonu düşürür. Dinlenme kondisyonu toplar.</p>',
    ) +
    card(
      'Gelişim raporu',
      (t.progress || []).length
        ? t.progress
            .slice(0, 8)
            .map(
              (c) =>
                '<div class="line"><b>' +
                esc(c.name) +
                '</b>' +
                (c.learned
                  ? '<span class="positive">' + FM.POSITIONS[c.learned].name + ' mevkisini öğrendi</span>'
                  : '<span class="positive">' + c.from + ' → ' + c.to + '</span>') +
                '<small>S' +
                c.season +
                ' H' +
                c.week +
                '</small></div>',
            )
            .join('')
        : '<p>Oyuncular geliştikçe burada görünecek.</p>',
    ) +
    '</div>' +
    card(
      'Bireysel antrenman',
      '<div class="table-wrap"><table class="mini train"><thead><tr><th>Oyuncu</th><th>Yaş</th><th>Güç / Potansiyel</th><th>Özel çalışma</th><th>Yeni mevki</th></tr></thead><tbody>' +
        list
          .map(
            (p) =>
              '<tr><td><span class="pos">' +
              posLabel(p) +
              '</span> ' +
              esc(p.name) +
              '</td><td>' +
              p.age +
              '</td><td>' +
              stars(p.rating, ref()) +
              ' / ' +
              stars(p.potential || p.rating, ref()) +
              '</td>' +
              '<td><select data-ptrain="' +
              esc(p.id) +
              '" data-kind="focus" aria-label="' +
              esc(p.name) +
              ' özel çalışma">' +
              attrOptions(p) +
              '</select></td>' +
              '<td><select data-ptrain="' +
              esc(p.id) +
              '" data-kind="pos" aria-label="' +
              esc(p.name) +
              ' yeni mevki">' +
              posOptions(p) +
              '</select>' +
              (p.trainPos ? ' <small>' + FM.familiarity(p, p.trainPos) + '/20</small>' : '') +
              '</td></tr>',
          )
          .join('') +
        '</tbody></table></div><p class="hint">Özel çalışma seçilen özelliğin gelişme şansını artırır. Yeni mevki eğitimi haftalar içinde oyuncuya o mevkiyi öğretir (18/20 olunca öğrenilmiş sayılır). Gençler daha hızlı öğrenir.</p>',
    )
  );
}
export function setPieces(t) {
  const takers = t.tactic.takers || {};
  const opts = (role) =>
    '<option value="">Otomatik (en iyisi)</option>' +
    [...t.roster]
      .filter((p) => !p.injury)
      .sort((a, b) => {
        const key = { captain: 'leadership', penalty: 'penalty', corner: 'corners', freeKick: 'freeKick' }[
          role
        ];
        return b.attrs[key] - a.attrs[key];
      })
      .map((p) => {
        const key = { captain: 'leadership', penalty: 'penalty', corner: 'corners', freeKick: 'freeKick' }[
          role
        ];
        return (
          '<option value="' +
          esc(p.id) +
          '"' +
          (takers[role] === p.id ? ' selected' : '') +
          '>' +
          esc(p.name) +
          ' (' +
          p.attrs[key] +
          ')</option>'
        );
      })
      .join('');
  return card(
    'Duran toplar ve kaptan',
    '<div class="form-grid">' +
      Object.entries(E.TAKER_ROLES)
        .map(([k, l]) => '<label>' + l + '<select data-taker="' + k + '">' + opts(k) + '</select></label>')
        .join('') +
      '</div><p class="hint">Kaptanın liderliği takımın maç içindeki havasını etkiler. Görevli oyuncu sahada değilse en iyi aday kullanılır.</p>',
  );
}

// ---- Media and man-management ---------------------------------------------------------------------
export function pressCard() {
  const s = app.s;
  const press = E.pressConference(s);
  if (!press) return '';
  const body = press.done
    ? '<p>' +
      (press.skipped ? '' : 'Basın toplantısı tamamlandı. ') +
      press.summary.map(esc).join(' · ') +
      '</p>'
    : press.questions
        .map(
          (q) =>
            '<div class="press-q"><p><b>' +
            esc(q.text) +
            '</b></p>' +
            (q.answer
              ? '<p class="hint">Yanıt: ' + esc(q.answers.find((a) => a.id === q.answer).text) + '</p>'
              : '<div class="press-answers">' +
                q.answers.map((a) => btn('pressAnswer', esc(a.text), q.id + '|' + a.id, 'ghost')).join('') +
                '</div>') +
            '</div>',
        )
        .join('') +
      '<div class="row">' +
      btn('pressSkip', 'Yardımcım katılsın', '', 'ghost') +
      '</div>';
  return card('Maç öncesi basın toplantısı', body, 'press');
}
export function preTalkCard() {
  const t = team();
  return card(
    'Maç öncesi takım konuşması',
    '<p class="hint">Hızlı sonuçta yardımcın bu konuşmayı yapar. Canlı maçta soyunma odasında kendin seçersin.</p>' +
      segmented('preTalk', '', [['', 'Yok'], ...Object.entries(E.PRE_TALKS)], t.preTalk || '').replaceAll(
        'data-id=":',
        'data-id="',
      ),
  );
}
export function talkCard(p) {
  const s = app.s;
  const now = s.season * 100 + s.week;
  const wait = p.talked && now - p.talked < 4;
  return card(
    'Oyuncuyla konuş',
    (wait
      ? '<p class="hint">Bu oyuncuyla yakın zamanda konuştun. ' +
        (4 - (now - p.talked)) +
        ' hafta sonra tekrar konuşabilirsin.</p>'
      : '<div class="row">' +
        Object.entries(E.PLAYER_TALKS)
          .filter(([k]) => k !== 'stay' || p.wantsOut)
          .map(([k, l]) => btn('playerTalk', l, p.id + '|' + k, 'ghost'))
          .join('') +
        '</div>') +
      '<p class="hint">Övgü ve eleştiri oyuncunun gerçek formuna göre karşılık bulur. Verilen süre sözü takip edilir.</p>',
  );
}
