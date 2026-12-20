import React, { useRef, useState } from 'react';
import {
  ChevronLeft,
  Coins,
  Crosshair,
  Gem,
  Lock,
  Play,
  Settings as SettingsIcon,
  Shield,
  Shirt,
  Sparkles,
  Trophy,
  Upload,
  Users,
  X,
} from 'lucide-react';
import { CHARACTERS, GAME_MODES, LOADING_TIPS, WEAPON_MAP, WEAPONS, getCharacterById } from '../game/catalog';
import type {
  EmoteId,
  GameModeId,
  HudSettings,
  HudSnapshot,
  MatchResultSummary,
  PlayerSaveData,
  ScreenId,
  TeamSizeId,
  WeaponAnimId,
  WeaponId,
} from '../game/types';
import { IslandRoyaleLogo, WeaponSilhouette } from './HudIcons';

export function SplashScreen({ progress, tipIndex }: { progress: number; tipIndex: number }) {
  return (
    <div className="fixed inset-0 z-40 flex flex-col items-center justify-between py-12 px-6 bg-gradient-to-b from-[#24130B]/40 via-transparent to-[#24130B]/85 pointer-events-none">
      <div />
      <div className="flex flex-col items-center gap-6">
        <IslandRoyaleLogo />
        <div className="w-[min(440px,82vw)] espresso-panel rounded-2xl p-4 space-y-2.5">
          <div className="flex justify-between text-xs font-bold uppercase tracking-widest text-[#CFA055]">
            <span>Preparing Emerald Atoll</span>
            <span className="font-mono-num">{Math.round(progress)}%</span>
          </div>
          <div className="h-3 rounded-full bg-[#1C0F09] overflow-hidden border border-[#CFA055]/45">
            <div
              className="h-full bg-gradient-to-r from-[#769D3B] via-[#CFA055] to-[#F5CE7A] transition-all duration-150"
              style={{ width: `${progress}%` }}
            />
          </div>
        </div>
      </div>

      <div className="espresso-panel-soft rounded-full px-6 py-2 text-sm text-[#FDF3D5] max-w-xl text-center">
        <span className="text-[#CFA055] font-bold mr-2">TIP</span>
        {LOADING_TIPS[tipIndex % LOADING_TIPS.length]}
      </div>
    </div>
  );
}

