// The football world: two 20-club divisions with persistent squads that age, develop, buy and sell.
// Squads are stored compactly (attributes as a 44-letter string) to keep saves small.
import {
  clamp,
  prng,
  hashString,
  ATTRIBUTE_KEYS,
  SQUAD_TEMPLATE,
  ensureFootballer,
  generateAttributes,
  currentAbility,
  bestPosition,
  fakeName,
  newTactic,
  FORMATIONS,
} from './model.js';

export const SEASON_WEEKS = 38;
export const LEAGUE_SIZE = 20;
export const DIVISIONS = { 1: 'Süper Lig', 2: '1. Lig' };
export const MOVES = 3; // clubs promoted and relegated each season
export const CLUB_NAMES = [
  'Marmara SK',
  'Ege Yıldızları',
  'Anadolu 1907',
  'Toros FK',
  'Kuzey Atletik',
  'Trakya Birliği',
  'Başkent Spor',
  'Akdeniz 1923',
  'Bosphorus City',
  'Karadeniz Fırtınası',
  'Kapadokya Gücü',
  'Fırat Kartalları',
  'Dicle SK',
  'Uludağ Sporting',
  'Pamukkale 1965',
  'Çukurova United',
  'Ararat Gençlik',
  'Kaçkar Spor',
  'Sakarya Vadisi',
  'İzmit Tersane',
  'Bodrum Denizcileri',
  'Erciyes FK',
  'Ankara Demirspor',
  'Konya Ovası',
  'Van Gölü SK',
  'Hatay Medeniyet',
  'Edirne Selimiye',
  'Mardin Taş',
  'Samsun Liman',
  'Antalya Güneşi',
  'Bursa Yeşil',
  'Eskişehir Kızılcık',
  'Gaziantep Kale',
  'Malatya Kayısı',
  'Rize Çay SK',
  'Sivas Yiğido',
  'Trabzon Karayel',
  'Kocaeli Körfez',
  'Çanakkale 1915',
];

const enc = (attrs) => ATTRIBUTE_KEYS.map((k) => String.fromCharCode(64 + clamp(attrs[k], 1, 20))).join('');
const dec = (str) => Object.fromEntries(ATTRIBUTE_KEYS.map((k, i) => [k, str.charCodeAt(i) - 64]));
function compact(p) {
  return {
    id: p.id,
    n: p.name,
    a: p.age,
    r: p.rating,
    pt: p.potential || p.rating,
    pos: bestPosition(p),
    at: enc(p.attrs),
    nt: p.nation || null,
  };
}
/** Turns a stored squad member back into a full player object (deterministic positions from the id). */
export function hydrate(c, clubName) {
  const p = {
    id: c.id,
    name: c.n,
    age: c.a,
    rating: c.r,
    potential: c.pt,
    pos: c.pos,
    fitness: 95,
    injury: 0,
    morale: 70,
    nation: c.nt || undefined,
  };
  p.attrs = dec(c.at);
  ensureFootballer(p);
  p.rating = c.r;
  p.wage = Math.round(((c.r * c.r) / 180000) * 1000) / 1000;
  delete p.pos;
  p.club = clubName;
  return p;
}
export const squadOf = (club) => club.squad.map((c) => hydrate(c, club.name));
export function clubQuality(club) {
  const best = [...club.squad].sort((a, b) => b.r - a.r).slice(0, 11);
  return best.length ? Math.round(best.reduce((a, c) => a + c.r, 0) / best.length) : 45;
}
function newPlayer(rand, id, pos, rating, age) {
  const p = { id, name: fakeName(id), rating: clamp(Math.round(rating), 35, 92), age, pos };
  ensureFootballer(p);
  p.rating = currentAbility(p);
  return p;
}
function buildClub(rand, i, name, div) {
  const base = div === 1 ? 59 + rand() * 15 : 49 + rand() * 12;
  const id = 'c' + i;
  const squad = SQUAD_TEMPLATE.map((pos, k) =>
    compact(
      newPlayer(
        rand,
        id + 'p' + k,
        pos,
        base + (k < 11 ? 2 : -4) + (rand() - 0.5) * 12,
        18 + Math.floor(rand() * 16),
      ),
    ),
  );
  const formations = Object.keys(FORMATIONS);
  return {
    id,
    name,
    div,
    budget: Math.round((div === 1 ? 10 : 4) + rand() * 20),
    formation: formations[Math.floor(rand() * formations.length)],
    style: {
      passing: ['short', 'mixed', 'direct'][Math.floor(rand() * 3)],
      press: ['low', 'mid', 'high'][Math.floor(rand() * 3)],
      tempo: rand() < 0.4 ? 'high' : 'normal',
    },
    squad,
    seq: squad.length,
  };
}
/** Creates both divisions. Our club sits in `ourDivision`, so that division gets 19 AI clubs. */
export function createWorld(seed, ourDivision = 2) {
  const rand = prng(hashString('world:' + seed));
  const clubs = {};
  let i = 0;
  for (const div of [1, 2]) {
    const n = div === ourDivision ? LEAGUE_SIZE - 1 : LEAGUE_SIZE;
    for (let k = 0; k < n; k++, i++) clubs['c' + i] = buildClub(rand, i, CLUB_NAMES[i], div);
  }
  return { clubs, seq: i };
}
export const divisionClubs = (world, div) => Object.values(world.clubs).filter((c) => c.div === div);
export function table(world, div, withUs = null) {
  const rows = divisionClubs(world, div).map((c) => ({
    id: c.id,
    name: c.name,
    q: clubQuality(c),
    budget: c.budget,
  }));
  if (withUs) rows.unshift({ id: 'us', name: withUs, q: 0 });
  return rows.map((x) => ({ ...x, p: 0, w: 0, d: 0, l: 0, f: 0, a: 0, pts: 0 }));
}
/** Match squad and tactic for an AI club (fresh fitness every match). */
export function clubSquad(club) {
  const roster = squadOf(club);
  const tactic = newTactic(roster, club.formation);
  Object.assign(tactic.instructions, club.style);
  return { name: club.name, roster, tactic, morale: 65, ai: true };
}
export function addToClub(world, clubName, p) {
  const club = Object.values(world.clubs).find((c) => c.name === clubName);
  if (!club || !p.attrs) return false;
  club.squad.push(compact({ ...p, id: p.id }));
  if (club.squad.length > 26) club.squad = [...club.squad].sort((a, b) => b.r - a.r).slice(0, 24);
  return true;
}
export function removeFromClub(world, clubName, id) {
  const club = Object.values(world.clubs).find((c) => c.name === clubName);
  if (club) club.squad = club.squad.filter((c) => c.id !== id);
}
/** A few players AI clubs are willing to sell, offered on the transfer market each window. */
export function listedPlayers(world, rand, count = 8, exclude = new Set()) {
  const clubs = Object.values(world.clubs);
  const out = [];
  for (let k = 0; k < count * 3 && out.length < count; k++) {
    const club = clubs[Math.floor(rand() * clubs.length)];
    if (club.squad.length <= 18) continue;
    const sorted = [...club.squad].sort((a, b) => b.r - a.r);
    const c = sorted[11 + Math.floor(rand() * Math.max(1, sorted.length - 11))] || sorted.at(-1);
    if (!c || exclude.has(c.id) || out.some((x) => x.id === c.id)) continue;
    const p = hydrate(c, club.name);
    p.sport = 'football';
    p.contract = 1 + Math.floor(rand() * 3);
    p.importance = 'rotation';
    p.loanListed = rand() < 0.4;
    p.rivalClub = club.id;
    out.push(p);
  }
  return out;
}

