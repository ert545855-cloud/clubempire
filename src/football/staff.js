// FM-style backroom staff: hireable people with 1–20 attributes whose quality drives training, fitness,
// injuries, scouting and tactical work.
import { clamp, prng, hashString, fakeName } from './model.js';

export const STAFF_ROLES = {
  assistant: {
    label: 'Yardımcı antrenör',
    attrs: [
      ['tactical', 'Taktik bilgisi'],
      ['manManagement', 'Oyuncu yönetimi'],
      ['motivating', 'Motivasyon'],
    ],
    effect: 'Taktik uyumunu hızlandırır, hızlı sonuçlarda maçı daha iyi yönetir.',
  },
  coachAtt: {
    label: 'Hücum antrenörü',
    attrs: [
      ['attacking', 'Hücum çalıştırma'],
      ['technical', 'Teknik çalıştırma'],
      ['determination', 'Kararlılık'],
    ],
    effect: 'Hücum ve teknik özelliklerin gelişimi.',
  },
  coachDef: {
    label: 'Savunma antrenörü',
    attrs: [
      ['defending', 'Savunma çalıştırma'],
      ['tactical', 'Taktik bilgisi'],
      ['determination', 'Kararlılık'],
    ],
    effect: 'Savunma özelliklerinin gelişimi.',
  },
  coachFit: {
    label: 'Kondisyoner',
    attrs: [
      ['fitness', 'Kondisyon çalıştırma'],
      ['sportsScience', 'Spor bilimi'],
      ['determination', 'Kararlılık'],
    ],
    effect: 'Haftalık toparlanma ve fiziksel gelişim.',
  },
  coachGk: {
    label: 'Kaleci antrenörü',
    attrs: [
      ['goalkeeping', 'Kaleci çalıştırma'],
      ['technical', 'Teknik çalıştırma'],
      ['determination', 'Kararlılık'],
    ],
    effect: 'Kalecilerin gelişimi.',
  },
  scout: {
    label: 'Baş scout',
    attrs: [
      ['judgingAbility', 'Yetenek ölçme'],
      ['judgingPotential', 'Potansiyel ölçme'],
      ['adaptability', 'Uyum'],
    ],
    effect: 'Scout sayısı, rapor hızı ve pazardaki oyuncu kalitesi.',
  },
  physio: {
    label: 'Fizyoterapist',
    attrs: [
      ['physiotherapy', 'Fizyoterapi'],
      ['sportsScience', 'Spor bilimi'],
      ['determination', 'Kararlılık'],
    ],
    effect: 'Sakatlık riski ve sakatlık süreleri.',
  },
};
const r3 = (n) => Math.round(n * 1000) / 1000;
export const staffLevel = (m) =>
  m
    ? Math.round((Object.values(m.attrs).reduce((a, v) => a + v, 0) / Object.values(m.attrs).length) * 10) /
      10
    : 6;
export const staffRating = (m) => Math.round(staffLevel(m) * 4 + 15);

export function makeStaff(seedText, role, quality) {
  const r = prng(hashString(seedText));
  const attrs = Object.fromEntries(
    STAFF_ROLES[role].attrs.map(([k], i) => [
      k,
      clamp(Math.round(quality + (r() - 0.5) * 6 + (i === 0 ? 1.5 : 0)), 3, 20),
    ]),
  );
  const m = {
    id: seedText,
    name: fakeName(seedText),
    role,
    age: 32 + Math.floor(r() * 30),
    attrs,
    contract: 2,
  };
  m.wage = r3(0.004 + Math.pow(staffLevel(m) / 20, 3) * 0.06);
  return m;
}
/** Initial backroom team for a new or migrated career. */
export function initStaff(s, quality = 10) {
  s.backroom ??= {};
  for (const role of Object.keys(STAFF_ROLES))
    s.backroom[role] ??= makeStaff('st-' + s.seed + '-' + role, role, quality);
  syncStaff(s);
  if (!s.staffMarket?.length) refreshStaffMarket(s);
}
export function refreshStaffMarket(s) {
  const roles = Object.keys(STAFF_ROLES);
  s.staffMarket = Array.from({ length: 10 }, (_, i) => {
    const r = prng(hashString('sm-' + s.seed + '-' + s.season + '-' + s.week + '-' + i));
    return makeStaff(
      'sm-' + s.seed + '-' + s.season + '-' + s.week + '-' + i,
      roles[i % roles.length],
      7 + r() * 11,
    );
  });
}
/** Mirrors staff quality into the numbers older systems read (coach, scout, medical). */
export function syncStaff(s) {
  const b = s.backroom;
  if (!b) return;
  const t = s.teams.football;
  if (t)
    t.coach = Math.round((staffRating(b.coachAtt) + staffRating(b.coachDef) + staffRating(b.coachFit)) / 3);
  s.staff.scout = staffRating(b.scout);
}
export const staffWages = (s) => r3(Object.values(s.backroom || {}).reduce((a, m) => a + m.wage, 0));
export function hireStaff(s, id, ledger) {
  const cand = (s.staffMarket || []).find((m) => m.id === id);
  if (!cand) throw Error('Aday bulunamadı.');
  const old = s.backroom[cand.role];
  const severance = old ? r3(old.wage * 4) : 0;
  const signing = r3(cand.wage * 6);
  if (s.cash < severance + signing) throw Error('Kasa tazminat ve imza ücretini karşılamıyor.');
  if (severance) ledger(old.name + ' tazminatı', -severance);
  ledger(cand.name + ' imza ücreti', -signing);
  s.backroom[cand.role] = { ...cand, contract: 2 };
  s.staffMarket = s.staffMarket.filter((m) => m.id !== id);
  syncStaff(s);
  return { old, severance, signing };
}
/** Weekly modifiers used by training, recovery, injuries and scouting. */
export function staffEffects(s) {
  const b = s.backroom || {};
  const lv = (r) => staffLevel(b[r]);
  return {
    att: lv('coachAtt'),
    def: lv('coachDef'),
    fit: lv('coachFit'),
    gk: lv('coachGk'),
    assistant: lv('assistant'),
    scout: lv('scout'),
    physio: lv('physio'),
  };
}
export function staffSeason(s, ledger) {
  for (const [role, m] of Object.entries(s.backroom || {})) {
    m.age++;
    m.contract--;
    if (m.contract <= 0) {
      m.contract = 2;
      m.wage = r3(m.wage * 1.08);
      ledger?.(m.name + ' sözleşme uzatma primi', -r3(m.wage * 4));
    }
    if (m.age >= 66) s.backroom[role] = makeStaff('st-' + s.seed + '-' + role + '-' + s.season, role, 8);
  }
  refreshStaffMarket(s);
  syncStaff(s);
}
