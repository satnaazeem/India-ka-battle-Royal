import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type { CharacterDef, EmoteId, WeaponAnimId, WeaponDef, WeaponId } from './types';
import { WEAPON_MAP } from './catalog';

export interface AnimatedRig<TAnim extends string> {
  root: THREE.Group;
  mixer: THREE.AnimationMixer;
  actions: Record<TAnim, THREE.AnimationAction>;
  current: TAnim;
  play: (name: TAnim, fade?: number) => void;
  weaponSocket?: THREE.Object3D;
}

const gltfLoader = new GLTFLoader();

/**
 * Parses a local GLB ArrayBuffer into an AnimatedRig bound with AnimationMixer.
 */
export function parseGlbBuffer<TAnim extends string>(
  buffer: ArrayBuffer,
  animNames: TAnim[],
  targetHeight: number,
  faceBack = false
): Promise<AnimatedRig<TAnim>> {
  return new Promise((resolve, reject) => {
    gltfLoader.parse(
      buffer.slice(0),
      '',
      (gltf) => {
        const root = new THREE.Group();
        const model = gltf.scene;
        const box = new THREE.Box3().setFromObject(model);
        const size = box.getSize(new THREE.Vector3());
        const center = box.getCenter(new THREE.Vector3());
        const maxDim = Math.max(0.01, size.y);
        const scale = targetHeight / maxDim;
        model.scale.setScalar(scale);
        model.position.set(-center.x * scale, -box.min.y * scale, -center.z * scale);
        if (faceBack) model.rotation.y = Math.PI;
        model.traverse((obj) => {
          if ((obj as THREE.Mesh).isMesh) {
            obj.castShadow = true;
            obj.receiveShadow = true;
          }
        });
        root.add(model);

        const mixer = new THREE.AnimationMixer(model);
        const actions = {} as Record<TAnim, THREE.AnimationAction>;
        const lowerClips = gltf.animations.map((c) => ({ clip: c, low: c.name.toLowerCase() }));
        animNames.forEach((name, idx) => {
          const target = name.toLowerCase();
          const matched =
            lowerClips.find((c) => c.low === target)?.clip ??
            lowerClips.find((c) => c.low.includes(target))?.clip ??
            gltf.animations[idx] ??
            gltf.animations[0];
          if (matched) {
            actions[name] = mixer.clipAction(matched);
          }
        });
        let current: TAnim = animNames[0];
        if (actions[current]) actions[current].play();
        resolve({
          root,
          mixer,
          actions,
          current,
          play: (name, fade = 0.2) => {
            const next = actions[name];
            if (!next) return;
            if (current === name && next.isRunning()) return;
            const prev = actions[current];
            current = name;
            next.reset().setEffectiveWeight(1).fadeIn(fade).play();
            if (prev && prev !== next) prev.fadeOut(fade);
          },
        });
      },
      (err) => reject(err)
    );
  });
}

/**
 * Optional local GLB loader for user-dropped .glb hero or weapon files.
 * Default boot uses zero-404 procedural composite rigs with identical AnimationClip names.
 */
export function parseGlbFromFile<TAnim extends string>(
  file: File,
  animNames: TAnim[],
  targetHeight: number
): Promise<AnimatedRig<TAnim>> {
  return file.arrayBuffer().then((buf) => parseGlbBuffer<TAnim>(buf, animNames, targetHeight));
}

function qTrack(name: string, times: number[], eulers: [number, number, number][]): THREE.QuaternionKeyframeTrack {
  const vals: number[] = [];
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  for (const [rx, ry, rz] of eulers) {
    e.set(rx, ry, rz);
    q.setFromEuler(e);
    vals.push(q.x, q.y, q.z, q.w);
  }
  return new THREE.QuaternionKeyframeTrack(`${name}.quaternion`, times, vals);
}

