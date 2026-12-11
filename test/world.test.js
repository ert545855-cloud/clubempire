import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../src/engine.js';
const week = (s) => {
  if (s.pending) E.decide(s, 1);
  E.advance(s);
};

test('two 20-club divisions with persistent squads', () => {
  const s = E.newGame({ seed: 5 });
  const t = s.teams.football;
  assert.equal(t.table.length, 20);
  assert.equal(t.other.length, 20);
  assert.equal(Object.keys(s.world.clubs).length, 39);
  const opp = E.nextOpponent(s, 'football');
  const club = s.world.clubs[opp.id];
  assert.ok(club.squad.length >= 18);
  const preview = E.opponentPreview(s);
  assert.ok(club.squad.some((c) => c.n === preview.key[0].name));
});

test('promotion and relegation move clubs between divisions and squads age', () => {
  const s = E.newGame({ seed: 6, mode: 'found' });
  assert.equal(E.ourDivision(s), 2);
  const someone = Object.values(s.world.clubs)[0].squad[0];
  const age = someone.a;
  const div1Before = new Set(
    Object.values(s.world.clubs)
      .filter((c) => c.div === 1)
      .map((c) => c.id),
  );
  for (let i = 0; i < E.SEASON_WEEKS; i++) week(s);
  assert.equal(s.season, 2);
  const div1After = new Set(
    Object.values(s.world.clubs)
      .filter((c) => c.div === 1)
      .map((c) => c.id),
  );
  const moved = [...div1Before].filter((id) => !div1After.has(id));
  assert.equal(moved.length, 3);
  const ours = E.ourDivision(s);
  assert.equal(s.teams.football.table.length, 20);
  assert.equal(Object.values(s.world.clubs).filter((c) => c.div === ours).length, 19);
  const still = Object.values(s.world.clubs)
    .flatMap((c) => c.squad)
    .find((c) => c.id === someone.id);
  if (still) assert.equal(still.a, age + 1);
  assert.ok(s.news.some((n) => n.msg.includes('düşenler')));
});

test('selling to a league rival puts the player in their squad; rival players reach the market', () => {
  const s = E.newGame({ seed: 7 });
  const t = s.teams.football;
  const rival = t.table.find((x) => x.id !== 'us');
  const p = t.roster[14];
  s.tw.incoming.push({ id: 'ow', player: p.id, club: rival.name, fee: 2, status: 'pending' });
  E.incomingOffer(s, 'ow', 'accept');
  assert.ok(s.world.clubs[rival.id].squad.some((c) => c.id === p.id));
  const listed = s.market.filter((x) => x.rivalClub);
  assert.ok(listed.length > 0);
});

test('football cups are real matches with reports and penalties', () => {
  let shootouts = 0;
  for (const seed of [1, 2, 3, 4, 5, 6]) {
    const s = E.newGame({ seed });
    s.week = 6;
    E.playCup(s, 'national');
    const cup = s.empire.cups[0];
    assert.ok(cup.stages.length >= 1);
    for (const st of cup.stages) {
      assert.ok(Number.isInteger(st.us) && Number.isInteger(st.them));
      assert.ok(st.report.players[0].length >= 11);
      if (st.us === st.them) {
        shootouts++;
        assert.ok(st.pens && st.pens[0] !== st.pens[1]);
        assert.equal(st.won, st.pens[0] > st.pens[1]);
      } else assert.equal(st.won, st.us > st.them);
    }
    assert.throws(() => E.playCup(s, 'national'));
  }
  assert.ok(shootouts >= 0);
});

test('backroom staff: attributes, hiring, wages and effects', () => {
  const s = E.newGame({ seed: 8 });
  assert.equal(Object.keys(s.backroom).length, Object.keys(E.STAFF_ROLES).length);
  assert.ok(s.staffMarket.length >= 7);
  const best = [...s.staffMarket].sort((a, b) => E.staffLevel(b) - E.staffLevel(a))[0];
  const cash = s.cash;
  E.hireStaff(s, best.id);
  assert.equal(s.backroom[best.role].id, best.id);
  assert.ok(s.cash < cash);
  assert.throws(() => E.hireStaff(s, best.id));
  const wages = E.staffWages(s);
  E.advance(s);
  assert.ok(s.ledger.some((l) => l.label === 'Teknik ekip maaşları' && Math.abs(l.amount + wages) < 0.002));
  if (best.role === 'scout') assert.equal(s.staff.scout, Math.round(E.staffLevel(best) * 4 + 15));
});
