import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  BOT_NAMES,
  CHARACTERS,
  GAME_MODES,
  ISLAND_RADIUS,
  MAX_HP,
  MAX_SHIELD,
  WEAPON_MAP,
  WEAPONS,
  getCharacterById,
} from './catalog';
import { audio } from './audio';
import { buildTropicalIsland, type BuiltIsland } from './island';
import {
  clearAllGlbBuffers,
  loadAllGlbBuffers,
  saveGlbBuffer,
} from './glbStore';
import {
  buildCharacterRig,
  buildDropPlane,
  buildTacticalWall,
  buildWeaponRig,
  parseGlbBuffer,
  type AnimatedRig,
} from './models';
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
  type CircleCollider,
} from './simulation';
import type {
  DamageIndicator,
  EmoteId,
  GameModeId,
  HudSettings,
  HudSnapshot,
  KillFeedEntry,
  LootItem,
  MatchResultSummary,
  MinimapDot,
  SafeZoneState,
  ScreenId,
  StanceId,
  TeamSizeId,
  WeaponAnimId,
  WeaponId,
  WeaponSlotState,
} from './types';

type BotPolicy = 'zone_runner' | 'flanker' | 'marksman';

interface BotActor {
  id: string;
  name: string;
  rig: AnimatedRig<EmoteId>;
  weaponId: WeaponId;
  policy: BotPolicy;
  x: number;
  y: number;
  z: number;
  yaw: number;
  hp: number;
  shield: number;
  alive: boolean;
  koTimer: number;
  fireCooldown: number;
  wanderTimer: number;
  wanderAngle: number;
  hitFlash: number;
  strafeDir: number;
}

interface JeepActor {
  id: string;
  mesh: THREE.Group;
  x: number;
  y: number;
  z: number;
  yaw: number;
  speed: number;
  fuel: number;
  hp: number;
  boost: number;
}

interface TracerLine {
  mesh: THREE.Mesh;
  life: number;
  maxLife: number;
}

interface Particle {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  scale: number;
  color: THREE.Color;
}

const _vecA = new THREE.Vector3();
const _vecB = new THREE.Vector3();
const _vecC = new THREE.Vector3();
const _mat4 = new THREE.Matrix4();
const _quat = new THREE.Quaternion();
const _euler = new THREE.Euler();

export class IslandRoyaleEngine {
  private container: HTMLElement;
  private onHudUpdate: (snap: HudSnapshot) => void;
  private onMatchEnd: (summary: MatchResultSummary) => void;

  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private isSoftwareGl: boolean;
  private island: BuiltIsland;

  private pedestalGroup: THREE.Group;
  private pedestalHero: AnimatedRig<EmoteId> | null = null;
  private pedestalWeapon: AnimatedRig<WeaponAnimId> | null = null;
  private pedestalRotY = 0;
  private pedestalDragActive = false;
  private pedestalDragX = 0;

  private playerRig: AnimatedRig<EmoteId>;
  private viewWeaponRig: AnimatedRig<WeaponAnimId>;
  private dropPlane: THREE.Group;
  private parachuteMesh: THREE.Mesh;

  private bots: BotActor[] = [];
  private lootItems: LootItem[] = [];
  private lootMeshes = new Map<string, THREE.Group>();
  private jeeps: JeepActor[] = [];
  private placedWalls: { mesh: THREE.Group; collider: CircleCollider }[] = [];
  private tracers: TracerLine[] = [];

  // Instanced particle pool (zero GC in render loop)
  private readonly MAX_PARTICLES = 180;
  private particlePool: Particle[] = [];
  private particleMesh: THREE.InstancedMesh;

  // Game state
  private screen: ScreenId = '01_splash';
  private paused = false;
  private selectedCharacterId = 'hero_boy';
  private selectedWeaponId: WeaponId = 'ak47';
  private selectedMode: GameModeId = 'br';
  private selectedTeam: TeamSizeId = 'solo';
  private settings: HudSettings;
  private activeEmote: EmoteId = 'Idle';
  private activeWeaponInspect: WeaponAnimId = 'Idle';

  private hp = MAX_HP;
  private shield = MAX_SHIELD;
  private kills = 0;
  private damageDealt = 0;
  private lootCollected = 0;
  private totalPlayers = 20;
  private matchTime = 0;
  private announcement = '';
  private announcementTimer = 0;

  private matchmakingTimer = 4.0;
  private matchmakingPlayers = 14;

  // Player kinematics
  private playerX = 0;
  private playerY = 3;
  private playerZ = 18;
  private playerVy = 0;
  private playerYaw = 0; // 0 looks toward -Z (Watchtower!)
  private playerPitch = -0.06;
  private onGround = true;
  private stance: StanceId = 'stand';
  private scoped = false;
  private inParachute = false;
  private activeVehicle: JeepActor | null = null;
  private stepTimer = 0;

  // Plane drop
  private planeProgress = 0;
  private planePath = { startX: -120, startZ: 58, endX: 120, endZ: -58 };

  // Weapons & inventory
  private activeSlot: 0 | 1 = 0;
  private weapons: [WeaponSlotState, WeaponSlotState] = [
    { weaponId: 'ak47', mag: 30, reserve: 120 },
    { weaponId: 'm1887', mag: 2, reserve: 24 },
  ];
  private fireCooldown = 0;
  private reloadTimer = 0;
  private reloadDuration = 1.9;
  private medkits = 3;
  private grenades = 2;
  private walls = 4;

  // Safe zone
  private safeZone: SafeZoneState = createInitialSafeZone(28);
  private zoneBaseDuration = 28;
  private inStorm = false;

  // Juice & feedback
  private hitstopTimer = 0;
  private trauma = 0;
  private hitMarkerTimer = 0;
  private hitMarkerCrit = false;
  private hurtFlash = 0;
  private damagePopup: DamageIndicator | null = null;
  private popupSeq = 1;
  private killFeed: KillFeedEntry[] = [];
  private feedSeq = 1;
  private results: MatchResultSummary | null = null;
  private pingMs = 24;

  // Inputs
  private keys = new Set<string>();
  private mouseDown = false;
  private pointerLocked = false;
  private dragLookActive = false;
  private lookPointerId: number | null = null;
  private pointerDownX = 0;
  private pointerDownY = 0;
  private pointerMoved = false;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private mobileMove = { x: 0, y: 0 };
  private mobileFiring = false;

  // Custom persisted GLB overrides keyed by filename (lowercase)
  private customGlbBuffers: Record<string, ArrayBuffer> = {};
  private glbGen = 0;

  // Loop
  private frameId = 0;
  private disposed = false;
  private lastTime = 0;
  private elapsed = 0;
  private hudEmitAccum = 0;
  private resizeObserver: ResizeObserver;
  private muzzleLight: THREE.PointLight;
  private muzzleFlashTimer = 0;

  // Shared tracer geo
  private tracerGeo = new THREE.BoxGeometry(0.06, 0.06, 1);

  constructor(opts: {
    container: HTMLElement;
    initialCharacterId: string;
    equippedWeapons: [WeaponId, WeaponId];
    settings: HudSettings;
    onHudUpdate: (snap: HudSnapshot) => void;
    onMatchEnd: (summary: MatchResultSummary) => void;
  }) {
    this.container = opts.container;
    this.selectedCharacterId = opts.initialCharacterId;
    this.selectedWeaponId = opts.equippedWeapons[0];
    this.weapons = [
      {
        weaponId: opts.equippedWeapons[0],
        mag: WEAPON_MAP[opts.equippedWeapons[0]].magSize,
        reserve: WEAPON_MAP[opts.equippedWeapons[0]].reserveStart,
      },
      {
        weaponId: opts.equippedWeapons[1],
        mag: WEAPON_MAP[opts.equippedWeapons[1]].magSize,
        reserve: WEAPON_MAP[opts.equippedWeapons[1]].reserveStart,
      },
    ];
    this.settings = { ...opts.settings };
    audio.setConfig(this.settings.volume, this.settings.muted);
    this.onHudUpdate = opts.onHudUpdate;
    this.onMatchEnd = opts.onMatchEnd;

    // Detect software WebGL strictly for rendering cost (never changing scene content)
    this.isSoftwareGl = (() => {
      const probe = document.createElement('canvas');
      const gl = probe.getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.94;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.touchAction = 'none';
    this.renderer.domElement.setAttribute('data-testid', 'island-canvas');
    this.container.appendChild(this.renderer.domElement);

    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h, false);

    // Sunlit tropical sky & horizon fog
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#8AC8DE');
    this.scene.fog = new THREE.Fog('#A8D7E6', 78, 240);

    this.camera = new THREE.PerspectiveCamera(62, w / Math.max(1, h), 0.12, 420);

    // Studio RoomEnvironment PBR reflections (moderate intensity so matte grass stays rich)
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.55;
    pmrem.dispose();

    // Balanced warm tropical sun + cool sky/ground HemisphereLight fill
    const hemi = new THREE.HemisphereLight('#C6EBFA', '#42301B', 0.58);
    this.scene.add(hemi);

    const sun = new THREE.DirectionalLight('#FFE6B3', 1.48);
    sun.position.set(62, 78, 48);
    if (!this.isSoftwareGl) {
      sun.castShadow = true;
      sun.shadow.mapSize.set(1024, 1024);
      sun.shadow.camera.near = 10;
      sun.shadow.camera.far = 230;
      const d = 82;
      sun.shadow.camera.left = -d;
      sun.shadow.camera.right = d;
      sun.shadow.camera.top = d;
      sun.shadow.camera.bottom = -d;
      sun.shadow.bias = -0.0005;
      sun.shadow.normalBias = 0.03;
    }
    this.scene.add(sun);

    const rim = new THREE.DirectionalLight('#A2D8E8', 0.45);
    rim.position.set(-55, 36, -65);
    this.scene.add(rim);

    // Muzzle flash point light
    this.muzzleLight = new THREE.PointLight('#FFD275', 0, 12);
    this.scene.add(this.muzzleLight);

    // Build procedural sunlit voxel tropical island
    this.island = buildTropicalIsland(this.renderer.capabilities.getMaxAnisotropy(), this.isSoftwareGl);
    this.scene.add(this.island.group);

    // Hook up jeeps
    this.jeeps = this.island.jeepMeshes.map((j) => ({
      id: j.id,
      mesh: j.mesh,
      x: j.x,
      y: j.y,
      z: j.z,
      yaw: j.yaw,
      speed: 0,
      fuel: 100,
      hp: 100,
      boost: 100,
    }));

    // Build Lobby / Roster / Vault / Armory 3D showcase pedestal
    this.pedestalGroup = new THREE.Group();
    const pedBase = new THREE.Mesh(
      new THREE.CylinderGeometry(1.62, 1.92, 0.85, 32),
      new THREE.MeshStandardMaterial({ color: '#2F1910', roughness: 0.45, metalness: 0.28 })
    );
    pedBase.position.y = -0.04;
    pedBase.receiveShadow = true;
    this.pedestalGroup.add(pedBase);
    const pedRim = new THREE.Mesh(
      new THREE.TorusGeometry(1.63, 0.068, 12, 36),
      new THREE.MeshStandardMaterial({ color: '#CFA055', roughness: 0.24, metalness: 0.85 })
    );
    pedRim.rotation.x = Math.PI / 2;
    pedRim.position.y = 0.4;
    this.pedestalGroup.add(pedRim);
    const pedTop = new THREE.Mesh(
      new THREE.CylinderGeometry(1.58, 1.58, 0.05, 32),
      new THREE.MeshStandardMaterial({ color: '#48771A', roughness: 0.78, metalness: 0.05 })
    );
    pedTop.position.y = 0.39;
    this.pedestalGroup.add(pedTop);
    const pedPosY = groundHeightAt(4.5, 16) + 0.34;
    this.pedestalGroup.position.set(4.5, pedPosY, 16);
    this.pedestalGroup.visible = false;
    this.scene.add(this.pedestalGroup);

    // Build Player rig & attached viewmodel weapon
    this.playerRig = buildCharacterRig(getCharacterById(this.selectedCharacterId), !this.isSoftwareGl);
    this.scene.add(this.playerRig.root);

    this.viewWeaponRig = buildWeaponRig(this.weapons[0].weaponId, false);
    this.scene.add(this.viewWeaponRig.root);

    // Build Drop Plane & Parachute
    this.dropPlane = buildDropPlane();
    this.dropPlane.visible = false;
    this.scene.add(this.dropPlane);

    this.parachuteMesh = new THREE.Mesh(
      new THREE.SphereGeometry(2.6, 14, 9, 0, Math.PI * 2, 0, Math.PI * 0.55),
      new THREE.MeshStandardMaterial({ color: '#CFA055', roughness: 0.62, side: THREE.DoubleSide })
    );
    const cordMat = new THREE.MeshBasicMaterial({ color: '#FDF3D5' });
    for (const [cx, cz] of [
      [-1.7, -1.1],
      [1.7, -1.1],
      [-1.7, 1.1],
      [1.7, 1.1],
    ] as const) {
      const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 2.35, 4), cordMat);
      cord.position.set(cx * 0.5, -0.78, cz * 0.5);
      cord.rotation.z = cx > 0 ? 0.5 : -0.5;
      cord.rotation.x = cz > 0 ? -0.35 : 0.35;
      this.parachuteMesh.add(cord);
    }
    this.parachuteMesh.visible = false;
    this.scene.add(this.parachuteMesh);

