import {mediaBonus} from './offline-community.js';
import { phasePlay } from './tactics.js';
import { tacticalShot } from './physics.js';
import {
  ensureFootballer,
  newTactic,
  validateTactic,
  autoPick,
  xiStrength,
  FORMATIONS,
  LEGACY_PLAN,
  INSTRUCTIONS,
  ROLES,
  POSITIONS,
  SQUAD_TEMPLATE,
  aiSquad,
  bestPosition,
  abilityAt,
  fakeName,
} from './football/model.js';
import {
  createMatch,
  playMinutes,
  playToEnd,
  setInstructions as matchInstructions,
  changeFormation,
  makeSub,
  teamTalk,
  summary,
  preMatchTalk,
} from './football/match.js';
import { trainWeek, applyMatch, marketValue, TRAINING_FOCUS } from './football/development.js';
export { TRAINING_FOCUS } from './football/development.js';
import { ATTRIBUTE_KEYS as FM_KEYS } from './football/model.js';
import * as TR from './football/transfers.js';
import * as W from './football/world.js';
import * as MEDIA from './football/media.js';
import * as STAFF from './football/staff.js';
export { STAFF_ROLES, staffLevel, staffWages } from './football/staff.js';
export { PLAYER_TALKS, PRE_TALKS } from './football/media.js';
export { SEASON_WEEKS, DIVISIONS } from './football/world.js';
const SEASON_WEEKS = W.SEASON_WEEKS;
export * as TRANSFER from './football/transfers.js';
export * as FM from './football/model.js';
export { assistantHints, TALKS, onPitch } from './football/match.js';
export { avgRating, marketValue } from './football/development.js';
export { summary as matchSummary } from './football/match.js';
export const sports = [
  ['football', 'Futbol', '⚽', 11, 25, 9, 'stadium'],
  ['basketball', 'Basketbol', '🏀', 5, 15, 4, 'arena'],
  ['esports', 'Taktik FPS', '🎮', 5, 8, 1.5, 'esports'],
  ['volleyball', 'Voleybol', '🏐', 6, 14, 2.5, 'arena'],
  ['handball', 'Hentbol', '🤾', 7, 16, 2.8, 'arena'],
  ['moba', 'MOBA E-spor', '🎮', 5, 8, 1.8, 'esports'],
  ['racing', 'Motor sporları', '🏎️', 2, 5, 6, 'racing'],
  ['boxing', 'Boks', '🥊', 1, 5, 1.5, 'boxing'],
  ['tennis', 'Tenis', '🎾', 1, 5, 2, 'tennis'],
  ['swimming', 'Yüzme', '🏊', 3, 10, 2, 'swimming'],
  ['athletics', 'Atletizm', '🏃', 3, 10, 2, 'athletics'],
  ['cycling', 'Bisiklet', '🚴', 4, 10, 3, 'cycling'],
  ['tabletennis', 'Masa tenisi', '🏓', 2, 6, 1, 'tabletennis'],
  ['battle', 'Battle Royale', '🎮', 4, 8, 2, 'esports'],
  ['chess', 'Satranç', '♟️', 1, 5, 0.8, 'chess'],
].map(([id, name, icon, min, max, cost, asset]) => ({ id, name, icon, min, max, cost, asset }));
export const facilities = [
  ['stadium', 'Stadyum', 14, 5],
  ['academy', 'Akademi', 7, 4],
  ['arena', 'Spor salonu', 9, 4],
  ['esports', 'E-spor merkezi', 3, 3],
  ['hotel', 'Kulüp oteli', 11, 5],
  ['medical', 'Sağlık merkezi', 5, 3],
  ['shop', 'Kulüp mağazası', 4, 3],
  ['media', 'Medya stüdyosu', 6, 4],
].map(([id, name, cost, weeks]) => ({ id, name, cost, weeks }));
const rivals = [
  'Marmara SK',
  'Ege Yıldızları',
  'Anadolu 1907',
  'Toros FK',
  'Kuzey Atletik',
  'Trakya Birliği',
  'Başkent Spor',
  'Akdeniz 1923',
  'Bosphorus City',
];
const names = [
  'Emir Kaya',
  'Mert Aydın',
  'Deniz Aslan',
  'Arda Demir',
  'Atlas Kurt',
  'Luca Vega',
  'Milan Rossi',
  'Noah Silva',
  'Alex Novak',
  'Rafael Moreau',
  'Can Koç',
  'Eren Yıldız',
];
const rnd = (s) => {
    s.seed = (Math.imul(s.seed, 1664525) + 1013904223) >>> 0;
    return s.seed / 4294967296;
  },
  rand = (s, a, b) => a + Math.floor(rnd(s) * (b - a + 1)),
  clamp = (n, a, b) => Math.max(a, Math.min(n, b)),
  r = (n) => Math.round(n * 1000) / 1000;
function person(s, id, q) {
  const rating = clamp(q + rand(s, -12, 12), 35, 95);
  return {
    id,
    name: names[rand(s, 0, names.length - 1)],
    rating,
    age: rand(s, 18, 34),
    wage: r((rating * rating) / 180000),
    value: r(Math.pow(rating / 45, 3) * 0.9),
    contract: 3,
  };
}
function league(s) {
  return [
    { id: 'us', name: s.club, q: 0 },
    ...W.CLUB_NAMES.slice(0, W.LEAGUE_SIZE - 1).map((name, i) => ({ id: 'r' + i, name, q: rand(s, 48, 79) })),
  ].map((x) => ({ ...x, p: 0, w: 0, d: 0, l: 0, f: 0, a: 0, pts: 0 }));
}
export const ourDivision = (s) => clamp(s.empire?.division ?? 2, 1, 2);
/** Football league tables come from the persistent world; the other division is simulated alongside. */
function worldTables(s, t) {
  const div = ourDivision(s);
  t.table = W.table(s.world, div, s.club);
  t.other = W.table(s.world, div === 1 ? 2 : 1);
}
function makeTeam(s, sp, q) {
  const football = sp.id === 'football';
  const roster = Array.from({ length: football ? 20 : sp.min + 3 }, (_, i) => {
    const p = person(s, sp.id + '-' + i, football && i >= 11 ? q - 4 : q);
    if (football) {
      p.name = fakeName(p.id + ':' + s.seed);
      p.pos = SQUAD_TEMPLATE[i];
      ensureFootballer(p, i);
      delete p.pos;
      p.contract = 1 + Math.floor(rnd(s) * 4);
      p.value = marketValue(p);
    }
    return p;
  });
  const team = { coach: q, roster, table: league(s), last: null, wins: 0 };
  if (football) team.tactic = newTactic(roster, '4-3-3');
  if (football && s.world) worldTables(s, team);
  return team;
}
function market(s) {
  const oldFootball = (s.market || []).filter((p) => p.sport === 'football');
  const refreshFootball = !s.tw || !oldFootball.length || s.week === 1 || s.week === TR.WINDOWS[1].from;
  const make = (sp, i, free = false) => {
    const p = {
      ...person(
        s,
        'm-' + s.season + '-' + s.week + '-' + sp.id + '-' + i,
        rand(s, 52, Math.min(94, 83 + Math.floor((s.staff.scout - 60) / 4))),
      ),
      sport: sp.id,
    };
    return sp.id === 'football' ? footballMarket(p, free) : p;
  };
  const others = sports
    .filter((sp) => sp.id !== 'football')
    .flatMap((sp) => Array.from({ length: 5 }, (_, i) => make(sp, i)));
  let football = oldFootball;
  if (refreshFootball) {
    s.market = oldFootball;
    const extra = s.world
      ? W.listedPlayers(s.world, () => rnd(s), 8, new Set(oldFootball.map((p) => p.id))).map((p) =>
          TR.marketMeta(p),
        )
      : [];
    football = s.tw
      ? TR.refreshMarket(s, (i, free) => make(sports[0], i, free), extra)
      : [...extra, ...Array.from({ length: 30 - extra.length }, (_, i) => make(sports[0], i, i % 9 === 8))];
  }
  s.market = [...football, ...others];
}
function footballMarket(p, free = false) {
  p.name = fakeName(p.id + ':' + p.rating);
  p.age = Math.max(17, Math.min(35, p.age + (free ? 3 : 0)));
  ensureFootballer(p);
  TR.marketMeta(p, free);
  return p;
}
function ctxOf(s) {
  return { rnd: () => rnd(s), news: (m) => news(s, m), ledger: (l, a) => ledger(s, l, a) };
}
function news(s, msg) {
  s.news.unshift({ season: s.season, week: s.week, msg });
  s.news = s.news.slice(0, 50);
}
function ledger(s, label, amount) {
  s.cash = r(s.cash + amount);
  s.ledger.unshift({ season: s.season, week: s.week, label, amount: r(amount) });
  s.ledger = s.ledger.slice(0, 250);
}
function spend(s, amount, label) {
  if (s.ended) throw Error('Başkanlık görevi sona erdi.');
  if (!Number.isFinite(amount) || amount <= 0 || s.cash < amount) throw Error('Yetersiz bütçe.');
  ledger(s, label, -amount);
}
export function newGame({
  club = 'İstanbul United',
  president = 'Başkan',
  mode = 'career',
  seed = Date.now(),
} = {}) {
  const s = {
    version: 1,
    seed: seed >>> 0,
    club: String(club).trim().slice(0, 40) || 'İstanbul United',
    president: String(president).trim().slice(0, 40) || 'Başkan',
    mode,
    season: 1,
    week: 1,
    cash: mode === 'crisis' ? 12 : mode === 'found' ? 30 : 85,
    debt: mode === 'crisis' ? 75 : mode === 'found' ? 0 : 25,
    support: mode === 'crisis' ? 42 : 65,
    fans: mode === 'found' ? 5000 : 42000,
    reputation: mode === 'found' ? 25 : 55,
    teams: {},
    facilities: Object.fromEntries(facilities.map((f) => [f.id, mode === 'found' ? 0 : 1])),
    projects: [],
    news: [],
    ledger: [],
    market: [],
    sponsor: null,
    history: [],
    trophies: [],
    term: 1,
    ended: false,
    ticket: 25,
    staff: { finance: 60, scout: 60, marketing: 60 },
  };
  s.empire = { division: mode === 'found' ? 2 : 1 };
  s.world = W.createWorld(s.seed, s.empire.division);
  s.teams.football = makeTeam(s, sports[0], mode === 'found' ? 48 : mode === 'crisis' ? 53 : 65);
  if (mode === 'career') s.teams.basketball = makeTeam(s, sports[1], 59);
  market(s);
  if (s.teams.football) TR.initTransfers(s);
  if (s.teams.football) STAFF.initStaff(s, mode === 'found' ? 7 : mode === 'crisis' ? 9 : 11);
  news(s, 'Yönetim göreve başladı.');
  return s;
}
export const strength = (t) =>
  t.tactic
    ? Math.round(xiStrength(t) + ((t.morale ?? 65) - 65) * 0.08)
    : Math.round(
        (t.roster.reduce(
          (a, p) => a + p.rating - (p.injury ? 12 : 0) - Math.max(0, 70 - (p.fitness ?? 90)) * 0.15,
          0,
        ) /
          t.roster.length) *
          0.85 +
          t.coach * 0.15 +
          ((t.morale ?? 65) - 65) * 0.08,
      );
