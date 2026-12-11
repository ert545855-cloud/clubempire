// FM-style media and man-management: weekly press conference, one-to-one player talks, pre-match team talk.
import { clamp } from './model.js';

const key = (s) => s.season + ':' + s.week;
const avg = (p) => (p.stats?.apps ? p.stats.ratingSum / p.stats.apps : null);

function q(id, text, answers) {
  return { id, text, answers, answer: null };
}
/** Builds (once per week) three context-aware press questions. */
export function pressConference(s, ctx) {
  const t = s.teams.football;
  if (!t?.tactic) return null;
  if (s.press?.key === key(s)) return s.press;
  const opp = ctx.nextOpponent();
  const ours = ctx.strength(),
    theirs = opp?.q ?? ours;
  const fav = ours >= theirs + 3,
    under = theirs >= ours + 3;
  const questions = [];
  if (opp)
    questions.push(
      q(
        'opp',
        fav
          ? opp.name + ' karşısında favori gösteriliyorsunuz. Bu maçtan ne bekliyorsunuz?'
          : under
            ? opp.name + ' kâğıt üzerinde sizden güçlü. Şansınızı nasıl görüyorsunuz?'
            : opp.name + ' ile dengeli bir maç bekleniyor. Yorumunuz nedir?',
        [
          {
            id: 'confident',
            text: 'Kazanmak için sahaya çıkacağız.',
            fx: { morale: 3, opp: fav ? 0.15 : 0.05, support: 1 },
          },
          {
            id: 'respect',
            text: 'Rakibimize saygı duyuyoruz; zor bir maç olacak.',
            fx: { morale: 1, opp: -0.05 },
          },
          { id: 'cocky', text: 'Bu maçı rahat kazanırız.', fx: { morale: 5, opp: 0.3, support: 2 } },
          { id: 'deflect', text: 'Sadece kendi oyunumuza odaklanıyoruz.', fx: {} },
        ],
      ),
    );
  const last = t.last;
  if (last && last.season === s.season)
    questions.push(
      last.us > last.them
        ? q(
            'result',
            'Son maçtaki ' + last.us + '–' + last.them + ' galibiyeti nasıl değerlendiriyorsunuz?',
            [
              { id: 'team', text: 'Bütün takım harika iş çıkardı.', fx: { morale: 3 } },
              {
                id: 'humble',
                text: 'Güzel ama daha gidecek çok yolumuz var.',
                fx: { morale: 1, support: 1 },
              },
              { id: 'fans', text: 'Bu galibiyet taraftarımızındır.', fx: { support: 3 } },
            ],
          )
        : last.us < last.them
          ? q('result', last.us + '–' + last.them + ' yenilgisinin sebebi neydi?', [
              {
                id: 'protect',
                text: 'Sorumluluk bende, oyuncularımın arkasındayım.',
                fx: { morale: 3, support: -1 },
              },
              {
                id: 'criticize',
                text: 'Oyuncularımdan çok daha fazlasını bekliyorum.',
                fx: { morale: -4, edge: 0.12 },
              },
              { id: 'referee', text: 'Hakem kararları maçı etkiledi.', fx: { support: 2, reputation: -1 } },
            ])
          : q('result', 'Beraberliği nasıl yorumluyorsunuz?', [
              { id: 'positive', text: 'Bir puan da değerli, seriyi sürdürüyoruz.', fx: { morale: 2 } },
              { id: 'lost', text: 'İki puan kaybettik, memnun değilim.', fx: { morale: -1, edge: 0.06 } },
            ]),
    );
  const formed = t.roster.filter((p) => avg(p) && p.stats.apps >= 3).sort((a, b) => avg(b) - avg(a));
  const star = formed[0],
    poor = formed.at(-1);
  if (star && ctx.rnd() < 0.5)
    questions.push(
      q('player:' + star.id, star.name + ' son haftalarda çok formda. Onun hakkında ne düşünüyorsunuz?', [
        { id: 'praise', text: 'Ligin en iyilerinden biri olma yolunda.', fx: { player: [star.id, 6] } },
        {
          id: 'demand',
          text: 'Daha iyisini yapabileceğini biliyorum.',
          fx: { player: [star.id, star.attrs.determination >= 14 ? 3 : -2] },
        },
        { id: 'team', text: 'Bireyler değil, takım önemli.', fx: { morale: 1 } },
      ]),
    );
  else if (poor && avg(poor) < 6.5)
    questions.push(
      q('player:' + poor.id, poor.name + ' formsuz görünüyor. Kadroda kalacak mı?', [
        { id: 'back', text: 'Ona güveniyorum, toparlanacak.', fx: { player: [poor.id, 6] } },
        { id: 'demand', text: 'Herkes formayı hak etmek zorunda.', fx: { player: [poor.id, -5], morale: 1 } },
        { id: 'skip', text: 'Bireysel konulara girmeyeceğim.', fx: {} },
      ]),
    );
  const window = s.tw && s.week >= 1 && ctx.windowOpen();
  const target = [...t.roster].sort((a, b) => b.rating - a.rating)[0];
  if (window && target && questions.length < 3)
    questions.push(
      q('rumour:' + target.id, target.name + ' için büyük kulüplerin ilgisi konuşuluyor. Satılık mı?', [
        {
          id: 'notForSale',
          text: 'Satılık değil, burada kalacak.',
          fx: { player: [target.id, (target.traits?.ambition ?? 10) >= 15 ? -5 : 5], support: 2 },
        },
        {
          id: 'price',
          text: 'Doğru teklif gelirse konuşuruz.',
          fx: { player: [target.id, -3], interest: target.id },
        },
        { id: 'noComment', text: 'Söylentilere yorum yapmam.', fx: {} },
      ]),
    );
  if (questions.length < 3)
    questions.push(
      q(
        'board',
        s.support < 45
          ? 'Yönetimin sabrının tükendiği konuşuluyor. Göreviniz tehlikede mi?'
          : 'Sezon hedefinize ulaşabilecek misiniz?',
        [
          { id: 'confident', text: 'Hedefimize ulaşacağımızdan şüphem yok.', fx: { support: 2, morale: 1 } },
          { id: 'honest', text: 'Zorlanıyoruz ama doğru yoldayız.', fx: { support: 1 } },
          { id: 'blame', text: 'Sakatlıklar ve fikstür bizi zorladı.', fx: { morale: 1, support: -1 } },
        ],
      ),
    );
  s.press = { key: key(s), questions: questions.slice(0, 3), done: false, oppEdge: 0, edge: 0, summary: [] };
  return s.press;
}
function applyFx(s, fx, log) {
  const t = s.teams.football;
  if (fx.morale) {
    t.morale = clamp((t.morale ?? 65) + fx.morale, 20, 100);
    log.push('takım morali ' + (fx.morale > 0 ? '+' : '') + fx.morale);
  }
  if (fx.support) {
    s.support = clamp(s.support + fx.support, 0, 100);
    log.push('taraftar desteği ' + (fx.support > 0 ? '+' : '') + fx.support);
  }
  if (fx.reputation) s.reputation = clamp(s.reputation + fx.reputation, 0, 100);
  if (fx.opp) {
    s.press.oppEdge += fx.opp;
    if (fx.opp > 0.1) log.push('rakip motive oldu');
  }
  if (fx.edge) {
    s.press.edge += fx.edge;
    log.push('takım tepki göstermek istiyor');
  }
  if (fx.player) {
    const p = t.roster.find((x) => x.id === fx.player[0]);
    if (p) {
      p.morale = clamp((p.morale ?? 70) + fx.player[1], 10, 100);
      log.push(p.name + ' morali ' + (fx.player[1] > 0 ? '+' : '') + fx.player[1]);
    }
  }
  if (fx.interest) {
    const p = t.roster.find((x) => x.id === fx.interest);
    if (p) p.listed = true;
    log.push('kulüpler teklif hazırlayabilir');
  }
}
export function answerPress(s, qid, answerId, ctx) {
  const press = pressConference(s, ctx);
  const question = press?.questions.find((x) => x.id === qid);
  if (!question || question.answer) throw Error('Bu soru yanıtlanamaz.');
  const a = question.answers.find((x) => x.id === answerId);
  if (!a) throw Error('Geçersiz yanıt.');
  question.answer = a.id;
  const log = [];
  applyFx(s, a.fx, log);
  press.summary.push(log.join(', ') || 'etkisi yok');
  if (press.questions.every((x) => x.answer)) press.done = true;
  return log;
}
export function skipPress(s, ctx) {
  const press = pressConference(s, ctx);
  if (!press || press.done) throw Error('Basın toplantısı yok.');
  press.done = true;
  press.skipped = true;
  s.support = clamp(s.support - 1, 0, 100);
  press.summary.push('Yardımcı antrenör toplantıya katıldı; basın tepkili (taraftar desteği −1).');
}

