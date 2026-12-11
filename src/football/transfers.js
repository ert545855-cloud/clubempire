// FM-style transfer system: windows, board budgets, scouting knowledge, club negotiations answered the
// following week, personal terms with an agent who loses patience, medicals, rival hijacks, AI bids for
// your players, contract renewals, squad-role promises, instalments, add-ons, sell-on clauses and
// international breaks. Pure functions over the career state `s`; side effects go through `ctx`.
import {
  clamp,
  hashString,
  prng,
  ensureFootballer,
  fakeName,
  POSITIONS,
  bestPosition,
  familiarity,
} from './model.js';
import { marketValue, trainWeek } from './development.js';
import { SEASON_WEEKS, addToClub, removeFromClub } from './world.js';

export const WINDOWS = [
  { id: 'summer', name: 'Yaz', from: 1, to: 5 },
  { id: 'winter', name: 'Kış', from: 19, to: 21 },
];
export const INTERNATIONAL_BREAKS = [10, 24, 33];
const MID_SEASON = 18;
export const CLUBS = [
  'Atlantik FC',
  'Rhône Olimpik',
  'Adriyatik SK',
  'Kuzey Işıkları',
  'Tuna Spor',
  'Lizbon Denizcileri',
  'Balkan Yıldızı',
  'Nordik United',
  'İber Atletik',
  'Alp Kartalları',
  'Baltık 1911',
  'Ren Vadisi',
  'Karadeniz Gücü',
  'Kapadokya FK',
  'Pampa Juniors',
  'Sahra Yıldızları',
];
export const NATIONS = [
  'Türkiye',
  'Brezilya',
  'Portekiz',
  'Hırvatistan',
  'İsveç',
  'İspanya',
  'Fransa',
  'Sırbistan',
  'Arjantin',
  'Senegal',
];
const CALLUP = {
  Türkiye: 66,
  Brezilya: 76,
  Portekiz: 74,
  Hırvatistan: 71,
  İsveç: 69,
  İspanya: 76,
  Fransa: 77,
  Sırbistan: 69,
  Arjantin: 76,
  Senegal: 68,
};
export const ROLES_PROMISE = [
  ['star', 'Yıldız oyuncu', 0.75],
  ['important', 'Önemli oyuncu', 0.55],
  ['rotation', 'Rotasyon', 0.3],
  ['backup', 'Yedek', 0.1],
  ['youth', 'Gelişim oyuncusu', 0.05],
];
const IMPORTANCE = {
  key: ['Kilit oyuncu', 1.8],
  first: ['İlk 11', 1.35],
  rotation: ['Rotasyon', 1.1],
  backup: ['Yedek', 0.9],
};
export const importanceLabel = (k) => IMPORTANCE[k]?.[0] || '';
const r3 = (n) => Math.round(n * 1000) / 1000;
const weekIndex = (s) => s.season * 100 + s.week;

// ---- setup ----------------------------------------------------------------------------------------
export function nationOf(p) {
  if (p.nation) return p.nation;
  const h = hashString(p.id + ':nat') % 100;
  return h < 55 ? 'Türkiye' : NATIONS[1 + (h % (NATIONS.length - 1))];
}
export function hiddenTraits(p) {
  const r = prng(hashString(p.id + ':traits'));
  return {
    ambition: 4 + Math.floor(r() * 17),
    loyalty: 3 + Math.floor(r() * 18),
    professionalism: 4 + Math.floor(r() * 17),
    injury: 1 + Math.floor(r() * 16),
  };
}
/** Adds owner club, contract, importance, nationality and hidden traits to a market player. */
export function marketMeta(p, freeAgent = false) {
  const r = prng(hashString(p.id + ':club'));
  p.nation ??= nationOf(p);
  p.traits ??= hiddenTraits(p);
  p.club ??= freeAgent ? 'Serbest' : CLUBS[Math.floor(r() * CLUBS.length)];
  p.contract = freeAgent ? 0 : (p.contractLeft ?? 1 + Math.floor(r() * 4));
  p.importance ??= freeAgent
    ? 'backup'
    : p.rating >= 78
      ? 'key'
      : p.rating >= 70
        ? r() < 0.6
          ? 'first'
          : 'key'
        : r() < 0.5
          ? 'first'
          : r() < 0.6
            ? 'rotation'
            : 'backup';
  p.loanListed ??= !freeAgent && (p.age <= 22 || ['backup', 'rotation'].includes(p.importance)) && r() < 0.5;
  p.value = marketValue(p);
  return p;
}
export function initTransfers(s) {
  s.tw ??= {};
  const t = s.tw;
  t.deals ??= [];
  t.incoming ??= [];
  t.scouting ??= [];
  t.know ??= {};
  t.payables ??= [];
  t.blocked ??= {};
  t.log ??= [];
  t.seq ??= 1;
  t.loanedOut ??= [];
  if (!t.budget || t.budget.season !== s.season) setSeasonBudget(s);
  for (const p of s.teams.football?.roster || []) {
    p.nation ??= nationOf(p);
    p.traits ??= hiddenTraits(p);
  }
  return t;
}
export function footballWages(s) {
  return r3((s.teams.football?.roster || []).reduce((a, p) => a + p.wage, 0));
}
export function setSeasonBudget(s) {
  const transfer = Math.max(1, Math.round((s.cash * 0.4 - s.debt * 0.15 + s.reputation * 0.05) * 10) / 10);
  s.tw.budget = { season: s.season, transfer, wage: r3(footballWages(s) * 1.15), requested: false };
}

// ---- windows ------------------------------------------------------------------------------------
export function windowState(s) {
  const w = WINDOWS.find((x) => s.week >= x.from && s.week <= x.to);
  if (w) return { open: true, ...w, weeksLeft: w.to - s.week + 1 };
  const next = WINDOWS.find((x) => x.from > s.week) || WINDOWS[0];
  return {
    open: false,
    ...next,
    opensIn: next.from > s.week ? next.from - s.week : SEASON_WEEKS - s.week + next.from,
  };
}
const requireWindow = (s) => {
  if (!windowState(s).open)
    throw Error(
      'Transfer dönemi kapalı. Bu dönemde yalnızca scout çalışması ve sözleşme yenileme yapılabilir.',
    );
};

// ---- scouting -----------------------------------------------------------------------------------
export const scoutSlots = (s) => 1 + Math.floor(Math.max(0, s.staff.scout - 55) / 12);
export const knowledge = (s, id) => Math.round(s.tw?.know?.[id] ?? 20);
export const fuzzFor = (s, id) => Math.max(0, Math.round((100 - knowledge(s, id)) / 14));
export function assignScout(s, id) {
  const t = initTransfers(s);
  if (!s.market.some((p) => p.id === id)) throw Error('Oyuncu bulunamadı.');
  if (t.scouting.some((x) => x.id === id)) throw Error('Bu oyuncu zaten izleniyor.');
  if (knowledge(s, id) >= 100) throw Error('Scout raporu zaten tam.');
  if (t.scouting.length >= scoutSlots(s))
    throw Error(
      'Boş scout yok (' + scoutSlots(s) + ' kişilik ekip). Scout ekibini Yönetim ekranından geliştir.',
    );
  t.scouting.push({ id, since: weekIndex(s) });
}
export const cancelScout = (s, id) => (initTransfers(s).scouting = s.tw.scouting.filter((x) => x.id !== id));
export function recommendation(s, p) {
  const team = s.teams.football;
  const pos = bestPosition(p);
  const peers = (team?.roster || []).filter((x) => familiarity(x, pos) >= 15).map((x) => x.rating);
  const best = peers.length ? Math.max(...peers) : 45;
  const d = p.rating - best;
  return d >= 5
    ? ['A', 'İlk 11 için ciddi takviye']
    : d >= 0
      ? ['B', 'İlk 11 rekabetine girer']
      : d >= -6
        ? ['C', 'Rotasyon oyuncusu']
        : ['D', 'Kadroya katkısı sınırlı'];
}

