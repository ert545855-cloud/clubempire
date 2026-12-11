// FM-style football match engine.
// The match is simulated minute by minute as a chain of on-ball actions (passes, long balls, dribbles,
// through balls, crosses, shots, set pieces). Each action is a contest between the attributes of the
// player on the ball and the defenders responsible for that zone, adjusted by tactics, roles, duties,
// condition, morale, home advantage and numerical (dis)advantage. Shots are valued with an xG model and
// resolved against the goalkeeper. All state is plain JSON so a match can be saved mid-game.
import {
  clamp,
  POSITIONS,
  roleFor,
  familiarity,
  familiarityFactor,
  validateTactic,
  MENTALITY_VALUE,
  FORMATIONS,
  slotRating,
  bestPosition,
  prng,
} from './model.js';
import { phasePlay } from '../tactics.js';
import { tacticalShot } from '../physics.js';

/** Engine tuning knobs (exported so calibration tests can verify realism). */
export const TUNE = {
  contest: 0.007,
  edge: 0.02,
  finish: 0.018,
  pressure: 0.005,
  actions: 11,
  advance: 0.07,
  shot: 0.65,
  xg: 0.8,
};
const rnd = (m) => {
  m.seed = (Math.imul(m.seed, 1664525) + 1013904223) >>> 0;
  return m.seed / 4294967296;
};
function pick(m, items, weight) {
  let total = 0;
  const w = items.map((x) => {
    const v = Math.max(0, weight(x));
    total += v;
    return v;
  });
  if (total <= 0) return items[0];
  let r = rnd(m) * total;
  for (let i = 0; i < items.length; i++) if ((r -= w[i]) <= 0) return items[i];
  return items[items.length - 1];
}
const avg = (p, keys) => keys.reduce((a, k) => a + (p.attrs[k] ?? 8), 0) / keys.length;

const K = {
  pass: ['passing', 'firstTouch', 'technique', 'decisions', 'composure'],
  long: ['passing', 'vision', 'technique'],
  dribble: ['dribbling', 'agility', 'acceleration', 'pace', 'flair', 'balance', 'technique'],
  through: ['vision', 'passing', 'technique', 'decisions'],
  run: ['offTheBall', 'pace', 'acceleration', 'anticipation'],
  cross: ['crossing', 'technique'],
  aerial: ['heading', 'jumping', 'strength', 'bravery'],
  finish: ['finishing', 'composure', 'technique'],
  longShot: ['longShots', 'technique', 'composure'],
  freeKick: ['freeKick', 'technique', 'composure'],
  penalty: ['penalty', 'composure'],
  corner: ['corners', 'crossing', 'technique'],
  intercept: ['anticipation', 'positioning', 'teamwork', 'workRate'],
  tackle: ['tackling', 'agility', 'pace', 'positioning', 'strength'],
  track: ['positioning', 'pace', 'anticipation', 'concentration'],
  airDef: ['heading', 'jumping', 'marking', 'strength', 'bravery'],
  block: ['marking', 'positioning', 'bravery', 'concentration'],
  press: ['workRate', 'aggression', 'teamwork', 'anticipation', 'stamina'],
  keeper: ['reflexes', 'handling', 'oneOnOnes', 'positioning', 'agility'],
  claim: ['aerialReach', 'commandOfArea', 'handling'],
};
// How much each line is involved with the ball in attacking zones 0..3 (own third .. box).
const ATTACK_ZONE = {
  gk: [0.5, 0, 0, 0],
  def: [1, 0.4, 0.12, 0.05],
  wb: [0.7, 0.85, 0.75, 0.25],
  dm: [1, 0.95, 0.4, 0.12],
  mid: [0.55, 1, 0.75, 0.35],
  wide: [0.25, 0.8, 1, 0.45],
  att: [0.08, 0.4, 1, 1.1],
  st: [0.03, 0.3, 0.85, 1.4],
};
// How much each line defends when the opponent's ball is in the opponent's zone 0..3.
const DEFEND_ZONE = {
  gk: [0, 0, 0, 0.15],
  def: [0.05, 0.3, 1, 1.2],
  wb: [0.1, 0.6, 0.9, 0.7],
  dm: [0.2, 0.9, 1, 0.6],
  mid: [0.45, 1, 0.6, 0.25],
  wide: [0.5, 0.8, 0.45, 0.15],
  att: [1, 0.55, 0.1, 0.03],
  st: [1, 0.4, 0.05, 0],
};
function group(pos) {
  if (pos === 'GK') return 'gk';
  if (pos === 'DC' || pos === 'DR' || pos === 'DL') return 'def';
  if (pos === 'WBR' || pos === 'WBL') return 'wb';
  if (pos === 'DM') return 'dm';
  if (pos === 'MC') return 'mid';
  if (pos === 'MR' || pos === 'ML') return 'wide';
  if (pos === 'ST') return 'st';
  return 'att';
}
const laneOf = (pos) => (POSITIONS[pos]?.side === 'L' ? 0 : POSITIONS[pos]?.side === 'R' ? 2 : 1);

function snapshot(p, slot, status) {
  const pos = slot?.pos || bestPosition(p);
  return {
    id: p.id,
    name: p.name,
    attrs: { ...p.attrs },
    pos,
    role: slot?.role || roleFor(pos).id,
    duty: slot?.duty || roleFor(pos).duties[0],
    fam: familiarity(p, pos),
    positions: p.positions,
    ca: p.rating,
    cond: clamp(p.fitness ?? 92, 30, 100),
    status, // pitch | bench | off | sent
    rt: 6.3,
    yellow: 0,
    injured: false,
    st: {
      min: 0,
      goals: 0,
      assists: 0,
      shots: 0,
      onTarget: 0,
      xg: 0,
      passes: 0,
      passAtt: 0,
      keyPasses: 0,
      dribbles: 0,
      tackles: 0,
      interceptions: 0,
      fouls: 0,
      saves: 0,
      offsides: 0,
    },
  };
}

function buildTeam(t, home) {
  const roster = t.roster.filter((p) => p.attrs);
  const tactic = validateTactic(structuredClone(t.tactic), roster);
  const xi = new Set(tactic.slots.map((s) => s.player));
  const byId = new Map(roster.map((p) => [p.id, p]));
  const players = tactic.slots
    .filter((s) => byId.has(s.player))
    .map((s) => snapshot(byId.get(s.player), s, 'pitch'));
  const bench = roster
    .filter((p) => !xi.has(p.id) && !p.injury && !p.suspended)
    .sort((a, b) => b.rating - a.rating)
    .slice(0, 9)
    .map((p) => snapshot(p, null, 'bench'));
  return {
    name: t.name,
    home,
    formation: tactic.formation,
    ins: { ...tactic.instructions },
    familiarity: tactic.familiarity ?? 70,
    morale: t.morale ?? 65,
    talk: 0,
    takers: tactic.takers || {},
    setPiece: t.prep?.setpieces ? 0.05 : 0,
    prepEdge: t.prep?.matchprep ? 0.2 : 0,
    captainEdge: 0,
    ai: !!t.ai,
    assistant: !!t.assistant,
    players: [...players, ...bench],
    subs: 0,
  };
}

