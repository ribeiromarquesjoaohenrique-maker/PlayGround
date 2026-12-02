import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js';

/* ------------------------------------------------------------------ */
/*  NOCTURNE // THE LAST SIGNAL                                        */
/*  Single-file Three.js campaign. Original visuals, audio and code.    */
/* ------------------------------------------------------------------ */

const $ = (id) => document.getElementById(id);
const canvas = $('game');
const isCoarse = matchMedia('(pointer: coarse)').matches;
const MAX_DPR = isCoarse ? 1.25 : 1.5;
if (isCoarse) document.body.classList.add('touch-ui');

const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: !isCoarse,
  alpha: false,
  stencil: false,
  powerPreference: 'high-performance'
});
renderer.setPixelRatio(Math.min(devicePixelRatio || 1, MAX_DPR));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.28;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x171217);
scene.fog = new THREE.FogExp2(0x171217, 0.026);
const camera = new THREE.PerspectiveCamera(74, innerWidth / innerHeight, 0.08, 110);
camera.position.set(0, 1.7, 8);
scene.add(camera);

const hemi = new THREE.HemisphereLight(0xffc7b2, 0x241d2a, 1.65);
scene.add(hemi);
const keyLight = new THREE.DirectionalLight(0xffd5bd, 2.2);
keyLight.position.set(-7, 14, 9);
keyLight.castShadow = true;
keyLight.shadow.mapSize.set(isCoarse ? 512 : 1024, isCoarse ? 512 : 1024);
keyLight.shadow.camera.left = -25;
keyLight.shadow.camera.right = 25;
keyLight.shadow.camera.top = 22;
keyLight.shadow.camera.bottom = -18;
keyLight.shadow.camera.near = 1;
keyLight.shadow.camera.far = 48;
keyLight.shadow.bias = -0.0006;
keyLight.shadow.normalBias = 0.02;
scene.add(keyLight);
scene.add(keyLight.target);
const accentLight = new THREE.PointLight(0xe83e42, 26, 30, 2);
accentLight.position.set(0, 6, -17);
scene.add(accentLight);
const fillLight = new THREE.DirectionalLight(0xb9c8e4, 0.72);
fillLight.position.set(7, 7, 14);
scene.add(fillLight);

/* ------------------------------- Data ----------------------------- */
const chapters = [
  { name: 'I · THE ASHEN PSALM', short: 'THE ASHEN PSALM', title: 'THE ASHEN GATE', hue: 0xb85242, floor: 0x302320, sky: 0x241619, enemies: ['CINDER', 'HOUND', 'ACOLYTE'], bosses: ['THE WARDEN', 'THE BELLSAINT', 'MOTHER OF ASH', 'THE RED DEACON'] },
  { name: 'II · THE DROWNED CHOIR', short: 'THE DROWNED CHOIR', title: 'THE FLOOD CHAMBER', hue: 0x46a9aa, floor: 0x1d3035, sky: 0x101f2a, enemies: ['DROWNED', 'EEL', 'SIREN'], bosses: ['THE TIDAL KING', 'VESPER', 'THE GUTTER SAINT', 'CHOIR ZERO'] },
  { name: 'III · IRON EDEN', short: 'IRON EDEN', title: 'THE GARDEN OF TEETH', hue: 0xb7a057, floor: 0x373321, sky: 0x272519, enemies: ['THORN', 'GRAFT', 'GOLIATH'], bosses: ['THE HARVESTER', 'SAINT HELIX', 'THE ROOT-MIND', 'EDEN-NULL'] },
  { name: 'IV · THE PALE ENGINE', short: 'THE PALE ENGINE', title: 'THE COLD FORGE', hue: 0x8e9dc0, floor: 0x272b36, sky: 0x171c2a, enemies: ['WISP', 'LANCER', 'MOURNER'], bosses: ['THE PALE JUDGE', 'SERAPH-9', 'THE CROWNLESS', 'THE ENGINE'] },
  { name: 'V · NOCTURNE', short: 'NOCTURNE', title: 'THE LAST SIGNAL', hue: 0xdb514e, floor: 0x332127, sky: 0x160e18, enemies: ['ECHO', 'KNIGHT', 'NULL'], bosses: ['THE FIRST MACHINE', 'THE LAST ANGEL', 'UNIT 00', 'THE CHOIR'] }
];
const layers = ['THE THRESHOLD', 'THE CATACOMBS', 'THE PROCESSION', 'THE DEEP'];
const layerSuffix = ['Threshold', 'Catacombs', 'Procession', 'Deep'];
const stageNames = [
  ['THE ASHEN GATE', 'BONE ORCHARD', 'A HOUSE OF CINDERS', 'RED RAIN', 'THE BELLSAINT'],
  ['BLACKWATER', 'THE SUNKEN MILE', 'SALT IN THE WOUND', 'DROWNED SIGNAL', 'VESPER, UNBOUND'],
  ['GARDEN OF TEETH', 'THE FALLOW', 'ROOTS OF MERCY', 'THE HARVEST ROAD', 'EDEN-NULL'],
  ['COLD START', 'PALE CIRCUIT', 'A THOUSAND WINDOWS', 'THE LAST FURNACE', 'SERAPH-9'],
  ['NOCTURNE', 'THE BORROWED SUN', 'MEMORY LEAK', 'A QUIET PLACE', 'THE LAST SIGNAL']
];

const state = {
  running: false, paused: false, dead: false,
  chapter: 0, layer: 0, stage: 0,
  health: 100, kills: 0, style: 0,
  startedAt: 0, elapsed: 0,
  weapon: 0, ammo: 6, dash: 0,
  velocity: new THREE.Vector3(),
  yaw: 0, pitch: 0,
  audio: null, sound: true,
  enemies: [], projectiles: [], effects: [],
  keys: {}, mobileMove: { x: 0, y: 0 }, mobileFiring: false,
  lastShot: 0, toastTimer: 0, pointerLocked: false,
  jumpY: 0, jumpVel: 0, viewKick: 0, muzzle: 0, hurt: 0,
  moveAmount: 0
};

const weaponData = [
  { name: 'SERVICE REVOLVER', ammo: 6, damage: 46, rate: 310, color: 0xffe6bd, spread: 0 },
  { name: 'KICKBACK SHOTGUN', ammo: 4, damage: 22, rate: 650, color: 0xffab77, spread: 0.075 },
  { name: 'RAIL DRIVER', ammo: 3, damage: 125, rate: 1000, color: 0x71eeff, spread: 0 }
];

const arenaGroup = new THREE.Group(); scene.add(arenaGroup);
const enemyGroup = new THREE.Group(); scene.add(enemyGroup);
const projectileGroup = new THREE.Group(); scene.add(projectileGroup);
const effectGroup = new THREE.Group(); scene.add(effectGroup);
const raycaster = new THREE.Raycaster();
const clock = new THREE.Clock();

const clamp = THREE.MathUtils.clamp;
const _m4 = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _move = new THREE.Vector3();
const _fwd = new THREE.Vector3();
const _right = new THREE.Vector3();
const _screenCenter = new THREE.Vector2(0, 0);
const _screenPoint = new THREE.Vector2();

/* --------------------------- Small helpers ------------------------ */
function resize() {
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, MAX_DPR));
  renderer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize, { passive: true });

function stageIndex() { return state.chapter * 20 + state.layer * 5 + state.stage; }
function stageTitle() {
  if (state.stage === 4) return chapters[state.chapter].bosses[state.layer];
  return state.stage === 0 && state.layer === 0
    ? chapters[state.chapter].title
    : stageNames[state.chapter][state.stage] + ' · ' + layerSuffix[state.layer];
}
function setScreen(id) {
  for (const s of document.querySelectorAll('.screen')) s.classList.add('hidden');
  if (id) $(id).classList.remove('hidden');
  $('mobile-controls').classList.toggle('hidden', !(isCoarse && id === 'game-hud'));
  $('pause-toggle').classList.toggle('hidden', !(isCoarse && id === 'game-hud'));
}
function toast(text, ms = 1900) {
  const el = $('toast');
  el.textContent = text;
  el.style.opacity = 1;
  state.toastTimer = ms / 1000;
}
function seeded(n) { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); }
function makeMat(color, roughness = 0.8, metalness = 0.1, emissive = 0) {
  return new THREE.MeshStandardMaterial({
    color, roughness, metalness,
    emissive: emissive || 0x000000,
    emissiveIntensity: emissive ? 1.35 : 0
  });
}
function disposeTree(object) {
  object.traverse((node) => {
    if (node.geometry) node.geometry.dispose();
    if (node.material) {
      if (Array.isArray(node.material)) node.material.forEach((m) => m.dispose());
      else node.material.dispose();
    }
  });
}
function clearGroup(group, dispose = false) {
  while (group.children.length) {
    const child = group.children.pop();
    if (dispose) disposeTree(child);
  }
}

/* Merge many static primitives into a handful of draw calls. */
function mergeGeos(list) {
  const prepared = [];
  let total = 0;
  for (const source of list) {
    const g = source.index ? source.toNonIndexed() : source;
    prepared.push(g);
    total += g.attributes.position.count;
  }
  const positions = new Float32Array(total * 3);
  const normals = new Float32Array(total * 3);
  const uvs = new Float32Array(total * 2);
  let offset = 0;
  for (const g of prepared) {
    const count = g.attributes.position.count;
    positions.set(g.attributes.position.array, offset * 3);
    if (g.attributes.normal) normals.set(g.attributes.normal.array, offset * 3);
    if (g.attributes.uv) uvs.set(g.attributes.uv.array, offset * 2);
    offset += count;
  }
  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  merged.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  merged.computeBoundingSphere();
  for (const g of prepared) g.dispose();
  return merged;
}

function mergeStatic(group) {
  group.updateMatrixWorld(true);
  const buckets = new Map();
  const meshes = [];
  group.traverse((node) => {
    if (node.isMesh && !Array.isArray(node.material)) meshes.push(node);
  });
  for (const mesh of meshes) {
    const key = mesh.material.uuid + (mesh.castShadow ? ':c' : ':n');
    let bucket = buckets.get(key);
    if (!bucket) {
      bucket = { material: mesh.material, cast: mesh.castShadow, geos: [] };
      buckets.set(key, bucket);
    }
    const g = mesh.geometry.clone();
    g.applyMatrix4(mesh.matrixWorld);
    bucket.geos.push(g);
  }
  for (const mesh of meshes) {
    mesh.removeFromParent();
    mesh.geometry.dispose();
  }
  for (const bucket of buckets.values()) {
    const merged = mergeGeos(bucket.geos);
    bucket.geos.forEach((geometry) => geometry.dispose());
    const mesh = new THREE.Mesh(merged, bucket.material);
    mesh.castShadow = bucket.cast;
    mesh.receiveShadow = true;
    group.add(mesh);
  }
}

