// FM-style football match centre, post-match report and weekly summary.
import * as E from '../engine.js';
import { esc, money, dialog, segmented, ratingClass, toast } from '../ui/dom.js';
import { app, save, backup } from '../ui/state.js';
import { mountScene } from '../scene.js';
import { mount2D } from '../pitch2d.js';
import { matchAudio } from '../audio.js';

const FM = E.FM;
const TABS = [
  ['events', 'Olaylar'],
  ['stats', 'İstatistik'],
  ['ratings', 'Reytingler'],
  ['tactics', 'Taktik'],
  ['subs', 'Değişiklik'],
];
const ICON = {
  goal: '⚽',
  yellow: '🟨',
  red: '🟥',
  sub: '⇄',
  injury: '✚',
  save: '🧤',
  miss: '✗',
  woodwork: '┃',
  penalty: '◉',
  tactic: '✎',
  talk: '💬',
  half: '⏸',
  full: '⏹',
};
const WEATHER = { clear: 'Açık hava', rain: 'Yağmurlu', snow: 'Karlı', night: 'Gece maçı' };

function statRows(st, names) {
  const rows = [
    [
      'Topla oynama',
      st[0].possessionPct + '%',
      st[1].possessionPct + '%',
      st[0].possessionPct,
      st[1].possessionPct,
    ],
    ['Şut', st[0].shots, st[1].shots],
    ['İsabetli şut', st[0].onTarget, st[1].onTarget],
    ['Beklenen gol (xG)', st[0].xg.toFixed(2), st[1].xg.toFixed(2), st[0].xg, st[1].xg],
    ['Net gol fırsatı', st[0].bigChances, st[1].bigChances],
    ['Pas isabeti', st[0].passPct + '%', st[1].passPct + '%', st[0].passPct, st[1].passPct],
    ['Başarılı pas', st[0].passes, st[1].passes],
    ['Top kapma', st[0].tackles, st[1].tackles],
    ['Pas arası', st[0].interceptions, st[1].interceptions],
    ['Orta', st[0].crosses, st[1].crosses],
    ['Korner', st[0].corners, st[1].corners],
    ['Faul', st[0].fouls, st[1].fouls],
    ['Ofsayt', st[0].offsides, st[1].offsides],
    ['Kurtarış', st[0].saves, st[1].saves],
    [
      'Sarı / kırmızı kart',
      st[0].yellow + ' / ' + st[0].red,
      st[1].yellow + ' / ' + st[1].red,
      st[0].yellow + st[0].red * 2,
      st[1].yellow + st[1].red * 2,
    ],
  ];
  return (
    '<div class="stat-head"><b>' +
    esc(names[0]) +
    '</b><b>' +
    esc(names[1]) +
    '</b></div>' +
    rows
      .map(([l, a, b, na = a, nb = b]) => {
        const total = Number(na) + Number(nb) || 1;
        return (
          '<div class="stat"><span>' +
          a +
          '</span><small>' +
          l +
          '</small><span>' +
          b +
          '</span><div class="stat-bar"><i style="--w:' +
          (Number(na) / total) * 100 +
          '%"></i><i style="--w:' +
          (Number(nb) / total) * 100 +
          '%"></i></div></div>'
        );
      })
      .join('')
  );
}
function ratingsTable(players, motm) {
  return (
    '<table class="mini ratings"><thead><tr><th>Mevki</th><th>Oyuncu</th><th>Dk</th><th>G</th><th>A</th><th>Şut</th><th>Pas</th><th>Reyting</th></tr></thead><tbody>' +
    players
      .map(
        (p) =>
          '<tr><td><span class="pos">' +
          FM.POSITIONS[p.pos]?.label +
          '</span></td><td>' +
          esc(p.name) +
          (p.id === motm ? ' <span class="tag gold">Maçın oyuncusu</span>' : '') +
          (p.yellow ? ' 🟨' : '') +
          (p.red ? ' 🟥' : '') +
          (p.injured ? ' ✚' : '') +
          '</td><td>' +
          p.min +
          '</td><td>' +
          (p.goals || '') +
          '</td><td>' +
          (p.assists || '') +
          '</td><td>' +
          p.shots +
          '</td><td>' +
          p.passes +
          '/' +
          p.passAtt +
          '</td><td><span class="rt ' +
          ratingClass(p.rating) +
          '">' +
          p.rating.toFixed(1) +
          '</span></td></tr>',
      )
      .join('') +
    '</tbody></table>'
  );
}
function goalsLine(report, side) {
  return report.goals
    .filter((g) => g.side === side)
    .map((g) => {
      const p = report.players[side].find((x) => x.id === g.player);
      return esc(p?.name || '') + ' ' + g.minute + "'" + (g.kind === 'penalty' ? ' (P)' : '');
    })
    .join(', ');
}