// ---- valuation ----------------------------------------------------------------------------------
export function interest(s, p) {
  const ourLevel = s.teams.football?.tactic
    ? s.teams.football.roster.reduce((a, x) => a + x.rating, 0) / s.teams.football.roster.length
    : 60;
  const amb = p.traits?.ambition ?? 10;
  const v =
    55 +
    (s.reputation - 50) * 0.7 -
    (p.rating - ourLevel) * 2.2 * (amb / 10) +
    (s.empire?.division === 1 ? 6 : 0) -
    (p.age > 30 ? -8 : 0);
  return Math.round(clamp(v, 0, 100));
}
export const interestLabel = (v) =>
  v >= 70
    ? 'Çok istekli'
    : v >= 50
      ? 'İlgili'
      : v >= 30
        ? 'Kararsız'
        : v >= 15
          ? 'İsteksiz'
          : 'Gelmek istemiyor';
export function askingPrice(s, p, deal = null) {
  if (p.club === 'Serbest') return 0;
  const contract = p.contract <= 1 ? 0.72 : p.contract === 2 ? 0.95 : p.contract === 3 ? 1.1 : 1.22;
  const w = windowState(s);
  const deadline = w.open && w.weeksLeft === 1 ? 1.06 : 1;
  const rival = deal?.rival ? 1.08 : 1;
  return r3(p.value * IMPORTANCE[p.importance][1] * contract * deadline * rival);
}
const UPFRONT = { 0: 1, 1: 0.7, 2: 0.5, 3: 0.4 };
export function bidValue(s, p, bid) {
  const fee = Number(bid.fee) || 0,
    upfront = fee * UPFRONT[bid.installments || 0];
  const swap = bid.swap ? s.teams.football.roster.find((x) => x.id === bid.swap) : null;
  const swapV = swap ? swap.value * (swap.rating >= p.rating - 8 ? 0.8 : 0.35) : 0;
  return r3(
    upfront +
      (fee - upfront) * 0.85 +
      (Number(bid.addOn) || 0) * 0.35 +
      ((Number(bid.sellOn) || 0) / 100) * p.value * 0.6 +
      swapV,
  );
}

// ---- making offers ------------------------------------------------------------------------------
function log(s, deal, text) {
  deal.history.unshift({ season: s.season, week: s.week, text });
}
export const activeDeal = (s, id) =>
  s.tw?.deals.find((d) => d.player === id && !['done', 'collapsed'].includes(d.stage));
export function makeBid(s, id, bid) {
  const t = initTransfers(s);
  requireWindow(s);
  const p = s.market.find((x) => x.id === id);
  if (!p) throw Error('Oyuncu bulunamadı.');
  if (t.blocked[id] === windowKey(s))
    throw Error(p.club + ' bu dönem ' + p.name + ' için görüşmeyi reddediyor.');
  const fee = r3(Number(bid.fee));
  if (p.club !== 'Serbest' && (!Number.isFinite(fee) || fee <= 0)) throw Error('Geçerli bir bonservis gir.');
  const upfront = r3(fee * UPFRONT[bid.installments || 0]);
  if (upfront > remainingTransfer(s))
    throw Error('Peşinat transfer bütçesini aşıyor (kalan ' + remainingTransfer(s) + ' Mn €).');
  if (bid.swap && !s.teams.football.roster.some((x) => x.id === bid.swap))
    throw Error('Takas oyuncusu bulunamadı.');
  let deal = activeDeal(s, id);
  const clean = {
    fee,
    installments: Number(bid.installments) || 0,
    addOn: Number(bid.addOn) || 0,
    sellOn: Number(bid.sellOn) || 0,
    swap: bid.swap || null,
  };
  if (deal) {
    if (!['counter', 'open'].includes(deal.stage) && !(deal.rival && deal.stage !== 'medical'))
      throw Error('Bu görüşme şu anda yeni teklif kabul etmiyor.');
  } else {
    deal = {
      id: 'd' + t.seq++,
      player: id,
      club: p.club,
      stage: 'open',
      attempts: 0,
      patience: 3,
      history: [],
      bid: null,
      counter: null,
      terms: null,
      demands: null,
      rival: null,
      started: weekIndex(s),
    };
    t.deals.unshift(deal);
  }
  deal.bid = clean;
  if (p.club === 'Serbest') {
    deal.stage = 'terms';
    deal.demands = termsDemand(s, p, deal);
    log(s, deal, 'Serbest oyuncu: bonservis yok, doğrudan menajerle görüşülüyor.');
    return deal;
  }
  deal.stage = 'club';
  log(
    s,
    deal,
    p.club +
      ' kulübüne ' +
      fee +
      ' Mn € teklif yapıldı' +
      (clean.installments ? ' (' + clean.installments + ' sezona taksitli)' : '') +
      (clean.swap ? ' + takas' : '') +
      '. Yanıt gelecek hafta.',
  );
  return deal;
}
const windowKey = (s) => s.season + ':' + (windowState(s).id || '');
export function withdraw(s, dealId) {
  const d = s.tw.deals.find((x) => x.id === dealId);
  if (!d || ['done', 'collapsed'].includes(d.stage)) throw Error('Görüşme bulunamadı.');
  d.stage = 'collapsed';
  log(s, d, 'Görüşmeden çekildin.');
}
export function acceptCounter(s, dealId) {
  const d = s.tw.deals.find((x) => x.id === dealId);
  if (!d || d.stage !== 'counter') throw Error('Kabul edilecek karşı teklif yok.');
  requireWindow(s);
  if (d.kind === 'loan') {
    d.loan.wagePct = d.counter.wagePct;
    d.stage = 'player';
    log(s, d, 'Kulübün maaş şartını kabul ettin. Şimdi oyuncuyu ikna etmelisin.');
    return;
  }
  const fee = d.counter.fee,
    upfront = r3(fee * UPFRONT[d.counter.installments ?? d.bid.installments]);
  if (upfront > remainingTransfer(s)) throw Error('Karşı teklifin peşinatı bütçeyi aşıyor.');
  d.bid = {
    ...d.bid,
    fee,
    installments: d.counter.installments ?? d.bid.installments,
    sellOn: d.counter.sellOn ?? d.bid.sellOn,
  };
  d.stage = 'terms';
  d.demands = termsDemand(
    s,
    s.market.find((x) => x.id === d.player),
    d,
  );
  log(s, d, 'Kulübün şartlarını kabul ettin. Şimdi menajerle kişisel şartlar konuşulacak.');
}

// ---- club decision (resolved at the end of the week) -------------------------------------------
function clubDecision(s, d, ctx) {
  if (d.kind === 'loan') return loanDecision(s, d, ctx);
  const p = s.market.find((x) => x.id === d.player);
  if (!p) return collapse(s, d, 'Oyuncu artık piyasada değil.', ctx);
  const asking = askingPrice(s, p, d),
    value = bidValue(s, p, d.bid),
    ratio = value / Math.max(0.01, asking);
  const need = p.importance === 'key' ? 1.2 : 1;
  if (ratio >= need) {
    d.stage = 'terms';
    d.demands = termsDemand(s, p, d);
    log(s, d, p.club + ' teklifi kabul etti! Menajerle kişisel şartları görüşebilirsin.');
    ctx.news(p.club + ', ' + p.name + ' için teklifimizi kabul etti.');
    return;
  }
  if (ratio >= need * 0.85) {
    const fee = r3(
      Math.max(
        d.bid.fee,
        (asking * need - (value - d.bid.fee * UPFRONT[d.bid.installments])) / UPFRONT[d.bid.installments],
      ) *
        (1 + ctx.rnd() * 0.06),
    );
    const variant = ctx.rnd();
    d.counter =
      variant < 0.35 && d.bid.installments
        ? {
            fee: r3(fee * 0.94),
            installments: Math.max(0, d.bid.installments - 1),
            sellOn: d.bid.sellOn,
            text: 'daha fazla peşinat ve ' + r3(fee * 0.94) + ' Mn €',
          }
        : variant < 0.6 && !d.bid.sellOn
          ? {
              fee: r3(fee * 0.95),
              installments: d.bid.installments,
              sellOn: 15,
              text: r3(fee * 0.95) + ' Mn € ve %15 sonraki satıştan pay',
            }
          : { fee, installments: d.bid.installments, sellOn: d.bid.sellOn, text: fee + ' Mn €' };
    d.stage = 'counter';
    log(s, d, p.club + ' karşı teklif verdi: ' + d.counter.text + '.');
    return;
  }
  d.attempts += ratio < 0.6 ? 2 : 1;
  if (d.attempts >= 3) {
    s.tw.blocked[p.id] = windowKey(s);
    return collapse(s, d, p.club + ' tekliflerimizi ciddiye almadı ve görüşmeleri kesti.', ctx);
  }
  d.stage = 'open';
  log(
    s,
    d,
    ratio < 0.6
      ? p.club + ' teklifi hakaret olarak gördü. Bir hata daha yaparsan görüşmeyi keser.'
      : p.club + ' teklifi reddetti. Kalan deneme: ' + (3 - d.attempts) + '.',
  );
}
function collapse(s, d, why, ctx) {
  d.stage = 'collapsed';
  log(s, d, why);
  ctx?.news(why);
}

