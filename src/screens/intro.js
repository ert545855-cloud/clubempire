// Launch sequence: publisher splash (Swipeverse × Odd Sparrow Studios), then an FM-style main menu.
import * as E from '../engine.js';
import { esc, money } from '../ui/dom.js';
import { app, slotInfo } from '../ui/state.js';

const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Plays the splash once per launch and calls done() when it ends or is skipped. */
export function splash(root, done) {
  root.innerHTML =
    '<div class="splash" role="img" aria-label="Swipeverse ve Odd Sparrow Studios sunar">' +
    '<div class="splash-logos"><img src="./assets/swipeverse.jpg" alt="Swipeverse"><i class="splash-rule" aria-hidden="true"></i><img src="./assets/odd-sparrow.jpg" alt="Odd Sparrow Studios"></div>' +
    '<p class="splash-presents">sunar</p>' +
    '<button type="button" class="splash-skip">Geç</button></div>';
  const el = root.querySelector('.splash');
  let finished = false;
  const end = () => {
    if (finished) return;
    finished = true;
    el.classList.add('out');
    setTimeout(done, reduced() ? 0 : 450);
  };
  const t = setTimeout(end, reduced() ? 1200 : 3200);
  el.addEventListener('click', () => {
    clearTimeout(t);
    end();
  });
  addEventListener(
    'keydown',
    () => {
      clearTimeout(t);
      end();
    },
    { once: true },
  );
  requestAnimationFrame(() => el.classList.add('in'));
}

function continueCard(s) {
  const t = s.teams.football;
  const rank = t ? E.standings(t).findIndex((x) => x.id === 'us') + 1 : 0;
  const next = t ? E.nextOpponent?.(s, 'football') : null;
  return (
    '<button type="button" class="menu-save" data-menu="continue">' +
    '<img src="./assets/crest.svg" alt="">' +
    '<div><small>Kaldığın yerden devam et</small><b>' +
    esc(s.club) +
    '</b>' +
    '<span>Sezon ' +
    s.season +
    ', hafta ' +
    s.week +
    (rank ? ' · ligde ' + rank + '. sıra' : '') +
    ' · ' +
    money(s.cash) +
    '</span>' +
    (next ? '<span>Sıradaki maç: ' + esc(next.name) + '</span>' : '') +
    '</div></button>'
  );
}

/** FM-style main menu shown after the splash. */
export function mainMenu() {
  const s = app.s;
  const slots = slotInfo();
  const loading = app.menuPanel === 'load';
  return (
    '<div class="main-menu">' +
    '<div class="menu-bg" aria-hidden="true"></div>' +
    '<div class="menu-col">' +
    '<div class="menu-brand"><img src="./assets/crest.svg" alt=""><h1>Sports <span>Dynasty</span></h1></div>' +
    '<nav class="menu-items" aria-label="Ana menü">' +
    (s ? '<button type="button" data-menu="continue" class="primary">Devam et</button>' : '') +
    '<button type="button" data-menu="new"' +
    (s ? '' : ' class="primary"') +
    '>Yeni kariyer</button>' +
    '<button type="button" data-menu="load"' +
    (loading ? ' aria-expanded="true"' : '') +
    '>Kariyer yükle</button>' +
    '<button type="button" data-menu="settings">Ayarlar</button>' +
    '</nav>' +
    '<div class="menu-studios"><img src="./assets/swipeverse.jpg" alt="Swipeverse"><img src="./assets/odd-sparrow.jpg" alt="Odd Sparrow Studios"><small>Çevrimdışı 0.5.3</small></div>' +
    '</div>' +
    '<div class="menu-side">' +
    (loading
      ? '<div class="menu-panel"><h2>Kayıt yuvaları</h2>' +
        slots
          .map(
            (x) =>
              '<button type="button" class="menu-slot" data-menu="slot" data-id="' +
              x.i +
              '"' +
              (x.club ? '' : ' disabled') +
              '><b>Yuva ' +
              (x.i + 1) +
              '</b><span>' +
              (x.club ? esc(x.club) + ' · sezon ' + x.season + ', hafta ' + x.week : 'Boş') +
              '</span></button>',
          )
          .join('') +
        '<label class="btn ghost import">Kayıt dosyası yükle<input id="import-save" type="file" accept="application/json,.json"></label></div>'
      : s
        ? continueCard(s)
        : '<div class="menu-panel"><h2>Kulübünü kur</h2><p>Sunucu adresi veya hesap gerekmez. Cihazında kayıtlı kariyerinde kadro, taktik, transfer dönemleri, kiralıklar, maç günü ve kulübün tüm işletmesi.</p></div>') +
    '</div></div>'
  );
}
