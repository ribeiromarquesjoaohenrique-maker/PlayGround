import * as THREE from '../vendor/three.module.js';
import { clamp, fmtTime, pick, rand } from './utils.js';
import { settings, progress, recordRun, saveProgress } from './save.js';
import { audio } from './audio.js';
import { World } from './world.js';
import { Effects } from './effects.js';
import { Player } from './player.js';
import { Projectiles } from './projectiles.js';
import { Enemies } from './enemies.js';
import { WeaponSystem } from './weapons.js';
import { StyleSystem } from './style.js';
import { HUD } from './hud.js';
import { Input } from './input.js';

const DEATH_TAUNTS = [
  'MOVE FASTER.',
  'BLOOD IS WAITING.',
  'THE FLOOR IS NOT YOUR FRIEND.',
  'STOP HIDING. START MOVING.',
  'DASH HAS INVULNERABILITY. USE IT.',
  'DISTANCE IS DEATH.',
  'THEY WERE SLOWER THAN YOU.',
];

export class Game {
  constructor(canvas) {
    this.canvas = canvas;
    this.settings = settings;
    this.audio = audio;
    this.state = 'menu';
    this.running = false;
    this.dt = 0;
    this.time = 0;
    this.elapsed = 0;
    this.stage = 'explore';
    this.checkpoint = new THREE.Vector3(0, 0, 18);
    this.kills = 0;
    this.secretsFound = 0;
    this.secretIds = [];
    this.deaths = 0;
    this.boss = null;
    this.stats = { shots: 0, hits: 0 };
    this.arena = { waveIndex: -1, nextTimer: -1, between: false };
    this.hitStop = 0;
    this.parryFx = 0;
    this.exitTimer = 0;
    this.killChain = 0;
    this.lastKillTime = -10;
    this.tutorialIndex = 0;
    this.tutorialShown = new Set();
    this.frameAccum = 0;
    this.fpsLimit = settings.fpsLimit || 0;
    this._pausedFrom = null;
    this._lastFrame = performance.now();

    this.setupRenderer();
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(80, window.innerWidth / window.innerHeight, 0.035, 420);
    this.camera.rotation.order = 'YXZ';
    this.scene.add(this.camera);

    this.enemyHitMeshes = [];
    this.world = new World(this.scene, settings);
    this.effects = new Effects(this.scene, settings);
    this.enemies = new Enemies(this);
    this.projectiles = new Projectiles(this);
    this.player = new Player(this);
    this.weapons = new WeaponSystem(this);
    this.style = new StyleSystem(this);
    this.hud = new HUD();
    this.input = new Input();
    this.hud.setTouchVisible(this.input.isTouch);

    this.player.pos.copy(this.world.checkpoints.start);
    this.player.yaw = 0;

    this.bindResize();
    const touch = this.input.isTouch;
    this.announceTutorials = [
      { t: 2, key: 'move', text: touch ? 'MOVE — DRAG THE LEFT STICK' : 'MOVE — WASD' },
      { t: 5, key: 'fire', text: touch ? 'FIRE — FIRE BUTTON — ALT FIRES THE VARIANT' : 'FIRE — LEFT CLICK — RIGHT CLICK FOR ALT FIRE' },
      { t: 10, key: 'dash', text: touch ? 'DASH — DASH BUTTON — BRIEF INVULNERABILITY' : 'DASH — SHIFT — BRIEF INVULNERABILITY' },
      { t: 17, key: 'slide', text: touch ? 'SLIDE — SLIDE BUTTON — KEEP YOUR MOMENTUM' : 'SLIDE — C — KEEP YOUR MOMENTUM' },
      { t: 25, key: 'parry', text: touch ? 'PARRY — PARRY BUTTON — REFLECT PROJECTILES' : 'PARRY — F — REFLECT PROJECTILES' },
      { t: 34, key: 'blood', text: 'CLOSE-RANGE HITS FEED BLOOD INTO VITALITY' },
      { t: 44, key: 'slam', text: 'AIRBORNE SLIDE = SLAM' },
    ];

    document.addEventListener('visibilitychange', () => {
      if (document.hidden && this.state === 'playing') this.pause();
    });

    this.loop = this.loop.bind(this);
    requestAnimationFrame(this.loop);
  }

