import * as THREE from 'three';
import { DUNGEON_MAP, GAME_DATA, OVERWORLD_MAP, OW_GRID_SIZE, OW_TILE_SIZE } from '../data/gameData.js';
import { clearUnitStatuses, soundFX } from '../data/rules.js';
import { hooks } from '../core/hooks.js';
import { SHARED_PERSISTENT_TEXTURES, gameState, owJoystick, owKeys, qualityState, rt, syncActivePetToBag } from '../core/state.js';
import { createAnimatedBillboardUnit, createSoftGlowSprite } from '../scene/sprites.js';
import {TARGET_CAM_LOOK, applyQualityTierToScene, disposeZoneGroupResources, flushPendingQualityDowngrade, getBattleBaseCamPos, triggerCameraShake, updateDevFpsHud, LIGHT_CALIBRATION } from '../scene/threeScene.js';
import { disposeChunkMap, getActiveChunkMapDef, getMapDef, getMapTileType, initChunkMap, isChunkMapActive, isWorldPosWalkable, updateChunkMapAtTile, mapTileToWorld, worldToMapTile } from './mapEngine.js';
import {
  initSpawnManager,
  updateSpawnManager,
  removeSpawnedEnemyById,
  setSpawnedEnemyCooldown,
  disposeSpawnManager,
  getSpawnedEnemies,
  getSpawnManagerStats,
  spawnDebugEliteNearPlayer
} from './spawnManager.js';
import {
  initInteriorEntities,
  updateInteriorEntities,
  disposeInteriorEntities,
  getInteriorStats,
  triggerCaveGather,
  triggerCaveChest,
  isGatherPointCollected
} from './interiorManager.js';
import { generateRandomEncounter } from '../battle/encounterGen.js';
import { runBattleEncounterTransition } from '../battle/transition.js';

export function getActiveZoneMap() {
  return GAME_DATA.world.zones[gameState.zone]?.map || OVERWORLD_MAP;
}


export function gridToWorld(col, row) {
  return new THREE.Vector3(
    (col - (OW_GRID_SIZE - 1) / 2) * OW_TILE_SIZE,
    0,
    (row - (OW_GRID_SIZE - 1) / 2) * OW_TILE_SIZE
  );
}

export function worldToGrid(x, z) {
  return {
    col: Math.round(x / OW_TILE_SIZE + (OW_GRID_SIZE - 1) / 2),
    row: Math.round(z / OW_TILE_SIZE + (OW_GRID_SIZE - 1) / 2)
  };
}

// 任務 3.9.1：舞台放大約 15% ＋ 鏡頭拉遠與響應式取景（確保 1280×720 與 390×844 完整入鏡）

export function createVoxelCactus(cactusMat) {
  const grp = new THREE.Group();
  const trunk = new THREE.Mesh(new THREE.BoxGeometry(0.42, 1.85, 0.42), cactusMat);
  trunk.position.y = 0.92; trunk.castShadow = true; trunk.receiveShadow = true;
  grp.add(trunk);

  const armL = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.68, 0.28), cactusMat);
  armL.position.set(-0.32, 1.1, 0); armL.castShadow = true;
  grp.add(armL);

  const armR = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.58, 0.28), cactusMat);
  armR.position.set(0.32, 1.26, 0); armR.castShadow = true;
  grp.add(armR);
  return grp;
}

export function createCampfireSpriteTexture() {
  const c = document.createElement('canvas');
  c.width = 24; c.height = 24;
  const ctx = c.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  const R = (x, y, w, h, col) => { ctx.fillStyle = col; ctx.fillRect(x, y, w, h); };
  // 木柴堆
  R(4, 17, 16, 4, '#5d4037');
  R(6, 16, 12, 3, '#795548');
  R(3, 19, 5, 2, '#3e2723');
  R(16, 19, 5, 2, '#3e2723');
  // 像素火焰層
  R(7, 10, 10, 7, '#e64a19');
  R(8, 7, 8, 9, '#ff9800');
  R(10, 4, 4, 11, '#ffeb3b');
  R(11, 10, 2, 5, '#ffffff');
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  return tex;
}

// 任務 3.16：建立荒漠區獨立材質（確保切區 dispose 時完整釋放且不影響戰鬥舞台共用貼圖）
export function createDesertZoneMaterials() {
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
  cliffTex.magFilter = THREE.NearestFilter; cliffTex.minFilter = THREE.NearestFilter;
  cliffTex.wrapS = THREE.RepeatWrapping; cliffTex.wrapT = THREE.RepeatWrapping;
  cliffTex.repeat.set(2, 2);

  const cactusCanvas = document.createElement('canvas');
  cactusCanvas.width = 16; cactusCanvas.height = 16;
  const caCtx = cactusCanvas.getContext('2d');
  caCtx.fillStyle = '#2d6a33'; caCtx.fillRect(0, 0, 16, 16);
  caCtx.fillStyle = '#408b47'; caCtx.fillRect(2, 0, 2, 16); caCtx.fillRect(7, 0, 2, 16); caCtx.fillRect(12, 0, 2, 16);
  caCtx.fillStyle = '#b9f6ca'; caCtx.fillRect(3, 4, 1, 1); caCtx.fillRect(8, 10, 1, 1); caCtx.fillRect(13, 6, 1, 1);
  const cactusTex = new THREE.CanvasTexture(cactusCanvas);
  cactusTex.colorSpace = THREE.SRGBColorSpace;
  cactusTex.magFilter = THREE.NearestFilter; cactusTex.minFilter = THREE.NearestFilter;

  return {
    rockMat: new THREE.MeshStandardMaterial({ map: cliffTex, roughness: 0.93 }),
    cactusMat: new THREE.MeshStandardMaterial({ map: cactusTex, roughness: 0.85 })
  };
}

// 任務 3.16：僅初始化一次的探索 4 人小隊與玩家火把（跨區域共用，不隨切區 dispose）
export function initOverworldPartyAndTorch() {
  const spawnPos = gridToWorld(...GAME_DATA.world.zones.desert.spawnGrid);
  gameState.playerOverworldPos = { x: spawnPos.x, z: spawnPos.z };
  rt.owPartyMembers = [];
  ['p1', 'p2', 'p3', 'p4'].forEach((pid, idx) => {
    const obj = createAnimatedBillboardUnit(pid, 1.42);
    obj.mesh.position.set(spawnPos.x, 0, spawnPos.z + idx * 0.45);
    rt.overworldGroup.add(obj.mesh);
    rt.owPartyMembers.push({
      id: pid,
      mesh: obj.mesh,
      animator: obj.animator,
      facing: -1,
      bobPhase: idx * 1.1
    });
  });

  rt.playerTorchLight = new THREE.PointLight(0xff9838, 0, 12.5, 1.4);
  rt.playerTorchLight.castShadow = true;
  rt.playerTorchLight.shadow.mapSize.width = 1024;
  rt.playerTorchLight.shadow.mapSize.height = 1024;
  rt.playerTorchLight.shadow.bias = -0.002;
  rt.playerTorchLight.position.set(spawnPos.x, 1.5, spawnPos.z);
  rt.overworldGroup.add(rt.playerTorchLight);

  const torchFlameTex = createCampfireSpriteTexture();
  SHARED_PERSISTENT_TEXTURES.add(torchFlameTex);
  rt.playerTorchFlame = new THREE.Mesh(
    new THREE.PlaneGeometry(0.55, 0.55),
    new THREE.MeshBasicMaterial({ map: torchFlameTex, transparent: true, alphaTest: 0.35, side: THREE.DoubleSide })
  );
  rt.playerTorchFlame.visible = false;
  rt.overworldGroup.add(rt.playerTorchFlame);

  resetOverworldTrail(spawnPos.x, spawnPos.z);
}

// 任務 3.16：初始化雙區魔物與寶箱邏輯紀錄（無需在啟動時把非活躍區的 3D 幾何常駐 GPU）
export function initZoneLogicalMetadata() {
  ['desert', 'dungeon'].forEach((zoneKey) => {
    const configs = GAME_DATA.world.zones[zoneKey]?.enemies || [];
    rt.owEnemiesByZone[zoneKey] = configs.map((cfg) => {
      const waypoints = cfg.gridWaypoints.map(([c, r]) => gridToWorld(c, r));
      return {
        id: cfg.id,
        spriteId: cfg.spriteId,
        name: cfg.name,
        formationKey: cfg.formationKey,
        isBoss: Boolean(cfg.isBoss),
        scale: cfg.scale,
        speed: cfg.speed,
        waypoints,
        wpIdx: 0,
        pos: waypoints[0].clone(),
        defeated: false,
        mesh: null,
        animator: null
      };
    });
  });
  rt.owChests = (GAME_DATA.world.zones.dungeon?.chests || []).map((ch) => ({
    id: ch.id,
    col: ch.col,
    row: ch.row,
    pos: gridToWorld(ch.col, ch.row),
    grp: null,
    lidPivot: null,
    glowRing: null,
    chestLight: null,
    rewards: ch.rewards
  }));
}

export function attachZoneEnemyMeshes(zoneKey, parentGroup) {
  const list = rt.owEnemiesByZone[zoneKey] || [];
  list.forEach((en) => {
    const obj = createAnimatedBillboardUnit(en.spriteId, en.scale);
    obj.mesh.position.copy(en.pos);
    obj.mesh.visible = !en.defeated;
    parentGroup.add(obj.mesh);
    en.mesh = obj.mesh;
    en.animator = obj.animator;
  });
  return list;
}

