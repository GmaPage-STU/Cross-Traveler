import { GAME_DATA, CRYSTAL_CATALOG, CRYSTAL_COUNTERS, STATUS_META, BESTIARY_CATALOG } from './gameData.js';
import { hooks } from '../core/hooks.js';
export const GAME_RULES = GAME_DATA.rules;

export const PIXEL_ICONS = {
  // 物理武器弱點
  sword: `<svg viewBox="0 0 12 12" shape-rendering="crispEdges"><rect x="8" y="1" width="3" height="2" fill="#ffffff"/><rect x="7" y="2" width="3" height="2" fill="#eceff1"/><rect x="6" y="3" width="3" height="2" fill="#cfd8dc"/><rect x="5" y="4" width="3" height="2" fill="#eceff1"/><rect x="4" y="5" width="3" height="2" fill="#b0bec5"/><rect x="2" y="6" width="5" height="2" fill="#ffd54f"/><rect x="4" y="8" width="2" height="2" fill="#ffd54f"/><rect x="2" y="8" width="2" height="2" fill="#8d6e63"/><rect x="1" y="9" width="2" height="2" fill="#5d4037"/></svg>`,
  axe: `<svg viewBox="0 0 12 12" shape-rendering="crispEdges"><rect x="5" y="2" width="2" height="9" fill="#8d6e63"/><rect x="2" y="2" width="3" height="5" fill="#90a4ae"/><rect x="1" y="3" width="2" height="3" fill="#eceff1"/><rect x="7" y="2" width="3" height="5" fill="#90a4ae"/><rect x="9" y="3" width="2" height="3" fill="#eceff1"/><rect x="5" y="1" width="2" height="2" fill="#ffd54f"/></svg>`,
  bow: `<svg viewBox="0 0 12 12" shape-rendering="crispEdges"><rect x="3" y="1" width="2" height="2" fill="#8d6e63"/><rect x="2" y="3" width="2" height="6" fill="#a1887f"/><rect x="3" y="9" width="2" height="2" fill="#8d6e63"/><rect x="5" y="2" width="1" height="8" fill="#e0e0e0"/><rect x="3" y="5" width="7" height="2" fill="#69f0ae"/><rect x="9" y="4" width="2" height="4" fill="#ffffff"/></svg>`,
  staff: `<svg viewBox="0 0 12 12" shape-rendering="crispEdges"><rect x="5" y="5" width="2" height="6" fill="#90a4ae"/><rect x="4" y="1" width="4" height="4" fill="#0288d1"/><rect x="3" y="2" width="6" height="2" fill="#29b6f6"/><rect x="5" y="2" width="2" height="2" fill="#e1f5fe"/><rect x="4" y="5" width="4" height="1" fill="#ffd54f"/></svg>`,

  // 魔力四屬性 (地 / 水 / 火 / 風)
  earth: `<svg viewBox="0 0 12 12" shape-rendering="crispEdges"><rect x="4" y="1" width="4" height="2" fill="#81c784"/><rect x="2" y="3" width="8" height="4" fill="#43a047"/><rect x="3" y="7" width="6" height="3" fill="#2e7d32"/><rect x="5" y="10" width="2" height="1" fill="#1b5e20"/><rect x="4" y="3" width="2" height="2" fill="#c8e6c9"/></svg>`,
  water: `<svg viewBox="0 0 12 12" shape-rendering="crispEdges"><rect x="5" y="1" width="2" height="2" fill="#b3e5fc"/><rect x="4" y="3" width="4" height="2" fill="#4fc3f7"/><rect x="3" y="5" width="6" height="4" fill="#0288d1"/><rect x="4" y="9" width="4" height="2" fill="#01579b"/><rect x="4" y="5" width="2" height="2" fill="#e1f5fe"/></svg>`,
  fire: `<svg viewBox="0 0 12 12" shape-rendering="crispEdges"><rect x="5" y="1" width="2" height="2" fill="#ff5722"/><rect x="4" y="3" width="4" height="3" fill="#ff7043"/><rect x="2" y="5" width="8" height="4" fill="#e64a19"/><rect x="3" y="9" width="6" height="2" fill="#bf360c"/><rect x="4" y="6" width="4" height="3" fill="#ffca28"/><rect x="5" y="7" width="2" height="2" fill="#fff9c4"/></svg>`,
  wind: `<svg viewBox="0 0 12 12" shape-rendering="crispEdges"><rect x="2" y="3" width="7" height="2" fill="#80deea"/><rect x="8" y="2" width="2" height="2" fill="#e0f7fa"/><rect x="1" y="6" width="9" height="2" fill="#4dd0e1"/><rect x="9" y="7" width="2" height="2" fill="#b2ebf2"/><rect x="3" y="9" width="5" height="2" fill="#26c6da"/></svg>`,

  // 輔助、防禦與封印卡
  heal: `<svg viewBox="0 0 12 12" shape-rendering="crispEdges"><rect x="4" y="1" width="4" height="10" fill="#00c853"/><rect x="1" y="4" width="10" height="4" fill="#00c853"/><rect x="5" y="2" width="2" height="8" fill="#b9f6ca"/><rect x="2" y="5" width="8" height="2" fill="#b9f6ca"/><rect x="5" y="5" width="2" height="2" fill="#ffffff"/></svg>`,
  buff: `<svg viewBox="0 0 12 12" shape-rendering="crispEdges"><rect x="5" y="1" width="2" height="2" fill="#fff59d"/><rect x="3" y="3" width="6" height="2" fill="#ffd54f"/><rect x="2" y="5" width="8" height="2" fill="#ffb300"/><rect x="4" y="7" width="4" height="4" fill="#ff8f00"/></svg>`,
  guard: `<svg viewBox="0 0 12 12" shape-rendering="crispEdges"><rect x="2" y="1" width="8" height="2" fill="#ffd54f"/><rect x="2" y="3" width="8" height="5" fill="#546e7a"/><rect x="3" y="8" width="6" height="2" fill="#455a64"/><rect x="5" y="10" width="2" height="1" fill="#37474f"/><rect x="5" y="3" width="2" height="6" fill="#ffd54f"/><rect x="3" y="5" width="6" height="1" fill="#cfd8dc"/></svg>`,
  seal: `<svg viewBox="0 0 12 12" shape-rendering="crispEdges"><rect x="2" y="1" width="8" height="10" fill="#ffd54f"/><rect x="3" y="2" width="6" height="8" fill="#4a148c"/><rect x="5" y="3" width="2" height="6" fill="#e040fb"/><rect x="4" y="5" width="4" height="2" fill="#e040fb"/><rect x="5" y="5" width="2" height="2" fill="#ffffff"/></svg>`,

  // 戰鬥消耗品
  potion: `<svg viewBox="0 0 12 12" shape-rendering="crispEdges"><rect x="5" y="1" width="2" height="2" fill="#a1887f"/><rect x="4" y="3" width="4" height="1" fill="#cfd8dc"/><rect x="3" y="4" width="6" height="6" fill="#e53935"/><rect x="2" y="5" width="8" height="4" fill="#ef5350"/><rect x="4" y="10" width="4" height="1" fill="#b71c1c"/><rect x="4" y="5" width="2" height="2" fill="#ffcdd2"/></svg>`,
  bread: `<svg viewBox="0 0 12 12" shape-rendering="crispEdges"><rect x="2" y="4" width="8" height="5" fill="#d4914a"/><rect x="1" y="5" width="10" height="3" fill="#e0a458"/><rect x="3" y="3" width="6" height="2" fill="#f2c47d"/><rect x="4" y="5" width="1" height="2" fill="#8d5524"/><rect x="7" y="5" width="1" height="2" fill="#8d5524"/></svg>`,
  herb: `<svg viewBox="0 0 12 12" shape-rendering="crispEdges"><rect x="5" y="2" width="2" height="4" fill="#69f0ae"/><rect x="2" y="4" width="3" height="3" fill="#43a047"/><rect x="7" y="4" width="3" height="3" fill="#43a047"/><rect x="4" y="6" width="4" height="2" fill="#2e7d32"/><rect x="5" y="8" width="2" height="3" fill="#1b5e20"/></svg>`,

  // 經典異常狀態
  poison: `<svg viewBox="0 0 12 12" shape-rendering="crispEdges"><rect x="4" y="1" width="4" height="2" fill="#e040fb"/><rect x="2" y="3" width="8" height="5" fill="#8e24aa"/><rect x="3" y="8" width="6" height="2" fill="#6a1b9a"/><rect x="3" y="4" width="2" height="2" fill="#fff59d"/><rect x="7" y="4" width="2" height="2" fill="#fff59d"/><rect x="5" y="7" width="2" height="1" fill="#f3e5f5"/></svg>`,
  petrify: `<svg viewBox="0 0 12 12" shape-rendering="crispEdges"><rect x="2" y="2" width="8" height="8" fill="#78909c"/><rect x="3" y="1" width="6" height="2" fill="#b0bec5"/><rect x="1" y="4" width="2" height="5" fill="#546e7a"/><rect x="9" y="4" width="2" height="5" fill="#546e7a"/><rect x="4" y="4" width="1" height="3" fill="#263238"/><rect x="5" y="6" width="2" height="2" fill="#263238"/></svg>`,
  confuse: `<svg viewBox="0 0 12 12" shape-rendering="crispEdges"><rect x="3" y="2" width="6" height="2" fill="#ff80ab"/><rect x="8" y="4" width="2" height="4" fill="#ff4081"/><rect x="3" y="8" width="5" height="2" fill="#ff80ab"/><rect x="2" y="4" width="2" height="4" fill="#ffd54f"/><rect x="5" y="5" width="2" height="2" fill="#fff59d"/></svg>`
};

