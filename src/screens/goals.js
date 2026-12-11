import * as E from '../engine.js';
import { esc, money, btn, img, card, metric, metrics, hero } from '../ui/dom.js';
import { app } from '../ui/state.js';

export function goalScreen() {
  const s = app.s;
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
        ' / ' +
        E.SEASON_WEEKS +
        ' · ' +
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
export function honors() {
  const s = app.s;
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