// Sprint 2 + 任務 3.16：重建 15×15 沙漠營地 3D 場景（可反覆重建並完整釋放舊資源）
export function initOverworldMap() {
  disposeZoneGroupResources(rt.desertZoneGroup, 'desert');
  const worldSpan = OW_GRID_SIZE * OW_TILE_SIZE;
  const { rockMat, cactusMat } = createDesertZoneMaterials();

  // 15x15 沙漠大地板
  const owSandTex = new THREE.CanvasTexture(rt.cachedSandCanvasForZones);
  owSandTex.colorSpace = THREE.SRGBColorSpace;
  owSandTex.magFilter = THREE.NearestFilter;
  owSandTex.minFilter = THREE.NearestFilter;
  owSandTex.wrapS = THREE.RepeatWrapping;
  owSandTex.wrapT = THREE.RepeatWrapping;
  owSandTex.repeat.set(15, 15);

  const owGround = new THREE.Mesh(
    new THREE.PlaneGeometry(worldSpan + 8, worldSpan + 8),
    new THREE.MeshStandardMaterial({ map: owSandTex, roughness: 0.93 })
  );
  owGround.rotation.x = -Math.PI / 2;
  owGround.receiveShadow = true;
  rt.desertZoneGroup.add(owGround);

  // 營地／祭壇像素石磚貼圖
  const tileCanvas = document.createElement('canvas');
  tileCanvas.width = 16; tileCanvas.height = 16;
  const tCtx = tileCanvas.getContext('2d');
  tCtx.fillStyle = '#8b775b'; tCtx.fillRect(0, 0, 16, 16);
  tCtx.fillStyle = '#6f5d45'; tCtx.fillRect(0, 0, 16, 1); tCtx.fillRect(0, 8, 16, 1);
  tCtx.fillRect(0, 0, 1, 8); tCtx.fillRect(8, 8, 1, 8);
  tCtx.fillStyle = '#a38d6e'; tCtx.fillRect(2, 2, 5, 4); tCtx.fillRect(10, 10, 4, 4);
  const stoneTileTex = new THREE.CanvasTexture(tileCanvas);
  stoneTileTex.colorSpace = THREE.SRGBColorSpace;
  stoneTileTex.magFilter = THREE.NearestFilter;
  stoneTileTex.minFilter = THREE.NearestFilter;
  const stoneTileMat = new THREE.MeshStandardMaterial({ map: stoneTileTex, roughness: 0.88 });

  // 綠洲水體像素貼圖
  const waterCanvas = document.createElement('canvas');
  waterCanvas.width = 16; waterCanvas.height = 16;
  const wCtx = waterCanvas.getContext('2d');
  wCtx.fillStyle = '#1e78a8'; wCtx.fillRect(0, 0, 16, 16);
  wCtx.fillStyle = '#4fc3f7';
  wCtx.fillRect(2, 3, 5, 1); wCtx.fillRect(9, 10, 5, 1); wCtx.fillRect(4, 14, 4, 1);
  const waterTex = new THREE.CanvasTexture(waterCanvas);
  waterTex.colorSpace = THREE.SRGBColorSpace;
  waterTex.magFilter = THREE.NearestFilter;
  waterTex.minFilter = THREE.NearestFilter;
  waterTex.wrapS = THREE.RepeatWrapping;
  waterTex.wrapT = THREE.RepeatWrapping;
  waterTex.repeat.set(2, 2);
  const waterMat = new THREE.MeshStandardMaterial({
    map: waterTex, roughness: 0.2, metalness: 0.25, transparent: true, opacity: 0.92
  });

  // 逐格生成 15x15 地景方塊
  const stoneTileGeo = new THREE.BoxGeometry(OW_TILE_SIZE * 0.98, 0.14, OW_TILE_SIZE * 0.98);
  for (let r = 0; r < OW_GRID_SIZE; r++) {
    for (let c = 0; c < OW_GRID_SIZE; c++) {
      const code = OVERWORLD_MAP[r][c];
      const pos = gridToWorld(c, r);

      if (code === 1) {
        // 砂岩懸崖與高低錯落桌山
        const isEdge = r === 0 || r === OW_GRID_SIZE - 1 || c === 0 || c === OW_GRID_SIZE - 1;
        const h = isEdge ? (1.9 + ((r * 7 + c * 11) % 3) * 0.65) : 1.75;
        const cliff = new THREE.Mesh(new THREE.BoxGeometry(OW_TILE_SIZE, h, OW_TILE_SIZE), rockMat);
        cliff.position.set(pos.x, h / 2, pos.z);
        cliff.castShadow = true; cliff.receiveShadow = true;
        rt.desertZoneGroup.add(cliff);
      } else if (code === 2 || code === 5 || code === 6) {
        const floor = new THREE.Mesh(stoneTileGeo, stoneTileMat);
        floor.position.set(pos.x, 0.05, pos.z);
        floor.receiveShadow = true;
        rt.desertZoneGroup.add(floor);

        if (code === 5) {
          // 中央營火安全區
          rt.owCampfirePos.copy(pos);
          const fireTex = createCampfireSpriteTexture();
          const fireMat = new THREE.MeshBasicMaterial({ map: fireTex, transparent: true, alphaTest: 0.35, side: THREE.DoubleSide });
          rt.owCampfireMesh = new THREE.Mesh(new THREE.PlaneGeometry(1.35, 1.35), fireMat);
          rt.owCampfireMesh.position.set(pos.x, 0.72, pos.z);
          rt.desertZoneGroup.add(rt.owCampfireMesh);

          // 營火暖色點光源與地面微光安全圈
          rt.owCampLight = new THREE.PointLight(0xff8f00, 3.6 * LIGHT_CALIBRATION.pointMult, 11, 1.5);
          rt.owCampLight.position.set(pos.x, 1.4, pos.z);
          rt.desertZoneGroup.add(rt.owCampLight);

          const campGlow = createSoftGlowSprite('#ff9e2c', 3.6, 0.4);
          campGlow.position.set(pos.x, 1.05, pos.z);
          rt.desertZoneGroup.add(campGlow);

          const safeRing = new THREE.Mesh(
            new THREE.RingGeometry(2.55, 2.75, 32),
            new THREE.MeshBasicMaterial({
              color: 0xffb300, transparent: true, opacity: 0.36,
              blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false
            })
          );
          safeRing.rotation.x = -Math.PI / 2;
          safeRing.position.set(pos.x, 0.14, pos.z);
          rt.desertZoneGroup.add(safeRing);
        } else if (code === 6) {
          // 北方遺跡傳送石門 (通往第二張地圖：幽暗地下遺跡)
          rt.owDesertPortalPos.copy(pos);
          createStonePortalGate(rt.desertZoneGroup, pos, 0x00e5ff, 0x7c4dff);
        }
      } else if (code === 4) {
        const cactus = createVoxelCactus(cactusMat);
        cactus.position.set(pos.x, 0, pos.z);
        rt.desertZoneGroup.add(cactus);
      }
    }
  }

  // 西側綠洲水池 (合併 2x2 區段，波紋流動)
  const oasisCenter = gridToWorld(2.5, 7.5);
  rt.owWaterMesh = new THREE.Mesh(new THREE.BoxGeometry(OW_TILE_SIZE * 2, 0.12, OW_TILE_SIZE * 2), waterMat);
  rt.owWaterMesh.position.set(oasisCenter.x, 0.04, oasisCenter.z);
  rt.owWaterMesh.receiveShadow = true;
  rt.desertZoneGroup.add(rt.owWaterMesh);

  // B.2.2c1: 荒漠營地道具店建築入口（純幾何＋既有光源，不增加任何 PointLight）
  const desertBuildings = GAME_DATA.world.zones.desert.buildings || [];
  rt.owShopEntrances = [];
  desertBuildings.forEach((bldg) => {
    const bPos = gridToWorld(bldg.gridCol, bldg.gridRow);
    const dPos = gridToWorld(bldg.doorCol, bldg.doorRow);
    const shopGrp = new THREE.Group();
    shopGrp.name = bldg.id;

    const wallMesh = new THREE.Mesh(
      new THREE.BoxGeometry(OW_TILE_SIZE * 1.12, 1.55, OW_TILE_SIZE * 1.02),
      new THREE.MeshStandardMaterial({ color: 0x8d5b36, roughness: 0.85, metalness: 0.0 })
    );
    wallMesh.position.set(bPos.x, 0.78, bPos.z);
    wallMesh.castShadow = true;
    wallMesh.receiveShadow = true;
    shopGrp.add(wallMesh);

    const roofMesh = new THREE.Mesh(
      new THREE.BoxGeometry(OW_TILE_SIZE * 1.32, 0.36, OW_TILE_SIZE * 1.24),
      new THREE.MeshStandardMaterial({ color: 0xa63a2b, roughness: 0.78, metalness: 0.0 })
    );
    roofMesh.position.set(bPos.x, 1.68, bPos.z);
    roofMesh.castShadow = true;
    shopGrp.add(roofMesh);

    const doorFrame = new THREE.Mesh(
      new THREE.BoxGeometry(0.62, 0.96, 0.14),
      new THREE.MeshStandardMaterial({ color: 0x3e2723, roughness: 0.75, emissive: 0x6d4c1c, emissiveIntensity: 0.45 })
    );
    doorFrame.position.set(bPos.x, 0.48, bPos.z + OW_TILE_SIZE * 0.52);
    shopGrp.add(doorFrame);

    const signBoard = new THREE.Mesh(
      new THREE.BoxGeometry(0.95, 0.24, 0.12),
      new THREE.MeshStandardMaterial({ color: 0xffd54f, roughness: 0.6, emissive: 0x8c5a00, emissiveIntensity: 0.35 })
    );
    signBoard.position.set(bPos.x, 1.22, bPos.z + OW_TILE_SIZE * 0.55);
    shopGrp.add(signBoard);

    const matRing = new THREE.Mesh(
      new THREE.RingGeometry(0.38, 0.54, 24),
      new THREE.MeshBasicMaterial({ color: 0xffd54f, transparent: true, opacity: 0.78, side: THREE.DoubleSide })
    );
    matRing.rotation.x = -Math.PI / 2;
    matRing.position.set(dPos.x, 0.14, dPos.z);
    shopGrp.add(matRing);

    rt.desertZoneGroup.add(shopGrp);
    rt.owShopEntrances.push({
      ...bldg,
      doorPos: dPos,
      buildingPos: bPos,
      matRing
    });
  });

  // B.2.2c2: 荒漠營地西側「沙風村村口小徑」雙向傳送路牌（零新增 PointLight）
  const vPortalCfg = GAME_DATA.world.zones.desert.villagePortal;
  rt.owVillagePortal = null;
  if (vPortalCfg) {
    const vpPos = gridToWorld(vPortalCfg.gridCol, vPortalCfg.gridRow);
    const vpGrp = new THREE.Group();
    vpGrp.name = vPortalCfg.id;

    const postMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, 1.35, 0.18),
      new THREE.MeshStandardMaterial({ color: 0x6d4c41, roughness: 0.9 })
    );
    postMesh.position.set(vpPos.x - 0.55, 0.68, vpPos.z - 0.45);
    vpGrp.add(postMesh);

    const arrowSign = new THREE.Mesh(
      new THREE.BoxGeometry(0.92, 0.28, 0.12),
      new THREE.MeshStandardMaterial({ color: 0x66bb6a, roughness: 0.65, emissive: 0x2e7d32, emissiveIntensity: 0.4 })
    );
    arrowSign.position.set(vpPos.x - 0.55, 1.18, vpPos.z - 0.45);
    vpGrp.add(arrowSign);

    const vpRing = new THREE.Mesh(
      new THREE.RingGeometry(0.45, 0.66, 24),
      new THREE.MeshBasicMaterial({ color: 0x69f0ae, transparent: true, opacity: 0.78, side: THREE.DoubleSide })
    );
    vpRing.rotation.x = -Math.PI / 2;
    vpRing.position.set(vpPos.x, 0.14, vpPos.z);
    vpGrp.add(vpRing);

    rt.desertZoneGroup.add(vpGrp);
    rt.owVillagePortal = {
      ...vPortalCfg,
      pos: vpPos
    };
  }

  // 由邏輯紀錄掛載荒漠區巡邏魔物與 BOSS 3D 網格（保留擊敗與位置狀態）
  const bossPos = gridToWorld(...GAME_DATA.world.zones.desert.bossGrid);
  attachZoneEnemyMeshes('desert', rt.desertZoneGroup);
  rt.owEnemies = rt.owEnemiesByZone.desert;
  rt.owZoneBuilt.desert = true;

  // 北方 BOSS 腳下暗紅威壓光環
  rt.owBossAuraRing = new THREE.Mesh(
    new THREE.RingGeometry(1.1, 1.55, 24),
    new THREE.MeshBasicMaterial({
      color: 0xd500f9, transparent: true, opacity: 0.65,
      blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false
    })
  );
  rt.owBossAuraRing.rotation.x = -Math.PI / 2;
  rt.owBossAuraRing.position.set(bossPos.x, 0.14, bossPos.z);
  rt.desertZoneGroup.add(rt.owBossAuraRing);
}

// 共用探索區魔物生成器：讀取 GAME_DATA.world.zones[zoneKey].enemies 純設定
export function spawnZoneOverworldEnemies(zoneKey, parentGroup) {
  const configs = GAME_DATA.world.zones[zoneKey]?.enemies || [];
  return configs.map(cfg => {
    const waypoints = cfg.gridWaypoints.map(([c, r]) => gridToWorld(c, r));
    const obj = createAnimatedBillboardUnit(cfg.spriteId, cfg.scale);
    const startPt = waypoints[0].clone();
    obj.mesh.position.copy(startPt);
    parentGroup.add(obj.mesh);
    return {
      ...cfg,
      waypoints,
      mesh: obj.mesh,
      animator: obj.animator,
      pos: startPt,
      wpIdx: waypoints.length > 1 ? 1 : 0,
      defeated: false
    };
  });
}

// 建立 3D 像素風格傳送石門與旋轉符文光環
export function createStonePortalGate(parentGroup, pos, innerHex, outerHex) {
  const gateGrp = new THREE.Group();
  const stoneMat = new THREE.MeshStandardMaterial({ color: 0x455a64, roughness: 0.85 });
  const pillarGeo = new THREE.BoxGeometry(0.32, 2.2, 0.36);
  const pL = new THREE.Mesh(pillarGeo, stoneMat); pL.position.set(-0.72, 1.1, -0.3); pL.castShadow = true;
  const pR = new THREE.Mesh(pillarGeo, stoneMat); pR.position.set(0.72, 1.1, -0.3); pR.castShadow = true;
  const topBeam = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.35, 0.42), stoneMat);
  topBeam.position.set(0, 2.25, -0.3); topBeam.castShadow = true;
  gateGrp.add(pL, pR, topBeam);

  const portalCore = new THREE.Mesh(
    new THREE.PlaneGeometry(1.1, 1.9),
    new THREE.MeshBasicMaterial({
      color: innerHex, transparent: true, opacity: 0.45,
      blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false
    })
  );
  portalCore.position.set(0, 1.05, -0.3);
  gateGrp.add(portalCore);

  const floorRing = new THREE.Mesh(
    new THREE.RingGeometry(0.68, 0.95, 24),
    new THREE.MeshBasicMaterial({
      color: outerHex, transparent: true, opacity: 0.82,
      blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false
    })
  );
  floorRing.rotation.x = -Math.PI / 2;
  floorRing.position.set(0, 0.16, 0);
  gateGrp.add(floorRing);

  const portalLight = new THREE.PointLight(innerHex, 2.4 * LIGHT_CALIBRATION.pointMult, 7.5, 1.5);
  portalLight.userData.isDecorativeLight = true;
  portalLight.position.set(0, 1.3, 0);
  gateGrp.add(portalLight);

  const portalGlow = createSoftGlowSprite(innerHex, 3.2, 0.36);
  portalGlow.position.set(0, 1.35, 0);
  gateGrp.add(portalGlow);

  gateGrp.position.copy(pos);
  parentGroup.add(gateGrp);
  rt.owPortalRings.push({ ring: floorRing, core: portalCore, zoneKey: parentGroup === rt.dungeonZoneGroup ? 'dungeon' : 'desert' });
}

// 建立 3D 可開啟像素寶箱 (開啟後箱蓋打開且金光熄滅)
export function createDungeonChest(parentGroup, chestId, col, row, rewards) {
  const pos = gridToWorld(col, row);
  const grp = new THREE.Group();

  const bodyMat = new THREE.MeshStandardMaterial({ color: 0x6d4c41, roughness: 0.78 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0xffc107, roughness: 0.4, metalness: 0.35 });

  const base = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.52, 0.68), bodyMat);
  base.position.y = 0.28; base.castShadow = true; base.receiveShadow = true;
  grp.add(base);

  const band = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.12, 0.72), trimMat);
  band.position.y = 0.42;
  grp.add(band);

  const lidPivot = new THREE.Group();
  lidPivot.position.set(0, 0.54, -0.34);
  const lid = new THREE.Mesh(new THREE.BoxGeometry(0.94, 0.24, 0.70), bodyMat);
  lid.position.set(0, 0.12, 0.34); lid.castShadow = true;
  const clasp = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.16, 0.08), trimMat);
  clasp.position.set(0, 0.05, 0.70);
  lidPivot.add(lid, clasp);
  grp.add(lidPivot);

  const glowRing = new THREE.Mesh(
    new THREE.RingGeometry(0.55, 0.76, 18),
    new THREE.MeshBasicMaterial({
      color: 0xffd54f, transparent: true, opacity: 0.65,
      blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false
    })
  );
  glowRing.rotation.x = -Math.PI / 2;
  glowRing.position.y = 0.08;
  grp.add(glowRing);

  const chestLight = new THREE.PointLight(0xffca28, 1.8 * LIGHT_CALIBRATION.pointMult, 5.5, 1.5);
  chestLight.userData.isDecorativeLight = true;
  chestLight.position.set(0, 0.9, 0);
  grp.add(chestLight);

  // 若先前已開啟，重建時保持開啟狀態與熄滅金光
  if (gameState.openedChests && gameState.openedChests[chestId]) {
    lidPivot.rotation.x = -Math.PI * 0.62;
    glowRing.visible = false;
    chestLight.intensity = 0;
  }

  grp.position.copy(pos);
  parentGroup.add(grp);

  const existing = rt.owChests.find((c) => c.id === chestId);
  if (existing) {
    existing.grp = grp;
    existing.lidPivot = lidPivot;
    existing.glowRing = glowRing;
    existing.chestLight = chestLight;
  } else {
    rt.owChests.push({ id: chestId, col, row, pos, grp, lidPivot, glowRing, chestLight, rewards });
  }
}

