import test from 'node:test';
import assert from 'node:assert/strict';
import { GATE_OPEN_TIME, gatePhase, gateTravel, hearingRadius, sightStrength, isNoisyRoom } from './src/ward-rules.js';
import {
  PLAYER_SPAWN,
  MONSTER_SPAWN,
  PART_SPECS,
  findGridPath,
  gridToWorld,
  hasLineOfSight,
  isWall,
  resolveWallCollision
} from './src/map.js';
import { doorBlocksSight, updateDoors } from './src/physical-ward.js';

test('exit is locked until all parts are installed, then needs manual activation and time', () => {
  assert.equal(gatePhase(3, 4, GATE_OPEN_TIME), 'locked');
  assert.equal(gatePhase(4, 4, null), 'ready');
  assert.equal(gatePhase(4, 4, 0), 'opening');
  assert.equal(gatePhase(4, 4, GATE_OPEN_TIME - 0.001), 'opening');
  assert.equal(gatePhase(4, 4, GATE_OPEN_TIME), 'open');
});

test('physical gate travel is bounded and increases smoothly', () => {
  assert.equal(gateTravel(-1), 0);
  assert.equal(gateTravel(null), 0);
  assert.equal(gateTravel(GATE_OPEN_TIME / 2), 0.5);
  assert.equal(gateTravel(GATE_OPEN_TIME * 2), 1);
  for (let i = 1; i <= 20; i++) {
    assert.ok(gateTravel(i * GATE_OPEN_TIME / 20) > gateTravel((i - 1) * GATE_OPEN_TIME / 20));
  }
});

test('movement noise respects gait, walls and room surfaces', () => {
  const options = { clear: true, crouching: false, sprinting: false, noisyFloor: false };
  const radius = (changes) => hearingRadius(10, { ...options, ...changes });
  assert.ok(radius({ sprinting: true }) > radius({}));
  assert.ok(radius({ crouching: true }) < radius({}));
  assert.ok(radius({ clear: false }) < radius({}));
  assert.ok(radius({ noisyFloor: true }) > radius({}));
  assert.equal(isNoisyRoom('morgue'), true);
  assert.equal(isNoisyRoom('boiler'), true);
  assert.equal(isNoisyRoom('lobby'), false);
});

test('visual detection depends on angle and distance except at contact range', () => {
  assert.equal(sightStrength(-1, 4, 10, false), 0);
  assert.equal(sightStrength(1, 10, 10, false), 0);
  assert.ok(sightStrength(1, 4, 10, false) > sightStrength(1, 8, 10, false));
  assert.equal(sightStrength(0, 4, 10, false), 0);
  assert.ok(sightStrength(0, 4, 10, true) > 0);
  assert.ok(sightStrength(-1, 1, 10, false) > 0);
});

test('zero-allocation BFS finds valid walkable paths to every escape part across repeated queries', () => {
  for (const part of PART_SPECS) {
    const path = findGridPath(PLAYER_SPAWN.gx, PLAYER_SPAWN.gz, part.gx, part.gz);
    assert.ok(path.length > 0, `expected path to ${part.id}`);
    const last = path[path.length - 1];
    assert.equal(last.gx, part.gx);
    assert.equal(last.gz, part.gz);
    for (const step of path) {
      assert.equal(isWall(step.gx, step.gz), false);
    }
  }
  assert.deepEqual(findGridPath(MONSTER_SPAWN.gx, MONSTER_SPAWN.gz, 0, 0), []);
  assert.deepEqual(findGridPath(0, 0, PLAYER_SPAWN.gx, PLAYER_SPAWN.gz), []);
});

test('line of sight and wall collision respect ward architecture', () => {
  const spawn = gridToWorld(PLAYER_SPAWN.gx, PLAYER_SPAWN.gz);
  const lobbyNorth = gridToWorld(12, 20);
  const surgery = gridToWorld(4, 2);
  assert.equal(hasLineOfSight(spawn.x, spawn.z, lobbyNorth.x, lobbyNorth.z), true);
  assert.equal(hasLineOfSight(spawn.x, spawn.z, surgery.x, surgery.z), false);

  const probe = { x: 0.2, z: 0.2 };
  resolveWallCollision(probe, 0.44);
  assert.ok(Number.isFinite(probe.x) && Number.isFinite(probe.z));
});

test('closed ward doors block sight, push back entities, and open with monster force callback', () => {
  const door = {
    position: { x: 10, y: 1.3, z: 20 },
    pivot: { position: { y: 0 } },
    openness: 0,
    target: 0
  };
  assert.equal(doorBlocksSight([door], 10, 18, 10, 22), true);

  let forced = 0;
  const player = { x: 10, z: 19.75 };
  const monster = { position: { x: 10, z: 21.5 } };
  updateDoors([door], 1 / 60, player, monster, () => { forced++; });
  assert.equal(door.target, 1);
  assert.equal(forced, 1);
  assert.ok(player.z <= 19.5001);

  for (let i = 0; i < 180; i++) {
    updateDoors([door], 1 / 60, { x: 0, z: 0 }, monster, () => { forced++; });
  }
  assert.equal(forced, 1);
  assert.equal(doorBlocksSight([door], 10, 18, 10, 22), false);
});