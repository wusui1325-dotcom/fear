import * as THREE from 'three';
import { CELL_SIZE, WALL_HEIGHT, MAP_GRID, isWall, gridToWorld } from './map.js';

const _textureCache = new Map();
let _loader = null;

// Gritty decayed institutional plaster tints per hospital wing sharing the same 3 PBR maps.
const WALL_ZONE_STYLES = {
  corridor:  { color: 0x8d918b, roughness: 0.92, metalness: 0.02 },
  surgery:   { color: 0x7c9288, roughness: 0.86, metalness: 0.05 },
  morgue:    { color: 0x738492, roughness: 0.84, metalness: 0.06 },
  boiler:    { color: 0x7d6c60, roughness: 0.78, metalness: 0.18 },
  office:    { color: 0x8f826c, roughness: 0.90, metalness: 0.03 },
  isolation: { color: 0x948d75, roughness: 0.95, metalness: 0.01 }
};

function getCachedMaterialMap(asset, channel, repeat, quality) {
  const key = `${asset}_${channel}`;
  let t = _textureCache.get(key);
  const aniso = quality === 'low' ? 2 : 4;
  if (!t) {
    if (!_loader) _loader = new THREE.TextureLoader();
    const base = import.meta.env?.BASE_URL ?? '/';
    t = _loader.load(`${base}materials/${asset}_${channel}.jpg`);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(repeat[0], repeat[1]);
    t.colorSpace = channel === 'Diffuse' ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.userData.shared = true;
    _textureCache.set(key, t);
  }
  if (t.anisotropy !== aniso) {
    t.anisotropy = aniso;
    t.needsUpdate = true;
  }
  return t;
}

export function updatePhysicalAnisotropy(quality) {
  const aniso = quality === 'low' ? 2 : 4;
  for (const t of _textureCache.values()) {
    if (t.anisotropy !== aniso) {
      t.anisotropy = aniso;
      t.needsUpdate = true;
    }
  }
}

