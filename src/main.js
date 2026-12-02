import { Game } from './game.js';
import { audio } from './audio.js';
import { settings, saveSettings, progress, resetLayout, DEFAULT_SETTINGS } from './save.js';
import { RANKS } from './style.js';

const $ = (id) => document.getElementById(id);
let game = null;
let currentPage = null;
let settingsFrom = null;
let editingLayoutFrom = null;

const WEAPON_CARDS = [
  {
    icon: '⌖', num: 'W-01', name: 'REVOLVER', variant: 'PIERCER',
    desc: 'Precision hitscan sidearm. Infinite ammo, perfect for keeping style alive between bigger tools. Headshots double damage.',
    specs: ['DAMAGE 28', 'RATE 0.28s', 'ALT — PIERCING RAILGUN'],
  },
  {
    icon: '▰', num: 'W-02', name: 'SHOTGUN', variant: 'CORE EJECT',
    desc: 'Nine-pellet close-range annihilator. Push into danger, point blank, heal from the spray. The alt lobs an explosive core.',
    specs: ['PELLETS 9', 'MAG 8', 'ALT — EXPLOSIVE CORE'],
  },
  {
    icon: '≋', num: 'W-03', name: 'NAILGUN', variant: 'OVERHEAT',
    desc: 'High-rate magnetic nail stream. Shreds heavies and fills the air with tracers. Alt dumps a twelve-nail burst.',
    specs: ['DAMAGE 9', 'MAG 55', 'ALT — 12-NAIL BURST'],
  },
  {
    icon: '➤', num: 'W-04', name: 'ROCKET LAUNCHER', variant: 'SALVO',
    desc: 'Salvaged in the prologue. Splash damage, enemy-launching, and the key to rocket jumps. Detonate the world at your feet.',
    specs: ['SPLASH 5.4m', 'MAG 4', 'ALT — DOUBLE SALVO'],
    locked: true,
  },
];

// ---------------------------------------------------------------- boot
function bootProgress(pct, text) {
  const fill = $('boot-fill');
  if (fill) fill.style.width = pct + '%';
  if (text) $('boot-status').textContent = text;
}

function startEngine() {
  bootProgress(18, 'LINKING RENDER CORE');
  requestAnimationFrame(() => {
    try {
      game = new Game($('game-canvas'));
      window.__game = game;
      window.__sanguine = {
        game,
        startGame: (intro = true) => startGame(intro),
        teleport: (x, y, z) => game.debugTeleport(x, y, z),
        arena: () => game.debugStartArena(),
        boss: () => game.debugStartBoss(),
        killAll: () => game.debugKillAll(),
        win: () => game.debugWin(),
      };
      bootProgress(64, 'FORGING THE OLD WORLD');
      applyAllSettings();
      bootProgress(86, 'ARMING THE CONDEMNED');
      setTimeout(() => {
        bootProgress(100, 'READY');
        setTimeout(() => {
          $('boot').classList.add('done');
          setTimeout(() => $('boot').remove(), 600);
          showMenu();
        }, 260);
      }, 180);
    } catch (err) {
      console.error(err);
      bootProgress(100, 'RENDER CORE FAILURE — WEBGL REQUIRED');
      $('boot-status').textContent = 'RENDER CORE FAILURE — THIS DEVICE DOES NOT SUPPORT WEBGL2';
      $('boot-status').style.color = '#ff5040';
    }
  });
}

// ---------------------------------------------------------------- menu
function showMenu() {
  hideAllPages();
  $('menu').classList.remove('hidden');
  $('hud').classList.add('hidden');
  $('pause').classList.add('hidden');
  $('death').classList.add('hidden');
  $('results').classList.add('hidden');
  $('intro-card').classList.add('hidden');
  game?.toMenu();
  refreshLevelSelect();
  refreshWeaponGrid();
}

function hideAllPages() {
  for (const p of document.querySelectorAll('.page')) p.classList.add('hidden');
  currentPage = null;
}

function showPage(name, from = null) {
  hideAllPages();
  $('menu').classList.add('hidden');
  const page = $('page-' + name);
  if (!page) return;
  page.classList.remove('hidden');
  currentPage = name;
  if (from) settingsFrom = from;
  if (name === 'settings') syncSettingsUI();
  if (name === 'levels') refreshLevelSelect();
  if (name === 'weapons') refreshWeaponGrid();
}

function backToMenu() {
  if (currentPage === 'settings' && settingsFrom === 'pause') {
    const from = settingsFrom;
    settingsFrom = null;
    hideAllPages();
    $('pause').classList.remove('hidden');
    return;
  }
  settingsFrom = null;
  showMenu();
}

function refreshLevelSelect() {
  const best = progress.best?.prologue;
  const rank = $('best-rank');
  if (rank) rank.textContent = best ? `RANK ${best.grade}` : 'RANK —';
  const time = $('best-time');
  if (time) time.textContent = best ? `BEST ${formatTime(best.time)}` : 'BEST --:--';
  const style = $('best-style');
  if (style) style.textContent = best ? `STYLE ${best.style}` : 'STYLE 0';
}

