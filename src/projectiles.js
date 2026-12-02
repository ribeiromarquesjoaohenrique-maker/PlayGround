import * as THREE from '../vendor/three.module.js';
import { clamp, rand } from './utils.js';
import { audio } from './audio.js';

const PLAYER_TYPES = {
  nail: { radius: 0.12, speed: 62, damage: 9, life: 2, color: 0xffd070, size: 0.08, glow: false },
  rocket: { radius: 0.24, speed: 42, damage: 60, life: 4, color: 0xffa050, size: 0.16, glow: true, splash: 5.4, splashDamage: 65 },
  core: { radius: 0.3, speed: 26, damage: 15, life: 5, color: 0xff8030, size: 0.2, glow: true, splash: 4.6, splashDamage: 55, bounceGravity: 1 },
};
const ENEMY_TYPES = {
  plasma: { radius: 0.22, speed: 15, damage: 9, life: 5, color: 0x8a5cff, size: 0.14, glow: true },
  fire: { radius: 0.24, speed: 18, damage: 12, life: 5, color: 0xff5420, size: 0.16, glow: true },
  bossOrb: { radius: 0.4, speed: 17, damage: 16, life: 6, color: 0xff2a3a, size: 0.26, glow: true },
  shockwave: { radius: 0.9, speed: 13, damage: 22, life: 3, color: 0xff6a20, size: 0.5, glow: true, ground: true },
};

export class Projectiles {
  constructor(game) {
    this.game = game;
    this.scene = game.scene;
    this.list = [];
    this.pool = [];
    this.glowTex = game.world?.getGlowTexture();
    this._v = new THREE.Vector3();
    this._v2 = new THREE.Vector3();
  }

  makeMesh(color, size, glow) {
    const geo = new THREE.IcosahedronGeometry(size, 0);
    const mat = new THREE.MeshBasicMaterial({ color });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false;
    let sprite = null;
    if (glow && this.glowTex) {
      sprite = new THREE.Sprite(new THREE.SpriteMaterial({
        map: this.glowTex, color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
      }));
      sprite.scale.setScalar(size * 9);
      mesh.add(sprite);
    }
    this.scene.add(mesh);
    mesh.visible = false;
    return { mesh, sprite };
  }

  acquire(type) {
    for (const p of this.list) if (!p.active && p.type === type) return p;
    const def = PLAYER_TYPES[type] || ENEMY_TYPES[type];
    const { mesh, sprite } = this.makeMesh(def.color, def.size, def.glow);
    const p = {
      active: false, type, mesh, sprite, pos: new THREE.Vector3(), vel: new THREE.Vector3(),
      radius: def.radius, damage: def.damage, life: def.life, owner: 'player', gravity: 0,
      splash: def.splash || 0, splashDamage: def.splashDamage || 0, color: def.color,
      ground: !!def.ground, slow: false,
    };
    this.list.push(p);
    return p;
  }

  spawnPlayer(type, pos, dir, opts = {}) {
    const p = this.acquire(type);
    const def = PLAYER_TYPES[type];
    p.active = true;
    p.owner = 'player';
    p.pos.copy(pos);
    p.vel.copy(dir).normalize().multiplyScalar(opts.speed || def.speed);
    p.damage = opts.damage || def.damage;
    p.life = def.life;
    p.gravity = opts.gravity || 0;
    p.splash = def.splash || 0;
    p.splashDamage = def.splashDamage || 0;
    p.ground = false;
    p.mesh.material.color.set(def.color);
    if (p.sprite) p.sprite.material.color.set(def.color);
    p.mesh.position.copy(pos);
    p.mesh.visible = true;
    p.mesh.scale.setScalar(1);
    return p;
  }

  spawnEnemy(type, pos, dir, opts = {}) {
    const p = this.acquire(type);
    const def = ENEMY_TYPES[type];
    p.active = true;
    p.owner = 'enemy';
    p.pos.copy(pos);
    p.vel.copy(dir).normalize().multiplyScalar(opts.speed || def.speed);
    p.damage = opts.damage || def.damage;
    p.life = def.life;
    p.gravity = 0;
    p.splash = 0;
    p.splashDamage = 0;
    p.ground = !!def.ground;
    p.mesh.material.color.set(def.color);
    p.mesh.position.copy(pos);
    if (p.sprite) p.sprite.material.color.set(def.color);
    p.mesh.visible = true;
    p.mesh.scale.setScalar(1);
    return p;
  }

  deactivate(p) {
    p.active = false;
    p.mesh.visible = false;
  }

  explode(p) {
    const pos = p.pos.clone();
    const radius = p.splash || 4;
    this.game.effects.explosion(pos, radius, p.owner === 'enemy' ? 0xff6030 : 0xffa050);
    audio.explosion(clamp(radius / 5, 0.7, 1.5));
    this.game.player.trauma = Math.min(1, this.game.player.trauma + 0.22);
    if (p.owner === 'player') {
      // rocket jumping: strong lift with minimal self-damage
      this.game.player.applyExplosionImpulse(pos, radius + 1.4, 17, 0);
      this.game.style?.add('EXPLOSION', 12);
    } else {
      this.game.player.applyExplosionImpulse(pos, radius + 0.8, 5, 0);
    }
    const list = this.game.enemies.list;
    for (const e of list) {
      if (!e.alive) continue;
      const d = this._v.set(e.pos.x, e.pos.y + e.hitHeight * 0.5, e.pos.z).distanceTo(pos);
      if (d < radius) {
        const dmg = (p.splashDamage || 40) * (1 - d / radius * 0.55);
        e.damage(dmg, pos, { source: 'explosion' });
        this.game.style?.add('SPLASH', 6);
      }
    }
    this.deactivate(p);
  }

