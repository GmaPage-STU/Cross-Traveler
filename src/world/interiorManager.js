import * as THREE from 'three';
import { gameState, rt } from '../core/state.js';
import { soundFX } from '../data/rules.js';
import { hooks } from '../core/hooks.js';
import { createAnimatedBillboardUnit, createVillagerBillboardUnit } from '../scene/sprites.js';
import { disposeObject3D } from '../scene/threeScene.js';
import { mapTileToWorld } from './mapEngine.js';

// B.2.2c1/c2/c3: 室內、村莊與洞窟 NPC／互動點／採集點／寶箱／傳送門管理器（零新增 PointLight，離場完整 dispose）

const _interiorState = {
  active: false,
  mapDef: null,
  parentGroup: null,
  npcs: [],
  props: [],
  gatherNodes: [],
  chestNodes: [],
  gatheredIds: new Set()
};

export function initInteriorEntities(mapDef, parentGroup) {
  disposeInteriorEntities();
  if (!mapDef || !parentGroup) {
    return { ok: false, npcCount: 0, gatherCount: 0, chestCount: 0 };
  }
  const hasEntities =
    mapDef.mode === 'interior' ||
    (Array.isArray(mapDef.npcs) && mapDef.npcs.length > 0) ||
    (Array.isArray(mapDef.portals) && mapDef.portals.length > 0) ||
    (Array.isArray(mapDef.gatherPoints) && mapDef.gatherPoints.length > 0) ||
    (Array.isArray(mapDef.chests) && mapDef.chests.length > 0) ||
    Boolean(mapDef.plazaCampfire);
  if (!hasEntities) {
    return { ok: false, npcCount: 0, gatherCount: 0, chestCount: 0 };
  }

  _interiorState.active = true;
  _interiorState.mapDef = mapDef;
  _interiorState.parentGroup = parentGroup;
  _interiorState.npcs = [];
  _interiorState.props = [];
  _interiorState.gatherNodes = [];
  _interiorState.chestNodes = [];
  _interiorState.gatheredIds = new Set(); // 離洞再進時自動重置採集點

  // 1. 生成數據化 NPC（店員或廣場村民）
  const npcDefs = Array.isArray(mapDef.npcs) ? mapDef.npcs : [];
  npcDefs.forEach((npcCfg) => {
    const wp = mapTileToWorld(mapDef, npcCfg.x, npcCfg.y);
    const obj = npcCfg.spriteType
      ? createVillagerBillboardUnit(npcCfg.spriteType, npcCfg.palette || {}, npcCfg.size || null)
      : createAnimatedBillboardUnit(npcCfg.spriteId || 'p3', npcCfg.size || 1.48);
    obj.mesh.position.set(wp.x, 0, wp.z);
    obj.mesh.visible = true;
    parentGroup.add(obj.mesh);

    const isChildNpc = typeof npcCfg.spriteType === 'string' && npcCfg.spriteType.startsWith('child');
    const markerGeo = new THREE.RingGeometry(isChildNpc ? 0.30 : 0.42, isChildNpc ? 0.44 : 0.58, 24);
    const markerMat = new THREE.MeshBasicMaterial({
      color: npcCfg.interactionType === 'shop' ? 0xffd54f : 0x80deea,
      transparent: true,
      opacity: 0.62,
      side: THREE.DoubleSide
    });
    const marker = new THREE.Mesh(markerGeo, markerMat);
    marker.rotation.x = -Math.PI / 2;
    marker.position.set(wp.x, 0.03, wp.z);
    parentGroup.add(marker);

    _interiorState.npcs.push({
      ...npcCfg,
      worldPos: new THREE.Vector3(wp.x, 0, wp.z),
      mesh: obj.mesh,
      animator: obj.animator,
      marker
    });
  });

  // 2. 廣場裝飾營火（純幾何與發光色，零新增 PointLight）
  if (mapDef.plazaCampfire) {
    const cfW = mapTileToWorld(mapDef, mapDef.plazaCampfire.x, mapDef.plazaCampfire.y);
    const cfGroup = new THREE.Group();
    cfGroup.position.set(cfW.x, 0, cfW.z);

    const baseMesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.55, 0.72, 0.22, 8),
      new THREE.MeshStandardMaterial({ color: 0x5d4037, roughness: 0.9 })
    );
    baseMesh.position.y = 0.11;
    cfGroup.add(baseMesh);

    const flameMesh = new THREE.Mesh(
      new THREE.ConeGeometry(0.36, 0.85, 6),
      new THREE.MeshBasicMaterial({ color: 0xff9800 })
    );
    flameMesh.position.y = 0.58;
    cfGroup.add(flameMesh);

    const warmRing = new THREE.Mesh(
      new THREE.RingGeometry(0.85, 1.15, 24),
      new THREE.MeshBasicMaterial({ color: 0xffb74d, transparent: true, opacity: 0.45, side: THREE.DoubleSide })
    );
    warmRing.rotation.x = -Math.PI / 2;
    warmRing.position.y = 0.04;
    cfGroup.add(warmRing);

    parentGroup.add(cfGroup);
    _interiorState.props.push(cfGroup);
  }

  // 3. 櫃檯互動光環
  const interactables = Array.isArray(mapDef.interactables) ? mapDef.interactables : [];
  interactables.forEach((inter) => {
    if (inter.type !== 'shop') return;
    const wp = mapTileToWorld(mapDef, inter.x, inter.y);
    const ringGeo = new THREE.RingGeometry(0.36, 0.52, 24);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xffe082,
      transparent: true,
      opacity: 0.72,
      side: THREE.DoubleSide
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(wp.x, 0.035, wp.z);
    parentGroup.add(ring);
    _interiorState.props.push(ring);
  });

  // 4. 出入口／村口／洞窟傳送光環（零新增 PointLight）
  const portals = Array.isArray(mapDef.portals) ? mapDef.portals : [];
  portals.forEach((p) => {
    const mx = p.x2 ? (p.x + p.x2) / 2 : p.x;
    const my = p.y2 ? (p.y + p.y2) / 2 : p.y;
    const wp = mapTileToWorld(mapDef, mx, my);
    const ringColor =
      p.type === 'enter_interior' ? 0xffd54f :
      p.type === 'enter_chunk_map' ? 0x4dd0e1 :
      p.type === 'reserved_portal' ? 0xa5d6a7 : 0x80deea;
    const doorRingGeo = new THREE.RingGeometry(0.55, 0.78, 24);
    const doorRingMat = new THREE.MeshBasicMaterial({
      color: ringColor,
      transparent: true,
      opacity: 0.78,
      side: THREE.DoubleSide
    });
    const doorRing = new THREE.Mesh(doorRingGeo, doorRingMat);
    doorRing.rotation.x = -Math.PI / 2;
    doorRing.position.set(wp.x, 0.04, wp.z);
    parentGroup.add(doorRing);
    _interiorState.props.push(doorRing);
  });

  // 5. B.2.2c3: 洞窟採集點（純發光幾何，零新增 PointLight；離洞重進自動重置）
  const gatherDefs = Array.isArray(mapDef.gatherPoints) ? mapDef.gatherPoints : [];
  gatherDefs.forEach((gp) => {
    const wp = mapTileToWorld(mapDef, gp.x, gp.y);
    const grp = new THREE.Group();
    grp.position.set(wp.x, 0, wp.z);

    const colHex = gp.color || '#4dd0e1';
    const crystalMesh = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.36, 0),
      new THREE.MeshStandardMaterial({
        color: colHex,
        emissive: colHex,
        emissiveIntensity: 0.65,
        roughness: 0.35
      })
    );
    crystalMesh.position.y = 0.62;
    grp.add(crystalMesh);

    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.42, 0.62, 20),
      new THREE.MeshBasicMaterial({
        color: colHex,
        transparent: true,
        opacity: 0.72,
        side: THREE.DoubleSide
      })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.05;
    grp.add(ring);

    parentGroup.add(grp);
    _interiorState.gatherNodes.push({
      ...gp,
      worldPos: new THREE.Vector3(wp.x, 0, wp.z),
      group: grp,
      crystalMesh,
      ring
    });
  });

  // 6. B.2.2c3: 洞窟深處寶箱（純幾何＋金光環，零新增 PointLight；同 session 不可重複開啟）
  const chestDefs = Array.isArray(mapDef.chests) ? mapDef.chests : [];
  chestDefs.forEach((ch) => {
    const wp = mapTileToWorld(mapDef, ch.x, ch.y);
    const grp = new THREE.Group();
    grp.position.set(wp.x, 0, wp.z);

    const bodyMat = new THREE.MeshStandardMaterial({ color: 0x6d4c41, roughness: 0.72 });
    const trimMat = new THREE.MeshStandardMaterial({
      color: 0xffc107,
      emissive: 0x996b00,
      emissiveIntensity: 0.45,
      roughness: 0.35,
      metalness: 0.35
    });

    const base = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.54, 0.70), bodyMat);
    base.position.y = 0.27;
    grp.add(base);

    const band = new THREE.Mesh(new THREE.BoxGeometry(0.99, 0.12, 0.74), trimMat);
    band.position.y = 0.42;
    grp.add(band);

    const lidPivot = new THREE.Group();
    lidPivot.position.set(0, 0.54, -0.35);
    const lid = new THREE.Mesh(new THREE.BoxGeometry(0.97, 0.24, 0.72), bodyMat);
    lid.position.set(0, 0.12, 0.35);
    const clasp = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.16, 0.08), trimMat);
    clasp.position.set(0, 0.05, 0.72);
    lidPivot.add(lid, clasp);
    grp.add(lidPivot);

    const glowRing = new THREE.Mesh(
      new THREE.RingGeometry(0.58, 0.84, 24),
      new THREE.MeshBasicMaterial({
        color: 0xffd54f,
        transparent: true,
        opacity: 0.82,
        side: THREE.DoubleSide
      })
    );
    glowRing.rotation.x = -Math.PI / 2;
    glowRing.position.y = 0.05;
    grp.add(glowRing);

    const alreadyOpened = Boolean(gameState.openedChests && gameState.openedChests[ch.id]);
    if (alreadyOpened) {
      lidPivot.rotation.x = -Math.PI * 0.62;
      glowRing.visible = false;
    }

    parentGroup.add(grp);
    _interiorState.chestNodes.push({
      ...ch,
      worldPos: new THREE.Vector3(wp.x, 0, wp.z),
      group: grp,
      lidPivot,
      glowRing
    });
  });

  return {
    ok: true,
    npcCount: _interiorState.npcs.length,
    gatherCount: _interiorState.gatherNodes.length,
    chestCount: _interiorState.chestNodes.length
  };
}

