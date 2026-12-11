// Weekly FM-style player development: growth toward potential, age decline, value and season stats.
import {
  clamp,
  POSITION_WEIGHTS,
  OUTFIELD_KEYS,
  GK_KEYS,
  currentAbility,
  bestPosition,
  ATTRIBUTES,
  familiarity,
} from './model.js';

const PHYSICAL = ATTRIBUTES.physical.map(([k]) => k);

export function marketValue(p) {
  const ageF = p.age <= 21 ? 1.35 : p.age <= 25 ? 1.2 : p.age <= 29 ? 1 : p.age <= 32 ? 0.65 : 0.35;
  const potF = 1 + Math.max(0, (p.potential || p.rating) - p.rating) / 40;
  return Math.round(Math.pow(p.rating / 45, 3) * 0.9 * ageF * potF * 1000) / 1000;
}

/** Applies one week of training to a football squad. rnd() is the career's seeded random. */
export const TRAINING_FOCUS = {
  general: { label: 'Genel', text: 'Dengeli gelişim.' },
  attacking: {
    label: 'Hücum',
    text: 'Bitiricilik, pas, top sürme ve yaratıcılık gelişir.',
    keys: [
      'finishing',
      'passing',
      'dribbling',
      'offTheBall',
      'vision',
      'technique',
      'crossing',
      'firstTouch',
      'composure',
      'longShots',
    ],
  },
  defending: {
    label: 'Savunma',
    text: 'Top kapma, markaj, pozisyon ve hava topları gelişir.',
    keys: [
      'tackling',
      'marking',
      'positioning',
      'heading',
      'anticipation',
      'concentration',
      'bravery',
      'jumping',
    ],
  },
  physical: {
    label: 'Fiziksel',
    text: 'Hız, dayanıklılık ve güç gelişir; oyuncular biraz daha yorulur.',
    keys: ['pace', 'acceleration', 'stamina', 'strength', 'agility', 'naturalFitness', 'balance', 'jumping'],
  },
  tactical: { label: 'Taktik', text: 'Taktik uyumu iki kat hızlı artar; bireysel gelişim yavaşlar.' },
  setpieces: {
    label: 'Duran top',
    text: 'Korner ve serbest vuruş etkinliği bir sonraki maçta artar.',
    keys: ['corners', 'freeKick', 'penalty', 'heading', 'jumping'],
  },
  matchprep: {
    label: 'Maç hazırlığı',
    text: 'Rakibe özel hazırlık: bir sonraki maçta takım avantajı ve moral; gelişim yarıya iner.',
  },
};
export function trainWeek(team, ctx, rnd) {
  const focus = team.focus || 'general',
    F = TRAINING_FOCUS[focus] || TRAINING_FOCUS.general;
  const focusKeys = new Set(F.keys || []);
  const mode = team.training || 'balanced',
    load = mode === 'rest' ? 0.45 : mode === 'intense' ? 1.45 : 1,
    coach = 0.7 + (team.coach || 60) / 160,
    st = ctx.staff,
    facility = 0.85 + (ctx.academy || 0) * 0.07;
  const changes = [];
  for (const p of team.roster) {
    if (!p.attrs || p.injury) continue;
    const pos = bestPosition(p),
      weights = POSITION_WEIGHTS[pos] || POSITION_WEIGHTS.MC,
      keys = pos === 'GK' ? GK_KEYS : OUTFIELD_KEYS;
    const ageF = p.age <= 20 ? 1 : p.age <= 23 ? 0.8 : p.age <= 26 ? 0.45 : p.age <= 29 ? 0.18 : 0;
    const gap = (p.potential || p.rating) - p.rating;
    const played = (p.stats?.apps || 0) > 0 ? 1.15 : 0.9;
    const focusF = focus === 'tactical' ? 0.7 : focus === 'matchprep' ? 0.5 : 1;
    // Staff quality: the relevant coach for this player and this week's focus.
    const lvl = !st
      ? null
      : pos === 'GK'
        ? st.gk
        : focus === 'attacking'
          ? st.att
          : focus === 'defending'
            ? st.def
            : focus === 'physical'
              ? st.fit
              : (st.att + st.def + st.fit) / 3;
    const coachF = lvl === null ? coach : 0.7 + (lvl / 20) * 0.6;
    const chance = 0.16 * ageF * clamp(gap / 8, 0, 1.2) * load * coachF * facility * played * focusF;
    const before = p.rating;
    if (rnd() < chance) {
      const pool = keys.filter((k) => p.attrs[k] < 20);
      let total = 0;
      const w = pool.map((k) => (total += ((weights[k] || 0.4) + 0.2) * (focusKeys.has(k) ? 3 : 1)));
      const r = rnd() * total;
      let k = pool[w.findIndex((x) => x >= r)] || pool[0];
      if (p.trainFocus && p.attrs[p.trainFocus] < 20 && rnd() < 0.4) k = p.trainFocus;
      if (k) p.attrs[k]++;
    }
    if (p.age >= 30 && rnd() < 0.035 * (p.age - 29)) {
      const k = PHYSICAL[Math.floor(rnd() * PHYSICAL.length)];
      p.attrs[k] = clamp(p.attrs[k] - 1, 1, 20);
    }
    if (p.age >= 33 && rnd() < 0.05) {
      const k = keys[Math.floor(rnd() * keys.length)];
      p.attrs[k] = clamp(p.attrs[k] - 1, 1, 20);
    }
    // Learning a new position (FM "new position" training).
    if (p.trainPos && p.positions && (p.positions[p.trainPos] || 0) < 20) {
      const cur = p.positions[p.trainPos] || familiarity(p, p.trainPos);
      if (rnd() < (p.age <= 23 ? 0.55 : p.age <= 28 ? 0.4 : 0.25) * (0.7 + (p.attrs.decisions || 10) / 30)) {
        p.positions[p.trainPos] = Math.min(20, cur + 1);
        if (p.positions[p.trainPos] >= 18) {
          changes.push({ id: p.id, name: p.name, from: p.rating, to: p.rating, learned: p.trainPos });
          p.trainPos = null;
        }
      }
    }
    if (focus === 'physical') p.fitness = clamp((p.fitness ?? 90) - 3, 40, 100);
    p.rating = currentAbility(p);
    p.potential = Math.max(p.potential || p.rating, p.rating);
    if (p.rating !== before) changes.push({ id: p.id, name: p.name, from: before, to: p.rating });
  }
  // Tactical familiarity grows with time on the training ground.
  if (team.tactic)
    team.tactic.familiarity = clamp(
      (team.tactic.familiarity ?? 70) +
        (mode === 'rest' ? 1 : 3) * (focus === 'tactical' ? 2 : 1) * (st ? 0.8 + st.assistant / 25 : 1),
      0,
      100,
    );
  team.prep = { setpieces: focus === 'setpieces', matchprep: focus === 'matchprep' };
  if (focus === 'matchprep') team.morale = clamp((team.morale ?? 65) + 2, 20, 100);
  return changes;
}