/** Builds a rich composite voxel-tactical hero with real Idle, Walk, Talk, Wave AnimationClips. */
export function buildCharacterRig(def: CharacterDef, castShadow = true): AnimatedRig<EmoteId> {
  const root = new THREE.Group();
  root.name = `Hero_${def.id}`;

  const skinMat = new THREE.MeshStandardMaterial({ color: def.skinHex, roughness: 0.68, metalness: 0.02 });
  const hairMat = new THREE.MeshStandardMaterial({ color: def.hairHex, roughness: 0.85, metalness: 0.04 });
  const topMat = new THREE.MeshStandardMaterial({ color: def.topHex, roughness: 0.72, metalness: 0.06 });
  const accentMat = new THREE.MeshStandardMaterial({ color: def.topAccentHex, roughness: 0.48, metalness: def.topAccentHex === '#CFA055' ? 0.68 : 0.08 });
  const bottomMat = new THREE.MeshStandardMaterial({ color: def.bottomHex, roughness: 0.8, metalness: 0.04 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: def.shoeHex, roughness: 0.42, metalness: 0.14 });
  const eyeMat = new THREE.MeshStandardMaterial({ color: '#1E140E', roughness: 0.25, metalness: 0.05 });

  const mark = (m: THREE.Mesh) => {
    m.castShadow = castShadow;
    m.receiveShadow = true;
    return m;
  };

  // Ground contact shadow disc (subtle grounding under shoes)
  const contactDisc = new THREE.Mesh(
    new THREE.CircleGeometry(0.46, 18),
    new THREE.MeshBasicMaterial({ color: '#1A0F0A', transparent: true, opacity: 0.34, depthWrite: false })
  );
  contactDisc.rotation.x = -Math.PI / 2;
  contactDisc.position.y = 0.015;
  root.add(contactDisc);

  // Pelvis / Hips pivot
  const hips = new THREE.Group();
  hips.name = 'Hips';
  hips.position.y = 0.78;
  root.add(hips);

  // Torso
  const torso = new THREE.Group();
  torso.name = 'Torso';
  torso.position.y = 0.02;
  hips.add(torso);

  const chestMesh = mark(new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.62, 0.3), topMat));
  chestMesh.position.y = 0.31;
  torso.add(chestMesh);

  // Belt with brass buckle
  const belt = mark(new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.08, 0.32), new THREE.MeshStandardMaterial({ color: '#2F1D14', roughness: 0.52, metalness: 0.2 })));
  belt.position.y = 0.03;
  torso.add(belt);
  const buckle = mark(new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.085, 0.05), accentMat));
  buckle.position.set(0, 0.03, 0.16);
  torso.add(buckle);

  // Tactical backpack on back
  const pack = mark(new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.4, 0.18), new THREE.MeshStandardMaterial({ color: '#4E3926', roughness: 0.78, metalness: 0.08 })));
  pack.position.set(0, 0.32, -0.22);
  torso.add(pack);
  const packStrap = mark(new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.07, 0.2), accentMat));
  packStrap.position.set(0, 0.42, -0.22);
  torso.add(packStrap);

  // Outfit-specific secondary details
  if (def.accessory === 'collar' || def.accessory === 'lapel' || def.accessory === 'jacket') {
    const inner = mark(new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.54, 0.03), new THREE.MeshStandardMaterial({ color: '#FDF3D5', roughness: 0.65 })));
    inner.position.set(0, 0.32, 0.15);
    torso.add(inner);
    const lapelL = mark(new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.28, 0.045), accentMat));
    lapelL.position.set(-0.14, 0.44, 0.155);
    lapelL.rotation.z = -0.22;
    torso.add(lapelL);
    const lapelR = mark(new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.28, 0.045), accentMat));
    lapelR.position.set(0.14, 0.44, 0.155);
    lapelR.rotation.z = 0.22;
    torso.add(lapelR);
  } else if (def.accessory === 'scarf' || def.accessory === 'knit') {
    const scarf = mark(new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.13, 0.35), accentMat));
    scarf.position.set(0, 0.6, 0);
    torso.add(scarf);
    const tail = mark(new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.26, 0.05), accentMat));
    tail.position.set(0.1, 0.44, 0.17);
    torso.add(tail);
  } else if (def.accessory === 'pocket' || def.accessory === 'stripes') {
    const p1 = mark(new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.04), accentMat));
    p1.position.set(-0.14, 0.38, 0.155);
    torso.add(p1);
    const p2 = mark(new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.04), accentMat));
    p2.position.set(0.14, 0.38, 0.155);
    torso.add(p2);
  } else {
    // Classic Hero Boy chest emblem stripe
    const stripe = mark(new THREE.Mesh(new THREE.BoxGeometry(0.57, 0.1, 0.31), accentMat));
    stripe.position.set(0, 0.42, 0);
    torso.add(stripe);
  }

  // Head pivot
  const head = new THREE.Group();
  head.name = 'Head';
  head.position.y = 0.66;
  torso.add(head);

  const cranium = mark(new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.46, 0.44), skinMat));
  cranium.position.y = 0.24;
  head.add(cranium);

  // Hair block & bangs
  const hairTop = mark(new THREE.Mesh(new THREE.BoxGeometry(0.49, 0.14, 0.47), hairMat));
  hairTop.position.set(0, 0.44, -0.01);
  head.add(hairTop);
  const hairBack = mark(new THREE.Mesh(new THREE.BoxGeometry(0.49, 0.28, 0.12), hairMat));
  hairBack.position.set(0, 0.28, -0.19);
  head.add(hairBack);

  // Tactical cap for Hero Boy
  if (def.accessory === 'cap') {
    const capCrown = mark(new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.16, 0.48), new THREE.MeshStandardMaterial({ color: '#48771A', roughness: 0.72 })));
    capCrown.position.set(0, 0.48, 0);
    head.add(capCrown);
    const visor = mark(new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.05, 0.24), new THREE.MeshStandardMaterial({ color: '#CFA055', roughness: 0.38, metalness: 0.5 })));
    visor.position.set(0, 0.42, 0.26);
    head.add(visor);
  }

  // Eyes & eyebrows (facing +Z)
  const eyeL = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.08, 0.03), eyeMat);
  eyeL.position.set(-0.11, 0.24, 0.22);
  head.add(eyeL);
  const eyeR = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.08, 0.03), eyeMat);
  eyeR.position.set(0.11, 0.24, 0.22);
  head.add(eyeR);
  const mouth = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.03, 0.025), new THREE.MeshStandardMaterial({ color: '#9E5A47', roughness: 0.7 }));
  mouth.position.set(0, 0.12, 0.22);
  head.add(mouth);

  // Arms
  const makeArm = (side: -1 | 1, name: string) => {
    const arm = new THREE.Group();
    arm.name = name;
    arm.position.set(side * 0.39, 0.54, 0);
    torso.add(arm);
    const sleeveColor = def.accessory === 'stripes' ? def.topAccentHex : def.topHex;
    const sleeveMat = new THREE.MeshStandardMaterial({ color: sleeveColor, roughness: 0.72 });
    const upper = mark(new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.44, 0.22), sleeveMat));
    upper.position.y = -0.18;
    arm.add(upper);
    const hand = mark(new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, 0.18), skinMat));
    hand.position.y = -0.46;
    arm.add(hand);
    return arm;
  };
  const leftArm = makeArm(-1, 'LeftArm');
  const rightArm = makeArm(1, 'RightArm');

  // Weapon mount socket on right hand
  const weaponSocket = new THREE.Group();
  weaponSocket.name = 'WeaponSocket';
  weaponSocket.position.set(0, -0.46, 0.18);
  rightArm.add(weaponSocket);

  // Legs
  const makeLeg = (side: -1 | 1, name: string) => {
    const leg = new THREE.Group();
    leg.name = name;
    leg.position.set(side * 0.15, 0, 0);
    hips.add(leg);
    const thigh = mark(new THREE.Mesh(new THREE.BoxGeometry(0.23, 0.62, 0.25), bottomMat));
    thigh.position.y = -0.32;
    leg.add(thigh);
    const shoe = mark(new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.16, 0.34), shoeMat));
    shoe.position.set(0, -0.7, 0.04);
    leg.add(shoe);
    return leg;
  };
  const leftLeg = makeLeg(-1, 'LeftLeg');
  const rightLeg = makeLeg(1, 'RightLeg');

  // Unused references kept explicit for clarity
  void leftArm;
  void rightArm;
  void leftLeg;
  void rightLeg;

  // Author 4 AnimationClips: Idle, Walk, Talk, Wave
  const idleClip = new THREE.AnimationClip('Idle', 2.4, [
    new THREE.VectorKeyframeTrack('Hips.position', [0, 1.2, 2.4], [0, 0.78, 0, 0, 0.81, 0, 0, 0.78, 0]),
    qTrack('Head', [0, 1.2, 2.4], [[0, 0.04, 0], [0.03, -0.04, 0], [0, 0.04, 0]]),
    qTrack('LeftArm', [0, 1.2, 2.4], [[0.03, 0, -0.06], [-0.04, 0, -0.1], [0.03, 0, -0.06]]),
    qTrack('RightArm', [0, 1.2, 2.4], [[-0.03, 0, 0.06], [0.04, 0, 0.1], [-0.03, 0, 0.06]]),
    qTrack('LeftLeg', [0, 2.4], [[0, 0, 0], [0, 0, 0]]),
    qTrack('RightLeg', [0, 2.4], [[0, 0, 0], [0, 0, 0]]),
  ]);

  const walkClip = new THREE.AnimationClip('Walk', 0.8, [
    new THREE.VectorKeyframeTrack('Hips.position', [0, 0.2, 0.4, 0.6, 0.8], [0, 0.77, 0, 0, 0.83, 0, 0, 0.77, 0, 0, 0.83, 0, 0, 0.77, 0]),
    qTrack('LeftLeg', [0, 0.2, 0.4, 0.6, 0.8], [[0.58, 0, 0], [0, 0, 0], [-0.58, 0, 0], [0, 0, 0], [0.58, 0, 0]]),
    qTrack('RightLeg', [0, 0.2, 0.4, 0.6, 0.8], [[-0.58, 0, 0], [0, 0, 0], [0.58, 0, 0], [0, 0, 0], [-0.58, 0, 0]]),
    qTrack('LeftArm', [0, 0.2, 0.4, 0.6, 0.8], [[-0.45, 0, -0.06], [0, 0, -0.06], [0.45, 0, -0.06], [0, 0, -0.06], [-0.45, 0, -0.06]]),
    qTrack('RightArm', [0, 0.2, 0.4, 0.6, 0.8], [[0.42, 0, 0.06], [0, 0, 0.06], [-0.42, 0, 0.06], [0, 0, 0.06], [0.42, 0, 0.06]]),
    qTrack('Torso', [0, 0.4, 0.8], [[0.06, -0.06, 0], [0.06, 0.06, 0], [0.06, -0.06, 0]]),
  ]);

  const talkClip = new THREE.AnimationClip('Talk', 1.6, [
    new THREE.VectorKeyframeTrack('Hips.position', [0, 0.8, 1.6], [0, 0.78, 0, 0, 0.8, 0, 0, 0.78, 0]),
    qTrack('Head', [0, 0.4, 0.8, 1.2, 1.6], [[0, 0.1, 0.04], [-0.08, -0.08, -0.03], [0.06, 0.08, 0.03], [-0.05, 0.02, -0.02], [0, 0.1, 0.04]]),
    qTrack('LeftArm', [0, 0.4, 0.8, 1.2, 1.6], [[-0.65, 0.2, -0.18], [-0.95, 0.1, -0.25], [-0.5, 0.15, -0.14], [-0.85, 0.25, -0.2], [-0.65, 0.2, -0.18]]),
    qTrack('RightArm', [0, 0.4, 0.8, 1.2, 1.6], [[-0.45, -0.15, 0.18], [-0.85, -0.22, 0.28], [-1.05, -0.1, 0.2], [-0.6, -0.2, 0.16], [-0.45, -0.15, 0.18]]),
    qTrack('Torso', [0, 0.8, 1.6], [[0.02, -0.06, 0], [-0.02, 0.06, 0], [0.02, -0.06, 0]]),
  ]);

  const waveClip = new THREE.AnimationClip('Wave', 1.4, [
    new THREE.VectorKeyframeTrack('Hips.position', [0, 0.35, 0.7, 1.05, 1.4], [0, 0.78, 0, 0, 0.83, 0, 0, 0.78, 0, 0, 0.83, 0, 0, 0.78, 0]),
    qTrack('RightArm', [0, 0.35, 0.7, 1.05, 1.4], [[0, 0, 2.55], [0, 0, 2.15], [0, 0, 2.75], [0, 0, 2.2], [0, 0, 2.55]]),
    qTrack('LeftArm', [0, 0.7, 1.4], [[0, 0, -0.22], [0.15, 0, -0.3], [0, 0, -0.22]]),
    qTrack('Head', [0, 0.7, 1.4], [[0, 0.05, -0.08], [0, -0.05, 0.08], [0, 0.05, -0.08]]),
    qTrack('Torso', [0, 0.7, 1.4], [[0, 0, -0.04], [0, 0, 0.04], [0, 0, -0.04]]),
  ]);

  const mixer = new THREE.AnimationMixer(root);
  const actions: Record<EmoteId, THREE.AnimationAction> = {
    Idle: mixer.clipAction(idleClip),
    Walk: mixer.clipAction(walkClip),
    Talk: mixer.clipAction(talkClip),
    Wave: mixer.clipAction(waveClip),
  };
  actions.Idle.play();

  const rig: AnimatedRig<EmoteId> = {
    root,
    mixer,
    actions,
    current: 'Idle',
    weaponSocket,
    play(name: EmoteId, fade = 0.2) {
      if (rig.current === name && actions[name].isRunning()) return;
      const prev = actions[rig.current];
      const next = actions[name];
      rig.current = name;
      next.reset().setEffectiveWeight(1).fadeIn(fade).play();
      if (prev && prev !== next) prev.fadeOut(fade);
    },
  };
  return rig;
}

