import * as THREE from 'three';
import { soundFX } from '../data/rules.js';
import { hooks } from '../core/hooks.js';
import { customSpriteRegistry, gameState } from '../core/state.js';

export class PixelVFXEngine {
  constructor(sceneRef, cameraRef) {
    this.scene = sceneRef;
    this.camera = cameraRef;
    this.activeEffects = [];
    this.customRegistry = {};
    this.builtInSheets = {};
    this.lightPool = [];

    // 14 套內建技能與異常狀態 VFX 規格目錄 (對應 #vfx-bind-slot 與所有技能鍵名)
    this.catalog = {
      qiankun:        { label: '乾坤一擲',   cols: 8, rows: 1, fps: 15, scale: 3.1, lightColor: '#ffab00', lightPower: 4.2, additive: true,  darkCast: false, shake: 0.22, sfx: 'qiankun' },
      multishot:      { label: '亂射箭雨',   cols: 8, rows: 1, fps: 16, scale: 2.5, lightColor: '#69f0ae', lightPower: 3.2, additive: true,  darkCast: false, shake: 0.12, sfx: 'multishot', projectile: true },
      meteor:         { label: '超強隕石',   cols: 8, rows: 1, fps: 13, scale: 3.8, lightColor: '#ff5722', lightPower: 5.5, additive: true,  darkCast: true,  shake: 0.30, sfx: 'meteor', projectile: true },
      heal:           { label: '超強補血',   cols: 8, rows: 1, fps: 13, scale: 2.6, lightColor: '#69f0ae', lightPower: 3.4, additive: true,  darkCast: false, shake: 0.0,  sfx: 'heal' },
      frost:          { label: '超強冰凍',   cols: 8, rows: 1, fps: 14, scale: 2.9, lightColor: '#4fc3f7', lightPower: 3.8, additive: true,  darkCast: false, shake: 0.14, sfx: 'frost' },
      flame_slash:    { label: '陽炎火斬',   cols: 8, rows: 1, fps: 15, scale: 2.8, lightColor: '#ff6d00', lightPower: 3.8, additive: true,  darkCast: false, shake: 0.16, sfx: 'flame_slash' },
      wind_blade:     { label: '強風真空刃', cols: 8, rows: 1, fps: 16, scale: 2.7, lightColor: '#80deea', lightPower: 3.2, additive: true,  darkCast: false, shake: 0.12, sfx: 'wind_blade' },
      slash_combo:    { label: '連擊十字斬', cols: 8, rows: 1, fps: 17, scale: 2.4, lightColor: '#fff59d', lightPower: 2.8, additive: true,  darkCast: false, shake: 0.10, sfx: 'slash_combo' },
      break_shatter:  { label: '破防碎盾',   cols: 8, rows: 1, fps: 14, scale: 3.2, lightColor: '#ff5252', lightPower: 4.8, additive: true,  darkCast: false, shake: 0.28, sfx: 'break_shatter' },
      sandstorm_ult:  { label: '毀滅沙暴',   cols: 8, rows: 1, fps: 12, scale: 4.8, lightColor: '#ff3d00', lightPower: 6.0, additive: true,  darkCast: true,  shake: 0.36, sfx: 'sandstorm_ult' },
      seal_card:      { label: '精靈封印陣', cols: 8, rows: 1, fps: 13, scale: 2.8, lightColor: '#e040fb', lightPower: 4.0, additive: true,  darkCast: false, shake: 0.08, sfx: 'seal_card', projectile: true },
      status_poison:  { label: '劇毒毒霧',   cols: 8, rows: 1, fps: 12, scale: 2.3, lightColor: '#e040fb', lightPower: 3.0, additive: true,  darkCast: false, shake: 0.05, sfx: 'status_poison' },
      status_petrify: { label: '石化岩封',   cols: 8, rows: 1, fps: 12, scale: 2.4, lightColor: '#90a4ae', lightPower: 2.6, additive: false, darkCast: false, shake: 0.14, sfx: 'status_petrify' },
      status_confuse: { label: '混亂幻星',   cols: 8, rows: 1, fps: 13, scale: 2.3, lightColor: '#ff80ab', lightPower: 3.0, additive: true,  darkCast: false, shake: 0.06, sfx: 'status_confuse' }
    };

    this.initLightPool(6);
    this.prebuildSheets();
  }

  // 預分配 3D 動態點光源池，避免施法時動態新增光源觸發 WebGL Shader 重編譯卡頓
  initLightPool(poolSize = 6) {
    for (let i = 0; i < poolSize; i++) {
      const light = new THREE.PointLight(0xffffff, 0, 12, 1.5);
      light.position.set(0, -20, 0);
      this.scene.add(light);
      this.lightPool.push({ light, busy: false });
    }
  }

  acquireLight() {
    for (let i = 0; i < this.lightPool.length; i++) {
      if (!this.lightPool[i].busy) {
        this.lightPool[i].busy = true;
        return this.lightPool[i];
      }
    }
    return null;
  }

  // 啟動時一次預繪 14 套 64×64 像素 VFX Sprite Sheet，供 3D 播放、測試台預覽與 PNG 匯出共用
  prebuildSheets() {
    Object.keys(this.catalog).forEach(key => {
      const def = this.catalog[key];
      this.builtInSheets[key] = this.buildProceduralSheet(key, def);
    });
  }

  buildProceduralSheet(key, def) {
    const fw = 64, fh = 64;
    const cols = def.cols || 8;
    const rows = def.rows || 1;
    const canvas = document.createElement('canvas');
    canvas.width = fw * cols;
    canvas.height = fh * rows;
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = false;

    const total = cols * rows;
    for (let i = 0; i < total; i++) {
      const c = i % cols;
      const r = Math.floor(i / cols);
      ctx.save();
      ctx.translate(c * fw, r * fh);
      this.drawVFXFrame(ctx, key, i, total);
      ctx.restore();
    }
    return canvas;
  }

