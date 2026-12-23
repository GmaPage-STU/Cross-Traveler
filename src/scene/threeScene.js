import * as THREE from 'three';
import { hooks } from '../core/hooks.js';
import { GAME_RULES } from '../data/rules.js';
import { SHARED_PERSISTENT_TEXTURES, gameState, qualityState, rt } from '../core/state.js';
import { PixelVFXEngine, createSoftGlowSprite } from './sprites.js';

export const BATTLE_SPRITE_SCALE_MULT = 1.15;
export const BATTLE_HERO_SCALE = 1.56; // 3.12B 雙排錯位防互遮比例
export const BATTLE_PET_SCALE = 1.34;  // 3.12B 寵物錯位比例
// 任務 3.13B：《歧路旅人：大陸的霸者》4 組斜向雙排階梯陣式（左上 P1 → 右下 P4 平行雙斜線）
export const BATTLE_HERO_X = [2.95, 3.70, 4.45, 5.20];
export const BATTLE_HERO_Z = [-2.55, -1.40, -0.25, 0.90];
export const BATTLE_PET_X = [1.60, 2.35, 3.10, 3.85];
export const BATTLE_PET_Z = [-2.35, -1.20, -0.05, 1.10];
export const BATTLE_CENTER_STAGE_POS = new THREE.Vector3(0.45, 0, -0.05);

// 任務 3.12B.2：小怪 renderScale 再放大 +20%（1.38×），Boss 巨型壓迫感（2.02×）；鏡頭校準為略俯視全景並留前景空地
export const BATTLE_ENEMY_SCALE_MULT = 1.38;
export const BATTLE_BOSS_SCALE_MULT = 2.02;
export const BASE_CAM_POS = new THREE.Vector3(-0.2, 6.8, 19.4);

// Track B.1 (Three.js 0.187.0 物理光照與 sRGB 色彩空間校準常數)
// Three.js r155+ 移除 useLegacyLights 並啟用物理光照單位＋預設 ColorManagement，
// 以下係數將各類光源強度校準回接近 r128 基準亮度與色調。
export const LIGHT_CALIBRATION = Object.freeze({
  hemiMult: 2.95,
  dirMult: 3.15,
  pointMult: 4.2,
  vfxPointMult: 3.2,
  exposure: 1.14,
});

export const TARGET_CAM_LOOK = new THREE.Vector3(-0.35, 0.85, 0.35);
export function getBattleCameraFov(aspectOverride = null) {
  const aspect = aspectOverride ?? ((typeof window !== 'undefined' && window.innerHeight > 0)
    ? (window.innerWidth / window.innerHeight)
    : (16 / 9));
  // 桌面 1280x720 嚴格維持 27°；手機直屏 390x844 (aspect < 0.75) 適度放寬垂直 FOV 以完整涵蓋左右兩側陣位
  if (aspect < 0.75) return Math.min(58, Math.round(27 + (0.75 - aspect) * 95));
  if (aspect < 1.15) return Math.round(27 + (1.15 - aspect) * 18);
  return 27;
}

export function getBattleBaseCamPos() {
  const aspect = (typeof window !== 'undefined' && window.innerHeight > 0)
    ? (window.innerWidth / window.innerHeight)
    : (16 / 9);
  const pos = BASE_CAM_POS.clone();
  if (aspect < 0.75) {
    // B.2.2a: 手機直屏 (390x844) 搭配 FOV 47° + 適度拉遠與 X 軸置中，令敵我全員完整入鏡
    const crowdExtra = (Array.isArray(rt.enemyState) && rt.enemyState.length >= 5) ? 4.5 : 0;
    pos.z += 24.0 + crowdExtra;
    pos.y += 4.6 + crowdExtra * 0.25;
    pos.x = -0.9 - (crowdExtra > 0 ? 0.5 : 0);
  } else if (aspect < 1.15) {
    const extraZ = Math.min(11.5, (1.15 - aspect) * 14.8);
    pos.z += extraZ;
    pos.y += extraZ * 0.16;
  }
  if (rt && rt.camera) {
    const targetFov = getBattleCameraFov(aspect);
    if (Math.abs(rt.camera.fov - targetFov) > 0.1) {
      rt.camera.fov = targetFov;
      rt.camera.aspect = aspect;
      rt.camera.updateProjectionMatrix();
    }
  }
  return pos;
}
window.BATTLE_STAGE_CONFIG = {
  scaleMult: BATTLE_SPRITE_SCALE_MULT,
  enemyScaleMult: BATTLE_ENEMY_SCALE_MULT,
  bossScaleMult: BATTLE_BOSS_SCALE_MULT,
  heroScale: BATTLE_HERO_SCALE,
  petScale: BATTLE_PET_SCALE,
  heroX: BATTLE_HERO_X,
  heroZ: BATTLE_HERO_Z,
  petX: BATTLE_PET_X,
  petZ: BATTLE_PET_Z,
  centerStagePos: { x: BATTLE_CENTER_STAGE_POS.x, y: BATTLE_CENTER_STAGE_POS.y, z: BATTLE_CENTER_STAGE_POS.z }
};

export const BATTLE_STAGE_CONFIG = {
  heroX: BATTLE_HERO_X, heroZ: BATTLE_HERO_Z,
  petX: BATTLE_PET_X, petZ: BATTLE_PET_Z,
  centerStagePos: BATTLE_CENTER_STAGE_POS,
  heroScale: BATTLE_HERO_SCALE, petScale: BATTLE_PET_SCALE,
  baseCamPos: BASE_CAM_POS, targetCamLook: TARGET_CAM_LOOK
};