/* Shared unit geometries: detailed enough, instanced by reference. */
const G = {
  box: new THREE.BoxGeometry(1, 1, 1),
  sphere: new THREE.SphereGeometry(0.5, 10, 7),
  sphereLo: new THREE.SphereGeometry(0.5, 7, 5),
  ico: new THREE.IcosahedronGeometry(0.5, 1),
  icoLo: new THREE.IcosahedronGeometry(0.5, 0),
  cyl: new THREE.CylinderGeometry(0.5, 0.5, 1, 8, 1),
  cyl6: new THREE.CylinderGeometry(0.5, 0.5, 1, 6, 1),
  cone: new THREE.ConeGeometry(0.5, 1, 7, 1),
  robe: new THREE.CylinderGeometry(0.3, 0.68, 1, 9, 1, true),
  torus: new THREE.TorusGeometry(0.5, 0.055, 4, 18),
  ring: new THREE.TorusGeometry(0.5, 0.022, 3, 22),
  capsule: new THREE.CapsuleGeometry(0.25, 0.55, 2, 6),
  octa: new THREE.OctahedronGeometry(0.5, 0)
};

/* ------------------------------ Arena ----------------------------- */
function addBox(parent, x, y, z, sx, sy, sz, mat, cast = true, receive = true) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), mat);
  mesh.position.set(x, y, z);
  mesh.castShadow = cast;
  mesh.receiveShadow = receive;
  parent.add(mesh);
  return mesh;
}
function addCyl(parent, x, y, z, radius, height, mat, seg = 8, cast = true) {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.78, radius, height, seg), mat);
  mesh.position.set(x, y, z);
  mesh.castShadow = cast;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}
function addRing(parent, x, y, z, radius, tube, mat, rotX = Math.PI / 2) {
  const mesh = new THREE.Mesh(new THREE.TorusGeometry(radius, tube, 4, 48), mat);
  mesh.position.set(x, y, z);
  mesh.rotation.x = rotX;
  parent.add(mesh);
  return mesh;
}

function buildArena() {
  clearGroup(arenaGroup, true);
  const c = chapters[state.chapter];
  scene.background.setHex(c.sky);
  scene.fog.color.setHex(c.sky);
  accentLight.color.setHex(c.hue);
  accentLight.position.set(0, 6.5, -17);
  camera.position.set(0, 1.7, 10);
  state.yaw = 0;
  state.pitch = 0;

  const floorMat = makeMat(c.floor, 0.9, 0.08);
  const wallMat = makeMat(new THREE.Color(c.floor).multiplyScalar(1.38), 0.8, 0.18);
  const upperMat = makeMat(new THREE.Color(c.floor).multiplyScalar(0.7), 0.88, 0.24);
  const trimMat = makeMat(c.hue, 0.33, 0.62, c.hue);
  const dark = makeMat(0x101015, 0.72, 0.32);
  const bone = makeMat(0x91847a, 0.82, 0.08);

  /* Floor: plate seams, compass sigil and a shallow processional aisle. */
  addBox(arenaGroup, 0, -0.55, 0, 48, 1, 48, floorMat, false, true);
  for (let i = -3; i <= 3; i++) {
    addBox(arenaGroup, i * 6.2, 0.012, 0, 0.055, 0.02, 43, dark, false, true);
    addBox(arenaGroup, 0, 0.012, i * 6.2, 43, 0.02, 0.055, dark, false, true);
  }
  addRing(arenaGroup, 0, 0.022, 3.4, 3.2, 0.055, trimMat);
  addRing(arenaGroup, 0, 0.022, 3.4, 5.4, 0.025, trimMat);
  addRing(arenaGroup, 0, 0.022, 3.4, 0.75, 0.08, trimMat);
  for (let i = 0; i < 8; i++) {
    const a = i / 8 * Math.PI * 2;
    const spoke = addBox(arenaGroup, Math.cos(a) * 4.3, 0.02, 3.4 + Math.sin(a) * 4.3, 0.035, 0.018, 1.7, trimMat, false, true);
    spoke.rotation.y = -a;
  }

  /* Perimeter walls, ribs and the tall shrine arch at the far end. */
  for (const side of [-1, 1]) {
    addBox(arenaGroup, side * 23.2, 5, 0, 1.6, 11, 48, wallMat);
    addBox(arenaGroup, side * 22.1, 0.7, 0, 1.2, 1.4, 48, dark, false, true);
    addBox(arenaGroup, side * 21.95, 2.1, 0, 0.08, 0.11, 46, trimMat, false, true);
    for (let i = 0; i < 9; i++) {
      const z = -19 + i * 4.8;
      addBox(arenaGroup, side * 22.1, 5, z, 0.75, 9.3, 0.8, upperMat);
      addBox(arenaGroup, side * 21.68, 5, z, 0.1, 7.4, 0.14, trimMat, false, true);
      addBox(arenaGroup, side * 21.65, 9.1, z, 0.16, 0.16, 4.2, trimMat, false, true);
    }
  }
  addBox(arenaGroup, 0, 5.4, -23.2, 48, 11.8, 1.6, wallMat);
  addBox(arenaGroup, 0, 0.8, -22.2, 48, 1.6, 1.1, dark, false, true);
  addBox(arenaGroup, 0, 10.2, -22.15, 46, 0.12, 0.08, trimMat, false, true);

  /* The shrine is the visual anchor: nested arch, suspended relic, candles. */
  addBox(arenaGroup, 0, 3.4, -21.3, 13.5, 6.8, 1.1, dark);
  addBox(arenaGroup, 0, 7.2, -20.8, 9, 0.35, 0.5, trimMat, false, true);
  addBox(arenaGroup, 0, 2.1, -20.75, 10.5, 0.22, 0.5, trimMat, false, true);
  for (const x of [-6.3, 6.3]) {
    addBox(arenaGroup, x, 3.7, -20.7, 0.62, 7.6, 0.8, upperMat);
    addBox(arenaGroup, x, 7.45, -20.6, 0.9, 0.22, 1.1, trimMat, false, true);
  }
  addRing(arenaGroup, 0, 5.1, -21.4, 4.4, 0.25, trimMat, 0);
  addRing(arenaGroup, 0, 5.1, -21.4, 5.15, 0.055, trimMat, 0);
  addCyl(arenaGroup, 0, 2.5, -20.35, 1.5, 2.2, upperMat, 10);
  addCyl(arenaGroup, 0, 1.55, -20.35, 2.1, 0.55, dark, 10);
  addBox(arenaGroup, 0, 4.4, -20.1, 0.16, 1.5, 0.16, trimMat, false, true);
  const relic = new THREE.Mesh(new THREE.OctahedronGeometry(0.85, 0), trimMat);
  relic.position.set(0, 5.3, -20.2);
  relic.rotation.set(0.5, 0.2, 0.35);
  arenaGroup.add(relic);
  for (const side of [-1, 1]) {
    addBox(arenaGroup, side * 4.2, 5.5, -19.6, 0.12, 0.12, 3.8, dark);
    for (let i = 0; i < 3; i++) {
      const z = -18.2 - i * 1.5;
      addCyl(arenaGroup, side * (4.2 + i * 0.45), 4.4 - i * 0.55, z, 0.05, 0.5, trimMat, 5, false);
      addCyl(arenaGroup, side * (4.2 + i * 0.45), 4.05 - i * 0.55, z, 0.1, 0.16, bone, 6, false);
    }
  }

  /* Fallen pillars, cover blocks and stepped side platforms. */
  for (let i = 0; i < 10; i++) {
    let a = seeded(stageIndex() * 23 + i + 1) * Math.PI * 2;
    let r = 8 + seeded(i + 4) * 7;
    let x = Math.cos(a) * r;
    let z = Math.sin(a) * r;
    if (Math.abs(x) < 4.5 && z > 1.5) continue;
    const h = 2.2 + seeded(i + 9) * 3.4;
    const w = 1.15 + seeded(i + 3) * 0.6;
    const d = 1.15 + seeded(i + 7) * 0.6;
    const pillar = addBox(arenaGroup, x, h / 2 - 0.1, z, w, h, d, wallMat);
    pillar.rotation.y = seeded(i + 1) * 0.5;
    addBox(arenaGroup, x, h + 0.04, z, w + 0.42, 0.24, d + 0.42, trimMat, false, true);
    addBox(arenaGroup, x, 0.55, z, w + 0.3, 0.6, d + 0.3, dark, false, true);
    if (i % 2 === 0) {
      const rune = addBox(arenaGroup, x, h * 0.58, z + d * 0.51, 0.09, h * 0.43, 0.02, trimMat, false, true);
      rune.rotation.y = pillar.rotation.y;
    }
  }
  for (const side of [-1, 1]) {
    addBox(arenaGroup, side * 14, 0.45, -2, 7.4, 0.9, 6.4, wallMat);
    addBox(arenaGroup, side * 14, 0.95, -2, 7.6, 0.12, 6.6, trimMat, false, true);
    for (let s = 0; s < 3; s++) {
      addBox(arenaGroup, side * (10.5 - s * 0.5), 0.16 + s * 0.24, 2.8, 1.6, 0.24, 1.2, dark);
    }
    for (let i = 0; i < 4; i++) {
      addCyl(arenaGroup, side * 17.4, 1.55, -5 + i * 2.1, 0.06, 1.15, trimMat, 5, false);
      addBox(arenaGroup, side * 17.4, 2.15, -5 + i * 2.1, 0.55, 0.06, 0.06, dark, false, true);
    }
    addCyl(arenaGroup, side * 16.2, 2.2, -12.6, 0.45, 4.2, upperMat, 7);
    addCyl(arenaGroup, side * 16.2, 4.22, -12.6, 0.56, 0.12, trimMat, 7, false);
    addCyl(arenaGroup, side * 16.2, 4.45, -12.6, 0.85, 0.3, dark, 7);
  }

  /* Overhead gantry, hanging chains and distant light wells. */
  addBox(arenaGroup, 0, 9.7, -8, 44, 0.5, 0.9, dark);
  addBox(arenaGroup, 0, 9.7, 2, 44, 0.4, 0.65, dark);
  for (const x of [-17, -8, 0, 8, 17]) {
    addBox(arenaGroup, x, 9.2, -8, 0.32, 1.4, 1.7, upperMat);
    addBox(arenaGroup, x, 8.45, -8, 0.13, 0.2, 0.13, trimMat, false, true);
  }
  for (let i = 0; i < 9; i++) {
    const x = (i - 4) * 5.4;
    const h = 4.5 + seeded(i + state.layer) * 3;
    const chain = addCyl(arenaGroup, x, 9.4 - h / 2, -14.5 - seeded(i + 4) * 4.5, 0.045, h, trimMat, 4, false);
    chain.rotation.z = (seeded(i + 5) - 0.5) * 0.28;
    addCyl(arenaGroup, x, 9.4 - h, -14.5 - seeded(i + 4) * 4.5, 0.28, 0.5, dark, 6, false);
  }
  for (let i = 0; i < 18; i++) {
    const side = i % 2 ? 1 : -1;
    const z = -20 + seeded(i + 31) * 38;
    const y = 2.4 + seeded(i + 12) * 5.6;
    const wick = new THREE.Mesh(new THREE.SphereGeometry(0.085 + seeded(i + 23) * 0.055, 6, 5), trimMat);
    wick.position.set(side * (21.3 - seeded(i + 2) * 0.4), y, z);
    arenaGroup.add(wick);
  }
  mergeStatic(arenaGroup);
}