export function getPixelIcon(key) {
  const svg = PIXEL_ICONS[key] || PIXEL_ICONS.sword;
  return `<span class="skill-icon-wrap">${svg}</span>`;
}


export class SoundFX {
  constructor() {
    this.enabled = true;
    this.ctx = null;
  }

  ensureContext() {
    if (!this.enabled) return null;
    try {
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (AudioCtx) this.ctx = new AudioCtx();
      }
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    } catch (e) {
      return null;
    }
  }

  tone(freqStart, freqEnd, duration = 0.14, type = 'square', gainVal = 0.08, delay = 0) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    try {
      const now = ctx.currentTime + delay;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(Math.max(20, freqStart), now);
      if (freqEnd && freqEnd !== freqStart) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + duration);
      }
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(gainVal, now + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + duration + 0.02);
    } catch (e) {}
  }

  noise(duration = 0.18, gainVal = 0.07, filterFreq = 1200, delay = 0) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    try {
      const now = ctx.currentTime + delay;
      const sampleCount = Math.max(1, Math.floor(ctx.sampleRate * duration));
      const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < sampleCount; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      const src = ctx.createBufferSource();
      src.buffer = buffer;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(filterFreq, now);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(gainVal, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

      src.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      src.start(now);
      src.stop(now + duration + 0.02);
    } catch (e) {}
  }

  play(name = 'ui') {
    if (!this.enabled) return;
    switch (name) {
      case 'ui':
        this.tone(660, 880, 0.06, 'square', 0.045);
        break;
      case 'step':
        this.noise(0.045, 0.025, 650);
        break;
      case 'hit':
      case 'slash_combo':
        this.noise(0.11, 0.08, 1600);
        this.tone(320, 95, 0.12, 'sawtooth', 0.07);
        break;
      case 'qiankun':
        this.noise(0.24, 0.11, 520);
        this.tone(190, 52, 0.28, 'sawtooth', 0.11);
        this.tone(420, 120, 0.18, 'square', 0.07, 0.04);
        break;
      case 'flame_slash':
        this.noise(0.22, 0.09, 900);
        this.tone(260, 540, 0.14, 'sawtooth', 0.07);
        this.tone(480, 140, 0.18, 'square', 0.06, 0.06);
        break;
      case 'frost':
        this.tone(980, 1480, 0.09, 'triangle', 0.06);
        this.tone(1320, 760, 0.16, 'sine', 0.06, 0.06);
        break;
      case 'wind_blade':
        this.noise(0.2, 0.08, 2200);
        this.tone(720, 1180, 0.15, 'triangle', 0.05);
        break;
      case 'multishot':
        this.tone(780, 420, 0.08, 'square', 0.055);
        this.tone(860, 460, 0.08, 'square', 0.055, 0.06);
        this.tone(940, 500, 0.09, 'square', 0.055, 0.12);
        break;
      case 'meteor':
        this.tone(520, 110, 0.25, 'sawtooth', 0.08);
        this.noise(0.32, 0.12, 420, 0.16);
        this.tone(140, 42, 0.34, 'square', 0.11, 0.16);
        break;
      case 'heal':
      case 'item_use':
        this.tone(523.25, 523.25, 0.1, 'triangle', 0.07, 0);
        this.tone(659.25, 659.25, 0.1, 'triangle', 0.07, 0.07);
        this.tone(783.99, 1046.5, 0.22, 'triangle', 0.08, 0.14);
        break;
      case 'status_cure':
        this.tone(587.33, 880, 0.12, 'sine', 0.07, 0);
        this.tone(880, 1174.66, 0.18, 'triangle', 0.07, 0.09);
        break;
      case 'boost':
        this.tone(440, 660, 0.09, 'square', 0.06, 0);
        this.tone(660, 990, 0.14, 'square', 0.07, 0.06);
        break;
      case 'break_shatter':
        this.noise(0.26, 0.12, 1900);
        this.tone(620, 140, 0.24, 'sawtooth', 0.1);
        this.tone(310, 75, 0.28, 'square', 0.09, 0.05);
        break;
      case 'interrupt':
        this.tone(523.25, 783.99, 0.1, 'square', 0.08, 0);
        this.tone(783.99, 1046.5, 0.12, 'square', 0.08, 0.08);
        this.tone(1046.5, 1318.5, 0.2, 'square', 0.09, 0.16);
        break;
      case 'charge':
        this.tone(110, 260, 0.36, 'sawtooth', 0.09);
        this.tone(165, 390, 0.36, 'triangle', 0.07, 0.05);
        break;
      case 'sandstorm_ult':
        this.noise(0.45, 0.13, 750);
        this.tone(180, 55, 0.42, 'sawtooth', 0.11);
        break;
      case 'seal_card':
        this.tone(680, 1020, 0.14, 'triangle', 0.07);
        this.tone(920, 1240, 0.16, 'sine', 0.06, 0.08);
        break;
      case 'seal_tick':
        this.tone(740, 880, 0.08, 'triangle', 0.07);
        break;
      case 'seal_success':
        this.tone(523.25, 523.25, 0.1, 'square', 0.07, 0);
        this.tone(659.25, 659.25, 0.1, 'square', 0.07, 0.09);
        this.tone(783.99, 783.99, 0.1, 'square', 0.07, 0.18);
        this.tone(1046.5, 1046.5, 0.28, 'square', 0.08, 0.27);
        break;
      case 'seal_fail':
        this.tone(330, 220, 0.14, 'sawtooth', 0.07, 0);
        this.tone(240, 150, 0.2, 'sawtooth', 0.07, 0.11);
        break;
      case 'status_poison':
        this.tone(280, 190, 0.16, 'sawtooth', 0.06);
        this.tone(230, 160, 0.16, 'triangle', 0.06, 0.08);
        break;
      case 'status_petrify':
        this.noise(0.18, 0.09, 480);
        this.tone(160, 70, 0.22, 'square', 0.08);
        break;
      case 'status_confuse':
        this.tone(520, 740, 0.09, 'sine', 0.06, 0);
        this.tone(740, 460, 0.09, 'sine', 0.06, 0.08);
        this.tone(460, 690, 0.1, 'sine', 0.06, 0.16);
        break;
      case 'encounter':
        this.tone(440, 620, 0.08, 'sawtooth', 0.08, 0);
        this.tone(554, 780, 0.08, 'sawtooth', 0.08, 0.07);
        this.tone(659, 987, 0.18, 'square', 0.09, 0.14);
        break;
      case 'portal':
        this.tone(360, 960, 0.28, 'sine', 0.07);
        this.tone(540, 1280, 0.28, 'triangle', 0.06, 0.06);
        break;
      case 'chest':
      case 'camp_rest':
        this.tone(440, 440, 0.09, 'triangle', 0.07, 0);
        this.tone(554.37, 554.37, 0.09, 'triangle', 0.07, 0.08);
        this.tone(659.25, 659.25, 0.09, 'triangle', 0.07, 0.16);
        this.tone(880, 880, 0.26, 'triangle', 0.08, 0.24);
        break;
      case 'victory':
        this.tone(523.25, 523.25, 0.11, 'triangle', 0.08, 0);
        this.tone(659.25, 659.25, 0.11, 'triangle', 0.08, 0.09);
        this.tone(783.99, 783.99, 0.12, 'triangle', 0.085, 0.18);
        this.tone(1046.5, 1046.5, 0.34, 'triangle', 0.095, 0.28);
        this.tone(523.25, 523.25, 0.34, 'sine', 0.06, 0.28);
        break;
      default:
        this.tone(520, 660, 0.07, 'square', 0.045);
        break;
    }
  }
}

