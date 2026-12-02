import * as THREE from '../vendor/three.module.js';
import { makeTexture, noiseFill, speckle, rand, pick, clamp } from './utils.js';

function tiledBox(w, h, d, tile = 4) {
  const g = new THREE.BoxGeometry(w, h, d);
  const uv = g.attributes.uv;
  const dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) {
    for (let v = 0; v < 4; v++) {
      const i = f * 4 + v;
      uv.setXY(i, uv.getX(i) * dims[f][0] / tile, uv.getY(i) * dims[f][1] / tile);
    }
  }
  uv.needsUpdate = true;
  return g;
}

function concreteDraw(g, s) {
  noiseFill(g, s, '#57504c', 34, 1);
  g.strokeStyle = 'rgba(20,16,16,.55)'; g.lineWidth = 2;
  for (let i = 0; i <= s; i += 16) {
    g.beginPath(); g.moveTo(i, 0); g.lineTo(i, s); g.stroke();
    g.beginPath(); g.moveTo(0, i); g.lineTo(s, i); g.stroke();
  }
  speckle(g, s, 90, ['rgba(30,25,24,.5)', 'rgba(110,100,92,.3)', 'rgba(80,70,64,.4)'], 2);
  // cracks
  g.strokeStyle = 'rgba(22,18,17,.6)'; g.lineWidth = 1;
  for (let i = 0; i < 5; i++) {
    let x = rand(s | 0, 0), y = rand(s | 0, 0);
    g.beginPath(); g.moveTo(x, y);
    for (let j = 0; j < 5; j++) { x += rand(9, -9); y += rand(9, -9); g.lineTo(x, y); }
    g.stroke();
  }
}

function metalDraw(g, s) {
  noiseFill(g, s, '#3b373a', 22, 1);
  g.strokeStyle = 'rgba(15,12,13,.8)'; g.lineWidth = 2;
  for (let i = 0; i <= s; i += 32) {
    g.beginPath(); g.moveTo(0, i); g.lineTo(s, i); g.stroke();
    g.beginPath(); g.moveTo(i, 0); g.lineTo(i, s); g.stroke();
  }
  for (let x = 6; x < s; x += 32) for (let y = 6; y < s; y += 32) {
    g.fillStyle = 'rgba(120,110,105,.6)'; g.fillRect(x, y, 3, 3);
    g.fillStyle = 'rgba(10,8,9,.8)'; g.fillRect(x + 1, y + 1, 1, 1);
  }
  speckle(g, s, 40, ['rgba(110,60,30,.25)', 'rgba(60,40,30,.3)'], 3);
}

function goldDraw(g, s) {
  noiseFill(g, s, '#9c7430', 38, 1);
  g.strokeStyle = 'rgba(45,30,10,.7)'; g.lineWidth = 2;
  for (let i = 0; i <= s; i += 16) { g.beginPath(); g.moveTo(0, i); g.lineTo(s, i); g.stroke(); }
  for (let i = 0; i <= s; i += 32) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, s); g.stroke(); }
  speckle(g, s, 60, ['rgba(240,200,120,.5)', 'rgba(60,40,10,.5)', 'rgba(150,110,40,.6)'], 2);
}

function rustDraw(g, s) {
  noiseFill(g, s, '#4a3730', 32, 1);
  for (let i = 0; i < 16; i++) {
    g.fillStyle = `rgba(${80 + rand(60) | 0},${40 + rand(30) | 0},${20 + rand(10) | 0},${rand(0.5, 0.15)})`;
    g.beginPath(); g.arc(rand(s), rand(s), rand(12, 3), 0, Math.PI * 2); g.fill();
  }
  speckle(g, s, 90, ['rgba(20,14,12,.5)', 'rgba(120,70,40,.35)'], 3);
}

function hazardDraw(g, s) {
  g.fillStyle = '#141012'; g.fillRect(0, 0, s, s);
  g.fillStyle = '#a87c22';
  for (let i = -s; i < s * 2; i += 24) {
    g.beginPath(); g.moveTo(i, 0); g.lineTo(i + 30, 0); g.lineTo(i + 30 - s, s); g.lineTo(i - s, s); g.closePath(); g.fill();
  }
  speckle(g, s, 120, ['rgba(0,0,0,.4)', 'rgba(255,220,150,.08)'], 2);
}

function bannerDraw(g, s) {
  g.fillStyle = '#3b080e'; g.fillRect(0, 0, s, s);
  noiseFill(g, s, '#3b080e', 20, 0.3);
  g.fillStyle = 'rgba(180,140,70,.65)';
  g.font = `bold ${s * 0.5}px serif`;
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText('✠', s / 2, s / 2 + 2);
  g.strokeStyle = 'rgba(10,4,5,.8)'; g.lineWidth = 2; g.strokeRect(1, 1, s - 2, s - 2);
}

export class World {
  constructor(scene, settings) {
    this.scene = scene;
    this.settings = settings;
    this.colliders = [];
    this.shootables = [];
    this.doors = [];
    this.torches = [];
    this.pickups = [];
    this.time = 0;
    this.secretFound = false;

    this.mat = this.createMaterials();
    this.buildSky();
    this.buildLights();
    this.buildLevel();
    this.buildDetails();
    this.buildPickups();
    this.setQuality(settings);
  }

