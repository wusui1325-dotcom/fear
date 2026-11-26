import * as THREE from 'three';

export const CELL_SIZE = 3.2;
export const WALL_HEIGHT = 3.4;

// 21x21 interconnected hospital ward layout (B3 - Ward 09)
// '#' = wall, '.' = walkable floor
export const MAP_GRID = [
  '#####################',
  '#...#...........#...#',
  '#...#..#.....#..#...#',
  '#.#....#.....#....#.#',
  '###.##.###.###.##.###',
  '#.....#.......#.....#',
  '#.....#.##.##.#.....#',
  '#.##.............##.#',
  '#.#..##.#...#.##..#.#',
  '#....#..#...#..#....#',
  '###..#.........#..###',
  '#....#..#...#..#....#',
  '#.#..##.#...#.##..#.#',
  '#.##.............##.#',
  '#.....#.##.##.#.....#',
  '#.....#.......#.....#',
  '###.##.###.###.##.###',
  '#.#....#.....#....#.#',
  '#...#...........#...#',
  '#...#...........#...#',
  '#####################'
];

export const GRID_H = MAP_GRID.length;
export const GRID_W = MAP_GRID[0].length;

export function gridToWorld(gx, gz) {
  return new THREE.Vector3(
    (gx + 0.5) * CELL_SIZE,
    0,
    (gz + 0.5) * CELL_SIZE
  );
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
  if (gz >= 17 && gx >= 5 && gx <= 15) return 'lobby';
  if (gz <= 3 && gx >= 5 && gx <= 15) return 'morgue';
  if (gz <= 6 && gx <= 5) return 'surgery';
  if (gz <= 6 && gx >= 15) return 'boiler';
  if (gz >= 8 && gz <= 12 && gx >= 8 && gx <= 12) return 'reception';
  if (gz >= 8 && gz <= 12 && gx <= 5) return 'isolation';
  if (gz >= 8 && gz <= 12 && gx >= 15) return 'records';
  if (gz >= 14 && gx <= 5) return 'pharmacy';
  if (gz >= 14 && gx >= 15) return 'records';
  return 'corridor';
}

// Fast 2D grid raycast for Line-of-Sight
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

// BFS pathfinding on grid returning array of {gx, gz} from start to goal (excluding start)
export function findGridPath(startGx, startGz, goalGx, goalGz) {
  if (startGx === goalGx && startGz === goalGz) return [];
  if (isWall(goalGx, goalGz)) return [];

  const visited = new Uint8Array(GRID_W * GRID_H);
  const parent = new Int16Array(GRID_W * GRID_H).fill(-1);
  const queue = new Int16Array(GRID_W * GRID_H);
  let head = 0;
  let tail = 0;

  const startIdx = startGz * GRID_W + startGx;
  const goalIdx = goalGz * GRID_W + goalGx;
  visited[startIdx] = 1;
  queue[tail++] = startIdx;

  const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];

  while (head < tail) {
    const cur = queue[head++];
    if (cur === goalIdx) break;
    const cx = cur % GRID_W;
    const cz = (cur - cx) / GRID_W;

    for (let d = 0; d < 4; d++) {
      const nx = cx + dirs[d][0];
      const nz = cz + dirs[d][1];
      if (nx < 0 || nz < 0 || nx >= GRID_W || nz >= GRID_H) continue;
      if (MAP_GRID[nz][nx] === '#') continue;
      const nIdx = nz * GRID_W + nx;
      if (visited[nIdx]) continue;
      visited[nIdx] = 1;
      parent[nIdx] = cur;
      queue[tail++] = nIdx;
    }
  }

  if (!visited[goalIdx]) return [];
  const path = [];
  let cur = goalIdx;
  while (cur !== startIdx && cur !== -1) {
    const cx = cur % GRID_W;
    const cz = (cur - cx) / GRID_W;
    path.push({ gx: cx, gz: cz });
    cur = parent[cur];
  }
  path.reverse();
  return path;
}

// Circle vs Grid Wall collision resolution (smooth wall sliding)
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
          // Center inside wall fallback
          pos.z -= radius;
        }
      }
    }
  }
}

// Curated gameplay coordinates (all verified walkable)
export const PLAYER_SPAWN = { gx: 10, gz: 18 };
export const MONSTER_SPAWN = { gx: 10, gz: 2 };
export const EXIT_GATE_POS = { gx: 10, gz: 19 };

export const PATROL_WAYPOINTS = [
  { gx: 10, gz: 2 },
  { gx: 2, gz: 2 },
  { gx: 18, gz: 2 },
  { gx: 3, gz: 5 },
  { gx: 17, gz: 5 },
  { gx: 10, gz: 10 },
  { gx: 2, gz: 9 },
  { gx: 18, gz: 9 },
  { gx: 2, gz: 15 },
  { gx: 18, gz: 15 },
  { gx: 6, gz: 13 },
  { gx: 14, gz: 13 },
  { gx: 6, gz: 7 },
  { gx: 14, gz: 7 }
];