/** Builds a detailed composite 3D tactical weapon with Idle, Shoot, Reload, Inspect AnimationClips. */
export function buildWeaponRig(weaponId: WeaponId, castShadow = false): AnimatedRig<WeaponAnimId> {
  const def: WeaponDef = WEAPON_MAP[weaponId];
  const root = new THREE.Group();
  root.name = `Weapon_${weaponId}`;

  const body = new THREE.Group();
  body.name = 'GunBody';
  root.add(body);

  const metalMat = new THREE.MeshStandardMaterial({ color: def.colorBody, roughness: 0.34, metalness: 0.72 });
  const accentMat = new THREE.MeshStandardMaterial({
    color: def.colorAccent,
    roughness: weaponId === 'desert_eagle' ? 0.3 : 0.72,
    metalness: weaponId === 'desert_eagle' ? 0.6 : 0.14,
  });
  const brassMat = new THREE.MeshStandardMaterial({ color: '#CFA055', roughness: 0.28, metalness: 0.85 });
  const darkMat = new THREE.MeshStandardMaterial({ color: '#1F1B18', roughness: 0.55, metalness: 0.4 });

  const mag = new THREE.Group();
  mag.name = 'Magazine';
  body.add(mag);

  const addBox = (parent: THREE.Object3D, w: number, h: number, d: number, x: number, y: number, z: number, mat: THREE.Material) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    m.castShadow = castShadow;
    parent.add(m);
    return m;
  };

  if (weaponId === 'ak47') {
    addBox(body, 0.08, 0.13, 0.56, 0, 0.04, 0, metalMat); // receiver
    addBox(body, 0.075, 0.09, 0.28, 0, 0.03, 0.4, accentMat); // wood handguard
    addBox(body, 0.032, 0.032, 0.46, 0, 0.055, 0.68, metalMat); // barrel
    addBox(body, 0.03, 0.08, 0.03, 0, 0.09, 0.84, darkMat); // front sight
    addBox(body, 0.065, 0.12, 0.34, 0, -0.01, -0.42, accentMat); // stock
    addBox(body, 0.055, 0.16, 0.08, 0, -0.1, -0.12, accentMat).rotation.x = 0.28; // grip
    addBox(mag, 0.052, 0.28, 0.1, 0, -0.15, 0.18, brassMat).rotation.x = -0.25; // curved gold mag
  } else if (weaponId === 'mp40') {
    addBox(body, 0.075, 0.11, 0.42, 0, 0.04, 0, metalMat); // receiver
    addBox(body, 0.03, 0.03, 0.32, 0, 0.05, 0.34, metalMat); // barrel
    addBox(body, 0.02, 0.02, 0.32, 0, 0.02, -0.34, accentMat); // folding stock
    addBox(body, 0.06, 0.16, 0.08, 0, -0.09, -0.12, darkMat).rotation.x = 0.18;
    addBox(mag, 0.045, 0.28, 0.065, 0, -0.16, 0.16, darkMat); // vertical SMG mag
    addBox(body, 0.082, 0.03, 0.12, 0, 0.095, -0.04, brassMat); // rail accent
  } else if (weaponId === 'm1887') {
    addBox(body, 0.085, 0.13, 0.34, 0, 0.04, -0.04, metalMat); // lever action body
    addBox(body, 0.045, 0.045, 0.62, 0, 0.065, 0.42, metalMat); // top barrel
    addBox(body, 0.038, 0.038, 0.56, 0, 0.015, 0.38, darkMat); // mag tube
    addBox(body, 0.07, 0.11, 0.34, 0, -0.02, -0.36, accentMat); // wood stock
    addBox(body, 0.09, 0.04, 0.16, 0, -0.05, -0.08, brassMat); // gold lever loop
    addBox(mag, 0.05, 0.08, 0.14, 0, 0.01, 0.08, accentMat); // shell loader
  } else if (weaponId === 'awm') {
    addBox(body, 0.09, 0.13, 0.66, 0, 0.03, 0, metalMat); // olive chassis
    addBox(body, 0.036, 0.036, 0.72, 0, 0.06, 0.64, darkMat); // long barrel
    addBox(body, 0.056, 0.056, 0.1, 0, 0.06, 0.98, brassMat); // muzzle brake
    addBox(body, 0.08, 0.12, 0.38, 0, 0.01, -0.48, metalMat); // sniper stock
    // High-power scope
    addBox(body, 0.04, 0.06, 0.18, 0, 0.12, 0.04, darkMat);
    const scope = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.36, 12), darkMat);
    scope.rotation.x = Math.PI / 2;
    scope.position.set(0, 0.175, 0.06);
    body.add(scope);
    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.038, 12), new THREE.MeshStandardMaterial({ color: '#CFA055', emissive: '#CFA055', emissiveIntensity: 0.35, roughness: 0.1, metalness: 0.9 }));
    lens.position.set(0, 0.175, 0.242);
    body.add(lens);
    addBox(mag, 0.055, 0.16, 0.12, 0, -0.1, 0.1, darkMat);
  } else {
    // Desert Eagle (metallic gold tactical pistol)
    addBox(body, 0.075, 0.11, 0.36, 0, 0.08, 0.08, metalMat); // slide
    addBox(body, 0.062, 0.06, 0.32, 0, 0.01, 0.06, darkMat); // frame
    addBox(body, 0.068, 0.18, 0.095, 0, -0.08, -0.06, accentMat).rotation.x = 0.22; // grip
    addBox(mag, 0.048, 0.14, 0.068, 0, -0.09, -0.055, brassMat).rotation.x = 0.22;
    addBox(body, 0.025, 0.03, 0.04, 0, 0.15, 0.22, darkMat); // sight
  }

  // Author 4 AnimationClips: Idle, Shoot, Reload, Inspect
  const idleClip = new THREE.AnimationClip('Idle', 2.0, [
    new THREE.VectorKeyframeTrack('GunBody.position', [0, 1.0, 2.0], [0, 0, 0, 0, 0.012, 0, 0, 0, 0]),
    qTrack('GunBody', [0, 1.0, 2.0], [[0, 0, 0], [0.01, 0.012, 0], [0, 0, 0]]),
  ]);

  const shootKick = weaponId === 'awm' || weaponId === 'm1887' ? -0.14 : -0.075;
  const shootPitch = weaponId === 'awm' || weaponId === 'm1887' ? -0.24 : -0.1;
  const shootClip = new THREE.AnimationClip('Shoot', 0.24, [
    new THREE.VectorKeyframeTrack('GunBody.position', [0, 0.05, 0.24], [0, 0, 0, 0, 0.03, shootKick, 0, 0, 0]),
    qTrack('GunBody', [0, 0.05, 0.24], [[0, 0, 0], [shootPitch, 0, 0], [0, 0, 0]]),
  ]);

  const reloadClip = new THREE.AnimationClip('Reload', 1.2, [
    qTrack('GunBody', [0, 0.25, 0.65, 1.0, 1.2], [[0, 0, 0], [-0.45, 0.2, 0.35], [-0.55, 0.15, 0.4], [-0.15, 0, 0.1], [0, 0, 0]]),
    new THREE.VectorKeyframeTrack('Magazine.position', [0, 0.25, 0.55, 0.85, 1.2], [0, 0, 0, 0, 0, 0, 0, -0.32, 0, 0, 0, 0, 0, 0, 0]),
  ]);

  const inspectClip = new THREE.AnimationClip('Inspect', 2.4, [
    qTrack('GunBody', [0, 0.6, 1.3, 1.9, 2.4], [[0, 0, 0], [0.15, 0.9, -0.35], [-0.1, -0.85, 0.35], [0.05, 0.2, 0.1], [0, 0, 0]]),
    new THREE.VectorKeyframeTrack('GunBody.position', [0, 0.6, 1.3, 2.4], [0, 0, 0, 0, 0.06, 0.08, 0, 0.05, 0.04, 0, 0, 0]),
  ]);

  const mixer = new THREE.AnimationMixer(root);
  const actions: Record<WeaponAnimId, THREE.AnimationAction> = {
    Idle: mixer.clipAction(idleClip),
    Shoot: mixer.clipAction(shootClip),
    Reload: mixer.clipAction(reloadClip),
    Inspect: mixer.clipAction(inspectClip),
  };
  actions.Shoot.loop = THREE.LoopOnce;
  actions.Shoot.clampWhenFinished = false;
  actions.Reload.loop = THREE.LoopOnce;
  actions.Inspect.loop = THREE.LoopOnce;
  actions.Idle.play();

  const rig: AnimatedRig<WeaponAnimId> = {
    root,
    mixer,
    actions,
    current: 'Idle',
    play(name: WeaponAnimId, fade = 0.08) {
      const next = actions[name];
      if (!next) return;
      if (name === 'Idle') {
        Object.values(actions).forEach((a) => {
          if (a !== next) a.fadeOut(fade);
        });
        next.reset().fadeIn(fade).play();
      } else {
        next.reset().setEffectiveWeight(1).fadeIn(0.04).play();
      }
      rig.current = name;
    },
  };
  return rig;
}