// Sprint 4 Step 2 + 任務 3.16：重建「15×15 幽暗地下遺跡」3D 場景（可反覆重建並釋放舊資源）
export function initDungeonMap() {
  disposeZoneGroupResources(rt.dungeonZoneGroup, 'dungeon');
  const worldSpan = OW_GRID_SIZE * OW_TILE_SIZE;

  // 暗黑遺跡石板地面像素貼圖
  const dFloorCanvas = document.createElement('canvas');
  dFloorCanvas.width = 32; dFloorCanvas.height = 32;
  const fCtx = dFloorCanvas.getContext('2d');
  fCtx.fillStyle = '#1f2636'; fCtx.fillRect(0, 0, 32, 32);
  fCtx.fillStyle = '#151b28';
  fCtx.fillRect(0, 0, 32, 2); fCtx.fillRect(0, 16, 32, 2);
  fCtx.fillRect(0, 0, 2, 16); fCtx.fillRect(16, 16, 2, 16);
  fCtx.fillStyle = '#2d374d';
  fCtx.fillRect(4, 4, 10, 8); fCtx.fillRect(19, 19, 10, 9);
  const dFloorTex = new THREE.CanvasTexture(dFloorCanvas);
  dFloorTex.colorSpace = THREE.SRGBColorSpace;
  dFloorTex.magFilter = THREE.NearestFilter; dFloorTex.minFilter = THREE.NearestFilter;
  dFloorTex.wrapS = THREE.RepeatWrapping; dFloorTex.wrapT = THREE.RepeatWrapping;
  dFloorTex.repeat.set(15, 15);

  const dGround = new THREE.Mesh(
    new THREE.PlaneGeometry(worldSpan + 8, worldSpan + 8),
    new THREE.MeshStandardMaterial({ map: dFloorTex, roughness: 0.9 })
  );
  dGround.rotation.x = -Math.PI / 2;
  dGround.receiveShadow = true;
  rt.dungeonZoneGroup.add(dGround);

  // 暗黑遺跡石壁像素貼圖
  const dWallCanvas = document.createElement('canvas');
  dWallCanvas.width = 32; dWallCanvas.height = 32;
  const wCtx = dWallCanvas.getContext('2d');
  wCtx.fillStyle = '#273044'; wCtx.fillRect(0, 0, 32, 32);
  wCtx.fillStyle = '#181e2c';
  wCtx.fillRect(0, 7, 32, 2); wCtx.fillRect(0, 17, 32, 2); wCtx.fillRect(0, 27, 32, 2);
  wCtx.fillRect(10, 0, 2, 8); wCtx.fillRect(24, 9, 2, 8); wCtx.fillRect(14, 19, 2, 8);
  wCtx.fillStyle = '#384663';
  wCtx.fillRect(2, 2, 6, 3); wCtx.fillRect(14, 11, 8, 4); wCtx.fillRect(19, 21, 9, 4);
  const dWallTex = new THREE.CanvasTexture(dWallCanvas);
  dWallTex.colorSpace = THREE.SRGBColorSpace;
  dWallTex.magFilter = THREE.NearestFilter; dWallTex.minFilter = THREE.NearestFilter;
  const dWallMat = new THREE.MeshStandardMaterial({ map: dWallTex, roughness: 0.92 });

  // 古代紫色符文走廊地磚貼圖
  const runeCanvas = document.createElement('canvas');
  runeCanvas.width = 16; runeCanvas.height = 16;
  const rCtx = runeCanvas.getContext('2d');
  rCtx.fillStyle = '#282d44'; rCtx.fillRect(0, 0, 16, 16);
  rCtx.fillStyle = '#3f486b'; rCtx.fillRect(1, 1, 14, 14);
  rCtx.fillStyle = '#6f52b8'; rCtx.fillRect(6, 3, 4, 10); rCtx.fillRect(3, 6, 10, 4);
  rCtx.fillStyle = '#b388ff'; rCtx.fillRect(7, 7, 2, 2);
  const runeTex = new THREE.CanvasTexture(runeCanvas);
  runeTex.colorSpace = THREE.SRGBColorSpace;
  runeTex.magFilter = THREE.NearestFilter; runeTex.minFilter = THREE.NearestFilter;
  const runeMat = new THREE.MeshStandardMaterial({ map: runeTex, roughness: 0.72 });

  const runeGeo = new THREE.BoxGeometry(OW_TILE_SIZE * 0.98, 0.14, OW_TILE_SIZE * 0.98);
  const pillarGeo = new THREE.BoxGeometry(0.68, 2.5, 0.68);
  const capGeo = new THREE.BoxGeometry(0.92, 0.28, 0.92);

  for (let r = 0; r < OW_GRID_SIZE; r++) {
    for (let c = 0; c < OW_GRID_SIZE; c++) {
      const code = DUNGEON_MAP[r][c];
      const pos = gridToWorld(c, r);

      if (code === 1) {
        const isEdge = r === 0 || r === OW_GRID_SIZE - 1 || c === 0 || c === OW_GRID_SIZE - 1;
        const h = isEdge ? 2.75 : 2.15;
        const wall = new THREE.Mesh(new THREE.BoxGeometry(OW_TILE_SIZE, h, OW_TILE_SIZE), dWallMat);
        wall.position.set(pos.x, h / 2, pos.z);
        wall.castShadow = true; wall.receiveShadow = true;
        rt.dungeonZoneGroup.add(wall);
      } else if (code === 2 || code === 6) {
        const tile = new THREE.Mesh(runeGeo, runeMat);
        tile.position.set(pos.x, 0.05, pos.z);
        tile.receiveShadow = true;
        rt.dungeonZoneGroup.add(tile);
        if (code === 6) {
          rt.owDungeonPortalPos.copy(pos);
          createStonePortalGate(rt.dungeonZoneGroup, pos, 0xffca28, 0xff9100);
        }
      } else if (code === 4) {
        const pillar = new THREE.Mesh(pillarGeo, dWallMat);
        pillar.position.set(pos.x, 1.25, pos.z);
        pillar.castShadow = true; pillar.receiveShadow = true;
        const cap = new THREE.Mesh(capGeo, runeMat);
        cap.position.set(pos.x, 2.52, pos.z);
        cap.castShadow = true;
        rt.dungeonZoneGroup.add(pillar, cap);
      }
    }
  }

  // 掛載地城寶箱與巡邏怪／法老 BOSS 3D 網格（保留開啟與擊敗進度）
  GAME_DATA.world.zones.dungeon.chests.forEach(ch => {
    createDungeonChest(rt.dungeonZoneGroup, ch.id, ch.col, ch.row, ch.rewards);
  });

  const pharaohPos = gridToWorld(...GAME_DATA.world.zones.dungeon.bossGrid);
  attachZoneEnemyMeshes('dungeon', rt.dungeonZoneGroup);
  rt.owZoneBuilt.dungeon = true;

  // 北方法老聖殿暗紫威壓光環與微弱幽光
  rt.owPharaohAuraRing = new THREE.Mesh(
    new THREE.RingGeometry(1.15, 1.65, 24),
    new THREE.MeshBasicMaterial({
      color: 0xe040fb, transparent: true, opacity: 0.72,
      blending: THREE.AdditiveBlending, side: THREE.DoubleSide, depthWrite: false
    })
  );
  rt.owPharaohAuraRing.rotation.x = -Math.PI / 2;
  rt.owPharaohAuraRing.position.set(pharaohPos.x, 0.16, pharaohPos.z);
  rt.dungeonZoneGroup.add(rt.owPharaohAuraRing);

  const altarLight = new THREE.PointLight(0xb388ff, 2.2 * LIGHT_CALIBRATION.pointMult, 8.5, 1.5);
  altarLight.userData.isDecorativeLight = true;
  altarLight.position.set(pharaohPos.x, 2.2, pharaohPos.z);
  rt.dungeonZoneGroup.add(altarLight);

  rt.dungeonZoneGroup.visible = (gameState.zone === 'dungeon');
}

// 任務 3.16：切區／重建地圖統一入口（先 dispose 舊區域幾何、材質、貼圖，再建構目標區域並套用畫質）
export function rebuildZoneScene(targetZone) {
  const prevZone = targetZone === 'dungeon' ? 'desert' : 'dungeon';
  const prevGroup = prevZone === 'dungeon' ? rt.dungeonZoneGroup : rt.desertZoneGroup;
  disposeZoneGroupResources(prevGroup, prevZone);

  if (targetZone === 'dungeon') {
    initDungeonMap();
    rt.desertZoneGroup.visible = false;
    rt.dungeonZoneGroup.visible = true;
    rt.owEnemies = rt.owEnemiesByZone.dungeon;
  } else {
    initOverworldMap();
    rt.desertZoneGroup.visible = true;
    rt.dungeonZoneGroup.visible = false;
    rt.owEnemies = rt.owEnemiesByZone.desert;
  }
  applyQualityTierToScene();
  updateDevFpsHud();
}
// 依區域套用 HD-2D 天空、霧氣與光照色調 (荒漠暖黃昏 vs 地城冷幽暗＋火把)
export function applyZoneLighting() {
  const cDef = isChunkMapActive() ? getActiveChunkMapDef() : null;
  if (cDef && cDef.lighting === 'interior_warm') {
    rt.scene.background.setHex(0x231710);
    rt.scene.fog.color.setHex(0x231710);
    rt.scene.fog.density = 0.008;
    rt.hemiLight.color.setHex(0xffe9c7);
    rt.hemiLight.groundColor.setHex(0x523622);
    rt.dirLight.color.setHex(0xffd79a);
    return;
  }
  if (cDef && cDef.lighting === 'cave_dim') {
    rt.scene.background.setHex(0x131726);
    rt.scene.fog.color.setHex(0x131726);
    rt.scene.fog.density = gameState.mode === 'OVERWORLD' ? 0.024 : 0.018;
    rt.hemiLight.color.setHex(0x7a96cc);
    rt.hemiLight.groundColor.setHex(0x1b1e2e);
    rt.dirLight.color.setHex(0x9eb8e8);
    return;
  }
  const isDun = gameState.zone === 'dungeon';
  if (isDun) {
    rt.scene.background.setHex(0x070a14);
    rt.scene.fog.color.setHex(0x090d1a);
    rt.scene.fog.density = gameState.mode === 'OVERWORLD' ? 0.044 : 0.032;
    rt.hemiLight.color.setHex(0x5c7cba);
    rt.hemiLight.groundColor.setHex(0x0c1020);
    rt.dirLight.color.setHex(0x7c9ad6);
  } else {
    rt.scene.background.setHex(0x2a1f16);
    rt.scene.fog.color.setHex(0x2a1f16);
    rt.scene.fog.density = 0.022;
    rt.hemiLight.color.setHex(0xffe0b2);
    rt.hemiLight.groundColor.setHex(0x3e2723);
    rt.dirLight.color.setHex(0xffcb80);
  }
}

export function updateOverworldZoneHUD() {
  const isChunk = isChunkMapActive();
  const chunkDef = isChunk ? getActiveChunkMapDef() : null;
  const isDun = gameState.zone === 'dungeon';
  const nameEl = document.getElementById('ow-zone-name');
  const subEl = document.getElementById('ow-zone-sub');
  const warpBtn = document.getElementById('btn-ow-warp');
  const campBtn = document.getElementById('btn-ow-camp');
  const bossBtn = document.getElementById('btn-ow-boss');

  if (isChunk && chunkDef) {
    const isInterior = chunkDef.mode === 'interior';
    const spStats = getSpawnManagerStats();
    if (nameEl) nameEl.innerText = isInterior ? `🏠 ${chunkDef.name}` : (chunkDef.layoutType === 'city' ? `🏰 ${chunkDef.name}` : (chunkDef.layoutType === 'overworld' ? `🌿 ${chunkDef.name}` : (chunkDef.lighting === 'cave_dim' ? `🕳️ ${chunkDef.name}` : (chunkDef.safeZone ? `🏡 ${chunkDef.name}` : `🧪 ${chunkDef.name}`))));
    if (subEl) {
      subEl.innerHTML = isInterior
        ? `室內安全區 ${chunkDef.width}×${chunkDef.height} · 靠近櫃檯按 [E] 交易 · 走至門口離開`
        : `分塊串流 ${chunkDef.width}×${chunkDef.height} · 周邊敵人 ${spStats.aliveCount} 隻（精英 ${spStats.eliteCount}）`;
    }
    if (warpBtn) warpBtn.innerText = '☀️ 返回荒漠營地';
    if (campBtn) campBtn.style.display = 'none';
    if (bossBtn) bossBtn.innerText = '⚠️ 6隻伏擊測試';
    renderBossProgressHUD();
    return;
  }

  if (nameEl) nameEl.innerText = isDun ? '🕯️ 幽暗地下遺跡' : '🏜️ 荒漠前哨營地';
  if (subEl) {
    subEl.innerHTML = isDun
      ? '🔥 玩家火把照明中 · 尋找東西密室寶箱<br>北方神殿駐守【遺跡暗黑法老 BOSS】'
      : 'WASD / 方向鍵探索 · 4 人蛇行跟隨<br>北方石門可進入【幽暗地下遺跡】';
  }
  if (warpBtn) warpBtn.innerText = isDun ? '☀️ 返回荒漠營地' : '🌀 傳送至暗黑遺跡';
  if (campBtn) campBtn.style.display = isDun ? 'none' : 'inline-block';
  if (bossBtn) bossBtn.innerText = isDun ? '⚔️ 直衝暗黑法老 BOSS' : '⚔️ 直衝荒漠沙魔 BOSS';
  renderBossProgressHUD();
  if (typeof hooks.renderOverworldMapDetail === 'function') hooks.renderOverworldMapDetail();
}