  drawVFXFrame(ctx, key, f, total) {
    const p = f / Math.max(1, total - 1);
    const R = (x, y, w, h, col) => {
      ctx.fillStyle = col;
      ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
    };
    const drawPixelRing = (cx, cy, rad, thickness, col) => {
      const steps = Math.max(12, Math.round(rad * 3.2));
      for (let i = 0; i < steps; i++) {
        const a = (i / steps) * Math.PI * 2;
        R(cx + Math.cos(a) * rad - thickness / 2, cy + Math.sin(a) * rad - thickness / 2, thickness, thickness, col);
      }
    };

    if (key === 'qiankun') {
      // 乾坤一擲：金橘巨斧裂地重劈 ＋ 衝擊波與碎岩火星
      const slashProg = Math.min(1, p * 1.4);
      for (let i = 0; i < 18; i++) {
        const t = i / 17;
        if (t > slashProg) break;
        const x = 14 + t * 34;
        const y = 8 + t * 44;
        const w = 6 + Math.sin(t * Math.PI) * 8;
        R(x - w / 2, y - 3, w, 6, '#ff6d00');
        R(x - w / 3, y - 2, Math.max(2, w * 0.6), 4, '#ffd54f');
        R(x - 1, y - 1, 3, 2, '#ffffff');
      }
      if (f >= 2) {
        const rad = 6 + (f - 2) * 4.5;
        drawPixelRing(34, 46, rad, 3, f > 5 ? '#ff6d00' : '#ffeb3b');
        for (let k = 0; k < 8; k++) {
          const ang = (k / 8) * Math.PI * 2 + f * 0.25;
          const dist = 5 + (f - 2) * 4.2;
          R(34 + Math.cos(ang) * dist, 44 + Math.sin(ang) * dist * 0.6, 3, 3, k % 2 ? '#ffffff' : '#ffab00');
        }
      }
    } else if (key === 'multishot') {
      // 亂射箭雨：多發翠綠能量光矢連射與命中散射火花
      for (let a = 0; a < 4; a++) {
        const phase = Math.max(0, Math.min(1, p * 1.4 - a * 0.14));
        const sx = 54 - phase * 42;
        const sy = 12 + a * 11 + phase * 10;
        R(sx, sy, 14, 3, '#00e676');
        R(sx + 2, sy + 1, 10, 1, '#ffffff');
        R(sx - 2, sy - 1, 4, 5, '#b9f6ca');
        if (phase > 0.72) {
          for (let s = 0; s < 4; s++) {
            const ang = (s / 4) * Math.PI * 2 + a;
            R(sx + Math.cos(ang) * (f * 2), sy + Math.sin(ang) * (f * 2), 2, 2, '#69f0ae');
          }
        }
      }
    } else if (key === 'meteor') {
      // 超強隕石：高空燃燒巨岩墜落衝擊 ＋ 熾紅熔岩大爆炸
      if (f <= 3) {
        const mx = 48 - f * 6;
        const my = 10 + f * 10;
        R(mx + 4, my - 10, 10, 12, '#ff3d00');
        R(mx + 2, my - 6, 8, 8, '#ffab00');
        R(mx - 7, my - 7, 14, 14, '#bf360c');
        R(mx - 5, my - 5, 10, 10, '#ff6d00');
        R(mx - 3, my - 3, 6, 6, '#fff59d');
      } else {
        const blast = f - 3;
        const rad = 8 + blast * 5.2;
        drawPixelRing(32, 36, rad, 4, '#dd2c00');
        drawPixelRing(32, 36, Math.max(3, rad - 5), 4, '#ffab00');
        if (blast <= 2) {
          R(22, 26, 20, 20, '#fff59d');
          R(26, 30, 12, 12, '#ffffff');
        }
        for (let k = 0; k < 12; k++) {
          const ang = (k / 12) * Math.PI * 2 + f * 0.2;
          const dist = 8 + blast * 5.5;
          R(32 + Math.cos(ang) * dist, 36 + Math.sin(ang) * dist, 3, 3, k % 2 ? '#ffeb3b' : '#ff5722');
        }
      }
    } else if (key === 'heal') {
      // 超強補血：我方腳下升起聖潔像素光柱 ＋ 飄升十字星光
      const colW = Math.max(4, Math.round(24 * Math.sin(Math.min(1, p * 1.15) * Math.PI)));
      const colH = Math.round(14 + p * 44);
      R(32 - colW / 2, 58 - colH, colW, colH, 'rgba(0, 230, 118, 0.55)');
      R(32 - colW / 4, 58 - colH, Math.max(2, colW / 2), colH, 'rgba(185, 246, 202, 0.85)');
      drawPixelRing(32, 54, 10 + p * 12, 2, '#69f0ae');
      for (let i = 0; i < 6; i++) {
        const cx = 18 + ((i * 11 + f * 3) % 28);
        const cy = 54 - ((i * 9 + f * 7) % 44);
        R(cx - 2, cy, 5, 1, '#ffffff');
        R(cx, cy - 2, 1, 5, '#ffffff');
      }
    } else if (key === 'frost') {
      // 超強冰凍：極寒冰柱突刺 ＋ 冰晶爆裂
      const rise = Math.min(1, (f + 1) / 4);
      const spikes = [[20, 32], [32, 46], [44, 30]];
      spikes.forEach(([sx, sh]) => {
        const h = Math.round(sh * rise);
        const w = Math.max(4, Math.round(10 * (1 - Math.max(0, p - 0.65))));
        R(sx - w / 2, 56 - h, w, h, '#0288d1');
        R(sx - w / 3, 56 - h + 2, Math.max(2, w * 0.6), Math.max(2, h - 4), '#4fc3f7');
        R(sx - 1, 56 - h, 2, Math.max(2, h - 6), '#e1f5fe');
      });
      if (f >= 4) {
        for (let i = 0; i < 10; i++) {
          const ang = (i / 10) * Math.PI * 2 + f * 0.3;
          const dist = (f - 3) * 6.5;
          R(32 + Math.cos(ang) * dist, 34 + Math.sin(ang) * dist, 3, 3, i % 2 ? '#ffffff' : '#81d4fa');
        }
      }
    } else if (key === 'flame_slash') {
      // 陽炎火斬：烈焰彎月斬擊弧光 ＋ 飛散火舌
      for (let i = 0; i < 20; i++) {
        const t = i / 19;
        const ang = -1.2 + t * 2.4;
        const rad = 14 + p * 12;
        const x = 28 + Math.cos(ang) * rad;
        const y = 32 + Math.sin(ang) * rad;
        const size = Math.max(2, Math.round((1 - Math.abs(t - p)) * 9));
        if (size > 2) {
          R(x - size / 2, y - size / 2, size, size, '#ff3d00');
          R(x - size / 4, y - size / 4, Math.max(2, size / 2), Math.max(2, size / 2), '#ffd54f');
        }
      }
      for (let k = 0; k < 6; k++) {
        const fx = 16 + ((k * 13 + f * 4) % 34);
        const fy = 46 - f * 4 - (k % 3) * 5;
        R(fx, fy, 3, 4, k % 2 ? '#ffab00' : '#ff5722');
      }
    } else if (key === 'wind_blade') {
      // 強風真空刃：多道高速旋轉青白風刃切割
      for (let b = 0; b < 3; b++) {
        const rot = p * Math.PI * 2.2 + b * 2.1;
        for (let i = 0; i < 12; i++) {
          const a = rot + i * 0.14;
          const rad = 8 + b * 6 + p * 8;
          const x = 32 + Math.cos(a) * rad;
          const y = 32 + Math.sin(a) * rad * 0.72;
          R(x - 2, y - 2, 4, 4, i > 7 ? '#ffffff' : '#4dd0e1');
        }
      }
    } else if (key === 'slash_combo') {
      // 連擊十字斬：兩段高速交叉銀白金劍氣
      const len1 = Math.min(1, p * 2.1);
      for (let i = 0; i < 16; i++) {
        const t = i / 15;
        if (t <= len1) {
          R(12 + t * 40, 14 + t * 36, 4, 4, '#fff59d');
          R(13 + t * 40, 15 + t * 36, 2, 2, '#ffffff');
        }
      }
      if (f >= 3) {
        const len2 = Math.min(1, (f - 2) / 4);
        for (let i = 0; i < 16; i++) {
          const t = i / 15;
          if (t <= len2) {
            R(52 - t * 40, 14 + t * 36, 4, 4, '#ffd54f');
            R(53 - t * 40, 15 + t * 36, 2, 2, '#ffffff');
          }
        }
      }
    } else if (key === 'break_shatter') {
      // 破防碎盾：紅藍能量盾龜裂後向四周爆散
      if (f <= 2) {
        drawPixelRing(32, 32, 16, 4, '#3949ab');
        drawPixelRing(32, 32, 13, 3, '#80deea');
        // 裂紋
        R(31, 16, 2, 32, '#ff1744');
        R(18, 31, 28, 2, '#ffffff');
      } else {
        const exp = f - 2;
        drawPixelRing(32, 32, 10 + exp * 4.5, 3, '#ff5252');
        for (let i = 0; i < 12; i++) {
          const ang = (i / 12) * Math.PI * 2 + 0.2;
          const dist = 6 + exp * 5.2;
          R(32 + Math.cos(ang) * dist - 2, 32 + Math.sin(ang) * dist - 2, 5, 4, i % 2 ? '#ff8a80' : '#80deea');
        }
      }
    } else if (key === 'sandstorm_ult') {
      // 毀滅沙暴：BOSS 狂暴全體巨型沙塵龍捲風 ＋ 紅雷電弧
      for (let layer = 0; layer < 7; layer++) {
        const y = 54 - layer * 7;
        const w = 14 + layer * 6 + Math.sin(p * Math.PI * 4 + layer) * 5;
        const xOff = Math.sin(p * Math.PI * 3 + layer * 0.9) * 6;
        R(32 + xOff - w / 2, y, w, 5, layer % 2 ? '#e65100' : '#d4914a');
        R(32 + xOff - w / 3, y + 1, w * 0.66, 2, '#ffe082');
      }
      if (f % 2 === 1) {
        R(28, 8, 3, 18, '#ff1744');
        R(30, 22, 3, 18, '#ffffff');
        R(26, 36, 3, 16, '#ff9100');
      }
    } else if (key === 'seal_card') {
      // 精靈盟約封印陣：發光卡片化為旋轉紫金六芒星法陣與光柱
      if (f <= 2) {
        const cy = 22 + f * 5;
        R(25, cy - 8, 14, 18, '#ffd54f');
        R(27, cy - 6, 10, 14, '#6a1b9a');
        R(30, cy - 3, 4, 8, '#e040fb');
        R(31, cy - 1, 2, 4, '#ffffff');
      } else {
        const rad = 10 + (f - 2) * 3.5;
        drawPixelRing(32, 36, rad, 2, '#ffd54f');
        drawPixelRing(32, 36, Math.max(4, rad - 5), 2, '#e040fb');
        R(28, 10, 8, 44, 'rgba(224, 64, 251, 0.45)');
        R(30, 10, 4, 44, 'rgba(255, 245, 157, 0.85)');
      }
    } else if (key === 'status_poison') {
      // 異常：劇毒毒霧氣泡升騰
      for (let i = 0; i < 8; i++) {
        const bx = 16 + ((i * 9 + f * 2) % 32);
        const by = 52 - ((i * 7 + f * 6) % 38);
        const sz = 4 + (i % 3) * 2;
        R(bx, by, sz, sz, i % 2 ? '#ab47bc' : '#7b1fa2');
        R(bx + 1, by + 1, Math.max(2, sz - 3), Math.max(2, sz - 3), '#e040fb');
      }
    } else if (key === 'status_petrify') {
      // 異常：石化灰岩塊層層封固
      const h = Math.round(12 + Math.min(1, p * 1.4) * 36);
      R(18, 56 - h, 28, h, '#546e7a');
      R(20, 56 - h + 2, 24, Math.max(2, h - 4), '#78909c');
      R(22, 56 - h + 4, 8, Math.max(2, h - 10), '#b0bec5');
      // 岩石裂縫線
      R(28, 56 - h + 6, 2, Math.max(2, h - 12), '#263238');
      R(30, 56 - h + 14, 10, 2, '#263238');
    } else if (key === 'status_confuse') {
      // 異常：混亂粉金幻星與暈眩旋渦
      drawPixelRing(32, 24, 14, 2, '#ff80ab');
      for (let i = 0; i < 5; i++) {
        const ang = p * Math.PI * 2.5 + (i / 5) * Math.PI * 2;
        const sx = 32 + Math.cos(ang) * 16;
        const sy = 24 + Math.sin(ang) * 9;
        R(sx - 2, sy, 5, 1, '#fff59d');
        R(sx, sy - 2, 1, 5, '#fff59d');
        R(sx - 1, sy - 1, 3, 3, i % 2 ? '#ff4081' : '#ffd54f');
      }
    }
  }

  getVFXSource(key) {
    const fallbackKey = this.catalog[key] ? key : 'slash_combo';
    if (this.customRegistry[fallbackKey]) {
      return this.customRegistry[fallbackKey];
    }
    const def = this.catalog[fallbackKey];
    return {
      ...def,
      canvas: this.builtInSheets[fallbackKey]
    };
  }