export function LobbyOverlay({
  save,
  onNavigate,
  onStartPlay,
  onOpenModes,
}: {
  save: PlayerSaveData;
  onNavigate: (screen: ScreenId) => void;
  onStartPlay: () => void;
  onOpenModes: () => void;
}) {
  const modeDef = GAME_MODES.find((m) => m.id === save.selectedMode) ?? GAME_MODES[0];
  const hero = getCharacterById(save.selectedCharacterId);
  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-5">
      {/* Top Bar: Profile + Currency + Settings */}
      <div className="flex items-start justify-between gap-4">
        <div className="pointer-events-auto espresso-panel rounded-2xl px-4 py-2.5 flex items-center gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-[#48771A] border border-[#CFA055] flex items-center justify-center font-display text-xl font-extrabold text-[#FDF3D5]">
            {save.level}
          </div>
          <div>
            <div className="font-display text-2xl font-bold leading-none text-[#FDF3D5]">{save.playerName}</div>
            <div className="text-xs text-[#CFA055] font-medium mt-0.5">
              {hero.name} · {save.wins} Wins · {save.totalKills} Kills
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <div className="espresso-panel rounded-xl px-3.5 py-2 flex items-center gap-2 font-mono-num text-sm font-bold text-[#F5CE7A]">
            <Coins className="w-4 h-4 text-[#CFA055]" /> {save.coins.toLocaleString()}
          </div>
          <div className="espresso-panel rounded-xl px-3.5 py-2 flex items-center gap-2 font-mono-num text-sm font-bold text-[#FDF3D5]">
            <Gem className="w-4 h-4 text-[#8CD9D1]" /> {save.gems.toLocaleString()}
          </div>
          <button
            type="button"
            onClick={() => onNavigate('14_settings')}
            aria-label="Open settings"
            className="pointer-events-auto espresso-panel rounded-xl p-2.5 text-[#FDF3D5] hover:text-[#CFA055] cursor-pointer"
          >
            <SettingsIcon className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Left Vertical Navigation Rail */}
      <div className="flex items-center justify-between">
        <nav className="pointer-events-auto flex flex-col gap-2.5" aria-label="Lobby navigation">
          {[
            { id: '11_roster' as ScreenId, label: 'Heroes', icon: Users, sub: '8 Animated' },
            { id: '12_vault' as ScreenId, label: 'Vault & Emotes', icon: Shirt, sub: '4 Clips' },
            { id: '13_armory' as ScreenId, label: 'Armory', icon: Crosshair, sub: '5 Tactical' },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                className="espresso-panel rounded-xl px-4 py-3 flex items-center gap-3 text-left w-48 hover:border-[#CFA055] transition-transform hover:translate-x-0.5 cursor-pointer"
              >
                <Icon className="w-5 h-5 text-[#CFA055] shrink-0" />
                <div>
                  <div className="font-display text-lg font-bold leading-none text-[#FDF3D5]">{item.label}</div>
                  <div className="text-[11px] text-[#FDF3D5]/65">{item.sub}</div>
                </div>
              </button>
            );
          })}
        </nav>

        {/* Right Quick Equipped Weapons Card */}
        <div className="hidden md:flex pointer-events-auto flex-col gap-2 espresso-panel rounded-2xl p-4 w-56">
          <div className="text-[11px] font-bold uppercase tracking-widest text-[#CFA055]">Equipped Loadout</div>
          {save.equippedWeapons.map((wid, i) => (
            <button
              key={i}
              type="button"
              onClick={() => onNavigate('13_armory')}
              className="rounded-lg bg-[#24130B]/80 border border-[#CFA055]/30 px-3 py-2 flex items-center justify-between hover:border-[#CFA055] cursor-pointer"
            >
              <span className="font-display text-lg font-bold">{WEAPON_MAP[wid].name}</span>
              <WeaponSilhouette weaponId={wid} className="w-14 h-5 text-[#CFA055]" />
            </button>
          ))}
        </div>
      </div>

      {/* Bottom: Brand Lockup / Mode Switch + Primary PLAY button */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="espresso-panel-soft rounded-xl px-4 py-2.5 flex flex-col gap-1">
          <IslandRoyaleLogo compact />
          <div className="text-[11px] font-medium text-[#FDF3D5]/90">
            Drag pedestal to spin hero · WASD Move · Mouse Aim/Fire · R Reload · Q Wall · F Loot/Jeep
          </div>
        </div>

        <div className="pointer-events-auto flex items-center gap-3">
          <button
            type="button"
            onClick={onOpenModes}
            className="espresso-panel rounded-xl px-5 py-3.5 text-left hover:border-[#CFA055] cursor-pointer min-w-[190px]"
          >
            <div className="text-[10px] uppercase tracking-widest text-[#CFA055] font-bold">Mode · {save.selectedTeam}</div>
            <div className="font-display text-2xl font-bold leading-none text-[#FDF3D5] mt-0.5">{modeDef.name}</div>
          </button>

          <button
            type="button"
            onClick={onStartPlay}
            data-start="true"
            className="gold-btn rounded-2xl px-12 py-4 font-display text-3xl font-extrabold tracking-widest uppercase flex items-center gap-2.5 cursor-pointer"
          >
            <Play className="w-6 h-6 fill-current" /> Play
          </button>
        </div>
      </div>
    </div>
  );
}

