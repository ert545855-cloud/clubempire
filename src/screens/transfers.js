import * as E from '../engine.js';
import { esc, money, btn, card, metric, hero } from '../ui/dom.js';
import { app } from '../ui/state.js';
import { portrait } from '../ui/widgets.js';
import { attributeGrid } from './football.js';

export function transfers() {
  const s = app.s;
  const sp = E.sports.find((x) => x.id === app.selected),
    all = s.market.filter((p) => p.sport === app.selected),
    list = all
      .filter(
        (p) =>
          (!app.marketOnly || s.shortlist.includes(p.id)) &&
          p.name.toLocaleLowerCase('tr').includes(app.marketQuery.toLocaleLowerCase('tr')),
      )
      .sort((a, b) => b.rating - a.rating),
    p = list.find((x) => x.id === app.marketPlayer) || list[0];
  app.marketPlayer = p?.id || '';
  const profile = p ? E.profile(p, app.selected) : null;
  return (
    hero(sp.asset, 'Transfer merkezi', 'SCOUT VE SÖZLEŞMELER') +
    '<div class="tabs">' +
    E.sports
      .map((x) => btn('transferSport', x.icon + ' ' + x.name, x.id, x.id === app.selected ? 'gold' : ''))
      .join('') +
    '</div><div class="filterbar"><input id="market-query" placeholder="Sporcu ara" value="' +
    esc(app.marketQuery) +
    '">' +
    btn('marketFilter', app.marketOnly ? '★ Kısa liste' : 'Tüm hedefler', '', 'gold') +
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
            E.profile(x, app.selected).position +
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
            (p.attrs
              ? attributeGrid(p, Math.max(0, Math.round((90 - s.staff.scout) / 8)))
              : profile.attrs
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
                  .join('')) +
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
export function offerForm(p) {
  const s = app.s;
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
