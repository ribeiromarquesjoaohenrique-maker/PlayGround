import * as THREE from '../vendor/three.module.js';
import { rand, clamp, pick } from './utils.js';

const MAX_PARTICLES = 700;
const _c = new THREE.Color();

/** Pooled particles, tracers, explosions, decals and light flashes. */
export class Effects {
  constructor(scene, settings) {
    this.scene = scene;
    this.settings = settings;
    this.particleScale = settings.particles ?? 1;

    // ---------------------------------------------------- particles
    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array(MAX_PARTICLES * 3);
    const col = new Float32Array(MAX_PARTICLES * 3);
    for (let i = 0; i < MAX_PARTICLES; i++) pos[i * 3 + 1] = -9999;
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const mat = new THREE.PointsMaterial({
      size: 0.16, vertexColors: true, transparent: true, opacity: 0.95,
      depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true,
    });
    this.points = new THREE.Points(geo, mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = 3;
    scene.add(this.points);
    this.parts = [];
    for (let i = 0; i < MAX_PARTICLES; i++) {
      this.parts.push({ alive: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 0, max: 1, drag: 2, grav: 14, color: new THREE.Color(), size: 1 });
    }
    this.partCursor = 0;
    this.positions = pos;
    this.colors = col;
    this.dirty = true;

    // ---------------------------------------------------- tracers
    this.tracers = [];
    for (let i = 0; i < 30; i++) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3));
      const m = new THREE.LineBasicMaterial({ color: 0xffd6a0, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
      const line = new THREE.Line(g, m);
      line.frustumCulled = false;
      line.visible = false;
      scene.add(line);
      this.tracers.push({ line, life: 0, max: 0.08 });
    }
    this.tracerCursor = 0;

    // ---------------------------------------------------- explosion shells
    this.booms = [];
    for (let i = 0; i < 8; i++) {
      const mesh = new THREE.Mesh(
        new THREE.IcosahedronGeometry(1, 2),
        new THREE.MeshBasicMaterial({ color: 0xffb060, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false })
      );
      mesh.visible = false;
      mesh.frustumCulled = false;
      scene.add(mesh);
      this.booms.push({ mesh, life: 0, max: 0.3, radius: 3 });
    }

    // ---------------------------------------------------- pooled flash lights
    this.flashes = [];
    for (let i = 0; i < 3; i++) {
      const l = new THREE.PointLight(0xffa050, 0, 16, 2);
      scene.add(l);
      this.flashes.push({ light: l, life: 0, max: 0.1 });
    }

    // ---------------------------------------------------- blood decals
    const decalCanvas = document.createElement('canvas');
    decalCanvas.width = decalCanvas.height = 64;
    const dg = decalCanvas.getContext('2d');
    dg.clearRect(0, 0, 64, 64);
    for (let i = 0; i < 26; i++) {
      const r = rand(14, 4);
      dg.fillStyle = `rgba(${rand(90, 45) | 0},${rand(8, 2) | 0},${rand(12, 4) | 0},${rand(0.9, 0.4)})`;
      dg.beginPath();
      dg.arc(rand(50, 14), rand(50, 14), r, 0, Math.PI * 2);
      dg.fill();
    }
    const decalTex = new THREE.CanvasTexture(decalCanvas);
    decalTex.colorSpace = THREE.SRGBColorSpace;
    this.decals = [];
    for (let i = 0; i < 34; i++) {
      const mat = new THREE.MeshBasicMaterial({ map: decalTex, transparent: true, opacity: 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
      const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat);
      m.rotation.x = -Math.PI / 2;
      m.visible = false;
      scene.add(m);
      this.decals.push({ mesh: m, life: 0, max: 14 });
    }
    this.decalCursor = 0;

    // ambient dust
    this.dust = this.createDust();
    scene.add(this.dust);
  }

  createDust() {
    const n = 220;
    const g = new THREE.BufferGeometry();
    const p = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      p[i * 3] = rand(80, -80);
      p[i * 3 + 1] = rand(24, 0.2);
      p[i * 3 + 2] = rand(40, -170);
    }
    g.setAttribute('position', new THREE.BufferAttribute(p, 3));
    const m = new THREE.PointsMaterial({ color: 0xc08a60, size: 0.07, transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending });
    const pts = new THREE.Points(g, m);
    pts.frustumCulled = false;
    return pts;
  }

