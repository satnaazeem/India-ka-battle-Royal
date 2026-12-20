import { ISLAND_RADIUS, MAX_HP, MAX_SHIELD, WEAPON_MAP } from './catalog';
import type { SafeZoneState, WeaponId, WeaponSlotState } from './types';

export interface CircleCollider {
  x: number;
  z: number;
  r: number;
  topY?: number;
}

/** Deterministic procedural island elevation (meters) matching the rendered heightmap. */
export function groundHeightAt(x: number, z: number): number {
  const dist = Math.hypot(x, z);
  const edge = Math.max(0, Math.min(1, (ISLAND_RADIUS - dist) / 28));
  const islandMask = edge * edge * (3 - 2 * edge); // smoothstep

  // Rolling tropical hills + ridge peaks
  const hills =
    Math.sin(x * 0.042 + 0.4) * Math.cos(z * 0.038 - 0.2) * 3.8 +
    Math.sin(x * 0.09 - z * 0.07) * 1.45 +
    Math.cos(x * 0.025 + z * 0.03 + 1.1) * 2.1;

  // Gentle flattened plateau near central watchtower (0, -12) and south docks (-16, 48)
  const centerDist = Math.hypot(x, z + 12);
  const centerFlat = Math.max(0, 1 - centerDist / 18);

  const westPeak = Math.exp(-((x + 44) ** 2 + (z + 22) ** 2) / 900) * 5.2;
  const northPeak = Math.exp(-((x - 14) ** 2 + (z + 56) ** 2) / 850) * 4.4;
  const eastHill = Math.exp(-((x - 44) ** 2 + (z + 14) ** 2) / 800) * 3.1;

  const base = 2.0 + hills * (1 - centerFlat * 0.65) + westPeak + northPeak + eastHill;
  const beachHeight = base * islandMask - (1 - islandMask) * 3.6;

  // Keep shoreline crisp around sea level
  return beachHeight;
}

/** Returns 0..1 indicating proximity to the sandy dirt road network. */
export function roadFactorAt(x: number, z: number): number {
  const r = Math.hypot(x, z);
  if (r > ISLAND_RADIUS - 14) return 0;
  // Circular ring road around radius 38
  const ringDist = Math.abs(r - 38);
  // North-South and East-West cross roads
  const nsDist = Math.abs(x - Math.sin(z * 0.05) * 4);
  const ewDist = Math.abs(z + 12 - Math.cos(x * 0.04) * 3.5);
  const minD = Math.min(ringDist, nsDist, ewDist);
  if (minD >= 3.8) return 0;
  return 1 - minD / 3.8;
}

export function isPointInWater(x: number, z: number): boolean {
  return groundHeightAt(x, z) < -0.15;
}

export function resolveCircleCollisions(
  x: number,
  z: number,
  actorRadius: number,
  colliders: CircleCollider[]
): { x: number; z: number } {
  let outX = x;
  let outZ = z;
  for (let i = 0; i < colliders.length; i++) {
    const c = colliders[i];
    const dx = outX - c.x;
    const dz = outZ - c.z;
    const minDist = actorRadius + c.r;
    const distSq = dx * dx + dz * dz;
    if (distSq < minDist * minDist && distSq > 1e-6) {
      const dist = Math.sqrt(distSq);
      const push = minDist - dist;
      outX += (dx / dist) * push;
      outZ += (dz / dist) * push;
    }
  }
  // Keep within ocean swimming boundary
  const maxR = ISLAND_RADIUS - 4;
  const distFromCenter = Math.hypot(outX, outZ);
  if (distFromCenter > maxR) {
    const scale = maxR / distFromCenter;
    outX *= scale;
    outZ *= scale;
  }
  return { x: outX, z: outZ };
}

export function createInitialSafeZone(duration: number): SafeZoneState {
  const angle = Math.random() * Math.PI * 2;
  const offset = 12 + Math.random() * 14;
  return {
    phase: 1,
    centerX: 0,
    centerZ: -4,
    radius: ISLAND_RADIUS * 0.96,
    targetCenterX: Math.cos(angle) * offset,
    targetCenterZ: Math.sin(angle) * offset - 4,
    targetRadius: ISLAND_RADIUS * 0.56,
    timer: duration,
    shrinking: false,
    damagePerSec: 3.5,
  };
}

export function stepSafeZone(zone: SafeZoneState, dt: number, baseDuration: number): SafeZoneState {
  const next = { ...zone };
  next.timer = Math.max(0, next.timer - dt);

  if (!next.shrinking) {
    if (next.timer <= 0) {
      next.shrinking = true;
      next.timer = Math.max(10, baseDuration * 0.72);
    }
    return next;
  }

  // Smoothly interpolate toward target circle
  const rate = dt / Math.max(next.timer + dt, 0.5);
  next.centerX += (next.targetCenterX - next.centerX) * Math.min(1, rate);
  next.centerZ += (next.targetCenterZ - next.centerZ) * Math.min(1, rate);
  next.radius += (next.targetRadius - next.radius) * Math.min(1, rate);

  if (next.timer <= 0) {
    next.phase += 1;
    next.shrinking = false;
    next.centerX = next.targetCenterX;
    next.centerZ = next.targetCenterZ;
    next.radius = next.targetRadius;
    const shrinkFactor = next.phase >= 4 ? 0.35 : 0.56;
    next.targetRadius = Math.max(6, next.radius * shrinkFactor);
    const shift = Math.min(next.radius * 0.25, 10);
    next.targetCenterX = next.centerX + (Math.random() - 0.5) * shift;
    next.targetCenterZ = next.centerZ + (Math.random() - 0.5) * shift;
    next.timer = Math.max(10, baseDuration - next.phase * 3);
    next.damagePerSec = 3 + next.phase * 2.5;
  }
  return next;
}