// 戰鬥打磨 5/6：揀指令輕推近（8-12%）＋選目標跟移（6 敵／直屏自動縮減防出框）
export function computeBattleCameraPose() {
  const basePos = getBattleBaseCamPos();
  const baseLook = TARGET_CAM_LOOK.clone();
  const cfg = (GAME_RULES && GAME_RULES.battleCamera) || {};
  const enabled = !gameState.settings || gameState.settings.battleCameraEnabled !== false;

  if (gameState.mode !== 'BATTLE' || !enabled || rt.isExecuting) {
    return { mode: 'base', pos: basePos, look: baseLook };
  }

  const aspect = (typeof window !== 'undefined' && window.innerHeight > 0)
    ? (window.innerWidth / window.innerHeight)
    : (16 / 9);
  const aliveEnemies = Array.isArray(rt.enemyState)
    ? rt.enemyState.filter(e => e && e.hp > 0 && !e.captured)
    : [];
  const isCrowd = aliveEnemies.length >= (cfg.crowdEnemyThreshold ?? 5);
  const isPortrait = aspect < 0.75;
  const zoomScale = (isCrowd ? (cfg.crowdZoomScale ?? 0.45) : 1) * (isPortrait ? (cfg.portraitZoomScale ?? 0.55) : 1);
  const panScale = (isCrowd ? (cfg.crowdPanScale ?? 0.50) : 1) * (isPortrait ? (cfg.portraitPanScale ?? 0.55) : 1);

  const stage = (gameState.ui && Number(gameState.ui.cmdPopoverStage)) || 0;
  if (stage === 2) {
    const targetId = rt.previewTargetId || rt.currentTargetId;
    const enemyTarget = aliveEnemies.find(e => e.id === targetId) || null;
    let allyTarget = null;
    if (!enemyTarget && Array.isArray(rt.partyState)) {
      for (const p of rt.partyState) {
        if (p && p.id === targetId) { allyTarget = p; break; }
        if (p && p.hasPet && p.pet && p.pet.id === targetId) { allyTarget = p.pet; break; }
      }
    }

    if (enemyTarget) {
      const tPos = (enemyTarget.mesh && enemyTarget.mesh.position)
        ? enemyTarget.mesh.position
        : (enemyTarget.basePos || null);
      if (tPos) {
        // 戰鬥打磨 5c：敵方選目標 250% 特寫（獨立參數不受 crowd/portrait 縮減，以全身約佔畫面六成構圖並為 Boss 封頂）
        const fovDeg = getBattleCameraFov(aspect);
        const tanHalfFov = Math.tan(THREE.MathUtils.degToRad(fovDeg * 0.5));
        const twoTan = Math.max(0.1, 2 * tanHalfFov);
        const unitH = Math.max(1.45, Number(enemyTarget.renderScale || enemyTarget.scale || 1.65));
        const fillRatio = cfg.targetCloseupFillRatio ?? 0.56;
        const elevRatio = cfg.targetCloseupElevRatio ?? 0.22;

        let viewH;
        if (isPortrait) {
          const wFactor = cfg.targetCloseupPortraitWidthFactor ?? 2.05;
          viewH = Math.max(unitH / fillRatio, (unitH * wFactor) / Math.max(0.35, aspect));
        } else {
          viewH = unitH / fillRatio;
        }
        const dist = THREE.MathUtils.clamp(viewH / twoTan, 4.2, 24.0);
        const viewW = dist * twoTan * aspect;
        const centerY = unitH * 0.50;

        const look = new THREE.Vector3(tPos.x, centerY, tPos.z);
        if (isPortrait) {
          look.y += viewH * (cfg.targetCloseupPortraitLookOffsetY ?? -0.14);
        } else {
          look.x += viewW * (cfg.targetCloseupDesktopLookOffsetX ?? 0.16);
          look.y += viewH * (cfg.targetCloseupDesktopLookOffsetY ?? -0.04);
        }

        const pos = new THREE.Vector3(
          look.x + (basePos.x - baseLook.x) * 0.08,
          Math.max(1.65, look.y + dist * elevRatio),
          tPos.z + dist
        );
        return { mode: 'target_closeup', pos, look, targetId: enemyTarget.id, isCrowd, isPortrait, closeupDist: dist };
      }
    }

    if (allyTarget) {
      // 友方目標維持 5b 輕跟移鏡頭，不做 250% 特寫
      const tPos = (allyTarget.mesh && allyTarget.mesh.position)
        ? allyTarget.mesh.position
        : (allyTarget.basePos || null);
      if (tPos) {
        const zoom = (cfg.targetZoomRatio ?? 0.16) * zoomScale;
        const dx = tPos.x - baseLook.x;
        const dz = tPos.z - baseLook.z;
        const pos = basePos.clone().lerp(baseLook, zoom);
        pos.x += dx * (cfg.targetPosBiasX ?? 0.32) * panScale;
        pos.z += dz * (cfg.targetPosBiasZ ?? 0.16) * panScale;
        const look = baseLook.clone();
        look.x += dx * (cfg.targetLookBiasX ?? 0.38) * panScale;
        look.z += dz * (cfg.targetLookBiasZ ?? 0.20) * panScale;
        if (isPortrait) {
          look.y += (cfg.portraitTargetLookOffsetY ?? -11.5);
        }
        return { mode: 'target', pos, look, targetId: allyTarget.id, isCrowd, isPortrait };
      }
    }
  }

  const item = Array.isArray(rt.selectableQueue) ? rt.selectableQueue[rt.currentSelectIdx] : null;
  const actor = (item && item.unit) || (Array.isArray(rt.partyState) ? rt.partyState[0] : null);
  const aPos = (actor && actor.mesh && actor.mesh.position)
    ? actor.mesh.position
    : (actor && actor.basePos ? actor.basePos : null);
  if (aPos) {
    const zoom = (cfg.commandZoomRatio ?? 0.10) * zoomScale;
    const dx = aPos.x - baseLook.x;
    const dz = aPos.z - baseLook.z;
    const pos = basePos.clone().lerp(baseLook, zoom);
    pos.x += dx * (cfg.commandPosBiasX ?? 0.18) * panScale;
    pos.z += dz * (cfg.commandPosBiasZ ?? 0.10) * panScale;
    const look = baseLook.clone();
    look.x += dx * (cfg.commandLookBiasX ?? 0.22) * panScale;
    look.z += dz * (cfg.commandLookBiasZ ?? 0.12) * panScale;
    return { mode: 'command', pos, look, actorId: actor.id, isCrowd, isPortrait };
  }

  return { mode: 'base', pos: basePos, look: baseLook, isCrowd, isPortrait };
}