/** Composite voxel palm tree with curved trunk and radiating fronds. */
export function buildPalmTree(scale = 1): THREE.Group {
  const g = new THREE.Group();
  const trunkMat = new THREE.MeshStandardMaterial({ color: '#7A5434', roughness: 0.9, metalness: 0.02 });
  const leafMat = new THREE.MeshStandardMaterial({ color: '#48771A', roughness: 0.72, metalness: 0.02 });
  const leafLightMat = new THREE.MeshStandardMaterial({ color: '#769D3B', roughness: 0.68, metalness: 0.02 });

  const segs = 5;
  let cx = 0;
  let cy = 0;
  for (let i = 0; i < segs; i++) {
    const seg = new THREE.Mesh(new THREE.BoxGeometry(0.62 - i * 0.07, 1.35, 0.62 - i * 0.07), trunkMat);
    seg.position.set(cx, cy + 0.62, 0);
    seg.rotation.z = -0.07 * i;
    seg.castShadow = true;
    seg.receiveShadow = true;
    g.add(seg);
    cx += 0.14 * i;
    cy += 1.2;
  }

  // Coconuts cluster
  const cocoMat = new THREE.MeshStandardMaterial({ color: '#4B2E1A', roughness: 0.8 });
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    const c = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.32, 0.32), cocoMat);
    c.position.set(cx + Math.cos(a) * 0.34, cy - 0.15, Math.sin(a) * 0.34);
    g.add(c);
  }

  // 7 curved palm fronds
  for (let i = 0; i < 7; i++) {
    const angle = (i / 7) * Math.PI * 2;
    const frond = new THREE.Group();
    frond.position.set(cx, cy + 0.1, 0);
    frond.rotation.y = angle;
    const mat = i % 2 === 0 ? leafLightMat : leafMat;
    const b1 = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.16, 1.8), mat);
    b1.position.set(0, 0.25, 0.9);
    b1.rotation.x = -0.22;
    b1.castShadow = true;
    frond.add(b1);
    const b2 = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.12, 1.5), mat);
    b2.position.set(0, -0.08, 2.2);
    b2.rotation.x = 0.28;
    frond.add(b2);
    g.add(frond);
  }
  g.scale.setScalar(scale);
  return g;
}

