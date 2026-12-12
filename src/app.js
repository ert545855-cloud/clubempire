// Club Empire app shell: routing, layout, navigation and event handling.
import * as E from './engine.js';
import { esc, money, btn, img, toast, ask, dialog } from './ui/dom.js';
import {
  app,
  boot,
  save,
  backup,
  restoreBackup,
  loadSlot,
  deleteSlot,
  setSetting,
  parseSave,
  SLOT_KEYS,
} from './ui/state.js';
import { home } from './screens/home.js';
import { sport, replay } from './screens/sports.js';
import { finance } from './screens/finance.js';
import { campus } from './screens/campus.js';
import { board } from './screens/board.js';
import { transfers } from './screens/transfers.js';
import { goalScreen, honors } from './screens/goals.js';
import { competitions, businessScreen, personalScreen } from './screens/empire.js';
import { openLive } from './screens/live.js';
import { squad, player, tactics, matchday, training } from './screens/football.js';
import { openMatchCentre, showReport, weekSummary } from './screens/matchcentre.js';
import { settings } from './screens/settings.js';
import { splash, mainMenu } from './screens/intro.js';
import { staff } from './screens/staff.js';
import { footballTransfers, readBid, readTerms, readRenewal, readLoan } from './screens/market.js';
import { mountScene } from './scene.js';
import {offlineCommunity} from './screens/offline-community.js';
import {publishLocal,claimLocal,buyLocal} from './offline-community.js';

const root = document.querySelector('#app');
const SCREENS = {
  home,
  match: matchday,
  squad,
  player,
  tactics,
  training,
  staff,
  transfers: () =>
    app.selected === 'football' && app.s.teams.football?.tactic ? footballTransfers() : transfers(),
  sports: sport,
  finance,
  campus,
  board,
  goals: goalScreen,
  honors,
  competitions,
  business: businessScreen,
  personal: personalScreen,
  settings,
  community: offlineCommunity,
};
const NAV = [
  [
    'Futbol',
    [
      ['home', '⌂', 'Merkez'],
      ['match', '◷', 'Maç günü'],
      ['squad', '☰', 'Kadro'],
      ['tactics', '▦', 'Taktik'],
      ['training', '⚑', 'Antrenman'],
      ['transfers', '⇄', 'Transfer'],
    ],
  ],
  [
    'Kulüp',
    [
      ['sports', '◎', 'Branşlar'],
      ['staff', '☷', 'Teknik ekip'],
      ['finance', '€', 'Finans'],
      ['campus', '▧', 'Tesisler'],
      ['competitions', '✪', 'Turnuvalar'],
      ['goals', '★', 'Hedefler'],
      ['honors', '🏆', 'Kupa odası'],
    ],
  ],
  [
    'Başkanlık',
    [
      ['board', '♜', 'Yönetim'],
      ['community', '◉', 'Medya ve görevler'],
      ['business', '▥', 'Yatırımlar'],
      ['personal', '♟', 'Başkan'],
      ['settings', '⚙', 'Ayarlar'],
      ['mainmenu', '⏏', 'Ana menü'],
    ],
  ],
];
const MOBILE = [
  ['home', '⌂', 'Merkez'],
  ['squad', '☰', 'Kadro'],
  ['tactics', '▦', 'Taktik'],
  ['match', '◷', 'Maç'],
];
const navActive = (id) => app.page === id || (id === 'squad' && app.page === 'player');