function refreshWeaponGrid() {
  const grid = $('weapon-grid');
  if (!grid) return;
  grid.innerHTML = WEAPON_CARDS.map((w) => `
    <div class="weapon-card ${w.locked ? 'locked' : ''}">
      <div class="wc-num">${w.num}</div>
      <h3>${w.name}</h3>
      <div class="wc-variant">${w.variant}</div>
      <p>${w.desc}</p>
      <div class="wc-specs">${w.specs.map((s) => `<span>${s}</span>`).join('')}</div>
      <div class="wc-icon">${w.icon}</div>
    </div>`).join('');
}

function formatTime(sec) {
  const m = Math.floor(sec / 60);
  const s = (sec % 60).toFixed(1).padStart(4, '0');
  return `${String(m).padStart(2, '0')}:${s}`;
}

// ---------------------------------------------------------------- start / transitions
function startGame(showIntro = true) {
  try {
    audio.init();
    audio.applyVolumes(settings);
    audio.resume();
  } catch {}
  hideAllPages();
  $('menu').classList.add('hidden');
  $('intro-card').classList.add('hidden');
  $('results').classList.add('hidden');
  $('death').classList.add('hidden');
  $('pause').classList.add('hidden');
  $('fade').classList.add('on');
  setTimeout(() => {
    game.startRun(showIntro);
    $('fade').classList.remove('on');
  }, 180);
  requestFullscreen();
}

function requestFullscreen() {
  const el = document.documentElement;
  if (document.fullscreenElement) return;
  const p = el.requestFullscreen?.({ navigationUI: 'hide' });
  if (p?.catch) p.catch(() => {});
}

function bindMenu() {
  document.querySelectorAll('[data-nav]').forEach((btn) => {
    btn.addEventListener('click', () => {
      audio.init(); audio.resume(); audio.click();
      const nav = btn.dataset.nav;
      if (nav === 'play') startGame(true);
      else showPage(nav);
    });
    btn.addEventListener('mouseenter', () => audio.hover());
  });
  document.querySelectorAll('[data-back]').forEach((b) => b.addEventListener('click', () => {
    audio.click();
    backToMenu();
  }));
  document.querySelector('[data-start-level]')?.addEventListener('click', () => {
    audio.click();
    startGame(true);
  });

  $('intro-go').addEventListener('click', () => {
    audio.click();
    game.begin();
    requestFullscreen();
  });

  $('pause-btn').addEventListener('click', () => { audio.click(); game.pause(); });
  $('resume-btn').addEventListener('click', () => { audio.click(); game.resume(); });
  $('pause-settings-btn').addEventListener('click', () => {
    audio.click();
    $('pause').classList.add('hidden');
    showPage('settings', 'pause');
  });
  $('restart-btn').addEventListener('click', () => {
    audio.click();
    $('pause').classList.add('hidden');
    startGame(false);
  });
  $('quit-btn').addEventListener('click', () => {
    audio.click();
    game.toMenu();
    showMenu();
  });

  $('retry-btn').addEventListener('click', () => { audio.click(); game.retry(); });
  $('death-quit').addEventListener('click', () => {
    audio.click();
    game.toMenu();
    showMenu();
  });

  $('res-retry').addEventListener('click', () => { audio.click(); startGame(true); });
  $('res-next').addEventListener('click', () => {
    audio.click();
    game.toMenu();
    $('results').classList.add('hidden');
    showMenu();
    showPage('levels');
  });
  $('res-menu').addEventListener('click', () => {
    audio.click();
    game.toMenu();
    showMenu();
  });

  $('edit-layout-btn').addEventListener('click', () => startLayoutEdit('settings'));
  $('edit-layout-pause').addEventListener('click', () => startLayoutEdit('pause'));
  $('reset-layout-btn').addEventListener('click', () => {
    audio.click();
    resetLayout();
    game?.input.applyLayout();
  });

  window.addEventListener('keydown', (e) => {
    if (e.code !== 'Escape') return;
    e.preventDefault();
    if (currentPage) { backToMenu(); return; }
    if (game.state === 'playing') game.pause();
    else if (game.state === 'paused') game.resume();
  });
}

function startLayoutEdit(from) {
  audio.click();
  editingLayoutFrom = from;
  if (from === 'pause') $('pause').classList.add('hidden');
  if (from === 'settings') {
    hideAllPages();
    $('menu').classList.add('hidden');
  }
  game.hud.setVisible(true);
  game.input.enterLayoutEditor(() => {
    game.input.setEnabled(game.state === 'playing');
    if (editingLayoutFrom === 'pause') {
      $('pause').classList.remove('hidden');
    } else {
      showPage('settings', game.state === 'paused' ? 'pause' : null);
    }
    if (game.state === 'menu') game.hud.setVisible(false);
    editingLayoutFrom = null;
  });
}

