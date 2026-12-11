import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../src/engine.js';
import {
  aiSquad,
  ensureFootballer,
  abilityAt,
  FORMATIONS,
  autoPick,
  familiarity,
} from '../src/football/model.js';
import { createMatch, playToEnd, playMinutes, summary, assistantHints } from '../src/football/match.js';

test('generated attributes match the requested ability', () => {
  for (let i = 0; i < 60; i++) {
    const target = 45 + (i % 45);
    const p = ensureFootballer({ id: 'cal-' + i, name: 'X', rating: target, age: 24 });
    assert.ok(Math.abs(p.rating - target) <= 3, `rating ${p.rating} vs ${target}`);
    assert.ok(Object.values(p.attrs).every((v) => Number.isInteger(v) && v >= 1 && v <= 20));
    assert.ok(p.potential >= p.rating);
  }
});

test('new career squads are playable in every formation', () => {
  const s = E.newGame({ seed: 5 });
  const t = s.teams.football;
  assert.equal(t.roster.filter((p) => p.positions.GK).length >= 2, true);
  for (const f of Object.keys(FORMATIONS)) {
    const slots = autoPick(t.roster, f);
    assert.equal(slots.length, 11);
    assert.equal(new Set(slots.map((x) => x.player)).size, 11);
    const gk = t.roster.find((p) => p.id === slots[0].player);
    assert.equal(familiarity(gk, 'GK'), 20);
  }
});

function batch(qa, qb, n, over = {}) {
  const r = { goals: 0, shots: 0, draws: 0, wins: 0, poss: 0 };
  for (let i = 0; i < n; i++) {
    const a = aiSquad('A', qa, 'ta' + i),
      b = aiSquad('B', qb, 'tb' + i);
    Object.assign(a.tactic.instructions, over);
    b.ai = true;
    const m = playToEnd(createMatch({ teams: [a, b], seed: 77 + i * 13, home: i % 2 }));
    r.goals += m.score[0] + m.score[1];
    r.shots += m.stats[0].shots + m.stats[1].shots;
    r.poss += m.possession;
    if (m.score[0] === m.score[1]) r.draws++;
    if (m.score[0] > m.score[1]) r.wins++;
  }
  return Object.fromEntries(Object.entries(r).map(([k, v]) => [k, v / n]));
}

test('match engine produces realistic football numbers', () => {
  const r = batch(65, 65, 120);
  assert.ok(r.goals > 2 && r.goals < 4, 'goals ' + r.goals);
  assert.ok(r.shots > 20 && r.shots < 38, 'shots ' + r.shots);
  assert.ok(r.draws > 0.12 && r.draws < 0.4, 'draws ' + r.draws);
  assert.ok(r.poss > 40 && r.poss < 60, 'possession ' + r.poss);
});

test('better squads win more often and tactics matter', () => {
  const strong = batch(74, 60, 80),
    weak = batch(60, 74, 80);
  assert.ok(strong.wins > 0.55, 'strong ' + strong.wins);
  assert.ok(weak.wins < 0.25, 'weak ' + weak.wins);
  const possession = batch(65, 65, 60, { passing: 'short', tempo: 'low' }),
    direct = batch(65, 65, 60, { passing: 'direct', tempo: 'high' });
  assert.ok(possession.poss > direct.poss + 8, possession.poss + ' vs ' + direct.poss);
});

test('matches are deterministic, serialisable and pause at half-time', () => {
  const make = () => createMatch({ teams: [aiSquad('A', 66, 'x'), aiSquad('B', 64, 'y')], seed: 99 });
  const a = make(),
    b = make();
  playMinutes(a, 200);
  assert.equal(a.halftime, true);
  assert.equal(a.clock, 45);
  const copy = JSON.parse(JSON.stringify(a));
  playToEnd(a);
  playToEnd(copy);
  playToEnd(b);
  assert.deepEqual(a.score, b.score);
  assert.deepEqual(copy.score, a.score);
  const sum = summary(a);
  assert.ok(sum.motm && sum.players[0].length >= 11);
  assert.ok(sum.players[0].every((p) => p.rating >= 3 && p.rating <= 10));
  assert.ok(assistantHints(a).length > 0);
});

test('live FM match: tactics, team talk, subs and stats written to players', () => {
  const s = E.migrate(E.newGame({ seed: 314 }));
  E.setInstruction(s, 'press', 'high');
  E.setFormation(s, '4-2-3-1');
  assert.equal(s.teams.football.tactic.formation, '4-2-3-1');
  const m = E.startLive(s);
  assert.equal(m.engine, 'fm');
  E.livePlay(s, 200);
  assert.equal(m.clock, 45);
  E.liveTalk(s, 'encourage');
  assert.throws(() => E.liveTalk(s, 'praise'));
  E.setInstruction(s, 'mentality', 'attacking');
  assert.equal(m.teams[0].ins.mentality, 'attacking');
  E.livePlay(s, 'end');
  assert.ok(E.isFinal(m));
  const score = [m.us, m.them];
  E.finishLive(s);
  const t = s.teams.football;
  assert.deepEqual([t.last.us, t.last.them], score);
  assert.ok(t.last.report.players[0].length >= 11);
  const played = t.roster.filter((p) => p.stats?.apps === 1);
  assert.ok(played.length >= 11);
  assert.ok(played.every((p) => p.stats.ratingSum > 0));
});