export const soundFX = new SoundFX();

export function toggleSound() {
  if (typeof hooks.toggleSoundEnabled === 'function') {
    const res = hooks.toggleSoundEnabled();
    if (res && res.soundEnabled) soundFX.play('ui');
    return;
  }
  soundFX.enabled = !soundFX.enabled;
  if (soundFX.enabled) soundFX.play('ui');
}


export function ensureStatuses(unit) {
  if (!unit) return {};
  if (!unit.statuses) unit.statuses = { poison: 0, petrify: 0, confuse: 0 };
  return unit.statuses;
}

export function hasAnyStatus(unit) {
  const st = ensureStatuses(unit);
  return st.poison > 0 || st.petrify > 0 || st.confuse > 0;
}

export function clearUnitStatuses(unit) {
  if (!unit) return;
  unit.statuses = { poison: 0, petrify: 0, confuse: 0 };
}


export function getCrystalElemMap(crystalOrId) {
  if (!crystalOrId) return {};
  if (typeof crystalOrId === 'string') {
    return CRYSTAL_CATALOG[crystalOrId]?.elem || {};
  }
  if (typeof crystalOrId === 'object') {
    if (crystalOrId.resolvedElements && typeof crystalOrId.resolvedElements === 'object') {
      return crystalOrId.resolvedElements;
    }
    if (crystalOrId.innateCrystal || crystalOrId.crystalId || crystalOrId.crystal) {
      return resolveUnitCrystalElements(crystalOrId);
    }
  }
  return crystalOrId;
}

export function formatCrystalLabel(crystalOrId) {
  if (typeof crystalOrId === 'string' && CRYSTAL_CATALOG[crystalOrId]) {
    return CRYSTAL_CATALOG[crystalOrId].short;
  }
  const map = getCrystalElemMap(crystalOrId);
  const iconMap = { earth: '🟢', water: '💧', fire: '🔥', wind: '🌪️', light: '✨', dark: '🌑' };
  return Object.entries(map)
    .filter(([, pts]) => pts > 0)
    .map(([elem, pts]) => `${iconMap[elem] || ''}${pts}`)
    .join('') || '無';
}

export function calcCrystalMultiplier(atkCrystal, defCrystal) {
  const atkMap = getCrystalElemMap(atkCrystal);
  const defMap = getCrystalElemMap(defCrystal);
  let advantage = 0;
  for (const [aElem, aPts] of Object.entries(atkMap)) {
    for (const [dElem, dPts] of Object.entries(defMap)) {
      if (CRYSTAL_COUNTERS[aElem] === dElem) {
        advantage += (aPts * dPts) / 100;
      } else if (CRYSTAL_COUNTERS[dElem] === aElem) {
        advantage -= (aPts * dPts) / 100;
      }
    }
  }
  const { minMult, maxMult, advantageScale } = GAME_RULES.crystal;
  return Math.max(minMult, Math.min(maxMult, 1.0 + advantage * advantageScale));
}

export function ensureBestiaryEntry(spriteId) {
  const gs = hooks.gameState;
  if (!gs.bestiary[spriteId]) {
    gs.bestiary[spriteId] = { seen: 0, defeated: 0, captured: 0 };
  }
  return gs.bestiary[spriteId];
}

export function recordBestiary(spriteId, field) {
  if (!BESTIARY_CATALOG.some(m => m.id === spriteId)) return;
  const entry = ensureBestiaryEntry(spriteId);
  entry[field] = (entry[field] || 0) + 1;
  if (field === 'defeated' || field === 'captured') {
    if (entry.seen === 0) entry.seen = 1;
  }

  const gs = hooks.gameState;
  const seenCount = BESTIARY_CATALOG.filter(m => (gs.bestiary[m.id]?.seen || 0) > 0).length;
  const catchableList = BESTIARY_CATALOG.filter(m => m.catchable);
  const capCount = catchableList.filter(m => (gs.bestiary[m.id]?.captured || 0) > 0).length;

  if (!gs.bestiaryMilestones.allSeen && seenCount >= BESTIARY_CATALOG.length) {
    gs.bestiaryMilestones.allSeen = true;
    gs.gold += 200;
    soundFX.play('chest');
    if (typeof hooks.showBanner === 'function') hooks.showBanner('📖 達成里程碑【荒漠遺跡全魔物遭遇】！獎勵金幣 💰 $200！');
  }
  if (!gs.bestiaryMilestones.allCatchable && capCount >= catchableList.length) {
    gs.bestiaryMilestones.allCatchable = true;
    gs.gold += 350;
    gs.sealCards += 2;
    soundFX.play('seal_success');
    if (typeof hooks.showBanner === 'function') hooks.showBanner('🏆 達成里程碑【全種族封印大師】！獎勵 💰 $350 ＋ 🃏 封印卡×2！');
  }
}

