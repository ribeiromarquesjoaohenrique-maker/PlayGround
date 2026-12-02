import * as THREE from '../vendor/three.module.js';
import { clamp, damp, rand, pick, TAU } from './utils.js';
import { audio } from './audio.js';

const TYPE_DEFS = {
  husk: { health: 65, speed: 4.8, hitRadius: 0.62, hitHeight: 2.0, name: 'RAVAGER', score: 20 },
  stray: { health: 48, speed: 3.2, hitRadius: 0.6, hitHeight: 2.2, name: 'STRAY', score: 25 },
  bomber: { health: 38, speed: 5.6, hitRadius: 0.72, hitHeight: 1.5, name: 'BOMBER', score: 30 },
  drone: { health: 42, speed: 5.0, hitRadius: 0.55, hitHeight: 1.2, name: 'DRONE', score: 25 },
  warden: { health: 1750, speed: 3.3, hitRadius: 1.75, hitHeight: 4.8, name: 'THE WARDEN', score: 500 },
};

function mat(color, emissive = 0x000000, intensity = 1, rough = 0.8, metal = 0.1) {
  const m = new THREE.MeshStandardMaterial({ color, emissive, emissiveIntensity: intensity, roughness: rough, metalness: metal });
  m.userData.baseEmissive = emissive;
  return m;
}

export class Enemy {
  constructor(game, type, position) {
    this.game = game;
    this.type = type;
    this.def = TYPE_DEFS[type];
    this.pos = position.clone();
    this.pos.y = Math.max(0, position.y);
    if (type === 'drone') {
      this.hoverBase = 5.2;
      if (position.y > 0.5) this.hoverBase = position.y;
      this.pos.y = 0;
    }
    this.vel = new THREE.Vector3();
    this.health = this.def.health;
    this.maxHealth = this.def.health;
    this.alive = true;
    this.hitRadius = this.def.hitRadius;
    this.hitHeight = this.def.hitHeight;
    this.spawnTimer = 0.75;
    this.deathTimer = 0;
    this.state = 'spawn';
    this.stateTimer = 0;
    this.cooldown = rand(1.6, 0.5);
    this.staggerTime = 0;
    this.flashTime = 0;
    this.hitMeshes = [];
    this.mats = [];
    this.isBoss = type === 'warden';
    this.phase = 1;
    this.damageDealt = false;
    this.animTime = rand(10);
    this.strafeDir = Math.random() < 0.5 ? -1 : 1;
    this.strafeTimer = rand(2, 0.7);
    this.healthBarShown = false;
    this.lastHit = { headshot: false, airshot: false, slide: false, close: false };
    this._tmp = new THREE.Vector3();
    this.group = new THREE.Group();
    this.group.position.copy(this.pos);
    game.scene.add(this.group);
    this.build();
    this.createHealthBar();
    this.group.position.y = -3;
  }

  // ------------------------------------------------------------ model builders
  addMesh(parent, geo, material, x, y, z, part = 'body') {
    const m = new THREE.Mesh(geo, material);
    m.position.set(x, y, z);
    m.castShadow = true;
    m.userData.enemy = this;
    m.userData.part = part;
    parent.add(m);
    this.hitMeshes.push(m);
    if (material.emissive && !this.mats.includes(material)) this.mats.push(material);
    return m;
  }

  build() {
    const g = this.group;
    if (this.type === 'husk') this.buildHusk(g);
    else if (this.type === 'stray') this.buildStray(g);
    else if (this.type === 'bomber') this.buildBomber(g);
    else if (this.type === 'drone') this.buildDrone(g);
    else if (this.type === 'warden') this.buildWarden(g);
    g.traverse((o) => { if (o.isMesh) o.userData.enemy = this; });
    this.game.enemyHitMeshes.push(...this.hitMeshes);
  }

  buildHusk(g) {
    const flesh = mat(0x8e2c25, 0x3a0806, 0.4, 0.9);
    const dark = mat(0x3c1815, 0x150402, 0.3, 1);
    const bone = mat(0xc9b49a, 0x000000, 1, 0.7);
    const eyeM = new THREE.MeshBasicMaterial({ color: 0xffb040 });
    const torso = new THREE.Group();
    torso.position.y = 1.22;
    g.add(torso);
    this.addMesh(torso, new THREE.BoxGeometry(0.86, 1.0, 0.52), flesh, 0, 0, 0);
    const chest = this.addMesh(torso, new THREE.BoxGeometry(0.55, 0.4, 0.1), bone, 0, 0.05, 0.3);
    this.addMesh(torso, new THREE.BoxGeometry(0.98, 0.22, 0.58), dark, 0, 0.48, 0);
    const head = this.addMesh(torso, new THREE.BoxGeometry(0.46, 0.46, 0.44), flesh, 0, 0.78, 0.02, 'head');
    this.addMesh(torso, new THREE.BoxGeometry(0.08, 0.08, 0.05), eyeM, -0.11, 0.82, 0.25);
    this.addMesh(torso, new THREE.BoxGeometry(0.08, 0.08, 0.05), eyeM, 0.11, 0.82, 0.25);
    this.head = head;
    // arms
    this.arms = [];
    for (const s of [-1, 1]) {
      const arm = new THREE.Group();
      arm.position.set(s * 0.58, 0.34, 0);
      torso.add(arm);
      this.addMesh(arm, new THREE.BoxGeometry(0.2, 0.8, 0.22), flesh, 0, -0.35, 0);
      this.addMesh(arm, new THREE.BoxGeometry(0.26, 0.24, 0.3), dark, 0, -0.78, 0.04);
      this.arms.push(arm);
    }
    this.legs = [];
    for (const s of [-1, 1]) {
      const leg = new THREE.Group();
      leg.position.set(s * 0.24, 0.72, 0);
      g.add(leg);
      this.addMesh(leg, new THREE.BoxGeometry(0.26, 0.7, 0.28), dark, 0, -0.35, 0);
      this.addMesh(leg, new THREE.BoxGeometry(0.3, 0.16, 0.42), flesh, 0, -0.68, 0.06);
      this.legs.push(leg);
    }
    this.torso = torso;
  }