// 任務 2.2.4: 渲染探索左上角雙 BOSS 討伐進度列 HUD
export function renderBossProgressHUD() {
  const el = document.getElementById('ow-boss-progress');
  if (!el) return;
  const bosses = GAME_DATA.completion?.bosses || [];
  if (bosses.length === 0) return;

  const allCleared = bosses.every(b => Boolean(gameState.defeatedBosses?.[b.id]));
  el.classList.toggle('all-clear', allCleared);
  if (allCleared) {
    el.innerHTML = '👑 雙王制霸 ✅';
  } else {
    const chips = bosses.map(b => {
      const done = Boolean(gameState.defeatedBosses?.[b.id]);
      const label = b.shortName || b.name;
      return `<span class="ow-boss-chip ${done ? 'defeated' : ''}">${label} ${done ? '✅' : '⬜'}</span>`;
    });
    el.innerHTML = `👑 ${chips.join(' <span style="color:#78909c;">·</span> ')}`;
  }
  renderHonorButtonHUD();
}

// 任務 2.5.1: 首次通關後於探索 HUD 顯示「🏆 榮譽紀錄」重開按鈕
export function renderHonorButtonHUD() {
  const btn = document.getElementById('btn-ow-honor');
  if (!btn) return;
  const bosses = GAME_DATA.completion?.bosses || [];
  const allCleared = bosses.length > 0 && bosses.every(b => Boolean(gameState.defeatedBosses?.[b.id]));
  const unlocked = Boolean(gameState.victoryShown || allCleared);
  btn.style.display = unlocked ? 'inline-block' : 'none';
}
export async function enterZone(targetZone, spawnCol, spawnRow) {
  if (rt.isTransitioning || gameState.mode !== 'OVERWORLD') return;
  rt.isTransitioning = true;
  owKeys.up = owKeys.down = owKeys.left = owKeys.right = false;
  resetOverworldJoystick();
  hooks.closeCampfireModal();
  hooks.closeFieldBagModal(true);
  hooks.closeVictoryModal(true);
  soundFX.play('portal');

  const flash = document.getElementById('encounter-flash');
  flash.classList.add('active');
  await new Promise(r => setTimeout(r, 240));

  if (gameState.activeChunkMap) {
    disposeChunkMap();
    gameState.activeChunkMap = null;
    if (rt.chunkMapGroup) rt.chunkMapGroup.visible = false;
  }
  gameState.zone = targetZone;
  qualityState.zoneSwitchCount += 1;
  rebuildZoneScene(targetZone);

  const spawnPos = gridToWorld(spawnCol, spawnRow);
  rt.owPartyMembers[0].mesh.position.set(spawnPos.x, 0, spawnPos.z);
  gameState.playerOverworldPos = { x: spawnPos.x, z: spawnPos.z };
  resetOverworldTrail(spawnPos.x, spawnPos.z);
  rt.owPartyMembers.forEach((m, idx) => {
    m.mesh.position.set(spawnPos.x, 0, spawnPos.z + idx * 0.35);
  });

  rt.owInvulnTimer = 1.8;
  applyZoneLighting();
  updateOverworldZoneHUD();

  rt.desiredCamPos.set(spawnPos.x, 8.8, spawnPos.z + 12.6);
  rt.desiredCamLook.set(spawnPos.x, 0.55, spawnPos.z - 0.35);
  rt.camera.position.copy(rt.desiredCamPos);

  await new Promise(r => setTimeout(r, 120));
  flash.classList.remove('active');
  rt.isTransitioning = false;

  if (targetZone === 'dungeon') {
    hooks.showBanner('🕯️ 踏入【幽暗地下遺跡】！玩家已點燃隨身暖光火把，小心暗影幽靈與古代石魔像！');
  } else {
    hooks.showBanner('☀️ 已返回【荒漠前哨營地】！可於營火免費回 HP 或補充道具。');
  }
}

export function toggleZoneShortcut() {
  if (gameState.zone === 'desert') {
    const dunSpawn = GAME_DATA.world.zones.dungeon.spawnGrid;
    enterZone('dungeon', dunSpawn[0], dunSpawn[1]);
  } else {
    const desReturn = GAME_DATA.world.zones.desert.portalReturnGrid || GAME_DATA.world.zones.desert.bossGrid;
    enterZone('desert', desReturn[0], desReturn[1]);
  }
}

export function openDungeonChest(chest) {
  if (!chest || gameState.openedChests[chest.id]) return;
  gameState.openedChests[chest.id] = true;
  soundFX.play('chest');

  // 展開 3D 寶箱蓋並熄滅金光
  chest.lidPivot.rotation.x = -Math.PI * 0.62;
  chest.glowRing.visible = false;
  chest.chestLight.intensity = 0;

  const rw = chest.rewards;
  if (rw.gold) gameState.gold += rw.gold;
  if (rw.sealCards) gameState.sealCards += rw.sealCards;
  if (rw.items) {
    Object.entries(rw.items).forEach(([k, v]) => {
      gameState.inventory[k] = (gameState.inventory[k] || 0) + v;
    });
  }

  rt.vfxEngine.spawn('seal_card', chest.pos, { scale: 2.3, silent: true, yOffset: 0.9 });
  hooks.spawnDamagePopup(chest.pos, '🎁 獲得遺跡寶藏!', 'seal-txt');
  hooks.renderPartyPanel();
  hooks.showBanner(`🎁 開啟古代寶箱！獲得 ${rw.label}！`);
}

export function triggerCurrentInteraction() {
  if (!rt.activeInteraction || rt.isTransitioning || gameState.mode !== 'OVERWORLD') return;
  if (rt.activeInteraction.type === 'campfire') {
    hooks.openCampfireModal('rest');
  } else if (rt.activeInteraction.type === 'portal') {
    toggleZoneShortcut();
  } else if (rt.activeInteraction.type === 'chest') {
    openDungeonChest(rt.activeInteraction.target);
  } else if (rt.activeInteraction.type === 'enter_chunk_map') {
    enterChunkMapZone(rt.activeInteraction.mapId, {
      x: rt.activeInteraction.targetX,
      y: rt.activeInteraction.targetY
    });
  } else if (rt.activeInteraction.type === 'exit_to_zone') {
    exitChunkMapZone({
      zone: rt.activeInteraction.targetZone,
      gridCol: rt.activeInteraction.targetCol,
      gridRow: rt.activeInteraction.targetRow
    });
  } else if (rt.activeInteraction.type === 'reserved_portal') {
    soundFX.play('ui');
    hooks.showBanner(rt.activeInteraction.message || '🌲 此區域尚未開放！');
  } else if (rt.activeInteraction.type === 'enter_interior') {
    const retInfo = rt.activeInteraction.returnChunkMapId
      ? { chunkMapId: rt.activeInteraction.returnChunkMapId, x: rt.activeInteraction.returnX, y: rt.activeInteraction.returnY }
      : { zone: gameState.zone, gridCol: rt.activeInteraction.returnCol, gridRow: rt.activeInteraction.returnRow };
    enterInteriorMap(rt.activeInteraction.mapId, retInfo);
  } else if (rt.activeInteraction.type === 'exit_interior') {
    exitInteriorMap();
  } else if (rt.activeInteraction.type === 'npc_shop') {
    if (typeof hooks.openNpcDialog === 'function') {
      hooks.openNpcDialog({
        npc: rt.activeInteraction.npc,
        mode: 'shop',
        shopId: rt.activeInteraction.shopId
      });
    }
  } else if (rt.activeInteraction.type === 'cave_gather') {
    triggerCaveGather(rt.activeInteraction.gatherId);
  } else if (rt.activeInteraction.type === 'cave_chest') {
    triggerCaveChest(rt.activeInteraction.chestId);
  } else if (rt.activeInteraction.type === 'npc_talk') {
    if (typeof hooks.openNpcDialog === 'function') {
      hooks.openNpcDialog({
        npc: rt.activeInteraction.npc,
        mode: 'talk'
      });
    }
  }
}

export function resetOverworldTrail(x, z) {
  rt.owTrailHistory = [];
  for (let i = 0; i < 90; i++) {
    rt.owTrailHistory.push({ x, z: z + i * 0.035, dir: -1 });
  }
}

export function isOverworldBlocked(wx, wz) {
  if (isChunkMapActive()) {
    const def = getMapDef(gameState.activeChunkMap);
    return !isWorldPosWalkable(def, wx, wz, 0.25);
  }
  const activeMap = getActiveZoneMap();
  const radius = 0.42;
  const checks = [
    [wx - radius, wz - radius],
    [wx + radius, wz - radius],
    [wx - radius, wz + radius],
    [wx + radius, wz + radius]
  ];
  for (const [cx, cz] of checks) {
    const g = worldToGrid(cx, cz);
    if (g.row < 0 || g.row >= OW_GRID_SIZE || g.col < 0 || g.col >= OW_GRID_SIZE) return true;
    const tile = activeMap[g.row][g.col];
    if (tile === 1 || tile === 3 || tile === 4 || tile === 5 || tile === 7) return true;
  }
  return false;
}

export function bindOverworldControls() {
  const mapKey = (code, isDown) => {
    if (code === 'KeyW' || code === 'ArrowUp') owKeys.up = isDown;
    if (code === 'KeyS' || code === 'ArrowDown') owKeys.down = isDown;
    if (code === 'KeyA' || code === 'ArrowLeft') owKeys.left = isDown;
    if (code === 'KeyD' || code === 'ArrowRight') owKeys.right = isDown;
  };

  window.addEventListener('keydown', (e) => {
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT')) return;
    if ((rt.battleSettlement && rt.battleSettlement.active) || performance.now() < (rt.owInputLockUntil || 0)) return;
    if (e.code === 'Escape') {
      if (gameState.ui && gameState.ui.cmdPopoverStage > 0 && typeof hooks.closeCommandPopovers === 'function') {
        if (gameState.ui.cmdPopoverStage === 2 && typeof hooks.backToCommandStage1 === 'function') {
          hooks.backToCommandStage1();
        } else {
          hooks.closeCommandPopovers();
        }
        return;
      }
      if (gameState.ui && gameState.ui.battleOrdersOpen && typeof hooks.closeBattleOrdersMenu === 'function') {
        hooks.closeBattleOrdersMenu();
        return;
      }
      if (hooks.isVictoryModalOpen()) {
        hooks.closeVictoryModal();
        return;
      }
      if (hooks.isPartyModalOpen()) {
        if (typeof hooks.isCompanionDetailOpen === 'function' && hooks.isCompanionDetailOpen()) {
          hooks.closeCompanionDetail();
        } else {
          hooks.closePartyModal();
        }
        return;
      }
      if (typeof hooks.isSettingsModalOpen === 'function' && hooks.isSettingsModalOpen()) {
        hooks.closeSettingsModal();
        return;
      }
      if (hooks.isPetModalOpen()) {
        hooks.closePetModal();
        return;
      }
      if (hooks.isPlayerModalOpen()) {
        hooks.closePlayerModal();
        return;
      }
      if (hooks.isFieldBagModalOpen()) {
        hooks.closeFieldBagModal();
        return;
      }
      if (typeof hooks.isNpcDialogOpen === 'function' && hooks.isNpcDialogOpen()) {
        hooks.closeNpcDialog();
        return;
      }
      if (hooks.isCampfireModalOpen()) {
        hooks.closeCampfireModal();
        return;
      }
    }
    if (gameState.mode === 'OVERWORLD') mapKey(e.code, true);
    if (e.code === 'KeyE' && gameState.mode === 'OVERWORLD') {
      if (hooks.isVictoryModalOpen() || hooks.isFieldBagModalOpen() || hooks.isPlayerModalOpen() || hooks.isPetModalOpen() || hooks.isPartyModalOpen() || (typeof hooks.isSettingsModalOpen === 'function' && hooks.isSettingsModalOpen())) return;
      if (typeof hooks.isNpcDialogOpen === 'function' && hooks.isNpcDialogOpen()) hooks.closeNpcDialog();
      else if (hooks.isCampfireModalOpen()) hooks.closeCampfireModal();
      else if (rt.activeInteraction) triggerCurrentInteraction();
    }
  });

  window.addEventListener('keyup', (e) => {
    mapKey(e.code, false);
  });

  window.addEventListener('blur', () => {
    owKeys.up = owKeys.down = owKeys.left = owKeys.right = false;
    resetOverworldJoystick();
  });

  // 任務 2.7.2: 綁定左下角 360° 類比虛擬搖桿（支援滑鼠拖曳與行動端單指觸控）
  const joyEl = document.getElementById('ow-joystick');
  const knobEl = document.getElementById('ow-joystick-knob');
  if (joyEl && knobEl) {
    const updateFromPointer = (clientX, clientY) => {
      const rect = joyEl.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const vec = computeJoystickVector(clientX - cx, clientY - cy, owJoystick.maxRadius, owJoystick.deadzone);
      owJoystick.x = vec.x;
      owJoystick.z = vec.z;
      knobEl.style.transform = `translate3d(${vec.kx.toFixed(1)}px, ${vec.ky.toFixed(1)}px, 0px)`;
    };

    joyEl.addEventListener('pointerdown', (e) => {
      if (rt.isTransitioning || gameState.mode !== 'OVERWORLD' || hooks.isCampfireModalOpen() || hooks.isFieldBagModalOpen() || hooks.isVictoryModalOpen() || (typeof hooks.isNpcDialogOpen === 'function' && hooks.isNpcDialogOpen())) return;
      e.preventDefault();
      owJoystick.active = true;
      owJoystick.pointerId = e.pointerId;
      joyEl.classList.add('active');
      if (typeof joyEl.setPointerCapture === 'function') {
        try { joyEl.setPointerCapture(e.pointerId); } catch (_) {}
      }
      updateFromPointer(e.clientX, e.clientY);
    });

    joyEl.addEventListener('pointermove', (e) => {
      if (!owJoystick.active || e.pointerId !== owJoystick.pointerId) return;
      e.preventDefault();
      updateFromPointer(e.clientX, e.clientY);
    });

    const endDrag = (e) => {
      if (!owJoystick.active || (e.pointerId !== undefined && e.pointerId !== owJoystick.pointerId)) return;
      resetOverworldJoystick();
    };
    joyEl.addEventListener('pointerup', endDrag);
    joyEl.addEventListener('pointercancel', endDrag);
    joyEl.addEventListener('lostpointercapture', endDrag);
  }
}