const emptyStats = () => ({
  shots: 0,
  onTarget: 0,
  xg: 0,
  passes: 0,
  passAtt: 0,
  possession: 0,
  tackles: 0,
  interceptions: 0,
  fouls: 0,
  corners: 0,
  offsides: 0,
  yellow: 0,
  red: 0,
  saves: 0,
  bigChances: 0,
  dribbles: 0,
  crosses: 0,
});

/**
 * Creates a match. teams[0] is always the user's (or perspective) team.
 * @param {{teams: object[], home?: number, seed: number, weather?: string}} o
 */
export function createMatch({ teams, home = 0, seed = 1, weather = 'clear' }) {
  const m = {
    engine: 'fm',
    seed: seed >>> 0,
    visualSeed: seed >>> 0,
    clock: 0,
    minute: 0,
    added: [1 + (seed % 3), 2 + (seed % 4)],
    half: 1,
    halftime: false,
    finished: false,
    weather,
    home,
    score: [0, 0],
    teams: teams.map((t, i) => buildTeam(t, i === home)),
    stats: [emptyStats(), emptyStats()],
    ball: { team: seed % 2, zone: 1, lane: 1, carrier: null, passer: null, counter: 0, setup: null },
    events: [],
    momentum: [],
    play: null,
  };
  m.ball.team = home; // home side kicks off
  for (const t of m.teams) {
    aiTactics(m, t, true);
    const cap = t.players.find((p) => p.id === t.takers.captain && p.status === 'pitch');
    t.captainEdge = cap ? ((cap.attrs.leadership - 10) / 10) * 0.15 : 0;
  }
  syncLegacy(m);
  return m;
}

export const onPitch = (t) => t.players.filter((p) => p.status === 'pitch');
const gkOf = (t) => onPitch(t).find((p) => p.pos === 'GK') || onPitch(t)[0];
const label = (m) =>
  m.clock > 90
    ? '90+' + (m.clock - 90)
    : m.half === 1 && m.clock > 45
      ? '45+' + (m.clock - 45)
      : String(m.clock);

/** Designated set-piece taker if on the pitch, otherwise the best available. */
function designated(t, role, keys) {
  const id = t.takers?.[role];
  const p = id && onPitch(t).find((x) => x.id === id && !x.injured);
  return p || onPitch(t).reduce((a, b) => (skill(b, keys) > skill(a, keys) ? b : a));
}
function teamEdge(m, side) {
  const t = m.teams[side],
    n = onPitch(t).length;
  return (
    (t.home ? 0.35 : 0) +
    ((t.morale - 65) / 35) * 0.5 +
    ((t.familiarity - 70) / 30) * 0.35 +
    t.talk +
    (t.prepEdge || 0) +
    (t.captainEdge || 0) -
    (11 - n) * 0.75 +
    (m.weather === 'snow' ? -0.1 : 0)
  );
}
function skill(p, keys) {
  const famF = 0.62 + 0.38 * familiarityFactor(p.fam);
  return avg(p, keys) * (0.74 + 0.26 * (p.cond / 100)) * famF * (p.injured ? 0.6 : 1);
}
function dutyMod(p, kind) {
  const d = p.duty;
  if (kind === 'attack') return d === 'A' ? 1.25 : d === 'D' ? 0.7 : 1;
  return d === 'D' ? 1.25 : d === 'A' ? 0.8 : 1;
}
function laneWeight(p, lane, width) {
  const own = laneOf(p.pos);
  if (own === lane) return lane === 1 ? 1.25 : 1.6;
  if (own === 1) return lane === 1 ? 1.2 : width === 'wide' ? 0.55 : 0.75;
  return Math.abs(own - lane) === 2 ? 0.25 : 0.65;
}
function chooseCarrier(m, side, zone, lane, exclude) {
  const t = m.teams[side];
  const list = onPitch(t).filter((p) => p.id !== exclude);
  return pick(m, list, (p) => {
    const g = group(p.pos),
      r = roleFor(p.pos, p.role).mods;
    let w = ATTACK_ZONE[g][zone] * laneWeight(p, lane, t.ins.width) * (zone >= 2 ? dutyMod(p, 'attack') : 1);
    if (zone >= 2) w *= 0.6 + (0.4 * ((r.shoot || 1) + (r.create || 1) + (r.dribble || 1))) / 3;
    if (zone <= 1) w *= r.build || 1;
    return w * (0.7 + (p.attrs.offTheBall || 8) / 40);
  });
}
function chooseDefender(m, side, zone, lane, keys) {
  const t = m.teams[side];
  const dz = zone; // zone is from the attacker's perspective
  return pick(m, onPitch(t), (p) => {
    const g = group(p.pos),
      r = roleFor(p.pos, p.role).mods;
    const own = laneOf(p.pos),
      mirrored = 2 - own; // opponent's right faces our left
    const laneW = mirrored === lane ? 1.5 : own === 1 && lane === 1 ? 1.3 : own === 1 ? 0.8 : 0.45;
    return (
      DEFEND_ZONE[g][dz] *
      laneW *
      (r.defend || 1) *
      (dz <= 1 ? r.press || 1 : 1) *
      dutyMod(p, 'defend') *
      (0.6 + avg(p, keys) / 25)
    );
  });
}
function unitDefence(m, side, zone) {
  let sum = 0,
    w = 0;
  for (const p of onPitch(m.teams[side])) {
    const wt = DEFEND_ZONE[group(p.pos)][zone] * dutyMod(p, 'defend');
    if (!wt) continue;
    sum += skill(p, zone <= 1 ? K.press : K.block) * wt;
    w += wt;
  }
  return w ? sum / w : 8;
}

// ---- events, ratings and stats -------------------------------------------------------------------
const playerById = (m, side, id) => m.teams[side].players.find((p) => p.id === id);
function event(m, side, type, text, extra = {}) {
  m.events.unshift({ minute: label(m), clock: m.clock, side, type, text, goal: type === 'goal', ...extra });
}
function rate(p, d) {
  if (p) p.rt = clamp(p.rt + d, 3, 10);
}

