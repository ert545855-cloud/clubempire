// Settings: appearance, match speed, sound, save slots, backups, import/export.
import { esc, money, card, segmented, btn } from '../ui/dom.js';
import { app, slotInfo } from '../ui/state.js';

export function settings() {
  const st = app.settings;
  const slots = slotInfo();
  return (
    '<div class="page-head"><div><h1>Ayarlar</h1><p>Görünüm, maç hızı ve kayıt yuvaları bu cihazda saklanır.</p></div></div>' +
    '<div class="two">' +
    card(
      'Görünüm',
      '<div class="ins"><span>Tema</span>' +
        segmented(
          'setting',
          'theme',
          [
            ['dark', 'Koyu'],
            ['light', 'Açık'],
          ],
          st.theme,
        ) +
        '</div>' +
        '<div class="ins"><span>Ekran yönü</span>' +
        segmented(
          'setting',
          'allowPortrait',
          [
            ['', 'Yalnız yatay'],
            ['1', 'Dikeye de izin ver'],
          ],
          app.settings.allowPortrait || '',
        ) +
        '</div>' +
        '<div class="ins"><span>Yazı boyutu</span>' +
        segmented(
          'setting',
          'text',
          [
            ['normal', 'Normal'],
            ['large', 'Büyük'],
            ['xlarge', 'Çok büyük'],
          ],
          st.text,
        ) +
        '</div>',
    ) +
    card(
      'Maç',
      '<div class="ins"><span>Otomatik oynatma hızı</span>' +
        segmented(
          'setting',
          'speed',
          [
            ['1200', 'Yavaş'],
            ['700', 'Normal'],
            ['300', 'Hızlı'],
          ],
          String(st.speed),
        ) +
        '</div>' +
        '<div class="ins"><span>Stadyum sesi ve spiker</span>' +
        segmented(
          'setting',
          'audio',
          [
            ['on', 'Açık'],
            ['off', 'Kapalı'],
          ],
          app.s?.audio === false ? 'off' : 'on',
        ) +
        '</div>',
    ) +
    '</div>' +
    card(
      'Kayıt yuvaları',
      '<p>Üç ayrı kariyer tutabilirsin. Her hafta ilerlemeden önce otomatik yedek alınır.</p>' +
        slots
          .map(
            (x) =>
              '<div class="line slot ' +
              (x.i === app.slot ? 'current' : '') +
              '"><div><b>Yuva ' +
              (x.i + 1) +
              (x.i === app.slot ? ' · açık' : '') +
              '</b><small>' +
              (x.club
                ? esc(x.club) + ' · sezon ' + x.season + ', hafta ' + x.week + ' · ' + money(x.cash)
                : 'Boş') +
              '</small></div><div class="row">' +
              (x.i !== app.slot
                ? btn('slotLoad', x.club ? 'Yükle' : 'Yeni kariyer', String(x.i), x.club ? 'gold' : '')
                : '') +
              (x.backup && x.i === app.slot ? btn('restoreBackup', 'Geçen haftaya dön', '', 'ghost') : '') +
              (x.club ? btn('slotDelete', 'Sil', String(x.i), 'danger') : '') +
              '</div></div>',
          )
          .join(''),
    ) +
    card(
      'Dosyaya aktar',
      '<p>Kariyerini JSON dosyası olarak indirip başka bir cihaza taşıyabilirsin.</p><div class="row">' +
        btn('export', 'Kaydı indir') +
        '<label class="btn import">Kayıt yükle<input id="import-save" type="file" accept="application/json,.json"></label></div>',
    )
  );
}