export const PLAYER_TALKS = {
  praise: 'Formunu öv',
  criticize: 'Formunu eleştir',
  playingTime: 'Daha fazla süre sözü ver',
  stay: 'Kalması için ikna et',
  motivate: 'Moral ver',
};
/** One-to-one conversation; once every four weeks per player. */
export function playerTalk(s, id, kind, ctx) {
  const t = s.teams.football,
    p = t?.roster.find((x) => x.id === id);
  if (!p) throw Error('Oyuncu bulunamadı.');
  if (!PLAYER_TALKS[kind]) throw Error('Geçersiz konuşma.');
  const now = s.season * 100 + s.week;
  if (p.talked && now - p.talked < 4)
    throw Error(p.name + ' ile yakın zamanda konuştun; birkaç hafta bekle.');
  p.talked = now;
  const a = avg(p),
    tr = p.traits || {};
  let delta = 0,
    text;
  if (kind === 'praise') {
    if (a && a >= 6.9) [delta, text] = [8, p.name + ' övgüden çok memnun kaldı.'];
    else [delta, text] = [-3, p.name + ' övgüyü samimi bulmadı; formunun farkında.'];
  } else if (kind === 'criticize') {
    if (a && a < 6.5) {
      delta = (p.attrs?.determination ?? 10) >= 13 ? 4 : -6;
      text =
        delta > 0
          ? p.name + ' eleştiriyi kabul etti ve daha çok çalışacağını söyledi.'
          : p.name + ' eleştiriye kırıldı.';
    } else [delta, text] = [-8, p.name + ' eleştiriyi haksız buldu ve öfkelendi.'];
  } else if (kind === 'playingTime') {
    const role = p.promise?.role === 'important' || p.promise?.role === 'star' ? p.promise.role : 'important';
    p.promise = { role, season: s.season, broken: false };
    [delta, text] = [10, p.name + ' daha fazla forma süresi sözüne sevindi. Söz tutulmazsa morali çöker.'];
  } else if (kind === 'stay') {
    if (!p.wantsOut) [delta, text] = [0, p.name + ' zaten ayrılmayı düşünmüyor.'];
    else if (ctx.rnd() < 0.25 + (tr.loyalty ?? 10) / 30) {
      p.wantsOut = false;
      [delta, text] = [12, p.name + ' ikna oldu ve kalmaya karar verdi.'];
    } else [delta, text] = [-5, p.name + ' kararından vazgeçmedi.'];
  } else if (kind === 'motivate') {
    delta = (p.morale ?? 70) < 50 ? 6 : 2;
    text = p.name + ' konuşmadan sonra daha istekli görünüyor.';
  }
  p.morale = clamp((p.morale ?? 70) + delta, 10, 100);
  return { delta, text };
}

export const PRE_TALKS = {
  calm: 'Sakin olun, oyunumuzu oynayalım',
  encourage: 'Size inanıyorum',
  noPressure: 'Üzerinizde baskı yok',
  demand: 'Bugün kazanmak zorundayız',
  fire: 'Sahada her topa savaşacağız!',
};
/** Pre-match team talk effect for the first half, judged against the odds. */
export function preTalkFit(kind, favourite, underdog, rnd) {
  return (
    {
      calm: favourite ? 0.2 : 0.1,
      encourage: underdog ? 0.25 : 0.12,
      noPressure: underdog ? 0.3 : favourite ? -0.15 : 0.05,
      demand: favourite ? 0.22 : underdog ? -0.15 : 0.1,
      fire: rnd() < 0.6 ? 0.3 : -0.2,
    }[kind] ?? 0
  );
}