// 戰鬥打磨 6b：誇張化三段入場 Pan 運鏡（黑屏淡出微 Zoom-out → 我方大特寫 → 非線性橫掃敵方 → 拉遠緩停回中央）
export function computeBattleEntranceCameraPose(phaseOrProgress = 'center', ent = null) {
  const basePos = getBattleBaseCamPos();
  const baseLook = TARGET_CAM_LOOK.clone();
  if (!ent || !ent.useIntroCam || phaseOrProgress === 'center') {
    return { phase: 'center', pos: basePos, look: baseLook };
  }

  const pCfg = (GAME_RULES && GAME_RULES.battleTransition && GAME_RULES.battleTransition.entranceCameraPhases) || {};
  const aspect = (typeof window !== 'undefined' && window.innerHeight > 0)
    ? (window.innerWidth / window.innerHeight)
    : (16 / 9);
  const isPortrait = aspect < 0.75;

  const pc = ent.partyCenter || { x: 3.6, y: 1.0, z: -0.75 };
  const partyLook = new THREE.Vector3(pc.x + (isPortrait ? 0 : 0.15), isPortrait ? 0.55 : 0.98, pc.z);
  const partyPos = isPortrait
    ? new THREE.Vector3(pc.x - 0.15, Number(pCfg.partyHeightPortrait ?? 4.8), pc.z + Number(pCfg.partyZoomDistPortrait ?? 15.8))
    : new THREE.Vector3(pc.x + Number(pCfg.partyOffsetXDesktop ?? 1.15), Number(pCfg.partyHeightDesktop ?? 3.15), pc.z + Number(pCfg.partyZoomDistDesktop ?? 7.4));

  const ec = ent.enemyCenter || { x: -3.2, y: 1.05, z: -0.4 };
  const isBoss = Boolean(ent.isBoss);
  const isCrowd = Boolean(ent.isCrowd);
  const enemyLookY = isBoss ? Math.max(1.35, Number(ent.bossRenderScale || 3.4) * 0.40) : (isPortrait ? 0.65 : 1.02);
  const enemyLook = new THREE.Vector3(ec.x, enemyLookY, ec.z);
  const enemyPos = isPortrait
    ? new THREE.Vector3(
        ec.x + 0.15,
        isBoss ? 6.4 : Number(pCfg.enemyHeightPortrait ?? 5.2),
        ec.z + (isBoss ? Number(pCfg.enemyBossDistPortrait ?? 23.5) : (isCrowd ? Number(pCfg.enemyCrowdDistPortrait ?? 24.5) : Number(pCfg.enemyZoomDistPortrait ?? 17.5)))
      )
    : new THREE.Vector3(
        ec.x + Number(pCfg.enemyOffsetXDesktop ?? -1.35),
        isBoss ? 4.65 : Number(pCfg.enemyHeightDesktop ?? 3.55),
        ec.z + (isBoss ? Number(pCfg.enemyBossDistDesktop ?? 12.4) : (isCrowd ? Number(pCfg.enemyCrowdDistDesktop ?? 11.6) : Number(pCfg.enemyZoomDistDesktop ?? 9.2)))
      );

  if (phaseOrProgress === 'party') {
    // 起始微拉近，配合黑屏淡出 Zoom-out 入戰場
    const zFactor = Number(pCfg.fadeOutZoomInFactor ?? 0.84);
    const initPos = partyLook.clone().add(partyPos.clone().sub(partyLook).multiplyScalar(zFactor));
    return { phase: 'party', pos: initPos, look: partyLook };
  }
  if (phaseOrProgress === 'enemy') {
    return { phase: 'enemy', pos: enemyPos, look: enemyLook };
  }

  // 非線性進度插值（起步快、中段高速掃過、尾段緩停）
  const prog = Math.max(0, Math.min(1, Number(phaseOrProgress) || 0));
  const partyEnd = Number(pCfg.partyEndRatio ?? 0.28);
  const enemyArrive = Number(pCfg.enemyArriveRatio ?? 0.64);
  const enemyEnd = Number(pCfg.enemyEndRatio ?? 0.72);
  const zFactor = Number(pCfg.fadeOutZoomInFactor ?? 0.84);
  const panArcZ = isPortrait ? Number(pCfg.panArcZPortrait ?? -2.4) : Number(pCfg.panArcZDesktop ?? -1.5);

  if (prog < partyEnd) {
    // 段 1：黑屏淡出同時輕微 Zoom-out 定格我方大特寫（easeOutCubic）
    const u = prog / Math.max(0.01, partyEnd);
    const easeOut = 1 - Math.pow(1 - u, 3);
    const curFactor = zFactor + (1 - zFactor) * easeOut;
    const pos = partyLook.clone().add(partyPos.clone().sub(partyLook).multiplyScalar(curFactor));
    return { phase: 'party', pos, look: partyLook };
  }

  if (prog < enemyArrive) {
    // 段 2：誇張橫掃（我方 → 敵方）：起步快、中段高速掃過（easeInOutCubic）＋前弧感
    const u = (prog - partyEnd) / Math.max(0.01, enemyArrive - partyEnd);
    const sweep = u < 0.5 ? (4 * u * u * u) : (1 - Math.pow(-2 * u + 2, 3) * 0.5);
    const pos = partyPos.clone().lerp(enemyPos, sweep);
    pos.z += Math.sin(u * Math.PI) * panArcZ;
    const look = partyLook.clone().lerp(enemyLook, sweep);
    return { phase: 'enemy', pos, look };
  }

  if (prog < enemyEnd) {
    // 段 3：短暫定格敵方陣列，確保報名文字與敵人輪廓清晰可讀
    return { phase: 'enemy', pos: enemyPos, look: enemyLook };
  }

  // 段 4：大幅拉遠回中央基準位並緩停（easeOutQuart）
  const u = (prog - enemyEnd) / Math.max(0.01, 1 - enemyEnd);
  const easeOutQuart = 1 - Math.pow(1 - u, 4);
  const pos = enemyPos.clone().lerp(basePos, easeOutQuart);
  const look = enemyLook.clone().lerp(baseLook, easeOutQuart);
  return { phase: 'center', pos, look };
}

export function updateBattleCamera() {
  if (gameState.mode !== 'BATTLE') return null;
  if (rt.battleEntrance && rt.battleEntrance.active) return null;
  if (rt.battleCamActionOverride) return null;
  const pose = computeBattleCameraPose();
  rt.lastBattleCamMode = pose.mode;
  rt.desiredCamPos.copy(pose.pos);
  rt.desiredCamLook.copy(pose.look);
  return pose;
}

export function triggerCameraShake(intensity = 0.2, duration = 0.3) {
  if (typeof gameState !== 'undefined' && gameState.settings && gameState.settings.vfxEnabled === false) return;
  rt.camShakeIntensity = Math.max(rt.camShakeIntensity, intensity);
  rt.camShakeTime = Math.max(rt.camShakeTime, duration);
}

export function triggerDarkStageCast(durationMs = 850) {
  if (typeof gameState !== 'undefined' && gameState.settings && gameState.settings.vfxEnabled === false) return;
  rt.targetLightScale = 0.2;
  document.getElementById('vignette-overlay').classList.add('dark-cast');
  if (rt.darkStageTimer) clearTimeout(rt.darkStageTimer);
  rt.darkStageTimer = setTimeout(() => {
    rt.targetLightScale = 1.0;
    document.getElementById('vignette-overlay').classList.remove('dark-cast');
  }, durationMs / rt.speedMult);
}

