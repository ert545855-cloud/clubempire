// Deterministic spatial football possession simulation, in metres.
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const formations = {
  '4-3-3': [4, 3, 3],
  '4-2-3-1': [4, 2, 3, 1],
  '3-5-2': [3, 5, 2],
  '4-4-2': [4, 4, 2],
  '4-1-4-1': [4, 1, 4, 1],
  '3-4-3': [3, 4, 3],
  '5-3-2': [5, 3, 2],
  '4-3-1-2': [4, 3, 1, 2],
};
export function lineup(shape = '4-3-3', side = 0) {
  const rows = formations[shape] || formations['4-3-3'],
    sign = side ? 1 : -1,
    out = [{ n: 0, x: sign * 48, z: 0 }];
  rows.forEach((n, i) => {
    for (let j = 0; j < n; j++)
      out.push({
        n: out.length,
        x: sign * (32 - (i * 55) / Math.max(1, rows.length - 1)),
        z: (j - (n - 1) / 2) * Math.min(13, 55 / n),
      });
  });
  return out;
}
export function phasePlay({ side = 0, shape = '4-3-3', plan = 'balanced', random = Math.random } = {}) {
  const attack = lineup(shape, side),
    def = lineup('4-4-2', 1 - side),
    dir = side ? -1 : 1;
  let carrier = attack[5],
    ball = { x: carrier.x, z: carrier.z },
    path = [[ball.x, 0.22, ball.z]],
    passes = 0,
    tackles = 0;
  const frames = [];
  for (let k = 0; k < 12; k++) {
    const targets = attack.filter((p) => p.n !== carrier.n && p.n !== 0);
    const next = targets
      .map((p) => ({
        p,
        v: (p.x - carrier.x) * dir * 0.055 - Math.abs(p.z - carrier.z) * 0.018 + random() * 2,
      }))
      .sort((a, b) => b.v - a.v)[0].p;
    const distance = Math.hypot(next.x - ball.x, next.z - ball.z),
      near = Math.min(...def.map((p) => Math.hypot(p.x - next.x, p.z - next.z)));
    const risk = clamp(
      0.09 + distance * 0.004 + (near < 5 ? 0.18 : 0) + (plan === 'attack' ? 0.06 : 0),
      0.06,
      0.55,
    );
    const intercepted = random() < risk;
    const end = intercepted
      ? def.reduce((a, b) =>
          Math.hypot(a.x - next.x, a.z - next.z) < Math.hypot(b.x - next.x, b.z - next.z) ? a : b,
        )
      : next;
    for (let j = 1; j <= 4; j++) {
      const t = j / 4;
      path.push([
        ball.x + (end.x - ball.x) * t,
        0.22 + Math.sin(t * Math.PI) * 0.3,
        ball.z + (end.z - ball.z) * t,
      ]);
    }
    ball = { x: end.x, z: end.z };
    if (intercepted) tackles++;
    else passes++;
    frames.push({ x: ball.x, z: ball.z, intercepted });
    if (intercepted) break;
    carrier = next;
    for (const p of attack) if (p.n) p.x = clamp(p.x + dir * (plan === 'attack' ? 3 : 1.5), -48, 48);
    for (const p of def)
      if (p.n) {
        p.x = clamp(p.x + (ball.x - p.x) * 0.06, -48, 48);
        p.z = clamp(p.z + (ball.z - p.z) * 0.06, -32, 32);
      }
  }
  return { path, passes, tackles, frames, attack, def };
}
