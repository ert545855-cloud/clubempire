// FM-style football data model: 1–20 attributes, positions, roles, duties, formations and team instructions.
// Everything here is pure and deterministic so it can run in tests, in the browser and inside saves.

export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export function hashString(text) {
  let h = 2166136261;
  for (const c of String(text)) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
  return h >>> 0;
}
/** Small seeded PRNG (mulberry32). Returns a function producing floats in [0, 1). */
export function prng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const ATTRIBUTES = {
  technical: [
    ['corners', 'Korner'],
    ['crossing', 'Orta'],
    ['dribbling', 'Top sürme'],
    ['finishing', 'Bitiricilik'],
    ['firstTouch', 'İlk kontrol'],
    ['freeKick', 'Serbest vuruş'],
    ['heading', 'Kafa vuruşu'],
    ['longShots', 'Uzaktan şut'],
    ['marking', 'Markaj'],
    ['passing', 'Pas'],
    ['penalty', 'Penaltı'],
    ['tackling', 'Top kapma'],
    ['technique', 'Teknik'],
  ],
  mental: [
    ['aggression', 'Agresiflik'],
    ['anticipation', 'Önsezi'],
    ['bravery', 'Cesaret'],
    ['composure', 'Soğukkanlılık'],
    ['concentration', 'Konsantrasyon'],
    ['decisions', 'Karar alma'],
    ['determination', 'Kararlılık'],
    ['flair', 'Yaratıcılık'],
    ['leadership', 'Liderlik'],
    ['offTheBall', 'Topsuz oyun'],
    ['positioning', 'Pozisyon alma'],
    ['teamwork', 'Takım oyunu'],
    ['vision', 'Vizyon'],
    ['workRate', 'Çalışkanlık'],
  ],
  physical: [
    ['acceleration', 'Hızlanma'],
    ['agility', 'Çeviklik'],
    ['balance', 'Denge'],
    ['jumping', 'Zıplama'],
    ['naturalFitness', 'Doğal kondisyon'],
    ['pace', 'Sürat'],
    ['stamina', 'Dayanıklılık'],
    ['strength', 'Güç'],
  ],
  goalkeeping: [
    ['aerialReach', 'Hava hakimiyeti'],
    ['commandOfArea', 'Alan hakimiyeti'],
    ['communication', 'İletişim'],
    ['handling', 'Topu tutma'],
    ['kicking', 'Degajman'],
    ['oneOnOnes', 'Bire bir'],
    ['reflexes', 'Refleks'],
    ['rushingOut', 'Kaleden çıkma'],
    ['throwing', 'Elle oyun kurma'],
  ],
};
export const ATTRIBUTE_KEYS = Object.values(ATTRIBUTES).flatMap((g) => g.map(([k]) => k));
export const OUTFIELD_KEYS = [...ATTRIBUTES.technical, ...ATTRIBUTES.mental, ...ATTRIBUTES.physical].map(
  ([k]) => k,
);
export const GK_KEYS = ATTRIBUTES.goalkeeping.map(([k]) => k);
export const ATTRIBUTE_LABELS = Object.fromEntries(Object.values(ATTRIBUTES).flat());

