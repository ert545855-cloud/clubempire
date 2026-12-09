// App state, save slots with automatic weekly backup, and device settings.
import * as E from '../engine.js';

const LEGACY_KEY = 'clubempire-v1';
export const SLOT_KEYS = [LEGACY_KEY, 'clubempire-slot-2', 'clubempire-slot-3'];
const SETTINGS_KEY = 'clubempire-settings';
const ACTIVE_KEY = 'clubempire-active-slot';

const read = (k) => {
  try {
    return localStorage.getItem(k);
  } catch {
    return null;
  }
};
const write = (k, v) => {
  try {
    localStorage.setItem(k, v);
    return true;
  } catch {
    return false;
  }
};

export const app = {
  s: null,
  slot: 0,
  page: 'home',
  selected: 'football',
  message: '',
  marketQuery: '',
  marketOnly: false,
  marketPlayer: '',
  player: null,
  squadSort: 'pos',
  tacticSlot: null,
  render: () => {},
  settings: { theme: 'dark', text: 'normal', speed: 700, ...safeJSON(read(SETTINGS_KEY)) },
};
function safeJSON(t) {
  try {
    return JSON.parse(t) || {};
  } catch {
    return {};
  }
}

export function parseSave(text) {
  const p = JSON.parse(text);
  if (p?.version !== 1 || !p.teams || !p.facilities) throw Error('Geçersiz kayıt.');
  return E.migrate(p);
}
export function loadSlot(i) {
  const raw = read(SLOT_KEYS[i]);
  app.slot = i;
  write(ACTIVE_KEY, String(i));
  app.s = raw ? parseSave(raw) : null;
  return app.s;
}
export function boot() {
  const i = Number(read(ACTIVE_KEY)) || 0;
  try {
    loadSlot(i >= 0 && i < SLOT_KEYS.length ? i : 0);
  } catch {
    app.s = null;
  }
  applySettings();
}
export function save() {
  if (!app.s) return;
  if (!write(SLOT_KEYS[app.slot], JSON.stringify(app.s)))
    app.message = 'Cihaz kaydı başarısız: depolama alanı dolu olabilir.';
}
/** Keeps the previous week's save so a bad week can be undone. */
export function backup() {
  const raw = read(SLOT_KEYS[app.slot]);
  if (raw) write(SLOT_KEYS[app.slot] + '-backup', raw);
}
export function restoreBackup() {
  const raw = read(SLOT_KEYS[app.slot] + '-backup');
  if (!raw) throw Error('Bu yuva için yedek yok.');
  app.s = parseSave(raw);
  save();
}
export function slotInfo() {
  return SLOT_KEYS.map((k, i) => {
    try {
      const p = JSON.parse(read(k));
      return p
        ? { i, club: p.club, season: p.season, week: p.week, cash: p.cash, backup: !!read(k + '-backup') }
        : { i };
    } catch {
      return { i };
    }
  });
}
export function deleteSlot(i) {
  try {
    localStorage.removeItem(SLOT_KEYS[i]);
    localStorage.removeItem(SLOT_KEYS[i] + '-backup');
  } catch {}
  if (i === app.slot) app.s = null;
}
export function setSetting(key, value) {
  app.settings[key] = value;
  write(SETTINGS_KEY, JSON.stringify(app.settings));
  applySettings();
}
export function applySettings() {
  const r = document.documentElement;
  r.dataset.theme = app.settings.theme;
  r.dataset.text = app.settings.text;
  r.dataset.portrait = app.settings.allowPortrait ? 'ok' : '';
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute('content', app.settings.theme === 'light' ? '#eef2ee' : '#0b1420');
}