/* --------------------------- Enemy models ------------------------- */
const enemyGeoCache = new Map();
const enemyMatCache = new Map();
const projectilePool = [];

function addPart(bucket, base, x, y, z, sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, rz = 0) {
  const g = base.clone();
  _e.set(rx, ry, rz);
  _q.setFromEuler(_e);
  _p.set(x, y, z);
  _s.set(sx, sy, sz);
  _m4.compose(_p, _q, _s);
  g.applyMatrix4(_m4);
  bucket.push(g);
}

function buildEnemyModel(kind, boss, layer) {
  const key = kind + (boss ? '|boss' : '');
  const cached = enemyGeoCache.get(key);
  if (cached) return cached;

  const B = [[], [], [], []];
  const quad = kind === 'HOUND' || kind === 'EEL';
  const floater = ['WISP', 'SIREN', 'ECHO'].includes(kind) || (boss && layer === 1);
  const heavy = ['GOLIATH', 'KNIGHT', 'GRAFT', 'THORN'].includes(kind) || (boss && layer === 2);
  const robed = ['ACOLYTE', 'DROWNED', 'MOURNER', 'SIREN', 'WISP', 'ECHO'].includes(kind) || (boss && layer === 1);
  const tall = ['LANCER', 'THORN'].includes(kind);

  if (quad) {
    /* Low, fast quadruped silhouette: long spine, four articulated legs. */
    addPart(B[0], G.sphere, 0, 1.0, 0, 1.25, 0.72, 1.8);
    addPart(B[1], G.ico, 0, 1.08, -0.1, 1.02, 0.55, 1.2, 0, 0.2, 0);
    addPart(B[3], G.box, 0, 1.28, -0.25, 0.72, 0.14, 1.35);
    for (const s of [-1, 1]) {
      addPart(B[1], G.sphereLo, s * 0.42, 1.08, 0.42, 0.55, 0.4, 0.68);
      addPart(B[3], G.box, s * 0.5, 1.23, 0.25, 0.42, 0.12, 0.58, 0, s * 0.2, s * 0.1);
      for (const z of [-0.62, 0.55]) {
        addPart(B[1], G.capsule, s * 0.52, 0.64, z, 0.34, 0.64, 0.42, 0, 0, s * 0.24);
        addPart(B[3], G.box, s * 0.55, 0.55, z + 0.16, 0.18, 0.34, 0.24, 0, 0, s * 0.18);
        addPart(B[1], G.box, s * 0.68, 0.16, z + (z > 0 ? 0.1 : 0), 0.3, 0.22, 0.44);
        addPart(B[3], G.cone, s * 0.68, 0.1, z + (z > 0 ? 0.34 : -0.12), 0.1, 0.26, 0.08, 1.45);
      }
    }
    addPart(B[1], G.cyl, 0, 1.1, 0.74, 0.5, 0.6, 0.6, Math.PI / 2);
    addPart(B[0], G.ico, 0, 1.07, 1.14, 0.6, 0.52, 0.72);
    addPart(B[1], G.box, 0, 0.92, 1.37, 0.34, 0.18, 0.34);
    addPart(B[3], G.box, 0, 1.2, 1.32, 0.42, 0.08, 0.26, -0.12);
    addPart(B[2], G.box, -0.14, 1.13, 1.48, 0.1, 0.038, 0.025);
    addPart(B[2], G.box, 0.14, 1.13, 1.48, 0.1, 0.038, 0.025);
    addPart(B[3], G.cone, -0.2, 1.38, 1.04, 0.11, 0.42, 0.1, -0.28);
    addPart(B[3], G.cone, 0.2, 1.38, 1.04, 0.11, 0.42, 0.1, -0.28);
    addPart(B[3], G.cone, 0, 1.34, 0.9, 0.09, 0.3, 0.09, -0.65);
    for (let i = 0; i < 4; i++) {
      addPart(B[3], G.cone, 0, 0.98 + i * 0.06, -0.72 - i * 0.3, 0.1 - i * 0.012, 0.55, 0.1, -0.9);
    }
  } else {
    /* Humanoid chassis. Robed cultists lose their legs to a long skirt. */
    if (!floater) {
      for (const s of [-1, 1]) {
        if (!robed) {
          addPart(B[1], G.capsule, s * 0.22, 0.72, 0, 0.43, 0.82, 0.42, 0, 0, s * 0.035);
          addPart(B[3], G.box, s * 0.23, 0.58, 0.16, 0.25, 0.18, 0.28);
        }
        addPart(B[0], G.box, s * 0.24, 0.19, 0.08, 0.35, 0.32, 0.58);
        addPart(B[1], G.box, s * 0.24, 0.08, 0.28, 0.3, 0.14, 0.24);
        addPart(B[1], G.box, s * 0.23, 1.15, 0, 0.38, 0.3, 0.4);
      }
    }
    addPart(B[1], G.box, 0, 1.28, 0, 0.68, 0.4, 0.44);
    addPart(B[0], G.box, 0, 1.64, 0, 0.84, 0.63, 0.48);
    addPart(B[3], G.box, 0, 1.69, 0.265, 0.6, 0.4, 0.11);
    if (heavy) {
      addPart(B[3], G.box, 0, 1.55, 0.33, 0.46, 0.14, 0.08);
      addPart(B[1], G.box, 0, 1.36, 0.29, 0.5, 0.11, 0.09);
    }
    addPart(B[2], G.box, 0, 1.76, 0.33, 0.052, 0.22, 0.02);
    addPart(B[2], G.box, 0, 1.62, 0.33, 0.17, 0.024, 0.018);

    if (robed) {
      addPart(B[1], G.robe, 0, 0.72, 0, 1.08, 1.42, 0.96);
      for (let i = 0; i < 9; i++) {
        const a = i / 9 * Math.PI * 2;
        addPart(B[1], G.box, Math.cos(a) * 0.42, 0.12, Math.sin(a) * 0.42, 0.12, 0.3, 0.07, 0, -a, 0);
      }
    }

    /* Arms, gauntlets and shoulder armour. */
    for (const s of [-1, 1]) {
      addPart(B[3], G.sphereLo, s * 0.55, 1.86, 0, heavy ? 0.68 : 0.47, 0.32, 0.5);
      if (floater) {
        addPart(B[1], G.cone, s * 0.64, 1.55, 0, 0.36, 0.9, 0.34, 0, 0, s * 2.9);
        addPart(B[0], G.box, s * 0.78, 1.15, 0.2, 0.2, 0.16, 0.28);
      } else {
        addPart(B[0], G.capsule, s * 0.58, 1.53, 0, 0.4, 0.72, 0.4, 0, 0, s * 0.16);
        addPart(B[1], G.box, s * 0.62, 1.17, 0.06, 0.27, 0.5, 0.3, s * 0.08, 0, s * 0.05);
        addPart(B[0], G.box, s * 0.65, 0.9, 0.09, 0.23, 0.22, 0.28);
      }
    }

    /* Head and faction-specific helmets / hoods. */
    if (kind === 'KNIGHT' || kind === 'GOLIATH' || (boss && layer === 2)) {
      addPart(B[1], G.box, 0, 2.14, 0, 0.46, 0.48, 0.48);
      addPart(B[3], G.box, 0, 2.19, 0.04, 0.36, 0.34, 0.42);
      addPart(B[2], G.box, 0, 2.16, 0.27, 0.22, 0.045, 0.025);
      addPart(B[3], G.cone, 0, 2.48, 0, 0.13, 0.4, 0.13);
      for (const s of [-1, 1]) addPart(B[1], G.cyl, s * 0.25, 2.34, 0, 0.07, 0.34, 0.07, 0, 0, s * 0.45);
    } else if (robed) {
      addPart(B[1], G.sphere, 0, 2.1, 0, 0.44, 0.46, 0.44);
      addPart(B[1], G.cone, 0, 2.22, -0.04, 0.64, 0.55, 0.58);
      addPart(B[1], G.box, 0, 2.06, 0.19, 0.24, 0.2, 0.14);
      addPart(B[2], G.box, -0.055, 2.105, 0.267, 0.055, 0.028, 0.018);
      addPart(B[2], G.box, 0.055, 2.105, 0.267, 0.055, 0.028, 0.018);
    } else {
      addPart(B[1], G.sphere, 0, 2.12, 0, 0.44, 0.48, 0.44);
      addPart(B[0], G.box, 0, 2.09, 0.21, 0.31, 0.19, 0.16);
      addPart(B[2], G.box, 0, 2.14, 0.3, 0.18, 0.035, 0.02);
      addPart(B[3], G.box, 0, 2.33, 0, 0.17, 0.16, 0.14);
    }

    /* Signature weapons / accessories. */
    if (kind === 'LANCER' || tall) {
      addPart(B[3], G.cyl, 0.82, 1.62, 0.2, 0.06, 2.65, 0.06, 0, 0, -0.08);
      addPart(B[2], G.cone, 0.71, 2.98, 0.2, 0.18, 0.62, 0.18);
      addPart(B[1], G.cone, -0.72, 1.82, 0, 0.16, 0.55, 0.16);
    }
    if (kind === 'ACOLYTE' || kind === 'DROWNED' || kind === 'MOURNER' || (robed && !floater)) {
      addPart(B[3], G.cyl, 0.72, 1.4, 0.14, 0.055, 1.9, 0.055);
      addPart(B[2], G.ico, 0.72, 2.36, 0.14, 0.28, 0.3, 0.28);
      addPart(B[2], G.ring, 0.72, 2.36, 0.14, 0.5, 0.5, 0.5);
    }
    if (heavy) {
      addPart(B[3], G.box, -0.7, 1.38, 0.16, 0.26, 0.95, 0.78, 0, 0, 0.06);
      addPart(B[2], G.box, -0.83, 1.46, 0.18, 0.035, 0.5, 0.5);
      addPart(B[1], G.cyl, 0.76, 1.6, 0.22, 0.09, 1.55, 0.09, 0, 0, 0.03);
      addPart(B[3], G.box, 0.8, 2.34, 0.22, 0.55, 0.38, 0.42);
    }
    if (floater) {
      if (!boss) {
        addPart(B[2], G.torus, 0, 2.5, -0.3, 1.0, 1.0, 1.0, 0);
        addPart(B[2], G.torus, 0, 2.5, -0.36, 1.28, 1.28, 1.28, 0);
      }
      for (let i = 0; i < 5; i++) {
        const a = i / 5 * Math.PI * 2;
        addPart(B[2], G.octa, Math.cos(a) * 1.05, 1.45 + (i % 2) * 0.6, Math.sin(a) * 1.05, 0.12, 0.24, 0.12, a, a, 0);
      }
    }
    if (kind === 'WISP' || kind === 'ECHO') {
      addPart(B[2], G.octa, 0, 1.7, 0.36, 0.16, 0.24, 0.16);
    }
    if (kind === 'NULL') {
      for (const s of [-1, 1]) {
        addPart(B[1], G.cyl, s * 0.3, 1.56, -0.3, 0.07, 1.2, 0.07, 0.3, 0, s * 0.35);
      }
      addPart(B[2], G.ring, 0, 1.82, -0.28, 0.95, 0.95, 0.95, 0);
    }
  }

  /* Boss regalia: crown, twin halos, wing fins, core and orbiting shards. */
  if (boss) {
    for (let i = 0; i < 5; i++) {
      const a = i / 5 * Math.PI * 2;
      addPart(B[3], G.cone, Math.cos(a) * 0.27, 2.48, Math.sin(a) * 0.27, 0.075, 0.34 + (i % 2) * 0.15, 0.075);
    }
    addPart(B[2], G.torus, 0, 2.56, -0.34, 1.08, 1.08, 1.08, 0);
    addPart(B[2], G.torus, 0, 2.56, -0.41, 1.42, 1.42, 1.42, 0);
    addPart(B[2], G.ico, 0, 1.68, 0.38, 0.28, 0.3, 0.16);
    for (const s of [-1, 1]) {
      for (let i = 0; i < 3; i++) {
        addPart(B[1], G.cone, s * (0.74 + i * 0.19), 2.05 + i * 0.16, -0.34 - i * 0.05, 0.2 - i * 0.025, 0.95 - i * 0.13, 0.13, 0, 0, s * (0.56 + i * 0.12));
        addPart(B[2], G.octa, s * (1.06 + i * 0.16), 2.62 + i * 0.1, -0.34 - i * 0.05, 0.07, 0.14, 0.07, 0, 0, 0);
      }
    }
    for (let i = 0; i < 6; i++) {
      const a = i / 6 * Math.PI * 2 + 0.4;
      addPart(B[2], G.octa, Math.cos(a) * 1.45, 1.2 + (i % 3) * 0.55, Math.sin(a) * 1.45, 0.11, 0.22, 0.11, a, a, 0);
    }
  }

  const merged = B.map((bucket) => (bucket.length ? mergeGeos(bucket) : null));
  const result = { geos: merged, archetype: quad ? 'quad' : floater ? 'float' : heavy ? 'heavy' : tall ? 'tall' : robed ? 'robed' : 'soldier' };
  enemyGeoCache.set(key, result);
  return result;
}