    // Build pooled particle mesh
    const pGeo = new THREE.BoxGeometry(0.18, 0.18, 0.18);
    const pMat = new THREE.MeshBasicMaterial({ color: '#FFFFFF' });
    this.particleMesh = new THREE.InstancedMesh(pGeo, pMat, this.MAX_PARTICLES);
    this.particleMesh.frustumCulled = false;
    this.particleMesh.count = 0;
    this.scene.add(this.particleMesh);
    for (let i = 0; i < this.MAX_PARTICLES; i++) {
      this.particlePool.push({
        x: 0,
        y: -100,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 1,
        scale: 1,
        color: new THREE.Color('#CFA055'),
      });
    }

    this.rebuildPedestalHero(this.selectedCharacterId, 'Idle');
    this.rebuildPedestalWeapon(this.selectedWeaponId);
    void this.hydrateStoredGlbs();

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(this.container);
    this.bindEvents();

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.lastTime = performance.now();
    this.emitHud();
    this.tick();
  }

  private bindEvents(): void {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
    document.addEventListener('visibilitychange', this.onBlur);
    document.addEventListener('pointerlockchange', this.onPointerLockChange);
    const dom = this.renderer.domElement;
    dom.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    window.addEventListener('pointercancel', this.onPointerUp);
    dom.addEventListener('contextmenu', this.onContextMenu);
  }

  private unbindEvents(): void {
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
    document.removeEventListener('visibilitychange', this.onBlur);
    document.removeEventListener('pointerlockchange', this.onPointerLockChange);
    const dom = this.renderer.domElement;
    dom.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('pointercancel', this.onPointerUp);
    dom.removeEventListener('contextmenu', this.onContextMenu);
  }

  private handleResize(): void {
    if (this.disposed) return;
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = w / Math.max(1, h);
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
  }

  private onBlur = (): void => {
    this.keys.clear();
    this.mouseDown = false;
    this.mobileFiring = false;
    this.dragLookActive = false;
    this.lookPointerId = null;
    this.pedestalDragActive = false;
  };

  private onPointerLockChange = (): void => {
    this.pointerLocked = document.pointerLockElement === this.renderer.domElement;
    this.emitHud();
  };

  private onContextMenu = (e: MouseEvent): void => {
    e.preventDefault();
  };

  public lookByDelta(dx: number, dy: number): void {
    if (!this.isCombatScreen() || this.paused) return;
    const sens = (this.scoped ? this.settings.scopeSensitivity : this.settings.mouseSensitivity) * 0.0042;
    const inv = this.settings.invertY ? -1 : 1;
    this.playerYaw -= dx * sens;
    this.playerPitch = Math.max(-0.85, Math.min(0.75, this.playerPitch - dy * sens * inv));
  }

  public togglePointerLock(): void {
    if (document.pointerLockElement === this.renderer.domElement) {
      document.exitPointerLock?.();
      return;
    }
    try {
      const promise = this.renderer.domElement.requestPointerLock?.() as unknown as Promise<void> | undefined;
      promise?.catch?.(() => {});
    } catch {
      // Embedded iframe or browser denied pointer lock; drag-look remains active
    }
  }

  private onPointerDown = (e: PointerEvent): void => {
    audio.unlock();
    if (this.isPedestalScreen()) {
      this.pedestalDragActive = true;
      this.pedestalDragX = e.clientX;
      return;
    }
    if (!this.isCombatScreen() || this.paused) return;

    if (e.button === 2) {
      this.toggleScope();
      return;
    }

    if (e.button === 0 || e.pointerType === 'touch') {
      this.dragLookActive = true;
      this.lookPointerId = e.pointerId;
      this.pointerDownX = e.clientX;
      this.pointerDownY = e.clientY;
      this.pointerMoved = false;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
      if (this.pointerLocked) {
        this.mouseDown = true;
        if (!this.activeVehicle && !this.inParachute) {
          this.tryFirePlayer();
        }
      }
    }
  };

  private onPointerMove = (e: PointerEvent): void => {
    if (this.pedestalDragActive && this.isPedestalScreen()) {
      const dx = e.clientX - this.pedestalDragX;
      this.pedestalDragX = e.clientX;
      this.pedestalRotY += dx * 0.011;
      return;
    }
    if (!this.isCombatScreen() || this.paused) return;

    if (this.pointerLocked) {
      const sens = (this.scoped ? this.settings.scopeSensitivity : this.settings.mouseSensitivity) * 0.0028;
      const inv = this.settings.invertY ? -1 : 1;
      this.playerYaw -= e.movementX * sens;
      this.playerPitch = Math.max(-0.85, Math.min(0.75, this.playerPitch - e.movementY * sens * inv));
    } else if (this.dragLookActive && (this.lookPointerId === null || e.pointerId === this.lookPointerId)) {
      const dx = e.clientX - this.lastPointerX;
      const dy = e.clientY - this.lastPointerY;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
      if (Math.hypot(e.clientX - this.pointerDownX, e.clientY - this.pointerDownY) > 6) {
        this.pointerMoved = true;
      }
      this.lookByDelta(dx * 1.15, dy * 1.08);
    }
  };

  private onPointerUp = (e: PointerEvent): void => {
    if (
      this.dragLookActive &&
      !this.pointerLocked &&
      !this.pointerMoved &&
      e.button === 0 &&
      e.pointerType !== 'touch' &&
      this.isCombatScreen() &&
      !this.paused &&
      !this.activeVehicle &&
      !this.inParachute &&
      (this.lookPointerId === null || e.pointerId === this.lookPointerId)
    ) {
      this.tryFirePlayer();
    }
    this.mouseDown = false;
    if (this.lookPointerId === null || e.pointerId === this.lookPointerId) {
      this.dragLookActive = false;
      this.lookPointerId = null;
    }
    this.pedestalDragActive = false;
  };

  private onKeyDown = (e: KeyboardEvent): void => {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
    const code = e.code;

    if (this.screen === '05_plane_drop' && (code === 'Space' || code === 'KeyF' || code === 'Enter')) {
      e.preventDefault();
      this.ejectFromPlane();
      return;
    }

    if (code === 'Escape' || code === 'KeyP') {
      if (this.screen === '08_backpack' || this.screen === '09_map') {
        this.setScreen(this.activeVehicle ? '10_vehicle' : this.scoped ? '07_scope' : '06_combat');
        return;
      }
      if (this.isCombatScreen() || this.screen === '10_vehicle') {
        this.togglePause();
        return;
      }
    }

    if (this.paused) return;

    if (this.isCombatScreen() || this.screen === '10_vehicle' || this.screen === '08_backpack' || this.screen === '09_map') {
      if (code === 'Tab') {
        e.preventDefault();
        this.toggleBackpack();
        return;
      }
      if (code === 'KeyM') {
        e.preventDefault();
        this.toggleMap();
        return;
      }
      if (code === 'KeyF') {
        this.interact();
        return;
      }
    }

    if (!this.isCombatScreen() && this.screen !== '10_vehicle') return;

    this.keys.add(code);

    if (code === 'Space' && !this.activeVehicle && this.onGround && !this.inParachute) {
      e.preventDefault();
      this.playerVy = 8.4;
      this.onGround = false;
      this.stance = 'stand';
    } else if (code === 'KeyR') {
      this.startReload();
    } else if (code === 'KeyC') {
      this.setStance(this.stance === 'crouch' ? 'stand' : 'crouch');
    } else if (code === 'KeyZ') {
      this.setStance(this.stance === 'prone' ? 'stand' : 'prone');
    } else if (code === 'KeyQ') {
      this.deployTacticalWall();
    } else if (code === 'KeyG') {
      this.throwGrenade();
    } else if (code === 'KeyH') {
      this.useMedkit();
    } else if (code === 'Digit1') {
      this.switchSlot(0);
    } else if (code === 'Digit2') {
      this.switchSlot(1);
    } else if (code === 'Digit3') {
      this.assignWeaponToActiveSlot('m1887');
    } else if (code === 'Digit4') {
      this.assignWeaponToActiveSlot('awm');
    } else if (code === 'Digit5') {
      this.assignWeaponToActiveSlot('desert_eagle');
    } else if (code === 'KeyV') {
      this.toggleScope();
    } else if (code === 'KeyL') {
      this.togglePointerLock();
    }
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  // --- Public API used by React UI ---

  public setScreen(screen: ScreenId): void {
    this.screen = screen;
    const isMeta = this.isPedestalScreen();
    if (isMeta) {
      document.exitPointerLock?.();
      this.paused = false;
      this.pedestalGroup.visible = screen !== '01_splash';
      this.dropPlane.visible = false;
      this.parachuteMesh.visible = false;
      this.playerRig.root.visible = false;
      this.viewWeaponRig.root.visible = false;
      if (screen === '15_results' && this.results?.victory) {
        this.activeEmote = 'Wave';
        this.pedestalHero?.play('Wave', 0.15);
      } else if (screen === '02_lobby') {
        this.activeEmote = 'Idle';
        this.pedestalHero?.play('Idle', 0.25);
      }
    } else if (screen === '04_matchmaking') {
      this.matchmakingTimer = 3.2;
      this.matchmakingPlayers = 13;
      this.pedestalGroup.visible = true;
      this.playerRig.root.visible = false;
      this.viewWeaponRig.root.visible = false;
    } else if (screen === '05_plane_drop') {
      this.pedestalGroup.visible = false;
      this.playerRig.root.visible = false;
      this.viewWeaponRig.root.visible = false;
      this.dropPlane.visible = true;
    } else {
      this.pedestalGroup.visible = false;
      this.dropPlane.visible = this.inParachute;
      this.parachuteMesh.visible = this.inParachute;
      this.viewWeaponRig.root.visible = !this.activeVehicle && !this.inParachute && !this.scoped;
      this.playerRig.root.visible = this.inParachute;
    }
    this.syncBodyDataset();
    this.emitHud();
  }

  private syncBodyDataset(): void {
    const state =
      this.screen === '01_splash'
        ? 'loading'
        : this.screen === '15_results'
          ? 'gameover'
          : this.paused
            ? 'paused'
            : this.isCombatScreen() || this.screen === '05_plane_drop' || this.screen === '08_backpack' || this.screen === '09_map' || this.screen === '10_vehicle'
              ? 'playing'
              : 'title';
    document.body.dataset.state = state;
    document.body.dataset.screen = this.screen;
  }

  public setModeAndTeam(mode: GameModeId, team: TeamSizeId): void {
    this.selectedMode = mode;
    this.selectedTeam = team;
  }

  public selectCharacter(characterId: string): void {
    this.selectedCharacterId = characterId;
    this.rebuildPedestalHero(characterId, this.activeEmote);
    this.rebuildPlayerRig(characterId);
    this.emitHud();
  }

  public setEmote(emote: EmoteId): void {
    this.activeEmote = emote;
    this.pedestalHero?.play(emote, 0.2);
    this.emitHud();
  }

  public selectShowcaseWeapon(weaponId: WeaponId, anim: WeaponAnimId = 'Inspect'): void {
    this.selectedWeaponId = weaponId;
    this.activeWeaponInspect = anim;
    this.rebuildPedestalWeapon(weaponId);
    this.pedestalWeapon?.play(anim, 0.12);
    audio.playClick();
    this.emitHud();
  }

  public playShowcaseWeaponAnim(anim: WeaponAnimId): void {
    this.activeWeaponInspect = anim;
    this.pedestalWeapon?.play(anim, 0.1);
    if (anim === 'Shoot') audio.playGunshot(this.selectedWeaponId, 0.8);
    else if (anim === 'Reload') audio.playReload();
    this.emitHud();
  }

  public setEquippedWeapons(pair: [WeaponId, WeaponId]): void {
    this.weapons = [
      { weaponId: pair[0], mag: WEAPON_MAP[pair[0]].magSize, reserve: WEAPON_MAP[pair[0]].reserveStart },
      { weaponId: pair[1], mag: WEAPON_MAP[pair[1]].magSize, reserve: WEAPON_MAP[pair[1]].reserveStart },
    ];
    this.rebuildViewWeapon();
    this.emitHud();
  }

  public updateSettings(settings: HudSettings): void {
    this.settings = { ...settings };
    audio.setConfig(settings.volume, settings.muted);
    this.emitHud();
  }

  public async loadCustomHeroGlb(file: File): Promise<boolean> {
    const res = await this.importGlbFiles([file]);
    if (res.matched.length > 0) return true;
    try {
      const buf = await file.arrayBuffer();
      const ch = getCharacterById(this.selectedCharacterId);
      const key = ch.glbFile.toLowerCase();
      this.customGlbBuffers[key] = buf;
      void saveGlbBuffer(key, buf).catch(() => {});
      this.glbGen += 1;
      await this.rebuildPedestalHero(this.selectedCharacterId, this.activeEmote);
      await this.rebuildPlayerRig(this.selectedCharacterId);
      this.showAnnouncement(`Loaded ${file.name} as ${ch.name}`);
      return true;
    } catch {
      this.showAnnouncement('Could not parse hero GLB');
      return false;
    }
  }

  public async loadCustomWeaponGlb(file: File): Promise<boolean> {
    const res = await this.importGlbFiles([file]);
    if (res.matched.length > 0) return true;
    try {
      const buf = await file.arrayBuffer();
      const w = WEAPON_MAP[this.selectedWeaponId];
      const key = w.glbFile.toLowerCase();
      this.customGlbBuffers[key] = buf;
      void saveGlbBuffer(key, buf).catch(() => {});
      this.glbGen += 1;
      await this.rebuildPedestalWeapon(this.selectedWeaponId);
      await this.rebuildViewWeapon();
      this.showAnnouncement(`Loaded ${file.name} as ${w.name}`);
      return true;
    } catch {
      this.showAnnouncement('Could not parse weapon GLB');
      return false;
    }
  }

  public async importGlbFiles(files: FileList | File[]): Promise<{ matched: string[]; unmatched: string[] }> {
    const matched: string[] = [];
    const unmatched: string[] = [];
    const knownFiles = new Set<string>([
      ...CHARACTERS.map((c) => c.glbFile.toLowerCase()),
      ...WEAPONS.map((w) => w.glbFile.toLowerCase()),
    ]);

    for (const file of Array.from(files)) {
      const low = file.name.toLowerCase();
      if (!knownFiles.has(low)) {
        unmatched.push(file.name);
        continue;
      }
      try {
        const buf = await file.arrayBuffer();
        this.customGlbBuffers[low] = buf;
        await saveGlbBuffer(low, buf).catch(() => {});
        matched.push(file.name);
      } catch {
        unmatched.push(file.name);
      }
    }

    if (matched.length > 0) {
      this.glbGen += 1;
      await this.rebuildPedestalHero(this.selectedCharacterId, this.activeEmote);
      await this.rebuildPlayerRig(this.selectedCharacterId);
      await this.rebuildPedestalWeapon(this.selectedWeaponId);
      await this.rebuildViewWeapon();
      this.showAnnouncement(`Loaded ${matched.length} custom GLB model${matched.length === 1 ? '' : 's'}`);
    }
    return { matched, unmatched };
  }

  public async clearCustomGlbs(): Promise<void> {
    this.customGlbBuffers = {};
    this.glbGen += 1;
    await clearAllGlbBuffers().catch(() => {});
    this.rebuildPedestalHero(this.selectedCharacterId, this.activeEmote);
    this.rebuildPlayerRig(this.selectedCharacterId);
    this.rebuildPedestalWeapon(this.selectedWeaponId);
    this.rebuildViewWeapon();
    this.showAnnouncement('Reset to default built-in models');
  }

  public getCustomGlbCount(): number {
    return Object.keys(this.customGlbBuffers).length;
  }

  private async hydrateStoredGlbs(): Promise<void> {
    try {
      const stored = await loadAllGlbBuffers();
      const entries = Object.entries(stored);
      if (entries.length === 0 || this.disposed) return;
      for (const [k, buf] of entries) {
        this.customGlbBuffers[k.toLowerCase()] = buf;
      }
      this.glbGen += 1;
      this.rebuildPedestalHero(this.selectedCharacterId, this.activeEmote);
      this.rebuildPlayerRig(this.selectedCharacterId);
      this.rebuildPedestalWeapon(this.selectedWeaponId);
      this.rebuildViewWeapon();
    } catch {
      // IndexedDB unavailable in restricted mode
    }
  }

  public startMatchmaking(): void {
    audio.unlock();
    this.results = null;
    this.paused = false;
    this.setScreen('04_matchmaking');
  }

  public startPlaneDrop(skipToGround = false): void {
    audio.unlock();
    this.prepareMatchEntities();
    if (skipToGround) {
      // Spawn player on an open sandy road facing the central Watchtower landmark!
      this.playerX = 0;
      this.playerZ = 22;
      this.playerY = groundHeightAt(this.playerX, this.playerZ);
      this.playerYaw = 0;
      this.playerPitch = -0.02;
      this.inParachute = false;
      this.onGround = true;
      this.setScreen('06_combat');
      this.showAnnouncement('Drop clear — secure the golden safe zone');
      return;
    }
    this.planeProgress = 0.14;
    this.setScreen('05_plane_drop');
    this.showAnnouncement('Boarded transport — choose your drop point');
  }

  public ejectFromPlane(): void {
    if (this.screen !== '05_plane_drop') return;
    audio.unlock();
    audio.playClick();
    const px = THREE.MathUtils.lerp(this.planePath.startX, this.planePath.endX, this.planeProgress);
    const pz = THREE.MathUtils.lerp(this.planePath.startZ, this.planePath.endZ, this.planeProgress);
    const heading = Math.atan2(this.planePath.endX - this.planePath.startX, this.planePath.endZ - this.planePath.startZ);
    const dirX = Math.sin(heading);
    const dirZ = Math.cos(heading);
    // Drop slightly behind & below the plane's tail so the plane flies visibly ahead overhead
    const rawX = px - dirX * 9;
    const rawZ = pz - dirZ * 9;
    const d = Math.hypot(rawX, rawZ);
    const clampScale = d > 62 ? 62 / d : 1;
    const safeSpot = resolveCircleCollisions(rawX * clampScale, rawZ * clampScale, 1.4, this.island.colliders);
    this.playerX = safeSpot.x;
    this.playerZ = safeSpot.z;
    this.playerY = 46;
    this.playerVy = -8.2;
    this.playerYaw = heading + Math.PI;
    this.playerPitch = -0.25;
    this.inParachute = true;
    this.onGround = false;
    this.scoped = false;
    this.dropPlane.visible = true;
    this.parachuteMesh.visible = true;
    this.playerRig.root.visible = true;
    this.playerRig.play('Walk', 0.15);
    this.viewWeaponRig.root.visible = false;
    // Immediately snap camera behind the hero on eject so there is zero frame clipping the wing
    this.camera.position.set(this.playerX - dirX * 8.5, this.playerY + 3.6, this.playerZ - dirZ * 8.5);
    this.camera.lookAt(this.playerX + dirX * 4, this.playerY + 1.8, this.playerZ + dirZ * 4);
    this.setScreen('06_combat');
    this.showAnnouncement('Ejected from plane — steer with joystick or WASD');
  }

  public togglePause(): void {
    if (!this.isCombatScreen() && this.screen !== '10_vehicle') return;
    this.paused = !this.paused;
    if (this.paused) {
      document.exitPointerLock?.();
      this.keys.clear();
      this.mouseDown = false;
    }
    this.syncBodyDataset();
    this.emitHud();
  }

  public resumeGame(): void {
    this.paused = false;
    this.syncBodyDataset();
    this.emitHud();
  }

  public toggleScope(): void {
    if (this.activeVehicle || this.inParachute) return;
    this.scoped = !this.scoped;
    this.viewWeaponRig.root.visible = !this.scoped;
    this.setScreen(this.scoped ? '07_scope' : '06_combat');
  }

  public toggleBackpack(): void {
    if (this.screen === '08_backpack') {
      this.setScreen(this.activeVehicle ? '10_vehicle' : this.scoped ? '07_scope' : '06_combat');
    } else {
      document.exitPointerLock?.();
      this.keys.clear();
      this.mouseDown = false;
      this.setScreen('08_backpack');
    }
  }

  public toggleMap(): void {
    if (this.screen === '09_map') {
      this.setScreen(this.activeVehicle ? '10_vehicle' : this.scoped ? '07_scope' : '06_combat');
    } else {
      document.exitPointerLock?.();
      this.keys.clear();
      this.mouseDown = false;
      this.setScreen('09_map');
    }
  }

  public switchSlot(slot: 0 | 1): void {
    if (this.activeSlot === slot) return;
    this.activeSlot = slot;
    this.reloadTimer = 0;
    this.rebuildViewWeapon();
    audio.playClick();
    this.emitHud();
  }

  public assignWeaponToActiveSlot(weaponId: WeaponId): void {
    const def = WEAPON_MAP[weaponId];
    this.weapons[this.activeSlot] = {
      weaponId,
      mag: def.magSize,
      reserve: def.reserveStart,
    };
    this.reloadTimer = 0;
    this.rebuildViewWeapon();
    audio.playLoot();
    this.showAnnouncement(`Equipped ${def.name}`);
    this.emitHud();
  }

  public startReload(): void {
    const slot = this.weapons[this.activeSlot];
    const def = WEAPON_MAP[slot.weaponId];
    if (this.reloadTimer > 0 || slot.mag >= def.magSize || slot.reserve <= 0) return;
    this.reloadDuration = def.reloadTime;
    this.reloadTimer = def.reloadTime;
    this.viewWeaponRig.play('Reload', 0.08);
    audio.playReload();
    this.emitHud();
  }

  public useMedkit(): void {
    if (this.medkits <= 0 || (this.hp >= MAX_HP && this.shield >= MAX_SHIELD)) return;
    this.medkits -= 1;
    this.hp = healWithMedkit(this.hp, MAX_HP, 80);
    this.shield = rechargeShield(this.shield, MAX_SHIELD, 25);
    audio.playLoot();
    this.showAnnouncement('+80 HP · +25 Shield');
    this.emitHud();
  }

  public throwGrenade(): void {
    if (this.grenades <= 0 || this.activeVehicle || this.inParachute) return;
    this.grenades -= 1;
    audio.playExplosion();
    this.trauma = Math.min(1, this.trauma + 0.55);
    const fx = -Math.sin(this.playerYaw);
    const fz = -Math.cos(this.playerYaw);
    const gx = this.playerX + fx * 15;
    const gz = this.playerZ + fz * 15;
    const gy = groundHeightAt(gx, gz) + 0.6;
    this.spawnBurst(gx, gy, gz, 26, '#FFAA3B', 11);
    this.spawnBurst(gx, gy + 0.3, gz, 12, '#FDF3D5', 6);
    let hits = 0;
    for (const bot of this.bots) {
      if (!bot.alive) continue;
      const d = Math.hypot(bot.x - gx, bot.z - gz);
      if (d < 10.5) {
        const dmg = Math.round(115 * (1 - d / 12));
        this.damageBot(bot, dmg, false, 'Grenade');
        hits++;
      }
    }
    this.showAnnouncement(hits > 0 ? `Grenade hit ${hits} target${hits > 1 ? 's' : ''}!` : 'Frag out!');
    this.emitHud();
  }

  public deployTacticalWall(): void {
    if (this.walls <= 0 || this.activeVehicle || this.inParachute) return;
    this.walls -= 1;
    const fx = -Math.sin(this.playerYaw);
    const fz = -Math.cos(this.playerYaw);
    const wx = this.playerX + fx * 3.6;
    const wz = this.playerZ + fz * 3.6;
    const wy = groundHeightAt(wx, wz) - 0.1;
    const mesh = buildTacticalWall();
    mesh.position.set(wx, wy, wz);
    mesh.rotation.y = this.playerYaw;
    this.scene.add(mesh);
    this.placedWalls.push({ mesh, collider: { x: wx, z: wz, r: 1.9 } });
    this.spawnBurst(wx, wy + 1, wz, 12, '#CFA055', 5);
    audio.playWallDeploy();
    this.showAnnouncement('Tactical Wall deployed');
    this.emitHud();
  }

  public setStance(stance: StanceId): void {
    this.stance = stance;
    this.emitHud();
  }

  public interact(): void {
    if (this.activeVehicle) {
      this.exitVehicle();
      return;
    }
    // Check nearby Jeep
    for (const j of this.jeeps) {
      if (Math.hypot(this.playerX - j.x, this.playerZ - j.z) < 5.2) {
        this.enterVehicle(j);
        return;
      }
    }
    // Check nearby loot
    const nearby = this.getNearbyLoot();
    if (nearby.length > 0) {
      this.pickupLoot(nearby[0]);
    }
  }

  public pickupLootById(id: string): void {
    const item = this.lootItems.find((l) => l.id === id && !l.picked);
    if (item) this.pickupLoot(item);
  }

  public exitVehicle(): void {
    if (!this.activeVehicle) return;
    const j = this.activeVehicle;
    this.playerX = j.x + Math.cos(j.yaw) * 3.1;
    this.playerZ = j.z - Math.sin(j.yaw) * 3.1;
    this.playerY = groundHeightAt(this.playerX, this.playerZ);
    this.activeVehicle = null;
    this.setScreen('06_combat');
  }

  public setMobileMove(x: number, y: number): void {
    this.mobileMove.x = Math.max(-1, Math.min(1, x));
    this.mobileMove.y = Math.max(-1, Math.min(1, y));
  }

  public setMobileFire(down: boolean): void {
    this.mobileFiring = down;
    if (down && !this.activeVehicle && !this.inParachute) {
      audio.unlock();
      this.tryFirePlayer();
    }
  }

  public triggerFireOnce(): void {
    audio.unlock();
    if (!this.activeVehicle && !this.inParachute) this.tryFirePlayer();
  }

  public triggerVehicleBoost(active: boolean): void {
    if (active) this.keys.add('ShiftLeft');
    else this.keys.delete('ShiftLeft');
  }

  public triggerVehicleSteer(throttle: number, steer: number): void {
    if (throttle > 0.2) this.keys.add('KeyW');
    else this.keys.delete('KeyW');
    if (throttle < -0.2) this.keys.add('KeyS');
    else this.keys.delete('KeyS');
    if (steer < -0.2) this.keys.add('KeyA');
    else this.keys.delete('KeyA');
    if (steer > 0.2) this.keys.add('KeyD');
    else this.keys.delete('KeyD');
  }

  // --- Match Setup ---

  private prepareMatchEntities(): void {
    // Clean old bots, loot, walls, tracers
    this.bots.forEach((b) => this.scene.remove(b.rig.root));
    this.bots = [];
    this.lootMeshes.forEach((m) => this.scene.remove(m));
    this.lootMeshes.clear();
    this.lootItems = [];
    this.placedWalls.forEach((w) => this.scene.remove(w.mesh));
    this.placedWalls = [];
    this.tracers.forEach((t) => this.scene.remove(t.mesh));
    this.tracers = [];

    const modeDef = GAME_MODES.find((m) => m.id === this.selectedMode) ?? GAME_MODES[0];
    this.zoneBaseDuration = modeDef.zoneDuration;
    this.safeZone = createInitialSafeZone(this.zoneBaseDuration);
    this.hp = MAX_HP;
    this.shield = MAX_SHIELD;
    this.kills = 0;
    this.damageDealt = 0;
    this.lootCollected = 0;
    this.medkits = 3;
    this.grenades = 2;
    this.walls = 4;
    this.matchTime = 0;
    this.killFeed = [];
    this.damagePopup = null;
    this.hitMarkerTimer = 0;
    this.hurtFlash = 0;
    this.activeVehicle = null;
    this.scoped = false;
    this.stance = 'stand';
    this.activeSlot = 0;
    this.reloadTimer = 0;
    this.weapons = [
      {
        weaponId: this.weapons[0].weaponId,
        mag: WEAPON_MAP[this.weapons[0].weaponId].magSize,
        reserve: WEAPON_MAP[this.weapons[0].weaponId].reserveStart,
      },
      {
        weaponId: this.weapons[1].weaponId,
        mag: WEAPON_MAP[this.weapons[1].weaponId].magSize,
        reserve: WEAPON_MAP[this.weapons[1].weaponId].reserveStart,
      },
    ];
    this.rebuildViewWeapon();

    // Reset jeeps to starting positions
    this.jeeps.forEach((j, idx) => {
      const origin = this.island.jeepMeshes[idx];
      j.x = origin.x;
      j.z = origin.z;
      j.y = groundHeightAt(j.x, j.z);
      j.yaw = origin.yaw;
      j.speed = 0;
      j.fuel = 100;
      j.hp = 100;
      j.boost = 100;
      j.mesh.position.set(j.x, j.y, j.z);
      j.mesh.rotation.y = j.yaw;
    });

    // Spawn smart AI bots around island landmarks
    const botCount = modeDef.bots;
    this.totalPlayers = botCount + 1;
    const policies: BotPolicy[] = ['zone_runner', 'flanker', 'marksman'];
    for (let i = 0; i < botCount; i++) {
      const charDef = CHARACTERS[(i + 1) % CHARACTERS.length];
      const wDef = WEAPONS[i % WEAPONS.length];
      const a = (i / botCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.3;
      const dist = i < 2 ? 22 + Math.random() * 10 : 28 + Math.random() * 52;
      const x = Math.cos(a) * dist;
      const z = Math.sin(a) * dist - 8;
      const y = groundHeightAt(x, z);
      const rig = buildCharacterRig(charDef, false);
      rig.root.position.set(x, y, z);
      rig.play('Walk', 0.1);
      // Attach weapon silhouette to bot hand
      if (rig.weaponSocket) {
        const bw = buildWeaponRig(wDef.id, false);
        bw.root.scale.setScalar(0.85);
        bw.root.rotation.set(0, Math.PI, 0);
        rig.weaponSocket.add(bw.root);
      }
      this.scene.add(rig.root);
      this.bots.push({
        id: `bot_${i}`,
        name: BOT_NAMES[i % BOT_NAMES.length],
        rig,
        weaponId: wDef.id,
        policy: policies[i % policies.length],
        x,
        y,
        z,
        yaw: Math.random() * Math.PI * 2,
        hp: modeDef.id === 'training' ? 95 : 140,
        shield: modeDef.id === 'ranked' ? 60 : 25,
        alive: true,
        koTimer: 0,
        fireCooldown: 1.0 + Math.random() * 1.8,
        wanderTimer: 1 + Math.random() * 3,
        wanderAngle: Math.random() * Math.PI * 2,
        hitFlash: 0,
        strafeDir: Math.random() > 0.5 ? 1 : -1,
      });
    }

    // Spawn loot pickups near supply crates and open paths
    const crateDrops: { kind: LootItem['kind']; label: string; weaponId?: WeaponId; amount: number }[] = [
      { kind: 'weapon', label: 'AWM Sniper', weaponId: 'awm', amount: 1 },
      { kind: 'weapon', label: 'MP40 SMG', weaponId: 'mp40', amount: 1 },
      { kind: 'weapon', label: 'Desert Eagle', weaponId: 'desert_eagle', amount: 1 },
      { kind: 'medkit', label: 'Medkit', amount: 1 },
      { kind: 'shield', label: 'Gold Shield Cell', amount: 50 },
      { kind: 'ammo', label: 'Tactical Ammo Pack', amount: 45 },
      { kind: 'grenade', label: 'Frag Grenade', amount: 2 },
      { kind: 'coins', label: 'Gold Coins', amount: 50 },
    ];
    this.island.crateMeshes.forEach((c, idx) => {
      for (let k = 0; k < 2; k++) {
        const drop = crateDrops[(idx * 2 + k) % crateDrops.length];
        const ang = (k * Math.PI) + idx * 0.7;
        const lx = c.x + Math.cos(ang) * 2.6;
        const lz = c.z + Math.sin(ang) * 2.6;
        this.spawnLoot({
          id: `loot_${idx}_${k}`,
          kind: drop.kind,
          label: drop.label,
          weaponId: drop.weaponId,
          amount: drop.amount,
          x: lx,
          y: groundHeightAt(lx, lz) + 0.45,
          z: lz,
          picked: false,
        });
      }
    });
  }

  private spawnLoot(item: LootItem): void {
    this.lootItems.push(item);
    const g = new THREE.Group();
    const color =
      item.kind === 'weapon'
        ? '#CFA055'
        : item.kind === 'medkit'
          ? '#769D3B'
          : item.kind === 'shield'
            ? '#F5CE7A'
            : item.kind === 'grenade'
              ? '#D96B38'
              : '#FDF3D5';
    const mat = new THREE.MeshStandardMaterial({
      color,
      emissive: color,
      emissiveIntensity: 0.38,
      roughness: 0.32,
      metalness: 0.55,
    });
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.44, 0.62), mat);
    box.castShadow = false;
    g.add(box);
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.42, 0.56, 16),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.55, side: THREE.DoubleSide })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = -0.36;
    g.add(ring);
    g.position.set(item.x, item.y, item.z);
    this.scene.add(g);
    this.lootMeshes.set(item.id, g);
  }

  private pickupLoot(item: LootItem): void {
    if (item.picked) return;
    item.picked = true;
    this.lootCollected += 1;
    const m = this.lootMeshes.get(item.id);
    if (m) {
      this.scene.remove(m);
      this.lootMeshes.delete(item.id);
    }
    if (item.kind === 'weapon' && item.weaponId) {
      const def = WEAPON_MAP[item.weaponId];
      this.weapons[this.activeSlot] = {
        weaponId: item.weaponId,
        mag: def.magSize,
        reserve: def.reserveStart,
      };
      this.rebuildViewWeapon();
      this.showAnnouncement(`Picked up ${def.name}`);
    } else if (item.kind === 'medkit') {
      this.medkits += item.amount;
      this.showAnnouncement(`+${item.amount} Medkit`);
    } else if (item.kind === 'shield') {
      this.shield = rechargeShield(this.shield, MAX_SHIELD, item.amount);
      this.showAnnouncement(`+${item.amount} Shield`);
    } else if (item.kind === 'ammo') {
      this.weapons[0].reserve += item.amount;
      this.weapons[1].reserve += Math.round(item.amount * 0.6);
      this.showAnnouncement(`+${item.amount} Ammo`);
    } else if (item.kind === 'grenade') {
      this.grenades += item.amount;
      this.showAnnouncement(`+${item.amount} Grenade`);
    }
    audio.playLoot();
    this.emitHud();
  }

  private getNearbyLoot(): LootItem[] {
    return this.lootItems.filter(
      (l) => !l.picked && Math.hypot(l.x - this.playerX, l.z - this.playerZ) < 3.6
    );
  }

  private enterVehicle(j: JeepActor): void {
    this.activeVehicle = j;
    this.scoped = false;
    this.viewWeaponRig.root.visible = false;
    this.setScreen('10_vehicle');
    this.showAnnouncement('Tactical Jeep — Shift for Boost · F to Exit');
    audio.playClick();
  }

  private rebuildPedestalHero(characterId: string, emote: EmoteId): void {
    if (this.pedestalHero) {
      this.pedestalGroup.remove(this.pedestalHero.root);
    }
    const ch = getCharacterById(characterId);
    const rig = buildCharacterRig(ch, !this.isSoftwareGl);
    rig.root.position.set(0, 0.42, 0);
    rig.play(emote, 0.05);
    this.pedestalHero = rig;
    this.pedestalGroup.add(rig.root);

    const buf = this.customGlbBuffers[ch.glbFile.toLowerCase()];
    if (buf) {
      const gen = this.glbGen;
      void parseGlbBuffer<EmoteId>(buf, ['Idle', 'Walk', 'Talk', 'Wave'], 1.95)
        .then((custom) => {
          if (this.disposed || this.glbGen !== gen || this.selectedCharacterId !== characterId) return;
          if (this.pedestalHero) this.pedestalGroup.remove(this.pedestalHero.root);
          custom.root.position.set(0, 0.42, 0);
          custom.play(this.activeEmote, 0.05);
          this.pedestalHero = custom;
          this.pedestalGroup.add(custom.root);
        })
        .catch(() => {});
    }
  }

  private rebuildPlayerRig(characterId: string): void {
    const ch = getCharacterById(characterId);
    this.scene.remove(this.playerRig.root);
    this.playerRig = buildCharacterRig(ch, !this.isSoftwareGl);
    this.playerRig.root.visible = this.inParachute;
    this.scene.add(this.playerRig.root);

    const buf = this.customGlbBuffers[ch.glbFile.toLowerCase()];
    if (buf) {
      const gen = this.glbGen;
      void parseGlbBuffer<EmoteId>(buf, ['Idle', 'Walk', 'Talk', 'Wave'], 1.95)
        .then((custom) => {
          if (this.disposed || this.glbGen !== gen || this.selectedCharacterId !== characterId) return;
          this.scene.remove(this.playerRig.root);
          custom.root.visible = this.inParachute;
          this.playerRig = custom;
          this.scene.add(custom.root);
        })
        .catch(() => {});
    }
  }

  private rebuildPedestalWeapon(weaponId: WeaponId): void {
    if (this.pedestalWeapon) {
      this.pedestalGroup.remove(this.pedestalWeapon.root);
    }
    const def = WEAPON_MAP[weaponId];
    const rig = buildWeaponRig(weaponId, !this.isSoftwareGl);
    rig.root.position.set(0, 1.38, 0);
    rig.root.scale.setScalar(1.95);
    rig.root.rotation.y = Math.PI / 2;
    this.pedestalWeapon = rig;
    this.pedestalGroup.add(rig.root);

    const buf = this.customGlbBuffers[def.glbFile.toLowerCase()];
    if (buf) {
      const gen = this.glbGen;
      void parseGlbBuffer<WeaponAnimId>(buf, ['Idle', 'Shoot', 'Reload', 'Inspect'], 0.8)
        .then((custom) => {
          if (this.disposed || this.glbGen !== gen || this.selectedWeaponId !== weaponId) return;
          if (this.pedestalWeapon) this.pedestalGroup.remove(this.pedestalWeapon.root);
          custom.root.position.set(0, 1.38, 0);
          custom.root.scale.setScalar(1.25);
          custom.play(this.activeWeaponInspect, 0.1);
          this.pedestalWeapon = custom;
          this.pedestalGroup.add(custom.root);
        })
        .catch(() => {});
    }
  }

  private rebuildViewWeapon(): void {
    const weaponId = this.weapons[this.activeSlot].weaponId;
    const def = WEAPON_MAP[weaponId];
    this.scene.remove(this.viewWeaponRig.root);
    this.viewWeaponRig = buildWeaponRig(weaponId, false);
    this.viewWeaponRig.root.scale.setScalar(0.45);
    this.viewWeaponRig.root.visible = this.isCombatScreen() && !this.scoped && !this.activeVehicle && !this.inParachute;
    this.scene.add(this.viewWeaponRig.root);

    const buf = this.customGlbBuffers[def.glbFile.toLowerCase()];
    if (buf) {
      const gen = this.glbGen;
      void parseGlbBuffer<WeaponAnimId>(buf, ['Idle', 'Shoot', 'Reload', 'Inspect'], 0.48)
        .then((custom) => {
          if (this.disposed || this.glbGen !== gen || this.weapons[this.activeSlot].weaponId !== weaponId) return;
          this.scene.remove(this.viewWeaponRig.root);
          custom.root.scale.setScalar(0.65);
          custom.root.visible = this.isCombatScreen() && !this.scoped && !this.activeVehicle && !this.inParachute;
          this.viewWeaponRig = custom;
          this.scene.add(custom.root);
        })
        .catch(() => {});
    }
  }

  // --- Combat & Firing ---

  private tryFirePlayer(): void {
    if (this.fireCooldown > 0 || this.reloadTimer > 0) return;
    const slot = this.weapons[this.activeSlot];
    const def = WEAPON_MAP[slot.weaponId];
    if (slot.mag <= 0) {
      this.startReload();
      return;
    }

    slot.mag -= 1;
    this.fireCooldown = 1 / def.fireRate;
    this.viewWeaponRig.play('Shoot', 0.02);
    audio.playGunshot(slot.weaponId, 1);

    // Recoil kick & muzzle flash
    this.playerPitch = Math.min(0.75, this.playerPitch + def.recoil * (this.scoped ? 0.45 : 0.72));
    this.trauma = Math.min(1, this.trauma + (slot.weaponId === 'awm' || slot.weaponId === 'm1887' ? 0.36 : 0.14));
    this.muzzleFlashTimer = 0.06;
    this.muzzleLight.intensity = 6;
    this.muzzleLight.position.copy(this.camera.position);

    // Camera aim ray
    const dir = _vecA.set(0, 0, -1).applyEuler(_euler.set(this.playerPitch, this.playerYaw, 0, 'YXZ')).normalize();
    const origin = this.camera.position;

    let hitSomething = false;
    let critHit = false;
    let totalHitDmg = 0;

    for (let p = 0; p < def.pellets; p++) {
      const spreadScale = this.scoped ? def.spread * 0.35 : def.spread;
      const sx = dir.x + (Math.random() - 0.5) * spreadScale;
      const sy = dir.y + (Math.random() - 0.5) * spreadScale;
      const sz = dir.z + (Math.random() - 0.5) * spreadScale;
      const rayDir = _vecB.set(sx, sy, sz).normalize();

      let bestT = def.range;
      let hitBot: BotActor | null = null;
      let headshot = false;

      for (const bot of this.bots) {
        if (!bot.alive) continue;
        // Body cylinder check around bot center
        const toBotX = bot.x - origin.x;
        const toBotY = bot.y + 1.0 - origin.y;
        const toBotZ = bot.z - origin.z;
        const proj = toBotX * rayDir.x + toBotY * rayDir.y + toBotZ * rayDir.z;
        if (proj < 0.8 || proj > bestT) continue;
        const px = origin.x + rayDir.x * proj;
        const py = origin.y + rayDir.y * proj;
        const pz = origin.z + rayDir.z * proj;
        const horiz = Math.hypot(px - bot.x, pz - bot.z);
        if (horiz < 0.82 && py >= bot.y - 0.1 && py <= bot.y + 2.05) {
          bestT = proj;
          hitBot = bot;
          headshot = py >= bot.y + 1.48;
        }
      }

      const endX = origin.x + rayDir.x * bestT;
      const endY = origin.y + rayDir.y * bestT;
      const endZ = origin.z + rayDir.z * bestT;
      this.spawnTracer(
        origin.x + rayDir.x * 1.1,
        origin.y + rayDir.y * 1.1 - 0.12,
        origin.z + rayDir.z * 1.1,
        endX,
        endY,
        endZ,
        '#FFE49E'
      );

      if (hitBot) {
        const dmg = Math.round(computeWeaponDamage(slot.weaponId, bestT, headshot) / Math.max(1, def.pellets > 1 ? 2.4 : 1));
        this.damageBot(hitBot, dmg, headshot, def.name);
        this.spawnBurst(endX, endY, endZ, 6, headshot ? '#FFD166' : '#FDF3D5', 4.5);
        hitSomething = true;
        if (headshot) critHit = true;
        totalHitDmg += dmg;
      } else {
        this.spawnBurst(endX, endY, endZ, 4, '#C8B078', 3);
      }
    }

    if (hitSomething) {
      this.hitMarkerTimer = 0.22;
      this.hitMarkerCrit = critHit;
      this.damagePopup = {
        id: this.popupSeq++,
        value: totalHitDmg,
        crit: critHit,
        age: 0,
      };
      audio.playHitMarker(critHit);
      if (critHit) this.hitstopTimer = 0.04;
    }

    if (slot.mag <= 0 && slot.reserve > 0) {
      this.startReload();
    }
    this.emitHud();
  }

  private damageBot(bot: BotActor, dmg: number, headshot: boolean, weaponName: string): void {
    if (!bot.alive) return;
    const res = applyShieldAndHpDamage(bot.hp, bot.shield, dmg);
    bot.hp = res.hp;
    bot.shield = res.shield;
    bot.hitFlash = 0.14;
    this.damageDealt += dmg;

    if (res.eliminated) {
      bot.alive = false;
      bot.koTimer = 0.55;
      this.kills += 1;
      this.hitstopTimer = 0.055;
      this.trauma = Math.min(1, this.trauma + 0.35);
      this.spawnBurst(bot.x, bot.y + 1.0, bot.z, 18, '#CFA055', 6.5);
      this.pushKillFeed('You', bot.name, headshot ? `${weaponName} (HS)` : weaponName, true);
      this.showAnnouncement(`Eliminated ${bot.name}`);
      // Drop small reward loot
      this.spawnLoot({
        id: `drop_${bot.id}`,
        kind: Math.random() > 0.4 ? 'medkit' : 'shield',
        label: Math.random() > 0.4 ? 'Medkit' : 'Shield Cell',
        amount: 45,
        x: bot.x,
        y: groundHeightAt(bot.x, bot.z) + 0.45,
        z: bot.z,
        picked: false,
      });
      this.checkMatchEnd();
    }
  }

  private pushKillFeed(killer: string, victim: string, weapon: string, isPlayer: boolean): void {
    this.killFeed.unshift({ id: this.feedSeq++, killer, victim, weapon, isPlayer });
    if (this.killFeed.length > 4) this.killFeed.pop();
  }

  private checkMatchEnd(): void {
    if (this.screen === '15_results') return;
    const botsAlive = this.bots.filter((b) => b.alive).length;
    if (this.hp <= 0) {
      this.finishMatch(botsAlive + 1);
    } else if (botsAlive === 0) {
      this.finishMatch(1);
    }
  }

  private finishMatch(rank: number): void {
    const modeDef = GAME_MODES.find((m) => m.id === this.selectedMode) ?? GAME_MODES[0];
    const rewards = calculateMatchRewards({
      rank,
      totalPlayers: this.totalPlayers,
      kills: this.kills,
      damageDealt: this.damageDealt,
      survivalSeconds: this.matchTime,
    });
    const summary: MatchResultSummary = {
      victory: rewards.victory,
      rank,
      totalPlayers: this.totalPlayers,
      kills: this.kills,
      damageDealt: this.damageDealt,
      survivalSeconds: Math.round(this.matchTime),
      lootCollected: this.lootCollected,
      coinsEarned: rewards.coins,
      xpEarned: rewards.xp,
      modeName: modeDef.name,
      teamLabel: this.selectedTeam.toUpperCase(),
      characterId: this.selectedCharacterId,
      weaponUsed: this.weapons[this.activeSlot].weaponId,
    };
    this.results = summary;
    if (rewards.victory) {
      audio.playVictoryFanfare();
    } else {
      audio.playHurt();
    }
    this.setScreen('15_results');
    this.onMatchEnd(summary);
  }

  private spawnTracer(x1: number, y1: number, z1: number, x2: number, y2: number, z2: number, colorHex: string): void {
    const len = Math.hypot(x2 - x1, y2 - y1, z2 - z1);
    const mat = new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.85 });
    const mesh = new THREE.Mesh(this.tracerGeo, mat);
    mesh.position.set((x1 + x2) / 2, (y1 + y2) / 2, (z1 + z2) / 2);
    mesh.scale.set(1, 1, Math.min(len, 65));
    mesh.lookAt(x2, y2, z2);
    this.scene.add(mesh);
    this.tracers.push({ mesh, life: 0.09, maxLife: 0.09 });
  }

  private spawnBurst(x: number, y: number, z: number, count: number, colorHex: string, speed: number): void {
    let spawned = 0;
    for (let i = 0; i < this.particlePool.length && spawned < count; i++) {
      const p = this.particlePool[i];
      if (p.life > 0) continue;
      p.x = x;
      p.y = y;
      p.z = z;
      p.vx = (Math.random() - 0.5) * speed * 1.4;
      p.vy = Math.random() * speed * 1.1 + 1.2;
      p.vz = (Math.random() - 0.5) * speed * 1.4;
      p.life = 0.35 + Math.random() * 0.45;
      p.maxLife = p.life;
      p.scale = 0.65 + Math.random() * 0.9;
      p.color.set(colorHex);
      spawned++;
    }
  }

  private showAnnouncement(text: string): void {
    this.announcement = text;
    this.announcementTimer = 2.6;
  }

  // --- Helpers ---

  private isPedestalScreen(): boolean {
    return (
      this.screen === '01_splash' ||
      this.screen === '02_lobby' ||
      this.screen === '03_mode_select' ||
      this.screen === '11_roster' ||
      this.screen === '12_vault' ||
      this.screen === '13_armory' ||
      this.screen === '14_settings' ||
      this.screen === '15_results'
    );
  }

  private isCombatScreen(): boolean {
    return this.screen === '06_combat' || this.screen === '07_scope';
  }

  // --- Main Render & Simulation Loop ---

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private tick = (): void => {
    if (this.disposed) return;
    const now = performance.now();
    const rawDt = (now - this.lastTime) / 1000;
    this.lastTime = now;
    const dt = Math.min(Math.max(rawDt, 0.001), 0.05);
    this.elapsed += dt;

    // Animate ocean & safe zone ring
    this.island.update(this.elapsed, this.safeZone.centerX, this.safeZone.centerZ, this.safeZone.radius);

    // Hitstop pauses simulation physics briefly while rendering & shake continue
    let simDt = dt;
    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
      simDt = 0;
    }

    if (this.screen === '04_matchmaking') {
      this.updatePedestal(dt);
      this.matchmakingTimer = Math.max(0, this.matchmakingTimer - dt);
      this.matchmakingPlayers = Math.min(this.totalPlayers, Math.floor(13 + (3.2 - this.matchmakingTimer) * 2.4));
      if (this.matchmakingTimer <= 0) {
        this.startPlaneDrop(false);
      }
    } else if (this.isPedestalScreen()) {
      this.updatePedestal(dt);
    } else if (this.screen === '05_plane_drop') {
      this.updatePlaneDrop(dt);
    } else if (!this.paused) {
      this.updateGameplay(simDt, dt);
    }

    // Update particles & tracers
    this.updateParticlesAndTracers(dt);

    // Decay visual timers
    if (this.muzzleFlashTimer > 0) {
      this.muzzleFlashTimer -= dt;
      if (this.muzzleFlashTimer <= 0) this.muzzleLight.intensity = 0;
    }
    if (this.hitMarkerTimer > 0) this.hitMarkerTimer = Math.max(0, this.hitMarkerTimer - dt);
    if (this.hurtFlash > 0) this.hurtFlash = Math.max(0, this.hurtFlash - dt * 2.2);
    if (this.announcementTimer > 0) {
      this.announcementTimer -= dt;
      if (this.announcementTimer <= 0) this.announcement = '';
    }
    if (this.damagePopup) {
      this.damagePopup.age += dt;
      if (this.damagePopup.age > 0.75) this.damagePopup = null;
    }
    this.trauma = Math.max(0, this.trauma - dt * 2.4);

    // Render frame
    this.renderer.render(this.scene, this.camera);

    // Throttle React HUD updates to <= 12Hz
    this.hudEmitAccum += dt;
    if (this.hudEmitAccum >= 0.085) {
      this.hudEmitAccum = 0;
      this.emitHud();
    }

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  private updatePedestal(dt: number): void {
    const isArmory = this.screen === '13_armory';
    if (this.pedestalHero) {
      this.pedestalHero.root.visible = !isArmory;
      this.pedestalHero.mixer.update(dt);
      if (!this.pedestalDragActive) {
        this.pedestalRotY += dt * (this.screen === '15_results' ? 0.25 : 0.36);
      }
      this.pedestalHero.root.rotation.y = this.pedestalRotY;
    }
    if (this.pedestalWeapon) {
      this.pedestalWeapon.root.visible = isArmory;
      this.pedestalWeapon.mixer.update(dt);
      if (!this.pedestalDragActive) {
        this.pedestalRotY += dt * 0.48;
      }
      this.pedestalWeapon.root.rotation.y = this.pedestalRotY;
    }

    const base = this.pedestalGroup.position;
    if (this.screen === '01_splash') {
      // Sweeping sunlit tropical island panorama showcasing watchtower & beach
      const ang = this.elapsed * 0.14;
      this.camera.position.set(Math.sin(ang) * 44, 18 + Math.sin(this.elapsed * 0.4) * 2, Math.cos(ang) * 44 - 8);
      this.camera.lookAt(0, 5.5, -10);
      this.camera.fov = 58;
      this.camera.updateProjectionMatrix();
    } else if (isArmory) {
      this.camera.position.set(base.x + 0.15, base.y + 1.55, base.z + 2.85);
      this.camera.lookAt(base.x + 0.25, base.y + 1.38, base.z);
      this.camera.fov = 46;
      this.camera.updateProjectionMatrix();
    } else {
      const xOffset = this.screen === '11_roster' || this.screen === '12_vault' ? 0.35 : 0.0;
      this.camera.position.set(base.x + 1.15 + xOffset, base.y + 1.98, base.z + 5.25);
      this.camera.lookAt(base.x + xOffset, base.y + 1.24, base.z);
      this.camera.fov = 44;
      this.camera.updateProjectionMatrix();
    }
  }

  private updatePlaneDrop(dt: number): void {
    this.planeProgress = Math.min(1, this.planeProgress + dt * 0.055);
    const px = THREE.MathUtils.lerp(this.planePath.startX, this.planePath.endX, this.planeProgress);
    const pz = THREE.MathUtils.lerp(this.planePath.startZ, this.planePath.endZ, this.planeProgress);
    const py = 54;
    this.dropPlane.position.set(px, py, pz);
    const heading = Math.atan2(this.planePath.endX - this.planePath.startX, this.planePath.endZ - this.planePath.startZ);
    this.dropPlane.rotation.y = heading;

    const backX = Math.sin(heading);
    const backZ = Math.cos(heading);
    this.camera.position.set(px - backX * 26, py + 12, pz - backZ * 26);
    this.camera.lookAt(px + backX * 22, py - 24, pz + backZ * 22);
    this.camera.fov = 65;
    this.camera.updateProjectionMatrix();

    if (this.planeProgress >= 0.92) {
      this.ejectFromPlane();
    }
  }

  private updateGameplay(simDt: number, rawDt: number): void {
    this.matchTime += simDt;
    this.pingMs = 20 + Math.round(Math.sin(this.elapsed * 0.8) * 5 + 4);

    // Safe zone progression
    this.safeZone = stepSafeZone(this.safeZone, simDt, this.zoneBaseDuration);
    this.inStorm = isOutsideSafeZone(this.playerX, this.playerZ, this.safeZone);
    if (this.inStorm && simDt > 0) {
      this.hp = Math.max(0, this.hp - this.safeZone.damagePerSec * simDt);
      this.hurtFlash = Math.max(this.hurtFlash, 0.25);
      if (this.hp <= 0) {
        this.checkMatchEnd();
        return;
      }
    }

    // Cooldowns & reload
    if (this.fireCooldown > 0) this.fireCooldown = Math.max(0, this.fireCooldown - simDt);
    if (this.reloadTimer > 0) {
      this.reloadTimer -= simDt;
      if (this.reloadTimer <= 0) {
        this.reloadTimer = 0;
        this.weapons[this.activeSlot] = reloadWeaponSlot(this.weapons[this.activeSlot]);
        this.viewWeaponRig.play('Idle', 0.12);
      }
    }

    // Auto-fire while holding trigger
    if ((this.mouseDown || this.mobileFiring) && !this.activeVehicle && !this.inParachute) {
      this.tryFirePlayer();
    }

    // Movement: Vehicle vs Parachute vs Foot
    const allColliders: CircleCollider[] = [
      ...this.island.colliders,
      ...this.placedWalls.map((w) => w.collider),
    ];

    if (this.activeVehicle) {
      const j = this.activeVehicle;
      const throttle = (this.keys.has('KeyW') || this.keys.has('ArrowUp') ? 1 : 0) - (this.keys.has('KeyS') || this.keys.has('ArrowDown') ? 1 : 0);
      const steer = (this.keys.has('KeyD') || this.keys.has('ArrowRight') ? 1 : 0) - (this.keys.has('KeyA') || this.keys.has('ArrowLeft') ? 1 : 0);
      const boost = (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight')) && j.boost > 5 && throttle > 0;
      const nextV = stepVehiclePhysics({
        speed: j.speed,
        fuel: j.fuel,
        throttle,
        steer,
        boost,
        yaw: j.yaw,
        dt: simDt,
      });
      j.speed = nextV.speed;
      j.yaw = nextV.yaw;
      j.fuel = nextV.fuel;
      j.boost = boost ? Math.max(0, j.boost - 24 * simDt) : Math.min(100, j.boost + 11 * simDt);

      const nx = j.x + Math.sin(j.yaw) * j.speed * simDt;
      const nz = j.z + Math.cos(j.yaw) * j.speed * simDt;
      const res = resolveCircleCollisions(nx, nz, 1.9, allColliders);
      j.x = res.x;
      j.z = res.z;
      j.y = groundHeightAt(j.x, j.z);
      j.mesh.position.set(j.x, j.y, j.z);
      j.mesh.rotation.y = j.yaw;
      this.playerX = j.x;
      this.playerY = j.y;
      this.playerZ = j.z;
      this.playerYaw = j.yaw + Math.PI;

      // Spin wheels
      j.mesh.children.forEach((ch) => {
        if (ch.name.startsWith('Wheel_')) ch.rotation.x += j.speed * simDt * 1.8;
      });

      // Chase camera behind jeep
      const camBack = 9.2;
      const tx = j.x - Math.sin(j.yaw) * camBack;
      const tz = j.z - Math.cos(j.yaw) * camBack;
      const ty = Math.max(groundHeightAt(tx, tz) + 2.2, j.y + 4.3);
      const damp = 1 - Math.exp(-7.5 * rawDt);
      this.camera.position.lerp(_vecA.set(tx, ty, tz), damp);
      this.camera.lookAt(j.x + Math.sin(j.yaw) * 4, j.y + 1.6, j.z + Math.cos(j.yaw) * 4);
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, boost ? 74 : 66, 6, rawDt);
      this.camera.updateProjectionMatrix();
    } else {
      // Smooth keyboard camera rotation (ArrowLeft/ArrowRight) for laptops & touchpads
      const yawTurn = (this.keys.has('ArrowLeft') ? 1 : 0) - (this.keys.has('ArrowRight') ? 1 : 0);
      if (yawTurn !== 0) {
        this.playerYaw += yawTurn * 2.15 * simDt;
      }

      const moveForward =
        (this.keys.has('KeyW') || this.keys.has('ArrowUp') ? 1 : 0) -
        (this.keys.has('KeyS') || this.keys.has('ArrowDown') ? 1 : 0) -
        this.mobileMove.y;
      const moveRight =
        (this.keys.has('KeyD') ? 1 : 0) -
        (this.keys.has('KeyA') ? 1 : 0) +
        this.mobileMove.x;

      const fx = -Math.sin(this.playerYaw);
      const fz = -Math.cos(this.playerYaw);
      const rx = Math.cos(this.playerYaw);
      const rz = -Math.sin(this.playerYaw);

      let dx = fx * moveForward + rx * moveRight;
      let dz = fz * moveForward + rz * moveRight;
      const mag = Math.hypot(dx, dz);
      if (mag > 0.01) {
        dx /= mag;
        dz /= mag;
      }

      const speed = this.inParachute
        ? 14.5
        : this.stance === 'prone'
          ? 3.8
          : this.stance === 'crouch'
            ? 6.2
            : this.keys.has('ShiftLeft')
              ? 12.2
              : 9.2;

      const nx = this.playerX + dx * speed * simDt;
      const nz = this.playerZ + dz * speed * simDt;
      const col = this.inParachute ? { x: nx, z: nz } : resolveCircleCollisions(nx, nz, 0.55, allColliders);
      this.playerX = col.x;
      this.playerZ = col.z;

      const floorY = groundHeightAt(this.playerX, this.playerZ);
      if (this.inParachute) {
        // Keep transport plane flying off ahead and above the dropping hero
        this.planeProgress = Math.min(1.4, this.planeProgress + simDt * 0.085);
        const plX = THREE.MathUtils.lerp(this.planePath.startX, this.planePath.endX, this.planeProgress);
        const plZ = THREE.MathUtils.lerp(this.planePath.startZ, this.planePath.endZ, this.planeProgress);
        this.dropPlane.visible = this.planeProgress < 1.35;
        this.dropPlane.position.set(plX, 58, plZ);
        this.dropPlane.rotation.y = Math.atan2(
          this.planePath.endX - this.planePath.startX,
          this.planePath.endZ - this.planePath.startZ
        );

        this.playerY += -8.8 * simDt;
        this.playerRig.root.visible = true;
        this.playerRig.root.position.set(this.playerX, this.playerY, this.playerZ);
        this.playerRig.root.rotation.y = this.playerYaw + Math.PI;
        this.playerRig.play(mag > 0.15 ? 'Walk' : 'Idle', 0.15);
        this.playerRig.mixer.update(rawDt);

        this.parachuteMesh.visible = true;
        this.parachuteMesh.position.set(this.playerX, this.playerY + 2.85, this.playerZ);
        this.parachuteMesh.rotation.y = this.playerYaw;
        this.parachuteMesh.rotation.z = THREE.MathUtils.damp(this.parachuteMesh.rotation.z, -moveRight * 0.18, 6, rawDt);

        if (this.playerY <= floorY) {
          const landing = resolveCircleCollisions(this.playerX, this.playerZ, 0.9, allColliders);
          this.playerX = landing.x;
          this.playerZ = landing.z;
          this.playerY = groundHeightAt(this.playerX, this.playerZ);
          this.playerPitch = -0.04;
          this.inParachute = false;
          this.onGround = true;
          this.dropPlane.visible = false;
          this.parachuteMesh.visible = false;
          this.playerRig.root.visible = false;
          this.viewWeaponRig.root.visible = !this.scoped;
          this.spawnBurst(this.playerX, this.playerY + 0.2, this.playerZ, 10, '#E3C88B', 4);
          this.showAnnouncement('Touchdown — loot & survive!');
        }
      } else {
        this.playerVy -= 22.0 * simDt;
        this.playerY += this.playerVy * simDt;
        if (this.playerY <= floorY) {
          this.playerY = floorY;
          this.playerVy = 0;
          this.onGround = true;
        }
      }

      // Footsteps & head bob
      if (!this.inParachute && this.onGround && mag > 0.15) {
        this.stepTimer -= simDt;
        if (this.stepTimer <= 0) {
          this.stepTimer = this.keys.has('ShiftLeft') ? 0.3 : 0.42;
          audio.playFootstep(this.keys.has('ShiftLeft'));
        }
      }

      // Auto pickup nearby consumables if enabled
      if (this.settings.autoPickup && !this.inParachute) {
        const near = this.getNearbyLoot();
        for (const item of near) {
          if (item.kind !== 'weapon') this.pickupLoot(item);
        }
      }

      if (this.inParachute) {
        // 3rd-person trailing camera so player sees their hero dropping cleanly below the plane under the golden chute
        const dist = 8.4;
        const camX = this.playerX + Math.sin(this.playerYaw) * dist;
        const camZ = this.playerZ + Math.cos(this.playerYaw) * dist;
        const camY = this.playerY + 3.6 + Math.max(0, -this.playerPitch) * 2.2;
        this.camera.position.lerp(_vecA.set(camX, camY, camZ), 1 - Math.exp(-9 * rawDt));
        this.camera.lookAt(this.playerX, this.playerY + 1.8, this.playerZ);
        if (Math.abs(this.camera.fov - 68) > 0.2) {
          this.camera.fov = THREE.MathUtils.damp(this.camera.fov, 68, 8, rawDt);
          this.camera.updateProjectionMatrix();
        }
      } else {
        // Camera eye height + trauma shake
        const eyeH = this.stance === 'prone' ? 0.72 : this.stance === 'crouch' ? 1.25 : 1.78;
        const shake = this.trauma * this.trauma * 0.045;
        const bob = this.onGround && mag > 0.1 ? Math.sin(this.elapsed * 10) * 0.045 : 0;

        this.camera.position.set(
          this.playerX + (Math.random() - 0.5) * shake,
          this.playerY + eyeH + bob + (Math.random() - 0.5) * shake,
          this.playerZ + (Math.random() - 0.5) * shake
        );
        this.camera.rotation.order = 'YXZ';
        this.camera.rotation.set(
          this.playerPitch + (Math.random() - 0.5) * shake * 0.8,
          this.playerYaw + (Math.random() - 0.5) * shake * 0.8,
          0
        );

        const targetFov = this.scoped ? WEAPON_MAP[this.weapons[this.activeSlot].weaponId].zoomFov : this.keys.has('ShiftLeft') && mag > 0.1 ? 68 : 62;
        if (Math.abs(this.camera.fov - targetFov) > 0.2) {
          this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 12, rawDt);
          this.camera.updateProjectionMatrix();
        }

        // Position viewmodel weapon nicely in lower-right foreground aiming toward crosshair
        this.viewWeaponRig.mixer.update(rawDt);
        const fwd = _vecA.set(0, 0, -1).applyQuaternion(this.camera.quaternion);
        const rgt = _vecB.set(1, 0, 0).applyQuaternion(this.camera.quaternion);
        const up = _vecC.set(0, 1, 0).applyQuaternion(this.camera.quaternion);
        this.viewWeaponRig.root.position
          .copy(this.camera.position)
          .addScaledVector(fwd, 0.78)
          .addScaledVector(rgt, 0.27)
          .addScaledVector(up, -0.23 + bob * 0.55);
        this.viewWeaponRig.root.quaternion.copy(this.camera.quaternion);
        this.viewWeaponRig.root.rotateY(Math.PI + 0.04);
        this.viewWeaponRig.root.rotateX(0.03);
      }
    }

    // Gently spin loot pickups
    this.lootMeshes.forEach((m, id) => {
      m.rotation.y += rawDt * 1.4;
      const item = this.lootItems.find((l) => l.id === id);
      if (item) m.position.y = item.y + Math.sin(this.elapsed * 3 + item.x) * 0.12;
    });

    // Update smart AI bots
    this.updateBots(simDt, allColliders);
  }

  private updateBots(dt: number, colliders: CircleCollider[]): void {
    const modeDef = GAME_MODES.find((m) => m.id === this.selectedMode) ?? GAME_MODES[0];
    const isTraining = modeDef.id === 'training';

    for (const bot of this.bots) {
      if (!bot.alive) {
        if (bot.koTimer > 0) {
          bot.koTimer -= dt;
          bot.rig.root.rotation.x = THREE.MathUtils.lerp(bot.rig.root.rotation.x, Math.PI / 2, Math.min(1, dt * 8));
          bot.rig.root.position.y = bot.y + 0.15;
          if (bot.koTimer <= 0) bot.rig.root.visible = false;
        }
        continue;
      }

      bot.rig.mixer.update(dt);
      bot.fireCooldown -= dt;
      bot.wanderTimer -= dt;

      if (bot.hitFlash > 0) {
        bot.hitFlash -= dt;
        bot.rig.root.scale.setScalar(1.06);
      } else {
        bot.rig.root.scale.setScalar(1.0);
      }

      const outside = isOutsideSafeZone(bot.x, bot.z, this.safeZone);
      const distToPlayer = Math.hypot(this.playerX - bot.x, this.playerZ - bot.z);

      // Storm damage ticks on bots too so match naturally converges
      if (outside && dt > 0) {
        bot.hp -= this.safeZone.damagePerSec * 0.85 * dt;
        if (bot.hp <= 0) {
          bot.alive = false;
          bot.koTimer = 0.4;
          this.pushKillFeed('Golden Zone', bot.name, 'Storm', false);
          this.checkMatchEnd();
          continue;
        }
      }

      let moveX = 0;
      let moveZ = 0;
      let moveSpeed = bot.policy === 'flanker' ? 5.6 : bot.policy === 'marksman' ? 3.8 : 4.8;

      if (outside) {
        // Sprint toward safe zone center
        const ang = Math.atan2(this.safeZone.centerX - bot.x, this.safeZone.centerZ - bot.z);
        moveX = Math.sin(ang);
        moveZ = Math.cos(ang);
        bot.yaw = ang;
      } else if (!this.inParachute && distToPlayer < 48) {
        const angToPlayer = Math.atan2(this.playerX - bot.x, this.playerZ - bot.z);
        bot.yaw = angToPlayer;
        if (bot.policy === 'flanker') {
          const strafe = angToPlayer + bot.strafeDir * Math.PI * 0.45;
          moveX = Math.sin(strafe);
          moveZ = Math.cos(strafe);
        } else if (bot.policy === 'marksman' && distToPlayer < 24) {
          moveX = -Math.sin(angToPlayer);
          moveZ = -Math.cos(angToPlayer);
        } else if (distToPlayer > 16) {
          moveX = Math.sin(angToPlayer);
          moveZ = Math.cos(angToPlayer);
        }
        // Shoot player if in range and not in training safe start
        if (bot.fireCooldown <= 0 && !isTraining && this.matchTime > 2.5) {
          bot.fireCooldown = modeDef.id === 'ranked' ? 1.15 + Math.random() * 0.8 : 1.7 + Math.random() * 1.3;
          const acc = Math.max(0.18, 0.56 - distToPlayer * 0.008);
          this.spawnTracer(bot.x, bot.y + 1.3, bot.z, this.playerX + (Math.random() - 0.5) * 2.2, this.playerY + 1.1, this.playerZ + (Math.random() - 0.5) * 2.2, '#FF8E47');
          audio.playGunshot(bot.weaponId, Math.max(0.1, 1 - distToPlayer / 75));
          if (Math.random() < acc) {
            const rawDmg = this.activeVehicle ? 6 : Math.round(9 + Math.random() * 9);
            const hit = applyShieldAndHpDamage(this.hp, this.shield, rawDmg);
            this.hp = hit.hp;
            this.shield = hit.shield;
            this.hurtFlash = Math.min(0.8, this.hurtFlash + 0.35);
            this.trauma = Math.min(1, this.trauma + 0.16);
            audio.playHurt();
            if (hit.eliminated) {
              this.pushKillFeed(bot.name, 'You', WEAPON_MAP[bot.weaponId].name, true);
              this.checkMatchEnd();
              return;
            }
          }
        }
      } else {
        if (bot.wanderTimer <= 0) {
          bot.wanderTimer = 2 + Math.random() * 3.5;
          bot.wanderAngle = Math.random() * Math.PI * 2;
          bot.strafeDir = Math.random() > 0.5 ? 1 : -1;
        }
        moveX = Math.sin(bot.wanderAngle);
        moveZ = Math.cos(bot.wanderAngle);
        bot.yaw = bot.wanderAngle;
        moveSpeed *= 0.72;
      }

      const res = resolveCircleCollisions(bot.x + moveX * moveSpeed * dt, bot.z + moveZ * moveSpeed * dt, 0.65, colliders);
      bot.x = res.x;
      bot.z = res.z;
      bot.y = groundHeightAt(bot.x, bot.z);
      bot.rig.root.position.set(bot.x, bot.y, bot.z);
      bot.rig.root.rotation.y = bot.yaw;
      if (Math.hypot(moveX, moveZ) > 0.1) bot.rig.play('Walk', 0.2);
      else bot.rig.play('Idle', 0.2);
    }

    // Gentle ambient bot-vs-bot eliminations so island feels alive
    if (this.matchTime > 12 && Math.random() < dt * 0.12) {
      const living = this.bots.filter((b) => b.alive);
      if (living.length > 5) {
        const a = living[Math.floor(Math.random() * living.length)];
        const b = living.find((x) => x.id !== a.id && Math.hypot(x.x - a.x, x.z - a.z) < 42);
        if (b) {
          b.alive = false;
          b.koTimer = 0.4;
          this.pushKillFeed(a.name, b.name, WEAPON_MAP[a.weaponId].name, false);
          this.checkMatchEnd();
        }
      }
    }
  }

  private updateParticlesAndTracers(dt: number): void {
    let activeCount = 0;
    for (let i = 0; i < this.particlePool.length; i++) {
      const p = this.particlePool[i];
      if (p.life <= 0) continue;
      p.life -= dt;
      if (p.life <= 0) continue;
      p.vy -= 14 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      const ratio = Math.max(0.01, p.life / p.maxLife);
      _quat.identity();
      _mat4.compose(_vecA.set(p.x, p.y, p.z), _quat, _vecB.setScalar(p.scale * ratio));
      this.particleMesh.setMatrixAt(activeCount, _mat4);
      this.particleMesh.setColorAt(activeCount, p.color);
      activeCount++;
    }
    this.particleMesh.count = activeCount;
    this.particleMesh.instanceMatrix.needsUpdate = true;
    if (this.particleMesh.instanceColor) this.particleMesh.instanceColor.needsUpdate = true;

    for (let i = this.tracers.length - 1; i >= 0; i--) {
      const t = this.tracers[i];
      t.life -= dt;
      if (t.life <= 0) {
        this.scene.remove(t.mesh);
        (t.mesh.material as THREE.Material).dispose();
        this.tracers.splice(i, 1);
      } else {
        (t.mesh.material as THREE.MeshBasicMaterial).opacity = t.life / t.maxLife;
      }
    }
  }

  private emitHud(): void {
    const aliveBots = this.bots.filter((b) => b.alive).length;
    const minimapDots: MinimapDot[] = [
      ...this.bots.filter((b) => b.alive).map((b) => ({ x: b.x, z: b.z, kind: 'bot' as const })),
      ...this.island.crateMeshes.map((c) => ({ x: c.x, z: c.z, kind: 'crate' as const })),
      ...this.jeeps.map((j) => ({ x: j.x, z: j.z, kind: 'jeep' as const })),
      ...this.lootItems.filter((l) => !l.picked).map((l) => ({ x: l.x, z: l.z, kind: 'loot' as const })),
    ];

    const backpackItems: HudSnapshot['backpackItems'] = [
      { id: 'bp_med', label: 'Medkit', kind: 'medkit', count: this.medkits },
      { id: 'bp_gren', label: 'Frag Grenade', kind: 'grenade', count: this.grenades },
      { id: 'bp_w0', label: WEAPON_MAP[this.weapons[0].weaponId].name, kind: 'weapon', count: this.weapons[0].reserve, weaponId: this.weapons[0].weaponId },
      { id: 'bp_w1', label: WEAPON_MAP[this.weapons[1].weaponId].name, kind: 'weapon', count: this.weapons[1].reserve, weaponId: this.weapons[1].weaponId },
    ];

    const nearbyVehicle = !this.activeVehicle && this.jeeps.some((j) => Math.hypot(j.x - this.playerX, j.z - this.playerZ) < 5.2);

    this.onHudUpdate({
      screen: this.screen,
      hp: Math.round(this.hp),
      maxHp: MAX_HP,
      shield: Math.round(this.shield),
      maxShield: MAX_SHIELD,
      alive: this.isCombatScreen() || this.screen === '05_plane_drop' || this.screen === '08_backpack' || this.screen === '09_map' || this.screen === '10_vehicle' ? aliveBots + (this.hp > 0 ? 1 : 0) : 20,
      totalPlayers: this.totalPlayers,
      kills: this.kills,
      damageDealt: Math.round(this.damageDealt),
      pingMs: this.pingMs,
      yawDeg: normalizeAngleDeg(this.playerYaw),
      playerX: this.playerX,
      playerY: this.playerY,
      playerZ: this.playerZ,
      altitude: Math.max(0, Math.round(this.playerY - groundHeightAt(this.playerX, this.playerZ))),
      planeProgress: this.planeProgress,
      planeCanEject: this.planeProgress > 0.08 && this.planeProgress < 0.92,
      inParachute: this.inParachute,
      inVehicle: Boolean(this.activeVehicle),
      vehicleSpeedKmh: this.activeVehicle ? Math.round(Math.abs(this.activeVehicle.speed) * 3.6) : 0,
      vehicleFuel: this.activeVehicle ? Math.round(this.activeVehicle.fuel) : 100,
      vehicleHp: this.activeVehicle ? Math.round(this.activeVehicle.hp) : 100,
      vehicleBoost: this.activeVehicle ? Math.round(this.activeVehicle.boost) : 100,
      stance: this.stance,
      scoped: this.scoped,
      reloading: this.reloadTimer > 0,
      reloadProgress: this.reloadTimer > 0 ? 1 - this.reloadTimer / Math.max(0.1, this.reloadDuration) : 0,
      activeSlot: this.activeSlot,
      weapons: [{ ...this.weapons[0] }, { ...this.weapons[1] }],
      medkits: this.medkits,
      grenades: this.grenades,
      walls: this.walls,
      safeZone: { ...this.safeZone },
      inStorm: this.inStorm,
      nearbyLoot: this.getNearbyLoot(),
      nearbyVehicle,
      backpackItems,
      minimapDots,
      killFeed: [...this.killFeed],
      hitMarkerTimer: this.hitMarkerTimer,
      hitMarkerCrit: this.hitMarkerCrit,
      hurtFlash: this.hurtFlash,
      damagePopup: this.damagePopup ? { ...this.damagePopup } : null,
      paused: this.paused,
      pointerLocked: this.pointerLocked,
      matchTime: this.matchTime,
      activeEmote: this.activeEmote,
      results: this.results,
      planePath: this.planePath,
      announcement: this.announcement,
      matchmakingTimer: this.matchmakingTimer,
      matchmakingPlayers: this.matchmakingPlayers,
      activeWeaponInspect: this.activeWeaponInspect,
    });
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    this.resizeObserver.disconnect();
    this.unbindEvents();
    this.tracerGeo.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}

export { ISLAND_RADIUS };