  createMaterials() {
    const texConcrete = makeTexture('concrete', concreteDraw, { size: 64, repeat: [1, 1] });
    const texMetal = makeTexture('metal', metalDraw, { size: 64, repeat: [1, 1] });
    const texGold = makeTexture('gold', goldDraw, { size: 64, repeat: [1, 1] });
    const texRust = makeTexture('rust', rustDraw, { size: 64, repeat: [1, 1] });
    const texHazard = makeTexture('hazard', hazardDraw, { size: 64, repeat: [1, 1] });
    const texBanner = makeTexture('banner', bannerDraw, { size: 64, repeat: [1, 1] });

    const std = (tex, color = 0xffffff, extra = {}) => new THREE.MeshStandardMaterial({
      map: tex, color, roughness: 0.92, metalness: 0.06, ...extra,
    });

    return {
      concrete: std(texConcrete, 0xbcb0a6),
      concreteDark: std(texConcrete, 0x70645e),
      concreteRed: std(texConcrete, 0x8a6a68),
      metal: std(texMetal, 0x8a858a, { roughness: 0.68, metalness: 0.25 }),
      metalDark: std(texMetal, 0x5c565c, { roughness: 0.82, metalness: 0.18 }),
      grate: std(texMetal, 0x9a9498, { roughness: 0.9, metalness: 0.12 }),
      rust: std(texRust, 0x9a7e66, { roughness: 0.95 }),
      gold: std(texGold, 0xcaa25c, { roughness: 0.55, metalness: 0.3 }),
      goldDim: std(texGold, 0x8a6a34, { roughness: 0.74, metalness: 0.2 }),
      hazard: std(texHazard, 0x8a7040, { roughness: 0.9 }),
      banner: new THREE.MeshStandardMaterial({ map: texBanner, side: THREE.DoubleSide, roughness: 0.9 }),
      trimRed: new THREE.MeshBasicMaterial({ color: 0xff2430, fog: true }),
      trimGold: new THREE.MeshBasicMaterial({ color: 0xffb34e, fog: true }),
      trimBlue: new THREE.MeshBasicMaterial({ color: 0x4a86ff, fog: true }),
      trimWhite: new THREE.MeshBasicMaterial({ color: 0xffe0c0, fog: true }),
      black: new THREE.MeshStandardMaterial({ color: 0x0a0708, roughness: 1 }),
      flesh: new THREE.MeshStandardMaterial({ color: 0x5c1018, roughness: 0.9 }),
      glass: new THREE.MeshBasicMaterial({ color: 0x2a080c, transparent: true, opacity: 0.7 }),
    };
  }