function getEnemyMats(kind, boss) {
  const key = state.chapter + '|' + kind + (boss ? '|boss' : '');
  if (enemyMatCache.has(key)) return enemyMatCache.get(key);
  const chapterHue = new THREE.Color(chapters[state.chapter].hue);
  let base = 0x9b5151;
  if (kind === 'HOUND' || kind === 'EEL') base = 0x9d473b;
  if (kind === 'WISP' || kind === 'SIREN') base = 0x55c7c2;
  if (kind === 'GOLIATH' || kind === 'KNIGHT') base = 0xb29b69;
  if (kind === 'ECHO' || kind === 'NULL') base = 0x81536a;
  const fleshColor = new THREE.Color(base).lerp(chapterHue, 0.18);
  const glowColor = boss ? 0xffd1b8 : (state.chapter === 1 ? 0x7ef4ef : 0xff7156);
  const flesh = new THREE.MeshStandardMaterial({
    color: fleshColor,
    roughness: 0.58,
    metalness: 0.26,
    emissive: boss ? chapterHue : new THREE.Color(base).multiplyScalar(0.22),
    emissiveIntensity: boss ? 0.16 : 1
  });
  const dark = new THREE.MeshStandardMaterial({ color: 0x16141a, roughness: 0.74, metalness: 0.48 });
  const glow = new THREE.MeshBasicMaterial({ color: glowColor, toneMapped: false });
  const armour = new THREE.MeshStandardMaterial({
    color: new THREE.Color(0x8d8174).lerp(chapterHue, 0.22),
    roughness: 0.52,
    metalness: 0.58
  });
  const mats = [flesh, dark, glow, armour];
  enemyMatCache.set(key, mats);
  return mats;
}

function createEnemy(kind, index, boss = false) {
  const model = buildEnemyModel(kind, boss, state.layer);
  const mats = getEnemyMats(kind, boss);
  const root = new THREE.Group();
  model.geos.forEach((geo, i) => {
    if (!geo) return;
    const mesh = new THREE.Mesh(geo, mats[i]);
    mesh.castShadow = !isCoarse;
    mesh.receiveShadow = false;
    mesh.userData.enemyRoot = root;
    root.add(mesh);
  });

  let angle = (index * 2.399 + state.stage) * 1.0;
  let radius = boss ? 11 : 9 + seeded(index * 3 + state.stage) * 7;
  let spawnX = Math.cos(angle) * radius;
  let spawnZ = -6 + Math.sin(angle) * radius;
  for (let attempt = 0; attempt < 5; attempt++) {
    if (Math.hypot(spawnX, spawnZ - 10) > (boss ? 9 : 7.5)) break;
    angle += 1.9;
    radius = Math.max(radius, boss ? 11.5 : 10);
    spawnX = Math.cos(angle) * radius;
    spawnZ = -6 + Math.sin(angle) * radius;
  }
  root.position.set(spawnX, 0, spawnZ);
  const maxHp = boss
    ? 430 + state.chapter * 90 + state.layer * 45
    : model.archetype === 'heavy' ? 150 : model.archetype === 'tall' ? 105 : 82;
  const e = {
    kind, boss, maxHp, hp: maxHp,
    attack: 1.6 + seeded(index + 15) * 1.2,
    phase: seeded(index + 4) * 6.28,
    alive: true,
    archetype: model.archetype,
    baseY: model.archetype === 'float' ? 0.75 : 0,
    aimHeight: model.archetype === 'float' ? 2.35 : 1.55,
    radius: boss ? 1.15 : model.archetype === 'heavy' ? 0.9 : 0.65
  };
  root.userData.enemy = e;
  root.scale.setScalar(boss ? 1.55 : model.archetype === 'heavy' ? 1.16 : model.archetype === 'quad' ? 0.96 : 1);
  root.position.y = e.baseY;
  enemyGroup.add(root);
  state.enemies.push(root);
  return root;
}

/* -------------------------- FX and audio -------------------------- */
let glowTexture = null;
function getGlowTexture() {
  if (glowTexture) return glowTexture;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const ctx = c.getContext('2d');
  const grad = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.2, 'rgba(255,244,220,0.95)');
  grad.addColorStop(0.5, 'rgba(255,180,120,0.45)');
  grad.addColorStop(1, 'rgba(255,120,80,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);
  glowTexture = new THREE.CanvasTexture(c);
  glowTexture.colorSpace = THREE.SRGBColorSpace;
  return glowTexture;
}

function spawnBurst(position, color, count = 12, speed = 5, size = 0.085) {
  const positions = new Float32Array(count * 3);
  const velocities = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const up = (Math.random() - 0.15) * 0.9;
    positions[i * 3] = 0;
    positions[i * 3 + 1] = 0;
    positions[i * 3 + 2] = 0;
    velocities[i * 3] = Math.cos(a) * (0.4 + Math.random() * speed);
    velocities[i * 3 + 1] = up * speed;
    velocities[i * 3 + 2] = Math.sin(a) * (0.4 + Math.random() * speed);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const mat = new THREE.PointsMaterial({
    color, size, transparent: true, opacity: 1,
    depthWrite: false, blending: THREE.AdditiveBlending,
    sizeAttenuation: true
  });
  const points = new THREE.Points(geo, mat);
  points.position.copy(position);
  effectGroup.add(points);
  state.effects.push({ object: points, time: 0.6, max: 0.6, kind: 'points', velocities });
}

function spawnBeam(from, to, color) {
  const geo = new THREE.BufferGeometry().setFromPoints([from, to]);
  const mat = new THREE.LineBasicMaterial({
    color, transparent: true, opacity: 0.95,
    blending: THREE.AdditiveBlending, depthWrite: false
  });
  const line = new THREE.Line(geo, mat);
  effectGroup.add(line);
  state.effects.push({ object: line, time: 0.16, max: 0.16, kind: 'line' });
}