// ============================================================================
// 任務 3.16：手機效能與畫質分級（高／中／低、自動降級、資源 Dispose、Dev FPS）
// ============================================================================
export const QUALITY_PRESETS = {
  high: {
    key: 'high',
    label: '高',
    dprCap: 2,
    shadowEnabled: true,
    shadowType: THREE.PCFSoftShadowMap,
    dirShadowSize: 2048,
    torchCastShadow: true,
    torchShadowSize: 1024,
    maxDecorativePointLights: Infinity,
    dustRatio: 1.0
  },
  medium: {
    key: 'medium',
    label: '中',
    dprCap: 1.5,
    shadowEnabled: true,
    shadowType: THREE.PCFShadowMap,
    dirShadowSize: 1024,
    torchCastShadow: false,
    torchShadowSize: 512,
    maxDecorativePointLights: Infinity,
    dustRatio: 0.5
  },
  low: {
    key: 'low',
    label: '低',
    dprCap: 1.0,
    shadowEnabled: false,
    shadowType: THREE.BasicShadowMap,
    dirShadowSize: 512,
    torchCastShadow: false,
    torchShadowSize: 256,
    maxDecorativePointLights: 1,
    dustRatio: 0
  }
};

// 會話內畫質與 FPS 狀態（僅存於本次會話記憶體）

export function getActiveQualityConfig() {
  return QUALITY_PRESETS[qualityState.tier] || QUALITY_PRESETS.high;
}

export function getQualitySummaryText() {
  const cfg = getActiveQualityConfig();
  const autoCfg = QUALITY_PRESETS[qualityState.autoDetectedTier] || QUALITY_PRESETS.high;
  const shadowDesc = !cfg.shadowEnabled ? '關閉即時陰影' : (cfg.torchCastShadow ? 'PCFSoft 全陰影' : '降級陰影·火把無影');
  return `目前：${cfg.label}畫質（DPR≤${cfg.dprCap} · ${shadowDesc} · 自動偵測：${autoCfg.label}）`;
}

export function detectInitialQualityTier(webglRenderer) {
  try {
    const ua = (typeof navigator !== 'undefined' && navigator.userAgent) ? navigator.userAgent : '';
    const touchPoints = (typeof navigator !== 'undefined' && navigator.maxTouchPoints) ? navigator.maxTouchPoints : 0;
    const isMobile = /Android|iPhone|iPad|iPod|Mobile/i.test(ua) || (touchPoints > 1 && window.innerWidth <= 1024);
    const cores = (typeof navigator !== 'undefined' && navigator.hardwareConcurrency) ? navigator.hardwareConcurrency : 4;
    const memGB = (typeof navigator !== 'undefined' && navigator.deviceMemory) ? navigator.deviceMemory : 4;
    const maxTex = (webglRenderer && webglRenderer.capabilities && webglRenderer.capabilities.maxTextureSize)
      ? webglRenderer.capabilities.maxTextureSize : 4096;

    if (cores <= 2 || memGB <= 2 || maxTex <= 2048 || (isMobile && cores <= 4 && memGB <= 3)) {
      return 'low';
    }
    if (isMobile || cores <= 4 || memGB <= 4) {
      return 'medium';
    }
    return 'high';
  } catch (_) {
    return 'high';
  }
}

export function syncRendererViewportAndDPR() {
  if (!rt.renderer || !rt.camera) return;
  const cfg = getActiveQualityConfig();
  const targetDpr = Math.min(window.devicePixelRatio || 1, cfg.dprCap);
  rt.camera.aspect = window.innerWidth / Math.max(1, window.innerHeight);
  rt.camera.updateProjectionMatrix();
  rt.renderer.setPixelRatio(targetDpr);
  rt.renderer.setSize(window.innerWidth, window.innerHeight);
}

export function applyQualityTierToScene() {
  const cfg = getActiveQualityConfig();
  if (!rt.scene) return;

  // 控制裝飾性 PointLight（低畫質僅保留主焦點光源：戰鬥 campLight / 荒漠 owCampLight / 地城 playerTorchLight）
  const allowDecorativeLights = cfg.maxDecorativePointLights > 1;
  rt.scene.traverse((obj) => {
    if (obj && obj.isPointLight && obj.userData && obj.userData.isDecorativeLight) {
      obj.userData.qualityMuted = !allowDecorativeLights;
      obj.visible = allowDecorativeLights;
    }
  });

  // 控制塵埃粒子數量（高 100% / 中 50% / 低 0%）
  if (Array.isArray(rt.dustParticles) && rt.dustParticles.length > 0) {
    const activeCount = Math.floor(rt.dustParticles.length * cfg.dustRatio);
    rt.dustParticles.forEach((d, idx) => {
      if (d && d.mesh) d.mesh.visible = idx < activeCount;
    });
  }

  // 控制主平行光與火把陰影
  if (rt.dirLight) {
    rt.dirLight.castShadow = cfg.shadowEnabled;
    if (rt.dirLight.shadow) {
      const sizeChanged = rt.dirLight.shadow.mapSize.width !== cfg.dirShadowSize || rt.dirLight.shadow.mapSize.height !== cfg.dirShadowSize;
      if (sizeChanged) {
        rt.dirLight.shadow.mapSize.width = cfg.dirShadowSize;
        rt.dirLight.shadow.mapSize.height = cfg.dirShadowSize;
        if (rt.dirLight.shadow.map) {
          rt.dirLight.shadow.map.dispose();
          rt.dirLight.shadow.map = null;
        }
      } else if (!cfg.shadowEnabled && rt.dirLight.shadow.map) {
        rt.dirLight.shadow.map.dispose();
        rt.dirLight.shadow.map = null;
      }
    }
  }

  if (rt.playerTorchLight) {
    const torchShadowOn = Boolean(cfg.shadowEnabled && cfg.torchCastShadow);
    rt.playerTorchLight.castShadow = torchShadowOn;
    if (rt.playerTorchLight.shadow) {
      if (!torchShadowOn && rt.playerTorchLight.shadow.map) {
        rt.playerTorchLight.shadow.map.dispose();
        rt.playerTorchLight.shadow.map = null;
      } else if (torchShadowOn) {
        const sizeChanged = rt.playerTorchLight.shadow.mapSize.width !== cfg.torchShadowSize;
        if (sizeChanged) {
          rt.playerTorchLight.shadow.mapSize.width = cfg.torchShadowSize;
          rt.playerTorchLight.shadow.mapSize.height = cfg.torchShadowSize;
          if (rt.playerTorchLight.shadow.map) {
            rt.playerTorchLight.shadow.map.dispose();
            rt.playerTorchLight.shadow.map = null;
          }
        }
      }
    }
  }
}