// Positions: x is across the pitch (0 = left touchline, 100 = right), y is depth (0 = own goal line).
export const POSITIONS = {
  GK: { label: 'KL', name: 'Kaleci', x: 50, y: 5, line: 'gk' },
  DR: { label: 'SĞB', name: 'Sağ bek', x: 88, y: 24, line: 'def', side: 'R' },
  DC: { label: 'STP', name: 'Stoper', x: 50, y: 20, line: 'def' },
  DL: { label: 'SLB', name: 'Sol bek', x: 12, y: 24, line: 'def', side: 'L' },
  WBR: { label: 'SĞKB', name: 'Sağ kanat bek', x: 90, y: 38, line: 'def', side: 'R' },
  WBL: { label: 'SLKB', name: 'Sol kanat bek', x: 10, y: 38, line: 'def', side: 'L' },
  DM: { label: 'DOS', name: 'Defansif orta saha', x: 50, y: 36, line: 'mid' },
  MR: { label: 'SĞO', name: 'Sağ orta saha', x: 86, y: 52, line: 'mid', side: 'R' },
  MC: { label: 'MO', name: 'Merkez orta saha', x: 50, y: 50, line: 'mid' },
  ML: { label: 'SLO', name: 'Sol orta saha', x: 14, y: 52, line: 'mid', side: 'L' },
  AMR: { label: 'SĞK', name: 'Sağ kanat', x: 84, y: 70, line: 'att', side: 'R' },
  AMC: { label: 'OOS', name: 'Ofansif orta saha', x: 50, y: 68, line: 'att' },
  AML: { label: 'SLK', name: 'Sol kanat', x: 16, y: 70, line: 'att', side: 'L' },
  ST: { label: 'SNT', name: 'Santrafor', x: 50, y: 84, line: 'att' },
};

// Key attributes per position (weights). Non-listed outfield attributes count at a low base weight.
const W = (o) => o;
export const POSITION_WEIGHTS = {
  GK: W({
    reflexes: 5,
    handling: 4,
    oneOnOnes: 4,
    aerialReach: 3,
    commandOfArea: 3,
    positioning: 3,
    communication: 2,
    kicking: 2,
    throwing: 1,
    rushingOut: 2,
    agility: 3,
    concentration: 2,
    decisions: 2,
    composure: 1,
    anticipation: 1,
  }),
  DC: W({
    marking: 5,
    tackling: 5,
    heading: 4,
    positioning: 5,
    strength: 3,
    jumping: 3,
    anticipation: 3,
    concentration: 3,
    decisions: 2,
    bravery: 2,
    pace: 2,
    composure: 2,
    passing: 1,
  }),
  DR: W({
    tackling: 4,
    marking: 3,
    positioning: 3,
    pace: 3,
    acceleration: 3,
    stamina: 3,
    workRate: 3,
    crossing: 2,
    anticipation: 2,
    teamwork: 2,
    concentration: 2,
    passing: 1,
    dribbling: 1,
  }),
  WBR: W({
    crossing: 3,
    pace: 3,
    acceleration: 3,
    stamina: 4,
    workRate: 3,
    tackling: 2,
    dribbling: 2,
    offTheBall: 2,
    teamwork: 2,
    marking: 1,
    passing: 1,
    technique: 1,
  }),
  DM: W({
    tackling: 4,
    positioning: 4,
    anticipation: 3,
    passing: 3,
    decisions: 3,
    teamwork: 3,
    workRate: 2,
    concentration: 3,
    strength: 2,
    stamina: 2,
    marking: 2,
    composure: 1,
  }),
  MC: W({
    passing: 5,
    vision: 3,
    decisions: 3,
    firstTouch: 3,
    technique: 2,
    teamwork: 3,
    workRate: 2,
    stamina: 3,
    anticipation: 2,
    composure: 2,
    tackling: 2,
    offTheBall: 1,
  }),
  MR: W({
    crossing: 3,
    pace: 3,
    acceleration: 3,
    stamina: 3,
    workRate: 3,
    passing: 2,
    dribbling: 2,
    teamwork: 2,
    technique: 2,
    offTheBall: 2,
  }),
  AMC: W({
    passing: 3,
    vision: 5,
    technique: 3,
    firstTouch: 3,
    flair: 3,
    decisions: 3,
    offTheBall: 3,
    composure: 2,
    longShots: 2,
    dribbling: 2,
    agility: 2,
  }),
  AMR: W({
    dribbling: 4,
    pace: 4,
    acceleration: 4,
    crossing: 3,
    technique: 3,
    flair: 2,
    agility: 3,
    offTheBall: 2,
    firstTouch: 2,
    finishing: 2,
  }),
  ST: W({
    finishing: 5,
    composure: 3,
    offTheBall: 4,
    firstTouch: 3,
    anticipation: 3,
    pace: 3,
    acceleration: 3,
    heading: 2,
    strength: 2,
    technique: 2,
    dribbling: 2,
    decisions: 2,
  }),
};
POSITION_WEIGHTS.DL = POSITION_WEIGHTS.DR;
POSITION_WEIGHTS.WBL = POSITION_WEIGHTS.WBR;
POSITION_WEIGHTS.ML = POSITION_WEIGHTS.MR;
POSITION_WEIGHTS.AML = POSITION_WEIGHTS.AMR;

