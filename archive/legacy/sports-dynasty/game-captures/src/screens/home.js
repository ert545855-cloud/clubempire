import * as E from '../engine.js';
import { esc, money, btn, img, card, metric, metrics, hero } from '../ui/dom.js';
import { app } from '../ui/state.js';
import { decisionCard, formStrip, cashChart } from '../ui/widgets.js';

export function home() {
  const s = app.s;
  return (
    decisionCard() +
    '<div class="hero"><img src="./assets/dynasty/office.jpg" alt=""><div><small>SPORTS DYNASTY · OFFLINE</small><h2>İmparatorluğun senin kararlarınla büyür.</h2></div></div>'+btn('nav','Dynasty Connect · Haberler ve görevler','community','gold') +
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
export function dashboardExtras() {
  const s = app.s;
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
