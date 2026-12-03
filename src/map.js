import * as THREE from 'three';

export const CELL_SIZE = 3.2;
export const WALL_HEIGHT = 3.5;

// Asymmetric 25x25 handcrafted St. Jude Sanatorium B3 Ward 09 floorplan
// '#' = wall, '.' = walkable floor
export const MAP_GRID = [
  '#########################', // 0
  '#.......#.#......#......#', // 1  NW: Surgery | N-Mid: Morgue | NE: Boiler
  '#.......#.#......#......#', // 2
  '#.......#.#......#......#', // 3
  '#.......#........#......#', // 4
  '#.......###.##.###......#', // 5
  '###.##.###..##..###.##.##', // 6
  '#......#..........#.....#', // 7  Upper cross-corridor
  '#.#.##.#.##....##.#.###.#', // 8
  '#.#....#..........#.....#', // 9  W: Isolation | Center: Nursing | E: Boiler lower
  '#.##.###..#....#..#.##..#', // 10
  '#......#..#....#..#.....#', // 11
  '#.##.###..........###.###', // 12
  '#......#..##..##..#.....#', // 13
  '###.##.#..........#.....#', // 14  SE: Director Office & Archives
  '#......###..##..###.....#', // 15  SW: Pharmacy & Lab
  '#......#..........#.....#', // 16
  '#......#.##....##.#.###.#', // 17
  '#......#..........#.....#', // 18
  '###.##.####....####.##.##', // 19
  '#......#..........#.....#', // 20  S-Mid: Entry Lobby & Security
  '#......#..........#.....#', // 21
  '#......#..........#.....#', // 22
  '#.........#....#........#', // 23
  '############.############'  // 24: exit vestibule
];

export const GRID_H = MAP_GRID.length;
export const GRID_W = MAP_GRID[0].length;

export function gridToWorld(gx, gz) {
  return new THREE.Vector3((gx + 0.5) * CELL_SIZE, 0, (gz + 0.5) * CELL_SIZE);
}

export function worldToGrid(x, z) {
  return {
    gx: Math.floor(x / CELL_SIZE),
    gz: Math.floor(z / CELL_SIZE)
  };
}

export function isWall(gx, gz) {
  if (gx < 0 || gz < 0 || gx >= GRID_W || gz >= GRID_H) return true;
  return MAP_GRID[gz][gx] === '#';
}

export function getRoomKey(gx, gz) {
  if (gz >= 20 && gx >= 8 && gx <= 16) return 'lobby';
  if (gz <= 5 && gx <= 8) return 'surgery';
  if (gz <= 5 && gx >= 10 && gx <= 17) return 'morgue';
  if (gz <= 12 && gx >= 18) return 'boiler';
  if (gz >= 13 && gx >= 18) return 'office';
  if (gz >= 8 && gz <= 13 && gx <= 7) return 'isolation';
  if (gz >= 15 && gx <= 7) return 'pharmacy';
  if (gz >= 9 && gz <= 16 && gx >= 8 && gx <= 17) return 'reception';
  return 'corridor';
}

function getWallZone(gx, gz) {
  if (gz <= 6 && gx <= 9) return 'surgery';
  if (gz <= 6 && gx >= 10 && gx <= 17) return 'morgue';
  if (gz <= 12 && gx >= 18) return 'boiler';
  if (gz >= 13 && gx >= 18) return 'office';
  if (gz >= 8 && gz <= 14 && gx <= 7) return 'isolation';
  return 'corridor';
}

export function hasLineOfSight(x1, z1, x2, z2) {
  const dx = x2 - x1;
  const dz = z2 - z1;
  const dist = Math.hypot(dx, dz);
  if (dist < 0.01) return true;
  const steps = Math.ceil(dist / 0.35);
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const gx = Math.floor((x1 + dx * t) / CELL_SIZE);
    const gz = Math.floor((z1 + dz * t) / CELL_SIZE);
    if (isWall(gx, gz)) return false;
  }
  return true;
}

const _bfsGridCount = GRID_W * GRID_H;
const _bfsVisited = new Uint32Array(_bfsGridCount);
const _bfsParent = new Int16Array(_bfsGridCount);
const _bfsQueue = new Int16Array(_bfsGridCount);
const _bfsDirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
let _bfsStamp = 0;

