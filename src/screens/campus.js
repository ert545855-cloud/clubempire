import * as E from '../engine.js';
import { esc, money, btn, img, card, hero } from '../ui/dom.js';
import { app } from '../ui/state.js';

export function campus() {
  const s = app.s;
  return (
    hero('campus', 'Kulüp şehri', 'YATIRIM MERKEZİ') +
    campusVisual() +
    '<div class="facilities">' +
    E.facilities
      .map((f) => {
        const p = s.projects.find((x) => x.id === f.id);
        return (
          '<section id="facility-' +
          f.id +
          '" class="card facility">' +
          img(f.id, f.name) +
          '<div><small>SEVİYE ' +
          s.facilities[f.id] +
          ' / 5</small><h2>' +
          f.name +
          '</h2>' +
          (p
            ? '<progress max="' +
              p.total +
              '" value="' +
              (p.total - p.left) +
              '"></progress><small>' +
              p.left +
              ' hafta kaldı</small>'
            : s.facilities[f.id] === 5
              ? 'Maksimum seviye'
              : btn('invest', money(E.cost(s, f)) + ' · ' + f.weeks + ' hf', f.id, 'gold')) +
          '</div></section>'
        );
      })
      .join('') +
    '</div>'
  );
}
export function campusVisual() {
  const s = app.s;
  const coords = {
    stadium: [50, 30],
    academy: [20, 23],
    arena: [81, 27],
    medical: [16, 53],
    esports: [82, 57],
    shop: [28, 78],
    media: [69, 80],
    hotel: [50, 61],
  };
  return card(
    '3D kampüs önizlemesi',
    '<canvas id="campus3d" width="680" height="420" aria-label="Üç boyutlu tesis kampüsü"></canvas><p>Seviye arttıkça bina boyutu ve kat sayısı değişir.</p><div class="campus-scene">' +
      img('campus-map', 'Kulüp kampüsü') +
      E.facilities
        .map(
          (f) =>
            '<button style="left:' +
            coords[f.id][0] +
            '%;top:' +
            coords[f.id][1] +
            '%" data-action="facility" data-id="' +
            f.id +
            '">' +
            esc(f.name) +
            '<small>SV ' +
            s.facilities[f.id] +
            '</small></button>',
        )
        .join('') +
      '</div>',
  );
}