// Familiarity between positions when a player is not natural there (1–20).
const RELATED = {
  GK: {},
  DC: { DM: 11, DR: 9, DL: 9 },
  DR: { WBR: 15, DC: 9, MR: 10, DL: 7 },
  DL: { WBL: 15, DC: 9, ML: 10, DR: 7 },
  WBR: { DR: 15, MR: 13, AMR: 9 },
  WBL: { DL: 15, ML: 13, AML: 9 },
  DM: { MC: 14, DC: 10 },
  MC: { DM: 13, AMC: 12, MR: 8, ML: 8 },
  MR: { AMR: 14, WBR: 11, MC: 9, ML: 7 },
  ML: { AML: 14, WBL: 11, MC: 9, MR: 7 },
  AMC: { MC: 12, ST: 11, AMR: 9, AML: 9 },
  AMR: { MR: 14, AML: 11, AMC: 9, ST: 9 },
  AML: { ML: 14, AMR: 11, AMC: 9, ST: 9 },
  ST: { AMC: 11, AMR: 8, AML: 8 },
};
export function familiarity(player, pos) {
  const own = player.positions || { [player.pos || 'MC']: 20 };
  if (own[pos]) return own[pos];
  let best = pos === 'GK' || Object.keys(own).includes('GK') ? 1 : 4;
  for (const [p, lvl] of Object.entries(own)) {
    const rel = RELATED[p]?.[pos] ?? RELATED[pos]?.[p];
    if (rel) best = Math.max(best, Math.round((rel * lvl) / 20));
  }
  return best;
}
export const familiarityFactor = (f) => 0.52 + 0.48 * Math.pow(clamp(f, 1, 20) / 20, 0.9);

/** Current ability on the 35–95 rating scale for a position (or the player's best position). */
export function abilityAt(player, pos) {
  const a = player.attrs;
  if (!a) return player.rating || 50;
  const w = POSITION_WEIGHTS[pos] || POSITION_WEIGHTS.MC;
  let sum = 0,
    wsum = 0;
  const keys = pos === 'GK' ? [...GK_KEYS, ...ATTRIBUTES.mental.map(([k]) => k), 'agility'] : OUTFIELD_KEYS;
  for (const k of keys) {
    const wt = w[k] ?? 0.35;
    sum += (a[k] ?? 8) * wt;
    wsum += wt;
  }
  return clamp(Math.round((sum / wsum) * 4 + 15), 20, 99);
}
export function bestPosition(player) {
  const own = Object.entries(player.positions || {}).sort((a, b) => b[1] - a[1]);
  return own[0]?.[0] || 'MC';
}
export const currentAbility = (player) => abilityAt(player, bestPosition(player));
/** Effective rating of a player in a slot including familiarity and condition. */
export function slotRating(player, pos) {
  if (!player) return 0;
  return Math.round(abilityAt(player, pos) * familiarityFactor(familiarity(player, pos)));
}

// Squad template so every generated football squad is playable (index -> natural position).
export const SQUAD_TEMPLATE = [
  'GK',
  'DR',
  'DC',
  'DC',
  'DL',
  'DM',
  'MC',
  'MC',
  'AMR',
  'AML',
  'ST',
  'GK',
  'DC',
  'MC',
  'ST',
  'DR',
  'AMC',
  'DL',
  'MR',
  'ML',
  'WBR',
  'WBL',
];
const MARKET_POOL = [
  'GK',
  'DR',
  'DL',
  'DC',
  'DC',
  'DM',
  'MC',
  'MC',
  'AMC',
  'AMR',
  'AML',
  'ST',
  'ST',
  'MR',
  'ML',
];

