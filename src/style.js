import { clamp } from './utils.js';
import { audio } from './audio.js';

export const RANKS = [
  { name: 'DESTRUCTIVE', min: 0, color: '#a59a8f' },
  { name: 'CHAOTIC', min: 100, color: '#d9c9a9' },
  { name: 'BRUTAL', min: 250, color: '#e6ad4e' },
  { name: 'ANARCHIC', min: 460, color: '#ff7b3d' },
  { name: 'SUPREME', min: 740, color: '#ff3b46' },
];

export class StyleSystem {
  constructor(game) {
    this.game = game;
    this.reset();
  }

  reset() {
    this.points = 0;
    this.total = 0;
    this.maxPoints = 0;
    this.rankIndex = 0;
    this.combo = 0;
    this.comboTimer = 0;
    this.idle = 0;
    this.maxRank = 0;
    this.events = [];
    this.lastEvent = '';
  }

  get rank() { return RANKS[this.rankIndex]; }
  get rankName() { return this.rank.name; }
  get multiplier() { return 1 + Math.min(this.combo, 20) * 0.05; }
  get progress() {
    const cur = RANKS[this.rankIndex];
    const next = RANKS[this.rankIndex + 1];
    if (!next) return 1;
    return clamp((this.points - cur.min) / (next.min - cur.min), 0, 1);
  }

  add(name, base = 10, opts = {}) {
    if (!this.game.running && !opts.force) return;
    const mult = this.multiplier;
    const gain = Math.round(base * mult);
    this.points += gain;
    this.total += gain;
    this.maxPoints = Math.max(this.maxPoints, this.points);
    this.combo++;
    this.comboTimer = 3.2;
    this.idle = 0;
    this.lastEvent = name;
    this.events.push(name);

    if (this.game.hud) this.game.hud.stylePopup(name, gain, opts.hot || false);

    let newRank = 0;
    for (let i = RANKS.length - 1; i >= 0; i--) {
      if (this.points >= RANKS[i].min) { newRank = i; break; }
    }
    if (newRank > this.rankIndex) {
      this.rankIndex = newRank;
      this.maxRank = Math.max(this.maxRank, newRank);
      this.game.hud?.rankUp(RANKS[newRank].name, RANKS[newRank].color);
      audio.rankup();
      this.game.player.trauma = Math.min(1, this.game.player.trauma + 0.12);
    }
  }

  update(dt) {
    this.comboTimer = Math.max(0, this.comboTimer - dt);
    if (this.comboTimer <= 0 && this.combo > 0) this.combo = 0;
    this.idle += dt;
    if (this.idle > 2.4) {
      const decay = 18 + this.rankIndex * 8;
      this.points = Math.max(0, this.points - decay * dt);
      let newRank = 0;
      for (let i = RANKS.length - 1; i >= 0; i--) {
        if (this.points >= RANKS[i].min) { newRank = i; break; }
      }
      if (newRank < this.rankIndex) {
        this.rankIndex = newRank;
        this.game.hud?.rankDown();
      }
    }
  }

  gradeFor(totalScore, time, deaths) {
    if (totalScore >= 4200 && deaths === 0) return 'S';
    if (totalScore >= 3000) return 'A';
    if (totalScore >= 2100) return 'B';
    if (totalScore >= 1300) return 'C';
    return 'D';
  }
}
