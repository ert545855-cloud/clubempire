import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../src/engine.js';
test('league fixtures: every opponent twice', () => {
  const m = new Map();
  for (let w = 1; w <= E.SEASON_WEEKS; w++) {
    const p = E.fixtures(w);
    assert.equal(new Set(p.flat()).size, 20);
    for (const a of p) {
      const k = [...a].sort((a, b) => a - b).join(':');
      m.set(k, (m.get(k) || 0) + 1);
    }
  }
  assert.equal(m.size, 190);
  assert.ok([...m.values()].every((x) => x === 2));
});
test('all four sports, financial accounting, season rollover', () => {
  const s = E.newGame({ seed: 7 });
  E.openBranch(s, 'esports');
  E.openBranch(s, 'volleyball');
  E.sponsor(s);
  const initial = s.cash;
  E.advance(s);
  assert.equal(s.week, 2);
  for (const t of Object.values(s.teams)) {
    assert.equal(t.table[0].p, 1);
    assert.ok(t.last);
  }
  assert.ok(Number.isFinite(s.cash));
  for (let i = 1; i < E.SEASON_WEEKS; i++) {
    if (s.pending) E.decide(s, 1);
    E.advance(s);
  }
  assert.equal(s.season, 2);
  assert.equal(s.week, 1);
  assert.equal(s.history[0].results.length, 4);
  assert.ok(s.cash !== initial);
});
test('construction finishes and invalid operations do not spend', () => {
  const s = E.newGame({ seed: 9 });
  E.invest(s, 'esports');
  assert.equal(s.projects[0].left, 3);
  const cash = s.cash;
  assert.throws(() => E.invest(s, 'esports'));
  assert.equal(s.cash, cash);
  for (let i = 0; i < 3; i++) E.advance(s);
  assert.equal(s.facilities.esports, 2);
  assert.equal(s.projects.length, 0);
});
test('reproducible and serializable career', () => {
  const a = E.newGame({ seed: 42 }),
    b = E.newGame({ seed: 42 });
  for (let i = 0; i < 10; i++) {
    if (a.pending) {
      E.decide(a, 1);
      E.decide(b, 1);
    }
    E.advance(a);
    E.advance(b);
  }
  assert.deepEqual(a, b);
  assert.deepEqual(JSON.parse(JSON.stringify(a)), a);
});
test('transfer and borrowing', () => {
  const s = E.newGame({ seed: 3 });
  const p = s.market.find((x) => x.sport === 'football'),
    cash = s.cash;
  E.sign(s, p.id);
  assert.equal(s.cash, Math.round((cash - p.value) * 1000) / 1000);
  assert.ok(s.teams.football.roster.some((x) => x.id === p.id));
  E.sell(s, 'football', p.id);
  assert.ok(!s.teams.football.roster.some((x) => x.id === p.id));
  E.loan(s, 5);
  assert.equal(s.debt, 30);
  E.repay(s);
  assert.equal(s.debt, 25);
});

test('old saves migrate and branch budgets / decisions work', () => {
  const s = E.migrate(E.newGame({ seed: 12 }));
  E.openBranch(s, 'handball');
  E.openBranch(s, 'moba');
  E.budget(s, 'handball', 2);
  assert.equal(s.budgets.handball, 2);
  for (let i = 0; i < 4; i++) E.advance(s);
  assert.ok(s.pending);
  assert.throws(() => E.advance(s));
  E.decide(s, 1);
  assert.equal(s.pending, null);
  E.advance(s);
  assert.equal(s.teams.moba.table[0].p, 5);
  assert.equal(s.teams.handball.table[0].p, 5);
});

test('live football persists and applies actual score once', () => {
  const s = E.migrate(E.newGame({ seed: 88 }));
  E.startLive(s);
  assert.throws(() => E.advance(s));
  for (let i = 0; i < 18; i++) E.liveStep(s, i < 9 ? 'attack' : 'defend');
  const m = structuredClone(s.live);
  assert.equal(m.minute, 90);
  E.finishLive(s);
  assert.equal(s.week, 2);
  assert.equal(s.teams.football.table[0].p, 1);
  assert.equal(s.teams.football.last.us, m.us);
  assert.equal(s.teams.football.last.them, m.them);
  assert.equal(s.live, null);
  assert.throws(() => E.finishLive(s));
});
test('shortlist, negotiation and one-time goals', () => {
  const s = E.migrate(E.newGame({ seed: 81 }));
  const p = s.market.find((x) => x.sport === 'football');
  E.toggleShortlist(s, p.id);
  assert.ok(s.shortlist.includes(p.id));
  assert.equal(E.negotiate(s, p.id, 100), true);
  assert.ok(s.teams.football.roster.some((x) => x.id === p.id));
  E.sponsor(s);
  const cash = s.cash;
  E.claim(s, 'sponsor');
  assert.equal(s.cash, cash + 1);
  assert.throws(() => E.claim(s, 'sponsor'));
});