function start() {
  const slots = SLOT_KEYS.map((_, i) => i);
  root.innerHTML =
    '<div class="start">' +
    img('stadium') +
    '<form id="new">' +
    img('crest', 'Sports Dynasty') +
    '<h1>Sports <span>Dynasty</span></h1><p>Bir kulübün başkanı ve teknik direktörü ol. Her karar bir miras bırakır.</p>' +
    '<label>Başkan adı<input name="president" maxlength="40" value="Başkan" required></label>' +
    '<label>Kulüp adı<input name="club" maxlength="40" value="İstanbul United" required></label>' +
    '<label>Senaryo<select name="mode"><option value="career">Başkanlık kariyeri · 85 Mn €</option><option value="found">Sıfırdan kulüp · 30 Mn €</option><option value="crisis">Krizde kulüp · 12 Mn € kasa, 75 Mn € borç</option></select></label>' +
    '<label>Kayıt yuvası<select name="slot">' +
    slots
      .map(
        (i) =>
          '<option value="' +
          i +
          '"' +
          (i === app.slot ? ' selected' : '') +
          '>Yuva ' +
          (i + 1) +
          '</option>',
      )
      .join('') +
    '</select></label>' +
    '<button class="btn gold" type="submit">Kariyere başla</button>' +
    '<button class="btn ghost" type="button" data-menu="menu">‹ Ana menü</button>' +
    '<label class="btn ghost import">Kayıt dosyası yükle<input id="import-save" type="file" accept="application/json,.json"></label>' +
    '</form></div>';
}

function layout(content) {
  const s = app.s;
  const side = NAV.map(
    ([g, items]) =>
      '<div class="nav-group"><small>' +
      g +
      '</small>' +
      items
        .map(
          ([id, i, t]) =>
            '<button type="button" class="' +
            (navActive(id) ? 'active' : '') +
            '" data-action="nav" data-id="' +
            id +
            '"' +
            (navActive(id) ? ' aria-current="page"' : '') +
            '><i aria-hidden="true">' +
            i +
            '</i>' +
            t +
            '</button>',
        )
        .join('') +
      '</div>',
  ).join('');
  const mobile =
    MOBILE.map(
      ([id, i, t]) =>
        '<button type="button" class="' +
        (navActive(id) ? 'active' : '') +
        '" data-action="nav" data-id="' +
        id +
        '"><i aria-hidden="true">' +
        i +
        '</i>' +
        t +
        '</button>',
    ).join('') + '<button type="button" data-action="more"><i aria-hidden="true">⋯</i>Daha fazla</button>';
  root.innerHTML =
    '<div class="shell"><aside><div class="brand">' +
    img('crest') +
    '<b>Sports<br><span>Dynasty</span></b></div><nav aria-label="Ana menü">' +
    side +
    '</nav><small class="version">Offline 0.5.3</small></aside>' +
    '<main><header><div class="club-title">' +
    img('crest') +
    '<div><small>Sezon ' +
    s.season +
    ' · hafta ' +
    s.week +
    ' / ' +
    E.SEASON_WEEKS +
    (s.world ? ' · ' + E.DIVISIONS[E.ourDivision(s)] : '') +
    '</small><h1>' +
    esc(s.club) +
    '</h1></div></div>' +
    (s.tw
      ? '<span class="window-chip ' +
        (E.TRANSFER.windowState(s).open ? 'open' : '') +
        '">' +
        (E.TRANSFER.windowState(s).open
          ? 'Transfer dönemi · ' + E.TRANSFER.windowState(s).weeksLeft + ' hf'
          : 'Transfer kapalı') +
        '</span>'
      : '') +
    '<div class="cash"><small>Kasa</small><b class="' +
    (s.cash < 0 ? 'negative' : '') +
    '">' +
    money(s.cash) +
    '</b></div>' +
    btn('next', s.ended ? 'Görev sona erdi' : 'Haftayı ilerlet', '', 'gold next') +
    '</header>' +
    '<div class="content" id="content">' +
    content +
    '</div><footer>SPORTS DYNASTY · kurgusal kulüpler ve sporcular · kayıt bu cihazda tutulur</footer></main>' +
    '<nav class="tabbar-mobile" aria-label="Hızlı menü">' +
    mobile +
    '</nav></div>';
}

export function render() {
  if (app.screen === 'menu') {
    root.innerHTML = mainMenu();
    return;
  }
  if (app.screen === 'menuSettings') {
    root.innerHTML =
      '<div class="menu-settings"><button type="button" class="btn ghost" data-menu="back">‹ Ana menü</button>' +
      settings() +
      '</div>';
    return;
  }
  if (!app.s || app.screen === 'new') return start();
  const screen = SCREENS[app.page] || home;
  layout(screen());
  if (app.page === 'campus') {
    const c = document.querySelector('#campus3d');
    if (c) mountScene(c, { kind: 'campus', levels: app.s.facilities });
  }
  if (app.message) {
    toast(app.message);
    app.message = '';
  }
}
app.render = render;