// ---- tactical AI (opponent manager and the assistant in quick matches) ---------------------------
function aiTactics(m, t, kickoff = false) {
  if (!t.ai) return;
  const side = m.teams.indexOf(t),
    diff = m.score[side] - m.score[1 - side];
  if (kickoff) {
    if (t.assistant) return;
    const mine = onPitch(t).reduce((a, p) => a + p.ca, 0),
      theirs = onPitch(m.teams[1 - side]).reduce((a, p) => a + p.ca, 0),
      gap = (mine - theirs) / 11 + (t.home ? 2 : -1);
    t.ins.mentality = gap > 5 ? 'positive' : gap < -6 ? 'defensive' : gap < -2 ? 'cautious' : 'balanced';
    return;
  }
  const prev = t.ins.mentality;
  if (m.clock >= 80 && diff < 0) t.ins.mentality = 'veryAttacking';
  else if (m.clock >= 68 && diff < 0) t.ins.mentality = 'attacking';
  else if (m.clock >= 75 && diff > 0) {
    t.ins.mentality = diff >= 2 ? 'cautious' : 'defensive';
    t.ins.timeWasting = 'on';
  }
  if (prev !== t.ins.mentality)
    event(
      m,
      side,
      'tactic',
      t.name +
        (MENTALITY_VALUE[t.ins.mentality] > MENTALITY_VALUE[prev]
          ? ' risk alıp öne çıkıyor.'
          : ' skoru korumaya çekildi.'),
    );
}
function aiSubs(m, t) {
  const side = m.teams.indexOf(t);
  for (const p of onPitch(t)) if (p.injured) autoSub(m, side, p, true);
  if (!t.ai || t.subs >= 5 || ![60, 70, 78, 85].includes(m.clock)) return;
  const tired = onPitch(t)
    .filter((p) => p.pos !== 'GK' && (p.cond < 72 || p.rt < 6.1 || (p.yellow && p.attrs.aggression > 13)))
    .sort((a, b) => a.cond + a.rt * 5 - (b.cond + b.rt * 5));
  for (const p of tired.slice(0, m.clock >= 78 ? 1 : 2)) autoSub(m, side, p, false);
}
function autoSub(m, side, out, injury) {
  const t = m.teams[side];
  if (t.subs >= 5) return false;
  const bench = t.players.filter((p) => p.status === 'bench');
  if (!bench.length) return false;
  const best = bench.reduce((a, b) => (slotFit(b, out.pos) > slotFit(a, out.pos) ? b : a));
  doSub(m, side, out, best, injury);
  return true;
}
const slotFit = (p, pos) => slotRating({ attrs: p.attrs, positions: p.positions, rating: p.ca }, pos);
function doSub(m, side, out, inc, injury = false) {
  const t = m.teams[side];
  inc.status = 'pitch';
  inc.pos = out.pos;
  inc.role = out.role;
  inc.duty = out.duty;
  inc.fam = familiarity({ positions: inc.positions }, out.pos);
  out.status = 'off';
  t.subs++;
  event(
    m,
    side,
    'sub',
    t.name + ': ' + inc.name + ' oyuna girdi, ' + out.name + ' çıktı' + (injury ? ' (sakatlık).' : '.'),
    {
      in: inc.id,
      out: out.id,
    },
  );
}

// ---- action resolution --------------------------------------------------------------------------
function turnover(m, side, zone, reason, defender) {
  const opp = 1 - side,
    newZone = clamp(3 - zone, 0, 2) - (zone === 3 ? 0 : 0);
  const losing = m.teams[side],
    winning = m.teams[opp];
  // Counter-press: the side that lost the ball tries to win it straight back.
  if (losing.ins.counterPress !== 'regroup' && zone >= 1 && reason !== 'dead') {
    const pressers = onPitch(losing).filter((p) => ['att', 'st', 'mid', 'wide'].includes(group(p.pos)));
    const pr = pressers.length ? pressers.reduce((a, p) => a + skill(p, K.press), 0) / pressers.length : 8;
    const chance = (losing.ins.counterPress === 'counterPress' ? 0.2 : 0.08) * (pr / 12);
    for (const p of pressers) p.cond -= losing.ins.counterPress === 'counterPress' ? 0.04 : 0.015;
    if (rnd(m) < chance) {
      m.ball = { team: side, zone, lane: m.ball.lane, carrier: null, passer: null, counter: 0, setup: null };
      return;
    }
  }
  const stretched = MENTALITY_VALUE[losing.ins.mentality] >= 1 || losing.ins.line === 'high';
  const counter =
    reason !== 'dead' &&
    zone >= 1 &&
    (winning.ins.counter === 'counter' || (winning.ins.counter === 'mixed' && rnd(m) < 0.4)) &&
    (stretched || rnd(m) < 0.25)
      ? 2
      : 0;
  m.ball = {
    team: opp,
    zone: newZone,
    lane: 2 - m.ball.lane,
    carrier: defender?.id || null,
    passer: null,
    counter,
    setup: null,
  };
}

function contest(m, side, A, D, base, lo = 0.03, hi = 0.97) {
  const edge = teamEdge(m, side) - teamEdge(m, 1 - side) * 0.6;
  return clamp(base + (A - D) * TUNE.contest + edge * TUNE.edge, lo, hi);
}