export const standings = (t) =>
  [...t.table].sort(
    (a, b) => b.pts - a.pts || b.f - b.a - (a.f - a.a) || b.f - a.f || a.name.localeCompare(b.name),
  );
export function fixtures(week, n = W.LEAGUE_SIZE) {
  let a = Array.from({ length: n }, (_, i) => i);
  for (let k = 0; k < (week - 1) % (n - 1); k++) a.splice(1, 0, a.pop());
  return Array.from({ length: n / 2 }, (_, i) =>
    week <= n - 1 ? [a[i], a[n - 1 - i]] : [a[n - 1 - i], a[i]],
  );
}
function record(a, b, x, y, win3) {
  a.p++;
  b.p++;
  a.f += x;
  a.a += y;
  b.f += y;
  b.a += x;
  if (x === y) {
    a.d++;
    b.d++;
    a.pts++;
    b.pts++;
  } else {
    const win = x > y ? a : b,
      lose = x > y ? b : a;
    win.w++;
    lose.l++;
    win.pts += win3;
  }
}
function score(s, id, a, b) {
  const d = (a - b) / 18;
  let x, y;
  if (id === 'football') {
    x = Math.max(0, Math.round(1.5 + d + rand(s, -2, 2)));
    y = Math.max(0, Math.round(1.5 - d + rand(s, -2, 2)));
  } else if (id === 'basketball') {
    x = clamp(80 + Math.round(d * 8) + rand(s, -17, 17), 45, 140);
    y = clamp(80 - Math.round(d * 8) + rand(s, -17, 17), 45, 140);
    if (x === y) x++;
  } else if (id === 'handball') {
    x = clamp(29 + Math.round(d * 4) + rand(s, -6, 6), 12, 50);
    y = clamp(29 - Math.round(d * 4) + rand(s, -6, 6), 12, 50);
  } else {
    x = y = 0;
    const target = matchRules[id]?.target || 3;
    while (x < target && y < target) {
      if (rnd(s) < clamp(0.5 + d * 0.12, 0.15, 0.85)) x++;
      else y++;
    }
  }
  return [x, y];
}
function play(s, sp, t) {
  t.table[0].q =
    strength(t) +
    (t.plan === 'attack' ? 2 : t.plan === 'defend' ? 1 : 0) +
    Math.round((s.budgets?.[sp.id] || 0) * 2) +
    (sp.id === 'football'
      ? s.facilities.academy
      : ['esports', 'moba'].includes(sp.id)
        ? s.facilities.esports
        : s.facilities.arena);
  let report = null;
  if (sp.id === 'football' && s.world && t.other) {
    // Keep table strength in step with the real squads, and play the other division's round too.
    for (const row of [...t.table, ...t.other])
      if (s.world.clubs[row.id]) row.q = W.clubQuality(s.world.clubs[row.id]);
    for (const [i, j] of fixtures(s.week, t.other.length)) {
      const a = t.other[i],
        b = t.other[j],
        [x, y] = score(s, 'football', a.q, b.q);
      record(a, b, x, y, 3);
    }
  }
  for (const [i, j] of fixtures(s.week, t.table.length)) {
    let a = t.table[i],
      b = t.table[j],
      [x, y] = score(s, sp.id, a.q, b.q);
    if (sp.id === 'football' && t.tactic && (i === 0 || j === 0)) {
      const live = s.liveResult?.sport === 'football' ? s.liveResult.match : null;
      const m = live || quickMatch(s, t, i === 0 ? b : a, i === 0);
      [x, y] = i === 0 ? [m.score[0], m.score[1]] : [m.score[1], m.score[0]];
      report = summary(m);
      report.home = i === 0;
      for (const msg of applyMatch(
        t,
        m,
        s.season,
        () => rnd(s),
        s.backroom ? STAFF.staffLevel(s.backroom.physio) : 10,
      ))
        news(s, msg);
    } else if (sp.id === (s.liveResult?.sport || 'football') && s.liveResult && (i === 0 || j === 0)) {
      [x, y] = i === 0 ? [s.liveResult.us, s.liveResult.them] : [s.liveResult.them, s.liveResult.us];
    }
    record(a, b, x, y, sp.id === 'football' ? 3 : 2);
    if (i === 0 || j === 0) {
      if (j === 0) {
        [a, b] = [b, a];
        [x, y] = [y, x];
      }
      t.last = { opponent: b.name, us: x, them: y, week: s.week, season: s.season };
      if (report) {
        t.last.report = report;
        t.results = [{ ...t.last }, ...(t.results || [])].slice(0, 8);
      }
      t.form ??= [];
      t.form.push(x > y ? 'G' : x === y ? 'B' : 'M');
      t.form = t.form.slice(-5);
      t.morale = clamp((t.morale ?? 65) + (x > y ? 4 : x < y ? -4 : 1), 25, 100);
      if (x > y) {
        t.wins++;
        s.support = clamp(s.support + 1, 0, 100);
        s.fans += rand(s, 100, 450);
      } else if (x < y) s.support = clamp(s.support - 1, 0, 100);
      news(s, sp.name + ': ' + s.club + ' ' + x + '–' + y + ' ' + b.name);
    }
  }
  const ticket =
    sp.id === 'football'
      ? ((Math.min(s.fans, 12000 + s.facilities.stadium * 8000) * s.ticket) / 1e6) *
        (s.world && ourDivision(s) === 2 ? 0.7 : 1)
      : ['esports', 'moba'].includes(sp.id)
        ? 0.07
        : 0.1 + 0.055 * s.facilities.arena;
  ledger(s, sp.name + ' maç ve yayın geliri', r(ticket + 0.25 + rand(s, 0, 15) / 100));
  ledger(
    s,
    sp.name + ' maaş ve operasyon',
    -r(t.roster.reduce((a, p) => a + p.wage, 0) + sp.cost * 0.035 + (s.budgets?.[sp.id] || 0) * 0.15),
  );
}
function finish(s) {
  initEmpire(s);
  let results = [];
  for (const sp of sports) {
    const t = s.teams[sp.id];
    if (!t) continue;
    const rank = standings(t).findIndex((x) => x.id === 'us') + 1;
    results.push(sp.name + ' ' + rank + '.');
    if (sp.id === 'football' && s.world) {
      const div = ourDivision(s);
      const finals = { [div]: standings(t), [div === 1 ? 2 : 1]: standings({ table: t.other }) };
      const roll = W.seasonRollover(s.world, s.seed, s.season, finals, div);
      for (const line of roll.news) news(s, line);
      if (roll.division !== div)
        news(
          s,
          roll.division < div
            ? 'Şampiyonluk gibi sezon: ' + W.DIVISIONS[1] + "'e yükseldik!"
            : W.DIVISIONS[2] + "'e düştük. Yönetim ve taraftar tepkili.",
        );
      if (roll.division > div) s.support = clamp(s.support - 12, 0, 100);
      if (roll.division < div) s.support = clamp(s.support + 10, 0, 100);
      s.empire.division = roll.division;
      s.empire.international = div === 1 && rank <= 3;
    } else if (sp.id === 'football') {
      if (rank <= 2) s.empire.division = Math.max(1, s.empire.division - 1);
      else if (rank >= 9) s.empire.division = Math.min(3, s.empire.division + 1);
      s.empire.international = rank <= 3;
    }
    if (sp.id === 'basketball') s.empire.playoff = rank <= 4;
    ledger(s, sp.name + ' sezon ödülü', r((t.table.length + 1 - rank) * (sp.id === 'football' ? 0.4 : 0.15)));
    if (rank === 1) {
      s.trophies.push({ season: s.season, sport: sp.name });
      s.reputation = clamp(s.reputation + 5, 0, 100);
      s.support = clamp(s.support + 8, 0, 100);
      news(s, sp.name + ' şampiyonluğu!');
    }
    for (const p of t.roster) {
      p.age++;
      p.contract--;
      if (p.attrs) p.value = marketValue(p);
      else if (p.age < 25)
        p.rating = clamp(p.rating + rand(s, 0, 2) + Math.floor(s.facilities.academy / 2), 35, 95);
      if (!p.attrs && p.age > 33) p.rating = clamp(p.rating - rand(s, 0, 2), 35, 95);
      if (p.contract <= 0 && !p.attrs) {
        p.contract = 1;
        p.wage = r(p.wage * 1.05);
      }
    }
    if (sp.id === 'football' && s.world) {
      worldTables(s, t);
      continue;
    }
    t.table = t.table.map((x) => ({
      ...x,
      q: x.id === 'us' ? 0 : clamp(x.q + rand(s, -2, 3) + (x.investment || 0) * 0.2, 42, 95),
      p: 0,
      w: 0,
      d: 0,
      l: 0,
      f: 0,
      a: 0,
      pts: 0,
    }));
  }
  s.history.push({ season: s.season, results, cash: s.cash });
  s.empire.personal.age++;
  s.empire.personal.termIncome = 0;
  if (s.season % 2 === 0) {
    const vote = clamp(s.support + (s.campaign || 0) + rand(s, -8, 8), 0, 100);
    news(s, 'Kongre sonucu %' + vote + ' oy.');
    if (vote < 50) {
      s.ended = true;
      return;
    }
    s.term++;
    s.campaign = 0;
  }
  s.season++;
  s.week = 1;
  if (s.teams.football?.tactic) TR.seasonTransfers(s, ctxOf(s));
  if (s.teams.football?.tactic) youthIntake(s);
  if (s.backroom) STAFF.staffSeason(s, (l, v) => ledger(s, l, v));
  if (s.teams.football?.tactic) validateTactic(s.teams.football.tactic, s.teams.football.roster);
  market(s);
}
export function advance(s) {
  if (s.ended) return;
  if (s.pending) throw Error('Önce başkanın gündemindeki kararı ver.');
  if (s.live && !s.liveResult) throw Error('Devam eden maçı tamamla.');
  for (const sp of sports)
    if (s.teams[sp.id]) {
      play(s, sp, s.teams[sp.id]);
      recover(s, sp, s.teams[sp.id]);
    }
  if (s.sponsor) {
    ledger(s, 'Sponsor: ' + s.sponsor.name, s.sponsor.weekly);
    if (--s.sponsor.left === 0) s.sponsor = null;
  }
  ledger(
    s,
    'Ticari gelir ve üyelik',
    r(
      0.18 +
        s.facilities.hotel * 0.19 +
        (s.facilities.shop || 0) * 0.12 +
        (s.facilities.media || 0) * 0.09 +
        s.reputation * 0.003,
    ),
  );
  if (s.debt > 0) {
    const payment = Math.min(s.debt, 0.12 + s.debt * 0.008);
    ledger(s, 'Kredi taksiti', -r(payment + s.debt * 0.002 * (1 - (s.staff.finance - 60) / 150)));
    s.debt = r(s.debt - payment);
  }
  for (const p of s.projects) {
    if (--p.left === 0) {
      s.facilities[p.id]++;
      news(s, facilities.find((f) => f.id === p.id).name + ' tamamlandı.');
    }
  }
  s.projects = s.projects.filter((p) => p.left > 0);
  if (s.cash < 0) {
    s.support = clamp(s.support - 5, 0, 100);
    news(s, 'Nakit açığı: acil finansman gerekiyor.');
  }
  s.cashHistory ??= [];
  s.cashHistory.push({ season: s.season, week: s.week, cash: s.cash });
  s.cashHistory = s.cashHistory.slice(-SEASON_WEEKS);
  if (s.week % 3 === 0) rivalTurn(s);
  if (!s.pending && s.week % 4 === 0) createEvent(s);
  empireWeek(s);
  if (s.backroom) ledger(s, 'Teknik ekip maaşları', -STAFF.staffWages(s));
  if (s.backroom && s.week === TR.WINDOWS[1].from) STAFF.refreshStaffMarket(s);
  if (s.teams.football?.tactic) TR.transferWeek(s, ctxOf(s));
  prune(s);
  if (s.week === SEASON_WEEKS) finish(s);
  else {
    ++s.week;
    if (s.week % 3 === 1) market(s);
  }
}
export function openBranch(s, id) {
  const sp = sports.find((x) => x.id === id);
  if (!sp || s.teams[id] || s.week !== 1) throw Error('Yeni branş yalnız sezon başında kurulabilir.');
  spend(s, sp.cost, sp.name + ' kuruluşu');
  s.teams[id] = makeTeam(s, sp, 52);
  news(s, sp.name + ' branşı açıldı.');
}
export const cost = (s, f) => r(f.cost * (1 + s.facilities[f.id] * 0.6));
export function invest(s, id) {
  const f = facilities.find((x) => x.id === id);
  if (!f || s.projects.some((p) => p.id === id) || s.facilities[id] >= 5) throw Error('Yatırım yapılamıyor.');
  spend(s, cost(s, f), f.name + ' yatırımı');
  s.projects.push({ id, left: f.weeks, total: f.weeks });
  news(s, f.name + ' inşaatı başladı.');
}
export function sign(s, id) {
  const p = s.market.find((x) => x.id === id),
    sp = sports.find((x) => x.id === p?.sport),
    t = s.teams[p?.sport];
  if (!p || !t || t.roster.length >= sp.max) throw Error('Kadro sınırı veya geçersiz transfer.');
  spend(s, p.value, p.name + ' transferi');
  t.roster.push({ ...p });
  s.market = s.market.filter((x) => x.id !== id);
  news(s, p.name + ' transfer edildi.');
}
export function sell(s, id, player) {
  const sp = sports.find((x) => x.id === id),
    t = s.teams[id],
    p = t?.roster.find((x) => x.id === player);
  if (!p || t.roster.length <= sp.min) throw Error('Minimum kadro sınırı.');
  if (p.loan) throw Error(p.name + ' kiralık oyuncu; satılamaz.');
  t.roster = t.roster.filter((x) => x.id !== player);
  ledger(s, p.name + ' satışı', r(p.value * 0.8));
}
export function sponsor(s) {
  if (s.sponsor) throw Error('Aktif sponsor mevcut.');
  s.sponsor = {
    name: 'Apex Sports',
    weekly: r((0.15 + s.reputation * 0.009 + s.staff.marketing * 0.002)*(1+mediaBonus(s))),
    left: SEASON_WEEKS,
  };
  news(s, 'Yeni sponsorluk imzalandı.');
}
export function loan(s, n) {
  if (![5, 10, 20].includes(n) || s.debt + n > 100) throw Error('Kredi sınırı.');
  s.debt = r(s.debt + n);
  ledger(s, 'Banka kredisi', n);
  s.support = clamp(s.support - 2, 0, 100);
}
export function repay(s) {
  const n = Math.min(5, s.debt);
  spend(s, n, 'Erken borç ödemesi');
  s.debt = r(s.debt - n);
}
export function upgrade(s, id) {
  if (!(id in s.staff) || s.staff[id] >= 95) throw Error('Personel seviyesi dolu.');
  spend(s, 2, 'Personel gelişimi');
  s.staff[id] = Math.min(95, s.staff[id] + 5);
}
export function coach(s, id) {
  const t = s.teams[id];
  if (!t || t.coach >= 95) throw Error('Teknik ekip maksimum.');
  spend(s, 2.5, 'Teknik ekip');
  t.coach = Math.min(95, t.coach + 7);
}
export function value(s) {
  return r(
    Math.max(
      0,
      s.cash -
        s.debt +
        s.fans * 0.001 +
        Object.values(s.teams)
          .flatMap((t) => t.roster)
          .reduce((a, p) => a + p.value, 0) +
        facilities.reduce((a, f) => a + s.facilities[f.id] * f.cost, 0),
    ),
  );
}

