import * as THREE from '../vendor/three.module.js';

export const TAU = Math.PI * 2;
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const damp = (a, b, lambda, dt) => lerp(a, b, 1 - Math.exp(-lambda * dt));
export const rand = (a = 1, b = 0) => b + Math.random() * (a - b);
export const randInt = (a, b) => Math.floor(rand(b + 1, a));
export const pick = (arr) => arr[(Math.random() * arr.length) | 0];
export const sign = (v) => (v < 0 ? -1 : 1);
export const smoothstep = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
export const angleLerp = (a, b, t) => {
  let d = ((b - a + Math.PI) % TAU) - Math.PI;
  if (d < -Math.PI) d += TAU;
  return a + d * t;
};
export const fmtTime = (sec) => {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${s.toFixed(1).padStart(4, '0')}`;
};
export const fmtClock = (sec) => {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
};

export function aabbOverlap(aMin, aMax, bMin, bMax) {
  return aMin.x < bMax.x && aMax.x > bMin.x &&
         aMin.y < bMax.y && aMax.y > bMin.y &&
         aMin.z < bMax.z && aMax.z > bMin.z;
}

/** Small deterministic-ish random generator for level dressing. */
export function makeRng(seed = 1337) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

const texCache = new Map();
/** Pixel-art style procedural texture drawn on a canvas. */
export function makeTexture(key, draw, { size = 64, repeat = [1, 1], srgb = true } = {}) {
  const cacheKey = `${key}:${size}:${repeat[0]}:${repeat[1]}`;
  if (texCache.has(cacheKey)) return texCache.get(cacheKey);
  const c = document.createElement('canvas');
  c.width = size; c.height = size;
  const g = c.getContext('2d');
  draw(g, size);
  const to = new THREE.CanvasTexture(c);
  to.wrapS = to.wrapT = THREE.RepeatWrapping;
  to.repeat.set(repeat[0], repeat[1]);
  to.magFilter = THREE.NearestFilter;
  to.minFilter = THREE.NearestMipmapNearestFilter;
  to.generateMipmaps = true;
  if (srgb) to.colorSpace = THREE.SRGBColorSpace;
  texCache.set(cacheKey, to);
  return to;
}

export function noiseFill(g, size, base, variance, alpha = 0.5) {
  g.fillStyle = base; g.fillRect(0, 0, size, size);
  const img = g.getImageData(0, 0, size, size);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const n = (Math.random() - 0.5) * variance;
    d[i] = clamp(d[i] + n, 0, 255);
    d[i + 1] = clamp(d[i + 1] + n, 0, 255);
    d[i + 2] = clamp(d[i + 2] + n, 0, 255);
    d[i + 3] = alpha * 255;
  }
  g.putImageData(img, 0, 0);
}

export function speckle(g, size, count, colors, maxR = 2) {
  for (let i = 0; i < count; i++) {
    g.fillStyle = colors[(Math.random() * colors.length) | 0];
    g.fillRect((Math.random() * size) | 0, (Math.random() * size) | 0, 1 + (Math.random() * maxR) | 0, 1 + (Math.random() * maxR) | 0);
  }
}

export function setShadow(object, cast = false, receive = false) {
  object.traverse((o) => {
    if (o.isMesh) { o.castShadow = cast; o.receiveShadow = receive; }
  });
  return object;
}

export function disposeObject(obj) {
  obj.traverse((o) => {
    if (o.geometry) o.geometry.dispose();
    if (o.material) {
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      mats.forEach((m) => { for (const k in m) { if (m[k] && m[k].isTexture) m[k].dispose(); } m.dispose(); });
    }
  });
  obj.parent?.remove(obj);
}