function shoot(m, side, shooter, kind, quality = 0) {
  const t = m.teams[side],
    opp = m.teams[1 - side],
    st = m.stats[side],
    zone = m.ball.zone,
    lane = m.ball.lane;
  const gk = gkOf(opp);
  const keys =
    kind === 'long'
      ? K.longShot
      : kind === 'freekick'
        ? K.freeKick
        : kind === 'penalty'
          ? K.penalty
          : kind === 'header'
            ? ['heading', 'composure', 'jumping']
            : K.finish;
  const shotSkill = skill(shooter, keys);
  let xg;
  if (kind === 'penalty') xg = 0.78;
  else if (kind === 'freekick') xg = 0.065;
  else if (kind === 'long') xg = 0.028 + (shooter.attrs.longShots - 10) * 0.002;
  else if (kind === 'header') xg = 0.065 + quality;
  else if (kind === 'oneOnOne') xg = 0.36 + quality;
  else
    xg =
      (lane === 1 ? 0.105 : 0.065) +
      quality +
      (t.ins.passing === 'short' ? 0.02 : 0) +
      (t.ins.tempo === 'low' ? 0.01 : 0);
  if (kind !== 'penalty' && kind !== 'freekick') {
    const blocker = chooseDefender(m, 1 - side, Math.max(zone, 2), lane, K.block);
    const pressure =
      (skill(blocker, K.block) - skill(shooter, ['offTheBall', 'composure', 'anticipation'])) * TUNE.pressure;
    xg = xg - pressure;
  }
  xg = clamp(xg * (kind === 'penalty' ? 1 : TUNE.xg), 0.01, 0.9);
  st.shots++;
  st.xg += xg;
  shooter.st.shots++;
  shooter.st.xg += xg;
  if (xg >= 0.3) st.bigChances++;
  const gkSkill = gk ? skill(gk, K.keeper) : 6;
  const goalP = clamp(xg * (1 + (shotSkill - gkSkill) * TUNE.finish), 0.005, 0.93);
  const r = rnd(m);
  let outcome;
  if (r < goalP) outcome = 'goal';
  else {
    const rest = rnd(m),
      onTarget = 0.36 + (shotSkill - 10) * 0.015 + (kind === 'oneOnOne' ? 0.15 : 0);
    if (kind !== 'penalty' && rest < 0.2 * (kind === 'long' ? 1.4 : 1)) outcome = 'blocked';
    else if (rest < 0.2 + onTarget * 0.8) outcome = 'save';
    else if (rest < 0.25 + onTarget * 0.8) outcome = 'woodwork';
    else outcome = 'wide';
  }
  const passer = m.ball.passer && m.ball.passer !== shooter.id ? playerById(m, side, m.ball.passer) : null;
  if (passer) {
    passer.st.keyPasses++;
    rate(passer, 0.12);
  }
  const how = {
    header: 'kafayla',
    long: 'uzaktan',
    freekick: 'serbest vuruştan',
    penalty: 'penaltıdan',
    oneOnOne: 'kaleciyle karşı karşıya kalınca',
    open: 'ceza sahasından',
    cutback: 'geri pasa vurarak',
  }[kind];
  const goalLine = {
    header: ' kafayla ağları buldu',
    long: ' ceza sahası dışından müthiş bir vuruşla ağları sarstı',
    freekick: ' serbest vuruşu doğrudan ağlara gönderdi',
    penalty: ' penaltıyı gole çevirdi',
    oneOnOne: ' kaleciyle karşı karşıya kaldı ve affetmedi',
    open: ' ceza sahasından ağları sarstı',
    cutback: ' geri pası tek vuruşla ağlara gönderdi',
  }[kind];
  if (outcome === 'goal') {
    m.score[side]++;
    st.onTarget++;
    shooter.st.onTarget++;
    shooter.st.goals++;
    rate(shooter, 0.95);
    if (passer) {
      passer.st.assists++;
      rate(passer, 0.55);
    }
    if (gk) rate(gk, -0.25);
    for (const p of onPitch(opp)) if (group(p.pos) === 'def') rate(p, -0.12);
    event(
      m,
      side,
      'goal',
      'GOL! ' +
        shooter.name +
        goalLine +
        (passer && kind !== 'penalty' ? ' (asist: ' + passer.name + ')' : '') +
        '. ' +
        teamScore(m),
      { player: shooter.id, assist: passer?.id || null, xg: Math.round(xg * 100) / 100, kind },
    );
    m.lastShot = { side, outcome, xg };
    m.ball = { team: 1 - side, zone: 1, lane: 1, carrier: null, passer: null, counter: 0, setup: null };
    t.morale = clamp(t.morale + 2, 20, 100);
    return;
  }
  m.lastShot = { side, outcome, xg };
  if (outcome === 'save' || outcome === 'woodwork') {
    if (outcome === 'save') {
      st.onTarget++;
      shooter.st.onTarget++;
      m.stats[1 - side].saves++;
      if (gk) {
        gk.st.saves++;
        rate(gk, 0.15 + (xg > 0.25 ? 0.15 : 0));
      }
      rate(shooter, 0.05);
    }
    if (xg >= 0.3 || outcome === 'woodwork' || kind === 'penalty')
      event(
        m,
        side,
        outcome === 'woodwork' ? 'woodwork' : 'save',
        outcome === 'woodwork'
          ? shooter.name + ' ' + how + ' vurdu, top direkten döndü!'
          : (gk?.name || 'Kaleci') + ', ' + shooter.name + ' karşısında harika bir kurtarış yaptı.',
        { player: shooter.id, xg: Math.round(xg * 100) / 100 },
      );
    if (rnd(m) < 0.3) return corner(m, side);
    m.ball = {
      team: 1 - side,
      zone: 0,
      lane: 1,
      carrier: gk?.id || null,
      passer: null,
      counter: 0,
      setup: null,
    };
    return;
  }
  if (xg >= 0.3) {
    rate(shooter, -0.25);
    event(m, side, 'miss', shooter.name + ' ' + how + ' büyük fırsatı kaçırdı!', {
      player: shooter.id,
      xg: Math.round(xg * 100) / 100,
    });
  } else rate(shooter, -0.02);
  if (outcome === 'blocked') {
    const r2 = rnd(m);
    if (r2 < 0.38) return corner(m, side);
    if (r2 < 0.6) {
      m.ball = { ...m.ball, zone: 2, passer: null, setup: null };
      return;
    }
  }
  m.ball = {
    team: 1 - side,
    zone: 0,
    lane: 1,
    carrier: gk?.id || null,
    passer: null,
    counter: 0,
    setup: null,
  };
}
function teamScore(m) {
  return m.teams[0].name + ' ' + m.score[0] + '–' + m.score[1] + ' ' + m.teams[1].name;
}
function corner(m, side) {
  m.stats[side].corners++;
  m.ball = {
    team: side,
    zone: 3,
    lane: rnd(m) < 0.5 ? 0 : 2,
    carrier: null,
    passer: null,
    counter: 0,
    setup: 'corner',
  };
}
function aerial(m, side, deliverer, deliverKeys, base, kindQuality) {
  const opp = 1 - side;
  const delivery = contest(m, side, skill(deliverer, deliverKeys), 10, base, 0.1, 0.8);
  if (rnd(m) > delivery) return false;
  const target = pick(
    m,
    onPitch(m.teams[side]).filter((p) => p.id !== deliverer.id && p.pos !== 'GK'),
    (p) =>
      (group(p.pos) === 'st'
        ? 2.2
        : group(p.pos) === 'def' && m.ball.setup === 'corner'
          ? 1.4
          : group(p.pos) === 'att'
            ? 1.1
            : 0.5) *
      (p.attrs.heading + p.attrs.jumping) *
      (roleFor(p.pos, p.role).mods.aerial || 1),
  );
  const marker = chooseDefender(m, opp, 3, 1, K.airDef);
  const gk = gkOf(m.teams[opp]);
  const claim = gk ? skill(gk, K.claim) : 6;
  const win = contest(
    m,
    side,
    skill(target, K.aerial),
    skill(marker, K.airDef) * 0.7 + claim * 0.3,
    0.29,
    0.08,
    0.65,
  );
  if (rnd(m) < win) {
    m.ball.passer = deliverer.id;
    shoot(m, side, target, 'header', kindQuality);
    return true;
  }
  rate(marker, 0.05);
  return null; // cleared
}