// ---- personal terms ------------------------------------------------------------------------------
export function expectedRole(s, p) {
  const team = s.teams.football,
    pos = bestPosition(p);
  const peers = (team?.roster || [])
    .filter((x) => x.id !== p.id && familiarity(x, pos) >= 15)
    .map((x) => x.rating)
    .sort((a, b) => b - a);
  const rank = peers.filter((v) => v > p.rating).length;
  const starters = ['DC', 'MC', 'ST'].includes(pos) ? 2 : 1;
  return rank === 0 && p.rating >= (peers[0] || 0) + 4
    ? 'star'
    : rank < starters
      ? 'important'
      : rank < starters + 1
        ? 'rotation'
        : p.age <= 20
          ? 'youth'
          : 'backup';
}
const ROLE_ORDER = ['youth', 'backup', 'rotation', 'important', 'star'];
export function termsDemand(s, p, deal) {
  const int = interest(s, p),
    base = Math.max(p.wage, (p.rating * p.rating) / 170000);
  const role = expectedRole(s, p);
  const wage = r3(base * (1.12 + (60 - int) / 160) * (p.traits?.ambition > 14 ? 1.08 : 1));
  const years = p.age < 23 ? [4, 5] : p.age < 30 ? [3, 4] : [2, 3];
  return {
    wage,
    years,
    signOn: r3(wage * 6),
    agentFee: r3(Math.max(0.05, (deal?.bid?.fee || p.value * 0.4) * 0.07)),
    role,
    release: (p.traits?.ambition ?? 10) >= 14 ? r3(p.value * 2.5) : null,
    interest: int,
  };
}
function termsScore(s, p, d, terms) {
  const dem = d.demands;
  const roleDelta = ROLE_ORDER.indexOf(terms.role) - ROLE_ORDER.indexOf(dem.role);
  let sc =
    0.55 * Math.min(1.25, terms.wage / dem.wage) +
    0.15 * Math.min(1, (terms.signOn || 0) / Math.max(0.001, dem.signOn)) +
    0.15 * Math.min(1, (terms.agentFee || 0) / Math.max(0.001, dem.agentFee)) +
    0.15 * (terms.years >= dem.years[0] && terms.years <= dem.years[1] ? 1 : 0.7) +
    roleDelta * 0.07;
  if (dem.release && (!terms.release || terms.release > dem.release * 1.2)) sc -= 0.08;
  if (dem.interest < 15) sc -= 0.3;
  return sc;
}
export function offerTerms(s, dealId, terms) {
  const d = s.tw.deals.find((x) => x.id === dealId);
  if (!d || d.stage !== 'terms' || d.kind === 'loan') throw Error('Kişisel şart görüşmesi yok.');
  requireWindow(s);
  const p = s.market.find((x) => x.id === d.player);
  const clean = {
    wage: r3(Number(terms.wage)),
    years: Number(terms.years),
    signOn: r3(Number(terms.signOn) || 0),
    agentFee: r3(Number(terms.agentFee) || 0),
    release: terms.release ? r3(Number(terms.release)) : null,
    role: terms.role,
  };
  if (
    !(clean.wage > 0) ||
    ![1, 2, 3, 4, 5].includes(clean.years) ||
    !ROLES_PROMISE.some(([k]) => k === clean.role)
  )
    throw Error('Sözleşme şartları eksik.');
  if (footballWages(s) + clean.wage > s.tw.budget.wage)
    throw Error(
      'Maaş bütçesi yetersiz: haftalık ' + r3(s.tw.budget.wage - footballWages(s)) + ' Mn € boşluk var.',
    );
  const extra = clean.signOn + clean.agentFee;
  if (extra > remainingTransfer(s) - r3(d.bid.fee * UPFRONT[d.bid.installments]))
    throw Error('İmza ve menajer ücretleri transfer bütçesini aşıyor.');
  d.terms = clean;
  const sc = termsScore(s, p, d, clean);
  if (sc >= 1) {
    d.stage = 'medical';
    log(s, d, 'Menajer şartları kabul etti. Sağlık kontrolü bu hafta yapılacak.');
    return { status: 'accepted' };
  }
  if (sc >= 0.94) {
    d.stage = 'agent';
    d.agentScore = sc;
    log(s, d, 'Menajer teklifi oyuncuyla konuşacak; yanıt gelecek hafta.');
    return { status: 'thinking' };
  }
  d.patience -= sc < 0.75 ? 2 : 1;
  if (d.patience <= 0) {
    collapse(s, d, 'Menajer görüşmeleri bıraktı: ' + p.name + ' başka seçenekleri değerlendirecek.');
    return { status: 'collapsed' };
  }
  const tip =
    clean.wage < d.demands.wage
      ? 'maaş en az ' + d.demands.wage + ' Mn €/hafta olmalı'
      : ROLE_ORDER.indexOf(clean.role) < ROLE_ORDER.indexOf(d.demands.role)
        ? 'oyuncu daha büyük bir rol bekliyor'
        : clean.agentFee < d.demands.agentFee
          ? 'menajer ücreti düşük'
          : 'imza parası ve süre konusunda esneklik bekleniyor';
  log(s, d, 'Menajer teklifi yetersiz buldu: ' + tip + '. Sabrı: ' + d.patience + '/3.');
  return { status: 'counter', tip };
}

// ---- completion ------------------------------------------------------------------------------------
function complete(s, d, ctx) {
  if (d.kind === 'loan') return completeLoan(s, d, ctx);
  const p = s.market.find((x) => x.id === d.player);
  const team = s.teams.football;
  if (!p || !team) return collapse(s, d, 'Transfer tamamlanamadı.', ctx);
  if (team.roster.length >= 25)
    return collapse(s, d, 'Kadro 25 kişi sınırında; ' + p.name + ' kaydedilemedi.', ctx);
  const upfront = r3(d.bid.fee * UPFRONT[d.bid.installments]);
  const total = r3(upfront + d.terms.signOn + d.terms.agentFee);
  if (s.cash < total)
    return collapse(s, d, 'Kasa yetersiz olduğu için ' + p.name + ' transferi son anda çöktü.', ctx);
  if (upfront) ctx.ledger(p.name + ' bonservisi (' + p.club + ')', -upfront);
  if (d.terms.signOn) ctx.ledger(p.name + ' imza parası', -d.terms.signOn);
  if (d.terms.agentFee) ctx.ledger(p.name + ' menajer ücreti', -d.terms.agentFee);
  s.tw.budget.transfer = r3(s.tw.budget.transfer - total);
  const rest = r3(d.bid.fee - upfront);
  for (let i = 1; i <= d.bid.installments && rest > 0; i++)
    s.tw.payables.push({
      season: s.season + i,
      club: p.club,
      amount: r3(rest / d.bid.installments),
      label: p.name + ' taksiti',
    });
  if (d.bid.swap) {
    const sw = team.roster.find((x) => x.id === d.bid.swap);
    if (sw) {
      team.roster = team.roster.filter((x) => x.id !== sw.id);
      ctx.news(sw.name + ' takasın parçası olarak ' + p.club + ' kulübüne gitti.');
    }
  }
  const signed = {
    ...p,
    contract: d.terms.years,
    wage: d.terms.wage,
    release: d.terms.release,
    promise: { role: d.terms.role, season: s.season, broken: false },
    sellOn: d.bid.sellOn ? { club: p.club, pct: d.bid.sellOn, fee: d.bid.fee } : null,
    addOn: d.bid.addOn ? { club: p.club, amount: d.bid.addOn } : null,
    fitness: 92,
    injury: d.medicalRisk ? 1 : 0,
    morale: 80,
    joined: { season: s.season, week: s.week, fee: d.bid.fee, from: p.club },
  };
  delete signed.importance;
  delete signed.club;
  team.roster.push(signed);
  if (p.rivalClub && s.world) removeFromClub(s.world, p.club, p.id);
  delete signed.rivalClub;
  s.market = s.market.filter((x) => x.id !== p.id);
  s.shortlist = (s.shortlist || []).filter((x) => x !== p.id);
  d.stage = 'done';
  log(s, d, p.name + ' resmen kulübümüzde! ' + d.terms.years + ' yıllık sözleşme imzalandı.');
  ctx.news(
    'Resmi: ' +
      p.name +
      ' ' +
      (d.bid.fee ? d.bid.fee + ' Mn € bonservisle' : 'serbest oyuncu olarak') +
      ' ' +
      s.club +
      "'a katıldı.",
  );
}