// 任務 2.4.1: 雙 BOSS 通關評級計分純函式 (讀取 GAME_DATA.completion，零 NaN / undefined)
export function calcCompletionRank(state = hooks.gameState, data = GAME_DATA) {
  const comp = data?.completion || {};
  const sc = comp.scoring || {};
  const ranks = Array.isArray(comp.ranks) && comp.ranks.length > 0
    ? [...comp.ranks].sort((a, b) => (b.minScore || 0) - (a.minScore || 0))
    : [{ grade: 'B', minScore: 0, title: '荒漠開拓者', badge: '🥈', comment: '成功討伐雙王！' }];

  const totalTurns = Math.max(0, Number(state?.stats?.totalTurns) || 0);
  const wins = Math.max(0, Number(state?.stats?.wins) || 0);
  const itemsUsed = Math.max(0, Number(state?.stats?.itemsUsed) || 0);

  const catalog = Array.isArray(data?.bestiary) ? data.bestiary : [];
  const catchableCatalog = catalog.filter(m => m.catchable);
  const bestiaryMap = state?.bestiary || {};
  const bestiarySeen = catalog.filter(m => (bestiaryMap[m.id]?.seen || 0) > 0).length;
  const bestiaryCaptured = catchableCatalog.filter(m => (bestiaryMap[m.id]?.captured || 0) > 0).length;

  const dungeonChests = data?.world?.zones?.dungeon?.chests || [];
  const openedMap = state?.openedChests || {};
  const chestsOpened = dungeonChests.filter(ch => Boolean(openedMap[ch.id])).length;
  const chestsTotal = dungeonChests.length;

  const petsCount = Array.isArray(state?.capturedPets) ? state.capturedPets.length : 0;

  const baseClearScore = Number(sc.baseClearScore) || 0;
  const turnScore = Math.max(
    Number(sc.turnEfficiencyMin) || 0,
    (Number(sc.turnEfficiencyBase) || 0) - totalTurns * (Number(sc.turnPenaltyPerTurn) || 0)
  );
  const bestiaryScore =
    bestiarySeen * (Number(sc.bestiarySeenPoint) || 0) +
    bestiaryCaptured * (Number(sc.bestiaryCapturedPoint) || 0);
  const chestScore = chestsOpened * (Number(sc.chestOpenedPoint) || 0);
  const petCap = Number(sc.capturedPetCap) || 6;
  const petScore = Math.min(petsCount, petCap) * (Number(sc.capturedPetPoint) || 0);

  const score = Math.round(baseClearScore + turnScore + bestiaryScore + chestScore + petScore);
  const matched = ranks.find(r => score >= (Number(r.minScore) || 0)) || ranks[ranks.length - 1];

  return {
    score,
    grade: matched.grade,
    title: matched.title,
    badge: matched.badge,
    comment: matched.comment,
    stats: {
      wins,
      totalTurns,
      itemsUsed,
      bestiarySeen,
      bestiaryTotal: catalog.length,
      bestiaryCaptured,
      bestiaryCatchableTotal: catchableCatalog.length,
      chestsOpened,
      chestsTotal,
      petsCount
    },
    breakdown: {
      baseClearScore,
      turnScore,
      bestiaryScore,
      chestScore,
      petScore
    }
  };
}

export function calcCaptureRate(enemy) {
  if (!enemy || enemy.isBoss || enemy.hp <= 0) return 0;
  const rCap = GAME_RULES.capture;
  const hpLostRatio = Math.max(0, Math.min(1, 1 - (enemy.hp / Math.max(1, enemy.maxHp))));
  const rawRate = rCap.baseRate + hpLostRatio * rCap.hpLostBonusMax + (enemy.broken ? rCap.brokenBonus : 0);
  return Math.max(rCap.minRate, Math.min(rCap.maxRate, Math.round(rawRate)));
}


export function getHpBarStateClass(hp, maxHp) {
  const ratio = (Number(hp) || 0) / Math.max(1, Number(maxHp) || 1);
  if (ratio < 0.15) return 'hp-critical';
  if (ratio < 0.3) return 'hp-low';
  return '';
}


export function applyGuardDamageReduction(rawDmg, unit) {
  const base = Math.max(0, Number(rawDmg) || 0);
  if (!unit?.isGuarding || base <= 0) return Math.round(base);
  return Math.max(1, Math.round((base * 2) / 3));
}

// B.2.1a3：純整數安全顯示輔助（底層衍生能力與 HP/MP 皆為整數）
export function formatStatDisplay(val) {
  return Math.round(Number(val) || 0);
}

export function formatHpDisplay(val) {
  const n = Number(val);
  if (!Number.isFinite(n) || n <= 0) return 0;
  return Math.max(1, Math.round(n));
}

export function formatMpDisplay(mp) {
  return Math.max(0, Math.round(Number(mp) || 0));
}

// ============================================================================
// B.2.1a：統一能力計算引擎（三層來源：①基礎五圍 ②裝備修正 ③元素組成）
// ============================================================================
export const STAT_KEYS = ['vit', 'str', 'tgh', 'spd', 'mag'];

export function getUnitGrowthRates(unit) {
  const sys = GAME_RULES.statSystem;
  if (!sys) return { vit: 2.5, str: 2.5, tgh: 2.5, spd: 2.0, mag: 2.0 };
  if (unit?.jobId && sys.jobGrowthRates?.[unit.jobId]) {
    return sys.jobGrowthRates[unit.jobId];
  }
  if (unit?.raceId && sys.petRaceGrowthRates?.[unit.raceId]) {
    return sys.petRaceGrowthRates[unit.raceId];
  }
  if (unit?.memberType === 'human' || unit?.memberType === 'ai') {
    return sys.jobGrowthRates?.traveler || { vit: 2.5, str: 2.5, tgh: 2.5, spd: 2.5, mag: 2.5 };
  }
  return sys.petRaceGrowthRates?.default || { vit: 2.5, str: 2.5, tgh: 2.5, spd: 2.0, mag: 2.0 };
}

export function rollPetIndividualVariance(rng = Math.random, rangeOverride = null) {
  const range = rangeOverride || GAME_RULES.statSystem?.petVarianceRange || { min: -2, max: 2 };
  const span = Math.max(0, (range.max - range.min) + 1);
  const variance = {};
  for (const k of STAT_KEYS) {
    variance[k] = span > 0 ? range.min + Math.floor(rng() * span) : 0;
  }
  return variance;
}

