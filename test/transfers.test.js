import test from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../src/engine.js';
const TR = E.TRANSFER;
const week = (s) => {
  if (s.pending) E.decide(s, 1);
  E.advance(s);
};
const target = (s, pred = () => true) =>
  s.market.find((p) => p.sport === 'football' && p.club !== 'Serbest' && p.importance !== 'key' && pred(p));
const generous = (d) => ({
  wage: d.demands.wage * 1.15,
  years: d.demands.years[0],
  signOn: d.demands.signOn,
  agentFee: d.demands.agentFee,
  release: d.demands.release,
  role: 'star',
});

test('windows open and close on the calendar', () => {
  const s = E.newGame({ seed: 11 });
  assert.equal(TR.windowState(s).open, true);
  assert.equal(TR.windowState(s).name, 'Yaz');
  s.week = 5;
  assert.equal(TR.windowState(s).open, false);
  assert.throws(() => E.transferBid(s, target(s).id, { fee: 5 }), /kapalı/);
  s.week = 9;
  assert.equal(TR.windowState(s).name, 'Kış');
});

test('full signing takes several weeks: bid, club reply, terms, medical', () => {
  const s = E.newGame({ seed: 21 });
  s.cash = 200;
  s.tw.budget.transfer = 150;
  s.tw.budget.wage = 5;
  const p = target(s);
  const d = E.transferBid(s, p.id, { fee: TR.askingPrice(s, p) * 1.1 });
  assert.equal(d.stage, 'club');
  assert.ok(!s.teams.football.roster.some((x) => x.id === p.id));
  week(s);
  assert.equal(d.stage, 'terms', d.history[0].text);
  const r = E.transferTerms(s, d.id, generous(d));
  assert.equal(r.status, 'accepted');
  const cash = s.cash;
  week(s);
  if (d.stage === 'medicalIssue') {
    E.medicalDecision(s, d.id, true);
    week(s);
  }
  assert.equal(d.stage, 'done', d.history[0].text);
  const signed = s.teams.football.roster.find((x) => x.id === p.id);
  assert.ok(signed && signed.promise.role === 'star');
  assert.ok(s.cash < cash);
});

test('lowball bids get rejected and clubs end talks', () => {
  const s = E.newGame({ seed: 31 });
  const p = target(s);
  const d = E.transferBid(s, p.id, { fee: TR.askingPrice(s, p) * 0.4 });
  week(s);
  assert.equal(d.stage, 'open');
  E.transferBid(s, p.id, { fee: TR.askingPrice(s, p) * 0.5 });
  week(s);
  assert.equal(d.stage, 'collapsed');
  assert.throws(() => E.transferBid(s, p.id, { fee: 999 }), /reddediyor/);
});

test('agents lose patience with poor personal terms', () => {
  const s = E.newGame({ seed: 41 });
  s.tw.budget.transfer = 200;
  s.cash = 300;
  const p = target(s);
  const d = E.transferBid(s, p.id, { fee: TR.askingPrice(s, p) * 1.3 });
  week(s);
  assert.equal(d.stage, 'terms');
  const poor = { wage: d.demands.wage * 0.5, years: 1, signOn: 0, agentFee: 0, role: 'backup' };
  E.transferTerms(s, d.id, poor);
  const second = E.transferTerms(s, d.id, poor);
  assert.equal(second.status, 'collapsed');
  assert.equal(d.stage, 'collapsed');
});

test('scouting narrows attribute ranges and is limited by staff', () => {
  const s = E.newGame({ seed: 51 });
  const [a, b] = s.market.filter((p) => p.sport === 'football');
  const before = TR.fuzzFor(s, a.id);
  E.scoutPlayer(s, a.id);
  assert.throws(() => E.scoutPlayer(s, b.id), /scout/i);
  week(s);
  week(s);
  assert.ok(TR.knowledge(s, a.id) > 60);
  assert.ok(TR.fuzzFor(s, a.id) < before);
});

test('selling: AI offers can be accepted or countered', () => {
  const s = E.newGame({ seed: 61 });
  const p = s.teams.football.roster[5];
  s.tw.incoming.push({ id: 'o-test', player: p.id, club: 'Atlantik FC', fee: 4, status: 'pending' });
  s.tw.incoming.push({
    id: 'o-test2',
    player: s.teams.football.roster[6].id,
    club: 'Tuna Spor',
    fee: 3,
    status: 'pending',
  });
  const cash = s.cash;
  E.incomingOffer(s, 'o-test', 'accept');
  assert.equal(s.cash, Math.round((cash + 4) * 1000) / 1000);
  assert.ok(!s.teams.football.roster.some((x) => x.id === p.id));
  E.incomingOffer(s, 'o-test2', 'counter', 110);
  week(s);
  assert.ok(['pending', 'withdrawn'].includes(s.tw.incoming.find((o) => o.id === 'o-test2').status));
});

test('expiring contracts leave for free unless renewed', () => {
  const s = E.newGame({ seed: 71 });
  const t = s.teams.football;
  t.roster.forEach((p) => (p.contract = 3));
  const [leaver, stayer] = [t.roster[12], t.roster[13]];
  leaver.contract = 1;
  stayer.contract = 1;
  s.tw.budget.wage = 9;
  const dem = TR.renewalDemand(s, stayer);
  const r = E.renewContract(s, stayer.id, { wage: dem.wage * 1.2, years: dem.years[0], role: 'important' });
  assert.equal(r.status, 'accepted');
  for (let i = 0; i < 18; i++) week(s);
  assert.equal(s.season, 2);
  assert.ok(!t.roster.some((p) => p.id === leaver.id));
  assert.ok(t.roster.some((p) => p.id === stayer.id));
  assert.ok(s.market.some((p) => p.id === leaver.id && p.club === 'Serbest'));
});

test('window close collapses unfinished deals and budgets reset each season', () => {
  const s = E.newGame({ seed: 81 });
  const p = target(s);
  s.week = 4;
  const d = E.transferBid(s, p.id, { fee: TR.askingPrice(s, p) * 0.9 });
  week(s);
  assert.equal(d.stage, 'collapsed');
  assert.equal(TR.windowState(s).open, false);
  const season = s.tw.budget.season;
  while (s.season === 1) week(s);
  assert.equal(s.tw.budget.season, season + 1);
});