// Alpha 0.2: migrate older saves, discretionary branch support, club decisions and election campaign.
export function migrate(s) {
  if (!s || s.version !== 1 || !s.teams || !s.facilities) throw Error('Geçersiz kayıt.');
  for (const x of facilities) if (!Number.isInteger(s.facilities[x.id])) s.facilities[x.id] = 0;
  s.budgets ??= {};
  s.campaign ??= 0;
  s.pending ??= null;
  s.shortlist ??= [];
  s.cashHistory ??= [];
  s.claimed ??= {};
  s.live ??= null;
  s.talks ??= {};
  s.audio ??= true;
  initEmpire(s);
  if (s.teams.football) {
    const t = s.teams.football;
    t.roster.forEach((p, i) => ensureFootballer(p, i));
    t.tactic ??= newTactic(t.roster, FORMATIONS[t.formation] ? t.formation : '4-3-3');
    validateTactic(t.tactic, t.roster);
    if (!s.world) {
      s.empire ??= {};
      s.empire.division = clamp(s.empire.division ?? 2, 1, 2);
      s.world = W.createWorld(s.seed ?? 1, s.empire.division);
      worldTables(s, t);
      news(s, 'Lig sistemi 20 takımlı iki kümeye geçti; puan durumu yeniden başladı.');
    }
  }
  for (const [id, t] of Object.entries(s.teams))
    if (id !== 'football' && t.table.length !== W.LEAGUE_SIZE) t.table = league(s);
  if (s.teams.football && !s.backroom) STAFF.initStaff(s, 10);
  for (const p of s.market)
    if (p.sport === 'football') {
      ensureFootballer(p);
      if (!p.club) TR.marketMeta(p);
    }
  if (s.teams.football) TR.initTransfers(s);
  if (s.live && (s.live.sport || 'football') === 'football' && s.live.engine !== 'fm') s.live = null;
  for (const t of Object.values(s.teams)) {
    t.form ??= [];
    t.plan ??= 'balanced';
    t.morale ??= 65;
    t.training ??= 'balanced';
    for (const p of t.roster) {
      p.fitness ??= 90;
      p.injury ??= 0;
    }
  }
  return s;
}
export function budget(s, id, n) {
  if (!s.teams[id] || ![0, 1, 2, 3].includes(n)) throw Error('Geçersiz branş bütçesi.');
  s.budgets ??= {};
  s.budgets[id] = n;
  news(s, sports.find((x) => x.id === id).name + ' yatırım önceliği: ' + n);
}
export function campaign(s) {
  if (s.season % 2 !== 0) throw Error('Seçim kampanyası ikinci sezonda açılır.');
  if ((s.campaign || 0) >= 10) throw Error('Kampanya sınırı.');
  spend(s, 1, 'Kongre ve üye buluşmaları');
  s.campaign = (s.campaign || 0) + 2;
  news(s, 'Kongre üyeleriyle toplantı yapıldı.');
}
const events = [
  {
    title: 'Taraftar derneği',
    body: 'Taraftarlar daha uygun bilet ve kulüp etkinliği talep ediyor.',
    choices: [
      { label: 'Üye etkinliği düzenle', cash: -0.5, support: 5, rep: 1 },
      { label: 'Mevcut plana devam', cash: 0, support: -3, rep: 0 },
    ],
  },
  {
    title: 'Genç yetenek projesi',
    body: 'Akademi ekibi yeni bir keşif kampı istiyor.',
    choices: [
      { label: 'Kampı finanse et', cash: -0.8, support: 2, rep: 2 },
      { label: 'Gelecek sezona ertele', cash: 0, support: -1, rep: 0 },
    ],
  },
  {
    title: 'Medya gündemi',
    body: 'Basın kulübün yatırımlarına ilişkin açıklama bekliyor.',
    choices: [
      { label: 'Şeffaf basın toplantısı', cash: -0.15, support: 3, rep: 2 },
      { label: 'Yorum yapma', cash: 0, support: -2, rep: -1 },
    ],
  },
  {
    title: 'Ticari ortaklık',
    body: 'Yerel bir şirket kulüple ortak tanıtım yapmak istiyor.',
    choices: [
      { label: 'Ortaklığı kabul et', cash: 0.45, support: 0, rep: 1 },
      { label: 'Bağımsız kal', cash: 0, support: 1, rep: 0 },
    ],
  },
];
function createEvent(s) {
  s.pending = structuredClone(events[rand(s, 0, events.length - 1)]);
  news(s, 'Karar bekleniyor: ' + s.pending.title);
}
export function decide(s, index) {
  const e = s.pending,
    c = e?.choices[index];
  if (!c) throw Error('Geçersiz karar.');
  if (c.cash < 0) spend(s, -c.cash, e.title);
  else if (c.cash > 0) ledger(s, e.title, c.cash);
  s.support = clamp(s.support + c.support, 0, 100);
  s.reputation = clamp(s.reputation + c.rep, 0, 100);
  news(s, e.title + ': ' + c.label);
  s.pending = null;
}