// Layer 1: 基礎五圍（初始五圍 + 等級職業/種族成長 + 寵物個體差異 + 玩家自由配點）
export function getEffectiveBaseStats(unit) {
  const sys = GAME_RULES.statSystem;
  const base = unit?.baseStats || { vit: 20, str: 20, tgh: 18, spd: 20, mag: 10 };
  const lv = Math.max(1, Number(unit?.lv) || 1);
  const growth = getUnitGrowthRates(unit);
  const variance = unit?.individualVariance || {};
  const alloc = unit?.allocatedStats || {};
  const scale = sys?.allocPointScale || { vit: 2.5, str: 2.0, tgh: 2.0, spd: 2.0, mag: 3.0 };

  const allocMap = {
    vit: Number(alloc.vit || 0),
    str: Number(alloc.str || 0),
    tgh: Number(alloc.tgh || 0),
    spd: Number(alloc.spd || 0) + Number(alloc.agi || 0),
    mag: Number(alloc.mag || 0) + Number(alloc.int || 0)
  };

  const out = {};
  for (const k of STAT_KEYS) {
    const val = (Number(base[k]) || 0)
      + (lv - 1) * (Number(growth[k]) || 0)
      + (Number(variance[k]) || 0)
      + allocMap[k] * (Number(scale[k]) || 0);
    out[k] = Math.max(1, Number(val.toFixed(2)));
  }
  return out;
}

// Layer 2: 裝備修正彙總（涵蓋頭盔／武器／鎧甲／飾品與預留 crystal 水晶裝備欄）
export function collectEquipmentModifiers(equippedMap = null, catalog = GAME_DATA.equipment?.catalog) {
  const statBonus = { maxHp: 0, maxMp: 0, atk: 0, def: 0, agi: 0, mnd: 0, rec: 0, atkMult: 0 };
  const crystalElemBonus = {};
  if (!equippedMap || typeof equippedMap !== 'object') {
    return { statBonus, crystalElemBonus };
  }
  const slotList = GAME_DATA.equipment?.allSlots || ['head', 'weapon', 'armor', 'accessory', 'crystal'];
  const validElements = GAME_DATA.crystals?.elements || ['earth', 'water', 'fire', 'wind', 'light', 'dark'];

  for (const slotKey of slotList) {
    const entry = equippedMap[slotKey];
    if (!entry) continue;
    const item = typeof entry === 'string' ? (catalog?.[entry] || null) : entry;
    if (!item || typeof item !== 'object') continue;
    if (item.bonus && typeof item.bonus === 'object') {
      statBonus.maxHp += Number(item.bonus.maxHp || 0);
      statBonus.maxMp += Number(item.bonus.maxMp || 0);
      statBonus.atk += Number(item.bonus.atk || 0);
      statBonus.def += Number(item.bonus.def || 0);
      statBonus.agi += Number(item.bonus.agi || 0);
      statBonus.mnd += Number(item.bonus.mnd || 0);
      statBonus.rec += Number(item.bonus.rec || 0);
      statBonus.atkMult = Number((statBonus.atkMult + Number(item.bonus.atkMult || 0)).toFixed(4));
    }
    const elemSrc = item.elemBonus || item.crystalElem;
    if (elemSrc && typeof elemSrc === 'object') {
      for (const elemKey of validElements) {
        const pts = Number(elemSrc[elemKey] || 0);
        if (pts !== 0) {
          crystalElemBonus[elemKey] = (crystalElemBonus[elemKey] || 0) + pts;
        }
      }
    }
  }
  return { statBonus, crystalElemBonus };
}

// Layer 3a: 讀取單位天生／初始元素分配（不修改原欄位）
export function getUnitInnateCrystal(unit) {
  if (!unit) return {};
  let src = null;
  if (unit.innateCrystal && typeof unit.innateCrystal === 'object') {
    src = unit.innateCrystal;
  } else if (unit.crystalId && CRYSTAL_CATALOG[unit.crystalId]?.elem) {
    src = CRYSTAL_CATALOG[unit.crystalId].elem;
  } else if (unit.crystal && typeof unit.crystal === 'object') {
    src = unit.crystal;
  }
  const out = {};
  if (src) {
    for (const [k, v] of Object.entries(src)) {
      const pts = Number(v || 0);
      if (pts > 0) out[k] = pts;
    }
  }
  return out;
}

// Layer 3b: 統一元素組成計算（天生分配 + 裝備水晶欄加成，永不寫回 innateCrystal）
export function resolveUnitCrystalElements(unit, equippedMap = null, catalog = GAME_DATA.equipment?.catalog) {
  const innate = getUnitInnateCrystal(unit);
  const resolved = { ...innate };
  const eqMap = equippedMap || unit?.equipment || null;
  if (eqMap) {
    const { crystalElemBonus } = collectEquipmentModifiers(eqMap, catalog);
    for (const [elemKey, pts] of Object.entries(crystalElemBonus)) {
      const next = (resolved[elemKey] || 0) + pts;
      if (next > 0) resolved[elemKey] = next;
      else delete resolved[elemKey];
    }
  }
  return resolved;
}

// 三層整合純函式：五圍換算 7 項衍生能力 + 裝備修正 + 元素組成
export function computeUnitDerivedStats(unit, equippedMap = null, catalog = GAME_DATA.equipment?.catalog) {
  const sys = GAME_RULES.statSystem;
  const effBase = getEffectiveBaseStats(unit);
  const off = sys.baseOffset;
  const coef = sys.derivedCoefficients;
  const hpScale = Number(unit?.hpScale) > 0 ? Number(unit.hpScale) : 1.0;

  const dot = (key) => {
    const c = coef[key] || {};
    let sum = Number(off[key] || 0);
    for (const sk of STAT_KEYS) {
      sum += effBase[sk] * Number(c[sk] || 0);
    }
    return sum;
  };

  const eqMap = equippedMap || unit?.equipment || null;
  const equipModifiers = collectEquipmentModifiers(eqMap, catalog);
  const sb = equipModifiers.statBonus;

  const baseMaxHp = Math.round(dot('maxHp') * hpScale);
  const maxHp = Math.max(10, Math.round(baseMaxHp + sb.maxHp));
  const maxMp = Math.max(2, Math.round(dot('maxMp') + sb.maxMp));
  const atk = Math.max(1, Math.round(dot('atk') + sb.atk));
  const def = Math.max(1, Math.round(dot('def') + sb.def));
  const agi = Math.max(2, Math.round(dot('agi') + sb.agi));
  const mnd = Math.max(1, Math.round(dot('mnd') + sb.mnd));
  const rec = Math.max(1, Math.round(dot('rec') + sb.rec));

  const amCfg = sys.atkMultConfig || { base: 1.0, refPower: 21.8, powerDivisor: 24, minMult: 0.5 };
  const basePower = Math.max(dot('atk'), dot('mnd'));
  const baseAtkMult = Math.max(amCfg.minMult, amCfg.base + (basePower - amCfg.refPower) / amCfg.powerDivisor);
  const atkMult = Number(Math.max(amCfg.minMult, baseAtkMult + sb.atkMult).toFixed(2));

  const elements = resolveUnitCrystalElements(unit, eqMap, catalog);

  return {
    baseStats: effBase,
    equipModifiers,
    maxHp,
    maxMp,
    atk,
    def,
    agi,
    mnd,
    rec,
    atkMult,
    elements
  };
}

