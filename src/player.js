import * as THREE from '../vendor/three.module.js';
import { clamp, damp, lerp, rand } from './utils.js';
import { audio } from './audio.js';
import { settings } from './save.js';

const UP = new THREE.Vector3(0, 1, 0);

export class Player {
  constructor(game) {
    this.game = game;
    this.camera = game.camera;
    this.pos = new THREE.Vector3(0, 0, 18);
    this.vel = new THREE.Vector3();
    this.radius = 0.38;
    this.standHeight = 1.8;
    this.slideHeight = 1.05;
    this.height = this.standHeight;
    this.eye = 1.62;
    this.eyeCurrent = 1.62;
    this.yaw = 0;
    this.pitch = 0;
    this.grounded = false;
    this.wasGrounded = false;
    this.coyote = 0;
    this.jumpBuffer = 0;
    this.dashCooldown = 0;
    this.dashTime = 0;
    this.dashDir = new THREE.Vector3();
    this.iFrames = 0;
    this.slideTime = 0;
    this.sliding = false;
    this.slamming = false;
    this.wallContact = 0;
    this.lastWallNormal = new THREE.Vector3();
    this.parryWindow = 0;
    this.parryCooldown = 0;
    this.parryCount = 0;
    this.health = 100;
    this.maxHealth = 100;
    this.blood = 0;
    this.maxBlood = 100;
    this.alive = true;
    this.trauma = 0;
    this.bobTime = 0;
    this.roll = 0;
    this.fov = 80;
    this.baseFov = 80;
    this.airTime = 0;
    this.speed = 0;
    this.lastDamageTime = 0;
    this.deaths = 0;
    this.wallJumpLock = 0;
    this.jumpHeld = false;
    this.landedThisFrame = false;
    this._tmp = new THREE.Vector3();
    this._tmp2 = new THREE.Vector3();
    this._eyeOffset = 0;
    this.parryFlash = 0;
  }

  reset(position) {
    this.pos.copy(position);
    this.vel.set(0, 0, 0);
    this.health = this.maxHealth;
    this.blood = 0;
    this.alive = true;
    this.sliding = false;
    this.slamming = false;
    this.height = this.standHeight;
    this.eyeCurrent = this.eye;
    this.dashCooldown = 0;
    this.dashTime = 0;
    this.iFrames = 0;
    this.slideTime = 0;
    this.trauma = 0;
    this.parryCooldown = 0;
    this.parryWindow = 0;
    this.grounded = false;
    this.airTime = 0;
    this.wallContact = 0;
    this.speed = 0;
    this.yaw = 0; // face the descent (-Z)
    this.pitch = 0;
    this.camera.rotation.set(0, this.yaw, 0);
  }

  getForward(out = new THREE.Vector3()) {
    return out.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
  }
  getAimDir(out = new THREE.Vector3()) {
    const cp = Math.cos(this.pitch);
    return out.set(-Math.sin(this.yaw) * cp, Math.sin(this.pitch), -Math.cos(this.yaw) * cp);
  }
  get eyePosition() {
    return new THREE.Vector3(this.pos.x, this.pos.y + this.eyeCurrent, this.pos.z);
  }