export const positions = {
  football: ['KL', 'SĞB', 'STP', 'STP', 'SLB', 'DOS', 'MO', 'MO', 'SĞK', 'SLK', 'SAN'],
  basketball: ['PG', 'SG', 'SF', 'PF', 'C'],
  esports: ['IGL', 'Entry', 'Support', 'AWP', 'Lurk'],
  moba: ['TOP', 'JUNGLE', 'MID', 'ADC', 'SUP'],
  volleyball: ['P', 'S', 'O', 'O', 'S', 'L'],
  handball: ['KL', 'SK', 'SL', 'MO', 'P', 'SĞ', 'SL'],
};
export function profile(p, id = 'football') {
  if (p.attrs) {
    const a = p.attrs,
      g = (...k) => Math.round((k.reduce((x, y) => x + a[y], 0) / k.length) * 5);
    const pos = bestPosition(p);
    return {
      position: POSITIONS[pos].label,
      potential: p.potential || p.rating,
      attrs:
        pos === 'GK'
          ? [
              ['Refleks', g('reflexes', 'agility')],
              ['Topu tutma', g('handling', 'aerialReach')],
              ['Bire bir', g('oneOnOnes', 'rushingOut')],
              ['Alan hakimiyeti', g('commandOfArea', 'communication')],
              ['Oyun kurma', g('kicking', 'throwing', 'passing')],
              ['Zihinsel', g('concentration', 'decisions', 'positioning')],
            ].map(([name, value]) => ({ name, value }))
          : [
              ['Teknik', g('technique', 'firstTouch', 'dribbling')],
              ['Pas', g('passing', 'vision')],
              ['Şut', g('finishing', 'longShots', 'composure')],
              ['Hız', g('pace', 'acceleration')],
              ['Fizik', g('strength', 'stamina', 'jumping')],
              ['Savunma', g('tackling', 'marking', 'positioning')],
            ].map(([name, value]) => ({ name, value })),
    };
  }
  let hash = 0;
  for (const c of p.id) hash = (Math.imul(hash, 31) + c.charCodeAt(0)) >>> 0;
  const labels =
    id === 'football'
      ? ['Teknik', 'Pas', 'Şut', 'Hız', 'Fizik', 'Savunma']
      : ['Teknik', 'Karar', 'Hız', 'Dayanıklılık', 'Takım oyunu', 'Odak'];
  return {
    position: (positions[id] || ['Sporcu'])[hash % (positions[id] || ['Sporcu']).length],
    potential: clamp(p.rating + Math.max(0, 27 - p.age), p.rating, 99),
    attrs: labels.map((name, i) => ({
      name,
      value: clamp(p.rating + ((hash >>> (i * 4)) % 21) - 10, 25, 99),
    })),
  };
}
export function toggleShortlist(s, id) {
  if (!s.market.some((p) => p.id === id) && !s.shortlist?.some((x) => x === id))
    throw Error('Sporcu bulunamadı.');
  s.shortlist ??= [];
  s.shortlist = s.shortlist.includes(id) ? s.shortlist.filter((x) => x !== id) : [...s.shortlist, id];
}
export function negotiate(s, id, percent) {
  const p = s.market.find((x) => x.id === id),
    sp = sports.find((x) => x.id === p?.sport),
    t = s.teams[p?.sport];
  if (!p || !t || t.roster.length >= sp.max || ![90, 100, 110].includes(percent))
    throw Error('Teklif geçersiz.');
  const fee = r((p.value * percent) / 100);
  if (s.cash < fee) throw Error('Yetersiz bütçe.');
  if (percent === 90 && rnd(s) > 0.35) {
    news(s, p.name + ' için düşük teklif reddedildi.');
    return false;
  }
  spend(s, fee, p.name + ' transferi');
  t.roster.push({ ...p, contract: 3 });
  s.market = s.market.filter((x) => x.id !== id);
  s.shortlist = (s.shortlist || []).filter((x) => x !== id);
  news(s, p.name + ' ile 3 sezonluk sözleşme imzalandı.');
  return true;
}
export function setPlan(s, id, plan) {
  if (!s.teams[id] || !['balanced', 'attack', 'defend'].includes(plan)) throw Error('Geçersiz plan.');
  s.teams[id].plan = plan;
  if (s.teams[id].tactic) s.teams[id].tactic.instructions.mentality = LEGACY_PLAN[plan];
}
export function nextOpponent(s, id = 'football') {
  const t = s.teams[id];
  if (!t) return null;
  const pair = fixtures(s.week).find((p) => p.includes(0));
  return t.table[pair.find((x) => x !== 0)];
}

