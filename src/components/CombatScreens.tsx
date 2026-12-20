import React, { useRef, useState } from 'react';
import {
  Backpack,
  Car,
  Crosshair,
  Flame,
  Heart,
  Map as MapIcon,
  Pause,
  Play,
  RotateCw,
  Shield,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { ISLAND_RADIUS, LANDMARKS, WEAPON_MAP } from '../game/catalog';
import type { HudSettings, HudSnapshot, LootItem, WeaponId } from '../game/types';
import { MinimapCircle, ScopeReticleOverlay, WeaponSilhouette } from './HudIcons';

function formatTimer(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${r.toString().padStart(2, '0')}`;
}

export function PlaneDropOverlay({
  hud,
  onEject,
}: {
  hud: HudSnapshot;
  onEject: () => void;
}) {
  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-5">
      {/* Top flight status */}
      <div className="flex items-start justify-between gap-4">
        <div className="espresso-panel rounded-xl px-4 py-2.5 flex items-center gap-4">
          <div>
            <div className="text-[11px] uppercase tracking-widest text-[#CFA055] font-semibold">Altitude</div>
            <div className="font-display text-3xl font-bold leading-none text-[#FDF3D5] tabular-nums">
              540<span className="text-base ml-1 text-[#CFA055]">m</span>
            </div>
          </div>
          <div className="h-8 w-px bg-[#CFA055]/30" />
          <div>
            <div className="text-[11px] uppercase tracking-widest text-[#CFA055] font-semibold">Alive</div>
            <div className="font-display text-3xl font-bold leading-none text-[#FDF3D5] tabular-nums">{hud.alive}</div>
          </div>
        </div>

        {/* Flight progress bar */}
        <div className="espresso-panel rounded-xl px-4 py-2.5 w-64">
          <div className="flex justify-between text-[11px] uppercase tracking-wider text-[#CFA055] font-semibold mb-1.5">
            <span>Emerald Atoll Flight Path</span>
            <span className="font-mono-num">{Math.round(hud.planeProgress * 100)}%</span>
          </div>
          <div className="h-2 rounded-full bg-[#21120B] overflow-hidden border border-[#CFA055]/35">
            <div
              className="h-full bg-[#CFA055] transition-all duration-100"
              style={{ width: `${Math.min(100, Math.round(hud.planeProgress * 100))}%` }}
            />
          </div>
        </div>
      </div>

      {/* Center subtle drop marker */}
      <div className="text-center">
        <p className="inline-block espresso-panel-soft rounded-lg px-4 py-1.5 text-sm font-medium text-[#FDF3D5]">
          Watchtower & Gold Docks ahead · Press <span className="text-[#CFA055] font-bold">Space</span> or click Eject
        </p>
      </div>

      {/* Bottom EJECT CTA */}
      <div className="flex items-end justify-center pb-3">
        <button
          type="button"
          onClick={onEject}
          data-start="true"
          className="pointer-events-auto gold-btn rounded-xl px-12 py-4 font-display text-3xl font-extrabold tracking-widest uppercase cursor-pointer"
        >
          Eject Now
        </button>
      </div>
    </div>
  );
}

export function CombatHud({
  hud,
  settings,
  onFireDown,
  onFireUp,
  onToggleScope,
  onReload,
  onJump,
  onCrouch,
  onProne,
  onWall,
  onGrenade,
  onMedkit,
  onInteract,
  onSwitchSlot,
  onOpenBackpack,
  onOpenMap,
  onTogglePause,
  onToggleMute,
  onMobileMove,
  onLookDelta,
}: {
  hud: HudSnapshot;
  settings: HudSettings;
  onFireDown: () => void;
  onFireUp: () => void;
  onToggleScope: () => void;
  onReload: () => void;
  onJump: () => void;
  onCrouch: () => void;
  onProne: () => void;
  onWall: () => void;
  onGrenade: () => void;
  onMedkit: () => void;
  onInteract: () => void;
  onSwitchSlot: (slot: 0 | 1) => void;
  onOpenBackpack: () => void;
  onOpenMap: () => void;
  onTogglePause: () => void;
  onToggleMute: () => void;
  onMobileMove: (x: number, y: number) => void;
  onLookDelta: (dx: number, dy: number) => void;
}) {
  const activeWeapon = hud.weapons[hud.activeSlot];
  const activeDef = WEAPON_MAP[activeWeapon.weaponId];
  const joyRef = useRef<HTMLDivElement | null>(null);
  const [joyKnob, setJoyKnob] = useState({ x: 0, y: 0 });
  const joyActive = useRef(false);
  const joyPointerId = useRef<number | null>(null);
  const lookPointerId = useRef<number | null>(null);
  const lookLastPos = useRef({ x: 0, y: 0 });

  const updateJoy = (cx: number, cy: number) => {
    const el = joyRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const maxR = rect.width * 0.38;
    let dx = cx - (rect.left + rect.width / 2);
    let dy = cy - (rect.top + rect.height / 2);
    const d = Math.hypot(dx, dy);
    if (d > maxR) {
      dx = (dx / d) * maxR;
      dy = (dy / d) * maxR;
    }
    setJoyKnob({ x: dx, y: dy });
    onMobileMove(dx / maxR, dy / maxR);
  };

  const resetJoy = (el?: HTMLElement | null) => {
    const pid = joyPointerId.current;
    if (el && pid !== null) {
      try {
        if (el.hasPointerCapture?.(pid)) el.releasePointerCapture(pid);
      } catch {
        // Ignore browsers that already released capture
      }
    }
    joyActive.current = false;
    joyPointerId.current = null;
    setJoyKnob({ x: 0, y: 0 });
    onMobileMove(0, 0);
  };

  const handleJoyStart = (e: React.PointerEvent<HTMLDivElement>) => {
    joyActive.current = true;
    joyPointerId.current = e.pointerId;
    try {
      e.currentTarget.setPointerCapture?.(e.pointerId);
    } catch {
      // Synthetic or inactive pointer ID; window move/up fallback still tracks drag
    }
    updateJoy(e.clientX, e.clientY);

    const onWinMove = (ev: PointerEvent) => {
      if (!joyActive.current) return;
      if (joyPointerId.current !== null && ev.pointerId !== joyPointerId.current) return;
      updateJoy(ev.clientX, ev.clientY);
    };
    const onWinEnd = (ev: PointerEvent) => {
      if (joyPointerId.current !== null && ev.pointerId !== joyPointerId.current) return;
      window.removeEventListener('pointermove', onWinMove);
      window.removeEventListener('pointerup', onWinEnd);
      window.removeEventListener('pointercancel', onWinEnd);
      resetJoy(joyRef.current);
    };
    window.addEventListener('pointermove', onWinMove);
    window.addEventListener('pointerup', onWinEnd);
    window.addEventListener('pointercancel', onWinEnd);
  };
  const handleJoyMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!joyActive.current) return;
    if (joyPointerId.current !== null && e.pointerId !== joyPointerId.current) return;
    updateJoy(e.clientX, e.clientY);
  };
  const handleJoyEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (joyPointerId.current !== null && e.pointerId !== joyPointerId.current) return;
    resetJoy(e.currentTarget);
  };

  const handleLookStart = (e: React.PointerEvent<HTMLDivElement>) => {
    lookPointerId.current = e.pointerId;
    lookLastPos.current = { x: e.clientX, y: e.clientY };
    const onWinMove = (ev: PointerEvent) => {
      if (lookPointerId.current === null || ev.pointerId !== lookPointerId.current) return;
      const dx = ev.clientX - lookLastPos.current.x;
      const dy = ev.clientY - lookLastPos.current.y;
      lookLastPos.current = { x: ev.clientX, y: ev.clientY };
      onLookDelta(dx, dy);
    };
    const onWinEnd = (ev: PointerEvent) => {
      if (lookPointerId.current !== null && ev.pointerId !== lookPointerId.current) return;
      window.removeEventListener('pointermove', onWinMove);
      window.removeEventListener('pointerup', onWinEnd);
      window.removeEventListener('pointercancel', onWinEnd);
      lookPointerId.current = null;
    };
    window.addEventListener('pointermove', onWinMove);
    window.addEventListener('pointerup', onWinEnd);
    window.addEventListener('pointercancel', onWinEnd);
  };

  const directions = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  const dirIndex = Math.round(hud.yawDeg / 45) % 8;

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-3 sm:p-4">
      {/* Right-half transparent multi-touch look pad (never blocks buttons or left joystick) */}
      <div
        onPointerDown={handleLookStart}
        aria-label="Camera look area"
        className="pointer-events-auto fixed top-0 right-0 bottom-0 left-[38%] z-0 touch-none"
      />
      {/* Peripheral storm / hurt vignette */}
      {hud.hurtFlash > 0.02 && (
        <div
          className="fixed inset-0 pointer-events-none"
          style={{
            boxShadow: `inset 0 0 110px rgba(215, 60, 40, ${Math.min(0.68, hud.hurtFlash)})`,
          }}
        />
      )}

      {/* 2x Scope ADS reticle overlay (Screen 07) */}
      {hud.scoped && (
        <ScopeReticleOverlay weaponName={activeDef.name} zoomLabel={activeDef.category === 'Sniper' ? '4x' : '2x'} />
      )}

      {/* Top row: Minimap left, Compass center, Alive/Kills/Utility right */}
      <div className="relative z-30 flex items-start justify-between gap-3">
        <div className="pointer-events-auto flex flex-col items-start gap-2">
          <MinimapCircle
            playerX={hud.playerX}
            playerZ={hud.playerZ}
            yawDeg={hud.yawDeg}
            safeZone={hud.safeZone}
            dots={hud.minimapDots}
            onClick={onOpenMap}
          />
          <div className="espresso-panel-soft rounded-lg px-2.5 py-1 text-[11px] font-mono-num text-[#FDF3D5] flex items-center gap-2">
            <span className={hud.inStorm ? 'text-[#FF8E47] font-bold' : 'text-[#CFA055] font-semibold'}>
              {hud.safeZone.shrinking ? 'SHRINKING' : `ZONE ${hud.safeZone.phase}`}
            </span>
            <span className="text-[#FDF3D5]/70">{formatTimer(hud.safeZone.timer)}</span>
          </div>
        </div>

        {/* Top compass bar */}
        <div className="hidden sm:flex flex-col items-center gap-1.5">
          <div className="espresso-panel rounded-full px-6 py-1.5 flex items-center gap-4 text-xs font-mono-num text-[#FDF3D5]/80">
            <span>{directions[(dirIndex + 7) % 8]}</span>
            <span className="text-[#CFA055] font-bold text-sm">{Math.round(hud.yawDeg)}° {directions[dirIndex]}</span>
            <span>{directions[(dirIndex + 1) % 8]}</span>
          </div>
          {hud.inParachute && (
            <div className="espresso-panel-soft rounded-md px-3 py-0.5 text-xs font-mono-num text-[#F5CE7A]">
              ALT {hud.altitude}m
            </div>
          )}
          {hud.announcement && (
            <div className="espresso-panel rounded-lg px-4 py-1 text-xs font-semibold text-[#F5CE7A] animate-pop">
              {hud.announcement}
            </div>
          )}
        </div>

        {/* Top right Alive / Kills / Ping & quick utility buttons */}
        <div className="flex flex-col items-end gap-2">
          <div className="flex items-center gap-2">
            <div className="espresso-panel rounded-lg px-3 py-1.5 flex items-center gap-3 text-xs">
              <div>
                <div className="text-[9px] uppercase tracking-widest text-[#CFA055]">Alive</div>
                <div className="font-display text-xl font-bold leading-none tabular-nums" data-testid="hud-alive">
                  {hud.alive}
                </div>
              </div>
              <div className="h-6 w-px bg-[#CFA055]/30" />
              <div>
                <div className="text-[9px] uppercase tracking-widest text-[#CFA055]">Kills</div>
                <div className="font-display text-xl font-bold leading-none text-[#F5CE7A] tabular-nums" data-testid="hud-kills">
                  {hud.kills}
                </div>
              </div>
              {settings.showFpsPing && (
                <>
                  <div className="h-6 w-px bg-[#CFA055]/30" />
                  <div className="font-mono-num text-[11px] text-[#769D3B] font-semibold">{hud.pingMs}ms</div>
                </>
              )}
            </div>
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onToggleMute();
              }}
              aria-label={settings.muted ? 'Unmute audio' : 'Mute audio'}
              className="pointer-events-auto espresso-panel rounded-lg p-2.5 text-[#FDF3D5] hover:text-[#CFA055] cursor-pointer"
            >
              {settings.muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onTogglePause();
              }}
              aria-label="Pause game"
              className="pointer-events-auto espresso-panel rounded-lg p-2.5 text-[#FDF3D5] hover:text-[#CFA055] cursor-pointer"
            >
              <Pause className="w-4 h-4" />
            </button>
          </div>

          {/* Kill feed */}
          {hud.killFeed.length > 0 && (
            <div className="flex flex-col items-end gap-1 max-w-[240px]">
              {hud.killFeed.slice(0, 3).map((kf) => (
                <div
                  key={kf.id}
                  className={`rounded px-2.5 py-0.5 text-[11px] font-medium ${
                    kf.isPlayer ? 'bg-[#CFA055]/85 text-[#24130B] font-bold' : 'bg-[#331D14]/80 text-[#FDF3D5]'
                  }`}
                >
                  {kf.killer} · {kf.weapon} → {kf.victim}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Center Crosshair, Hitmarker & Damage Popup */}
      {!hud.scoped && (
        <div className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 pointer-events-none z-10">
          <div className="relative w-7 h-7 flex items-center justify-center">
            <span className="w-1 h-1 rounded-full bg-[#F5CE7A] shadow" />
            <span className="absolute top-0 left-1/2 -translate-x-1/2 w-0.5 h-2 bg-[#FDF3D5]/85" />
            <span className="absolute bottom-0 left-1/2 -translate-x-1/2 w-0.5 h-2 bg-[#FDF3D5]/85" />
            <span className="absolute left-0 top-1/2 -translate-y-1/2 w-2 h-0.5 bg-[#FDF3D5]/85" />
            <span className="absolute right-0 top-1/2 -translate-y-1/2 w-2 h-0.5 bg-[#FDF3D5]/85" />
            {hud.hitMarkerTimer > 0 && (
              <svg viewBox="0 0 28 28" className="absolute inset-0 w-7 h-7">
                <path
                  d="M5 5 L10 10 M23 5 L18 10 M5 23 L10 18 M23 23 L18 18"
                  stroke={hud.hitMarkerCrit ? '#FFD166' : '#FDF3D5'}
                  strokeWidth={hud.hitMarkerCrit ? '2.6' : '2'}
                />
              </svg>
            )}
          </div>
          {settings.showDamageNumbers && hud.damagePopup && (
            <div
              key={hud.damagePopup.id}
              className={`absolute -top-9 left-1/2 -translate-x-1/2 font-display text-2xl font-extrabold outline-stroke ${
                hud.damagePopup.crit ? 'text-[#FFD166]' : 'text-[#FDF3D5]'
              }`}
            >
              -{hud.damagePopup.value}
            </div>
          )}
          {hud.reloading && (
            <div className="absolute top-9 left-1/2 -translate-x-1/2 w-24 espresso-panel-soft rounded-full overflow-hidden h-2">
              <div className="h-full bg-[#CFA055]" style={{ width: `${Math.round(hud.reloadProgress * 100)}%` }} />
            </div>
          )}
        </div>
      )}

      {/* Nearby Vehicle / Loot interaction prompt */}
      {(hud.nearbyVehicle || hud.nearbyLoot.length > 0) && (
        <div className="pointer-events-auto self-center mb-1">
          <button
            type="button"
            onClick={onInteract}
            className="gold-btn rounded-lg px-5 py-2 text-sm font-bold flex items-center gap-2 cursor-pointer"
          >
            {hud.nearbyVehicle ? (
              <>
                <Car className="w-4 h-4" /> Enter Jeep [F]
              </>
            ) : (
              <>Loot {hud.nearbyLoot[0].label} [F]</>
            )}
          </button>
        </div>
      )}

      {/* Bottom HUD Row: Joystick (left), Shield/HP & Weapons (center), Action Buttons (right) */}
      <div className="relative z-30 flex items-end justify-between gap-3">
        {/* Left: Virtual Joystick + Backpack */}
        <div className="flex items-end gap-2.5">
          <div
            ref={joyRef}
            onPointerDown={handleJoyStart}
            onPointerMove={handleJoyMove}
            onPointerUp={handleJoyEnd}
            onPointerCancel={handleJoyEnd}
            aria-label="Movement joystick"
            className={`pointer-events-auto relative w-24 h-24 rounded-full border-2 border-[#CFA055]/55 bg-[#331D14]/55 flex items-center justify-center touch-none cursor-grab ${
              settings.mobileControls ? 'opacity-100' : 'opacity-70 hover:opacity-100'
            }`}
          >
            <div
              className="w-10 h-10 rounded-full bg-[#CFA055] border-2 border-[#FDF3D5] shadow-md"
              style={{ transform: `translate(${joyKnob.x}px, ${joyKnob.y}px)` }}
            />
          </div>
          <button
            type="button"
            onClick={onOpenBackpack}
            aria-label="Open backpack"
            className="pointer-events-auto espresso-panel rounded-xl px-3 py-2.5 flex flex-col items-center gap-1 text-[#FDF3D5] hover:border-[#CFA055] cursor-pointer"
          >
            <Backpack className="w-5 h-5 text-[#CFA055]" />
            <span className="text-[10px] font-bold">BAG [Tab]</span>
          </button>
        </div>

        {/* Center: Shield 100/100 + HP 200/200 + Dual Weapons + Medkit/Grenade */}
        <div className="flex flex-col items-center gap-2 max-w-[520px] flex-1">
          {/* Dual Weapons & Utilities */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onMedkit}
              aria-label="Use medkit"
              className="pointer-events-auto espresso-panel rounded-lg px-2.5 py-1.5 flex items-center gap-1.5 text-xs font-bold hover:border-[#769D3B] cursor-pointer"
            >
              <Heart className="w-4 h-4 text-[#769D3B]" />
              <span className="font-mono-num">{hud.medkits}</span>
            </button>
            {([0, 1] as const).map((slotIdx) => {
              const slot = hud.weapons[slotIdx];
              const def = WEAPON_MAP[slot.weaponId];
              const active = hud.activeSlot === slotIdx;
              return (
                <button
                  key={slotIdx}
                  type="button"
                  onClick={() => onSwitchSlot(slotIdx)}
                  className={`pointer-events-auto rounded-xl px-3.5 py-1.5 flex items-center gap-2.5 transition-all cursor-pointer ${
                    active
                      ? 'bg-[#331D14]/92 border-2 border-[#CFA055] shadow-[0_0_16px_rgba(207,160,85,0.3)]'
                      : 'espresso-panel-soft border border-[#CFA055]/30 opacity-80 hover:opacity-100'
                  }`}
                >
                  <WeaponSilhouette weaponId={slot.weaponId} className="w-12 h-5 text-[#FDF3D5]" />
                  <div className="text-left leading-tight">
                    <div className="text-[10px] font-bold text-[#CFA055]">
                      [{slotIdx + 1}] {def.name}
                    </div>
                    <div className="font-mono-num text-xs font-bold text-[#FDF3D5]">
                      {slot.mag}/{slot.reserve}
                    </div>
                  </div>
                </button>
              );
            })}
            <button
              type="button"
              onClick={onGrenade}
              aria-label="Throw grenade"
              className="pointer-events-auto espresso-panel rounded-lg px-2.5 py-1.5 flex items-center gap-1.5 text-xs font-bold hover:border-[#CFA055] cursor-pointer"
            >
              <Flame className="w-4 h-4 text-[#F5CE7A]" />
              <span className="font-mono-num">{hud.grenades}</span>
            </button>
          </div>

          {/* Shield & HP bars */}
          <div className="w-full max-w-[380px] espresso-panel rounded-xl px-3.5 py-2 space-y-1.5">
            <div className="flex items-center gap-2">
              <Shield className="w-3.5 h-3.5 text-[#CFA055] shrink-0" />
              <div className="flex-1 h-2.5 rounded-full bg-[#1C0F09] overflow-hidden border border-[#CFA055]/40">
                <div
                  className="h-full bg-[#CFA055] transition-all duration-100"
                  style={{ width: `${(hud.shield / hud.maxShield) * 100}%` }}
                />
              </div>
              <span className="font-mono-num text-[11px] font-bold text-[#F5CE7A] w-14 text-right" data-testid="hud-shield">
                {hud.shield}/{hud.maxShield}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <Heart className="w-3.5 h-3.5 text-[#769D3B] shrink-0" />
              <div className="flex-1 h-3 rounded-full bg-[#1C0F09] overflow-hidden border border-[#769D3B]/50">
                <div
                  className="h-full bg-[#769D3B] transition-all duration-100"
                  style={{ width: `${(hud.hp / hud.maxHp) * 100}%` }}
                />
              </div>
              <span className="font-mono-num text-[11px] font-bold text-[#FDF3D5] w-14 text-right" data-testid="hud-hp">
                {hud.hp}/{hud.maxHp}
              </span>
            </div>
          </div>
        </div>

        {/* Right: Fire / Scope / Reload / Jump / Crouch / Prone / Tactical Wall */}
        <div className="flex flex-col items-end gap-2">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onWall}
              aria-label="Deploy tactical wall"
              className="pointer-events-auto espresso-panel rounded-lg px-2.5 py-2 text-[11px] font-bold text-[#F5CE7A] hover:border-[#CFA055] cursor-pointer"
            >
              WALL [Q] · {hud.walls}
            </button>
            <button
              type="button"
              onClick={onToggleScope}
              aria-label="Toggle 2x scope"
              className={`pointer-events-auto rounded-lg px-2.5 py-2 text-[11px] font-bold flex items-center gap-1 cursor-pointer ${
                hud.scoped ? 'gold-btn' : 'espresso-panel text-[#FDF3D5] hover:border-[#CFA055]'
              }`}
            >
              <Crosshair className="w-3.5 h-3.5" /> SCOPE
            </button>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onCrouch}
              className={`pointer-events-auto rounded-lg px-2.5 py-2 text-[11px] font-bold cursor-pointer ${
                hud.stance === 'crouch' ? 'olive-btn' : 'espresso-panel text-[#FDF3D5]'
              }`}
            >
              C
            </button>
            <button
              type="button"
              onClick={onProne}
              className={`pointer-events-auto rounded-lg px-2.5 py-2 text-[11px] font-bold cursor-pointer ${
                hud.stance === 'prone' ? 'olive-btn' : 'espresso-panel text-[#FDF3D5]'
              }`}
            >
              Z
            </button>
            <button
              type="button"
              onClick={onJump}
              className="pointer-events-auto espresso-panel rounded-lg px-2.5 py-2 text-[11px] font-bold text-[#FDF3D5] cursor-pointer"
            >
              JMP
            </button>
            <button
              type="button"
              onClick={onReload}
              aria-label="Reload weapon"
              className="pointer-events-auto espresso-panel rounded-lg p-2.5 text-[#FDF3D5] hover:text-[#CFA055] cursor-pointer"
            >
              <RotateCw className="w-4 h-4" />
            </button>
            <button
              type="button"
              onPointerDown={onFireDown}
              onPointerUp={onFireUp}
              onPointerLeave={onFireUp}
              onPointerCancel={onFireUp}
              aria-label="Fire weapon"
              className="pointer-events-auto gold-btn rounded-full w-16 h-16 font-display text-lg font-extrabold tracking-wider flex items-center justify-center cursor-pointer active:scale-95"
            >
              FIRE
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export function VehicleHud({
  hud,
  onExit,
  onBoost,
  onSteer,
  onOpenMap,
}: {
  hud: HudSnapshot;
  onExit: () => void;
  onBoost: (active: boolean) => void;
  onSteer: (throttle: number, steer: number) => void;
  onOpenMap: () => void;
}) {
  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-4">
      <div className="flex items-start justify-between">
        <div className="pointer-events-auto">
          <MinimapCircle
            playerX={hud.playerX}
            playerZ={hud.playerZ}
            yawDeg={hud.yawDeg}
            safeZone={hud.safeZone}
            dots={hud.minimapDots}
            onClick={onOpenMap}
          />
        </div>
        <div className="espresso-panel rounded-xl px-4 py-2 flex items-center gap-4">
          <div className="flex items-center gap-2 text-[#CFA055] font-display text-2xl font-bold">
            <Car className="w-5 h-5" /> Olive Jeep
          </div>
          <div className="h-6 w-px bg-[#CFA055]/30" />
          <div className="font-mono-num text-sm">Alive <span className="font-bold text-[#F5CE7A]">{hud.alive}</span></div>
        </div>
      </div>

      {/* Bottom driving console */}
      <div className="flex items-end justify-between gap-4">
        {/* Touch steering */}
        <div className="pointer-events-auto flex items-center gap-2">
          <button
            type="button"
            onPointerDown={() => onSteer(1, -1)}
            onPointerUp={() => onSteer(0, 0)}
            onPointerLeave={() => onSteer(0, 0)}
            className="espresso-panel rounded-xl px-5 py-4 font-bold text-lg cursor-pointer"
          >
            ◀
          </button>
          <button
            type="button"
            onPointerDown={() => onSteer(1, 0)}
            onPointerUp={() => onSteer(0, 0)}
            onPointerLeave={() => onSteer(0, 0)}
            className="olive-btn rounded-xl px-5 py-4 font-bold text-sm cursor-pointer"
          >
            GAS
          </button>
          <button
            type="button"
            onPointerDown={() => onSteer(1, 1)}
            onPointerUp={() => onSteer(0, 0)}
            onPointerLeave={() => onSteer(0, 0)}
            className="espresso-panel rounded-xl px-5 py-4 font-bold text-lg cursor-pointer"
          >
            ▶
          </button>
        </div>

        {/* Speedometer, Fuel, HP, Boost */}
        <div className="espresso-panel rounded-2xl px-6 py-3 flex items-center gap-6">
          <div className="text-center">
            <div className="font-display text-5xl font-extrabold leading-none text-[#F5CE7A] tabular-nums">
              {hud.vehicleSpeedKmh}
            </div>
            <div className="text-[10px] uppercase tracking-widest text-[#CFA055]">KM/H</div>
          </div>
          <div className="w-40 space-y-2">
            <div>
              <div className="flex justify-between text-[10px] font-bold text-[#CFA055]">
                <span>FUEL</span>
                <span className="font-mono-num">{hud.vehicleFuel}%</span>
              </div>
              <div className="h-2 rounded-full bg-[#1C0F09] overflow-hidden">
                <div className="h-full bg-[#CFA055]" style={{ width: `${hud.vehicleFuel}%` }} />
              </div>
            </div>
            <div>
              <div className="flex justify-between text-[10px] font-bold text-[#769D3B]">
                <span>VEHICLE HP</span>
                <span className="font-mono-num">{hud.vehicleHp}%</span>
              </div>
              <div className="h-2 rounded-full bg-[#1C0F09] overflow-hidden">
                <div className="h-full bg-[#769D3B]" style={{ width: `${hud.vehicleHp}%` }} />
              </div>
            </div>
          </div>
        </div>

        <div className="pointer-events-auto flex items-center gap-2.5">
          <button
            type="button"
            onPointerDown={() => onBoost(true)}
            onPointerUp={() => onBoost(false)}
            onPointerLeave={() => onBoost(false)}
            className="gold-btn rounded-xl px-6 py-4 font-display text-xl font-extrabold cursor-pointer"
          >
            BOOST
          </button>
          <button
            type="button"
            onClick={onExit}
            className="espresso-panel rounded-xl px-5 py-4 font-bold text-sm text-[#FDF3D5] hover:border-[#CFA055] cursor-pointer"
          >
            EXIT [F]
          </button>
        </div>
      </div>
    </div>
  );
}

export function BackpackModal({
  hud,
  onClose,
  onPickup,
  onSwitchWeapon,
  onUseMedkit,
}: {
  hud: HudSnapshot;
  onClose: () => void;
  onPickup: (id: string) => void;
  onSwitchWeapon: (w: WeaponId) => void;
  onUseMedkit: () => void;
}) {
  const allLoot = hud.nearbyLoot;
  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/55 p-4">
      <div className="espresso-modal rounded-2xl w-full max-w-5xl max-h-[84vh] flex flex-col overflow-hidden animate-pop">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#CFA055]/30">
          <div className="flex items-center gap-2.5">
            <Backpack className="w-5 h-5 text-[#CFA055]" />
            <h2 className="font-display text-2xl font-bold uppercase tracking-wider">Tactical Backpack</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close backpack"
            className="rounded-lg p-1.5 text-[#FDF3D5]/80 hover:text-[#CFA055] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* 3-Column Layout: Nearby Loot | Inventory | Equipped Loadout */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 p-5 overflow-y-auto custom-scroll flex-1">
          {/* Col 1: Nearby Ground Loot */}
          <div className="espresso-panel-soft rounded-xl p-4 flex flex-col gap-2.5">
            <h3 className="text-xs font-bold uppercase tracking-widest text-[#CFA055]">Nearby Loot</h3>
            {allLoot.length === 0 ? (
              <p className="text-sm text-[#FDF3D5]/60 py-6 text-center">No items within reach. Visit golden supply crates.</p>
            ) : (
              allLoot.map((item: LootItem) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onPickup(item.id)}
                  className="flex items-center justify-between rounded-lg bg-[#24130B]/80 border border-[#CFA055]/30 px-3 py-2 text-left hover:border-[#CFA055] cursor-pointer"
                >
                  <span className="text-sm font-medium">{item.label}</span>
                  <span className="text-xs font-bold text-[#CFA055]">TAKE</span>
                </button>
              ))
            )}
          </div>

          {/* Col 2: Bag Contents */}
          <div className="espresso-panel-soft rounded-xl p-4 flex flex-col gap-2.5">
            <h3 className="text-xs font-bold uppercase tracking-widest text-[#CFA055]">Supplies & Ammo</h3>
            {hud.backpackItems.map((b) => (
              <div
                key={b.id}
                className="flex items-center justify-between rounded-lg bg-[#24130B]/80 border border-[#FDF3D5]/12 px-3 py-2"
              >
                <div>
                  <div className="text-sm font-semibold">{b.label}</div>
                  <div className="text-[11px] text-[#FDF3D5]/60 font-mono-num">Qty: {b.count}</div>
                </div>
                {b.kind === 'medkit' && b.count > 0 && (
                  <button
                    type="button"
                    onClick={onUseMedkit}
                    className="olive-btn rounded px-2.5 py-1 text-xs font-bold cursor-pointer"
                  >
                    USE
                  </button>
                )}
              </div>
            ))}
          </div>

          {/* Col 3: Equipped Weapons */}
          <div className="espresso-panel-soft rounded-xl p-4 flex flex-col gap-3">
            <h3 className="text-xs font-bold uppercase tracking-widest text-[#CFA055]">Active Loadout</h3>
            {hud.weapons.map((slot, idx) => {
              const def = WEAPON_MAP[slot.weaponId];
              return (
                <div key={idx} className="rounded-xl bg-[#24130B]/85 border border-[#CFA055]/45 p-3">
                  <div className="flex items-center justify-between mb-1">
                    <span className="font-display text-xl font-bold text-[#F5CE7A]">{def.name}</span>
                    <span className="text-[11px] font-mono-num text-[#FDF3D5]/75">{def.category}</span>
                  </div>
                  <WeaponSilhouette weaponId={slot.weaponId} className="w-24 h-8 text-[#FDF3D5] my-1" />
                  <div className="flex justify-between text-xs font-mono-num text-[#FDF3D5]/80">
                    <span>DMG {def.damage}</span>
                    <span>
                      {slot.mag} / {slot.reserve}
                    </span>
                  </div>
                </div>
              );
            })}
            <div className="pt-1">
              <div className="text-[10px] uppercase tracking-widest text-[#CFA055] mb-1.5">Quick Swap</div>
              <div className="flex flex-wrap gap-1.5">
                {(['ak47', 'mp40', 'm1887', 'awm', 'desert_eagle'] as WeaponId[]).map((wid) => (
                  <button
                    key={wid}
                    type="button"
                    onClick={() => onSwitchWeapon(wid)}
                    className="rounded border border-[#CFA055]/40 bg-[#24130B] px-2 py-1 text-[11px] font-semibold hover:bg-[#CFA055] hover:text-[#24130B] cursor-pointer"
                  >
                    {WEAPON_MAP[wid].name}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function TacticalMapOverlay({ hud, onClose }: { hud: HudSnapshot; onClose: () => void }) {
  const size = 500;
  const half = size / 2;
  const scale = (half - 18) / ISLAND_RADIUS;
  const toMap = (wx: number, wz: number) => ({
    x: half + wx * scale,
    y: half + wz * scale,
  });
  const sz = toMap(hud.safeZone.centerX, hud.safeZone.centerZ);
  const tsz = toMap(hud.safeZone.targetCenterX, hud.safeZone.targetCenterZ);
  const p = toMap(hud.playerX, hud.playerZ);
  const pStart = toMap(hud.planePath.startX, hud.planePath.startZ);
  const pEnd = toMap(hud.planePath.endX, hud.planePath.endZ);

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/60 p-4">
      <div className="espresso-modal rounded-2xl w-full max-w-4xl p-5 flex flex-col gap-4 animate-pop">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <MapIcon className="w-5 h-5 text-[#CFA055]" />
            <h2 className="font-display text-2xl font-bold uppercase tracking-wider">Emerald Atoll · Tactical Map</h2>
          </div>
          <div className="flex items-center gap-4">
            <span className="font-mono-num text-sm text-[#F5CE7A]">
              Zone {hud.safeZone.phase} · {formatTimer(hud.safeZone.timer)}
            </span>
            <button type="button" onClick={onClose} aria-label="Close tactical map" className="p-1.5 hover:text-[#CFA055] cursor-pointer">
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="flex flex-col md:flex-row gap-5 items-center justify-center">
          <div className="rounded-xl overflow-hidden border-2 border-[#CFA055]/60 bg-[#1F616B]">
            <svg viewBox={`0 0 ${size} ${size}`} className="w-[min(78vw,460px)] h-[min(78vw,460px)] block">
              <rect width={size} height={size} fill="#1F616B" />
              <circle cx={half} cy={half} r={ISLAND_RADIUS * scale * 0.94} fill="#E3C88B" />
              <circle cx={half} cy={half} r={ISLAND_RADIUS * scale * 0.84} fill="#769D3B" />
              <circle cx={half} cy={half - 10} r={ISLAND_RADIUS * scale * 0.45} fill="#48771A" opacity="0.5" />
              <circle cx={half} cy={half} r={38 * scale} fill="none" stroke="#B5925B" strokeWidth="7" opacity="0.8" />
              <line x1={half} y1={half - 180} x2={half} y2={half + 180} stroke="#B5925B" strokeWidth="6" opacity="0.7" />
              <line x1={half - 180} y1={half - 24} x2={half + 180} y2={half - 24} stroke="#B5925B" strokeWidth="6" opacity="0.7" />

              {/* Plane path */}
              <line x1={pStart.x} y1={pStart.y} x2={pEnd.x} y2={pEnd.y} stroke="#FDF3D5" strokeWidth="2" strokeDasharray="6 6" opacity="0.6" />

              {/* Safe zone rings */}
              <circle cx={tsz.x} cy={tsz.y} r={hud.safeZone.targetRadius * scale} fill="none" stroke="#FDF3D5" strokeWidth="2" strokeDasharray="6 5" />
              <circle cx={sz.x} cy={sz.y} r={hud.safeZone.radius * scale} fill="rgba(207,160,85,0.08)" stroke="#CFA055" strokeWidth="3.5" />

              {/* Crates & Jeeps */}
              {hud.minimapDots.map((d, i) => {
                const pt = toMap(d.x, d.z);
                if (d.kind === 'crate') return <rect key={i} x={pt.x - 5} y={pt.y - 5} width="10" height="10" fill="#F5CE7A" stroke="#331D14" strokeWidth="1.5" />;
                if (d.kind === 'jeep') return <rect key={i} x={pt.x - 6} y={pt.y - 4} width="12" height="8" rx="2" fill="#FDF3D5" stroke="#331D14" strokeWidth="1.5" />;
                return null;
              })}

              {/* Named Zone Labels */}
              {LANDMARKS.map((lm) => {
                const pt = toMap(lm.x, lm.z);
                return (
                  <g key={lm.id}>
                    <text x={pt.x} y={pt.y} textAnchor="middle" fill="#FDF3D5" stroke="#24130B" strokeWidth="3.5" paintOrder="stroke fill" fontSize="14" fontWeight="700">
                      {lm.name}
                    </text>
                    <text x={pt.x} y={pt.y + 13} textAnchor="middle" fill="#F5CE7A" stroke="#24130B" strokeWidth="2.5" paintOrder="stroke fill" fontSize="10" fontWeight="600">
                      {lm.tier}
                    </text>
                  </g>
                );
              })}

              {/* Player */}
              <g transform={`translate(${p.x}, ${p.y}) rotate(${hud.yawDeg})`}>
                <polygon points="0,-10 7,8 0,4 -7,8" fill="#FDF3D5" stroke="#24130B" strokeWidth="2" />
              </g>
            </svg>
          </div>

          <div className="espresso-panel-soft rounded-xl p-4 w-full md:w-56 space-y-3 text-sm">
            <h3 className="text-xs font-bold uppercase tracking-widest text-[#CFA055]">Map Legend</h3>
            <div className="flex items-center gap-2.5"><span className="w-3.5 h-3.5 rounded-full border-2 border-[#CFA055]" /> Golden Safe Zone</div>
            <div className="flex items-center gap-2.5"><span className="w-3.5 h-3.5 rounded-full border border-dashed border-[#FDF3D5]" /> Next Zone Circle</div>
            <div className="flex items-center gap-2.5"><span className="w-3 h-3 bg-[#F5CE7A] border border-[#331D14]" /> Supply Crate</div>
            <div className="flex items-center gap-2.5"><span className="w-4 h-2.5 bg-[#FDF3D5] rounded-sm border border-[#331D14]" /> Olive Jeep</div>
            <div className="flex items-center gap-2.5"><span className="w-3 h-3 bg-[#FDF3D5] rotate-45 inline-block" /> Your Position</div>
            <div className="pt-2 border-t border-[#CFA055]/25 font-mono-num text-xs text-[#FDF3D5]/75">
              Alive: {hud.alive} · Kills: {hud.kills}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