function foul(m, side, victim, offender, zone) {
  const t = m.teams[1 - side];
  m.stats[1 - side].fouls++;
  offender.st.fouls++;
  rate(offender, -0.04);
  const harsh = t.ins.tackling === 'hard' ? 0.06 : t.ins.tackling === 'stayOn' ? -0.04 : 0;
  const cardP =
    0.07 +
    offender.attrs.aggression * 0.0065 +
    harsh +
    (m.clock > 75 && t.ins.timeWasting === 'on' ? 0.04 : 0);
  const booked = offender.yellow ? 0.45 : 1;
  if (rnd(m) < 0.0018 + harsh * 0.02) sendOff(m, 1 - side, offender, 'doğrudan kırmızı kart');
  else if (rnd(m) < cardP * booked) {
    offender.yellow++;
    m.stats[1 - side].yellow++;
    rate(offender, -0.3);
    if (offender.yellow >= 2) sendOff(m, 1 - side, offender, 'ikinci sarı karttan kırmızı');
    else event(m, 1 - side, 'yellow', offender.name + ' sarı kart gördü.', { player: offender.id });
  }
  if (rnd(m) < 0.012) {
    victim.injured = true;
    event(m, side, 'injury', victim.name + ' sert müdahale sonrası sakatlandı.', { player: victim.id });
  }
  if (zone === 3 && rnd(m) < 0.22) {
    const taker = designated(m.teams[side], 'penalty', K.penalty);
    event(
      m,
      side,
      'penalty',
      'Penaltı! ' + victim.name + ' ceza sahasında düşürüldü, faul ' + offender.name + ' tarafından.',
      { player: victim.id },
    );
    m.ball.passer = null;
    return shoot(m, side, taker, 'penalty');
  }
  if (zone >= 2 && m.ball.lane === 1 && rnd(m) < 0.22) {
    const taker = designated(m.teams[side], 'freeKick', K.freeKick);
    m.ball.passer = null;
    return shoot(m, side, taker, 'freekick');
  }
  if (zone >= 2) {
    m.ball = { ...m.ball, zone: 3, setup: 'freekick', carrier: null };
    return;
  }
  m.ball = { ...m.ball, carrier: victim.id };
}
function sendOff(m, side, p, why) {
  p.status = 'sent';
  m.stats[side].red++;
  rate(p, -1.5);
  event(
    m,
    side,
    'red',
    p.name + ' ' + why + ' gördü! ' + m.teams[side].name + ' ' + onPitch(m.teams[side]).length + ' kişi.',
    { player: p.id },
  );
  if (p.pos === 'GK') {
    const t = m.teams[side];
    const benchGk = t.players.find((x) => x.status === 'bench' && x.positions?.GK);
    const victim = onPitch(t)
      .filter((x) => x.pos !== 'GK')
      .sort((a, b) => a.rt - b.rt)[0];
    if (benchGk && victim && t.subs < 5) doSub(m, side, victim, benchGk);
    else if (victim) {
      victim.pos = 'GK';
      victim.fam = 1;
    }
  }
}