/** Builds a full FM-style attribute set that matches a target rating for the given position. */
export function generateAttributes(seedText, pos, target) {
  const rand = prng(hashString(seedText));
  const base = (target - 15) / 4,
    w = POSITION_WEIGHTS[pos] || POSITION_WEIGHTS.MC,
    attrs = {};
  for (const k of ATTRIBUTE_KEYS) {
    const isGk = GK_KEYS.includes(k);
    let v;
    if (pos === 'GK') v = isGk ? base + 1 + rand() * 3 : base - 3 + rand() * 5;
    else if (isGk) v = 1 + rand() * 4;
    else v = base - 3.5 + (w[k] ? 2.5 + w[k] * 0.55 : 0) + (rand() - 0.5) * 5;
    attrs[k] = v;
  }
  // Calibrate so the weighted ability matches the requested rating.
  for (let i = 0; i < 4; i++) {
    const tmp = { attrs: Object.fromEntries(Object.entries(attrs).map(([k, v]) => [k, clamp(v, 1, 20)])) };
    const diff = (target - abilityAt(tmp, pos)) / 4;
    if (Math.abs(diff) < 0.2) break;
    for (const k of ATTRIBUTE_KEYS) if (pos === 'GK' || !GK_KEYS.includes(k)) attrs[k] += diff;
  }
  for (const k of ATTRIBUTE_KEYS) attrs[k] = clamp(Math.round(attrs[k]), 1, 20);
  return attrs;
}

export function secondaryPositions(seedText, pos) {
  const rand = prng(hashString(seedText + ':pos'));
  const out = { [pos]: 20 };
  const rel = Object.entries(RELATED[pos] || {}).filter(([, v]) => v >= 9);
  for (const [p] of rel) if (rand() < 0.45) out[p] = 12 + Math.floor(rand() * 7);
  return out;
}

/** Adds attributes, positions, potential and preferred foot to a player (idempotent). */
export function ensureFootballer(p, index = null) {
  if (p.attrs && p.positions) return p;
  const r = prng(hashString(p.id + ':meta'));
  const pos =
    p.pos ||
    (index !== null && index < SQUAD_TEMPLATE.length
      ? SQUAD_TEMPLATE[index]
      : MARKET_POOL[Math.floor(r() * MARKET_POOL.length)]);
  p.positions = secondaryPositions(p.id, pos);
  p.attrs = generateAttributes(p.id, pos, p.rating || 60);
  p.foot = pos.endsWith('L')
    ? 'Sol'
    : pos.endsWith('R')
      ? 'Sağ'
      : r() < 0.25
        ? 'Sol'
        : r() < 0.12
          ? 'İki ayak'
          : 'Sağ';
  p.rating = currentAbility(p);
  p.potential ??= clamp(
    p.rating + Math.round(Math.max(0, 24 - (p.age || 24)) * (1 + r() * 2.2)),
    p.rating,
    95,
  );
  p.morale ??= 70;
  return p;
}