  update(dt) {
    if (!this.alive) return;
    const input = this.game.input;

    // ------------------------------------------------------------- look
    const look = input.consumeLook();
    const sens = 0.0021 * settings.sensitivity;
    this.yaw -= look.x * sens * (settings.invertX ? -1 : 1);
    this.pitch -= look.y * sens * (settings.invertY ? -1 : 1);
    this.pitch = clamp(this.pitch, -1.48, 1.48);

    // ------------------------------------------------------------- timers
    this.dashCooldown = Math.max(0, this.dashCooldown - dt);
    this.dashTime = Math.max(0, this.dashTime - dt);
    this.iFrames = Math.max(0, this.iFrames - dt);
    this.parryWindow = Math.max(0, this.parryWindow - dt);
    this.parryCooldown = Math.max(0, this.parryCooldown - dt);
    this.parryFlash = Math.max(0, this.parryFlash - dt);
    this.wallContact = Math.max(0, this.wallContact - dt);
    this.wallJumpLock = Math.max(0, this.wallJumpLock - dt);
    this.coyote = Math.max(0, this.coyote - dt);
    this.jumpBuffer = Math.max(0, this.jumpBuffer - dt);
    this.trauma = Math.max(0, this.trauma - dt * 1.7);

    if (input.wasPressed('jump')) this.jumpBuffer = 0.13;

    const moveX = input.moveX;
    const moveY = input.moveY;
    const moveMag = Math.min(1, Math.hypot(moveX, moveY));
    const forward = this.getForward(this._tmp);
    const right = this._tmp2.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    const wish = new THREE.Vector3()
      .addScaledVector(forward, moveY)
      .addScaledVector(right, moveX);
    if (wish.lengthSq() > 1) wish.normalize();
    if (moveMag < 0.05) wish.set(0, 0, 0);

    // ------------------------------------------------------------- slide / slam
    if (input.wasPressed('slide')) {
      if (!this.grounded && !this.slamming) {
        this.startSlam();
      } else if (this.grounded && !this.sliding) {
        const horiz = Math.hypot(this.vel.x, this.vel.z);
        if (horiz > 4.5) this.startSlide(wish, horiz);
        else {
          // small crouch-dodge: short slide from a standstill
          this.startSlide(wish.lengthSq() > 0.1 ? wish : forward, 11);
        }
      } else if (this.sliding) {
        this.endSlide();
      }
    }

    if (this.sliding) {
      this.slideTime -= dt;
      if (this.slideTime <= 0) this.endSlide();
    }

    // ------------------------------------------------------------- dash
    if (input.wasPressed('dash') && this.dashCooldown <= 0) {
      this.startDash(wish, forward);
    }

    // ------------------------------------------------------------- movement
    const maxSpeed = 9.5;
    const accel = 75;
    const horiz = Math.hypot(this.vel.x, this.vel.z);
    if (this.grounded) {
      this.airTime = 0;
      if (this.sliding) {
        // preserve momentum, slight steering
        if (wish.lengthSq() > 0.01) {
          this.vel.x += wish.x * 14 * dt;
          this.vel.z += wish.z * 14 * dt;
        }
        const drag = Math.max(0, 1 - 0.72 * dt);
        this.vel.x *= drag; this.vel.z *= drag;
        if (horiz < 6) this.endSlide();
      } else if (this.dashTime <= 0) {
        const desiredX = wish.x * maxSpeed;
        const desiredZ = wish.z * maxSpeed;
        const a = (wish.lengthSq() > 0.01 ? accel : 45) * dt;
        this.vel.x = approach(this.vel.x, desiredX, a);
        this.vel.z = approach(this.vel.z, desiredZ, a);
        if (wish.lengthSq() < 0.01) {
          const fr = Math.max(0, 1 - 13 * dt);
          this.vel.x *= fr; this.vel.z *= fr;
        }
      }
    } else {
      this.airTime += dt;
      if (this.dashTime <= 0) {
        if (wish.lengthSq() > 0.01) {
          const airAccel = 32;
          this.vel.x += wish.x * airAccel * dt;
          this.vel.z += wish.z * airAccel * dt;
          // soft cap only when below high momentum
          const sp = Math.hypot(this.vel.x, this.vel.z);
          if (sp > 11 && sp < 18) {
            const k = 1 - ((sp - 11) / 7) * 1.2 * dt;
            this.vel.x *= k; this.vel.z *= k;
          }
        }
        this.vel.x *= Math.max(0, 1 - 0.1 * dt);
        this.vel.z *= Math.max(0, 1 - 0.1 * dt);
      }
    }

    // ------------------------------------------------------------- jumping
    if (this.jumpBuffer > 0) {
      if (this.grounded || this.coyote > 0) {
        this.jump();
        this.jumpBuffer = 0;
      } else if (this.wallContact > 0 && this.wallJumpLock <= 0) {
        this.wallJump();
        this.jumpBuffer = 0;
      }
    }

    // ------------------------------------------------------------- gravity
    if (this.dashTime > 0) this.vel.y = Math.max(this.vel.y, 0);
    this.vel.y -= 34 * dt;
    if (this.slamming) this.vel.y = -40;
    this.vel.y = Math.max(this.vel.y, -52);

    // ------------------------------------------------------------- integrate
    this.wasGrounded = this.grounded;
    this.grounded = false;
    this.landedThisFrame = false;
    this.fallSpeed = this.vel.y;
    this.moveAndCollide(dt);

    if (this.grounded) {
      this.coyote = 0.12;
      if (!this.wasGrounded) this.onLand();
    }

    // ------------------------------------------------------------- blood heal
    if (this.blood > 0 && this.health < this.maxHealth) {
      const heal = Math.min(this.blood, 26 * dt, this.maxHealth - this.health);
      this.blood -= heal;
      this.health += heal;
    }
    if (this.blood > this.maxBlood) this.blood = this.maxBlood;

    // out of world fail-safe
    if (this.pos.y < -25) {
      this.pos.copy(this.game.checkpoint);
      this.vel.set(0, 0, 0);
      this.health = Math.max(1, this.health - 10);
    }

    this.speed = Math.hypot(this.vel.x, this.vel.z);
    this.updateCamera(dt);
    this.updateStyleAudio();
  }