  buildStray(g) {
    const robe = mat(0x342a4a, 0x160a24, 0.5, 0.95);
    const robe2 = mat(0x241c34, 0x0d0614, 0.4, 1);
    const bone = mat(0xd8c6a4, 0x000000, 1, 0.6);
    const eye = new THREE.MeshBasicMaterial({ color: 0x8a6cff });
    const lower = this.addMesh(g, new THREE.ConeGeometry(0.72, 1.7, 6), robe, 0, 0.8, 0);
    lower.rotation.y = Math.PI / 6;
    this.addMesh(g, new THREE.BoxGeometry(0.72, 0.5, 0.5), robe2, 0, 1.45, 0);
    const head = this.addMesh(g, new THREE.BoxGeometry(0.48, 0.45, 0.42), bone, 0, 1.85, 0.02, 'head');
    this.addMesh(g, new THREE.BoxGeometry(0.1, 0.08, 0.05), eye, -0.11, 1.88, 0.24);
    this.addMesh(g, new THREE.BoxGeometry(0.1, 0.08, 0.05), eye, 0.11, 1.88, 0.24);
    this.head = head;
    this.hand = new THREE.Group();
    this.hand.position.set(0.62, 1.35, 0.28);
    g.add(this.hand);
    this.addMesh(this.hand, new THREE.BoxGeometry(0.16, 0.4, 0.16), robe2, 0, -0.15, 0);
    this.castOrb = new THREE.Mesh(new THREE.IcosahedronGeometry(0.14, 0), new THREE.MeshBasicMaterial({ color: 0x9a7cff }));
    this.castOrb.position.set(0, -0.4, 0);
    this.hand.add(this.castOrb);
    this.robe = lower;
  }

  buildBomber(g) {
    const flesh = mat(0xa03a24, 0x4a1006, 0.7, 0.95);
    const dark = mat(0x3a1a12, 0x180402, 0.5, 1);
    const glow = new THREE.MeshBasicMaterial({ color: 0xff5020 });
    const body = this.addMesh(g, new THREE.IcosahedronGeometry(0.72, 1), flesh, 0, 0.82, 0);
    this.addMesh(g, new THREE.BoxGeometry(0.24, 0.24, 0.24), glow, 0, 1.38, 0.42);
    for (const s of [-1, 1]) {
      this.addMesh(g, new THREE.BoxGeometry(0.2, 0.45, 0.24), dark, s * 0.38, 0.22, 0);
      const arm = this.addMesh(g, new THREE.BoxGeometry(0.18, 0.55, 0.18), flesh, s * 0.82, 0.85, 0);
      arm.rotation.z = s * 0.35;
    }
    this.body = body;
    this.fuse = this.addMesh(g, new THREE.IcosahedronGeometry(0.2, 0), glow, 0, 1.6, 0);
    this.fuseMat = glow;
  }