function action(m) {
  const side = m.ball.team,
    t = m.teams[side],
    opp = m.teams[1 - side],
    st = m.stats[side];
  st.possession++;
  const zone = m.ball.zone,
    ins = t.ins,
    mv = MENTALITY_VALUE[ins.mentality] || 0;
  if (!m.ball.lane && m.ball.lane !== 0) m.ball.lane = 1;
  // Set pieces
  if (m.ball.setup === 'corner' || m.ball.setup === 'freekick') {
    (m.trace ??= []).push({ s: side, z: 3, l: m.ball.lane, c: null, k: m.ball.setup });
    const taker =
      m.ball.setup === 'corner' ? designated(t, 'corner', K.corner) : designated(t, 'freeKick', K.freeKick);
    const res = aerial(
      m,
      side,
      taker,
      m.ball.setup === 'corner' ? K.corner : K.freeKick,
      0.62 + (t.setPiece || 0),
      (m.ball.setup === 'corner' ? 0 : 0.01) + (t.setPiece || 0) * 0.4,
    );
    if (res === null) {
      if (rnd(m) < 0.12) return corner(m, side);
      return turnover(m, side, 3, 'clear', null);
    }
    if (res === false) return turnover(m, side, 3, 'clear', null);
    return;
  }
  let carrier = (m.ball.carrier && playerById(m, side, m.ball.carrier)) || null;
  if (!carrier || carrier.status !== 'pitch') carrier = chooseCarrier(m, side, zone, m.ball.lane, null);
  const mods = roleFor(carrier.pos, carrier.role).mods;
  const counterBoost = m.ball.counter > 0 ? 1 : 0;
  if (m.ball.counter > 0) m.ball.counter--;
  // Lane choice for this move
  const focus = ins.focus;
  if (rnd(m) < 0.3) {
    const lanes = [0, 1, 2];
    m.ball.lane = pick(m, lanes, (l) =>
      (focus === 'left' && l === 0) || (focus === 'right' && l === 2) || (focus === 'center' && l === 1)
        ? 2
        : ins.width === 'wide' && l !== 1
          ? 1.4
          : ins.width === 'narrow' && l === 1
            ? 1.5
            : 1,
    );
  }
  const lane = m.ball.lane,
    wide = lane !== 1;
  const passStyle = ins.passing === 'direct' ? 1 : ins.passing === 'short' ? -1 : 0;
  const tempo = ins.tempo === 'high' ? 1 : ins.tempo === 'low' ? -1 : 0;
  const deep = opp.ins.line === 'deep',
    high = opp.ins.line === 'high';
  let options;
  if (zone === 0)
    options = {
      pass: 0.76 - passStyle * 0.12,
      long: 0.16 + passStyle * 0.14,
      dribble: 0.06 * (mods.dribble || 1),
    };
  else if (zone === 1)
    options = {
      pass: 0.56 - passStyle * 0.1,
      long: 0.1 + passStyle * 0.08,
      dribble: 0.12 * (mods.dribble || 1),
      through:
        (0.07 + (carrier.attrs.vision - 10) * 0.006) * (mods.create || 1) * (high ? 1.3 : deep ? 0.7 : 1) +
        counterBoost * 0.12,
      longShot: 0.004,
    };
  else if (zone === 2)
    options = {
      pass: 0.34 - mv * 0.03,
      dribble: 0.16 * (mods.dribble || 1) + counterBoost * 0.05,
      through:
        (0.07 + (carrier.attrs.vision - 10) * 0.005) * (mods.create || 1) * (high ? 1.35 : deep ? 0.65 : 1) +
        counterBoost * 0.12,
      cross:
        (wide ? 0.12 : 0.015) *
        (mods.cross || 1) *
        (ins.width === 'wide' ? 1.3 : ins.width === 'narrow' ? 0.7 : 1) *
        (deep ? 1.2 : 1),
      longShot:
        (0.012 + (carrier.attrs.longShots - 10) * 0.002 + mv * 0.003) * (mods.shoot || 1) * (deep ? 1.3 : 1),
    };
  else
    options = {
      shot: (wide ? 0.09 : 0.25) * (mods.shoot || 1) + mv * 0.025,
      pass: wide ? 0.36 : 0.3,
      cross: wide ? 0.3 * (mods.cross || 1) : 0,
      dribble: 0.14 * (mods.dribble || 1),
    };
  const kinds = Object.keys(options);
  if (options.shot) options.shot *= TUNE.shot;
  if (options.longShot) options.longShot *= TUNE.shot;
  const kind = pick(m, kinds, (k) => options[k]);
  (m.trace ??= []).push({ s: side, z: zone, l: m.ball.lane, c: carrier.id, k: kind });
  const press = opp.ins.press === 'high' ? 1 : opp.ins.press === 'low' ? -1 : 0;
  const weather = m.weather === 'rain' ? -0.02 : m.weather === 'snow' ? -0.04 : 0;
  const dUnit =
    unitDefence(m, 1 - side, zone) -
    (counterBoost ? 1.6 : 0) +
    (MENTALITY_VALUE[opp.ins.mentality] || 0) * -0.25;

  if (kind === 'pass') {
    const def = chooseDefender(m, 1 - side, zone, lane, K.intercept);
    const base =
      (zone === 3 ? 0.76 : zone === 2 ? 0.85 : zone === 1 ? 0.915 : 0.945) -
      (zone <= 1 ? press * 0.03 : 0) +
      (ins.passing === 'short' ? 0.025 : 0) +
      (tempo < 0 ? 0.015 : 0) -
      (zone >= 1 && opp.ins.line === 'high' ? 0.02 : 0) +
      weather -
      mv * 0.012;
    const p = contest(
      m,
      side,
      skill(carrier, K.pass),
      dUnit * 0.5 + skill(def, K.intercept) * 0.5,
      base,
      0.35,
      0.97,
    );
    st.passAtt++;
    carrier.st.passAtt++;
    if (rnd(m) < p) {
      st.passes++;
      carrier.st.passes++;
      if (zone >= 2) rate(carrier, 0.003);
      const adv = clamp(
        TUNE.advance +
          mv * 0.02 +
          tempo * 0.035 +
          (carrier.attrs.vision - 10) * 0.008 +
          (press > 0 && zone <= 1 ? 0.05 : 0) +
          counterBoost * 0.18 -
          (zone === 2 ? 0.06 : 0) +
          (ins.passing === 'short' && zone === 2 ? 0.03 : 0),
        0.04,
        0.6,
      );
      const next = chooseCarrier(m, side, zone === 3 ? 3 : rnd(m) < adv ? zone + 1 : zone, lane, carrier.id);
      if (zone < 3 && rnd(m) < adv) m.ball.zone = zone + 1;
      else if (zone === 2 && rnd(m) < 0.14 - mv * 0.02) m.ball.zone = 1; // recycle possession
      m.ball.passer = carrier.id;
      m.ball.carrier = next.id;
      if (zone === 3) {
        // cut-back / final ball inside the box
        if (rnd(m) < 0.2) return shoot(m, side, next, 'cutback', 0.05 + (carrier.attrs.vision - 10) * 0.004);
        if (rnd(m) < 0.45) m.ball.zone = 2; // recycle back out of the box
      }
      return;
    }
    rate(carrier, zone === 0 ? -0.08 : -0.025);
    def.st.interceptions++;
    m.stats[1 - side].interceptions++;
    rate(def, 0.015);
    if (rnd(m) < 0.03) return foul(m, side, carrier, def, Math.min(zone, 2));
    return turnover(m, side, zone, 'intercept', def);
  }
  if (kind === 'long') {
    const target = chooseCarrier(m, side, Math.min(zone + 2, 2), lane, carrier.id);
    const def = chooseDefender(m, 1 - side, 2, lane, K.airDef);
    const deliver = skill(carrier, K.long);
    const p = contest(
      m,
      side,
      (deliver + skill(target, ['heading', 'strength', 'firstTouch', 'jumping'])) / 2,
      skill(def, K.airDef),
      0.47 + weather,
      0.15,
      0.85,
    );
    st.passAtt++;
    carrier.st.passAtt++;
    if (rnd(m) < p) {
      st.passes++;
      carrier.st.passes++;
      m.ball = {
        ...m.ball,
        zone: Math.min(zone + (zone === 0 ? 2 : 1), 3),
        carrier: target.id,
        passer: carrier.id,
      };
      return;
    }
    rate(def, 0.04);
    if (rnd(m) < 0.06) return foul(m, side, target, def, 1);
    return turnover(m, side, zone + 1, 'header', def);
  }
  if (kind === 'dribble') {
    const def = chooseDefender(m, 1 - side, zone, lane, K.tackle);
    const p = contest(
      m,
      side,
      skill(carrier, K.dribble),
      dUnit * 0.4 + skill(def, K.tackle) * 0.6,
      0.5 + weather,
      0.15,
      0.85,
    );
    if (rnd(m) < p) {
      st.dribbles++;
      carrier.st.dribbles++;
      rate(carrier, 0.05);
      if (zone < 3 && rnd(m) < 0.55 + counterBoost * 0.2) m.ball.zone = zone + 1;
      m.ball.carrier = carrier.id;
      if (zone === 3 && rnd(m) < 0.35) return shoot(m, side, carrier, 'open', 0.04);
      return;
    }
    const foulP =
      0.17 +
      def.attrs.aggression * 0.008 +
      (opp.ins.tackling === 'hard' ? 0.06 : opp.ins.tackling === 'stayOn' ? -0.06 : 0);
    if (rnd(m) < foulP) return foul(m, side, carrier, def, zone);
    rate(carrier, -0.03);
    def.st.tackles++;
    m.stats[1 - side].tackles++;
    rate(def, 0.05);
    return turnover(m, side, zone, 'tackle', def);
  }
  if (kind === 'through') {
    const runner = chooseCarrier(m, side, 3, lane, carrier.id);
    const def = chooseDefender(m, 1 - side, 3, lane, K.track);
    const offsideP = clamp(
      0.09 +
        (opp.ins.offsideTrap === 'on' ? 0.09 : 0) +
        (high ? 0.04 : 0) -
        (runner.attrs.anticipation - 10) * 0.006,
      0.02,
      0.3,
    );
    st.passAtt++;
    carrier.st.passAtt++;
    if (rnd(m) < offsideP) {
      st.offsides++;
      runner.st.offsides++;
      return turnover(m, side, zone, 'dead', null);
    }
    const p = contest(
      m,
      side,
      (skill(carrier, K.through) + skill(runner, K.run)) / 2,
      dUnit * 0.4 + skill(def, K.track) * 0.6,
      0.1 + (high ? 0.05 : deep ? -0.04 : 0) + counterBoost * 0.1,
      0.03,
      0.35,
    );
    if (rnd(m) < p) {
      st.passes++;
      carrier.st.passes++;
      m.ball.passer = carrier.id;
      m.ball.carrier = runner.id;
      m.ball.zone = 3;
      if (zone === 2 || counterBoost) {
        // In behind the defence: one-on-one with the goalkeeper unless the keeper rushes out first.
        const gk = gkOf(opp);
        if (gk && rnd(m) < 0.15 + (gk.attrs.rushingOut - 10) * 0.02) {
          rate(gk, 0.1);
          return turnover(m, side, 3, 'claim', gk);
        }
        return shoot(m, side, runner, 'oneOnOne', (runner.attrs.composure - 10) * 0.008);
      }
      return;
    }
    def.st.interceptions++;
    m.stats[1 - side].interceptions++;
    rate(def, 0.05);
    return turnover(m, side, zone, 'intercept', def);
  }
  if (kind === 'cross') {
    st.crosses++;
    st.passAtt++;
    carrier.st.passAtt++;
    const res = aerial(m, side, carrier, K.cross, 0.3 + weather, 0.02);
    if (res === true) {
      st.passes++;
      carrier.st.passes++;
      return;
    }
    if (res === null && rnd(m) < 0.32) return corner(m, side);
    return turnover(m, side, 3, 'clear', null);
  }
  if (kind === 'longShot') {
    m.ball.passer = m.ball.passer || null;
    return shoot(m, side, carrier, 'long');
  }
  if (kind === 'shot') return shoot(m, side, carrier, 'open', counterBoost ? 0.06 : 0);
}

