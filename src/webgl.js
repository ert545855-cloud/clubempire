import { lineup } from './tactics.js';
import * as T from 'three';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { createAthlete, runPose } from './rig.js';
export function mountWebGL(canvas, { kind, sport = 'football', count = 11, match, levels = {} }) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'low-power' });
  renderer.setSize(canvas.width, canvas.height, false);
  renderer.setPixelRatio(1);
  renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.25;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  const scene = new T.Scene();
  scene.background = new T.Color(0x112b42);
  scene.fog = new T.Fog(0x112b42, 150, 310);
  const camera = new T.PerspectiveCamera(43, canvas.width / canvas.height, 0.1, 400);
  scene.add(new T.HemisphereLight(0xc4e8ff, 0x44533a, 2.0));
  const sun = new T.DirectionalLight(0xffe4ae, 3);
  sun.position.set(-45, 80, 35);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -76, right: 76, top: 76, bottom: -76, near: 1, far: 200 });
  sun.shadow.bias = -0.0006;
  scene.add(sun);
  const mat = (c, r = 0.85) => new T.MeshStandardMaterial({ color: c, roughness: r });
  const steel = mat(0x456171, 0.48),
    roof = mat(0x8ca3ad, 0.38),
    concrete = mat(0x687a79),
    glass = mat(0x173e55, 0.27),
    grass = mat(0x2b6540),
    gold = mat(0xd8a957, 0.35),
    white = mat(0xf0eee0),
    dark = mat(0x142636);
  function mesh(g, m, x, y, z, shadow = true) {
    const o = new T.Mesh(g, m);
    o.position.set(x, y, z);
    o.castShadow = shadow;
    o.receiveShadow = true;
    scene.add(o);
    return o;
  }
  const box = (x, y, z, w, h, d, m, shadow = true) => mesh(new T.BoxGeometry(w, h, d), m, x, y, z, shadow);
  function pitchTexture(court = false) {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 320;
    const ctx = c.getContext('2d');
    ctx.fillStyle = court ? '#b8824c' : '#357c46';
    ctx.fillRect(0, 0, 512, 320);
    let seed = 17;
    for (let i = 0; i < 12000; i++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      const x = seed % 512,
        y = (seed >>> 10) % 320;
      ctx.fillStyle = i % 2 ? '#ffffff0e' : '#00000018';
      ctx.fillRect(x, y, court ? 6 : 1, 1);
    }
    for (let i = 0; i < 10; i++) {
      ctx.fillStyle = i % 2 ? '#00000012' : '#ffffff0a';
      ctx.fillRect(i * 51.2, 0, 51.2, 320);
    }
    ctx.strokeStyle = '#ffffffcc';
    ctx.lineWidth = 2;
    ctx.strokeRect(7, 7, 498, 306);
    ctx.beginPath();
    ctx.moveTo(256, 7);
    ctx.lineTo(256, 313);
    ctx.arc(256, 160, 45, 0, Math.PI * 2);
    ctx.stroke();
    if (!court) {
      ctx.strokeRect(7, 80, 80, 160);
      ctx.strokeRect(425, 80, 80, 160);
      ctx.strokeRect(7, 125, 27, 70);
      ctx.strokeRect(478, 125, 27, 70);
    }
    const t = new T.CanvasTexture(c);
    t.colorSpace = T.SRGBColorSpace;
    t.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
    return t;
  }
  function field(x, z, w, d, court = false) {
    const texture = pitchTexture(court),
      m = new T.MeshStandardMaterial({ map: texture, roughness: 0.92 });
    const o = mesh(new T.PlaneGeometry(w, d), m, x, 0.04, z, false);
    o.rotation.x = -Math.PI / 2;
    return o;
  }
  function tree(x, z) {
    mesh(new T.CylinderGeometry(0.18, 0.28, 2.8, 7), concrete, x, 1.4, z);
    mesh(new T.IcosahedronGeometry(2.1, 1), grass, x, 3.8, z);
  }
  function building(x, z, w, d, l, accent) {
    if (!l) {
      box(x, 0.08, z, w, 0.16, d, concrete, false);
      return;
    }
    const h = 3 + 2.8 * l;
    box(x, h / 2, z, w, h, d, glass);
    box(x, h + 0.35, z, w + 0.8, 0.7, d + 0.8, roof);
    const lit = new T.MeshStandardMaterial({
      color: accent,
      emissive: accent,
      emissiveIntensity: 0.19,
      roughness: 0.6,
    });
    for (let j = 0; j < l; j++) {
      for (let a = 2; a < w - 1; a += 3.2) {
        box(x - w / 2 + a, j * 2.8 + 2, z - d / 2 - 0.05, 1.9, 1.1, 0.12, lit, false);
        box(x - w / 2 + a, j * 2.8 + 2, z + d / 2 + 0.05, 1.9, 1.1, 0.12, lit, false);
      }
    }
  }
  let weather = null;
  const conditions = match?.weather || 'clear';
  if (kind === 'match' && conditions === 'night') {
    scene.background.set(0x081321);
    sun.intensity = 0.65;
    for (const x of [-50, 50])
      for (const z of [-35, 35]) {
        const light = new T.PointLight(0xd9ecff, 1400, 100);
        light.position.set(x, 22, z);
        scene.add(light);
      }
  }
  if (kind === 'match' && ['rain', 'snow'].includes(conditions)) {
    const points = new Float32Array(900 * 3);
    for (let i = 0; i < points.length; i += 3) {
      points[i] = (Math.random() - 0.5) * 145;
      points[i + 1] = Math.random() * 40;
      points[i + 2] = (Math.random() - 0.5) * 100;
    }
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.BufferAttribute(points, 3));
    weather = new T.Points(
      geo,
      new T.PointsMaterial({
        color: conditions === 'snow' ? 0xffffff : 0x9cd4ef,
        size: conditions === 'snow' ? 0.36 : 0.13,
        transparent: true,
        opacity: 0.7,
      }),
    );
    scene.add(weather);
  }
  const people = [],
    templates = [];
  let ball = null,
    ballPath = match?.play?.path || [],
    start = performance.now();
  if (kind === 'campus') {
    box(0, -0.35, 0, 140, 0.7, 102, grass, false);
    box(0, 0.02, 0, 140, 0.08, 7, concrete, false);
    box(0, 0.02, 0, 7, 0.08, 102, concrete, false);
    const l = levels;
    if (l.stadium) {
      field(0, -26, 43, 27);
      for (let i = 0; i < 3; i++) {
        const w = 48 + i * 3,
          d = 32 + i * 3,
          y = 1 + i * 1.4;
        for (const z of [-26 - d / 2, -26 + d / 2]) box(0, y, z, w, 1.5, 2.4, steel);
        for (const x of [-w / 2, w / 2]) box(x, y, -26, 2.4, 1.5, d, steel);
      }
    } else box(0, 0.1, -26, 48, 0.2, 33, concrete, false);
    building(-48, -26, 26, 21, l.academy, 0xf4c780);
    building(49, -26, 25, 20, l.arena, 0x70b8ff);
    building(-48, 10, 23, 16, l.medical, 0xa8e4ed);
    building(48, 10, 24, 17, l.esports, 0xa079ed);
    building(0, 15, 16, 17, l.hotel, 0xf4d59a);
    building(-42, 36, 31, 16, l.shop, 0xe5bf7b);
    building(38, 36, 28, 16, l.media, 0x84d9fb);
    for (let i = 0; i < 18; i++) {
      tree(-65 + i * 7.6, 47);
      tree(-65 + i * 7.6, -47);
    }
    camera.position.set(104, 115, 125);
    camera.lookAt(0, 0, 0);
  } else {
    const football = sport === 'football',
      fps = ['esports', 'moba'].includes(sport),
      w = football ? 105 : 64,
      d = football ? 68 : 36;
    box(0, -0.28, 0, w + 22, 0.56, d + 20, dark, false);
    field(0, 0, w, d, !football);
    if (fps) {
      for (const [x, z] of [
        [-14, -8],
        [12, 9],
        [16, -12],
        [-19, 10],
      ])
        box(x, 2, z, 6, 4, 4, steel);
    }
    if (football) {
      for (const x of [-52.5, 52.5]) {
        for (const z of [-3.66, 3.66]) box(x, 1.22, z, 0.12, 2.44, 0.12, white);
        box(x, 2.44, 0, 0.12, 0.12, 7.32, white);
        for (let z = -3.6; z <= 3.6; z += 0.5)
          box(x + Math.sign(x) * 1.1, 1.2, z, 0.035, 2.4, 0.035, white, false);
      }
    } else if (sport === 'basketball') {
      for (const x of [-29, 29]) {
        box(x, 2, 0, 0.22, 4, 0.22, steel);
        box(x - Math.sign(x), 3.8, 0, 0.1, 1.1, 1.8, white);
        const hoop = mesh(new T.TorusGeometry(0.45, 0.055, 8, 20), gold, x - Math.sign(x) * 1.6, 3.05, 0);
        hoop.rotation.x = Math.PI / 2;
      }
    }
    for (let i = 0; i < 5; i++) {
      const y = 1 + i * 0.8,
        z = d / 2 + 2 + i * 1.5;
      for (const sign of [-1, 1]) box(0, y, sign * z, w + 12, 0.8, 1.6, steel);
    }
    const crowd = new T.InstancedMesh(new T.IcosahedronGeometry(0.32, 0), mat(0xffffff), 600);
    const dummy = new T.Object3D();
    for (let i = 0; i < 600; i++) {
      const side = i < 300 ? -1 : 1,
        j = i % 300,
        row = Math.floor(j / 60);
      dummy.position.set(-w / 2 + ((j % 60) * w) / 59, 1.8 + row * 0.8, side * (d / 2 + 2 + row * 1.5));
      dummy.updateMatrix();
      crowd.setMatrixAt(i, dummy.matrix);
      crowd.setColorAt(i, new T.Color([0x9cc0ce, 0xf4d9a2, 0xc35b59, 0x31455a][i % 4]));
    }
    scene.add(crowd);
    templates.push(createAthlete(false), createAthlete(true));
    for (let i = 0; i < count * 2; i++) {
      const side = i < count ? 0 : 1,
        n = i % count,
        o = clone(templates[side]);
      o.scale.setScalar(1.35);
      o.rotation.y = side ? -Math.PI / 2 : Math.PI / 2;
      const pos = football ? lineup(side ? '4-4-2' : match?.formation, side)[n] : null,
        x = pos?.x ?? (side ? 1 : -1) * (w * 0.4 - Math.floor(n / 3) * w * 0.095),
        z = pos?.z ?? ((n % 3) - 1) * d * 0.31;
      o.position.set(x, 0, z);
      scene.add(o);
      people.push({ o, x, z, side, n });
    }
    ball = mesh(
      new T.SphereGeometry(football ? 0.22 : 0.32, 16, 12),
      mat(football ? 0xf3eee1 : 0xcc8242, 0.65),
      0,
      0.22,
      0,
    );
    const cam = match?.camera || 0;
    camera.position.set([0, 70, -70][cam], [79, 48, 50][cam], [95, 82, 80][cam]);
    camera.lookAt(0, 0, 0);
  }
  let frame = 0,
    dead = false,
    last = 0;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  function draw(ms) {
    if (dead) return;
    if (!canvas.isConnected) {
      dispose();
      return;
    }
    if (ms - last < 33 && !reduced) {
      frame = requestAnimationFrame(draw);
      return;
    }
    last = ms;
    const t = (ms - start) / 1000;
    if (kind === 'campus') {
      camera.position.x = 104 + Math.sin(t * 0.22) * 9;
      camera.lookAt(0, 0, 0);
    } else {
      let p = ballPath.length
        ? ballPath[Math.min(ballPath.length - 1, Math.floor(Math.max(0, t) * 20))]
        : null;
      const side = match?.play?.side ?? 0;
      if (p) ball.position.set(p[0], Math.max(0.22, p[1]), p[2]);
      else ball.position.set(Math.sin(t + side) * 8, 0.22, Math.cos(t * 0.8) * 5);
      for (const a of people) {
        const dist = Math.hypot(ball.position.x - a.x, ball.position.z - a.z),
          pull = a.n === 0 && sport === 'football' ? 0.035 : dist < 18 ? 0.32 : 0.13;
        const dx = (ball.position.x - a.x) * pull,
          dz = (ball.position.z - a.z) * pull;
        const tx = a.x + dx + Math.sin(t * 1.3 + a.n) * 0.8,
          tz = a.z + dz + Math.cos(t * 1.4 + a.n) * 0.7;
        const step = Math.min(1, 0.12);
        a.o.position.x += (tx - a.o.position.x) * step;
        a.o.position.z += (tz - a.o.position.z) * step;
        for (const b of people) {
          if (b === a) continue;
          const sx = a.o.position.x - b.o.position.x,
            sz = a.o.position.z - b.o.position.z,
            l = Math.hypot(sx, sz);
          if (l > 0 && l < 1.4) {
            a.o.position.x += (sx / l) * (1.4 - l) * 0.18;
            a.o.position.z += (sz / l) * (1.4 - l) * 0.18;
          }
        }
        a.o.rotation.y = Math.atan2(ball.position.x - a.o.position.x, ball.position.z - a.o.position.z);
        runPose(a.o, t + a.n * 0.33, dist < 18 ? 0.95 : 0.45);
      }
    }
    if (weather) {
      const a = weather.geometry.attributes.position;
      for (let i = 1; i < a.array.length; i += 3) {
        a.array[i] -= conditions === 'snow' ? 0.12 : 0.85;
        if (a.array[i] < 0) a.array[i] = 40;
      }
      a.needsUpdate = true;
    }
    renderer.render(scene, camera);
    if (!reduced) frame = requestAnimationFrame(draw);
  }
  function dispose() {
    if (dead) return;
    dead = true;
    cancelAnimationFrame(frame);
    const geos = new Set(),
      mats = new Set();
    scene.traverse((o) => {
      if (o.geometry) geos.add(o.geometry);
      if (o.material) for (const m of Array.isArray(o.material) ? o.material : [o.material]) mats.add(m);
      if (o.isSkinnedMesh) o.skeleton.dispose();
    });
    for (const o of templates) o.skeleton.dispose();
    for (const g of geos) g.dispose();
    for (const m of mats) {
      m.map?.dispose();
      m.dispose();
    }
    renderer.dispose();
    renderer.forceContextLoss();
  }
  frame = requestAnimationFrame(draw);
  return dispose;
}