/** Composite timber & olive watchtower landmark visible from spawn. */
export function buildWatchtower(): THREE.Group {
  const g = new THREE.Group();
  const wood = new THREE.MeshStandardMaterial({ color: '#6F4A2C', roughness: 0.88, metalness: 0.04 });
  const darkWood = new THREE.MeshStandardMaterial({ color: '#4A2E1A', roughness: 0.9, metalness: 0.04 });
  const roofMat = new THREE.MeshStandardMaterial({ color: '#48771A', roughness: 0.65, metalness: 0.06 });
  const goldTrim = new THREE.MeshStandardMaterial({ color: '#CFA055', roughness: 0.36, metalness: 0.7 });

  const corners: [number, number][] = [[-2.1, -2.1], [2.1, -2.1], [-2.1, 2.1], [2.1, 2.1]];
  corners.forEach(([x, z]) => {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.55, 8.2, 0.55), darkWood);
    leg.position.set(x, 4.1, z);
    leg.castShadow = true;
    leg.receiveShadow = true;
    g.add(leg);
  });

  // Cross braces
  const brace = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.35, 0.35), wood);
  brace.position.set(0, 3.4, 2.1);
  g.add(brace);
  const brace2 = brace.clone();
  brace2.position.z = -2.1;
  g.add(brace2);

  // Platform deck & parapet
  const deck = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.55, 5.6), wood);
  deck.position.y = 6.2;
  deck.castShadow = true;
  deck.receiveShadow = true;
  g.add(deck);

  const railOffsets: [number, number, number, number][] = [
    [0, 2.55, 5.6, 0.35],
    [0, -2.55, 5.6, 0.35],
    [2.55, 0, 0.35, 5.2],
    [-2.55, 0, 0.35, 5.2],
  ];
  railOffsets.forEach(([x, z, w, d]) => {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(w, 1.1, d), wood);
    rail.position.set(x, 7.0, z);
    g.add(rail);
  });

  // Olive roof & gold beacon spire
  const roof = new THREE.Mesh(new THREE.ConeGeometry(4.6, 2.5, 4), roofMat);
  roof.position.y = 9.6;
  roof.rotation.y = Math.PI / 4;
  roof.castShadow = true;
  g.add(roof);

  const spire = new THREE.Mesh(new THREE.BoxGeometry(0.28, 1.9, 0.28), goldTrim);
  spire.position.y = 11.4;
  g.add(spire);
  const flag = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.72, 0.1), goldTrim);
  flag.position.set(0.85, 11.95, 0);
  g.add(flag);

  return g;
}

