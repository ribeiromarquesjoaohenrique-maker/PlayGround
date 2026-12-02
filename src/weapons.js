import * as THREE from '../vendor/three.module.js';
import { clamp, damp, lerp, rand } from './utils.js';
import { audio } from './audio.js';

const WEAPONS = {
  revolver: {
    id: 'revolver', displayName: 'REVOLVER', altName: 'PIERCER', slot: 1,
    mag: Infinity, reserve: Infinity, cooldown: 0.28, reloadTime: 0, damage: 28,
    kind: 'revolver', sound: 'revolver', spread: 0.002, pellets: 1,
  },
  shotgun: {
    id: 'shotgun', displayName: 'SHOTGUN', altName: 'CORE EJECT', slot: 2,
    mag: 8, reserve: 40, cooldown: 0.82, reloadTime: 1.35, damage: 10,
    kind: 'shotgun', sound: 'shotgun', spread: 0.075, pellets: 9,
  },
  nailgun: {
    id: 'nailgun', displayName: 'NAILGUN', altName: 'OVERHEAT', slot: 3,
    mag: 55, reserve: 140, cooldown: 0.075, reloadTime: 1.7, damage: 8,
    kind: 'nail', sound: 'nail', spread: 0.012, pellets: 1,
  },
  rocket: {
    id: 'rocket', displayName: 'ROCKET LAUNCHER', altName: 'SALVO', slot: 4,
    mag: 4, reserve: 12, cooldown: 1.05, reloadTime: 2.1, damage: 60,
    kind: 'rocket', sound: 'rocket', spread: 0.004, pellets: 1,
  },
};

const _v = new THREE.Vector3();

export class WeaponSystem {
  constructor(game) {
    this.game = game;
    this.camera = game.camera;
    this.unlocked = ['revolver', 'shotgun', 'nailgun'];
    this.states = {};
    for (const id of Object.keys(WEAPONS)) {
      const w = WEAPONS[id];
      this.states[id] = {
        mag: w.mag === Infinity ? Infinity : w.mag,
        reserve: w.reserve === Infinity ? Infinity : w.reserve,
      };
    }
    this.order = ['revolver', 'shotgun', 'nailgun'];
    this.index = 0;
    this.cooldown = 0;
    this.altCooldown = 0;
    this.reloading = 0;
    this.reloadWeapon = null;
    this.time = 0;
    this.recoil = 0;
    this.recoilRot = 0;
    this.switchAnim = 0;
    this.punchTimer = 0;
    this.muzzleTimer = 0;
    this.viewmodels = {};
    this.muzzleFlash = null;
    this.buildViewmodels();
    this.equip(0, true);
  }

  get currentId() { return this.order[this.index] || 'revolver'; }
  get current() { return WEAPONS[this.currentId]; }
  getAmmo(w) { return this.states[w.id].mag; }

  getAmmoState(w) {
    return this.states[w.id];
  }

