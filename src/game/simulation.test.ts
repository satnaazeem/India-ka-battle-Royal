import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyShieldAndHpDamage,
  calculateMatchRewards,
  computeWeaponDamage,
  createInitialSafeZone,
  groundHeightAt,
  healWithMedkit,
  isOutsideSafeZone,
  normalizeAngleDeg,
  rechargeShield,
  reloadWeaponSlot,
  resolveCircleCollisions,
  stepSafeZone,
  stepVehiclePhysics,
} from './simulation';

test('island terrain rises above sea level at center and drops below in deep ocean', () => {
  const centerY = groundHeightAt(0, -12);
  const oceanY = groundHeightAt(120, 120);
  assert.ok(centerY > 1.0, `Expected center elevation > 1.0, got ${centerY}`);
  assert.ok(oceanY < 0, `Expected ocean elevation < 0, got ${oceanY}`);
});

test('safe zone shrinks over time and flags actors outside the ring', () => {
  let zone = createInitialSafeZone(10);
  const startRadius = zone.radius;
  assert.equal(isOutsideSafeZone(zone.centerX, zone.centerZ, zone), false);
  assert.equal(isOutsideSafeZone(zone.centerX + startRadius + 20, zone.centerZ, zone), true);

  zone = stepSafeZone(zone, 10.5, 10);
  assert.equal(zone.shrinking, true);
  zone = stepSafeZone(zone, 5, 10);
  assert.ok(zone.radius < startRadius, 'Safe zone radius should shrink');
});

test('shield absorbs majority of incoming damage before overflowing to HP', () => {
  const hit = applyShieldAndHpDamage(200, 100, 50);
  assert.equal(hit.shield, 64);
  assert.equal(hit.hp, 186);
  assert.equal(hit.eliminated, false);

  const lethal = applyShieldAndHpDamage(20, 0, 78);
  assert.equal(lethal.hp, 0);
  assert.equal(lethal.eliminated, true);
});

test('weapon damage respects falloff and headshots, reload pulls from reserve', () => {
  const closeAwm = computeWeaponDamage('awm', 15, true);
  const farShotgun = computeWeaponDamage('m1887', 34, false);
  const closeShotgun = computeWeaponDamage('m1887', 4, false);
  assert.ok(closeAwm > 120);
  assert.ok(closeShotgun > farShotgun);

  const reloaded = reloadWeaponSlot({ weaponId: 'ak47', mag: 10, reserve: 15 });
  assert.equal(reloaded.mag, 25);
  assert.equal(reloaded.reserve, 0);
});

test('medkits, shields, collisions, and vehicle physics behave deterministically', () => {
  assert.equal(healWithMedkit(150), 200);
  assert.equal(rechargeShield(80), 100);

  const pushed = resolveCircleCollisions(0.5, 0, 0.8, [{ x: 0, z: 0, r: 1.0 }]);
  assert.ok(Math.hypot(pushed.x, pushed.z) >= 1.79);

  const driven = stepVehiclePhysics({
    speed: 0,
    fuel: 100,
    throttle: 1,
    steer: 0.5,
    boost: true,
    yaw: 0,
    dt: 0.5,
  });
  assert.ok(driven.speedKmh > 25);
  assert.ok(driven.fuel < 100);
  assert.notEqual(driven.yaw, 0);
});

test('match rewards grant victory bonus and normalize compass headings', () => {
  const win = calculateMatchRewards({ rank: 1, totalPlayers: 20, kills: 5, damageDealt: 600, survivalSeconds: 180 });
  const loss = calculateMatchRewards({ rank: 12, totalPlayers: 20, kills: 1, damageDealt: 120, survivalSeconds: 60 });
  assert.equal(win.victory, true);
  assert.equal(loss.victory, false);
  assert.ok(win.coins > loss.coins);
  assert.ok(win.xp > loss.xp);
  assert.equal(Math.round(normalizeAngleDeg(0)), 0);
  assert.equal(Math.round(normalizeAngleDeg(-Math.PI / 2)), 90);
});