// ---- selling --------------------------------------------------------------------------------------
export function respondIncoming(s, offerId, action, askPct = 0) {
  const t = initTransfers(s),
    o = t.incoming.find((x) => x.id === offerId);
  if (!o || o.status !== 'pending') throw Error('Teklif artık geçerli değil.');
  const team = s.teams.football,
    p = team.roster.find((x) => x.id === o.player);
  if (!p) throw Error('Oyuncu kadroda değil.');
  if (o.kind === 'loan' && action === 'accept') {
    requireWindow(s);
    loanOut(s, p, o);
    return { status: 'loaned' };
  }
  if (o.kind === 'loan' && action === 'counter') throw Error('Kiralık tekliflerinde pazarlık yapılmaz.');
  if (action === 'reject') {
    o.status = 'rejected';
    if (p.wantsOut || (p.traits?.ambition ?? 10) >= 15) p.morale = clamp((p.morale ?? 70) - 12, 10, 100);
    return { status: 'rejected' };
  }
  if (action === 'counter') {
    if (![110, 125, 150].includes(askPct)) throw Error('Geçersiz karşı teklif.');
    o.status = 'countered';
    o.ask = r3(o.fee * (askPct / 100));
    return { status: 'countered' };
  }
  requireWindow(s);
  return { status: 'sold', fee: sellPlayer(s, p, o.club, o.fee, o) };
}
export function sellPlayer(s, p, club, fee, o = null, ctx = null) {
  const team = s.teams.football;
  if (p.loan) throw Error(p.name + ' kiralık oyuncu; satılamaz.');
  if (team.roster.length <= 16) throw Error('Kadroda en az 16 oyuncu kalmalı.');
  team.roster = team.roster.filter((x) => x.id !== p.id);
  if (o) o.status = 'accepted';
  const cut = p.sellOn ? r3(Math.max(0, fee - p.sellOn.fee) * (p.sellOn.pct / 100)) : 0;
  const add = (l, a) => {
    s.cash = r3(s.cash + a);
    s.ledger.unshift({ season: s.season, week: s.week, label: l, amount: r3(a) });
  };
  if (s.world) addToClub(s.world, club, p);
  add(p.name + ' satışı (' + club + ')', fee);
  if (cut) add(p.name + ' sonraki satıştan pay (' + p.sellOn.club + ')', -cut);
  s.tw.budget.transfer = r3(s.tw.budget.transfer + fee * 0.5);
  s.news.unshift({
    season: s.season,
    week: s.week,
    msg: p.name + ', ' + fee + ' Mn € bedelle ' + club + ' kulübüne satıldı.',
  });
  for (const t of s.tw.incoming) if (t.player === p.id && t.status === 'pending') t.status = 'expired';
  return fee;
}
export function toggleTransferList(s, id) {
  const p = s.teams.football?.roster.find((x) => x.id === id);
  if (!p) throw Error('Oyuncu bulunamadı.');
  if (p.loan) throw Error('Kiralık oyuncu transfer listesine konamaz.');
  p.listed = !p.listed;
  if (p.listed) p.morale = clamp((p.morale ?? 70) - (p.wantsOut ? -10 : 8), 10, 100);
  return p.listed;
}

// ---- contracts --------------------------------------------------------------------------------------
export function renewalDemand(s, p) {
  const base = (p.rating * p.rating) / 170000;
  const unhappy = (p.morale ?? 70) < 50 || p.promise?.broken;
  return {
    wage: r3(
      Math.max(
        p.wage * 1.05,
        base * (1.08 + (unhappy ? 0.25 : 0) + ((p.traits?.ambition ?? 10) > 14 ? 0.08 : 0)),
      ),
    ),
    years: p.age < 24 ? [3, 5] : p.age < 31 ? [2, 4] : [1, 2],
    role: expectedRole(s, p),
    refuses: p.wantsOut && (p.traits?.loyalty ?? 10) < 12,
  };
}
export function renewContract(s, id, terms) {
  const p = s.teams.football?.roster.find((x) => x.id === id);
  if (!p) throw Error('Oyuncu bulunamadı.');
  if (p.loan) throw Error(p.name + ' kiralık oyuncu; sözleşmesi ' + p.loan.from + ' kulübünde.');
  initTransfers(s);
  if (p.renewTalks?.season === s.season && p.renewTalks.patience <= 0)
    throw Error(p.name + ' bu sezon sözleşme konuşmak istemiyor.');
  p.renewTalks = p.renewTalks?.season === s.season ? p.renewTalks : { season: s.season, patience: 3 };
  const dem = renewalDemand(s, p);
  if (dem.refuses) {
    p.renewTalks.patience = 0;
    throw Error(p.name + ' kulüpten ayrılmak istiyor ve yeni sözleşmeyi reddetti.');
  }
  const wage = r3(Number(terms.wage)),
    years = Number(terms.years);
  if (footballWages(s) - p.wage + wage > s.tw.budget.wage)
    throw Error('Maaş bütçesi bu artışı karşılamıyor.');
  const roleDelta = ROLE_ORDER.indexOf(terms.role) - ROLE_ORDER.indexOf(dem.role);
  const sc =
    0.75 * Math.min(1.2, wage / dem.wage) +
    0.2 * (years >= dem.years[0] && years <= dem.years[1] ? 1 : 0.75) +
    roleDelta * 0.07 +
    0.05;
  if (sc >= 1) {
    p.wage = wage;
    p.contract = years;
    p.promise = { role: terms.role, season: s.season, broken: false };
    p.morale = clamp((p.morale ?? 70) + 8, 10, 100);
    p.renewTalks = null;
    s.news.unshift({
      season: s.season,
      week: s.week,
      msg: p.name + ' sözleşmesini ' + years + ' yıl uzattı.',
    });
    return { status: 'accepted' };
  }
  p.renewTalks.patience -= sc < 0.8 ? 2 : 1;
  return { status: p.renewTalks.patience <= 0 ? 'collapsed' : 'counter', demand: dem };
}

// ---- budget -------------------------------------------------------------------------------------
export const committed = (s) =>
  r3(
    s.tw.deals
      .filter((d) => ['terms', 'agent', 'medical', 'player'].includes(d.stage))
      .reduce((a, d) => a + (d.kind === 'loan' ? d.loan.fee : d.bid.fee * UPFRONT[d.bid.installments]), 0),
  );
