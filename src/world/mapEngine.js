import * as THREE from 'three';
import { GAME_DATA } from '../data/gameData.js';
import { gameState, rt } from '../core/state.js';
import { disposeObject3D } from '../scene/threeScene.js';

// B.2.2a: 資料驅動分塊地圖引擎（InstancedMesh 渲染 + O(1) 碰撞查詢 + 1-based 座標）
// 紅線：嚴禁每格一 mesh；每個 chunk 內所有同類磚格／障礙／裝飾皆以單一 InstancedMesh 繪製。

const _sharedGeos = {};
const _sharedMats = {};

function _getTileTypeDef(typeKey) {
  const table = GAME_DATA.maps?.tileTypes || {};
  return table[typeKey] || table.ground || { id: 'ground', walkable: true, height: 0.2, color: '#8f754f', kind: 'ground' };
}

function _getSharedGeo(kind, tileSize, height = 0.2) {
  const key = `${kind}_${tileSize}_${height}`;
  if (!_sharedGeos[key]) {
    if (kind === 'wall' || kind === 'obstacle') {
      _sharedGeos[key] = new THREE.BoxGeometry(tileSize, height, tileSize);
    } else if (kind === 'counter') {
      _sharedGeos[key] = new THREE.BoxGeometry(tileSize * 0.96, height, tileSize * 0.86);
    } else if (kind === 'shelf') {
      _sharedGeos[key] = new THREE.BoxGeometry(tileSize * 0.88, height, tileSize * 0.84);
    } else if (kind === 'deco') {
      _sharedGeos[key] = new THREE.BoxGeometry(tileSize * 0.42, height, tileSize * 0.42);
    } else {
      const plane = new THREE.PlaneGeometry(tileSize, tileSize);
      plane.rotateX(-Math.PI / 2);
      _sharedGeos[key] = plane;
    }
  }
  return _sharedGeos[key];
}

function _getSharedMat(colorHex, roughness = 0.88) {
  const key = `${colorHex}_${roughness}`;
  if (!_sharedMats[key]) {
    _sharedMats[key] = new THREE.MeshStandardMaterial({
      color: colorHex,
      roughness,
      metalness: 0.0
    });
  }
  return _sharedMats[key];
}