export const matchRules = {
  football: { limit: 90, step: 5, unit: 'dk', type: 'time' },
  basketball: { limit: 48, step: 3, unit: 'dk', type: 'time' },
  handball: { limit: 60, step: 5, unit: 'dk', type: 'time' },
  volleyball: { limit: 5, target: 3, step: 1, unit: 'set', type: 'series' },
  esports: { limit: 25, target: 13, step: 1, unit: 'raunt', type: 'series' },
  moba: { limit: 3, target: 2, step: 1, unit: 'harita', type: 'series' },
  racing: { limit: 5, target: 3, step: 1, unit: 'etap', type: 'series' },
  boxing: { limit: 5, target: 3, step: 1, unit: 'raunt', type: 'series' },
  tennis: { limit: 3, target: 2, step: 1, unit: 'set', type: 'series' },
  swimming: { limit: 5, target: 3, step: 1, unit: 'yarış', type: 'series' },
  athletics: { limit: 5, target: 3, step: 1, unit: 'yarış', type: 'series' },
  cycling: { limit: 5, target: 3, step: 1, unit: 'etap', type: 'series' },
  tabletennis: { limit: 7, target: 4, step: 1, unit: 'set', type: 'series' },
  battle: { limit: 5, target: 3, step: 1, unit: 'harita', type: 'series' },
  chess: { limit: 5, target: 3, step: 1, unit: 'parti', type: 'series' },
};
export function startLive(s, id = 'football') {
  if (s.ended || s.pending) throw Error('Önce yönetim gündemini tamamla.');
  if (s.live) {
    s.live.sport ??= 'football';
    if (s.live.sport !== id) throw Error('Önce devam eden maçı tamamla.');
    return s.live;
  }
  const t = s.teams[id],
    o = nextOpponent(s, id),
    rules = matchRules[id];
  if (!t || !o || !rules) throw Error('Maç bulunamadı.');
  if (id === 'football' && t.tactic) {
    validateTactic(t.tactic, t.roster);
    const home = fixtures(s.week).find((p) => p.includes(0))[0] === 0;
    s.live = footballMatch(s, t, o, home, false);
    return s.live;
  }
  s.live = {
    sport: id,
    season: s.season,
    week: s.week,
    opponent: o.name,
    seed: Math.floor(rnd(s) * 4294967296),
    minute: 0,
    us: 0,
    them: 0,
    shots: [0, 0],
    xg: [0, 0],
    possession: 50,
    events: [],
    momentum: [],
    plan: t.plan || 'balanced',
    ours:
      strength(t) +
      (s.budgets?.[id] || 0) * 2 +
      (id === 'football'
        ? s.facilities.academy
        : ['esports', 'moba'].includes(id)
          ? s.facilities.esports
          : s.facilities.arena),
    theirs: o.q,
    substitutions: [],
    formation: t.formation || '4-3-3',
    weather: ['clear', 'rain', 'snow', 'night'][(s.week + s.season) % 4],
  };
  return s.live;
}
export function isFinal(m) {
  if (m.engine === 'fm') return m.finished;
  const q = matchRules[m.sport || 'football'];
  return m.minute >= q.limit || (q.type === 'series' && (m.us >= q.target || m.them >= q.target));
}
export function liveStep(s, plan) {
  const m = s.live;
  if (!m || isFinal(m)) throw Error('Aktif maç yok.');
  if (!['balanced', 'attack', 'defend'].includes(plan)) throw Error('Geçersiz taktik.');
  if (m.engine === 'fm') {
    if (plan !== m.plan) matchInstructions(m, 0, { mentality: LEGACY_PLAN[plan] });
    m.plan = plan;
    return playMinutes(m, matchRules.football.step);
  }
  m.sport ??= 'football';
  const q = matchRules[m.sport];
  m.plan = plan;
  m.minute += q.step;
  const edge = (m.ours - m.theirs) / 100,
    attack = plan === 'attack' ? 0.12 : plan === 'defend' ? -0.1 : 0,
    pace = clamp(0.48 + edge + attack, 0.18, 0.8);
  m.possession = Math.round(clamp(50 + edge * 50 + attack * 60 + rand(m, -7, 7), 28, 72));
  m.momentum.push(m.possession - 50);
  const side = rnd(m) < pace ? 0 : 1;
  const name = side === 0 ? s.club : m.opponent;
  let goal = false,
    msg = '';
  m.trajectory = null;
  m.passes ??= [0, 0];
  m.tackles ??= [0, 0];
  if (m.sport === 'football') {
    const phase = phasePlay({ side, shape: m.formation || '4-3-3', plan, random: () => rnd(m) });
    m.trajectory = phase.path;
    m.passes[side] += phase.passes;
    m.tackles[1 - side] += phase.tackles;
  }
  if (q.type === 'series') {
    m.shots[side]++;
    if (side === 0) m.us++;
    else m.them++;
    goal = true;
    msg = name + ' ' + q.unit + ' kazandı.';
  } else if (m.sport === 'basketball' || m.sport === 'handball') {
    const base = m.sport === 'basketball' ? 5 : 2;
    const a = Math.max(0, base + rand(m, -2, 2) + Math.round(edge * 5 + attack * 5)),
      b = Math.max(0, base + rand(m, -2, 2) - Math.round(edge * 5) + Math.round(attack * 3));
    m.us += a;
    m.them += b;
    m.shots[0] += a + 2;
    m.shots[1] += b + 2;
    if (m.sport === 'basketball' && m.minute === q.limit && m.us === m.them) {
      if (rnd(m) < pace) m.us += 2;
      else m.them += 2;
    }
    msg = 'Bu bölüm: ' + a + ' – ' + b;
  } else {
    const chance = clamp(
      (side === 0 ? 0.12 + edge * 0.23 + attack * 0.45 : 0.12 - edge * 0.23 + attack * 0.28) + rnd(m) * 0.18,
      0.04,
      0.6,
    );
    if (rnd(m) < 0.68) {
      m.shots[side]++;
      m.xg[side] = r(m.xg[side] + chance);
      const shot = tacticalShot(side, chance, () => rnd(m));
      m.trajectory = shot.path;
      m.shotOutcome = shot.outcome;
      goal = shot.goal;
      if (goal) {
        if (side === 0) m.us++;
        else m.them++;
      }
      msg =
        (goal ? 'GOL! ' : '') +
        name +
        (goal
          ? ' ağları buldu.'
          : m.shotOutcome === 'save'
            ? ' şutunda kaleci kurtardı.'
            : m.shotOutcome === 'woodwork'
              ? ' şutunda direk!'
              : ' şutu auta gitti.');
    } else msg = name + ' topa sahip.';
  }
  m.events.unshift({ minute: m.minute, side, goal, text: msg });
  m.play = { side, goal, shot: goal || msg.includes('şut'), serial: m.minute, path: m.trajectory };
  return m;
}
export function finishLive(s) {
  const m = s.live,
    id = m?.sport || 'football';
  if (
    !m ||
    !isFinal(m) ||
    m.week !== s.week ||
    m.season !== s.season ||
    m.opponent !== nextOpponent(s, id)?.name
  )
    throw Error('Maç henüz tamamlanmadı.');
  s.liveResult = { sport: id, us: m.us, them: m.them, match: m.engine === 'fm' ? m : null };
  try {
    advance(s);
    if (m.engine !== 'fm') s.teams[id].last.detail = { ...m };
    s.live = null;
  } finally {
    delete s.liveResult;
  }
}
export function training(s, id, mode) {
  const t = s.teams[id];
  if (!t || !['rest', 'balanced', 'intense'].includes(mode)) throw Error('Geçersiz antrenman.');
  t.training = mode;
}
function recover(s, sp, t) {
  const mode = t.training || 'balanced';
  for (const p of t.roster) {
    p.fitness ??= 90;
    p.injury ??= 0;
    if (p.injury) {
      p.injury--;
      p.fitness = clamp(p.fitness + 8, 40, 100);
      continue;
    }
    if (p.attrs)
      p.fitness = clamp(
        Math.round(
          p.fitness +
            22 +
            p.attrs.naturalFitness * 0.4 +
            s.facilities.medical * 1.5 +
            (s.backroom ? STAFF.staffLevel(s.backroom.coachFit) * 0.3 : 0) +
            (mode === 'rest' ? 6 : mode === 'intense' ? -4 : 0),
        ),
        40,
        mode === 'intense' ? 96 : 100,
      );
    else
      p.fitness = clamp(
        p.fitness +
          (mode === 'rest' ? 7 : mode === 'intense' ? -5 : 1) +
          Math.floor(s.facilities.medical / 2),
        40,
        100,
      );
    if (!p.attrs && mode === 'intense' && p.age <= 25 && rnd(s) < 0.09)
      p.rating = clamp(p.rating + 1, 35, 95);
    if (
      rnd(s) <
      (mode === 'intense' ? 0.018 : 0.006) *
        (1 - s.facilities.medical * 0.1) *
        (s.backroom ? 1.25 - STAFF.staffLevel(s.backroom.physio) / 20 : 1)
    ) {
      p.injury = rand(s, 1, 3);
      news(s, sp.name + ': ' + p.name + ' sakatlandı (' + p.injury + ' hafta).');
    }
  }
  if (t.tactic) {
    for (const c of trainWeek(
      t,
      { academy: s.facilities.academy, staff: s.backroom ? STAFF.staffEffects(s) : null },
      () => rnd(s),
    ))
      if (c.to > c.from)
        t.progress = [{ ...c, season: s.season, week: s.week }, ...(t.progress || [])].slice(0, 12);
    for (const p of t.roster) if (p.attrs) p.value = marketValue(p);
  }
}
export function substitute(s, outId, inId) {
  const m = s.live,
    t = s.teams[m?.sport || 'football'];
  if (!m || isFinal(m) || !t) throw Error('Aktif maç yok.');
  if (m.engine === 'fm') {
    makeSub(m, 0, outId, inId);
    (m.substitutions ??= []).push({ out: outId, in: inId });
    return;
  }
  m.substitutions ??= [];
  const out = t.roster.find((p) => p.id === outId),
    inc = t.roster.find((p) => p.id === inId);
  if (
    !out ||
    !inc ||
    outId === inId ||
    inc.injury ||
    m.substitutions.length >= 5 ||
    m.substitutions.some((x) => [x.out, x.in].includes(outId) || [x.out, x.in].includes(inId))
  )
    throw Error('Değişiklik yapılamıyor.');
  const min = sports.find((x) => x.id === (m.sport || 'football')).min,
    ordered = [...t.roster].sort((a, b) => b.rating - a.rating);
  if (!ordered.slice(0, min).some((p) => p.id === outId) || !ordered.slice(min).some((p) => p.id === inId))
    throw Error('İlk kadrodan yedeğe değişiklik seç.');
  m.substitutions.push({ out: outId, in: inId });
  m.ours += (inc.rating - out.rating) / min + (inc.fitness ?? 90) / 100;
  m.events.unshift({
    minute: m.minute,
    side: 0,
    goal: false,
    text: inc.name + ' oyuna girdi, ' + out.name + ' çıktı.',
  });
}
export function goals(s) {
  return [
    {
      id: 'sponsor',
      name: 'İlk sponsor anlaşması',
      done: !!s.sponsor || s.ledger.some((l) => l.label.startsWith('Sponsor:')),
      reward: 1,
    },
    { id: 'branches', name: 'Üç aktif spor branşı', done: Object.keys(s.teams).length >= 3, reward: 2 },
    { id: 'fans', name: 'Taraftar desteği %75', done: s.support >= 75, reward: 1 },
    {
      id: 'campus',
      name: 'Bir tesisi seviye 2 yap',
      done: Object.values(s.facilities).some((v) => v >= 2),
      reward: 2,
    },
    { id: 'champion', name: 'İlk şampiyonluğu kazan', done: s.trophies.length > 0, reward: 4 },
  ];
}
export function claim(s, id) {
  const g = goals(s).find((x) => x.id === id);
  s.claimed ??= {};
  if (!g?.done || s.claimed[id] || s.ended) throw Error('Ödül alınamıyor.');
  s.claimed[id] = true;
  ledger(s, 'Başkanlık hedefi ödülü: ' + g.name, g.reward);
  s.reputation = clamp(s.reputation + 1, 0, 100);
}