// 任務 2.7.2: 360° 類比搖桿狀態、死區歸一化計算與自動復位

export function computeJoystickVector(dx, dy, maxRadius = 36, deadzone = 0.14) {
  const r = Math.max(1, Number(maxRadius) || 36);
  const dz = Math.max(0, Math.min(0.8, Number(deadzone) || 0));
  const dist = Math.hypot(dx, dy);
  if (dist <= 0.0001) {
    return { x: 0, z: 0, kx: 0, ky: 0, magnitude: 0 };
  }
  const clampedDist = Math.min(r, dist);
  const kx = (dx / dist) * clampedDist;
  const ky = (dy / dist) * clampedDist;
  const norm = clampedDist / r;
  if (norm <= dz) {
    return { x: 0, z: 0, kx, ky, magnitude: 0 };
  }
  const scaled = (norm - dz) / (1 - dz);
  return {
    x: (dx / dist) * scaled,
    z: (dy / dist) * scaled,
    kx,
    ky,
    magnitude: scaled
  };
}

export function resetOverworldJoystick() {
  owJoystick.active = false;
  owJoystick.pointerId = null;
  owJoystick.x = 0;
  owJoystick.z = 0;
  const joyEl = document.getElementById('ow-joystick');
  const knobEl = document.getElementById('ow-joystick-knob');
  if (joyEl) joyEl.classList.remove('active');
  if (knobEl) knobEl.style.transform = 'translate3d(0px, 0px, 0px)';
}
// 探索模式主更新迴圈 (4 人蛇行跟隨、隨身火把、石門／寶箱／營火互動、魔物巡邏追擊)
export function updateOverworld(dt, rawDt, t) {
  const leader = rt.owPartyMembers[0];
  if (!leader) return;

  if (rt.owInvulnTimer > 0) rt.owInvulnTimer = Math.max(0, rt.owInvulnTimer - rawDt);

  // 綠洲水波紋流動與營火火焰脈動
  if (rt.owWaterMesh && rt.owWaterMesh.material.map) {
    rt.owWaterMesh.material.map.offset.x = (t * 0.08) % 1;
    rt.owWaterMesh.material.map.offset.y = (t * 0.05) % 1;
  }
  if (rt.owCampfireMesh) {
    rt.owCampfireMesh.lookAt(rt.camera.position.x, rt.owCampfireMesh.position.y, rt.camera.position.z);
    const fs = 0.94 + Math.sin(t * 7.5) * 0.07;
    rt.owCampfireMesh.scale.set(fs, fs, 1);
  }
  if (rt.owCampLight) {
    rt.owCampLight.intensity = (3.4 + Math.sin(t * 8.2) * 0.45) * LIGHT_CALIBRATION.pointMult;
  }

  // 玩家移動輸入 (隱藏式 WASD／方向鍵 ＋ 360° 虛擬搖桿；彈窗開啟或轉場中暫停並復位)
  let moveX = 0, moveZ = 0;
  const canMove = !rt.isTransitioning && !(rt.battleSettlement && rt.battleSettlement.active) && performance.now() >= (rt.owInputLockUntil || 0) && !hooks.isCampfireModalOpen() && !hooks.isFieldBagModalOpen() && !hooks.isVictoryModalOpen() && !hooks.isPlayerModalOpen() && !hooks.isPetModalOpen() && !hooks.isPartyModalOpen() && !(typeof hooks.isSettingsModalOpen === 'function' && hooks.isSettingsModalOpen()) && !(typeof hooks.isNpcDialogOpen === 'function' && hooks.isNpcDialogOpen());
  if (!canMove) {
    if (owJoystick.active) resetOverworldJoystick();
  } else {
    let kbX = 0, kbZ = 0;
    if (owKeys.left) kbX -= 1;
    if (owKeys.right) kbX += 1;
    if (owKeys.up) kbZ -= 1;
    if (owKeys.down) kbZ += 1;
    if (kbX !== 0 || kbZ !== 0) {
      const kbLen = Math.hypot(kbX, kbZ);
      moveX = kbX / kbLen;
      moveZ = kbZ / kbLen;
    } else if (owJoystick.x !== 0 || owJoystick.z !== 0) {
      moveX = owJoystick.x;
      moveZ = owJoystick.z;
    }
  }

  const moveMag = Math.hypot(moveX, moveZ);
  const isMoving = moveMag > 0.001;
  if (isMoving) {
    const clampedMag = Math.min(1, moveMag);
    const speed = 4.6;
    const dx = (moveX / moveMag) * speed * clampedMag * rawDt;
    const dz = (moveZ / moveMag) * speed * clampedMag * rawDt;

    const nextX = leader.mesh.position.x + dx;
    if (!isOverworldBlocked(nextX, leader.mesh.position.z)) {
      leader.mesh.position.x = nextX;
    }
    const nextZ = leader.mesh.position.z + dz;
    if (!isOverworldBlocked(leader.mesh.position.x, nextZ)) {
      leader.mesh.position.z = nextZ;
    }

    if (moveX !== 0) leader.facing = moveX > 0 ? 1 : -1;
    gameState.playerOverworldPos.x = leader.mesh.position.x;
    gameState.playerOverworldPos.z = leader.mesh.position.z;
    if (isChunkMapActive()) {
      const def = getMapDef(gameState.activeChunkMap);
      const tPos = worldToMapTile(def, leader.mesh.position.x, leader.mesh.position.z);
      updateChunkMapAtTile(tPos.x, tPos.y, false);
      const coordEl = document.getElementById('ow-coord-label');
      if (coordEl) coordEl.innerText = `(${tPos.x}, ${tPos.y})`;
    }

    // 採樣主角軌跡點，驅動後方 3 位 AI 隊友蛇行跟隨
    const headSample = rt.owTrailHistory[0];
    const distFromLast = headSample
      ? Math.hypot(leader.mesh.position.x - headSample.x, leader.mesh.position.z - headSample.z)
      : 99;
    if (distFromLast >= 0.07) {
      rt.owTrailHistory.unshift({
        x: leader.mesh.position.x,
        z: leader.mesh.position.z,
        dir: leader.facing
      });
      if (rt.owTrailHistory.length > 140) rt.owTrailHistory.pop();
    }

    rt.owStepSfxTimer -= rawDt;
    if (rt.owStepSfxTimer <= 0) {
      soundFX.play('step');
      rt.owStepSfxTimer = 0.28;
    }
  }

  // 更新蛇行座標、左右轉向、行走彈跳與 Y-Billboard（離隊成員保持隱藏）
  const _isInteriorMapNow = isChunkMapActive() && getActiveChunkMapDef()?.mode === 'interior';
  rt.owPartyMembers.forEach((m, idx) => {
    const inParty = m.id === 'p1' || Boolean(rt.partyState.find(p => p.id === m.id && p.inParty !== false));
    if (!inParty || (_isInteriorMapNow && idx > 0)) {
      if (m.mesh) m.mesh.visible = false;
      return;
    }
    if (idx > 0) {
      const sampleIdx = Math.min(rt.owTrailHistory.length - 1, idx * 14);
      const targetPt = rt.owTrailHistory[sampleIdx];
      if (targetPt) {
        const moveDeltaX = targetPt.x - m.mesh.position.x;
        m.mesh.position.x += moveDeltaX * 0.28;
        m.mesh.position.z += (targetPt.z - m.mesh.position.z) * 0.28;
        if (Math.abs(moveDeltaX) > 0.015) m.facing = moveDeltaX > 0 ? 1 : -1;
      }
    }
    const hop = isMoving ? Math.abs(Math.sin(t * 4.5 + m.bobPhase)) * 0.13 : 0;
    m.mesh.position.y = hop;
    m.mesh.scale.x = m.facing > 0 ? -1 : 1;
    m.mesh.visible = rt.owInvulnTimer > 0 ? (Math.floor(t * 8) % 2 === 0) : true;
    if (m.animator) m.animator.update(isMoving ? rawDt * 1.45 : rawDt * 0.75);
    m.mesh.lookAt(rt.camera.position.x, m.mesh.position.y, rt.camera.position.z);
  });

  // 營火／石門／寶箱互動區判定與地城隨身火把點光源更新
  const pPos = leader.mesh.position;
  const isDun = gameState.zone === 'dungeon';

  rt.owPortalRings.forEach(pr => {
    pr.ring.rotation.z = t * 1.5;
    pr.core.material.opacity = 0.36 + Math.sin(t * 3.8) * 0.14;
  });

  const activeChunkForTorch = isChunkMapActive() ? getActiveChunkMapDef() : null;
  const isCaveDim = Boolean(activeChunkForTorch && activeChunkForTorch.lighting === 'cave_dim');
  if (rt.playerTorchLight && rt.playerTorchFlame) {
    if (isDun || isCaveDim) {
      const torchX = pPos.x + (leader.facing > 0 ? 0.52 : -0.52);
      const torchZ = pPos.z + 0.25;
      rt.playerTorchLight.position.set(torchX, 1.55, torchZ);
      rt.playerTorchLight.intensity = (4.6 + Math.sin(t * 9.5) * 0.45 + Math.cos(t * 15) * 0.22) * LIGHT_CALIBRATION.pointMult;
      rt.playerTorchFlame.visible = true;
      rt.playerTorchFlame.position.set(torchX, 1.12, torchZ);
      rt.playerTorchFlame.lookAt(rt.camera.position.x, rt.playerTorchFlame.position.y, rt.camera.position.z);
      const fs = 0.92 + Math.sin(t * 11) * 0.1;
      rt.playerTorchFlame.scale.set(fs, fs, 1);
    } else {
      rt.playerTorchLight.intensity = 0;
      rt.playerTorchFlame.visible = false;
    }
  }

  const activeChunk = isChunkMapActive() ? getActiveChunkMapDef() : null;
  const isInterior = Boolean(activeChunk && activeChunk.mode === 'interior');
  rt.isNearCampfire = !activeChunk && !isDun && (Math.hypot(pPos.x - rt.owCampfirePos.x, pPos.z - rt.owCampfirePos.z) < 2.95);
  rt.activeInteraction = null;
  let promptMsg = '';
  let promptCls = '';

  if (activeChunk) {
    const intHit = updateInteriorEntities(rawDt, t, pPos);
    if (intHit) {
      rt.activeInteraction = intHit;
      promptMsg = intHit.promptMsg || '';
      promptCls = intHit.promptCls || '';
    }
  } else if (rt.isNearCampfire) {
    rt.activeInteraction = { type: 'campfire' };
    promptMsg = '🔥 營火暖光安全區：點擊或按 [E] 開啟營火營地（免費回HP · 補魔 $1/點 · 換水晶 · 買封印卡）';
  } else if (!isDun && Math.hypot(pPos.x - rt.owDesertPortalPos.x, pPos.z - rt.owDesertPortalPos.z) < 2.15) {
    rt.activeInteraction = { type: 'portal' };
    promptMsg = '🌀 遺跡傳送石門：點擊或按 [E] 進入第二張地圖【幽暗地下遺跡】';
    promptCls = 'prompt-portal';
  } else if (isDun && Math.hypot(pPos.x - rt.owDungeonPortalPos.x, pPos.z - rt.owDungeonPortalPos.z) < 2.15) {
    rt.activeInteraction = { type: 'portal' };
    promptMsg = '☀️ 返回石門：點擊或按 [E] 返回【荒漠前哨營地】';
    promptCls = 'prompt-portal';
  } else if (isDun) {
    const nearChest = rt.owChests.find(ch => !gameState.openedChests[ch.id] && Math.hypot(pPos.x - ch.pos.x, pPos.z - ch.pos.z) < 2.05);
    if (nearChest) {
      rt.activeInteraction = { type: 'chest', target: nearChest };
      promptMsg = '🎁 發現古代遺跡寶箱：點擊或按 [E] 開啟領取寶藏！';
      promptCls = 'prompt-chest';
    }
  } else if (!isDun && rt.owVillagePortal && Math.hypot(pPos.x - rt.owVillagePortal.pos.x, pPos.z - rt.owVillagePortal.pos.z) < 1.95) {
    rt.activeInteraction = {
      type: 'enter_chunk_map',
      mapId: rt.owVillagePortal.targetMapId,
      targetX: rt.owVillagePortal.targetX,
      targetY: rt.owVillagePortal.targetY
    };
    promptMsg = `🏡 ${rt.owVillagePortal.name}：點擊或按 [E] 前往【沙風村】`;
    promptCls = 'prompt-portal';
  } else if (!isDun && Array.isArray(rt.owShopEntrances)) {
    const nearShop = rt.owShopEntrances.find(b => Math.hypot(pPos.x - b.doorPos.x, pPos.z - b.doorPos.z) < 1.85);
    if (nearShop) {
      rt.activeInteraction = {
        type: 'enter_interior',
        mapId: nearShop.targetMapId,
        returnCol: nearShop.doorCol,
        returnRow: nearShop.doorRow
      };
      promptMsg = `🏠 ${nearShop.name}：點擊或按 [E] 進入店內（購買補給與封印卡）`;
      promptCls = 'prompt-chest';
    }
  }

  if (isDun) {
    rt.owChests.forEach(ch => {
      if (!gameState.openedChests[ch.id] && ch.glowRing) {
        ch.glowRing.rotation.z = t * 2.0;
        if (ch.chestLight && !ch.chestLight.userData.qualityMuted) {
          ch.chestLight.intensity = (1.6 + Math.sin(t * 4.2) * 0.35) * LIGHT_CALIBRATION.pointMult;
        }
      }
    });
  }

  const promptEl = document.getElementById('campfire-prompt');
  const promptTextEl = document.getElementById('campfire-prompt-text');
  if (promptEl) {
    promptEl.classList.remove('prompt-portal', 'prompt-chest');
    if (promptCls) promptEl.classList.add(promptCls);
    if (promptTextEl && promptMsg) promptTextEl.innerText = promptMsg;
    promptEl.classList.toggle('visible', Boolean(rt.activeInteraction) && !rt.isTransitioning && !hooks.isCampfireModalOpen() && !hooks.isFieldBagModalOpen() && !hooks.isVictoryModalOpen() && !(typeof hooks.isNpcDialogOpen === 'function' && hooks.isNpcDialogOpen()));
  }

  const coordEl = document.getElementById('ow-coord-label');
  if (isChunkMapActive()) {
    const cDef = getActiveChunkMapDef();
    const tPos = worldToMapTile(cDef, pPos.x, pPos.z);
    if (coordEl) coordEl.innerText = `(${tPos.x}, ${tPos.y})`;
    const subEl = document.getElementById('ow-zone-sub');
    if (subEl && cDef) {
      if (cDef.mode === 'interior') {
        subEl.innerText = `室內安全區 ${cDef.width}×${cDef.height} · 敵人 0 隻`;
      } else if (cDef.safeZone) {
        subEl.innerText = `${cDef.layoutType === 'city' ? '王都' : '村莊'}安全區 ${cDef.width}×${cDef.height} · 敵人 0 隻`;
      } else {
        const spStats = getSpawnManagerStats();
        subEl.innerText = `分塊 ${cDef.width}×${cDef.height} · 敵人 ${spStats.aliveCount} 隻（精英 ${spStats.eliteCount}）`;
      }
    }
  } else {
    const gPos = worldToGrid(pPos.x, pPos.z);
    if (coordEl) coordEl.innerText = `(${gPos.col}, ${gPos.row})`;
  }
  const goldEl = document.getElementById('ow-gold-count');
  if (goldEl) goldEl.innerText = `$${gameState.gold}`;
  const cardEl = document.getElementById('ow-card-count');
  if (cardEl) cardEl.innerText = gameState.sealCards;

  // B.2.2b: 分塊大地圖走 spawnManager；舊 15×15 兩區維持固定巡邏與 Boss 零改動
  if (isChunkMapActive()) {
    updateSpawnManager(dt, rawDt, t, pPos, (spawnedEn) => {
      triggerEncounter(spawnedEn);
    });
  } else {
  // 更新當前區域巡邏魔物與 BOSS 行為、朝向與遇敵碰撞
  const activeBossRing = isDun ? rt.owPharaohAuraRing : rt.owBossAuraRing;
  rt.owEnemies.forEach(en => {
    if (!en.mesh) return;
    if (en.defeated) {
      en.mesh.visible = false;
      if (en.isBoss && activeBossRing) activeBossRing.visible = false;
      return;
    }

    en.mesh.visible = true;
    if (en.isBoss && activeBossRing) {
      activeBossRing.visible = true;
      activeBossRing.rotation.z = t * 1.4;
      const s = 1 + Math.sin(t * 3.5) * 0.1;
      activeBossRing.scale.set(s, s, 1);
    }

    if (!en.isBoss && !rt.isTransitioning && en.waypoints.length > 1) {
      const distToPlayer = Math.hypot(pPos.x - en.pos.x, pPos.z - en.pos.z);
      let targetPt = en.waypoints[en.wpIdx];
      let spd = en.speed;
      if (distToPlayer < 3.4 && !rt.isNearCampfire && rt.owInvulnTimer <= 0) {
        targetPt = pPos;
        spd = en.speed * 1.25;
      }

      const vx = targetPt.x - en.pos.x;
      const vz = targetPt.z - en.pos.z;
      const d = Math.hypot(vx, vz);
      if (d > 0.15) {
        const stepX = (vx / d) * spd * rawDt;
        const stepZ = (vz / d) * spd * rawDt;
        if (!isOverworldBlocked(en.pos.x + stepX, en.pos.z)) en.pos.x += stepX;
        if (!isOverworldBlocked(en.pos.x, en.pos.z + stepZ)) en.pos.z += stepZ;
        en.mesh.scale.x = vx < 0 ? -1 : 1;
      } else if (targetPt !== pPos) {
        en.wpIdx = (en.wpIdx + 1) % en.waypoints.length;
      }
      en.mesh.position.set(en.pos.x, Math.abs(Math.sin(t * 3.2)) * 0.08, en.pos.z);
    }

    if (en.animator) en.animator.update(rawDt);
    en.mesh.lookAt(rt.camera.position.x, en.mesh.position.y, rt.camera.position.z);

    const hitDist = Math.hypot(pPos.x - en.pos.x, pPos.z - en.pos.z);
    const triggerRadius = en.isBoss ? 1.45 : 1.1;
    if (!rt.isTransitioning && rt.owInvulnTimer <= 0 && hitDist < triggerRadius) {
      triggerEncounter(en);
    }
  });
  }

  if (!rt.isTransitioning && leader) {
    if (isInterior) {
      const aspect = window.innerWidth / Math.max(1, window.innerHeight);
      const isPortrait = aspect < 0.75;
      const targetFov = isPortrait ? 54 : 36;
      if (rt.camera && Math.abs(rt.camera.fov - targetFov) > 0.2) {
        rt.camera.fov = targetFov;
        rt.camera.updateProjectionMatrix();
      }
      const ts = Number(activeChunk.tileSize || 1.1);
      const cx = ((activeChunk.width - 1) * ts) / 2;
      const cz = ((activeChunk.height - 1) * ts) / 2;
      if (isPortrait) {
        rt.desiredCamPos.set(cx, 38.0, cz + 35.0);
        rt.desiredCamLook.set(cx, 0.2, cz + 0.8);
      } else {
        const dx = (pPos.x - cx) * 0.12;
        const dz = (pPos.z - cz) * 0.08;
        rt.desiredCamPos.set(cx + dx, 24.5, cz + 21.5 + dz);
        rt.desiredCamLook.set(cx + dx * 0.6, 0.2, cz + 0.4);
      }
      rt.dirLight.position.set(cx - 4.5, 16.5, cz + 7.5);
      rt.dirLight.target.position.set(cx, 0, cz);
    } else {
      if (rt.camera && Math.abs(rt.camera.fov - 30) > 0.2 && gameState.mode === 'OVERWORLD') {
        rt.camera.fov = 30;
        rt.camera.updateProjectionMatrix();
      }
      rt.desiredCamPos.set(pPos.x, 8.8, pPos.z + 12.6);
      rt.desiredCamLook.set(pPos.x, 0.55, pPos.z - 0.35);
      rt.dirLight.position.set(pPos.x - 8.5, 13.5, pPos.z + 8.5);
      rt.dirLight.target.position.set(pPos.x, 0, pPos.z);
    }
  }

  renderOverworldMinimap();
}

