import * as THREE from 'three';
import { GAME_DATA } from '../data/gameData.js';
import { rt } from '../core/state.js';
import { createAnimatedBillboardUnit } from '../scene/sprites.js';
import { disposeObject3D } from '../scene/threeScene.js';
import {
  isTileWalkable,
  isWorldPosWalkable,
  mapTileToWorld,
  worldToMapTile
} from './mapEngine.js';

// B.2.2b: 大地圖敵人周邊動態生成／回收管理器（僅供 chunked 大地圖使用；舊 15×15 兩區零改動）

const _spawnState = {
  active: false,
  mapDef: null,
  profile: null,
  poolKey: 'stress_300',
  parentGroup: null,
  enemies: [],
  uidCounter: 0,
  targetCount: 0,
  totalSpawned: 0,
  totalDespawned: 0
};

function _getSpawnProfile(mapDef) {
  const profiles = GAME_DATA.encounters?.spawnProfiles || {};
  if (!mapDef || mapDef.safeZone) {
    return profiles.town || { minCount: 0, maxCount: 0, spawnRadius: 40, minSpawnDist: 12, despawnRadius: 55, safeZone: true };
  }
  return profiles[mapDef.spawnProfile] || profiles.field || {
    minCount: 6, maxCount: 10, spawnRadius: 40, minSpawnDist: 12, despawnRadius: 55,
    safeZone: false, speed: 2.05, chaseRadius: 4.5, retreatChaseCooldown: 3.5
  };
}

function _pickWalkableTileInRing(mapDef, centerTile, minDist, maxDist, maxAttempts = 120) {
  for (let i = 0; i < maxAttempts; i++) {
    const angle = Math.random() * Math.PI * 2;
    const dist = minDist + Math.random() * Math.max(1, maxDist - minDist);
    const tx = Math.round(centerTile.x + Math.cos(angle) * dist);
    const ty = Math.round(centerTile.y + Math.sin(angle) * dist);
    if (tx <= 1 || ty <= 1 || tx >= mapDef.width || ty >= mapDef.height) continue;
    if (isTileWalkable(mapDef, tx, ty)) {
      return { x: tx, y: ty };
    }
  }
  // 窄通道洞窟容錯：若圓環內可走格較稀疏，擴大至全圖可走通道取樣
  const fallbackMin = Math.max(6, Math.floor(minDist * 0.65));
  const fallbackMax = Math.max(maxDist, Math.max(mapDef.width, mapDef.height) * 0.85);
  for (let i = 0; i < maxAttempts; i++) {
    const angle = Math.random() * Math.PI * 2;
    const dist = fallbackMin + Math.random() * Math.max(1, fallbackMax - fallbackMin);
    const tx = Math.round(centerTile.x + Math.cos(angle) * dist);
    const ty = Math.round(centerTile.y + Math.sin(angle) * dist);
    if (tx <= 1 || ty <= 1 || tx >= mapDef.width || ty >= mapDef.height) continue;
    if (isTileWalkable(mapDef, tx, ty)) {
      return { x: tx, y: ty };
    }
  }
  return null;
}

function _buildPatrolWaypoints(mapDef, originTile, count = 3) {
  const pts = [mapTileToWorld(mapDef, originTile.x, originTile.y)];
  for (let i = 0; i < count - 1; i++) {
    const nextTile = _pickWalkableTileInRing(mapDef, originTile, 3, 9, 20);
    if (nextTile) {
      pts.push(mapTileToWorld(mapDef, nextTile.x, nextTile.y));
    }
  }
  return pts;
}

function _createEliteGroundRing() {
  const ringGeo = new THREE.RingGeometry(0.46, 0.68, 24);
  const ringMat = new THREE.MeshBasicMaterial({
    color: 0xffd54f,
    transparent: true,
    opacity: 0.78,
    side: THREE.DoubleSide
  });
  const ring = new THREE.Mesh(ringGeo, ringMat);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.04;
  return ring;
}

