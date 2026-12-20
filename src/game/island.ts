import * as THREE from 'three';
import { ISLAND_RADIUS, LANDMARKS, WATER_LEVEL } from './catalog';
import { groundHeightAt, roadFactorAt, type CircleCollider } from './simulation';
import {
  buildJeep,
  buildPalmTree,
  buildSandbagWall,
  buildSupplyCrate,
  buildTent,
  buildWatchtower,
} from './models';

export interface BuiltIsland {
  group: THREE.Group;
  waterMesh: THREE.Mesh;
  colliders: CircleCollider[];
  crateMeshes: { id: string; mesh: THREE.Group; x: number; y: number; z: number }[];
  jeepMeshes: { id: string; mesh: THREE.Group; x: number; y: number; z: number; yaw: number }[];
  safeZoneRing: THREE.Mesh;
  safeZoneWall: THREE.Mesh;
  update: (time: number, safeCenterX: number, safeCenterZ: number, safeRadius: number) => void;
}

function createIslandAlbedoTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, size, size);
  // Subtle voxel-grain noise so terrain vertex colors read richly
  for (let y = 0; y < size; y += 8) {
    for (let x = 0; x < size; x += 8) {
      const v = 236 + Math.floor(Math.random() * 20);
      ctx.fillStyle = `rgb(${v},${v},${v - 6})`;
      ctx.fillRect(x, y, 8, 8);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(16, 16);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createBumpTexture(): THREE.CanvasTexture {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 600; i++) {
    const shade = 95 + Math.floor(Math.random() * 66);
    ctx.fillStyle = `rgb(${shade},${shade},${shade})`;
    ctx.fillRect(Math.random() * size, Math.random() * size, 6, 6);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(18, 18);
  return tex;
}

/** Deterministic pseudo-random helper so island layout stays consistent across reloads. */
function mulberry32(seed: number): () => number {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function buildTropicalIsland(maxAnisotropy: number, isSoftwareGl: boolean): BuiltIsland {
  const group = new THREE.Group();
  const colliders: CircleCollider[] = [];
  const rand = mulberry32(20261220);

  // Terrain heightmap mesh with vertex coloring (Earth, Olive, Gold Beach, Roads)
  const size = 250;
  const segs = isSoftwareGl ? 68 : 96;
  const terrainGeo = new THREE.PlaneGeometry(size, size, segs, segs);
  terrainGeo.rotateX(-Math.PI / 2);

  const pos = terrainGeo.attributes.position as THREE.BufferAttribute;
  const colors = new Float32Array(pos.count * 3);

  const colDeepOlive = new THREE.Color('#386114');
  const colOlive = new THREE.Color('#5C872B');
  const colGrassWarm = new THREE.Color('#749C39');
  const colSand = new THREE.Color('#D3B474');
  const colRoad = new THREE.Color('#9C7944');
  const colShore = new THREE.Color('#B89C62');
  const tmp = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const y = groundHeightAt(x, z);
    pos.setY(i, y);

    const road = roadFactorAt(x, z);
    if (y < 0.15) {
      tmp.copy(colShore);
    } else if (y < 1.1) {
      tmp.lerpColors(colSand, colOlive, (y - 0.15) / 0.95);
    } else {
      const slopeShade = Math.max(0, Math.min(1, (y - 1.5) / 6.5));
      tmp.lerpColors(colOlive, colDeepOlive, slopeShade * 0.65);
      if (Math.sin(x * 0.18 + z * 0.14) > 0.35) {
        tmp.lerp(colGrassWarm, 0.35);
      }
    }
    if (road > 0.05 && y > 0.35) {
      tmp.lerp(colRoad, road * 0.85);
    }
    colors[i * 3] = tmp.r;
    colors[i * 3 + 1] = tmp.g;
    colors[i * 3 + 2] = tmp.b;
  }

  terrainGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  terrainGeo.computeVertexNormals();

  const albedoTex = createIslandAlbedoTexture(maxAnisotropy);
  const bumpTex = createBumpTexture();

  const terrainMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    vertexColors: true,
    map: albedoTex,
    bumpMap: bumpTex,
    bumpScale: 0.16,
    roughness: 0.88,
    metalness: 0.02,
    flatShading: true,
  });

  const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
  terrainMesh.receiveShadow = true;
  group.add(terrainMesh);

  // Sunlit turquoise-emerald tropical ocean extending to horizon
  const waterGeo = new THREE.PlaneGeometry(540, 540, isSoftwareGl ? 16 : 32, isSoftwareGl ? 16 : 32);
  waterGeo.rotateX(-Math.PI / 2);
  const waterMat = new THREE.MeshStandardMaterial({
    color: '#2B8E9B',
    roughness: 0.22,
    metalness: 0.18,
    transparent: true,
    opacity: 0.86,
  });
  const waterMesh = new THREE.Mesh(waterGeo, waterMat);
  waterMesh.position.y = WATER_LEVEL;
  waterMesh.receiveShadow = true;
  group.add(waterMesh);

  // Golden shallow shoreline foam ring
  const foamGeo = new THREE.RingGeometry(ISLAND_RADIUS - 14, ISLAND_RADIUS - 7, 48);
  foamGeo.rotateX(-Math.PI / 2);
  const foamMesh = new THREE.Mesh(
    foamGeo,
    new THREE.MeshBasicMaterial({ color: '#FDF3D5', transparent: true, opacity: 0.22, depthWrite: false })
  );
  foamMesh.position.y = WATER_LEVEL + 0.04;
  group.add(foamMesh);

  // Major landmarks: Watchtowers
  const watchtowerSpots: [number, number][] = [
    [LANDMARKS[0].x, LANDMARKS[0].z], // central Watchtower visible right from spawn!
    [LANDMARKS[4].x, LANDMARKS[4].z], // North Post
    [LANDMARKS[2].x, LANDMARKS[2].z], // Olive Ridge
  ];
  watchtowerSpots.forEach(([x, z], idx) => {
    const wt = buildWatchtower();
    const y = groundHeightAt(x, z);
    wt.position.set(x, y - 0.15, z);
    wt.rotation.y = idx * 0.9;
    group.add(wt);
    colliders.push({ x, z, r: 2.6 });
  });

  // Military tents
  const tentSpots: [number, number, number][] = [
    [12, -16, 0.3],
    [-12, -14, -0.45],
    [42, -16, 1.1],
    [48, -8, -0.6],
    [-16, 48, 0.25],
    [-25, 42, 1.4],
    [52, 36, -1.1],
    [22, -52, 0.5],
  ];
  tentSpots.forEach(([x, z, rot]) => {
    const t = buildTent();
    t.position.set(x, groundHeightAt(x, z) - 0.1, z);
    t.rotation.y = rot;
    group.add(t);
    colliders.push({ x, z, r: 2.9 });
  });

  // Sandbag cover barriers around landmarks and roads
  const bagSpots: [number, number, number][] = [
    [6, -4, 0.2],
    [-6, -4, -0.2],
    [0, 6, 0],
    [26, -24, 0.8],
    [-26, -26, -0.7],
    [34, 24, 1.2],
    [-34, 18, -1.0],
    [14, 34, 0.3],
    [-10, -40, 0.1],
  ];
  bagSpots.forEach(([x, z, rot]) => {
    const sb = buildSandbagWall();
    sb.position.set(x, groundHeightAt(x, z) - 0.08, z);
    sb.rotation.y = rot;
    group.add(sb);
    colliders.push({ x, z, r: 1.65 });
  });

  // Palm trees scattered organically around ridges & beaches (avoiding roads & landmarks)
  let palmsPlaced = 0;
  for (let i = 0; i < 160 && palmsPlaced < 54; i++) {
    const angle = rand() * Math.PI * 2;
    const rad = 18 + rand() * (ISLAND_RADIUS - 32);
    const x = Math.cos(angle) * rad;
    const z = Math.sin(angle) * rad;
    const y = groundHeightAt(x, z);
    if (y < 0.85 || roadFactorAt(x, z) > 0.2) continue;
    const tooClose = colliders.some((c) => Math.hypot(x - c.x, z - c.z) < c.r + 4.5);
    if (tooClose) continue;
    const scale = 0.85 + rand() * 0.45;
    const palm = buildPalmTree(scale);
    palm.position.set(x, y - 0.18, z);
    palm.rotation.y = rand() * Math.PI * 2;
    group.add(palm);
    colliders.push({ x, z, r: 0.72 * scale });
    palmsPlaced++;
  }

  // Instanced voxel rocks with per-instance color/scale variation
  const rockGeo = new THREE.DodecahedronGeometry(1.15, 0);
  const rockMat = new THREE.MeshStandardMaterial({ roughness: 0.92, metalness: 0.04, flatShading: true });
  const rockCount = 42;
  const rockMesh = new THREE.InstancedMesh(rockGeo, rockMat, rockCount);
  rockMesh.receiveShadow = true;
  rockMesh.castShadow = !isSoftwareGl;
  const dummy = new THREE.Object3D();
  const rockColor = new THREE.Color();
  let rocksPlaced = 0;
  for (let i = 0; i < 120 && rocksPlaced < rockCount; i++) {
    const a = rand() * Math.PI * 2;
    const r = 14 + rand() * (ISLAND_RADIUS - 24);
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    const y = groundHeightAt(x, z);
    if (y < 0.2 || roadFactorAt(x, z) > 0.15) continue;
    if (Math.hypot(x, z - 22) < 12) continue;
    if (colliders.some((c) => Math.hypot(x - c.x, z - c.z) < c.r + 2.8)) continue;
    const s = 0.75 + rand() * 1.1;
    dummy.position.set(x, y + s * 0.35, z);
    dummy.rotation.set(rand() * 0.5, rand() * Math.PI * 2, rand() * 0.5);
    dummy.scale.set(s * (0.9 + rand() * 0.4), s * (0.65 + rand() * 0.35), s * (0.9 + rand() * 0.4));
    dummy.updateMatrix();
    rockMesh.setMatrixAt(rocksPlaced, dummy.matrix);
    rockColor.set(rand() > 0.5 ? '#6E665A' : '#857863');
    rockMesh.setColorAt(rocksPlaced, rockColor);
    if (s > 1.15) colliders.push({ x, z, r: s * 0.95 });
    rocksPlaced++;
  }
  rockMesh.count = rocksPlaced;
  rockMesh.instanceMatrix.needsUpdate = true;
  if (rockMesh.instanceColor) rockMesh.instanceColor.needsUpdate = true;
  rockMesh.computeBoundingSphere();
  group.add(rockMesh);

  // Instanced low-poly bush clumps (richer organic silhouette than stark cones)
  const tuftGeo = new THREE.DodecahedronGeometry(0.42, 0);
  const tuftMat = new THREE.MeshStandardMaterial({ roughness: 0.9, metalness: 0.0, flatShading: true });
  const tuftCount = 86;
  const tuftMesh = new THREE.InstancedMesh(tuftGeo, tuftMat, tuftCount);
  let tufts = 0;
  for (let i = 0; i < 220 && tufts < tuftCount; i++) {
    const a = rand() * Math.PI * 2;
    const r = 10 + rand() * (ISLAND_RADIUS - 32);
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    const y = groundHeightAt(x, z);
    if (y < 1.2 || roadFactorAt(x, z) > 0.1 || Math.hypot(x, z - 22) < 9) continue;
    const s = 0.72 + rand() * 0.85;
    dummy.position.set(x, y + 0.18 * s, z);
    dummy.rotation.set(rand() * 0.25, rand() * Math.PI, rand() * 0.25);
    dummy.scale.set(s * 1.35, s * 0.65, s * 1.15);
    dummy.updateMatrix();
    tuftMesh.setMatrixAt(tufts, dummy.matrix);
    rockColor.set(rand() > 0.45 ? '#5E8A29' : '#3E6B15');
    tuftMesh.setColorAt(tufts, rockColor);
    tufts++;
  }
  tuftMesh.count = tufts;
  tuftMesh.instanceMatrix.needsUpdate = true;
  if (tuftMesh.instanceColor) tuftMesh.instanceColor.needsUpdate = true;
  tuftMesh.computeBoundingSphere();
  group.add(tuftMesh);

  // Glowing golden supply crates at key tactical spots
  const crateSpots: [number, number][] = [
    [0, -5],
    [38, -12],
    [-38, -18],
    [-12, 42],
    [16, -48],
    [48, 30],
  ];
  const crateMeshes = crateSpots.map(([x, z], idx) => {
    const mesh = buildSupplyCrate();
    const y = groundHeightAt(x, z);
    mesh.position.set(x, y, z);
    group.add(mesh);
    colliders.push({ x, z, r: 1.05 });
    return { id: `crate_${idx}`, mesh, x, y, z };
  });

  // Olive tactical Jeeps parked along roads
  const jeepSpots: [number, number, number][] = [
    [10, 14, 0.35],
    [-32, 6, -1.2],
    [28, -32, 2.2],
  ];
  const jeepMeshes = jeepSpots.map(([x, z, yaw], idx) => {
    const mesh = buildJeep();
    const y = groundHeightAt(x, z);
    mesh.position.set(x, y, z);
    mesh.rotation.y = yaw;
    group.add(mesh);
    return { id: `jeep_${idx}`, mesh, x, y, z, yaw };
  });

  // Shimmering Golden Safe Zone barrier cylinder + ground ring
  const wallGeo = new THREE.CylinderGeometry(1, 1, 46, 56, 1, true);
  const wallMat = new THREE.MeshBasicMaterial({
    color: '#CFA055',
    transparent: true,
    opacity: 0.2,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const safeZoneWall = new THREE.Mesh(wallGeo, wallMat);
  safeZoneWall.position.y = 20;
  group.add(safeZoneWall);

  const ringGeo = new THREE.RingGeometry(0.985, 1.0, 64);
  ringGeo.rotateX(-Math.PI / 2);
  const safeZoneRing = new THREE.Mesh(
    ringGeo,
    new THREE.MeshBasicMaterial({ color: '#F5CE7A', side: THREE.DoubleSide, transparent: true, opacity: 0.9, depthWrite: false })
  );
  safeZoneRing.position.y = 4.2;
  group.add(safeZoneRing);

  return {
    group,
    waterMesh,
    colliders,
    crateMeshes,
    jeepMeshes,
    safeZoneRing,
    safeZoneWall,
    update(time, safeCenterX, safeCenterZ, safeRadius) {
      waterMesh.position.y = WATER_LEVEL + Math.sin(time * 1.1) * 0.12;
      safeZoneWall.position.set(safeCenterX, 20, safeCenterZ);
      safeZoneWall.scale.set(safeRadius, 1, safeRadius);
      safeZoneRing.position.set(safeCenterX, groundHeightAt(safeCenterX, safeCenterZ) + 2.8, safeCenterZ);
      safeZoneRing.scale.set(safeRadius, 1, safeRadius);
      (safeZoneWall.material as THREE.MeshBasicMaterial).opacity = 0.16 + Math.sin(time * 2.4) * 0.04;
    },
  };
}