/**
 * End of season: promotion and relegation, ageing, development, retirements and youth for every AI club.
 * `finals` maps division -> final standings rows (ids). Returns our new division and a list of news lines.
 */
export function seasonRollover(world, seed, season, finals, ourDivision) {
  const rand = prng(hashString('roll:' + seed + ':' + season));
  const news = [];
  const top = finals[2].slice(0, MOVES).map((x) => x.id),
    bottom = finals[1].slice(-MOVES).map((x) => x.id);
  let ours = ourDivision;
  for (const id of bottom) {
    if (id === 'us') ours = 2;
    else world.clubs[id].div = 2;
  }
  for (const id of top) {
    if (id === 'us') ours = 1;
    else world.clubs[id].div = 1;
  }
  news.push(
    DIVISIONS[1] +
      "'den düşenler: " +
      bottom.map((id) => (id === 'us' ? 'biz' : world.clubs[id].name)).join(', ') +
      '.',
  );
  news.push(
    DIVISIONS[2] +
      "'den çıkanlar: " +
      top.map((id) => (id === 'us' ? 'biz' : world.clubs[id].name)).join(', ') +
      '.',
  );
  for (const club of Object.values(world.clubs)) {
    const next = [];
    for (const c of club.squad) {
      c.a++;
      if (c.a >= 34 && rand() < 0.35 + (c.a - 34) * 0.2) continue; // retirement
      const growth =
        c.a <= 21 ? 1 + rand() * 4 : c.a <= 25 ? rand() * 3 : c.a <= 29 ? rand() * 1.2 - 0.3 : -(rand() * 3);
      const target = clamp(Math.round(Math.min(c.pt, c.r + growth)), 35, 92);
      if (target !== c.r) {
        c.at = enc(generateAttributes(c.id + ':' + season, c.pos, target));
        c.r = target;
      }
      next.push(c);
    }
    while (next.length < 22) {
      const id = club.id + 'p' + club.seq++;
      const pos = SQUAD_TEMPLATE[next.length % SQUAD_TEMPLATE.length];
      const level = club.div === 1 ? 58 : 48;
      const p = newPlayer(rand, id, pos, level + rand() * 8, 17 + Math.floor(rand() * 3));
      p.potential = clamp(p.rating + 10 + Math.floor(rand() * 18), p.rating, 92);
      next.push(compact(p));
    }
    club.squad = next;
    club.budget = Math.round(club.budget * 0.6 + (club.div === 1 ? 12 : 5) + rand() * 8);
  }
  return { division: ours, news };
}