// Roles and duties. mods tune how often a player is involved in each phase of play.
export const DUTIES = { D: 'Savunma', S: 'Destek', A: 'Hücum' };
const role = (id, name, duties, mods = {}) => ({ id, name, duties, mods });
export const ROLES = {
  GK: [role('gk', 'Kaleci', ['D']), role('sk', 'Libero kaleci', ['D', 'S', 'A'], { build: 1.3 })],
  DC: [
    role('cd', 'Stoper', ['D', 'S'], { defend: 1.1 }),
    role('bpd', 'Pasör stoper', ['D', 'S'], { build: 1.5, defend: 0.95 }),
    role('ncb', 'Klasik stoper', ['D'], { defend: 1.2, build: 0.6, aerial: 1.2 }),
  ],
  DR: [
    role('fb', 'Bek', ['D', 'S', 'A'], {}),
    role('wb', 'Kanat bek', ['D', 'S', 'A'], { cross: 1.3, create: 1.1, defend: 0.9 }),
    role('ifb', 'Ters bek', ['D'], { defend: 1.2, build: 1.1, cross: 0.5 }),
  ],
  WBR: [
    role('wb', 'Kanat bek', ['D', 'S', 'A'], { cross: 1.3 }),
    role('cwb', 'Tam kanat bek', ['S', 'A'], { cross: 1.5, dribble: 1.3, defend: 0.75 }),
  ],
  DM: [
    role('dm', 'Defansif orta saha', ['D', 'S'], { defend: 1.2 }),
    role('bwm', 'Top kazanıcı', ['D', 'S'], { press: 1.4, defend: 1.2, build: 0.8 }),
    role('dlp', 'Derin oyun kurucu', ['D', 'S'], { build: 1.6, create: 1.2, defend: 0.85 }),
    role('anc', 'Çapa', ['D'], { defend: 1.35, build: 0.8 }),
  ],
  MC: [
    role('cm', 'Merkez orta saha', ['D', 'S', 'A'], {}),
    role('b2b', 'Box-to-box', ['S'], { press: 1.2, shoot: 1.2, defend: 1.05 }),
    role('ap', 'Oyun kurucu', ['S', 'A'], { create: 1.6, build: 1.3, defend: 0.8 }),
    role('mez', 'Mezzala', ['S', 'A'], { create: 1.2, dribble: 1.3, shoot: 1.2, defend: 0.8 }),
    role('bwm', 'Top kazanıcı', ['D', 'S'], { press: 1.4, defend: 1.25, create: 0.7 }),
  ],
  MR: [
    role('wm', 'Kanat orta saha', ['D', 'S', 'A'], { cross: 1.2 }),
    role('w', 'Kanat', ['S', 'A'], { cross: 1.4, dribble: 1.3, defend: 0.75 }),
    role('dw', 'Savunmacı kanat', ['D', 'S'], { defend: 1.2, press: 1.2, cross: 0.9 }),
  ],
  AMC: [
    role('am', 'Ofansif orta saha', ['S', 'A'], { create: 1.2, shoot: 1.2 }),
    role('ap', 'Oyun kurucu', ['S', 'A'], { create: 1.6, defend: 0.7 }),
    role('ss', 'Gölge forvet', ['A'], { shoot: 1.6, create: 0.9 }),
    role('eng', 'Enganche', ['S'], { create: 1.8, press: 0.5, defend: 0.5 }),
  ],
  AMR: [
    role('w', 'Kanat', ['S', 'A'], { cross: 1.5, dribble: 1.4 }),
    role('if', 'İçe kat. forvet', ['S', 'A'], { shoot: 1.6, dribble: 1.3, cross: 0.6 }),
    role('iw', 'Ters kanat', ['S', 'A'], { create: 1.4, dribble: 1.2, cross: 0.8 }),
    role('raum', 'Raumdeuter', ['A'], { shoot: 1.5, press: 0.6, defend: 0.5 }),
  ],
  ST: [
    role('af', 'İleri forvet', ['A'], { shoot: 1.3, press: 0.9 }),
    role('tm', 'Hedef santrafor', ['S', 'A'], { aerial: 1.6, create: 1.1, dribble: 0.7 }),
    role('p', 'Fırsatçı', ['A'], { shoot: 1.6, create: 0.6, press: 0.6 }),
    role('dlf', 'Geri gelen forvet', ['S', 'A'], { create: 1.4, build: 1.1, shoot: 0.9 }),
    role('pf', 'Presçi forvet', ['D', 'S', 'A'], { press: 1.7, defend: 1.1 }),
    role('f9', 'Sahte 9', ['S'], { create: 1.6, dribble: 1.2, shoot: 0.8 }),
  ],
};
ROLES.DL = ROLES.DR;
ROLES.WBL = ROLES.WBR;
ROLES.ML = ROLES.MR;
ROLES.AML = ROLES.AMR;
export const roleFor = (pos, id) =>
  (ROLES[pos] || ROLES.MC).find((r) => r.id === id) || (ROLES[pos] || ROLES.MC)[0];