export function findGridPath(startGx, startGz, goalGx, goalGz) {
  if (startGx === goalGx && startGz === goalGz) return [];
  if (isWall(startGx, startGz) || isWall(goalGx, goalGz)) return [];

  if (++_bfsStamp >= 0x7fffffff) {
    _bfsVisited.fill(0);
    _bfsStamp = 1;
  }
  const stamp = _bfsStamp;
  let head = 0;
  let tail = 0;

  const startIdx = startGz * GRID_W + startGx;
  const goalIdx = goalGz * GRID_W + goalGx;
  _bfsVisited[startIdx] = stamp;
  _bfsParent[startIdx] = -1;
  _bfsQueue[tail++] = startIdx;

  while (head < tail) {
    const cur = _bfsQueue[head++];
    if (cur === goalIdx) break;
    const cx = cur % GRID_W;
    const cz = (cur - cx) / GRID_W;

    for (let d = 0; d < 4; d++) {
      const nx = cx + _bfsDirs[d][0];
      const nz = cz + _bfsDirs[d][1];
      if (nx < 0 || nz < 0 || nx >= GRID_W || nz >= GRID_H) continue;
      if (MAP_GRID[nz][nx] === '#') continue;
      const nIdx = nz * GRID_W + nx;
      if (_bfsVisited[nIdx] === stamp) continue;
      _bfsVisited[nIdx] = stamp;
      _bfsParent[nIdx] = cur;
      _bfsQueue[tail++] = nIdx;
    }
  }

  if (_bfsVisited[goalIdx] !== stamp) return [];
  const path = [];
  let cur = goalIdx;
  while (cur !== startIdx && cur !== -1) {
    const cx = cur % GRID_W;
    const cz = (cur - cx) / GRID_W;
    path.push({ gx: cx, gz: cz });
    cur = _bfsParent[cur];
  }
  path.reverse();
  return path;
}

export function resolveWallCollision(pos, radius = 0.44) {
  const gx = Math.floor(pos.x / CELL_SIZE);
  const gz = Math.floor(pos.z / CELL_SIZE);

  for (let oz = -1; oz <= 1; oz++) {
    for (let ox = -1; ox <= 1; ox++) {
      const cx = gx + ox;
      const cz = gz + oz;
      if (!isWall(cx, cz)) continue;

      const minX = cx * CELL_SIZE;
      const maxX = minX + CELL_SIZE;
      const minZ = cz * CELL_SIZE;
      const maxZ = minZ + CELL_SIZE;

      const closestX = Math.max(minX, Math.min(pos.x, maxX));
      const closestZ = Math.max(minZ, Math.min(pos.z, maxZ));

      const dx = pos.x - closestX;
      const dz = pos.z - closestZ;
      const distSq = dx * dx + dz * dz;

      if (distSq < radius * radius) {
        const dist = Math.sqrt(distSq);
        if (dist > 0.0001) {
          const overlap = radius - dist;
          pos.x += (dx / dist) * overlap;
          pos.z += (dz / dist) * overlap;
        } else {
          pos.z -= radius;
        }
      }
    }
  }
}

export const PLAYER_SPAWN = { gx: 12, gz: 21 };
export const MONSTER_SPAWN = { gx: 12, gz: 12 };
export const EXIT_GATE_POS = { gx: 12, gz: 23 };

export const PATROL_WAYPOINTS = [
  { gx: 4, gz: 3 },
  { gx: 13, gz: 3 },
  { gx: 21, gz: 3 },
  { gx: 4, gz: 7 },
  { gx: 12, gz: 7 },
  { gx: 21, gz: 7 },
  { gx: 4, gz: 11 },
  { gx: 12, gz: 12 },
  { gx: 21, gz: 11 },
  { gx: 4, gz: 16 },
  { gx: 12, gz: 16 },
  { gx: 21, gz: 16 },
  { gx: 4, gz: 21 },
  { gx: 21, gz: 21 },
  { gx: 12, gz: 18 }
];

// 12 Tactical Hiding Lockers distributed across EVERY wing & corridor!
// wallDir = which wall the locker's BACK rests against (N/S/E/W)
export const LOCKER_SPECS = [
  { gx: 8, gz: 20, wallDir: 'W' },  // Entry Lobby West
  { gx: 16, gz: 20, wallDir: 'E' }, // Entry Lobby East
  { gx: 1, gz: 16, wallDir: 'W' },  // Pharmacy
  { gx: 6, gz: 18, wallDir: 'S' },  // Pharmacy South
  { gx: 1, gz: 11, wallDir: 'W' },  // Isolation Wing
  { gx: 6, gz: 9, wallDir: 'E' },   // Isolation Corridor
  { gx: 1, gz: 4, wallDir: 'W' },   // Surgery West
  { gx: 11, gz: 1, wallDir: 'N' },  // Morgue North
  { gx: 23, gz: 4, wallDir: 'E' },  // Boiler Room
  { gx: 19, gz: 11, wallDir: 'W' }, // Boiler Lower
  { gx: 23, gz: 16, wallDir: 'E' }, // Director Archives
  { gx: 16, gz: 14, wallDir: 'E' }  // Central Corridor East
];