  moveAndCollide(dt) {
    const colliders = this.game.world.colliders;
    const r = this.radius;
    const h = this.height;
    const vel = this.vel;
    const pos = this.pos;
    this.grounded = false;

    // substep to avoid tunnelling at high speed
    const steps = Math.min(10, Math.max(1, Math.ceil((Math.abs(vel.x) + Math.abs(vel.z) + Math.abs(vel.y)) * dt / 0.22)));
    const sdt = dt / steps;
    for (let s = 0; s < steps; s++) {
      // ---- X
      if (Math.abs(vel.x) > 0.0001) {
        pos.x += vel.x * sdt;
        for (const c of colliders) {
          if (!c.active) continue;
          if (!boxOverlap(pos.x - r, pos.y + 0.02, pos.z - r, pos.x + r, pos.y + h, pos.z + r, c)) continue;
          // attempt step-up
          if (this.wasGrounded && c.max.y - pos.y > 0.05 && c.max.y - pos.y < 0.62) {
            const testY = c.max.y + 0.01;
            if (!this.collidesAt(pos.x, testY, pos.z, colliders)) {
              pos.y = testY;
              continue;
            }
          }
          if (vel.x > 0) pos.x = c.min.x - r - 0.001;
          else pos.x = c.max.x + r + 0.001;
          vel.x = 0;
          this.lastWallNormal.set(-Math.sign(vel.x || 1), 0, 0);
          this.wallContact = 0.14;
          this.lastWallNormal.set(pos.x < (c.min.x + c.max.x) / 2 ? -1 : 1, 0, 0);
        }
      }
      // ---- Z
      if (Math.abs(vel.z) > 0.0001) {
        pos.z += vel.z * sdt;
        for (const c of colliders) {
          if (!c.active) continue;
          if (!boxOverlap(pos.x - r, pos.y + 0.02, pos.z - r, pos.x + r, pos.y + h, pos.z + r, c)) continue;
          if (this.wasGrounded && c.max.y - pos.y > 0.05 && c.max.y - pos.y < 0.62) {
            const testY = c.max.y + 0.01;
            if (!this.collidesAt(pos.x, testY, pos.z, colliders)) {
              pos.y = testY;
              continue;
            }
          }
          if (vel.z > 0) pos.z = c.min.z - r - 0.001;
          else pos.z = c.max.z + r + 0.001;
          vel.z = 0;
          this.wallContact = 0.14;
          this.lastWallNormal.set(0, 0, pos.z < (c.min.z + c.max.z) / 2 ? -1 : 1);
        }
      }
      // ---- Y
      if (Math.abs(vel.y) > 0.0001) {
        pos.y += vel.y * sdt;
        for (const c of colliders) {
          if (!c.active) continue;
          if (!boxOverlap(pos.x - r, pos.y, pos.z - r, pos.x + r, pos.y + h, pos.z + r, c)) continue;
          if (vel.y < 0) {
            pos.y = c.max.y;
            vel.y = 0;
            this.grounded = true;
            this.landedThisFrame = true;
          } else {
            pos.y = c.min.y - h - 0.001;
            vel.y = 0;
          }
        }
      }
    }
  }

  collidesAt(x, y, z, colliders) {
    const r = this.radius - 0.02;
    for (const c of colliders) {
      if (!c.active) continue;
      if (boxOverlap(x - r, y + 0.02, z - r, x + r, y + this.height, z + r, c)) return true;
    }
    return false;
  }

  onLand() {
    const fall = this.fallSpeed || 0;
    if (this.slamming) {
      this.slamming = false;
      this.game.onSlamImpact(this.pos, Math.abs(this.fallSpeed || this.vel.y) + 18);
      this.trauma = Math.min(1, this.trauma + 0.55);
      this.vel.y = 0;
    } else if (fall < -16) {
      this.trauma = Math.min(1, this.trauma + 0.22);
      this.game.effects.spawnParticles(this.pos.x, this.pos.y + 0.1, this.pos.z, 8, { color: 0x8a7a68, speed: 3, life: 0.3, gravity: 10 });
      audio.land();
    } else {
      audio.land();
    }
    this.fallSpeed = 0;
  }

