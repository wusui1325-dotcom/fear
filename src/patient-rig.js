import * as THREE from 'three';
import { createMonsterTextures } from './textures.js';

// Sculpt an organic gaunt cranium or fractured porcelain faceplate by displacing
// a high-density sphere with sunken eye sockets, hollow cheeks, and nasal ridge.
function createSculptedHeadGeo(isMask = false) {
  const geo = new THREE.SphereGeometry(1, 28, 22);
  const pos = geo.attributes.position;
  const v = new THREE.Vector3();

  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const x = v.x;
    const y = v.y;
    const z = v.z;

    // Gaunt elongated skull silhouette: wider brow, narrow hollow cheeks & tapered chin
    let sx = x * (0.165 - Math.max(0, -y) * 0.038);
    let sy = y * 0.228;
    let sz = z * 0.168;

    // Prominent brow ridge & gaunt cheekbones on front face (z > 0)
    if (z > 0.1) {
      const brow = Math.exp(-Math.pow((y - 0.36) / 0.16, 2)) * Math.exp(-Math.pow(x / 0.72, 2));
      const cheek = Math.exp(-Math.pow((y + 0.08) / 0.18, 2)) * Math.exp(-Math.pow((Math.abs(x) - 0.56) / 0.22, 2));
      const hollow = Math.exp(-Math.pow((y + 0.34) / 0.24, 2)) * Math.exp(-Math.pow((Math.abs(x) - 0.44) / 0.26, 2));

      // Deeply carved eye cavities
      const eyeL = Math.hypot((x + 0.37) / 0.25, (y - 0.14) / 0.19);
      const eyeR = Math.hypot((x - 0.37) / 0.25, (y - 0.14) / 0.19);
      const eyeSocket = Math.max(0, 1 - Math.min(eyeL, eyeR));
      const socketDepth = eyeSocket * eyeSocket * (isMask ? 0.068 : 0.055);

      // Sunken skeletal nasal cavity
      const noseDist = Math.hypot(x / 0.12, (y + 0.09) / 0.15);
      const noseSlit = Math.max(0, 1 - noseDist);

      sz += brow * 0.022 + cheek * 0.018 - hollow * 0.024 - socketDepth - noseSlit * noseSlit * 0.036;

      // Cracked jagged lower edge on porcelain mask
      if (isMask && y < -0.22) {
        const jag = Math.sin(x * 19.0) * 0.012 + Math.cos(x * 31.0) * 0.008;
        sy = Math.max(sy, -0.058 + jag);
        sz *= 0.94;
      }

      // Hollow out static lower-front mouth region on skull so the unhinging jaw opens into a dark abyss
      if (!isMask && y < -0.16 && Math.abs(x) < 0.72) {
        const mouthFactor = Math.min(1, (-0.16 - y) / 0.35) * (1 - Math.abs(x) / 0.75);
        sz -= mouthFactor * 0.135;
        sy = Math.max(sy, -0.115);
      }
    }

    // Slight organic cranial asymmetry for uncanny dread
    sx += Math.sin(y * 5.2 + 0.4) * 0.004;
    if (isMask) {
      sx *= 1.045;
      sy *= 1.02;
      sz *= 1.055;
      // Only cover the front & sides of the skull like a bolted restraint faceplate
      if (z < -0.15) sz = -0.025;
    }

    pos.setXYZ(i, sx, sy, sz);
  }
  geo.computeVertexNormals();
  return geo;
}