  spawn(key, targetPos, opts = {}) {
    if (!targetPos) return null;
    const src = this.getVFXSource(key);
    const vfxOff = this.enabled === false || (typeof gameState !== 'undefined' && gameState.settings && gameState.settings.vfxEnabled === false);
    if (vfxOff) {
      if (!opts.silent && typeof soundFX !== 'undefined' && soundFX.play) {
        soundFX.play((src && src.sfx) || key);
      }
      return null;
    }
    const imgSrc = src.imageElement || src.canvas;
    if (!imgSrc) return null;

    const cols = Math.max(1, src.cols || 8);
    const rows = Math.max(1, src.rows || 1);
    const fps = Math.max(2, src.fps || 14);
    const scale = opts.scale || src.scale || 2.6;
    const lightColor = opts.lightColor || src.lightColor || '#ffab00';
    const lightPower = opts.lightPower ?? src.lightPower ?? 3.5;
    const additive = opts.additive !== undefined ? opts.additive : Boolean(src.additive);
    const yOffset = opts.yOffset !== undefined ? opts.yOffset : 1.0;

    if (!opts.silent && typeof soundFX !== 'undefined') {
      soundFX.play(src.sfx || key);
    }
    if (src.shake > 0 && typeof hooks.triggerCameraShake === 'function') {
      hooks.triggerCameraShake(src.shake, 0.34);
    }
    if (src.darkCast && !opts.noDarkCast && typeof hooks.triggerDarkStageCast === 'function') {
      hooks.triggerDarkStageCast(900);
    }

    // 每筆播放實例獨立擁有 Texture UV 狀態，避免全體魔法或連發時互相覆寫幀偏移
    const tex = new THREE.Texture(imgSrc);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.generateMipmaps = false;
    tex.repeat.set(1 / cols, 1 / rows);
    tex.offset.set(0, (rows - 1) / rows);
    tex.needsUpdate = true;

    const geo = new THREE.PlaneGeometry(scale, scale);
    const mat = new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      depthWrite: false,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      side: THREE.DoubleSide
    });

    const mesh = new THREE.Mesh(geo, mat);
    mesh.renderOrder = 20;
    const endPos = targetPos.clone().add(new THREE.Vector3(0, yOffset, 0.15));
    const startPos = opts.startPos ? opts.startPos.clone().add(new THREE.Vector3(0, yOffset, 0.15)) : null;
    mesh.position.copy(startPos || endPos);
    this.scene.add(mesh);

    const lightSlot = this.acquireLight();
    if (lightSlot) {
      lightSlot.light.color.set(lightColor);
      lightSlot.light.position.copy(mesh.position);
      lightSlot.light.intensity = lightPower * 3.0;
    }

    const fx = {
      mesh,
      texture: tex,
      cols,
      rows,
      totalFrames: cols * rows,
      fps,
      elapsed: 0,
      startPos,
      endPos,
      lightSlot,
      lightPower
    };
    this.activeEffects.push(fx);
    return fx;
  }

  update(dt) {
    for (let i = this.activeEffects.length - 1; i >= 0; i--) {
      const fx = this.activeEffects[i];
      fx.elapsed += dt;
      const frameIdx = Math.floor(fx.elapsed * fx.fps);

      if (frameIdx >= fx.totalFrames) {
        this.scene.remove(fx.mesh);
        fx.mesh.geometry.dispose();
        fx.mesh.material.dispose();
        fx.texture.dispose();
        if (fx.lightSlot) {
          fx.lightSlot.light.intensity = 0;
          fx.lightSlot.light.position.set(0, -20, 0);
          fx.lightSlot.busy = false;
        }
        this.activeEffects.splice(i, 1);
        continue;
      }

      const c = frameIdx % fx.cols;
      const r = Math.floor(frameIdx / fx.cols);
      fx.texture.offset.x = c / fx.cols;
      fx.texture.offset.y = (fx.rows - 1 - r) / fx.rows;

      const progress = Math.min(1, fx.elapsed / (fx.totalFrames / fx.fps));
      if (fx.startPos) {
        const flightT = Math.min(1, progress / 0.48);
        fx.mesh.position.lerpVectors(fx.startPos, fx.endPos, flightT);
      }

      if (this.camera) {
        fx.mesh.lookAt(this.camera.position);
      }

      if (fx.lightSlot) {
        fx.lightSlot.light.position.copy(fx.mesh.position);
        fx.lightSlot.light.intensity = Math.sin(progress * Math.PI) * fx.lightPower * 3.0;
      }
    }
  }
}


// ============================================================================
export class SpriteSheetAnimator {
  constructor(texture, cols = 4, rows = 2, fps = 5.5) {
    this.texture = texture;
    this.cols = Math.max(1, cols);
    this.rows = Math.max(1, rows);
    this.fps = fps;
    this.currentFrame = 0;
    this.currentRow = 0; // Row 0: Idle, Row 1: Attack / Cast
    this.elapsed = 0;

    this.texture.magFilter = THREE.NearestFilter;
    this.texture.minFilter = THREE.NearestFilter;
    this.texture.wrapS = THREE.RepeatWrapping;
    this.texture.wrapT = THREE.RepeatWrapping;
    this.texture.generateMipmaps = false;
    this.texture.repeat.set(1 / this.cols, 1 / this.rows);
    this.updateUV();
  }

  playState(stateName) {
    const targetRow = (stateName === 'attack' && this.rows > 1) ? 1 : 0;
    if (this.currentRow !== targetRow) {
      this.currentRow = targetRow;
      this.currentFrame = 0;
      this.elapsed = 0;
      this.updateUV();
    }
  }

  update(dt) {
    if (this.cols <= 1) return;
    const activeFps = this.currentRow === 1 ? this.fps * 1.75 : this.fps;
    this.elapsed += dt;
    if (this.elapsed >= 1 / activeFps) {
      this.elapsed %= (1 / activeFps);
      this.currentFrame = (this.currentFrame + 1) % this.cols;
      this.updateUV();
    }
  }

  updateUV() {
    this.texture.offset.x = this.currentFrame / this.cols;
    // Three.js UV 的 Y=0 在圖片底部，因此 Row 0 對應最上方
    this.texture.offset.y = (this.rows - 1 - this.currentRow) / this.rows;
  }
}

// 為每個 48×48 像素格自動加上 1px 深色輪廓描邊，提升 HD-2D 沙地辨識度
export function applyPixelOutline(canvas, cols, rows, outlineColor = [22, 16, 18, 255]) {
  const ctx = canvas.getContext('2d');
  const fw = Math.floor(canvas.width / cols);
  const fh = Math.floor(canvas.height / rows);

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const imgData = ctx.getImageData(c * fw, r * fh, fw, fh);
      const src = new Uint8ClampedArray(imgData.data);
      const dst = imgData.data;

      for (let y = 1; y < fh - 1; y++) {
        for (let x = 1; x < fw - 1; x++) {
          const idx = (y * fw + x) * 4;
          if (src[idx + 3] === 0) {
            const hasNeighbor =
              src[((y - 1) * fw + x) * 4 + 3] > 180 ||
              src[((y + 1) * fw + x) * 4 + 3] > 180 ||
              src[(y * fw + (x - 1)) * 4 + 3] > 180 ||
              src[(y * fw + (x + 1)) * 4 + 3] > 180;
            if (hasNeighbor) {
              dst[idx] = outlineColor[0];
              dst[idx + 1] = outlineColor[1];
              dst[idx + 2] = outlineColor[2];
              dst[idx + 3] = outlineColor[3];
            }
          }
        }
      }
      ctx.putImageData(imgData, c * fw, r * fh);
    }
  }
}

// 繪製 4 位主角、4 隻寵物與 3 隻荒漠魔物的專屬 4×2 (192×96) 動態像素精靈圖
let _activePlayerAppearance = {
  gender: 'male',
  hairStyle: 'spiky',
  hairColor: '#e06938',
  outfitColor: '#39748a',
  skinColor: '#ffdbb8'
};

function _shadeHex(hex, delta) {
  const clean = String(hex || '#888888').replace('#', '');
  const n = parseInt(clean.length === 3 ? clean.split('').map(c => c + c).join('') : clean, 16);
  if (Number.isNaN(n)) return hex;
  const r = Math.max(0, Math.min(255, ((n >> 16) & 255) + delta));
  const g = Math.max(0, Math.min(255, ((n >> 8) & 255) + delta));
  const b = Math.max(0, Math.min(255, (n & 255) + delta));
  return `#${((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1)}`;
}

export function setPlayerAppearance(appearance) {
  if (!appearance || typeof appearance !== 'object') return _activePlayerAppearance;
  _activePlayerAppearance = { ..._activePlayerAppearance, ...appearance };
  return _activePlayerAppearance;
}

export function getPlayerAppearance() {
  return { ..._activePlayerAppearance };
}

export function renderPlayerPreviewCanvas(canvas, appearance, frame = 0) {
  if (!canvas) return;
  const fw = 48, fh = 48;
  const off = document.createElement('canvas');
  off.width = fw;
  off.height = fh;
  const octx = off.getContext('2d');
  octx.imageSmoothingEnabled = false;
  drawUnitPixelFrame(octx, 'p1', frame % 4, false, appearance || _activePlayerAppearance);
  applyPixelOutline(off, 1, 1);

  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(off, 0, 0, fw, fh, 0, 0, canvas.width, canvas.height);
}

export function refreshPlayerSpriteSheet(appearance, meshes = []) {
  const app = setPlayerAppearance(appearance);
  const newSheet = createUnitDefaultSheetCanvas('p1', app);
  const reg = customSpriteRegistry['p1'];
  if (reg && reg.canvas) {
    const ctx = reg.canvas.getContext('2d');
    ctx.clearRect(0, 0, reg.canvas.width, reg.canvas.height);
    ctx.drawImage(newSheet, 0, 0);
    if (reg.texture) reg.texture.needsUpdate = true;
  } else {
    const tex = new THREE.CanvasTexture(newSheet);
    tex.colorSpace = THREE.SRGBColorSpace;
    customSpriteRegistry['p1'] = { texture: tex, cols: 4, rows: 2, canvas: newSheet };
  }
  meshes.forEach((m) => {
    if (!m) return;
    if (m.material && m.material.map) m.material.map.needsUpdate = true;
    if (m.customDepthMaterial && m.customDepthMaterial.map) m.customDepthMaterial.map.needsUpdate = true;
  });
}