function startAudio() {
  if (!state.sound) return;
  try {
    if (!state.audio) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const master = ctx.createGain();
      master.gain.value = 0.18;
      master.connect(ctx.destination);
      const bass = ctx.createOscillator();
      const bassGain = ctx.createGain();
      bass.type = 'sawtooth';
      bass.frequency.value = 55;
      bassGain.gain.value = 0.08;
      bass.connect(bassGain);
      bassGain.connect(master);
      bass.start();
      const pad = ctx.createOscillator();
      const padGain = ctx.createGain();
      pad.type = 'triangle';
      pad.frequency.value = 110;
      padGain.gain.value = 0.018;
      pad.connect(padGain);
      padGain.connect(master);
      pad.start();
      state.audio = { ctx, master, bass, pad, bassGain, padGain, step: 0, next: ctx.currentTime };
      musicTick();
    } else state.audio.ctx.resume();
  } catch (e) { console.warn('Audio unavailable', e); }
}
function musicTick() {
  const a = state.audio;
  if (!a) return;
  const ctx = a.ctx;
  const scale = [0, 3, 5, 7, 10, 12, 10, 7, 5, 3];
  const root = [55, 49, 65, 58, 46][state.chapter];
  while (a.next < ctx.currentTime + 0.2) {
    const n = scale[a.step % scale.length];
    a.bass.frequency.setTargetAtTime(root * Math.pow(2, n / 12), a.next, 0.025);
    a.pad.frequency.setTargetAtTime(root * 2 * Math.pow(2, (n + 7) / 12), a.next, 0.06);
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'square';
    osc.frequency.value = a.step % 4 === 0 ? root * 4 : root * 2;
    gain.gain.setValueAtTime(0.0001, a.next);
    gain.gain.linearRampToValueAtTime(0.055, a.next + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, a.next + 0.12);
    osc.connect(gain);
    gain.connect(a.master);
    osc.start(a.next);
    osc.stop(a.next + 0.13);
    if (a.step % 4 === 0) {
      const kick = ctx.createOscillator();
      const kg = ctx.createGain();
      kick.type = 'sine';
      kick.frequency.setValueAtTime(115, a.next);
      kick.frequency.exponentialRampToValueAtTime(38, a.next + 0.11);
      kg.gain.setValueAtTime(0.16, a.next);
      kg.gain.exponentialRampToValueAtTime(0.0001, a.next + 0.14);
      kick.connect(kg);
      kg.connect(a.master);
      kick.start(a.next);
      kick.stop(a.next + 0.15);
    }
    a.step++;
    a.next += 0.16;
  }
  requestAnimationFrame(musicTick);
}
function playTone(freq, duration, type = 'square', volume = 0.04) {
  if (!state.sound || !state.audio) return;
  const c = state.audio.ctx;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.value = freq;
  g.gain.setValueAtTime(volume, c.currentTime);
  g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + duration);
  o.connect(g);
  g.connect(state.audio.master);
  o.start();
  o.stop(c.currentTime + duration);
}

/* ------------------------- Weapon viewmodel ----------------------- */
function vmBaseX() { return clamp(camera.aspect * 0.27, 0.12, 0.62); }
const vmRoot = new THREE.Group();
vmRoot.position.set(vmBaseX(), -0.31, -0.66);
vmRoot.scale.setScalar(0.55);
vmRoot.rotation.y = 0.08;
camera.add(vmRoot);
const vmLight = new THREE.PointLight(0xffd7c0, 4.8, 2.8, 2);
vmLight.position.set(0.25, 0.08, 0.1);
camera.add(vmLight);
const vmMetal = new THREE.MeshStandardMaterial({ color: 0x625e6a, metalness: 0.48, roughness: 0.38, emissive: 0x17141c, emissiveIntensity: 0.75 });
const vmDark = new THREE.MeshStandardMaterial({ color: 0x302d37, metalness: 0.36, roughness: 0.5, emissive: 0x0c0b10, emissiveIntensity: 0.6 });
const vmAccent = new THREE.MeshStandardMaterial({ color: 0xbf5146, metalness: 0.35, roughness: 0.44, emissive: 0x621b16, emissiveIntensity: 0.7 });
const vmHand = new THREE.MeshStandardMaterial({ color: 0x4f3935, metalness: 0.08, roughness: 0.85 });
const vmWarm = new THREE.MeshBasicMaterial({ color: 0xffd7a6, toneMapped: false });
const vmCyan = new THREE.MeshBasicMaterial({ color: 0x8ff8ff, toneMapped: false });

function vmPart(parent, geometry, material, x, y, z, sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, rz = 0) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(x, y, z);
  mesh.scale.set(sx, sy, sz);
  mesh.rotation.set(rx, ry, rz);
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  mesh.frustumCulled = false;
  parent.add(mesh);
  return mesh;
}
function buildViewWeapons() {
  const revolver = new THREE.Group();
  vmPart(revolver, G.box, vmMetal, 0, 0, -0.12, 0.12, 0.15, 0.3);
  vmPart(revolver, G.cyl, vmDark, 0, 0.005, -0.38, 0.075, 0.34, 0.075, Math.PI / 2);
  vmPart(revolver, G.cyl, vmMetal, 0, -0.005, -0.1, 0.16, 0.13, 0.16, Math.PI / 2);
  vmPart(revolver, G.box, vmDark, 0, -0.13, 0.02, 0.085, 0.2, 0.1, -0.2);
  vmPart(revolver, G.box, vmHand, 0, -0.195, 0.05, 0.115, 0.105, 0.13, -0.2);
  vmPart(revolver, G.box, vmHand, 0.01, -0.315, 0.17, 0.095, 0.26, 0.105, -0.55);
  vmPart(revolver, G.box, vmAccent, 0.006, -0.245, 0.115, 0.115, 0.045, 0.125, -0.42);
  vmPart(revolver, G.box, vmAccent, 0, 0.075, -0.1, 0.06, 0.025, 0.11);
  vmPart(revolver, G.box, vmWarm, 0, 0.012, -0.57, 0.026, 0.026, 0.02);

  const shotgun = new THREE.Group();
  for (const x of [-0.048, 0.048]) {
    vmPart(shotgun, G.cyl, vmMetal, x, 0.02, -0.39, 0.085, 0.6, 0.085, Math.PI / 2);
    vmPart(shotgun, G.cyl, vmDark, x, 0.02, -0.71, 0.055, 0.06, 0.055, Math.PI / 2);
  }
  vmPart(shotgun, G.box, vmMetal, 0, -0.005, -0.09, 0.19, 0.18, 0.34);
  vmPart(shotgun, G.box, vmAccent, 0, -0.015, -0.04, 0.155, 0.06, 0.19);
  vmPart(shotgun, G.box, vmDark, 0, -0.04, -0.29, 0.2, 0.12, 0.22);
  vmPart(shotgun, G.box, vmDark, 0, -0.14, 0.07, 0.085, 0.22, 0.1, -0.24);
  vmPart(shotgun, G.box, vmHand, 0, -0.205, 0.095, 0.115, 0.105, 0.13, -0.22);
  vmPart(shotgun, G.box, vmHand, 0.01, -0.33, 0.2, 0.095, 0.26, 0.105, -0.55);
  vmPart(shotgun, G.box, vmAccent, 0.006, -0.255, 0.15, 0.115, 0.045, 0.125, -0.42);
  vmPart(shotgun, G.box, vmDark, 0, -0.04, 0.21, 0.15, 0.14, 0.32);
  vmPart(shotgun, G.box, vmWarm, 0, 0.02, -0.76, 0.12, 0.035, 0.02);

  const rail = new THREE.Group();
  vmPart(rail, G.box, vmDark, 0, -0.01, -0.18, 0.17, 0.15, 0.56);
  vmPart(rail, G.box, vmMetal, 0, 0.055, -0.21, 0.1, 0.06, 0.5);
  for (const z of [-0.08, -0.26, -0.44]) {
    vmPart(rail, G.torus, vmCyan, 0, 0.01, z, 0.15, 0.15, 0.15);
  }
  vmPart(rail, G.cyl, vmCyan, 0, 0.01, -0.56, 0.045, 0.26, 0.045, Math.PI / 2);
  vmPart(rail, G.box, vmAccent, 0, -0.06, 0.02, 0.13, 0.15, 0.28);
  vmPart(rail, G.box, vmDark, 0, -0.14, 0.08, 0.08, 0.2, 0.1, -0.22);
  vmPart(rail, G.box, vmHand, 0, -0.205, 0.1, 0.115, 0.105, 0.13, -0.22);
  vmPart(rail, G.box, vmHand, 0.01, -0.335, 0.21, 0.095, 0.26, 0.105, -0.55);
  vmPart(rail, G.box, vmAccent, 0.006, -0.255, 0.155, 0.115, 0.045, 0.125, -0.42);
  vmPart(rail, G.box, vmMetal, 0, 0.135, 0.04, 0.045, 0.1, 0.24);

  [revolver, shotgun, rail].forEach((g) => {
    g.visible = false;
    g.traverse((o) => { if (o.isMesh) o.frustumCulled = false; });
    vmRoot.add(g);
  });
  return [revolver, shotgun, rail];
}
const viewWeapons = buildViewWeapons();

const muzzleSprite = new THREE.Sprite(new THREE.SpriteMaterial({
  map: getGlowTexture(),
  color: 0xffd7a6,
  transparent: true,
  opacity: 0,
  depthWrite: false,
  blending: THREE.AdditiveBlending,
  toneMapped: false
}));
muzzleSprite.position.set(0, 0.02, -0.78);
muzzleSprite.scale.set(0.3, 0.3, 1);
muzzleSprite.frustumCulled = false;
vmRoot.add(muzzleSprite);

function updateViewWeapon(dt) {
  const bob = state.moveAmount;
  const t = performance.now() * 0.006;
  const swayX = Math.sin(t) * 0.007 * bob;
  const swayY = Math.abs(Math.cos(t * 0.7)) * 0.009 * bob;
  vmRoot.position.set(
    vmBaseX() + swayX,
    -0.31 + swayY + state.jumpY * 0.035,
    -0.66 + state.viewKick * 0.075
  );
  vmRoot.rotation.set(-state.viewKick * 0.2, 0.08 - state.viewKick * 0.05, Math.sin(t * 0.5) * 0.013 * bob - state.viewKick * 0.04);
  if (state.muzzle > 0) {
    state.muzzle = Math.max(0, state.muzzle - dt * 11);
    muzzleSprite.material.opacity = state.muzzle;
    muzzleSprite.visible = true;
    muzzleSprite.scale.setScalar(0.24 + (1 - state.muzzle) * 0.16);
  } else {
    muzzleSprite.visible = false;
  }
  state.viewKick = Math.max(0, state.viewKick - dt * 7);
}
function setWeapon(id) {
  state.weapon = (id + 3) % 3;
  state.ammo = weaponData[state.weapon].ammo;
  $('weapon-name').textContent = weaponData[state.weapon].name;
  viewWeapons.forEach((g, i) => { g.visible = i === state.weapon; });
  updateAmmo();
}
function setWeaponViewVisible(visible) {
  vmRoot.visible = visible;
  if (!visible) state.mobileFiring = false;
}
function updateAmmo() {
  $('ammo-value').innerHTML = String(state.ammo).padStart(2, '0') + ' <i>/ ∞</i>';
}