export const FORMATIONS = {
  '4-3-3': ['GK', 'DR', 'DC', 'DC', 'DL', 'DM', 'MC', 'MC', 'AMR', 'AML', 'ST'],
  '4-2-3-1': ['GK', 'DR', 'DC', 'DC', 'DL', 'DM', 'DM', 'AMR', 'AMC', 'AML', 'ST'],
  '4-4-2': ['GK', 'DR', 'DC', 'DC', 'DL', 'MR', 'MC', 'MC', 'ML', 'ST', 'ST'],
  '4-1-4-1': ['GK', 'DR', 'DC', 'DC', 'DL', 'DM', 'MR', 'MC', 'MC', 'ML', 'ST'],
  '3-5-2': ['GK', 'DC', 'DC', 'DC', 'WBR', 'DM', 'MC', 'MC', 'WBL', 'ST', 'ST'],
  '3-4-3': ['GK', 'DC', 'DC', 'DC', 'MR', 'MC', 'MC', 'ML', 'AMR', 'AML', 'ST'],
  '5-3-2': ['GK', 'WBR', 'DC', 'DC', 'DC', 'WBL', 'DM', 'MC', 'MC', 'ST', 'ST'],
  '4-3-1-2': ['GK', 'DR', 'DC', 'DC', 'DL', 'DM', 'MC', 'MC', 'AMC', 'ST', 'ST'],
};
const DEFAULT_ROLES = {
  GK: ['gk', 'D'],
  DC: ['cd', 'D'],
  DR: ['fb', 'S'],
  DL: ['fb', 'S'],
  WBR: ['wb', 'S'],
  WBL: ['wb', 'S'],
  DM: ['dm', 'D'],
  MC: ['cm', 'S'],
  MR: ['wm', 'S'],
  ML: ['wm', 'S'],
  AMC: ['am', 'A'],
  AMR: ['w', 'A'],
  AML: ['if', 'A'],
  ST: ['af', 'A'],
};

/** Pitch coordinates for each slot of a formation (spreads duplicate positions). */
export function slotCoords(formation) {
  const list = FORMATIONS[formation] || FORMATIONS['4-3-3'];
  const groups = {};
  list.forEach((p, i) => (groups[p] ??= []).push(i));
  return list.map((p, i) => {
    const base = POSITIONS[p],
      g = groups[p],
      k = g.indexOf(i),
      spread = g.length > 1 ? (k - (g.length - 1) / 2) * (p === 'DC' && g.length === 3 ? 22 : 26) : 0;
    return { x: clamp(base.x + spread, 8, 92), y: base.y };
  });
}