export function renderOverworldMinimap() {
  const canvas = document.getElementById('minimap-canvas');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  if (isChunkMapActive()) {
    const cDef = getActiveChunkMapDef();
    const leader = rt.owPartyMembers[0];
    if (!cDef || !leader) return;
    if (cDef.mode === 'interior') {
      const w = cDef.width || 20;
      const h = cDef.height || 20;
      const cell = canvas.width / Math.max(w, h);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      for (let ty = 1; ty <= h; ty++) {
        for (let tx = 1; tx <= w; tx++) {
          const tKey = getMapTileType(cDef, tx, ty);
          ctx.fillStyle =
            tKey === 'interior_wall' || tKey === 'wall' ? '#4a3525' :
            tKey === 'counter' ? '#6e4524' :
            tKey === 'shelf' ? '#8c5e35' :
            tKey === 'carpet' ? '#9e3b33' :
            tKey === 'door_mat' ? '#4dd0e1' :
            tKey === 'deco' ? '#4d7c4a' : '#b08456';
          ctx.fillRect((tx - 1) * cell, (ty - 1) * cell, Math.ceil(cell), Math.ceil(cell));
        }
      }
      (cDef.npcs || []).forEach((npc) => {
        ctx.fillStyle = '#ffd54f';
        ctx.fillRect((npc.x - 1) * cell, (npc.y - 1) * cell, Math.max(4, cell * 1.2), Math.max(4, cell * 1.2));
      });
      const pt = worldToMapTile(cDef, leader.mesh.position.x, leader.mesh.position.z);
      ctx.fillStyle = '#00e5ff';
      ctx.fillRect((pt.x - 1) * cell, (pt.y - 1) * cell, Math.max(4, cell * 1.2), Math.max(4, cell * 1.2));
      return;
    }
    const pTile = worldToMapTile(cDef, leader.mesh.position.x, leader.mesh.position.z);
    const viewSpan = 31;
    const half = Math.floor(viewSpan / 2);
    const cell = canvas.width / viewSpan;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    for (let dy = -half; dy <= half; dy++) {
      for (let dx = -half; dx <= half; dx++) {
        const tx = pTile.x + dx;
        const ty = pTile.y + dy;
        const tKey = getMapTileType(cDef, tx, ty);
        ctx.fillStyle =
          tKey === 'wall' ? '#3d3024' :
          tKey === 'shop_wall' ? '#c65a3c' :
          tKey === 'house_wall' ? '#8d5b36' :
          tKey === 'plaza_stone' ? '#d9c6a3' :
          tKey === 'door_mat' ? '#4dd0e1' :
          tKey === 'fence' ? '#6d4c41' :
          tKey === 'well' ? '#546e7a' :
          tKey === 'farmland' ? '#6b5335' :
          tKey === 'crop' ? '#689f38' :
          tKey === 'obstacle' ? '#6b5e50' :
          tKey === 'road' ? '#bfa67a' :
          tKey === 'deco' ? '#4d7c4a' :
          tKey === 'cave_wall' ? '#1b1e2b' :
          tKey === 'cave_floor' ? '#565c73' :
          tKey === 'cave_floor_alt' ? '#494f63' :
          tKey === 'cave_water' ? '#2979a8' :
          tKey === 'cave_crystal' ? '#4dd0e1' :
          tKey === 'grass' ? '#6c9152' :
          tKey === 'grass_alt' ? '#5d8045' :
          tKey === 'tree' ? '#2e5c34' :
          tKey === 'city_wall' ? '#5f5b54' :
          tKey === 'city_stone' ? '#d1ccc0' :
          tKey === 'guild_wall' ? '#455a64' :
          tKey === 'tavern_wall' ? '#8d4f32' :
          tKey === 'dorm_wall' ? '#6d5e72' :
          tKey === 'fountain' ? '#4fc3f7' :
          tKey === 'garden_flower' ? '#e57373' :
          tKey === 'water' ? '#1e88e5' :
          tKey === 'ground_alt' ? '#8c744c' : '#9e8459';
        ctx.fillRect((dx + half) * cell, (dy + half) * cell, Math.ceil(cell), Math.ceil(cell));
      }
    }
    if (Array.isArray(cDef.npcs)) {
      cDef.npcs.forEach((npc) => {
        const dx = npc.x - pTile.x;
        const dy = npc.y - pTile.y;
        if (Math.abs(dx) <= half && Math.abs(dy) <= half) {
          ctx.fillStyle = '#ffd54f';
          ctx.fillRect((dx + half) * cell, (dy + half) * cell, Math.max(3, cell), Math.max(3, cell));
        }
      });
    }
    if (Array.isArray(cDef.gatherPoints)) {
      cDef.gatherPoints.forEach((gp) => {
        if (isGatherPointCollected(gp.id)) return;
        const dx = gp.x - pTile.x;
        const dy = gp.y - pTile.y;
        if (Math.abs(dx) <= half && Math.abs(dy) <= half) {
          ctx.fillStyle = gp.color || '#4dd0e1';
          ctx.fillRect((dx + half) * cell, (dy + half) * cell, Math.max(3, cell), Math.max(3, cell));
        }
      });
    }
    if (Array.isArray(cDef.chests)) {
      cDef.chests.forEach((ch) => {
        if (gameState.openedChests && gameState.openedChests[ch.id]) return;
        const dx = ch.x - pTile.x;
        const dy = ch.y - pTile.y;
        if (Math.abs(dx) <= half && Math.abs(dy) <= half) {
          ctx.fillStyle = '#ffca28';
          ctx.fillRect((dx + half) * cell, (dy + half) * cell, Math.max(4, cell * 1.2), Math.max(4, cell * 1.2));
        }
      });
    }
    const spawned = getSpawnedEnemies();
    spawned.forEach((en) => {
      const et = worldToMapTile(cDef, en.pos.x, en.pos.z);
      const rx = et.x - pTile.x + half;
      const ry = et.y - pTile.y + half;
      if (rx < 0 || ry < 0 || rx >= viewSpan || ry >= viewSpan) return;
      ctx.fillStyle = en.isElite ? '#ffd54f' : '#ff1744';
      const sz = en.isElite ? Math.max(4, cell * 1.4) : Math.max(3, cell * 1.1);
      ctx.fillRect((rx + 0.5) * cell - sz / 2, (ry + 0.5) * cell - sz / 2, sz, sz);
    });
    ctx.fillStyle = '#00e5ff';
    const psz = Math.max(4, cell * 1.3);
    ctx.fillRect((half + 0.5) * cell - psz / 2, (half + 0.5) * cell - psz / 2, psz, psz);
    return;
  }
  const cell = canvas.width / OW_GRID_SIZE;
  const activeMap = getActiveZoneMap();
  const isDun = gameState.zone === 'dungeon';
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  for (let r = 0; r < OW_GRID_SIZE; r++) {
    for (let c = 0; c < OW_GRID_SIZE; c++) {
      const code = activeMap[r][c];
      if (isDun) {
        ctx.fillStyle =
          code === 1 ? '#121724' :
          code === 2 ? '#3d456b' :
          code === 4 ? '#455a64' :
          code === 6 ? '#7c4dff' :
          code === 7 ? '#ffca28' : '#242c3f';
      } else {
        ctx.fillStyle =
          code === 1 ? '#5c4128' :
          code === 2 ? '#8f7b5d' :
          code === 3 ? '#1e88e5' :
          code === 4 ? '#2e7d32' :
          code === 5 ? '#ff9800' :
          code === 6 ? '#7c4dff' : '#c49b57';
      }
      ctx.fillRect(c * cell, r * cell, Math.ceil(cell), Math.ceil(cell));
    }
  }

  // 若為地城，已開啟寶箱改繪暗灰色
  if (isDun) {
    rt.owChests.forEach(ch => {
      if (gameState.openedChests[ch.id]) {
        ctx.fillStyle = '#4e586e';
        ctx.fillRect(ch.col * cell, ch.row * cell, Math.ceil(cell), Math.ceil(cell));
      }
    });
  }

  // 繪製存活魔物點
  rt.owEnemies.forEach(en => {
    if (en.defeated) return;
    const g = worldToGrid(en.pos.x, en.pos.z);
    ctx.fillStyle = en.isBoss ? '#d500f9' : '#ff1744';
    const sz = en.isBoss ? cell * 1.15 : cell * 0.85;
    ctx.fillRect((g.col + 0.5) * cell - sz / 2, (g.row + 0.5) * cell - sz / 2, sz, sz);
  });

  // 繪製主角位置點
  const leader = rt.owPartyMembers[0];
  if (leader) {
    const pg = worldToGrid(leader.mesh.position.x, leader.mesh.position.z);
    ctx.fillStyle = '#00e5ff';
    ctx.fillRect(pg.col * cell + 1, pg.row * cell + 1, cell - 2, cell - 2);
  }
}

