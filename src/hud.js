import { clamp, fmtTime, fmtClock } from './utils.js';

export class HUD {
  constructor() {
    this.el = {
      hud: document.getElementById('hud'),
      healthBar: document.getElementById('health-bar'),
      healthNum: document.getElementById('health-num'),
      bloodBar: document.getElementById('blood-bar'),
      dashPips: document.querySelectorAll('#dash-pips .pip'),
      timer: document.getElementById('timer'),
      waveBanner: document.getElementById('wave-banner'),
      waveLabel: document.getElementById('wave-label'),
      waveSub: document.getElementById('wave-sub'),
      bossWrap: document.getElementById('boss-wrap'),
      bossBar: document.getElementById('boss-bar'),
      bossWarning: document.getElementById('boss-warning'),
      killCount: document.getElementById('kill-count'),
      secretCount: document.getElementById('secret-count'),
      fps: document.getElementById('fps'),
      crosshair: document.getElementById('crosshair'),
      hitmarker: document.getElementById('hitmarker'),
      stylePanel: document.getElementById('style-panel'),
      styleRank: document.getElementById('style-rank'),
      styleMeter: document.getElementById('style-meter'),
      stylePoints: document.getElementById('style-points'),
      comboMult: document.getElementById('combo-mult'),
      weaponSlot: document.getElementById('weapon-slot'),
      weaponName: document.getElementById('weapon-name'),
      weaponAmmo: document.getElementById('weapon-ammo'),
      weaponAlt: document.getElementById('weapon-alt'),
      popups: document.getElementById('style-popups'),
      messages: document.getElementById('game-messages'),
      interact: document.getElementById('interact-prompt'),
      interactText: document.getElementById('interact-text'),
      damage: document.getElementById('damage-flash'),
      bloodFlash: document.getElementById('blood-flash'),
      damageOverlay: document.getElementById('damage-flash'),
      touchControls: document.getElementById('touch-controls'),
    };
    this.hitTimer = null;
    this.waveTimer = null;
    this.dmgFade = null;
    this.lastHP = 100;
    this.fpsAccum = 0;
    this.fpsFrames = 0;
    this.bossWarnTimer = null;
    this.popupCount = 0;
  }

  setVisible(v) {
    this.el.hud.classList.toggle('hidden', !v);
  }

  setTouchVisible(v) {
    this.el.touchControls.classList.toggle('hidden', !v);
  }

  update(game) {
    const p = game.player;
    if (!p) return;
    const hpPct = clamp(p.health / p.maxHealth, 0, 1) * 100;
    this.el.healthBar.style.width = hpPct + '%';
    this.el.healthBar.classList.toggle('low', hpPct < 30);
    this.el.healthNum.textContent = Math.ceil(p.health);
    this.el.bloodBar.style.width = clamp(p.blood / p.maxBlood, 0, 1) * 100 + '%';
    this.el.dashPips[0]?.classList.toggle('ready', p.dashCooldown <= 0);
    this.el.dashPips[1]?.classList.toggle('ready', p.parryCooldown <= 0);

    this.el.timer.textContent = fmtTime(game.elapsed);
    this.el.killCount.textContent = game.kills;
    this.el.secretCount.textContent = `${game.secretsFound}/2`;

    const style = game.style;
    this.el.styleRank.textContent = style.rankName;
    this.el.styleRank.className = 'style-rank s' + style.rankIndex;
    this.el.styleMeter.style.width = (style.progress * 100) + '%';
    this.el.stylePoints.textContent = Math.floor(style.points);
    this.el.comboMult.textContent = 'x' + style.multiplier.toFixed(1);

    const w = game.weapons;
    if (w) {
      const weapon = w.current;
      this.el.weaponSlot.textContent = String(w.index + 1).padStart(2, '0');
      this.el.weaponName.textContent = weapon.displayName;
      const ammo = w.getAmmo(weapon);
      this.el.weaponAmmo.textContent = ammo === Infinity ? '∞' : (w.reloading > 0 ? 'RELOADING' : `${ammo}`);
      this.el.weaponAlt.textContent = 'ALT: ' + weapon.altName;
    }

    const speed = Math.hypot(p.vel.x, p.vel.z);
    const spread = 1 + clamp((speed - 8) / 14, 0, 0.9) + (p.grounded ? 0 : 0.16);
    this.el.crosshair.style.transform = `translate(-50%,-50%) scale(${spread.toFixed(2)})`;

    // boss bar
    if (game.boss && game.boss.alive) {
      this.el.bossWrap.classList.remove('hidden');
      this.el.bossBar.style.width = clamp(game.boss.health / game.boss.maxHealth, 0, 1) * 100 + '%';
    } else {
      this.el.bossWrap.classList.add('hidden');
    }

    if (this.waveTimer !== null) {
      this.waveTimer -= game.dt;
      if (this.waveTimer <= 0) {
        this.el.waveBanner.classList.add('hidden');
        this.waveTimer = null;
      }
    }
    if (this.bossWarnTimer !== null) {
      this.bossWarnTimer -= game.dt;
      if (this.bossWarnTimer <= 0) {
        this.el.bossWarning.classList.add('hidden');
        this.bossWarnTimer = null;
      }
    }

    // fps
    if (game.settings.showFps) {
      this.fpsAccum += game.dt;
      this.fpsFrames++;
      if (this.fpsAccum >= 0.5) {
        this.el.fps.textContent = `${Math.round(this.fpsFrames / this.fpsAccum)} FPS`;
        this.fpsAccum = 0; this.fpsFrames = 0;
      }
      this.el.fps.style.display = 'block';
    } else {
      this.el.fps.style.display = 'none';
    }
  }