test('a full season develops players and keeps squads valid', () => {
  const s = E.migrate(E.newGame({ seed: 2024 }));
  const t = s.teams.football;
  const young = t.roster[0];
  young.age = 18;
  young.potential = 92;
  const before = young.rating;
  E.training(s, 'football', 'intense');
  for (let i = 0; i < E.SEASON_WEEKS; i++) {
    if (s.pending) E.decide(s, 1);
    E.advance(s);
  }
  assert.equal(s.season, 2);
  assert.equal(t.results.length, 8);
  assert.ok(young.rating > before, young.rating + ' > ' + before);
  const apps = t.roster.reduce((a, p) => a + (p.history?.[0]?.apps || p.stats?.apps || 0), 0);
  assert.ok(apps >= E.SEASON_WEEKS * 11 * 0.7, apps + ' appearances'); // some players leave on free transfers
  assert.ok(t.roster.every((p) => abilityAt(p, 'GK') > 0));
});

test('tactic editing: slots, roles and opponent scouting', () => {
  const s = E.migrate(E.newGame({ seed: 8 }));
  const t = s.teams.football;
  const benchPlayer = t.roster.find((p) => !t.tactic.slots.some((x) => x.player === p.id));
  E.setSlotPlayer(s, 6, benchPlayer.id);
  assert.equal(t.tactic.slots[6].player, benchPlayer.id);
  E.setSlotRole(s, 10, 'tm', 'S');
  assert.deepEqual([t.tactic.slots[10].role, t.tactic.slots[10].duty], ['tm', 'S']);
  assert.throws(() => E.setInstruction(s, 'tempo', 'warp'));
  const preview = E.opponentPreview(s);
  assert.ok(preview.name && preview.key.length === 3 && FORMATIONS[preview.formation]);
});

test('training focus, individual work, new positions and set-piece takers', () => {
  const s = E.migrate(E.newGame({ seed: 515 }));
  const t = s.teams.football;
  assert.throws(() => E.setTrainingFocus(s, 'yoga'));
  E.setTrainingFocus(s, 'tactical');
  E.setFormation(s, '3-5-2');
  const fam = t.tactic.familiarity;
  const young = t.roster.find((p) => p.age <= 23) || t.roster[0];
  const target = Object.keys(E.FM.POSITIONS).find((k) => E.FM.familiarity(young, k) < 10 && k !== 'GK');
  E.setPlayerTraining(s, young.id, { focus: 'finishing', pos: target });
  const cap = t.roster[3];
  E.setTaker(s, 'captain', cap.id);
  E.setTaker(s, 'penalty', t.roster[10].id);
  for (let i = 0; i < 12; i++) {
    if (s.pending) E.decide(s, 1);
    E.advance(s);
  }
  assert.ok(t.tactic.familiarity >= Math.min(100, fam + 30), 'tactical focus doubles familiarity gain');
  assert.ok(E.FM.familiarity(young, target) > 9 || young.trainPos === null);
  if (s.pending) E.decide(s, 1);
  const m = E.startLive(s);
  assert.equal(m.teams[0].takers.penalty, t.roster[10].id);
  E.setTrainingFocus(s, 'setpieces');
  assert.equal(t.focus, 'setpieces');
});

test('press conference, player talks and pre-match team talk', () => {
  const s = E.migrate(E.newGame({ seed: 616 }));
  const press = E.pressConference(s);
  assert.equal(press.questions.length, 3);
  const q = press.questions[0];
  E.pressAnswer(s, q.id, q.answers[0].id);
  assert.throws(() => E.pressAnswer(s, q.id, q.answers[1].id));
  E.pressSkip(s);
  assert.equal(E.pressConference(s).done, true);
  const p = s.teams.football.roster[2];
  const r = E.talkToPlayer(s, p.id, 'motivate');
  assert.ok(r.text.includes(p.name));
  assert.throws(() => E.talkToPlayer(s, p.id, 'praise'), /yakın zamanda/);
  E.talkToPlayer(s, s.teams.football.roster[3].id, 'playingTime');
  assert.equal(s.teams.football.roster[3].promise.role, 'important');
  E.setPreTalk(s, 'encourage');
  if (s.pending) E.decide(s, 1);
  E.advance(s);
  assert.equal(s.week, 2);
  const m = E.startLive(s);
  E.livePreTalk(s, 'fire');
  assert.equal(m.teams[0].preTalkDone, true);
  assert.throws(() => E.livePreTalk(s, 'calm'));
});

test('engine records the actions of each minute for the 2D view', () => {
  const m = createMatch({ teams: [aiSquad('A', 66, 'tr1'), aiSquad('B', 64, 'tr2')], seed: 5 });
  playMinutes(m, 1);
  assert.ok(m.trace.length >= 5);
  for (const a of m.trace) {
    assert.ok([0, 1].includes(a.s) && a.z >= 0 && a.z <= 3 && a.k);
  }
  assert.deepEqual(JSON.parse(JSON.stringify(m.trace)), m.trace);
});