/* ----------------------------- Combat ----------------------------- */
function updateStyle() {
  const score = state.style;
  let rank = 'D', label = 'DETERMINED';
  if (score > 10) { rank = 'C'; label = 'CAPABLE'; }
  if (score > 25) { rank = 'B'; label = 'BRUTAL'; }
  if (score > 50) { rank = 'A'; label = 'ANNIHILATOR'; }
  if (score > 90) { rank = 'S'; label = 'TRANSCENDENT'; }
  $('style-rank').textContent = rank;
  $('style-label').textContent = label;
}

function damageEnemy(root, amount, hitPoint) {
  const enemy = root.userData.enemy;
  if (!enemy || !enemy.alive) return;
  enemy.hp -= amount;
  state.style += 1;
  state.health = Math.min(100, state.health + (enemy.boss ? 0.8 : 2.2));
  $('health-fill').style.width = state.health + '%';
  $('health-value').textContent = Math.ceil(state.health);
  $('hitmarker').style.opacity = 1;
  setTimeout(() => { $('hitmarker').style.opacity = 0; }, 80);
  playerTone(520, 0.035, 'triangle', 0.04);
  if (enemy.hp <= 0) {
    enemy.alive = false;
    state.kills++;
    state.style += enemy.boss ? 12 : 2.5;
    const pos = root.position.clone();
    pos.y += 0.9;
    spawnBurst(pos, enemy.boss ? chapters[state.chapter].hue : 0xff7059, enemy.boss ? 36 : 14, enemy.boss ? 8 : 5, enemy.boss ? 0.14 : 0.08);
    enemyGroup.remove(root);
    if (enemy.boss) playerTone(70, 0.5, 'sawtooth', 0.09);
  } else if (enemy.boss) {
    $('boss-fill').style.width = Math.max(0, enemy.hp / enemy.maxHp * 100) + '%';
  }
  updateStyle();
}
function playerTone(freq, dur, type, vol) { playTone(freq, dur, type, vol); }

function shoot() {
  if (!state.running || state.paused || state.dead) return;
  const now = performance.now();
  const weapon = weaponData[state.weapon];
  if (now - state.lastShot < weapon.rate) return;
  state.lastShot = now;
  if (state.ammo <= 0) {
    playTone(110, 0.055, 'square', 0.025);
    toast('RELOAD // R', 600);
    return;
  }
  state.ammo--;
  updateAmmo();
  state.muzzle = 1;
  state.viewKick = 1;
  muzzleSprite.material.color.setHex(weapon.color);
  playTone(state.weapon === 2 ? 95 : state.weapon === 1 ? 150 : 230, 0.07, state.weapon === 2 ? 'sawtooth' : 'square', 0.07);

  raycaster.far = state.weapon === 2 ? 100 : 60;
  const targets = [];
  for (const e of state.enemies) {
    if (e.userData.enemy.alive) e.traverse((o) => { if (o.isMesh) targets.push(o); });
  }

  if (state.weapon === 1) {
    /* Six independently spread pellets. */
    for (let i = 0; i < 6; i++) {
      _screenPoint.set((Math.random() - 0.5) * weapon.spread, (Math.random() - 0.5) * weapon.spread);
      raycaster.setFromCamera(_screenPoint, camera);
      const hits = raycaster.intersectObjects(targets, false);
      const hit = hits[0];
      if (hit) {
        const root = hit.object.userData.enemyRoot;
        if (root) damageEnemy(root, weapon.damage, hit.point);
      }
    }
  } else {
    raycaster.setFromCamera(_screenCenter, camera);
    const hits = raycaster.intersectObjects(targets, false);
    const maxHits = state.weapon === 2 ? 3 : 1;
    const pierced = new Set();
    let lastPoint = null;
    for (const hit of hits) {
      const root = hit.object.userData.enemyRoot;
      if (!root || pierced.has(root)) continue;
      pierced.add(root);
      const falloff = state.weapon === 2 ? 1 - (pierced.size - 1) * 0.24 : 1;
      damageEnemy(root, weapon.damage * Math.max(0.4, falloff), hit.point);
      lastPoint = hit.point;
      if (pierced.size >= maxHits) break;
    }
    if (state.weapon === 2) {
      const end = lastPoint ? lastPoint.clone() : raycaster.ray.at(70, _v2).clone();
      spawnBeam(camera.position.clone(), end, 0x71eeff);
    }
  }
  updateStyle();
  if (state.ammo === 0) toast('EMPTY // PRESS R', 650);
}

/* --------------------------- Enemy logic -------------------------- */
function getProjectileAssets() {
  const key = state.chapter;
  if (!projectilePool.assets) projectilePool.assets = new Map();
  let assets = projectilePool.assets.get(key);
  if (!assets) {
    assets = {
      geo: new THREE.IcosahedronGeometry(0.16 + state.chapter * 0.008, 1),
      mat: new THREE.MeshBasicMaterial({ color: chapters[state.chapter].hue, toneMapped: false })
    };
    projectilePool.assets.set(key, assets);
  }
  return assets;
}
function acquireProjectile() {
  let p = projectilePool.pop();
  if (!p) {
    const assets = getProjectileAssets();
    p = {
      mesh: new THREE.Mesh(assets.geo, assets.mat),
      dir: new THREE.Vector3(),
      speed: 0,
      damage: 0
    };
    p.mesh.scale.setScalar(1.1);
  }
  projectileGroup.add(p.mesh);
  return p;
}
function releaseProjectile(index) {
  const p = state.projectiles[index];
  if (!p) return;
  projectileGroup.remove(p.mesh);
  state.projectiles.splice(index, 1);
  projectilePool.push(p);
}
function enemyAttack(root, enemy) {
  const distance = root.position.distanceTo(camera.position);
  if (distance > 19) return;
  const from = _v1.set(root.position.x, root.position.y + enemy.aimHeight, root.position.z);
  const toPlayer = _v2.copy(camera.position).sub(from).normalize();
  const count = enemy.boss ? (enemy.archetype === 'heavy' ? 3 : 4) : enemy.archetype === 'heavy' ? 2 : 1;
  const spread = enemy.boss ? 0.16 : 0.08;
  for (let i = 0; i < count; i++) {
    const p = acquireProjectile();
    const offset = (i - (count - 1) / 2) * spread;
    const cos = Math.cos(offset);
    const sin = Math.sin(offset);
    p.dir.set(
      toPlayer.x * cos - toPlayer.z * sin,
      toPlayer.y + (Math.random() - 0.5) * 0.035,
      toPlayer.x * sin + toPlayer.z * cos
    ).normalize();
    p.mesh.position.copy(from);
    p.mesh.scale.setScalar(enemy.boss ? 1.5 : enemy.archetype === 'heavy' ? 1.15 : 1);
    p.speed = enemy.boss ? 11 : 9.5 + state.chapter * 0.95;
    p.damage = (enemy.boss ? 8 : 4.5) + state.chapter * 1.1;
    state.projectiles.push(p);
  }
  playTone(90, 0.06, 'sawtooth', 0.012);
}
function damagePlayer(amount) {
  state.health = Math.max(0, state.health - amount);
  state.hurt = 0.9;
  $('health-fill').style.width = state.health + '%';
  $('health-value').textContent = Math.ceil(state.health);
  playTone(65, 0.1, 'sawtooth', 0.055);
  if (state.health <= 0) die();
}
function die() {
  state.dead = true;
  state.running = false;
  document.exitPointerLock?.();
  setWeaponViewVisible(false);
  disarmGate();
  setScreen('gameover-screen');
}

function updateEnemies(dt) {
  const toPlayer = _v1;
  const dir = _v2;
  for (const root of state.enemies) {
    const e = root.userData.enemy;
    if (!e?.alive) continue;
    toPlayer.copy(camera.position).sub(root.position);
    const distance = toPlayer.length();
    dir.copy(toPlayer).normalize();
    if (e.archetype === 'float') {
      dir.x += Math.cos(e.phase * 0.7) * 0.28;
      dir.z += Math.sin(e.phase * 0.7) * 0.28;
      dir.normalize();
    }
    root.rotation.y = Math.atan2(dir.x, dir.z);
    e.phase += dt * (e.archetype === 'float' ? 2.2 : 3.1);
    const keep = e.boss ? 4.4 : e.archetype === 'heavy' ? 3.6 : 2.8;
    const speed = e.boss ? 1.45
      : e.archetype === 'quad' ? 4.6
      : e.archetype === 'float' ? 2.15
      : e.archetype === 'heavy' ? 1.65
      : 2.7;
    if (distance > keep) root.position.addScaledVector(dir, dt * speed);
    root.position.y = e.baseY + Math.sin(e.phase) * (e.archetype === 'float' ? 0.16 : 0.055);
    e.attack -= dt;
    if (e.attack <= 0 && distance < 19) {
      enemyAttack(root, e);
      e.attack = e.boss ? 1.12 : e.archetype === 'quad' ? 1.7 : 2.05 + Math.random() * 0.65;
    }
  }
  for (let i = state.projectiles.length - 1; i >= 0; i--) {
    const p = state.projectiles[i];
    p.mesh.position.addScaledVector(p.dir, p.speed * dt);
    if (p.mesh.position.distanceTo(camera.position) < 0.72) {
      damagePlayer(p.damage);
      releaseProjectile(i);
      continue;
    }
    if (p.mesh.position.y < -2 || p.mesh.position.length() > 64) releaseProjectile(i);
  }
}

