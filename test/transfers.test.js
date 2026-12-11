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
  s.week = 6;
  assert.equal(TR.windowState(s).open, false);
  assert.throws(() => E.transferBid(s, target(s).id, { fee: 5 }), /kapalı/);
  s.week = 19;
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
  assert.ok(s.ledger.some((l) => l.label.includes(p.name) && l.amount < 0));
  assert.ok(cash > 0);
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
  for (let i = 0; i < E.SEASON_WEEKS; i++) week(s);
  assert.equal(s.season, 2);
  assert.ok(!t.roster.some((p) => p.id === leaver.id));
  assert.ok(t.roster.some((p) => p.id === stayer.id));
  assert.ok(s.market.some((p) => p.id === leaver.id && p.club === 'Serbest'));
});

test('window close collapses unfinished deals and budgets reset each season', () => {
  const s = E.newGame({ seed: 81 });
  const p = target(s);
  s.week = 5;
  const d = E.transferBid(s, p.id, { fee: TR.askingPrice(s, p) * 0.9 });
  week(s);
  assert.equal(d.stage, 'collapsed');
  assert.equal(TR.windowState(s).open, false);
  const season = s.tw.budget.season;
  while (s.season === 1) week(s);
  assert.equal(s.tw.budget.season, season + 1);
});

test('loan in: club approval, playing-time promise, return at the end of the loan', () => {
  const s = E.newGame({ seed: 91 });
  s.tw.budget.wage = 9;
  const p =
    s.market.find((x) => x.sport === 'football' && x.club !== 'Serbest' && x.importance === 'backup') ||
    target(s);
  p.importance = 'backup';
  p.loanListed = true;
  const d = E.loanBid(s, p.id, { duration: 'half', wagePct: 100, fee: 0.2, role: 'important' });
  assert.equal(d.kind, 'loan');
  week(s);
  assert.equal(d.stage, 'player', d.history[0].text);
  const r = E.loanPlayer(s, d.id, 'star');
  assert.equal(r.status, 'accepted');
  week(s);
  const loaned = s.teams.football.roster.find((x) => x.id === p.id);
  assert.ok(loaned?.loan, d.history[0].text);
  assert.equal(loaned.wage, loaned.loan.fullWage);
  assert.throws(() => E.sell(s, 'football', p.id), /kiralık/);
  assert.throws(() => E.renewContract(s, p.id, { wage: 1, years: 2, role: 'star' }), /kiralık/);
  while (s.week <= 18 && s.teams.football.roster.some((x) => x.id === p.id)) week(s);
  assert.ok(!s.teams.football.roster.some((x) => x.id === p.id));
  assert.ok(s.news.some((n) => n.msg.includes(p.name) && n.msg.includes('döndü')));
});

test('loan in: key players are not loaned and options can be exercised', () => {
  const s = E.newGame({ seed: 92 });
  s.cash = 200;
  s.tw.budget = { ...s.tw.budget, transfer: 100, wage: 9 };
  const key = s.market.find((x) => x.sport === 'football' && x.club !== 'Serbest');
  key.importance = 'key';
  const d = E.loanBid(s, key.id, { duration: 'season', wagePct: 100, role: 'star' });
  week(s);
  assert.equal(d.stage, 'collapsed');
  const p = s.market.find((x) => x.sport === 'football' && x.club !== 'Serbest' && x.id !== key.id);
  p.importance = 'rotation';
  p.loanListed = true;
  const d2 = E.loanBid(s, p.id, {
    duration: 'season',
    wagePct: 100,
    fee: 0.5,
    option: TR.askingPrice(s, p) * 1.1,
    role: 'important',
  });
  week(s);
  assert.equal(d2.stage, 'player', d2.history[0].text);
  E.loanPlayer(s, d2.id, 'star');
  week(s);
  const cash = s.cash;
  E.loanOption(s, p.id);
  const signed = s.teams.football.roster.find((x) => x.id === p.id);
  assert.ok(signed && !signed.loan && signed.contract === 3);
  assert.ok(s.cash < cash);
});

test('loan out: player plays elsewhere, we share wages, he returns with experience', () => {
  const s = E.newGame({ seed: 93 });
  const p = s.teams.football.roster[15];
  p.age = 19;
  p.potential = 90;
  E.loanList(s, p.id);
  s.tw.incoming.push({
    id: 'lo1',
    kind: 'loan',
    player: p.id,
    club: 'Tuna Spor',
    duration: 'half',
    wagePct: 75,
    fee: 0.2,
    recall: true,
    level: 55,
    status: 'pending',
  });
  const cash = s.cash;
  E.incomingOffer(s, 'lo1', 'accept');
  assert.ok(!s.teams.football.roster.some((x) => x.id === p.id));
  assert.equal(s.tw.loanedOut.length, 1);
  assert.equal(s.cash, Math.round((cash + 0.2) * 1000) / 1000);
  assert.throws(() => E.loanRecall(s, p.id), /kış/);
  while (s.week <= 18) week(s);
  const back = s.teams.football.roster.find((x) => x.id === p.id);
  assert.ok(back, 'player returned');
  assert.equal(back.loanHistory[0].club, 'Tuna Spor');
  assert.ok(back.loanHistory[0].apps > 0);
  assert.equal(s.tw.loanedOut.length, 0);
});