  buildSky() {
    const geo = new THREE.SphereGeometry(300, 24, 16);
    const mat = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: {
        top: { value: new THREE.Color(0x050307) },
        mid: { value: new THREE.Color(0x2a0a0e) },
        bottom: { value: new THREE.Color(0x080404) },
      },
      vertexShader: `varying vec3 vPos; void main(){ vPos = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
      fragmentShader: `varying vec3 vPos; uniform vec3 top; uniform vec3 mid; uniform vec3 bottom;
        void main(){ float h = normalize(vPos).y;
          vec3 c = h > 0.0 ? mix(mid, top, pow(clamp(h,0.0,1.0),0.55)) : mix(mid, bottom, pow(clamp(-h,0.0,1.0),0.4));
          gl_FragColor = vec4(c,1.0);
        }`,
    });
    const sky = new THREE.Mesh(geo, mat);
    sky.frustumCulled = false;
    sky.renderOrder = -10;
    this.scene.add(sky);
    this.scene.background = new THREE.Color(0x080506);
    this.scene.fog = new THREE.FogExp2(0x170a0c, 0.017);

    // blood sun
    const sun = new THREE.Mesh(
      new THREE.SphereGeometry(13, 20, 14),
      new THREE.MeshBasicMaterial({ color: 0xff2d22, fog: false })
    );
    sun.position.set(6, 38, -195);
    this.scene.add(sun);
    const glowCanvas = document.createElement('canvas');
    glowCanvas.width = glowCanvas.height = 128;
    const gg = glowCanvas.getContext('2d');
    const grd = gg.createRadialGradient(64, 64, 4, 64, 64, 64);
    grd.addColorStop(0, 'rgba(255,90,50,.9)');
    grd.addColorStop(0.28, 'rgba(220,40,30,.35)');
    grd.addColorStop(1, 'rgba(120,10,10,0)');
    gg.fillStyle = grd; gg.fillRect(0, 0, 128, 128);
    const gTex = new THREE.CanvasTexture(glowCanvas);
    gTex.colorSpace = THREE.SRGBColorSpace;
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: gTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    glow.scale.setScalar(110);
    glow.position.copy(sun.position);
    this.scene.add(glow);

    // pale dead moon, visible above the arenas
    const moon = new THREE.Mesh(
      new THREE.SphereGeometry(17, 18, 12),
      new THREE.MeshBasicMaterial({ color: 0xd8b6a8, fog: false })
    );
    moon.position.set(-30, 58, -235);
    this.scene.add(moon);
    const moonGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: gTex, color: 0xb08070, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    moonGlow.scale.setScalar(95);
    moonGlow.position.copy(moon.position);
    this.scene.add(moonGlow);

    // distant ruined monoliths
    const towerMat = new THREE.MeshStandardMaterial({ color: 0x1c1013, roughness: 1 });
    for (let i = 0; i < 16; i++) {
      const h = rand(70, 25);
      const w = rand(16, 5);
      const x = rand(160, -160);
      const z = -220 - rand(80);
      const t = new THREE.Mesh(new THREE.BoxGeometry(w, h, w), towerMat);
      t.position.set(x, h / 2 - 12, z);
      t.rotation.y = rand(0.5, -0.5);
      this.scene.add(t);
    }
  }

  buildLights() {
    // A warm key, a neutral ambient fill and a cool rim keep the dark
    // industrial spaces readable without washing out the horror palette.
    const ambient = new THREE.AmbientLight(0xb0a8b4, 1.95);
    this.scene.add(ambient);
    const hemi = new THREE.HemisphereLight(0xbcb0bc, 0x2a1a1c, 1.6);
    this.scene.add(hemi);
    const dir = new THREE.DirectionalLight(0xff9a84, 2.3);
    dir.position.set(28, 58, 34);
    dir.target.position.set(0, 0, -60);
    this.scene.add(dir.target);
    const rim = new THREE.DirectionalLight(0x6f8cff, 0.9);
    rim.position.set(-32, 30, -110);
    rim.target.position.set(0, 0, -50);
    this.scene.add(rim.target);
    this.scene.add(rim);
    this.rimLight = rim;
    if (this.settings.quality === 'high') {
      dir.castShadow = true;
      dir.shadow.mapSize.set(1024, 1024);
      dir.shadow.camera.left = -45; dir.shadow.camera.right = 45;
      dir.shadow.camera.top = 60; dir.shadow.camera.bottom = -40;
      dir.shadow.camera.near = 1; dir.shadow.camera.far = 160;
      dir.shadow.bias = -0.0015;
    }
    this.scene.add(dir);
    this.dirLight = dir;
  }

  addCollider(minX, minY, minZ, maxX, maxY, maxZ, shootable = true) {
    this.colliders.push({
      min: new THREE.Vector3(minX, minY, minZ),
      max: new THREE.Vector3(maxX, maxY, maxZ),
      active: true,
    });
    return this.colliders[this.colliders.length - 1];
  }

  /** Adds a box whose base sits at baseY. */
  addBox(x, baseY, z, w, h, d, mat, { collide = true, cast = true, receive = true, shoot = true } = {}) {
    const mesh = new THREE.Mesh(tiledBox(w, h, d, 3.6), mat);
    mesh.position.set(x, baseY + h / 2, z);
    mesh.castShadow = cast;
    mesh.receiveShadow = receive;
    this.scene.add(mesh);
    if (collide) this.addCollider(x - w / 2, baseY, z - d / 2, x + w / 2, baseY + h, z + d / 2);
    if (shoot) this.shootables.push(mesh);
    return mesh;
  }

  addTrim(x, y, z, w, h, d, mat) {
    const mesh = new THREE.Mesh(tiledBox(w, h, d, 2.4), mat);
    mesh.position.set(x, y + h / 2, z);
    this.scene.add(mesh);
    return mesh;
  }

  addCylinder(x, baseY, z, radius, height, mat, collide = true, segments = 10) {
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, height, segments), mat);
    mesh.position.set(x, baseY + height / 2, z);
    mesh.castShadow = true; mesh.receiveShadow = true;
    this.scene.add(mesh);
    if (collide) this.addCollider(x - radius * 0.8, baseY, z - radius * 0.8, x + radius * 0.8, baseY + height, z + radius * 0.8);
    this.shootables.push(mesh);
    return mesh;
  }

  makeDoor(name, x, z, width = 9.6, height = 8) {
    const group = new THREE.Group();
    group.position.set(x, 0, z);
    const slab = new THREE.Mesh(new THREE.BoxGeometry(width, height, 0.55), this.mat.metalDark);
    slab.position.y = height / 2;
    slab.castShadow = true; slab.receiveShadow = true;
    group.add(slab);
    // bars and glyph
    for (let i = 0; i < 4; i++) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.16, height * 0.92, 0.12), this.mat.trimGold);
      bar.position.set(-width / 2 + 1 + i * (width - 2) / 3, height / 2, -0.34);
      group.add(bar);
    }
    const glyph = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.22, 0.12), this.mat.trimRed);
    glyph.position.set(0, height * 0.55, -0.36);
    group.add(glyph);
    const glyph2 = new THREE.Mesh(new THREE.BoxGeometry(0.22, 2.4, 0.12), this.mat.trimRed);
    glyph2.position.set(0, height * 0.55, -0.36);
    group.add(glyph2);
    const warn = new THREE.Mesh(new THREE.BoxGeometry(width * 0.8, 0.55, 0.1), this.mat.hazard);
    warn.position.set(0, 1.2, -0.34);
    group.add(warn);
    this.scene.add(group);
    const collider = this.addCollider(x - width / 2, 0, z - 0.5, x + width / 2, height, z + 0.5);
    this.shootables.push(slab);
    const door = {
      name, group, collider, closed: false, y: height + 0.5, targetY: height + 0.5, height, width,
    };
    group.position.y = door.y;
    this.doors.push(door);
    return door;
  }

  setDoor(doorName, closed) {
    const d = this.doors.find((x) => x.name === doorName);
    if (!d) return;
    d.closed = closed;
    d.targetY = closed ? 0 : d.height + 0.5;
    d.collider.active = closed;
  }

  buildLevel() {
    // ============================================================ floors
    this.addBox(0, -1, -75, 92, 1, 218, this.mat.concrete, { cast: false });
    // decorative floor panels & vents
    for (let z = 20; z > -165; z -= 12) {
      this.addTrim(0, 0.002, z, 9, 0.01, 0.22, this.mat.goldDim);
    }
    for (const z of [-30, -55, -105, -135]) {
      const grate = this.addTrim(0, 0, z, 14, 0.05, 6, this.mat.grate);
      grate.receiveShadow = true;
    }

    // ============================================================ start room
    this.addBox(-14.5, 0, 16, 1, 14, 28, this.mat.concrete);
    this.addBox(14.5, 0, 16, 1, 14, 28, this.mat.concrete);
    this.addBox(0, 0, 30, 30, 14, 1, this.mat.concrete);
    this.addBox(-9.8, 0, 1, 9.6, 14, 1, this.mat.concrete);
    this.addBox(9.8, 0, 1, 9.6, 14, 1, this.mat.concrete);
    // entry detail
    this.addBox(0, 1.5, 27, 7, 0.5, 3, this.mat.metalDark, { collide: false });
    this.addTrim(0, 2.05, 25.8, 6, 0.1, 0.1, this.mat.trimRed);
    this.addBox(-7, 3, 22, 2.2, 1, 2.2, this.mat.rust);
    this.addBox(8, 0, 24, 3, 1.2, 3, this.mat.metalDark);
    // tutorial glyphs on wall
    this.addTrim(-12, 4.5, 26.8, 4, 0.12, 0.08, this.mat.trimGold);
    this.addTrim(12, 4.5, 26.8, 4, 0.12, 0.08, this.mat.trimGold);

    // ============================================================ corridor 1
    this.addBox(-6, 0, -8, 1, 8, 20, this.mat.concreteDark);
    this.addBox(6, 0, -8, 1, 8, 20, this.mat.concreteDark);
    this.addBox(0, 7, -8, 12, 1, 20, this.mat.metalDark, { collide: false });
    this.addBox(-6, 0, 2, 1, 8, 1, this.mat.concreteDark);
    this.addBox(6, 0, 2, 1, 8, 1, this.mat.concreteDark);
    for (let z = 0; z > -17; z -= 5) {
      this.addTrim(-5.4, 4.2, z, 0.1, 0.12, 4, this.mat.trimBlue);
      this.addTrim(5.4, 4.2, z, 0.1, 0.12, 4, this.mat.trimBlue);
    }
    for (let z = -2; z > -17; z -= 8) {
      this.addTorch(0, 5.6, z + 1, 0x5a8aff, false);
    }
    // corridor 2
    this.addBox(-6, 0, -80, 1, 8, 20, this.mat.concreteDark);
    this.addBox(6, 0, -80, 1, 8, 20, this.mat.concreteDark);
    this.addBox(0, 7, -80, 12, 1, 20, this.mat.metalDark, { collide: false });
    for (let z = -73; z > -89; z -= 5) {
      this.addTrim(-5.4, 4.2, z, 0.1, 0.12, 4, this.mat.trimGold);
      this.addTrim(5.4, 4.2, z, 0.1, 0.12, 4, this.mat.trimGold);
    }
    // weapon pedestal
    this.addCylinder(0, 0, -80, 1.4, 1.1, this.mat.gold, true, 8);
    this.addTrim(0, 1.1, -80, 2.6, 0.08, 2.6, this.mat.trimGold);

    // ============================================================ arena one
    // side walls
    this.addBox(-24.5, 0, -44, 1, 16, 52, this.mat.concrete);
    this.addBox(24.5, 0, -44, 1, 16, 52, this.mat.concrete);
    // north wall segments (entrance gap 10 wide)
    this.addBox(-14.5, 0, -18, 20, 16, 1, this.mat.concrete);
    this.addBox(14.5, 0, -18, 20, 16, 1, this.mat.concrete);
    // south wall segments (exit gap)
    this.addBox(-14.5, 0, -70, 20, 16, 1, this.mat.concrete);
    this.addBox(14.5, 0, -70, 20, 16, 1, this.mat.concrete);
    // wall panelling & trim
    for (let x = -21; x <= 21; x += 7) {
      this.addTrim(x, 0.4, -18.55, 3.2, 13, 0.12, this.mat.metalDark);
      this.addTrim(x, 9, -18.55, 0.9, 0.14, 0.14, this.mat.trimRed);
      this.addTrim(x, 0.4, -69.45, 3.2, 13, 0.12, this.mat.metalDark);
      this.addTrim(x, 9, -69.45, 0.9, 0.14, 0.14, this.mat.trimRed);
    }
    // hazard band around base
    this.addTrim(0, 0, -18.62, 9.7, 0.7, 0.12, this.mat.hazard);
    this.addTrim(0, 0, -69.38, 9.7, 0.7, 0.12, this.mat.hazard);

    // pillars
    for (const [px, pz] of [[-15, -30], [15, -30], [-15, -55], [15, -55]]) {
      this.addBox(px, 0, pz, 2.6, 16, 2.6, this.mat.concreteDark);
      this.addTrim(px, 0.15, pz, 3.3, 0.3, 3.3, this.mat.goldDim);
      this.addTrim(px - 1.32, 6, pz + 1.32, 0.08, 5, 0.08, this.mat.trimGold);
      this.addTrim(px - 1.32, 6, pz - 1.32, 0.08, 5, 0.08, this.mat.trimGold);
      this.addBox(px, 13, pz, 3.4, 0.7, 3.4, this.mat.metalDark);
    }
    // arena cover / movement blocks
    this.addBox(-11, 0, -44, 4, 2.2, 4, this.mat.rust);
    this.addBox(9, 0, -40, 5, 1.4, 3, this.mat.metalDark);
    this.addBox(11, 0, -59, 3.2, 3.2, 3.2, this.mat.rust);
    this.addBox(-9, 0, -61, 6, 1, 2.4, this.mat.metalDark);
    this.addBox(2, 0, -48, 2.6, 0.8, 2.6, this.mat.concreteDark);

    // west raised ledge (movement reward)
    this.addBox(-21, 3, -45, 6, 0.8, 16, this.mat.metalDark);
    this.addTrim(-21, 3.8, -53, 5, 0.1, 0.1, this.mat.trimBlue);
    this.addBox(-21, 0, -33, 4, 4, 3, this.mat.rust);

    // east secret stack
    this.addBox(20, 2.2, -30, 5, 0.7, 4, this.mat.metalDark);
    this.addBox(22.5, 0, -27, 2.4, 2.2, 2.4, this.mat.rust);
    this.addBox(17, 4.8, -36, 3.4, 0.7, 3.4, this.mat.metalDark);
    this.addBox(22, 7.4, -41, 4.6, 0.7, 3.2, this.mat.metalDark);
    this.addTrim(20, 7, -31, 0.12, 4.4, 0.12, this.mat.trimGold);
    // secret alcove ring
    this.addTrim(22, 8.05, -41, 1.8, 0.06, 1.8, this.mat.trimGold);

    // banners
    this.addBanner(-21.8, 8, -30, 0.1);
    this.addBanner(21.8, 8, -50, -0.1);
    this.addBanner(-21.8, 8, -60, 0.1);

    // ============================================================ boss arena
    this.addBox(-30.5, 0, -120, 1, 20, 60, this.mat.concrete);
    this.addBox(30.5, 0, -120, 1, 20, 60, this.mat.concrete);
    this.addBox(-17.5, 0, -90, 26, 20, 1, this.mat.concrete);
    this.addBox(17.5, 0, -90, 26, 20, 1, this.mat.concrete);
    this.addBox(-17.5, 0, -150, 26, 20, 1, this.mat.concrete);
    this.addBox(17.5, 0, -150, 26, 20, 1, this.mat.concrete);
    // dais
    this.addCylinder(0, 0, -132, 9, 0.55, this.mat.goldDim, true, 12);
    this.addTrim(0, 0.56, -132, 15, 0.05, 0.3, this.mat.trimRed);
    // pillars
    for (const [px, pz] of [[-21, -104], [21, -104], [-21, -140], [21, -140]]) {
      this.addBox(px, 0, pz, 3.4, 20, 3.4, this.mat.concreteDark);
      this.addBox(px, 18.5, pz, 4.4, 0.8, 4.4, this.mat.metalDark);
      this.addTrim(px, 3, pz - 1.75, 0.1, 13, 0.1, this.mat.trimRed);
      this.addTrim(px - 1.75, 3, pz, 0.1, 13, 0.1, this.mat.trimRed);
    }
    // giant back arch
    this.addBox(0, 0, -146, 22, 2, 4, this.mat.goldDim, { collide: false });
    this.addBox(-10, 0, -146, 3, 17, 4, this.mat.goldDim);
    this.addBox(10, 0, -146, 3, 17, 4, this.mat.goldDim);
    this.addBox(0, 16, -146, 23, 1.2, 4, this.mat.goldDim, { collide: false });
    // throne-ish monolith behind boss
    this.addBox(0, 0, -144, 9, 10, 3, this.mat.metalDark);
    this.addTrim(0, 9.8, -144, 10, 0.2, 3.2, this.mat.trimGold);
    this.addTrim(0, 2, -142.3, 3, 6.5, 0.1, this.mat.trimRed);
    // lava cracks
    for (let i = 0; i < 9; i++) {
      const crack = new THREE.Mesh(new THREE.PlaneGeometry(rand(6, 2), 0.18), this.mat.trimRed);
      crack.rotation.x = -Math.PI / 2;
      crack.rotation.z = rand(Math.PI);
      crack.position.set(rand(24, -24), 0.02, rand(-146, -94));
      this.scene.add(crack);
    }
    this.addBanner(-28.7, 9, -112, 0.1);
    this.addBanner(28.7, 9, -128, -0.1);

    // ============================================================ exit room
    this.addBox(-10.5, 0, -160, 1, 9, 20, this.mat.concreteDark);
    this.addBox(10.5, 0, -160, 1, 9, 20, this.mat.concreteDark);
    this.addBox(0, 0, -170, 22, 9, 1, this.mat.concreteDark);
    this.addBox(0, 8, -160, 22, 1, 20, this.mat.metalDark, { collide: false });
    // elevator frame
    this.addBox(-4, 0, -166, 1, 6, 6, this.mat.goldDim);
    this.addBox(4, 0, -166, 1, 6, 6, this.mat.goldDim);
    this.addBox(0, 5.4, -166, 9, 0.8, 6, this.mat.goldDim, { collide: false });
    this.addTrim(0, 1.2, -166.5, 7, 4, 0.12, this.mat.trimGold);
    this.addTrim(0, 0.02, -162, 7, 0.02, 0.25, this.mat.trimGold);

    // ============================================================ doors
    this.makeDoor('gate1', 0, -18);
    this.makeDoor('gate2', 0, -70);
    this.makeDoor('gate3', 0, -90);
    this.makeDoor('gate4', 0, -150);
    // gate1/3 start open, gate2/4 closed
    this.setDoor('gate1', false);
    this.setDoor('gate2', true);
    this.setDoor('gate3', false);
    this.setDoor('gate4', true);

    // ============================================================ checkpoints
    this.checkpoints = {
      start: new THREE.Vector3(0, 0, 18),
      arena1: new THREE.Vector3(0, 0, -21),
      boss: new THREE.Vector3(0, 0, -93),
    };
    this.addCheckpointRing(0, 18, 0x7a5c2c);
    this.addCheckpointRing(0, -21, 0x7a5c2c);
    this.addCheckpointRing(0, -93, 0x7a5c2c);

    // spawn points
    this.arena1 = {
      triggerZ: -23,
      center: new THREE.Vector3(0, 0, -44),
      spawns: [
        new THREE.Vector3(-17, 0, -38), new THREE.Vector3(14, 0, -44),
        new THREE.Vector3(-8, 0, -60), new THREE.Vector3(9, 0, -55),
        new THREE.Vector3(-18, 0, -50), new THREE.Vector3(17, 0, -33),
        new THREE.Vector3(0, 0, -64), new THREE.Vector3(-2, 0, -34),
      ],
      airSpawns: [
        new THREE.Vector3(-10, 5.5, -46), new THREE.Vector3(12, 6.5, -56),
        new THREE.Vector3(0, 8, -38),
      ],
    };
    this.bossArena = {
      triggerZ: -96,
      center: new THREE.Vector3(0, 0, -126),
      spawns: [
        new THREE.Vector3(-18, 0, -112), new THREE.Vector3(18, 0, -112),
        new THREE.Vector3(-16, 0, -138), new THREE.Vector3(16, 0, -138),
        new THREE.Vector3(0, 0, -142),
      ],
      airSpawns: [
        new THREE.Vector3(-14, 6, -120), new THREE.Vector3(14, 6, -132),
      ],
    };

    this.exit = {
      position: new THREE.Vector3(0, 0, -164),
      trigger: { minX: -4, maxX: 4, minZ: -168, maxZ: -157 },
      active: false,
    };

    this.secret = {
      position: new THREE.Vector3(22, 8.7, -41),
      triggerRadius: 2.2,
      found: false,
      id: 'prologue_secret_1',
    };
    this.secret2 = {
      position: new THREE.Vector3(-21, 4.8, -45),
      triggerRadius: 2.2,
      found: false,
      id: 'prologue_secret_2',
    };
  }

  addCheckpointRing(x, z, color) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.4, 0.06, 6, 24), new THREE.MeshBasicMaterial({ color }));
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(x, 0.03, z);
    this.scene.add(ring);
    const ring2 = new THREE.Mesh(new THREE.TorusGeometry(2.2, 0.02, 4, 28), new THREE.MeshBasicMaterial({ color: 0x3a2016 }));
    ring2.rotation.x = -Math.PI / 2;
    ring2.position.set(x, 0.025, z);
    this.scene.add(ring2);
  }

  addBanner(x, y, z, rot) {
    const b = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 6), this.mat.banner);
    b.position.set(x, y, z);
    b.rotation.y = rot > 0 ? Math.PI / 2 : -Math.PI / 2;
    this.scene.add(b);
  }

  addTorch(x, y, z, color = 0xffa040, collidable = true) {
    const group = new THREE.Group();
    group.position.set(x, y, z);
    const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.18, 0.4, 6), this.mat.goldDim);
    bowl.position.y = 0.2;
    group.add(bowl);
    const flame = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.9, 5), new THREE.MeshBasicMaterial({ color }));
    flame.position.y = 0.85;
    group.add(flame);
    const s = new THREE.Sprite(new THREE.SpriteMaterial({
      map: this.getGlowTexture(), color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    s.scale.setScalar(2.7);
    s.position.y = 0.9;
    group.add(s);
    const light = new THREE.PointLight(color, 16, 17, 2);
    light.position.y = 1.2;
    group.add(light);
    this.scene.add(group);
    this.torches.push({ group, flame, light, seed: Math.random() * 10, baseIntensity: 16 });
    return group;
  }

  getGlowTexture() {
    if (this._glowTex) return this._glowTex;
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d');
    const grd = g.createRadialGradient(32, 32, 2, 32, 32, 32);
    grd.addColorStop(0, 'rgba(255,255,255,.9)');
    grd.addColorStop(0.3, 'rgba(255,180,100,.5)');
    grd.addColorStop(1, 'rgba(255,100,40,0)');
    g.fillStyle = grd; g.fillRect(0, 0, 64, 64);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    this._glowTex = t;
    return t;
  }

  buildDetails() {
    // hanging cables
    const cableMat = new THREE.MeshBasicMaterial({ color: 0x0f0b0c });
    for (let i = 0; i < 22; i++) {
      const len = rand(9, 3);
      const c = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, len, 3), cableMat);
      c.position.set(rand(22, -22), 12 - len / 2, rand(-150, -20));
      this.scene.add(c);
    }
    // scattered rubble
    for (let i = 0; i < 30; i++) {
      const s = rand(0.7, 0.18);
      const r = new THREE.Mesh(new THREE.BoxGeometry(s, s * 0.6, s), i % 3 ? this.mat.rust : this.mat.concreteDark);
      const x = rand(23, -23);
      const z = pick([rand(-68, -20), rand(-148, -92)]);
      r.position.set(x, s * 0.3, z);
      r.rotation.set(rand(0.2), rand(3), rand(0.2));
      r.castShadow = true;
      this.scene.add(r);
    }
    // big shattered beams
    for (const [x, z, ry] of [[-20, -24, 0.4], [19, -64, -0.7], [24, -120, 0.3], [-24, -145, -0.4]]) {
      const beam = new THREE.Mesh(new THREE.BoxGeometry(1.2, 8, 1.2), this.mat.rust);
      beam.position.set(x, 3, z);
      beam.rotation.z = ry;
      beam.castShadow = true;
      this.scene.add(beam);
    }
    // start-room and exit-room fill lights
    this.addTorch(-13.4, 4.2, 12, 0xffa050);
    this.addTorch(13.4, 4.2, 12, 0xffa050);
    this.addTorch(-9.5, 3.6, -168, 0xffb050);
    this.addTorch(9.5, 3.6, -168, 0xffb050);

    // arena torches (limited dynamic lights)
    this.addTorch(-22.6, 4.5, -24, 0xff5a30);
    this.addTorch(22.6, 4.5, -64, 0xff5a30);
    this.addTorch(-28.6, 6, -102, 0xffb050);
    this.addTorch(28.6, 6, -143, 0xffb050);

    // gore stains baked into the arena floor
    const goreTex = this.makeGoreTexture();
    for (let i = 0; i < 14; i++) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(rand(4, 1.5), rand(4, 1.5)),
        new THREE.MeshBasicMaterial({ map: goreTex, transparent: true, opacity: rand(0.5, 0.2), depthWrite: false }));
      m.rotation.x = -Math.PI / 2;
      m.rotation.z = rand(Math.PI * 2);
      m.position.set(rand(20, -20), 0.012, pick([rand(-66, -22), rand(-146, -94)]));
      this.scene.add(m);
    }
  }

  makeGoreTexture() {
    if (this._goreTex) return this._goreTex;
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d');
    for (let i = 0; i < 30; i++) {
      g.fillStyle = `rgba(${rand(100, 40) | 0},${rand(12, 2) | 0},${rand(14, 3) | 0},${rand(0.85, 0.25)})`;
      g.beginPath(); g.arc(rand(60, 4), rand(60, 4), rand(11, 2), 0, Math.PI * 2); g.fill();
    }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    this._goreTex = t;
    return t;
  }

  buildPickups() {
    // rocket launcher on the pedestal
    const rocket = this.makeWeaponPickup('rocket');
    rocket.group.position.set(0, 1.9, -80);
    this.scene.add(rocket.group);
    this.rocketPickup = { ...rocket, taken: false, baseY: 1.9, position: new THREE.Vector3(0, 1.9, -80) };

    // secret soul orbs
    this.secretOrb = this.makeOrb(0xffb34e);
    this.secretOrb.group.position.copy(this.secret.position);
    this.scene.add(this.secretOrb.group);
    this.secret2Orb = this.makeOrb(0x8aa8ff);
    this.secret2Orb.group.position.copy(this.secret2.position);
    this.scene.add(this.secret2Orb.group);
  }

  makeOrb(color) {
    const group = new THREE.Group();
    const core = new THREE.Mesh(new THREE.IcosahedronGeometry(0.34, 0), new THREE.MeshBasicMaterial({ color }));
    group.add(core);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.65, 0.025, 4, 20), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.65 }));
    ring.rotation.x = Math.PI / 2;
    group.add(ring);
    const ring2 = ring.clone();
    ring2.rotation.set(Math.PI / 3, 0, Math.PI / 4);
    group.add(ring2);
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.getGlowTexture(), color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    s.scale.setScalar(2.2);
    group.add(s);
    return { group, core, ring, ring2 };
  }

  makeWeaponPickup(type) {
    const group = new THREE.Group();
    if (type === 'rocket') {
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.24, 1.6, 8), this.mat.metalDark);
      body.rotation.z = Math.PI / 2;
      group.add(body);
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.5, 8), this.mat.trimRed);
      tip.rotation.z = -Math.PI / 2;
      tip.position.x = 1.02;
      group.add(tip);
      const grip = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.5, 0.26), this.mat.metalDark);
      grip.position.set(-0.15, -0.32, 0);
      group.add(grip);
    }
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.getGlowTexture(), color: 0xffa040, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    glow.scale.setScalar(3);
    group.add(glow);
    group.userData.baseY = group.position.y;
    return { group, glow };
  }

  addPickup(type, position) {
    const group = new THREE.Group();
    const color = type === 'health' ? 0xff4050 : type === 'ammo' ? 0x60b0ff : 0xffc060;
    if (type === 'health') {
      const a = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.18, 0.18), new THREE.MeshBasicMaterial({ color }));
      const b = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.55, 0.18), new THREE.MeshBasicMaterial({ color }));
      group.add(a, b);
    } else {
      const box = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.4, 0.4), this.mat.metalDark);
      group.add(box);
      const band = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.1, 0.44), new THREE.MeshBasicMaterial({ color }));
      group.add(band);
    }
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.getGlowTexture(), color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    s.scale.setScalar(1.6);
    group.add(s);
    group.position.copy(position);
    this.scene.add(group);
    const p = { type, group, position: position.clone(), life: 22, baseY: position.y };
    this.pickups.push(p);
    return p;
  }

  raycast(raycaster) {
    return raycaster.intersectObjects(this.shootables, false);
  }

  update(dt, time) {
    this.time = time;
    // doors
    for (const d of this.doors) {
      const ny = THREE.MathUtils.damp(d.group.position.y, d.targetY, 4.5, dt);
      d.group.position.y = ny;
    }
    // torches
    for (const t of this.torches) {
      const f = 0.82 + Math.sin(time * 11 + t.seed) * 0.1 + Math.sin(time * 23.7 + t.seed * 3) * 0.07;
      t.light.intensity = t.baseIntensity * f;
      t.flame.scale.set(1, f, 1);
      t.flame.rotation.y += dt * 2.2;
    }
    // pickups
    for (const p of this.pickups) {
      if (p.life <= 0) continue;
      p.life -= dt;
      p.group.position.y = p.baseY + Math.sin(time * 2.2 + p.position.x) * 0.14;
      p.group.rotation.y += dt * 1.4;
      if (p.life <= 0) p.group.visible = false;
    }
    if (this.rocketPickup && !this.rocketPickup.taken) {
      this.rocketPickup.group.position.y = 1.9 + Math.sin(time * 2) * 0.12;
      this.rocketPickup.group.rotation.y += dt * 0.8;
    }
    // orbs
    for (const [orb, secret] of [[this.secretOrb, this.secret], [this.secret2Orb, this.secret2]]) {
      if (!orb) continue;
      orb.group.rotation.y += dt * 1.2;
      orb.ring.rotation.z += dt * 0.9;
      orb.ring2.rotation.x += dt * 0.7;
      orb.core.position.y = Math.sin(time * 2.4) * 0.12;
      orb.group.visible = !secret.found;
    }
  }

  reset() {
    this.setDoor('gate1', false);
    this.setDoor('gate2', true);
    this.setDoor('gate3', false);
    this.setDoor('gate4', true);
    for (const d of this.doors) d.group.position.y = d.targetY;
    this.secret.found = false;
    this.secret2.found = false;
    if (this.secretOrb) this.secretOrb.group.visible = true;
    if (this.secret2Orb) this.secret2Orb.group.visible = true;
    if (this.rocketPickup) {
      this.rocketPickup.taken = false;
      this.rocketPickup.group.visible = true;
      this.rocketPickup.group.position.set(0, 1.9, -80);
    }
    for (const p of this.pickups) {
      p.group.parent?.remove(p.group);
    }
    this.pickups.length = 0;
    this.exit.active = false;
  }

  setQuality(settings) {
    this.settings = settings;
    const fogDensity = settings.quality === 'low' ? 0.026 : settings.quality === 'medium' ? 0.019 : 0.015;
    this.scene.fog.density = fogDensity * (80 / Math.max(40, settings.viewDistance));
    if (this.scene.fog) this.scene.fog.far = settings.viewDistance;
    this.torches.forEach((t, i) => {
      if (t.light) t.light.visible = settings.quality !== 'low' || i < 2;
    });
    if (this.dirLight) {
      this.dirLight.castShadow = settings.quality === 'high';
      if (this.dirLight.shadow) this.dirLight.shadow.mapSize.set(settings.quality === 'high' ? 1024 : 512, settings.quality === 'high' ? 1024 : 512);
    }
  }
}
