import test from 'node:test';
import assert from 'node:assert/strict';
import { GATE_OPEN_TIME, gatePhase, gateTravel, hearingRadius, sightStrength, isNoisyRoom } from './src/ward-rules.js';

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