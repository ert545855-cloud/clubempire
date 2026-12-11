// FM-style 2D match view. Draws both teams from their real formation slots and replays the engine's
// actions of the last minute (who had the ball, where, and what they did) as a moving ball.
import { slotCoords, FORMATIONS, POSITIONS } from './football/model.js';

const ZONE_DEPTH = [18, 42, 66, 87];
const LANE = [18, 50, 82];
const lerp = (a, b, t) => a + (b - a) * t;

function teamDots(team, side, possession, zone) {
  const players = team.players.filter((p) => p.status === 'pitch');
  const shape = FORMATIONS[team.formation] || FORMATIONS['4-3-3'];
  const coords = slotCoords(team.formation);
  const used = new Set();
  return players.map((p) => {
    let idx = shape.findIndex((pos, i) => pos === p.pos && !used.has(i));
    if (idx < 0) idx = shape.findIndex((_, i) => !used.has(i));
    used.add(idx);
    const c = coords[idx] || { x: POSITIONS[p.pos]?.x ?? 50, y: POSITIONS[p.pos]?.y ?? 50 };
    // Team block moves with the ball: up the pitch in possession, compact and deep without it.
    let depth = c.y * 0.92 + 3;
    if (p.pos !== 'GK') depth += possession ? (zone - 1) * 8 : -(zone - 1) * 6;
    depth = Math.max(3, Math.min(95, depth));
    const X = side === 0 ? depth : 100 - depth,
      Y = side === 0 ? c.x : 100 - c.x;
    return { id: p.id, X, Y, side, name: p.name, pos: p.pos };
  });
}

export function mount2D(canvas, m, colors = { us: '#e9c26a', them: '#9cc4e4' }) {
  const ctx = canvas.getContext('2d');
  let raf = 0,
    clock = -1,
    t0 = performance.now(),
    ball = { X: 50, Y: 50 },
    dots = new Map();
  const duration = () => Math.max(900, Math.min(5000, (m.trace?.length || 1) * 380));
  function frame(now) {
    const W = canvas.width,
      H = canvas.height;
    if (m.clock !== clock) {
      clock = m.clock;
      t0 = now;
    }
    const trace = m.trace?.length
      ? m.trace
      : [{ s: m.ball?.team ?? 0, z: m.ball?.zone ?? 1, l: m.ball?.lane ?? 1, c: null, k: 'pass' }];
    const prog = Math.min(1, (now - t0) / duration());
    const f = prog * (trace.length - 1),
      i = Math.floor(f),
      a = trace[i],
      b = trace[Math.min(i + 1, trace.length - 1)];
    const point = (st) => {
      const depth = ZONE_DEPTH[st.z],
        lane = LANE[st.l ?? 1];
      return st.s === 0 ? { X: depth, Y: lane } : { X: 100 - depth, Y: 100 - lane };
    };
    const pa = point(a),
      pb = point(b),
      k = f - i;
    const target = { X: lerp(pa.X, pb.X, k), Y: lerp(pa.Y, pb.Y, k) };
    ball = { X: lerp(ball.X, target.X, 0.18), Y: lerp(ball.Y, target.Y, 0.18) };
    // Pitch
    ctx.fillStyle = '#1f6b43';
    ctx.fillRect(0, 0, W, H);
    for (let s = 0; s < 10; s++) {
      if (s % 2) continue;
      ctx.fillStyle = '#23744a';
      ctx.fillRect((s * W) / 10, 0, W / 10, H);
    }
    const px = (X) => 14 + (X / 100) * (W - 28),
      py = (Y) => 14 + (Y / 100) * (H - 28);
    ctx.strokeStyle = 'rgba(255,255,255,.75)';
    ctx.lineWidth = 2;
    ctx.strokeRect(px(0), py(0), px(100) - px(0), py(100) - py(0));
    ctx.beginPath();
    ctx.moveTo(px(50), py(0));
    ctx.lineTo(px(50), py(100));
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(px(50), py(50), (H - 28) * 0.13, 0, Math.PI * 2);
    ctx.stroke();
    for (const side of [0, 1]) {
      const x0 = side ? px(100 - 16) : px(0),
        w = px(16) - px(0);
      ctx.strokeRect(x0, py(22), w, py(78) - py(22));
      const g = side ? px(100 - 6) : px(0);
      ctx.strokeRect(g, py(38), px(6) - px(0), py(62) - py(38));
    }
    // Players
    const possession = a.s;
    const all = [
      ...teamDots(m.teams[0], 0, possession === 0, possession === 0 ? a.z : 3 - a.z),
      ...teamDots(m.teams[1], 1, possession === 1, possession === 1 ? a.z : 3 - a.z),
    ];
    for (const d of all) {
      const prev = dots.get(d.id) || d;
      let X = lerp(prev.X, d.X, 0.08),
        Y = lerp(prev.Y, d.Y, 0.08);
      if (d.id === a.c) {
        X = lerp(prev.X, ball.X - (d.side === 0 ? 1.2 : -1.2), 0.25);
        Y = lerp(prev.Y, ball.Y, 0.25);
      }
      dots.set(d.id, { ...d, X, Y });
      const r = Math.max(5, W * 0.0105);
      ctx.beginPath();
      ctx.arc(px(X), py(Y), r, 0, Math.PI * 2);
      ctx.fillStyle =
        d.pos === 'GK' ? (d.side === 0 ? '#f3f0e6' : '#ffb27a') : d.side === 0 ? colors.us : colors.them;
      ctx.fill();
      ctx.lineWidth = d.id === a.c ? 3 : 1.5;
      ctx.strokeStyle = d.id === a.c ? '#fff' : 'rgba(0,0,0,.55)';
      ctx.stroke();
      if (d.id === a.c) {
        ctx.font = '600 ' + Math.max(11, W * 0.016) + 'px system-ui, sans-serif';
        ctx.fillStyle = '#fff';
        ctx.textAlign = 'center';
        ctx.fillText(d.name, px(X), py(Y) - r - 5);
      }
    }
    // Ball
    ctx.beginPath();
    ctx.arc(px(ball.X), py(ball.Y), Math.max(3.5, W * 0.006), 0, Math.PI * 2);
    ctx.fillStyle = '#fff';
    ctx.fill();
    ctx.strokeStyle = '#111';
    ctx.lineWidth = 1;
    ctx.stroke();
    // Action label
    const label = {
      pass: 'Pas',
      long: 'Uzun top',
      dribble: 'Çalım',
      through: 'Ara pası',
      cross: 'Orta',
      shot: 'Şut',
      longShot: 'Uzaktan şut',
      corner: 'Korner',
      freekick: 'Serbest vuruş',
    }[a.k];
    if (label) {
      ctx.font = '600 ' + Math.max(12, W * 0.018) + 'px system-ui, sans-serif';
      ctx.fillStyle = 'rgba(0,0,0,.55)';
      ctx.fillRect(10, 10, ctx.measureText(label).width + 16, 24);
      ctx.fillStyle = a.s === 0 ? colors.us : colors.them;
      ctx.textAlign = 'left';
      ctx.fillText(label, 18, 27);
    }
    raf = requestAnimationFrame(frame);
  }
  raf = requestAnimationFrame(frame);
  return () => cancelAnimationFrame(raf);
}