export const remainingTransfer = (s) => r3(s.tw.budget.transfer - committed(s));
export function shiftBudget(s, dir) {
  const b = initTransfers(s).budget;
  if (dir === 'toWage') {
    if (b.transfer < 1) throw Error('Transfer bütçesi yetersiz.');
    b.transfer = r3(b.transfer - 1);
    b.wage = r3(b.wage + 0.04);
  } else {
    if (b.wage - 0.04 < footballWages(s)) throw Error('Maaş bütçesi mevcut maaşların altına inemez.');
    b.wage = r3(b.wage - 0.04);
    b.transfer = r3(b.transfer + 0.8);
  }
}
export function boardRequest(s, rnd) {
  const b = initTransfers(s).budget;
  if (b.requested) throw Error('Yönetim bu sezon ek bütçe talebini zaten değerlendirdi.');
  b.requested = true;
  if (rnd() < s.support / 110) {
    const add = r3(Math.max(1, b.transfer * 0.25));
    b.transfer = r3(b.transfer + add);
    return { ok: true, add };
  }
  s.support = clamp(s.support - 2, 0, 100);
  return { ok: false };
}

// ---- weekly processing ----------------------------------------------------------------------------
/** Runs at the end of every week, before the week counter advances. */
export function transferWeek(s, ctx) {
  const t = initTransfers(s);
  const w = windowState(s);
  const team = s.teams.football;
  if (!team) return;
  // Scouting
  for (const a of [...t.scouting]) {
    const gain = Math.max(15, 25 + (s.staff.scout - 60) * 0.6);
    t.know[a.id] = Math.min(100, knowledge(s, a.id) + gain);
    ctx.ledger('Scout seyahat gideri', -0.02);
    const p = s.market.find((x) => x.id === a.id);
    if (!p) cancelScout(s, a.id);
    else if (t.know[a.id] >= 100) {
      cancelScout(s, a.id);
      const [grade, text] = recommendation(s, p);
      ctx.news('Scout raporu hazır: ' + p.name + ' — not ' + grade + ' (' + text + ').');
    }
  }
  // Deals waiting for an answer
  for (const d of t.deals) {
    if (d.stage === 'club') clubDecision(s, d, ctx);
    else if (d.stage === 'agent') {
      if ((d.agentScore || 0) + ctx.rnd() * 0.08 >= 1) {
        d.stage = 'medical';
        log(s, d, 'Oyuncu teklifimize evet dedi. Sağlık kontrolü ayarlandı.');
      } else {
        d.stage = 'terms';
        d.patience--;
        log(s, d, 'Oyuncu biraz daha fazlasını bekliyor. Menajerin sabrı: ' + d.patience + '/3.');
        if (d.patience <= 0) collapse(s, d, 'Menajer görüşmeleri bitirdi.', ctx);
      }
    } else if (d.stage === 'medical') {
      const p = s.market.find((x) => x.id === d.player);
      if (p && !d.medicalChecked && ctx.rnd() < (p.traits?.injury ?? 5) / 60) {
        d.medicalChecked = true;
        d.stage = 'medicalIssue';
        log(
          s,
          d,
          'Sağlık kontrolünde kronik bir sakatlık riski çıktı. Transferi yine de tamamlayabilir ya da vazgeçebilirsin.',
        );
      } else complete(s, d, ctx);
    }
    // Rival interest can hijack slow negotiations
    if (['club', 'counter', 'open', 'terms', 'agent'].includes(d.stage) && w.open && d.kind !== 'loan') {
      const p = s.market.find((x) => x.id === d.player);
      if (!p) continue;
      if (d.rival && d.rival.week < weekIndex(s)) {
        if (bidValue(s, p, d.bid) < d.rival.fee) {
          s.market = s.market.filter((x) => x.id !== p.id);
          const rv = team.table.find((x) => x.name === d.rival.club);
          if (rv && !(s.world && addToClub(s.world, rv.name, p))) rv.q = clamp(rv.q + 1.5, 42, 95);
          collapse(
            s,
            d,
            p.name + ', ' + d.rival.club + ' kulübüne transfer oldu. Rakip daha hızlı davrandı.',
            ctx,
          );
        } else d.rival = null;
      } else if (!d.rival && ctx.rnd() < 0.1 + (p.rating >= 72 ? 0.06 : 0)) {
        const rv = team.table.filter((x) => x.id !== 'us').sort(() => ctx.rnd() - 0.5)[0];
        d.rival = {
          club: rv.name,
          fee: r3(askingPrice(s, p) * (1.02 + ctx.rnd() * 0.2)),
          week: weekIndex(s),
        };
        log(
          s,
          d,
          rv.name +
            ' de ' +
            p.name +
            ' için ' +
            d.rival.fee +
            ' Mn € teklif etti! Teklifini bu seviyenin üstüne çıkarmazsan oyuncuyu kaybedebilirsin.',
        );
        ctx.news(rv.name + ', ' + p.name + ' transferi için devreye girdi.');
      }
    }
  }
  if (w.open) {
    aiMarketMoves(s, ctx);
    aiBids(s, ctx);
  }
  for (const o of t.incoming)
    if (o.status === 'countered') {
      if (ctx.rnd() < (o.ask <= o.fee * 1.18 ? 0.7 : o.ask <= o.fee * 1.35 ? 0.35 : 0.1)) {
        o.fee = o.ask;
        o.status = 'pending';
        o.text = o.club + ' karşı teklifini kabul etti: ' + o.ask + ' Mn €.';
        ctx.news(o.text);
      } else {
        o.status = 'withdrawn';
        ctx.news(o.club + ' talebini fazla buldu ve tekliften çekildi.');
      }
    }
  // Window closes: unfinished business collapses
  if (w.open && w.weeksLeft === 1) {
    for (const d of t.deals)
      if (!['done', 'collapsed'].includes(d.stage))
        collapse(
          s,
          d,
          'Transfer dönemi kapandı; ' +
            (s.market.find((x) => x.id === d.player)?.name || 'oyuncu') +
            ' görüşmesi sonuçlanmadı.',
          ctx,
        );
    for (const o of t.incoming) if (['pending', 'countered'].includes(o.status)) o.status = 'expired';
    ctx.news(w.name + ' transfer dönemi kapandı.');
  }
  if (!w.open && windowState({ ...s, week: s.week + 1 }).open)
    ctx.news(
      (WINDOWS.find((x) => x.from === s.week + 1)?.name || '') + ' transfer dönemi gelecek hafta açılıyor.',
    );
  // Add-on clauses
  for (const p of team.roster)
    if (p.addOn && (p.stats?.apps || 0) >= 10) {
      ctx.ledger(p.name + ' bonus maddesi (' + p.addOn.club + ')', -p.addOn.amount);
      p.addOn = null;
    }
  // Unhappy players ask to leave
  for (const p of team.roster)
    if (!p.wantsOut && ((p.morale ?? 70) < 32 || p.promise?.broken)) {
      p.wantsOut = true;
      ctx.news(p.name + ' kulüpten ayrılmak istediğini açıkladı.');
    }
  if (s.week === MID_SEASON + 1 || s.week === SEASON_WEEKS) checkPromises(s, ctx);
  loanWeek(s, ctx);
  if (INTERNATIONAL_BREAKS.includes(s.week)) internationalBreak(s, ctx);
  if (s.week === 26)
    for (const p of team.roster)
      if (p.contract <= 1)
        ctx.news(p.name + ' için sözleşme bitiyor; yenilenmezse sezon sonunda bedelsiz ayrılacak.');
}