/** Full-screen post-match report. */
export function showReport(report, title = 'Maç raporu') {
  if (!report) return;
  const names = report.names;
  let tab = 'stats';
  const d = dialog('', 'report-dialog');
  const draw = () => {
    d.innerHTML =
      '<div class="sheet-head"><h2>' +
      title +
      '</h2><button type="button" class="btn ghost" data-close aria-label="Kapat">✕</button></div>' +
      '<div class="scoreboard"><div><b>' +
      esc(names[0]) +
      '</b><small>' +
      goalsLine(report, 0) +
      '</small></div><strong>' +
      report.score[0] +
      ' – ' +
      report.score[1] +
      '</strong><div><b>' +
      esc(names[1]) +
      '</b><small>' +
      goalsLine(report, 1) +
      '</small></div></div>' +
      (report.motm
        ? '<p class="center">Maçın oyuncusu: <b>' +
          esc(report.motm.name) +
          '</b> <span class="rt ' +
          ratingClass(report.motm.rating) +
          '">' +
          report.motm.rating.toFixed(1) +
          '</span></p>'
        : '') +
      '<div class="tabbar" role="tablist">' +
      [
        ['stats', 'İstatistik'],
        ['us', esc(names[0])],
        ['them', esc(names[1])],
      ]
        .map(
          ([k, l]) =>
            '<button type="button" role="tab" aria-selected="' +
            (tab === k) +
            '" data-tab="' +
            k +
            '">' +
            l +
            '</button>',
        )
        .join('') +
      '</div>' +
      '<div class="tab-body">' +
      (tab === 'stats'
        ? statRows(report.stats, names)
        : ratingsTable(report.players[tab === 'us' ? 0 : 1], report.motm?.id)) +
      '</div>';
  };
  d.addEventListener('click', (e) => {
    const b = e.target.closest('[data-tab]');
    if (b) {
      tab = b.dataset.tab;
      draw();
    }
  });
  draw();
  return d;
}

/** Summary shown after every week: results, money and news. */
export function weekSummary(before) {
  const s = app.s;
  const rows = [];
  for (const sp of E.sports) {
    const t = s.teams[sp.id];
    if (!t?.last || t.last.week !== before.week || t.last.season !== before.season) continue;
    const r = t.last.us > t.last.them ? 'G' : t.last.us < t.last.them ? 'M' : 'B';
    const rank = E.standings(t).findIndex((x) => x.id === 'us') + 1;
    rows.push(
      '<div class="line result"><span class="form-' +
        r +
        '">' +
        r +
        '</span><div><b>' +
        sp.icon +
        ' ' +
        sp.name +
        ': ' +
        t.last.us +
        '–' +
        t.last.them +
        ' ' +
        esc(t.last.opponent) +
        '</b><small>Ligde ' +
        rank +
        '. sıra</small></div>' +
        (t.last.report
          ? '<button type="button" class="btn ghost" data-report="' + sp.id + '">Rapor</button>'
          : '') +
        '</div>',
    );
  }
  const money_ = s.ledger.filter((l) => l.season === before.season && l.week === before.week);
  const income = money_.filter((l) => l.amount > 0).reduce((a, l) => a + l.amount, 0),
    out = -money_.filter((l) => l.amount < 0).reduce((a, l) => a + l.amount, 0);
  const news = s.news.filter((n) => n.season === before.season && n.week === before.week).slice(0, 6);
  const seasonEnd = s.season !== before.season;
  const d = dialog(
    '<div class="sheet-head"><h2>' +
      (seasonEnd ? 'Sezon ' + before.season + ' tamamlandı' : 'Hafta ' + before.week + ' özeti') +
      '</h2><button type="button" class="btn ghost" data-close aria-label="Kapat">✕</button></div>' +
      (seasonEnd && s.history.at(-1)
        ? '<p class="season-end">' + esc(s.history.at(-1).results.join(' · ')) + '</p>'
        : '') +
      (rows.length ? '<h3>Sonuçlar</h3>' + rows.join('') : '') +
      '<h3>Kasa</h3><div class="week-money"><div><small>Gelir</small><b class="positive">+' +
      money(income) +
      '</b></div><div><small>Gider</small><b class="negative">−' +
      money(out) +
      '</b></div><div><small>Kasa</small><b>' +
      money(s.cash) +
      '</b><small class="' +
      (s.cash - before.cash >= 0 ? 'positive' : 'negative') +
      '">' +
      (s.cash - before.cash >= 0 ? '+' : '') +
      money(s.cash - before.cash) +
      '</small></div></div>' +
      (news.length
        ? '<h3>Gündem</h3>' + news.map((n) => '<p class="news-line">' + esc(n.msg) + '</p>').join('')
        : '') +
      (s.ended ? '<p class="negative">Kongre seçimini kaybettin; başkanlık görevin sona erdi.</p>' : '') +
      '<div class="row end"><button type="button" class="btn gold" data-close>Devam et</button></div>',
    'week-dialog',
  );
  d.addEventListener('click', (e) => {
    const b = e.target.closest('[data-report]');
    if (b) showReport(s.teams[b.dataset.report].last.report);
  });
}

