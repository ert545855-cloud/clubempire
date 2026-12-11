import * as E from '../engine.js';
import { esc, toast } from '../ui/dom.js';
import { app, save } from '../ui/state.js';
import { mountScene } from '../scene.js';
import { matchAudio } from '../audio.js';

export function openLive(id) {
  const s = app.s;
  try {
    E.startLive(s, id);
    save();
  } catch (e) {
    app.message = e.message;
    app.render();
    return;
  }
  const d = document.createElement('dialog');
  d.className = 'live-dialog';
  document.body.append(d);
  let timer = null,
    dispose = null;
  const audio = matchAudio();
  if (s.audio !== false) audio.start();
  function stop() {
    clearInterval(timer);
    timer = null;
  }
  function draw() {
    dispose?.();
    const m = s.live;
    if (!m) return;
    const sport = m.sport || 'football',
      q = E.matchRules[sport],
      sp = E.sports.find((x) => x.id === sport),
      t = s.teams[sport],
      ordered = [...t.roster].sort((a, b) => b.rating - a.rating),
      used = new Set((m.substitutions || []).flatMap((x) => [x.out, x.in]));
    d.innerHTML =
      '<div class="live-head"><small>' +
      sp.name.toUpperCase() +
      ' · ' +
      ({ clear: 'Güneşli', rain: 'Yağmur', snow: 'Kar', night: 'Gece' }[m.weather] || 'Güneşli') +
      ' · ' +
      m.minute +
      ' ' +
      q.unit +
      (E.isFinal(m) ? ' · TAMAMLANDI' : ' · CANLI') +
      '</small><div class="score">' +
      esc(s.club) +
      ' <strong>' +
      m.us +
      ' : ' +
      m.them +
      '</strong> ' +
      esc(m.opponent) +
      '</div></div><div class="match-tools"><button class="btn" data-live="audio">' +
      (s.audio === false ? 'Sesi aç' : 'Sesi kapat') +
      '</button><button class="btn" data-live="camera">Kamera açısı</button></div><canvas class="match3d" width="680" height="410" aria-label="3D müsabaka görünümü"></canvas><div class="live-metrics"><div><small>OYUN KONTROLÜ</small><b>%' +
      m.possession +
      ' / %' +
      (100 - m.possession) +
      '</b><progress max="100" value="' +
      m.possession +
      '"></progress></div><div><small>' +
      (sport === 'football' ? 'BEKLENEN GOL' : 'MÜSABAKA İLERLEMESİ') +
      '</small><b>' +
      (sport === 'football'
        ? m.xg[0].toFixed(2) + ' – ' + m.xg[1].toFixed(2)
        : m.minute + ' / ' + q.limit + ' ' + q.unit) +
      '</b></div></div><div class="tabs">' +
      [
        ['defend', 'Savunma'],
        ['balanced', 'Dengeli'],
        ['attack', 'Hücum'],
      ]
        .map(
          ([k, n]) =>
            '<button class="btn ' +
            (m.plan === k ? 'gold' : '') +
            '" data-plan="' +
            k +
            '">' +
            n +
            '</button>',
        )
        .join('') +
      '</div>' +
      (sport === 'football'
        ? '<div class="match-analysis"><label>Diziliş<select id="live-formation">' +
          ['4-3-3', '4-2-3-1', '3-5-2', '4-4-2']
            .map(
              (v) => '<option ' + (v === (m.formation || '4-3-3') ? 'selected' : '') + '>' + v + '</option>',
            )
            .join('') +
          '</select></label><div><small>Başarılı pas</small><b>' +
          (m.passes || [0, 0]).join(' – ') +
          '</b></div><div><small>Top kesme</small><b>' +
          (m.tackles || [0, 0]).join(' – ') +
          '</b></div></div>'
        : '') +
      '<div class="live-events">' +
      m.events
        .slice(0, 5)
        .map(
          (e) =>
            '<div class="news ' +
            (e.goal ? 'positive' : '') +
            '"><b>' +
            e.minute +
            ' ' +
            q.unit +
            ' · ' +
            esc(e.text) +
            '</b></div>',
        )
        .join('') +
      '</div>' +
      (!E.isFinal(m) && ordered.length > sp.min
        ? '<details><summary>Oyuncu değişikliği (' +
          (m.substitutions || []).length +
          '/5)</summary><label>Çıkan<select id="out">' +
          ordered
            .slice(0, sp.min)
            .filter((p) => !used.has(p.id))
            .map((p) => '<option value="' + esc(p.id) + '">' + esc(p.name) + '</option>')
            .join('') +
          '</select></label><label>Giren<select id="in">' +
          ordered
            .slice(sp.min)
            .filter((p) => !used.has(p.id) && !p.injury)
            .map((p) => '<option value="' + esc(p.id) + '">' + esc(p.name) + '</option>')
            .join('') +
          '</select></label><button class="btn" data-live="sub">Değiştir</button></details>'
        : '') +
      '<div class="tabs">' +
      (E.isFinal(m)
        ? '<button class="btn gold" data-live="finish">Sonucu kaydet</button>'
        : '<button class="btn gold" data-live="step">+' +
          q.step +
          ' ' +
          q.unit +
          '</button><button class="btn" data-live="auto">' +
          (timer ? 'Duraklat' : 'Otomatik oynat') +
          '</button>') +
      '<button class="btn" data-live="close">Çık / kaydet</button></div>';
    dispose = mountScene(d.querySelector('canvas'), { kind: 'match', sport, count: sp.min, match: m });
    if (E.isFinal(m)) stop();
  }
  function tick() {
    try {
      E.liveStep(s, s.live.plan);
      if (s.audio !== false) audio.event(s.live.events[0], s.live.sport);
      save();
      if (E.isFinal(s.live)) stop();
      draw();
    } catch (e) {
      stop();
      app.message = e.message;
      d.close();
    }
  }
  d.addEventListener('change', (e) => {
    if (e.target.id === 'live-formation') {
      E.setFormation(s, e.target.value);
      save();
      draw();
    }
  });
  d.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.plan) {
      s.live.plan = b.dataset.plan;
      save();
      draw();
    }
    switch (b.dataset.live) {
      case 'audio':
        s.audio = s.audio === false;
        save();
        if (s.audio) audio.start();
        else audio.stop();
        draw();
        break;
      case 'camera':
        s.live.camera = ((s.live.camera || 0) + 1) % 3;
        save();
        draw();
        break;
      case 'step':
        tick();
        break;
      case 'auto':
        if (timer) stop();
        else timer = setInterval(tick, 900);
        draw();
        break;
      case 'sub':
        try {
          E.substitute(s, d.querySelector('#out').value, d.querySelector('#in').value);
          save();
          draw();
        } catch (e) {
          toast(e.message, 'bad');
        }
        break;
      case 'finish':
        try {
          E.finishLive(s);
          save();
          app.message = 'Müsabaka sonucu ve haftanın diğer branşları kaydedildi.';
          d.close();
        } catch (e) {
          stop();
          app.message = e.message;
          d.close();
        }
        break;
      case 'close':
        d.close();
        break;
    }
  });
  d.onclose = () => {
    stop();
    audio.close();
    dispose?.();
    d.remove();
    app.render();
  };
  draw();
  d.showModal();
}
