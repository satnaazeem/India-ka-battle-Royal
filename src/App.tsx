import React, { useEffect, useRef, useState } from 'react';
import { CHARACTERS, WEAPON_MAP } from './game/catalog';
import { IslandRoyaleEngine } from './game/engine';
import { audio } from './game/audio';
import { DEFAULT_SAVE, loadSaveData, persistSaveData } from './game/storage';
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
} from './game/types';
import {
  BackpackModal,
  CombatHud,
  PlaneDropOverlay,
  TacticalMapOverlay,
  VehicleHud,
} from './components/CombatScreens';
import {
  ArmoryScreen,
  LobbyOverlay,
  MatchmakingOverlay,
  MatchResultsScreen,
  ModeSelectModal,
  RosterScreen,
  SettingsModal,
  SplashScreen,
  VaultEmotesScreen,
} from './components/MetaScreens';

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<IslandRoyaleEngine | null>(null);

  const [save, setSave] = useState<PlayerSaveData>(() => loadSaveData());
  const [hud, setHud] = useState<HudSnapshot | null>(null);
  const [splashProgress, setSplashProgress] = useState(14);
  const [tipIndex, setTipIndex] = useState(0);
  const [armoryWeaponId, setArmoryWeaponId] = useState<WeaponId>(() => loadSaveData().equippedWeapons[0]);
  const [glbNote, setGlbNote] = useState('');
  const [customGlbCount, setCustomGlbCount] = useState(0);

  const lockLandscape = () => {
    try {
      const ori = screen.orientation as (ScreenOrientation & { lock?: (m: string) => Promise<void> }) | undefined;
      void ori?.lock?.('landscape')?.catch?.(() => {});
    } catch {
      // Orientation lock unsupported in desktop browser or iframe
    }
  };

  const handleBulkGlbUpload = async (files: FileList, fallbackKind: 'hero' | 'weapon') => {
    const engine = engineRef.current;
    if (!engine) return;
    if (files.length === 1) {
      const ok =
        fallbackKind === 'hero'
          ? await engine.loadCustomHeroGlb(files[0])
          : await engine.loadCustomWeaponGlb(files[0]);
      setCustomGlbCount(engine.getCustomGlbCount());
      setGlbNote(ok ? `Saved ${files[0].name} (offline)` : `Could not parse ${files[0].name}`);
      return;
    }
    const res = await engine.importGlbFiles(files);
    setCustomGlbCount(engine.getCustomGlbCount());
    if (res.matched.length > 0) {
      setGlbNote(`Saved ${res.matched.length} GLB model(s)`);
    } else {
      setGlbNote('Match filenames (e.g. ak47.glb, blocky_boy_animated.glb)');
    }
  };

  const updateSave = (updater: (prev: PlayerSaveData) => PlayerSaveData) => {
    setSave((prev) => {
      const next = updater(prev);
      persistSaveData(next);
      return next;
    });
  };

  // Mount Three.js engine once in isolated container
  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;

    const initial = loadSaveData();
    const params = new URLSearchParams(window.location.search);
    const autoStart = params.get('autostart') === '1';

    const engine = new IslandRoyaleEngine({
      container: el,
      initialCharacterId: initial.selectedCharacterId,
      equippedWeapons: initial.equippedWeapons,
      settings: initial.settings,
      onHudUpdate: (snap) => setHud(snap),
      onMatchEnd: (summary: MatchResultSummary) => {
        setSave((prev) => {
          const next: PlayerSaveData = {
            ...prev,
            coins: prev.coins + summary.coinsEarned,
            xp: prev.xp + summary.xpEarned,
            level: 1 + Math.floor((prev.xp + summary.xpEarned) / 500),
            wins: prev.wins + (summary.victory ? 1 : 0),
            totalKills: prev.totalKills + summary.kills,
            matchesPlayed: prev.matchesPlayed + 1,
          };
          persistSaveData(next);
          return next;
        });
      },
    });
    engine.setModeAndTeam(initial.selectedMode, initial.selectedTeam);
    engineRef.current = engine;

    if (autoStart) {
      setSplashProgress(100);
      engine.startPlaneDrop(true);
    }

    window.setTimeout(() => setCustomGlbCount(engine.getCustomGlbCount()), 400);

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  // Splash loading bar transition -> Lobby (01 -> 02)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') return;

    const tipTimer = window.setInterval(() => setTipIndex((i) => i + 1), 1800);
    const progTimer = window.setInterval(() => {
      setSplashProgress((p) => {
        const next = Math.min(100, p + 18);
        if (next >= 100) {
          window.clearInterval(progTimer);
          window.setTimeout(() => {
            engineRef.current?.setScreen('02_lobby');
          }, 260);
        }
        return next;
      });
    }, 150);

    return () => {
      window.clearInterval(tipTimer);
      window.clearInterval(progTimer);
    };
  }, []);

  // Keyboard shortcuts for Title/Lobby Enter start
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (hud?.screen === '02_lobby' && (e.code === 'Enter' || e.code === 'Space')) {
        if (e.target instanceof HTMLButtonElement) return;
        e.preventDefault();
        engineRef.current?.startMatchmaking();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [hud?.screen]);

  const navigate = (screen: ScreenId) => {
    audio.unlock();
    audio.playClick();
    engineRef.current?.setScreen(screen);
  };

  const handleSelectMode = (mode: GameModeId, team: TeamSizeId) => {
    updateSave((p) => ({ ...p, selectedMode: mode, selectedTeam: team }));
    engineRef.current?.setModeAndTeam(mode, team);
  };

  const handleSelectHero = (id: string) => {
    audio.playClick();
    engineRef.current?.selectCharacter(id);
    if (save.unlockedCharacterIds.includes(id)) {
      updateSave((p) => ({ ...p, selectedCharacterId: id }));
    }
  };

  const handleUnlockHero = (id: string) => {
    const ch = CHARACTERS.find((c) => c.id === id);
    if (!ch || save.coins < ch.cost) return;
    audio.playLoot();
    updateSave((p) => ({
      ...p,
      coins: p.coins - ch.cost,
      unlockedCharacterIds: Array.from(new Set([...p.unlockedCharacterIds, id])),
      selectedCharacterId: id,
    }));
    engineRef.current?.selectCharacter(id);
  };

  const handleEmote = (e: EmoteId) => {
    audio.playClick();
    engineRef.current?.setEmote(e);
    updateSave((p) => ({ ...p, favoriteEmote: e }));
  };

  const handleSelectWeapon = (id: WeaponId) => {
    setArmoryWeaponId(id);
    engineRef.current?.selectShowcaseWeapon(id, 'Inspect');
  };

  const handleEquipWeapon = (slot: 0 | 1, id: WeaponId) => {
    audio.playLoot();
    const pair: [WeaponId, WeaponId] = [...save.equippedWeapons] as [WeaponId, WeaponId];
    pair[slot] = id;
    updateSave((p) => ({ ...p, equippedWeapons: pair }));
    engineRef.current?.setEquippedWeapons(pair);
  };

  const handleSettingsChange = (settings: HudSettings) => {
    updateSave((p) => ({ ...p, settings }));
    engineRef.current?.updateSettings(settings);
  };

  const handleResetSave = () => {
    persistSaveData(DEFAULT_SAVE);
    setSave(DEFAULT_SAVE);
    engineRef.current?.selectCharacter(DEFAULT_SAVE.selectedCharacterId);
    engineRef.current?.setEquippedWeapons(DEFAULT_SAVE.equippedWeapons);
    engineRef.current?.updateSettings(DEFAULT_SAVE.settings);
  };

  const activeScreen: ScreenId = hud?.screen ?? '01_splash';

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#26160f] text-[#FDF3D5]">
      {/* Isolated WebGL canvas mount — never re-rendered by HUD ticks */}
      <div ref={mountRef} className="fixed inset-0 w-full h-full" />

      {/* 01 Splash / Loading */}
      {activeScreen === '01_splash' && <SplashScreen progress={splashProgress} tipIndex={tipIndex} />}

      {/* 02 Main Lobby */}
      {activeScreen === '02_lobby' && (
        <LobbyOverlay
          save={save}
          onNavigate={navigate}
          onOpenModes={() => navigate('03_mode_select')}
          onStartPlay={() => {
            lockLandscape();
            engineRef.current?.startMatchmaking();
          }}
        />
      )}

      {/* 03 Mode Select */}
      {activeScreen === '03_mode_select' && (
        <ModeSelectModal
          selectedMode={save.selectedMode}
          selectedTeam={save.selectedTeam}
          onSelect={handleSelectMode}
          onClose={() => navigate('02_lobby')}
          onConfirm={() => {
            lockLandscape();
            engineRef.current?.startMatchmaking();
          }}
        />
      )}

      {/* 04 Matchmaking Room */}
      {activeScreen === '04_matchmaking' && hud && (
        <MatchmakingOverlay
          hud={hud}
          onEmote={handleEmote}
          onCancel={() => navigate('02_lobby')}
          onDeployNow={() => {
            lockLandscape();
            engineRef.current?.startPlaneDrop(false);
          }}
        />
      )}

      {/* 05 Plane Drop */}
      {activeScreen === '05_plane_drop' && hud && (
        <PlaneDropOverlay
          hud={hud}
          onEject={() => {
            lockLandscape();
            engineRef.current?.ejectFromPlane();
          }}
        />
      )}

      {/* 06 In-Game Combat HUD & 07 2x Scope ADS */}
      {(activeScreen === '06_combat' || activeScreen === '07_scope') && hud && (
        <CombatHud
          hud={hud}
          settings={save.settings}
          onFireDown={() => engineRef.current?.setMobileFire(true)}
          onFireUp={() => engineRef.current?.setMobileFire(false)}
          onToggleScope={() => engineRef.current?.toggleScope()}
          onReload={() => engineRef.current?.startReload()}
          onJump={() => window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space' }))}
          onCrouch={() => engineRef.current?.setStance(hud.stance === 'crouch' ? 'stand' : 'crouch')}
          onProne={() => engineRef.current?.setStance(hud.stance === 'prone' ? 'stand' : 'prone')}
          onWall={() => engineRef.current?.deployTacticalWall()}
          onGrenade={() => engineRef.current?.throwGrenade()}
          onMedkit={() => engineRef.current?.useMedkit()}
          onInteract={() => engineRef.current?.interact()}
          onSwitchSlot={(s) => engineRef.current?.switchSlot(s)}
          onOpenBackpack={() => engineRef.current?.toggleBackpack()}
          onOpenMap={() => engineRef.current?.toggleMap()}
          onTogglePause={() => engineRef.current?.togglePause()}
          onToggleMute={() => handleSettingsChange({ ...save.settings, muted: !save.settings.muted })}
          onMobileMove={(x, y) => engineRef.current?.setMobileMove(x, y)}
          onLookDelta={(dx, dy) => engineRef.current?.lookByDelta(dx, dy)}
        />
      )}

      {/* 08 3-Column Backpack & Loot Modal */}
      {activeScreen === '08_backpack' && hud && (
        <BackpackModal
          hud={hud}
          onClose={() => engineRef.current?.toggleBackpack()}
          onPickup={(id) => engineRef.current?.pickupLootById(id)}
          onSwitchWeapon={(wid) => engineRef.current?.assignWeaponToActiveSlot(wid)}
          onUseMedkit={() => engineRef.current?.useMedkit()}
        />
      )}

      {/* 09 Full Tactical Map Overlay */}
      {activeScreen === '09_map' && hud && (
        <TacticalMapOverlay hud={hud} onClose={() => engineRef.current?.toggleMap()} />
      )}

      {/* 10 Vehicle Driving HUD */}
      {activeScreen === '10_vehicle' && hud && (
        <VehicleHud
          hud={hud}
          onExit={() => engineRef.current?.exitVehicle()}
          onBoost={(b) => engineRef.current?.triggerVehicleBoost(b)}
          onSteer={(th, st) => engineRef.current?.triggerVehicleSteer(th, st)}
          onOpenMap={() => engineRef.current?.toggleMap()}
        />
      )}

      {/* 11 Character Roster */}
      {activeScreen === '11_roster' && (
        <RosterScreen
          save={save}
          onSelectHero={handleSelectHero}
          onUnlockHero={handleUnlockHero}
          onBack={() => navigate('02_lobby')}
          onUploadGlb={(files) => {
            void handleBulkGlbUpload(files, 'hero');
          }}
          glbNote={glbNote}
        />
      )}

      {/* 12 Vault & Emotes */}
      {activeScreen === '12_vault' && hud && (
        <VaultEmotesScreen
          activeEmote={hud.activeEmote}
          onEmote={handleEmote}
          onBack={() => navigate('02_lobby')}
        />
      )}

      {/* 13 Weapons Armory */}
      {activeScreen === '13_armory' && hud && (
        <ArmoryScreen
          equippedWeapons={save.equippedWeapons}
          activeWeaponId={armoryWeaponId}
          activeAnim={hud.activeWeaponInspect}
          onSelectWeapon={handleSelectWeapon}
          onPlayAnim={(a: WeaponAnimId) => engineRef.current?.playShowcaseWeaponAnim(a)}
          onEquipSlot={handleEquipWeapon}
          onBack={() => navigate('02_lobby')}
          onUploadGlb={(files) => {
            void handleBulkGlbUpload(files, 'weapon');
          }}
          glbNote={glbNote}
        />
      )}

      {/* 14 Settings */}
      {activeScreen === '14_settings' && (
        <SettingsModal
          settings={save.settings}
          onChange={handleSettingsChange}
          onClose={() => navigate('02_lobby')}
          onResetSave={handleResetSave}
          customGlbCount={customGlbCount}
          onClearGlbs={() => {
            void engineRef.current?.clearCustomGlbs().then(() => {
              setCustomGlbCount(0);
              setGlbNote('');
            });
          }}
        />
      )}

      {/* 15 #1 Victory / Match Results */}
      {activeScreen === '15_results' && hud?.results && (
        <MatchResultsScreen
          results={hud.results}
          onLobby={() => navigate('02_lobby')}
          onPlayAgain={() => engineRef.current?.startMatchmaking()}
        />
      )}

      {/* Pause Modal inside active match */}
      {hud?.paused && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/60 p-4">
          <div className="espresso-modal rounded-2xl p-6 w-full max-w-sm text-center space-y-4 animate-pop">
            <h2 className="font-display text-4xl font-extrabold uppercase text-[#F5CE7A]">Paused</h2>
            <p className="text-xs text-[#FDF3D5]/75">
              Alive: {hud.alive} · Kills: {hud.kills} · {WEAPON_MAP[hud.weapons[hud.activeSlot].weaponId].name}
            </p>
            <div className="flex flex-col gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => engineRef.current?.resumeGame()}
                className="gold-btn rounded-xl py-3 font-display text-2xl font-extrabold uppercase cursor-pointer"
              >
                Resume
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.startPlaneDrop(true)}
                className="olive-btn rounded-xl py-2.5 font-display text-xl font-bold uppercase cursor-pointer"
              >
                Restart Match
              </button>
              <button
                type="button"
                onClick={() => navigate('02_lobby')}
                className="espresso-panel rounded-xl py-2.5 text-sm font-bold hover:border-[#CFA055] cursor-pointer"
              >
                Return to Lobby
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Landscape orientation gate on narrow portrait phones */}
      <div className="portrait-rotate-gate fixed inset-0 z-50 bg-[#26160f] items-center justify-center p-6 text-center">
        <div className="espresso-modal rounded-2xl p-6 max-w-xs space-y-3 border border-[#CFA055]/60">
          <div className="font-display text-3xl font-extrabold uppercase text-[#F5CE7A]">Rotate to Landscape</div>
          <p className="text-xs text-[#FDF3D5]/80">
            ISLAND ROYALE is built for 16:9 horizontal gameplay. Please turn your device sideways.
          </p>
        </div>
      </div>
    </div>
  );
}