test('all sports live matches count once and obey limits', () => {
  for (const id of ['basketball', 'handball', 'volleyball', 'esports', 'moba']) {
    const s = E.migrate(E.newGame({ seed: 83 }));
    if (!s.teams[id]) E.openBranch(s, id);
    const m = E.startLive(s, id);
    let n = 0;
    while (!E.isFinal(m) && n++ < 100) E.liveStep(s, 'attack');
    assert.ok(E.isFinal(m));
    const score = [m.us, m.them];
    E.finishLive(s);
    assert.equal(s.week, 2);
    assert.deepEqual([s.teams[id].last.us, s.teams[id].last.them], score);
    assert.equal(s.teams[id].table[0].p, 1);
  }
});
test('training and substitutions change state', () => {
  const s = E.migrate(E.newGame({ seed: 71 }));
  const t = s.teams.football;
  E.training(s, 'football', 'intense');
  assert.equal(t.training, 'intense');
  const m = E.startLive(s);
  const out = E.onPitch(m.teams[0])[3],
    bench = m.teams[0].players.filter((p) => p.status === 'bench');
  E.substitute(s, out.id, bench[0].id);
  assert.equal(s.live.substitutions.length, 1);
  assert.throws(() => E.substitute(s, out.id, bench[1].id));
});

test('contract negotiation counteroffer and exact wage, academy graduation', () => {
  const s = E.migrate(E.newGame({ seed: 123 }));
  const p = s.market.find((x) => x.sport === 'football');
  assert.equal(E.transferTalk(s, p.id, 85, 90, 1).status, 'counter');
  const cash = s.cash;
  assert.equal(E.transferTalk(s, p.id, 120, 125, 4).status, 'accepted');
  const signed = s.teams.football.roster.find((x) => x.id === p.id);
  assert.equal(signed.contract, 4);
  assert.ok(s.cash < cash);
  s.facilities.academy = 2;
  const youth = E.academyGraduate(s, 'football');
  assert.equal(youth.age, 17);
  assert.throws(() => E.academyGraduate(s, 'football'));
});
test('rival budgets persist and change during season', () => {
  const s = E.migrate(E.newGame({ seed: 39 }));
  for (let i = 0; i < 3; i++) E.advance(s);
  assert.ok(s.teams.football.table.slice(1).every((x) => Number.isFinite(x.budget)));
});

import { simulateShot } from '../src/physics.js';
test('shot uses goal plane, goalkeeper and width', () => {
  const a = simulateShot({ aim: 2.8, keeper: -2, reach: 0.6, lift: 2 });
  assert.equal(a.goal, true);
  const b = simulateShot({ aim: 0, keeper: 0, reach: 2, lift: 1 });
  assert.equal(b.outcome, 'save');
  const c = simulateShot({ aim: 12, lift: 2 });
  assert.equal(c.goal, false);
  assert.ok(a.path.length > 2);
  assert.equal(simulateShot({ side: 1, aim: 2.8, keeper: -2, reach: 0.6, lift: 2 }).goal, true);
});

import { lineup, phasePlay } from '../src/tactics.js';
test('formation positions and spatial passes', () => {
  for (const shape of ['4-3-3', '4-2-3-1', '3-5-2', '4-4-2']) assert.equal(lineup(shape).length, 11);
  const phase = phasePlay({ random: () => 0.7 });
  assert.ok(phase.passes > 0);
  assert.ok(phase.path.length > 2);
  const s = E.migrate(E.newGame({ seed: 2 }));
  E.startLive(s);
  E.setFormation(s, '3-5-2');
  E.liveStep(s, 'balanced');
  assert.equal(s.live.formation, '3-5-2');
  assert.ok(s.live.passes.reduce((a, b) => a + b, 0) + s.live.tackles.reduce((a, b) => a + b, 0) > 0);
});

test('commercial and personal accounts separate; cup and region', () => {
  const s = E.migrate(E.newGame({ seed: 123 }));
  const c = s.cash,
    p = s.empire.personal.cash;
  E.businessInvest(s, 'solar');
  assert.equal(s.cash, c - 8);
  E.personalBuy(s, 'car');
  assert.equal(s.empire.personal.cash, p - 0.15);
  assert.equal(s.cash, c - 8);
  E.setRegion(s, 'Avrupa');
  assert.equal(s.empire.region, 'Avrupa');
  E.preseasonCamp(s, 'football');
  assert.throws(() => E.preseasonCamp(s, 'football'));
  s.week = 5;
  assert.equal(E.cupAvailable(s, 'national'), true);
  E.playCup(s, 'national');
  assert.equal(s.empire.cups.length, 1);
  assert.throws(() => E.playCup(s, 'national'));
});
test('new sports live series and profiles', () => {
  const s = E.migrate(E.newGame({ seed: 55 }));
  E.openBranch(s, 'tennis');
  const p = s.teams.tennis.roster[0];
  assert.equal(E.profile(p, 'tennis').position, 'Sporcu');
  const m = E.startLive(s, 'tennis');
  while (!E.isFinal(m)) E.liveStep(s, 'balanced');
  E.finishLive(s);
  assert.equal(s.teams.tennis.table[0].p, 1);
});