// 4 Unique Story Escape Parts (one in each major wing!)
export const PART_SPECS = [
  { id: 'part_capacitor', partKey: 'capacitor', gx: 4, gz: 2, color: 0x38bdf8 },   // Surgery
  { id: 'part_cryo',      partKey: 'cryo',      gx: 14, gz: 2, color: 0x60a5fa },  // Morgue
  { id: 'part_valve',     partKey: 'valve',     gx: 21, gz: 2, color: 0xf97316 },  // Boiler
  { id: 'part_keycard',   partKey: 'keycard',   gx: 21, gz: 18, color: 0xfacc15 }  // Director Office
];

const BATTERY_SPECS = [
  { gx: 2, gz: 18 },
  { gx: 12, gz: 14 },
  { gx: 2, gz: 7 },
  { gx: 20, gz: 9 },
  { gx: 19, gz: 22 }
];

const FLARE_SPECS = [
  { gx: 9, gz: 18 },
  { gx: 15, gz: 7 },
  { gx: 5, gz: 13 }
];

const SYRINGE_SPECS = [
  { gx: 4, gz: 17 }, // Pharmacy
  { gx: 7, gz: 3 },  // Surgery
  { gx: 14, gz: 11 } // Nursing station
];

const NOTE_SPECS = [
  { gx: 10, gz: 21, noteIndex: 0 }, // Lobby Security
  { gx: 3, gz: 16, noteIndex: 1 },  // Pharmacy
  { gx: 5, gz: 11, noteIndex: 2 },  // Isolation
  { gx: 2, gz: 2, noteIndex: 3 },   // Surgery
  { gx: 12, gz: 4, noteIndex: 4 },  // Morgue
  { gx: 20, gz: 15, noteIndex: 5 }  // Director Office
];

const FLUORESCENT_LOCS = [
  { gx: 12, gz: 21, color: 0xb7d4dc, flicker: false },
  { gx: 12, gz: 14, color: 0xb7d4dc, flicker: true },
  { gx: 4,  gz: 3,  color: 0x86efac, flicker: true },  // Sickly green Surgery
  { gx: 14, gz: 3,  color: 0x7dd3fc, flicker: true },  // Cold blue Morgue
  { gx: 21, gz: 3,  color: 0xfdba74, flicker: false }, // Warm orange Boiler
  { gx: 21, gz: 17, color: 0xfde68a, flicker: false }, // Warm amber Director Office
  { gx: 4,  gz: 11, color: 0xfef08a, flicker: true },  // Dingy Isolation
  { gx: 4,  gz: 17, color: 0xa5f3fc, flicker: false }  // Pharmacy
];