export const INSTRUCTIONS = {
  mentality: {
    label: 'Mentalite',
    options: [
      ['veryDefensive', 'Çok savunma'],
      ['defensive', 'Savunma'],
      ['cautious', 'Temkinli'],
      ['balanced', 'Dengeli'],
      ['positive', 'Pozitif'],
      ['attacking', 'Hücum'],
      ['veryAttacking', 'Çok hücum'],
    ],
  },
  passing: {
    label: 'Pas stili',
    options: [
      ['short', 'Kısa'],
      ['mixed', 'Karışık'],
      ['direct', 'Direkt'],
    ],
  },
  tempo: {
    label: 'Tempo',
    options: [
      ['low', 'Düşük'],
      ['normal', 'Normal'],
      ['high', 'Yüksek'],
    ],
  },
  width: {
    label: 'Hücum genişliği',
    options: [
      ['narrow', 'Dar'],
      ['normal', 'Normal'],
      ['wide', 'Geniş'],
    ],
  },
  focus: {
    label: 'Hücum yönü',
    options: [
      ['mixed', 'Karışık'],
      ['left', 'Sol kanat'],
      ['center', 'Merkez'],
      ['right', 'Sağ kanat'],
    ],
  },
  press: {
    label: 'Pres yoğunluğu',
    options: [
      ['low', 'Düşük'],
      ['mid', 'Orta'],
      ['high', 'Yüksek'],
    ],
  },
  line: {
    label: 'Savunma hattı',
    options: [
      ['deep', 'Derin'],
      ['normal', 'Normal'],
      ['high', 'Yüksek'],
    ],
  },
  tackling: {
    label: 'Müdahale',
    options: [
      ['stayOn', 'Ayakta kal'],
      ['normal', 'Normal'],
      ['hard', 'Sert'],
    ],
  },
  counter: {
    label: 'Top kazanınca',
    options: [
      ['hold', 'Oyunu kur'],
      ['mixed', 'Duruma göre'],
      ['counter', 'Kontra atak'],
    ],
  },
  counterPress: {
    label: 'Top kaybedince',
    options: [
      ['regroup', 'Geri dön'],
      ['mixed', 'Duruma göre'],
      ['counterPress', 'Karşı pres'],
    ],
  },
  offsideTrap: {
    label: 'Ofsayt taktiği',
    options: [
      ['off', 'Kapalı'],
      ['on', 'Açık'],
    ],
  },
  timeWasting: {
    label: 'Zaman geçirme',
    options: [
      ['off', 'Kapalı'],
      ['on', 'Açık'],
    ],
  },
};
export const DEFAULT_INSTRUCTIONS = Object.fromEntries(
  Object.entries(INSTRUCTIONS).map(([k, v]) => [
    k,
    k === 'mentality'
      ? 'balanced'
      : (v.options.find((o) => ['normal', 'mid', 'mixed', 'off'].includes(o[0])) || v.options[0])[0],
  ]),
);
export const MENTALITY_VALUE = {
  veryDefensive: -3,
  defensive: -2,
  cautious: -1,
  balanced: 0,
  positive: 1,
  attacking: 2,
  veryAttacking: 3,
};
export const LEGACY_PLAN = { defend: 'defensive', balanced: 'balanced', attack: 'attacking' };

export function defaultSlots(formation) {
  return (FORMATIONS[formation] || FORMATIONS['4-3-3']).map((pos) => ({
    pos,
    role: DEFAULT_ROLES[pos][0],
    duty: DEFAULT_ROLES[pos][1],
    player: null,
  }));
}

/** Greedy best-XI picker: scarce positions (GK first) are filled before flexible ones. */
export function autoPick(roster, formation, keep = []) {
  const slots = defaultSlots(formation).map((s, i) => ({
    ...s,
    ...(keep[i] && keep[i].pos === s.pos ? { role: keep[i].role, duty: keep[i].duty } : {}),
  }));
  const avail = roster.filter((p) => !p.injury && !p.suspended);
  const used = new Set();
  const order = slots
    .map((s, i) => ({
      i,
      scarcity: avail.filter((p) => familiarity(p, s.pos) >= 15).length + (s.pos === 'GK' ? -5 : 0),
    }))
    .sort((a, b) => a.scarcity - b.scarcity);
  for (const { i } of order) {
    const pos = slots[i].pos;
    let best = null,
      score = -1;
    for (const p of avail) {
      if (used.has(p.id)) continue;
      const v = slotRating(p, pos) * (0.75 + 0.25 * ((p.fitness ?? 90) / 100));
      if (v > score) ((score = v), (best = p));
    }
    if (best) {
      used.add(best.id);
      slots[i].player = best.id;
    }
  }
  return slots;
}

export function newTactic(roster, formation = '4-3-3') {
  return {
    formation,
    slots: autoPick(roster, formation),
    instructions: { ...DEFAULT_INSTRUCTIONS },
    familiarity: 70,
  };
}

