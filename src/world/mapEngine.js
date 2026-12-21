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
    } else if (kind === 'deco') {
      _sharedGeos[key] = new THREE.BoxGeometry(tileSize * 0.42, height, tileSize * 0.42);
    } else {
      _sharedGeos[key] = new THREE.BoxGeometry(tileSize, height, tileSize);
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

export function getMapDef(mapId) {
  return GAME_DATA.maps?.definitions?.[mapId] || null;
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
export function getMapTileType(mapDef, x, y) {
  if (!mapDef) return 'wall';
  const w = Number(mapDef.width || 15);
  const h = Number(mapDef.height || 15);
  if (x < 1 || y < 1 || x > w || y > h) return 'wall';

  // 若為靜態資料表定義的顯式邊界／碰撞
  if (mapDef.mode === 'static_compat') {
    const colKey = `${x},${y}`;
    if (mapDef.blockedSet && mapDef.blockedSet[colKey]) return 'obstacle';
    if (x === 1 || y === 1 || x === w || y === h) return 'wall';
    return 'ground';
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

  for (let y = startY; y <= endY; y++) {
    for (let x = startX; x <= endX; x++) {
      const tKey = getMapTileType(mapDef, x, y);
      if (tKey === 'deco') {
        buckets.ground.push([x, y]);
        buckets.deco.push([x, y]);
      } else if (tKey === 'obstacle') {
        buckets.ground.push([x, y]);
        buckets.obstacle.push([x, y]);
      } else if (buckets[tKey]) {
        buckets[tKey].push([x, y]);
      } else {
        buckets.ground.push([x, y]);
      }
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
    mesh.castShadow = (kind === 'wall' || kind === 'obstacle');
    mesh.receiveShadow = true;

    const baseY = (kind === 'wall' || kind === 'obstacle' || kind === 'deco') ? (h * 0.5) : (-h * 0.5);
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