// Build Subject 09 ("The Hollow"): gaunt asylum patient with shattered bolted
// porcelain mask, deeply hollowed abyssal sockets, unhinging fanged maw,
// tendon-ridged neck, ragged blood-soaked gown, and long razor-clawed fingers.
export function buildPatient(owner) {
  const root = new THREE.Group();
  const tex = createMonsterTextures();

  const maskMat = new THREE.MeshStandardMaterial({
    map: tex.maskMap,
    bumpMap: tex.maskBump,
    bumpScale: 0.022,
    roughness: 0.56,
    metalness: 0.06
  });
  const skinMat = new THREE.MeshStandardMaterial({
    map: tex.skinMap,
    bumpMap: tex.skinBump,
    bumpScale: 0.018,
    roughness: 0.78,
    metalness: 0.04
  });
  const gownMat = new THREE.MeshStandardMaterial({
    map: tex.gownMap,
    bumpMap: tex.gownBump,
    bumpScale: 0.015,
    roughness: 0.92,
    metalness: 0.02,
    side: THREE.DoubleSide
  });
  const bindingMat = new THREE.MeshStandardMaterial({
    color: 0x8f8573,
    bumpMap: tex.gownBump,
    bumpScale: 0.012,
    roughness: 0.9
  });
  const leatherMat = new THREE.MeshStandardMaterial({ color: 0x2c201c, roughness: 0.72, metalness: 0.1 });
  const rustSteelMat = new THREE.MeshStandardMaterial({ color: 0x4f4844, roughness: 0.52, metalness: 0.78 });
  const wetGoreMat = new THREE.MeshStandardMaterial({ color: 0x420709, roughness: 0.24, metalness: 0.12 });
  const toothMat = new THREE.MeshStandardMaterial({ color: 0xc2b291, roughness: 0.34, metalness: 0.06 });
  const clawMat = new THREE.MeshStandardMaterial({ color: 0x1e1312, roughness: 0.42, metalness: 0.18 });
  const voidMat = new THREE.MeshBasicMaterial({ color: 0x020102 });
  const eyePinMat = new THREE.MeshBasicMaterial({ color: 0xffe4b5 });

  const ball = new THREE.SphereGeometry(1, 16, 12);
  const toothGeo = new THREE.ConeGeometry(0.0085, 0.042, 6);
  const tendonGeo = new THREE.CylinderGeometry(0.005, 0.007, 1, 6);
  const boltGeo = new THREE.CylinderGeometry(0.011, 0.011, 0.036, 6);
  const clawGeo = new THREE.ConeGeometry(0.008, 0.052, 5);

  function joint(parent, x, y, z) {
    const g = new THREE.Group();
    parent.add(g);
    g.position.set(x, y, z);
    return g;
  }
  function mesh(parent, geometry, mat, x, y, z) {
    const m = new THREE.Mesh(geometry, mat);
    parent.add(m);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.receiveShadow = true;
    return m;
  }
  function oval(parent, mat, x, y, z, rx, ry, rz) {
    const m = mesh(parent, ball, mat, x, y, z);
    m.scale.set(rx, ry, rz);
    return m;
  }
  function wrap(parent, mat, y, top, bottom, height, depth) {
    const m = mesh(parent, new THREE.CylinderGeometry(top, bottom, height, 16), mat, 0, y, 0);
    m.scale.z = depth;
    return m;
  }
  function loft(parent, mat, rings, pleats = 0) {
    const vertices = [];
    const uvs = [];
    const indices = [];
    const n = 32;
    const totalRings = rings.length;
    rings.forEach(([y, rx, rz, dx, dz], j) => {
      const vCoord = j / Math.max(1, totalRings - 1);
      for (let i = 0; i <= n; i++) {
        const a = (i % n) * 2 * Math.PI / n;
        const fold = 1 + pleats * Math.cos(9 * a) + (j === 0 ? 0.09 * Math.sin(13 * a) : 0);
        const raggedHem = j === 0 ? -Math.abs(Math.sin(7 * a + 0.5)) * 0.14 : 0;
        vertices.push(
          dx + rx * fold * Math.sin(a),
          y + raggedHem,
          dz + rz * fold * Math.cos(a)
        );
        uvs.push(i / n, 1 - vCoord);
      }
      if (j > 0) {
        const stride = n + 1;
        for (let i = 0; i < n; i++) {
          const lo = (j - 1) * stride + i;
          const next = lo + 1;
          indices.push(lo, next, lo + stride, next, next + stride, lo + stride);
        }
      }
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    g.setIndex(indices);
    g.computeVertexNormals();
    return mesh(parent, g, mat, 0, 0, 0);
  }

  // ===== HUNCHED EMACIATED TRUNK, RAGGED GOWN & ASYLUM RESTRAINTS =====
  const trunk = joint(root, 0, 1.08, 0);
  owner.trunk = trunk;

  loft(trunk, gownMat, [
    [-0.36, 0.28, 0.21, -0.02, -0.02],
    [0.05, 0.20, 0.15, 0, -0.015],
    [0.30, 0.175, 0.135, -0.025, -0.04],
    [0.65, 0.295, 0.175, -0.03, -0.025],
    [0.85, 0.31, 0.15, -0.015, 0.02],
    [0.95, 0.115, 0.105, 0.01, 0.095]
  ], 0.085);

  // Exposed gaunt ribcage contours & dorsal spine vertebrae pushing through fabric
  for (let r = 0; r < 5; r++) {
    const ry = 0.44 + r * 0.085;
    const rib = mesh(trunk, new THREE.TorusGeometry(0.165 + r * 0.014, 0.014, 6, 14, Math.PI * 1.35), skinMat, -0.015, ry, -0.01);
    rib.rotation.x = Math.PI / 2 + 0.18;
    rib.rotation.z = -Math.PI * 0.68;
    const spine = oval(trunk, skinMat, -0.02, ry + 0.02, -0.155 - r * 0.005, 0.024, 0.028, 0.032);
    spine.rotation.x = 0.25;
  }

  // Elongated sinewy neck with taut protruding tendons & iron restraint collar
  oval(trunk, skinMat, 0.005, 1.01, 0.098, 0.072, 0.17, 0.074);
  for (let t = -2; t <= 2; t++) {
    const tendon = mesh(trunk, tendonGeo, skinMat, t * 0.028, 1.02, 0.148 - Math.abs(t) * 0.014);
    tendon.scale.set(1.1, 0.24, 1.1);
    tendon.rotation.z = -t * 0.09;
    tendon.rotation.x = 0.18;
  }
  // Rusted iron asylum neck collar + broken chain stub
  const collar = mesh(trunk, new THREE.TorusGeometry(0.098, 0.018, 8, 18), rustSteelMat, 0.005, 0.96, 0.10);
  collar.rotation.x = Math.PI / 2 + 0.16;
  const collarLatch = mesh(trunk, new THREE.BoxGeometry(0.055, 0.048, 0.042), rustSteelMat, 0.005, 0.955, 0.195);
  collarLatch.rotation.x = 0.15;

  // Heavy straitjacket waist belt, steel buckle, shoulder restraint straps & bloody chest stain
  wrap(trunk, leatherMat, 0.32, 0.20, 0.198, 0.088, 0.85).position.set(-0.02, 0.32, -0.035);
  mesh(trunk, new THREE.BoxGeometry(0.092, 0.068, 0.024), rustSteelMat, 0.03, 0.32, 0.145);
  mesh(trunk, new THREE.BoxGeometry(0.11, 0.06, 0.012), bindingMat, -0.14, 0.70, 0.148);
  oval(trunk, leatherMat, 0.10, 0.61, 0.145, 0.042, 0.33, 0.02).rotation.z = -0.52;
  oval(trunk, leatherMat, -0.11, 0.60, 0.142, 0.038, 0.31, 0.02).rotation.z = 0.48;

  // ===== SCULPTED NIGHTMARE HEAD, SHATTERED PORCELAIN MASK & FANGED MAW =====
  const head = owner.headGroup = joint(root, 0, 2.24, 0.145);

  // Underlying necrotic gaunt skull
  const skull = mesh(head, createSculptedHeadGeo(false), skinMat, 0, 0.02, -0.005);
  skull.castShadow = true;

  // Shattered bolted porcelain faceplate overlaying upper face
  const mask = mesh(head, createSculptedHeadGeo(true), maskMat, 0, 0.032, 0.012);
  mask.castShadow = true;

  // Rusted iron surgical halo & cranial temple bolts piercing the porcelain
  const halo = mesh(head, new THREE.TorusGeometry(0.178, 0.012, 8, 24), rustSteelMat, 0, 0.075, -0.005);
  halo.rotation.x = Math.PI / 2 - 0.14;
  for (const s of [-1, 1]) {
    const templeBolt = mesh(head, boltGeo, rustSteelMat, s * 0.172, 0.082, 0.055);
    templeBolt.rotation.z = s * Math.PI / 2;
    const jawBolt = mesh(head, boltGeo, rustSteelMat, s * 0.148, -0.038, 0.045);
    jawBolt.rotation.z = s * Math.PI / 2;
    // Bloody puncture ring around temple bolt
    oval(head, wetGoreMat, s * 0.158, 0.082, 0.055, 0.016, 0.028, 0.028);

    // Deep pitch-black hollowed eye socket cavity + haunting recessed predator eye staring out of the void
    const socketVoid = oval(head, voidMat, s * 0.068, 0.066, 0.122, 0.044, 0.035, 0.022);
    socketVoid.rotation.z = s * 0.22;
    socketVoid.rotation.y = s * 0.22;
    socketVoid.castShadow = false;
    // Recessed bloodshot eyeball tucked deep inside the dark socket with tiny unblinking pinpoint pupil
    const eyeball = oval(head, new THREE.MeshStandardMaterial({ color: 0x3b1818, roughness: 0.2, metalness: 0.1 }), s * 0.068, 0.064, 0.138, 0.017, 0.017, 0.012);
    eyeball.castShadow = false;
    const irisRing = oval(head, new THREE.MeshBasicMaterial({ color: 0xd9a86c }), s * 0.067, 0.064, 0.149, 0.0085, 0.0085, 0.004);
    irisRing.castShadow = false;
    const pupilCore = oval(head, voidMat, s * 0.067, 0.064, 0.153, 0.0038, 0.0038, 0.003);
    pupilCore.castShadow = false;
    // Tiny wet specular glint dot in the dark eye
    const eyeGlint = oval(head, eyePinMat, s * 0.064, 0.067, 0.155, 0.0022, 0.0022, 0.002);
    eyeGlint.castShadow = false;
  }

  // Hollow skeletal nasal aperture
  const noseVoid = oval(head, voidMat, 0, 0.002, 0.154, 0.014, 0.024, 0.014);
  noseVoid.castShadow = false;

  // Deep pitch-black throat abyss recessed BEHIND the upper & lower dental arches
  const gullet = oval(head, voidMat, 0, -0.092, 0.055, 0.092, 0.088, 0.058);
  gullet.castShadow = false;

  // Torn bloody upper lip ridge + glistening wet gums + 12 jagged upper fangs
  const upperGum = mesh(head, new THREE.TorusGeometry(0.088, 0.021, 8, 18, Math.PI), wetGoreMat, 0, -0.044, 0.072);
  upperGum.rotation.x = Math.PI / 2;
  upperGum.rotation.z = Math.PI;
  for (let i = 0; i < 12; i++) {
    const frac = (i + 0.5) / 12;
    const ang = -Math.PI * 0.45 + frac * Math.PI * 0.90;
    const isCanine = i === 2 || i === 9;
    const tooth = mesh(head, toothGeo, toothMat,
      Math.sin(ang) * 0.089,
      -0.066 - (isCanine ? 0.011 : (i % 2) * 0.004),
      0.076 + Math.cos(ang) * 0.089
    );
    tooth.scale.set(isCanine ? 1.18 : 0.88, isCanine ? 1.55 : 1.0 + (i % 3) * 0.18, 0.95);
    tooth.rotation.x = Math.PI + 0.12;
    tooth.rotation.z = (i - 5.5) * 0.032;
  }

  // Unhinging lower jaw (rotates wide open past human anatomy, fully in front of the black gullet!)
  const jaw = owner.jawGroup = joint(head, 0, -0.042, 0.032);
  const lowerJawBone = oval(jaw, skinMat, 0, -0.098, 0.088, 0.106, 0.056, 0.092);
  lowerJawBone.scale.set(0.106, 0.058, 0.092);
  // Fractured bloodstained porcelain chin shard bolted to lower jaw
  const chinShard = oval(jaw, maskMat, -0.016, -0.108, 0.142, 0.076, 0.038, 0.036);
  chinShard.rotation.z = -0.1;
  // Glistening bloody lower gums + 10 sharp upward-pointing fangs
  const lowerGum = mesh(jaw, new THREE.TorusGeometry(0.084, 0.019, 8, 18, Math.PI), wetGoreMat, 0, -0.074, 0.068);
  lowerGum.rotation.x = Math.PI / 2;
  lowerGum.rotation.z = Math.PI;
  for (let i = 0; i < 10; i++) {
    const frac = (i + 0.5) / 10;
    const ang = -Math.PI * 0.43 + frac * Math.PI * 0.86;
    const isCanine = i === 1 || i === 8;
    const tooth = mesh(jaw, toothGeo, toothMat,
      Math.sin(ang) * 0.084,
      -0.048 + (isCanine ? 0.010 : (i % 2) * 0.004),
      0.072 + Math.cos(ang) * 0.084
    );
    tooth.scale.set(isCanine ? 1.15 : 0.86, isCanine ? 1.48 : 0.96 + ((i + 1) % 3) * 0.16, 0.94);
    tooth.rotation.x = -0.14;
    tooth.rotation.z = -(i - 4.5) * 0.03;
  }

  // Stretched glistening dark-crimson flesh tendons tucked cleanly inside the jaw corners
  owner.mouthTendons = [];
  for (const s of [-1, 1]) {
    for (let k = 0; k < 2; k++) {
      const td = mesh(head, tendonGeo, wetGoreMat, s * (0.068 + k * 0.012), -0.076, 0.096 - k * 0.014);
      td.scale.set(0.65, 0.055, 0.65);
      td.rotation.z = -s * (0.08 + k * 0.06);
      owner.mouthTendons.push({ mesh: td, side: s, idx: k });
    }
  }

  // ===== GAUNT ELONGATED LIMBS & RAZOR-CLAWED HANDS =====
  owner.limbs = [-1, 1].map(s => {
    const hip = joint(root, s * 0.125, 1.06, 0);
    oval(hip, leatherMat, 0, -0.25, 0, 0.082, 0.275, 0.080);
    const knee = joint(hip, 0, -0.52, 0);
    oval(knee, bindingMat, 0, -0.242, 0, 0.062, 0.278, 0.068);
    wrap(knee, leatherMat, -0.16, 0.066, 0.065, 0.048, 1.04);
    const ankle = joint(knee, 0, -0.52, 0);
    oval(ankle, skinMat, 0, -0.02, 0.055, 0.075, 0.052, 0.145);

    const shoulder = joint(trunk, s * 0.305, 0.82, s * 0.015);
    oval(shoulder, gownMat, 0, -0.105, 0, 0.118, 0.19, 0.112);
    oval(shoulder, skinMat, 0, -0.295, 0, 0.062, 0.21, 0.064);
    // Bony protruding elbow joint
    const elbow = joint(shoulder, 0, -0.47, 0);
    oval(elbow, skinMat, 0, 0.01, -0.02, 0.052, 0.054, 0.058);
    oval(elbow, skinMat, 0, -0.235, 0, 0.054, 0.27, 0.056);
    wrap(elbow, s < 0 ? bindingMat : leatherMat, -0.37, 0.052, 0.048, 0.088, 1.08);
    // Steel wrist shackle cuff
    const cuff = mesh(elbow, new THREE.TorusGeometry(0.056, 0.012, 6, 12), rustSteelMat, 0, -0.43, 0);
    cuff.rotation.x = Math.PI / 2;

    const hand = joint(elbow, 0, -0.475, 0);
    oval(hand, skinMat, 0, -0.052, 0, 0.062, 0.096, 0.032);
    // Long gnarled skeletal fingers + blackened blood-crusted talons
    for (let i = 0; i < 4; i++) {
      const fx = (i - 1.5) * 0.028;
      const fLen = 0.095 - 0.012 * Math.abs(1.3 - i);
      const digit = oval(hand, skinMat, fx, -0.158, 0.018, 0.0115, fLen, 0.012);
      digit.rotation.x = -0.32;
      digit.rotation.z = (i - 1.5) * 0.085;
      const claw = mesh(hand, clawGeo, clawMat, fx * 1.15, -0.245 + 0.01 * Math.abs(1.3 - i), 0.052);
      claw.rotation.x = Math.PI - 0.55;
      claw.rotation.z = (i - 1.5) * 0.09;
    }
    const thumb = oval(hand, skinMat, -s * 0.062, -0.085, 0.026, 0.015, 0.062, 0.017);
    thumb.rotation.z = -s * 0.42;
    const thumbClaw = mesh(hand, clawGeo, clawMat, -s * 0.088, -0.138, 0.044);
    thumbClaw.rotation.x = Math.PI - 0.45;
    thumbClaw.rotation.z = -s * 0.5;

    return { hip, knee, ankle, shoulder, elbow, hand, s };
  });

  [owner.armL, owner.armR] = owner.limbs.map(l => l.shoulder);
  [owner.legL, owner.legR] = owner.limbs.map(l => l.hip);

  // Subtle sickly cold rim glow so Subject 09 looms from darkness instead of glowing neon
  owner.auraLight = new THREE.PointLight(0x9a7a68, 0.55, 4.8, 2);
  owner.auraLight.position.set(0, 2.15, 0.42);
  root.add(owner.auraLight);

  return root;
}

export function updateMouthTendons(m) {
  if (!m.mouthTendons) return;
  const open = Math.max(0, m.jawGroup.rotation.x);
  for (const td of m.mouthTendons) {
    const stretch = 0.045 + open * 0.145;
    td.mesh.scale.y = stretch;
    td.mesh.position.y = -0.052 - open * 0.052;
  }
}

// Equal-length two-link IK. In stance the ankle retreats by exactly the
// distance travelled; in swing it clears the floor and returns to heel strike.
export function posePatient(m, dt, distance, stunned = false) {
  const stride = 1.72, old = m.gaitPhase;
  m.gaitPhase += distance / stride;
  const contact = Math.floor(old * 2) !== Math.floor(m.gaitPhase * 2);
  m.gaitPhase %= 1;
  const moving = distance > 0.00001;
  m.gaitWeight += ((moving ? 1 : 0) - m.gaitWeight) * (1 - Math.exp(-dt * (moving ? 16 : 8)));
  const w = m.gaitWeight, t = m.animTime, breath = Math.sin(t * 2.1);
  const chase = !stunned && m.state === 'CHASE';
  const sway = Math.sin(m.gaitPhase * 2 * Math.PI) * w;

  // Uncanny sudden neck micro-twitches (Jacob's Ladder / Silent Hill dread)
  const twitchPulse = Math.pow(Math.max(0, Math.sin(t * 3.7) * Math.sin(t * 11.3 + 0.9)), 8);
  const twitchSign = Math.sin(t * 19.7) >= 0 ? 1 : -1;
  const twitchAmt = (chase ? 0.32 : 0.18) * twitchPulse * twitchSign;

  for (const [i, l] of m.limbs.entries()) {
    const p = (m.gaitPhase + 0.5 * i) % 1, swing = Math.max(0, 2 * p - 1);
    const z = stride * 0.25 * (p < 0.5 ? 1 - 4 * p : -Math.cos(Math.PI * swing)) * w;
    const height = 0.079 + 0.148 * Math.sin(Math.PI * swing) ** 2 * w;
    const down = l.hip.position.y - height;
    const bend = Math.acos(Math.min(1, Math.hypot(down, z) / 1.04));
    l.hip.rotation.x = -Math.atan2(z, down) - bend;
    l.knee.rotation.x = 2 * bend;
    l.ankle.rotation.x = -l.hip.rotation.x - l.knee.rotation.x;
    l.shoulder.rotation.set(stunned ? -0.66 : (chase ? -1.05 : -0.16) + z * 1.05, 0, l.s * (chase ? 0.19 : 0.13));
    l.elbow.rotation.x = stunned ? -1.53 : (chase ? -0.45 : (l.s < 0 ? -0.96 : -0.35)) - z * 0.42;
    l.hand.rotation.z = l.s * (0.16 + 0.12 * breath);
  }

  m.trunk.rotation.set(stunned ? 0.22 : (chase ? 0.14 : 0.07) + 0.025 * breath, -0.095 * sway, -0.06 + 0.045 * sway);
  m.headGroup.rotation.set(
    stunned ? 0.34 : (chase ? -0.09 : -0.03) + 0.028 * breath,
    (m.state === 'INVESTIGATE' ? 0.42 * Math.sin(t * 1.35) : 0.09 * Math.sin(t * 0.9)) + twitchAmt * 0.65,
    (stunned ? -0.36 : -0.11 - 0.04 * sway) + twitchAmt
  );
  const jawQuiver = chase ? Math.sin(t * 27) * 0.055 : 0;
  m.jawGroup.rotation.x = (stunned ? 0.32 : chase ? 0.56 : 0.16) + 0.055 * breath + jawQuiver;
  updateMouthTendons(m);

  return moving && contact;
}