  buildDrone(g) {
    const shell = mat(0x4a4048, 0x1a0c20, 0.6, 0.5, 0.6);
    const eye = new THREE.MeshBasicMaterial({ color: 0xff3c5a });
    const body = this.addMesh(g, new THREE.OctahedronGeometry(0.48, 0), shell, 0, 1.2, 0);
    this.addMesh(g, new THREE.BoxGeometry(0.2, 0.16, 0.12), eye, 0, 1.22, 0.44);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.72, 0.06, 4, 12), mat(0x6a5a50, 0x2a0a10, 0.5, 0.6, 0.7));
    ring.position.y = 1.2;
    ring.rotation.x = Math.PI / 2;
    ring.userData.enemy = this;
    g.add(ring);
    this.hitMeshes.push(ring);
    this.ring = ring;
    this.body = body;
  }

  buildWarden(g) {
    const armor = mat(0x6e5c50, 0x1a0a08, 0.35, 0.6, 0.65);
    const armorDark = mat(0x3a2e2a, 0x100504, 0.35, 0.7, 0.7);
    const goldM = mat(0xb08a3e, 0x5a3a08, 0.7, 0.35, 0.9);
    const cloth = mat(0x5c1018, 0x1a0204, 0.5, 0.95);
    const core = new THREE.MeshBasicMaterial({ color: 0xff3828 });
    const eye = new THREE.MeshBasicMaterial({ color: 0xffb040 });

    const group = new THREE.Group();
    group.position.y = 0;
    g.add(group);
    this.wardenRig = group;
    // legs
    for (const s of [-1, 1]) {
      this.addMesh(group, new THREE.BoxGeometry(0.85, 1.5, 0.95), armorDark, s * 0.62, 1.0, 0);
      this.addMesh(group, new THREE.BoxGeometry(1.05, 0.5, 1.3), armor, s * 0.64, 0.28, 0.2);
    }
    // torso
    this.addMesh(group, new THREE.BoxGeometry(2.5, 1.7, 1.5), armor, 0, 2.55, 0);
    this.addMesh(group, new THREE.BoxGeometry(2.7, 0.45, 1.65), goldM, 0, 1.75, 0);
    this.addMesh(group, new THREE.BoxGeometry(0.9, 0.55, 0.2), core, 0, 2.75, 0.78);
    // skirting
    this.addMesh(group, new THREE.BoxGeometry(2.3, 0.9, 0.35), cloth, 0, 1.35, 0.75);
    // shoulders
    for (const s of [-1, 1]) {
      const sh = this.addMesh(group, new THREE.BoxGeometry(1.05, 0.8, 1.2), armor, s * 1.7, 3.25, 0);
      this.addMesh(group, new THREE.ConeGeometry(0.38, 0.9, 4), goldM, s * 1.95, 3.85, 0);
      sh.rotation.z = s * 0.12;
    }
    // head
    const head = this.addMesh(group, new THREE.BoxGeometry(0.95, 0.8, 0.85), armorDark, 0, 3.85, 0.1, 'head');
    this.addMesh(group, new THREE.BoxGeometry(0.7, 0.16, 0.1), eye, 0, 3.9, 0.55);
    for (const s of [-1, 1]) {
      const horn = this.addMesh(group, new THREE.ConeGeometry(0.12, 0.9, 4), goldM, s * 0.45, 4.35, 0);
      horn.rotation.z = s * 0.35;
    }
    // cape
    const cape = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 3.2), new THREE.MeshStandardMaterial({ color: 0x4a0a12, side: THREE.DoubleSide, roughness: 1 }));
    cape.position.set(0, 2.3, -0.9);
    cape.userData.enemy = this;
    cape.userData.part = 'body';
    group.add(cape);
    this.hitMeshes.push(cape);
    this.cape = cape;
    // sword arm
    const arm = new THREE.Group();
    arm.position.set(1.85, 3.0, 0);
    group.add(arm);
    this.addMesh(arm, new THREE.BoxGeometry(0.55, 1.4, 0.55), armor, 0, -0.6, 0);
    const sword = new THREE.Group();
    sword.position.set(0, -1.5, 0.2);
    arm.add(sword);
    this.addMesh(sword, new THREE.BoxGeometry(0.5, 0.5, 0.5), goldM, 0, 0, 0);
    this.addMesh(sword, new THREE.BoxGeometry(0.22, 4.2, 0.75), armor, 0, -2.2, 0);
    this.addMesh(sword, new THREE.BoxGeometry(0.32, 0.5, 0.1), core, 0, -4.0, 0.18);
    this.swordArm = arm;
    // left arm
    const armL = new THREE.Group();
    armL.position.set(-1.85, 3.0, 0);
    group.add(armL);
    this.addMesh(armL, new THREE.BoxGeometry(0.55, 1.4, 0.55), armor, 0, -0.6, 0);
    this.addMesh(armL, new THREE.BoxGeometry(0.7, 0.7, 0.7), goldM, 0, -1.35, 0);
    this.armL = armL;
    g.scale.setScalar(1.15);
  }

  createHealthBar() {
    if (this.isBoss) return;
    const c = document.createElement('canvas');
    c.width = 128; c.height = 16;
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false }));
    sprite.scale.set(1.7, 0.2, 1);
    sprite.position.y = this.hitHeight + 0.35;
    sprite.visible = false;
    sprite.renderOrder = 5;
    this.group.add(sprite);
    this.barCanvas = c;
    this.barCtx = c.getContext('2d');
    this.barTex = tex;
    this.healthBar = sprite;
  }

  drawHealthBar() {
    if (!this.barCtx) return;
    const g = this.barCtx;
    const w = 128, h = 16;
    g.clearRect(0, 0, w, h);
    g.fillStyle = 'rgba(8,4,5,.8)';
    g.fillRect(0, 2, w, 12);
    g.fillStyle = 'rgba(210,30,40,.9)';
    const pct = clamp(this.health / this.maxHealth, 0, 1);
    g.fillRect(2, 4, (w - 4) * pct, 8);
    g.strokeStyle = 'rgba(230,173,78,.7)';
    g.lineWidth = 1;
    g.strokeRect(0.5, 2.5, w - 1, 11);
    // ticks
    g.fillStyle = 'rgba(0,0,0,.45)';
    for (let x = 16; x < w; x += 16) g.fillRect(x, 2, 1, 12);
    this.barTex.needsUpdate = true;
  }

  // ------------------------------------------------------------ damage / death
  damage(amount, point = null, opts = {}) {
    if (!this.alive || this.spawnTimer > 0) return false;
    if (opts.headshot) amount *= 2;
    if (opts.source === 'parry') amount *= 1.6;
    this.health -= amount;
    this.lastHit = {
      headshot: !!opts.headshot, airshot: !!opts.airshot, slide: !!opts.slide,
      close: !!opts.close, source: opts.source || 'shot',
    };
    this.flashTime = 0.12;
    if (this.healthBar) {
      this.healthBar.visible = true;
      this.drawHealthBar();
    }
    const hitPos = point || this._tmp.set(this.pos.x, this.pos.y + this.hitHeight * 0.5, this.pos.z);
    this.game.effects.blood(hitPos, opts.dir || null, opts.headshot ? 16 : 8, opts.headshot);
    this.game.hud?.hitmarker(false);
    audio.hit(!!opts.headshot);
    // close-range blood heal
    const dist = Math.hypot(this.pos.x - this.game.player.pos.x, this.pos.z - this.game.player.pos.z);
    if (dist < 7.5) this.game.player.addBlood(Math.min(7, amount * 0.16 + 1));
    if (this.isBoss && this.health <= this.maxHealth * 0.5 && this.phase === 1) {
      this.phase = 2;
      this.health = Math.max(this.health, this.maxHealth * 0.5);
      this.enrage();
    }
    if (this.health <= 0) this.die(opts);
    else if (this.staggerTime <= 0 && (amount > 35 || opts.source === 'parry')) {
      this.staggerTime = this.isBoss ? 0.25 : 0.3;
    }
    return true;
  }

  die(opts = {}) {
    if (!this.alive) return;
    this.alive = false;
    this.deathTimer = 1.15;
    this.health = 0;
    if (this.healthBar) this.healthBar.visible = false;
    // stop being shootable immediately
    this.hitMeshes.forEach((m) => { m.userData.enemy = null; });
    this.game.enemyHitMeshes = this.game.enemyHitMeshes.filter((m) => !this.hitMeshes.includes(m));
    const center = new THREE.Vector3(this.pos.x, this.pos.y + this.hitHeight * 0.6, this.pos.z);
    this.game.effects.blood(center, null, this.isBoss ? 60 : 26, true);
    if (this.isBoss) this.game.effects.explosion(center, 6, 0x8a1020);
    audio.kill();
    this.mats.forEach((m) => { m.transparent = true; });
    const o = opts || {};
    if (o.headshot) this.game.style?.add('HEADSHOT KILL', 30);
    if (o.airshot) this.game.style?.add('AIRSHOT', 22);
    if (o.slide) this.game.style?.add('SLIDE KILL', 22);
    this.game.style?.add('KILL', this.isBoss ? 120 : 12);
    if (this.type === 'bomber') {
      this.game.effects.explosion(center, 4.2, 0xff6020);
      this.game.player.applyExplosionImpulse(center, 5, 7, 0);
      this.game.player.damage(24, center, 8);
      this.game.style?.add('EXPLOSION', 15);
    }
    if (this.isBoss) {
      this.game.onBossKilled(this);
    } else {
      this.game.onEnemyKilled(this, o);
      // loot
      if (Math.random() < 0.24) {
        this.game.world.addPickup('health', new THREE.Vector3(this.pos.x + rand(0.6, -0.6), 0.7, this.pos.z + rand(0.6, -0.6)));
      } else if (Math.random() < 0.3) {
        this.game.world.addPickup('ammo', new THREE.Vector3(this.pos.x, 0.6, this.pos.z));
      }
    }
  }

  enrage() {
    if (this.state === 'intro' || !this.alive) return;
    this.state = 'enrage';
    this.stateTimer = 1.2;
    this.game.hud?.addMessage('THE WARDEN // UNBOUND', true, 2.4);
    audio.bossRoar();
    this.game.player.trauma = 1;
    this.game.effects.explosion(new THREE.Vector3(this.pos.x, this.pos.y + 2.2, this.pos.z), 8, 0xff4020);
    // knock back nearby
    this.game.player.applyExplosionImpulse(this.pos, 9, 9, 0);
    this.game.enemies.list.forEach((e) => {
      if (e !== this && e.alive) e.damage(30, this.pos, { source: 'explosion' });
    });
  }

  // ------------------------------------------------------------ AI
  update(dt) {
    this.animTime += dt;
    if (!this.alive) {
      this.deathTimer -= dt;
      this.group.rotation.x = Math.min(1.45, this.group.rotation.x + dt * 2.5);
      this.group.position.y -= dt * 0.4;
      this.mats.forEach((m) => { m.opacity = Math.max(0, this.deathTimer / 1.15); });
      if (this.deathTimer <= 0) this.cleanup = true;
      return;
    }

    if (this.flashTime > 0) {
      this.flashTime -= dt;
      this.mats.forEach((m) => { if (m.emissive) m.emissive.setHex(0x903030); });
    } else {
      this.mats.forEach((m) => { if (m.emissive) m.emissive.setHex(m.userData.baseEmissive || 0x000000); });
    }

    if (this.spawnTimer > 0) {
      this.spawnTimer -= dt;
      const t = clamp(1 - this.spawnTimer / 0.75, 0, 1);
      this.group.position.y = -3 * (1 - t);
      this.group.position.x = this.pos.x;
      this.group.position.z = this.pos.z;
      if (this.spawnTimer <= 0) {
        this.state = 'idle';
        this.game.effects.explosion(new THREE.Vector3(this.pos.x, 0.3, this.pos.z), 1.5, 0x8a1020);
      }
      return;
    }

    if (this.staggerTime > 0) {
      this.staggerTime -= dt;
      this.group.position.lerp(this.pos, 12 * dt);
      this.torsoTilt();
      return;
    }

    this.cooldown -= dt;
    this.strafeTimer -= dt;
    if (this.strafeTimer <= 0) {
      this.strafeTimer = rand(2.4, 0.8);
      this.strafeDir = Math.random() < 0.5 ? -1 : 1;
    }

    if (this.type === 'husk') this.updateHusk(dt);
    else if (this.type === 'stray') this.updateStray(dt);
    else if (this.type === 'bomber') this.updateBomber(dt);
    else if (this.type === 'drone') this.updateDrone(dt);
    else if (this.type === 'warden') this.updateWarden(dt);

    // integrate horizontal velocity with bounds
    this.pos.x += this.vel.x * dt;
    this.pos.z += this.vel.z * dt;
    // keep melee enemies out of the camera so their meshes never clip the view
    if (this.type !== 'drone') {
      const playerPos = this.game.player.pos;
      const gapX = this.pos.x - playerPos.x;
      const gapZ = this.pos.z - playerPos.z;
      const gap = Math.hypot(gapX, gapZ);
      const minGap = this.isBoss ? 2.8 : Math.max(1.1, this.hitRadius + 0.55);
      if (gap < minGap) {
        if (gap > 0.0001) {
          this.pos.x = playerPos.x + (gapX / gap) * minGap;
          this.pos.z = playerPos.z + (gapZ / gap) * minGap;
        } else {
          this.pos.x = playerPos.x;
          this.pos.z = playerPos.z + minGap;
        }
      }
    }
    const b = this.game.enemies.bounds;
    if (b) {
      if (this.pos.x < b.minX) { this.pos.x = b.minX; this.vel.x = 0; }
      if (this.pos.x > b.maxX) { this.pos.x = b.maxX; this.vel.x = 0; }
      if (this.pos.z < b.minZ) { this.pos.z = b.minZ; this.vel.z = 0; }
      if (this.pos.z > b.maxZ) { this.pos.z = b.maxZ; this.vel.z = 0; }
    }
    if (this.type === 'drone') {
      this.hoverTarget = this.hoverBase + Math.sin(this.animTime * 1.7) * 0.35;
    }
    this.group.position.x = this.pos.x;
    this.group.position.z = this.pos.z;
    // face player
    const angle = Math.atan2(this.game.player.pos.x - this.pos.x, this.game.player.pos.z - this.pos.z);
    this.group.rotation.y = damp(this.group.rotation.y, angle, 6, dt);
    this.animate(dt);
  }

  animate(dt) {
    if (this.type === 'husk') {
      const sp = Math.hypot(this.vel.x, this.vel.z);
      const s = Math.sin(this.animTime * (5 + sp));
      this.legs[0].rotation.x = s * 0.65 * (sp > 0.2 ? 1 : 0.1);
      this.legs[1].rotation.x = -s * 0.65 * (sp > 0.2 ? 1 : 0.1);
      this.arms[0].rotation.x = -s * 0.5;
      this.arms[1].rotation.x = s * 0.5;
      if (this.state === 'windup') {
        this.arms[0].rotation.x = -2.2;
        this.arms[1].rotation.x = -2.2;
      }
      this.group.position.y = this.pos.y + Math.abs(s) * 0.035;
    } else if (this.type === 'stray') {
      this.group.position.y = this.pos.y + 0.5 + Math.sin(this.animTime * 2) * 0.12;
      this.robe.rotation.y += dt * 0.3;
      if (this.state === 'windup') {
        this.castOrb.scale.setScalar(1 + Math.sin(this.animTime * 30) * 0.3 + 1.2);
      } else {
        this.castOrb.scale.setScalar(1);
      }
    } else if (this.type === 'bomber') {
      const pulse = 1 + Math.sin(this.animTime * (this.state === 'fuse' ? 28 : 7)) * (this.state === 'fuse' ? 0.16 : 0.05);
      this.body.scale.setScalar(pulse);
      this.fuse.scale.setScalar(this.state === 'fuse' ? 1.5 + Math.sin(this.animTime * 30) * 0.6 : 1);
      this.group.position.y = this.pos.y + Math.abs(Math.sin(this.animTime * 8)) * 0.08;
    } else if (this.type === 'drone') {
      this.group.position.y = this.pos.y + this.hoverBase + Math.sin(this.animTime * 2.2) * 0.2;
      this.ring.rotation.z += dt * 2;
      this.body.rotation.y += dt * 0.8;
    } else if (this.type === 'warden') {
      this.animateWarden(dt);
    }
  }

  torsoTilt() {
    if (this.torso) this.torso.rotation.x = damp(this.torso.rotation.x, 0.35, 8, this.game.dt);
  }

  moveToward(target, speed, dt, stopDist = 0) {
    const dx = target.x - this.pos.x;
    const dz = target.z - this.pos.z;
    const dist = Math.hypot(dx, dz);
    if (dist < stopDist) { this.vel.x *= 0.8; this.vel.z *= 0.8; return dist; }
    let vx = dx / (dist || 1) * speed;
    let vz = dz / (dist || 1) * speed;
    // separation
    for (const e of this.game.enemies.list) {
      if (e === this || !e.alive) continue;
      const ex = this.pos.x - e.pos.x, ez = this.pos.z - e.pos.z;
      const d2 = ex * ex + ez * ez;
      if (d2 < 4 && d2 > 0.01) {
        const d = Math.sqrt(d2);
        vx += ex / d * 2.2;
        vz += ez / d * 2.2;
      }
    }
    this.vel.x = damp(this.vel.x, vx, 8, dt);
    this.vel.z = damp(this.vel.z, vz, 8, dt);
    return dist;
  }

  updateHusk(dt) {
    const p = this.game.player;
    const dist = Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z);
    if (this.state === 'windup') {
      this.stateTimer -= dt;
      this.vel.multiplyScalar(Math.max(0, 1 - dt * 6));
      if (this.stateTimer <= 0) {
        // strike
        if (dist < 3.6 && p.alive && this.game.player.parryWindow <= 0) {
          p.damage(13, this.pos, 6);
        } else if (dist < 3.6 && this.game.player.parryWindow > 0) {
          this.staggerTime = 1.0;
          this.game.onParrySuccess(this.pos, false);
        }
        this.game.effects.spawnParticles(this.pos.x, this.pos.y + 1.4, this.pos.z + 1, 8, {
          color: 0xff6a3a, speed: 4, life: 0.2, gravity: 2,
        });
        this.state = 'idle';
        this.cooldown = rand(1.4, 0.8);
      }
      return;
    }
    if (dist > 2.6) {
      this.moveToward(p.pos, this.def.speed * (this.health < this.maxHealth * 0.5 ? 1.25 : 1), dt, 2.2);
    } else {
      this.vel.multiplyScalar(Math.max(0, 1 - dt * 8));
      if (this.cooldown <= 0) {
        this.state = 'windup';
        this.stateTimer = 0.38;
        this.cooldown = 1.4;
        audio.tone(85, 0.25, 'sawtooth', 0.06, 60);
      }
    }
    // lunge occasionally
    if (dist > 4 && dist < 11 && this.cooldown <= 0.5 && Math.random() < dt * 0.35) {
      this.vel.x += (p.pos.x - this.pos.x) / dist * 6;
      this.vel.z += (p.pos.z - this.pos.z) / dist * 6;
    }
  }

  updateStray(dt) {
    const p = this.game.player;
    const dx = p.pos.x - this.pos.x, dz = p.pos.z - this.pos.z;
    const dist = Math.hypot(dx, dz);
    const dirX = dx / (dist || 1), dirZ = dz / (dist || 1);
    if (this.state === 'windup') {
      this.stateTimer -= dt;
      this.vel.multiplyScalar(Math.max(0, 1 - dt * 5));
      if (this.stateTimer <= 0) {
        const eye = new THREE.Vector3(this.pos.x, this.pos.y + 1.5, this.pos.z);
        const target = new THREE.Vector3(p.pos.x, p.pos.y + 1.0, p.pos.z);
        const aim = target.sub(eye).normalize();
        this.game.projectiles.spawnEnemy('plasma', eye, aim, { speed: 16, damage: 9 });
        this.game.effects.muzzle(eye, aim, 0x9a7cff);
        audio.shoot('nail');
        this.game.effects.spawnParticles(eye.x, eye.y, eye.z, 5, { color: 0x9a7cff, speed: 4, life: 0.2 });
        this.state = 'idle';
        this.cooldown = rand(2.6, 1.7);
      }
      return;
    }
    // maintain range
    let vx = 0, vz = 0;
    if (dist < 9) { vx = -dirX * this.def.speed; vz = -dirZ * this.def.speed; }
    else if (dist > 17) { vx = dirX * this.def.speed; vz = dirZ * this.def.speed; }
    else {
      vx = -dirZ * this.def.speed * 0.5 * this.strafeDir;
      vz = dirX * this.def.speed * 0.5 * this.strafeDir;
    }
    this.vel.x = damp(this.vel.x, vx, 6, dt);
    this.vel.z = damp(this.vel.z, vz, 6, dt);
    if (this.cooldown <= 0 && dist < 26) {
      this.state = 'windup';
      this.stateTimer = 0.42;
    }
  }

  updateBomber(dt) {
    const p = this.game.player;
    const dist = Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z);
    if (this.state === 'fuse') {
      this.stateTimer -= dt;
      this.vel.multiplyScalar(Math.max(0, 1 - dt * 3));
      if (this.stateTimer <= 0) {
        this.health = 0;
        this.die({ source: 'explosion' });
      }
      return;
    }
    this.moveToward(p.pos, this.def.speed, dt, 2.5);
    if (dist < 3.2 || (this.health < this.maxHealth * 0.4 && dist < 6)) {
      this.state = 'fuse';
      this.stateTimer = 0.55;
      audio.tone(300, 0.4, 'square', 0.08, 900);
    }
  }

  updateDrone(dt) {
    const p = this.game.player;
    const dx = p.pos.x - this.pos.x, dz = p.pos.z - this.pos.z;
    const dist = Math.hypot(dx, dz);
    const dirX = dx / (dist || 1), dirZ = dz / (dist || 1);
    const orbit = new THREE.Vector3(-dirZ * this.strafeDir, 0, dirX * this.strafeDir);
    let vx = orbit.x * this.def.speed * 0.55;
    let vz = orbit.z * this.def.speed * 0.55;
    if (dist > 16) { vx += dirX * 4; vz += dirZ * 4; }
    if (dist < 8) { vx -= dirX * 4; vz -= dirZ * 4; }
    this.vel.x = damp(this.vel.x, vx, 4, dt);
    this.vel.z = damp(this.vel.z, vz, 4, dt);
    if (this.state === 'windup') {
      this.stateTimer -= dt;
      if (this.stateTimer <= 0) {
        const eye = new THREE.Vector3(this.pos.x, this.pos.y + this.hoverBase, this.pos.z);
        for (let i = 0; i < 3; i++) {
          const target = new THREE.Vector3(p.pos.x + rand(1, -1), p.pos.y + 1, p.pos.z + rand(1, -1));
          const aim = target.sub(eye).normalize();
          setTimeout(() => {
            if (!this.alive) return;
            this.game.projectiles.spawnEnemy('plasma', eye, aim, { speed: 18, damage: 7 });
          }, i * 90);
        }
        this.game.effects.muzzle(eye, new THREE.Vector3(0, -1, 0), 0xff3c5a);
        audio.shoot('nail');
        this.state = 'idle';
        this.cooldown = rand(3, 2);
      }
      return;
    }
    if (this.cooldown <= 0 && dist < 28) {
      this.state = 'windup';
      this.stateTimer = 0.45;
    }
  }

  // ------------------------------------------------------------ boss
  updateWarden(dt) {
    const p = this.game.player;
    const dist = Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z);
    if (this.state === 'intro') {
      this.stateTimer -= dt;
      this.group.position.y = this.pos.y + Math.sin((1 - this.stateTimer / 2.2) * Math.PI) * 0.5;
      this.vel.set(0, 0, 0);
      if (this.stateTimer <= 0) {
        this.state = 'idle';
        this.cooldown = 0.7;
        this.game.hud?.bossWarning();
        audio.bossRoar();
        this.game.player.trauma = 0.7;
      }
      return;
    }
    if (this.state === 'enrage') {
      this.stateTimer -= dt;
      this.vel.set(0, 0, 0);
      if (Math.random() < dt * 20) {
        this.game.effects.spawnParticles(this.pos.x + rand(2, -2), 1 + rand(3), this.pos.z + rand(2, -2), 2, {
          colors: [0xff3020, 0xffa040], speed: 5, life: 0.5, gravity: -4,
        });
      }
      if (this.stateTimer <= 0) { this.state = 'idle'; this.cooldown = 0.4; }
      return;
    }
    if (this.state === 'chargeWind') {
      this.stateTimer -= dt;
      this.vel.multiplyScalar(0.9);
      if (this.stateTimer <= 0) {
        this.state = 'charge';
        this.stateTimer = 0.72;
        const dx = p.pos.x - this.pos.x, dz = p.pos.z - this.pos.z;
        const d = Math.hypot(dx, dz) || 1;
        this.chargeDir = { x: dx / d, z: dz / d };
        audio.bossRoar();
      }
      return;
    }
    if (this.state === 'charge') {
      this.stateTimer -= dt;
      this.pos.x += this.chargeDir.x * 24 * dt;
      this.pos.z += this.chargeDir.z * 24 * dt;
      this.game.effects.spawnParticles(this.pos.x, 0.4, this.pos.z, 2, { color: 0x8a6a50, speed: 2, life: 0.4, gravity: 2 });
      const dNow = Math.hypot(p.pos.x - this.pos.x, p.pos.z - this.pos.z);
      if (dNow < 4.2 && !this.damageDealt) {
        this.damageDealt = true;
        p.damage(22, this.pos, 16);
        p.trauma = 1;
      }
      if (this.stateTimer <= 0) {
        this.state = 'recover';
        this.stateTimer = 0.7;
        this.vel.set(0, 0, 0);
      }
      return;
    }
    if (this.state === 'slamWind') {
      this.stateTimer -= dt;
      this.vel.set(0, 0, 0);
      if (this.stateTimer <= 0) {
        // slam
        const center = new THREE.Vector3(this.pos.x + Math.sin(this.group.rotation.y) * 2, 0, this.pos.z + Math.cos(this.group.rotation.y) * 2);
        this.game.effects.explosion(center, 7, 0xff5020);
        audio.explosion(1.6);
        p.trauma = 1;
        if (dist < 9) p.damage(26, center, 15);
        // ground fire ring
        for (let i = 0; i < 9; i++) {
          const a = (i / 9) * TAU;
          this.game.projectiles.spawnEnemy('fire', new THREE.Vector3(this.pos.x, 0.8, this.pos.z),
            new THREE.Vector3(Math.cos(a), 0.02, Math.sin(a)), { speed: 14, damage: 10 });
        }
        this.state = 'recover';
        this.stateTimer = 0.9;
      }
      return;
    }
    if (this.state === 'fanWind') {
      this.stateTimer -= dt;
      this.vel.set(0, 0, 0);
      if (this.stateTimer <= 0) {
        const eye = new THREE.Vector3(this.pos.x, this.pos.y + 3.2, this.pos.z);
        const target = new THREE.Vector3(p.pos.x, p.pos.y + 1, p.pos.z);
        const base = target.sub(eye).normalize();
        const count = this.phase === 2 ? 9 : 7;
        for (let i = 0; i < count; i++) {
          const a = (i - (count - 1) / 2) * 0.11;
          const dir = base.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), a);
          this.game.projectiles.spawnEnemy('bossOrb', eye, dir, { speed: this.phase === 2 ? 20 : 17, damage: 13 });
        }
        this.game.effects.muzzle(eye, base, 0xff3020);
        audio.shoot('rocket');
        this.state = 'recover';
        this.stateTimer = 0.85;
      }
      return;
    }
    if (this.state === 'summonWind') {
      this.stateTimer -= dt;
      this.vel.set(0, 0, 0);
      if (this.stateTimer <= 0) {
        const b = this.game.enemies.bounds;
        for (let i = 0; i < 2; i++) {
          const pos = new THREE.Vector3(
            b ? clamp(this.pos.x + rand(9, -9), b.minX + 1, b.maxX - 1) : this.pos.x + rand(6, -6), 0,
            b ? clamp(this.pos.z + rand(7, -7), b.minZ + 1, b.maxZ - 1) : this.pos.z + rand(6, -6)
          );
          this.game.spawnEnemy(i ? 'bomber' : 'husk', pos);
        }
        this.game.hud?.addMessage('THE WARDEN CALLS THE CONDEMNED', false, 2.2);
        audio.bossRoar();
        this.state = 'recover';
        this.stateTimer = 1;
      }
      return;
    }
    if (this.state === 'recover') {
      this.stateTimer -= dt;
      this.vel.multiplyScalar(0.9);
      if (this.stateTimer <= 0) { this.state = 'idle'; this.cooldown = this.phase === 2 ? 0.6 : 1.1; }
      return;
    }

    // idle: stalk player
    this.damageDealt = false;
    if (dist > 7) this.moveToward(p.pos, this.def.speed * (this.phase === 2 ? 1.35 : 1), dt, 6);
    else this.vel.multiplyScalar(0.85);
    if (this.cooldown <= 0) {
      const r = Math.random();
      if (dist < 9) {
        if (r < 0.55) { this.state = 'slamWind'; this.stateTimer = 0.8; }
        else { this.state = 'chargeWind'; this.stateTimer = 0.5; }
      } else if (r < 0.45) {
        this.state = 'fanWind'; this.stateTimer = 0.6;
      } else if (r < 0.7) {
        this.state = 'chargeWind'; this.stateTimer = 0.5;
      } else if (r < 0.88 && this.game.enemies.list.filter((e) => e.alive).length < 6) {
        this.state = 'summonWind'; this.stateTimer = 0.85;
      } else {
        this.state = 'slamWind'; this.stateTimer = 0.7;
      }
    }
  }

  animateWarden(dt) {
    const swing = this.state === 'slamWind' ? -1.6 : 0;
    const target = this.state === 'slamWind' ? -2.2 : (this.state === 'charge' ? 0.6 : 0);
    if (this.swordArm) this.swordArm.rotation.x = damp(this.swordArm.rotation.x, target, 8, dt);
    if (this.swordArm) this.swordArm.rotation.z = damp(this.swordArm.rotation.z, this.state === 'slamWind' ? 0.5 : 0.1, 6, dt);
    if (this.armL) this.armL.rotation.x = damp(this.armL.rotation.x, this.state === 'fanWind' ? -1.2 : 0, 6, dt);
    if (this.cape) this.cape.rotation.x = Math.sin(this.animTime * 2) * 0.08;
    this.group.position.y = this.pos.y + Math.abs(Math.sin(this.animTime * 2.2)) * 0.05;
    const bob = Math.sin(this.animTime * 2.2) * 0.06;
    this.swordArm.position.y = 3.0 + bob;
  }

  cleanupNow() {
    this.group.traverse((o) => {
      if (o.isMesh) { o.geometry?.dispose(); if (o.material?.dispose) o.material.dispose(); }
    });
    this.group.parent?.remove(this.group);
    this.cleanup = true;
  }
}

export class Enemies {
  constructor(game) {
    this.game = game;
    this.list = [];
    this.bounds = null;
    this._tmp = new THREE.Vector3();
  }

  spawn(type, position) {
    const e = new Enemy(this.game, type, position);
    this.list.push(e);
    return e;
  }

  setBounds(b) { this.bounds = b; }

  get aliveCount() {
    let c = 0;
    for (const e of this.list) if (e.alive) c++;
    return c;
  }

  get boss() {
    return this.list.find((e) => e.isBoss && e.alive) || null;
  }

  update(dt) {
    for (const e of this.list) e.update(dt);
    for (let i = this.list.length - 1; i >= 0; i--) {
      const e = this.list[i];
      if (e.cleanup) {
        e.cleanupNow();
        this.list.splice(i, 1);
      }
    }
  }

  clear() {
    for (const e of this.list) {
      e.hitMeshes.forEach((m) => { m.userData.enemy = null; });
      e.group.parent?.remove(e.group);
      e.group.traverse((o) => {
        if (o.isMesh) { o.geometry?.dispose(); if (o.material?.dispose) o.material.dispose(); }
      });
    }
    this.list.length = 0;
    this.game.enemyHitMeshes.length = 0;
    this.bounds = null;
  }
}
