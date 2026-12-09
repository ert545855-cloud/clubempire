import { esc, money, btn, card } from './dom.js';
import { app } from './state.js';

export function decisionCard() {
  const s = app.s;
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
export function formStrip(t) {
  const s = app.s;
  return (
    '<div class="form-strip">' +
    (t?.form?.length
      ? t.form.map((v) => '<span class="form-' + v + '">' + v + '</span>').join('')
      : '<small>Sezon yeni başladı</small>') +
    '</div>'
  );
}
export function cashChart() {
  const s = app.s;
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
export function portrait(p) {
  const s = app.s;
  let n = 0;
  for (const c of p.id) n = (n * 31 + c.charCodeAt(0)) >>> 0;
  return (
    '<span class="portrait photo-portrait" role="img" aria-label="Kurgusal sporcu portresi" style="--face:' +
    (n % 5) * 25 +
    '%"></span>'
  );
}