export function isGatherPointCollected(gatherId) {
  return _interiorState.gatheredIds.has(gatherId);
}

export function triggerCaveGather(gatherId, silent = false) {
  const node = _interiorState.gatherNodes.find((g) => g.id === gatherId);
  if (!node) return { ok: false, reason: 'not_found' };
  if (_interiorState.gatheredIds.has(gatherId)) {
    return { ok: false, reason: 'already_collected' };
  }
  _interiorState.gatheredIds.add(gatherId);
  if (node.group) node.group.visible = false;

  const rw = node.reward || {};
  const gainParts = [];
  if (rw.gold) {
    gameState.gold = (gameState.gold || 0) + rw.gold;
    gainParts.push(`金幣 $${rw.gold}`);
  }
  if (rw.itemId) {
    const qty = Number(rw.qty || 1);
    gameState.inventory[rw.itemId] = (gameState.inventory[rw.itemId] || 0) + qty;
    gainParts.push(`${rw.itemName || rw.itemId} ×${qty}`);
  }

  if (!silent) {
    soundFX.play('chest');
    if (typeof hooks.renderPartyPanel === 'function') hooks.renderPartyPanel();
    if (typeof hooks.showBanner === 'function') {
      hooks.showBanner(`✨ 採集【${node.name}】！獲得 ${gainParts.join('、')}`);
    }
  }
  return { ok: true, id: gatherId, name: node.name, reward: rw };
}