export function createUnitDefaultSheetCanvas(unitId, appearance = null) {
  const fw = 48, fh = 48, cols = 4, rows = 2;
  const canvas = document.createElement('canvas');
  canvas.width = fw * cols;
  canvas.height = fh * rows;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;

  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      ctx.save();
      ctx.translate(col * fw, row * fh);
      drawUnitPixelFrame(ctx, unitId, col, row === 1, appearance);
      ctx.restore();
    }
  }

  applyPixelOutline(canvas, cols, rows);
  return canvas;
}

export function drawUnitPixelFrame(ctx, unitId, f, isAtk, appearance = null) {
  const R = (x, y, w, h, color) => {
    ctx.fillStyle = color;
    ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
  };

  const bob = isAtk ? (f === 1 || f === 2 ? -2 : 0) : (f === 1 || f === 2 ? -1 : 0);
  const lunge = isAtk ? (f === 1 ? -4 : (f === 2 ? -6 : (f === 3 ? -2 : 1))) : 0;
  const sway = (f === 1 || f === 3) ? 1 : 0;

  if (unitId === 'p1') {
    // B.2.1b 參數化玩家外觀（探索與戰鬥共用同一程序化 Sprite）
    const app = appearance || _activePlayerAppearance;
    const hairBase = app.hairColor || '#e06938';
    const hairHi = _shadeHex(hairBase, 24);
    const hairLo = _shadeHex(hairBase, -26);
    const outfitBase = app.outfitColor || '#39748a';
    const outfitHi = _shadeHex(outfitBase, 16);
    const outfitLo = _shadeHex(outfitBase, -24);
    const skinBase = app.skinColor || '#ffdbb8';
    const hairStyle = app.hairStyle || 'spiky';
    const isFemale = app.gender === 'female';

    const x = 16 + lunge, y = 8 + bob;
    // 飄動頭帶尾 / 髮尾（長髮與高馬尾有後髮層）
    if (hairStyle === 'long') {
      R(x + 0, y + 6, 14, 15 + sway, hairLo);
      R(x + 1, y + 8, 12, 12 + sway, hairBase);
    } else if (hairStyle === 'ponytail') {
      R(x + 12, y + 3 + sway, 5, 11, hairBase);
      R(x + 15, y + 7 + sway, 4, 9, hairLo);
    } else {
      R(x + 12, y + 7 + sway, 6, 3, outfitBase);
      R(x + 16, y + 9 + sway, 4, 3, outfitLo);
    }
    // 髮型頂層
    if (hairStyle === 'spiky') {
      R(x + 1, y + 0, 12, 6, hairBase);
      R(x - 1, y + 2, 15, 5, hairHi);
      R(x + 4, y - 2, 6, 3, hairHi);
      R(x + 11, y + 1, 5, 4, hairLo);
    } else if (hairStyle === 'short') {
      R(x + 1, y + 1, 12, 6, hairBase);
      R(x + 2, y + 0, 10, 3, hairHi);
      R(x + 11, y + 3, 3, 5, hairLo);
    } else if (hairStyle === 'long') {
      R(x + 1, y + 0, 12, 6, hairBase);
      R(x + 2, y - 1, 10, 3, hairHi);
      R(x + 0, y + 5, 3, 12, hairBase);
      R(x + 11, y + 5, 3, 12, hairLo);
    } else {
      // ponytail
      R(x + 1, y + 1, 12, 6, hairBase);
      R(x + 3, y + 0, 8, 3, hairHi);
      R(x + 11, y + 3, 3, 3, outfitHi); // 髮束帶
    }
    // 頭帶與臉部
    R(x + 2, y + 6, 11, 2, outfitHi);
    R(x + 2, y + 8, 10, 7, skinBase);
    R(x + 3, y + 10, 2, 2, '#1d3557'); // 眼
    R(x + 8, y + 10, 2, 2, '#1d3557');
    if (isFemale) {
      R(x + 2, y + 10, 1, 1, '#3e2723');
      R(x + 10, y + 10, 1, 1, '#3e2723');
      R(x + 3, y + 13, 2, 1, '#f48fb1');
      R(x + 8, y + 13, 2, 1, '#f48fb1');
    }
    // 上衣＋腰帶＋護甲
    R(x + 2, y + 15, 11, 11, outfitBase);
    R(x + 3, y + 15, 9, 4, '#e7d5a8'); // 胸甲內襯
    R(x + 9, y + 15, 6, 5, '#9d7c54'); // 左肩圓護甲
    R(x + 2, y + 23, 11, 3, '#5d4037'); // 腰帶
    if (isFemale) {
      R(x + 1, y + 25, 13, 4, outfitLo); // 女性短擺外袍
      R(x + 3, y + 26, 9, 3, outfitBase);
    } else {
      R(x + 6, y + 25, 4, 5, '#6d4c41'); // 腰布
    }
    // 米白褲＋棕色長靴
    R(x + 2, y + 26, 4, 7, '#efe2b8');
    R(x + 8, y + 26, 4, 7, '#efe2b8');
    R(x + 1, y + 32, 5, 6, '#8d6442');
    R(x + 8, y + 32, 5, 6, '#8d6442');
    // 雙手銀白闊劍
    if (isAtk && (f === 1 || f === 2)) {
      R(x - 13, y + 16, 16, 4, '#eceff1');
      R(x - 11, y + 17, 12, 2, '#ffffff');
      R(x + 1, y + 14, 3, 8, '#f4b942');
      // 劍氣弧光
      R(x - 15, y + 10, 3, 16, '#ffe082');
    } else {
      R(x - 6, y + 4, 4, 15, '#eceff1');
      R(x - 5, y + 5, 2, 13, '#ffffff');
      R(x - 8, y + 18, 8, 2, '#f4b942');
      R(x - 4, y + 20, 3, 4, '#cfd8dc');
    }
  } else if (unitId === 'p2') {
    // 烏嚕 (狂野戰斧少女)：蓬鬆橘長髮、綠頭帶、斑馬紋短衣長襪、藍橘菱形裙甲、雙刃巨斧
    const x = 17 + lunge, y = 7 + bob;
    // 狂野橘色長髮
    R(x - 2, y + 1, 17, 17, '#e67e22');
    R(x + 1, y - 1, 11, 5, '#f39c12');
    R(x - 3, y + 8, 19, 10, '#d35400');
    // 綠頭帶與小麥膚色臉
    R(x + 2, y + 6, 10, 2, '#2e7d32');
    R(x + 2, y + 8, 10, 7, '#d99b66');
    R(x + 3, y + 10, 2, 2, '#3e2723');
    R(x + 8, y + 10, 2, 2, '#3e2723');
    // 斑馬紋短上衣與腰腹
    R(x + 2, y + 15, 10, 5, '#eceff1');
    R(x + 2, y + 16, 10, 1, '#263238');
    R(x + 3, y + 18, 8, 1, '#263238');
    R(x + 2, y + 15, 10, 1, '#d84315');
    R(x + 3, y + 20, 8, 4, '#d99b66');
    // 藍底橘菱形裙甲
    R(x + 2, y + 24, 10, 10, '#1e5b94');
    R(x + 2, y + 24, 10, 2, '#e65100');
    R(x + 5, y + 27, 4, 4, '#f57c00');
    R(x + 6, y + 28, 2, 2, '#1e5b94');
    // 斑馬紋長襪與棕短靴
    R(x + 2, y + 32, 4, 4, '#eceff1');
    R(x + 8, y + 32, 4, 4, '#eceff1');
    R(x + 2, y + 33, 4, 1, '#263238');
    R(x + 8, y + 34, 4, 1, '#263238');
    R(x + 1, y + 35, 5, 4, '#8d5b34');
    R(x + 8, y + 35, 5, 4, '#8d5b34');
    // 巨型雙刃戰斧
    if (isAtk && (f === 1 || f === 2)) {
      R(x - 12, y + 13, 15, 3, '#795548');
      R(x - 14, y + 7, 7, 15, '#90a4ae');
      R(x - 15, y + 9, 3, 11, '#eceff1');
      R(x - 16, y + 10, 2, 9, '#ffab00');
    } else {
      R(x - 4, y + 16, 3, 19, '#795548');
      R(x - 10, y + 23, 11, 10, '#78909c');
      R(x - 11, y + 25, 4, 6, '#cfd8dc');
    }
  } else if (unitId === 'p3') {
    // 托布 (金髮小魔術師)：金色短髮、紅領巾、藍綠雙排扣外套、深藍燈籠褲、藍寶珠魔杖
    const x = 17 + lunge, y = 9 + bob;
    // 金色短髮
    R(x + 1, y + 1, 12, 6, '#f2ca52');
    R(x + 0, y + 3, 14, 5, '#ffd966');
    // 臉部
    R(x + 2, y + 7, 10, 7, '#ffe0c2');
    R(x + 3, y + 9, 2, 2, '#1565c0');
    R(x + 8, y + 9, 2, 2, '#1565c0');
    // 紅領巾與藍綠雙排扣大衣
    R(x + 5, y + 14, 4, 4, '#c62828');
    R(x + 1, y + 14, 12, 12, '#478496');
    R(x + 6, y + 18, 1, 7, '#ffd54f'); // 金鈕扣
    R(x + 8, y + 18, 1, 7, '#ffd54f');
    R(x - 1, y + 16, 3, 6, '#5798ab');
    R(x + 12, y + 16, 3, 6, '#5798ab');
    // 深藍燈籠短褲＋白長襪＋棕鞋
    R(x + 2, y + 26, 4, 5, '#37474f');
    R(x + 8, y + 26, 4, 5, '#37474f');
    R(x + 3, y + 31, 3, 4, '#f5f5f5');
    R(x + 8, y + 31, 3, 4, '#f5f5f5');
    R(x + 2, y + 34, 4, 4, '#6d4c41');
    R(x + 8, y + 34, 4, 4, '#6d4c41');
    // 藍寶珠魔杖
    const staffY = isAtk && (f === 1 || f === 2) ? y + 6 : y + 13;
    R(x - 6, staffY + 4, 2, 17, '#90a4ae');
    R(x - 9, staffY, 7, 7, '#0288d1');
    R(x - 7, staffY + 1, 3, 3, '#b3e5fc');
    if (isAtk && (f === 1 || f === 2)) {
      R(x - 11, staffY - 2, 11, 2, '#80deea');
    }
  } else if (unitId === 'p4') {
    // 蘭斯 (白金長髮精靈弓手)：尖長精靈耳、白金長髮、鼠尾草綠金邊袍、白金靴、長弓
    const x = 17 + lunge, y = 7 + bob;
    // 白金長髮＋尖長精靈耳
    R(x + 1, y + 1, 12, 14, '#e8ead6');
    R(x + 2, y + 0, 10, 5, '#f5f7e8');
    R(x - 3, y + 8, 4, 2, '#ffdfc4'); // 左尖耳
    R(x + 13, y + 8, 4, 2, '#ffdfc4'); // 右尖耳
    // 臉部 (閉單眼瞄準神情)
    R(x + 2, y + 7, 10, 7, '#ffdfc4');
    R(x + 3, y + 10, 2, 2, '#37474f');
    R(x + 8, y + 10, 3, 1, '#37474f');
    // 鼠尾草綠金邊貴族袍＋棕斜帶
    R(x + 1, y + 14, 12, 13, '#88ab95');
    R(x + 1, y + 14, 12, 2, '#d4af37');
    R(x + 1, y + 25, 12, 2, '#d4af37');
    R(x + 2, y + 21, 10, 2, '#5d4037'); // 腰帶
    // 淺灰長褲＋白金高筒靴
    R(x + 2, y + 27, 4, 4, '#cfd8c6');
    R(x + 8, y + 27, 4, 4, '#cfd8c6');
    R(x + 2, y + 31, 4, 7, '#f1f1e6');
    R(x + 8, y + 31, 4, 7, '#f1f1e6');
    R(x + 2, y + 31, 4, 2, '#d4af37');
    R(x + 8, y + 31, 4, 2, '#d4af37');
    // 精靈長弓與翠綠光矢
    R(x - 6, y + 12, 3, 15, '#5d4037');
    R(x - 4, y + 11, 3, 2, '#8d6e63');
    R(x - 4, y + 26, 3, 2, '#8d6e63');
    R(x - 3, y + 13, 1, 13, '#e0e0e0');
    if (isAtk && (f === 1 || f === 2)) {
      R(x - 15, y + 18, 13, 2, '#69f0ae');
      R(x - 16, y + 17, 3, 4, '#ffffff');
    }
  } else if (unitId === 'pet1') {
    // 水龍蜥：水藍背鰭、厚實鱗甲、乳白腹甲、尾巴擺動
    const x = 14 + lunge, y = 14 + bob;
    R(x + 14, y + 16 + sway, 9, 5, '#0288d1'); // 尾
    R(x + 3, y + 5, 13, 10, '#29b6f6'); // 頭
    R(x + 1, y + 9, 6, 5, '#4fc3f7'); // 吻部
    R(x + 5, y + 7, 3, 3, '#fff176'); // 眼
    R(x + 6, y + 8, 1, 2, '#111');
    R(x + 8, y + 2, 6, 4, '#00acc1'); // 背鰭
    R(x + 4, y + 14, 13, 12, '#039be5'); // 軀幹
    R(x + 4, y + 16, 7, 9, '#e1f5fe'); // 腹甲
    R(x + 3, y + 25, 5, 6, '#0277bd');
    R(x + 11, y + 25, 5, 6, '#0277bd');
    if (isAtk && (f === 1 || f === 2)) {
      R(x - 8, y + 10, 9, 6, '#80deea');
      R(x - 5, y + 12, 4, 2, '#ffffff');
    }
  } else if (unitId === 'pet2') {
    // 殺人螳螂：鮮綠鐮刀雙臂、銳利複眼
    const x = 15 + lunge, y = 12 + bob;
    R(x + 5, y + 4, 10, 7, '#66bb6a');
    R(x + 6, y + 6, 3, 3, '#ffeb3b');
    R(x + 8, y + 11, 10, 13, '#43a047');
    R(x + 14, y + 15, 7, 9, '#2e7d32');
    R(x + 6, y + 24, 3, 9, '#388e3c');
    R(x + 13, y + 24, 3, 9, '#388e3c');
    const scytheOff = isAtk && (f === 1 || f === 2) ? -6 : 0;
    R(x - 3 + scytheOff, y + 10, 9, 4, '#a5d6a7');
    R(x - 6 + scytheOff, y + 14, 5, 9, '#e8f5e9');
  } else if (unitId === 'pet3') {
    // 綠翼使魔 (對應第 4 張立繪右上角綠色小惡魔)：捲曲長觸角、蝙蝠翼、懸浮上下浮動
    const floatY = Math.round(Math.sin((f / 4) * Math.PI * 2) * 3);
    const x = 15 + lunge, y = 10 + floatY;
    const wingY = (f % 2 === 0) ? -3 : 3;
    // 捲曲觸角
    R(x + 8, y - 2, 3, 5, '#7cb342');
    R(x + 10, y - 3, 4, 2, '#9ccc65');
    // 蝙蝠雙翼
    R(x + 12, y + 7 + wingY, 10, 6, '#689f38');
    R(x + 18, y + 10 + wingY, 5, 5, '#9ccc65');
    R(x - 3, y + 9 - wingY, 8, 5, '#558b2f');
    // 身體與大眼
    R(x + 4, y + 4, 10, 10, '#7cb342');
    R(x + 5, y + 7, 3, 3, '#fff59d');
    R(x + 6, y + 8, 1, 2, '#212121');
    R(x + 6, y + 14, 8, 8, '#558b2f');
    R(x + 13, y + 18, 6, 3, '#7cb342');
    if (isAtk && (f === 1 || f === 2)) {
      R(x - 9, y + 8, 9, 5, '#b2ff59');
    }
  } else if (unitId === 'pet4') {
    // 赤目石像鬼：石青灰身軀、發光赤眼、巨大石翼
    const x = 14 + lunge, y = 10 + bob;
    const wingLift = (f % 2 === 0) ? -2 : 2;
    R(x + 12, y + 6 + wingLift, 11, 11, '#546e7a');
    R(x + 15, y + 8 + wingLift, 7, 6, '#78909c');
    R(x + 4, y + 6, 11, 9, '#78909c');
    R(x + 5, y + 9, 3, 2, '#ff1744'); // 赤目
    R(x + 10, y + 9, 2, 2, '#ff1744');
    R(x + 4, y + 15, 12, 13, '#607d8b');
    R(x + 3, y + 28, 5, 7, '#455a64');
    R(x + 11, y + 28, 5, 7, '#455a64');
    if (isAtk && (f === 1 || f === 2)) {
      R(x - 8, y + 12, 10, 6, '#ff6d00');
    }
  } else if (unitId === 'e1') {
    // 荒漠狂暴沙魔 (BOSS，朝右面向我方)：紅金王冠頭巾、熾黃魔眼、獠牙、巨大炎紋彎刀
    const x = 10 - lunge, y = 4 + bob;
    // 紅金王冠與頭巾
    R(x + 6, y + 1, 16, 6, '#b71c1c');
    R(x + 10, y - 1, 8, 3, '#ffd54f');
    R(x + 13, y + 2, 3, 3, '#00e5ff');
    // 暗紅沙魔身軀
    R(x + 4, y + 7, 20, 14, '#c84b20');
    R(x + 2, y + 14, 24, 15, '#a93818');
    // 發光魔眼與利齒
    R(x + 10, y + 10, 4, 3, '#ffeb3b');
    R(x + 18, y + 10, 4, 3, '#ffeb3b');
    R(x + 11, y + 16, 10, 4, '#2a0c06');
    R(x + 12, y + 16, 2, 3, '#ffffff');
    R(x + 16, y + 16, 2, 3, '#ffffff');
    R(x + 19, y + 16, 2, 3, '#ffffff');
    // 金色肩甲與披風
    R(x + 1, y + 16, 6, 6, '#ffb300');
    R(x + 21, y + 16, 6, 6, '#ffb300');
    R(x + 6, y + 29, 7, 11, '#5d2010');
    R(x + 16, y + 29, 7, 11, '#5d2010');
    // 巨型沙漠彎刀
    if (isAtk && (f === 1 || f === 2)) {
      R(x + 24, y + 12, 13, 5, '#eceff1');
      R(x + 28, y + 8, 9, 13, '#ff9100');
    } else {
      R(x + 25, y + 8, 5, 19, '#cfd8dc');
      R(x + 27, y + 6, 4, 7, '#ffffff');
      R(x + 23, y + 25, 8, 3, '#ffd54f');
    }
  } else if (unitId === 'e2') {
    // 劇毒仙人掌怪 (朝右)：鮮綠多刺柱體、頭頂沙漠紅花、怒目
    const x = 14 - lunge, y = 9 + bob;
    // 頭頂紅花
    R(x + 6, y + 0, 8, 4, '#e53935');
    R(x + 8, y + 1, 4, 2, '#ffd54f');
    // 主幹與雙臂
    R(x + 5, y + 4, 11, 25, '#388e3c');
    R(x + 7, y + 5, 2, 23, '#66bb6a');
    R(x + 12, y + 5, 2, 23, '#2e7d32');
    R(x - 1, y + 12, 6, 8, '#388e3c');
    R(x + 16, y + 10, 6, 9, '#388e3c');
    // 怒目與毒刺
    R(x + 8, y + 10, 3, 3, '#ffeb3b');
    R(x + 13, y + 10, 3, 3, '#ffeb3b');
    R(x + 9, y + 15, 5, 3, '#1b5e20');
    R(x + 5, y + 29, 4, 7, '#2e7d32');
    R(x + 12, y + 29, 4, 7, '#2e7d32');
    if (isAtk && (f === 1 || f === 2)) {
      R(x + 22, y + 11, 9, 2, '#b9f6ca');
      R(x + 24, y + 16, 8, 2, '#b9f6ca');
    }
  } else if (unitId === 'e4') {
    // 暗影幽靈 (地城巡邏怪，朝右)：懸浮紫藍幽靈兜帽、青白鬼眼、飄動幽影殘袍與鬼火
    const floatY = Math.round(Math.sin((f / 4) * Math.PI * 2) * 3);
    const x = 13 - lunge, y = 7 + floatY;
    // 幽冥斗篷兜帽
    R(x + 5, y + 2, 14, 12, '#4a148c');
    R(x + 7, y + 0, 10, 4, '#6a1b9a');
    R(x + 7, y + 6, 11, 7, '#160824'); // 兜帽陰影
    // 發光青色鬼眼
    R(x + 10, y + 8, 3, 2, '#00e5ff');
    R(x + 15, y + 8, 3, 2, '#00e5ff');
    // 飄動幽影長袍與利爪
    R(x + 4, y + 14, 16, 14, '#5e239d');
    R(x + 6, y + 15, 11, 12, '#7b1fa2');
    R(x + 3, y + 27 + sway, 4, 6, '#380e6b');
    R(x + 9, y + 28 - sway, 4, 7, '#4a148c');
    R(x + 15, y + 27 + sway, 4, 5, '#380e6b');
    // 靈魂鬼火球
    const orbX = isAtk && (f === 1 || f === 2) ? x + 26 : x + 21;
    R(orbX, y + 12 - sway, 6, 6, '#00e5ff');
    R(orbX + 1, y + 13 - sway, 4, 4, '#e0f7fa');
  } else if (unitId === 'e5') {
    // 古代石魔像 (地城重裝怪，朝右)：巨大苔蘚岩塊身軀、胸口橘金古代符文核心、巨石拳
    const x = 9 - lunge, y = 5 + bob;
    // 巨岩雙肩與頭部
    R(x + 8, y + 2, 14, 9, '#607d8b');
    R(x + 10, y + 1, 10, 3, '#4caf50'); // 古老苔蘚
    R(x + 12, y + 5, 3, 2, '#ff9100'); // 符文獨眼
    R(x + 17, y + 5, 3, 2, '#ff9100');
    // 寬闊石塊軀幹與發光橘金核心
    R(x + 3, y + 11, 24, 17, '#546e7a');
    R(x + 5, y + 12, 20, 14, '#78909c');
    R(x + 12, y + 15, 7, 7, '#ff6d00'); // 能量核心
    R(x + 14, y + 17, 3, 3, '#fff59d');
    // 厚重巨岩雙腳
    R(x + 5, y + 28, 8, 10, '#455a64');
    R(x + 17, y + 28, 8, 10, '#455a64');
    // 巨石重拳
    const fistOff = isAtk && (f === 1 || f === 2) ? 9 : 0;
    R(x + 23 + fistOff, y + 13, 10, 12, '#607d8b');
    R(x + 25 + fistOff, y + 15, 6, 8, '#b0bec5');
    if (isAtk && (f === 1 || f === 2)) {
      R(x + 33, y + 12, 4, 14, '#ffab00');
    }
  } else if (unitId === 'e6') {
    // 遺跡暗黑法老 (地城 BOSS，朝右)：金紫條紋法老冠、發光紫紅魔眼、暗黑王袍與懸浮安卡權杖
    const floatY = Math.round(Math.sin((f / 4) * Math.PI * 2) * 2);
    const x = 10 - lunge, y = 3 + floatY;
    // 金紫條紋法老頭冠 (Nemes)
    R(x + 5, y + 2, 18, 11, '#1a237e');
    R(x + 5, y + 3, 18, 2, '#ffd54f');
    R(x + 5, y + 7, 18, 2, '#ffd54f');
    R(x + 12, y + 0, 4, 4, '#ff1744'); // 眼鏡蛇額飾寶石
    // 暗黑木乃伊面具與紫紅發光眼
    R(x + 9, y + 5, 11, 9, '#263238');
    R(x + 11, y + 8, 3, 2, '#ff4081');
    R(x + 16, y + 8, 3, 2, '#ff4081');
    // 金領王袍與懸浮暗影長裙
    R(x + 6, y + 14, 16, 4, '#ffd54f');
    R(x + 4, y + 18, 20, 18, '#311b92');
    R(x + 11, y + 18, 6, 18, '#ffd54f');
    R(x + 6, y + 36, 5, 6, '#1a103c');
    R(x + 16, y + 36, 5, 6, '#1a103c');
    // 懸浮安卡魔杖與暗紫神力光球
    const staffX = isAtk && (f === 1 || f === 2) ? x + 28 : x + 24;
    R(staffX, y + 10, 3, 24, '#ffd54f');
    R(staffX - 3, y + 14, 9, 3, '#ffd54f');
    R(staffX - 2, y + 5, 7, 6, '#ffd54f');
    R(staffX, y + 7, 3, 2, '#e040fb');
    if (isAtk && (f === 1 || f === 2)) {
      R(staffX + 4, y + 4, 8, 12, '#e040fb');
      R(staffX + 6, y + 6, 4, 8, '#ffffff');
    }
  } else {
    // 遺跡武裝骸骨 (e3，朝右)：蒼白頭骨、殘破沙漠披風、長槍與圓盾
    const x = 14 - lunge, y = 8 + bob;
    // 殘破披風
    R(x + 2, y + 12, 10, 18, '#6d4c41');
    // 骷髏頭與紅眼
    R(x + 6, y + 3, 11, 10, '#eceff1');
    R(x + 9, y + 7, 2, 2, '#ff1744');
    R(x + 14, y + 7, 2, 2, '#ff1744');
    R(x + 8, y + 11, 7, 2, '#b0bec5');
    // 肋骨與下肢
    R(x + 7, y + 14, 9, 12, '#cfd8dc');
    R(x + 8, y + 16, 7, 2, '#37474f');
    R(x + 8, y + 20, 7, 2, '#37474f');
    R(x + 7, y + 26, 3, 11, '#eceff1');
    R(x + 13, y + 26, 3, 11, '#eceff1');
    // 骨盾與長槍
    R(x + 15, y + 15, 6, 11, '#8d6e63');
    R(x + 16, y + 17, 4, 7, '#ffd54f');
    const spearOff = isAtk && (f === 1 || f === 2) ? 7 : 0;
    R(x + 16 + spearOff, y + 14, 15, 2, '#795548');
    R(x + 29 + spearOff, y + 12, 5, 6, '#eceff1');
  }
}