/** Military olive tent landmark. */
export function buildTent(): THREE.Group {
  const g = new THREE.Group();
  const canvas = new THREE.MeshStandardMaterial({ color: '#5E7C30', roughness: 0.88, metalness: 0.02 });
  const darkTrim = new THREE.MeshStandardMaterial({ color: '#331D14', roughness: 0.82 });
  const pole = new THREE.MeshStandardMaterial({ color: '#CFA055', roughness: 0.42, metalness: 0.65 });

  const body = new THREE.Mesh(new THREE.BoxGeometry(5.2, 2.2, 4.2), canvas);
  body.position.y = 1.1;
  body.castShadow = true;
  body.receiveShadow = true;
  g.add(body);

  const roof = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 3.8, 1.9, 4), canvas);
  roof.position.y = 3.1;
  roof.rotation.y = Math.PI / 4;
  roof.scale.set(1.08, 1, 0.88);
  roof.castShadow = true;
  g.add(roof);

  const door = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.9, 0.14), darkTrim);
  door.position.set(0, 0.95, 2.1);
  g.add(door);

  const stripe = new THREE.Mesh(new THREE.BoxGeometry(5.28, 0.2, 4.28), pole);
  stripe.position.y = 2.15;
  g.add(stripe);
  return g;
}

/** Sandbag barrier cover. */
export function buildSandbagWall(): THREE.Group {
  const g = new THREE.Group();
  const bagMat = new THREE.MeshStandardMaterial({ color: '#C2A877', roughness: 0.95, metalness: 0.0 });
  const bagDark = new THREE.MeshStandardMaterial({ color: '#A38B5E', roughness: 0.95, metalness: 0.0 });
  for (let row = 0; row < 2; row++) {
    const count = row === 0 ? 4 : 3;
    for (let i = 0; i < count; i++) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.46, 0.58), (i + row) % 2 === 0 ? bagMat : bagDark);
      m.position.set((i - (count - 1) / 2) * 0.98, 0.23 + row * 0.44, 0);
      m.castShadow = true;
      m.receiveShadow = true;
      g.add(m);
    }
  }
  return g;
}