// ---------------------------------------------------------------- settings
function applyAllSettings() {
  applyThemeSettings();
  if (game) {
    game.world.setQuality(settings);
    game.effects.setQuality(settings);
    game.applyQuality();
    audio.applyVolumes(settings);
  }
  const scan = $('scanlines');
  if (scan) scan.style.display = settings.scanlines ? 'block' : 'none';
  syncSettingsUI();
}

function applyThemeSettings() {
  document.documentElement.style.setProperty('--btn-size', String(settings.buttonSize));
  document.documentElement.style.setProperty('--btn-opacity', String(settings.buttonOpacity));
  document.body.classList.toggle('mirror-controls', !!settings.mirror);
}

function syncSettingsUI() {
  const setRange = (id, out, val, transform = v => v) => {
    const el = $(id); if (!el) return;
    el.value = val;
    const o = $(out); if (o) o.textContent = transform(val);
  };
  setRange('set-sensitivity', 'out-sensitivity', Math.round(settings.sensitivity * 100), v => v + '%');
  setRange('set-distance', 'out-distance', settings.viewDistance, v => v + 'm');
  setRange('set-particles', 'out-particles', Math.round(settings.particles * 100), v => v + '%');
  setRange('set-buttonsize', 'out-buttonsize', Math.round(settings.buttonSize * 100), v => v + '%');
  setRange('set-buttonopacity', 'out-buttonopacity', Math.round(settings.buttonOpacity * 100), v => v + '%');
  setRange('set-volume', 'out-volume', Math.round(settings.volume * 100), v => v + '%');
  setRange('set-music', 'out-music', Math.round(settings.music * 100), v => v + '%');
  setRange('set-sfx', 'out-sfx', Math.round(settings.sfx * 100), v => v + '%');
  const q = $('set-quality'); if (q) q.value = settings.quality;
  const f = $('set-fps'); if (f) f.value = String(settings.fpsLimit);
  const checks = {
    'set-scanlines': settings.scanlines, 'set-showfps': settings.showFps,
    'set-inverty': settings.invertY, 'set-invertx': settings.invertX, 'set-mirror': settings.mirror,
  };
  for (const [id, val] of Object.entries(checks)) { const el = $(id); if (el) el.checked = val; }
}

function bindSettings() {
  const bindRange = (id, key, parse = Number, apply = null) => {
    const el = $(id);
    if (!el) return;
    el.addEventListener('input', () => {
      settings[key] = parse(el.value);
      saveSettings();
      if (apply) apply();
      syncSettingsUI();
      applyThemeSettings();
      if (game) game.fpsLimit = settings.fpsLimit || 0;
    });
  };
  bindRange('set-sensitivity', 'sensitivity', v => Number(v) / 100);
  bindRange('set-distance', 'viewDistance', v => Number(v));
  bindRange('set-particles', 'particles', v => Number(v) / 100, () => game?.effects.setQuality(settings));
  bindRange('set-buttonsize', 'buttonSize', v => Number(v) / 100);
  bindRange('set-buttonopacity', 'buttonOpacity', v => Number(v) / 100);
  bindRange('set-volume', 'volume', v => Number(v) / 100, () => audio.applyVolumes(settings));
  bindRange('set-music', 'music', v => Number(v) / 100, () => audio.applyVolumes(settings));
  bindRange('set-sfx', 'sfx', v => Number(v) / 100, () => audio.applyVolumes(settings));

  $('set-quality').addEventListener('change', (e) => {
    settings.quality = e.target.value; saveSettings(); game?.applyQuality(); audio.click();
  });
  $('set-fps').addEventListener('change', (e) => {
    settings.fpsLimit = Number(e.target.value); saveSettings(); game.fpsLimit = settings.fpsLimit; audio.click();
  });
  for (const [id, key] of [
    ['set-scanlines', 'scanlines'], ['set-showfps', 'showFps'],
    ['set-inverty', 'invertY'], ['set-invertx', 'invertX'], ['set-mirror', 'mirror'],
  ]) {
    $(id).addEventListener('change', (e) => {
      settings[key] = e.target.checked;
      saveSettings();
      applyAllSettings();
      audio.click();
    });
  }
  for (const el of document.querySelectorAll('.menu-btn, .small-btn, .back-btn')) {
    el.addEventListener('mouseenter', () => audio.hover());
    el.addEventListener('click', () => audio.click());
  }
}

// ---------------------------------------------------------------- ignite
document.addEventListener('DOMContentLoaded', () => {
  bindMenu();
  bindSettings();
  bootProgress(8, 'WAKING THE ENGINE');
  startEngine();
  // unlock/resume audio on the first gesture
  const unlock = () => {
    audio.init(); audio.resume(); audio.applyVolumes(settings);
    window.removeEventListener('pointerdown', unlock);
  };
  window.addEventListener('pointerdown', unlock);
});