function fatigue(m) {
  for (const t of m.teams) {
    const press = t.ins.press === 'high' ? 0.06 : t.ins.press === 'low' ? -0.04 : 0,
      tempo = t.ins.tempo === 'high' ? 0.04 : t.ins.tempo === 'low' ? -0.03 : 0;
    for (const p of onPitch(t)) {
      const load =
        (p.pos === 'GK' ? 0.05 : 0.3 + press + tempo) *
        (1.4 - p.attrs.stamina / 25) *
        (p.role === 'bwm' || p.role === 'pf' || p.role === 'cwb' ? 1.12 : 1);
      p.cond = clamp(p.cond - load, 25, 100);
      p.st.min++;
      if (rnd(m) < 0.00003 * (1 + (100 - p.cond) / 25)) {
        p.injured = true;
        event(m, m.teams.indexOf(t), 'injury', p.name + ' sakatlandı ve tedavi görüyor.', { player: p.id });
      }
    }
  }
}

function minute(m) {
  m.clock++;
  m.trace = [];
  const budget = TUNE.actions + (m.teams[m.ball.team].ins.tempo === 'high' ? 1 : 0);
  let n = budget;
  while (n-- > 0) {
    const holder = m.teams[m.ball.team];
    if (holder.ins.timeWasting === 'on' && m.score[m.ball.team] > m.score[1 - m.ball.team] && rnd(m) < 0.25)
      n--;
    action(m);
    if (m.score.reduce((a, b) => a + b, 0) !== (m._goals || 0)) {
      m._goals = m.score[0] + m.score[1];
      break; // kick-off after a goal ends the minute's play
    }
  }
  fatigue(m);
  for (const t of m.teams) {
    aiSubs(m, t);
    if (m.clock % 5 === 0) aiTactics(m, t);
  }
  const s0 = m.stats[0].possession,
    s1 = m.stats[1].possession;
  m.momentum.push(Math.round((m.ball.team === 0 ? 1 : -1) * 30 + ((s0 - s1) / Math.max(1, s0 + s1)) * 40));
  if (m.momentum.length > 40) m.momentum.shift();
}

function halfTime(m) {
  m.half = 2;
  m.halftime = true;
  m.clock = 45;
  event(m, 0, 'half', 'İlk yarı sona erdi: ' + teamScore(m));
  for (const t of m.teams) {
    for (const p of onPitch(t)) p.cond = clamp(p.cond + 4, 0, 100);
    if (t.ai) {
      const side = m.teams.indexOf(t),
        diff = m.score[side] - m.score[1 - side];
      teamTalk(m, side, diff < 0 ? 'demand' : diff > 0 ? 'calm' : 'encourage', true);
    }
  }
  m.ball = {
    team: m.home === 0 ? 1 : 0,
    zone: 1,
    lane: 1,
    carrier: null,
    passer: null,
    counter: 0,
    setup: null,
  };
}

function fullTime(m) {
  m.finished = true;
  const [a, b] = m.score;
  m.teams.forEach((t, side) => {
    const won = m.score[side] > m.score[1 - side],
      lost = m.score[side] < m.score[1 - side],
      clean = m.score[1 - side] === 0;
    for (const p of t.players) {
      if (p.st.min === 0) continue;
      p.rt += won ? 0.25 : lost ? -0.2 : 0;
      if (clean && (p.pos === 'GK' || group(p.pos) === 'def') && p.st.min >= 60)
        p.rt += p.pos === 'GK' ? 0.5 : 0.3;
      p.rt = Math.round(clamp(p.rt, 3, 10) * 10) / 10;
    }
  });
  const all = m.teams.flatMap((t, side) => t.players.filter((p) => p.st.min > 0).map((p) => ({ p, side })));
  const motm = all.reduce((x, y) => (y.p.rt > x.p.rt ? y : x));
  m.motm = { id: motm.p.id, side: motm.side, name: motm.p.name, rating: motm.p.rt };
  event(
    m,
    0,
    'full',
    'Maç sona erdi: ' + teamScore(m) + '. Maçın oyuncusu: ' + motm.p.name + ' (' + motm.p.rt.toFixed(1) + ')',
  );
  m.result = a > b ? 'W' : a < b ? 'L' : 'D';
}

function updateVisual(m, before) {
  const shot = m.lastShot,
    rand = prng((m.visualSeed + m.clock * 7919) >>> 0);
  if (shot && m.events.length !== before) {
    let path = null,
      tries = 0;
    do {
      const r = tacticalShot(shot.side, clamp(shot.xg * 1.4, 0.05, 0.95), rand);
      if ((r.goal && shot.outcome === 'goal') || (!r.goal && shot.outcome !== 'goal') || tries > 25)
        path = r.path;
    } while (!path && ++tries < 30);
    m.play = { side: shot.side, goal: shot.outcome === 'goal', shot: true, serial: m.clock, path };
  } else {
    const side = m.ball.team,
      phase = phasePlay({
        side,
        shape: lineupShape(m.teams[side].formation),
        plan: MENTALITY_VALUE[m.teams[side].ins.mentality] > 0 ? 'attack' : 'balanced',
        random: rand,
      });
    m.play = { side, goal: false, shot: false, serial: m.clock, path: phase.path };
  }
  m.lastShot = null;
}
const lineupShape = (f) =>
  ['4-3-3', '4-2-3-1', '3-5-2', '4-4-2', '4-1-4-1', '5-3-2', '3-4-3', '4-3-1-2'].includes(f) ? f : '4-3-3';

/** Mirrors engine state into the fields the existing UI, 3D scene and save format expect. */
function syncLegacy(m) {
  m.us = m.score[0];
  m.them = m.score[1];
  m.minute = Math.min(m.clock, 90);
  const p0 = m.stats[0].possession,
    p1 = m.stats[1].possession;
  m.possession = p0 + p1 ? Math.round((p0 / (p0 + p1)) * 100) : 50;
  m.xg = [m.stats[0].xg, m.stats[1].xg].map((x) => Math.round(x * 100) / 100);
  m.shots = [m.stats[0].shots, m.stats[1].shots];
  m.passes = [m.stats[0].passes, m.stats[1].passes];
  m.tackles = [m.stats[0].tackles + m.stats[0].interceptions, m.stats[1].tackles + m.stats[1].interceptions];
  m.formation = m.teams[0].formation;
  m.minuteLabel = label(m);
}

/** Plays n minutes (handles half-time and stoppage time). Returns the match. */
export function playMinutes(m, n = 1) {
  for (let i = 0; i < n && !m.finished; i++) {
    const before = m.events.length;
    if (m.half === 1 && m.clock >= 45 + m.added[0]) halfTime(m);
    minute(m);
    if (m.half === 1 && m.clock === 45) {
      for (let k = 0; k < m.added[0]; k++) minute(m);
      halfTime(m);
      updateVisual(m, before);
      break; // pause at half-time for the team talk
    }
    if (m.half === 2 && m.clock >= 90) {
      for (let k = 0; k < m.added[1]; k++) minute(m);
      fullTime(m);
    }
    updateVisual(m, before);
  }
  syncLegacy(m);
  return m;
}
export function playToEnd(m) {
  while (!m.finished) playMinutes(m, 200);
  return m;
}