function aiMarketMoves(s, ctx) {
  const team = s.teams.football;
  for (const rv of team.table.filter((x) => x.id !== 'us')) {
    if (ctx.rnd() > 0.16) continue;
    const busy = new Set(
      s.tw.deals.filter((d) => !['done', 'collapsed'].includes(d.stage)).map((d) => d.player),
    );
    const target = s.market
      .filter((p) => !busy.has(p.id) && p.rating <= rv.q + 8 && p.value <= (rv.budget ?? 10))
      .sort((a, b) => b.rating - a.rating)[0];
    if (!target) continue;
    s.market = s.market.filter((x) => x.id !== target.id);
    rv.budget = r3((rv.budget ?? 10) - target.value);
    if (!(s.world && addToClub(s.world, rv.name, target))) rv.q = clamp(rv.q + 1, 42, 95);
    if (s.shortlist?.includes(target.id) || s.tw.know[target.id] > 20)
      ctx.news('Takip listendeki ' + target.name + ', ' + rv.name + ' kulübüne transfer oldu.');
    else if (ctx.rnd() < 0.4)
      ctx.news(rv.name + ', ' + target.club + ' kulübünden ' + target.name + "'ı kadrosuna kattı.");
  }
}
function aiBids(s, ctx) {
  const team = s.teams.football;
  const avg = team.roster.reduce((a, p) => a + p.rating, 0) / team.roster.length;
  for (const p of team.roster) {
    if (p.loan) continue;
    if (s.tw.incoming.some((o) => o.player === p.id && ['pending', 'countered'].includes(o.status))) continue;
    if (loanInterest(s, p, avg, ctx)) continue;
    const chance = clamp(
      0.03 +
        (p.listed ? 0.3 : 0) +
        (p.wantsOut ? 0.2 : 0) +
        (p.rating - avg) * 0.006 +
        (p.release ? 0.03 : 0),
      0,
      0.6,
    );
    if (ctx.rnd() > chance) continue;
    const rivalClubs = team.table.filter((x) => x.id !== 'us').map((x) => x.name);
    const club =
      ctx.rnd() < 0.4
        ? rivalClubs[Math.floor(ctx.rnd() * rivalClubs.length)]
        : CLUBS[Math.floor(ctx.rnd() * CLUBS.length)];
    const release = p.release && ctx.rnd() < 0.25;
    const fee = release
      ? p.release
      : r3(marketValue(p) * (p.listed ? 0.7 : 0.8) + ctx.rnd() * marketValue(p) * 0.55);
    if (release) {
      // A release clause cannot be refused.
      try {
        sellPlayer(s, p, club, fee);
        ctx.news(
          club + ', ' + p.name + "'ın serbest kalma bedeli olan " + fee + ' Mn €yu ödedi. Oyuncu ayrıldı.',
        );
        if (team.tactic) team.tactic.slots.forEach((sl) => sl.player === p.id && (sl.player = null));
      } catch {}
      continue;
    }
    s.tw.incoming.unshift({
      id: 'o' + s.tw.seq++,
      player: p.id,
      club,
      fee,
      status: 'pending',
      season: s.season,
      week: s.week,
    });
    ctx.news(club + ', ' + p.name + ' için ' + fee + ' Mn € teklif etti.');
  }
}
function checkPromises(s, ctx) {
  const team = s.teams.football;
  const played = team.table[0].p || 1;
  for (const p of team.roster) {
    if (!p.promise || p.promise.broken || p.promise.season !== s.season) continue;
    const need = ROLES_PROMISE.find(([k]) => k === p.promise.role)?.[2] ?? 0;
    if ((p.stats?.apps || 0) / played < need * 0.7) {
      p.promise.broken = true;
      p.morale = clamp((p.morale ?? 70) - 22, 5, 100);
      if (p.loan) {
        ctx.news(
          p.loan.from + ', söz verilen süreyi alamayan ' + p.name + ' için kiralık anlaşmasını feshetti.',
        );
        returnLoanee(s, p, ctx);
        continue;
      }
      ctx.news(
        p.name +
          ': "Bana verilen ' +
          (ROLES_PROMISE.find(([k]) => k === p.promise.role)?.[1] || '') +
          ' sözü tutulmadı." Moral çöktü.',
      );
    }
  }
}
function internationalBreak(s, ctx) {
  const team = s.teams.football;
  const called = team.roster.filter((p) => !p.injury && p.rating >= (CALLUP[p.nation || nationOf(p)] ?? 70));
  if (!called.length) return ctx.news('Milli ara: kulübümüzden milli takıma çağrılan oyuncu yok.');
  for (const p of called) {
    p.caps = (p.caps || 0) + 1 + (ctx.rnd() < 0.5 ? 1 : 0);
    p.fitness = clamp((p.fitness ?? 90) - 8 - Math.floor(ctx.rnd() * 10), 40, 100);
    p.morale = clamp((p.morale ?? 70) + 6, 10, 100);
    if (['ST', 'AMC', 'AMR', 'AML'].includes(bestPosition(p)) && ctx.rnd() < 0.35)
      p.intGoals = (p.intGoals || 0) + 1;
    if (ctx.rnd() < 0.05) {
      p.injury = 1 + Math.floor(ctx.rnd() * 3);
      ctx.news(p.name + ' milli takım kampında sakatlandı (' + p.injury + ' hafta).');
    }
  }
  ctx.news(
    'Milli ara: ' +
      called.map((p) => p.name + ' (' + (p.nation || nationOf(p)) + ')').join(', ') +
      ' milli takıma çağrıldı.',
  );
}

/** Season rollover: expiring contracts, instalments, new budgets. Call after the season counter moves on. */
export function seasonTransfers(s, ctx) {
  const t = initTransfers(s);
  const team = s.teams.football;
  if (team) {
    const leaving = team.roster.filter((p) => p.attrs && p.contract <= 0);
    for (const p of leaving) {
      if (team.roster.length <= 16) {
        p.contract = 1;
        p.wage = r3(p.wage * 1.1);
        ctx.news(p.name + ' kadro sayısı yetersiz olduğu için 1 yıllık zorunlu uzatma imzaladı.');
        continue;
      }
      team.roster = team.roster.filter((x) => x.id !== p.id);
      const free = {
        ...p,
        sport: 'football',
        club: 'Serbest',
        contract: 0,
        importance: 'backup',
        listed: false,
        wantsOut: false,
        promise: null,
        id: p.id,
      };
      s.market.push(marketMeta(free, true));
      ctx.news(p.name + ' sözleşmesi bittiği için bedelsiz ayrıldı.');
    }
    for (const p of team.roster) {
      p.wantsOut = p.wantsOut && (p.morale ?? 70) < 45;
      if (p.promise?.broken) p.promise = null;
    }
  }
  for (const pay of t.payables.filter((x) => x.season === s.season))
    ctx.ledger(pay.label + ' (' + pay.club + ')', -pay.amount);
  t.payables = t.payables.filter((x) => x.season > s.season);
  t.deals = t.deals
    .filter((d) => !['done', 'collapsed'].includes(d.stage))
    .concat(t.deals.filter((d) => d.stage === 'done').slice(0, 10));
  t.incoming = t.incoming.filter((o) => o.status === 'pending').slice(0, 10);
  t.blocked = {};
  setSeasonBudget(s);
  ctx.news('Yönetim yeni sezon için ' + t.budget.transfer + ' Mn € transfer bütçesi ayırdı.');
}

/** Builds a fresh football market at the start of a window, keeping players you are working on. */
export function refreshMarket(s, make, extra = []) {
  const t = initTransfers(s);
  const keep = new Set([
    ...(s.shortlist || []),
    ...t.scouting.map((x) => x.id),
    ...t.deals.filter((d) => !['done', 'collapsed'].includes(d.stage)).map((d) => d.player),
  ]);
  const old = s.market.filter((p) => p.sport === 'football');
  const kept = old.filter((p) => keep.has(p.id) || (t.know[p.id] || 0) >= 60 || p.club === 'Serbest');
  const fresh = extra.filter((p) => !kept.some((k) => k.id === p.id));
  for (let i = 0; kept.length + fresh.length < 30 && i < 40; i++) fresh.push(make(i, i % 9 === 8));
  return [...kept, ...fresh];
}

// ---- loans ----------------------------------------------------------------------------------------
export const LOAN_SHARES = [25, 50, 75, 100];
export const loanDurations = (s) =>
  windowState(s).id === 'summer'
    ? [
        ['half', 'Devre arasına kadar'],
        ['season', 'Sezon sonuna kadar'],
      ]
    : [['season', 'Sezon sonuna kadar']];
const loanEnd = (duration) => (duration === 'half' ? MID_SEASON : SEASON_WEEKS);
export const loanDurationLabel = (l) =>
  l.until?.week === MID_SEASON || l.duration === 'half' ? 'devre arasına kadar' : 'sezon sonuna kadar';