function rivalTurn(s) {
  for (const sp of sports) {
    const t = s.teams[sp.id];
    if (!t) continue;
    for (const rival of t.table.filter((x) => x.id !== 'us')) {
      rival.budget ??= rand(s, 8, 28);
      rival.investment ??= 0;
      rival.budget = r(rival.budget + 0.3 + rival.w * 0.05);
      if (sp.id === 'football' && s.world) continue; // real squads: strength comes from players
      if (rival.budget >= 3 && rnd(s) < 0.27) {
        rival.budget = r(rival.budget - 3);
        rival.investment++;
        rival.q = clamp(rival.q + rand(s, 1, 3), 42, 95);
        if (sp.id === 'football')
          news(s, rival.name + ' kadrosuna yatırım yaptı. Rakip gücü ' + Math.round(rival.q) + '.');
      }
    }
  }
}
export function transferTalk(s, id, feePercent, wagePercent, years) {
  const p = s.market.find((x) => x.id === id),
    sp = sports.find((x) => x.id === p?.sport),
    t = s.teams[p?.sport];
  if (!p || !t || t.roster.length >= sp.max || s.ended) throw Error('Transfer yapılamıyor.');
  if (
    ![85, 95, 100, 110, 120].includes(feePercent) ||
    ![90, 100, 110, 125].includes(wagePercent) ||
    ![1, 2, 3, 4].includes(years)
  )
    throw Error('Geçersiz teklif.');
  s.talks ??= {};
  const fee = r((p.value * feePercent) / 100),
    wage = r((p.wage * wagePercent) / 100),
    minFee = p.rating >= 80 ? 110 : 95,
    minWage = years === 1 ? 110 : 100;
  if (s.cash < fee) throw Error('Transfer bütçesi yetersiz.');
  if (feePercent < minFee || wagePercent < minWage) {
    const reply = { status: 'counter', feePercent: minFee, wagePercent: minWage, years: 3 };
    s.talks[id] = reply;
    return reply;
  }
  spend(s, fee, p.name + ' transferi');
  t.roster.push({ ...p, wage, contract: years, fitness: 95, injury: 0 });
  s.market = s.market.filter((x) => x.id !== id);
  s.shortlist = (s.shortlist || []).filter((x) => x !== id);
  delete s.talks[id];
  news(s, p.name + ' ' + years + ' sezonluk sözleşmeyle transfer edildi.');
  return { status: 'accepted' };
}
export function academyGraduate(s, id) {
  const sp = sports.find((x) => x.id === id),
    t = s.teams[id];
  if (!t || s.facilities.academy < 2 || t.roster.length >= sp.max || s.ended)
    throw Error('Akademi veya kadro şartı sağlanmıyor.');
  s.academyUsed ??= {};
  if (s.academyUsed[id] === s.season) throw Error('Bu branşta sezonluk hak kullanıldı.');
  spend(s, 0.3, 'Akademi yetiştirme gideri');
  const p = person(s, 'y-' + s.season + '-' + id, 45 + s.facilities.academy * 5);
  p.age = 17;
  if (id === 'football') {
    p.name = fakeName(p.id + ':' + s.seed);
    ensureFootballer(p);
    p.potential = clamp(p.rating + 14 + s.facilities.academy * 4 + rand(s, 0, 10), p.rating, 95);
    p.value = marketValue(p);
  }
  p.fitness = 95;
  p.injury = 0;
  t.roster.push(p);
  s.academyUsed[id] = s.season;
  news(s, p.name + ' akademiden A takıma yükseldi.');
  return p;
}

export function setFormation(s, shape) {
  if (!Object.hasOwn(FORMATIONS, shape)) throw Error('Geçersiz diziliş.');
  const t = s.teams.football;
  if (!t) throw Error('Futbol branşı yok.');
  const live =
    s.live && (s.live.sport || 'football') === 'football' && s.live.engine === 'fm' && !s.live.finished;
  if (live) changeFormation(s.live, 0, shape);
  else if (t.tactic && t.tactic.formation !== shape) {
    t.tactic.slots = autoPick(t.roster, shape, t.tactic.slots);
    t.tactic.formation = shape;
    t.tactic.familiarity = Math.max(30, (t.tactic.familiarity ?? 70) - 20);
  }
  t.formation = shape;
}

