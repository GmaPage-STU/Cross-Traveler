import { GAME_RULES } from '../data/rules.js';
import { gameState, owKeys, qualityState, rt } from '../core/state.js';
import { hooks } from '../core/hooks.js';

let _skipBound = false;
let _activeController = null;

function _getCfg() {
  return (GAME_RULES && GAME_RULES.battleTransition) || {};
}

function _clearOverworldInputs() {
  owKeys.up = false;
  owKeys.down = false;
  owKeys.left = false;
  owKeys.right = false;
  if (typeof hooks.resetOverworldJoystick === 'function') {
    hooks.resetOverworldJoystick();
  }
}

function _applySceneZoomTransform(scale = 1, rotateDeg = 0) {
  const el = rt.renderer && rt.renderer.domElement;
  if (!el || !el.style) return;
  if (Math.abs(scale - 1) < 0.001 && Math.abs(rotateDeg) < 0.01) {
    el.style.transform = '';
    el.style.transformOrigin = '';
    el.style.willChange = '';
    return;
  }
  el.style.transformOrigin = '50% 50%';
  el.style.willChange = 'transform';
  el.style.transform = Math.abs(rotateDeg) > 0.01
    ? `scale(${scale.toFixed(4)}) rotate(${rotateDeg.toFixed(2)}deg)`
    : `scale(${scale.toFixed(4)})`;
}

function _onTransitionSkipKey(ev) {
  if (!_activeController || !_activeController.active) return;
  ev.preventDefault();
  ev.stopPropagation();
  ev.stopImmediatePropagation();
  const debounceMs = Number(_getCfg().skipDebounceMs ?? 120);
  if (performance.now() - _activeController.startTime < debounceMs) return;
  skipBattleTransition();
}

function _onTransitionSkipPointer(ev) {
  if (!_activeController || !_activeController.active) return;
  ev.preventDefault();
  ev.stopPropagation();
  ev.stopImmediatePropagation();
  const debounceMs = Number(_getCfg().skipDebounceMs ?? 120);
  if (performance.now() - _activeController.startTime < debounceMs) return;
  skipBattleTransition();
}

function _bindSkipListeners() {
  if (_skipBound || typeof window === 'undefined') return;
  _skipBound = true;
  window.addEventListener('keydown', _onTransitionSkipKey, true);
  window.addEventListener('pointerdown', _onTransitionSkipPointer, true);
}

function _unbindSkipListeners() {
  if (!_skipBound || typeof window === 'undefined') return;
  _skipBound = false;
  window.removeEventListener('keydown', _onTransitionSkipKey, true);
  window.removeEventListener('pointerdown', _onTransitionSkipPointer, true);
}

function _resizeSwirlCanvas(canvas, lowQuality) {
  if (!canvas || typeof window === 'undefined') return { w: 1280, h: 720, dpr: 1 };
  const w = Math.max(1, window.innerWidth || 1280);
  const h = Math.max(1, window.innerHeight || 720);
  const maxDpr = lowQuality ? 1 : 1.5;
  const dpr = Math.min(window.devicePixelRatio || 1, maxDpr);
  const targetW = Math.round(w * dpr);
  const targetH = Math.round(h * dpr);
  if (canvas.width !== targetW || canvas.height !== targetH) {
    canvas.width = targetW;
    canvas.height = targetH;
  }
  return { w, h, dpr };
}

/**
 * 繪製黃金之太陽式同心螺旋收縮＋徑向吸入線（搭配 3D 畫布 Zoom 推近，零 WebGL RenderTarget 開銷）
 */
