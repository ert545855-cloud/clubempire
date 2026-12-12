// Shared HTML helpers, toasts and in-app dialogs (replaces the browser's confirm/alert).
export const esc = (v) =>
  String(v ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
export const money = (v) => new Intl.NumberFormat('tr-TR', { maximumFractionDigits: 2 }).format(v) + ' Mn €';
export const btn = (a, t, id = '', cls = '') =>
  '<button type="button" class="btn ' +
  cls +
  '" data-action="' +
  a +
  '" data-id="' +
  esc(id) +
  '">' +
  t +
  '</button>';
const cinematic = {stadium:'football',arena:'basketball',esports:'esports',boxing:'boxing',boardroom:'office',academy:'academy',campus:'academy'};
export const img = (id, alt = '') => '<img src="./assets/' + (cinematic[id] ? 'dynasty/'+cinematic[id]+'.jpg' : id+'.svg') + '" alt="' + esc(alt) + '" decoding="async">';
export const card = (t, b, cls = '') =>
  '<section class="card ' + cls + '"><h2>' + t + '</h2>' + b + '</section>';
export const metric = (t, v, d) =>
  '<div class="metric"><small>' + t + '</small><strong>' + v + '</strong><small>' + d + '</small></div>';
export const metrics = (...m) => '<div class="metrics">' + m.join('') + '</div>';
export const hero = (id, t, d) =>
  '<div class="hero">' + img(id, t) + '<div><small>' + d + '</small><h2>' + t + '</h2></div></div>';
/** Segmented control: options = [[value, label]], data-action carries key in data-id as "key:value". */
export const segmented = (action, key, options, current) =>
  '<div class="seg" role="group">' +
  options
    .map(
      ([v, l]) =>
        '<button type="button" data-action="' +
        action +
        '" data-id="' +
        esc(key + ':' + v) +
        '" aria-pressed="' +
        (v === current) +
        '"' +
        (v === current ? ' class="on"' : '') +
        '>' +
        esc(l) +
        '</button>',
    )
    .join('') +
  '</div>';
/** FM-style colour band for a 1–20 attribute. */
export const attrClass = (v) =>
  v >= 16 ? 'a-elite' : v >= 13 ? 'a-good' : v >= 9 ? 'a-ok' : v >= 6 ? 'a-low' : 'a-poor';
export const ratingClass = (r) =>
  r >= 7.5 ? 'r-great' : r >= 7 ? 'r-good' : r >= 6.5 ? 'r-ok' : r >= 6 ? 'r-low' : 'r-bad';
/** FM-style ability stars. With a reference (best player in the squad) stars are relative to the club. */
export const stars = (rating, ref = null) => {
  const raw = ref ? 5 - (ref - rating) / 5 : ((rating - 35) / 60) * 5;
  const n = Math.max(0.5, Math.min(5, Math.round(raw * 2) / 2));
  return (
    '<span class="stars" aria-label="' +
    n +
    ' yıldız">' +
    '★'.repeat(Math.floor(n)) +
    (n % 1 ? '⯪' : '') +
    '<i>' +
    '★'.repeat(5 - Math.ceil(n)) +
    '</i></span>'
  );
};

let toastHost = null;
export function toast(text, kind = 'info') {
  if (!text) return;
  if (!toastHost) {
    toastHost = document.createElement('div');
    toastHost.className = 'toasts';
    toastHost.setAttribute('role', 'status');
    toastHost.setAttribute('aria-live', 'polite');
    document.body.append(toastHost);
  }
  const t = document.createElement('div');
  t.className = 'toast ' + kind;
  t.textContent = text;
  toastHost.append(t);
  setTimeout(() => t.classList.add('out'), 3800);
  setTimeout(() => t.remove(), 4300);
}

/** Opens a modal dialog with arbitrary HTML. Returns the dialog element. */
export function dialog(html, cls = '') {
  const d = document.createElement('dialog');
  d.className = 'sheet ' + cls;
  d.innerHTML = html;
  document.body.append(d);
  d.addEventListener('close', () => d.remove());
  d.addEventListener('click', (e) => {
    if (e.target === d || e.target.closest('[data-close]')) d.close();
  });
  d.showModal();
  return d;
}

export function ask(text, ok = 'Onayla', danger = false) {
  return new Promise((resolve) => {
    const d = dialog(
      '<p class="ask">' +
        esc(text) +
        '</p><div class="row end"><button type="button" class="btn" data-close>Vazgeç</button><button type="button" class="btn ' +
        (danger ? 'danger' : 'gold') +
        '" data-ok>' +
        esc(ok) +
        '</button></div>',
      'small',
    );
    let answer = false;
    d.querySelector('[data-ok]').addEventListener('click', () => {
      answer = true;
      d.close();
    });
    d.addEventListener('close', () => resolve(answer));
  });
}
