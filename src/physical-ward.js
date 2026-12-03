import * as THREE from 'three';
import { CELL_SIZE, WALL_HEIGHT, MAP_GRID, isWall, gridToWorld } from './map.js';

const _textureCache = new Map();
let _loader = null;

// Subtle architectural plaster tints per hospital wing while sharing the same 3 PBR maps.
const WALL_ZONE_STYLES = {
  corridor:  { color: 0xc9c6ae, roughness: 0.95, metalness: 0 },
  surgery:   { color: 0xb7cac0, roughness: 0.9,  metalness: 0.04 },
  morgue:    { color: 0xadbcc8, roughness: 0.88, metalness: 0.05 },
  boiler:    { color: 0xb8a395, roughness: 0.82, metalness: 0.16 },
  office:    { color: 0xc9bc9e, roughness: 0.92, metalness: 0.02 },
  isolation: { color: 0xcbc6a4, roughness: 0.96, metalness: 0 }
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
    color: 0xc6cbc6,
    map: maps[0],
    normalMap: maps[1],
    roughnessMap: maps[2],
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughness: 0.95,
    metalness: 0
  });

  const wallMaterials = {};
  for (const [zone, style] of Object.entries(WALL_ZONE_STYLES)) {
    wallMaterials[zone] = new THREE.MeshStandardMaterial({
      color: style.color,
      map: maps[3],
      normalMap: maps[4],
      roughnessMap: maps[5],
      normalScale: new THREE.Vector2(0.55, 0.55),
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

  // Shared meshes: wall-mounted handrails, baseboards, service pipes and door frames.
  const steel = new THREE.MeshStandardMaterial({ color: 0x343c3b, metalness: 0.62, roughness: 0.58 });
  const trim = new THREE.MeshStandardMaterial({ color: 0x59675d, roughness: 0.86 });
  const unitBox = new THREE.BoxGeometry(1, 1, 1);
  const pieces = [];
  for (let z = 1; z < MAP_GRID.length - 1; z++) {
    for (let x = 1; x < MAP_GRID[0].length - 1; x++) {
      if (isWall(x, z)) continue;
      const p = gridToWorld(x, z);
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        if (!isWall(x + dx, z + dz)) continue;
        pieces.push([p.x + dx * 1.56, p.z + dz * 1.56, dx !== 0]);
      }
    }
  }
  const populate = (material, y, width, depth) => {
    const mesh = new THREE.InstancedMesh(unitBox, material, pieces.length);
    const pose = new THREE.Object3D();
    pieces.forEach(([x, z, side], i) => {
      pose.position.set(x, y, z);
      pose.scale.set(side ? depth : CELL_SIZE, width, side ? CELL_SIZE : depth);
      pose.updateMatrix();
      mesh.setMatrixAt(i, pose.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
    mesh.receiveShadow = true;
    mesh.castShadow = true;
    level.levelGroup.add(mesh);
  };
  populate(trim, 0.12, 0.24, 0.09);
  populate(trim, 1.05, 0.12, 0.13);
  populate(steel, 3.12, 0.065, 0.08);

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
  // Physical barriers placed only at known one-cell passages, never on objectives.
  const locations = [[3, 6], [6, 6], [19, 6], [22, 6], [3, 19], [6, 19], [19, 19], [22, 19]];
  const doors = [];
  const material = new THREE.MeshStandardMaterial({ color: 0x44534e, roughness: 0.83, metalness: 0.13 });
  const metal = new THREE.MeshStandardMaterial({ color: 0x85837a, roughness: 0.43, metalness: 0.8 });
  const panelGeo = new THREE.BoxGeometry(2.96, 2.82, 0.12);
  const kickGeo = new THREE.BoxGeometry(2.8, 0.42, 0.14);
  const handleGeo = new THREE.BoxGeometry(0.23, 0.045, 0.27);
  for (const [gx, gz] of locations) {
    if (isWall(gx, gz)) continue;
    const p = gridToWorld(gx, gz);
    const pivot = new THREE.Group();
    pivot.position.set(p.x - 1.48, 0, p.z);
    const panel = new THREE.Mesh(panelGeo, material);
    panel.position.set(1.48, 1.41, 0);
    panel.castShadow = panel.receiveShadow = true;
    const kick = new THREE.Mesh(kickGeo, metal);
    kick.position.set(1.48, 0.28, 0);
    pivot.add(panel, kick);
    const handle = new THREE.Mesh(handleGeo, metal);
    handle.position.set(2.62, 1.12, 0);
    pivot.add(handle);
    level.levelGroup.add(pivot);
    doors.push({
      type: 'door',
      position: new THREE.Vector3(p.x, 1.3, p.z),
      pivot,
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