export function renderSwirlFrame(ctx, w, h, progress, opts = {}) {
  if (!ctx) return;
  const cfg = _getCfg();
  const isBoss = Boolean(opts.isBoss);
  const lowQuality = Boolean(opts.lowQuality);
  const p = Math.max(0, Math.min(1, progress));

  const cx = w * 0.5;
  const cy = h * 0.5;
  const maxR = Math.hypot(cx, cy) * 1.08;

  ctx.clearRect(0, 0, w, h);

  // 1. 外圍向內壓暗漸層（隨進度加深，尾段完全收斂為純黑）
  const bgAlpha = Math.min(1, p * 0.58 + Math.pow(p, 2.3) * 0.58);
  const bgTint = isBoss ? (cfg.bossBgTint || '#24060a') : (cfg.normalBgTint || '#081326');
  ctx.fillStyle = bgTint;
  ctx.globalAlpha = bgAlpha;
  ctx.fillRect(0, 0, w, h);
  ctx.globalAlpha = 1;

  const rings = lowQuality ? Number(cfg.ringsLowQuality ?? 4) : Number(cfg.ringsNormal ?? 7);
  const arcsPerRing = lowQuality ? Number(cfg.arcsPerRingLowQuality ?? 5) : Number(cfg.arcsPerRingNormal ?? 8);
  const primary = isBoss ? (cfg.bossPrimaryColor || '#ff4d4d') : (cfg.normalPrimaryColor || '#67d5ff');
  const secondary = isBoss ? (cfg.bossSecondaryColor || '#ff9e80') : (cfg.normalSecondaryColor || '#ffe082');

  const contract = 1 - Math.pow(p, 1.55) * 0.88;
  const baseSpin = p * Math.PI * (lowQuality ? 2.4 : 3.5);
  const arcFade = p > 0.82 ? Math.max(0, 1 - (p - 0.82) / 0.18) : 1;

  ctx.save();
  ctx.translate(cx, cy);
  ctx.lineCap = 'round';

  // 2. 徑向速度吸入線（增強 Zoom 推近中心速度感；低畫質自動略過）
  if (!lowQuality && arcFade > 0.05) {
    const streakCount = 16;
    ctx.lineWidth = 2.2;
    ctx.strokeStyle = primary;
    ctx.globalAlpha = arcFade * Math.min(0.48, p * 0.65);
    for (let i = 0; i < streakCount; i++) {
      const ang = (i / streakCount) * Math.PI * 2 + p * 1.1;
      const rOuter = maxR * (0.98 - p * 0.25);
      const rInner = Math.max(18, maxR * (0.48 - p * 0.34));
      ctx.beginPath();
      ctx.moveTo(Math.cos(ang) * rOuter, Math.sin(ang) * rOuter);
      ctx.lineTo(Math.cos(ang) * rInner, Math.sin(ang) * rInner);
      ctx.stroke();
    }
  }

  // 3. 同心螺旋弧段（外圈往中心旋轉收縮）
  for (let r = 0; r < rings; r++) {
    const ringNorm = (r + 1) / (rings + 0.35);
    const radius = Math.max(6, maxR * ringNorm * contract);
    const dir = (r % 2 === 0) ? 1 : -1;
    const speedMult = 1 + (rings - r) * 0.18;
    const angleOffset = baseSpin * speedMult * dir + r * 0.42;
    const step = (Math.PI * 2) / arcsPerRing;
    const sweep = step * (0.52 + 0.14 * (1 - p));

    ctx.lineWidth = Math.max(2.5, (lowQuality ? 5.5 : 4.2 + (rings - r) * 0.85) * (0.65 + 0.35 * contract));
    ctx.strokeStyle = (r % 2 === 0) ? primary : secondary;
    ctx.globalAlpha = arcFade * (0.60 + 0.36 * (1 - ringNorm * 0.45));

    for (let a = 0; a < arcsPerRing; a++) {
      const startAng = angleOffset + a * step;
      ctx.beginPath();
      ctx.arc(0, 0, radius, startAng, startAng + sweep);
      ctx.stroke();
    }
  }

  // 4. 中心暗黑漩渦虹膜：中後段迅速吞噬全畫面至純黑
  const irisT = Math.max(0, (p - 0.36) / 0.64);
  if (irisT > 0) {
    const irisR = maxR * Math.pow(irisT, 1.45);
    ctx.globalAlpha = Math.min(1, 0.80 + irisT * 0.22);
    ctx.fillStyle = '#04060c';
    ctx.beginPath();
    ctx.arc(0, 0, irisR, 0, Math.PI * 2);
    ctx.fill();
  }

  // 5. 最後 12% 全畫面純黑定格
  if (p >= 0.88) {
    const blackAlpha = Math.min(1, (p - 0.88) / 0.12);
    ctx.globalAlpha = blackAlpha;
    ctx.fillStyle = '#04060c';
    ctx.fillRect(-cx, -cy, w, h);
  }

  ctx.restore();
}

function _cleanupOverlayVisuals() {
  _applySceneZoomTransform(1, 0);
  if (typeof document === 'undefined') return;
  const canvas = document.getElementById('encounter-swirl-canvas');
  if (canvas) {
    canvas.classList.remove('active', 'fading-out');
    canvas.style.opacity = '';
    const ctx = canvas.getContext('2d');
    if (ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);
  }
  const flash = document.getElementById('encounter-flash');
  if (flash) {
    flash.classList.remove('active', 'transition-blackout');
  }
}