export function triggerCaveChest(chestId, silent = false) {
  const node = _interiorState.chestNodes.find((c) => c.id === chestId);
  if (!node) return { ok: false, reason: 'not_found' };
  if (!gameState.openedChests) gameState.openedChests = {};
  if (gameState.openedChests[chestId]) {
    return { ok: false, reason: 'already_opened' };
  }

  gameState.openedChests[chestId] = true;
  if (node.lidPivot) node.lidPivot.rotation.x = -Math.PI * 0.62;
  if (node.glowRing) node.glowRing.visible = false;

  const rw = node.reward || {};
  const gainParts = [];
  if (rw.gold) {
    gameState.gold = (gameState.gold || 0) + rw.gold;
    gainParts.push(`金幣 $${rw.gold}`);
  }
  if (rw.sealCards) {
    gameState.sealCards = (gameState.sealCards || 0) + rw.sealCards;
    gainParts.push(`封印卡 ×${rw.sealCards}`);
  }
  if (rw.items) {
    Object.entries(rw.items).forEach(([k, v]) => {
      gameState.inventory[k] = (gameState.inventory[k] || 0) + v;
      gainParts.push(`${k} ×${v}`);
    });
  }

  if (!silent) {
    soundFX.play('chest');
    if (rt.vfxEngine && typeof rt.vfxEngine.spawn === 'function') {
      rt.vfxEngine.spawn('seal_card', node.worldPos, { scale: 2.1, silent: true, yOffset: 0.85 });
    }
    if (typeof hooks.renderPartyPanel === 'function') hooks.renderPartyPanel();
    if (typeof hooks.showBanner === 'function') {
      hooks.showBanner(`🎁 開啟【${node.name}】！獲得 ${gainParts.join('、')}！`);
    }
  }
  return { ok: true, id: chestId, name: node.name, reward: rw };
}