  startSlide(wish, speed) {
    this.sliding = true;
    this.slideTime = 0.95;
    this.height = this.slideHeight;
    const dir = new THREE.Vector3(this.vel.x, 0, this.vel.z);
    if (dir.lengthSq() < 0.1) dir.copy(wish);
    dir.normalize();
    const target = Math.max(speed, 15.5);
    this.vel.x = dir.x * target;
    this.vel.z = dir.z * target;
    this.trauma = Math.min(1, this.trauma + 0.1);
    audio.slide();
    this.game.effects.spawnParticles(this.pos.x, this.pos.y + 0.1, this.pos.z, 6, {
      color: 0xa08a70, speed: 2.5, life: 0.35, gravity: 3, spread: 1,
    });
    this.game.style?.add('SLIDE', 15);
  }

  endSlide() {
    if (!this.sliding) return;
    this.sliding = false;
    this.height = this.standHeight;
  }

  startDash(wish, forward) {
    const dir = wish.lengthSq() > 0.05 ? wish.clone() : forward.clone();
    dir.y = 0;
    dir.normalize();
    this.dashDir.copy(dir);
    this.vel.x = dir.x * 24;
    this.vel.z = dir.z * 24;
    if (!this.grounded) this.vel.y = Math.max(this.vel.y, 1.5);
    this.dashTime = 0.16;
    this.dashCooldown = 1.15;
    this.iFrames = 0.25;
    this.trauma = Math.min(1, this.trauma + 0.28);
    this.game.effects.spawnParticles(this.pos.x, this.pos.y + 0.4, this.pos.z, 15, {
      colors: [0xff5a48, 0xffb060, 0x7a1a20], speed: 8, life: 0.32, gravity: 0, spread: 0.6,
    });
    this.game.effects.flash(this.eyePosition, 0xff6040, 8, 0.08);
    audio.dash();
    this.game.style?.add('DASH', 10);
  }

  startSlam() {
    this.slamming = true;
    this.vel.y = -40;
    this.iFrames = 0.05;
    this.trauma = Math.min(1, this.trauma + 0.2);
    this.game.effects.spawnParticles(this.pos.x, this.pos.y + 0.4, this.pos.z, 12, {
      colors: [0xff4030, 0xffa060], speed: 5, life: 0.3, gravity: 0,
    });
    audio.dash();
  }

  jump() {
    this.vel.y = 10.6;
    this.grounded = false;
    this.coyote = 0;
    this.jumpHeld = true;
    if (this.sliding) {
      this.endSlide();
      this.vel.x *= 1.04;
      this.vel.z *= 1.04;
    }
    this.game.effects.spawnParticles(this.pos.x, this.pos.y + 0.05, this.pos.z, 5, {
      color: 0x8f7a60, speed: 2, life: 0.25, gravity: 4,
    });
    audio.jump();
    this.game.style?.add('JUMP', 3);
  }

  wallJump() {
    const n = this.lastWallNormal;
    this.vel.y = 10.9;
    this.vel.x = n.x * 9.5 + this.vel.x * 0.2;
    this.vel.z = n.z * 9.5 + this.vel.z * 0.2;
    this.wallJumpLock = 0.18;
    this.wallContact = 0;
    this.iFrames = Math.max(this.iFrames, 0.12);
    this.trauma = Math.min(1, this.trauma + 0.14);
    this.game.effects.spawnParticles(this.pos.x + n.x * 0.4, this.pos.y + 0.8, this.pos.z + n.z * 0.4, 10, {
      colors: [0xffb060, 0x8a5a3a], speed: 4, life: 0.3, gravity: 8,
    });
    audio.jump();
    this.game.style?.add('WALL JUMP', 12);
  }