function _spawnOneEnemy(playerWorldPos, forceElite = null) {
  const mapDef = _spawnState.mapDef;
  const profile = _spawnState.profile;
  if (!mapDef || !profile || profile.safeZone || !_spawnState.parentGroup) return null;

  const pTile = worldToMapTile(mapDef, playerWorldPos.x, playerWorldPos.z);
  const spawnTile = _pickWalkableTileInRing(
    mapDef,
    pTile,
    Math.max(12, Number(profile.minSpawnDist) || 12),
    Math.max(20, Number(profile.spawnRadius) || 40)
  );
  if (!spawnTile) return null;

  const pools = GAME_DATA.encounters?.pools || {};
  const pool = pools[_spawnState.poolKey] || ['e2', 'e3'];
  const spriteId = pool[Math.floor(Math.random() * pool.length)] || 'e2';
  const tpl = GAME_DATA.encounters?.enemyTemplates?.[spriteId] || { name: '野生魔物' };

  // Muse 補充規範：spawn 時即決定是否為 10% 精英單隻（地圖變色與戰鬥完全一致）
  const eliteChance = Number(GAME_DATA.encounters?.eliteSpawnChance ?? 0.10);
  const isElite = forceElite !== null ? Boolean(forceElite) : (Math.random() < eliteChance);
  const prefix = GAME_DATA.encounters?.elite?.prefix || '精英・';
  const displayName = isElite ? `${prefix}${tpl.name}` : tpl.name;

  const wp = mapTileToWorld(mapDef, spawnTile.x, spawnTile.y);
  const size = isElite ? 1.48 : 1.25;
  const obj = createAnimatedBillboardUnit(spriteId, size, { isElite });
  obj.mesh.position.set(wp.x, 0, wp.z);
  obj.mesh.visible = true;

  let eliteRing = null;
  if (isElite) {
    eliteRing = _createEliteGroundRing();
    eliteRing.position.set(wp.x, 0.04, wp.z);
    _spawnState.parentGroup.add(eliteRing);
  }
  _spawnState.parentGroup.add(obj.mesh);

  const waypoints = _buildPatrolWaypoints(mapDef, spawnTile, 3);
  const id = `spawn_${mapDef.id}_${++_spawnState.uidCounter}`;

  const rec = {
    id,
    isSpawned: true,
    isBoss: false,
    isElite,
    fixedCount: isElite ? 1 : null,
    poolKey: _spawnState.poolKey,
    spriteId,
    name: displayName,
    pos: new THREE.Vector3(wp.x, 0, wp.z),
    waypoints,
    wpIdx: waypoints.length > 1 ? 1 : 0,
    speed: Number(profile.speed || 2.05) * (isElite ? 1.08 : 1.0),
    chaseCooldown: 0,
    mesh: obj.mesh,
    animator: obj.animator,
    eliteRing
  };

  _spawnState.enemies.push(rec);
  _spawnState.totalSpawned += 1;
  return rec;
}

function _disposeEnemyRecord(rec) {
  if (!rec) return;
  if (rec.mesh) {
    if (rec.mesh.parent) rec.mesh.parent.remove(rec.mesh);
    disposeObject3D(rec.mesh);
    rec.mesh = null;
  }
  if (rec.eliteRing) {
    if (rec.eliteRing.parent) rec.eliteRing.parent.remove(rec.eliteRing);
    disposeObject3D(rec.eliteRing);
    rec.eliteRing = null;
  }
}

export function initSpawnManager(mapDef, parentGroup, playerWorldPos) {
  disposeSpawnManager();
  if (!mapDef || !parentGroup) return { ok: false, aliveCount: 0 };

  const profile = _getSpawnProfile(mapDef);
  _spawnState.active = true;
  _spawnState.mapDef = mapDef;
  _spawnState.profile = profile;
  _spawnState.poolKey = mapDef.encounterPool || 'stress_300';
  _spawnState.parentGroup = parentGroup;
  _spawnState.enemies = [];

  if (profile.safeZone || profile.maxCount <= 0) {
    _spawnState.targetCount = 0;
    return { ok: true, aliveCount: 0, safeZone: true };
  }

  const minC = Math.max(0, Number(profile.minCount) || 6);
  const maxC = Math.max(minC, Number(profile.maxCount) || 10);
  _spawnState.targetCount = minC + Math.floor((maxC - minC) / 2);

  for (let i = 0; i < _spawnState.targetCount; i++) {
    _spawnOneEnemy(playerWorldPos);
  }
  return { ok: true, aliveCount: _spawnState.enemies.length, safeZone: false };
}

export function ensureSpawnDensity(playerWorldPos) {
  if (!_spawnState.active || !_spawnState.mapDef || !_spawnState.profile) return;
  const profile = _spawnState.profile;
  if (profile.safeZone || profile.maxCount <= 0) return;

  const mapDef = _spawnState.mapDef;
  const tileSize = Number(mapDef.tileSize || 1.3);
  const despawnDistWorld = (Number(profile.despawnRadius) || 55) * tileSize;

  // 1. 回收超過 despawnRadius 的遠距離敵人
  const kept = [];
  for (const en of _spawnState.enemies) {
    const dist = Math.hypot(playerWorldPos.x - en.pos.x, playerWorldPos.z - en.pos.z);
    if (dist > despawnDistWorld) {
      _disposeEnemyRecord(en);
      _spawnState.totalDespawned += 1;
    } else {
      kept.push(en);
    }
  }
  _spawnState.enemies = kept;

  // 2. 補生成至目標密度範圍 [minCount, maxCount]
  const minC = Math.max(0, Number(profile.minCount) || 6);
  const maxC = Math.max(minC, Number(profile.maxCount) || 10);
  const desired = Math.max(minC, Math.min(maxC, _spawnState.targetCount || minC));
  let guard = 0;
  while (_spawnState.enemies.length < desired && guard < 12) {
    if (!_spawnOneEnemy(playerWorldPos)) break;
    guard++;
  }
}

