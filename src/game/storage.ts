import type { HudSettings, PlayerSaveData } from './types';

const STORAGE_KEY = 'island_royale_save_v1';

export const DEFAULT_SETTINGS: HudSettings = {
  mouseSensitivity: 1.0,
  scopeSensitivity: 0.65,
  volume: 0.72,
  muted: false,
  autoPickup: true,
  showDamageNumbers: true,
  showFpsPing: true,
  mobileControls: false,
  invertY: false,
  hudScale: 1.0,
  customHudOffset: {
    fireX: 0,
    fireY: 0,
    joyX: 0,
    joyY: 0,
  },
};

export const DEFAULT_SAVE: PlayerSaveData = {
  playerName: 'Commander',
  coins: 1250,
  gems: 180,
  level: 12,
  xp: 420,
  selectedCharacterId: 'hero_boy',
  unlockedCharacterIds: ['hero_boy', 'avatar_01', 'avatar_02', 'avatar_03'],
  equippedWeapons: ['ak47', 'm1887'],
  favoriteEmote: 'Wave',
  wins: 3,
  totalKills: 24,
  matchesPlayed: 8,
  selectedMode: 'br',
  selectedTeam: 'solo',
  settings: DEFAULT_SETTINGS,
};

export function loadSaveData(): PlayerSaveData {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return cloneDefault();
    const parsed = JSON.parse(raw) as Partial<PlayerSaveData>;
    return {
      ...DEFAULT_SAVE,
      ...parsed,
      unlockedCharacterIds: Array.isArray(parsed.unlockedCharacterIds) && parsed.unlockedCharacterIds.length > 0
        ? Array.from(new Set(['hero_boy', 'avatar_01', ...parsed.unlockedCharacterIds]))
        : [...DEFAULT_SAVE.unlockedCharacterIds],
      equippedWeapons: Array.isArray(parsed.equippedWeapons) && parsed.equippedWeapons.length === 2
        ? [parsed.equippedWeapons[0], parsed.equippedWeapons[1]]
        : [...DEFAULT_SAVE.equippedWeapons],
      settings: {
        ...DEFAULT_SETTINGS,
        ...(parsed.settings ?? {}),
        customHudOffset: {
          ...DEFAULT_SETTINGS.customHudOffset,
          ...(parsed.settings?.customHudOffset ?? {}),
        },
      },
    };
  } catch {
    return cloneDefault();
  }
}

export function persistSaveData(data: PlayerSaveData): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage quota errors in private browsing
  }
}

function cloneDefault(): PlayerSaveData {
  return {
    ...DEFAULT_SAVE,
    unlockedCharacterIds: [...DEFAULT_SAVE.unlockedCharacterIds],
    equippedWeapons: [...DEFAULT_SAVE.equippedWeapons],
    settings: {
      ...DEFAULT_SETTINGS,
      customHudOffset: { ...DEFAULT_SETTINGS.customHudOffset },
    },
  };
}