export function getBattleTransitionState() {
  const tr = rt.battleTransition;
  if (!tr) {
    return {
      active: false,
      phase: 'idle',
      progress: 0,
      zoomScale: 1,
      isBoss: false,
      reducedMotion: Boolean(gameState.settings && gameState.settings.reducedMotion),
      lowQuality: qualityState.tier === 'low',
      skipped: false
    };
  }
  return {
    active: Boolean(tr.active),
    phase: tr.phase || 'idle',
    progress: Number((tr.progress || 0).toFixed(3)),
    zoomScale: Number((tr.zoomScale || 1).toFixed(3)),
    isBoss: Boolean(tr.isBoss),
    reducedMotion: Boolean(tr.reducedMotion),
    lowQuality: Boolean(tr.lowQuality),
    skipped: Boolean(tr.skipped)
  };
}

export function skipBattleTransition() {
  const ctrl = _activeController;
  if (!ctrl || !ctrl.active) {
    if (typeof hooks.skipBattleEntrance === 'function') {
      return hooks.skipBattleEntrance();
    }
    return false;
  }
  ctrl.skip();
  return true;
}

/**
 * 執行遇敵 Swirl/Zoom → 黑屏 → 淡出 Zoom-out 過場（減少動態則直接黑屏切入），全程支援點擊或任意鍵跳過
 */