/* --------------------------- Player update ------------------------ */
function updatePlayer(dt) {
  if (!state.running || state.paused || state.dead) return;

  _fwd.set(-Math.sin(state.yaw), 0, -Math.cos(state.yaw));
  _right.set(Math.cos(state.yaw), 0, -Math.sin(state.yaw));
  _move.set(0, 0, 0);

  let keyF = 0, keyR = 0;
  if (state.keys.KeyW || state.keys.ArrowUp) keyF += 1;
  if (state.keys.KeyS || state.keys.ArrowDown) keyF -= 1;
  if (state.keys.KeyD || state.keys.ArrowRight) keyR += 1;
  if (state.keys.KeyA || state.keys.ArrowLeft) keyR -= 1;
  _move.addScaledVector(_fwd, keyF);
  _move.addScaledVector(_right, keyR);
  _move.addScaledVector(_fwd, state.mobileMove.y);
  _move.addScaledVector(_right, state.mobileMove.x);
  if (_move.lengthSq() > 1) _move.normalize();
  state.moveAmount = Math.min(1, _move.length());

  const sprint = state.keys.ShiftLeft || state.keys.ShiftRight;
  const speed = sprint ? 13.4 : 7.2;
  camera.position.addScaledVector(_move, speed * dt);
  camera.position.x = clamp(camera.position.x, -19.5, 19.5);
  camera.position.z = clamp(camera.position.z, -20, 20);

  /* Jump arc. */
  if (state.jumpY > 0 || state.jumpVel > 0) {
    state.jumpVel -= 26 * dt;
    state.jumpY += state.jumpVel * dt;
    if (state.jumpY <= 0) { state.jumpY = 0; state.jumpVel = 0; }
  }
  /* Dash. */
  state.dash = Math.max(0, state.dash - dt);
  if (state.keys.Space && state.dash === 0) {
    if (state.moveAmount > 0.05) {
      camera.position.addScaledVector(_move.clone().normalize(), 3.7);
    } else {
      camera.position.addScaledVector(_fwd, 3.7);
    }
    state.dash = 0.34;
    state.style += 0.15;
    state.viewKick = Math.max(state.viewKick, 0.45);
  }

  const bobAmount = state.moveAmount * (sprint ? 1.35 : 1);
  camera.position.y = 1.7 + state.jumpY + Math.sin(performance.now() * 0.012) * (bobAmount ? 0.035 : 0.012);
  camera.rotation.order = 'YXZ';
  camera.rotation.y = state.yaw;
  camera.rotation.x = state.pitch;
  if (state.moveAmount > 0) state.style += dt * 0.035;

  if (state.mobileFiring) shoot();
  updateEnemies(dt);
  updateViewWeapon(dt);
  state.elapsed += dt;

  if (state.hurt > 0) {
    state.hurt = Math.max(0, state.hurt - dt);
    $('damage-flash').style.opacity = String(Math.min(0.7, state.hurt * 0.75));
  } else if ($('damage-flash').style.opacity !== '0') {
    $('damage-flash').style.opacity = '0';
  }

  if (state.toastTimer > 0) {
    state.toastTimer -= dt;
    if (state.toastTimer <= 0) $('toast').style.opacity = 0;
  }

  for (let i = state.effects.length - 1; i >= 0; i--) {
    const fx = state.effects[i];
    fx.time -= dt;
    if (fx.kind === 'points') {
      const attr = fx.object.geometry.attributes.position;
      const arr = attr.array;
      const v = fx.velocities;
      for (let n = 0; n < arr.length; n += 3) {
        arr[n] += v[n] * dt;
        arr[n + 1] += v[n + 1] * dt;
        arr[n + 2] += v[n + 2] * dt;
        v[n + 1] -= 8.5 * dt;
      }
      attr.needsUpdate = true;
      fx.object.material.opacity = Math.max(0, fx.time / fx.max);
    } else {
      fx.object.material.opacity = Math.max(0, fx.time / fx.max);
    }
    if (fx.time <= 0) {
      effectGroup.remove(fx.object);
      fx.object.geometry.dispose();
      fx.object.material.dispose();
      state.effects.splice(i, 1);
    }
  }

  if (state.enemies.every((e) => !e.userData.enemy?.alive)) completeStage();
}

/* --------------------------- Stage flow --------------------------- */
function spawnStage() {
  clearGroup(enemyGroup, false);
  clearGroup(effectGroup, true);
  state.effects.length = 0;
  for (const p of state.projectiles) projectileGroup.remove(p.mesh);
  state.projectiles.length = 0;
  projectilePool.length = 0;
  state.enemies.length = 0;
  state.kills = 0;
  state.health = Math.min(100, state.health + 20);
  state.startedAt = performance.now();
  state.jumpY = 0;
  state.jumpVel = 0;
  state.hurt = 0;
  $('damage-flash').style.opacity = '0';

  const count = 6 + state.layer + Math.floor(state.chapter / 2);
  for (let i = 0; i < count; i++) {
    const types = chapters[state.chapter].enemies;
    createEnemy(types[i % types.length], i, false);
  }
  const boss = state.stage === 4;
  if (boss) createEnemy(chapters[state.chapter].bosses[state.layer], count, true);

  $('chapter-name').textContent = chapters[state.chapter].name;
  $('stage-name').textContent = stageTitle();
  $('stage-counter').textContent = `STAGE ${String(stageIndex() + 1).padStart(2, '0')} / 125`;
  $('objective-text').textContent = boss ? 'DEFEAT THE CHOIR ENFORCER' : 'ELIMINATE ALL HOSTILES';
  $('boss-bar').classList.toggle('hidden', !boss);
  if (boss) {
    $('boss-title').textContent = chapters[state.chapter].bosses[state.layer];
    $('boss-fill').style.width = '100%';
  }
  $('health-fill').style.width = state.health + '%';
  $('health-value').textContent = Math.ceil(state.health);
  setScreen('game-hud');
  toast(boss ? chapters[state.chapter].bosses[state.layer] + ' APPROACHES' : stageTitle(), 2200);
}

function completeStage() {
  if (!state.running) return;
  state.running = false;
  state.mobileFiring = false;
  document.exitPointerLock?.();
  setWeaponViewVisible(false);
  disarmGate();
  const title = stageTitle();
  const final = stageIndex() === 124;
  $('clear-title').textContent = title;
  $('clear-flavor').textContent = final
    ? 'The Choir falls silent. Something answers from the dark.'
    : state.stage === 4
      ? 'The Choir has fallen. The signal still calls from below.'
      : 'The signal grows louder below.';
  const sec = Math.floor((performance.now() - state.startedAt) / 1000);
  $('clear-time').textContent = String(Math.floor(sec / 60)).padStart(2, '0') + ':' + String(sec % 60).padStart(2, '0');
  $('clear-kills').textContent = String(state.kills).padStart(2, '0');
  $('clear-rank').textContent = $('style-rank').textContent;
  $('next-button').querySelector('span').textContent = final ? 'HEAR THE ANSWER' : 'DESCEND DEEPER';
  setScreen('clear-screen');
  const progress = stageIndex() + 1;
  try {
    localStorage.setItem('nocturneProgress', String(Math.max(Number(localStorage.getItem('nocturneProgress') || 0), progress)));
  } catch { /* storage can be disabled */ }
}

function advance() {
  if (stageIndex() === 124) { setScreen('ending-screen'); return; }
  state.stage++;
  if (state.stage >= 5) {
    state.stage = 0;
    state.layer++;
    if (state.layer >= 4) { state.layer = 0; state.chapter++; }
  }
  buildArena();
  setWeapon(0);
  setWeaponViewVisible(true);
  state.running = true;
  state.paused = false;
  state.mobileFiring = false;
  startAudio();
  spawnStage();
  if (!isCoarse) requestPointerLock();
  armRunGate();
}
function beginRun() {
  state.chapter = 0;
  state.layer = 0;
  state.stage = 0;
  state.health = 100;
  state.style = 0;
  state.dead = false;
  state.paused = false;
  state.mobileFiring = false;
  state.mobileMove.x = 0;
  state.mobileMove.y = 0;
  buildArena();
  setWeapon(0);
  setWeaponViewVisible(true);
  state.running = true;
  startAudio();
  spawnStage();
  if (!isCoarse) requestPointerLock();
  armRunGate();
}
function requestPointerLock() {
  try {
    const request = canvas.requestPointerLock?.();
    request?.catch?.(() => {});
  } catch { /* not supported */ }
}

/* ------------------------- Display gate --------------------------- */
/* Fullscreen is mandatory; touch devices must additionally be in
   landscape. Play is paused and blocked whenever either is lost. */
const gateEl = $('device-gate');
const gatePhone = $('gate-phone');
const gateExpand = $('gate-expand');
const canFullscreen = !!(
  (document.fullscreenEnabled || document.webkitFullscreenEnabled) &&
  (document.documentElement.requestFullscreen || document.documentElement.webkitRequestFullscreen)
);
let gateArmed = false;
let gateShown = false;
let gateResume = false;
let gateSyncFrame = 0;

const fullscreenNow = () => !!(document.fullscreenElement || document.webkitFullscreenElement);
const landscapeNow = () => !isCoarse || innerWidth >= innerHeight;