function _hash2D(x, y, seed = 20261221) {
  let h = (x * 374761393 + y * 668265263 + seed * 1442695041) | 0;
  h = ((h ^ (h >>> 13)) * 1274126177) | 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

const _resolvedMapDefCache = {};
export function getMapDef(mapId) {
  const raw = GAME_DATA.maps?.definitions?.[mapId];
  if (!raw) return null;
  if (!raw.templateId) return raw;
  if (_resolvedMapDefCache[mapId]) return _resolvedMapDefCache[mapId];
  const base = GAME_DATA.maps?.definitions?.[raw.templateId];
  if (!base) return raw;
  const merged = {
    ...base,
    ...raw,
    layout: raw.layout ? { ...base.layout, ...raw.layout } : base.layout
  };
  _resolvedMapDefCache[mapId] = merged;
  return merged;
}

// 1-based 座標 (x, y) 轉 3D 世界座標 (以地圖中心或原點為基準)
export function mapTileToWorld(mapDef, x, y) {
  const tileSize = Number(mapDef?.tileSize || 1.3);
  const wx = (x - 1) * tileSize;
  const wz = (y - 1) * tileSize;
  return { x: wx, z: wz };
}

export function worldToMapTile(mapDef, wx, wz) {
  const tileSize = Number(mapDef?.tileSize || 1.3);
  return {
    x: Math.floor(wx / tileSize + 0.5) + 1,
    y: Math.floor(wz / tileSize + 0.5) + 1
  };
}

// O(1) 地圖磚格類型查詢（支援顯式 tiles 陣列與決定性程序生成規則）
function _inRects(rects, x, y) {
  if (!Array.isArray(rects)) return false;
  for (let i = 0; i < rects.length; i++) {
    const r = rects[i];
    if (x >= r.x1 && x <= r.x2 && y >= r.y1 && y <= r.y2) return true;
  }
  return false;
}

export function getMapTileType(mapDef, x, y) {
  if (!mapDef) return 'wall';
  const w = Number(mapDef.width || 15);
  const h = Number(mapDef.height || 15);
  if (x < 1 || y < 1 || x > w || y > h) return 'wall';

  // B.2.2c1: 室內 20×20 數據化模板（共用 O(1) 碰撞與 InstancedMesh 渲染）
  if (mapDef.mode === 'interior' && mapDef.layout) {
    const lay = mapDef.layout;
    if (Array.isArray(lay.doorTiles) && lay.doorTiles.some(([dx, dy]) => dx === x && dy === y)) {
      return 'door_mat';
    }
    if (x === 1 || y === 1 || x === w || y === h) {
      return lay.wallTile || 'interior_wall';
    }
    if (_inRects(lay.counterRects, x, y)) return 'counter';
    if (_inRects(lay.shelfRects, x, y)) return 'shelf';
    if (Array.isArray(lay.decoTiles) && lay.decoTiles.some(([dx, dy]) => dx === x && dy === y)) {
      return 'deco';
    }
    if (_inRects(lay.carpetRects, x, y)) return 'carpet';
    return ((x + y) % 2 === 0) ? (lay.floorTile || 'wood_floor') : (lay.floorAltTile || 'wood_floor_alt');
  }

  // 若為靜態資料表定義的顯式邊界／碰撞
  if (mapDef.mode === 'static_compat') {
    const colKey = `${x},${y}`;
    if (mapDef.blockedSet && mapDef.blockedSet[colKey]) return 'obstacle';
    if (x === 1 || y === 1 || x === w || y === h) return 'wall';
    return 'ground';
  }

  // B.2.2c2: 200×200 村莊確定性佈局（中央廣場＋十字主街＋可入建築＋周邊民居群＋農田／水井／圍欄）
  if (mapDef.layoutType === 'village' && mapDef.layout) {
    const lay = mapDef.layout;
    const border = Number(lay.borderWidth || 2);
    if (x <= border || y <= border || x > w - border || y > h - border) return 'wall';

    if (Array.isArray(lay.buildings)) {
      for (let i = 0; i < lay.buildings.length; i++) {
        const b = lay.buildings[i];
        if (x === b.doorX && y === b.doorY) return 'door_mat';
        if (x >= b.x1 && x <= b.x2 && y >= b.y1 && y <= b.y2) return b.tile || 'house_wall';
      }
    }

    if (Array.isArray(mapDef.portals)) {
      for (let i = 0; i < mapDef.portals.length; i++) {
        const p = mapDef.portals[i];
        if (p.x === x && p.y === y) return 'door_mat';
      }
    }

    if (Array.isArray(lay.wells) && lay.wells.some(([wx, wy]) => wx === x && wy === y)) {
      return 'well';
    }

    const pl = lay.plazaRect;
    if (pl && x >= pl.x1 && x <= pl.x2 && y >= pl.y1 && y <= pl.y2) {
      return 'plaza_stone';
    }
    if (_inRects(lay.mainRoads, x, y)) return 'road';

    if (_inRects(lay.residentialZones, x, y)) {
      const bx = ((x - 44) % 12 + 12) % 12;
      const by = ((y - 44) % 12 + 12) % 12;
      if (bx === 0 || by === 0) return 'road';
      if (bx >= 3 && bx <= 7 && by >= 3 && by <= 6) return 'house_wall';
      if (bx === 5 && by === 7) return 'door_mat';
      if ((bx === 2 || bx === 8) && by >= 2 && by <= 9) return 'fence';
      if (by === 2 && bx >= 2 && bx <= 8) return 'fence';
      if (by === 9 && bx >= 2 && bx <= 8 && bx !== 5) return 'fence';
      if ((bx === 9 || bx === 10) && (by === 4 || by === 7)) return 'deco';
      return 'ground';
    }

    if (_inRects(lay.farmZones, x, y)) {
      const fx = ((x - 14) % 10 + 10) % 10;
      const fy = ((y - 24) % 10 + 10) % 10;
      if (fx === 0 || fy === 0) return 'fence';
      if (fx >= 2 && fx <= 8 && fy >= 2 && fy <= 8) {
        return (fy % 2 === 0) ? 'crop' : 'farmland';
      }
      return 'ground_alt';
    }

    const r = _hash2D(x, y, 20261222);
    if (r < 0.035) return 'deco';
    if (r < 0.28) return 'ground_alt';
    return 'ground';
  }

  // B.2.2c3: 100×100 洞窟確定性佈局（入口區、主通道＋支路、岩壁、地下水池、發光晶簇、最深處空地）
  if (mapDef.layoutType === 'cave' && mapDef.layout) {
    const lay = mapDef.layout;
    const border = Number(lay.borderWidth || 3);
    if (x <= border || y <= border || x > w - border || y > h - border) return 'cave_wall';

    if (!_inRects(lay.chambers, x, y)) {
      return 'cave_wall';
    }

    if (Array.isArray(mapDef.portals)) {
      for (let i = 0; i < mapDef.portals.length; i++) {
        if (mapDef.portals[i].x === x && mapDef.portals[i].y === y) return 'door_mat';
      }
    }

    if (_inRects(lay.waterPools, x, y)) return 'cave_water';
    if (Array.isArray(lay.crystals) && lay.crystals.some(([cx, cy]) => cx === x && cy === y)) return 'cave_crystal';
    if (Array.isArray(lay.pillars) && lay.pillars.some(([px, py]) => px === x && py === y)) return 'obstacle';

    const r = _hash2D(x, y, 20261223);
    return r < 0.35 ? 'cave_floor_alt' : 'cave_floor';
  }

  // B.2.2c4: 300×300 廣闊野外確定性佈局（草原/沙地過渡、主路連村—大城—洞窟、湖泊、樹林、岩石）
  if (mapDef.layoutType === 'overworld' && mapDef.layout) {
    const lay = mapDef.layout;
    const border = Number(lay.borderWidth || 3);
    if (x <= border || y <= border || x > w - border || y > h - border) return 'wall';

    if (Array.isArray(mapDef.portals)) {
      for (let i = 0; i < mapDef.portals.length; i++) {
        if (mapDef.portals[i].x === x && mapDef.portals[i].y === y) return 'door_mat';
      }
    }

    const ry = Number(lay.roadY || 150);
    const rw = Number(lay.roadHalfWidth || 2);
    if (Math.abs(y - ry) <= rw && x >= Number(lay.roadXStart || 38) && x <= Number(lay.roadXEnd || 262)) {
      return 'road';
    }
    const nbx = Number(lay.northBranchX || 150);
    if (Math.abs(x - nbx) <= rw && y >= Number(lay.northBranchYStart || 40) && y <= ry) {
      return 'road';
    }

    if (_inRects(lay.lakes, x, y)) return 'water';

    const r = _hash2D(x, y, 20261224);
    const isDesertSide = x < Number(lay.desertEdgeX || 108) - Math.floor(r * 14);
    if (_inRects(lay.forestZones, x, y)) {
      if (r < 0.16) return 'tree';
      if (r < 0.24) return 'deco';
      return r < 0.55 ? 'grass' : 'grass_alt';
    }

    if (r < 0.025) return 'obstacle';
    if (r < 0.055 && !isDesertSide) return 'tree';
    if (r < 0.095) return 'deco';
    if (isDesertSide) return r < 0.42 ? 'ground_alt' : 'ground';
    return r < 0.36 ? 'grass_alt' : 'grass';
  }

  // B.2.2c4: 300×300 王都大城確定性佈局（城牆＋南城門、十字主街、中央噴泉廣場、四區與預留地標）
  if (mapDef.layoutType === 'city' && mapDef.layout) {
    const lay = mapDef.layout;
    const border = Number(lay.borderWidth || 3);
    if (x <= border || y <= border || x > w - border || y > h - border) return 'wall';

    if (Array.isArray(mapDef.portals)) {
      for (let i = 0; i < mapDef.portals.length; i++) {
        if (mapDef.portals[i].x === x && mapDef.portals[i].y === y) return 'door_mat';
      }
    }

    if (Array.isArray(lay.buildings)) {
      for (let i = 0; i < lay.buildings.length; i++) {
        const b = lay.buildings[i];
        if (x === b.doorX && y === b.doorY) return 'door_mat';
        if (x >= b.x1 && x <= b.x2 && y >= b.y1 && y <= b.y2) return b.tile || 'house_wall';
      }
    }

    if (lay.fountainRect && x >= lay.fountainRect.x1 && x <= lay.fountainRect.x2 && y >= lay.fountainRect.y1 && y <= lay.fountainRect.y2) {
      return 'fountain';
    }

    const wr = lay.wallRect;
    const wt = Number(lay.wallThickness || 3);
    if (wr && x >= wr.x1 && x <= wr.x2 && y >= wr.y1 && y <= wr.y2) {
      const onWall = x < wr.x1 + wt || x > wr.x2 - wt || y < wr.y1 + wt || y > wr.y2 - wt;
      const inSouthGate = lay.gateSouth && y > wr.y2 - wt && x >= lay.gateSouth.x1 && x <= lay.gateSouth.x2;
      if (onWall && !inSouthGate) return 'city_wall';
    }

    if (lay.plazaRect && x >= lay.plazaRect.x1 && x <= lay.plazaRect.x2 && y >= lay.plazaRect.y1 && y <= lay.plazaRect.y2) {
      return 'city_stone';
    }
    if (_inRects(lay.mainRoads, x, y)) return 'city_stone';

    if (_inRects(lay.gardenZones, x, y)) {
      const gr = _hash2D(x, y, 20261225);
      if (gr < 0.14) return 'garden_flower';
      if (gr < 0.22) return 'tree';
      return gr < 0.55 ? 'grass' : 'grass_alt';
    }

    const r = _hash2D(x, y, 20261226);
    if (wr && x >= wr.x1 && x <= wr.x2 && y >= wr.y1 && y <= wr.y2) {
      return r < 0.25 ? 'ground_alt' : 'ground';
    }
    if (r < 0.04) return 'tree';
    if (r < 0.08) return 'garden_flower';
    return r < 0.4 ? 'grass_alt' : 'grass';
  }

  // 程序化分區規則（300x300 壓力圖等大型地圖）
  const gen = mapDef.procedural || {};
  const border = Number(gen.borderWidth || 1);
  if (x <= border || y <= border || x > w - border || y > h - border) return 'wall';

  // 出生點周邊安全淨空區
  const sp = mapDef.spawn || { x: Math.floor(w / 2), y: Math.floor(h / 2) };
  if (Math.abs(x - sp.x) <= 3 && Math.abs(y - sp.y) <= 3) return 'road';

  // 十字主道路（方便視覺定位與跨 chunk 測試）
  if (Math.abs(x - sp.x) <= 1 || Math.abs(y - sp.y) <= 1) return 'road';

  const r = _hash2D(x, y, Number(gen.seed || 20261221));
  const obsChance = Number(gen.obstacleChance ?? 0.025);
  const decoChance = Number(gen.decoChance ?? 0.055);
  const altChance = Number(gen.altGroundChance ?? 0.28);

  if (r < obsChance) return 'obstacle';
  if (r < obsChance + decoChance) return 'deco';
  if (r < obsChance + decoChance + altChance) return 'ground_alt';
  return 'ground';
}

// O(1) 碰撞查詢（角色移動、跟隨、巡邏共用同一接口）
export function isTileWalkable(mapIdOrDef, x, y) {
  const def = typeof mapIdOrDef === 'string' ? getMapDef(mapIdOrDef) : mapIdOrDef;
  if (!def) return false;
  const tileKey = getMapTileType(def, x, y);
  const typeDef = _getTileTypeDef(tileKey);
  return typeDef.walkable !== false;
}

export function isWorldPosWalkable(mapIdOrDef, wx, wz, radius = 0.25) {
  const def = typeof mapIdOrDef === 'string' ? getMapDef(mapIdOrDef) : mapIdOrDef;
  if (!def) return false;
  const samples = [
    [wx, wz],
    [wx + radius, wz],
    [wx - radius, wz],
    [wx, wz + radius],
    [wx, wz - radius]
  ];
  for (let i = 0; i < samples.length; i++) {
    const t = worldToMapTile(def, samples[i][0], samples[i][1]);
    if (!isTileWalkable(def, t.x, t.y)) return false;
  }
  return true;
}

// 執行期 Chunk 管理器狀態
const _chunkState = {
  activeMapId: null,
  activeMapDef: null,
  group: null,
  loadedChunks: new Map(), // key: "cx,cy" -> { cx, cy, group, geos: [], mats: [] }
  lastPlayerChunkKey: null,
  totalLoads: 0,
  totalDisposes: 0
};

function _buildChunk(mapDef, cx, cy) {
  const chunkSize = Number(mapDef.chunkSize || 32);
  const tileSize = Number(mapDef.tileSize || 1.3);
  const startX = cx * chunkSize + 1;
  const startY = cy * chunkSize + 1;
  const endX = Math.min(mapDef.width, startX + chunkSize - 1);
  const endY = Math.min(mapDef.height, startY + chunkSize - 1);

  const buckets = {
    ground: [],
    ground_alt: [],
    road: [],
    wall: [],
    obstacle: [],
    deco: []
  };

  const floorBase = mapDef.mode === 'interior' ? (mapDef.layout?.floorTile || 'wood_floor') : 'ground';
  for (let y = startY; y <= endY; y++) {
    for (let x = startX; x <= endX; x++) {
      const tKey = getMapTileType(mapDef, x, y);
      if (tKey === 'deco' || tKey === 'obstacle' || tKey === 'counter' || tKey === 'shelf') {
        if (!buckets[floorBase]) buckets[floorBase] = [];
        buckets[floorBase].push([x, y]);
      }
      if (!buckets[tKey]) buckets[tKey] = [];
      buckets[tKey].push([x, y]);
    }
  }

  const chunkGroup = new THREE.Group();
  chunkGroup.name = `chunk_${cx}_${cy}`;
  const dummy = new THREE.Object3D();
  const ownedGeos = [];
  const ownedMats = [];

  Object.entries(buckets).forEach(([tKey, coords]) => {
    if (coords.length === 0) return;
    const tDef = _getTileTypeDef(tKey);
    const kind = tDef.kind || 'ground';
    const h = Number(tDef.height || 0.2);

    // 每個 chunk 的 InstancedMesh 擁有獨立淺複製 geometry 以便 unload 時明確 dispose()
    const baseGeo = _getSharedGeo(kind, tileSize, h);
    const geo = baseGeo.clone();
    const mat = new THREE.MeshStandardMaterial({
      color: tDef.color || '#8f754f',
      roughness: kind === 'road' ? 0.94 : 0.86,
      metalness: 0.0
    });
    ownedGeos.push(geo);
    ownedMats.push(mat);

    const mesh = new THREE.InstancedMesh(geo, mat, coords.length);
    mesh.castShadow = (kind === 'wall' || kind === 'obstacle' || kind === 'counter' || kind === 'shelf');
    mesh.receiveShadow = true;

    const baseY = (kind === 'wall' || kind === 'obstacle' || kind === 'deco' || kind === 'counter' || kind === 'shelf') ? (h * 0.5) : (kind === 'road' ? 0.004 : 0.0);
    for (let i = 0; i < coords.length; i++) {
      const wp = mapTileToWorld(mapDef, coords[i][0], coords[i][1]);
      dummy.position.set(wp.x, baseY, wp.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
    chunkGroup.add(mesh);
  });

  _chunkState.totalLoads += 1;
  return { cx, cy, group: chunkGroup, geos: ownedGeos, mats: ownedMats };
}

function _disposeChunk(rec) {
  if (!rec) return;
  if (rec.group && rec.group.parent) {
    rec.group.parent.remove(rec.group);
  }
  rec.geos.forEach(g => { if (g && typeof g.dispose === 'function') g.dispose(); });
  rec.mats.forEach(m => { if (m && typeof m.dispose === 'function') m.dispose(); });
  _chunkState.totalDisposes += 1;
}

export function initChunkMap(mapId, parentGroup = rt.chunkMapGroup) {
  disposeChunkMap();
  const def = getMapDef(mapId);
  if (!def) return { ok: false, reason: `找不到地圖定義: ${mapId}` };

  _chunkState.activeMapId = mapId;
  _chunkState.activeMapDef = def;
  _chunkState.group = parentGroup || rt.chunkMapGroup || new THREE.Group();
  _chunkState.lastPlayerChunkKey = null;

  const sp = def.spawn || { x: Math.floor(def.width / 2), y: Math.floor(def.height / 2) };
  updateChunkMapAtTile(sp.x, sp.y, true);
  return { ok: true, mapDef: def, spawnWorld: mapTileToWorld(def, sp.x, sp.y) };
}

export function updateChunkMapAtTile(tileX, tileY, force = false) {
  const def = _chunkState.activeMapDef;
  if (!def || !_chunkState.group) return { loaded: 0, unloaded: 0 };

  const chunkSize = Number(def.chunkSize || 32);
  const radius = Number(def.loadRadiusChunks ?? 1);
  const maxCx = Math.ceil(def.width / chunkSize) - 1;
  const maxCy = Math.ceil(def.height / chunkSize) - 1;

  const pcx = Math.max(0, Math.min(maxCx, Math.floor((tileX - 1) / chunkSize)));
  const pcy = Math.max(0, Math.min(maxCy, Math.floor((tileY - 1) / chunkSize)));
  const key = `${pcx},${pcy}`;
  if (!force && _chunkState.lastPlayerChunkKey === key) {
    return { loaded: 0, unloaded: 0, activeChunks: _chunkState.loadedChunks.size };
  }
  _chunkState.lastPlayerChunkKey = key;

  const desired = new Set();
  for (let dy = -radius; dy <= radius; dy++) {
    for (let dx = -radius; dx <= radius; dx++) {
      const cx = pcx + dx;
      const cy = pcy + dy;
      if (cx >= 0 && cy >= 0 && cx <= maxCx && cy <= maxCy) {
        desired.add(`${cx},${cy}`);
      }
    }
  }

  let unloaded = 0;
  for (const [ck, rec] of Array.from(_chunkState.loadedChunks.entries())) {
    if (!desired.has(ck)) {
      _disposeChunk(rec);
      _chunkState.loadedChunks.delete(ck);
      unloaded++;
    }
  }

  let loaded = 0;
  for (const ck of desired) {
    if (!_chunkState.loadedChunks.has(ck)) {
      const [cx, cy] = ck.split(',').map(Number);
      const rec = _buildChunk(def, cx, cy);
      _chunkState.group.add(rec.group);
      _chunkState.loadedChunks.set(ck, rec);
      loaded++;
    }
  }

  return { loaded, unloaded, activeChunks: _chunkState.loadedChunks.size, centerChunk: key };
}

export function disposeChunkMap() {
  for (const [, rec] of _chunkState.loadedChunks.entries()) {
    _disposeChunk(rec);
  }
  _chunkState.loadedChunks.clear();
  if (_chunkState.group) {
    while (_chunkState.group.children.length > 0) {
      const ch = _chunkState.group.children[0];
      _chunkState.group.remove(ch);
      if (typeof disposeObject3D === 'function') disposeObject3D(ch);
    }
  }
  _chunkState.activeMapId = null;
  _chunkState.activeMapDef = null;
  _chunkState.lastPlayerChunkKey = null;
}

export function getMapEngineStats() {
  return {
    activeMapId: _chunkState.activeMapId,
    loadedChunks: _chunkState.loadedChunks.size,
    centerChunk: _chunkState.lastPlayerChunkKey,
    totalLoads: _chunkState.totalLoads,
    totalDisposes: _chunkState.totalDisposes,
    drawCalls: rt.renderer?.info?.render?.calls ?? 0,
    triangles: rt.renderer?.info?.render?.triangles ?? 0,
    geometries: rt.renderer?.info?.memory?.geometries ?? 0,
    textures: rt.renderer?.info?.memory?.textures ?? 0
  };
}

export function isChunkMapActive() {
  return Boolean(_chunkState.activeMapId && gameState.activeChunkMap === _chunkState.activeMapId);
}

export function getActiveChunkMapDef() {
  return _chunkState.activeMapDef || null;
}