function go(page) {
  app.page = page;
  if (page !== 'tactics') app.tacticSlot = null;
  render();
  scrollTo(0, 0);
}

function moreSheet() {
  const d = dialog(
    '<div class="sheet-head"><h2>Menü</h2><button type="button" class="btn ghost" data-close aria-label="Kapat">✕</button></div>' +
      NAV.map(
        ([g, items]) =>
          '<h3>' +
          g +
          '</h3><div class="more-grid">' +
          items
            .map(
              ([id, i, t]) =>
                '<button type="button" data-go="' +
                id +
                '"><i aria-hidden="true">' +
                i +
                '</i>' +
                t +
                '</button>',
            )
            .join('') +
          '</div>',
      ).join(''),
    'more-sheet',
  );
  d.addEventListener('click', (e) => {
    const b = e.target.closest('[data-go]');
    if (b) {
      d.close();
      if (b.dataset.go === 'mainmenu') menuAction('menu');
      else go(b.dataset.go);
    }
  });
}

async function advanceWeek() {
  const s = app.s;
  if (s.ended) throw Error('Başkanlık görevin sona erdi.');
  const before = { week: s.week, season: s.season, cash: s.cash };
  backup();
  E.advance(s);
  save();
  render();
  weekSummary(before);
}

function legacyAction(a, id) {
  const s = app.s;
  switch (a) {
    case 'commercial':
      E.businessInvest(s, id);
      break;
    case 'personalBuy':
      E.personalBuy(s, id);
      break;
    case 'network':
      E.network(s);
      break;
    case 'federation':
      app.message = E.federationRun(s) ? 'Federasyon yönetimine seçildin.' : 'Federasyon seçimini kaybettin.';
      break;
    case 'cup':
      E.playCup(s, id);
      break;
    case 'region':
      E.setRegion(s, id);
      break;
    case 'camp':
      E.preseasonCamp(s, app.selected);
      break;
    case 'academy': {
      const p = E.academyGraduate(s, app.selected);
      app.message = p.name + ' akademiden A takıma yükseldi.';
      break;
    }
    case 'offerTerms': {
      const fee = Number(document.querySelector('#fee').value),
        wage = Number(document.querySelector('#wage').value),
        years = Number(document.querySelector('#years').value),
        result = E.transferTalk(s, app.marketPlayer, fee, wage, years);
      app.message =
        result.status === 'accepted'
          ? 'Sözleşme imzalandı.'
          : 'Karşı teklif geldi: bonservis %' +
            result.feePercent +
            ', maaş %' +
            result.wagePercent +
            ', ' +
            result.years +
            ' sezon.';
      if (result.status === 'accepted') app.marketPlayer = '';
      break;
    }
    case 'training':
      E.training(s, app.selected, id);
      break;
    case 'plan':
      E.setPlan(s, app.selected, id);
      break;
    case 'shortlist':
      E.toggleShortlist(s, id);
      break;
    case 'offer': {
      const ok = E.negotiate(s, app.marketPlayer, Number(id));
      app.message = ok ? 'Transfer tamamlandı.' : 'Teklif reddedildi.';
      if (ok) app.marketPlayer = '';
      break;
    }
    case 'claim':
      E.claim(s, id);
      break;
    case 'decide':
      E.decide(s, Number(id));
      break;
    case 'budget':
      E.budget(s, app.selected, Number(id));
      break;
    case 'campaign':
      E.campaign(s);
      break;
    case 'open':
      E.openBranch(s, id);
      break;
    case 'invest':
      E.invest(s, id);
      break;
    case 'sign':
      E.sign(s, id);
      break;
    case 'sponsor':
      E.sponsor(s);
      break;
    case 'loan':
      E.loan(s, Number(id));
      break;
    case 'repay':
      E.repay(s);
      break;
    case 'staff':
      E.upgrade(s, id);
      break;
    case 'coach':
      E.coach(s, id);
      break;
    case 'ticket': {
      const n = Number(document.querySelector('#ticket').value);
      if (!Number.isFinite(n) || n < 5 || n > 100) throw Error('5–100 € arasında bir fiyat gir.');
      s.ticket = n;
      app.message = 'Bilet fiyatı ' + n + ' € oldu.';
      break;
    }
    default:
      return false;
  }
  return true;
}