/** Live FM-style football match centre. */
export function openMatchCentre() {
  const s = app.s;
  let m;
  try {
    m = E.startLive(s, 'football');
    save();
  } catch (e) {
    toast(e.message, 'bad');
    return;
  }
  let tab = 'events',
    timer = null,
    dispose = null,
    subOut = null;
  const audio = matchAudio();
  if (s.audio !== false) audio.start();
  const d = dialog(
    '<div class="mc-head"></div><div class="mc-stage"><canvas class="match3d" width="680" height="380" aria-label="Maçın üç boyutlu görünümü"></canvas><div class="mc-momentum" aria-hidden="true"></div></div><div class="mc-talk"></div><div class="tabbar" role="tablist"></div><div class="mc-body tab-body"></div><div class="mc-controls"></div>',
    'match-centre',
  );
  const $ = (q) => d.querySelector(q);
  const stop = () => {
    clearInterval(timer);
    timer = null;
  };
  let mounted2d = false;
  function remount(force = false) {
    if ((app.settings.matchView || '2d') === '2d' && mounted2d && !force) return;
    mounted2d = (app.settings.matchView || '2d') === '2d';
    dispose?.();
    // A fresh canvas each time: a canvas that once held a 2D fallback context cannot be reused for WebGL.
    const old = $('canvas'),
      canvas = old.cloneNode(false);
    old.replaceWith(canvas);
    dispose =
      (app.settings.matchView || '2d') === '2d'
        ? mount2D(canvas, m)
        : mountScene(canvas, { kind: 'match', sport: 'football', count: 11, match: m });
  }
  function head() {
    const st = m.finished
      ? 'Maç sonu'
      : m.halftime && m.clock === 45 && !m.teams[0].talkDone
        ? 'Devre arası'
        : m.minuteLabel + "'";
    const home = m.home === 0;
    $('.mc-head').innerHTML =
      '<div class="scoreboard live"><div><b>' +
      esc(m.teams[0].name) +
      '</b><small>' +
      (home ? 'İç saha' : 'Deplasman') +
      ' · ' +
      m.teams[0].formation +
      '</small></div><strong>' +
      m.score[0] +
      ' – ' +
      m.score[1] +
      '<small>' +
      st +
      '</small></strong><div><b>' +
      esc(m.teams[1].name) +
      '</b><small>' +
      m.teams[1].formation +
      ' · ' +
      WEATHER[m.weather] +
      '</small></div></div>';
    $('.mc-momentum').innerHTML = m.momentum
      .map((v) => '<i style="--h:' + Math.abs(v) + '%" class="' + (v >= 0 ? 'us' : 'them') + '"></i>')
      .join('');
  }
  function talk() {
    if (m.clock === 0 && !m.teams[0].preTalkDone) {
      $('.mc-talk').innerHTML =
        '<div class="talk"><p><b>Soyunma odası, maç öncesi.</b> Oyunculara son sözün ne olacak?</p><div class="row">' +
        Object.entries(E.PRE_TALKS)
          .map(([k, v]) => '<button type="button" class="btn" data-pretalk="' + k + '">' + v + '</button>')
          .join('') +
        '<button type="button" class="btn ghost" data-pretalk="">Konuşma yapma</button></div></div>';
      return;
    }
    const need = m.halftime && m.clock === 45 && !m.teams[0].talkDone && !m.finished;
    $('.mc-talk').innerHTML = need
      ? '<div class="talk"><p><b>Devre arası soyunma odası.</b> Skor ' +
        m.score[0] +
        '–' +
        m.score[1] +
        '. Oyunculara ne söyleyeceksin?</p><div class="row">' +
        Object.entries(E.TALKS)
          .map(([k, v]) => '<button type="button" class="btn" data-talk="' + k + '">' + v + '</button>')
          .join('') +
        '</div></div>'
      : '';
  }
  function body() {
    $('.tabbar').innerHTML = TABS.map(
      ([k, l]) =>
        '<button type="button" role="tab" aria-selected="' +
        (tab === k) +
        '" data-tab="' +
        k +
        '">' +
        l +
        '</button>',
    ).join('');
    const rep = E.FM && summaryOf(m);
    let html = '';
    if (tab === 'events') {
      html = m.events.length
        ? m.events
            .map(
              (e) =>
                '<div class="ev ev-' +
                e.type +
                ' side-' +
                e.side +
                '"><span class="ev-min">' +
                e.minute +
                "'</span><i>" +
                (ICON[e.type] || '•') +
                '</i><p>' +
                esc(e.text) +
                '</p></div>',
            )
            .join('')
        : '<p>Hakem başlama düdüğünü çalmak üzere. Oynat düğmesiyle maçı başlat.</p>';
    } else if (tab === 'stats') html = statRows(rep.stats, rep.names);
    else if (tab === 'ratings')
      html =
        ratingsTable(rep.players[0].length ? rep.players[0] : [], m.motm?.id) +
        '<h3>' +
        esc(m.teams[1].name) +
        '</h3>' +
        ratingsTable(rep.players[1], m.motm?.id);
    else if (tab === 'tactics') {
      const ins = m.teams[0].ins;
      html =
        '<div class="assistant"><b>Yardımcı antrenör</b>' +
        E.assistantHints(m)
          .map((h) => '<p>' + esc(h) + '</p>')
          .join('') +
        '</div>' +
        '<div class="ins wide"><span>Mentalite</span>' +
        segmented('m-ins', 'mentality', FM.INSTRUCTIONS.mentality.options, ins.mentality) +
        '</div>' +
        ['passing', 'tempo', 'width', 'press', 'line', 'counter']
          .map(
            (k) =>
              '<div class="ins"><span>' +
              FM.INSTRUCTIONS[k].label +
              '</span>' +
              segmented('m-ins', k, FM.INSTRUCTIONS[k].options, ins[k]) +
              '</div>',
          )
          .join('') +
        '<label class="ins">Diziliş<select data-formation>' +
        Object.keys(FM.FORMATIONS)
          .map((f) => '<option' + (f === m.teams[0].formation ? ' selected' : '') + '>' + f + '</option>')
          .join('') +
        '</select></label>';
    } else if (tab === 'subs') {
      const t = m.teams[0],
        pitchP = E.onPitch(t),
        bench = t.players.filter((p) => p.status === 'bench');
      html =
        '<p>Kalan değişiklik hakkı: <b>' +
        (5 - t.subs) +
        '</b>. Önce çıkacak, sonra girecek oyuncuyu seç.</p><div class="subs"><div><h3>Sahada</h3>' +
        pitchP
          .map(
            (p) =>
              '<button type="button" class="pick ' +
              (subOut === p.id ? 'on' : '') +
              '" data-out="' +
              esc(p.id) +
              '"><span class="pos">' +
              FM.POSITIONS[p.pos].label +
              '</span><b>' +
              esc(p.name) +
              '</b><span class="cond"><i style="--v:' +
              Math.round(p.cond) +
              '%"></i></span><span class="rt ' +
              ratingClass(p.rt) +
              '">' +
              p.rt.toFixed(1) +
              '</span>' +
              (p.yellow ? '🟨' : '') +
              (p.injured ? '✚' : '') +
              '</button>',
          )
          .join('') +
        '</div><div><h3>Yedekler</h3>' +
        bench
          .map(
            (p) =>
              '<button type="button" class="pick" data-in="' +
              esc(p.id) +
              '"' +
              (!subOut || t.subs >= 5 || m.finished ? ' disabled' : '') +
              '><span class="pos">' +
              FM.POSITIONS[FM.bestPosition(p)].label +
              '</span><b>' +
              esc(p.name) +
              '</b><small>' +
              p.ca +
              '</small></button>',
          )
          .join('') +
        '</div></div>';
    }
    $('.mc-body').innerHTML = html;
  }
  function controls() {
    const needTalk =
      (m.halftime && m.clock === 45 && !m.teams[0].talkDone) || (m.clock === 0 && !m.teams[0].preTalkDone);
    $('.mc-controls').innerHTML = m.finished
      ? '<button type="button" class="btn gold" data-do="finish">Sonucu kaydet ve haftayı bitir</button>'
      : '<button type="button" class="btn" data-do="1">+1 dk</button><button type="button" class="btn" data-do="5">+5 dk</button><button type="button" class="btn" data-do="half">' +
        (m.half === 1 ? 'Devre sonuna' : 'Maç sonuna') +
        '</button><button type="button" class="btn gold" data-do="auto"' +
        (needTalk ? ' disabled' : '') +
        '>' +
        (timer ? '⏸ Duraklat' : '▶ Oynat') +
        '</button><button type="button" class="btn ghost" data-do="audio">' +
        (s.audio === false ? 'Sesi aç' : 'Sesi kapat') +
        '</button><button type="button" class="btn ghost" data-do="view">' +
        ((app.settings.matchView || '2d') === '2d' ? '3D görünüm' : '2D görünüm') +
        '</button>' +
        ((app.settings.matchView || '2d') === '3d'
          ? '<button type="button" class="btn ghost" data-do="camera">Kamera</button>'
          : '') +
        '<button type="button" class="btn ghost" data-do="close">Sonra devam et</button>';
  }
  function draw(full = true) {
    head();
    talk();
    body();
    controls();
    if (full) remount();
  }
  function step(n) {
    const before = m.events.length;
    try {
      E.livePlay(s, n);
    } catch (e) {
      stop();
      toast(e.message, 'bad');
      return;
    }
    for (const ev of m.events.slice(0, m.events.length - before).reverse())
      if (s.audio !== false) audio.event({ ...ev, minute: ev.clock }, 'football');
    if (m.finished || (m.halftime && m.clock === 45 && !m.teams[0].talkDone)) stop();
    save();
    draw();
  }
  d.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.tab) {
      tab = b.dataset.tab;
      body();
      return;
    }
    if (b.dataset.pretalk !== undefined) {
      try {
        E.livePreTalk(s, b.dataset.pretalk);
        save();
      } catch (err) {
        toast(err.message, 'bad');
      }
      draw(false);
      return;
    }
    if (b.dataset.talk) {
      try {
        E.liveTalk(s, b.dataset.talk);
        save();
      } catch (err) {
        toast(err.message, 'bad');
      }
      draw(false);
      return;
    }
    if (b.dataset.action === 'm-ins') {
      const [k, v] = b.dataset.id.split(':');
      E.setInstruction(s, k, v);
      save();
      draw(false);
      return;
    }
    if (b.dataset.out) {
      subOut = b.dataset.out;
      body();
      return;
    }
    if (b.dataset.in) {
      try {
        E.substitute(s, subOut, b.dataset.in);
        subOut = null;
        save();
      } catch (err) {
        toast(err.message, 'bad');
      }
      draw(false);
      return;
    }
    switch (b.dataset.do) {
      case '1':
      case '5':
        step(Number(b.dataset.do));
        break;
      case 'half':
        step(m.half === 1 ? 200 : 'end');
        break;
      case 'auto':
        if (timer) stop();
        else timer = setInterval(() => step(1), app.settings.speed || 700);
        controls();
        break;
      case 'audio':
        s.audio = s.audio === false;
        if (s.audio) audio.start();
        else audio.stop();
        save();
        controls();
        break;
      case 'camera':
        m.camera = ((m.camera || 0) + 1) % 3;
        remount();
        break;
      case 'view':
        app.settings.matchView = (app.settings.matchView || '2d') === '2d' ? '3d' : '2d';
        mounted2d = false;
        try {
          localStorage.setItem('clubempire-settings', JSON.stringify(app.settings));
        } catch {}
        remount();
        controls();
        break;
      case 'finish': {
        const before = { week: s.week, season: s.season, cash: s.cash };
        try {
          backup();
          E.finishLive(s);
          save();
        } catch (err) {
          toast(err.message, 'bad');
          return;
        }
        d.close();
        app.render();
        weekSummary(before);
        break;
      }
      case 'close':
        d.close();
        break;
    }
  });
  d.addEventListener('change', (e) => {
    if (e.target.matches('[data-formation]')) {
      E.setFormation(s, e.target.value);
      save();
      draw();
    }
  });
  d.addEventListener('close', () => {
    stop();
    audio.close();
    dispose?.();
    app.render();
  });
  draw();
}
const summaryOf = (m) => E.matchSummary(m);