  tryParryReflect(player) {
    let reflected = 0;
    const eye = player.eyePosition;
    const fwd = player.getAimDir(this._v);
    for (const p of this.list) {
      if (!p.active || p.owner !== 'enemy') continue;
      const to = this._v2.subVectors(p.pos, eye);
      const dist = to.length();
      if (dist > 5.2) continue;
      to.normalize();
      if (to.dot(fwd) < 0.1) continue;
      // reflect back toward the nearest enemy if possible
      let target = null, best = 1e9;
      for (const e of this.game.enemies.list) {
        if (!e.alive) continue;
        const d = e.pos.distanceToSquared(player.pos);
        if (d < best) { best = d; target = e; }
      }
      const dir = new THREE.Vector3();
      if (target && best < 40 * 40) {
        dir.set(target.pos.x, target.pos.y + target.hitHeight * 0.5, target.pos.z).sub(p.pos).normalize();
      } else {
        dir.copy(p.vel).multiplyScalar(-1).normalize();
      }
      p.owner = 'player';
      p.vel.copy(dir).multiplyScalar(38);
      p.damage *= 2.6;
      p.life = 3;
      p.color = 0xffe070;
      p.mesh.material.color.set(0xffe070);
      if (p.sprite) p.sprite.material.color.set(0xffe070);
      reflected++;
    }
    return reflected;
  }

  update(dt) {
    const player = this.game.player;
    const world = this.game.world;
    const colliders = world.colliders;
    const enemies = this.game.enemies.list;

    for (const p of this.list) {
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) { this.deactivate(p); continue; }

      if (p.gravity) p.vel.y -= p.gravity * 26 * dt;
      const steps = Math.min(5, Math.max(1, Math.ceil(p.vel.length() * dt / 0.35)));
      const sdt = dt / steps;
      let dead = false;

      for (let s = 0; s < steps && !dead; s++) {
        p.pos.addScaledVector(p.vel, sdt);
        p.mesh.position.copy(p.pos);
        if (p.ground) p.mesh.scale.setScalar(1 + Math.sin(this.game.time * 20) * 0.08);

        // world collision
        for (const c of colliders) {
          if (!c.active) continue;
          if (p.pos.x > c.min.x - p.radius && p.pos.x < c.max.x + p.radius &&
              p.pos.y > c.min.y - p.radius && p.pos.y < c.max.y + p.radius &&
              p.pos.z > c.min.z - p.radius && p.pos.z < c.max.z + p.radius) {
            if (p.splash > 0) this.explode(p);
            else {
              this.game.effects.impact(p.pos, p.vel.clone().negate());
              this.deactivate(p);
            }
            dead = true;
            break;
          }
        }
        if (dead) break;

        // player-owned projectile -> enemies
        if (p.owner === 'player') {
          for (const e of enemies) {
            if (!e.alive) continue;
            const center = this._v.set(e.pos.x, e.pos.y + e.hitHeight * 0.52, e.pos.z);
            if (center.distanceToSquared(p.pos) < (e.hitRadius + p.radius) * (e.hitRadius + p.radius)) {
              if (p.splash > 0) {
                p.damage *= 1.5;
                this.explode(p);
              } else {
                e.damage(p.damage, p.pos, { source: 'projectile' });
                this.game.effects.blood(p.pos, p.vel.clone().normalize(), 5);
                this.game.hud?.hitmarker(false);
                audio.hit(false);
                this.deactivate(p);
              }
              dead = true;
              break;
            }
          }
        } else {
          // enemy projectile -> player
          const px = player.pos.x, py = player.pos.y + player.height * 0.5, pz = player.pos.z;
          const dx = p.pos.x - px, dy = p.pos.y - py, dz = p.pos.z - pz;
          if (dx * dx + dy * dy + dz * dz < (0.55 + p.radius) * (0.55 + p.radius)) {
            if (player.parryWindow > 0) {
              p.owner = 'player';
              p.vel.negate().multiplyScalar(1.5);
              p.damage *= 2.6;
              p.color = 0xffe070;
              p.mesh.material.color.set(0xffe070);
              if (p.sprite) p.sprite.material.color.set(0xffe070);
              this.game.onParrySuccess(p.pos, true);
            } else {
              player.damage(p.damage, p.pos, 4);
              this.game.effects.sparks(p.pos, p.vel.clone().negate(), 10, p.color);
              this.deactivate(p);
              dead = true;
            }
            break;
          }
        }
      }
      if (!p.active) continue;
      // trail
      if (p.type === 'rocket' || p.type === 'core') {
        p.mesh.rotation.x += dt * 18;
        if (Math.random() < 0.7) {
          this.game.effects.spawnParticles(p.pos.x, p.pos.y, p.pos.z, 1, {
            color: 0xff8030, speed: 0.6, life: 0.3, gravity: -1, spread: 1,
          });
        }
        p.mesh.lookAt(p.mesh.position.clone().add(p.vel));
      }
    }
  }

  clear() {
    for (const p of this.list) this.deactivate(p);
  }
}