function requestGameFullscreen() {
  const root = document.documentElement;
  let request = null;
  try {
    if (canFullscreen && !fullscreenNow()) {
      if (root.requestFullscreen) request = root.requestFullscreen({ navigationUI: 'hide' });
      else if (root.webkitRequestFullscreen) request = root.webkitRequestFullscreen();
    }
  } catch { /* permission denied */ }
  const lockLandscape = () => {
    if (!isCoarse) return;
    try {
      const lock = screen.orientation?.lock?.('landscape');
      if (lock?.catch) lock.catch(() => {});
    } catch { /* orientation lock unsupported */ }
  };
  if (request?.then) request.then(lockLandscape).catch(() => {});
  else lockLandscape();
}
function gateBlocked() {
  return gateArmed && ((canFullscreen && !fullscreenNow()) || !landscapeNow());
}
function renderGate() {
  const portrait = !landscapeNow();
  const needsFullscreen = canFullscreen && !fullscreenNow();
  gatePhone.classList.toggle('hidden', !portrait);
  gateExpand.classList.toggle('hidden', portrait);
  $('gate-title').textContent = portrait ? 'ROTATE TO LANDSCAPE' : 'FULLSCREEN REQUIRED';
  $('gate-copy').textContent = portrait
    ? 'NOCTURNE runs in mandatory landscape. Turn your phone sideways to continue the descent.'
    : 'The campaign is paused until fullscreen is restored. Enter fullscreen to keep playing.';
  $('gate-action').classList.toggle('hidden', portrait && !needsFullscreen && !canFullscreen);
  $('gate-action').querySelector('span').textContent = portrait ? 'LOCK LANDSCAPE' : 'ENTER FULLSCREEN';
  $('gate-note').textContent = canFullscreen
    ? 'FULLSCREEN AND LANDSCAPE ARE ENFORCED DURING PLAY'
    : 'LANDSCAPE IS MANDATORY · FULLSCREEN IS MANAGED BY YOUR BROWSER';
}
function showGate() {
  renderGate();
  if (!gateShown && !isCoarse && state.pointerLocked) document.exitPointerLock?.();
  gateEl.classList.remove('hidden');
  document.body.classList.add('gate-open');
  gateShown = true;
}
function hideGate() {
  gateEl.classList.add('hidden');
  document.body.classList.remove('gate-open');
  gateShown = false;
}
function syncGate() {
  if (!gateArmed) {
    if (gateShown) hideGate();
    return;
  }
  if (gateBlocked()) {
    if (state.running || gateShown) {
      if (state.running) {
        gateResume = true;
        pause();
      }
      showGate();
    }
    return;
  }
  if (gateShown) hideGate();
  if (gateResume && state.paused) {
    gateResume = false;
    doResume();
  } else if (state.running) {
    gateResume = false;
  }
}
function queueGateSync() {
  cancelAnimationFrame(gateSyncFrame);
  gateSyncFrame = requestAnimationFrame(syncGate);
}
function armRunGate() {
  gateArmed = true;
  gateResume = true;
  requestGameFullscreen();
  queueGateSync();
}
function disarmGate() {
  gateArmed = false;
  gateResume = false;
  hideGate();
  try { screen.orientation?.unlock?.(); } catch { /* unsupported */ }
}
function doResume() {
  state.paused = false;
  state.running = true;
  gateResume = false;
  setWeaponViewVisible(true);
  setScreen('game-hud');
  if (!isCoarse && !state.pointerLocked) requestPointerLock();
}

function pause() {
  if (!state.running || state.dead) return;
  state.paused = true;
  state.running = false;
  state.mobileFiring = false;
  setWeaponViewVisible(false);
  setScreen('pause-screen');
}
function resume() {
  gateArmed = true;
  if (!gateBlocked()) {
    doResume();
    return;
  }
  gateResume = true;
  showGate();
  queueGateSync();
}

/* ----------------------------- Input ------------------------------ */
$('start-button').addEventListener('click', beginRun);
$('briefing-start').addEventListener('click', () => { setScreen('menu-screen'); beginRun(); });
$('briefing-button').addEventListener('click', () => setScreen('briefing-screen'));
$('close-briefing').addEventListener('click', () => setScreen('menu-screen'));
function openMenu() {
  state.running = false;
  state.paused = false;
  state.mobileFiring = false;
  state.mobileMove.x = 0;
  state.mobileMove.y = 0;
  document.exitPointerLock?.();
  setWeaponViewVisible(false);
  disarmGate();
  setScreen('menu-screen');
}
$('gate-action').addEventListener('click', () => {
  gateResume = gateResume || state.paused;
  requestGameFullscreen();
  queueGateSync();
});
for (const gateEvent of ['fullscreenchange', 'webkitfullscreenchange']) {
  document.addEventListener(gateEvent, queueGateSync);
}
document.addEventListener('orientationchange', queueGateSync);
addEventListener('resize', queueGateSync, { passive: true });
try { screen.orientation?.addEventListener?.('change', queueGateSync); } catch { /* unsupported */ }
$('next-button').addEventListener('click', advance);
$('ending-replay').addEventListener('click', beginRun);
$('ending-menu').addEventListener('click', openMenu);
$('resume-button').addEventListener('click', resume);
$('menu-button').addEventListener('click', openMenu);
$('clear-menu').addEventListener('click', openMenu);
$('retry-button').addEventListener('click', beginRun);
$('death-menu').addEventListener('click', openMenu);
$('sound-toggle').addEventListener('click', () => {
  state.sound = !state.sound;
  $('sound-toggle').innerHTML = state.sound ? '♫ <span>SOUND ON</span>' : '♫ <span>SOUND OFF</span>';
  if (state.sound) {
    if (state.audio) state.audio.master.gain.setTargetAtTime(0.18, state.audio.ctx.currentTime, 0.1);
    startAudio();
  } else if (state.audio) {
    state.audio.master.gain.setTargetAtTime(0, state.audio.ctx.currentTime, 0.1);
  }
});

canvas.addEventListener('click', () => {
  if (!isCoarse && state.running && !state.pointerLocked) requestPointerLock();
});
document.addEventListener('pointerlockchange', () => {
  state.pointerLocked = document.pointerLockElement === canvas;
  if (!isCoarse && state.running && !state.pointerLocked) pause();
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden && state.running) pause();
});
document.addEventListener('mousemove', (e) => {
  if (!state.pointerLocked || !state.running) return;
  state.yaw -= e.movementX * 0.0022;
  state.pitch = clamp(state.pitch - e.movementY * 0.0022, -1.35, 1.35);
});
document.addEventListener('mousedown', (e) => {
  if (e.button === 0 && state.running && state.pointerLocked) shoot();
});
document.addEventListener('keydown', (e) => {
  state.keys[e.code] = true;
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
  if (e.code === 'Escape' && state.running) { document.exitPointerLock?.(); pause(); }
  if (e.code === 'Digit1') setWeapon(0);
  if (e.code === 'Digit2') setWeapon(1);
  if (e.code === 'Digit3') setWeapon(2);
  if (e.code === 'KeyR') {
    state.ammo = weaponData[state.weapon].ammo;
    updateAmmo();
    playTone(340, 0.05, 'triangle', 0.03);
  }
  if (e.code === 'KeyF' && state.running && state.jumpY <= 0.01) state.jumpVel = 6.2;
});
document.addEventListener('keyup', (e) => { state.keys[e.code] = false; });
addEventListener('blur', () => {
  for (const key of Object.keys(state.keys)) state.keys[key] = false;
  state.mobileFiring = false;
});

/* Analog joystick: pointer-captured, distance-scaled movement vector. */
const joystick = $('joystick');
const joystickBase = $('joystick-base');
const joystickKnob = $('joystick-knob');
let joystickPointer = null;

function setJoystick(x, y) {
  state.mobileMove.x = x;
  state.mobileMove.y = y;
  const maxTravel = 35;
  joystickKnob.style.transform = `translate3d(${x * maxTravel}px, ${-y * maxTravel}px, 0)`;
}
function moveJoystick(clientX, clientY) {
  const rect = joystickBase.getBoundingClientRect();
  const cx = rect.left + rect.width / 2;
  const cy = rect.top + rect.height / 2;
  const dx = clientX - cx;
  const dy = clientY - cy;
  const dist = Math.hypot(dx, dy);
  const max = rect.width * 0.28;
  const limit = Math.min(dist, max);
  const nx = dist > 0.001 ? dx / dist : 0;
  const ny = dist > 0.001 ? dy / dist : 0;
  setJoystick(nx * (limit / max), -ny * (limit / max));
}
function resetJoystick() {
  joystickPointer = null;
  joystick.classList.remove('active');
  setJoystick(0, 0);
}
joystick.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  joystickPointer = e.pointerId;
  joystick.classList.add('active');
  joystick.setPointerCapture?.(e.pointerId);
  moveJoystick(e.clientX, e.clientY);
});
joystick.addEventListener('pointermove', (e) => {
  if (e.pointerId !== joystickPointer) return;
  e.preventDefault();
  moveJoystick(e.clientX, e.clientY);
});
for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
  joystick.addEventListener(type, (e) => {
    if (joystickPointer !== null && e.pointerId !== joystickPointer) return;
    resetJoystick();
  });
}

/* Touch look: right-side drag, multi-touch safe. */
let lookPointer = null;
let touchX = 0, touchY = 0;
const look = $('touch-look');
look.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  lookPointer = e.pointerId;
  touchX = e.clientX;
  touchY = e.clientY;
  look.setPointerCapture?.(e.pointerId);
});
look.addEventListener('pointermove', (e) => {
  if (e.pointerId !== lookPointer) return;
  e.preventDefault();
  state.yaw -= (e.clientX - touchX) * 0.006;
  state.pitch = clamp(state.pitch - (e.clientY - touchY) * 0.006, -1.35, 1.35);
  touchX = e.clientX;
  touchY = e.clientY;
});
for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
  look.addEventListener(type, (e) => {
    if (e.pointerId === lookPointer) lookPointer = null;
  });
}

/* Hold-to-fire and one-touch dash/jump. */
const fireButton = $('mobile-fire');
fireButton.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  fireButton.setPointerCapture?.(e.pointerId);
  state.mobileFiring = true;
  shoot();
});
for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
  fireButton.addEventListener(type, () => { state.mobileFiring = false; });
}
$('mobile-dash').addEventListener('pointerdown', (e) => {
  e.preventDefault();
  state.keys.Space = true;
  setTimeout(() => { state.keys.Space = false; }, 110);
});
$('mobile-jump').addEventListener('pointerdown', (e) => {
  e.preventDefault();
  if (state.jumpY <= 0.01) state.jumpVel = 6.2;
});
$('mobile-swap').addEventListener('pointerdown', (e) => {
  e.preventDefault();
  setWeapon(state.weapon + 1);
  toast(weaponData[state.weapon].name, 700);
});
$('pause-toggle').addEventListener('click', () => {
  if (state.running) pause();
  else if (state.paused) resume();
});

/* ---------------------------- Main loop --------------------------- */
function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.045);
  updatePlayer(dt);
  renderer.render(scene, camera);
}

/* Title diorama: world is live, camera drifts slowly behind the UI. */
buildArena();
setWeapon(0);
spawnStage();
setWeaponViewVisible(false);
state.running = false;
setScreen('menu-screen');
function titleDrift() {
  const menuOpen = !$('menu-screen').classList.contains('hidden');
  if (menuOpen) {
    camera.position.x = Math.sin(performance.now() * 0.0002) * 0.35;
    camera.position.y = 1.7 + Math.sin(performance.now() * 0.0004) * 0.08;
    camera.rotation.y = Math.sin(performance.now() * 0.00016) * 0.035;
  }
  requestAnimationFrame(titleDrift);
}
titleDrift();
animate();

/* Lightweight diagnostics hook used by the automated browser checks. */
window.__NOCTURNE = { state, scene, camera, renderer, buildArena, spawnStage, createEnemy, setWeapon, setWeaponViewVisible };