export function runBattleEncounterTransition({ isBoss = false, onSwitchToBattle } = {}) {
  const cfg = _getCfg();
  const reducedMotion = Boolean(gameState.settings && gameState.settings.reducedMotion);
  const lowQuality = qualityState.tier === 'low';

  const swirlDurationMs = Math.max(400, Number(cfg.swirlDurationMs ?? 740));
  const blackHoldMs = Math.max(60, Number(cfg.blackHoldMs ?? 140));
  const fadeOutMs = Math.max(80, Number(cfg.fadeOutMs ?? 220));
  const reducedFadeInMs = Math.max(80, Number(cfg.reducedFadeInMs ?? 200));
  const reducedHoldMs = Math.max(50, Number(cfg.reducedHoldMs ?? 100));
  const reducedFadeOutMs = Math.max(80, Number(cfg.reducedFadeOutMs ?? 140));

  const targetZoomIn = lowQuality
    ? Number(cfg.zoomInScaleLowQuality ?? 1.22)
    : Number(cfg.zoomInScale ?? 1.42);
  const targetRotateDeg = lowQuality ? 0 : Number(cfg.zoomInRotateDeg ?? 9.0);
  const fadeOutZoomStart = lowQuality ? 1.04 : Number(cfg.fadeOutZoomScale ?? 1.09);

  _clearOverworldInputs();
  rt.isTransitioning = true;

  return new Promise((resolve) => {
    let rafId = 0;
    const timers = [];
    let switched = false;
    let finished = false;

    const canvas = (typeof document !== 'undefined') ? document.getElementById('encounter-swirl-canvas') : null;
    const flash = (typeof document !== 'undefined') ? document.getElementById('encounter-flash') : null;

    const stateObj = {
      active: true,
      phase: reducedMotion ? 'reduced_black' : 'swirl',
      progress: 0,
      zoomScale: 1,
      isBoss: Boolean(isBoss),
      reducedMotion,
      lowQuality,
      skipped: false,
      startTime: performance.now()
    };
    rt.battleTransition = stateObj;

    const schedule = (fn, ms) => {
      const tid = setTimeout(fn, ms);
      timers.push(tid);
      return tid;
    };

    const stopAllAsync = () => {
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
      while (timers.length > 0) {
        clearTimeout(timers.pop());
      }
    };

    const finalize = (wasSkipped) => {
      if (finished) return;
      finished = true;
      stopAllAsync();
      _unbindSkipListeners();
      _cleanupOverlayVisuals();
      stateObj.active = false;
      stateObj.phase = 'done';
      stateObj.progress = 1;
      stateObj.zoomScale = 1;
      stateObj.skipped = Boolean(wasSkipped);
      if (_activeController === ctrl) _activeController = null;
      rt.isTransitioning = false;
      resolve({ skipped: Boolean(wasSkipped), reducedMotion, lowQuality, isBoss: Boolean(isBoss) });
    };

    const doSwitch = (skipEntrance) => {
      if (switched) return;
      switched = true;
      if (typeof onSwitchToBattle === 'function') {
        onSwitchToBattle({ skipped: Boolean(skipEntrance) });
      }
    };

    const ctrl = {
      active: true,
      startTime: stateObj.startTime,
      skip: () => {
        if (finished) return;
        ctrl.active = false;
        stopAllAsync();
        _unbindSkipListeners();
        _cleanupOverlayVisuals();
        if (!switched) {
          doSwitch(true);
        } else if (typeof hooks.skipBattleEntrance === 'function') {
          hooks.skipBattleEntrance();
        }
        finalize(true);
      }
    };
    _activeController = ctrl;
    _bindSkipListeners();

    if (reducedMotion || !canvas) {
      // 減少動態模式：直接純黑切入，不做漩渦、不做畫面縮放與震動
      if (flash) {
        flash.classList.add('transition-blackout');
        flash.classList.add('active');
      }
      schedule(() => {
        if (finished) return;
        stateObj.phase = 'black';
        stateObj.progress = 1;
        doSwitch(false);
        schedule(() => {
          if (finished) return;
          stateObj.phase = 'fadeout';
          if (flash) flash.classList.remove('active');
          schedule(() => finalize(false), reducedFadeOutMs);
        }, reducedHoldMs);
      }, reducedFadeInMs);
      return;
    }

    // 正常／低畫質模式：Swirl 螺旋收縮同時 Zoom 推近中心 → 純黑屏 → 淡出同時輕微 Zoom-out 入戰場
    const ctx = canvas.getContext('2d');
    canvas.classList.remove('fading-out');
    canvas.classList.add('active');
    canvas.style.opacity = '1';

    const startMs = performance.now();
    const tickSwirl = (nowMs) => {
      if (finished) return;
      const elapsed = Math.max(0, nowMs - startMs);
      const p = Math.min(1, elapsed / swirlDurationMs);
      stateObj.phase = 'swirl';
      stateObj.progress = p;

      // 加速推近中心（easeInQuad）＋輕微旋轉，與螺旋收縮同步
      const zoomEase = p * p;
      const curScale = 1 + (targetZoomIn - 1) * zoomEase;
      const curRot = targetRotateDeg * zoomEase;
      stateObj.zoomScale = curScale;
      _applySceneZoomTransform(curScale, curRot);

      const { w, h, dpr } = _resizeSwirlCanvas(canvas, lowQuality);
      if (ctx) {
        ctx.save();
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        renderSwirlFrame(ctx, w, h, p, { isBoss, lowQuality });
        ctx.restore();
      }

      if (p < 1) {
        rafId = requestAnimationFrame(tickSwirl);
        return;
      }

      // 進入純黑屏階段，先歸零 3D 畫布變形再切入戰鬥舞台
      stateObj.phase = 'black';
      stateObj.progress = 1;
      stateObj.zoomScale = 1;
      _applySceneZoomTransform(1, 0);
      if (ctx) {
        const { w: bw, h: bh, dpr: bdpr } = _resizeSwirlCanvas(canvas, lowQuality);
        ctx.save();
        ctx.setTransform(bdpr, 0, 0, bdpr, 0, 0);
        ctx.fillStyle = '#04060c';
        ctx.fillRect(0, 0, bw, bh);
        ctx.restore();
      }

      schedule(() => {
        if (finished) return;
        doSwitch(false);
        stateObj.phase = 'fadeout';
        const fadeStart = performance.now();
        const tickFadeOut = (fNow) => {
          if (finished) return;
          const u = Math.min(1, Math.max(0, (fNow - fadeStart) / fadeOutMs));
          const easeOut = 1 - Math.pow(1 - u, 3);
          const zScale = fadeOutZoomStart + (1 - fadeOutZoomStart) * easeOut;
          stateObj.progress = u;
          stateObj.zoomScale = zScale;
          canvas.style.opacity = String(Number((1 - easeOut).toFixed(3)));
          _applySceneZoomTransform(zScale, 0);
          if (u < 1) {
            rafId = requestAnimationFrame(tickFadeOut);
          } else {
            finalize(false);
          }
        };
        rafId = requestAnimationFrame(tickFadeOut);
      }, blackHoldMs);
    };

    rafId = requestAnimationFrame(tickSwirl);
  });
}