export function setQualityTier(tier, options = {}) {
  if (!QUALITY_PRESETS[tier]) return { ok: false, tier: qualityState.tier };
  const prevTier = qualityState.tier;
  const cfg = QUALITY_PRESETS[tier];

  // 若處於戰鬥演出中途且為自動降級，延後至回合之間切換
  const inBattleAnim = (typeof gameState !== 'undefined' && gameState.mode === 'BATTLE' && rt.isExecuting) || rt.isTransitioning;
  if (options.reason === 'auto' && inBattleAnim) {
    qualityState.pendingDowngrade = { targetTier: tier, avgFps: options.avgFps || qualityState.avgFps5s };
    return { ok: true, deferred: true, tier: prevTier, pendingTier: tier };
  }

  const prevShadowEnabled = rt.renderer ? rt.renderer.shadowMap.enabled : true;
  const prevShadowType = rt.renderer ? rt.renderer.shadowMap.type : THREE.PCFSoftShadowMap;

  qualityState.tier = tier;
  qualityState.pendingDowngrade = null;
  qualityState.fpsWindow5s = [];
  qualityState.lastChangeTimeMs = (typeof performance !== 'undefined' ? performance.now() : Date.now());
  if (options.manual) qualityState.manualOverride = true;

  if (rt.renderer) {
    rt.renderer.shadowMap.enabled = cfg.shadowEnabled;
    rt.renderer.shadowMap.type = cfg.shadowType;
    rt.renderer.shadowMap.needsUpdate = true;
    syncRendererViewportAndDPR();
  }

  applyQualityTierToScene();

  // 當陰影開關或陰影演算法改變時通知材質重建著色器，確保即時生效
  if (rt.scene && (prevShadowEnabled !== cfg.shadowEnabled || prevShadowType !== cfg.shadowType)) {
    rt.scene.traverse((obj) => {
      if (!obj || !obj.material) return;
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      mats.forEach((m) => { if (m) m.needsUpdate = true; });
    });
  }

  if (typeof hooks.renderSettingsModal === 'function' && typeof hooks.isSettingsModalOpen === 'function' && hooks.isSettingsModalOpen()) {
    hooks.renderSettingsModal();
  }
  updateDevFpsHud();

  if (options.reason === 'auto' && prevTier !== tier && typeof hooks.showBanner === 'function') {
    const fpsTxt = Number.isFinite(options.avgFps) ? options.avgFps.toFixed(1) : qualityState.avgFps5s.toFixed(1);
    hooks.showBanner(`📉 偵測到連續 5 秒平均幀率低於 30 FPS（${fpsTxt} FPS），畫質已自動降至【${cfg.label}】以維持流暢。`);
  } else if (options.manual && prevTier !== tier && typeof hooks.showBanner === 'function') {
    hooks.showBanner(`⚙️ 畫質已即時切換為【${cfg.label}】（${getQualitySummaryText()}）`);
  }

  return { ok: true, tier, prevTier, dpr: rt.renderer ? rt.renderer.getPixelRatio() : cfg.dprCap };
}

export function flushPendingQualityDowngrade() {
  if (!qualityState.pendingDowngrade) return false;
  if ((typeof gameState !== 'undefined' && gameState.mode === 'BATTLE' && rt.isExecuting) || rt.isTransitioning) {
    return false;
  }
  const { targetTier, avgFps } = qualityState.pendingDowngrade;
  qualityState.pendingDowngrade = null;
  setQualityTier(targetTier, { reason: 'auto', avgFps });
  return true;
}

export function updateDevFpsHud() {
  const el = document.getElementById('dev-fps-hud');
  if (!el) return;
  const showDev = Boolean(gameState && gameState.ui && gameState.ui.devToolsVisible);
  el.classList.toggle('dev-tool-hidden', !showDev);
  if (!showDev) return;
  const cfg = getActiveQualityConfig();
  const dpr = rt.renderer ? rt.renderer.getPixelRatio() : cfg.dprCap;
  const mem = (rt.renderer && rt.renderer.info && rt.renderer.info.memory)
    ? rt.renderer.info.memory : { geometries: 0, textures: 0 };
  const pendingTag = qualityState.pendingDowngrade ? ' ⏳降級排隊' : '';
  const calls = (rt.renderer && rt.renderer.info && rt.renderer.info.render) ? rt.renderer.info.render.calls : 0;
  const chunkTag = (gameState && gameState.activeChunkMap && typeof window !== 'undefined' && window.getMapEngineStats)
    ? ` · Chunk:${window.getMapEngineStats().loadedChunks}` : '';
  const mobTag = (gameState && gameState.activeChunkMap && typeof window !== 'undefined' && window.getSpawnManagerStats)
    ? (() => { const s = window.getSpawnManagerStats(); return ` · Mob:${s.aliveCount}(★${s.eliteCount})`; })() : '';
  el.innerText = `📊 FPS ${Math.round(qualityState.currentFps)} (5s:${qualityState.avgFps5s.toFixed(0)}) · DC:${calls}${chunkTag}${mobTag} · 畫質:${cfg.label} · DPR:${dpr.toFixed(1)} · Geo:${mem.geometries} Tex:${mem.textures}${pendingTag}`;
}

export function recordPerfFrame(rawDt) {
  if (typeof document !== 'undefined' && document.visibilityState && document.visibilityState !== 'visible') {
    qualityState.fpsAccumTime = 0;
    qualityState.fpsAccumFrames = 0;
    return;
  }
  if (!Number.isFinite(rawDt) || rawDt <= 0 || rawDt > 0.5) return;

  qualityState.fpsAccumTime += rawDt;
  qualityState.fpsAccumFrames += 1;

  if (qualityState.fpsAccumTime >= 1.0) {
    const fps1s = qualityState.fpsAccumFrames / qualityState.fpsAccumTime;
    qualityState.currentFps = fps1s;
    qualityState.fpsAccumTime = 0;
    qualityState.fpsAccumFrames = 0;

    qualityState.fpsWindow5s.push(fps1s);
    if (qualityState.fpsWindow5s.length > 5) qualityState.fpsWindow5s.shift();
    const sum5 = qualityState.fpsWindow5s.reduce((a, b) => a + b, 0);
    qualityState.avgFps5s = sum5 / qualityState.fpsWindow5s.length;

    updateDevFpsHud();

    // 連續 5 秒平均 FPS < 30 觸發自動降級
    const nowMs = (typeof performance !== 'undefined' ? performance.now() : Date.now());
    const cooldownOk = (nowMs - qualityState.lastChangeTimeMs) >= qualityState.cooldownMs;
    if (
      qualityState.fpsWindow5s.length >= 5 &&
      qualityState.avgFps5s < 30 &&
      qualityState.tier !== 'low' &&
      !qualityState.pendingDowngrade &&
      cooldownOk
    ) {
      const nextTier = qualityState.tier === 'high' ? 'medium' : 'low';
      setQualityTier(nextTier, { reason: 'auto', avgFps: qualityState.avgFps5s });
    }
  }
}