  updateCamera(dt) {
    const targetEye = this.sliding ? 0.86 : 1.62;
    this.eyeCurrent = damp(this.eyeCurrent, targetEye, 16, dt);
    const speed = Math.hypot(this.vel.x, this.vel.z);
    const moving = speed > 1 && this.grounded;
    if (moving) this.bobTime += dt * (7 + speed * 0.55);
    const bob = moving ? Math.sin(this.bobTime) * 0.032 * Math.min(1, speed / 8) : 0;
    const bobX = moving ? Math.cos(this.bobTime * 0.5) * 0.022 : 0;

    let shakeX = 0, shakeY = 0, shakeZ = 0;
    if (this.trauma > 0.001) {
      const t = this.trauma * this.trauma;
      shakeX = rand(1, -1) * t * 0.32;
      shakeY = rand(1, -1) * t * 0.28;
      shakeZ = rand(1, -1) * t * 0.16;
    }

    const e = this.eyePosition;
    this.camera.position.set(e.x + bobX * 0.5 + shakeX, e.y + bob + shakeY, e.z + shakeZ);
    const strafeRoll = -this.game.input.moveX * 0.022;
    const slideRoll = this.sliding ? 0.06 : 0;
    this.roll = damp(this.roll, strafeRoll + slideRoll + shakeX * 0.4, 8, dt);
    this.camera.rotation.order = 'YXZ';
    this.camera.rotation.set(this.pitch + shakeY * 0.25, this.yaw + shakeX * 0.2, this.roll);

    // dynamic FOV: speed + dash + slam
    const targetFov = this.baseFov + clamp((speed - 6) * 1.2, 0, 18) + (this.dashTime > 0 ? 10 : 0) + (this.slamming ? 8 : 0);
    this.fov = damp(this.fov, targetFov, 7, dt);
    if (Math.abs(this.camera.fov - this.fov) > 0.02) {
      this.camera.fov = this.fov;
      this.camera.updateProjectionMatrix();
    }
  }

  updateStyleAudio() {
    this.game.audio?.setIntensity(clamp(this.game.style?.rankIndex / 4 + (this.game.enemies?.aliveCount || 0) * 0.05, 0, 1));
  }

  damage(amount, from = null, knockback = 0) {
    if (!this.alive || this.iFrames > 0) return false;
    this.health -= amount;
    this.lastDamageTime = this.game.time;
    this.trauma = Math.min(1, this.trauma + 0.22 + amount * 0.004);
    this.iFrames = Math.max(this.iFrames, 0.38);
    this.game.hud?.damageFlash(Math.min(0.9, 0.2 + amount / 60));
    audio.hurt();
    if (from) {
      const d = new THREE.Vector3().subVectors(this.pos, from);
      d.y = 0;
      if (d.lengthSq() > 0.01) {
        d.normalize();
        this.vel.x += d.x * knockback;
        this.vel.z += d.z * knockback;
      }
    }
    if (this.health <= 0) {
      this.health = 0;
      this.alive = false;
      this.game.onPlayerDeath();
    }
    return true;
  }

  heal(amount) {
    this.health = Math.min(this.maxHealth, this.health + amount);
    this.game.hud?.healFlash();
  }

  addBlood(amount) {
    this.blood = Math.min(this.maxBlood, this.blood + amount);
    if (this.blood >= 20) this.game.style?.add('BLOODLUST', 4);
  }

  applyExplosionImpulse(center, radius, force, damage = 0) {
    const d = new THREE.Vector3(this.pos.x - center.x, this.pos.y + 0.9 - center.y, this.pos.z - center.z);
    const dist = d.length();
    if (dist > radius || dist < 0.001) return;
    const falloff = 1 - dist / radius;
    d.normalize();
    this.vel.x += d.x * force * falloff;
    this.vel.z += d.z * force * falloff;
    this.vel.y += Math.max(0.35, d.y) * force * falloff;
    this.vel.y = Math.min(this.vel.y, 24);
    this.trauma = Math.min(1, this.trauma + 0.2);
    if (damage > 0) this.damage(damage * falloff * 0.35, center, 0);
  }

  tryParry() {
    if (this.parryCooldown > 0 || !this.alive) return false;
    this.parryCooldown = 0.52;
    this.parryWindow = 0.24;
    this.parryFlash = 0.24;
    audio.parry();
    this.trauma = Math.min(1, this.trauma + 0.1);
    this.game.weapons?.punch();
    this.game.effects.spawnParticles(
      this.eyePosition.x, this.eyePosition.y - 0.2, this.eyePosition.z, 8,
      { color: 0xffe0a0, speed: 3, life: 0.18, gravity: 0, spread: 0.8 }
    );
    return true;
  }
}

function boxOverlap(ax0, ay0, az0, ax1, ay1, az1, c) {
  return ax0 < c.max.x && ax1 > c.min.x &&
         ay0 < c.max.y && ay1 > c.min.y &&
         az0 < c.max.z && az1 > c.min.z;
}

function approach(v, target, delta) {
  if (v < target) return Math.min(v + delta, target);
  if (v > target) return Math.max(v - delta, target);
  return v;
}