export function isOutsideSafeZone(x: number, z: number, zone: SafeZoneState): boolean {
  return Math.hypot(x - zone.centerX, z - zone.centerZ) > zone.radius;
}

export function applyShieldAndHpDamage(
  hp: number,
  shield: number,
  incomingDamage: number
): { hp: number; shield: number; dealtToShield: number; dealtToHp: number; eliminated: boolean } {
  const dmg = Math.max(0, incomingDamage);
  const absorbed = Math.min(shield, dmg * 0.72);
  const nextShield = Math.max(0, shield - absorbed);
  const overflow = dmg - absorbed;
  const nextHp = Math.max(0, hp - overflow);
  return {
    hp: nextHp,
    shield: nextShield,
    dealtToShield: absorbed,
    dealtToHp: overflow,
    eliminated: nextHp <= 0,
  };
}

export function computeWeaponDamage(
  weaponId: WeaponId,
  distance: number,
  headshot: boolean
): number {
  const def = WEAPON_MAP[weaponId];
  const ratio = Math.min(1, distance / def.range);
  const falloff = def.category === 'Shotgun' ? 1 - ratio * 0.65 : 1 - ratio * 0.32;
  const base = def.damage * Math.max(0.32, falloff);
  return Math.round(headshot ? base * 1.45 : base);
}

export function reloadWeaponSlot(slot: WeaponSlotState): WeaponSlotState {
  const def = WEAPON_MAP[slot.weaponId];
  const needed = def.magSize - slot.mag;
  if (needed <= 0 || slot.reserve <= 0) return { ...slot };
  const loaded = Math.min(needed, slot.reserve);
  return {
    ...slot,
    mag: slot.mag + loaded,
    reserve: slot.reserve - loaded,
  };
}

export function healWithMedkit(hp: number, maxHp = MAX_HP, amount = 75): number {
  return Math.min(maxHp, hp + amount);
}

export function rechargeShield(shield: number, maxShield = MAX_SHIELD, amount = 50): number {
  return Math.min(maxShield, shield + amount);
}

export function stepVehiclePhysics(params: {
  speed: number;
  fuel: number;
  throttle: number; // -1..1
  steer: number; // -1..1
  boost: boolean;
  yaw: number;
  dt: number;
}): { speed: number; yaw: number; fuel: number; speedKmh: number } {
  const { dt, throttle, steer, boost } = params;
  let { speed, fuel, yaw } = params;

  const hasFuel = fuel > 0.2;
  const maxSpeed = hasFuel ? (boost ? 31 : 21) : 6;
  const accel = hasFuel ? (boost ? 24 : 15) : 3;

  if (throttle > 0) {
    speed += accel * throttle * dt;
    if (hasFuel) fuel = Math.max(0, fuel - (boost ? 4.8 : 1.4) * dt);
  } else if (throttle < 0) {
    speed += accel * 1.15 * throttle * dt;
    if (hasFuel) fuel = Math.max(0, fuel - 0.8 * dt);
  } else {
    const drag = Math.exp(-3.2 * dt);
    speed *= drag;
    if (Math.abs(speed) < 0.15) speed = 0;
  }

  speed = Math.max(-9, Math.min(maxSpeed, speed));

  if (Math.abs(speed) > 0.35) {
    const dir = speed >= 0 ? 1 : -1;
    const turnRate = 1.95 * Math.min(1, Math.abs(speed) / 7);
    yaw += -steer * turnRate * dir * dt;
  }

  return {
    speed,
    yaw,
    fuel,
    speedKmh: Math.round(Math.abs(speed) * 3.6),
  };
}

export function calculateMatchRewards(params: {
  rank: number;
  totalPlayers: number;
  kills: number;
  damageDealt: number;
  survivalSeconds: number;
}): { victory: boolean; coins: number; xp: number } {
  const victory = params.rank === 1;
  const placementBonus = Math.max(0, (params.totalPlayers - params.rank) * 6);
  const coins = Math.round(
    (victory ? 260 : 65) + params.kills * 45 + placementBonus + params.damageDealt * 0.12
  );
  const xp = Math.round(
    (victory ? 320 : 90) + params.kills * 65 + Math.min(200, params.survivalSeconds * 1.2)
  );
  return { victory, coins, xp };
}

export function normalizeAngleDeg(rad: number): number {
  let deg = ((-rad * 180) / Math.PI) % 360;
  if (deg < 0) deg += 360;
  return deg === 0 ? 0 : deg;
}