export function applyDerivedStatsToUnit(unit, opts = {}) {
  if (!unit) return null;
  const { fullRestore = false, preserveDelta = false, equippedMap = null, catalog = GAME_DATA.equipment?.catalog } = opts;
  const prevMaxHp = Number(unit.maxHp || 0);
  const prevMaxMp = Number(unit.maxMp || 0);
  const prevHp = typeof unit.hp === 'number' ? unit.hp : prevMaxHp;
  const prevMp = typeof unit.mp === 'number' ? unit.mp : prevMaxMp;

  const computed = computeUnitDerivedStats(unit, equippedMap, catalog);

  unit.maxHp = computed.maxHp;
  unit.maxMp = computed.maxMp;
  unit.atk = computed.atk;
  unit.def = computed.def;
  unit.agi = computed.agi;
  unit.mnd = computed.mnd;
  unit.rec = computed.rec;
  unit.atkMult = computed.atkMult;
  unit.effectiveBaseStats = computed.baseStats;
  unit.resolvedElements = computed.elements;

  if (fullRestore) {
    unit.hp = unit.maxHp;
    unit.mp = unit.maxMp;
  } else if (preserveDelta) {
    const dHp = unit.maxHp - prevMaxHp;
    const dMp = unit.maxMp - prevMaxMp;
    unit.hp = Math.max(1, Math.min(unit.maxHp, Math.round(prevHp + (dHp > 0 ? dHp : 0))));
    unit.mp = Math.max(0, Math.min(unit.maxMp, Math.round(prevMp + (dMp > 0 ? dMp : 0))));
  } else {
    unit.hp = Math.max(0, Math.min(unit.maxHp, Math.round(prevHp)));
    unit.mp = Math.max(0, Math.min(unit.maxMp, Math.round(prevMp)));
  }

  return computed;
}

// =========================================================================
// B.2.1b: 創角驗證、底值加總、套用玩家資料與 GM 切換職業純函式
// =========================================================================

export function sanitizeCreationName(rawName) {
  const cfg = GAME_DATA.creation || {};
  const maxLen = Number(cfg.maxNameLength || 10);
  const cleaned = String(rawName ?? '').replace(/\s+/g, ' ').trim();
  if (!cleaned) return cfg.defaultName || '辛';
  return cleaned.slice(0, maxLen);
}

export function validateCreationCrystal(crystalAlloc) {
  const cfg = GAME_DATA.creation || {};
  const allowed = cfg.crystalElements || ['earth', 'water', 'fire', 'wind'];
  const targetTotal = Number(cfg.crystalPointsTotal || 10);
  if (!crystalAlloc || typeof crystalAlloc !== 'object') {
    return { valid: false, total: 0, reason: '缺少水晶配置' };
  }
  const keys = Object.keys(crystalAlloc);
  for (const k of keys) {
    if (!allowed.includes(k)) {
      return { valid: false, total: 0, reason: `不允許的初始水晶屬性：${k}` };
    }
  }
  let total = 0;
  for (const el of allowed) {
    const v = Number(crystalAlloc[el] ?? 0);
    if (!Number.isInteger(v) || v < 0 || v > targetTotal) {
      return { valid: false, total, reason: `${el} 點數必須為 0~${targetTotal} 整數` };
    }
    total += v;
  }
  if (total !== targetTotal) {
    return { valid: false, total, reason: `水晶總點數必須等於 ${targetTotal}（目前 ${total}）` };
  }
  return { valid: true, total, reason: '' };
}

export function validateCreationStats(statAlloc) {
  const cfg = GAME_DATA.creation || {};
  const keys = ['vit', 'str', 'tgh', 'spd', 'mag'];
  const targetTotal = Number(cfg.statPointsTotal || 30);
  const minVal = Number(cfg.statMinPerAttr ?? 0);
  const maxVal = Number(cfg.statMaxPerAttr ?? 15);
  if (!statAlloc || typeof statAlloc !== 'object') {
    return { valid: false, total: 0, reason: '缺少初始屬性配點' };
  }
  let total = 0;
  for (const k of keys) {
    const v = Number(statAlloc[k] ?? 0);
    if (!Number.isInteger(v) || v < minVal || v > maxVal) {
      return { valid: false, total, reason: `${k} 必須為 ${minVal}~${maxVal} 整數` };
    }
    total += v;
  }
  if (total !== targetTotal) {
    return { valid: false, total, reason: `屬性總點數必須等於 ${targetTotal}（目前 ${total}）` };
  }
  return { valid: true, total, reason: '' };
}

export function computeCreationBaseStats(statAlloc) {
  const base = GAME_DATA.creation?.creationBaseStats || { vit: 22, str: 14, tgh: 14, spd: 21, mag: 8 };
  const alloc = statAlloc || { vit: 6, str: 6, tgh: 6, spd: 6, mag: 6 };
  return {
    vit: Math.round(Number(base.vit || 0) + Number(alloc.vit || 0)),
    str: Math.round(Number(base.str || 0) + Number(alloc.str || 0)),
    tgh: Math.round(Number(base.tgh || 0) + Number(alloc.tgh || 0)),
    spd: Math.round(Number(base.spd || 0) + Number(alloc.spd || 0)),
    mag: Math.round(Number(base.mag || 0) + Number(alloc.mag || 0))
  };
}

export function validateCreationPayload(payload) {
  const name = sanitizeCreationName(payload?.name);
  const cCheck = validateCreationCrystal(payload?.crystalAlloc);
  if (!cCheck.valid) return { valid: false, reason: cCheck.reason, name };
  const sCheck = validateCreationStats(payload?.statAlloc);
  if (!sCheck.valid) return { valid: false, reason: sCheck.reason, name };
  return { valid: true, reason: '', name };
}

export function applyCreationToPlayer(playerUnit, payload, equippedMap = null) {
  if (!playerUnit) return { ok: false, reason: '找不到玩家單位' };
  const check = validateCreationPayload(payload);
  if (!check.valid) return { ok: false, reason: check.reason };

  const cleanCrystal = {};
  (GAME_DATA.creation?.crystalElements || ['earth', 'water', 'fire', 'wind']).forEach((el) => {
    const v = Number(payload.crystalAlloc[el] || 0);
    if (v > 0) cleanCrystal[el] = v;
  });

  const cleanAlloc = {
    vit: Number(payload.statAlloc.vit || 0),
    str: Number(payload.statAlloc.str || 0),
    tgh: Number(payload.statAlloc.tgh || 0),
    spd: Number(payload.statAlloc.spd || 0),
    mag: Number(payload.statAlloc.mag || 0)
  };

  playerUnit.name = check.name;
  playerUnit.gender = payload.gender === 'female' ? 'female' : 'male';
  playerUnit.jobId = 'traveler'; // B.2.1b: 創角完成維持旅人（無職）
  playerUnit.appearance = {
    ...(GAME_DATA.creation?.defaultAppearance || {}),
    ...(payload.appearance || {}),
    gender: playerUnit.gender
  };
  playerUnit.innateCrystal = { ...cleanCrystal };
  playerUnit.crystal = { ...cleanCrystal };
  playerUnit.creationAlloc = { ...cleanAlloc };
  // 一次性寫入底值 + 創角分配；後續統一計算不再重複加總
  playerUnit.baseStats = computeCreationBaseStats(cleanAlloc);
  playerUnit.allocatedStats = { vit: 0, str: 0, tgh: 0, spd: 0, mag: 0 };

  const derived = applyDerivedStatsToUnit(playerUnit, { fullRestore: true, equippedMap });
  return { ok: true, derived };
}