/** Repairs a saved tactic so it always references healthy roster players. */
export function validateTactic(tactic, roster) {
  const ids = new Set(roster.filter((p) => !p.injury && !p.suspended).map((p) => p.id));
  const seen = new Set();
  let broken = false;
  for (const s of tactic.slots) {
    if (!s.player || !ids.has(s.player) || seen.has(s.player)) {
      s.player = null;
      broken = true;
    } else seen.add(s.player);
  }
  if (broken) {
    const free = roster.filter((p) => !seen.has(p.id) && !p.injury && !p.suspended);
    for (const s of tactic.slots.filter((x) => !x.player).sort((a) => (a.pos === 'GK' ? -1 : 0))) {
      const best = free.reduce((a, p) => (!a || slotRating(p, s.pos) > slotRating(a, s.pos) ? p : a), null);
      if (!best) break;
      s.player = best.id;
      free.splice(free.indexOf(best), 1);
    }
  }
  return tactic;
}

/** Team strength on the 35–95 scale from a tactic's XI (used by league, cups and the dashboard). */
export function xiStrength(team) {
  const tactic = team.tactic;
  if (!tactic) return null;
  const byId = new Map(team.roster.map((p) => [p.id, p]));
  let sum = 0;
  for (const s of tactic.slots) {
    const p = byId.get(s.player);
    if (!p) {
      sum += 30;
      continue;
    }
    const cond = p.fitness ?? 90;
    sum += slotRating(p, s.pos) * (0.82 + 0.18 * (cond / 100));
  }
  const familiarityBonus = ((tactic.familiarity ?? 70) - 70) * 0.06;
  return Math.round(sum / tactic.slots.length + familiarityBonus);
}

const FIRST = [
  'Emir',
  'Mert',
  'Deniz',
  'Arda',
  'Atlas',
  'Luca',
  'Milan',
  'Noah',
  'Alex',
  'Rafael',
  'Can',
  'Eren',
  'Kerem',
  'Yusuf',
  'Ozan',
  'Burak',
  'Tomas',
  'Mateo',
  'Jonas',
  'Ilias',
  'Kaan',
  'Efe',
  'Bora',
  'Selim',
  'Hugo',
  'Leo',
  'Ömer',
  'Tarık',
  'Diego',
  'Nico',
];
const LAST = [
  'Kaya',
  'Aydın',
  'Aslan',
  'Demir',
  'Kurt',
  'Vega',
  'Rossi',
  'Silva',
  'Novak',
  'Moreau',
  'Koç',
  'Yıldız',
  'Şahin',
  'Çelik',
  'Arslan',
  'Doğan',
  'Polat',
  'Özer',
  'Berg',
  'Costa',
  'Ferreira',
  'Kovač',
  'Lindqvist',
  'Duarte',
  'Erdem',
  'Tekin',
  'Güneş',
  'Acar',
  'Ortega',
  'Varga',
];
export function fakeName(seedText) {
  const r = prng(hashString(seedText + ':name'));
  return FIRST[Math.floor(r() * FIRST.length)] + ' ' + LAST[Math.floor(r() * LAST.length)];
}

/** Generates a deterministic AI squad and tactic for a fictional opponent. */
export function aiSquad(name, quality, seedText) {
  const rand = prng(hashString(seedText));
  const roster = SQUAD_TEMPLATE.slice(0, 18).map((pos, i) => {
    const id = 'ai-' + seedText + '-' + i,
      rating = clamp(Math.round(quality + (i < 11 ? 2 : -4) + (rand() - 0.5) * 14), 35, 92);
    const p = {
      id,
      name: fakeName(id),
      rating,
      age: 18 + Math.floor(rand() * 16),
      fitness: 92 + Math.floor(rand() * 8),
      injury: 0,
      pos,
    };
    return ensureFootballer(p);
  });
  const formationsList = Object.keys(FORMATIONS);
  const formation = formationsList[Math.floor(rand() * formationsList.length)];
  const tactic = newTactic(roster, formation);
  const style = rand();
  tactic.instructions.passing = style < 0.33 ? 'short' : style < 0.66 ? 'mixed' : 'direct';
  tactic.instructions.press = rand() < 0.4 ? 'high' : rand() < 0.5 ? 'low' : 'mid';
  tactic.instructions.tempo = rand() < 0.4 ? 'high' : 'normal';
  return { name, roster, tactic, morale: 65 };
}