// All downloaded maps are CC0 photographs, served locally; no runtime CDN.
export function applyPhysicalMaterials(level, quality, peaceful) {
  const load = (asset, channel, repeat) => getCachedMaterialMap(asset, channel, repeat, quality);
  const maps = [
    load('blue_floor_tiles_01', 'Diffuse', [25, 25]),
    load('blue_floor_tiles_01', 'nor_gl', [25, 25]),
    load('blue_floor_tiles_01', 'Rough', [25, 25]),
    load('blue_plaster_wall', 'Diffuse', [1.5, 1.65]),
    load('blue_plaster_wall', 'nor_gl', [1.5, 1.65]),
    load('blue_plaster_wall', 'Rough', [1.5, 1.65])
  ];

  const floor = new THREE.MeshStandardMaterial({
    color: 0x747b78,
    map: maps[0],
    normalMap: maps[1],
    roughnessMap: maps[2],
    normalScale: new THREE.Vector2(0.75, 0.75),
    roughness: 0.74,
    metalness: 0.08
  });

  const wallMaterials = {};
  for (const [zone, style] of Object.entries(WALL_ZONE_STYLES)) {
    wallMaterials[zone] = new THREE.MeshStandardMaterial({
      color: style.color,
      map: maps[3],
      normalMap: maps[4],
      roughnessMap: maps[5],
      normalScale: new THREE.Vector2(0.72, 0.72),
      roughness: style.roughness,
      metalness: style.metalness
    });
  }

  level.levelGroup.traverse(o => {
    if (!o.isMesh) return;
    o.receiveShadow = true;
    o.castShadow = !o.geometry?.type?.includes('Plane');
    if (o.geometry?.type === 'PlaneGeometry' && o.position.y === 0) {
      if (o.material && o.material !== floor) o.material.dispose?.();
      o.material = floor;
    }
    if (o.isInstancedMesh && o.geometry?.parameters?.height === WALL_HEIGHT) {
      if (o.material) o.material.dispose?.();
      o.material = wallMaterials[o.userData.wallZone] || wallMaterials.corridor;
    }
  });

  // Shared architectural trim: baseboards, wall bumpers, crown moldings, dual conduit pipes & ceiling ribs
  const steel = new THREE.MeshStandardMaterial({ color: 0x2c3434, metalness: 0.68, roughness: 0.52 });
  const rustPipe = new THREE.MeshStandardMaterial({ color: 0x45322a, metalness: 0.56, roughness: 0.68 });
  const trim = new THREE.MeshStandardMaterial({ color: 0x3b4440, roughness: 0.85, metalness: 0.08 });
  const beamMat = new THREE.MeshStandardMaterial({ color: 0x24282b, roughness: 0.92, metalness: 0.06 });
  const unitBox = new THREE.BoxGeometry(1, 1, 1);

  const pieces = [];
  const beams = [];
  const pillars = [];
  for (let z = 1; z < MAP_GRID.length - 1; z++) {
    for (let x = 1; x < MAP_GRID[0].length - 1; x++) {
      if (isWall(x, z)) continue;
      const p = gridToWorld(x, z);
      const wL = isWall(x - 1, z), wR = isWall(x + 1, z);
      const wU = isWall(x, z - 1), wD = isWall(x, z + 1);
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        if (!isWall(x + dx, z + dz)) continue;
        pieces.push([p.x + dx * 1.56, p.z + dz * 1.56, dx !== 0]);
      }
      // Structural ceiling cross-beams every 2 cells along corridors & large halls
      if ((wL && wR) || ((x + z) % 3 === 0 && (wL || wR))) {
        beams.push([p.x, p.z, false]);
      } else if ((wU && wD) || ((x + z) % 3 === 0 && (wU || wD))) {
        beams.push([p.x, p.z, true]);
      }
      // Corner wall pilasters where two walls meet
      if (wL && wU) pillars.push([p.x - 1.52, p.z - 1.52]);
      if (wR && wU) pillars.push([p.x + 1.52, p.z - 1.52]);
      if (wL && wD) pillars.push([p.x - 1.52, p.z + 1.52]);
      if (wR && wD) pillars.push([p.x + 1.52, p.z + 1.52]);
    }
  }

  const populate = (material, y, height, depth) => {
    const mesh = new THREE.InstancedMesh(unitBox, material, pieces.length);
    const pose = new THREE.Object3D();
    pieces.forEach(([x, z, side], i) => {
      pose.position.set(x, y, z);
      pose.scale.set(side ? depth : CELL_SIZE, height, side ? CELL_SIZE : depth);
      pose.updateMatrix();
      mesh.setMatrixAt(i, pose.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
    mesh.receiveShadow = true;
    mesh.castShadow = true;
    level.levelGroup.add(mesh);
  };
  populate(trim, 0.11, 0.22, 0.09);              // Baseboards
  populate(trim, 1.04, 0.11, 0.12);              // Corridor bumper rail
  populate(beamMat, WALL_HEIGHT - 0.09, 0.18, 0.12); // Ceiling crown molding
  populate(steel, 3.16, 0.055, 0.07);            // Upper electrical conduit
  populate(rustPipe, 3.04, 0.045, 0.06);         // Lower rusted steam line

  if (beams.length > 0) {
    const beamMesh = new THREE.InstancedMesh(unitBox, beamMat, beams.length);
    const pose = new THREE.Object3D();
    beams.forEach(([x, z, alongZ], i) => {
      pose.position.set(x, WALL_HEIGHT - 0.13, z);
      pose.scale.set(alongZ ? 0.24 : CELL_SIZE, 0.26, alongZ ? CELL_SIZE : 0.24);
      pose.updateMatrix();
      beamMesh.setMatrixAt(i, pose.matrix);
    });
    beamMesh.instanceMatrix.needsUpdate = true;
    beamMesh.computeBoundingSphere();
    beamMesh.receiveShadow = true;
    beamMesh.castShadow = true;
    level.levelGroup.add(beamMesh);
  }

  if (pillars.length > 0) {
    const pillarMesh = new THREE.InstancedMesh(unitBox, beamMat, pillars.length);
    const pose = new THREE.Object3D();
    pillars.forEach(([x, z], i) => {
      pose.position.set(x, WALL_HEIGHT / 2, z);
      pose.scale.set(0.18, WALL_HEIGHT, 0.18);
      pose.updateMatrix();
      pillarMesh.setMatrixAt(i, pose.matrix);
    });
    pillarMesh.instanceMatrix.needsUpdate = true;
    pillarMesh.computeBoundingSphere();
    pillarMesh.receiveShadow = true;
    pillarMesh.castShadow = true;
    level.levelGroup.add(pillarMesh);
  }

  // Exit is a recessed dark opening, not a glowing rectangle pasted on a wall.
  const recess = new THREE.Mesh(
    new THREE.PlaneGeometry(2.55, 2.75),
    new THREE.MeshBasicMaterial({ color: 0x010202 })
  );
  recess.position.copy(level.exit.position);
  recess.position.z += 0.43;
  recess.rotation.y = 0;
  level.levelGroup.add(recess);

  if (!peaceful) {
    for (const item of level.interactables) {
      if (item.light) item.light.intensity *= 0.22;
      item.mesh.traverse(o => {
        if (o.material?.emissive) o.material.emissiveIntensity = Math.min(o.material.emissiveIntensity, 0.04);
      });
    }
  }
  return { maps };
}

export function buildWardDoors(level) {
  // Physical motorized quarantine barriers placed only at known one-cell passages.
  const locations = [[3, 6], [6, 6], [19, 6], [22, 6], [3, 19], [6, 19], [19, 19], [22, 19]];
  const doors = [];
  const material = new THREE.MeshStandardMaterial({ color: 0x35423f, roughness: 0.78, metalness: 0.24 });
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x202628, roughness: 0.62, metalness: 0.72 });
  const metal = new THREE.MeshStandardMaterial({ color: 0x6b6c66, roughness: 0.44, metalness: 0.82 });
  const hazardMat = new THREE.MeshStandardMaterial({ color: 0x8a641b, roughness: 0.65, metalness: 0.25 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x0d1618, roughness: 0.2, metalness: 0.35, opacity: 0.78, transparent: true });

  const panelGeo = new THREE.BoxGeometry(2.92, 2.84, 0.12);
  const ribGeo = new THREE.BoxGeometry(2.74, 0.12, 0.16);
  const kickGeo = new THREE.BoxGeometry(2.78, 0.44, 0.15);
  const handleGeo = new THREE.BoxGeometry(0.28, 0.055, 0.26);
  const winGeo = new THREE.BoxGeometry(0.72, 0.32, 0.14);
  const railGeo = new THREE.BoxGeometry(0.16, WALL_HEIGHT, 0.26);
  const lintelGeo = new THREE.BoxGeometry(CELL_SIZE, 0.62, 0.34);
  const ledGeo = new THREE.BoxGeometry(0.14, 0.07, 0.06);

  for (const [gx, gz] of locations) {
    if (isWall(gx, gz)) continue;
    const p = gridToWorld(gx, gz);

    // Fixed heavy steel gantry frame & overhead motor housing
    const gantry = new THREE.Group();
    gantry.position.set(p.x, 0, p.z);
    const leftRail = new THREE.Mesh(railGeo, frameMat);
    leftRail.position.set(-1.52, WALL_HEIGHT / 2, 0);
    const rightRail = new THREE.Mesh(railGeo, frameMat);
    rightRail.position.set(1.52, WALL_HEIGHT / 2, 0);
    const lintel = new THREE.Mesh(lintelGeo, frameMat);
    lintel.position.set(0, WALL_HEIGHT - 0.31, 0);
    const ledMat = new THREE.MeshBasicMaterial({ color: 0xb91c1c });
    const ledF = new THREE.Mesh(ledGeo, ledMat);
    ledF.position.set(1.18, 2.95, 0.18);
    const ledB = new THREE.Mesh(ledGeo, ledMat);
    ledB.position.set(1.18, 2.95, -0.18);
    gantry.add(leftRail, rightRail, lintel, ledF, ledB);
    level.levelGroup.add(gantry);

    // Vertically sliding reinforced barrier leaf
    const pivot = new THREE.Group();
    pivot.position.set(p.x - 1.48, 0, p.z);
    const panel = new THREE.Mesh(panelGeo, material);
    panel.position.set(1.48, 1.42, 0);
    panel.castShadow = panel.receiveShadow = true;
    const kick = new THREE.Mesh(kickGeo, metal);
    kick.position.set(1.48, 0.26, 0);
    const ribLow = new THREE.Mesh(ribGeo, hazardMat);
    ribLow.position.set(1.48, 0.62, 0);
    const ribMid = new THREE.Mesh(ribGeo, frameMat);
    ribMid.position.set(1.48, 1.46, 0);
    const ribTop = new THREE.Mesh(ribGeo, frameMat);
    ribTop.position.set(1.48, 2.38, 0);
    const windowSlit = new THREE.Mesh(winGeo, glassMat);
    windowSlit.position.set(1.48, 1.88, 0);
    const handle = new THREE.Mesh(handleGeo, metal);
    handle.position.set(2.58, 1.12, 0);
    pivot.add(panel, kick, ribLow, ribMid, ribTop, windowSlit, handle);
    level.levelGroup.add(pivot);

    doors.push({
      type: 'door',
      position: new THREE.Vector3(p.x, 1.3, p.z),
      pivot,
      ledMat,
      openness: 0,
      target: 0,
      gx,
      gz
    });
  }
  return doors;
}