export function ensureStats(p, season) {
  if (!p.stats || p.stats.season !== season) {
    if (p.stats?.apps) (p.history ??= []).unshift(p.stats);
    if (p.history) p.history = p.history.slice(0, 10);
    p.stats = {
      season,
      apps: 0,
      goals: 0,
      assists: 0,
      ratingSum: 0,
      motm: 0,
      yellow: 0,
      red: 0,
      cleanSheets: 0,
      minutes: 0,
    };
  }
  return p.stats;
}

/** Writes the result of a finished match back to the club's real players. */
export function applyMatch(team, match, season, rnd, physio = 10) {
  const ours = match.teams[0];
  const byId = new Map(team.roster.map((p) => [p.id, p]));
  const report = [];
  const inSquad = new Set(ours.players.map((p) => p.id));
  for (const p of team.roster) if (p.suspended && !inSquad.has(p.id)) p.suspended--;
  for (const mp of ours.players) {
    const p = byId.get(mp.id);
    if (!p) continue;
    const st = ensureStats(p, season);
    if (mp.st.min === 0) {
      p.morale = clamp((p.morale ?? 70) - (p.rating >= 65 ? 1 : 0), 20, 100);
      continue;
    }
    st.apps++;
    st.minutes += mp.st.min;
    st.goals += mp.st.goals;
    st.assists += mp.st.assists;
    st.ratingSum = Math.round((st.ratingSum + mp.rt) * 10) / 10;
    st.yellow += mp.yellow;
    if (mp.status === 'sent') {
      st.red++;
      p.suspended = 1;
    }
    if (match.motm?.id === mp.id) st.motm++;
    if (
      (mp.pos === 'GK' || ['DC', 'DR', 'DL', 'WBR', 'WBL'].includes(mp.pos)) &&
      match.score[1] === 0 &&
      mp.st.min >= 60
    )
      st.cleanSheets++;
    p.fitness = clamp(Math.round(mp.cond), 30, 100);
    p.morale = clamp((p.morale ?? 70) + (mp.rt >= 7.5 ? 4 : mp.rt >= 6.8 ? 1 : mp.rt < 6 ? -3 : 0), 20, 100);
    if (mp.injured) {
      p.injury = Math.max(1, 2 + Math.floor(rnd() * 4) - (physio >= 15 ? 1 : 0) - (physio >= 18 ? 1 : 0));
      report.push(p.name + ' ' + p.injury + ' hafta sahalardan uzak kalacak.');
    }
  }
  return report;
}

export const avgRating = (p) =>
  p.stats?.apps ? Math.round((p.stats.ratingSum / p.stats.apps) * 100) / 100 : null;
