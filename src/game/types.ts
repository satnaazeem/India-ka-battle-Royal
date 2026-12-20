export type ScreenId =
  | '01_splash'
  | '02_lobby'
  | '03_mode_select'
  | '04_matchmaking'
  | '05_plane_drop'
  | '06_combat'
  | '07_scope'
  | '08_backpack'
  | '09_map'
  | '10_vehicle'
  | '11_roster'
  | '12_vault'
  | '13_armory'
  | '14_settings'
  | '15_results';

export type GameModeId = 'br' | 'clash' | 'ranked' | 'training';
export type TeamSizeId = 'solo' | 'duo' | 'squad';
export type EmoteId = 'Idle' | 'Walk' | 'Talk' | 'Wave';
export type WeaponAnimId = 'Idle' | 'Shoot' | 'Reload' | 'Inspect';
export type WeaponId = 'ak47' | 'mp40' | 'm1887' | 'awm' | 'desert_eagle';
export type StanceId = 'stand' | 'crouch' | 'prone';

export interface CharacterDef {
  id: string;
  glbFile: string;
  name: string;
  codename: string;
  role: string;
  cost: number;
  bio: string;
  skinHex: string;
  hairHex: string;
  topHex: string;
  topAccentHex: string;
  bottomHex: string;
  shoeHex: string;
  accessory: 'cap' | 'collar' | 'lapel' | 'stripes' | 'scarf' | 'pocket' | 'jacket' | 'knit';
}

export interface WeaponDef {
  id: WeaponId;
  glbFile: string;
  name: string;
  category: 'AR' | 'SMG' | 'Shotgun' | 'Sniper' | 'Pistol';
  damage: number;
  magSize: number;
  reserveStart: number;
  fireRate: number; // shots per second
  reloadTime: number; // seconds
  range: number;
  spread: number;
  pellets: number;
  recoil: number;
  zoomFov: number;
  colorBody: string;
  colorAccent: string;
  stats: {
    damage: number;
    fireRate: number;
    range: number;
    accuracy: number;
    mobility: number;
  };
}

export interface GameModeDef {
  id: GameModeId;
  name: string;
  subtitle: string;
  bots: number;
  zoneDuration: number;
  mapLabel: string;
}

export interface IslandLandmark {
  id: string;
  name: string;
  x: number;
  z: number;
  tier: 'High Loot' | 'Mid Loot' | 'Coastal';
}

export interface LootItem {
  id: string;
  kind: 'weapon' | 'ammo' | 'medkit' | 'shield' | 'grenade' | 'coins';
  label: string;
  weaponId?: WeaponId;
  amount: number;
  x: number;
  y: number;
  z: number;
  picked: boolean;
}

export interface WeaponSlotState {
  weaponId: WeaponId;
  mag: number;
  reserve: number;
}

export interface SafeZoneState {
  phase: number;
  centerX: number;
  centerZ: number;
  radius: number;
  targetCenterX: number;
  targetCenterZ: number;
  targetRadius: number;
  timer: number;
  shrinking: boolean;
  damagePerSec: number;
}

export interface HudSettings {
  mouseSensitivity: number; // 0.3 - 2.0
  scopeSensitivity: number; // 0.2 - 1.5
  volume: number; // 0 - 1
  muted: boolean;
  autoPickup: boolean;
  showDamageNumbers: boolean;
  showFpsPing: boolean;
  mobileControls: boolean;
  invertY: boolean;
  hudScale: number; // 0.85 - 1.15
  customHudOffset: {
    fireX: number;
    fireY: number;
    joyX: number;
    joyY: number;
  };
}

export interface PlayerSaveData {
  playerName: string;
  coins: number;
  gems: number;
  level: number;
  xp: number;
  selectedCharacterId: string;
  unlockedCharacterIds: string[];
  equippedWeapons: [WeaponId, WeaponId];
  favoriteEmote: EmoteId;
  wins: number;
  totalKills: number;
  matchesPlayed: number;
  selectedMode: GameModeId;
  selectedTeam: TeamSizeId;
  settings: HudSettings;
}

export interface MatchResultSummary {
  victory: boolean;
  rank: number;
  totalPlayers: number;
  kills: number;
  damageDealt: number;
  survivalSeconds: number;
  lootCollected: number;
  coinsEarned: number;
  xpEarned: number;
  modeName: string;
  teamLabel: string;
  characterId: string;
  weaponUsed: WeaponId;
}

export interface MinimapDot {
  x: number;
  z: number;
  kind: 'bot' | 'crate' | 'jeep' | 'loot';
}

export interface DamageIndicator {
  id: number;
  value: number;
  crit: boolean;
  age: number;
}

export interface KillFeedEntry {
  id: number;
  killer: string;
  victim: string;
  weapon: string;
  isPlayer: boolean;
}

export interface HudSnapshot {
  screen: ScreenId;
  hp: number;
  maxHp: number;
  shield: number;
  maxShield: number;
  alive: number;
  totalPlayers: number;
  kills: number;
  damageDealt: number;
  pingMs: number;
  yawDeg: number;
  playerX: number;
  playerY: number;
  playerZ: number;
  altitude: number;
  planeProgress: number;
  planeCanEject: boolean;
  inParachute: boolean;
  inVehicle: boolean;
  vehicleSpeedKmh: number;
  vehicleFuel: number;
  vehicleHp: number;
  vehicleBoost: number;
  stance: StanceId;
  scoped: boolean;
  reloading: boolean;
  reloadProgress: number;
  activeSlot: 0 | 1;
  weapons: [WeaponSlotState, WeaponSlotState];
  medkits: number;
  grenades: number;
  walls: number;
  safeZone: SafeZoneState;
  inStorm: boolean;
  nearbyLoot: LootItem[];
  nearbyVehicle: boolean;
  backpackItems: { id: string; label: string; kind: LootItem['kind']; count: number; weaponId?: WeaponId }[];
  minimapDots: MinimapDot[];
  killFeed: KillFeedEntry[];
  hitMarkerTimer: number;
  hitMarkerCrit: boolean;
  hurtFlash: number;
  damagePopup: DamageIndicator | null;
  paused: boolean;
  pointerLocked: boolean;
  matchTime: number;
  activeEmote: EmoteId;
  results: MatchResultSummary | null;
  planePath: { startX: number; startZ: number; endX: number; endZ: number };
  announcement: string;
  matchmakingTimer: number;
  matchmakingPlayers: number;
  activeWeaponInspect: WeaponAnimId;
}
