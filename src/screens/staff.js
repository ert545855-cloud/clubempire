// Backroom staff: current team with attributes, effects and candidates to hire.
import * as E from '../engine.js';
import { esc, money, btn, card, attrClass, stars } from '../ui/dom.js';
import { app } from '../ui/state.js';

const level = (m) => E.staffLevel(m);
const row = (m) =>
  Object.entries(E.STAFF_ROLES[m.role].attrs)
    .map(
      ([, [k, l]]) =>
        '<div class="attr-row"><span>' +
        l +
        '</span><b class="' +
        attrClass(m.attrs[k]) +
        '">' +
        m.attrs[k] +
        '</b></div>',
    )
    .join('');

export function staff() {
  const s = app.s;
  if (!s.backroom) return card('Teknik ekip', '<p>Teknik ekip futbol branşıyla birlikte kurulur.</p>');
  const roles = Object.entries(E.STAFF_ROLES);
  const current = roles
    .map(([role, R]) => {
      const m = s.backroom[role];
      return card(
        R.label,
        '<div class="staff-head"><b>' +
          esc(m.name) +
          '</b>' +
          stars(level(m) * 4 + 15) +
          '</div><small>' +
          m.age +
          ' yaş · ' +
          money(m.wage) +
          '/hf · ' +
          m.contract +
          ' yıl</small>' +
          row(m) +
          '<p class="hint">' +
          esc(R.effect) +
          '</p>',
        'staff-card',
      );
    })
    .join('');
  const market = [...(s.staffMarket || [])].sort((a, b) => level(b) - level(a));
  return (
    '<div class="page-head"><div><h1>Teknik ekip</h1><p>Haftalık teknik ekip maaşı ' +
    money(E.staffWages(s)) +
    '. Antrenörler gelişimi, kondisyoner toparlanmayı, fizyoterapist sakatlıkları, scout transferleri belirler.</p></div></div>' +
    '<div class="staff-grid">' +
    current +
    '</div>' +
    card(
      'İş arayan adaylar',
      '<p class="hint">Yeni bir isim almak eskisini gönderir (4 haftalık maaş tazminatı) ve 6 haftalık imza ücreti ödenir. Aday listesi sezon başında ve kış döneminde yenilenir.</p>' +
        (market.length
          ? market
              .map((m) => {
                const cur = s.backroom[m.role];
                const diff = Math.round((level(m) - level(cur)) * 10) / 10;
                return (
                  '<div class="line staff-cand"><div><b>' +
                  esc(m.name) +
                  '</b> <span class="tag">' +
                  E.STAFF_ROLES[m.role].label +
                  '</span><small>' +
                  m.age +
                  ' yaş · ' +
                  money(m.wage) +
                  '/hf · ' +
                  Object.entries(E.STAFF_ROLES[m.role].attrs)
                    .map(([, [k, l]]) => l + ' ' + m.attrs[k])
                    .join(', ') +
                  '</small></div><span class="' +
                  (diff > 0 ? 'positive' : diff < 0 ? 'negative' : '') +
                  '">' +
                  (diff > 0 ? '+' : '') +
                  diff +
                  '</span>' +
                  btn('hireStaff', 'İşe al', m.id, diff > 0 ? 'gold' : 'ghost') +
                  '</div>'
                );
              })
              .join('')
          : '<p>Şu anda aday yok.</p>'),
    )
  );
}