// Sprint 3: 營火營地 4 合 1 整補選單控制 (免費回 HP / $1 補魔 / 主角換水晶 / 商店 / 寵物整編)

export function returnToCampAndRest() {
  if (rt.isTransitioning || gameState.mode !== 'OVERWORLD') return;
  const desertSpawn = GAME_DATA.world.zones.desert.spawnGrid;
  const spawn = gridToWorld(desertSpawn[0], desertSpawn[1]);
  rt.owPartyMembers[0].mesh.position.set(spawn.x, 0, spawn.z);
  gameState.playerOverworldPos = { x: spawn.x, z: spawn.z };
  resetOverworldTrail(spawn.x, spawn.z);
  hooks.openCampfireModal('rest');
}

export function respawnOverworldEnemies() {
  if (rt.isTransitioning) return;
  soundFX.play('ui');
  rt.owEnemies.forEach(en => {
    en.defeated = false;
    en.pos.copy(en.waypoints[0]);
    en.mesh.position.copy(en.pos);
    en.mesh.visible = true;
  });
  hooks.showBanner(gameState.zone === 'dungeon'
    ? '🔄 地下遺跡的暗影幽靈、石魔像與暗黑法老 BOSS 已重新甦醒！'
    : '🔄 荒漠巡邏魔物與北方沙魔 BOSS 已重新現身！');
}

export function quickChallengeBoss() {
  if (rt.isTransitioning || gameState.mode !== 'OVERWORLD') return;
  const bossEn = rt.owEnemies.find(e => e.isBoss);
  if (!bossEn) return;
  bossEn.defeated = false;
  bossEn.mesh.visible = true;
  triggerEncounter(bossEn);
}

// 戰鬥打磨 6/6：碰怪黃金之太陽式漩渦過場 -> 黑屏 -> 三段鏡頭入場（減少動態則黑屏直入）
export async function triggerEncounter(owEnemy) {
  if (rt.isTransitioning) return;
  owKeys.up = owKeys.down = owKeys.left = owKeys.right = false;
  resetOverworldJoystick();
  hooks.closeFieldBagModal(true);
  hooks.closeVictoryModal(true);
  soundFX.play('encounter');
  hooks.showBanner(`⚔️ 遭遇【${owEnemy.name}】！正在切入 HD-2D 戰鬥舞台！`);

  const reducedMotion = Boolean(gameState.settings && gameState.settings.reducedMotion);
  if (!reducedMotion && owEnemy && owEnemy.pos) {
    rt.desiredCamPos.set(owEnemy.pos.x + 1.4, 3.6, owEnemy.pos.z + 5.2);
    rt.desiredCamLook.copy(owEnemy.pos).add(new THREE.Vector3(0, 0.9, 0));
    triggerCameraShake(0.22, 0.35);
  }

  const isBoss = Boolean(owEnemy && (owEnemy.isBoss || String(owEnemy.formationKey || '').includes('boss')));
  await runBattleEncounterTransition({
    isBoss,
    onSwitchToBattle: ({ skipped }) => {
      gameState.mode = 'BATTLE';
      gameState.activeOverworldEnemyId = owEnemy.id;
      let encounterInput = owEnemy.formationKey;
      if (owEnemy.isSpawned) {
        const payload = generateRandomEncounter({
          poolKey: owEnemy.poolKey || 'stress_300',
          isEliteEncounter: Boolean(owEnemy.isElite),
          leadSpriteId: owEnemy.spriteId
        });
        encounterInput = payload;
        gameState.activeFormationKey = payload.formationKey;
      } else {
        gameState.activeFormationKey = owEnemy.formationKey;
      }
      document.body.classList.remove('mode-overworld');
      document.body.classList.add('mode-battle');
      rt.overworldGroup.visible = false;
      rt.battleGroup.visible = true;

      rt.dirLight.position.set(-8.5, 12.5, 8.5);
      rt.dirLight.target.position.set(0, 0, 0);
      rt.camera.position.copy(getBattleBaseCamPos());
      rt.desiredCamPos.copy(getBattleBaseCamPos());
      rt.desiredCamLook.copy(TARGET_CAM_LOOK);
      applyZoneLighting();

      hooks.startBattleEncounter(encounterInput, true, { skipEntrance: Boolean(skipped) });
    }
  });
}

// Sprint 2: 戰勝或撤退無縫返回 15x15 地圖原座標 (完整保留血魔與已捕獲寵物)
export async function returnToOverworld(victory = false, defeatedParty = false, settlementSummary = null) {
  if (rt.isTransitioning) return;
  rt.isTransitioning = true;
  rt.isExecuting = false;
  owKeys.up = owKeys.down = owKeys.left = owKeys.right = false;
  resetOverworldJoystick();
  const useBlackout = Boolean(victory && settlementSummary);
  const flash = document.getElementById('encounter-flash');
  if (useBlackout) {
    rt.owInputLockUntil = performance.now() + 900;
    flash.classList.add('victory-blackout');
  }
  flash.classList.add('active');
  await new Promise(r => setTimeout(r, useBlackout ? 250 : 220));

  // 將玩家出戰寵物目前血魔、等級經驗與忠誠度統一同步回寵物背包
  syncActivePetToBag();
  // 清除全隊戰鬥異常狀態與殘留增幅
  rt.partyState.forEach(p => {
    clearUnitStatuses(p);
    p.boostLevel = 0;
    if (p.pet) clearUnitStatuses(p.pet);
    if (p.mesh) p.mesh.material.color.setHex(0xffffff);
    if (p.pet?.mesh) p.pet.mesh.material.color.setHex(0xffffff);
  });

  const onChunkMap = isChunkMapActive();
  const leaderPos = rt.owPartyMembers[0]?.mesh?.position || { x: 0, z: 0 };

  if (victory && gameState.activeOverworldEnemyId) {
    if (onChunkMap) {
      removeSpawnedEnemyById(gameState.activeOverworldEnemyId, leaderPos);
    } else {
      const en = rt.owEnemies.find(e => e.id === gameState.activeOverworldEnemyId);
      if (en) {
        en.defeated = true;
        en.mesh.visible = false;
      }
    }
    // 戰勝後若有隊員倒地，保留 1 HP 方便走回營火休整
    rt.partyState.forEach(p => { if (p.hp <= 0) p.hp = 1; });
  } else if (!victory && !defeatedParty && onChunkMap && gameState.activeOverworldEnemyId) {
    // 撤退返回大地圖：保留該隻怪並給予追擊冷卻（搭配 2.6 秒免撞保護防即刻重觸發）
    setSpawnedEnemyCooldown(gameState.activeOverworldEnemyId);
  }

  if (defeatedParty) {
    // 若於分塊大地圖全滅：先正確退出 chunk map 並清理 spawn manager 再送回營火
    if (onChunkMap) {
      disposeSpawnManager();
      disposeChunkMap();
      gameState.activeChunkMap = null;
      if (rt.chunkMapGroup) rt.chunkMapGroup.visible = false;
    }
    // 全滅送回荒漠營火：免費恢復全隊 HP，MP 維持現狀 (符合 $1/MP 經濟規則)
    const wasDungeon = gameState.zone === 'dungeon' || onChunkMap;
    gameState.zone = 'desert';
    if (wasDungeon || !rt.owZoneBuilt.desert) {
      qualityState.zoneSwitchCount += 1;
      rebuildZoneScene('desert');
    } else {
      rt.desertZoneGroup.visible = true;
      rt.dungeonZoneGroup.visible = false;
      rt.owEnemies = rt.owEnemiesByZone.desert;
    }
    updateOverworldZoneHUD();

    const desertSpawn = GAME_DATA.world.zones.desert.spawnGrid;
    const spawn = gridToWorld(desertSpawn[0], desertSpawn[1]);
    rt.owPartyMembers[0].mesh.position.set(spawn.x, 0, spawn.z);
    gameState.playerOverworldPos = { x: spawn.x, z: spawn.z };
    resetOverworldTrail(spawn.x, spawn.z);
    rt.partyState.forEach(p => {
      p.hp = p.maxHp;
      if (p.pet) p.pet.hp = p.pet.maxHp;
    });
  }

  gameState.mode = 'OVERWORLD';
  rt.selectableQueue = [];
  rt.currentSelectIdx = 0;
  document.body.classList.remove('mode-battle');
  document.body.classList.add('mode-overworld');
  rt.battleGroup.visible = false;
  rt.overworldGroup.visible = true;
  rt.owInvulnTimer = 2.6; // 返回原座標給予 2.6 秒免撞保護
  applyZoneLighting();
  hooks.renderPartyPanel();
  flushPendingQualityDowngrade();
  renderBossProgressHUD();
  // 返回大地圖時立即對齊主角探索鏡頭，避免淡入瞬間鏡頭殘留戰鬥視角
  if (useBlackout) {
    const lp = rt.owPartyMembers[0]?.mesh?.position;
    if (lp) {
      rt.desiredCamPos.set(lp.x, 8.8, lp.z + 12.6);
      rt.desiredCamLook.set(lp.x, 0.55, lp.z - 0.35);
      rt.camera.position.copy(rt.desiredCamPos);
      rt.camera.lookAt(rt.desiredCamLook);
    }
  }
  flash.classList.remove('active');
  await new Promise(r => setTimeout(r, useBlackout ? 250 : 120));
  if (useBlackout) flash.classList.remove('victory-blackout');
  owKeys.up = owKeys.down = owKeys.left = owKeys.right = false;
  resetOverworldJoystick();
  rt.isTransitioning = false;

  const activeChunkDef = isChunkMapActive() ? getActiveChunkMapDef() : null;
  if (activeChunkDef) updateOverworldZoneHUD();

  if (victory) {
    const zoneLabel = activeChunkDef ? activeChunkDef.name : (gameState.zone === 'dungeon' ? '幽暗地下遺跡' : '荒漠營地');
    hooks.showBanner(`🎉 戰勝返回【${zoneLabel}】！金幣 $${gameState.gold} · 寵物背包 ${gameState.capturedPets.length} 隻！`);
    if (settlementSummary && typeof hooks.showBattleSettlement === 'function') {
      const deferredCelebration = !activeChunkDef ? () => hooks.checkAndTriggerVictoryCelebration() : null;
      hooks.showBattleSettlement({ ...settlementSummary, onClosed: deferredCelebration });
    } else if (!activeChunkDef) {
      hooks.checkAndTriggerVictoryCelebration();
    }
  } else if (defeatedParty) {
    hooks.showBanner('🔥 小隊已由營火救回並免費恢復全部 HP（如需補魔請進營火營地）！');
  } else {
    const zoneLabel = activeChunkDef ? activeChunkDef.name : (gameState.zone === 'dungeon' ? '15×15 幽暗地下遺跡' : '15×15 荒漠探索地圖');
    hooks.showBanner(`🏃 成功撤退回到【${zoneLabel}】！`);
  }
}

export function escapeToOverworld() {
  if (rt.isExecuting || rt.isTransitioning || gameState.mode !== 'BATTLE') return;
  soundFX.play('ui');
  returnToOverworld(false, false);
}