export function updateInteriorEntities(rawDt, t, playerWorldPos) {
  if (!_interiorState.active || !_interiorState.mapDef) return null;

  _interiorState.npcs.forEach((npc) => {
    if (npc.animator) npc.animator.update(rawDt);
    if (npc.mesh && rt.camera) {
      npc.mesh.lookAt(rt.camera.position.x, npc.mesh.position.y, rt.camera.position.z);
    }
    if (npc.marker) {
      const s = 1 + Math.sin(t * 3.0) * 0.06;
      npc.marker.scale.set(s, s, 1);
    }
  });

  _interiorState.props.forEach((prop) => {
    if (prop.isMesh) {
      const s = 1 + Math.sin(t * 3.5) * 0.08;
      prop.scale.set(s, s, 1);
    }
  });

  _interiorState.gatherNodes.forEach((g, idx) => {
    if (_interiorState.gatheredIds.has(g.id)) return;
    if (g.crystalMesh) {
      g.crystalMesh.rotation.y = t * 0.9 + idx;
      g.crystalMesh.position.y = 0.62 + Math.sin(t * 2.4 + idx) * 0.1;
    }
    if (g.ring) {
      const s = 1 + Math.sin(t * 3.2 + idx) * 0.08;
      g.ring.scale.set(s, s, 1);
    }
  });

  _interiorState.chestNodes.forEach((ch) => {
    if (gameState.openedChests && gameState.openedChests[ch.id]) return;
    if (ch.glowRing) {
      const s = 1 + Math.sin(t * 3.6) * 0.09;
      ch.glowRing.scale.set(s, s, 1);
    }
  });

  const mapDef = _interiorState.mapDef;

  // 1. 檢查傳送門（建築入口、村口、洞窟出入口、室內出口）
  const portals = Array.isArray(mapDef.portals) ? mapDef.portals : [];
  for (const p of portals) {
    const mx = p.x2 ? (p.x + p.x2) / 2 : p.x;
    const my = p.y2 ? (p.y + p.y2) / 2 : p.y;
    const wp = mapTileToWorld(mapDef, mx, my);
    const dist = Math.hypot(playerWorldPos.x - wp.x, playerWorldPos.z - wp.z);
    if (dist < 1.65) {
      if (p.type === 'enter_interior') {
        return {
          type: 'enter_interior',
          mapId: p.targetMapId,
          returnChunkMapId: p.returnChunkMapId || mapDef.id,
          returnX: p.returnX ?? p.x,
          returnY: p.returnY ?? p.y,
          promptMsg: `🏠 ${p.label || '進入建築'}：點擊或按 [E] 進入`,
          promptCls: 'prompt-chest'
        };
      }
      if (p.type === 'enter_chunk_map') {
        return {
          type: 'enter_chunk_map',
          mapId: p.targetMapId,
          targetX: p.targetX,
          targetY: p.targetY,
          promptMsg: `🕳️ ${p.label || '前往區域'}：點擊或按 [E] 進入`,
          promptCls: 'prompt-portal'
        };
      }
      if (p.type === 'exit_to_zone') {
        return {
          type: 'exit_to_zone',
          targetZone: p.targetZone || 'desert',
          targetCol: p.targetCol ?? 4,
          targetRow: p.targetRow ?? 11,
          promptMsg: `☀️ ${p.label || '返回營地'}：點擊或按 [E] 傳送`,
          promptCls: 'prompt-portal'
        };
      }
      if (p.type === 'reserved_portal') {
        return {
          type: 'reserved_portal',
          message: p.message || '🌲 此區域尚未開放！',
          promptMsg: `🌲 ${p.label || '野外出口（預留）'}：點擊或按 [E] 查看路牌`,
          promptCls: 'prompt-portal'
        };
      }
      return {
        type: 'exit_interior',
        portal: p,
        promptMsg: `🚪 ${p.label || '離開室內'}：點擊或按 [E] 返回`,
        promptCls: 'prompt-portal'
      };
    }
  }

  // 2. 檢查洞窟寶箱
  for (const ch of _interiorState.chestNodes) {
    if (gameState.openedChests && gameState.openedChests[ch.id]) continue;
    const dist = Math.hypot(playerWorldPos.x - ch.worldPos.x, playerWorldPos.z - ch.worldPos.z);
    if (dist < 2.15) {
      return {
        type: 'cave_chest',
        chestId: ch.id,
        name: ch.name,
        promptMsg: `🎁 ${ch.name}：點擊或按 [E] 開啟領取寶藏`,
        promptCls: 'prompt-chest'
      };
    }
  }

  // 3. 檢查洞窟採集點
  for (const gp of _interiorState.gatherNodes) {
    if (_interiorState.gatheredIds.has(gp.id)) continue;
    const dist = Math.hypot(playerWorldPos.x - gp.worldPos.x, playerWorldPos.z - gp.worldPos.z);
    if (dist < 1.95) {
      return {
        type: 'cave_gather',
        gatherId: gp.id,
        name: gp.name,
        promptMsg: `✨ ${gp.name}：點擊或按 [E] 採集`,
        promptCls: 'prompt-chest'
      };
    }
  }

  // 4. 檢查櫃檯／貨架／水井互動點
  const interactables = Array.isArray(mapDef.interactables) ? mapDef.interactables : [];
  for (const inter of interactables) {
    const wp = mapTileToWorld(mapDef, inter.x, inter.y);
    const rad = Number(inter.radius || 2.0);
    const dist = Math.hypot(playerWorldPos.x - wp.x, playerWorldPos.z - wp.z);
    if (dist < rad) {
      const linkedNpc = inter.npcId ? _interiorState.npcs.find((n) => n.id === inter.npcId) : null;
      if (inter.type === 'shop') {
        return {
          type: 'npc_shop',
          npc: linkedNpc || { id: 'shopkeeper', name: inter.label, shopId: inter.shopId, dialog: ['歡迎光臨！'] },
          shopId: inter.shopId,
          promptMsg: `🛍️ ${linkedNpc ? linkedNpc.name : inter.label}：點擊或按 [E] 開啟道具店交易`,
          promptCls: 'prompt-chest'
        };
      }
      return {
        type: 'npc_talk',
        npc: linkedNpc || { id: inter.id, name: inter.name || inter.label, dialog: inter.dialog || ['……'] },
        promptMsg: `💬 ${inter.name || inter.label}：點擊或按 [E] 查看`,
        promptCls: ''
      };
    }
  }

  // 5. 靠近 NPC 本體
  for (const npc of _interiorState.npcs) {
    const dist = Math.hypot(playerWorldPos.x - npc.worldPos.x, playerWorldPos.z - npc.worldPos.z);
    if (dist < 2.2) {
      return {
        type: npc.interactionType === 'shop' ? 'npc_shop' : 'npc_talk',
        npc,
        shopId: npc.shopId || null,
        promptMsg: npc.interactionType === 'shop'
          ? `🛍️ ${npc.name}：點擊或按 [E] 開啟商店`
          : `💬 ${npc.name}：點擊或按 [E] 對話`,
        promptCls: npc.interactionType === 'shop' ? 'prompt-chest' : ''
      };
    }
  }

  return null;
}