export function updateSpawnManager(dt, rawDt, t, playerWorldPos, onTriggerEncounter) {
  if (!_spawnState.active || !_spawnState.mapDef || !_spawnState.profile) return;
  ensureSpawnDensity(playerWorldPos);

  const mapDef = _spawnState.mapDef;
  const chaseRadius = Number(_spawnState.profile.chaseRadius || 4.5);

  for (const en of _spawnState.enemies) {
    if (!en.mesh) continue;
    if (en.chaseCooldown > 0) {
      en.chaseCooldown = Math.max(0, en.chaseCooldown - rawDt);
    }

    const distToPlayer = Math.hypot(playerWorldPos.x - en.pos.x, playerWorldPos.z - en.pos.z);
    if (!rt.isTransitioning && en.waypoints.length > 0) {
      let targetPt = en.waypoints[en.wpIdx] || en.waypoints[0];
      let spd = en.speed;
      if (distToPlayer < chaseRadius && rt.owInvulnTimer <= 0 && en.chaseCooldown <= 0) {
        targetPt = playerWorldPos;
        spd = en.speed * 1.22;
      }

      const vx = targetPt.x - en.pos.x;
      const vz = targetPt.z - en.pos.z;
      const d = Math.hypot(vx, vz);
      if (d > 0.18) {
        const stepX = (vx / d) * spd * rawDt;
        const stepZ = (vz / d) * spd * rawDt;
        if (isWorldPosWalkable(mapDef, en.pos.x + stepX, en.pos.z)) en.pos.x += stepX;
        if (isWorldPosWalkable(mapDef, en.pos.x, en.pos.z + stepZ)) en.pos.z += stepZ;
        en.mesh.scale.x = vx < 0 ? -1 : 1;
      } else if (targetPt !== playerWorldPos && en.waypoints.length > 1) {
        en.wpIdx = (en.wpIdx + 1) % en.waypoints.length;
      }
      en.mesh.position.set(en.pos.x, Math.abs(Math.sin(t * 3.2)) * 0.08, en.pos.z);
      if (en.eliteRing) {
        en.eliteRing.position.set(en.pos.x, 0.04, en.pos.z);
        const pulse = 1 + Math.sin(t * 4.0) * 0.1;
        en.eliteRing.scale.set(pulse, pulse, 1);
      }
    }

    if (en.animator) en.animator.update(rawDt);
    if (rt.camera) {
      en.mesh.lookAt(rt.camera.position.x, en.mesh.position.y, rt.camera.position.z);
    }

    const hitDist = Math.hypot(playerWorldPos.x - en.pos.x, playerWorldPos.z - en.pos.z);
    if (!rt.isTransitioning && rt.owInvulnTimer <= 0 && en.chaseCooldown <= 0 && hitDist < 1.15) {
      if (typeof onTriggerEncounter === 'function') {
        onTriggerEncounter(en);
        break;
      }
    }
  }
}

export function removeSpawnedEnemyById(enemyId, playerWorldPos = null) {
  const idx = _spawnState.enemies.findIndex((e) => e.id === enemyId);
  if (idx === -1) return false;
  const [removed] = _spawnState.enemies.splice(idx, 1);
  _disposeEnemyRecord(removed);
  _spawnState.totalDespawned += 1;
  if (playerWorldPos) {
    ensureSpawnDensity(playerWorldPos);
  }
  return true;
}

export function setSpawnedEnemyCooldown(enemyId, seconds = null) {
  const en = _spawnState.enemies.find((e) => e.id === enemyId);
  if (!en) return false;
  const cd = seconds !== null ? Number(seconds) : Number(_spawnState.profile?.retreatChaseCooldown || 3.5);
  en.chaseCooldown = Math.max(en.chaseCooldown || 0, cd);
  return true;
}

export function spawnDebugEliteNearPlayer(playerWorldPos) {
  if (!_spawnState.active || !_spawnState.mapDef) return null;
  const existing = _spawnState.enemies.find((e) => e.isElite);
  if (existing) return existing;
  return _spawnOneEnemy(playerWorldPos, true);
}

export function disposeSpawnManager() {
  for (const en of _spawnState.enemies) {
    _disposeEnemyRecord(en);
  }
  _spawnState.enemies = [];
  _spawnState.active = false;
  _spawnState.mapDef = null;
  _spawnState.profile = null;
  _spawnState.parentGroup = null;
  _spawnState.targetCount = 0;
}

export function getSpawnedEnemies() {
  return _spawnState.enemies;
}

export function getSpawnManagerStats() {
  const eliteCount = _spawnState.enemies.filter((e) => e.isElite).length;
  return {
    active: _spawnState.active,
    mapId: _spawnState.mapDef?.id || null,
    aliveCount: _spawnState.enemies.length,
    eliteCount,
    minCount: _spawnState.profile?.minCount ?? 0,
    maxCount: _spawnState.profile?.maxCount ?? 0,
    safeZone: Boolean(_spawnState.profile?.safeZone),
    totalSpawned: _spawnState.totalSpawned,
    totalDespawned: _spawnState.totalDespawned
  };
}
