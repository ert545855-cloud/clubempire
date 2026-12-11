import { esc, money, btn, card, metric, metrics, hero } from '../ui/dom.js';
import { app } from '../ui/state.js';
import { cashChart } from '../ui/widgets.js';

export function finance() {
  const s = app.s;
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
        : '<p>Bir sezonluk sözleşme. İtibar ve pazarlama teklifi etkiler.</p>' +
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