/** Loan offer for a market player: duration, wage share, loan fee, option/obligation to buy, playing time. */
export function makeLoanBid(s, id, loan) {
  const t = initTransfers(s);
  requireWindow(s);
  const p = s.market.find((x) => x.id === id);
  if (!p) throw Error('Oyuncu bulunamadı.');
  if (p.club === 'Serbest') throw Error('Serbest oyuncu kiralanamaz; doğrudan sözleşme teklif et.');
  if (t.blocked[id] === windowKey(s))
    throw Error(p.club + ' bu dönem ' + p.name + ' için görüşmeyi reddediyor.');
  const clean = {
    duration: loan.duration,
    wagePct: Number(loan.wagePct),
    fee: r3(Number(loan.fee) || 0),
    option: loan.option ? r3(Number(loan.option)) : null,
    obligation: !!loan.obligation && !!loan.option,
    role: loan.role || 'rotation',
  };
  if (!loanDurations(s).some(([k]) => k === clean.duration))
    throw Error('Bu dönemde bu süreyle kiralık yapılamaz.');
  if (!LOAN_SHARES.includes(clean.wagePct)) throw Error('Maaş payı geçersiz.');
  if (!ROLES_PROMISE.some(([k]) => k === clean.role)) throw Error('Rol sözü geçersiz.');
  if (clean.fee > remainingTransfer(s)) throw Error('Kiralama bedeli transfer bütçesini aşıyor.');
  if (footballWages(s) + (p.wage * clean.wagePct) / 100 > s.tw.budget.wage)
    throw Error('Maaş bütçesi bu kiralığı karşılamıyor; maaş payını düşür ya da bütçe aktar.');
  if (s.teams.football.roster.length >= 25) throw Error('Kadro 25 kişi sınırında.');
  let d = activeDeal(s, id);
  if (d && (d.kind !== 'loan' || !['open', 'counter'].includes(d.stage)))
    throw Error('Bu oyuncu için zaten bir görüşme var.');
  if (!d) {
    d = {
      id: 'd' + t.seq++,
      kind: 'loan',
      player: id,
      club: p.club,
      stage: 'open',
      attempts: 0,
      patience: 2,
      history: [],
      started: weekIndex(s),
    };
    t.deals.unshift(d);
  }
  d.loan = clean;
  d.bid = { fee: clean.fee, installments: 0 };
  d.stage = 'club';
  log(
    s,
    d,
    p.club +
      ' kulübüne kiralama teklifi: ' +
      loanDurationLabel(clean) +
      ', maaşın %' +
      clean.wagePct +
      "'i bizden" +
      (clean.fee ? ', ' + clean.fee + ' Mn € kiralama bedeli' : '') +
      (clean.option
        ? ', ' + clean.option + ' Mn € ' + (clean.obligation ? 'zorunlu satın alma' : 'satın alma opsiyonu')
        : '') +
      '. Yanıt gelecek hafta.',
  );
  return d;
}
function loanDecision(s, d, ctx) {
  const p = s.market.find((x) => x.id === d.player);
  if (!p) return collapse(s, d, 'Oyuncu artık piyasada değil.', ctx);
  if (p.importance === 'key') {
    s.tw.blocked[p.id] = windowKey(s);
    return collapse(s, d, p.club + ': "' + p.name + ' kilit oyuncumuz, kiralık vermeyiz."', ctx);
  }
  const L = d.loan;
  let sc = { first: 0.45, rotation: 0.75, backup: 0.9 }[p.importance] ?? 0.7;
  sc += p.loanListed ? 0.2 : 0;
  sc += (L.wagePct - 50) / 100;
  sc += Math.min(0.2, (L.fee / Math.max(0.1, p.value * 0.08)) * 0.1);
  if (L.option) {
    const ratio = L.option / Math.max(0.1, askingPrice(s, p));
    sc += ratio >= 1 ? 0.12 : ratio >= 0.8 ? 0 : -0.15;
  }
  if (L.obligation) sc += 0.1;
  if (p.age <= 22) sc += ROLE_ORDER.indexOf(L.role) >= ROLE_ORDER.indexOf('rotation') ? 0.1 : -0.2;
  if (sc >= 1) {
    d.stage = 'player';
    log(s, d, p.club + ' kiralamayı onayladı. Şimdi oyuncuyu süre sözüyle ikna et.');
    ctx.news(p.club + ', ' + p.name + ' için kiralık teklifimizi kabul etti.');
    return;
  }
  if (sc >= 0.82 && L.wagePct < 100) {
    const want = Math.min(100, L.wagePct + 25);
    d.counter = { wagePct: want, text: 'maaşın %' + want + "'ini sizin ödemeniz şartıyla" };
    d.stage = 'counter';
    log(s, d, p.club + ' karşı teklif verdi: ' + d.counter.text + '.');
    return;
  }
  d.attempts++;
  if (d.attempts >= 3) {
    s.tw.blocked[p.id] = windowKey(s);
    return collapse(s, d, p.club + ' kiralık görüşmesini kapattı.', ctx);
  }
  d.stage = 'open';
  log(
    s,
    d,
    p.club +
      ' kiralık teklifini reddetti' +
      (p.age <= 22 ? ' (genç oyuncuya düzenli forma süresi istiyorlar)' : '') +
      '. Kalan deneme: ' +
      (3 - d.attempts) +
      '.',
  );
}
export function loanPlayerTerms(s, dealId, role) {
  const d = s.tw.deals.find((x) => x.id === dealId);
  if (!d || d.kind !== 'loan' || d.stage !== 'player') throw Error('Oyuncu onayı beklenmiyor.');
  requireWindow(s);
  const p = s.market.find((x) => x.id === d.player);
  if (!ROLES_PROMISE.some(([k]) => k === role)) throw Error('Rol sözü geçersiz.');
  d.loan.role = role;
  const sc =
    interest(s, p) / 100 + (ROLE_ORDER.indexOf(role) - ROLE_ORDER.indexOf(expectedRole(s, p))) * 0.22 + 0.55;
  if (sc >= 0.9) {
    d.stage = 'medical';
    log(s, d, p.name + ' kiralık gelmeyi kabul etti. Sağlık kontrolü bu hafta.');
    return { status: 'accepted' };
  }
  d.patience--;
  if (d.patience <= 0) {
    collapse(s, d, p.name + ' kiralık olarak gelmek istemedi.');
    return { status: 'collapsed' };
  }
  log(s, d, p.name + ' bu rolle gelmek istemiyor; daha fazla forma süresi bekliyor.');
  return { status: 'counter' };
}
function completeLoan(s, d, ctx) {
  const p = s.market.find((x) => x.id === d.player),
    team = s.teams.football;
  if (!p) return collapse(s, d, 'Kiralık tamamlanamadı.', ctx);
  if (team.roster.length >= 25)
    return collapse(s, d, 'Kadro 25 kişi sınırında; ' + p.name + ' kaydedilemedi.', ctx);
  if (d.loan.fee) {
    if (s.cash < d.loan.fee) return collapse(s, d, 'Kasa kiralama bedelini karşılamıyor.', ctx);
    ctx.ledger(p.name + ' kiralama bedeli (' + p.club + ')', -d.loan.fee);
    s.tw.budget.transfer = r3(s.tw.budget.transfer - d.loan.fee);
  }
  const player = {
    ...p,
    wage: r3((p.wage * d.loan.wagePct) / 100),
    loan: {
      from: p.club,
      duration: d.loan.duration,
      until: { season: s.season, week: loanEnd(d.loan.duration) },
      wagePct: d.loan.wagePct,
      fullWage: p.wage,
      option: d.loan.option,
      obligation: d.loan.obligation,
      contract: p.contract,
      importance: p.importance,
      loanListed: p.loanListed,
    },
    promise: { role: d.loan.role, season: s.season, broken: false },
    fitness: 92,
    morale: 75,
    joined: { season: s.season, week: s.week, fee: 0, from: p.club, loan: true },
  };
  delete player.club;
  delete player.importance;
  delete player.loanListed;
  team.roster.push(player);
  if (p.rivalClub && s.world) removeFromClub(s.world, p.club, p.id);
  s.market = s.market.filter((x) => x.id !== p.id);
  s.shortlist = (s.shortlist || []).filter((x) => x !== p.id);
  d.stage = 'done';
  log(s, d, p.name + ' kiralık olarak kadromuzda (' + loanDurationLabel(player.loan) + ').');
  ctx.news('Resmi: ' + p.name + ', ' + p.club + "'dan " + loanDurationLabel(player.loan) + ' kiralandı.');
}
function makePermanent(s, p, ctx, label) {
  ctx.ledger(p.name + ' ' + label + ' (' + p.loan.from + ')', -p.loan.option);
  s.tw.budget.transfer = r3(s.tw.budget.transfer - p.loan.option);
  p.wage = p.loan.fullWage;
  p.contract = 3;
  p.joined = { season: s.season, week: s.week, fee: p.loan.option, from: p.loan.from };
  ctx.news(p.name + ' ' + p.loan.option + ' Mn € bedelle kalıcı olarak kadromuza katıldı.');
  delete p.loan;
}
export function exerciseOption(s, id, ctx) {
  const p = s.teams.football?.roster.find((x) => x.id === id);
  if (!p?.loan?.option) throw Error('Bu kiralıkta satın alma opsiyonu yok.');
  requireWindow(s);
  if (p.loan.option > remainingTransfer(s)) throw Error('Opsiyon bedeli transfer bütçesini aşıyor.');
  if (s.cash < p.loan.option) throw Error('Kasa opsiyon bedelini karşılamıyor.');
  makePermanent(s, p, ctx, 'satın alma opsiyonu');
}
function returnLoanee(s, p, ctx) {
  const team = s.teams.football;
  team.roster = team.roster.filter((x) => x.id !== p.id);
  if (team.tactic) team.tactic.slots.forEach((sl) => sl.player === p.id && (sl.player = null));
  const back = {
    ...p,
    sport: 'football',
    club: p.loan.from,
    importance: p.loan.importance,
    loanListed: p.loan.loanListed,
    contract: p.loan.contract,
    wage: p.loan.fullWage,
    promise: null,
  };
  delete back.loan;
  if (!(s.world && addToClub(s.world, back.club, back))) s.market.push(back);
  ctx.news(p.name + ' kiralık süresi bitti ve ' + back.club + ' kulübüne döndü.');
}