/** Glowing golden supply crate (high-value loot). */
export function buildSupplyCrate(): THREE.Group {
  const g = new THREE.Group();
  const boxMat = new THREE.MeshStandardMaterial({ color: '#48771A', roughness: 0.55, metalness: 0.15 });
  const trimMat = new THREE.MeshStandardMaterial({ color: '#CFA055', emissive: '#CFA055', emissiveIntensity: 0.42, roughness: 0.28, metalness: 0.8 });
  const base = new THREE.Mesh(new THREE.BoxGeometry(1.65, 1.35, 1.65), boxMat);
  base.position.y = 0.675;
  base.castShadow = true;
  base.receiveShadow = true;
  g.add(base);

  const lid = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.24, 1.78), trimMat);
  lid.position.y = 1.42;
  g.add(lid);

  const strap1 = new THREE.Mesh(new THREE.BoxGeometry(1.72, 1.38, 0.18), trimMat);
  strap1.position.y = 0.68;
  g.add(strap1);

  const strap2 = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.38, 1.72), trimMat);
  strap2.position.y = 0.68;
  g.add(strap2);

  // Subtle vertical beacon beam
  const beam = new THREE.Mesh(
    new THREE.CylinderGeometry(0.14, 0.48, 22, 12, 1, true),
    new THREE.MeshBasicMaterial({ color: '#CFA055', transparent: true, opacity: 0.18, depthWrite: false, side: THREE.DoubleSide })
  );
  beam.position.y = 11.5;
  g.add(beam);
  return g;
}