// ---- user controls -------------------------------------------------------------------------------
export function setInstructions(m, side, changes) {
  const t = m.teams[side];
  const before = t.ins.mentality;
  Object.assign(t.ins, changes);
  if (changes.mentality && changes.mentality !== before)
    event(m, side, 'tactic', t.name + ' mentaliteyi değiştirdi: ' + changes.mentality);
}
export function changeFormation(m, side, formation) {
  const t = m.teams[side],
    shape = FORMATIONS[formation];
  if (!shape) throw Error('Geçersiz diziliş.');
  const players = onPitch(t);
  const gk = players.find((p) => p.pos === 'GK'),
    rest = players.filter((p) => p !== gk);
  const slots = shape.filter((p) => p !== 'GK');
  const used = new Set();
  for (const pos of slots) {
    const best = rest.filter((p) => !used.has(p.id)).sort((a, b) => slotFit(b, pos) - slotFit(a, pos))[0];
    if (!best) continue;
    used.add(best.id);
    best.pos = pos;
    best.role = roleFor(pos).id;
    best.duty = roleFor(pos).duties[Math.min(1, roleFor(pos).duties.length - 1)];
    best.fam = familiarity({ positions: best.positions }, pos);
  }
  t.formation = formation;
  t.familiarity = Math.max(40, t.familiarity - 10);
  event(m, side, 'tactic', t.name + ' dizilişi ' + formation + ' olarak değiştirdi.');
  syncLegacy(m);
}
export function makeSub(m, side, outId, inId) {
  const t = m.teams[side];
  const out = t.players.find((p) => p.id === outId && p.status === 'pitch'),
    inc = t.players.find((p) => p.id === inId && p.status === 'bench');
  if (m.finished || !out || !inc || t.subs >= 5) throw Error('Değişiklik yapılamıyor.');
  doSub(m, side, out, inc);
  syncLegacy(m);
}
export const TALKS = {
  calm: 'Sakin olun',
  encourage: 'Size inanıyorum',
  praise: 'Harika oynuyorsunuz',
  demand: 'Daha fazlasını istiyorum',
  angry: 'Bu kabul edilemez!',
};
export function teamTalk(m, side, kind, silent = false) {
  const t = m.teams[side],
    diff = m.score[side] - m.score[1 - side];
  if (!TALKS[kind] || t.talkDone) throw Error('Takım konuşması yapılamıyor.');
  const fit = {
    calm: diff > 0 ? 0.25 : diff === 0 ? 0.15 : -0.05,
    encourage: diff < 0 ? 0.2 : 0.12,
    praise: diff > 0 ? 0.35 : diff === 0 ? 0.05 : -0.25,
    demand: diff <= 0 ? 0.3 : -0.1,
    angry: diff < 0 ? (rnd(m) < 0.55 ? 0.45 : -0.35) : -0.4,
  }[kind];
  t.talk = fit;
  t.talkDone = true;
  t.morale = clamp(t.morale + fit * 20, 20, 100);
  if (!silent)
    event(
      m,
      side,
      'talk',
      'Takım konuşması: "' +
        TALKS[kind] +
        '" — oyuncular ' +
        (fit > 0.2 ? 'çok olumlu tepki verdi.' : fit > 0 ? 'motive oldu.' : 'tepkili görünüyor.'),
    );
}

/** Assistant manager feedback in the style of FM's touchline advice. */
export function assistantHints(m, side = 0) {
  const tips = [],
    s = m.stats[side],
    o = m.stats[1 - side],
    t = m.teams[side];
  const tired = onPitch(t).filter((p) => p.cond < 65);
  if (tired.length) tips.push(tired.map((p) => p.name).join(', ') + ' yoruldu; değişiklik düşünülebilir.');
  if (o.xg > s.xg + 0.6)
    tips.push(
      'Rakip net pozisyonlar buluyor; mentaliteyi düşürmek ya da savunma hattını geri çekmek düşünülebilir.',
    );
  if (s.possession > o.possession * 1.4 && s.shots < 4 && m.clock > 30)
    tips.push('Topa sahibiz ama şut üretemiyoruz; daha direkt pas ve hücum genişliği deneyin.');
  if (o.crosses > 8 && o.crosses > s.crosses * 1.5)
    tips.push('Rakip kanatlardan çok orta açıyor; bekleri savunma görevine almak işe yarayabilir.');
  if (s.passAtt && s.passes / s.passAtt < 0.72)
    tips.push(
      'Pas isabeti düşük (%' +
        Math.round((s.passes / s.passAtt) * 100) +
        '); kısa pas ve düşük tempo topu daha iyi tutar.',
    );
  if (onPitch(t).some((p) => p.yellow && p.attrs.aggression > 12))
    tips.push('Sarı kartlı agresif bir oyuncumuz var; ikinci sarı riskine dikkat.');
  if (m.score[side] < m.score[1 - side] && m.clock > 60 && MENTALITY_VALUE[t.ins.mentality] < 1)
    tips.push('Gerideyiz; mentaliteyi Hücum seviyesine çıkarmak gerekebilir.');
  if (!tips.length) tips.push('Plan işliyor, böyle devam.');
  return tips;
}

export function summary(m) {
  return {
    score: [...m.score],
    names: m.teams.map((t) => t.name),
    stats: m.stats.map((s, i) => ({
      ...s,
      xg: Math.round(s.xg * 100) / 100,
      possessionPct: Math.round(
        (s.possession / Math.max(1, m.stats[0].possession + m.stats[1].possession)) * 100,
      ),
      passPct: s.passAtt ? Math.round((s.passes / s.passAtt) * 100) : 0,
      side: i,
    })),
    players: m.teams.map((t) =>
      t.players
        .filter((p) => p.st.min > 0)
        .map((p) => ({
          id: p.id,
          name: p.name,
          pos: p.pos,
          rating: Math.round(p.rt * 10) / 10,
          ...p.st,
          xg: Math.round(p.st.xg * 100) / 100,
          yellow: p.yellow,
          red: p.status === 'sent',
          injured: p.injured,
          cond: Math.round(p.cond),
        })),
    ),
    goals: m.events
      .filter((e) => e.type === 'goal')
      .reverse()
      .map((e) => ({
        side: e.side,
        minute: e.minute,
        player: e.player,
        kind: e.kind,
        assist: e.assist,
        text: e.text,
      })),
    motm: m.motm || null,
    formations: m.teams.map((t) => t.formation),
  };
}

/** Pre-match team talk (first-half effect). `fit` comes from media.preTalkFit. */
export function preMatchTalk(m, side, label, fit, silent = false) {
  const t = m.teams[side];
  if (t.preTalkDone || m.clock > 0) throw Error('Maç öncesi konuşma artık yapılamaz.');
  t.preTalkDone = true;
  t.talk = fit;
  if (!silent && label)
    event(
      m,
      side,
      'talk',
      'Maç öncesi: "' +
        label +
        '" — ' +
        (fit > 0.2
          ? 'oyuncular ateşlendi.'
          : fit > 0
            ? 'oyuncular odaklandı.'
            : 'oyuncular gergin görünüyor.'),
    );
}