  setQuality(settings) {
    this.particleScale = settings.particles ?? 1;
    this.points.visible = this.particleScale > 0.01;
  }

  // ------------------------------------------------------------ spawn APIs
  spawnParticles(x, y, z, count, opts = {}) {
    count = Math.max(0, Math.round(count * this.particleScale));
    if (this.particleScale <= 0.01) return;
    const {
      color = 0xffb060, speed = 5, spread = 0.7, life = 0.5, gravity = 18, drag = 2,
      dir = null, size = 1, colors = null,
    } = opts;
    for (let i = 0; i < count; i++) {
      const idx = this.partCursor = (this.partCursor + 1) % MAX_PARTICLES;
      const p = this.parts[idx];
      p.alive = true;
      p.x = x; p.y = y; p.z = z;
      let vx = rand(speed, -speed) * spread;
      let vy = rand(speed, -speed) * spread + (opts.up || 0);
      let vz = rand(speed, -speed) * spread;
      if (dir) {
        vx = dir.x * speed + rand(speed * 0.6, -speed * 0.6);
        vy = dir.y * speed + rand(speed * 0.6, -speed * 0.6);
        vz = dir.z * speed + rand(speed * 0.6, -speed * 0.6);
      }
      p.vx = vx; p.vy = vy; p.vz = vz;
      p.life = p.max = life * rand(1.35, 0.6);
      p.grav = gravity; p.drag = drag; p.size = size;
      p.color.set(colors ? pick(colors) : color);
      this.positions[idx * 3] = x;
      this.positions[idx * 3 + 1] = y;
      this.positions[idx * 3 + 2] = z;
      this.colors[idx * 3] = p.color.r;
      this.colors[idx * 3 + 1] = p.color.g;
      this.colors[idx * 3 + 2] = p.color.b;
    }
    this.dirty = true;
  }

  blood(pos, dir, amount = 10, big = false) {
    this.spawnParticles(pos.x, pos.y, pos.z, amount, {
      colors: big ? [0x8a0410, 0xd01822, 0x5c020a] : [0xa40613, 0xe02330, 0x6d040c],
      speed: big ? 7 : 5,
      life: big ? 0.85 : 0.6,
      gravity: 22,
      dir,
      spread: big ? 0.7 : 0.55,
    });
    if (big) {
      this.spawnParticles(pos.x, pos.y, pos.z, 7, {
        colors: [0x3a0308, 0x5a040c], speed: 3, life: 1.1, gravity: 9, spread: 0.9,
      });
    }
  }

  sparks(pos, dir, count = 10, color = 0xffc070) {
    this.spawnParticles(pos.x, pos.y, pos.z, count, {
      color, speed: 8, life: 0.3, gravity: 12, dir, spread: 0.5,
    });
  }

  muzzle(pos, dir, color = 0xffb060) {
    this.spawnParticles(pos.x, pos.y, pos.z, 6, {
      color, speed: 6, life: 0.1, gravity: 0, dir, spread: 0.7,
    });
    this.flash(pos, color, 6, 0.06);
  }

  impact(pos, normal) {
    this.spawnParticles(pos.x, pos.y, pos.z, 6, {
      color: 0xffd9a0, speed: 5, life: 0.28, gravity: 16, dir: normal, spread: 0.6,
    });
  }

  tracer(from, to, color = 0xffd0a0) {
    const t = this.tracers[this.tracerCursor = (this.tracerCursor + 1) % this.tracers.length];
    const arr = t.line.geometry.attributes.position.array;
    arr[0] = from.x; arr[1] = from.y; arr[2] = from.z;
    arr[3] = to.x; arr[4] = to.y; arr[5] = to.z;
    t.line.geometry.attributes.position.needsUpdate = true;
    t.line.material.color.set(color);
    t.line.material.opacity = 0.9;
    t.line.visible = true;
    t.life = t.max;
  }