export function switchPlayerJob(playerUnit, jobId, equippedMap = null) {
  if (!playerUnit) return { ok: false, reason: '找不到玩家單位' };
  const jobDef = GAME_DATA.jobs?.[jobId];
  if (!jobDef) return { ok: false, reason: `未知職業：${jobId}` };
  playerUnit.jobId = jobId;
  const derived = applyDerivedStatsToUnit(playerUnit, { fullRestore: false, preserveDelta: true, equippedMap });
  return { ok: true, job: jobDef, derived };
}

// 技能系統第 1 輪：統一技能 Enum 定義與純函數目標範圍解析（本輪僅供資料驗證與測試，不接 UI／戰鬥結算）
export const SKILL_ENUMS = {
  majorClass: ['physical', 'magic', 'defense'],
  category: ['attack', 'heal', 'buff', 'debuff', 'protection', 'status'],
  subCategory: ['cleanse', 'revive', null],
  range: ['melee', 'ranged', 'none'],
  weaknessType: ['sword', 'axe', 'bow', 'staff', 'earth', 'water', 'fire', 'wind', 'light', 'dark', 'none'],
  targetSide: ['enemy', 'ally', 'self', 'any'],
  targetScope: ['single', 't_shape', 'inverted_t_shape', 'front_row', 'back_row', 'all'],
  defaultTarget: ['firstEnemy', 'owner', 'self', 'lowestHpAlly', 'confusedAlly', 'none'],
  weight: ['light', 'normal', 'heavy']
};

export function resolveTargetScope(units, anchorUnit, targetScope = 'single') {
  const list = Array.isArray(units) ? units : [];
  const isAlive = (u) => Boolean(u && Number(u.hp) > 0 && !u.captured);
  const alive = list.filter(isAlive);

  if (targetScope === 'all') {
    return alive.slice();
  }
  if (targetScope === 'front_row') {
    return alive.filter(u => u.battlePosition?.row === 'front');
  }
  if (targetScope === 'back_row') {
    return alive.filter(u => u.battlePosition?.row === 'back');
  }
  if (targetScope === 'single') {
    return (anchorUnit && isAlive(anchorUnit)) ? [anchorUnit] : [];
  }
  if (targetScope === 't_shape' || targetScope === 'inverted_t_shape') {
    if (!anchorUnit || !anchorUnit.battlePosition) return [];
    const anchorRow = anchorUnit.battlePosition.row;
    const anchorCol = Number(anchorUnit.battlePosition.col);
    if (!Number.isFinite(anchorCol)) return [];
    const primaryRow = (targetScope === 't_shape') ? 'front' : 'back';
    const stemRow = (targetScope === 't_shape') ? 'back' : 'front';
    // 若錨點不在該形狀的主排，仍以錨點欄位套用該形狀（前排／後排橫三格＋對向同欄）
    const targetRow = anchorRow === primaryRow ? primaryRow : primaryRow;
    return alive.filter(u => {
      const bp = u.battlePosition;
      if (!bp) return false;
      const c = Number(bp.col);
      if (bp.row === targetRow && Math.abs(c - anchorCol) <= 1) return true;
      if (bp.row === stemRow && c === anchorCol) return true;
      return false;
    });
  }
  return (anchorUnit && isAlive(anchorUnit)) ? [anchorUnit] : [];
}

// ============================================================================
// 技能系統第 2 輪：category 判定、行動優先度、護衛攔截與多段結算純函數
// ============================================================================
export function isHealSkill(skill) {
  return Boolean(skill && skill.category === 'heal');
}

export function isBuffSkill(skill) {
  return Boolean(skill && skill.category === 'buff');
}

export function isProtectionSkill(skill) {
  return Boolean(skill && skill.category === 'protection');
}

export function isAllyGuardSkill(skill) {
  return Boolean(skill && skill.category === 'protection' && skill.guardProfile && skill.targetSide === 'ally');
}

export function isSelfDefendSkill(skill) {
  return Boolean(skill && skill.category === 'protection' && !skill.guardProfile && (skill.isGuard || skill.targetSide === 'self'));
}

export function isNonAttackSkill(skill) {
  return Boolean(
    skill && (
      skill.category === 'heal' ||
      skill.category === 'buff' ||
      skill.category === 'protection' ||
      skill.category === 'debuff' ||
      skill.isGuard ||
      skill.isItem ||
      skill.isSeal
    )
  );
}

export function getUnitBasicAttack(unit) {
  if (!unit) return null;
  if (unit.basicAttack && typeof unit.basicAttack === 'object') return unit.basicAttack;
  if (Array.isArray(unit.skills)) {
    return unit.skills.find(s => s && s.id === 's_atk')
      || unit.skills.find(s => s && (s.mp || 0) === 0 && !isNonAttackSkill(s))
      || unit.skills[0]
      || null;
  }
  return null;
}

export function getSkillIconKey(skill) {
  if (!skill) return 'sword';
  if (skill.isSeal) return 'seal';
  if (skill.isItem) {
    if (skill.icon && PIXEL_ICONS[skill.icon]) return skill.icon;
    if (skill.itemId === 'bread') return 'bread';
    if (skill.itemId === 'herb') return 'herb';
    return 'potion';
  }
  if (skill.type && skill.type !== 'none' && PIXEL_ICONS[skill.type]) {
    return skill.type;
  }
  if (skill.category === 'heal') return 'heal';
  if (skill.category === 'protection') return 'guard';
  if (skill.category === 'buff') return 'buff';
  if (skill.category === 'debuff' || skill.category === 'status') return 'poison';
  return 'sword';
}