/** Tactical olive jeep vehicle with 4 wheels, windshield, spare tire, and headlights. */
export function buildJeep(): THREE.Group {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: '#5A7B2A', roughness: 0.56, metalness: 0.18 });
  const darkMat = new THREE.MeshStandardMaterial({ color: '#2B1F19', roughness: 0.72, metalness: 0.22 });
  const goldMat = new THREE.MeshStandardMaterial({ color: '#CFA055', roughness: 0.3, metalness: 0.75 });
  const glassMat = new THREE.MeshStandardMaterial({ color: '#9BD2D9', roughness: 0.12, metalness: 0.4, transparent: true, opacity: 0.62 });
  const lightMat = new THREE.MeshStandardMaterial({ color: '#FDF3D5', emissive: '#FFE8A3', emissiveIntensity: 0.7, roughness: 0.2 });

  // Chassis
  const chassis = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.85, 4.3), bodyMat);
  chassis.position.y = 0.95;
  chassis.castShadow = true;
  chassis.receiveShadow = true;
  g.add(chassis);

  // Hood bump
  const hood = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.28, 1.5), bodyMat);
  hood.position.set(0, 1.46, 1.25);
  hood.castShadow = true;
  g.add(hood);

  // Roll cage & roof canopy
  const roof = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.18, 2.35), darkMat);
  roof.position.set(0, 2.48, -0.45);
  roof.castShadow = true;
  g.add(roof);

  const pillars: [number, number][] = [[-1.02, 0.58], [1.02, 0.58], [-1.02, -1.52], [1.02, -1.52]];
  pillars.forEach(([x, z]) => {
    const p = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.15, 0.14), goldMat);
    p.position.set(x, 1.92, z);
    g.add(p);
  });

  // Windshield
  const ws = new THREE.Mesh(new THREE.BoxGeometry(1.94, 0.78, 0.08), glassMat);
  ws.position.set(0, 1.95, 0.55);
  ws.rotation.x = -0.18;
  g.add(ws);

  // Bumper & headlights
  const bumper = new THREE.Mesh(new THREE.BoxGeometry(2.45, 0.3, 0.28), darkMat);
  bumper.position.set(0, 0.72, 2.22);
  g.add(bumper);
  [-0.78, 0.78].forEach((x) => {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.24, 0.1), lightMat);
    hl.position.set(x, 1.16, 2.16);
    g.add(hl);
  });

  // Spare tire on rear
  const spare = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.28, 12), darkMat);
  spare.rotation.x = Math.PI / 2;
  spare.position.set(0, 1.25, -2.26);
  g.add(spare);

  // 4 chunky off-road wheels
  const wheelGeo = new THREE.CylinderGeometry(0.54, 0.54, 0.42, 14);
  wheelGeo.rotateZ(Math.PI / 2);
  const wheelPos: [number, number][] = [[-1.18, 1.38], [1.18, 1.38], [-1.18, -1.35], [1.18, -1.35]];
  wheelPos.forEach(([x, z], idx) => {
    const w = new THREE.Mesh(wheelGeo, darkMat);
    w.position.set(x, 0.54, z);
    w.castShadow = true;
    w.name = `Wheel_${idx}`;
    const hub = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.26, 0.26), goldMat);
    w.add(hub);
    g.add(w);
  });

  return g;
}

/** Deployable Tactical Cover Wall (press Q). */
export function buildTacticalWall(): THREE.Group {
  const g = new THREE.Group();
  const wood = new THREE.MeshStandardMaterial({ color: '#6E4627', roughness: 0.76, metalness: 0.08 });
  const gold = new THREE.MeshStandardMaterial({ color: '#CFA055', roughness: 0.34, metalness: 0.72 });
  const panel = new THREE.Mesh(new THREE.BoxGeometry(4.2, 2.4, 0.42), wood);
  panel.position.y = 1.2;
  panel.castShadow = true;
  panel.receiveShadow = true;
  g.add(panel);
  const frameTop = new THREE.Mesh(new THREE.BoxGeometry(4.36, 0.22, 0.52), gold);
  frameTop.position.y = 2.38;
  g.add(frameTop);
  const base = new THREE.Mesh(new THREE.BoxGeometry(4.42, 0.26, 0.78), gold);
  base.position.y = 0.13;
  g.add(base);
  return g;
}

/** Transport drop plane flying overhead during Screen 05. */
export function buildDropPlane(): THREE.Group {
  const g = new THREE.Group();
  const olive = new THREE.MeshStandardMaterial({ color: '#48771A', roughness: 0.52, metalness: 0.22 });
  const cream = new THREE.MeshStandardMaterial({ color: '#FDF3D5', roughness: 0.46, metalness: 0.15 });
  const gold = new THREE.MeshStandardMaterial({ color: '#CFA055', roughness: 0.3, metalness: 0.8 });

  const hull = new THREE.Mesh(new THREE.BoxGeometry(3.2, 3.0, 14), olive);
  hull.castShadow = true;
  g.add(hull);
  const nose = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.2, 2.4), cream);
  nose.position.set(0, -0.2, 8.0);
  g.add(nose);
  const wing = new THREE.Mesh(new THREE.BoxGeometry(19.5, 0.42, 3.4), cream);
  wing.position.set(0, 1.3, 0.5);
  wing.castShadow = true;
  g.add(wing);
  const tailWing = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.35, 1.8), olive);
  tailWing.position.set(0, 1.2, -6.4);
  g.add(tailWing);
  const fin = new THREE.Mesh(new THREE.BoxGeometry(0.42, 3.4, 2.4), gold);
  fin.position.set(0, 2.8, -6.2);
  g.add(fin);

  // Twin spinning prop hubs
  [-4.6, 4.6].forEach((x) => {
    const engine = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.1, 2.0), gold);
    engine.position.set(x, 0.85, 2.0);
    g.add(engine);
  });
  return g;
}