// 任務 3.16：完整釋放 Object3D 樹下所有幾何體、材質與非共用貼圖，防止切區／重建記憶體累積
export function disposeObject3D(root) {
  const stats = { geometries: 0, materials: 0, textures: 0 };
  if (!root) return stats;
  const disposedGeos = new Set();
  const disposedMats = new Set();
  const disposedTexs = new Set();

  const disposeTextureSafe = (tex) => {
    if (!tex || typeof tex.dispose !== 'function') return;
    if (SHARED_PERSISTENT_TEXTURES.has(tex) || disposedTexs.has(tex)) return;
    tex.dispose();
    disposedTexs.add(tex);
    stats.textures += 1;
  };

  const disposeMaterialSafe = (mat) => {
    if (!mat || disposedMats.has(mat)) return;
    const texFields = ['map', 'alphaMap', 'aoMap', 'bumpMap', 'displacementMap', 'emissiveMap', 'envMap', 'lightMap', 'metalnessMap', 'normalMap', 'roughnessMap'];
    texFields.forEach((f) => { if (mat[f]) disposeTextureSafe(mat[f]); });
    if (typeof mat.dispose === 'function') {
      mat.dispose();
      disposedMats.add(mat);
      stats.materials += 1;
    }
  };

  root.traverse((node) => {
    if (node.geometry && typeof node.geometry.dispose === 'function' && !disposedGeos.has(node.geometry)) {
      node.geometry.dispose();
      disposedGeos.add(node.geometry);
      stats.geometries += 1;
    }
    if (node.material) {
      if (Array.isArray(node.material)) {
        node.material.forEach(disposeMaterialSafe);
      } else {
        disposeMaterialSafe(node.material);
      }
    }
    if (node.customDepthMaterial) {
      disposeMaterialSafe(node.customDepthMaterial);
    }
    if (node.isLight && node.shadow && node.shadow.map && typeof node.shadow.map.dispose === 'function') {
      node.shadow.map.dispose();
      node.shadow.map = null;
    }
  });
  return stats;
}

export function disposeZoneGroupResources(zoneGroup, zoneKey) {
  const total = { geometries: 0, materials: 0, textures: 0 };
  if (!zoneGroup) return total;
  const children = [...zoneGroup.children];
  children.forEach((child) => {
    const st = disposeObject3D(child);
    total.geometries += st.geometries;
    total.materials += st.materials;
    total.textures += st.textures;
    zoneGroup.remove(child);
  });

  if (zoneKey === 'desert') {
    rt.owCampfireMesh = null;
    rt.owCampLight = null;
    rt.owWaterMesh = null;
    rt.owBossAuraRing = null;
    rt.owZoneBuilt.desert = false;
  } else if (zoneKey === 'dungeon') {
    rt.owPharaohAuraRing = null;
    rt.owChests.forEach((ch) => {
      ch.grp = null;
      ch.lidPivot = null;
      ch.glowRing = null;
      ch.chestLight = null;
    });
    rt.owZoneBuilt.dungeon = false;
  }

  // 清除已釋放區域的傳送門光環與探索魔物網格參考（保留邏輯狀態以維繫進度與 SmokeTest）
  rt.owPortalRings = rt.owPortalRings.filter((pr) => pr.zoneKey !== zoneKey);
  if (rt.owEnemiesByZone[zoneKey]) {
    rt.owEnemiesByZone[zoneKey].forEach((en) => {
      en.mesh = null;
      en.animator = null;
    });
  }
  qualityState.lastDisposeStats = total;
  return total;
}