export function buildSyntheticSkillMeta(kind, overrides = {}) {
  if (kind === 'guard') {
    return {
      id: 's_guard',
      name: '防禦姿態',
      mp: 0,
      type: 'none',
      weaknessType: 'none',
      majorClass: 'defense',
      category: 'protection',
      subCategory: null,
      range: 'none',
      targetSide: 'self',
      targetScope: 'single',
      defaultTarget: 'self',
      durationTurns: 1,
      cooldownTurns: 0,
      chargeTurns: 0,
      actionPriority: 3,
      weight: 'light',
      hits: 0,
      mult: 0,
      isGuard: true,
      desc: '本回合承受傷害減為 2/3',
      ...overrides
    };
  }
  if (kind === 'item') {
    const itemId = overrides.itemId || 'potion';
    return {
      id: `item_${itemId}`,
      name: overrides.name || '道具',
      mp: 0,
      type: 'none',
      weaknessType: 'none',
      majorClass: 'defense',
      category: 'heal',
      subCategory: itemId === 'herb' ? 'cleanse' : (itemId === 'potion' ? 'revive' : null),
      range: 'none',
      targetSide: 'ally',
      targetScope: 'single',
      defaultTarget: 'lowestHpAlly',
      durationTurns: 0,
      cooldownTurns: 0,
      chargeTurns: 0,
      actionPriority: 0,
      weight: 'normal',
      hits: 0,
      mult: 0,
      isItem: true,
      itemId,
      icon: overrides.icon || 'potion',
      desc: overrides.desc || '',
      ...overrides
    };
  }
  if (kind === 'seal') {
    return {
      id: 's_seal_card',
      name: '投擲封印卡',
      mp: 0,
      type: 'none',
      weaknessType: 'none',
      majorClass: 'defense',
      category: 'status',
      subCategory: null,
      range: 'ranged',
      targetSide: 'enemy',
      targetScope: 'single',
      defaultTarget: 'firstEnemy',
      durationTurns: 0,
      cooldownTurns: 0,
      chargeTurns: 0,
      actionPriority: 0,
      weight: 'normal',
      hits: 0,
      mult: 0,
      isSeal: true,
      desc: '對殘血或破防魔物投擲封印卡',
      ...overrides
    };
  }
  if (kind === 'ally_tap') {
    const atkType = overrides.type || 'sword';
    return {
      id: 's_ally_tap',
      name: overrides.name || '輕擊友軍',
      mp: 0,
      type: atkType,
      weaknessType: atkType,
      majorClass: 'physical',
      category: 'attack',
      subCategory: null,
      range: 'melee',
      targetSide: 'ally',
      targetScope: 'single',
      defaultTarget: 'confusedAlly',
      durationTurns: 0,
      cooldownTurns: 0,
      chargeTurns: 0,
      actionPriority: 0,
      weight: 'light',
      hits: 1,
      mult: 0.25,
      isAllyAttack: true,
      desc: '輕擊友軍，可解除混亂狀態',
      ...overrides
    };
  }
  return { ...overrides };
}

export function getEnemyActionDef(enemy, opts = {}) {
  const actionsMap = GAME_DATA.enemyActions || {};
  const speciesKey = enemy?.spriteId || enemy?.templateKey || enemy?.id;
  const entry = actionsMap[speciesKey];
  if (!entry) return null;
  const useCharge = opts.charging !== undefined ? Boolean(opts.charging) : Boolean(enemy?.charging);
  if (useCharge && entry.charge) return entry.charge;
  return entry.basic || null;
}

export function getActionPriority(skillOrActor, opts = {}) {
  if (opts.isEnemy) {
    const def = getEnemyActionDef(opts.actor || skillOrActor, { charging: opts.charging });
    return Number(def?.actionPriority ?? 0);
  }
  const sk = skillOrActor?.skill || skillOrActor;
  return Number(sk?.actionPriority ?? 0);
}

export function isGuardUnitIncapacitated(unit) {
  return Boolean(!unit || Number(unit.hp) <= 0 || (unit.statuses && Number(unit.statuses.petrify) > 0));
}

export function canGuardInterceptAction(enemyActionDef, guardProfile) {
  if (!enemyActionDef || !guardProfile) return false;
  if (enemyActionDef.majorClass !== 'physical') return false;
  if (enemyActionDef.range !== 'melee') return false;
  if (enemyActionDef.targetScope !== 'single') return false;
  if (Array.isArray(guardProfile.interceptMajorClasses) && !guardProfile.interceptMajorClasses.includes(enemyActionDef.majorClass)) {
    return false;
  }
  if (Array.isArray(guardProfile.interceptRanges) && !guardProfile.interceptRanges.includes(enemyActionDef.range)) {
    return false;
  }
  if (Array.isArray(guardProfile.interceptScopes) && !guardProfile.interceptScopes.includes(enemyActionDef.targetScope)) {
    return false;
  }
  return true;
}

export function findActiveGuardForTarget(activeGuards, targetUnit, enemyActionDef) {
  if (!Array.isArray(activeGuards) || !targetUnit || !enemyActionDef) return null;
  for (const entry of activeGuards) {
    if (!entry || entry.targetId !== targetUnit.id) continue;
    if (!entry.guardUnit || entry.guardUnit.id === targetUnit.id) continue;
    if (isGuardUnitIncapacitated(entry.guardUnit)) continue;
    if (!canGuardInterceptAction(enemyActionDef, entry.guardProfile)) continue;
    return entry;
  }
  return null;
}

export function resolveGuardedHitSequence({ originalTarget, activeGuards = [], enemyActionDef, hitDamages = [], ailment = null }) {
  const lockedGuard = findActiveGuardForTarget(activeGuards, originalTarget, enemyActionDef);
  const hits = [];
  let interceptedAny = false;
  let originalHitAny = false;

  for (let i = 0; i < hitDamages.length; i++) {
    const rawDmg = Math.max(1, Number(hitDamages[i]) || 1);
    if (lockedGuard && !isGuardUnitIncapacitated(lockedGuard.guardUnit)) {
      const mult = Number(lockedGuard.guardProfile?.damageReductionMult ?? (2 / 3));
      const dmg = Math.max(1, Math.round(rawDmg * mult));
      lockedGuard.guardUnit.hp = Math.max(0, Math.round(lockedGuard.guardUnit.hp - dmg));
      interceptedAny = true;
      hits.push({ hitIndex: i, recipient: lockedGuard.guardUnit, intercepted: true, damage: dmg, mult });
    } else {
      if (!originalTarget || originalTarget.hp <= 0) break;
      const mult = originalTarget.isGuarding ? (2 / 3) : 1.0;
      const dmg = originalTarget.isGuarding
        ? Math.max(1, Math.round((rawDmg * 2) / 3))
        : Math.max(1, Math.round(rawDmg));
      originalTarget.hp = Math.max(0, Math.round(originalTarget.hp - dmg));
      originalHitAny = true;
      hits.push({ hitIndex: i, recipient: originalTarget, intercepted: false, damage: dmg, mult });
    }
  }

  let ailmentRecipient = null;
  if (ailment && ailment.key) {
    if (originalHitAny) {
      if (originalTarget && originalTarget.hp > 0) ailmentRecipient = originalTarget;
    } else if (interceptedAny && lockedGuard?.guardUnit && lockedGuard.guardUnit.hp > 0) {
      ailmentRecipient = lockedGuard.guardUnit;
    }
  }

  return {
    hits,
    interceptedAny,
    originalHitAny,
    guardUnit: lockedGuard?.guardUnit || null,
    ailmentRecipient
  };
}

export function hasInterceptablePhysicalMeleeThreat(enemyList) {
  if (!Array.isArray(enemyList)) return false;
  const standardGuardProfile = {
    interceptMajorClasses: ['physical'],
    interceptRanges: ['melee'],
    interceptScopes: ['single']
  };
  return enemyList.some(e => {
    if (!e || Number(e.hp) <= 0 || e.captured || e.broken || e.charging) return false;
    const def = getEnemyActionDef(e, { charging: false });
    return canGuardInterceptAction(def, standardGuardProfile);
  });
}