// Our own players on loan elsewhere.
export function toggleLoanList(s, id) {
  const p = s.teams.football?.roster.find((x) => x.id === id);
  if (!p) throw Error('Oyuncu bulunamadı.');
  if (p.loan) throw Error('Kiralık oyuncuyu tekrar kiraya veremezsin.');
  p.loanList = !p.loanList;
  return p.loanList;
}
function loanInterest(s, p, avg, ctx) {
  const young = p.age <= 21 && (p.stats?.apps || 0) < 2 && s.week >= 2 && p.rating < avg;
  const chance = p.loanList ? 0.45 : young ? 0.06 : 0;
  if (!chance || ctx.rnd() > chance) return false;
  const club = CLUBS[Math.floor(ctx.rnd() * CLUBS.length)];
  const summer = windowState(s).id === 'summer';
  const offer = {
    id: 'o' + s.tw.seq++,
    kind: 'loan',
    player: p.id,
    club,
    duration: summer && ctx.rnd() < 0.5 ? 'half' : 'season',
    wagePct: [50, 75, 100][Math.floor(ctx.rnd() * 3)],
    fee: ctx.rnd() < 0.3 ? r3(0.1 + ctx.rnd() * 0.4) : 0,
    recall: ctx.rnd() < 0.6,
    level: Math.round(50 + ctx.rnd() * 28),
    fee0: 0,
    status: 'pending',
    season: s.season,
    week: s.week,
  };
  offer.fee0 = offer.fee;
  offer.feeLabel = offer.fee;
  s.tw.incoming.unshift(offer);
  ctx.news(club + ', ' + p.name + ' için kiralık teklif yaptı.');
  return true;
}
function loanOut(s, p, o) {
  const team = s.teams.football;
  if (team.roster.length <= 16) throw Error('Kadroda en az 16 oyuncu kalmalı.');
  team.roster = team.roster.filter((x) => x.id !== p.id);
  if (team.tactic) team.tactic.slots.forEach((sl) => sl.player === p.id && (sl.player = null));
  p.loanList = false;
  o.status = 'accepted';
  s.tw.loanedOut.push({
    player: p,
    club: o.club,
    until: { season: s.season, week: loanEnd(o.duration) },
    duration: o.duration,
    wagePct: o.wagePct,
    recall: o.recall,
    level: o.level,
    apps: 0,
    goals: 0,
    ratingSum: 0,
    start: p.rating,
  });
  if (o.fee) {
    s.cash = r3(s.cash + o.fee);
    s.ledger.unshift({
      season: s.season,
      week: s.week,
      label: p.name + ' kiralama geliri (' + o.club + ')',
      amount: o.fee,
    });
  }
  s.news.unshift({
    season: s.season,
    week: s.week,
    msg: p.name + ', ' + o.club + ' kulübüne ' + loanDurationLabel(o) + ' kiralandı.',
  });
  for (const x of s.tw.incoming) if (x.player === p.id && x.status === 'pending') x.status = 'expired';
}
export function recallLoan(s, id, ctx) {
  const t = initTransfers(s),
    e = t.loanedOut.find((x) => x.player.id === id);
  if (!e) throw Error('Kiralık oyuncu bulunamadı.');
  if (!e.recall) throw Error('Bu kiralıkta geri çağırma maddesi yok.');
  if (windowState(s).id !== 'winter' || !windowState(s).open)
    throw Error('Geri çağırma yalnız kış transfer döneminde yapılabilir.');
  bringBack(s, e, ctx, true);
}
function bringBack(s, e, ctx, recalled = false) {
  const team = s.teams.football,
    p = e.player;
  s.tw.loanedOut = s.tw.loanedOut.filter((x) => x !== e);
  const avg = e.apps ? (e.ratingSum / e.apps).toFixed(2) : '–';
  (p.loanHistory ??= []).unshift({ season: s.season, club: e.club, apps: e.apps, goals: e.goals, avg });
  p.fitness = clamp(p.fitness ?? 90, 60, 100);
  p.morale = clamp((p.morale ?? 70) + (e.apps >= 6 ? 6 : -4), 10, 100);
  team.roster.push(p);
  ctx.news(
    p.name +
      (recalled ? ' kiralıktan geri çağrıldı' : ' kiralıktan döndü') +
      ' (' +
      e.club +
      ': ' +
      e.apps +
      ' maç, ' +
      e.goals +
      ' gol, ort. ' +
      avg +
      '; güç ' +
      e.start +
      ' → ' +
      p.rating +
      ').',
  );
}
function loanWeek(s, ctx) {
  const t = s.tw,
    team = s.teams.football;
  let share = 0;
  for (const e of [...t.loanedOut]) {
    const p = e.player;
    share += (p.wage * (100 - e.wagePct)) / 100;
    if (!p.injury && ctx.rnd() < clamp(0.55 + (p.rating - e.level) * 0.04, 0.1, 0.95)) {
      e.apps++;
      const rt = clamp(6.2 + ctx.rnd() * 1.4 + (p.rating - e.level) * 0.02, 5, 9.5);
      e.ratingSum = Math.round((e.ratingSum + rt) * 10) / 10;
      if (['ST', 'AMC', 'AMR', 'AML'].includes(bestPosition(p)) && ctx.rnd() < 0.3) e.goals++;
      p.fitness = clamp((p.fitness ?? 90) - 8, 50, 100);
      // Match experience: an extra development roll on top of training at the loan club.
      trainWeek({ roster: [p], training: 'balanced', coach: e.level }, { academy: 2 }, ctx.rnd);
    }
    p.fitness = clamp((p.fitness ?? 90) + 10, 40, 100);
    trainWeek({ roster: [p], training: 'balanced', coach: e.level }, { academy: 1 }, ctx.rnd);
    if (p.injury) p.injury--;
    if (e.until.season === s.season && s.week >= e.until.week) bringBack(s, e, ctx);
  }
  if (share > 0) ctx.ledger('Kiralıktaki oyuncuların maaş payı', -r3(share));
  for (const p of [...team.roster])
    if (p.loan && p.loan.until.season === s.season && s.week >= p.loan.until.week) {
      if (p.loan.obligation && p.loan.option) makePermanent(s, p, ctx, 'zorunlu satın alma');
      else returnLoanee(s, p, ctx);
    }
}