// B.2.2a: 進入／離開 300×300 分塊壓力測試地圖（GM 專用，不影響正式流程）
export async function enterChunkMapZone(mapId = 'stress_300', spawnOverride = null) {
  if (rt.isTransitioning || gameState.mode !== 'OVERWORLD') return { ok: false };
  rt.isTransitioning = true;
  owKeys.up = owKeys.down = owKeys.left = owKeys.right = false;
  resetOverworldJoystick();
  hooks.closeCampfireModal();
  hooks.closeFieldBagModal(true);
  hooks.closeVictoryModal(true);
  if (typeof hooks.closeNpcDialog === 'function') hooks.closeNpcDialog(true);

  disposeInteriorEntities();
  disposeSpawnManager();
  disposeChunkMap();

  if (rt.desertZoneGroup) rt.desertZoneGroup.visible = false;
  if (rt.dungeonZoneGroup) rt.dungeonZoneGroup.visible = false;
  if (rt.owEnemies) rt.owEnemies.forEach(en => { if (en.mesh) en.mesh.visible = false; });
  if (rt.owChests) rt.owChests.forEach(ch => { if (ch.mesh) ch.mesh.visible = false; });

  if (rt.chunkMapGroup) rt.chunkMapGroup.visible = true;
  const initRes = initChunkMap(mapId, rt.chunkMapGroup);
  if (!initRes.ok) {
    rt.isTransitioning = false;
    return initRes;
  }
  gameState.activeChunkMap = mapId;
  qualityState.zoneSwitchCount += 1;

  const targetTile = (spawnOverride && spawnOverride.x && spawnOverride.y)
    ? { x: spawnOverride.x, y: spawnOverride.y }
    : (initRes.mapDef?.spawn || { x: 100, y: 100 });
  const spW = mapTileToWorld(initRes.mapDef, targetTile.x, targetTile.y);
  updateChunkMapAtTile(targetTile.x, targetTile.y, true);

  rt.owPartyMembers.forEach((m, idx) => {
    m.mesh.position.set(spW.x, 0, spW.z + idx * 0.35);
    m.mesh.visible = true;
  });
  gameState.playerOverworldPos = { x: spW.x, z: spW.z };
  resetOverworldTrail(spW.x, spW.z);

  if (rt.camera) {
    rt.camera.fov = 30;
    rt.camera.updateProjectionMatrix();
  }
  rt.desiredCamPos.set(spW.x, 9.6, spW.z + 13.8);
  rt.desiredCamLook.set(spW.x, 0.55, spW.z - 0.35);
  rt.camera.position.copy(rt.desiredCamPos);
  rt.camera.lookAt(rt.desiredCamLook);

  initSpawnManager(initRes.mapDef, rt.chunkMapGroup, spW);
  const entRes = initInteriorEntities(initRes.mapDef, rt.chunkMapGroup);
  applyZoneLighting();
  updateOverworldZoneHUD();
  updateDevFpsHud();
  const coordEl = document.getElementById('ow-coord-label');
  if (coordEl) {
    coordEl.innerText = `(${targetTile.x}, ${targetTile.y})`;
  }
  renderOverworldMinimap();

  rt.isTransitioning = false;
  const spStats = getSpawnManagerStats();
  const icon = initRes.mapDef.lighting === 'cave_dim' ? '🕳️' : (initRes.mapDef.safeZone ? '🏡' : '🧪');
  hooks.showBanner(`${icon} 已進入【${initRes.mapDef.name}】（座標 ${targetTile.x},${targetTile.y}・敵人 ${spStats.aliveCount} 隻）`);
  return { ...initRes, spawnTile: targetTile, spawnStats: spStats, interiorStats: entRes };
}

export async function exitChunkMapZone(returnOpts = null) {
  if (!gameState.activeChunkMap) return { ok: false };
  disposeInteriorEntities();
  disposeSpawnManager();
  disposeChunkMap();
  gameState.activeChunkMap = null;
  if (rt.chunkMapGroup) rt.chunkMapGroup.visible = false;
  const zone = returnOpts?.zone || 'desert';
  const sp = GAME_DATA.world.zones[zone]?.spawnGrid || [7, 12];
  const col = returnOpts?.gridCol ?? sp[0];
  const row = returnOpts?.gridRow ?? sp[1];
  await enterZone(zone, col, row);
  return { ok: true, zone, col, row };
}

// B.2.2b: GM／QA 直接觸發隨機編組（例如 1 隻精英場、6 隻伏擊場）
export async function triggerRandomEncounter(opts = {}) {
  if (rt.isTransitioning) return { ok: false, reason: 'transitioning' };
  const payload = generateRandomEncounter({
    poolKey: opts.poolKey || (isChunkMapActive() ? (getActiveChunkMapDef()?.encounterPool || 'stress_300') : 'stress_300'),
    count: opts.count ?? null,
    isEliteEncounter: Boolean(opts.isElite || opts.isEliteEncounter || opts.count === 1),
    isAmbush: Boolean(opts.isAmbush || opts.count === 6),
    leadSpriteId: opts.leadSpriteId || null
  });

  if (gameState.mode === 'BATTLE') {
    hooks.startBattleEncounter(payload, true);
    const bp = getBattleBaseCamPos();
    rt.desiredCamPos.copy(bp);
    rt.camera.position.copy(bp);
    rt.camera.lookAt(TARGET_CAM_LOOK);
    hooks.showBanner(payload.label);
    return { ok: true, payload };
  }

  owKeys.up = owKeys.down = owKeys.left = owKeys.right = false;
  resetOverworldJoystick();
  hooks.closeCampfireModal();
  hooks.closeFieldBagModal(true);
  hooks.closeVictoryModal(true);
  soundFX.play('encounter');
  hooks.showBanner(payload.label);

  const isBoss = Boolean(payload.enemies && payload.enemies.some(e => e && e.isBoss));
  await runBattleEncounterTransition({
    isBoss,
    onSwitchToBattle: ({ skipped }) => {
      gameState.mode = 'BATTLE';
      gameState.activeOverworldEnemyId = opts.overworldEnemyId || null;
      gameState.activeFormationKey = payload.formationKey;
      document.body.classList.remove('mode-overworld');
      document.body.classList.add('mode-battle');
      rt.overworldGroup.visible = false;
      rt.battleGroup.visible = true;

      rt.dirLight.position.set(-8.5, 12.5, 8.5);
      rt.dirLight.target.position.set(0, 0, 0);
      rt.camera.position.copy(getBattleBaseCamPos());
      rt.desiredCamPos.copy(getBattleBaseCamPos());
      rt.desiredCamLook.copy(TARGET_CAM_LOOK);
      applyZoneLighting();

      hooks.startBattleEncounter(payload, true, { skipEntrance: Boolean(skipped) });
    }
  });
  return { ok: true, payload };
}

export function ensureDebugEliteOnChunkMap() {
  if (!isChunkMapActive()) return null;
  const pPos = rt.owPartyMembers[0]?.mesh?.position;
  if (!pPos) return null;
  return spawnDebugEliteNearPlayer(pPos);
}

// B.2.2c1: 進入／離開 20×20 室內場景模板（安全區零敵人、完整 dispose、返回營地原座標）
export async function enterInteriorMap(mapId = 'item_shop_interior', returnInfo = null) {
  if (rt.isTransitioning || gameState.mode !== 'OVERWORLD') return { ok: false };
  const def = getMapDef(mapId);
  if (!def || def.mode !== 'interior') return { ok: false, reason: 'invalid_interior' };

  rt.isTransitioning = true;
  owKeys.up = owKeys.down = owKeys.left = owKeys.right = false;
  resetOverworldJoystick();
  hooks.closeCampfireModal();
  hooks.closeFieldBagModal(true);
  hooks.closeVictoryModal(true);
  if (typeof hooks.closeNpcDialog === 'function') hooks.closeNpcDialog(true);
  soundFX.play('ui');

  const flash = document.getElementById('encounter-flash');
  if (flash) flash.classList.add('active');
  await new Promise(r => setTimeout(r, 140));

  disposeInteriorEntities();
  disposeSpawnManager();
  disposeChunkMap();

  if (rt.desertZoneGroup) rt.desertZoneGroup.visible = false;
  if (rt.dungeonZoneGroup) rt.dungeonZoneGroup.visible = false;
  if (rt.owEnemies) rt.owEnemies.forEach(en => { if (en.mesh) en.mesh.visible = false; });
  if (rt.owChests) rt.owChests.forEach(ch => { if (ch.mesh) ch.mesh.visible = false; });

  if (rt.chunkMapGroup) rt.chunkMapGroup.visible = true;
  const initRes = initChunkMap(mapId, rt.chunkMapGroup);
  if (!initRes.ok) {
    if (flash) flash.classList.remove('active');
    rt.isTransitioning = false;
    return initRes;
  }

  gameState.activeChunkMap = mapId;
  rt.interiorReturnInfo = returnInfo || def.exitReturn || { zone: 'desert', gridCol: 10, gridRow: 11, facing: 1 };
  qualityState.zoneSwitchCount += 1;

  const spW = initRes.spawnWorld;
  rt.owPartyMembers.forEach((m, idx) => {
    m.mesh.position.set(spW.x, 0, spW.z + idx * 0.28);
    m.mesh.visible = (idx === 0); // 室內只顯示主控主角更整齊（同伴待在門口外）
  });
  gameState.playerOverworldPos = { x: spW.x, z: spW.z };
  resetOverworldTrail(spW.x, spW.z);

  // 室內為安全區（town profile）：確認零敵人生成
  const spRes = initSpawnManager(initRes.mapDef, rt.chunkMapGroup, spW);
  const entRes = initInteriorEntities(initRes.mapDef, rt.chunkMapGroup);

  applyZoneLighting();
  updateOverworldZoneHUD();
  updateDevFpsHud();
  renderOverworldMinimap();

  const aspect = window.innerWidth / Math.max(1, window.innerHeight);
  const isPortrait = aspect < 0.75;
  const ts = Number(def.tileSize || 1.1);
  const cx = ((def.width - 1) * ts) / 2;
  const cz = ((def.height - 1) * ts) / 2;
  if (rt.camera) {
    rt.camera.fov = isPortrait ? 54 : 36;
    rt.camera.updateProjectionMatrix();
  }
  rt.desiredCamPos.set(cx, isPortrait ? 38.0 : 24.5, cz + (isPortrait ? 35.0 : 21.5));
  rt.desiredCamLook.set(cx, 0.2, cz + (isPortrait ? 0.8 : 0.4));
  rt.dirLight.position.set(cx - 4.5, 16.5, cz + 7.5);
  rt.dirLight.target.position.set(cx, 0, cz);
  rt.camera.position.copy(rt.desiredCamPos);
  rt.camera.lookAt(rt.desiredCamLook);

  await new Promise(r => setTimeout(r, 90));
  if (flash) flash.classList.remove('active');
  rt.isTransitioning = false;
  const hasShopNpc = Array.isArray(def.npcs) && def.npcs.some(n => n.interactionType === 'shop');
  hooks.showBanner(hasShopNpc ? `🏠 已進入【${def.name}】！靠近櫃檯按 [E] 同店員交易` : `🏠 已進入【${def.name}】！靠近屋內人物按 [E] 對話`);
  return { ok: true, mapId, spawnStats: spRes, interiorStats: entRes };
}

export async function exitInteriorMap() {
  if (rt.isTransitioning || !gameState.activeChunkMap) return { ok: false };
  rt.isTransitioning = true;
  owKeys.up = owKeys.down = owKeys.left = owKeys.right = false;
  resetOverworldJoystick();
  if (typeof hooks.closeNpcDialog === 'function') hooks.closeNpcDialog(true);
  soundFX.play('ui');

  const flash = document.getElementById('encounter-flash');
  if (flash) flash.classList.add('active');
  await new Promise(r => setTimeout(r, 140));

  const ret = rt.interiorReturnInfo || { zone: 'desert', gridCol: 10, gridRow: 11, facing: 1 };
  disposeInteriorEntities();
  disposeSpawnManager();
  disposeChunkMap();
  gameState.activeChunkMap = null;
  if (rt.chunkMapGroup) rt.chunkMapGroup.visible = false;

  if (rt.camera) {
    rt.camera.fov = 30;
    rt.camera.updateProjectionMatrix();
  }

  if (ret.chunkMapId) {
    rt.isTransitioning = false;
    const backRes = await enterChunkMapZone(ret.chunkMapId, { x: ret.x, y: ret.y });
    await new Promise(r => setTimeout(r, 90));
    if (flash) flash.classList.remove('active');
    return { ok: Boolean(backRes.ok), chunkMapId: ret.chunkMapId, x: ret.x, y: ret.y };
  }

  // 恢復小隊全體可見並精準放回商店門口座標
  gameState.zone = ret.zone || 'desert';
  if (gameState.zone === 'desert') {
    if (!rt.owZoneBuilt.desert) rebuildZoneScene('desert');
    if (rt.desertZoneGroup) rt.desertZoneGroup.visible = true;
    if (rt.dungeonZoneGroup) rt.dungeonZoneGroup.visible = false;
    rt.owEnemies = rt.owEnemiesByZone.desert;
  } else {
    if (!rt.owZoneBuilt.dungeon) rebuildZoneScene('dungeon');
    if (rt.dungeonZoneGroup) rt.dungeonZoneGroup.visible = true;
    if (rt.desertZoneGroup) rt.desertZoneGroup.visible = false;
    rt.owEnemies = rt.owEnemiesByZone.dungeon;
  }

  const outPos = gridToWorld(ret.gridCol ?? 10, ret.gridRow ?? 11);
  rt.owPartyMembers.forEach((m, idx) => {
    m.mesh.position.set(outPos.x, 0, outPos.z + idx * 0.25);
    m.mesh.visible = true;
    m.facing = ret.facing ?? 1;
  });
  gameState.playerOverworldPos = { x: outPos.x, z: outPos.z };
  resetOverworldTrail(outPos.x, outPos.z);

  rt.desiredCamPos.set(outPos.x, 8.8, outPos.z + 12.6);
  rt.desiredCamLook.set(outPos.x, 0.55, outPos.z - 0.35);
  rt.camera.position.copy(rt.desiredCamPos);
  rt.camera.lookAt(rt.desiredCamLook);

  applyZoneLighting();
  updateOverworldZoneHUD();
  updateDevFpsHud();
  renderOverworldMinimap();

  await new Promise(r => setTimeout(r, 90));
  if (flash) flash.classList.remove('active');
  rt.isTransitioning = false;
  hooks.showBanner('☀️ 已離開店舖，返回【荒漠前哨營地】！');
  return { ok: true, zone: gameState.zone, col: ret.gridCol ?? 10, row: ret.gridRow ?? 11 };
}