// 6 Hiding lockers: { gx, gz, wallDir: 'N'|'S'|'E'|'W' }
export const LOCKER_SPECS = [
  { gx: 5, gz: 15, wallDir: 'S' },
  { gx: 15, gz: 15, wallDir: 'S' },
  { gx: 4, gz: 9, wallDir: 'E' },
  { gx: 16, gz: 11, wallDir: 'W' },
  { gx: 5, gz: 5, wallDir: 'N' },
  { gx: 15, gz: 5, wallDir: 'N' }
];

// 7 candidate rooms for 4 Power Cells (4 randomly picked per run)
const CELL_CANDIDATES = [
  { gx: 1, gz: 1 },   // Surgery NW
  { gx: 19, gz: 1 },  // Boiler NE
  { gx: 10, gz: 1 },  // Morgue North
  { gx: 1, gz: 11 },  // Isolation West
  { gx: 19, gz: 11 }, // Records East
  { gx: 1, gz: 18 },  // Pharmacy SW
  { gx: 19, gz: 18 }  // Archive SE
];

const BATTERY_SPECS = [
  { gx: 3, gz: 6 },
  { gx: 17, gz: 6 },
  { gx: 10, gz: 10 },
  { gx: 3, gz: 14 },
  { gx: 17, gz: 14 }
];

const NOTE_SPECS = [
  { gx: 8, gz: 18, noteIndex: 0 },
  { gx: 10, gz: 11, noteIndex: 1 },
  { gx: 5, gz: 7, noteIndex: 2 },
  { gx: 15, gz: 7, noteIndex: 3 }
];

const FLUORESCENT_LOCS = [
  { gx: 10, gz: 18, flicker: false },
  { gx: 10, gz: 10, flicker: true },
  { gx: 10, gz: 2, flicker: true },
  { gx: 3, gz: 5, flicker: true },
  { gx: 17, gz: 5, flicker: false },
  { gx: 3, gz: 15, flicker: false },
  { gx: 17, gz: 15, flicker: true }
];