export function disposeInteriorEntities() {
  _interiorState.npcs.forEach((npc) => {
    if (npc.mesh) {
      if (npc.mesh.parent) npc.mesh.parent.remove(npc.mesh);
      disposeObject3D(npc.mesh);
      npc.mesh = null;
    }
    if (npc.marker) {
      if (npc.marker.parent) npc.marker.parent.remove(npc.marker);
      disposeObject3D(npc.marker);
      npc.marker = null;
    }
  });
  _interiorState.props.forEach((prop) => {
    if (prop.parent) prop.parent.remove(prop);
    disposeObject3D(prop);
  });
  _interiorState.gatherNodes.forEach((g) => {
    if (g.group) {
      if (g.group.parent) g.group.parent.remove(g.group);
      disposeObject3D(g.group);
      g.group = null;
    }
  });
  _interiorState.chestNodes.forEach((ch) => {
    if (ch.group) {
      if (ch.group.parent) ch.group.parent.remove(ch.group);
      disposeObject3D(ch.group);
      ch.group = null;
    }
  });
  _interiorState.npcs = [];
  _interiorState.props = [];
  _interiorState.gatherNodes = [];
  _interiorState.chestNodes = [];
  _interiorState.gatheredIds = new Set();
  _interiorState.active = false;
  _interiorState.mapDef = null;
  _interiorState.parentGroup = null;
}

export function getInteriorStats() {
  return {
    active: _interiorState.active,
    mapId: _interiorState.mapDef?.id || null,
    npcCount: _interiorState.npcs.length,
    propCount: _interiorState.props.length,
    gatherTotal: _interiorState.gatherNodes.length,
    gatherRemaining: _interiorState.gatherNodes.length - _interiorState.gatheredIds.size,
    chestTotal: _interiorState.chestNodes.length
  };
}