export function buildWardLevel(scene, textures, quality = 'medium', peaceful = false) {
  const levelGroup = new THREE.Group();
  scene.add(levelGroup);

  const floorMat = new THREE.MeshStandardMaterial({ color: 0x202628, roughness: 0.8, metalness: 0.1 });

  textures.ceiling.repeat.set(GRID_W, GRID_H);
  const ceilMat = new THREE.MeshStandardMaterial({ map: textures.ceiling, roughness: 0.92, metalness: 0.05 });

  const totalW = GRID_W * CELL_SIZE;
  const totalH = GRID_H * CELL_SIZE;

  const floor = new THREE.Mesh(new THREE.PlaneGeometry(totalW, totalH), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(totalW / 2, 0, totalH / 2);
  levelGroup.add(floor);

  const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(totalW, totalH), ceilMat);
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.set(totalW / 2, WALL_HEIGHT, totalH / 2);
  levelGroup.add(ceiling);

  // Faded hospital wayfinding stripes and tracks left by equipment.
  // One shared geometry keeps these details inexpensive on mobile.
  const markings = [];
  const tones = {
    surgery: 0x728a6c, morgue: 0x647f93, boiler: 0x9a754c,
    isolation: 0x918963, pharmacy: 0x5b827b, office: 0x86735d,
    corridor: 0x656b64, lobby: 0x818477, reception: 0x797668
  };
  for (let gz = 1; gz < GRID_H - 1; gz++) {
    for (let gx = 1; gx < GRID_W - 1; gx++) {
      if (isWall(gx, gz)) continue;
      const { x, z } = gridToWorld(gx, gz);
      const tone = tones[getRoomKey(gx, gz)] ?? tones.corridor;
      const wear = ((gx * 37 + gz * 73) % 89) / 89;
      if (!isWall(gx, gz - 1) && wear > 0.13) {
        markings.push([x - 1.03, z - CELL_SIZE / 2, 0.075, 1.7 + wear * 1.7, tone, wear]);
      }
      if (!isWall(gx - 1, gz) && wear > 0.25) {
        markings.push([x - CELL_SIZE / 2, z + 1.03, 1.7 + wear * 1.7, 0.075, tone, wear]);
      }
      if (wear > 0.83) {
        markings.push([x + 0.23, z, 0.024, 1.4, 0x303130, wear]);
        markings.push([x - 0.23, z + 0.12, 0.032, 1.3, 0x303130, wear]);
      }
    }
  }
  const marks = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.MeshStandardMaterial({ roughness: 0.93, polygonOffset: true, polygonOffsetFactor: -1 }),
    markings.length
  );
  const markPose = new THREE.Object3D();
  const markTint = new THREE.Color();
  markPose.rotation.x = -Math.PI / 2;
  markings.forEach(([x, z, width, length, tint, wear], index) => {
    markPose.position.set(x, 0.006, z);
    markPose.scale.set(width, length, 1);
    markPose.updateMatrix();
    marks.setMatrixAt(index, markPose.matrix);
    marks.setColorAt(index, markTint.setHex(tint).multiplyScalar(0.66 + wear * 0.28));
  });
  marks.instanceMatrix.needsUpdate = true;
  if (marks.instanceColor) marks.instanceColor.needsUpdate = true;
  marks.computeBoundingSphere();
  levelGroup.add(marks);

  // Zone-specific instanced walls (6 distinct architectural zones, only 6 draw calls!)
  const zoneBuckets = { corridor: [], surgery: [], morgue: [], boiler: [], office: [], isolation: [] };
  for (let gz = 0; gz < GRID_H; gz++) {
    for (let gx = 0; gx < GRID_W; gx++) {
      if (MAP_GRID[gz][gx] === '#') {
        zoneBuckets[getWallZone(gx, gz)].push({ gx, gz });
      }
    }
  }

  const wallGeo = new THREE.BoxGeometry(CELL_SIZE, WALL_HEIGHT, CELL_SIZE);
  const dummy = new THREE.Object3D();
  Object.entries(zoneBuckets).forEach(([zone, coords]) => {
    if (coords.length === 0) return;
    const mat = new THREE.MeshStandardMaterial({
      color: 0x3b403e,
      roughness: zone === 'boiler' ? 0.65 : 0.84,
      metalness: zone === 'boiler' ? 0.45 : 0.08
    });
    const inst = new THREE.InstancedMesh(wallGeo, mat, coords.length);
    inst.userData.wallZone = zone;
    coords.forEach((c, i) => {
      dummy.position.set((c.gx + 0.5) * CELL_SIZE, WALL_HEIGHT / 2, (c.gz + 0.5) * CELL_SIZE);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
    });
    inst.instanceMatrix.needsUpdate = true;
    inst.computeBoundingSphere();
    levelGroup.add(inst);
  });

  // Emergency Exit Blast Gate on South wall of (12, 23)
  const exitPos = gridToWorld(EXIT_GATE_POS.gx, EXIT_GATE_POS.gz);
  const exitDoor = new THREE.Mesh(
    new THREE.BoxGeometry(2.6, 2.8, 0.22),
    new THREE.MeshStandardMaterial({ map: textures.exitDoor, roughness: 0.48, metalness: 0.62 })
  );
  exitDoor.position.set(exitPos.x, 1.4, exitPos.z + CELL_SIZE * 0.45);
  levelGroup.add(exitDoor);

  const beaconMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
  const beaconMesh = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.28, 0.14), beaconMat);
  beaconMesh.position.set(exitPos.x, 2.98, exitPos.z + CELL_SIZE * 0.42);
  levelGroup.add(beaconMesh);

  const exitLight = new THREE.PointLight(0xef4444, 4.2, 16, 1.4);
  exitLight.position.set(exitPos.x, 2.75, exitPos.z + CELL_SIZE * 0.12);
  levelGroup.add(exitLight);

  // Ceiling Lights (color-coded per wing!)
  const flickerLights = [];
  const tubeGeo = new THREE.BoxGeometry(1.45, 0.08, 0.24);
  const maxPointLights = peaceful ? FLUORESCENT_LOCS.length : (quality === 'low' ? 5 : FLUORESCENT_LOCS.length);
  FLUORESCENT_LOCS.forEach((loc, idx) => {
    const p = gridToWorld(loc.gx, loc.gz);
    const tubeColor = peaceful ? 0xf8fafc : loc.color;
    const tube = new THREE.Mesh(tubeGeo, new THREE.MeshBasicMaterial({ color: tubeColor }));
    tube.position.set(p.x, WALL_HEIGHT - 0.05, p.z);
    levelGroup.add(tube);

    if (idx < maxPointLights) {
      const intensity = peaceful ? 5.2 : (loc.flicker ? 2.4 : 2.0);
      const dist = peaceful ? 26 : 15;
      const pl = new THREE.PointLight(peaceful ? 0xf0f7ff : loc.color, intensity, dist, 1.35);
      pl.position.set(p.x, WALL_HEIGHT - 0.35, p.z);
      levelGroup.add(pl);
      flickerLights.push({
        light: pl,
        tube,
        origColor: tubeColor,
        flicker: peaceful ? false : loc.flicker,
        baseIntensity: intensity,
        phase: Math.random() * 100
      });
    }
  });

  // ===== UNIQUE WING ARCHITECTURE & ENVIRONMENTAL STORYTELLING PROPS =====
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x4b5563, roughness: 0.45, metalness: 0.72 });
  const darkMetalMat = new THREE.MeshStandardMaterial({ color: 0x262b30, roughness: 0.6, metalness: 0.65 });
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x3b2416, roughness: 0.78, metalness: 0.08 });
  const sheetMat = new THREE.MeshStandardMaterial({ color: 0x8b928e, roughness: 0.92 });
  const rustMat = new THREE.MeshStandardMaterial({ color: 0x5c3424, roughness: 0.75, metalness: 0.45 });

  // 1. Operating Theater: Central Stainless Surgical Table + Overhead Surgical Lamp Ring
  const surgPos = gridToWorld(4, 3);
  const opBase = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.42, 0.75, 12), steelMat);
  opBase.position.set(surgPos.x, 0.375, surgPos.z);
  const opTop = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.14, 0.92), steelMat);
  opTop.position.set(surgPos.x, 0.82, surgPos.z);
  const opLampStem = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.1, 8), darkMetalMat);
  opLampStem.position.set(surgPos.x, WALL_HEIGHT - 0.55, surgPos.z);
  const opLampRing = new THREE.Mesh(
    new THREE.CylinderGeometry(0.55, 0.62, 0.12, 16),
    new THREE.MeshStandardMaterial({ color: 0xd1fae5, emissive: 0x34d399, emissiveIntensity: 0.9 })
  );
  opLampRing.position.set(surgPos.x, WALL_HEIGHT - 1.1, surgPos.z);
  levelGroup.add(opBase, opTop, opLampStem, opLampRing);

  // 2. Cold Morgue: Mortuary Cold-Storage Drawers Wall + Autopsy Slabs
  const morgueWallMat = new THREE.MeshStandardMaterial({ map: textures.morgueDrawers, roughness: 0.45, metalness: 0.65 });
  const drawerUnit = new THREE.Mesh(new THREE.BoxGeometry(3.8, 2.6, 0.5), morgueWallMat);
  const morgueNorth = gridToWorld(14, 1);
  drawerUnit.position.set(morgueNorth.x, 1.3, morgueNorth.z - CELL_SIZE * 0.36);
  levelGroup.add(drawerUnit);

  const slabGeo = new THREE.BoxGeometry(0.95, 0.82, 2.0);
  [{ gx: 12, gz: 3 }, { gx: 16, gz: 3 }].forEach((s) => {
    const wp = gridToWorld(s.gx, s.gz);
    const slab = new THREE.Mesh(slabGeo, steelMat);
    slab.position.set(wp.x, 0.41, wp.z);
    levelGroup.add(slab);
  });

  // 3. Boiler Room: Giant Rusty Cylindrical Boilers + Overhead Steam Pipes
  const tankGeo = new THREE.CylinderGeometry(0.78, 0.78, 2.6, 16);
  const gaugeGeo = new THREE.CylinderGeometry(0.18, 0.18, 0.08, 12);
  const gaugeMat = new THREE.MeshBasicMaterial({ color: 0xf97316 });
  [{ gx: 22, gz: 2 }, { gx: 22, gz: 5 }].forEach((b) => {
    const wp = gridToWorld(b.gx, b.gz);
    const tank = new THREE.Mesh(tankGeo, rustMat);
    tank.position.set(wp.x + 0.35, 1.3, wp.z);
    const gauge = new THREE.Mesh(gaugeGeo, gaugeMat);
    gauge.rotation.z = Math.PI / 2;
    gauge.position.set(wp.x - 0.44, 1.65, wp.z);
    levelGroup.add(tank, gauge);
  });
  const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 16, 10), rustMat);
  pipe.rotation.x = Math.PI / 2;
  const pipeStart = gridToWorld(21, 5);
  pipe.position.set(pipeStart.x, WALL_HEIGHT - 0.32, pipeStart.z);
  levelGroup.add(pipe);

  // 4. Director's Office: Executive Mahogany Desk + Warm Desk Lamp + Bookshelves
  const deskPos = gridToWorld(21, 18);
  const deskTop = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.12, 1.05), woodMat);
  deskTop.position.set(deskPos.x, 0.78, deskPos.z);
  const deskBody = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.72, 0.85), woodMat);
  deskBody.position.set(deskPos.x, 0.36, deskPos.z);
  const lampShade = new THREE.Mesh(
    new THREE.ConeGeometry(0.22, 0.24, 12),
    new THREE.MeshBasicMaterial({ color: 0xfef08a })
  );
  lampShade.position.set(deskPos.x - 0.65, 1.18, deskPos.z);
  levelGroup.add(deskTop, deskBody, lampShade);

  // Bookshelf along East wall of Director's Office
  const shelfPos = gridToWorld(23, 18);
  const shelf = new THREE.Mesh(new THREE.BoxGeometry(0.55, 2.5, 2.4), woodMat);
  shelf.position.set(shelfPos.x + 1.1, 1.25, shelfPos.z);
  levelGroup.add(shelf);

  // 5. Pharmacy Shelves with Glowing Chemical Vials
  const pharmPos = gridToWorld(2, 16);
  const pShelf = new THREE.Mesh(new THREE.BoxGeometry(0.55, 2.2, 2.2), darkMetalMat);
  pShelf.position.set(pharmPos.x - 1.1, 1.1, pharmPos.z);
  levelGroup.add(pShelf);
  const vialGeo = new THREE.CylinderGeometry(0.06, 0.06, 0.22, 8);
  const vialMatA = new THREE.MeshBasicMaterial({ color: 0x34d399 });
  const vialMatB = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
  for (let i = 0; i < 4; i++) {
    const vial = new THREE.Mesh(vialGeo, i % 2 === 0 ? vialMatA : vialMatB);
    vial.position.set(pharmPos.x - 0.9, 1.35, pharmPos.z - 0.65 + i * 0.42);
    levelGroup.add(vial);
  }

  // 6. Entry Lobby Security Counter & Glowing CRT Monitors
  const secPos = gridToWorld(10, 22);
  const secDesk = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.9, 0.75), darkMetalMat);
  secDesk.position.set(secPos.x, 0.45, secPos.z);
  const crt = new THREE.Mesh(
    new THREE.BoxGeometry(0.45, 0.34, 0.32),
    new THREE.MeshStandardMaterial({ color: 0x0f172a, emissive: 0x16a34a, emissiveIntensity: 0.75 })
  );
  crt.position.set(secPos.x, 1.07, secPos.z);
  levelGroup.add(secDesk, crt);

  // 7. Overturned / Creepy Stretchers in Isolation & Corridors
  const stretcherFrameGeo = new THREE.BoxGeometry(1.5, 0.12, 0.72);
  const stretcherSheetGeo = new THREE.BoxGeometry(1.42, 0.11, 0.66);
  [{ gx: 2, gz: 9, tilt: 0.32 }, { gx: 6, gz: 13, tilt: 0 }].forEach((st) => {
    const wp = gridToWorld(st.gx, st.gz);
    const g = new THREE.Group();
    const fr = new THREE.Mesh(stretcherFrameGeo, darkMetalMat);
    fr.position.y = 0.72;
    const mat = new THREE.Mesh(stretcherSheetGeo, sheetMat);
    mat.position.y = 0.82;
    g.add(fr, mat);
    g.position.set(wp.x, 0, wp.z);
    g.rotation.z = st.tilt;
    levelGroup.add(g);
  });

  // 8. Blood Puddles & Trails (environmental horror storytelling!)
  const bloodMat = new THREE.MeshBasicMaterial({
    map: textures.blood,
    transparent: true,
    depthWrite: false,
    opacity: 0.88
  });
  const bloodGeo = new THREE.PlaneGeometry(1, 1);
  [
    { gx: 4, gz: 3, s: 2.2 },
    { gx: 14, gz: 3, s: 1.8 },
    { gx: 12, gz: 16, s: 1.9 },
    { gx: 5, gz: 11, s: 2.0 },
    { gx: 12, gz: 19, s: 1.5 },
    { gx: 19, gz: 14, s: 1.7 }
  ].forEach((b) => {
    const wp = gridToWorld(b.gx, b.gz);
    const m = new THREE.Mesh(bloodGeo, bloodMat);
    m.rotation.x = -Math.PI / 2;
    m.rotation.z = Math.random() * Math.PI * 2;
    m.scale.set(b.s, b.s, 1);
    m.position.set(wp.x, 0.015, wp.z);
    levelGroup.add(m);
  });

  // 9. Wall Blood Graffiti Decals
  const graffitiSpots = [
    { gx: 12, gz: 18, wallDir: 'N', idx: 3 }, // Near lobby exit corridor: WARD 09 THEY CUT THE CABLE
    { gx: 4,  gz: 11, wallDir: 'S', idx: 0 }, // Isolation: DON'T RUN
    { gx: 4,  gz: 1,  wallDir: 'N', idx: 1 }, // Surgery: NO FACE
    { gx: 12, gz: 7,  wallDir: 'N', idx: 2 }  // Upper hall: HIDE
  ];
  const graffitiGeo = new THREE.PlaneGeometry(2.5, 1.25);
  graffitiSpots.forEach((g) => {
    const wp = gridToWorld(g.gx, g.gz);
    const mat = new THREE.MeshBasicMaterial({
      map: textures.graffiti[g.idx],
      transparent: true,
      depthWrite: false
    });
    const plane = new THREE.Mesh(graffitiGeo, mat);
    const off = CELL_SIZE * 0.485;
    if (g.wallDir === 'N') { plane.position.set(wp.x, 1.7, wp.z - off); plane.rotation.y = 0; }
    if (g.wallDir === 'S') { plane.position.set(wp.x, 1.7, wp.z + off); plane.rotation.y = Math.PI; }
    if (g.wallDir === 'W') { plane.position.set(wp.x - off, 1.7, wp.z); plane.rotation.y = Math.PI / 2; }
    if (g.wallDir === 'E') { plane.position.set(wp.x + off, 1.7, wp.z); plane.rotation.y = -Math.PI / 2; }
    levelGroup.add(plane);
  });

  // ===== 12 HIDING LOCKERS WITH FIXED PEEK ORIENTATION =====
  const lockers = [];
  const lockerBodyMat = new THREE.MeshStandardMaterial({ color: 0x20272b, roughness: 0.6, metalness: 0.55 });
  const lockerFrontMat = new THREE.MeshStandardMaterial({ map: textures.locker, roughness: 0.55, metalness: 0.6 });
  const lockerMats = [lockerBodyMat, lockerBodyMat, lockerBodyMat, lockerBodyMat, lockerFrontMat, lockerBodyMat];
  const ledMat = new THREE.MeshBasicMaterial({ color: 0x22c55e });
  const lockerGeo = new THREE.BoxGeometry(0.95, 2.25, 0.8);
  const ledGeo = new THREE.BoxGeometry(0.34, 0.06, 0.06);

  LOCKER_SPECS.forEach((spec, idx) => {
    const wp = gridToWorld(spec.gx, spec.gz);
    const group = new THREE.Group();
    const mesh = new THREE.Mesh(lockerGeo, lockerMats);
    const led = new THREE.Mesh(ledGeo, ledMat);
    led.position.set(0, 1.04, 0.42);
    group.add(mesh, led);

    let rotY = 0;
    let peekYaw = 0;
    let ox = 0;
    let oz = 0;
    let exitOx = 0;
    let exitOz = 0;
    const wallOff = CELL_SIZE * 0.34;

    // Exact outward-facing math: camera forward at yaw is (-sin(yaw), -cos(yaw))
    if (spec.wallDir === 'N') {
      oz = -wallOff; rotY = 0; peekYaw = Math.PI; exitOz = 0.95;
    } else if (spec.wallDir === 'S') {
      oz = wallOff; rotY = Math.PI; peekYaw = 0; exitOz = -0.95;
    } else if (spec.wallDir === 'W') {
      ox = -wallOff; rotY = Math.PI / 2; peekYaw = -Math.PI / 2; exitOx = 0.95;
    } else if (spec.wallDir === 'E') {
      ox = wallOff; rotY = -Math.PI / 2; peekYaw = Math.PI / 2; exitOx = -0.95;
    }

    group.position.set(wp.x + ox, 1.125, wp.z + oz);
    group.rotation.y = rotY;
    levelGroup.add(group);

    lockers.push({
      id: `locker_${idx}`,
      type: 'locker',
      mesh: group,
      position: group.position.clone(),
      hidePos: new THREE.Vector3(wp.x + ox + exitOx * 0.15, 1.58, wp.z + oz + exitOz * 0.15),
      exitPos: new THREE.Vector3(wp.x + ox + exitOx, 0, wp.z + oz + exitOz),
      peekYaw
    });
  });

  // ===== INTERACTABLES (4 UNIQUE ESCAPE PARTS, BATTERIES, FLARES, ADRENALINE, 6 DOSSIERS) =====
  const interactables = [];

  // 4 Unique Story Parts (each with distinct shape & color!)
  const pedMat = new THREE.MeshStandardMaterial({ color: 0x262d34, roughness: 0.6, metalness: 0.6 });
  const pedGeo = new THREE.BoxGeometry(0.62, 0.78, 0.62);
  PART_SPECS.forEach((spec) => {
    const wp = gridToWorld(spec.gx, spec.gz);
    const ped = new THREE.Mesh(pedGeo, pedMat);
    ped.position.set(wp.x, 0.39, wp.z);
    levelGroup.add(ped);

    const group = new THREE.Group();
    const coreMat = new THREE.MeshStandardMaterial({
      color: spec.color,
      emissive: spec.color,
      emissiveIntensity: peaceful ? 1.6 : 0.28,
      roughness: 0.25,
      metalness: 0.5
    });

    if (spec.partKey === 'capacitor') {
      const c1 = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.44, 12), coreMat);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.025, 8, 20), new THREE.MeshBasicMaterial({ color: 0xbae6fd }));
      ring.rotation.x = Math.PI / 2;
      group.add(c1, ring);
    } else if (spec.partKey === 'cryo') {
      const oct = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), coreMat);
      group.add(oct);
    } else if (spec.partKey === 'valve') {
      const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.045, 10, 18), coreMat);
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.05, 0.05), coreMat);
      group.add(wheel, bar);
    } else {
      // Director's golden Master Keycard
      const card = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.24, 0.03), coreMat);
      group.add(card);
    }

    group.position.set(wp.x, 1.15, wp.z);
    levelGroup.add(group);

    const glow = new THREE.PointLight(spec.color, peaceful ? 3.6 : 0.85, peaceful ? 10 : 4.5, 1.5);
    glow.position.set(wp.x, 1.3, wp.z);
    levelGroup.add(glow);

    interactables.push({
      id: spec.id,
      type: 'part',
      partKey: spec.partKey,
      mesh: group,
      light: glow,
      position: group.position.clone(),
      gx: spec.gx,
      gz: spec.gz,
      collected: false
    });
  });

  // Batteries
  const batGeo = new THREE.CylinderGeometry(0.08, 0.08, 0.24, 10);
  const batMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xd97706, emissiveIntensity: 0.9 });
  BATTERY_SPECS.forEach((loc, i) => {
    const wp = gridToWorld(loc.gx, loc.gz);
    const mesh = new THREE.Mesh(batGeo, batMat);
    mesh.position.set(wp.x, 0.25, wp.z);
    mesh.rotation.z = Math.PI / 6;
    levelGroup.add(mesh);
    interactables.push({
      id: `bat_${i}`, type: 'battery', mesh, position: mesh.position.clone(),
      gx: loc.gx, gz: loc.gz, collected: false
    });
  });

  // Emergency Flares (pickups)
  const flareGeo = new THREE.CylinderGeometry(0.045, 0.045, 0.34, 8);
  const flareMat = new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xdc2626, emissiveIntensity: 1.1 });
  FLARE_SPECS.forEach((loc, i) => {
    const wp = gridToWorld(loc.gx, loc.gz);
    const mesh = new THREE.Mesh(flareGeo, flareMat);
    mesh.position.set(wp.x, 0.18, wp.z);
    mesh.rotation.z = Math.PI / 2.4;
    levelGroup.add(mesh);
    interactables.push({
      id: `flare_${i}`, type: 'flare', mesh, position: mesh.position.clone(),
      gx: loc.gx, gz: loc.gz, collected: false
    });
  });

  // Adrenaline Syringes
  const syrGeo = new THREE.CylinderGeometry(0.04, 0.04, 0.28, 8);
  const syrMat = new THREE.MeshStandardMaterial({ color: 0x22c55e, emissive: 0x16a34a, emissiveIntensity: 1.2 });
  SYRINGE_SPECS.forEach((loc, i) => {
    const wp = gridToWorld(loc.gx, loc.gz);
    const mesh = new THREE.Mesh(syrGeo, syrMat);
    mesh.position.set(wp.x, 0.24, wp.z);
    mesh.rotation.z = Math.PI / 4;
    levelGroup.add(mesh);
    interactables.push({
      id: `syr_${i}`, type: 'syringe', mesh, position: mesh.position.clone(),
      gx: loc.gx, gz: loc.gz, collected: false
    });
  });

  // 6 Story Dossiers / Notes
  const noteGeo = new THREE.PlaneGeometry(0.46, 0.6);
  const noteMat = new THREE.MeshStandardMaterial({
    color: 0xf0e6d2, emissive: 0x6b5c42, emissiveIntensity: 0.55, side: THREE.DoubleSide, roughness: 0.9
  });
  NOTE_SPECS.forEach((spec, i) => {
    const wp = gridToWorld(spec.gx, spec.gz);
    const mesh = new THREE.Mesh(noteGeo, noteMat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.rotation.z = (i * 0.7) - 0.5;
    mesh.position.set(wp.x, 0.04, wp.z);
    levelGroup.add(mesh);
    interactables.push({
      id: `note_${i}`, type: 'note', noteIndex: spec.noteIndex, mesh, position: mesh.position.clone(),
      gx: spec.gx, gz: spec.gz, collected: false
    });
  });

  // Floating dust motes
  const dustCount = peaceful ? 0 : (quality === 'low' ? 120 : 280);
  let dustPoints = null;
  if (dustCount > 0) {
    const dustPos = new Float32Array(dustCount * 3);
    for (let i = 0; i < dustCount; i++) {
      dustPos[i * 3] = Math.random() * totalW;
      dustPos[i * 3 + 1] = 0.2 + Math.random() * (WALL_HEIGHT - 0.4);
      dustPos[i * 3 + 2] = Math.random() * totalH;
    }
    const dustGeo = new THREE.BufferGeometry();
    dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
    dustPoints = new THREE.Points(dustGeo, new THREE.PointsMaterial({ color: 0xaab8bf, size: 0.055, transparent: true, opacity: 0.32 }));
    levelGroup.add(dustPoints);
  }

  return {
    levelGroup,
    interactables,
    lockers,
    flickerLights,
    dustPoints,
    exit: {
      position: new THREE.Vector3(exitPos.x, 1.4, exitPos.z + CELL_SIZE * 0.35),
      door: exitDoor,
      beaconMat,
      exitLight
    }
  };
}