export const businesses = [
  { id: 'realestate', name: 'Gayrimenkul portföyü', cost: 12, weekly: 0.32, asset: 'hotel' },
  { id: 'mall', name: 'Spor AVM', cost: 18, weekly: 0.48, asset: 'shop' },
  { id: 'resort', name: 'Spor turizmi oteli', cost: 15, weekly: 0.4, asset: 'hotel' },
  { id: 'retail', name: 'Forma ve mağaza zinciri', cost: 7, weekly: 0.22, asset: 'shop' },
  { id: 'television', name: 'Kulüp televizyonu', cost: 9, weekly: 0.27, asset: 'media' },
  { id: 'solar', name: 'Güneş enerji tesisi', cost: 8, weekly: 0.24, asset: 'solar' },
];
export const personalAssets = [
  { id: 'home', name: 'Ev', cost: 1.2 },
  { id: 'car', name: 'Otomobil', cost: 0.15 },
  { id: 'company', name: 'Kişisel şirket', cost: 2 },
  { id: 'shares', name: 'Spor şirketi hissesi', cost: 1 },
];
export function initEmpire(s) {
  s.empire ??= {};
  const e = s.empire;
  e.division ??= 2;
  e.international ??= false;
  e.playoff ??= false;
  e.region ??= 'Türkiye';
  e.cups ??= [];
  e.businesses ??= {};
  e.personal ??= { cash: 4, age: 40, assets: {}, connections: 20, termIncome: 0 };
  e.personal.assets ??= {};
  e.federation ??= false;
  e.cupPlayed ??= {};
  return e;
}
export function businessInvest(s, id) {
  const e = initEmpire(s),
    b = businesses.find((x) => x.id === id),
    l = e.businesses[id] || 0;
  if (!b || l >= 5) throw Error('Yatırım sınırı.');
  spend(s, r(b.cost * (1 + l * 0.5)), b.name + ' yatırımı');
  e.businesses[id] = l + 1;
  news(s, b.name + ' seviye ' + (l + 1) + ' açıldı.');
}
export function personalBuy(s, id) {
  const p = initEmpire(s).personal,
    a = personalAssets.find((x) => x.id === id);
  if (!a || p.assets[id] || p.cash < a.cost) throw Error('Kişisel bütçe veya varlık sınırı.');
  p.cash = r(p.cash - a.cost);
  p.assets[id] = true;
}
export function network(s) {
  const p = initEmpire(s).personal;
  if (p.cash < 0.1 || p.connections >= 100) throw Error('Kişisel bütçe veya ilişki sınırı.');
  p.cash = r(p.cash - 0.1);
  p.connections = Math.min(100, p.connections + 5);
}
export function federationRun(s) {
  const e = initEmpire(s);
  if (e.federation || e.personal.connections < 75 || s.reputation < 70 || e.personal.cash < 0.5)
    throw Error('Adaylık için itibar 70, bağlantı 75 ve kişisel 0,5 Mn € gerekir.');
  e.personal.cash = r(e.personal.cash - 0.5);
  e.federation = rnd(s) < 0.65;
  news(s, e.federation ? 'Federasyon yönetimine seçildin.' : 'Federasyon adaylığı seçimi kaybetti.');
  return e.federation;
}
function empireWeek(s) {
  const e = initEmpire(s),
    p = e.personal;
  for (const b of businesses) {
    const l = e.businesses[b.id] || 0;
    if (l) ledger(s, b.name + ' net işletme geliri', r(b.weekly * l));
  }
  const pay = 0.025 + (p.assets.company ? 0.04 : 0) + (p.assets.shares ? 0.018 : 0);
  p.cash = r(p.cash + pay);
  p.termIncome = r(p.termIncome + pay);
}
export function cupAvailable(s, id) {
  const e = initEmpire(s);
  const sp = id === 'playoff' ? 'basketball' : id === 'esportsCup' ? 'esports' : 'football';
  return (
    !!s.teams[sp] &&
    (id === 'national' ||
      (id === 'international' && e.international) ||
      (id === 'playoff' && e.playoff) ||
      id === 'esportsCup') &&
    s.week >= 5 &&
    s.week <= SEASON_WEEKS - 1 &&
    !e.cupPlayed[s.season + ':' + id]
  );
}
function cupOpponent(s, id, round) {
  if (id === 'international') {
    const clubs = TR.CLUBS;
    const name = clubs[Math.floor(rnd(s) * clubs.length)];
    return { id: 'intl-' + name, name, q: 66 + round * 4 + rand(s, 0, 6) };
  }
  const pool = Object.values(s.world.clubs)
    .map((c) => ({ id: c.id, name: c.name, q: W.clubQuality(c) }))
    .sort((a, b) => b.q - a.q);
  const span = round === 0 ? pool.length : round === 1 ? 16 : 8;
  return pool[Math.floor(rnd(s) * Math.min(span, pool.length))];
}
/** Penalty shootout from the players still on the pitch: 5 each, then sudden death. */
function shootout(s, m) {
  const takers = m.teams.map((tm) =>
    tm.players
      .filter((p) => p.status === 'pitch')
      .sort((a, b) => b.attrs.penalty + b.attrs.composure - (a.attrs.penalty + a.attrs.composure)),
  );
  const keeper = (i) => takers[i].find((p) => p.pos === 'GK') || takers[i].at(-1);
  const kick = (i, k) => {
    const p = takers[i][k % takers[i].length],
      gk = keeper(1 - i);
    const chance =
      0.62 + ((p.attrs.penalty + p.attrs.composure) / 40) * 0.25 - ((gk.attrs.reflexes || 8) - 10) * 0.01;
    return rnd(s) < chance ? 1 : 0;
  };
  const score = [0, 0];
  for (let k = 0; k < 5; k++) {
    score[0] += kick(0, k);
    score[1] += kick(1, k);
  }
  for (let k = 5; score[0] === score[1] && k < 30; k++) {
    score[0] += kick(0, k);
    score[1] += kick(1, k);
  }
  if (score[0] === score[1]) score[rnd(s) < 0.5 ? 0 : 1]++;
  return score;
}
/** Keeps saves small: old match reports, finished negotiations and stale scouting data are trimmed. */
export function prune(s) {
  for (const t of Object.values(s.teams)) {
    if (t.results)
      t.results = t.results
        .slice(0, 8)
        .map((r, i) => (i < 3 || !r.report ? r : (({ report, ...rest }) => rest)(r)));
  }
  const e = s.empire;
  if (e?.cups) {
    e.cups = e.cups.slice(0, 20);
    e.cups.forEach((c, i) => i > 0 && c.stages.forEach((x) => delete x.report));
  }
  const tw = s.tw;
  if (tw) {
    const open = tw.deals.filter((d) => !['done', 'collapsed'].includes(d.stage));
    tw.deals = [...open, ...tw.deals.filter((d) => ['done', 'collapsed'].includes(d.stage)).slice(0, 12)];
    for (const d of tw.deals) d.history = d.history.slice(0, 8);
    tw.incoming = tw.incoming
      .filter((o) => ['pending', 'countered'].includes(o.status))
      .concat(tw.incoming.filter((o) => !['pending', 'countered'].includes(o.status)).slice(0, 8));
    const ids = new Set(s.market.map((p) => p.id));
    for (const k of Object.keys(tw.know)) if (!ids.has(k)) delete tw.know[k];
  }
  for (const p of s.teams.football?.roster || []) {
    if (p.loanHistory) p.loanHistory = p.loanHistory.slice(0, 5);
    if (p.history) p.history = p.history.slice(0, 10);
  }
  s.history = (s.history || []).slice(-30);
}
export function playCup(s, id) {
  const e = initEmpire(s);
  if (s.ended || s.live || !cupAvailable(s, id)) throw Error('Turnuva şu anda açık değil.');
  const sp = id === 'playoff' ? 'basketball' : id === 'esportsCup' ? 'esports' : 'football',
    t = s.teams[sp],
    names = {
      national: 'Ulusal kupa',
      international: 'Uluslararası kupa',
      playoff: 'Basketbol play-off',
      esportsCup: 'E-spor turnuvası',
    },
    stages = [];
  const football = sp === 'football' && t.tactic && s.world;
  for (let i = 0; i < 3; i++) {
    const round = ['Çeyrek final', 'Yarı final', 'Final'][i];
    if (football) {
      // Real cup ties on the FM engine, with penalties when level.
      const opp = cupOpponent(s, id, i);
      const m = quickMatch(s, t, opp, i !== 1);
      for (const msg of applyMatch(
        t,
        m,
        s.season,
        () => rnd(s),
        s.backroom ? STAFF.staffLevel(s.backroom.physio) : 10,
      ))
        news(s, msg);
      let pens = null,
        won = m.score[0] > m.score[1];
      if (m.score[0] === m.score[1]) {
        pens = shootout(s, m);
        won = pens[0] > pens[1];
      }
      const report = summary(m);
      report.home = i !== 1;
      stages.push({ round, opponent: opp.name, won, us: m.score[0], them: m.score[1], pens, report });
      news(
        s,
        names[id] +
          ' ' +
          round.toLocaleLowerCase('tr') +
          ': ' +
          s.club +
          ' ' +
          m.score[0] +
          '–' +
          m.score[1] +
          ' ' +
          opp.name +
          (pens ? ' (penaltılar ' + pens[0] + '–' + pens[1] + ')' : ''),
      );
      if (!won) break;
      continue;
    }
    const opp = t.table.slice(1).sort((a, b) => b.q - a.q)[i],
      won = rnd(s) < clamp(0.5 + (strength(t) - opp.q) / 100, 0.12, 0.88);
    stages.push({ round, opponent: opp.name, won });
    if (!won) break;
  }
  const won = stages.length === 3 && stages.every((x) => x.won);
  e.cupPlayed[s.season + ':' + id] = true;
  e.cups.length > 1 && e.cups.slice(1).forEach((c) => c.stages.forEach((x) => delete x.report));
  e.cups.unshift({ season: s.season, name: names[id], stages, won });
  if (won) {
    ledger(s, names[id] + ' ödülü', id === 'international' ? 8 : 3);
    s.trophies.push({ season: s.season, sport: names[id] });
    s.reputation = clamp(s.reputation + 3, 0, 100);
  }
  news(s, names[id] + ': ' + (won ? 'Şampiyon!' : 'Elendi'));
  return won;
}
export function setRegion(s, region) {
  const e = initEmpire(s);
  if (s.season !== 1 || s.week !== 1 || !['Türkiye', 'Avrupa', 'Amerika', 'Asya'].includes(region))
    throw Error('Bölge yalnız kariyer başında seçilir.');
  e.region = region;
}
export function preseasonCamp(s, id) {
  const t = s.teams[id];
  if (!t || s.week !== 1) throw Error('Kamp yalnız sezon başında.');
  t.campSeason ??= 0;
  if (t.campSeason === s.season) throw Error('Bu sezon kamp yapıldı.');
  spend(s, 0.5, 'Sezon öncesi kamp');
  t.campSeason = s.season;
  t.morale = clamp((t.morale ?? 65) + 8, 25, 100);
  for (const p of t.roster) p.fitness = 100;
}

