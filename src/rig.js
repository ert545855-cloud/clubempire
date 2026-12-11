import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
// Original reusable 11-bone athlete. Rigid weights per shaped body segment, skeleton-driven pose.
export function createAthlete(away = false) {
  const bones = [],
    positions = [],
    parts = [],
    materials = [
      new T.MeshStandardMaterial({ color: away ? 0xc03549 : 0x172b42, roughness: 0.76 }),
      new T.MeshStandardMaterial({ color: 0xd2a27b, roughness: 0.88 }),
      new T.MeshStandardMaterial({ color: away ? 0xe6e8e9 : 0x102032, roughness: 0.9 }),
      new T.MeshStandardMaterial({ color: 0x24201e, roughness: 0.95 }),
      new T.MeshStandardMaterial({ color: away ? 0xe9e9e3 : 0xe2b963, roughness: 0.55 }),
    ];
  function bone(name, parent, x, y, z) {
    const b = new T.Bone();
    b.name = name;
    b.position.set(x, y, z);
    if (parent >= 0) bones[parent].add(b);
    bones.push(b);
    const base = parent >= 0 ? positions[parent] : new T.Vector3();
    positions.push(base.clone().add(b.position));
    return bones.length - 1;
  }
  const hip = bone('hips', -1, 0, 0.91, 0),
    spine = bone('spine', hip, 0, 0.22, 0),
    head = bone('head', spine, 0, 0.48, 0);
  for (const [name, sign] of [
    ['L', -1],
    ['R', 1],
  ]) {
    const shoulder = bone('upperArm' + name, spine, sign * 0.245, 0.32, 0);
    bone('forearm' + name, shoulder, sign * 0.07, -0.27, 0);
    const thigh = bone('thigh' + name, hip, sign * 0.105, 0, 0);
    bone('shin' + name, thigh, 0, -0.43, 0);
  }
  function part(g, index, offset, material) {
    g.translate(
      ...positions[index]
        .clone()
        .add(new T.Vector3(...offset))
        .toArray(),
    );
    const n = g.attributes.position.count,
      idx = new Uint16Array(n * 4),
      w = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) {
      idx[i * 4] = index;
      w[i * 4] = 1;
    }
    g.setAttribute('skinIndex', new T.Uint16BufferAttribute(idx, 4));
    g.setAttribute('skinWeight', new T.Float32BufferAttribute(w, 4));
    g.userData.material = material;
    parts.push(g);
  }
  const ell = (x, y, z) => new T.SphereGeometry(1, 12, 8).scale(x, y, z);
  part(ell(0.205, 0.16, 0.126), hip, [0, -0.015, 0], 2);
  part(ell(0.242, 0.265, 0.14), spine, [0, 0.17, 0], 0);
  part(ell(0.12, 0.12, 0.145), spine, [0, 0.33, 0], 4);
  part(ell(0.106, 0.14, 0.104), head, [0, 0.09, 0], 1);
  part(ell(0.109, 0.065, 0.11), head, [0, 0.17, -0.008], 3);
  for (const sign of [-1, 1]) {
    part(ell(0.016, 0.009, 0.008), head, [sign * 0.043, 0.104, 0.097], 4);
    part(ell(0.008, 0.008, 0.005), head, [sign * 0.043, 0.104, 0.104], 3);
    part(ell(0.018, 0.034, 0.015), head, [sign * 0.101, 0.082, 0], 1);
  }
  part(ell(0.021, 0.033, 0.031), head, [0, 0.076, 0.103], 1);
  part(ell(0.036, 0.007, 0.009), head, [0, 0.035, 0.092], 3);
  part(ell(0.045, 0.06, 0.05), head, [0, -0.04, 0], 1);
  for (let side = 0; side < 2; side++) {
    const s = side === 0 ? -1 : 1,
      a = 3 + side * 4,
      fo = a + 1,
      t = a + 2,
      sh = a + 3;
    part(new T.CapsuleGeometry(0.073, 0.16, 4, 8), a, [s * 0.035, -0.11, 0], 0);
    part(new T.CapsuleGeometry(0.048, 0.17, 4, 8), fo, [0, -0.11, 0], 1);
    part(ell(0.055, 0.075, 0.045), fo, [0, -0.24, 0], 1);
    part(new T.CapsuleGeometry(0.091, 0.29, 4, 8), t, [0, -0.19, 0], 2);
    part(new T.CapsuleGeometry(0.067, 0.29, 4, 8), sh, [0, -0.19, 0], 4);
    part(ell(0.068, 0.047, 0.135), sh, [0, -0.403, 0.047], 3);
  }
  const geo = mergeGeometries(parts, true);
  for (let i = 0; i < parts.length; i++) {
    geo.groups[i].materialIndex = parts[i].userData.material;
    parts[i].dispose();
  }
  const mesh = new T.SkinnedMesh(geo, materials);
  mesh.add(bones[0]);
  mesh.bind(new T.Skeleton(bones));
  mesh.castShadow = true;
  mesh.frustumCulled = false;
  mesh.name = 'ClubEmpireAthlete';
  return mesh;
}
export function runPose(mesh, t, effort = 1) {
  const b = mesh.skeleton.bones,
    cycle = Math.sin(t * 8) * effort;
  b[0].position.y = 0.91 + Math.abs(Math.sin(t * 8)) * 0.025 * effort;
  b[1].rotation.x = 0.11 * effort;
  b[3].rotation.x = cycle * 0.65;
  b[4].rotation.x = -0.65;
  b[5].rotation.x = -cycle * 0.67;
  b[6].rotation.x = Math.max(0, cycle) * 0.78;
  b[7].rotation.x = -cycle * 0.65;
  b[8].rotation.x = -0.65;
  b[9].rotation.x = cycle * 0.67;
  b[10].rotation.x = Math.max(0, -cycle) * 0.78;
}