const split = (id) => {
  const i = id.indexOf(':');
  return [id.slice(0, i), id.slice(i + 1)];
};

root.addEventListener('click', async (e) => {
  const m = e.target.closest('[data-menu]');
  if (m && !m.disabled) return menuAction(m.dataset.menu, m.dataset.id);
  const b = e.target.closest('[data-action]');
  if (b?.dataset.action === 'setting' && !app.s) {
    const [k, v] = split(b.dataset.id);
    if (k !== 'audio') setSetting(k, k === 'speed' ? Number(v) : v);
    return render();
  }
  if (!b || !app.s || b.disabled) return;
  const a = b.dataset.action,
    id = b.dataset.id,
    s = app.s;
  try {
    switch (a) {
      case 'localPost':
        publishLocal(s,document.querySelector('#local-post-body').value,document.querySelector('#local-post-type').value,[document.querySelector('#local-option-a').value,document.querySelector('#local-option-b').value]);
        app.message='Yerel medya gönderisi yayımlandı.';break;
      case 'localClaim': claimLocal(s,id);app.message='Ödül alındı.';break;
      case 'localBuy': buyLocal(s,id);app.message='Kozmetik satın alındı.';break;
      case 'nav':
        if (id === 'mainmenu') return menuAction('menu');
        return go(id);
      case 'more':
        return moreSheet();
      case 'sport':
        app.selected = id;
        return go('sports');
      case 'transferSport':
        app.selected = id;
        app.marketPlayer = '';
        return go('transfers');
      case 'profile':
        app.marketPlayer = id;
        if (app.selected === 'football') app.trTab = 'market';
        app.page = 'transfers';
        break;
      case 'trTab':
        app.trTab = id;
        app.renewPlayer = null;
        break;
      case 'trFilter': {
        const [k, v] = split(id);
        app.trFilter[k] = v;
        break;
      }
      case 'scout':
        E.scoutPlayer(s, id);
        app.message = 'Scout yola çıktı; rapor her hafta güncellenecek.';
        break;
      case 'scoutCancel':
        E.scoutCancel(s, id);
        break;
      case 'bid': {
        const d = E.transferBid(s, id, readBid());
        app.message =
          d.stage === 'terms'
            ? 'Serbest oyuncu: doğrudan menajerle görüşebilirsin.'
            : 'Teklif gönderildi. Kulüp gelecek hafta yanıt verecek.';
        break;
      }
      case 'dealMode':
        app.dealMode = split(id)[1];
        break;
      case 'loanBid':
        E.loanBid(s, id, readLoan());
        app.message = 'Kiralama teklifi gönderildi. Kulüp gelecek hafta yanıt verecek.';
        break;
      case 'loanPlayer': {
        const r = E.loanPlayer(s, id, document.getElementById('lp-role')?.value);
        app.message = {
          accepted: 'Oyuncu ikna oldu! Sağlık kontrolü bu hafta.',
          counter: 'Oyuncu daha fazla forma süresi istiyor.',
          collapsed: 'Oyuncu kiralık gelmeyi reddetti.',
        }[r.status];
        break;
      }
      case 'loanOption':
        E.loanOption(s, id);
        app.message = 'Opsiyon kullanıldı; oyuncu artık kalıcı olarak bizim.';
        break;
      case 'loanRecall':
        E.loanRecall(s, id);
        break;
      case 'loanList':
        app.message = E.loanList(s, id)
          ? 'Oyuncu kiralık listesine kondu.'
          : 'Oyuncu kiralık listesinden çıkarıldı.';
        break;
      case 'withdraw':
        E.transferWithdraw(s, id);
        break;
      case 'acceptCounter':
        E.transferAcceptCounter(s, id);
        app.message = 'Kulüple anlaşıldı. Şimdi menajerle kişisel şartlar.';
        break;
      case 'terms': {
        const r = E.transferTerms(s, id, readTerms());
        app.message = {
          accepted: 'Menajer kabul etti! Sağlık kontrolü bu hafta yapılacak.',
          thinking: 'Menajer düşünmek için bir hafta istedi.',
          counter: 'Menajer teklifi yetersiz buldu: ' + r.tip + '.',
          collapsed: 'Menajer görüşmeleri bıraktı.',
        }[r.status];
        break;
      }
      case 'medical': {
        const [d, ok] = split(id);
        E.medicalDecision(s, d, ok === '1');
        break;
      }
      case 'incoming': {
        const [oid, act, pct] = id.split(':');
        const r = E.incomingOffer(s, oid, act, Number(pct));
        app.message =
          r.status === 'loaned'
            ? 'Oyuncu kiraya verildi.'
            : r.status === 'sold'
              ? 'Oyuncu satıldı: ' + r.fee + ' Mn €.'
              : r.status === 'countered'
                ? 'Karşı teklif iletildi; yanıt gelecek hafta.'
                : 'Teklif reddedildi.';
        break;
      }
      case 'transferList':
        app.message = E.transferList(s, id)
          ? 'Oyuncu transfer listesine kondu.'
          : 'Oyuncu listeden çıkarıldı.';
        break;
      case 'renewOpen':
        app.trTab = 'contracts';
        app.renewPlayer = id;
        app.selected = 'football';
        app.page = 'transfers';
        break;
      case 'renewClose':
        app.renewPlayer = null;
        break;
      case 'renew': {
        const r = E.renewContract(s, id, readRenewal());
        app.message =
          r.status === 'accepted'
            ? 'Sözleşme uzatıldı.'
            : r.status === 'collapsed'
              ? 'Oyuncu bu sezon sözleşme konuşmak istemiyor.'
              : 'Oyuncu daha iyi şartlar bekliyor (yaklaşık ' + r.demand.wage + ' Mn €/hf).';
        if (r.status === 'accepted') app.renewPlayer = null;
        break;
      }
      case 'budgetShift':
        E.budgetShift(s, id);
        break;
      case 'budgetRequest': {
        const r = E.budgetRequest(s);
        app.message = r.ok
          ? 'Yönetim ' + r.add + ' Mn € ek transfer bütçesi verdi.'
          : 'Yönetim ek bütçe talebini reddetti.';
        break;
      }

      case 'player':
        app.player = id;
        return go('player');
      case 'marketFilter':
        app.marketOnly = !app.marketOnly;
        break;
      case 'squadSort':
        app.squadSort = id;
        break;
      case 'live':
        return id === 'football' || !id ? openMatchCentre() : openLive(id);
      case 'replay':
        return replay(id);
      case 'cupReport': {
        const [ci, si] = id.split(':').map(Number);
        return showReport(s.empire.cups[ci]?.stages[si]?.report, 'Kupa maçı raporu');
      }
      case 'report':
        return showReport(s.teams.football.results[Number(id)]?.report);
      case 'facility':
        return document.getElementById('facility-' + id)?.scrollIntoView({ behavior: 'smooth' });
      case 'slot':
        app.tacticSlot = app.tacticSlot === Number(id) ? null : Number(id);
        break;
      case 'slotClose':
        app.tacticSlot = null;
        break;
      case 'slotPlayer': {
        const [i, pid] = split(id);
        E.setSlotPlayer(s, Number(i), pid);
        break;
      }
      case 'slotRole': {
        const [i, r] = split(id);
        E.setSlotRole(s, Number(i), r, s.teams.football.tactic.slots[Number(i)].duty);
        break;
      }
      case 'slotDuty': {
        const [i, d] = split(id);
        const sl = s.teams.football.tactic.slots[Number(i)];
        E.setSlotRole(s, Number(i), sl.role, d);
        break;
      }
      case 'instruction': {
        const [k, v] = split(id);
        E.setInstruction(s, k, v);
        break;
      }
      case 'pressAnswer': {
        const [qid, ans] = id.split('|');
        const log = E.pressAnswer(s, qid, ans);
        app.message = log.length ? 'Basın: ' + log.join(', ') + '.' : 'Yanıt kaydedildi.';
        break;
      }
      case 'pressSkip':
        E.pressSkip(s);
        break;
      case 'preTalk':
        E.setPreTalk(s, id);
        break;
      case 'playerTalk': {
        const [pid, kind] = id.split('|');
        app.message = E.talkToPlayer(s, pid, kind).text;
        break;
      }
      case 'hireStaff': {
        const r = E.hireStaff(s, id);
        app.message = (r.old ? r.old.name + ' ile yollar ayrıldı. ' : '') + 'Yeni isim göreve başladı.';
        break;
      }
      case 'trainFocus':
        E.setTrainingFocus(s, id);
        break;
      case 'trainIntensity':
        E.training(s, 'football', id);
        break;
      case 'autoPick':
        E.autoSelect(s);
        app.message = 'Yardımcı antrenör en iyi on biri seçti.';
        break;
      case 'setting': {
        const [k, v] = split(id);
        if (k === 'audio') s.audio = v === 'on';
        else setSetting(k, k === 'speed' ? Number(v) : v);
        break;
      }
      case 'next':
        await advanceWeek();
        return;
      case 'export': {
        const u = URL.createObjectURL(new Blob([JSON.stringify(s)], { type: 'application/json' }));
        const l = document.createElement('a');
        l.href = u;
        l.download =
          'club-empire-' + s.club.replace(/[^\p{L}\d]+/gu, '-') + '-s' + s.season + 'h' + s.week + '.json';
        l.click();
        setTimeout(() => URL.revokeObjectURL(u), 1000);
        return;
      }
      case 'reset':
        if (!(await ask('Bu yuvadaki kariyer silinecek. Emin misin?', 'Kariyeri sil', true))) return;
        deleteSlot(app.slot);
        return render();
      case 'slotLoad':
        loadSlot(Number(id));
        app.screen = 'game';
        app.page = 'home';
        app.message = app.s ? 'Yuva ' + (Number(id) + 1) + ' yüklendi.' : '';
        return render();
      case 'slotDelete':
        if (!(await ask('Yuva ' + (Number(id) + 1) + ' kalıcı olarak silinecek.', 'Sil', true))) return;
        deleteSlot(Number(id));
        return render();
      case 'restoreBackup':
        if (!(await ask('Son haftayı geri alıp önceki kayda dönülsün mü?', 'Geri dön'))) return;
        restoreBackup();
        app.message = 'Önceki haftanın kaydı yüklendi.';
        return render();
      case 'sell':
      case 'sellPlayer': {
        const sportId = a === 'sell' ? app.selected : 'football';
        const p = s.teams[sportId]?.roster.find((x) => x.id === id);
        if (
          !(await ask((p?.name || 'Sporcu') + " satılsın mı? Bonservisin %80'i kasaya girer.", 'Sat', true))
        )
          return;
        E.sell(s, sportId, id);
        app.message = (p?.name || 'Sporcu') + ' satıldı.';
        if (a === 'sellPlayer') app.page = 'squad';
        break;
      }
      default:
        if (s.ended) throw Error('Başkanlık görevin sona erdi.');
        if (!legacyAction(a, id)) return;
    }
    save();
  } catch (err) {
    toast(err.message, 'bad');
  }
  render();
});

