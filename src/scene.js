// Lightweight procedural 3D scene rendered on Canvas with a perspective camera.
// World-space vertices, depth-sorted faces, animated players and cast-shadow approximations.
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
function mountFallback(canvas, { kind, sport = 'football', count = 11, match, levels = {} }) {
  if (!canvas) return () => {};
  const ctx = canvas.getContext('2d');
  if (!ctx) return () => {};
  let frame = 0,
    dead = false,
    angle = 0,
    lastDraw = 0;
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let ball = { x: 0, z: 0, y: 1, vx: 0, vz: 0, vy: 0 };
  let players = [];
  const W = canvas.width,
    H = canvas.height,
    project = ([x, y, z]) => {
      const ca = Math.cos(angle),
        sa = Math.sin(angle),
        u = x * ca - z * sa,
        v = x * sa + z * ca;
      const depth = v * 0.65 - y * 0.58 + 260;
      const k = 300 / Math.max(80, depth);
      return [W * 0.5 + u * k * 2.8, H * 0.53 + (v * 0.48 - y * 0.87) * k * 2.8, depth];
    };
  let faces = [];
  function face(vertices, color, stroke) {
    const pts = vertices.map(project);
    faces.push({ pts, color, stroke, depth: pts.reduce((a, p) => a + p[2], 0) / pts.length });
  }
  function box(x, y, z, w, h, d, c) {
    const a = [x, y, z],
      b = [x + w, y, z],
      cc = [x + w, y, z + d],
      e = [x, y, z + d],
      f = [x, y + h, z],
      g = [x + w, y + h, z],
      j = [x + w, y + h, z + d],
      k = [x, y + h, z + d];
    face([a, b, g, f], c[1]);
    face([b, cc, j, g], c[2]);
    face([cc, e, k, j], c[1]);
    face([e, a, f, k], c[2]);
    face([f, g, j, k], c[0]);
  }
  const ground = (x, z, w, d, color) =>
    face(
      [
        [x, 0, z],
        [x + w, 0, z],
        [x + w, 0, z + d],
        [x, 0, z + d],
      ],
      color,
    );
  const gold = ['#d6bd7d', '#8c6c35', '#5c482e'],
    steel = ['#819eab', '#324e61', '#20394a'],
    glass = ['#72a1b1', '#234e65', '#163347'],
    green = ['#659a62', '#356244', '#234536'];
  function capsule(x, y, z, r, h, c) {
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4,
        b = ((i + 1) * Math.PI) / 4;
      face(
        [
          [x + r * Math.cos(a), y, z + r * Math.sin(a)],
          [x + r * Math.cos(b), y, z + r * Math.sin(b)],
          [x + r * Math.cos(b), y + h, z + r * Math.sin(b)],
          [x + r * Math.cos(a), y + h, z + r * Math.sin(a)],
        ],
        c[i % 3],
      );
    }
    face(
      Array.from({ length: 8 }, (_, i) => [
        x + r * Math.cos((i * Math.PI) / 4),
        y + h,
        z + r * Math.sin((i * Math.PI) / 4),
      ]),
      c[0],
    );
  }
  function limb(a, b, r, c) {
    const dx = b[0] - a[0],
      dz = b[2] - a[2],
      len = Math.hypot(dx, dz) || 1,
      ox = (-dz / len) * r,
      oz = (dx / len) * r;
    face(
      [
        [a[0] + ox, a[1], a[2] + oz],
        [a[0] - ox, a[1], a[2] - oz],
        [b[0] - ox, b[1], b[2] - oz],
        [b[0] + ox, b[1], b[2] + oz],
      ],
      c[1],
    );
    face(
      [
        [a[0] + r, a[1], a[2]],
        [a[0] - r, a[1], a[2]],
        [b[0] - r, b[1], b[2]],
        [b[0] + r, b[1], b[2]],
      ],
      c[0],
    );
  }
  function tree(x, z) {
    box(x - 1, 0, z - 1, 2, 5, 2, ['#9c8060', '#6a503a', '#483526']);
    box(x - 4, 4, z - 4, 8, 9, 8, green);
  }
  function stadium(x, z, w, d, h) {
    for (let i = 0; i < 4; i++) {
      const inset = i * 3;
      box(x + inset, (i * h) / 4, z + inset, w - 2 * inset, h / 4, 3, steel);
      box(x + inset, (i * h) / 4, z + d - inset - 3, w - 2 * inset, h / 4, 3, steel);
      box(x + inset, (i * h) / 4, z + inset, 3, h / 4, d - 2 * inset, steel);
      box(x + w - inset - 3, (i * h) / 4, z + inset, 3, h / 4, d - 2 * inset, steel);
    }
    ground(x + 8, z + 8, w - 16, d - 16, '#3e8b58');
  }
  function building(x, z, w, d, l, c) {
    if (!l) {
      ground(x, z, w, d, '#53695c');
      return;
    }
    const h = 7 + l * 4;
    box(x, 0, z, w, h, d, c);
    for (let floor = 1; floor <= l; floor++) {
      for (let i = 3; i < w - 3; i += 7) {
        box(x + i, floor * 4, z - 0.2, 4, 2, 0.35, gold);
        box(x + i, floor * 4, z + d - 0.1, 4, 2, 0.35, gold);
      }
    }
  }
  function campus() {
    ground(-95, -68, 190, 136, '#314e3e');
    ground(-95, -5, 190, 10, '#76827d');
    ground(-5, -68, 10, 136, '#76827d');
    const l = levels;
    if (l.stadium) stadium(-30, -54, 60, 42, 6 + l.stadium * 3);
    else ground(-30, -54, 60, 42, '#617365');
    building(-83, -49, 39, 28, l.academy, glass);
    building(44, -45, 36, 26, l.arena, steel);
    building(-80, 10, 36, 23, l.medical, glass);
    building(43, 8, 37, 24, l.esports, ['#8c76bc', '#49366d', '#292748']);
    building(-24, 12, 18, 22, l.hotel, gold);
    building(-76, 41, 40, 19, l.shop, gold);
    building(43, 40, 38, 21, l.media, glass);
    for (let i = 0; i < 20; i++) {
      tree(-91 + i * 9.5, 65);
      tree(-91 + i * 9.5, -63);
    }
    for (let i = 0; i < 5; i++) {
      tree(-35, 12 + i * 9);
      tree(34, 12 + i * 9);
    }
  }
  function matchView(time) {
    const fps = ['esports', 'moba'].includes(sport),
      football = sport === 'football',
      court = !football && !fps;
    ground(-90, -55, 180, 110, '#172b38');
    for (let i = 0; i < 10; i++)
      ground(
        -80 + i * 16,
        -44,
        16,
        88,
        fps
          ? i % 2
            ? '#343d50'
            : '#3d4859'
          : court
            ? i % 2
              ? '#b68350'
              : '#ba8d5a'
            : i % 2
              ? '#31754a'
              : '#3a8554',
      );
    for (const z of [-45, 45]) box(-81, 0, z, 162, 0.16, 0.6, ['#fff7dd', '#eee9cf', '#eee9cf']);
    for (const x of [-81, 81, 0]) box(x, 0, -45, 0.6, 0.16, 90, ['#fff7dd', '#eee9cf', '#eee9cf']);
    for (let i = 0; i < 28; i++) {
      let a = (i / 28) * Math.PI * 2,
        b = ((i + 1) / 28) * Math.PI * 2;
      face(
        [
          [Math.cos(a) * 13, 0, Math.sin(a) * 13],
          [Math.cos(b) * 13, 0, Math.sin(b) * 13],
          [Math.cos(b) * 12.5, 0.03, Math.sin(b) * 12.5],
          [Math.cos(a) * 12.5, 0.03, Math.sin(a) * 12.5],
        ],
        '#eee9cf',
      );
    }
    if (fps) {
      for (const [x, z] of [
        [-30, -18],
        [25, 20],
        [30, -26],
        [-15, 30],
      ])
        box(x, 0, z, 15, 7, 10, steel);
    } else {
      for (const x of [-80, 78]) {
        box(x, 0, -11, 2, 8, 1.1, steel);
        box(x, 0, 10, 2, 8, 1.1, steel);
        box(x, 7, -11, 2, 1, 22, steel);
      }
    }
    for (let i = 0; i < 12; i++) {
      box(-90 + i * 15, 0, -55, 14, 4, 8, steel);
      box(-90 + i * 15, 0, 47, 14, 4, 8, steel);
    }

    const shift = ((match?.possession ?? 50) - 50) * 0.25,
      phase = (match?.minute ?? 0) * 0.4,
      play = match?.play || {},
      sideOn = play.side ?? 0;
    for (let i = 0; i < 18; i++) {
      const x = -88 + i * 10;
      for (let row = 0; row < 2; row++) {
        const z = row ? 50 : -50;
        box(x, 4, z, 9, 2.4, 3, steel);
        for (let k = 0; k < 3; k++) {
          const shade = ['#cba66b', '#b7c1c4', '#596e86', '#b64e53'][(i + k + row) % 4];
          capsule(x + 2 + k * 2.5, 6.4, z, 0.65, 1.5, [shade, shade, '#28384c']);
        }
      }
    }
    for (const x of [-87, 87]) {
      box(x, 0, -49, 1, 24, 1, steel);
      box(x - 3, 23, -50, 6, 2, 3, ['#fff4ce', '#bac0a9', '#e0e7e1']);
    }
    if (!players.length)
      players = Array.from({ length: count * 2 }, (_, i) => {
        const side = Math.floor(i / count),
          n = i % count;
        return {
          side,
          n,
          x: (side ? 1 : -1) * (65 - Math.floor(n / 3) * 14),
          z: n === 0 && football ? 0 : ((n % 3) - 1) * 26,
        };
      });
    const targetX = play.goal ? (sideOn === 0 ? 79 : -79) : sideOn === 0 ? 35 : -35,
      targetZ = Math.sin(phase) * 22;
    ball.vx += (targetX - ball.x) * 0.025;
    ball.vz += (targetZ - ball.z) * 0.025;
    ball.vx *= 0.87;
    ball.vz *= 0.87;
    ball.x = clamp(ball.x + ball.vx, -82, 82);
    ball.z = clamp(ball.z + ball.vz, -44, 44);
    if (play.shot && ball.y <= 1.05 && Math.abs(ball.vx) > 1) ball.vy = 1.5;
    ball.vy -= 0.12;
    ball.y += ball.vy;
    if (ball.y < 1) {
      ball.y = 1;
      ball.vy = Math.abs(ball.vy) * 0.42;
    }
    for (const a of players) {
      const { side, n } = a,
        color = side ? ['#ede9e2', '#bb3d4c', '#832b38'] : ['#e9c37a', '#20384b', '#0d1829'];
      const bx = (side ? 1 : -1) * (65 - Math.floor(n / 3) * 14) + shift,
        bz = n === 0 && football ? 0 : ((n % 3) - 1) * 26,
        near = n === 0 && football ? 0 : 0.18;
      a.x += (clamp(bx + (ball.x - bx) * near + Math.sin(time * 1.2 + n) * 3, -78, 78) - a.x) * 0.1;
      a.z += (clamp(bz + (ball.z - bz) * near + Math.cos(time * 1.4 + n) * 4, -42, 42) - a.z) * 0.1;
      const x = a.x,
        z = a.z,
        stride = Math.sin(time * 7 + n) * 1.8;
      ground(x - 2.6, z - 1.6, 5.2, 3.2, '#203d34');
      for (const sign of [-1, 1]) {
        const hip = [x + sign * 0.9, 4, z],
          knee = [x + sign * 1.1, 2.2, z + stride * sign],
          foot = [x + sign * 1.1, 0.3, z + stride * sign * 1.5];
        limb(hip, knee, 0.85, color);
        limb(knee, foot, 0.65, ['#e4c5a8', '#94715d', '#684c42']);
        box(foot[0] - 0.65, 0, foot[2] - 0.7, 1.3, 0.6, 1.8, steel);
        limb([x + sign * 1.8, 7, z], [x + sign * 2.6, 5.8, z - stride * sign * 0.4], 0.7, color);
        limb([x + sign * 2.6, 5.8, z - stride * sign * 0.4], [x + sign * 2.4, 4.5, z - stride * sign], 0.55, [
          '#e4c5a8',
          '#a8795c',
          '#80563f',
        ]);
      }
      capsule(x, 4, z, 1.9, 3.8, color);
      capsule(x, 7.8, z, 1.15, 2.2, ['#e0b28e', '#ae7957', '#7e523c']);
      capsule(x, 9.6, z, 1.18, 0.55, ['#372d2c', '#252127', '#17181b']);
    }
    ground(ball.x - 1, ball.z - 1, 2, 2, '#263c33');
    capsule(ball.x, ball.y - 0.5, ball.z, 0.8, 1.5, ['#ffffff', '#d8dedb', '#929a9b']);
  }
  function draw(ms) {
    if (dead || !canvas.isConnected) {
      dead = true;
      return;
    }
    if (ms - lastDraw < 32) {
      frame = requestAnimationFrame(draw);
      return;
    }
    lastDraw = ms;
    angle = kind === 'campus' ? 0.12 + Math.sin(ms / 9000) * 0.11 : [0.06, 0.45, -0.35][match?.camera || 0];
    faces = [];
    if (kind === 'campus') campus();
    else matchView(ms / 1000);
    const bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#122e43');
    bg.addColorStop(1, '#091b25');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);
    faces.sort((a, b) => b.depth - a.depth);
    for (const f of faces) {
      ctx.beginPath();
      f.pts.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])));
      ctx.closePath();
      ctx.fillStyle = f.color;
      ctx.fill();
      if (f.stroke) {
        ctx.strokeStyle = f.stroke;
        ctx.stroke();
      }
    }
    ctx.fillStyle = '#d9c796';
    ctx.font = '12px system-ui';
    ctx.fillText(kind === 'campus' ? 'CLUB EMPIRE / KAMPÜS 3D' : 'CLUB EMPIRE / 3D TEMSİLİ MAÇ', 15, 22);
    if (!reduced) frame = requestAnimationFrame(draw);
  }
  frame = requestAnimationFrame(draw);
  return () => {
    dead = true;
    cancelAnimationFrame(frame);
  };
}

// The optimized WebGL bundle is built locally and included in the APK. Older devices use Canvas.
export function mountScene(canvas, opts) {
  if (!canvas) return () => {};
  let closed = false,
    stop = null;
  import('./scene-webgl.bundle.js')
    .then((mod) => {
      if (closed || !canvas.isConnected) return;
      try {
        stop = mod.mountWebGL(canvas, opts);
      } catch (e) {
        console.warn('WebGL fallback', e.message);
        const copy = canvas.cloneNode(false);
        canvas.replaceWith(copy);
        stop = mountFallback(copy, opts);
      }
    })
    .catch(() => {
      if (!closed && canvas.isConnected) stop = mountFallback(canvas, opts);
    });
  return () => {
    closed = true;
    stop?.();
  };
}