  setupRenderer() {
    const quality = settings.quality || 'medium';
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: false,
      powerPreference: 'high-performance',
      alpha: false,
      stencil: false,
    });
    const ratio = quality === 'low' ? 0.72 : quality === 'medium' ? 1 : Math.min(window.devicePixelRatio || 1, 1.5);
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(window.innerWidth, window.innerHeight, false);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.24;
    this.renderer.shadowMap.enabled = quality === 'high';
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.imageRendering = quality === 'high' ? 'auto' : 'pixelated';
    this.quality = quality;
  }

  applyQuality() {
    const q = settings.quality;
    this.quality = q;
    const ratio = q === 'low' ? 0.72 : q === 'medium' ? 1 : Math.min(window.devicePixelRatio || 1, 1.5);
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(window.innerWidth, window.innerHeight, false);
    this.renderer.shadowMap.enabled = q === 'high';
    this.renderer.domElement.style.imageRendering = q === 'high' ? 'auto' : 'pixelated';
    this.world.setQuality(settings);
    this.effects.setQuality(settings);
    this.fpsLimit = settings.fpsLimit || 0;
  }

  bindResize() {
    const resize = () => {
      this.camera.aspect = window.innerWidth / window.innerHeight;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(window.innerWidth, window.innerHeight, false);
    };
    window.addEventListener('resize', resize);
    window.addEventListener('orientationchange', () => setTimeout(resize, 150));
  }

  // ------------------------------------------------------------------ loop
  loop(now) {
    requestAnimationFrame(this.loop);
    const raw = Math.min(0.05, (now - this._lastFrame) / 1000);
    this._lastFrame = now;
    this.frameAccum += raw;
    if (this.fpsLimit > 0) {
      const min = 1 / this.fpsLimit - 0.0015;
      if (this.frameAccum < min) return;
    }
    const dt = Math.min(0.05, this.frameAccum || raw);
    this.frameAccum = 0;
    this.dt = dt;
    this.time += dt;

    this.input.update(dt);

    if (this.state === 'playing') {
      this.updatePlaying(dt);
    } else if (this.state === 'menu') {
      // slow idle camera for the menu backdrop
      this.camera.position.set(0, 3.2, 24);
      this.camera.rotation.set(-0.02, 0, 0);
      this.world.update(dt * 0.25, this.time);
      this.effects.update(dt * 0.3);
    } else if (this.state === 'paused' || this.state === 'results' || this.state === 'dead' || this.state === 'intro') {
      this.world.update(dt * 0.2, this.time);
      this.effects.update(dt * 0.4);
      if (this.state === 'paused' || this.state === 'dead' || this.state === 'results') {
        this.hud.update(this);
      }
    }

    this.renderer.render(this.scene, this.camera);
    this.input.endFrame();
  }

  updatePlaying(dt) {
    this.elapsed += dt;

    // parry is captured before the player timer update so its window is fresh
    if (this.input.wasPressed('parry')) this.player.tryParry();
    if (this.input.wasPressed('interact')) this.tryInteract();

    this.player.update(dt);
    if (this.state !== 'playing') return;

    this.weapons.update(dt);
    this.updateParry(dt);
    this.enemies.update(dt);
    this.projectiles.update(dt);
    this.world.update(dt, this.elapsed);
    this.effects.update(dt);
    this.style.update(dt);

    this.updateArena(dt);
    this.updatePickups();
    this.updateSecrets();
    this.updateExit(dt);
    this.hud.update(this);
    this.updateTutorials();
  }

  // ------------------------------------------------------------------ run setup
  startRun(showIntro = true) {
    this.world.reset();
    this.enemies.clear();
    this.projectiles.clear();
    this.weapons.reset();
    this.style.reset();
    this.player.reset(this.world.checkpoints.start);
    this.player.deaths = 0;
    this.checkpoint.copy(this.world.checkpoints.start);
    this.boss = null;
    this.kills = 0;
    this.deaths = 0;
    this.secretsFound = 0;
    this.secretIds = [];
    this.stats = { shots: 0, hits: 0 };
    this.arena = { waveIndex: -1, nextTimer: -1, between: false };
    this.stage = 'explore';
    this.elapsed = 0;
    this.exitTimer = 0;
    this.killChain = 0;
    this.lastKillTime = -10;
    this.tutorialShown.clear();
    this.tutorialIndex = 0;
    this.hud.setVisible(true);
    this.hud.hideInteract();
    this.hud.el.bossWrap.classList.add('hidden');
    this.input.setEnabled(false);
    this.input.applyLayout();
    this.hud.setTouchVisible(this.input.isTouch);
    document.body.classList.remove('dead');
    document.getElementById('results').classList.add('hidden');
    document.getElementById('death').classList.add('hidden');
    document.getElementById('pause').classList.add('hidden');
    if (showIntro) {
      this.state = 'intro';
      this.running = false;
      document.getElementById('intro-card').classList.remove('hidden');
    } else {
      this.begin();
    }
    this.renderer.render(this.scene, this.camera);
  }

  begin() {
    document.getElementById('intro-card').classList.add('hidden');
    this.state = 'playing';
    this.running = true;
    this.elapsed = 0;
    this.input.setEnabled(true);
    this.hud.setVisible(true);
    this.world.setDoor('gate1', false);
    this.world.setDoor('gate2', true);
    this.world.setDoor('gate3', false);
    this.world.setDoor('gate4', true);
    audio.startMusic();
    audio.setIntensity(0.1);
    this.hud.addMessage('PROLOGUE // THE OLD WORLD', true, 3.2);
    if (!this.input.isTouch) setTimeout(() => this.input.requestLock(), 30);
  }

  pause() {
    if (this.state !== 'playing' && this.state !== 'intro') return;
    this._pausedFrom = this.state;
    this.state = 'paused';
    this.running = false;
    this.input.setEnabled(false);
    this.input.releaseLock();
    document.getElementById('pause').classList.remove('hidden');
    document.getElementById('pause-time').textContent = fmtTime(this.elapsed);
    document.getElementById('pause-kills').textContent = `${this.kills} KILLS`;
    document.getElementById('pause-style').textContent = `${Math.floor(this.style.total)} STYLE`;
    audio.stopMusic(0.3);
  }

  resume() {
    if (this.state !== 'paused') return;
    document.getElementById('pause').classList.add('hidden');
    this.state = 'playing';
    this.running = true;
    this.input.setEnabled(true);
    audio.startMusic();
    if (!this.input.isTouch) this.input.requestLock();
  }

  toMenu() {
    this.state = 'menu';
    this.running = false;
    this.input.setEnabled(false);
    this.input.releaseLock();
    this.hud.setVisible(false);
    this.hud.hideInteract();
    document.getElementById('pause').classList.add('hidden');
    document.getElementById('death').classList.add('hidden');
    document.getElementById('results').classList.add('hidden');
    document.body.classList.remove('dead');
    audio.stopMusic(0.5);
  }

  // ------------------------------------------------------------------ death / retry
  onPlayerDeath() {
    if (this.state !== 'playing') return;
    this.deaths++;
    this.state = 'dead';
    this.running = false;
    this.input.setEnabled(false);
    this.input.releaseLock();
    document.body.classList.add('dead');
    audio.death();
    audio.stopMusic(0.5);
    document.getElementById('death-taunt').textContent = pick(DEATH_TAUNTS);
    document.getElementById('death-count').textContent = this.deaths;
    document.getElementById('death-kills').textContent = this.kills;
    document.getElementById('death-style').textContent = Math.floor(this.style.total);
    document.getElementById('death').classList.remove('hidden');
    this.hud.hideInteract();
    this.hud.el.bossWrap.classList.add('hidden');
  }

  retry() {
    document.getElementById('death').classList.add('hidden');
    document.body.classList.remove('dead');
    this.enemies.clear();
    this.projectiles.clear();
    this.boss = null;
    this.style.reset();
    this.player.refillAmmo?.();
    this.weapons.refill();
    this.player.reset(this.checkpoint);
    this.player.deaths = this.deaths;
    this.elapsed = Math.max(0, this.elapsed - 2);
    this.state = 'playing';
    this.running = true;
    this.input.setEnabled(true);
    this.hud.setVisible(true);
    this.hud.hideInteract();
    audio.startMusic();

    if (this.stage === 'arena1') {
      this.setupArena1();
    } else if (this.stage === 'boss') {
      this.world.setDoor('gate1', false);
      this.world.setDoor('gate2', false);
      this.setupBossFight();
    } else if (this.stage === 'victory') {
      this.world.setDoor('gate1', false);
      this.world.setDoor('gate2', false);
      this.world.setDoor('gate3', false);
      this.world.setDoor('gate4', false);
      this.world.exit.active = true;
      this.player.pos.set(0, 0, -160);
    } else if (this.stage === 'corridor') {
      this.world.setDoor('gate1', false);
      this.world.setDoor('gate2', false);
      this.world.setDoor('gate3', false);
      this.world.setDoor('gate4', true);
      this.world.exit.active = false;
    } else {
      this.world.setDoor('gate1', false);
      this.world.setDoor('gate2', true);
      this.world.setDoor('gate3', false);
      this.world.setDoor('gate4', true);
      this.world.exit.active = false;
    }
    if (!this.input.isTouch) this.input.requestLock();
  }

  // ------------------------------------------------------------------ arena flow
  setupArena1() {
    this.stage = 'arena1';
    this.checkpoint.copy(this.world.checkpoints.arena1);
    this.enemies.setBounds({ minX: -23, maxX: 23, minZ: -69, maxZ: -19 });
    this.world.setDoor('gate1', true);
    this.world.setDoor('gate2', true);
    this.arena = { waveIndex: -1, nextTimer: 1.5, between: false };
    this.hud.waveBanner('ARENA // 01', 'THE OLD WORLD WAKES', 2.6);
    this.hud.addMessage('SURVIVE THE OLD WORLD', false, 2.4);
    audio.wave();
    this.arenaStarted = true;
  }

  startArena1() {
    this.setupArena1();
    this.player.trauma = 0.4;
  }

  get waveDefs() {
    return [
      [['husk', 3]],
      [['husk', 2], ['stray', 2]],
      [['husk', 2], ['bomber', 2], ['drone', 2]],
    ];
  }

  spawnWave(index) {
    const def = this.waveDefs[index];
    if (!def) return;
    const ground = [...this.world.arena1.spawns];
    const air = [...this.world.arena1.airSpawns];
    for (const [type, count] of def) {
      for (let i = 0; i < count; i++) {
        let pos;
        if (type === 'drone') {
          pos = air.length ? air.splice(Math.floor(Math.random() * air.length), 1)[0] : new THREE.Vector3(rand(10, -10), 6, -44);
        } else {
          pos = ground.length ? ground.splice(Math.floor(Math.random() * ground.length), 1)[0] : new THREE.Vector3(rand(16, -16), 0, -44);
        }
        this.spawnEnemy(type, pos);
      }
    }
    this.hud.waveBanner(`WAVE ${index + 1} / ${this.waveDefs.length}`, 'HOSTILES INBOUND', 2.2);
    this.hud.addMessage(`WAVE ${index + 1} — ${def.map(([t, n]) => `${n} ${t.toUpperCase()}`).join(' + ')}`, false, 2);
    audio.wave();
  }

  updateArena(dt) {
    if (this.state !== 'playing') return;
    if (this.stage === 'explore' && this.player.pos.z < -23) {
      this.startArena1();
    } else if (this.stage === 'arena1') {
      if (this.arena.nextTimer > 0) {
        this.arena.nextTimer -= dt;
        if (this.arena.nextTimer <= 0) {
          this.arena.waveIndex++;
          if (this.arena.waveIndex < this.waveDefs.length) this.spawnWave(this.arena.waveIndex);
          else this.completeArena1();
        }
      } else if (this.enemies.aliveCount === 0) {
        if (this.arena.waveIndex < this.waveDefs.length - 1) {
          this.arena.nextTimer = 2.2;
          this.hud.waveBanner('WAVE CLEARED', 'BRACE FOR MORE', 1.8);
          this.style.add('WAVE CLEAR', 40);
          audio.wave();
        } else {
          this.completeArena1();
        }
      }
    } else if ((this.stage === 'corridor' || this.stage === 'explore') && this.player.pos.z < -96) {
      this.startBoss();
    }

    if (this.boss && this.boss.alive) {
      this.hud.el.bossWrap.classList.remove('hidden');
      this.hud.el.bossBar.style.width = clamp(this.boss.health / this.boss.maxHealth, 0, 1) * 100 + '%';
    }
  }

  completeArena1() {
    if (this.stage !== 'arena1') return;
    this.stage = 'corridor';
    this.enemies.setBounds(null);
    this.world.setDoor('gate1', false);
    this.world.setDoor('gate2', false);
    this.hud.addMessage('GATE OPEN — DESCEND INTO THE OLD WORLD', true, 3.4);
    this.hud.waveBanner('ARENA CLEARED', 'THE GATE OPENS', 2.6);
    this.style.add('ARENA CLEARED', 150, { hot: true });
    this.checkpoint.copy(this.world.checkpoints.arena1);
    audio.wave();
    this.world.addPickup('health', new THREE.Vector3(0, 0.7, -64));
    this.world.addPickup('ammo', new THREE.Vector3(4, 0.6, -62));
  }

  startBoss() {
    this.stage = 'boss';
    this.checkpoint.copy(this.world.checkpoints.boss);
    this.enemies.setBounds({ minX: -29, maxX: 29, minZ: -149, maxZ: -91 });
    this.world.setDoor('gate3', true);
    this.world.setDoor('gate4', true);
    this.setupBossFight();
  }

  setupBossFight() {
    this.enemies.clear();
    this.projectiles.clear();
    this.enemies.setBounds({ minX: -29, maxX: 29, minZ: -149, maxZ: -91 });
    this.world.setDoor('gate3', true);
    this.world.setDoor('gate4', true);
    const boss = this.spawnEnemy('warden', new THREE.Vector3(0, 0, -124));
    boss.state = 'intro';
    boss.stateTimer = 2.2;
    boss.spawnTimer = 0.4;
    this.boss = boss;
    this.spawnEnemy('husk', new THREE.Vector3(-18, 0, -112));
    this.spawnEnemy('husk', new THREE.Vector3(18, 0, -112));
    this.hud.waveBanner('THE WARDEN', 'LAYER BOSS // PHASE I', 3.6);
    this.hud.bossWarning();
    this.hud.addMessage('THE WARDEN OF THE OLD WORLD AWAKENS', true, 3.5);
    audio.bossRoar();
    this.player.trauma = 0.8;
    this.stage = 'boss';
  }

  onBossKilled(boss) {
    if (this.stage === 'victory') return;
    this.stage = 'victory';
    this.boss = null;
    this.kills++;
    this.lastKillTime = this.elapsed;
    this.enemies.setBounds(null);
    this.world.setDoor('gate3', false);
    this.world.setDoor('gate4', false);
    this.world.exit.active = true;
    this.style.add('WARDEN SLAIN', 320, { hot: true });
    this.hud.addMessage('THE WARDEN FALLS — ELEVATOR UNLOCKED', true, 4);
    this.hud.waveBanner('WARDEN SLAIN', 'DESCEND', 3);
    this.hud.hideBossWarning();
    this.player.trauma = 1;
    this.checkpoint.copy(this.world.checkpoints.boss);
    audio.bossRoar();
    const c = new THREE.Vector3(0, 2, -124);
    for (let i = 0; i < 6; i++) {
      setTimeout(() => {
        this.effects.explosion(new THREE.Vector3(c.x + rand(4, -4), 1 + rand(4), c.z + rand(4, -4)), rand(4, 2), 0xff5020);
      }, i * 160);
    }
    this.world.addPickup('health', new THREE.Vector3(-4, 0.7, -127));
    this.world.addPickup('health', new THREE.Vector3(4, 0.7, -127));
    this.world.addPickup('ammo', new THREE.Vector3(0, 0.6, -130));
    for (const e of [...this.enemies.list]) {
      if (e.alive && !e.isBoss) e.damage(999, e.pos, { source: 'explosion' });
    }
  }

  spawnEnemy(type, pos) {
    return this.enemies.spawn(type, pos);
  }

  onEnemyKilled(enemy, opts = {}) {
    this.kills++;
    if (this.elapsed - this.lastKillTime < 1.8) this.killChain++;
    else this.killChain = 1;
    this.lastKillTime = this.elapsed;
    if (this.killChain >= 2) {
      this.style.add(`MULTIKILL x${this.killChain}`, 18 * this.killChain, { hot: this.killChain >= 3 });
      if (this.killChain >= 3) this.hud.addMessage(`MULTIKILL x${this.killChain}`, true, 1.6);
    }
    if (opts.close) this.player.addBlood(6);
  }

  // ------------------------------------------------------------------ parry / slam
  updateParry(dt) {
    if (this.player.parryWindow <= 0) return;
    const reflected = this.projectiles.tryParryReflect(this.player);
    if (reflected > 0) this.onParrySuccess(this.player.eyePosition, true);
    const p = this.player.pos;
    for (const e of this.enemies.list) {
      if (!e.alive || e.staggerTime > 0) continue;
      if (['windup', 'slamWind', 'fanWind', 'chargeWind', 'summonWind', 'charge'].includes(e.state)) {
        const d = Math.hypot(e.pos.x - p.x, e.pos.z - p.z);
        if (d < 4.6) {
          e.staggerTime = 1.2;
          e.damage(40, e.pos, { source: 'parry' });
          this.onParrySuccess(e.pos, false);
        }
      }
    }
  }

  onParrySuccess(pos, projectile) {
    this.style.add('PARRY', projectile ? 55 : 45, { hot: true });
    this.player.addBlood(12);
    this.player.heal(5);
    this.player.parryCount++;
    this.player.trauma = Math.min(1, this.player.trauma + 0.25);
    this.effects.flash(pos, 0xffe070, 22, 0.12);
    this.effects.spawnParticles(pos.x, pos.y, pos.z, 16, {
      colors: [0xffe070, 0xffffff, 0xffb050], speed: 7, life: 0.4, gravity: 2,
    });
    this.hud.addMessage(projectile ? 'PROJECTILE PARRY' : 'PARRY', true, 1.2);
    this.hud.hitmarker(false);
    audio.parry();
  }

  onSlamImpact(pos, force) {
    const radius = 5.2;
    this.effects.explosion(new THREE.Vector3(pos.x, pos.y + 0.2, pos.z), radius * 0.8, 0xff6a30);
    audio.explosion(1.2);
    this.player.trauma = Math.min(1, this.player.trauma + 0.5);
    for (const e of this.enemies.list) {
      if (!e.alive) continue;
      const d = Math.hypot(e.pos.x - pos.x, e.pos.z - pos.z);
      if (d < radius) {
        e.damage(38 + Math.min(30, force * 0.5), new THREE.Vector3(pos.x, pos.y, pos.z), { source: 'slam', close: true });
      }
    }
    this.style.add('SLAM', 35, { hot: true });
  }

  // ------------------------------------------------------------------ pickups, secrets, exit
  updatePickups() {
    const p = this.player.pos;
    const rocket = this.world.rocketPickup;
    if (rocket && !rocket.taken) {
      const d = Math.hypot(p.x - rocket.position.x, p.z - rocket.position.z);
      if (d < 2.4 && Math.abs(p.y + 1 - rocket.position.y) < 3) {
        rocket.taken = true;
        rocket.group.visible = false;
        this.weapons.unlockRocket();
        this.style.add('ARSENAL EXPANDED', 40);
        this.hud.addMessage('ROCKET LAUNCHER — AIM DOWN AND FIRE TO ROCKET JUMP', true, 4);
      }
    }
    for (const pk of this.world.pickups) {
      if (pk.life <= 0) continue;
      const d = Math.hypot(p.x - pk.position.x, p.z - pk.position.z);
      if (d < 1.8 && Math.abs(p.y + 0.6 - pk.group.position.y) < 2.2) {
        if (pk.type === 'health') {
          this.player.heal(30);
          this.hud.addMessage('+30 VITALITY', false, 1.2);
        } else {
          this.weapons.addAmmo(0.45);
          this.hud.addMessage('AMMO RESTORED', false, 1.2);
        }
        pk.life = 0;
        pk.group.visible = false;
        audio.pickup();
      }
    }
  }

  updateSecrets() {
    const center = new THREE.Vector3(this.player.pos.x, this.player.pos.y + this.player.height * 0.55, this.player.pos.z);
    for (const [secret, orb] of [[this.world.secret, this.world.secretOrb], [this.world.secret2, this.world.secret2Orb]]) {
      if (!secret || secret.found) continue;
      if (center.distanceTo(secret.position) < secret.triggerRadius + 0.7) {
        secret.found = true;
        if (orb) orb.group.visible = false;
        this.secretsFound++;
        this.secretIds.push(secret.id);
        this.style.add('SECRET FOUND', 120, { hot: true });
        this.hud.addMessage('SECRET FOUND — ' + this.secretsFound + '/2', true, 3);
        this.effects.flash(secret.position, 0xffd060, 20, 0.2);
        this.effects.spawnParticles(secret.position.x, secret.position.y, secret.position.z, 24, {
          colors: [0xffd060, 0xfff0c0, 0xff8040], speed: 5, life: 0.9, gravity: 0,
        });
        audio.secret();
      }
    }
  }

  updateExit(dt) {
    if (!this.world.exit.active) { this.hud.hideInteract(); this.exitTimer = 0; return; }
    const t = this.world.exit.trigger;
    const p = this.player.pos;
    const inZone = p.x > t.minX && p.x < t.maxX && p.z > t.minZ && p.z < t.maxZ;
    if (inZone) {
      this.hud.showInteract('ELEVATOR READY — STAND TO DESCEND');
      this.exitTimer += dt;
      if (this.exitTimer > 1.05) this.completeLevel();
    } else {
      this.exitTimer = 0;
      this.hud.hideInteract();
    }
  }

  tryInteract() {
    if (this.world.exit.active) {
      const t = this.world.exit.trigger;
      const p = this.player.pos;
      if (p.x > t.minX && p.x < t.maxX && p.z > t.minZ && p.z < t.maxZ) this.completeLevel();
    }
  }

  // ------------------------------------------------------------------ tutorial
  updateTutorials() {
    for (const tip of this.announceTutorials) {
      if (!this.tutorialShown.has(tip.key) && this.elapsed > tip.t) {
        this.tutorialShown.add(tip.key);
        this.hud.addMessage(tip.text, false, 3.2);
      }
    }
  }

  // ------------------------------------------------------------------ results
  completeLevel() {
    if (this.state === 'results' || this.state === 'dead') return;
    this.state = 'results';
    this.running = false;
    this.input.setEnabled(false);
    this.input.releaseLock();
    this.hud.hideInteract();
    this.hud.el.bossWrap.classList.add('hidden');
    audio.stopMusic(0.6);
    const accuracy = this.stats.shots > 0 ? Math.round((this.stats.hits / this.stats.shots) * 100) : 100;
    const timeBonus = Math.max(0, Math.round(1200 - this.elapsed * 5));
    const total = Math.max(0, Math.round(
      this.style.total + this.kills * 70 + this.secretsFound * 350 + 1500 + timeBonus + 500 - this.deaths * 200
    ));
    const grade = this.computeGrade(total);
    const gradeLabel = { S: 'SUPREME', A: 'ANARCHIC', B: 'BRUTAL', C: 'CHAOTIC', D: 'DESTRUCTIVE' }[grade];
    const result = {
      time: this.elapsed, kills: this.kills, accuracy, deaths: this.deaths,
      styleScore: Math.round(this.style.total), secrets: this.secretsFound,
      total, grade, gradeLabel, secretIds: this.secretIds,
    };
    recordRun(result);
    this.hud.updateResults(result);
    document.getElementById('hud').classList.add('hidden');
    document.getElementById('results').classList.remove('hidden');
    audio.rankup();
    this.lastResult = result;
  }

  computeGrade(total) {
    if (total >= 6200 && this.deaths === 0) return 'S';
    if (total >= 5200) return 'S';
    if (total >= 4000) return 'A';
    if (total >= 2800) return 'B';
    if (total >= 1800) return 'C';
    return 'D';
  }

  // ------------------------------------------------------------------ debug
  debugTeleport(x, y, z) {
    this.player.pos.set(x, y, z);
    this.player.vel.set(0, 0, 0);
  }
  debugStartArena() {
    this.startArena1();
    this.player.pos.set(0, 0, -24);
  }
  debugStartBoss() {
    this.startBoss();
    this.player.pos.set(0, 0, -96);
  }
  debugKillAll() {
    for (const e of this.enemies.list) if (e.alive) e.damage(999, e.pos, { source: 'debug' });
  }
  debugSecret() {
    this.player.pos.set(this.world.secret.position.x, 7, this.world.secret.position.z);
  }
  debugWin() {
    this.completeLevel();
  }
}