export function getMemoryStats() {
  const mem = (rt.renderer && rt.renderer.info && rt.renderer.info.memory)
    ? { geometries: rt.renderer.info.memory.geometries, textures: rt.renderer.info.memory.textures }
    : { geometries: 0, textures: 0 };
  return {
    ...mem,
    tier: qualityState.tier,
    dpr: rt.renderer ? rt.renderer.getPixelRatio() : getActiveQualityConfig().dprCap,
    zone: gameState?.zone || 'desert',
    zoneSwitchCount: qualityState.zoneSwitchCount,
    lastDisposeStats: qualityState.lastDisposeStats
  };
}
export function initThreeHD2D() {
  const container = document.getElementById('game-container');
  rt.renderer = new THREE.WebGLRenderer({ antialias: true });
  rt.renderer.domElement.id = 'webgl-canvas';
  rt.renderer.setSize(window.innerWidth, window.innerHeight);
  rt.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  rt.renderer.shadowMap.enabled = true;
  rt.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  rt.renderer.outputColorSpace = THREE.SRGBColorSpace;
  rt.renderer.toneMapping = THREE.ACESFilmicToneMapping;
  rt.renderer.toneMappingExposure = LIGHT_CALIBRATION.exposure;
  container.appendChild(rt.renderer.domElement);

  rt.scene = new THREE.Scene();
  rt.scene.background = new THREE.Color(0x2a1f16);
  rt.scene.fog = new THREE.FogExp2(0x2a1f16, 0.022);

  // 建立共用 Renderer 的雙場景群組，毫秒切換不重建 WebGL Context
  rt.battleGroup = new THREE.Group();
  rt.overworldGroup = new THREE.Group();
  rt.desertZoneGroup = new THREE.Group();
  rt.dungeonZoneGroup = new THREE.Group();
  rt.overworldGroup.add(rt.desertZoneGroup);
  rt.overworldGroup.add(rt.dungeonZoneGroup);
  rt.chunkMapGroup = new THREE.Group();
  rt.chunkMapGroup.visible = false;
  rt.overworldGroup.add(rt.chunkMapGroup);
  rt.scene.add(rt.battleGroup);
  rt.scene.add(rt.overworldGroup);

  rt.camera = new THREE.PerspectiveCamera(27, window.innerWidth / window.innerHeight, 0.1, 120);
  rt.camera.position.copy(getBattleBaseCamPos());
  rt.camera.lookAt(TARGET_CAM_LOOK);

  // 黃昏暖光環境與斜射平行光
  rt.hemiLight = new THREE.HemisphereLight(0xffe0b2, 0x3e2723, 0.72 * LIGHT_CALIBRATION.hemiMult);
  rt.scene.add(rt.hemiLight);

  rt.dirLight = new THREE.DirectionalLight(0xffcb80, 1.48 * LIGHT_CALIBRATION.dirMult);
  rt.dirLight.position.set(-8.5, 12.5, 8.5);
  rt.dirLight.castShadow = true;
  rt.dirLight.shadow.mapSize.width = 2048;
  rt.dirLight.shadow.mapSize.height = 2048;
  rt.dirLight.shadow.camera.left = -15;
  rt.dirLight.shadow.camera.right = 15;
  rt.dirLight.shadow.camera.top = 15;
  rt.dirLight.shadow.camera.bottom = -15;
  rt.dirLight.shadow.bias = -0.0014;
  rt.scene.add(rt.dirLight);
  rt.scene.add(rt.dirLight.target);

  // 舞台中央閃爍暖光點光源
  rt.campLight = new THREE.PointLight(0xff9800, 1.8 * LIGHT_CALIBRATION.pointMult, 19, 1.45);
  rt.campLight.position.set(-1.2, 2.3, 1.2);
  rt.battleGroup.add(rt.campLight);

  // 1. 像素沙漠地面貼圖 (NearestFilter)
  const sandCanvas = document.createElement('canvas');
  sandCanvas.width = 32; sandCanvas.height = 32;
  const sCtx = sandCanvas.getContext('2d');
  sCtx.fillStyle = '#c89e5a'; sCtx.fillRect(0, 0, 32, 32);
  sCtx.fillStyle = '#b48844';
  sCtx.fillRect(2, 4, 6, 2); sCtx.fillRect(16, 14, 7, 2); sCtx.fillRect(7, 25, 6, 2);
  sCtx.fillStyle = '#d9b574';
  sCtx.fillRect(11, 9, 6, 2); sCtx.fillRect(22, 5, 5, 2); sCtx.fillRect(3, 19, 5, 2);
  sCtx.fillStyle = '#a37838';
  sCtx.fillRect(26, 22, 3, 2); sCtx.fillRect(14, 28, 3, 2);
  rt.cachedSandCanvasForZones = sandCanvas;
  const sandTex = new THREE.CanvasTexture(sandCanvas);
  sandTex.colorSpace = THREE.SRGBColorSpace;
  sandTex.magFilter = THREE.NearestFilter;
  sandTex.minFilter = THREE.NearestFilter;
  sandTex.wrapS = THREE.RepeatWrapping;
  sandTex.wrapT = THREE.RepeatWrapping;
  sandTex.repeat.set(18, 12);
  SHARED_PERSISTENT_TEXTURES.add(sandTex);

  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(46, 30),
    new THREE.MeshStandardMaterial({ map: sandTex, roughness: 0.92 })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  rt.battleGroup.add(ground);

  // 2. 層狀砂岩懸崖像素貼圖
  const cliffCanvas = document.createElement('canvas');
  cliffCanvas.width = 32; cliffCanvas.height = 32;
  const cCtx = cliffCanvas.getContext('2d');
  cCtx.fillStyle = '#8e6640'; cCtx.fillRect(0, 0, 32, 32);
  cCtx.fillStyle = '#6f4c2c';
  cCtx.fillRect(0, 5, 32, 3); cCtx.fillRect(0, 15, 32, 4); cCtx.fillRect(0, 26, 32, 3);
  cCtx.fillStyle = '#aa7f55';
  cCtx.fillRect(3, 2, 11, 2); cCtx.fillRect(15, 11, 13, 2); cCtx.fillRect(6, 22, 14, 2);
  cCtx.fillStyle = '#55381f';
  cCtx.fillRect(11, 0, 2, 15); cCtx.fillRect(24, 16, 2, 16);
  const cliffTex = new THREE.CanvasTexture(cliffCanvas);
  cliffTex.colorSpace = THREE.SRGBColorSpace;
  cliffTex.magFilter = THREE.NearestFilter;
  cliffTex.minFilter = THREE.NearestFilter;
  cliffTex.wrapS = THREE.RepeatWrapping;
  cliffTex.wrapT = THREE.RepeatWrapping;
  cliffTex.repeat.set(2, 2);
  SHARED_PERSISTENT_TEXTURES.add(cliffTex);

  // 3. 像素仙人掌貼圖
  const cactusCanvas = document.createElement('canvas');
  cactusCanvas.width = 16; cactusCanvas.height = 16;
  const caCtx = cactusCanvas.getContext('2d');
  caCtx.fillStyle = '#2d6a33'; caCtx.fillRect(0, 0, 16, 16);
  caCtx.fillStyle = '#408b47'; caCtx.fillRect(2, 0, 2, 16); caCtx.fillRect(7, 0, 2, 16); caCtx.fillRect(12, 0, 2, 16);
  caCtx.fillStyle = '#b9f6ca'; caCtx.fillRect(3, 4, 1, 1); caCtx.fillRect(8, 10, 1, 1); caCtx.fillRect(13, 6, 1, 1);
  const cactusTex = new THREE.CanvasTexture(cactusCanvas);
  cactusTex.colorSpace = THREE.SRGBColorSpace;
  cactusTex.magFilter = THREE.NearestFilter;
  cactusTex.minFilter = THREE.NearestFilter;
  SHARED_PERSISTENT_TEXTURES.add(cactusTex);

  const rockMat = new THREE.MeshStandardMaterial({ map: cliffTex, roughness: 0.93 });
  const cactusMat = new THREE.MeshStandardMaterial({ map: cactusTex, roughness: 0.85 });

  // 階梯式砂岩桌山背景 (Stepped Sandstone Mesas - 戰鬥舞台)
  const mesas = [
    [-11.2, 2.3, -6.2, 3.8, 4.6, 3.0],
    [-7.5,  1.5, -5.2, 3.2, 3.0, 2.5],
    [-3.4,  2.7, -6.8, 4.6, 5.4, 3.4],
    [0.8,   1.6, -5.6, 3.2, 3.2, 2.6],
    [4.4,   2.5, -6.2, 4.0, 5.0, 3.0],
    [8.2,   1.7, -5.2, 3.4, 3.4, 2.6]
  ];
  mesas.forEach(([x, y, z, w, h, d]) => {
    const base = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), rockMat);
    base.position.set(x, y, z);
    base.castShadow = true; base.receiveShadow = true;
    rt.battleGroup.add(base);

    const cap = new THREE.Mesh(new THREE.BoxGeometry(w * 0.66, h * 0.42, d * 0.68), rockMat);
    cap.position.set(x + 0.15, y + h * 0.58, z - 0.15);
    cap.castShadow = true; cap.receiveShadow = true;
    rt.battleGroup.add(cap);
  });

  // 立體像素分支仙人掌 (戰鬥舞台)
  const cactusSpots = [[-9.2, -3.6], [-5.1, -4.1], [-0.4, -4.4], [3.6, -3.8], [-8.8, -3.2], [7.6, -3.5]];
  cactusSpots.forEach(([cx, cz]) => {
    const grp = hooks.createVoxelCactus(cactusMat);
    grp.position.set(cx, 0, cz);
    rt.battleGroup.add(grp);
  });

  // 漂浮荒漠金色塵埃粒子 (共用)
  const moteGeo = new THREE.BoxGeometry(0.06, 0.06, 0.06);
  const moteMat = new THREE.MeshBasicMaterial({ color: 0xffe082, transparent: true, opacity: 0.62 });
  for (let i = 0; i < 42; i++) {
    const m = new THREE.Mesh(moteGeo, moteMat);
    m.position.set((Math.random() - 0.5) * 22, 0.4 + Math.random() * 4.5, (Math.random() - 0.5) * 20);
    rt.scene.add(m);
    rt.dustParticles.push({
      mesh: m,
      vx: 0.008 + Math.random() * 0.012,
      vy: (Math.random() - 0.5) * 0.004,
      phase: Math.random() * Math.PI * 2
    });
  }

  // 初始化 PixelVFXEngine
  rt.vfxEngine = new PixelVFXEngine(rt.scene, rt.camera);

  // Sprint 1A: BOSS 腳下 3D 紅色蓄力預警光環 (戰鬥舞台)
  const chargeGeo = new THREE.RingGeometry(1.05, 1.55, 24);
  const chargeMat = new THREE.MeshBasicMaterial({
    color: 0xff2a00,
    transparent: true,
    opacity: 0.78,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    depthWrite: false
  });
  rt.bossChargeRing = new THREE.Mesh(chargeGeo, chargeMat);
  rt.bossChargeRing.rotation.x = -Math.PI / 2;
  rt.bossChargeRing.position.set(-4.3, 0.04, 0.2);
  rt.bossChargeRing.visible = false;
  rt.battleGroup.add(rt.bossChargeRing);

  // Sprint 1B: 封印卡施放時目標腳下的 3D 金色封印魔法陣環 (戰鬥舞台)
  const sealGeo = new THREE.RingGeometry(0.85, 1.32, 6);
  const sealMat = new THREE.MeshBasicMaterial({
    color: 0xffd54f,
    transparent: true,
    opacity: 0.9,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    depthWrite: false
  });
  rt.sealGroundRing = new THREE.Mesh(sealGeo, sealMat);
  rt.sealGroundRing.rotation.x = -Math.PI / 2;
  rt.sealGroundRing.position.set(0, 0.05, 0);
  rt.sealGroundRing.visible = false;
  rt.battleGroup.add(rt.sealGroundRing);

  // 任務 3.9.2：鎖定目標腳下金色呼吸光圈（半徑 0.68–0.94，內嵌於 bossChargeRing 1.05–1.55 內零重疊）
  const targetRingGeo = new THREE.RingGeometry(0.68, 0.94, 32);
  const targetRingMat = new THREE.MeshBasicMaterial({
    color: 0xffd54f,
    transparent: true,
    opacity: 0.88,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    depthWrite: false
  });
  rt.targetGroundRing = new THREE.Mesh(targetRingGeo, targetRingMat);
  rt.targetGroundRing.rotation.x = -Math.PI / 2;
  rt.targetGroundRing.position.set(0, 0.055, 0);
  rt.targetGroundRing.visible = false;
  rt.battleGroup.add(rt.targetGroundRing);

  // 任務 3.9.2：鎖定目標頭頂浮動金色向下箭咀 Sprite（NearestFilter 保持像素銳利）
  const arrowCv = document.createElement('canvas');
  arrowCv.width = 32;
  arrowCv.height = 32;
  const actx = arrowCv.getContext('2d');
  actx.clearRect(0, 0, 32, 32);
  actx.fillStyle = '#3e2723';
  actx.fillRect(11, 4, 10, 11);
  actx.fillRect(5, 13, 22, 4);
  actx.fillRect(8, 17, 16, 4);
  actx.fillRect(11, 21, 10, 4);
  actx.fillRect(14, 25, 4, 4);
  actx.fillStyle = '#ffca28';
  actx.fillRect(13, 6, 6, 9);
  actx.fillRect(8, 14, 16, 3);
  actx.fillRect(10, 17, 12, 3);
  actx.fillRect(12, 20, 8, 3);
  actx.fillRect(14, 23, 4, 3);
  actx.fillStyle = '#fff9c4';
  actx.fillRect(14, 7, 3, 7);
  actx.fillRect(11, 15, 6, 2);
  const arrowTex = new THREE.CanvasTexture(arrowCv);
  arrowTex.colorSpace = THREE.SRGBColorSpace;
  arrowTex.magFilter = THREE.NearestFilter;
  arrowTex.minFilter = THREE.NearestFilter;
  const arrowMat = new THREE.SpriteMaterial({
    map: arrowTex,
    transparent: true,
    depthWrite: false
  });
  rt.targetArrowMesh = new THREE.Sprite(arrowMat);
  rt.targetArrowMesh.scale.set(0.62, 0.62, 1);
  rt.targetArrowMesh.visible = false;
  rt.battleGroup.add(rt.targetArrowMesh);

  // 任務 3.9.3：BOSS 假 Bloom 半透明加色光暈 Sprite（不新增 PointLight，僅戰鬥舞台可見）
  rt.bossGlowSprite = createSoftGlowSprite('#ff6e40', 3.9, 0.34);
  rt.bossGlowSprite.position.set(-4.3, 1.15, 0.2);
  rt.bossGlowSprite.visible = false;
  rt.battleGroup.add(rt.bossGlowSprite);
  // Sprint 2 + Sprint 4(Step 2) + 任務 3.16：初始化小隊／火把、建構初始荒漠區與地城邏輯資料（按需建構並切區 dispose）
  hooks.initOverworldPartyAndTorch();
  hooks.initZoneLogicalMetadata();
  hooks.rebuildZoneScene('desert');
  hooks.bindOverworldControls();

  // 任務 3.16：首次啟動依裝置能力自動選擇畫質分級（僅存於本次會話記憶體）
  const detectedTier = detectInitialQualityTier(rt.renderer);
  qualityState.autoDetectedTier = detectedTier;
  setQualityTier(detectedTier, { reason: 'init' });

  window.addEventListener('resize', () => {
    syncRendererViewportAndDPR();
    if (gameState.mode === 'BATTLE' && rt.camera) {
      const bp = getBattleBaseCamPos();
      rt.desiredCamPos.copy(bp);
      rt.camera.position.copy(bp);
      rt.camera.lookAt(TARGET_CAM_LOOK);
    }
  });
}


export function projectToScreen(vec3) {
  const v = vec3.clone();
  v.project(rt.camera);
  return {
    x: (v.x * 0.5 + 0.5) * window.innerWidth,
    y: (-(v.y * 0.5) + 0.5) * window.innerHeight
  };
}

