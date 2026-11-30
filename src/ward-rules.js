export const GATE_OPEN_TIME = 3.4;

export function gatePhase(parts, total, elapsed) {
  if (parts < total) return 'locked';
  if (elapsed === null) return 'ready';
  return elapsed >= GATE_OPEN_TIME ? 'open' : 'opening';
}

export function gateTravel(elapsed) {
  const t = Math.min(1, Math.max(0, (elapsed ?? 0) / GATE_OPEN_TIME));
  return t * t * (3 - 2 * t);
}

export function hearingRadius(base, { crouching, sprinting, clear, noisyFloor }) {
  const gait = crouching ? 0.16 : sprinting ? 1.18 : 0.53;
  return base * gait * (clear ? 1 : 0.44) * (noisyFloor ? 1.24 : 1);
}

export function sightStrength(dot, distance, range, focused) {
  if (distance <= 1.8) return 1.8;
  if (distance >= range || dot < (focused ? -0.25 : 0.24)) return 0;
  return 0.4 + (1 - distance / range) * 0.9 + Math.max(0, dot) * 0.36;
}

export function isNoisyRoom(room) {
  return room === 'boiler' || room === 'morgue';
}