  explosion(pos, radius = 3, color = 0xffa050) {
    const b = this.booms.find((x) => x.life <= 0) || this.booms[0];
    b.mesh.position.copy(pos);
    b.mesh.scale.setScalar(0.35);
    b.mesh.material.color.set(color);
    b.mesh.material.opacity = 0.9;
    b.mesh.visible = true;
    b.life = b.max = 0.3;
    b.radius = radius;
    this.flash(pos, color, 28, 0.16);
    this.spawnParticles(pos.x, pos.y, pos.z, 24, {
      colors: [color, 0xffe0a0, 0xff5a20, 0x5a2208],
      speed: radius * 4.2, life: 0.55, gravity: 10, spread: 1,
    });
    this.spawnParticles(pos.x, pos.y, pos.z, 12, {
      colors: [0x2a1d18, 0x4a3228], speed: radius * 2, life: 1, gravity: 3, spread: 1,
    });
  }

  flash(pos, color = 0xffb060, intensity = 14, life = 0.08) {
    const f = this.flashes.find((x) => x.life <= 0) || this.flashes[0];
    f.light.position.copy(pos);
    f.light.color.set(color);
    f.light.intensity = intensity;
    f.life = f.max = life;
  }

  decal(pos, normal) {
    const d = this.decals[this.decalCursor = (this.decalCursor + 1) % this.decals.length];
    d.mesh.position.copy(pos);
    d.mesh.position.y += 0.015;
    d.mesh.rotation.z = rand(Math.PI * 2);
    const s = rand(1.6, 0.7);
    d.mesh.scale.set(s, s, s);
    d.mesh.material.opacity = 0.8;
    d.mesh.visible = true;
    d.life = d.max = 16;
  }

  update(dt) {
    // particles
    let changed = this.dirty;
    this.dirty = false;
    for (let i = 0; i < MAX_PARTICLES; i++) {
      const p = this.parts[i];
      if (!p.alive) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.alive = false;
        this.positions[i * 3 + 1] = -9999;
        changed = true;
        continue;
      }
      p.vy -= p.grav * dt;
      const dr = Math.max(0, 1 - p.drag * dt);
      p.vx *= dr; p.vz *= dr;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      if (p.y < 0.04) { p.y = 0.04; p.vy *= -0.25; p.vx *= 0.6; p.vz *= 0.6; }
      this.positions[i * 3] = p.x;
      this.positions[i * 3 + 1] = p.y;
      this.positions[i * 3 + 2] = p.z;
      changed = true;
    }
    if (changed) {
      this.points.geometry.attributes.position.needsUpdate = true;
      this.points.geometry.attributes.color.needsUpdate = true;
    }
    // tracers
    for (const t of this.tracers) {
      if (t.life > 0) {
        t.life -= dt;
        t.line.material.opacity = Math.max(0, t.life / t.max) * 0.9;
        if (t.life <= 0) t.line.visible = false;
      }
    }
    // booms
    for (const b of this.booms) {
      if (b.life > 0) {
        b.life -= dt;
        const k = 1 - b.life / b.max;
        b.mesh.scale.setScalar(0.35 + k * b.radius);
        b.mesh.material.opacity = (1 - k) * 0.8;
        if (b.life <= 0) b.mesh.visible = false;
      }
    }
    // flashes
    for (const f of this.flashes) {
      if (f.life > 0) {
        f.life -= dt;
        f.light.intensity *= Math.max(0, 1 - dt * 14);
        if (f.life <= 0) f.light.intensity = 0;
      }
    }
    // decals
    for (const d of this.decals) {
      if (d.life > 0) {
        d.life -= dt;
        d.mesh.material.opacity = clamp(d.life / 3, 0, 1) * 0.75;
        if (d.life <= 0) d.mesh.visible = false;
      }
    }
    // dust drift
    if (this.dust) {
      const arr = this.dust.geometry.attributes.position.array;
      for (let i = 0; i < arr.length; i += 3) {
        arr[i + 1] += dt * 0.18;
        arr[i] += Math.sin(arr[i + 1] * 0.5 + i) * dt * 0.05;
        if (arr[i + 1] > 25) arr[i + 1] = 0;
      }
      this.dust.geometry.attributes.position.needsUpdate = true;
    }
  }
}