export function ModeSelectModal({
  selectedMode,
  selectedTeam,
  onSelect,
  onConfirm,
  onClose,
}: {
  selectedMode: GameModeId;
  selectedTeam: TeamSizeId;
  onSelect: (mode: GameModeId, team: TeamSizeId) => void;
  onConfirm: () => void;
  onClose: () => void;
}) {
  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/55 p-4">
      <div className="espresso-modal rounded-2xl w-full max-w-3xl p-6 space-y-5 animate-pop">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-3xl font-bold uppercase tracking-wider text-[#F5CE7A]">Select Match Mode</h2>
          <button type="button" onClick={onClose} aria-label="Close mode selector" className="p-1.5 hover:text-[#CFA055] cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          {GAME_MODES.map((m) => {
            const active = selectedMode === m.id;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => onSelect(m.id, selectedTeam)}
                className={`rounded-xl p-4 text-left border-2 transition-all cursor-pointer ${
                  active
                    ? 'bg-[#48771A]/35 border-[#CFA055]'
                    : 'bg-[#24130B]/75 border-[#CFA055]/25 hover:border-[#CFA055]/60'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-display text-2xl font-bold text-[#FDF3D5]">{m.name}</span>
                  <span className="text-[11px] font-mono-num text-[#CFA055]">{m.bots + 1} Players</span>
                </div>
                <p className="text-xs text-[#FDF3D5]/75 mt-1">{m.subtitle}</p>
                <div className="text-[11px] text-[#769D3B] font-semibold mt-2">{m.mapLabel}</div>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t border-[#CFA055]/25">
          <div className="flex items-center gap-2 bg-[#24130B] p-1 rounded-xl border border-[#CFA055]/30">
            {(['solo', 'duo', 'squad'] as TeamSizeId[]).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => onSelect(selectedMode, t)}
                className={`px-5 py-2 rounded-lg text-xs font-bold uppercase tracking-wider cursor-pointer ${
                  selectedTeam === t ? 'bg-[#CFA055] text-[#24130B]' : 'text-[#FDF3D5]/80 hover:text-[#FDF3D5]'
                }`}
              >
                {t}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={onConfirm}
            className="gold-btn rounded-xl px-9 py-3 font-display text-2xl font-extrabold uppercase cursor-pointer"
          >
            Confirm
          </button>
        </div>
      </div>
    </div>
  );
}

export function MatchmakingOverlay({
  hud,
  onEmote,
  onCancel,
  onDeployNow,
}: {
  hud: HudSnapshot;
  onEmote: (e: EmoteId) => void;
  onCancel: () => void;
  onDeployNow: () => void;
}) {
  const emotes: EmoteId[] = ['Idle', 'Walk', 'Talk', 'Wave'];
  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-6">
      <div className="flex items-start justify-between">
        <div className="espresso-panel rounded-2xl px-6 py-3.5 space-y-1">
          <div className="text-xs font-bold uppercase tracking-widest text-[#CFA055]">Matchmaking Room</div>
          <div className="font-display text-4xl font-extrabold leading-none tabular-nums">
            Deploying in {hud.matchmakingTimer.toFixed(1)}s
          </div>
          <div className="text-xs text-[#769D3B] font-semibold">
            {hud.matchmakingPlayers} / {hud.totalPlayers} Survivors Ready
          </div>
        </div>
        <button
          type="button"
          onClick={onCancel}
          className="pointer-events-auto espresso-panel rounded-xl px-5 py-2.5 text-sm font-bold hover:border-[#CFA055] cursor-pointer"
        >
          Cancel
        </button>
      </div>

      {/* Emote Wheel + Instant Launch */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="pointer-events-auto espresso-panel rounded-2xl p-3 flex items-center gap-2">
          <span className="text-[11px] font-bold uppercase tracking-widest text-[#CFA055] px-2">Emote</span>
          {emotes.map((em) => (
            <button
              key={em}
              type="button"
              onClick={() => onEmote(em)}
              className={`rounded-lg px-3.5 py-2 text-xs font-bold cursor-pointer ${
                hud.activeEmote === em ? 'gold-btn' : 'bg-[#24130B]/80 text-[#FDF3D5] hover:border-[#CFA055] border border-transparent'
              }`}
            >
              {em}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={onDeployNow}
          className="pointer-events-auto olive-btn rounded-xl px-6 py-3 font-display text-xl font-bold uppercase cursor-pointer"
        >
          Drop Now
        </button>
      </div>
    </div>
  );
}

export function RosterScreen({
  save,
  onSelectHero,
  onUnlockHero,
  onBack,
  onUploadGlb,
  glbNote,
}: {
  save: PlayerSaveData;
  onSelectHero: (id: string) => void;
  onUnlockHero: (id: string) => void;
  onBack: () => void;
  onUploadGlb: (files: FileList) => void;
  glbNote?: string;
}) {
  const fileRef = useRef<HTMLInputElement | null>(null);
  const selected = getCharacterById(save.selectedCharacterId);
  const unlocked = save.unlockedCharacterIds.includes(selected.id);

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-5">
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={onBack}
          className="pointer-events-auto espresso-panel rounded-xl px-4 py-2.5 flex items-center gap-2 text-sm font-bold hover:border-[#CFA055] cursor-pointer"
        >
          <ChevronLeft className="w-4 h-4" /> Lobby
        </button>
        <div className="espresso-panel rounded-xl px-4 py-2 flex items-center gap-2 font-mono-num text-sm font-bold text-[#F5CE7A]">
          <Coins className="w-4 h-4 text-[#CFA055]" /> {save.coins.toLocaleString()}
        </div>
      </div>

      <div className="flex flex-col md:flex-row items-stretch justify-between gap-4 max-h-[76vh]">
        {/* Left Hero Roster Grid (8 GLB Heroes) */}
        <div className="pointer-events-auto espresso-panel rounded-2xl p-4 w-full md:w-80 overflow-y-auto custom-scroll space-y-2">
          <div className="flex items-center justify-between mb-2">
            <h2 className="font-display text-2xl font-bold uppercase text-[#F5CE7A]">Hero Roster</h2>
            <span className="text-[11px] font-mono-num text-[#FDF3D5]/70">8 Heroes</span>
          </div>
          {CHARACTERS.map((ch) => {
            const isOwned = save.unlockedCharacterIds.includes(ch.id);
            const isSel = save.selectedCharacterId === ch.id;
            return (
              <button
                key={ch.id}
                type="button"
                onClick={() => onSelectHero(ch.id)}
                className={`w-full rounded-xl p-2.5 flex items-center justify-between text-left border transition-colors cursor-pointer ${
                  isSel ? 'bg-[#48771A]/45 border-[#CFA055]' : 'bg-[#24130B]/70 border-[#CFA055]/20 hover:border-[#CFA055]/60'
                }`}
              >
                <div className="flex items-center gap-3">
                  <span
                    className="w-8 h-8 rounded-lg border border-[#FDF3D5]/30 shrink-0"
                    style={{ backgroundColor: ch.topHex }}
                  />
                  <div>
                    <div className="font-display text-lg font-bold leading-none text-[#FDF3D5]">{ch.name}</div>
                    <div className="text-[10px] text-[#FDF3D5]/65 mt-0.5">{ch.role} · {ch.codename}</div>
                  </div>
                </div>
                {isOwned ? (
                  <span className="text-[10px] font-bold text-[#769D3B]">{isSel ? 'ACTIVE' : 'OWNED'}</span>
                ) : (
                  <span className="flex items-center gap-1 text-[10px] font-mono-num text-[#CFA055]">
                    <Lock className="w-3 h-3" /> {ch.cost}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Right Selected Hero Details */}
        <div className="pointer-events-auto espresso-panel rounded-2xl p-5 w-full md:w-72 self-end space-y-3">
          <div>
            <div className="text-[11px] uppercase tracking-widest text-[#CFA055] font-bold">{selected.codename}</div>
            <h3 className="font-display text-3xl font-extrabold text-[#FDF3D5]">{selected.name}</h3>
            <p className="text-xs text-[#FDF3D5]/75 mt-1">{selected.bio}</p>
          </div>
          <div className="text-[10px] font-mono-num text-[#FDF3D5]/55">Model: {selected.glbFile}</div>

          {!unlocked ? (
            <button
              type="button"
              disabled={save.coins < selected.cost}
              onClick={() => onUnlockHero(selected.id)}
              className="gold-btn w-full rounded-xl py-3 font-display text-xl font-extrabold uppercase cursor-pointer"
            >
              Unlock · {selected.cost} Coins
            </button>
          ) : (
            <button
              type="button"
              onClick={onBack}
              className="olive-btn w-full rounded-xl py-3 font-display text-xl font-bold uppercase cursor-pointer"
            >
              Equipped
            </button>
          )}

          <input
            ref={fileRef}
            type="file"
            accept=".glb,.gltf"
            multiple
            className="hidden"
            onChange={(e) => {
              if (e.target.files && e.target.files.length > 0) {
                onUploadGlb(e.target.files);
                e.target.value = '';
              }
            }}
          />
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="w-full rounded-lg border border-[#CFA055]/35 bg-[#24130B]/70 py-2 text-[11px] font-semibold text-[#FDF3D5]/80 hover:text-[#CFA055] flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" /> Import Your GLB Files (Multi)
          </button>
          {glbNote && <div className="text-[10px] text-[#F5CE7A] text-center">{glbNote}</div>}
        </div>
      </div>
    </div>
  );
}

export function VaultEmotesScreen({
  activeEmote,
  onEmote,
  onBack,
}: {
  activeEmote: EmoteId;
  onEmote: (e: EmoteId) => void;
  onBack: () => void;
}) {
  const clips: { id: EmoteId; desc: string }[] = [
    { id: 'Idle', desc: 'Breathing tactical stance' },
    { id: 'Walk', desc: 'Full stride patrol cycle' },
    { id: 'Talk', desc: 'Squad radio gesture loop' },
    { id: 'Wave', desc: 'Victory island celebration' },
  ];
  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-5">
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={onBack}
          className="pointer-events-auto espresso-panel rounded-xl px-4 py-2.5 flex items-center gap-2 text-sm font-bold hover:border-[#CFA055] cursor-pointer"
        >
          <ChevronLeft className="w-4 h-4" /> Lobby
        </button>
        <div className="espresso-panel rounded-xl px-4 py-2 text-xs font-bold uppercase tracking-widest text-[#CFA055]">
          Vault & Emotes
        </div>
      </div>

      <div className="flex items-end justify-center">
        <div className="pointer-events-auto espresso-panel rounded-2xl p-4 flex flex-wrap items-center justify-center gap-3">
          {clips.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => onEmote(c.id)}
              className={`rounded-xl px-6 py-3 text-left transition-all cursor-pointer min-w-[140px] ${
                activeEmote === c.id ? 'gold-btn' : 'bg-[#24130B]/80 border border-[#CFA055]/30 text-[#FDF3D5] hover:border-[#CFA055]'
              }`}
            >
              <div className="font-display text-2xl font-extrabold leading-none">{c.id}</div>
              <div className={`text-[11px] mt-1 ${activeEmote === c.id ? 'text-[#24130B]/80 font-semibold' : 'text-[#FDF3D5]/65'}`}>
                {c.desc}
              </div>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

export function ArmoryScreen({
  equippedWeapons,
  activeWeaponId,
  activeAnim,
  onSelectWeapon,
  onPlayAnim,
  onEquipSlot,
  onBack,
  onUploadGlb,
  glbNote,
}: {
  equippedWeapons: [WeaponId, WeaponId];
  activeWeaponId: WeaponId;
  activeAnim: WeaponAnimId;
  onSelectWeapon: (id: WeaponId) => void;
  onPlayAnim: (anim: WeaponAnimId) => void;
  onEquipSlot: (slot: 0 | 1, id: WeaponId) => void;
  onBack: () => void;
  onUploadGlb: (files: FileList) => void;
  glbNote?: string;
}) {
  const def = WEAPON_MAP[activeWeaponId];
  const fileRef = useRef<HTMLInputElement | null>(null);

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-5">
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={onBack}
          className="pointer-events-auto espresso-panel rounded-xl px-4 py-2.5 flex items-center gap-2 text-sm font-bold hover:border-[#CFA055] cursor-pointer"
        >
          <ChevronLeft className="w-4 h-4" /> Lobby
        </button>
        <div className="espresso-panel rounded-xl px-4 py-2 text-xs font-bold uppercase tracking-widest text-[#CFA055]">
          Weapons Armory · 5 Guns
        </div>
      </div>

      <div className="flex flex-col md:flex-row items-stretch justify-between gap-4">
        {/* Left weapon list */}
        <div className="pointer-events-auto espresso-panel rounded-2xl p-4 w-full md:w-72 space-y-2">
          {WEAPONS.map((w) => {
            const active = w.id === activeWeaponId;
            return (
              <button
                key={w.id}
                type="button"
                onClick={() => onSelectWeapon(w.id)}
                className={`w-full rounded-xl p-3 flex items-center justify-between text-left border cursor-pointer ${
                  active ? 'bg-[#48771A]/45 border-[#CFA055]' : 'bg-[#24130B]/70 border-[#CFA055]/20 hover:border-[#CFA055]/60'
                }`}
              >
                <div>
                  <div className="font-display text-xl font-bold leading-none">{w.name}</div>
                  <div className="text-[11px] text-[#CFA055] font-mono-num mt-0.5">
                    {w.category} · DMG {w.damage} · {w.magSize}/{w.reserveStart}
                  </div>
                </div>
                <WeaponSilhouette weaponId={w.id} className="w-12 h-5 text-[#FDF3D5]" />
              </button>
            );
          })}
        </div>

        {/* Right stat bars + Animation preview + Equip buttons */}
        <div className="pointer-events-auto espresso-panel rounded-2xl p-5 w-full md:w-80 space-y-4">
          <div>
            <div className="text-[11px] uppercase tracking-widest text-[#CFA055] font-bold">{def.category} · {def.glbFile}</div>
            <h2 className="font-display text-4xl font-extrabold leading-none text-[#FDF3D5]">{def.name}</h2>
          </div>

          <div className="space-y-2 text-xs">
            {(
              [
                ['Damage', def.stats.damage],
                ['Fire Rate', def.stats.fireRate],
                ['Range', def.stats.range],
                ['Accuracy', def.stats.accuracy],
                ['Mobility', def.stats.mobility],
              ] as const
            ).map(([label, val]) => (
              <div key={label} className="flex items-center gap-2">
                <span className="w-16 text-[#FDF3D5]/75">{label}</span>
                <div className="flex-1 h-2 rounded-full bg-[#1C0F09] overflow-hidden">
                  <div className="h-full bg-[#CFA055]" style={{ width: `${val}%` }} />
                </div>
                <span className="w-7 text-right font-mono-num font-bold text-[#F5CE7A]">{val}</span>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap gap-1.5">
            {(['Idle', 'Shoot', 'Reload', 'Inspect'] as WeaponAnimId[]).map((a) => (
              <button
                key={a}
                type="button"
                onClick={() => onPlayAnim(a)}
                className={`rounded-lg px-3 py-1.5 text-xs font-bold cursor-pointer ${
                  activeAnim === a ? 'gold-btn' : 'bg-[#24130B] border border-[#CFA055]/30 text-[#FDF3D5]'
                }`}
              >
                {a}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => onEquipSlot(0, def.id)}
              className={`rounded-xl py-2.5 text-xs font-bold uppercase cursor-pointer ${
                equippedWeapons[0] === def.id ? 'olive-btn' : 'gold-btn'
              }`}
            >
              {equippedWeapons[0] === def.id ? 'Slot 1 Active' : 'Equip Slot 1'}
            </button>
            <button
              type="button"
              onClick={() => onEquipSlot(1, def.id)}
              className={`rounded-xl py-2.5 text-xs font-bold uppercase cursor-pointer ${
                equippedWeapons[1] === def.id ? 'olive-btn' : 'gold-btn'
              }`}
            >
              {equippedWeapons[1] === def.id ? 'Slot 2 Active' : 'Equip Slot 2'}
            </button>
          </div>

          <input
            ref={fileRef}
            type="file"
            accept=".glb,.gltf"
            multiple
            className="hidden"
            onChange={(e) => {
              if (e.target.files && e.target.files.length > 0) {
                onUploadGlb(e.target.files);
                e.target.value = '';
              }
            }}
          />
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="w-full rounded-lg border border-[#CFA055]/35 bg-[#24130B]/70 py-2 text-[11px] font-semibold text-[#FDF3D5]/80 hover:text-[#CFA055] flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" /> Import Your GLB Files (Multi)
          </button>
          {glbNote && <div className="text-[10px] text-[#F5CE7A] text-center">{glbNote}</div>}
        </div>
      </div>
    </div>
  );
}

export function SettingsModal({
  settings,
  onChange,
  onClose,
  onResetSave,
  onClearGlbs,
  customGlbCount = 0,
}: {
  settings: HudSettings;
  onChange: (next: HudSettings) => void;
  onClose: () => void;
  onResetSave: () => void;
  onClearGlbs?: () => void;
  customGlbCount?: number;
}) {
  const [tab, setTab] = useState<'controls' | 'audio' | 'hud'>('controls');
  const set = <K extends keyof HudSettings>(k: K, v: HudSettings[K]) => onChange({ ...settings, [k]: v });

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/58 p-4">
      <div className="espresso-modal rounded-2xl w-full max-w-2xl p-6 space-y-5 animate-pop">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-3xl font-bold uppercase text-[#F5CE7A]">Settings</h2>
          <button type="button" onClick={onClose} aria-label="Close settings" className="p-1.5 hover:text-[#CFA055] cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex gap-2 border-b border-[#CFA055]/25 pb-2">
          {(['controls', 'audio', 'hud'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTab(t)}
              className={`rounded-lg px-4 py-1.5 text-xs font-bold uppercase cursor-pointer ${
                tab === t ? 'bg-[#CFA055] text-[#24130B]' : 'text-[#FDF3D5]/75 hover:text-[#FDF3D5]'
              }`}
            >
              {t === 'hud' ? 'Custom HUD' : t}
            </button>
          ))}
        </div>

        {tab === 'controls' && (
          <div className="space-y-4">
            <div>
              <div className="flex justify-between text-sm mb-1.5">
                <span>Mouse Sensitivity</span>
                <span className="font-mono-num text-[#F5CE7A]">{settings.mouseSensitivity.toFixed(2)}</span>
              </div>
              <input
                type="range"
                min={0.3}
                max={2.0}
                step={0.05}
                value={settings.mouseSensitivity}
                onChange={(e) => set('mouseSensitivity', Number(e.target.value))}
                className="gold-slider w-full"
              />
            </div>
            <div>
              <div className="flex justify-between text-sm mb-1.5">
                <span>2x Scope Sensitivity</span>
                <span className="font-mono-num text-[#F5CE7A]">{settings.scopeSensitivity.toFixed(2)}</span>
              </div>
              <input
                type="range"
                min={0.2}
                max={1.5}
                step={0.05}
                value={settings.scopeSensitivity}
                onChange={(e) => set('scopeSensitivity', Number(e.target.value))}
                className="gold-slider w-full"
              />
            </div>
            <div className="grid grid-cols-2 gap-3 pt-1">
              {(
                [
                  ['autoPickup', 'Auto Pickup Supplies'],
                  ['invertY', 'Invert Y Axis'],
                  ['mobileControls', 'Show Touch Controls'],
                  ['showDamageNumbers', 'Damage Numbers'],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => set(key, !settings[key])}
                  className="espresso-panel-soft rounded-xl px-4 py-3 flex items-center justify-between text-sm cursor-pointer"
                >
                  <span>{label}</span>
                  <span className={`text-xs font-bold ${settings[key] ? 'text-[#769D3B]' : 'text-[#FDF3D5]/45'}`}>
                    {settings[key] ? 'ON' : 'OFF'}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}

        {tab === 'audio' && (
          <div className="space-y-4">
            <div>
              <div className="flex justify-between text-sm mb-1.5">
                <span>Master Volume</span>
                <span className="font-mono-num text-[#F5CE7A]">{Math.round(settings.volume * 100)}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.02}
                value={settings.volume}
                onChange={(e) => set('volume', Number(e.target.value))}
                className="gold-slider w-full"
              />
            </div>
            <button
              type="button"
              onClick={() => set('muted', !settings.muted)}
              className="espresso-panel-soft rounded-xl px-4 py-3 w-full flex items-center justify-between text-sm cursor-pointer"
            >
              <span>Mute All Sound Effects</span>
              <span className={`font-bold ${settings.muted ? 'text-[#E35D3A]' : 'text-[#769D3B]'}`}>
                {settings.muted ? 'MUTED' : 'ACTIVE'}
              </span>
            </button>
          </div>
        )}

        {tab === 'hud' && (
          <div className="space-y-4">
            <div>
              <div className="flex justify-between text-sm mb-1.5">
                <span>HUD Scale</span>
                <span className="font-mono-num text-[#F5CE7A]">{Math.round(settings.hudScale * 100)}%</span>
              </div>
              <input
                type="range"
                min={0.85}
                max={1.15}
                step={0.05}
                value={settings.hudScale}
                onChange={(e) => set('hudScale', Number(e.target.value))}
                className="gold-slider w-full"
              />
            </div>
            <button
              type="button"
              onClick={() => set('showFpsPing', !settings.showFpsPing)}
              className="espresso-panel-soft rounded-xl px-4 py-3 w-full flex items-center justify-between text-sm cursor-pointer"
            >
              <span>Show Ping Readout</span>
              <span className={`font-bold ${settings.showFpsPing ? 'text-[#769D3B]' : 'text-[#FDF3D5]/45'}`}>
                {settings.showFpsPing ? 'ON' : 'OFF'}
              </span>
            </button>
            <div className="flex flex-wrap gap-2">
              {onClearGlbs && (
                <button
                  type="button"
                  onClick={onClearGlbs}
                  className="rounded-xl border border-[#CFA055]/50 px-4 py-2 text-xs font-bold text-[#F5CE7A] hover:bg-[#CFA055]/15 cursor-pointer"
                >
                  Clear Custom GLBs ({customGlbCount})
                </button>
              )}
              <button
                type="button"
                onClick={onResetSave}
                className="rounded-xl border border-[#E35D3A]/60 px-4 py-2 text-xs font-bold text-[#FF9B7D] hover:bg-[#E35D3A]/20 cursor-pointer"
              >
                Reset Local Progress
              </button>
            </div>
          </div>
        )}

        <div className="flex justify-end pt-2">
          <button type="button" onClick={onClose} className="gold-btn rounded-xl px-8 py-2.5 font-display text-xl font-bold uppercase cursor-pointer">
            Save & Close
          </button>
        </div>
      </div>
    </div>
  );
}

export function MatchResultsScreen({
  results,
  onLobby,
  onPlayAgain,
}: {
  results: MatchResultSummary;
  onLobby: () => void;
  onPlayAgain: () => void;
}) {
  const confetti = Array.from({ length: 24 }, (_, i) => ({
    left: `${(i * 4.3 + 2) % 98}%`,
    delay: `${(i % 6) * 0.45}s`,
    dur: `${2.8 + (i % 5) * 0.55}s`,
    color: i % 3 === 0 ? '#CFA055' : i % 3 === 1 ? '#769D3B' : '#FDF3D5',
  }));

  return (
    <div className="pointer-events-none fixed inset-0 z-30 flex flex-col justify-between p-6 overflow-hidden">
      {results.victory && (
        <div className="fixed inset-0 pointer-events-none overflow-hidden">
          {confetti.map((c, idx) => (
            <span
              key={idx}
              className="confetti-piece absolute -top-6 w-2.5 h-4 rounded-sm"
              style={{
                left: c.left,
                backgroundColor: c.color,
                animationDelay: c.delay,
                animationDuration: c.dur,
              }}
            />
          ))}
        </div>
      )}

      {/* Top banner */}
      <div className="flex items-start justify-between">
        <div className="espresso-modal rounded-2xl px-6 py-4 flex items-center gap-4">
          {results.victory ? (
            <Trophy className="w-11 h-11 text-[#F5CE7A]" />
          ) : (
            <Shield className="w-11 h-11 text-[#CFA055]" />
          )}
          <div>
            <div className="text-xs font-bold uppercase tracking-widest text-[#CFA055]">
              {results.modeName} · {results.teamLabel}
            </div>
            <h2 className="font-display text-5xl font-extrabold leading-none text-[#FDF3D5]">
              {results.victory ? '#1 VICTORY!' : `RANK #${results.rank} / ${results.totalPlayers}`}
            </h2>
          </div>
        </div>
      </div>

      {/* Bottom stats & CTAs */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="espresso-modal rounded-2xl p-5 grid grid-cols-2 sm:grid-cols-4 gap-5">
          <div>
            <div className="text-[11px] uppercase tracking-widest text-[#CFA055]">Eliminations</div>
            <div className="font-display text-3xl font-extrabold tabular-nums">{results.kills}</div>
          </div>
          <div>
            <div className="text-[11px] uppercase tracking-widest text-[#CFA055]">Damage</div>
            <div className="font-display text-3xl font-extrabold tabular-nums">{results.damageDealt}</div>
          </div>
          <div>
            <div className="text-[11px] uppercase tracking-widest text-[#CFA055]">Survived</div>
            <div className="font-display text-3xl font-extrabold tabular-nums">{results.survivalSeconds}s</div>
          </div>
          <div>
            <div className="text-[11px] uppercase tracking-widest text-[#CFA055]">Rewards</div>
            <div className="font-display text-2xl font-extrabold text-[#F5CE7A] flex items-center gap-1 tabular-nums">
              <Sparkles className="w-4 h-4" /> +{results.coinsEarned}
            </div>
          </div>
        </div>

        <div className="pointer-events-auto flex items-center gap-3">
          <button
            type="button"
            onClick={onLobby}
            className="espresso-panel rounded-xl px-7 py-3.5 font-display text-2xl font-bold uppercase hover:border-[#CFA055] cursor-pointer"
          >
            Lobby
          </button>
          <button
            type="button"
            onClick={onPlayAgain}
            data-start="true"
            className="gold-btn rounded-xl px-9 py-3.5 font-display text-2xl font-extrabold uppercase cursor-pointer"
          >
            Play Again
          </button>
        </div>
      </div>
    </div>
  );
}