root.addEventListener('change', async (e) => {
  if (e.target.dataset.ptrain || e.target.dataset.taker) {
    try {
      if (e.target.dataset.taker) E.setTaker(app.s, e.target.dataset.taker, e.target.value);
      else E.setPlayerTraining(app.s, e.target.dataset.ptrain, { [e.target.dataset.kind]: e.target.value });
      save();
    } catch (err) {
      toast(err.message, 'bad');
    }
    return render();
  }
  if (e.target.id === 'formation') {
    try {
      E.setFormation(app.s, e.target.value);
      app.tacticSlot = null;
      save();
      app.message = 'Diziliş ' + e.target.value + ' oldu. Taktik uyumu yeni sisteme alışana kadar düşer.';
    } catch (err) {
      toast(err.message, 'bad');
    }
    return render();
  }
  if (e.target.id !== 'import-save') return;
  try {
    const file = e.target.files[0];
    if (!file || file.size > 5000000) throw Error('Kayıt dosyası geçersiz.');
    const v = parseSave(await file.text());
    if (!v.club || !Number.isFinite(v.cash) || !Number.isInteger(v.week)) throw Error('Kayıt dosyası eksik.');
    if (app.s && !(await ask('Açık yuvadaki kariyer bu dosyayla değiştirilsin mi?', 'Değiştir', true)))
      return;
    app.s = v;
    app.screen = 'game';
    app.page = 'home';
    save();
    app.message = 'Kayıt yüklendi.';
  } catch (err) {
    toast(err.message, 'bad');
  }
  render();
});