export function updateDoors(doors, dt, player, monster, onMonsterForceDoor = null) {
  for (const door of doors) {
    // A pursuing creature can force doors, but pays a delay; it never phases through.
    if (monster && Math.hypot(monster.position.x - door.position.x, monster.position.z - door.position.z) < 2.3) {
      if (door.target === 0) {
        door.target = 1;
        onMonsterForceDoor?.(door);
      }
    }
    door.openness = THREE.MathUtils.damp(door.openness, door.target, 2.4, dt);
    door.pivot.position.y = door.openness * 2.95;
    if (door.ledMat) {
      door.ledMat.color.setHex(door.openness > 0.82 ? 0x16a34a : (door.target ? 0xd97706 : 0xb91c1c));
    }
    if (door.openness > 0.82) continue;
    for (const pos of [player, monster?.position]) {
      if (!pos) continue;
      const dx = pos.x - door.position.x, dz = pos.z - door.position.z;
      if (Math.abs(dx) < 1.8 && Math.abs(dz) < 0.5) pos.z = door.position.z + (dz < 0 ? -0.5 : 0.5);
    }
  }
}

export function doorBlocksSight(doors, x1, z1, x2, z2) {
  return doors.some(d => {
    if (d.openness > 0.82 || Math.abs(z2 - z1) < 0.0001) return false;
    const t = (d.position.z - z1) / (z2 - z1);
    return t > 0 && t < 1 && Math.abs(x1 + (x2 - x1) * t - d.position.x) < 1.6;
  });
}