export function buildWardLevel(scene, textures, quality = 'medium') {
  const levelGroup = new THREE.Group();
  scene.add(levelGroup);

  // Materials
  const wallMat = new THREE.MeshStandardMaterial({
    map: textures.wall,
    roughness: 0.88,
    metalness: 0.08
  });

  const floorTex = textures.floor.clone();
  floorTex.needsUpdate = true;
  floorTex.repeat.set(GRID_W, GRID_H);
  const floorMat = new THREE.MeshStandardMaterial({
    map: floorTex,
    roughness: 0.82,
    metalness: 0.1
  });

  const ceilTex = textures.ceiling.clone();
  ceilTex.needsUpdate = true;
  ceilTex.repeat.set(GRID_W, GRID_H);
  const ceilMat = new THREE.MeshStandardMaterial({
    map: ceilTex,
    roughness: 0.95,
    metalness: 0.05
  });

  // Floor & Ceiling planes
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

  // Instanced Walls for ultra-smooth 60fps draw calls!
  const wallCoords = [];
  for (let gz = 0; gz < GRID_H; gz++) {
    for (let gx = 0; gx < GRID_W; gx++) {
      if (MAP_GRID[gz][gx] === '#') wallCoords.push({ gx, gz });
    }
  }
  const wallGeo = new THREE.BoxGeometry(CELL_SIZE, WALL_HEIGHT, CELL_SIZE);
  const wallInst = new THREE.InstancedMesh(wallGeo, wallMat, wallCoords.length);
  const dummy = new THREE.Object3D();
  wallCoords.forEach((c, i) => {
    dummy.position.set((c.gx + 0.5) * CELL_SIZE, WALL_HEIGHT / 2, (c.gz + 0.5) * CELL_SIZE);
    dummy.updateMatrix();
    wallInst.setMatrixAt(i, dummy.matrix);
  });
  wallInst.instanceMatrix.needsUpdate = true;
  levelGroup.add(wallInst);

  // Emergency Exit Blast Gate on South wall of (10, 19)
  const exitPos = gridToWorld(EXIT_GATE_POS.gx, EXIT_GATE_POS.gz);
  const exitDoorMat = new THREE.MeshStandardMaterial({
    map: textures.exitDoor,
    roughness: 0.5,
    metalness: 0.6
  });
  const exitDoor = new THREE.Mesh(new THREE.BoxGeometry(2.5, 2.75, 0.22), exitDoorMat);
  exitDoor.position.set(exitPos.x, 1.38, exitPos.z + CELL_SIZE * 0.45);
  levelGroup.add(exitDoor);

  // Exit beacon light (Red when locked -> Green when unlocked)
  const beaconMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
  const beaconMesh = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.28, 0.14), beaconMat);
  beaconMesh.position.set(exitPos.x, 2.95, exitPos.z + CELL_SIZE * 0.42);
  levelGroup.add(beaconMesh);

  const exitLight = new THREE.PointLight(0xef4444, 2.6, 11, 1.8);
  exitLight.position.set(exitPos.x, 2.7, exitPos.z + CELL_SIZE * 0.18);
  levelGroup.add(exitLight);

  // Ceiling Fluorescent Fixtures & Flicker Lights
  const flickerLights = [];
  const fixtureMat = new THREE.MeshBasicMaterial({ color: 0xb7d4dc });
  const maxPointLights = quality === 'low' ? 3 : quality === 'medium' ? 5 : FLUORESCENT_LOCS.length;

  FLUORESCENT_LOCS.forEach((loc, idx) => {
    const p = gridToWorld(loc.gx, loc.gz);
    const tube = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.08, 0.24), fixtureMat.clone());
    tube.position.set(p.x, WALL_HEIGHT - 0.05, p.z);
    levelGroup.add(tube);

    if (idx < maxPointLights) {
      const pl = new THREE.PointLight(0x9ec5cf, loc.flicker ? 1.1 : 0.85, 11, 2.0);
      pl.position.set(p.x, WALL_HEIGHT - 0.35, p.z);
      levelGroup.add(pl);
      flickerLights.push({
        light: pl,
        tube,
        flicker: loc.flicker,
        baseIntensity: loc.flicker ? 1.15 : 0.85,
        phase: Math.random() * 100
      });
    }
  });

  // Atmospheric Medical Props (stretchers & tables in non-blocking spots)
  const propMat = new THREE.MeshStandardMaterial({ color: 0x3b4248, roughness: 0.65, metalness: 0.45 });
  const sheetMat = new THREE.MeshStandardMaterial({ color: 0x7b8280, roughness: 0.92, metalness: 0.05 });
  const stretcherSpots = [
    { gx: 2, gz: 1, rot: 0 },
    { gx: 8, gz: 2, rot: Math.PI / 2 },
    { gx: 12, gz: 2, rot: Math.PI / 2 },
    { gx: 2, gz: 18, rot: 0 }
  ];
  stretcherSpots.forEach((s) => {
    const wp = gridToWorld(s.gx, s.gz);
    const g = new THREE.Group();
    const frame = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.14, 0.78), propMat);
    frame.position.y = 0.76;
    const mattress = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.12, 0.72), sheetMat);
    mattress.position.y = 0.88;
    const legGeo = new THREE.BoxGeometry(0.08, 0.74, 0.08);
    [[-0.75, -0.32], [0.75, -0.32], [-0.75, 0.32], [0.75, 0.32]].forEach(([lx, lz]) => {
      const leg = new THREE.Mesh(legGeo, propMat);
      leg.position.set(lx, 0.37, lz);
      g.add(leg);
    });
    g.add(frame, mattress);
    g.position.set(wp.x, 0, wp.z);
    g.rotation.y = s.rot;
    levelGroup.add(g);
  });

  // Hiding Lockers
  const lockers = [];
  const lockerBodyMat = new THREE.MeshStandardMaterial({ color: 0x20272b, roughness: 0.6, metalness: 0.55 });
  const lockerFrontMat = new THREE.MeshStandardMaterial({
    map: textures.locker,
    roughness: 0.55,
    metalness: 0.6
  });
  const lockerMats = [
    lockerBodyMat, lockerBodyMat, lockerBodyMat, lockerBodyMat,
    lockerFrontMat, lockerBodyMat
  ];

  LOCKER_SPECS.forEach((spec, idx) => {
    const wp = gridToWorld(spec.gx, spec.gz);
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.95, 2.25, 0.8), lockerMats);
    let rotY = 0;
    let ox = 0;
    let oz = 0;
    let exitOx = 0;
    let exitOz = 0;
    const wallOff = CELL_SIZE * 0.34;
    if (spec.wallDir === 'N') { oz = -wallOff; rotY = 0; exitOz = 0.9; }
    if (spec.wallDir === 'S') { oz = wallOff; rotY = Math.PI; exitOz = -0.9; }
    if (spec.wallDir === 'W') { ox = -wallOff; rotY = Math.PI / 2; exitOx = 0.9; }
    if (spec.wallDir === 'E') { ox = wallOff; rotY = -Math.PI / 2; exitOx = -0.9; }

    mesh.position.set(wp.x + ox, 1.125, wp.z + oz);
    mesh.rotation.y = rotY;
    levelGroup.add(mesh);

    lockers.push({
      id: `locker_${idx}`,
      type: 'locker',
      mesh,
      position: mesh.position.clone(),
      hidePos: new THREE.Vector3(wp.x + ox, 1.55, wp.z + oz),
      exitPos: new THREE.Vector3(wp.x + ox + exitOx, 0, wp.z + oz + exitOz),
      peekYaw: rotY // looking straight out of locker
    });
  });

  // Pick 4 randomized Power Cell locations
  const shuffled = [...CELL_CANDIDATES].sort(() => Math.random() - 0.5).slice(0, 4);
  const interactables = [];

  // Power Cells (glowing cyan energy cores on metallic pedestals)
  const pedMat = new THREE.MeshStandardMaterial({ color: 0x2a3138, roughness: 0.6, metalness: 0.6 });
  const cellGeo = new THREE.CylinderGeometry(0.16, 0.16, 0.48, 14);
  const cellMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0ea5e9,
    emissiveIntensity: 1.5,
    roughness: 0.2,
    metalness: 0.4
  });

  shuffled.forEach((loc, i) => {
    const wp = gridToWorld(loc.gx, loc.gz);
    const ped = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.78, 0.62), pedMat);
    ped.position.set(wp.x, 0.39, wp.z);
    levelGroup.add(ped);

    const group = new THREE.Group();
    const core = new THREE.Mesh(cellGeo, cellMat);
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.24, 0.025, 8, 20),
      new THREE.MeshBasicMaterial({ color: 0x7dd3fc })
    );
    ring.rotation.x = Math.PI / 2;
    group.add(core, ring);
    group.position.set(wp.x, 1.12, wp.z);
    levelGroup.add(group);

    const glow = new THREE.PointLight(0x38bdf8, 1.8, 7.5, 2.0);
    glow.position.set(wp.x, 1.25, wp.z);
    levelGroup.add(glow);

    interactables.push({
      id: `cell_${i}`,
      type: 'cell',
      mesh: group,
      light: glow,
      position: group.position.clone(),
      gx: loc.gx,
      gz: loc.gz,
      collected: false
    });
  });

  // Batteries
  const batGeo = new THREE.CylinderGeometry(0.08, 0.08, 0.24, 10);
  const batMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: 0xd97706,
    emissiveIntensity: 0.7,
    roughness: 0.35
  });
  BATTERY_SPECS.forEach((loc, i) => {
    const wp = gridToWorld(loc.gx, loc.gz);
    const mesh = new THREE.Mesh(batGeo, batMat);
    mesh.position.set(wp.x, 0.25, wp.z);
    mesh.rotation.z = Math.PI / 6;
    levelGroup.add(mesh);
    interactables.push({
      id: `bat_${i}`,
      type: 'battery',
      mesh,
      position: mesh.position.clone(),
      gx: loc.gx,
      gz: loc.gz,
      collected: false
    });
  });

  // Lore Notes
  const noteGeo = new THREE.PlaneGeometry(0.42, 0.56);
  const noteMat = new THREE.MeshStandardMaterial({
    color: 0xe6dcc8,
    emissive: 0x3f3626,
    emissiveIntensity: 0.35,
    side: THREE.DoubleSide,
    roughness: 0.9
  });
  NOTE_SPECS.forEach((spec, i) => {
    const wp = gridToWorld(spec.gx, spec.gz);
    const mesh = new THREE.Mesh(noteGeo, noteMat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.rotation.z = (i * 0.7) - 0.5;
    mesh.position.set(wp.x, 0.04, wp.z);
    levelGroup.add(mesh);
    interactables.push({
      id: `note_${i}`,
      type: 'note',
      noteIndex: spec.noteIndex,
      mesh,
      position: mesh.position.clone(),
      gx: spec.gx,
      gz: spec.gz,
      collected: false
    });
  });

  // Atmospheric floating dust motes
  const dustCount = quality === 'low' ? 120 : 280;
  const dustPos = new Float32Array(dustCount * 3);
  for (let i = 0; i < dustCount; i++) {
    dustPos[i * 3] = Math.random() * totalW;
    dustPos[i * 3 + 1] = 0.2 + Math.random() * (WALL_HEIGHT - 0.4);
    dustPos[i * 3 + 2] = Math.random() * totalH;
  }
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
  const dustMat = new THREE.PointsMaterial({
    color: 0xaab8bf,
    size: 0.055,
    transparent: true,
    opacity: 0.35
  });
  const dustPoints = new THREE.Points(dustGeo, dustMat);
  levelGroup.add(dustPoints);

  return {
    levelGroup,
    interactables,
    lockers,
    flickerLights,
    dustPoints,
    exit: {
      position: new THREE.Vector3(exitPos.x, 1.35, exitPos.z + CELL_SIZE * 0.35),
      beaconMat,
      exitLight
    }
  };
}