export const _glowTexCache = {};
export function createSoftGlowSprite(hexColor = '#ffab40', size = 3.2, opacity = 0.38) {
  const key = typeof hexColor === 'number' ? '#' + hexColor.toString(16).padStart(6, '0') : String(hexColor);
  let tex = _glowTexCache[key];
  if (!tex) {
    const cv = document.createElement('canvas');
    cv.width = 64;
    cv.height = 64;
    const ctx = cv.getContext('2d');
    const grad = ctx.createRadialGradient(32, 32, 2, 32, 32, 32);
    grad.addColorStop(0, key);
    grad.addColorStop(0.42, key + '88');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 64, 64);
    tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    _glowTexCache[key] = tex;
  }
  const mat = new THREE.SpriteMaterial({
    map: tex,
    transparent: true,
    opacity,
    blending: THREE.AdditiveBlending,
    depthWrite: false
  });
  const sp = new THREE.Sprite(mat);
  sp.scale.set(size, size, 1);
  return sp;
}

export function createEliteTintedSheetCanvas(unitId) {
  const baseCanvas = customSpriteRegistry[unitId]?.canvas || createUnitDefaultSheetCanvas(unitId);
  const w = baseCanvas.width;
  const h = baseCanvas.height;
  const out = document.createElement('canvas');
  out.width = w;
  out.height = h;
  const ctx = out.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(baseCanvas, 0, 0);

  // B.2.2b: 獨立色板轉換（金紅高光調，絕不污染普通版 canvas，亦非單純乘暗）
  const imgData = ctx.getImageData(0, 0, w, h);
  const d = imgData.data;
  for (let i = 0; i < d.length; i += 4) {
    const a = d[i + 3];
    if (a < 16) continue;
    const r = d[i];
    const g = d[i + 1];
    const b = d[i + 2];
    const lum = 0.299 * r + 0.587 * g + 0.114 * b;
    // 保留極深黑描邊（lum < 26）維持像素輪廓清晰
    if (lum < 26) {
      d[i] = Math.min(255, Math.round(r * 1.15 + 14));
      d[i + 1] = Math.min(255, Math.round(g * 0.75 + 4));
      d[i + 2] = Math.round(b * 0.65);
      continue;
    }
    // 亮部偏向耀金色、中暗部偏向緋紅赤金，讓玩家一眼區分精英與普通個體
    const t = Math.min(1, lum / 220);
    const nr = Math.min(255, Math.round(135 + t * 120));
    const ng = Math.min(255, Math.round(36 + t * t * 185));
    const nb = Math.min(255, Math.round(18 + Math.max(0, t - 0.55) * 95));
    d[i] = Math.round(r * 0.18 + nr * 0.82);
    d[i + 1] = Math.round(g * 0.18 + ng * 0.82);
    d[i + 2] = Math.round(b * 0.12 + nb * 0.88);
  }
  ctx.putImageData(imgData, 0, 0);
  return out;
}