// ---- FM-style football management -----------------------------------------------------------------
function opponentSquad(s, o) {
  const club = s.world?.clubs[o.id];
  if (club) return W.clubSquad(club);
  const sq = aiSquad(o.name, Math.round(o.q), s.club + ':' + o.id + ':' + s.season);
  sq.ai = true;
  return sq;
}
function footballMatch(s, t, o, home, assistant) {
  const ours = {
    name: s.club,
    roster: t.roster,
    tactic: t.tactic,
    morale: t.morale ?? 65,
    ai: assistant,
    assistant,
    prep: t.prep,
  };
  const m = createMatch({
    teams: [ours, opponentSquad(s, o)],
    home: home ? 0 : 1,
    seed: Math.floor(rnd(s) * 4294967296),
    weather: ['clear', 'rain', 'snow', 'night'][(s.week + s.season) % 4],
  });
  if (s.press?.key === s.season + ':' + s.week) {
    m.teams[1].prepEdge = (m.teams[1].prepEdge || 0) + (s.press.oppEdge || 0);
    m.teams[0].prepEdge = (m.teams[0].prepEdge || 0) + (s.press.edge || 0);
  }
  if (assistant && s.backroom)
    m.teams[0].prepEdge = (m.teams[0].prepEdge || 0) + (STAFF.staffLevel(s.backroom.assistant) - 10) * 0.012;
  if (assistant && t.preTalk) {
    const [fav, under] = talkOdds(s, m);
    preMatchTalk(
      m,
      0,
      MEDIA.PRE_TALKS[t.preTalk],
      MEDIA.preTalkFit(t.preTalk, fav, under, () => rnd(s)),
      true,
    );
  }
  Object.assign(m, {
    sport: 'football',
    season: s.season,
    week: s.week,
    opponent: o.name,
    plan: t.plan || 'balanced',
    substitutions: [],
    camera: 0,
  });
  return m;
}
function quickMatch(s, t, o, home) {
  validateTactic(t.tactic, t.roster);
  return playToEnd(footballMatch(s, t, o, home, true));
}
const footballTeam = (s) => {
  const t = s.teams.football;
  if (!t?.tactic) throw Error('Futbol takımı yok.');
  return t;
};
export function setInstruction(s, key, value) {
  const t = footballTeam(s);
  if (!INSTRUCTIONS[key]?.options.some(([v]) => v === value)) throw Error('Geçersiz talimat.');
  t.tactic.instructions[key] = value;
  if (key === 'mentality')
    t.plan =
      { veryDefensive: 'defend', defensive: 'defend', attacking: 'attack', veryAttacking: 'attack' }[value] ||
      'balanced';
  if (s.live?.engine === 'fm' && !s.live.finished) matchInstructions(s.live, 0, { [key]: value });
}
export function setSlotPlayer(s, index, playerId) {
  const t = footballTeam(s),
    slot = t.tactic.slots[index],
    p = t.roster.find((x) => x.id === playerId);
  if (!slot || !p) throw Error('Geçersiz seçim.');
  if (p.injury || p.suspended) throw Error(p.name + ' bu hafta oynayamaz.');
  const other = t.tactic.slots.find((x) => x.player === playerId);
  if (other) other.player = slot.player;
  slot.player = playerId;
}
export function setSlotRole(s, index, roleId, duty) {
  const t = footballTeam(s),
    slot = t.tactic.slots[index];
  const r = (ROLES[slot?.pos] || []).find((x) => x.id === roleId);
  if (!slot || !r) throw Error('Geçersiz rol.');
  slot.role = roleId;
  slot.duty = r.duties.includes(duty) ? duty : r.duties[0];
}
function mediaCtx(s) {
  return {
    nextOpponent: () => nextOpponent(s, 'football'),
    strength: () => strength(s.teams.football),
    rnd: () => rnd(s),
    windowOpen: () => TR.windowState(s).open,
  };
}
export const pressConference = (s) => MEDIA.pressConference(s, mediaCtx(s));
export const pressAnswer = (s, qid, answer) => MEDIA.answerPress(s, qid, answer, mediaCtx(s));
export const pressSkip = (s) => MEDIA.skipPress(s, mediaCtx(s));
export const talkToPlayer = (s, id, kind) => MEDIA.playerTalk(s, id, kind, mediaCtx(s));
export function setPreTalk(s, kind) {
  if (kind && !MEDIA.PRE_TALKS[kind]) throw Error('Geçersiz konuşma.');
  footballTeam(s).preTalk = kind || null;
}
function talkOdds(s, m) {
  const ours = strength(s.teams.football),
    theirs = m.teams[1].players.filter((p) => p.status === 'pitch').reduce((a, p) => a + p.ca, 0) / 11;
  return [ours >= theirs + 3, theirs >= ours + 3];
}
export function livePreTalk(s, kind) {
  const m = s.live;
  if (m?.engine !== 'fm') throw Error('Aktif futbol maçı yok.');
  if (!kind) {
    m.teams[0].preTalkDone = true;
    return;
  }
  const [fav, under] = talkOdds(s, m);
  preMatchTalk(
    m,
    0,
    MEDIA.PRE_TALKS[kind],
    MEDIA.preTalkFit(kind, fav, under, () => rnd(s)),
  );
}
export function setTrainingFocus(s, focus) {
  const t = footballTeam(s);
  if (!TRAINING_FOCUS[focus]) throw Error('Geçersiz antrenman odağı.');
  t.focus = focus;
}
export function setPlayerTraining(s, id, { focus, pos } = {}) {
  const p = footballTeam(s).roster.find((x) => x.id === id);
  if (!p) throw Error('Oyuncu bulunamadı.');
  if (focus !== undefined) {
    if (focus && !FM_KEYS.includes(focus)) throw Error('Geçersiz özellik.');
    p.trainFocus = focus || null;
  }
  if (pos !== undefined) {
    if (pos && !POSITIONS[pos]) throw Error('Geçersiz mevki.');
    p.trainPos = pos || null;
  }
}
export const TAKER_ROLES = {
  captain: 'Kaptan',
  penalty: 'Penaltı',
  corner: 'Korner',
  freeKick: 'Serbest vuruş',
};
export function setTaker(s, role, id) {
  const t = footballTeam(s);
  if (!TAKER_ROLES[role]) throw Error('Geçersiz görev.');
  if (id && !t.roster.some((x) => x.id === id)) throw Error('Oyuncu bulunamadı.');
  t.tactic.takers = { ...(t.tactic.takers || {}), [role]: id || null };
}
export function autoSelect(s) {
  const t = footballTeam(s);
  t.tactic.slots = autoPick(t.roster, t.tactic.formation, t.tactic.slots);
}
export function opponentPreview(s) {
  const t = s.teams.football,
    o = nextOpponent(s, 'football');
  if (!t || !o) return null;
  const sq = opponentSquad(s, o);
  const byId = new Map(sq.roster.map((p) => [p.id, p]));
  const xi = sq.tactic.slots.map((x) => byId.get(x.player));
  const rank = standings(t).findIndex((x) => x.id === o.id) + 1;
  return {
    name: o.name,
    rank,
    form: o.p ? o.w + 'G ' + o.d + 'B ' + o.l + 'M' : 'Sezonun ilk maçı',
    formation: sq.tactic.formation,
    passing: sq.tactic.instructions.passing,
    press: sq.tactic.instructions.press,
    strength: Math.round(xi.reduce((a, p) => a + p.rating, 0) / xi.length),
    ours: xiStrength(t),
    home: fixtures(s.week).find((p) => p.includes(0))[0] === 0,
    key: [...xi]
      .sort((a, b) => b.rating - a.rating)
      .slice(0, 3)
      .map((p) => ({ name: p.name, pos: POSITIONS[bestPosition(p)].label, rating: p.rating })),
  };
}
export function liveTalk(s, kind) {
  if (s.live?.engine !== 'fm') throw Error('Aktif futbol maçı yok.');
  teamTalk(s.live, 0, kind);
}
export function livePlay(s, minutes) {
  const m = s.live;
  if (!m || m.engine !== 'fm' || m.finished) throw Error('Aktif maç yok.');
  return minutes === 'end' ? playToEnd(m) : playMinutes(m, minutes);
}
export function slotAbility(s, playerId, pos) {
  const p = s.teams.football?.roster.find((x) => x.id === playerId);
  return p ? abilityAt(p, pos) : 0;
}

// ---- transfer system wrappers (side effects routed through the career's news/ledger/random) ------
export const transferBid = (s, id, bid) => TR.makeBid(s, id, bid);
export const transferAcceptCounter = (s, dealId) => TR.acceptCounter(s, dealId);
export const transferTerms = (s, dealId, terms) => TR.offerTerms(s, dealId, terms);
export const transferWithdraw = (s, dealId) => TR.withdraw(s, dealId);
export const scoutPlayer = (s, id) => TR.assignScout(s, id);
export const scoutCancel = (s, id) => TR.cancelScout(s, id);
export const incomingOffer = (s, id, action, pct) => {
  const r = TR.respondIncoming(s, id, action, pct);
  if (r.status === 'sold' && s.teams.football?.tactic)
    validateTactic(s.teams.football.tactic, s.teams.football.roster);
  return r;
};
export const transferList = (s, id) => TR.toggleTransferList(s, id);
export const renewContract = (s, id, terms) => TR.renewContract(s, id, terms);
export const budgetShift = (s, dir) => TR.shiftBudget(s, dir);
export const budgetRequest = (s) => TR.boardRequest(s, () => rnd(s));
export const loanBid = (s, id, loan) => TR.makeLoanBid(s, id, loan);
export const loanPlayer = (s, dealId, role) => TR.loanPlayerTerms(s, dealId, role);
export const loanOption = (s, id) => TR.exerciseOption(s, id, ctxOf(s));
export const loanRecall = (s, id) => TR.recallLoan(s, id, ctxOf(s));
export const loanList = (s, id) => TR.toggleLoanList(s, id);
export function medicalDecision(s, dealId, proceed) {
  const d = s.tw?.deals.find((x) => x.id === dealId);
  if (!d || d.stage !== 'medicalIssue') throw Error('Bekleyen sağlık kararı yok.');
  if (!proceed) return TR.withdraw(s, dealId);
  d.medicalRisk = true;
  d.stage = 'medical';
  d.history.unshift({
    season: s.season,
    week: s.week,
    text: 'Risk kabul edildi; transfer hafta sonunda tamamlanacak.',
  });
}

/** FM-style yearly youth intake: academy level decides how many and how talented. */
function youthIntake(s) {
  const t = s.teams.football,
    lvl = s.facilities.academy || 0,
    n = Math.min(25 - t.roster.length, 2 + (lvl >= 3 ? 1 : 0));
  const names = [];
  for (let i = 0; i < n; i++) {
    const p = person(s, 'yi-' + s.season + '-' + i, 40 + lvl * 4);
    p.name = fakeName(p.id + ':' + s.seed);
    p.age = 16 + rand(s, 0, 1);
    p.contract = 3;
    p.wage = r(p.wage * 0.4);
    ensureFootballer(p);
    p.potential = clamp(p.rating + 10 + lvl * 4 + rand(s, 0, 14), p.rating, 95);
    p.value = marketValue(p);
    p.fitness = 95;
    p.injury = 0;
    TR.initTransfers(s);
    t.roster.push(p);
    names.push(p.name);
  }
  if (names.length) news(s, 'Altyapıdan yeni sezonun genç oyuncuları: ' + names.join(', ') + '.');
}

export const hireStaff = (s, id) => STAFF.hireStaff(s, id, (l, v) => ledger(s, l, v));
