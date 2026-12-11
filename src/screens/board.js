import { money, btn, card, metric, metrics, hero } from '../ui/dom.js';
import { app } from '../ui/state.js';
import { decisionCard } from '../ui/widgets.js';

export function board() {
  const s = app.s;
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