export function getSpriteCacheEntry(cacheKey) {
  return customSpriteRegistry[cacheKey] || null;
}

export function createAnimatedBillboardUnit(unitId, size = 1.55, opts = {}) {
  const isElite = Boolean(opts && opts.isElite);
  const cacheKey = isElite ? `${unitId}__elite` : unitId;
  let tex, cols = 4, rows = 2;
  if (customSpriteRegistry[cacheKey]) {
    const reg = customSpriteRegistry[cacheKey];
    tex = reg.imageElement ? new THREE.Texture(reg.imageElement) : new THREE.CanvasTexture(reg.canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    cols = reg.cols;
    rows = reg.rows;
  } else {
    const sheetCanvas = isElite ? createEliteTintedSheetCanvas(unitId) : createUnitDefaultSheetCanvas(unitId);
    tex = new THREE.CanvasTexture(sheetCanvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    customSpriteRegistry[cacheKey] = { texture: tex, cols: 4, rows: 2, canvas: sheetCanvas, isElite };
  }

  const animator = new SpriteSheetAnimator(tex, cols, rows, 5.5);
  const geo = new THREE.PlaneGeometry(size, size);
  geo.translate(0, size / 2, 0); // 軸心位於腳底

  const mat = new THREE.MeshStandardMaterial({
    map: tex,
    alphaTest: 0.5,
    roughness: 0.82,
    metalness: 0.0,
    side: THREE.DoubleSide
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.customDepthMaterial = new THREE.MeshDepthMaterial({
    depthPacking: THREE.RGBADepthPacking,
    map: tex,
    alphaTest: 0.5
  });

  return { mesh, animator };
}



// ============================================================================
// NPC 村民通用程序化像素造型系統（6 款基礎 × 參數化調色盤，4×2 Sheet，獨立快取）
// ============================================================================
export const VILLAGER_TYPES = ['elderA', 'elderB', 'man', 'woman', 'childA', 'childB'];

export const VILLAGER_SIZE_BY_TYPE = {
  elderA: 1.35,
  elderB: 1.35,
  man: 1.48,
  woman: 1.48,
  childA: 0.90,
  childB: 0.90
};

export const VILLAGER_DEFAULT_PALETTES = {
  elderA: { hair: '#eceff1', outfit: '#455a64', skin: '#f3cfb3', accent: '#8d6e63' },
  elderB: { hair: '#cfd8dc', outfit: '#6a4c6e', skin: '#f5d4bc', accent: '#e57373' },
  man:    { hair: '#4e342e', outfit: '#3b6e8c', skin: '#ecc098', accent: '#5d4037' },
  woman:  { hair: '#6d4c41', outfit: '#b85042', skin: '#ffdbb8', accent: '#fff8e1' },
  childA: { hair: '#3e2723', outfit: '#ef6c00', skin: '#ffdbb8', accent: '#37474f' },
  childB: { hair: '#5d3428', outfit: '#ec407a', skin: '#ffe0c2', accent: '#fff59d' }
};

export function normalizeVillagerPalette(type = 'man', palette = {}) {
  const t = VILLAGER_TYPES.includes(type) ? type : 'man';
  const def = VILLAGER_DEFAULT_PALETTES[t];
  const src = palette && typeof palette === 'object' ? palette : {};
  return {
    hair: String(src.hair || src.hairColor || def.hair).toLowerCase(),
    outfit: String(src.outfit || src.outfitColor || def.outfit).toLowerCase(),
    skin: String(src.skin || src.skinColor || def.skin).toLowerCase(),
    accent: String(src.accent || def.accent).toLowerCase()
  };
}

export function getVillagerCacheKey(type = 'man', palette = {}) {
  const t = VILLAGER_TYPES.includes(type) ? type : 'man';
  const pal = normalizeVillagerPalette(t, palette);
  return `villager:${t}:${pal.hair}|${pal.outfit}|${pal.skin}|${pal.accent}`;
}

function drawVillagerPixelFrame(ctx, type, pal, f, isWaveRow) {
  const R = (x, y, w, h, color) => {
    ctx.fillStyle = color;
    ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
  };

  const hair = pal.hair;
  const hairHi = _shadeHex(hair, 22);
  const hairLo = _shadeHex(hair, -24);
  const outfit = pal.outfit;
  const outfitHi = _shadeHex(outfit, 18);
  const outfitLo = _shadeHex(outfit, -24);
  const skin = pal.skin;
  const skinLo = _shadeHex(skin, -18);
  const accent = pal.accent;
  const accentLo = _shadeHex(accent, -22);
  const shoeCol = '#5d4037';
  const eyeCol = '#1e2736';

  // 行走 2 幀（f=1 左腳前跨、f=3 右腳前跨；f=0/2 正面站立）
  const leftStep = f === 1 ? -1 : (f === 3 ? 1 : 0);
  const rightStep = f === 3 ? -1 : (f === 1 ? 1 : 0);
  const bob = (f === 1 || f === 3) ? -1 : 0;
  const waveLift = isWaveRow && (f === 1 || f === 2) ? -3 : 0;

  if (type === 'elderA') {
    // 老人 A：白髮＋長鬍鬚、拄拐杖、微微駝背、長袍
    const x = 16, y = 11 + bob;
    // 微駝背頭肩（頭微前傾下移）
    R(x + 2, y + 1, 12, 4, hair);
    R(x + 3, y + 0, 10, 2, hairHi);
    R(x + 1, y + 4, 3, 4, hairLo);
    R(x + 12, y + 4, 3, 4, hairLo);
    // 臉部與濃眉慈眼
    R(x + 3, y + 5, 10, 6, skin);
    R(x + 4, y + 6, 3, 1, hair); // 白眉
    R(x + 9, y + 6, 3, 1, hair);
    R(x + 4, y + 7, 2, 2, eyeCol);
    R(x + 10, y + 7, 2, 2, eyeCol);
    // 長白鬍鬚
    R(x + 3, y + 10, 10, 3, hair);
    R(x + 4, y + 13, 8, 3, hairHi);
    R(x + 5, y + 16, 6, 2, hairLo);
    // 微駝背寬長袍與披肩
    R(x + 1, y + 13, 14, 17, outfit);
    R(x + 2, y + 13, 12, 4, outfitHi); // 肩背弧度
    R(x + 6, y + 17, 4, 13, outfitLo); // 長袍中縫
    R(x + 2, y + 22, 12, 2, accent);   // 腰帶
    // 左手袖＋右手持木拐杖
    R(x - 1, y + 15 + waveLift, 3, 8, outfitLo);
    R(x - 1, y + 22 + waveLift, 2, 2, skin);
    R(x + 14, y + 16, 3, 7, outfitLo);
    R(x + 15, y + 21, 2, 2, skin);
    // 木拐杖（彎柄＋直杖落地）
    R(x + 16, y + 14, 4, 2, accent);
    R(x + 18, y + 15, 2, 20, accent);
    R(x + 18, y + 16, 1, 18, accentLo);
    // 袍下雙鞋（左右交替）
    R(x + 3, y + 30 + leftStep, 4, 4, shoeCol);
    R(x + 9, y + 30 + rightStep, 4, 4, shoeCol);
  } else if (type === 'elderB') {
    // 老人 B：灰髮髻、暖色圍巾、微微駝背、長裙/長袍
    const x = 16, y = 11 + bob;
    // 頭頂圓髮髻
    R(x + 5, y - 2, 6, 4, hairHi);
    R(x + 6, y - 3, 4, 2, hair);
    R(x + 2, y + 2, 12, 4, hair);
    R(x + 1, y + 5, 3, 5, hairLo);
    R(x + 12, y + 5, 3, 5, hairLo);
    // 臉部（微笑）
    R(x + 3, y + 6, 10, 6, skin);
    R(x + 4, y + 8, 2, 2, eyeCol);
    R(x + 10, y + 8, 2, 2, eyeCol);
    R(x + 6, y + 10, 4, 1, skinLo);
    // 暖色圍巾（垂墜一端）
    R(x + 2, y + 12, 12, 3, accent);
    R(x + 10, y + 14, 3, 6, accent);
    R(x + 11, y + 15, 2, 5, accentLo);
    // 微駝背長袍裙裝
    R(x + 2, y + 15, 12, 10, outfit);
    R(x + 1, y + 23, 14, 8, outfitLo);
    R(x + 3, y + 24, 10, 7, outfit);
    R(x + 1, y + 29, 14, 2, accent); // 裙邊飾條
    // 雙手
    R(x - 1, y + 16 + waveLift, 3, 7, outfitHi);
    R(x - 1, y + 22 + waveLift, 2, 2, skin);
    R(x + 14, y + 16, 3, 7, outfitHi);
    R(x + 15, y + 22, 2, 2, skin);
    // 雙鞋
    R(x + 3, y + 31 + leftStep, 4, 3, shoeCol);
    R(x + 9, y + 31 + rightStep, 4, 3, shoeCol);
  } else if (type === 'man') {
    // 男人：短髮、襯衫＋皮腰帶、長褲、壯實寬肩身形
    const x = 15, y = 7 + bob;
    // 俐落短髮
    R(x + 3, y + 1, 12, 5, hair);
    R(x + 4, y + 0, 10, 2, hairHi);
    R(x + 2, y + 3, 2, 4, hairLo);
    R(x + 14, y + 3, 2, 4, hairLo);
    // 臉部
    R(x + 4, y + 6, 10, 7, skin);
    R(x + 5, y + 8, 2, 2, eyeCol);
    R(x + 11, y + 8, 2, 2, eyeCol);
    R(x + 7, y + 11, 4, 1, skinLo);
    // 寬肩壯實襯衫＋背心領口＋腰帶
    R(x + 1, y + 13, 16, 12, outfit);
    R(x + 2, y + 13, 14, 3, outfitHi);
    R(x + 7, y + 13, 4, 4, '#f5efe0'); // 襯衫領口
    R(x + 2, y + 22, 14, 3, accent);   // 皮腰帶
    R(x + 8, y + 22, 2, 3, '#ffd54f'); // 金屬皮帶扣
    // 粗壯雙臂
    R(x - 2, y + 14 + waveLift, 3, 9, outfitLo);
    R(x - 2, y + 22 + waveLift, 3, 3, skin);
    R(x + 17, y + 14, 3, 9, outfitLo);
    R(x + 17, y + 22, 3, 3, skin);
    // 長褲＋厚底靴（左右腳交替）
    const pantCol = '#455a64';
    const pantHi = '#546e7a';
    R(x + 3, y + 25 + leftStep, 5, 9, pantCol);
    R(x + 4, y + 25 + leftStep, 2, 8, pantHi);
    R(x + 10, y + 25 + rightStep, 5, 9, pantCol);
    R(x + 11, y + 25 + rightStep, 2, 8, pantHi);
    R(x + 2, y + 34 + leftStep, 6, 4, shoeCol);
    R(x + 10, y + 34 + rightStep, 6, 4, shoeCol);
  } else if (type === 'woman') {
    // 女人：長髮、連身裙＋圍裙、身形纖細
    const x = 16, y = 7 + bob;
    // 後層長髮
    R(x + 1, y + 4, 14, 14, hairLo);
    R(x + 2, y + 1, 12, 5, hair);
    R(x + 3, y + 0, 10, 2, hairHi);
    R(x + 1, y + 6, 3, 11, hair);
    R(x + 12, y + 6, 3, 11, hair);
    // 臉部（腮紅）
    R(x + 3, y + 6, 10, 7, skin);
    R(x + 4, y + 8, 2, 2, eyeCol);
    R(x + 10, y + 8, 2, 2, eyeCol);
    R(x + 4, y + 11, 2, 1, '#f48fb1');
    R(x + 10, y + 11, 2, 1, '#f48fb1');
    // 纖細連身裙＋白色圍裙
    R(x + 3, y + 13, 10, 9, outfit);
    R(x + 4, y + 13, 8, 2, outfitHi);
    R(x + 2, y + 21, 12, 11, outfit);
    R(x + 1, y + 28, 14, 4, outfitLo); // 裙擺微張
    // 白色圍裙＋腰結
    R(x + 4, y + 20, 8, 10, accent);
    R(x + 3, y + 20, 10, 2, accent);
    // 纖細雙臂
    R(x + 0, y + 14 + waveLift, 3, 8, outfitHi);
    R(x + 0, y + 21 + waveLift, 2, 2, skin);
    R(x + 13, y + 14, 3, 8, outfitHi);
    R(x + 14, y + 21, 2, 2, skin);
    // 細腿與鞋
    R(x + 4, y + 32 + leftStep, 3, 3, skin);
    R(x + 9, y + 32 + rightStep, 3, 3, skin);
    R(x + 3, y + 35 + leftStep, 4, 3, shoeCol);
    R(x + 9, y + 35 + rightStep, 4, 3, shoeCol);
  } else if (type === 'childA') {
    // 小朋友 A：短髮、短褲、活潑張臂姿勢（配合 0.90 plane 呈現約成人 60% 身高）
    const x = 16, y = 13 + bob;
    // 蓬鬆短髮
    R(x + 2, y + 0, 12, 5, hair);
    R(x + 4, y - 1, 8, 2, hairHi);
    R(x + 1, y + 3, 2, 3, hairLo);
    R(x + 13, y + 3, 2, 3, hairLo);
    // 圓潤童臉＋大眼
    R(x + 2, y + 5, 12, 8, skin);
    R(x + 4, y + 7, 2, 3, eyeCol);
    R(x + 10, y + 7, 2, 3, eyeCol);
    R(x + 4, y + 10, 2, 1, '#f48fb1');
    R(x + 10, y + 10, 2, 1, '#f48fb1');
    // 活潑上衣＋張開雙臂
    R(x + 3, y + 13, 10, 9, outfit);
    R(x + 5, y + 13, 6, 2, outfitHi);
    const armBounce = (f === 1 || f === 3) ? -2 : 0;
    R(x - 1, y + 13 + armBounce + waveLift, 4, 5, outfitHi);
    R(x - 1, y + 17 + armBounce + waveLift, 2, 2, skin);
    R(x + 13, y + 13 - armBounce, 4, 5, outfitHi);
    R(x + 15, y + 17 - armBounce, 2, 2, skin);
    // 短褲＋露小腿＋運動鞋
    R(x + 3, y + 22, 10, 4, accent);
    R(x + 4, y + 26 + leftStep, 3, 4, skin);
    R(x + 9, y + 26 + rightStep, 3, 4, skin);
    R(x + 3, y + 29 + leftStep, 4, 3, shoeCol);
    R(x + 9, y + 29 + rightStep, 4, 3, shoeCol);
  } else {
    // 小朋友 B (childB)：雙辮／雙馬尾、可愛裙仔、活潑姿勢
    const x = 16, y = 13 + bob;
    const braidSway = (f === 1 || f === 3) ? 1 : 0;
    // 雙馬尾／雙辮
    R(x - 2, y + 3 + braidSway, 4, 9, hairLo);
    R(x + 14, y + 3 - braidSway, 4, 9, hairLo);
    R(x + 0, y + 3, 2, 2, accent); // 左髮飾
    R(x + 14, y + 3, 2, 2, accent); // 右髮飾
    // 瀏海與頂髮
    R(x + 2, y + 0, 12, 5, hair);
    R(x + 4, y - 1, 8, 2, hairHi);
    // 圓潤童臉＋大眼＋腮紅
    R(x + 2, y + 5, 12, 8, skin);
    R(x + 4, y + 7, 2, 3, eyeCol);
    R(x + 10, y + 7, 2, 3, eyeCol);
    R(x + 3, y + 10, 2, 1, '#f48fb1');
    R(x + 11, y + 10, 2, 1, '#f48fb1');
    // 可愛裙仔＋領結
    R(x + 3, y + 13, 10, 7, outfit);
    R(x + 6, y + 13, 4, 2, accent);
    R(x + 2, y + 19, 12, 7, outfit);
    R(x + 1, y + 24, 14, 2, accent); // 裙邊花邊
    // 活潑小手
    const armBounce = (f === 1 || f === 3) ? -2 : 0;
    R(x + 0, y + 14 + armBounce + waveLift, 3, 6, outfitHi);
    R(x + 0, y + 19 + armBounce + waveLift, 2, 2, skin);
    R(x + 13, y + 14 - armBounce, 3, 6, outfitHi);
    R(x + 14, y + 19 - armBounce, 2, 2, skin);
    // 小腿＋白襪小鞋
    R(x + 4, y + 26 + leftStep, 3, 3, '#f5f5f5');
    R(x + 9, y + 26 + rightStep, 3, 3, '#f5f5f5');
    R(x + 3, y + 29 + leftStep, 4, 3, shoeCol);
    R(x + 9, y + 29 + rightStep, 4, 3, shoeCol);
  }
}

export function createVillagerSprite(type = 'man', palette = {}) {
  const safeType = VILLAGER_TYPES.includes(type) ? type : 'man';
  const pal = normalizeVillagerPalette(safeType, palette);
  const cacheKey = getVillagerCacheKey(safeType, pal);
  const defaultSize = VILLAGER_SIZE_BY_TYPE[safeType] || 1.48;

  if (customSpriteRegistry[cacheKey] && customSpriteRegistry[cacheKey].canvas) {
    const reg = customSpriteRegistry[cacheKey];
    return {
      cacheKey,
      type: safeType,
      palette: pal,
      canvas: reg.canvas,
      cols: reg.cols,
      rows: reg.rows,
      defaultSize
    };
  }

  const fw = 48, fh = 48, cols = 4, rows = 2;
  const canvas = document.createElement('canvas');
  canvas.width = fw * cols;
  canvas.height = fh * rows;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;

  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      ctx.save();
      ctx.translate(col * fw, row * fh);
      drawVillagerPixelFrame(ctx, safeType, pal, col, row === 1);
      ctx.restore();
    }
  }

  applyPixelOutline(canvas, cols, rows);

  // 快取只存共用 canvas，每次建立 billboard mesh 時各自 new CanvasTexture，避免離場 dispose 影響快取
  customSpriteRegistry[cacheKey] = {
    texture: null,
    cols,
    rows,
    canvas,
    isVillager: true,
    villagerType: safeType
  };

  return {
    cacheKey,
    type: safeType,
    palette: pal,
    canvas,
    cols,
    rows,
    defaultSize
  };
}

export function createVillagerBillboardUnit(type = 'man', palette = {}, sizeOverride = null) {
  const sp = createVillagerSprite(type, palette);
  const size = Number(sizeOverride) > 0 ? Number(sizeOverride) : sp.defaultSize;
  const tex = new THREE.CanvasTexture(sp.canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;

  // 村民只播 row 0 站立／行走循環，不播 attack row
  const animator = new SpriteSheetAnimator(tex, sp.cols, sp.rows, 4.2);
  const geo = new THREE.PlaneGeometry(size, size);
  geo.translate(0, size / 2, 0);

  const mat = new THREE.MeshStandardMaterial({
    map: tex,
    alphaTest: 0.5,
    roughness: 0.82,
    metalness: 0.0,
    side: THREE.DoubleSide
  });

  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.customDepthMaterial = new THREE.MeshDepthMaterial({
    depthPacking: THREE.RGBADepthPacking,
    map: tex,
    alphaTest: 0.5
  });

  return { mesh, animator, cacheKey: sp.cacheKey, size };
}