root.addEventListener('submit', (e) => {
  if (e.target.id !== 'new') return;
  e.preventDefault();
  const data = Object.fromEntries(new FormData(e.target));
  app.slot = Number(data.slot) || 0;
  try {
    localStorage.setItem('clubempire-active-slot', String(app.slot));
  } catch {}
  app.s = E.migrate(E.newGame(data));
  app.screen = 'game';
  app.page = 'home';
  save();
  render();
});

root.addEventListener('input', (e) => {
  if (e.target.id !== 'market-query') return;
  app.marketQuery = e.target.value;
  const pos = e.target.selectionStart;
  render();
  const x = document.getElementById('market-query');
  x?.focus();
  x?.setSelectionRange(pos, pos);
});

root.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && e.target.matches('tr[data-action]')) e.target.click();
});

/** Club Empire is a landscape game: ask phone players in portrait to rotate (they can opt out). */
function rotateHint() {
  const el = document.createElement('div');
  el.className = 'rotate-hint';
  el.setAttribute('role', 'dialog');
  el.innerHTML =
    '<div><i aria-hidden="true">⟳</i><h2>Telefonunu yatay çevir</h2><p>Club Empire yatay ekranda oynanır: taktik tahtası, maç merkezi ve transfer görüşmeleri yan yana açılır.</p><button class="btn ghost" type="button">Dikey ekranda devam et</button></div>';
  el.querySelector('button').addEventListener('click', () => setSetting('allowPortrait', '1'));
  document.body.append(el);
  const lock = () => {
    if (matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches)
      screen.orientation?.lock?.('landscape').catch(() => {});
  };
  addEventListener('pointerdown', lock, { once: true });
}

function menuAction(action, id) {
  switch (action) {
    case 'continue':
      app.screen = 'game';
      app.page = 'home';
      break;
    case 'new':
      app.screen = 'new';
      break;
    case 'load':
      app.menuPanel = app.menuPanel === 'load' ? null : 'load';
      break;
    case 'slot':
      try {
        loadSlot(Number(id));
        app.screen = 'game';
        app.page = 'home';
        app.message = 'Yuva ' + (Number(id) + 1) + ' yüklendi.';
      } catch (err) {
        toast(err.message, 'bad');
      }
      break;
    case 'settings':
      app.screen = 'menuSettings';
      break;
    case 'back':
    case 'menu':
      app.screen = 'menu';
      app.menuPanel = null;
      break;
  }
  render();
  scrollTo(0, 0);
}

boot();
let introShown = false;
try {
  introShown = sessionStorage.getItem('clubempire-intro') === '1';
  sessionStorage.setItem('clubempire-intro', '1');
} catch {}
app.screen = 'menu';
render();
// Native APK includes every game asset; no service worker or network required.