  waveBanner(label, sub = 'HOSTILES INBOUND', duration = 2.6) {
    this.el.waveLabel.textContent = label;
    this.el.waveSub.textContent = sub;
    this.el.waveBanner.classList.remove('hidden');
    // retrigger CSS animation
    this.el.waveBanner.style.animation = 'none';
    void this.el.waveBanner.offsetWidth;
    this.el.waveBanner.style.animation = '';
    this.waveTimer = duration;
  }

  bossWarning() {
    this.el.bossWarning.classList.remove('hidden');
    this.bossWarnTimer = 3;
  }

  hideBossWarning() {
    this.el.bossWarning.classList.add('hidden');
    this.bossWarnTimer = null;
  }

  stylePopup(name, gain, hot) {
    const div = document.createElement('div');
    div.className = 'style-popup' + (hot ? ' hot' : '');
    div.innerHTML = `${name} <b>+${gain}</b>`;
    this.el.popups.appendChild(div);
    this.popupCount++;
    setTimeout(() => { div.remove(); this.popupCount--; }, 1150);
    while (this.el.popups.children.length > 6) this.el.popups.firstChild.remove();
  }

  rankUp(name, color) {
    this.addMessage(`${name} // STYLE RANK`, true, 2.4);
    this.el.styleRank.style.transform = 'scale(1.18)';
    setTimeout(() => { this.el.styleRank.style.transform = ''; }, 220);
  }

  rankDown() {
    this.el.styleRank.style.opacity = '0.55';
    setTimeout(() => { this.el.styleRank.style.opacity = ''; }, 220);
  }

  addMessage(text, gold = false, duration = 2.8) {
    const div = document.createElement('div');
    div.className = 'game-msg' + (gold ? ' gold' : '');
    div.textContent = text;
    div.style.animationDuration = duration + 's';
    this.el.messages.appendChild(div);
    setTimeout(() => div.remove(), duration * 1000 + 100);
    while (this.el.messages.children.length > 4) this.el.messages.firstChild.remove();
  }

  hitmarker(kill = false) {
    const hm = this.el.hitmarker;
    hm.classList.add('on');
    hm.classList.toggle('kill', kill);
    clearTimeout(this.hitTimer);
    this.hitTimer = setTimeout(() => { hm.classList.remove('on'); }, 90);
  }

  damageFlash(amount = 0.5) {
    const d = this.el.damageOverlay;
    d.style.opacity = String(amount);
    clearTimeout(this.dmgFade);
    this.dmgFade = setTimeout(() => { d.style.opacity = '0'; }, 110);
  }

  healFlash() {
    const b = this.el.bloodFlash;
    b.style.opacity = '0.45';
    clearTimeout(this._healFade);
    this._healFade = setTimeout(() => { b.style.opacity = '0'; }, 160);
  }

  showInteract(text) {
    this.el.interactText.textContent = text;
    this.el.interact.classList.remove('hidden');
  }
  hideInteract() {
    this.el.interact.classList.add('hidden');
  }

  updateResults(r) {
    const set = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = v; };
    set('res-time', fmtTime(r.time));
    set('res-kills', r.kills);
    set('res-acc', r.accuracy + '%');
    set('res-deaths', r.deaths);
    set('res-style', r.styleScore);
    set('res-secrets', `${r.secrets}/2`);
    set('res-total', r.total.toLocaleString('en-US'));
    const g = document.getElementById('grade-letter');
    g.textContent = r.grade;
    g.style.color = r.grade === 'S' ? '#fff1d6' : r.grade === 'A' ? '#e6ad4e' : r.grade === 'B' ? '#c9a06a' : r.grade === 'C' ? '#a59a8f' : '#8a5a5a';
    document.getElementById('grade-note').textContent = r.gradeLabel;
  }
}