  buildViewmodels() {
    this.viewRoot = new THREE.Group();
    this.viewRoot.position.set(0.3, -0.3, -0.52);
    this.camera.add(this.viewRoot);

    for (const id of Object.keys(WEAPONS)) {
      const group = new THREE.Group();
      group.visible = false;
      this.viewRoot.add(group);
      if (id === 'revolver') this.buildRevolver(group);
      if (id === 'shotgun') this.buildShotgun(group);
      if (id === 'nailgun') this.buildNailgun(group);
      if (id === 'rocket') this.buildRocket(group);
      this.viewmodels[id] = group;
      group.userData.muzzle = group.userData.muzzle || new THREE.Object3D();
    }

    // muzzle flash sprite
    const tex = this.game.world?.getGlowTexture();
    this.muzzleFlash = new THREE.Sprite(new THREE.SpriteMaterial({
      map: tex, color: 0xffc070, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    this.muzzleFlash.scale.setScalar(0.5);
    this.muzzleFlash.visible = false;
    this.camera.add(this.muzzleFlash);

    this.muzzleLight = new THREE.PointLight(0xffa050, 0, 8, 2);
    this.camera.add(this.muzzleLight);
    this.muzzleLight.position.set(0.2, -0.2, -0.6);

    // dedicated soft light so the viewmodel always reads against dark rooms
    const vmLight = new THREE.PointLight(0xffc0a0, 2.4, 2.4, 2);
    vmLight.position.set(0.15, 0.08, -0.15);
    this.camera.add(vmLight);
  }

  // ------------------------------------------------------------ model helpers
  add(parent, geo, color, x, y, z, emissive = 0x000000, metal = 0.4) {
    const mat = new THREE.MeshStandardMaterial({ color, emissive: emissive || 0x1a1014, emissiveIntensity: 0.35, roughness: 0.5, metalness: metal });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    parent.add(mesh);
    return mesh;
  }

  hand(parent, x, y, z) {
    this.add(parent, new THREE.BoxGeometry(0.11, 0.13, 0.2), 0x8a3a2e, x, y, z, 0x1a0402, 0.05);
    this.add(parent, new THREE.BoxGeometry(0.12, 0.06, 0.14), 0x3a2a24, x, y - 0.075, z - 0.02, 0x000000, 0.1);
  }

  buildRevolver(g) {
    const metal = 0x6a646c, dark = 0x2a2428, gold = 0xb08a3e;
    this.add(g, new THREE.BoxGeometry(0.13, 0.18, 0.5), metal, 0, 0.02, -0.12);
    this.add(g, new THREE.CylinderGeometry(0.052, 0.052, 0.62, 8), dark, 0, 0.075, -0.46).rotation.x = Math.PI / 2;
    this.add(g, new THREE.CylinderGeometry(0.085, 0.085, 0.17, 8), metal, 0, 0.02, -0.02).rotation.z = Math.PI / 2;
    this.add(g, new THREE.TorusGeometry(0.088, 0.012, 4, 12), gold, 0, 0.02, -0.02).rotation.y = Math.PI / 2;
    this.add(g, new THREE.BoxGeometry(0.1, 0.26, 0.14), dark, 0, -0.17, 0.1).rotation.x = -0.28;
    this.add(g, new THREE.BoxGeometry(0.06, 0.06, 0.2), gold, 0, 0.14, -0.36);
    this.hand(g, 0.01, -0.2, 0.12);
    g.userData.muzzle = new THREE.Vector3(0, 0.075, -0.8);
    g.scale.setScalar(1.05);
  }

  buildShotgun(g) {
    const metal = 0x5a565c, dark = 0x2a2428, wood = 0x6a3f2a;
    for (const s of [-1, 1]) {
      this.add(g, new THREE.CylinderGeometry(0.043, 0.043, 0.9, 8), metal, s * 0.05, 0.07, -0.38).rotation.x = Math.PI / 2;
    }
    this.add(g, new THREE.BoxGeometry(0.22, 0.16, 0.32), dark, 0, 0.02, 0.02);
    this.add(g, new THREE.BoxGeometry(0.26, 0.1, 0.18), wood, 0, -0.04, 0.25);
    this.add(g, new THREE.BoxGeometry(0.18, 0.09, 0.3), wood, 0, 0.01, 0.42).rotation.x = 0.12;
    this.add(g, new THREE.BoxGeometry(0.18, 0.1, 0.26), dark, 0, -0.09, -0.28);
    this.add(g, new THREE.BoxGeometry(0.2, 0.04, 0.26), metal, 0, 0.16, -0.28);
    this.hand(g, 0.06, -0.15, 0.14);
    this.hand(g, -0.08, -0.1, -0.22);
    g.userData.muzzle = new THREE.Vector3(0, 0.07, -0.86);
    g.scale.setScalar(0.95);
  }

  buildNailgun(g) {
    const metal = 0x55585f, dark = 0x23282c, accent = 0x4a8a8a, gold = 0xa87c32;
    this.add(g, new THREE.BoxGeometry(0.2, 0.22, 0.5), metal, 0, 0.03, -0.1);
    this.add(g, new THREE.CylinderGeometry(0.045, 0.055, 0.5, 6), dark, 0, 0.08, -0.46).rotation.x = Math.PI / 2;
    for (let i = 0; i < 3; i++) {
      this.add(g, new THREE.BoxGeometry(0.02, 0.12, 0.16), accent, -0.06 + i * 0.06, 0.11, -0.66);
    }
    this.add(g, new THREE.CylinderGeometry(0.12, 0.12, 0.16, 8), dark, 0, 0.16, 0.12).rotation.z = Math.PI / 2;
    this.add(g, new THREE.BoxGeometry(0.14, 0.1, 0.18), gold, 0, 0.25, 0.1);
    this.add(g, new THREE.BoxGeometry(0.1, 0.22, 0.12), dark, 0, -0.16, 0.08).rotation.x = -0.2;
    this.hand(g, 0.03, -0.18, 0.1);
    g.userData.muzzle = new THREE.Vector3(0, 0.08, -0.74);
    g.scale.setScalar(1.0);
  }

  buildRocket(g) {
    const metal = 0x4f5a4a, dark = 0x22281f, gold = 0xb08a3e;
    this.add(g, new THREE.CylinderGeometry(0.1, 0.11, 1.05, 8), metal, 0, 0.02, -0.28).rotation.x = Math.PI / 2;
    this.add(g, new THREE.CylinderGeometry(0.13, 0.1, 0.18, 8), dark, 0, 0.02, 0.28).rotation.x = Math.PI / 2;
    this.add(g, new THREE.ConeGeometry(0.11, 0.22, 8), gold, 0, 0.02, -0.9).rotation.x = -Math.PI / 2;
    this.add(g, new THREE.BoxGeometry(0.16, 0.1, 0.3), dark, 0, 0.02, -0.1);
    this.add(g, new THREE.BoxGeometry(0.08, 0.25, 0.12), dark, 0, -0.16, 0.12).rotation.x = -0.2;
    this.add(g, new THREE.BoxGeometry(0.06, 0.06, 0.2), gold, 0, 0.14, -0.2);
    this.add(g, new THREE.BoxGeometry(0.03, 0.08, 0.16), dark, 0.11, 0.1, 0.12);
    this.hand(g, 0.02, -0.18, 0.14);
    g.userData.muzzle = new THREE.Vector3(0, 0.02, -1.02);
    g.scale.setScalar(1.0);
  }

  equip(index, silent = false) {
    const ids = this.order;
    this.index = (index + ids.length) % ids.length;
    const id = this.currentId;
    for (const k of Object.keys(this.viewmodels)) this.viewmodels[k].visible = k === id;
    this.reloading = 0;
    this.reloadWeapon = null;
    this.switchAnim = 0.28;
    this.cooldown = Math.max(this.cooldown, 0.16);
    if (!silent) {
      audio.click();
      this.game.hud?.addMessage(WEAPONS[id].displayName + ' // ' + WEAPONS[id].altName, false, 1.4);
    }
  }

  unlockRocket() {
    if (this.unlocked.includes('rocket')) return false;
    this.unlocked.push('rocket');
    this.order.push('rocket');
    this.game.hud?.addMessage('ROCKET LAUNCHER ACQUIRED — ROCKET JUMP ENABLED', true, 3.4);
    audio.pickup();
    this.equip(this.order.length - 1);
    return true;
  }

  cycle(dir = 1) {
    if (this.order.length <= 1) return;
    this.equip(this.index + dir);
  }

  startReload() {
    const w = this.current;
    const st = this.states[w.id];
    if (w.mag === Infinity || this.reloading > 0) return;
    if (st.mag >= w.mag || st.reserve <= 0) return;
    this.reloading = w.reloadTime;
    this.reloadWeapon = w.id;
    audio.reload();
  }

  finishReload() {
    const w = WEAPONS[this.reloadWeapon];
    if (!w) return;
    const st = this.states[this.reloadWeapon];
    const need = w.mag - st.mag;
    const take = Math.min(need, st.reserve);
    st.mag += take;
    st.reserve -= take;
    this.reloading = 0;
    this.reloadWeapon = null;
    audio.reload();
  }

  punch() {
    this.punchTimer = 0.2;
  }

  getFireOrigin() {
    return this.game.player.eyePosition;
  }

  getMuzzleWorld() {
    const group = this.viewmodels[this.currentId];
    if (!group) return this.camera.position.clone();
    const local = group.userData.muzzle;
    const v = new THREE.Vector3(local.x * group.scale.x, local.y * group.scale.y, local.z * group.scale.z);
    group.localToWorld(v);
    return v;
  }

  aimDirection(spread = 0) {
    const dir = this.game.player.getAimDir(new THREE.Vector3());
    if (spread > 0) {
      const right = new THREE.Vector3(Math.cos(this.game.player.yaw), 0, -Math.sin(this.game.player.yaw));
      const up = new THREE.Vector3().crossVectors(right, dir).normalize();
      dir.addScaledVector(right, rand(spread, -spread))
        .addScaledVector(up, rand(spread, -spread))
        .normalize();
    }
    return dir;
  }

  update(dt) {
    this.time += dt;
    this.cooldown = Math.max(0, this.cooldown - dt);
    this.altCooldown = Math.max(0, this.altCooldown - dt);
    this.punchTimer = Math.max(0, this.punchTimer - dt);
    this.muzzleTimer = Math.max(0, this.muzzleTimer - dt);
    this.switchAnim = Math.max(0, this.switchAnim - dt);
    this.recoil = damp(this.recoil, 0, 16, dt);
    this.recoilRot = damp(this.recoilRot, 0, 16, dt);

    if (this.reloading > 0) {
      this.reloading -= dt;
      if (this.reloading <= 0) this.finishReload();
    }

    const input = this.game.input;
    // switching
    if (input.wasPressed('weaponNext') || input.wasPressed('weapon')) this.cycle(1);
    if (input.wasPressed('weaponPrev')) this.cycle(-1);
    for (let i = 0; i < this.order.length; i++) {
      if (input.wasPressed('slot' + (i + 1))) this.equip(i);
    }
    if (input.wasPressed('reload')) this.startReload();

    // fire
    if (this.game.running) {
      if (input.isHeld('fire')) this.tryFire(false);
      if (input.wasPressed('alt') || input.isHeld('alt')) {
        if (!this._altHeldPrev) this.tryFire(true);
      }
      this._altHeldPrev = input.isHeld('alt');
      if (this.reloading <= 0 && this.states[this.currentId].mag <= 0 && this.current.mag !== Infinity) {
        const st = this.states[this.currentId];
        if (st.reserve > 0) this.startReload();
      }
    }

    this.animateViewmodel(dt);
  }

  animateViewmodel(dt) {
    const group = this.viewmodels[this.currentId];
    if (!group) return;
    const player = this.game.player;
    const speed = Math.hypot(player.vel.x, player.vel.z);
    const bob = Math.sin(this.time * (7 + speed * 0.4)) * 0.008 * Math.min(1, speed / 8);
    const bobY = Math.abs(Math.cos(this.time * (7 + speed * 0.4))) * 0.01 * Math.min(1, speed / 8);
    const slideDip = player.sliding ? -0.04 : 0;
    const reloadDip = this.reloading > 0 ? -0.09 : 0;
    const switchDip = this.switchAnim > 0 ? -this.switchAnim * 0.4 : 0;
    const punch = this.punchTimer > 0 ? Math.sin((1 - this.punchTimer / 0.2) * Math.PI) : 0;

    const baseX = 0.3, baseY = -0.3, baseZ = -0.52;
    group.position.set(
      baseX + bob + punch * 0.18,
      baseY + bobY + slideDip + reloadDip + switchDip - punch * 0.12,
      baseZ + this.recoil * 0.1 - punch * 0.16
    );
    group.rotation.set(
      this.recoilRot + punch * 0.2,
      -0.03 - punch * 0.25,
      (this.reloading > 0 ? 0.5 : 0) + punch * 0.45 + Math.sin(this.time * 1.7) * 0.008
    );
    this.muzzleFlash.visible = this.muzzleTimer > 0;
    if (this.muzzleTimer > 0) {
      const local = group.userData.muzzle;
      if (local) {
        _v.set(local.x * group.scale.x, local.y * group.scale.y, local.z * group.scale.z);
        group.localToWorld(_v);
        this.camera.worldToLocal(_v);
        this.muzzleFlash.position.copy(_v);
        this.muzzleFlash.scale.setScalar(0.34 + Math.random() * 0.22);
        this.muzzleFlash.material.color.set(this.currentId === 'nailgun' ? 0xffe090 : 0xffb060);
        this.muzzleLight.position.copy(_v);
        this.muzzleLight.intensity = 8;
      }
    } else {
      this.muzzleLight.intensity = 0;
    }
  }

  fireEffect(kind) {
    this.recoil = kind === 'shotgun' ? 1.4 : kind === 'rocket' ? 1.8 : kind === 'nail' ? 0.4 : 0.9;
    this.recoilRot = kind === 'rocket' ? -0.2 : -0.1;
    this.muzzleTimer = 0.055;
    this.game.player.trauma = Math.min(1, this.game.player.trauma + (kind === 'shotgun' ? 0.16 : kind === 'rocket' ? 0.2 : 0.06));
    audio.shoot(WEAPONS[this.currentId].sound);
  }

  tryFire(alt) {
    if (this.game.state !== 'playing') return;
    if (this.reloading > 0) return;
    const w = this.current;
    const st = this.states[w.id];
    if (alt && this.altCooldown > 0) return;
    if (!alt && this.cooldown > 0) return;
    if (st.mag <= 0) {
      if (st.reserve > 0) this.startReload();
      else if (w.id !== 'revolver') this.game.hud?.addMessage('OUT OF AMMO', false, 1);
      return;
    }

    if (alt) {
      this.altCooldown = 0.95;
      if (w.id === 'revolver') { this.firePiercer(); st.mag = Infinity; }
      else if (w.id === 'shotgun') { this.fireCore(st); }
      else if (w.id === 'nailgun') { this.fireOverheat(st); }
      else if (w.id === 'rocket') { this.fireSalvo(st); }
      this.cooldown = Math.max(this.cooldown, 0.2);
      return;
    }

    this.cooldown = w.cooldown;
    if (st.mag !== Infinity) {
      st.mag--;
      if (st.mag === 0) setTimeout(() => { if (this.states[w.id].mag === 0 && this.states[w.id].reserve > 0) this.startReload(); }, 160);
    }

    if (w.kind === 'revolver') this.fireHitscan(1, 0, w.damage, false);
    else if (w.kind === 'shotgun') this.fireHitscan(w.pellets, w.spread, w.damage, false);
    else if (w.kind === 'nail') this.fireNail();
    else if (w.kind === 'rocket') this.fireRocket();
  }

  // ------------------------------------------------------------ firing modes
  fireHitscan(pellets, spread, damage, pierce) {
    this.fireEffect(this.current.kind === 'shotgun' ? 'shotgun' : 'revolver');
    const origin = this.getFireOrigin();
    const world = this.game.world;
    const game = this.game;
    let anyHit = false, anyHead = false;
    let lastPoint = null;

    for (let i = 0; i < pellets; i++) {
      let pelletHit = false;
      const dir = this.aimDirection(spread);
      const ray = new THREE.Raycaster(origin, dir, 0.05, 120);
      const eHits = ray.intersectObjects(game.enemyHitMeshes, false);
      const wHits = ray.intersectObjects(world.shootables, false);
      const eHit = eHits.length ? eHits[0] : null;
      const wHit = wHits.length ? wHits[0] : null;
      let hitPoint = null;
      if (eHit && (!wHit || eHit.distance < wHit.distance)) {
        hitPoint = eHit.point;
        const enemy = eHit.object.userData.enemy;
        if (enemy) {
          const headshot = eHit.object.userData.part === 'head';
          const close = enemy.pos.distanceTo(game.player.pos) < 8;
          enemy.damage(damage, hitPoint, {
            headshot,
            airshot: !game.player.grounded && game.player.airTime > 0.4,
            slide: game.player.sliding,
            close,
            source: 'shot',
            dir,
          });
          anyHit = true;
          pelletHit = true;
          anyHead = anyHead || headshot;
          game.effects.blood(hitPoint, dir, headshot ? 12 : 5, headshot);
          if (headshot) game.hud?.hitmarker(false);
          if (close) game.player.addBlood(1.2);
        }
      } else if (wHit) {
        hitPoint = wHit.point;
        game.effects.impact(hitPoint, wHit.face?.normal || dir.clone().negate());
        if (Math.random() < 0.3 && wHit.face && wHit.face.normal.y > 0.6) game.effects.decal(hitPoint, wHit.face.normal);
      } else {
        hitPoint = origin.clone().addScaledVector(dir, 80);
      }
      lastPoint = hitPoint;
      game.effects.tracer(this.getMuzzleWorld(), hitPoint, this.currentId === 'nailgun' ? 0xffe090 : 0xffcf90);
      game.stats.shots++;
      if (pelletHit) game.stats.hits++;
    }

    if (anyHit) {
      game.hud?.hitmarker(false);
      game.style.add(anyHead ? 'HEADSHOT' : 'SHOT', anyHead ? 14 : 5);
      if (!game.player.grounded && game.player.airTime > 0.4) game.style.add('AIRSHOT', 10);
      if (game.player.sliding) game.style.add('SLIDE SHOT', 10);
    }
    this.game.effects.muzzle(this.getMuzzleWorld(), this.aimDirection(0), 0xffb060);
  }

  firePiercer() {
    this.fireEffect('revolver');
    const origin = this.getFireOrigin();
    const dir = this.aimDirection(0);
    const ray = new THREE.Raycaster(origin, dir, 0.05, 150);
    const eHits = ray.intersectObjects(this.game.enemyHitMeshes, false);
    const wHits = ray.intersectObjects(this.game.world.shootables, false);
    const wallDist = wHits.length ? wHits[0].distance : 150;
    let end = origin.clone().addScaledVector(dir, Math.min(150, wallDist));
    let hitCount = 0;
    const seen = new Set();
    for (const h of eHits) {
      if (h.distance > wallDist) break;
      const enemy = h.object.userData.enemy;
      if (!enemy || seen.has(enemy)) continue;
      seen.add(enemy);
      enemy.damage(78, h.point, { headshot: h.object.userData.part === 'head', source: 'shot', dir });
      this.game.effects.blood(h.point, dir, 14, true);
      hitCount++;
    }
    this.game.effects.tracer(this.getMuzzleWorld(), end, 0xffd060);
    this.game.effects.sparks(end, dir.clone().negate(), 8, 0xffd060);
    this.game.stats.shots++;
    if (hitCount) {
      this.game.stats.hits++;
      this.game.hud?.hitmarker(false);
      this.game.style.add('PIERCER', 20 + hitCount * 8, { hot: true });
    }
    this.game.hud?.addMessage('PIERCER SHOT', true, 1.1);
  }

  fireNail() {
    this.fireEffect('nail');
    const origin = this.getMuzzleWorld();
    const dir = this.aimDirection(0.012);
    this.game.projectiles.spawnPlayer('nail', origin, dir, { damage: 9 });
    this.game.stats.shots++;
    this.game.effects.tracer(origin, origin.clone().addScaledVector(dir, 3), 0xffd070);
  }

  fireRocket() {
    this.fireEffect('rocket');
    const origin = this.getMuzzleWorld();
    const dir = this.aimDirection(0.004);
    this.game.projectiles.spawnPlayer('rocket', origin, dir, { damage: 60 });
    this.game.stats.shots++;
  }

  fireOverheat(st) {
    this.fireEffect('nail');
    this.game.hud?.addMessage('OVERHEAT', true, 1);
    const origin = this.getMuzzleWorld();
    for (let i = 0; i < 12; i++) {
      setTimeout(() => {
        if (!this.game.running) return;
        const dir = this.aimDirection(0.045);
        this.game.projectiles.spawnPlayer('nail', this.getMuzzleWorld(), dir, { damage: 11 });
        this.game.stats.shots++;
      }, i * 45);
    }
    st.mag = Math.max(0, st.mag - 12);
    this.game.style.add('OVERHEAT', 18);
    audio.reload();
  }

  fireCore(st) {
    if (st.mag < 2) { this.startReload(); return; }
    st.mag -= 2;
    this.fireEffect('shotgun');
    const origin = this.getMuzzleWorld();
    const dir = this.aimDirection(0.01);
    this.game.projectiles.spawnPlayer('core', origin, dir, { damage: 15, gravity: 1 });
    this.game.hud?.addMessage('CORE EJECT', true, 1);
    this.game.style.add('CORE EJECT', 12);
  }

  fireSalvo(st) {
    if (st.mag < 2) { this.startReload(); return; }
    st.mag -= 2;
    this.fireEffect('rocket');
    const origin = this.getMuzzleWorld();
    const dir = this.aimDirection(0.02);
    this.game.projectiles.spawnPlayer('rocket', origin, dir, { damage: 55 });
    setTimeout(() => {
      if (!this.game.running) return;
      const d2 = this.aimDirection(0.05);
      this.game.projectiles.spawnPlayer('rocket', this.getMuzzleWorld(), d2, { damage: 55 });
    }, 90);
    this.game.hud?.addMessage('SALVO', true, 1);
  }

  addAmmo(amount = 1) {
    for (const id of this.order) {
      const w = WEAPONS[id];
      if (w.mag === Infinity) continue;
      const st = this.states[id];
      st.reserve = Math.min(w.reserve, st.reserve + Math.ceil(w.mag * amount));
    }
    audio.pickup();
  }

  refill() {
    for (const id of this.order) {
      const w = WEAPONS[id];
      if (w.mag === Infinity) continue;
      this.states[id].mag = w.mag;
      this.states[id].reserve = w.reserve;
    }
    this.reloading = 0;
    this.reloadWeapon = null;
    this.cooldown = 0;
    this.altCooldown = 0;
  }

  reset() {
    for (const id of Object.keys(WEAPONS)) {
      const w = WEAPONS[id];
      this.states[id].mag = w.mag === Infinity ? Infinity : w.mag;
      this.states[id].reserve = w.reserve === Infinity ? Infinity : w.reserve;
    }
    this.order = ['revolver', 'shotgun', 'nailgun'];
    this.unlocked = ['revolver', 'shotgun', 'nailgun'];
    this.index = 0;
    this.reloading = 0;
    this.recoil = 0;
    this.equip(0, true);
  }
}
