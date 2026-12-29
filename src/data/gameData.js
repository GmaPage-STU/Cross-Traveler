// Pure JSON-serializable GAME_DATA & catalog aliases
export const GAME_DATA = {
  // 1. 屬性水晶與相剋規則 (地 -> 水 -> 火 -> 風 -> 地；預留光暗雙克：光 <-> 暗)
  crystals: {
    elements: ['earth', 'water', 'fire', 'wind', 'light', 'dark'],
    innateSelectableElements: ['earth', 'water', 'fire', 'wind'],
    counters: {
      earth: 'water',
      water: 'fire',
      fire: 'wind',
      wind: 'earth',
      light: 'dark',
      dark: 'light'
    },
    catalog: {
      fire10:       { id: 'fire10',       name: '純火水晶 (火10)',       short: '🔥10',       elem: { fire: 10 },           desc: '極致剋風屬性敵人，注意被水屬性反剋' },
      water10:      { id: 'water10',      name: '純水水晶 (水10)',       short: '💧10',       elem: { water: 10 },          desc: '極致剋火屬性敵人 (打荒漠沙魔 BOSS 首選)' },
      earth10:      { id: 'earth10',      name: '純地水晶 (地10)',       short: '🟢10',       elem: { earth: 10 },          desc: '極致剋水屬性敵人 (打遺跡骸骨首選)' },
      wind10:       { id: 'wind10',       name: '純風水晶 (風10)',       short: '🌪️10',       elem: { wind: 10 },           desc: '極致剋地屬性敵人 (打劇毒仙人掌首選)' },
      water5fire5:  { id: 'water5fire5',  name: '水火水晶 (水5火5)',     short: '💧5🔥5',     elem: { water: 5, fire: 5 },  desc: '均衡對抗火與風，容錯率高' },
      earth5water5: { id: 'earth5water5', name: '地水水晶 (地5水5)',     short: '🟢5💧5',     elem: { earth: 5, water: 5 }, desc: '穩健應對水與火混合戰場' },
      fire5wind5:   { id: 'fire5wind5',   name: '火風水晶 (火5風5)',     short: '🔥5🌪️5',     elem: { fire: 5, wind: 5 },   desc: '針對地與風混合魔物群' },
      wind5earth5:  { id: 'wind5earth5',  name: '風地水晶 (風5地5)',     short: '🌪️5🟢5',     elem: { wind: 5, earth: 5 },  desc: '同時壓制地與水屬性魔物' }
    }
  },

  // 2. 營火經濟與開局資源配置
  shop: {
    startingGold: 200,
    startingSealCards: 2,
    startingInventory: { potion: 2, bread: 2, herb: 2 },
    sealCardPrice: 80,
    mpUnitPrice: 1,
    petFeedPrice: 35,
    petFeedLoyaltyGain: 25
  },

  // B.2.2c1: 室內商店商品清單（純 JSON，可供道具店與未來店舖重用）
  shops: {
    desert_item_shop: {
      id: 'desert_item_shop',
      name: '荒漠道具店',
      keeperName: '道具店老闆・瑪莎',
      greeting: '歡迎光臨荒漠道具店！出門探險前先補齊藥水同封印卡吧。',
      catalog: [
        { id: 'potion', kind: 'item', itemId: 'potion', name: '生命藥水', price: 50, desc: '恢復單體 60 HP（若倒地以 30% HP 復活）' },
        { id: 'bread', kind: 'item', itemId: 'bread', name: '旅人麵包', price: 60, desc: '恢復單體 12 MP（長戰線補師／法師必備）' },
        { id: 'herb', kind: 'item', itemId: 'herb', name: '萬能淨化草', price: 40, desc: '解除劇毒／石化／混亂異常並恢復 12 HP' },
        { id: 'seal_card', kind: 'seal_card', name: '魔物封印卡', price: 80, desc: '戰鬥中捕獲魔物夥伴（精英個體具更高下限）' }
      ]
    },
    village_item_shop: {
      id: 'village_item_shop',
      name: '沙風村道具店',
      keeperName: '村莊店主・老吉姆',
      greeting: '歡迎來到沙風村道具店！這裡貨源充足，旅人補給應有盡有。',
      catalog: [
        { id: 'potion', kind: 'item', itemId: 'potion', name: '生命藥水', price: 50, desc: '恢復單體 60 HP（若倒地以 30% HP 復活）' },
        { id: 'bread', kind: 'item', itemId: 'bread', name: '旅人麵包', price: 60, desc: '恢復單體 12 MP（長戰線補師／法師必備）' },
        { id: 'herb', kind: 'item', itemId: 'herb', name: '萬能淨化草', price: 40, desc: '解除劇毒／石化／混亂異常並恢復 12 HP' },
        { id: 'seal_card', kind: 'seal_card', name: '魔物封印卡', price: 80, desc: '戰鬥中捕獲魔物夥伴（精英個體具更高下限）' }
      ]
    }
  },

  // 3. 戰鬥消耗品清單
  items: {
    potion: { id: 'potion', name: '生命藥水', price: 50, icon: 'potion', desc: '恢復單體 60 HP（若隊友倒地，以 30% HP 復活）' },
    bread:  { id: 'bread',  name: '旅人麵包', price: 60, icon: 'bread',  desc: '恢復單體 12 MP（長戰線補師／法師必備料理）' },
    herb:   { id: 'herb',   name: '萬能淨化草', price: 40, icon: 'herb', desc: '解除劇毒／石化／混亂異常，並恢復 12 HP' }
  },

  // 4. 異常狀態定義
  statuses: {
    poison:  { label: '劇毒', icon: 'poison',  cls: 'st-poison',  vfx: 'status_poison' },
    petrify: { label: '石化', icon: 'petrify', cls: 'st-petrify', vfx: 'status_petrify' },
    confuse: { label: '混亂', icon: 'confuse', cls: 'st-confuse', vfx: 'status_confuse' }
  },

  // 5. 全 6 種荒漠與遺跡魔物圖鑑 (含純資料異常狀態觸發機率與權重池)
  // 【圖鑑同步規範（強制）】以後每次新增 NPC／旅伴／寵物／敵人／Boss，皆必須同步補齊於 GAME_DATA（bestiary / party / codexNpcs / maps.definitions[*].npcs），圖鑑 UI 由資料層自動讀取，禁止寫死。
  bestiary: [
    {
      id: 'e1', name: '荒漠狂暴沙魔 (BOSS)', habitat: '荒漠北方祭壇', catchable: false, releaseGold: 0,
      crystal: { fire: 7, earth: 3 }, weaknesses: ['sword', 'water', 'bow', 'axe'],
      ailment: '😵 混亂',
      chargeSkill: '荒漠毀滅沙暴（全體高傷，破盾可打斷）',
      ailmentConfig: { chance: 0.28, turns: 2, pool: [{ key: 'confuse', weight: 1 }] },
      desc: '統治荒漠遺跡的熾熱魔神，血量低於 60% 或每 3 回合會蓄力施放全體【毀滅沙暴】，必須破盾打斷。'
    },
    {
      id: 'e2', name: '劇毒仙人掌怪', habitat: '荒漠前哨營地', catchable: true, releaseGold: 65,
      crystal: { earth: 8, water: 2 }, weaknesses: ['axe', 'fire', 'wind'],
      ailment: '🟣 劇毒',
      ailmentConfig: { chance: 0.36, turns: 3, pool: [{ key: 'poison', weight: 1 }] },
      desc: '帶刺的沙漠魔物，攻擊時常令旅人陷入劇毒狀態；收服後能施展多段毒針連射。'
    },
    {
      id: 'e3', name: '遺跡武裝骸骨', habitat: '荒漠東部巡邏道', catchable: true, releaseGold: 75,
      crystal: { water: 7, earth: 3 }, weaknesses: ['sword', 'earth', 'staff'],
      ailment: '🪨 石化',
      ailmentConfig: { chance: 0.30, turns: 2, pool: [{ key: 'petrify', weight: 1 }] },
      desc: '守護古代遺跡的亡靈槍兵，重擊有機率將目標石化定身；收服後具備優秀前排護衛能力。'
    },
    {
      id: 'e4', name: '暗影幽靈', habitat: '幽暗地下遺跡 (西側)', catchable: true, releaseGold: 90,
      crystal: { wind: 6, water: 4 }, weaknesses: ['fire', 'bow', 'sword'],
      ailment: '🟣 劇毒 / 😵 混亂',
      ailmentConfig: { chance: 0.38, turns: 2, pool: [{ key: 'poison', weight: 0.6 }, { key: 'confuse', weight: 0.4 }] },
      desc: '棲息於地城暗處的高敏捷靈體，擅長交替施放劇毒與混亂；收服後初始為 Lv.2 並自帶風水雙修技能。'
    },
    {
      id: 'e5', name: '古代石魔像', habitat: '幽暗地下遺跡 (東側)', catchable: true, releaseGold: 105,
      crystal: { earth: 9, fire: 1 }, weaknesses: ['axe', 'water', 'wind'],
      ailment: '🪨 石化',
      ailmentConfig: { chance: 0.34, turns: 2, pool: [{ key: 'petrify', weight: 1 }] },
      desc: '由遺跡符文驅動的厚重巨岩魔像，血厚且附帶石化威脅；收服後是全遊戲最堅固的坦系寵物。'
    },
    {
      id: 'e6', name: '遺跡暗黑法老 (BOSS)', habitat: '幽暗地下遺跡 (北方神殿)', catchable: false, releaseGold: 0,
      crystal: { water: 5, wind: 5 }, weaknesses: ['sword', 'earth', 'fire', 'bow'],
      ailment: '😵 混亂 / 🪨 石化',
      chargeSkill: '暗黑法老滅世咒（復甦侍從＋全體毀滅咒術，破盾可打斷）',
      ailmentConfig: { chance: 0.35, turns: 2, pool: [{ key: 'confuse', weight: 0.6 }, { key: 'petrify', weight: 0.4 }] },
      desc: '沉睡於地下神殿深處的古代王者，擁有 12 層護盾，蓄力時會復甦倒下侍從並準備毀滅咒術。'
    }
  ],

  // 6. 雙區域 6 組戰鬥敵方編組（統一由五圍 baseStats + hpScale 換算 7 項衍生能力）
  formations: {
    patrol_cactus: [
      { id: 'e2_a', spriteId: 'e2', templateKey: 'e2', raceId: 'cactus', lv: 1, baseStats: { vit: 22, str: 21, tgh: 18, spd: 28, mag: 8 }, hpScale: 2.66, name: '劇毒仙人掌怪 A', isBoss: false, hp: 275, maxHp: 275, shield: 5, maxShield: 5, broken: false, charging: false, agi: 11, scale: 1.55, pos: [-3.7, 0, -2.0], battlePosition: { row: 'front', col: 1 }, innateCrystal: { earth: 8, water: 2 }, crystal: { earth: 8, water: 2 }, weaknesses: ['axe', 'fire', 'wind'], goldReward: 75, expReward: 55 },
      { id: 'e2_b', spriteId: 'e2', templateKey: 'e2', raceId: 'cactus', lv: 1, baseStats: { vit: 22, str: 21, tgh: 18, spd: 26, mag: 8 }, hpScale: 2.67, name: '劇毒仙人掌怪 B', isBoss: false, hp: 274, maxHp: 274, shield: 5, maxShield: 5, broken: false, charging: false, agi: 11, scale: 1.55, pos: [-2.7, 0, 1.2], battlePosition: { row: 'front', col: 3 }, innateCrystal: { earth: 8, water: 2 }, crystal: { earth: 8, water: 2 }, weaknesses: ['axe', 'fire', 'wind'], goldReward: 75, expReward: 55 },
      { id: 'e3_a', spriteId: 'e3', templateKey: 'e3', raceId: 'skeleton', lv: 1, baseStats: { vit: 27, str: 22, tgh: 22, spd: 25, mag: 4 }, hpScale: 2.57, name: '遺跡武裝骸骨', isBoss: false, hp: 300, maxHp: 300, shield: 6, maxShield: 6, broken: false, charging: false, agi: 11, scale: 1.65, pos: [-5.0, 0, -0.3], battlePosition: { row: 'back', col: 2 }, innateCrystal: { water: 7, earth: 3 }, crystal: { water: 7, earth: 3 }, weaknesses: ['sword', 'earth', 'staff'], goldReward: 85, expReward: 65 }
    ],
    patrol_skeleton: [
      { id: 'e3_a', spriteId: 'e3', templateKey: 'e3', raceId: 'skeleton', lv: 1, baseStats: { vit: 27, str: 22, tgh: 22, spd: 26, mag: 4 }, hpScale: 2.35, name: '遺跡武裝骸骨 A', isBoss: false, hp: 274, maxHp: 274, shield: 6, maxShield: 6, broken: false, charging: false, agi: 11, scale: 1.65, pos: [-3.7, 0, -2.0], battlePosition: { row: 'front', col: 1 }, innateCrystal: { water: 7, earth: 3 }, crystal: { water: 7, earth: 3 }, weaknesses: ['sword', 'earth', 'staff'], goldReward: 90, expReward: 68 },
      { id: 'e3_b', spriteId: 'e3', templateKey: 'e3', raceId: 'skeleton', lv: 1, baseStats: { vit: 27, str: 22, tgh: 22, spd: 25, mag: 4 }, hpScale: 2.36, name: '遺跡武裝骸骨 B', isBoss: false, hp: 275, maxHp: 275, shield: 6, maxShield: 6, broken: false, charging: false, agi: 11, scale: 1.65, pos: [-2.7, 0, 1.2], battlePosition: { row: 'front', col: 3 }, innateCrystal: { water: 7, earth: 3 }, crystal: { water: 7, earth: 3 }, weaknesses: ['sword', 'earth', 'staff'], goldReward: 90, expReward: 68 },
      { id: 'e2_a', spriteId: 'e2', templateKey: 'e2', raceId: 'cactus', lv: 1, baseStats: { vit: 22, str: 21, tgh: 18, spd: 28, mag: 8 }, hpScale: 2.42, name: '劇毒仙人掌怪', isBoss: false, hp: 250, maxHp: 250, shield: 5, maxShield: 5, broken: false, charging: false, agi: 11, scale: 1.55, pos: [-5.0, 0, -0.3], battlePosition: { row: 'back', col: 2 }, innateCrystal: { earth: 8, water: 2 }, crystal: { earth: 8, water: 2 }, weaknesses: ['axe', 'fire', 'wind'], goldReward: 75, expReward: 55 }
    ],
    boss_sand: [
      { id: 'e1', spriteId: 'e1', templateKey: 'e1', raceId: 'sand_boss', lv: 1, baseStats: { vit: 38, str: 34, tgh: 30, spd: 20, mag: 18 }, hpScale: 10.88, name: '荒漠狂暴沙魔 (BOSS)', isBoss: true, hp: 1680, maxHp: 1680, shield: 12, maxShield: 12, broken: false, charging: false, agi: 10, scale: 2.45, pos: [-4.9, 0, -0.5], battlePosition: { row: 'back', col: 2 }, innateCrystal: { fire: 7, earth: 3 }, crystal: { fire: 7, earth: 3 }, weaknesses: ['sword', 'water', 'bow', 'axe'], goldReward: 260, expReward: 160 },
      { id: 'e2', spriteId: 'e2', templateKey: 'e2', raceId: 'cactus', lv: 1, baseStats: { vit: 22, str: 21, tgh: 18, spd: 26, mag: 8 }, hpScale: 2.24, name: '劇毒仙人掌怪 A', isBoss: false, hp: 230, maxHp: 230, shield: 4, maxShield: 4, broken: false, charging: false, agi: 11, scale: 1.55, pos: [-3.4, 0, -2.0], battlePosition: { row: 'front', col: 1 }, innateCrystal: { earth: 8, water: 2 }, crystal: { earth: 8, water: 2 }, weaknesses: ['axe', 'fire', 'wind'], goldReward: 75, expReward: 55 },
      { id: 'e3', spriteId: 'e3', templateKey: 'e3', raceId: 'skeleton', lv: 1, baseStats: { vit: 27, str: 22, tgh: 22, spd: 24, mag: 4 }, hpScale: 2.15, name: '遺跡武裝骸骨 B', isBoss: false, hp: 250, maxHp: 250, shield: 5, maxShield: 5, broken: false, charging: false, agi: 10, scale: 1.65, pos: [-2.8, 0, 1.2], battlePosition: { row: 'front', col: 3 }, innateCrystal: { water: 7, earth: 3 }, crystal: { water: 7, earth: 3 }, weaknesses: ['sword', 'earth', 'staff'], goldReward: 85, expReward: 65 }
    ],
    patrol_wraith: [
      { id: 'e4_a', spriteId: 'e4', templateKey: 'e4', raceId: 'wraith', lv: 1, baseStats: { vit: 20, str: 22, tgh: 16, spd: 28, mag: 20 }, hpScale: 2.85, name: '暗影幽靈 A', isBoss: false, hp: 285, maxHp: 285, shield: 5, maxShield: 5, broken: false, charging: false, agi: 11, scale: 1.58, pos: [-3.7, 0, -2.0], battlePosition: { row: 'front', col: 1 }, innateCrystal: { wind: 6, water: 4 }, crystal: { wind: 6, water: 4 }, weaknesses: ['fire', 'bow', 'sword'], goldReward: 105, expReward: 85 },
      { id: 'e4_b', spriteId: 'e4', templateKey: 'e4', raceId: 'wraith', lv: 1, baseStats: { vit: 20, str: 22, tgh: 16, spd: 26, mag: 20 }, hpScale: 2.86, name: '暗影幽靈 B', isBoss: false, hp: 285, maxHp: 285, shield: 5, maxShield: 5, broken: false, charging: false, agi: 11, scale: 1.58, pos: [-2.7, 0, 1.2], battlePosition: { row: 'front', col: 3 }, innateCrystal: { wind: 6, water: 4 }, crystal: { wind: 6, water: 4 }, weaknesses: ['fire', 'bow', 'sword'], goldReward: 105, expReward: 85 },
      { id: 'e5_a', spriteId: 'e5', templateKey: 'e5', raceId: 'golem', lv: 1, baseStats: { vit: 34, str: 28, tgh: 30, spd: 12, mag: 4 }, hpScale: 2.50, name: '古代石魔像', isBoss: false, hp: 345, maxHp: 345, shield: 6, maxShield: 6, broken: false, charging: false, agi: 8, scale: 1.88, pos: [-5.0, 0, -0.3], battlePosition: { row: 'back', col: 2 }, innateCrystal: { earth: 9, fire: 1 }, crystal: { earth: 9, fire: 1 }, weaknesses: ['axe', 'water', 'wind'], goldReward: 125, expReward: 95 }
    ],
    patrol_golem: [
      { id: 'e5_a', spriteId: 'e5', templateKey: 'e5', raceId: 'golem', lv: 1, baseStats: { vit: 34, str: 28, tgh: 30, spd: 13, mag: 4 }, hpScale: 2.60, name: '古代石魔像 A', isBoss: false, hp: 359, maxHp: 359, shield: 6, maxShield: 6, broken: false, charging: false, agi: 8, scale: 1.88, pos: [-3.7, 0, -2.0], battlePosition: { row: 'front', col: 1 }, innateCrystal: { earth: 9, fire: 1 }, crystal: { earth: 9, fire: 1 }, weaknesses: ['axe', 'water', 'wind'], goldReward: 125, expReward: 95 },
      { id: 'e5_b', spriteId: 'e5', templateKey: 'e5', raceId: 'golem', lv: 1, baseStats: { vit: 34, str: 28, tgh: 30, spd: 11, mag: 4 }, hpScale: 2.61, name: '古代石魔像 B', isBoss: false, hp: 360, maxHp: 360, shield: 6, maxShield: 6, broken: false, charging: false, agi: 8, scale: 1.88, pos: [-2.7, 0, 1.2], battlePosition: { row: 'front', col: 3 }, innateCrystal: { earth: 9, fire: 1 }, crystal: { earth: 9, fire: 1 }, weaknesses: ['axe', 'water', 'wind'], goldReward: 125, expReward: 95 },
      { id: 'e4_a', spriteId: 'e4', templateKey: 'e4', raceId: 'wraith', lv: 1, baseStats: { vit: 20, str: 22, tgh: 16, spd: 28, mag: 20 }, hpScale: 2.90, name: '暗影幽靈', isBoss: false, hp: 290, maxHp: 290, shield: 5, maxShield: 5, broken: false, charging: false, agi: 11, scale: 1.58, pos: [-5.0, 0, -0.3], battlePosition: { row: 'back', col: 2 }, innateCrystal: { wind: 6, water: 4 }, crystal: { wind: 6, water: 4 }, weaknesses: ['fire', 'bow', 'sword'], goldReward: 105, expReward: 85 }
    ],
    boss_pharaoh: [
      { id: 'e6', spriteId: 'e6', templateKey: 'e6', raceId: 'pharaoh', lv: 1, baseStats: { vit: 34, str: 24, tgh: 26, spd: 23, mag: 36 }, hpScale: 7.43, name: '遺跡暗黑法老 (BOSS)', isBoss: true, hp: 1060, maxHp: 1060, shield: 10, maxShield: 10, broken: false, charging: false, agi: 11, scale: 2.55, pos: [-4.9, 0, -0.5], battlePosition: { row: 'back', col: 2 }, innateCrystal: { water: 5, wind: 5 }, crystal: { water: 5, wind: 5 }, weaknesses: ['sword', 'earth', 'fire', 'bow'], goldReward: 380, expReward: 240 },
      { id: 'e4', spriteId: 'e4', templateKey: 'e4', raceId: 'wraith', lv: 1, baseStats: { vit: 20, str: 22, tgh: 16, spd: 28, mag: 20 }, hpScale: 2.00, name: '法老侍從・暗影幽靈', isBoss: false, hp: 200, maxHp: 200, shield: 5, maxShield: 5, broken: false, charging: false, agi: 11, scale: 1.6, pos: [-3.4, 0, -2.0], battlePosition: { row: 'front', col: 1 }, innateCrystal: { wind: 6, water: 4 }, crystal: { wind: 6, water: 4 }, weaknesses: ['fire', 'bow', 'sword'], goldReward: 105, expReward: 85 },
      { id: 'e5', spriteId: 'e5', templateKey: 'e5', raceId: 'golem', lv: 1, baseStats: { vit: 34, str: 28, tgh: 30, spd: 13, mag: 4 }, hpScale: 1.74, name: '法老護衛・古代石魔像', isBoss: false, hp: 240, maxHp: 240, shield: 6, maxShield: 6, broken: false, charging: false, agi: 8, scale: 1.88, pos: [-2.8, 0, 1.2], battlePosition: { row: 'front', col: 3 }, innateCrystal: { earth: 9, fire: 1 }, crystal: { earth: 9, fire: 1 }, weaknesses: ['axe', 'water', 'wind'], goldReward: 125, expReward: 95 }
    ]
  },

  // 7. 封印收服後的魔物寵物模板（統一由五圍 baseStats + 種族成長率換算衍生能力）
  capturedPets: {
    e2: {
      id: 'cap_e2', sourceUnitId: 'e2', raceId: 'cactus', mirrorForParty: true, name: '劇毒仙人掌怪',
      baseStats: { vit: 20, str: 21, tgh: 18, spd: 21, mag: 7 },
      innateCrystal: { earth: 8, water: 2 }, crystal: { earth: 8, water: 2 }, lv: 1, exp: 0, nextExp: 100, atkMult: 0.99, loyalty: 72, releaseGold: 65,
      hp: 97, maxHp: 97, mp: 12, maxMp: 12, agi: 9,
      basicAttack: { id: 'basic_attack', name: '攻擊', majorClass: 'physical', category: 'attack', subCategory: null, range: 'ranged', type: 'bow', weaknessType: 'bow', targetSide: 'enemy', targetScope: 'single', defaultTarget: 'firstEnemy', mp: 0, hits: 1, mult: 1.0, durationTurns: 0, cooldownTurns: 0, chargeTurns: 0, actionPriority: 0, weight: 'normal' },
      skills: [
        { id: 'ps_needle', name: '毒針連射', mp: 0, type: 'bow', weaknessType: 'bow', majorClass: 'physical', category: 'attack', subCategory: null, range: 'ranged', targetSide: 'enemy', targetScope: 'single', defaultTarget: 'firstEnemy', durationTurns: 0, cooldownTurns: 0, chargeTurns: 0, actionPriority: 0, weight: 'normal', statusEffect: { key: 'poison', chance: 0.28, turns: 3 }, hits: 2, mult: 0.72, vfx: 'multishot', desc: '2 段弓系毒針，擅長破盾' },
        { id: 'ps_thorn', name: '大地刺擊', mp: 1, type: 'earth', weaknessType: 'earth', majorClass: 'physical', category: 'attack', subCategory: null, range: 'melee', targetSide: 'enemy', targetScope: 'single', defaultTarget: 'firstEnemy', durationTurns: 0, cooldownTurns: 0, chargeTurns: 0, actionPriority: 0, weight: 'normal', hits: 1, mult: 1.28, vfx: 'qiankun', desc: '地屬性重擊，可觸發人寵合擊' }
      ]
    },
    e3: {
      id: 'cap_e3', sourceUnitId: 'e3', raceId: 'skeleton', mirrorForParty: true, name: '遺跡武裝骸骨',
      baseStats: { vit: 26, str: 20, tgh: 22, spd: 19, mag: 2 },
      innateCrystal: { water: 7, earth: 3 }, crystal: { water: 7, earth: 3 }, lv: 1, exp: 0, nextExp: 100, atkMult: 1.0, loyalty: 72, releaseGold: 75,
      hp: 112, maxHp: 112, mp: 10, maxMp: 10, agi: 9,
      basicAttack: { id: 'basic_attack', name: '攻擊', majorClass: 'physical', category: 'attack', subCategory: null, range: 'melee', type: 'sword', weaknessType: 'sword', targetSide: 'enemy', targetScope: 'single', defaultTarget: 'firstEnemy', mp: 0, hits: 1, mult: 1.0, durationTurns: 0, cooldownTurns: 0, chargeTurns: 0, actionPriority: 0, weight: 'normal' },
      skills: [
        { id: 'ps_spear', name: '骨槍突刺', mp: 0, type: 'sword', weaknessType: 'sword', majorClass: 'physical', category: 'attack', subCategory: null, range: 'melee', targetSide: 'enemy', targetScope: 'single', defaultTarget: 'firstEnemy', durationTurns: 0, cooldownTurns: 0, chargeTurns: 0, actionPriority: 0, weight: 'normal', hits: 2, mult: 0.75, vfx: 'slash_combo', desc: '2 段劍槍突刺，可觸發人寵合擊' },
        { id: 'ps_bguard', name: '骨盾護衛', mp: 0, type: 'none', weaknessType: 'none', majorClass: 'defense', category: 'protection', subCategory: null, range: 'none', targetSide: 'ally', targetScope: 'single', defaultTarget: 'owner', durationTurns: 1, cooldownTurns: 0, chargeTurns: 0, actionPriority: 3, weight: 'light', guardProfile: { protectedTarget: 'selectedAlly', defaultProtected: 'owner', interceptMajorClasses: ['physical'], interceptRanges: ['melee'], interceptScopes: ['single'], damageReductionMult: 0.6667, durationTurns: 1, multiHitPolicy: 'interceptAllUntilGuardDies' }, hits: 0, mult: 0, desc: '舉起骨盾強化前排防禦減傷' }
      ]
    },
    e4: {
      id: 'cap_e4', sourceUnitId: 'e4', raceId: 'wraith', mirrorForParty: true, name: '暗影幽靈',
      baseStats: { vit: 17, str: 22, tgh: 14, spd: 26, mag: 11 },
      innateCrystal: { wind: 6, water: 4 }, crystal: { wind: 6, water: 4 }, lv: 2, exp: 0, nextExp: 145, atkMult: 1.1, loyalty: 70, releaseGold: 90,
      hp: 99, maxHp: 99, mp: 17, maxMp: 17, agi: 12,
      basicAttack: { id: 'basic_attack', name: '攻擊', majorClass: 'physical', category: 'attack', subCategory: null, range: 'ranged', type: 'wind', weaknessType: 'wind', targetSide: 'enemy', targetScope: 'single', defaultTarget: 'firstEnemy', mp: 0, hits: 1, mult: 1.0, durationTurns: 0, cooldownTurns: 0, chargeTurns: 0, actionPriority: 0, weight: 'normal' },
      skills: [
        { id: 'ps_wraith_wind', name: '幽冥風刃', mp: 1, type: 'wind', weaknessType: 'wind', majorClass: 'magic', category: 'attack', subCategory: null, range: 'ranged', targetSide: 'enemy', targetScope: 'single', defaultTarget: 'firstEnemy', durationTurns: 0, cooldownTurns: 0, chargeTurns: 0, actionPriority: 0, weight: 'normal', hits: 2, mult: 0.8, vfx: 'wind_blade', desc: '2 段風屬性高速斬擊' },
        { id: 'ps_wraith_ice', name: '寒霜鬼火', mp: 2, type: 'water', weaknessType: 'water', majorClass: 'magic', category: 'attack', subCategory: null, range: 'ranged', targetSide: 'enemy', targetScope: 'single', defaultTarget: 'firstEnemy', durationTurns: 0, cooldownTurns: 0, chargeTurns: 0, actionPriority: 0, weight: 'normal', hits: 1, mult: 1.35, vfx: 'frost', desc: '水屬性靈火直擊弱點' }
      ]
    },
    e5: {
      id: 'cap_e5', sourceUnitId: 'e5', raceId: 'golem', mirrorForParty: true, name: '古代石魔像',
      baseStats: { vit: 31, str: 21, tgh: 26, spd: 13, mag: 1 },
      innateCrystal: { earth: 9, fire: 1 }, crystal: { earth: 9, fire: 1 }, lv: 2, exp: 0, nextExp: 145, atkMult: 1.16, loyalty: 70, releaseGold: 105,
      hp: 139, maxHp: 139, mp: 11, maxMp: 11, agi: 8,
      basicAttack: { id: 'basic_attack', name: '攻擊', majorClass: 'physical', category: 'attack', subCategory: null, range: 'melee', type: 'axe', weaknessType: 'axe', targetSide: 'enemy', targetScope: 'single', defaultTarget: 'firstEnemy', mp: 0, hits: 1, mult: 1.0, durationTurns: 0, cooldownTurns: 0, chargeTurns: 0, actionPriority: 0, weight: 'normal' },
      skills: [
        { id: 'ps_golem_fist', name: '巨岩重拳', mp: 1, type: 'axe', weaknessType: 'axe', majorClass: 'physical', category: 'attack', subCategory: null, range: 'melee', targetSide: 'enemy', targetScope: 'single', defaultTarget: 'firstEnemy', durationTurns: 0, cooldownTurns: 0, chargeTurns: 0, actionPriority: 0, weight: 'heavy', hits: 1, mult: 1.48, vfx: 'qiankun', desc: '重裝斧系爆擊，威力驚人' },
        { id: 'ps_golem_wall', name: '古代岩壁', mp: 0, type: 'none', weaknessType: 'none', majorClass: 'defense', category: 'protection', subCategory: null, range: 'none', targetSide: 'ally', targetScope: 'single', defaultTarget: 'owner', durationTurns: 1, cooldownTurns: 0, chargeTurns: 0, actionPriority: 3, weight: 'light', guardProfile: { protectedTarget: 'selectedAlly', defaultProtected: 'owner', interceptMajorClasses: ['physical'], interceptRanges: ['melee'], interceptScopes: ['single'], damageReductionMult: 0.6667, durationTurns: 1, multiHitPolicy: 'interceptAllUntilGuardDies' }, hits: 0, mult: 0, desc: '進入絕對防禦姿態替主人扛傷' }
      ]
    }
  },

  // 8. 4 人主角與初始寵物小隊設定 (P1 玩家主控 ＋ P2~P4 固定編制 AI 隊友；統一由五圍 baseStats 換算衍生能力)
  party: [
    {
      id: 'p1', name: '辛', codexDesc: '踏上荒漠與遺跡旅途的旅人冒險者，能靈活切換職業、元素水晶並與同行夥伴協力破盾與封印魔物。', jobId: 'traveler', gender: 'male', isAI: false, memberType: 'human', inParty: true, aiTag: '主控', aiStyle: 'player',
      creationAlloc: { vit: 6, str: 6, tgh: 6, spd: 6, mag: 6 },
      appearance: { gender: 'male', hairStyle: 'spiky', hairColor: '#e06938', outfitColor: '#39748a', skinColor: '#ffdbb8' },
      baseStats: { vit: 28, str: 20, tgh: 20, spd: 27, mag: 14 },
      crystalId: 'water5fire5', innateCrystal: { water: 5, fire: 5 }, lv: 1, exp: 0, nextExp: 100, atkMult: 1.03,
      hp: 119, maxHp: 119, mp: 18, maxMp: 18, agi: 11, bp: 1, hasPet: true,
      statPoints: 0, allocatedStats: { vit: 0, str: 0, int: 0, agi: 0 },
      skills: [
        { id: 's_atk', name: '攻擊', mp: 0, type: 'sword', weaknessType: 'sword', majorClass: 'physical', category: 'attack', subCategory: null, range: 'melee', targetSide: 'enemy', targetScope: 'single', defaultTarget: 'firstEnemy', durationTurns: 0, cooldownTurns: 0, chargeTurns: 0, actionPriority: 0, weight: 'normal', hits: 2, mult: 0.74, vfx: 'slash_combo', desc: '2 段劍擊，Boost 會增加連擊段數' },
        { id: 's_flame', name: '陽炎火斬', mp: 2, type: 'fire', weaknessType: 'fire', majorClass: 'physical', category: 'attack', subCategory: null, range: 'melee', targetSide: 'enemy', targetScope: 'single', defaultTarget: 'firstEnemy', durationTurns: 0, cooldownTurns: 0, chargeTurns: 0, actionPriority: 0, weight: 'normal', hits: 1, mult: 1.48, vfx: 'flame_slash', desc: '火屬性強力斬擊，剋制仙人掌與幽靈' },
        { id: 's_earth', name: '裂地重擊', mp: 3, type: 'earth', weaknessType: 'earth', majorClass: 'physical', category: 'attack', subCategory: null, range: 'melee', targetSide: 'enemy', targetScope: 'single', defaultTarget: 'firstEnemy', durationTurns: 0, cooldownTurns: 0, chargeTurns: 0, actionPriority: 0, weight: 'heavy', hits: 1, mult: 1.54, vfx: 'qiankun', desc: '地屬性重斬，剋制骸骨與法老' },
        { id: 's_guard', name: '聖盾防禦', mp: 0, type: 'none', weaknessType: 'none', majorClass: 'defense', category: 'protection', subCategory: null, range: 'none', targetSide: 'self', targetScope: 'single', defaultTarget: 'self', durationTurns: 1, cooldownTurns: 0, chargeTurns: 0, actionPriority: 3, weight: 'light', hits: 0, mult: 0, desc: '防禦架勢，大幅減輕 BOSS 蓄力大招傷害' }
      ],
      pet: {
        id: 'pet1', name: '水龍蜥', codexDesc: '與玩家並肩作戰的水屬性爬蟲系夥伴，兼具物理連擊、冰箭破盾與保護主人的能力。', raceId: 'lizard',
        baseStats: { vit: 24, str: 20, tgh: 20, spd: 21, mag: 4 },
        innateCrystal: { water: 8, earth: 2 }, crystal: { water: 8, earth: 2 },
        lv: 1, exp: 0, nextExp: 100, atkMult: 0.99, loyalty: 100, releaseGold: 0,
        hp: 107, maxHp: 107, mp: 11, maxMp: 11, agi: 9,
        basicAttack: { id: 'basic_attack', name: '攻擊', majorClass: 'physical', category: 'attack', subCategory: null, range: 'melee', type: 'sword', weaknessType: 'sword', targetSide: 'enemy', targetScope: 'single', defaultTarget: 'firstEnemy', mp: 0, hits: 1, mult: 1.0, durationTurns: 0, cooldownTurns: 0, chargeTurns: 0, actionPriority: 0, weight: 'normal' },
        skills: [
          { id: 'ps_guard', name: '護衛擋刀', mp: 0, type: 'none', weaknessType: 'none', majorClass: 'defense', category: 'protection', subCategory: null, range: 'none', targetSide: 'ally', targetScope: 'single', defaultTarget: 'owner', durationTurns: 1, cooldownTurns: 0, chargeTurns: 0, actionPriority: 3, weight: 'light', guardProfile: { protectedTarget: 'selectedAlly', defaultProtected: 'owner', interceptMajorClasses: ['physical'], interceptRanges: ['melee'], interceptScopes: ['single'], damageReductionMult: 0.6667, durationTurns: 1, multiHitPolicy: 'interceptAllUntilGuardDies' }, hits: 0, mult: 0, desc: '強化前排防禦，替玩家分攤大招傷害' },
          { id: 'ps_water', name: '寒冰吐息', mp: 2, type: 'water', weaknessType: 'water', majorClass: 'magic', category: 'attack', subCategory: null, range: 'ranged', targetSide: 'enemy', targetScope: 'single', defaultTarget: 'firstEnemy', durationTurns: 0, cooldownTurns: 0, chargeTurns: 0, actionPriority: 0, weight: 'normal', hits: 1, mult: 1.28, vfx: 'frost', desc: '水屬性吐息，可與玩家觸發合擊削盾' }
        ]
      }
    },
    {
      id: 'p2', name: '烏嚕 (戰斧)', codexDesc: '豪爽強悍的戰斧少女，專注集火破防目標與蓄力 BOSS，爆發力冠絕全隊。', jobId: 'axeman', isAI: true, memberType: 'ai', inParty: true, aiType: 'axeman', aiTag: '戰斧猛攻', aiStyle: 'axeman',
      baseStats: { vit: 33, str: 20, tgh: 22, spd: 24, mag: 7 },
      limitBreak: { stage: 1, maxStage: 5, bonusText: '斧擊爆發 +6%' },
      affinity: { lv: 2, exp: 45, nextExp: 100, maxLv: 10, title: '熱血戰友' },
      crystalId: 'fire5wind5', innateCrystal: { fire: 5, wind: 5 }, lv: 1, exp: 0, nextExp: 100, atkMult: 1.05,
      hp: 131, maxHp: 131, mp: 14, maxMp: 14, agi: 10, bp: 1, hasPet: false,
      skills: [
        { id: 's_qiankun', name: '乾坤一擲', mp: 3, type: 'axe', weaknessType: 'axe', majorClass: 'physical', category: 'attack', subCategory: null, range: 'ranged', targetSide: 'enemy', targetScope: 'single', defaultTarget: 'firstEnemy', durationTurns: 0, cooldownTurns: 0, chargeTurns: 0, actionPriority: 0, weight: 'normal', hits: 1, mult: 1.78, vfx: 'qiankun', desc: '招牌重斧爆發，專打破防目標' },
        { id: 's_earth', name: '大地重斧', mp: 2, type: 'earth', weaknessType: 'earth', majorClass: 'physical', category: 'attack', subCategory: null, range: 'melee', targetSide: 'enemy', targetScope: 'single', defaultTarget: 'firstEnemy', durationTurns: 0, cooldownTurns: 0, chargeTurns: 0, actionPriority: 0, weight: 'heavy', hits: 1, mult: 1.38, vfx: 'qiankun', desc: '附帶地屬性的裂地斬擊' },
        { id: 's_atk', name: '狂戰雙斧', mp: 0, type: 'axe', weaknessType: 'axe', majorClass: 'physical', category: 'attack', subCategory: null, range: 'melee', targetSide: 'enemy', targetScope: 'single', defaultTarget: 'firstEnemy', durationTurns: 0, cooldownTurns: 0, chargeTurns: 0, actionPriority: 0, weight: 'normal', hits: 2, mult: 0.72, vfx: 'slash_combo', desc: '0 MP 雙段斧擊削盾' }
      ],
      pet: {
        id: 'pet2', name: '殺人螳螂', codexDesc: '雙刃銳利的高速昆蟲系戰寵，擅長高傷斧系斬擊與追擊破防目標。', raceId: 'mantis',
        baseStats: { vit: 17, str: 21, tgh: 14, spd: 31, mag: 2 },
        innateCrystal: { wind: 7, earth: 3 }, crystal: { wind: 7, earth: 3 },
        lv: 1, exp: 0, nextExp: 100, atkMult: 1.0, loyalty: 100, releaseGold: 0,
        hp: 88, maxHp: 88, mp: 9, maxMp: 9, agi: 12,
        basicAttack: { id: 'basic_attack', name: '攻擊', majorClass: 'physical', category: 'attack', subCategory: null, range: 'melee', type: 'axe', weaknessType: 'axe', targetSide: 'enemy', targetScope: 'single', defaultTarget: 'firstEnemy', mp: 0, hits: 1, mult: 1.0, durationTurns: 0, cooldownTurns: 0, chargeTurns: 0, actionPriority: 0, weight: 'normal' },
        skills: [
          { id: 'ps_scythe', name: '鐮刀連斬', mp: 0, type: 'axe', weaknessType: 'axe', majorClass: 'physical', category: 'attack', subCategory: null, range: 'melee', targetSide: 'enemy', targetScope: 'single', defaultTarget: 'firstEnemy', durationTurns: 0, cooldownTurns: 0, chargeTurns: 0, actionPriority: 0, weight: 'normal', hits: 2, mult: 0.7, vfx: 'slash_combo', desc: '雙段斧系斬擊' },
          { id: 'ps_wind', name: '疾風切割', mp: 1, type: 'wind', weaknessType: 'wind', majorClass: 'magic', category: 'attack', subCategory: null, range: 'ranged', targetSide: 'enemy', targetScope: 'single', defaultTarget: 'firstEnemy', durationTurns: 0, cooldownTurns: 0, chargeTurns: 0, actionPriority: 0, weight: 'normal', hits: 1, mult: 1.22, vfx: 'wind_blade', desc: '風屬性切擊' }
        ]
      }
    },
    {
      id: 'p3', name: '托布 (魔法師)', codexDesc: '冷靜沉著的魔法師，能掃描敵群弱點並施展全體元素魔法迅速削盾。', jobId: 'mage', isAI: true, memberType: 'ai', inParty: true, aiType: 'mage', aiTag: '魔導解析', aiStyle: 'mage',
      baseStats: { vit: 20, str: 10, tgh: 15, spd: 21, mag: 35 },
      limitBreak: { stage: 0, maxStage: 5, bonusText: '元素魔傷 +5%' },
      affinity: { lv: 1, exp: 60, nextExp: 100, maxLv: 10, title: '默契夥伴' },
      crystalId: 'earth5water5', innateCrystal: { earth: 5, water: 5 }, lv: 1, exp: 0, nextExp: 100, atkMult: 1.04,
      hp: 96, maxHp: 96, mp: 29, maxMp: 29, agi: 10, bp: 1, hasPet: true,
      skills: [
        { id: 's_meteor', name: '超強隕石魔法', mp: 4, type: 'earth', weaknessType: 'earth', majorClass: 'magic', category: 'attack', subCategory: null, range: 'ranged', targetSide: 'enemy', targetScope: 'all', defaultTarget: 'firstEnemy', durationTurns: 0, cooldownTurns: 0, chargeTurns: 0, actionPriority: -2, weight: 'heavy', aoe: true, hits: 1, mult: 1.32, vfx: 'meteor', desc: '全體地屬性隕石轟炸' },
        { id: 's_frost', name: '超強冰凍魔法', mp: 3, type: 'water', weaknessType: 'water', majorClass: 'magic', category: 'attack', subCategory: null, range: 'ranged', targetSide: 'enemy', targetScope: 'all', defaultTarget: 'firstEnemy', durationTurns: 0, cooldownTurns: 0, chargeTurns: 0, actionPriority: -2, weight: 'heavy', aoe: true, hits: 1, mult: 1.28, vfx: 'frost', desc: '全體水屬性冰柱突刺' },
        { id: 's_wind', name: '強風真空刃', mp: 2, type: 'wind', weaknessType: 'wind', majorClass: 'magic', category: 'attack', subCategory: null, range: 'ranged', targetSide: 'enemy', targetScope: 'single', defaultTarget: 'firstEnemy', durationTurns: 0, cooldownTurns: 0, chargeTurns: 0, actionPriority: 0, weight: 'normal', hits: 2, mult: 0.86, vfx: 'wind_blade', desc: '單體 2 段風刃精準削盾' },
        { id: 's_staff', name: '魔杖敲擊', mp: 0, type: 'staff', weaknessType: 'staff', majorClass: 'physical', category: 'attack', subCategory: null, range: 'melee', targetSide: 'enemy', targetScope: 'single', defaultTarget: 'firstEnemy', durationTurns: 0, cooldownTurns: 0, chargeTurns: 0, actionPriority: 0, weight: 'normal', hits: 1, mult: 0.85, vfx: 'slash_combo', desc: '0 MP 杖系物理敲擊' }
      ],
      pet: {
        id: 'pet3', name: '綠翼使魔', codexDesc: '靈巧的風系魔寵，配合魔導士主人的節奏施放風刃與火球進行弱點協同。', raceId: 'imp',
        baseStats: { vit: 14, str: 19, tgh: 12, spd: 26, mag: 15 },
        innateCrystal: { wind: 6, water: 4 }, crystal: { wind: 6, water: 4 },
        lv: 1, exp: 0, nextExp: 100, atkMult: 0.91, loyalty: 100, releaseGold: 0,
        hp: 81, maxHp: 81, mp: 16, maxMp: 16, agi: 10,
        basicAttack: { id: 'basic_attack', name: '攻擊', majorClass: 'physical', category: 'attack', subCategory: null, range: 'ranged', type: 'wind', weaknessType: 'wind', targetSide: 'enemy', targetScope: 'single', defaultTarget: 'firstEnemy', mp: 0, hits: 1, mult: 1.0, durationTurns: 0, cooldownTurns: 0, chargeTurns: 0, actionPriority: 0, weight: 'normal' },
        skills: [
          { id: 'ps_sonic', name: '風之音波', mp: 0, type: 'wind', weaknessType: 'wind', majorClass: 'magic', category: 'attack', subCategory: null, range: 'ranged', targetSide: 'enemy', targetScope: 'single', defaultTarget: 'firstEnemy', durationTurns: 0, cooldownTurns: 0, chargeTurns: 0, actionPriority: 0, weight: 'normal', hits: 1, mult: 0.96, vfx: 'wind_blade', desc: '風屬性聲波攻擊' },
          { id: 'ps_ice', name: '冰箭協擊', mp: 1, type: 'water', weaknessType: 'water', majorClass: 'magic', category: 'attack', subCategory: null, range: 'ranged', targetSide: 'enemy', targetScope: 'single', defaultTarget: 'firstEnemy', durationTurns: 0, cooldownTurns: 0, chargeTurns: 0, actionPriority: 0, weight: 'normal', hits: 1, mult: 1.22, vfx: 'frost', desc: '水屬性冰箭協同合擊' }
        ]
      }
    },
    {
      id: 'p4', name: '蘭斯 (弓箭手)', codexDesc: '沉穩的弓箭手，兼具全體亂射破盾與隊伍治療支援，危急時優先穩住血線。', jobId: 'archer', isAI: true, memberType: 'ai', inParty: true, aiType: 'archer', aiTag: '弓箭援護', aiStyle: 'archer',
      baseStats: { vit: 22, str: 19, tgh: 15, spd: 32, mag: 25 },
      limitBreak: { stage: 1, maxStage: 5, bonusText: '全隊速度 +4%' },
      affinity: { lv: 2, exp: 20, nextExp: 100, maxLv: 10, title: '信賴守護' },
      crystalId: 'wind5earth5', innateCrystal: { wind: 5, earth: 5 }, lv: 1, exp: 0, nextExp: 100, atkMult: 0.98,
      hp: 105, maxHp: 105, mp: 24, maxMp: 24, agi: 12, bp: 1, hasPet: true,
      skills: [
        { id: 's_multishot', name: '亂射', mp: 3, type: 'bow', weaknessType: 'bow', majorClass: 'physical', category: 'attack', subCategory: null, range: 'ranged', targetSide: 'enemy', targetScope: 'all', defaultTarget: 'firstEnemy', durationTurns: 0, cooldownTurns: 0, chargeTurns: 0, actionPriority: -2, weight: 'heavy', aoe: true, hits: 2, mult: 0.72, vfx: 'multishot', desc: '全體 2 段箭雨掃射削盾' },
        { id: 's_heal', name: '超強補血魔法', mp: 3, type: 'none', weaknessType: 'none', majorClass: 'magic', category: 'heal', subCategory: null, range: 'ranged', targetSide: 'ally', targetScope: 'all', defaultTarget: 'lowestHpAlly', durationTurns: 0, cooldownTurns: 0, chargeTurns: 0, actionPriority: 0, weight: 'normal', aoe: true, hits: 1, mult: 1.0, vfx: 'heal', desc: '全隊人寵大幅恢復 HP' },
        { id: 's_bow', name: '精準狙擊', mp: 0, type: 'bow', weaknessType: 'bow', majorClass: 'physical', category: 'attack', subCategory: null, range: 'ranged', targetSide: 'enemy', targetScope: 'single', defaultTarget: 'firstEnemy', durationTurns: 0, cooldownTurns: 0, chargeTurns: 0, actionPriority: 0, weight: 'normal', hits: 1, mult: 1.05, vfx: 'multishot', desc: '0 MP 弓系單體狙擊' }
      ],
      pet: {
        id: 'pet4', name: '赤目石像鬼', codexDesc: '堅固的防禦型石像魔寵，善於地系反擊與關鍵時刻護衛主人。', raceId: 'gargoyle',
        baseStats: { vit: 25, str: 20, tgh: 25, spd: 19, mag: 5 },
        innateCrystal: { fire: 6, earth: 4 }, crystal: { fire: 6, earth: 4 },
        lv: 1, exp: 0, nextExp: 100, atkMult: 1.0, loyalty: 100, releaseGold: 0,
        hp: 112, maxHp: 112, mp: 12, maxMp: 12, agi: 9,
        basicAttack: { id: 'basic_attack', name: '攻擊', majorClass: 'physical', category: 'attack', subCategory: null, range: 'melee', type: 'axe', weaknessType: 'axe', targetSide: 'enemy', targetScope: 'single', defaultTarget: 'firstEnemy', mp: 0, hits: 1, mult: 1.0, durationTurns: 0, cooldownTurns: 0, chargeTurns: 0, actionPriority: 0, weight: 'normal' },
        skills: [
          { id: 'ps_fire', name: '赤炎吐息', mp: 1, type: 'fire', weaknessType: 'fire', majorClass: 'magic', category: 'attack', subCategory: null, range: 'ranged', targetSide: 'enemy', targetScope: 'single', defaultTarget: 'firstEnemy', durationTurns: 0, cooldownTurns: 0, chargeTurns: 0, actionPriority: 0, weight: 'normal', hits: 1, mult: 1.2, vfx: 'flame_slash', desc: '火屬性吐息攻擊' },
          { id: 'ps_stoneguard', name: '石翼守護', mp: 0, type: 'none', weaknessType: 'none', majorClass: 'defense', category: 'protection', subCategory: null, range: 'none', targetSide: 'ally', targetScope: 'single', defaultTarget: 'owner', durationTurns: 1, cooldownTurns: 0, chargeTurns: 0, actionPriority: 3, weight: 'light', guardProfile: { protectedTarget: 'selectedAlly', defaultProtected: 'owner', interceptMajorClasses: ['physical'], interceptRanges: ['melee'], interceptScopes: ['single'], damageReductionMult: 0.6667, durationTurns: 1, multiHitPolicy: 'interceptAllUntilGuardDies' }, hits: 0, mult: 0, desc: '展開石翼替主人擋下致命攻擊' }
        ]
      }
    }
  ],

  // 9. 雙探索區域 15×15 地圖與巡邏點／寶箱配置
  world: {
    gridSize: 15,
    tileSize: 2.0,
    zones: {
      desert: {
        name: '荒漠前哨營地',
        spawnGrid: [7, 12],
        bossGrid: [7, 2],
        portalReturnGrid: [6, 2],
        map: [
          [1,1,1,1,1,1,1,1,1,1,1,1,1,1,1],
          [1,1,1,0,0,2,2,6,2,2,0,0,1,1,1],
          [1,1,0,0,0,2,2,2,2,2,0,0,0,1,1],
          [1,0,0,4,0,0,0,2,0,0,0,4,0,0,1],
          [1,0,0,0,0,0,0,0,0,0,0,0,0,0,1],
          [1,0,4,0,0,1,0,0,0,1,0,0,4,0,1],
          [1,0,0,0,0,0,0,0,0,0,0,0,0,0,1],
          [1,0,3,3,0,0,0,4,0,0,0,0,0,0,1],
          [1,0,3,3,0,0,0,0,0,0,0,4,0,0,1],
          [1,0,0,0,0,2,2,2,2,2,0,0,0,0,1],
          [1,0,4,0,0,2,2,5,2,2,0,0,0,0,1],
          [1,0,0,0,0,2,2,2,2,2,0,4,0,0,1],
          [1,1,0,0,0,0,2,2,2,0,0,0,0,1,1],
          [1,1,1,0,0,0,0,0,0,0,0,0,1,1,1],
          [1,1,1,1,1,1,1,1,1,1,1,1,1,1,1]
        ],
        enemies: [
          { id: 'ow_patrol_1', name: '仙人掌巡邏隊', spriteId: 'e2', formationKey: 'patrol_cactus', scale: 1.52, isBoss: false, speed: 1.85, gridWaypoints: [[3, 4], [5, 8]] },
          { id: 'ow_patrol_2', name: '骸骨遺跡巡邏隊', spriteId: 'e3', formationKey: 'patrol_skeleton', scale: 1.62, isBoss: false, speed: 1.65, gridWaypoints: [[11, 5], [11, 9]] },
          { id: 'ow_boss', name: '荒漠狂暴沙魔 (BOSS)', spriteId: 'e1', formationKey: 'boss_sand', scale: 2.35, isBoss: true, speed: 0, gridWaypoints: [[7, 2]] }
        ],
        chests: [],
        buildings: [
          { id: 'bldg_desert_item_shop', name: '荒漠道具店', gridCol: 10, gridRow: 10, doorCol: 10, doorRow: 11, targetMapId: 'item_shop_interior' }
        ],
        villagePortal: {
          id: 'portal_desert_to_village',
          name: '沙風村村口小徑',
          gridCol: 4,
          gridRow: 11,
          targetMapId: 'village_200',
          targetX: 100,
          targetY: 111
        }
      },
      dungeon: {
        name: '幽暗地下遺跡',
        spawnGrid: [7, 12],
        bossGrid: [7, 2],
        portalReturnGrid: [7, 12],
        map: [
          [1,1,1,1,1,1,1,1,1,1,1,1,1,1,1],
          [1,1,1,1,2,2,2,2,2,2,2,1,1,1,1],
          [1,1,0,0,2,4,2,2,2,4,2,0,0,1,1],
          [1,0,0,0,2,2,2,2,2,2,2,0,0,0,1],
          [1,0,4,0,1,1,0,2,0,1,1,0,7,0,1],
          [1,0,0,0,0,0,0,2,0,0,0,0,0,0,1],
          [1,0,7,0,1,0,4,2,4,0,1,0,4,0,1],
          [1,0,0,0,1,0,0,2,0,0,1,0,0,0,1],
          [1,1,0,0,1,1,0,2,0,1,1,0,0,1,1],
          [1,0,0,0,0,0,0,2,0,0,0,0,0,0,1],
          [1,0,4,0,0,4,0,2,0,4,0,0,4,0,1],
          [1,0,0,0,0,0,0,2,0,0,0,0,0,0,1],
          [1,1,0,0,0,2,2,2,2,2,0,0,0,1,1],
          [1,1,1,1,1,2,2,6,2,2,1,1,1,1,1],
          [1,1,1,1,1,1,1,1,1,1,1,1,1,1,1]
        ],
        enemies: [
          { id: 'ow_dun_wraith', name: '暗影幽靈巡邏隊', spriteId: 'e4', formationKey: 'patrol_wraith', scale: 1.56, isBoss: false, speed: 2.05, gridWaypoints: [[3, 9], [5, 5]] },
          { id: 'ow_dun_golem', name: '古代石魔像巡邏隊', spriteId: 'e5', formationKey: 'patrol_golem', scale: 1.88, isBoss: false, speed: 1.35, gridWaypoints: [[11, 9], [11, 5]] },
          { id: 'ow_dun_boss', name: '遺跡暗黑法老 (BOSS)', spriteId: 'e6', formationKey: 'boss_pharaoh', scale: 2.45, isBoss: true, speed: 0, gridWaypoints: [[7, 2]] }
        ],
        chests: [
          {
            id: 'chest_west', col: 2, row: 6,
            rewards: { label: '💰 $180 ＋ 🃏 封印卡×2 ＋ 🌿 萬能淨化草×2', gold: 180, sealCards: 2, items: { herb: 2 } }
          },
          {
            id: 'chest_east', col: 12, row: 4,
            rewards: { label: '💰 $220 ＋ 🧪 生命藥水×2 ＋ 🥖 旅人麵包×2', gold: 220, sealCards: 0, items: { potion: 2, bread: 2 } }
          }
        ]
      }
    }
  },

  // 10. 戰鬥傷害、水晶倍率、經驗曲線、忠誠度/叛逆暴走 與捕獲率公式規則 (任務 1.2 集中管理)
  rules: {
    crystal: {
      minMult: 0.75,
      maxMult: 1.30,
      advantageScale: 0.35,
      hintThresholdPct: 12
    },
    capture: {
      baseRate: 15,
      hpLostBonusMax: 45,
      brokenBonus: 35,
      minRate: 5,
      maxRate: 95,
      highChanceThreshold: 70
    },
    exp: {
      maxLevel: 10,
      nextExpGrowth: 1.45,
      hpGrowth: 1.12,
      mpGrowth: 1.10,
      atkMultStep: 0.10,
      agiStep: 3,
      releaseLvBonusGold: 20
    },
    loyalty: {
      max: 100,
      victoryGain: 5,
      nonoThreshold: 85,
      nonoTriggerChance: 0.20,
      nonoDamageMult: 1.35,
      nonoBaseDmgMin: 27,
      nonoBaseDmgRand: 6.5
    },
    combat: {
      baseDmgMin: 15.5,
      baseDmgRand: 4,
      weakMult: 1.35,
      breakMult: 2.0,
      boostStepMult: 0.55,
      comboMult: 1.35,
      healBase: 20.5,
      healBoostStep: 0.45,
      healPetRatio: 0.8,
      petGuardChance: 0.20,
      petrifyPhysDefMult: 0.5,
      poisonMaxHpRatio: 0.10,
      confuseSelfActChance: 0.72,
      confuseBaseDmgMin: 14.5,
      confuseBaseDmgRand: 5.5,
      enemyBaseDmgMin: 51,
      enemyBaseDmgRand: 12.5,
      bossUltBaseDmgMin: 42,
      bossUltBaseDmgRand: 9,
      bossUltDefendMult: 0.55,
      bossUltPetBaseDmgMin: 33,
      bossUltPetBaseDmgRand: 7.5,
      bossUltPetGuardMult: 0.5,
      bossChargeHpRatio: 0.6,
      bossChargeTurnInterval: 3,
      bossChargeShieldCap: 5,
      maxBp: 5,
      maxBoostLevel: 3,
      bpGainWithPet: 1,
      bpGainSolo: 2
    },
    // B.2.1a：統一能力計算系統（原創自訂公式；人／寵／敵共用五圍→七衍生換算）
    battleCamera: {
      enabledDefault: true,
      commandZoomRatio: 0.22,
      commandPosBiasX: 0.24,
      commandPosBiasZ: 0.14,
      commandLookBiasX: 0.28,
      commandLookBiasZ: 0.15,
      targetZoomRatio: 0.16,
      targetCloseupZoom: 2.5,
      targetCloseupFillRatio: 0.56,
      targetCloseupElevRatio: 0.22,
      targetCloseupDesktopLookOffsetX: 0.16,
      targetCloseupDesktopLookOffsetY: -0.04,
      targetCloseupPortraitWidthFactor: 2.05,
      targetCloseupPortraitLookOffsetY: -0.14,
      targetOtherEnemyOpacity: 0.40,
      targetPartyOpacity: 0.70,
      targetOtherHudOpacity: 0.32,
      targetPosBiasX: 0.32,
      targetPosBiasZ: 0.16,
      targetLookBiasX: 0.38,
      targetLookBiasZ: 0.20,
      crowdEnemyThreshold: 5,
      crowdZoomScale: 0.42,
      crowdPanScale: 0.45,
      portraitZoomScale: 0.55,
      portraitPanScale: 0.55,
      portraitTargetLookOffsetY: -11.5,
      lerpPosAlpha: 0.10,
      lerpLookAlpha: 0.11,
      closeupLerpPosAlpha: 0.22,
      closeupLerpLookAlpha: 0.24
    },
    battleDescMarquee: {
      speedPxPerSec: 50,
      pauseStartMs: 1000,
      pauseEndMs: 1000
    },
    battleTransition: {
      swirlDurationMs: 740,
      blackHoldMs: 140,
      fadeOutMs: 220,
      reducedFadeInMs: 200,
      reducedHoldMs: 100,
      reducedFadeOutMs: 140,
      skipDebounceMs: 120,
      ringsNormal: 7,
      ringsLowQuality: 4,
      arcsPerRingNormal: 8,
      arcsPerRingLowQuality: 5,
      zoomInScale: 1.42,
      zoomInScaleLowQuality: 1.22,
      zoomInRotateDeg: 9.0,
      fadeOutZoomScale: 1.09,
      normalPrimaryColor: '#67d5ff',
      normalSecondaryColor: '#ffe082',
      normalBgTint: '#081326',
      bossPrimaryColor: '#ff4d4d',
      bossSecondaryColor: '#ff9e80',
      bossBgTint: '#24060a',
      entranceCameraPhases: {
        partyEndRatio: 0.28,
        enemyArriveRatio: 0.64,
        enemyEndRatio: 0.72,
        fadeOutZoomInFactor: 0.84,
        partyZoomDistDesktop: 7.4,
        partyHeightDesktop: 3.15,
        partyOffsetXDesktop: 1.15,
        partyZoomDistPortrait: 15.8,
        partyHeightPortrait: 4.8,
        enemyZoomDistDesktop: 9.2,
        enemyBossDistDesktop: 12.4,
        enemyCrowdDistDesktop: 11.6,
        enemyHeightDesktop: 3.55,
        enemyOffsetXDesktop: -1.35,
        enemyZoomDistPortrait: 17.5,
        enemyBossDistPortrait: 23.5,
        enemyCrowdDistPortrait: 24.5,
        enemyHeightPortrait: 5.2,
        panArcZDesktop: -1.5,
        panArcZPortrait: -2.4,
        lerpPosAlpha: 0.34,
        lerpLookAlpha: 0.38
      }
    },
    battleEntrance: {
      enabledDefault: true,
      normalDurationMs: 1750,
      bossDurationMs: 1750,
      partyOffsetX: 5.4,
      partyOffsetZ: 1.35,
      enemyOffsetX: -5.4,
      enemyOffsetZ: 0.45,
      staggerMs: 85,
      walkBobAmp: 0.14,
      bossCamPushZ: -1.45,
      bossCamPushY: -0.35,
      normalBannerText: '⚔️ 遭遇敵群！全員就位！',
      bossBannerText: '🔥 強敵現身！BOSS 戰開始！'
    },
    statSystem: {
      baseStatKeys: ['vit', 'str', 'tgh', 'spd', 'mag'],
      derivedStatKeys: ['maxHp', 'maxMp', 'atk', 'def', 'agi', 'mnd', 'rec'],
      baseOffset: {
        maxHp: 24,
        maxMp: 2,
        atk: 3,
        def: 2,
        agi: 3,
        mnd: 3.5,
        rec: 2
      },
      derivedCoefficients: {
        maxHp: { vit: 2.4, str: 0.4, tgh: 0.6, spd: 0.2, mag: 0.2 },
        maxMp: { vit: 0.1, str: 0, tgh: 0.1, spd: 0.1, mag: 0.6 },
        atk:   { vit: 0.1, str: 0.6, tgh: 0.1, spd: 0.1, mag: 0 },
        def:   { vit: 0.1, str: 0.1, tgh: 0.6, spd: 0.1, mag: 0 },
        agi:   { vit: 0.02, str: 0.02, tgh: 0.02, spd: 0.24, mag: 0.02 },
        mnd:   { vit: 0.05, str: 0, tgh: 0.1, spd: 0.05, mag: 0.45 },
        rec:   { vit: 0.4, str: 0.05, tgh: 0.15, spd: 0.05, mag: 0.2 }
      },
      atkMultConfig: {
        base: 1.0,
        refPower: 21.8,
        powerDivisor: 24,
        minMult: 0.5
      },
      allocPointScale: {
        vit: 2.5,
        str: 2.0,
        tgh: 2.0,
        spd: 2.0,
        mag: 3.0
      },
      jobGrowthRates: {
        swordsman: { vit: 3.5, str: 3.5, tgh: 2.5, spd: 2.0, mag: 1.5 },
        archer:    { vit: 2.5, str: 3.0, tgh: 2.0, spd: 4.0, mag: 2.0 },
        mage:      { vit: 2.0, str: 1.0, tgh: 2.0, spd: 2.5, mag: 5.0 },
        monk:      { vit: 3.5, str: 2.0, tgh: 2.5, spd: 2.0, mag: 4.0 },
        axeman:    { vit: 4.0, str: 4.5, tgh: 3.0, spd: 1.5, mag: 1.0 },
        traveler:  { vit: 2.5, str: 2.5, tgh: 2.5, spd: 2.5, mag: 2.5 }
      },
      petRaceGrowthRates: {
        lizard:    { vit: 3.0, str: 3.0, tgh: 2.5, spd: 2.0, mag: 1.0 },
        mantis:    { vit: 2.0, str: 3.5, tgh: 1.5, spd: 3.5, mag: 1.0 },
        imp:       { vit: 2.0, str: 1.5, tgh: 1.5, spd: 3.0, mag: 3.5 },
        gargoyle:  { vit: 3.5, str: 2.5, tgh: 3.5, spd: 1.5, mag: 1.5 },
        cactus:    { vit: 2.5, str: 3.0, tgh: 2.5, spd: 2.0, mag: 1.5 },
        skeleton:  { vit: 3.0, str: 3.0, tgh: 3.0, spd: 2.0, mag: 1.0 },
        wraith:    { vit: 2.5, str: 2.0, tgh: 2.0, spd: 3.5, mag: 3.0 },
        golem:     { vit: 4.0, str: 3.5, tgh: 4.0, spd: 1.0, mag: 1.0 },
        sand_boss: { vit: 4.5, str: 4.0, tgh: 3.5, spd: 2.0, mag: 2.5 },
        pharaoh:   { vit: 3.5, str: 3.0, tgh: 3.0, spd: 2.5, mag: 4.5 },
        default:   { vit: 2.5, str: 2.5, tgh: 2.5, spd: 2.0, mag: 2.0 }
      },
      petVarianceRange: { min: -2, max: 2 }
    }
  },

  // 11. 雙 BOSS 通關進度與榮譽結算純資料設定 (任務 2.2.1a / 2.2.1b)
  completion: {
    bosses: [
      { id: 'e1', name: '荒漠狂暴沙魔', shortName: '沙魔', zone: 'desert' },
      { id: 'e6', name: '遺跡暗黑法老', shortName: '法老', zone: 'dungeon' }
    ],
    scoring: {
      baseClearScore: 400,
      turnEfficiencyBase: 300,
      turnPenaltyPerTurn: 8,
      turnEfficiencyMin: 0,
      bestiarySeenPoint: 20,
      bestiaryCapturedPoint: 35,
      chestOpenedPoint: 60,
      capturedPetPoint: 25,
      capturedPetCap: 6
    },
    ranks: [
      {
        grade: 'S',
        minScore: 900,
        title: '傳說魔力旅人',
        badge: '🏆',
        comment: '以極高效率制霸荒漠與遺跡雙王，圖鑑與寵物收藏皆臻完美！'
      },
      {
        grade: 'A',
        minScore: 680,
        title: '遺跡征服者',
        badge: '🥇',
        comment: '穩健擊破雙區強敵，展現出卓越的戰術調度與冒險實力。'
      },
      {
        grade: 'B',
        minScore: 0,
        title: '荒漠開拓者',
        badge: '🥈',
        comment: '成功討伐荒漠與地下遺跡雙王！繼續探索收服寵物與寶箱可衝刺更高評價。'
      }
    ]
  },

  // 12. 任務 3.5.1 / B.2.1a：紙娃娃裝備目錄與初始配置（純 JSON；預留 crystal 水晶裝備欄與 schema）
  equipment: {
    slots: ['head', 'weapon', 'armor', 'accessory'],
    reservedSlots: ['crystal'],
    allSlots: ['head', 'weapon', 'armor', 'accessory', 'crystal'],
    crystalItemSchema: {
      id: 'string',
      name: 'string',
      slot: 'crystal',
      icon: 'string',
      elemBonus: { earth: 0, water: 0, fire: 0, wind: 0, light: 0, dark: 0 },
      bonus: { maxHp: 0, maxMp: 0, atk: 0, def: 0, agi: 0, mnd: 0, rec: 0, atkMult: 0 },
      desc: 'string'
    },
    catalog: {
      eq_head_band: { id: 'eq_head_band', name: '旅人頭巾', slot: 'head', icon: '🧢', bonus: { maxHp: 6, maxMp: 2, atkMult: 0, agi: 0 }, desc: '輕便耐磨的荒漠頭巾，小幅提升生命與魔力' },
      eq_head_helm: { id: 'eq_head_helm', name: '青銅騎士盔', slot: 'head', icon: '🪖', bonus: { maxHp: 14, maxMp: 0, atkMult: 0.02, agi: 0 }, desc: '堅固的青銅護盔，大幅強化前排生存力' },
      eq_wpn_iron: { id: 'eq_wpn_iron', name: '赤焰短劍', slot: 'weapon', icon: '🗡️', bonus: { maxHp: 0, maxMp: 0, atkMult: 0.08, agi: 0 }, desc: '旅人城鐵匠鍛造的短劍，均衡提升輸出表現' },
      eq_wpn_greatsword: { id: 'eq_wpn_greatsword', name: '沙暴重劍', slot: 'weapon', icon: '⚔️', bonus: { maxHp: 5, maxMp: 0, atkMult: 0.14, agi: 0 }, desc: '高傷害荒漠重劍，強化爆發斬擊威力' },
      eq_arm_leather: { id: 'eq_arm_leather', name: '荒漠輕皮甲', slot: 'armor', icon: '🦺', bonus: { maxHp: 11, maxMp: 1, atkMult: 0, agi: 0 }, desc: '透氣輕甲，兼顧生命與魔力防護' },
      eq_acc_charm: { id: 'eq_acc_charm', name: '精靈護符', slot: 'accessory', icon: '🧿', bonus: { maxHp: 4, maxMp: 4, atkMult: 0.03, agi: 0 }, desc: '蘊含精靈微光的護身符，強化魔力與全屬性' }
    },
    startingEquipped: {
      head: 'eq_head_band',
      weapon: 'eq_wpn_iron',
      armor: 'eq_arm_leather',
      accessory: null,
      crystal: null
    },
    startingBag: ['eq_head_helm', 'eq_wpn_greatsword', 'eq_acc_charm']
  },

  // 13. 任務 3.7.1：圖鑑 NPC 名冊（純 JSON）
  codexNpcs: [
    {
      id: 'npc_camp_alchemist',
      name: '營火鍊金師・巴爾',
      spriteType: 'elderA',
      palette: { hair: '#eceff1', outfit: '#c62828', skin: '#f5d0b5', accent: '#ffb300' },
      role: '營火補給與水晶鍛造',
      location: '荒漠前哨營地 (7, 10)',
      icon: '🔥',
      services: ['免費回復 HP', '補魔 $1/點', '更換 10 點元素水晶'],
      desc: '駐守在荒漠營火旁的老鍊金師，協助冒險者調整元素水晶配比與恢復體力。'
    },
    {
      id: 'npc_merchant_luna',
      name: '旅人商隊官・露娜',
      spriteType: 'woman',
      palette: { hair: '#5d4037', outfit: '#1e88e5', skin: '#ffdbb8', accent: '#ffe082' },
      role: '道具與封印卡商販',
      location: '荒漠前哨營地・營火市集',
      icon: '🎒',
      services: ['販售藥水／麵包／淨化草', '販售精靈盟約封印卡', '寵物肉乾餵食'],
      desc: '往返旅人城與荒漠前哨的補給商，總能在危機前備齊封印卡與續航藥水。'
    },
    {
      id: 'npc_gate_keeper',
      name: '遺跡守望者・卡爾',
      spriteType: 'man',
      palette: { hair: '#455a64', outfit: '#546e7a', skin: '#f1c29b', accent: '#90caf9' },
      role: '地下遺跡傳送石門引導',
      location: '荒漠北方石門 (7, 1)',
      icon: '🗿',
      services: ['開啟幽暗地下遺跡傳送', '提供雙 BOSS 弱點情報'],
      desc: '看守古代傳送石門的資深探險家，紀錄著沙魔與暗黑法老的行動規律。'
    }
  ],

  // 14. 任務 3.13：AI 旅伴職業作戰模式設定（純 JSON，零函式、零 Three.js 物件）
  aiProfiles: {
    defaults: {
      targetPriority: ['chargingBoss', 'focusOrder', 'broken', 'weakness', 'lowestShield', 'lowestHp'],
      healThreshold: 0,
      emergencyHealThreshold: 0,
      emergencyHealBoost: 0,
      mpReserveRatio: 0.20,
      bossMpReserveRatio: 0.05,
      allowDefend: true,
      defendOnChargingBossNoBreak: true,
      defendLowHpRatio: 0.30,
      sealProtection: {
        enabled: true,
        avoidAoeOnSealedTarget: true,
        fallbackAction: 'defend'
      },
      statusReaction: {
        mode: 'cautious',
        lowMpSkillMaxCost: 24,
        selfPreserveHpRatio: 0.65
      },
      boostRules: {
        onChargingBoss: 1,
        onBroken: 1,
        onMaxBp: 2,
        minBpForMaxSpend: 4,
        onAoeMinEnemies: 3,
        aoeBoost: 0
      },
      captainOrders: {
        focusRespectsEmergencyHeal: false,
        respectMaxBoostOrder: true
      },
      petSynergy: {
        matchMasterTarget: true,
        preferWeaknessSkill: true,
        onMasterSupport: 'guard',
        finishHpRatio: 0.38,
        guardOwnerHpRatio: 0.65,
        guardOnChargingBoss: false
      },
      personalityVariance: 0.10
    },
    axeman: {
      label: '戰斧',
      role: 'burst_dps',
      targetPriority: ['chargingBoss', 'broken', 'focusOrder', 'lowestHp', 'lowestShield'],
      healThreshold: 0,
      emergencyHealThreshold: 0,
      emergencyHealBoost: 0,
      mpReserveRatio: 0.10,
      bossMpReserveRatio: 0.0,
      allowDefend: false,
      defendOnChargingBossNoBreak: false,
      defendLowHpRatio: 0,
      sealProtection: {
        enabled: true,
        avoidAoeOnSealedTarget: true,
        fallbackAction: 'defend'
      },
      statusReaction: {
        mode: 'push_through',
        lowMpSkillMaxCost: 99,
        selfPreserveHpRatio: 0
      },
      boostRules: {
        onChargingBoss: 2,
        onBroken: 3,
        onMaxBp: 3,
        minBpForMaxSpend: 3,
        onAoeMinEnemies: 99,
        aoeBoost: 0
      },
      captainOrders: {
        focusRespectsEmergencyHeal: false,
        respectMaxBoostOrder: true
      },
      petSynergy: {
        matchMasterTarget: true,
        preferWeaknessSkill: true,
        onMasterSupport: 'finish',
        finishHpRatio: 0.45,
        guardOwnerHpRatio: 0,
        guardOnChargingBoss: false
      },
      personalityVariance: 0.12,
      barks: {
        breakBoss: '「BOSS 正在蓄力！看我用戰斧打斷牠！」',
        boostBroken: '「破防了！吃我滿 Boost 乾坤一擲！」',
        boostMax: '「熱血沸騰！全開 BP 砸下去！」',
        sealProtectSwitch: '「玩家要收服那隻？好，我先劈{target}！」',
        sealProtectHold: '「忍住不砍！玩家快丟封印卡，我先收斧防禦！」',
        statusPersist: '「這點異常算什麼！硬撐照樣雙斧砸向{target}！」',
        focusOrder: '「收到集火號令！目標{target}，雙斧全開！」',
        mpFallback: '「魔力見底，直接雙斧平砍照樣拆{target}！」',
        normal: '「鎖定{target}，雙重重斧連擊！」'
      }
    },
    mage: {
      label: '魔法師',
      role: 'weakness_breaker',
      targetPriority: ['chargingBoss', 'focusOrder', 'weakness', 'lowestShield', 'broken', 'lowestHp'],
      healThreshold: 0,
      emergencyHealThreshold: 0,
      emergencyHealBoost: 0,
      mpReserveRatio: 0.35,
      bossMpReserveRatio: 0.08,
      allowDefend: true,
      defendOnChargingBossNoBreak: true,
      defendLowHpRatio: 0.25,
      sealProtection: {
        enabled: true,
        avoidAoeOnSealedTarget: true,
        fallbackAction: 'defend'
      },
      statusReaction: {
        mode: 'low_mp',
        lowMpSkillMaxCost: 24,
        selfPreserveHpRatio: 0.30
      },
      boostRules: {
        onChargingBoss: 2,
        onBroken: 1,
        onMaxBp: 2,
        minBpForMaxSpend: 4,
        onAoeMinEnemies: 2,
        aoeBoost: 1
      },
      captainOrders: {
        focusRespectsEmergencyHeal: false,
        respectMaxBoostOrder: true
      },
      petSynergy: {
        matchMasterTarget: true,
        preferWeaknessSkill: true,
        onMasterSupport: 'finish',
        finishHpRatio: 0.35,
        guardOwnerHpRatio: 0.40,
        guardOnChargingBoss: false
      },
      personalityVariance: 0.08,
      barks: {
        breakBoss: '「偵測到毀滅蓄力！法術鎖定弱點削盾啟動！」',
        defendBoss: '「缺乏有效破盾屬性，先舉杖防禦減傷！」',
        sealProtectSwitch: '「避開玩家封印目標，改為法術打擊{target}！」',
        sealProtectHold: '「避免誤殺封印目標，本回合轉入防禦待機。」',
        statusLowMp: '「狀態受干擾，改用低耗魔{skill}維持節奏。」',
        focusOrder: '「依玩家號令鎖定{target}，使魔同步合擊！」',
        weaknessHit: '「弱點分析命中{target}，詠唱{skill}＋使魔合擊！」',
        aoeCover: '「複數魔物聚集，全體魔法覆蓋打擊！」',
        mpReserve: '「保留魔力餘量，先以魔杖牽制{target}。」',
        normal: '「目標{target}護盾最少，精準施放{skill}！」'
      }
    },
    archer: {
      label: '弓箭手',
      role: 'healer_support',
      targetPriority: ['chargingBoss', 'focusOrder', 'lowestShield', 'weakness', 'lowestHp'],
      healThreshold: 0.68,
      emergencyHealThreshold: 0.40,
      emergencyHealBoost: 1,
      mpReserveRatio: 0.25,
      bossMpReserveRatio: 0.05,
      allowDefend: true,
      defendOnChargingBossNoBreak: true,
      defendLowHpRatio: 0.32,
      sealProtection: {
        enabled: true,
        avoidAoeOnSealedTarget: true,
        fallbackAction: 'heal'
      },
      statusReaction: {
        mode: 'self_preserve',
        lowMpSkillMaxCost: 28,
        selfPreserveHpRatio: 0.72
      },
      boostRules: {
        onChargingBoss: 1,
        onBroken: 1,
        onMaxBp: 2,
        minBpForMaxSpend: 4,
        onAoeMinEnemies: 2,
        aoeBoost: 0
      },
      captainOrders: {
        focusRespectsEmergencyHeal: true,
        respectMaxBoostOrder: true
      },
      petSynergy: {
        matchMasterTarget: true,
        preferWeaknessSkill: true,
        onMasterSupport: 'guard',
        finishHpRatio: 0.30,
        guardOwnerHpRatio: 0.75,
        guardOnChargingBoss: true
      },
      personalityVariance: 0.08,
      barks: {
        emergencyHeal: '「{ally}血線危急！增幅詠唱超強補血！」',
        heal: '「{ally}撐住！立刻詠唱超強補血！」',
        breakBoss: '「箭雨支援破盾，別讓 BOSS 蓄力得逞！」',
        defendBoss: '「無法直接破盾，我先防禦並讓石像鬼護衛！」',
        sealProtectSwitch: '「避開封印目標，改為點射{target}掩護！」',
        sealProtectHold: '「保護玩家封印目標，我先防禦並由石像鬼待命！」',
        statusDistress: '「我中異常狀態了！玩家麻煩支援淨化，我先穩住防線！」',
        focusOrder: '「收到集火號令！支援射擊{target}！」',
        aoeShred: '「隊伍狀態良好，亂射覆蓋全場破盾！」',
        mpReserve: '「保留補血魔力，以精準弓箭牽制{target}！」',
        normal: '「精準鎖定{target}，支援隊伍推進！」'
      }
    }
  },

  // B.2.1b: 五大正式職業 + 旅人（無職）純資料層（不含就職/學技 UI，技能限制欄位預留至 B.2.3）
  jobs: {
    traveler: {
      id: 'traveler',
      name: '旅人',
      formal: false,
      roleDesc: '尚未就職的冒險旅人，五圍均衡成長，可前往酒館取得轉介信後於職業公會就職。',
      growthRates: { vit: 2.0, str: 2.0, tgh: 2.0, spd: 2.0, mag: 2.0 },
      allowedWeapons: ['sword', 'dagger', 'staff', 'bow', 'axe'],
      skillRestrictions: {
        maxTier: 1,
        allowedTypes: ['phys', 'guard', 'basic'],
        exclusivePoolId: null,
        notes: '旅人階段僅可使用基礎技能，正式技能池預留至 B.2.3 職業公會'
      }
    },
    swordsman: {
      id: 'swordsman',
      name: '劍士',
      formal: true,
      roleDesc: '攻守兼備的前衛近戰職業，擅長連擊破盾與穩定單體物理輸出。',
      growthRates: { vit: 2.8, str: 3.0, tgh: 2.5, spd: 2.4, mag: 1.0 },
      allowedWeapons: ['sword', 'greatsword', 'shield'],
      skillRestrictions: {
        maxTier: 3,
        allowedTypes: ['phys', 'fire', 'earth', 'guard'],
        exclusivePoolId: 'pool_swordsman',
        notes: '正式劍士技能上限與轉職階級預留至 B.2.3'
      }
    },
    archer: {
      id: 'archer',
      name: '弓箭手',
      formal: true,
      roleDesc: '高敏捷遠程物理與戰術支援職業，擅長全體亂射破盾與隊伍續航支援。',
      growthRates: { vit: 2.0, str: 2.6, tgh: 1.8, spd: 3.4, mag: 1.5 },
      allowedWeapons: ['bow', 'dagger'],
      skillRestrictions: {
        maxTier: 3,
        allowedTypes: ['phys', 'wind', 'heal', 'guard'],
        exclusivePoolId: 'pool_archer',
        notes: '正式弓箭手技能上限與轉職階級預留至 B.2.3'
      }
    },
    mage: {
      id: 'mage',
      name: '魔法師',
      formal: true,
      roleDesc: '高精神與高魔力的四元素法術專家，擅長針對敵方弱點進行單體與全體魔法爆發。',
      growthRates: { vit: 1.5, str: 1.0, tgh: 1.5, spd: 2.2, mag: 3.8 },
      allowedWeapons: ['staff', 'wand'],
      skillRestrictions: {
        maxTier: 3,
        allowedTypes: ['earth', 'water', 'fire', 'wind', 'guard'],
        exclusivePoolId: 'pool_mage',
        notes: '正式魔法師技能上限與轉職階級預留至 B.2.3'
      }
    },
    monk: {
      id: 'monk',
      name: '僧侶',
      formal: true,
      roleDesc: '補血＋光屬魔法攻擊＋普攻的聖職支援職業，兼具隊伍回復與光屬性破暗能力（技能內容預留至 B.2.3 職業公會）。',
      growthRates: { vit: 2.8, str: 1.8, tgh: 2.5, spd: 1.8, mag: 3.0 },
      allowedWeapons: ['staff', 'mace', 'robe'],
      skillRestrictions: {
        maxTier: 3,
        allowedTypes: ['heal', 'light', 'phys', 'guard'],
        exclusivePoolId: 'pool_monk',
        notes: '定位：補血＋光屬魔法攻擊＋普攻；具體技能內容待 B.2.3 公會實裝'
      }
    },
    axeman: {
      id: 'axeman',
      name: '戰斧',
      formal: true,
      roleDesc: '高體力、高力量與高防禦的重裝狂攻近戰，擅長單發重擊與蓄力強攻。',
      growthRates: { vit: 3.2, str: 3.6, tgh: 2.8, spd: 1.6, mag: 0.8 },
      allowedWeapons: ['axe', 'greataxe'],
      skillRestrictions: {
        maxTier: 3,
        allowedTypes: ['phys', 'earth', 'guard'],
        exclusivePoolId: 'pool_axeman',
        notes: '正式戰斧技能上限與轉職階級預留至 B.2.3'
      }
    }
  },

  // B.2.1b: 開局創角四步純資料配置（30 點加於 creationBaseStats 之上，均衡型 6/6/6/6/6 = 28/20/20/27/14）
  creation: {
    defaultName: '辛',
    maxNameLength: 10,
    noSaveNotice: '目前為原型測試版（無存檔功能），重新整理頁面後需重新進行創角。',
    creationBaseStats: { vit: 22, str: 14, tgh: 14, spd: 21, mag: 8 },
    statPointsTotal: 30,
    statMinPerAttr: 0,
    statMaxPerAttr: 15,
    statLabels: {
      vit: '體力',
      str: '力量',
      tgh: '強度',
      spd: '速度',
      mag: '魔法'
    },
    statPresets: [
      { id: 'balanced', name: '均衡型', desc: '全項 +6（對齊基準）', alloc: { vit: 6, str: 6, tgh: 6, spd: 6, mag: 6 } },
      { id: 'vanguard', name: '體攻型', desc: '高血高攻前衛', alloc: { vit: 12, str: 12, tgh: 4, spd: 2, mag: 0 } },
      { id: 'agile', name: '速攻型', desc: '先手搶攻配點', alloc: { vit: 4, str: 8, tgh: 2, spd: 14, mag: 2 } },
      { id: 'arcane', name: '魔導型', desc: '高魔高精神', alloc: { vit: 4, str: 0, tgh: 4, spd: 7, mag: 15 } }
    ],
    crystalPointsTotal: 10,
    crystalElements: ['earth', 'water', 'fire', 'wind'],
    crystalPresets: [
      { id: 'water_fire', name: '水5火5', alloc: { earth: 0, water: 5, fire: 5, wind: 0 } },
      { id: 'earth_water', name: '地5水5', alloc: { earth: 5, water: 5, fire: 0, wind: 0 } },
      { id: 'fire_wind', name: '火5風5', alloc: { earth: 0, water: 0, fire: 5, wind: 5 } },
      { id: 'wind_earth', name: '風5地5', alloc: { earth: 5, water: 0, fire: 0, wind: 5 } }
    ],
    appearanceOptions: {
      genders: [
        { id: 'male', label: '男性' },
        { id: 'female', label: '女性' }
      ],
      hairStyles: [
        { id: 'spiky', label: '刺蝟頭' },
        { id: 'short', label: '俐落短髮' },
        { id: 'long', label: '飄逸長髮' },
        { id: 'ponytail', label: '高馬尾' }
      ],
      hairColors: [
        { id: 'orange', label: '熾橘紅', hex: '#e06938' },
        { id: 'black', label: '墨夜黑', hex: '#2c3e50' },
        { id: 'gold', label: '晨曦金', hex: '#e8b931' },
        { id: 'blue', label: '蒼海藍', hex: '#3a7ca5' },
        { id: 'purple', label: '星塵紫', hex: '#8e5ea2' },
        { id: 'silver', label: '銀月白', hex: '#cfd8dc' }
      ],
      outfitColors: [
        { id: 'teal', label: '旅人蒼藍', hex: '#39748a' },
        { id: 'crimson', label: '緋紅披風', hex: '#a63a3a' },
        { id: 'emerald', label: '翡翠林衣', hex: '#2e7d5b' },
        { id: 'violet', label: '秘銀紫袍', hex: '#6c4f8c' },
        { id: 'desert', label: '沙漠金褐', hex: '#b58938' },
        { id: 'slate', label: '鐵灰行裝', hex: '#455a64' }
      ],
      skinColors: [
        { id: 'ivory', label: '象牙白', hex: '#ffdbb8' },
        { id: 'warm', label: '自然暖膚', hex: '#f0be92' },
        { id: 'tan', label: '陽光小麥', hex: '#d99b66' },
        { id: 'bronze', label: '古銅深膚', hex: '#a97142' }
      ]
    },
    defaultAppearance: {
      gender: 'male',
      hairStyle: 'spiky',
      hairColor: '#e06938',
      outfitColor: '#39748a',
      skinColor: '#ffdbb8'
    }
  },

  // B.2.2a: 地圖數據化與 300x300 分塊引擎定義（座標 x/y 由 1 起算，純 JSON）
  // 技能系統第 1 輪：敵方普通攻擊與 Boss 蓄力技行動資料（純 JSON；targetSide 為行動者視角，enemy = 玩家方；ailmentConfig 與 bestiary 一致；精英沿用原種族）
  enemyActions: {
    e2: {
      speciesId: 'e2',
      speciesName: '劇毒仙人掌怪',
      basic: {
        id: 'ea_cactus_needle', name: '毒針射擊',
        majorClass: 'physical', category: 'attack', subCategory: null,
        range: 'ranged', type: 'bow', weaknessType: 'bow',
        targetSide: 'enemy', targetScope: 'single', defaultTarget: 'firstEnemy',
        durationTurns: 0, cooldownTurns: 0, chargeTurns: 0, actionPriority: 0, weight: 'normal',
        ailmentConfig: { chance: 0.36, turns: 3, pool: [{ key: 'poison', weight: 1 }] }
      }
    },
    e3: {
      speciesId: 'e3',
      speciesName: '遺跡武裝骸骨',
      basic: {
        id: 'ea_skeleton_slash', name: '骨刃劈斬',
        majorClass: 'physical', category: 'attack', subCategory: null,
        range: 'melee', type: 'sword', weaknessType: 'sword',
        targetSide: 'enemy', targetScope: 'single', defaultTarget: 'firstEnemy',
        durationTurns: 0, cooldownTurns: 0, chargeTurns: 0, actionPriority: 0, weight: 'normal',
        ailmentConfig: { chance: 0.30, turns: 2, pool: [{ key: 'petrify', weight: 1 }] }
      }
    },
    e4: {
      speciesId: 'e4',
      speciesName: '暗影幽靈',
      basic: {
        id: 'ea_wraith_bolt', name: '幽冥咒矢',
        majorClass: 'magic', category: 'attack', subCategory: null,
        range: 'ranged', type: 'wind', weaknessType: 'wind',
        targetSide: 'enemy', targetScope: 'single', defaultTarget: 'firstEnemy',
        durationTurns: 0, cooldownTurns: 0, chargeTurns: 0, actionPriority: 0, weight: 'normal',
        ailmentConfig: { chance: 0.38, turns: 2, pool: [{ key: 'poison', weight: 0.6 }, { key: 'confuse', weight: 0.4 }] }
      }
    },
    e5: {
      speciesId: 'e5',
      speciesName: '古代石魔像',
      basic: {
        id: 'ea_golem_smash', name: '巨岩砸擊',
        majorClass: 'physical', category: 'attack', subCategory: null,
        range: 'melee', type: 'axe', weaknessType: 'axe',
        targetSide: 'enemy', targetScope: 'single', defaultTarget: 'firstEnemy',
        durationTurns: 0, cooldownTurns: 0, chargeTurns: 0, actionPriority: 0, weight: 'heavy',
        ailmentConfig: { chance: 0.34, turns: 2, pool: [{ key: 'petrify', weight: 1 }] }
      }
    },
    e1: {
      speciesId: 'e1',
      speciesName: '荒漠狂暴沙魔',
      basic: {
        id: 'ea_sand_slam', name: '沙魔重擊',
        majorClass: 'physical', category: 'attack', subCategory: null,
        range: 'melee', type: 'earth', weaknessType: 'earth',
        targetSide: 'enemy', targetScope: 'single', defaultTarget: 'firstEnemy',
        durationTurns: 0, cooldownTurns: 0, chargeTurns: 0, actionPriority: 0, weight: 'heavy',
        ailmentConfig: { chance: 0.28, turns: 2, pool: [{ key: 'confuse', weight: 1 }] }
      },
      charge: {
        id: 'ea_sand_storm', name: '荒漠毀滅沙暴',
        majorClass: 'magic', category: 'attack', subCategory: null,
        range: 'ranged', type: 'earth', weaknessType: 'earth',
        targetSide: 'enemy', targetScope: 'all', defaultTarget: 'firstEnemy',
        durationTurns: 0, cooldownTurns: 0, chargeTurns: 1, actionPriority: -2, weight: 'heavy',
        interruptible: true
      }
    },
    e6: {
      speciesId: 'e6',
      speciesName: '遺跡暗黑法老',
      basic: {
        id: 'ea_pharaoh_curse', name: '暗黑咒擊',
        majorClass: 'magic', category: 'attack', subCategory: null,
        range: 'ranged', type: 'dark', weaknessType: 'dark',
        targetSide: 'enemy', targetScope: 'single', defaultTarget: 'firstEnemy',
        durationTurns: 0, cooldownTurns: 0, chargeTurns: 0, actionPriority: 0, weight: 'normal',
        ailmentConfig: { chance: 0.35, turns: 2, pool: [{ key: 'confuse', weight: 0.6 }, { key: 'petrify', weight: 0.4 }] }
      },
      charge: {
        id: 'ea_pharaoh_doom', name: '暗黑法老滅世咒',
        majorClass: 'magic', category: 'attack', subCategory: null,
        range: 'ranged', type: 'dark', weaknessType: 'dark',
        targetSide: 'enemy', targetScope: 'all', defaultTarget: 'firstEnemy',
        durationTurns: 0, cooldownTurns: 0, chargeTurns: 1, actionPriority: -2, weight: 'heavy',
        interruptible: true
      }
    }
  },

  // B.2.2b: 隨機遇敵、1–6 隻站位表、總預算縮放、精英變色與大地圖生成設定（純 JSON）
  encounters: {
    countWeights: { 1: 10, 2: 25, 3: 40, 4: 20, 5: 5, 6: 0 },
    normalCountWeights: { 2: 25, 3: 40, 4: 20, 5: 5 },
    eliteSpawnChance: 0.10,
    ambushCount: 6,
    ambushEliteCount: 1,
    slots: {
      1: {
        scaleMult: 1.08,
        positions: [
          { pos: [-3.8, 0, -0.4], battlePosition: { row: 'front', col: 2 } }
        ]
      },
      2: {
        scaleMult: 1.0,
        positions: [
          { pos: [-3.6, 0, -1.8], battlePosition: { row: 'front', col: 1 } },
          { pos: [-2.8, 0, 1.0],  battlePosition: { row: 'front', col: 3 } }
        ]
      },
      3: {
        scaleMult: 1.0,
        positions: [
          { pos: [-3.7, 0, -2.0], battlePosition: { row: 'front', col: 1 } },
          { pos: [-2.7, 0, 1.2],  battlePosition: { row: 'front', col: 3 } },
          { pos: [-5.0, 0, -0.3], battlePosition: { row: 'back',  col: 2 } }
        ]
      },
      4: {
        scaleMult: 0.95,
        positions: [
          { pos: [-3.8, 0, -2.0], battlePosition: { row: 'front', col: 1 } },
          { pos: [-2.7, 0, 1.2],  battlePosition: { row: 'front', col: 3 } },
          { pos: [-5.4, 0, -2.2], battlePosition: { row: 'back',  col: 1 } },
          { pos: [-4.6, 0, 1.1],  battlePosition: { row: 'back',  col: 3 } }
        ]
      },
      5: {
        scaleMult: 0.9,
        positions: [
          { pos: [-4.0, 0, -2.4], battlePosition: { row: 'front', col: 1 } },
          { pos: [-3.2, 0, -0.1], battlePosition: { row: 'front', col: 2 } },
          { pos: [-2.4, 0, 2.2],  battlePosition: { row: 'front', col: 3 } },
          { pos: [-5.8, 0, -2.2], battlePosition: { row: 'back',  col: 1 } },
          { pos: [-4.9, 0, 1.7],  battlePosition: { row: 'back',  col: 3 } }
        ]
      },
      6: {
        scaleMult: 0.88,
        positions: [
          { pos: [-4.0, 0, -2.4], battlePosition: { row: 'front', col: 1 } },
          { pos: [-3.2, 0, -0.1], battlePosition: { row: 'front', col: 2 } },
          { pos: [-2.4, 0, 2.2],  battlePosition: { row: 'front', col: 3 } },
          { pos: [-6.0, 0, -2.7], battlePosition: { row: 'back',  col: 1 } },
          { pos: [-5.2, 0, -0.3], battlePosition: { row: 'back',  col: 2 } },
          { pos: [-4.4, 0, 2.2],  battlePosition: { row: 'back',  col: 3 } }
        ]
      }
    },
    scaling: {
      1: { hpMult: 3.4,  shieldMin: 10, shieldMax: 12, atkMult: 1.45, rewardTotalMult: 1.6 },
      2: { hpMult: 1.45, shieldMin: 7,  shieldMax: 7,  atkMult: 1.05, rewardTotalMult: 0.9 },
      3: { hpMult: 1.0,  shieldMin: 5,  shieldMax: 6,  atkMult: 1.0,  rewardTotalMult: 1.0 },
      4: { hpMult: 0.78, shieldMin: 4,  shieldMax: 4,  atkMult: 0.88, rewardTotalMult: 1.1 },
      5: { hpMult: 0.58, shieldMin: 3,  shieldMax: 3,  atkMult: 0.72, rewardTotalMult: 1.2 },
      6: { hpMult: 0.55, shieldMin: 3,  shieldMax: 3,  atkMult: 0.75, rewardTotalMult: 1.35 }
    },
    elite: {
      prefix: '',
      badge: '',
      cacheSuffix: '__elite',
      petVarianceRange: { min: 1, max: 2 },
      codexNote: '精英變色個體：與普通敵人同造型但呈現異色光澤（大地圖具金色光圈），體型略大且戰力較強。'
    },
    enemyTemplates: {
      e2: {
        spriteId: 'e2', templateKey: 'e2', raceId: 'cactus', lv: 1,
        baseStats: { vit: 22, str: 21, tgh: 18, spd: 27, mag: 8 },
        hpScale: 2.66, name: '劇毒仙人掌怪', isBoss: false,
        shield: 5, maxShield: 5, agi: 11, scale: 1.55,
        innateCrystal: { earth: 8, water: 2 }, crystal: { earth: 8, water: 2 },
        weaknesses: ['axe', 'fire', 'wind'], goldReward: 75, expReward: 55
      },
      e3: {
        spriteId: 'e3', templateKey: 'e3', raceId: 'skeleton', lv: 1,
        baseStats: { vit: 27, str: 22, tgh: 22, spd: 25, mag: 4 },
        hpScale: 2.36, name: '遺跡武裝骸骨', isBoss: false,
        shield: 6, maxShield: 6, agi: 11, scale: 1.65,
        innateCrystal: { water: 7, earth: 3 }, crystal: { water: 7, earth: 3 },
        weaknesses: ['sword', 'earth', 'staff'], goldReward: 85, expReward: 65
      },
      e4: {
        spriteId: 'e4', templateKey: 'e4', raceId: 'wraith', lv: 1,
        baseStats: { vit: 20, str: 22, tgh: 16, spd: 27, mag: 20 },
        hpScale: 2.75, name: '暗影幽靈', isBoss: false,
        shield: 5, maxShield: 5, agi: 11, scale: 1.58,
        innateCrystal: { wind: 6, water: 4 }, crystal: { wind: 6, water: 4 },
        weaknesses: ['fire', 'bow', 'sword'], goldReward: 105, expReward: 85
      },
      e5: {
        spriteId: 'e5', templateKey: 'e5', raceId: 'golem', lv: 1,
        baseStats: { vit: 34, str: 28, tgh: 30, spd: 12, mag: 4 },
        hpScale: 2.05, name: '古代石魔像', isBoss: false,
        shield: 6, maxShield: 6, agi: 8, scale: 1.88,
        innateCrystal: { earth: 9, fire: 1 }, crystal: { earth: 9, fire: 1 },
        weaknesses: ['axe', 'water', 'wind'], goldReward: 125, expReward: 95
      }
    },
    pools: {
      field: ['e2', 'e3'],
      cave: ['e4', 'e5'],
      stress_300: ['e2', 'e3', 'e4', 'e5'],
      cave_100:      ['e3', 'e4', 'e5', 'e2'],
      overworld_300: ['e2', 'e3', 'e4', 'e5']
    },
    spawnProfiles: {
      field: {
        minCount: 6, maxCount: 10, spawnRadius: 40, minSpawnDist: 12, despawnRadius: 55,
        safeZone: false, speed: 2.05, chaseRadius: 4.5, retreatChaseCooldown: 3.5
      },
      cave: {
        minCount: 10, maxCount: 14, spawnRadius: 40, minSpawnDist: 12, despawnRadius: 55,
        safeZone: false, speed: 2.2, chaseRadius: 4.8, retreatChaseCooldown: 3.5
      },
      town: {
        minCount: 0, maxCount: 0, spawnRadius: 40, minSpawnDist: 12, despawnRadius: 55,
        safeZone: true, speed: 0, chaseRadius: 0, retreatChaseCooldown: 0
      }
    }
  },

  maps: {
    coordBase: 1,
    targetSizes: {
      city: { width: 300, height: 300 },
      village: { width: 200, height: 200 },
      dungeon: { width: 100, height: 100 },
      interior: { width: 20, height: 20 }
    },
    tileTypes: {
      ground:     { id: 'ground',     label: '地面',   walkable: true,  height: 0.2,  color: '#9e8459', kind: 'ground' },
      ground_alt: { id: 'ground_alt', label: '沙草地', walkable: true,  height: 0.2,  color: '#8c744c', kind: 'ground' },
      road:       { id: 'road',       label: '主道路', walkable: true,  height: 0.22, color: '#bfa67a', kind: 'road' },
      water:      { id: 'water',      label: '水域',   walkable: false, height: 0.16, color: '#397b9c', kind: 'ground' },
      wall:       { id: 'wall',       label: '邊界牆', walkable: false, height: 1.5,  color: '#5a4a38', kind: 'wall' },
      obstacle:   { id: 'obstacle',   label: '岩障礙', walkable: false, height: 1.15, color: '#6b5e50', kind: 'obstacle' },
      deco:          { id: 'deco',          label: '裝飾物',   walkable: true,  height: 0.55, color: '#4d7c4a', kind: 'deco' },
      wood_floor:    { id: 'wood_floor',    label: '木質地板', walkable: true,  height: 0.1,  color: '#b08456', kind: 'ground' },
      wood_floor_alt:{ id: 'wood_floor_alt',label: '暖木地板', walkable: true,  height: 0.1,  color: '#9f754a', kind: 'ground' },
      carpet:        { id: 'carpet',        label: '店內紅毯', walkable: true,  height: 0.1,  color: '#9e3b33', kind: 'road' },
      interior_wall: { id: 'interior_wall', label: '室內牆壁', walkable: false, height: 1.85, color: '#5c4330', kind: 'wall' },
      counter:       { id: 'counter',       label: '木質櫃檯', walkable: false, height: 0.95, color: '#70482a', kind: 'counter' },
      shelf:         { id: 'shelf',         label: '道具貨架', walkable: false, height: 1.45, color: '#825937', kind: 'shelf' },
      door_mat:      { id: 'door_mat',      label: '出入口踏墊', walkable: true, height: 0.1, color: '#d9a441', kind: 'road' },
      plaza_stone:   { id: 'plaza_stone',   label: '廣場石磚',   walkable: true,  height: 0.18, color: '#cbb793', kind: 'road' },
      house_wall:    { id: 'house_wall',    label: '民居外牆',   walkable: false, height: 2.0,  color: '#9c6e44', kind: 'wall' },
      shop_wall:     { id: 'shop_wall',     label: '商店外牆',   walkable: false, height: 2.2,  color: '#b5563c', kind: 'wall' },
      farmland:      { id: 'farmland',      label: '農田',       walkable: true,  height: 0.16, color: '#6b5335', kind: 'ground' },
      crop:          { id: 'crop',          label: '農作物',     walkable: true,  height: 0.45, color: '#689f38', kind: 'deco' },
      fence:         { id: 'fence',         label: '木圍欄',     walkable: false, height: 0.75, color: '#795548', kind: 'counter' },
      well:          { id: 'well',          label: '石水井',     walkable: false, height: 1.05, color: '#607d8b', kind: 'obstacle' },
      cave_floor:    { id: 'cave_floor',    label: '洞窟岩地',   walkable: true,  height: 0.16, color: '#53586b', kind: 'ground' },
      cave_floor_alt:{ id: 'cave_floor_alt',label: '濕潤岩地',   walkable: true,  height: 0.16, color: '#474c5e', kind: 'ground' },
      cave_wall:     { id: 'cave_wall',     label: '洞窟岩壁',   walkable: false, height: 2.35, color: '#272a36', kind: 'wall' },
      cave_water:    { id: 'cave_water',    label: '地下水池',   walkable: false, height: 0.12, color: '#2b7a9e', kind: 'ground' },
      cave_crystal:  { id: 'cave_crystal',  label: '發光晶簇',   walkable: false, height: 1.05, color: '#4dd0e1', kind: 'deco' },
      grass:         { id: 'grass',         label: '草原',       walkable: true,  height: 0.18, color: '#6c9152', kind: 'ground' },
      grass_alt:     { id: 'grass_alt',     label: '野花草地',   walkable: true,  height: 0.18, color: '#5d8045', kind: 'ground' },
      tree:          { id: 'tree',          label: '樹林',       walkable: false, height: 1.65, color: '#2e5c34', kind: 'obstacle' },
      city_wall:     { id: 'city_wall',     label: '城牆',       walkable: false, height: 2.8,  color: '#7a756c', kind: 'wall' },
      city_stone:    { id: 'city_stone',    label: '大城石磚',   walkable: true,  height: 0.2,  color: '#c4bfb4', kind: 'road' },
      guild_wall:    { id: 'guild_wall',    label: '公會石牆',   walkable: false, height: 2.6,  color: '#455a64', kind: 'wall' },
      tavern_wall:   { id: 'tavern_wall',   label: '酒館木牆',   walkable: false, height: 2.3,  color: '#8d4f32', kind: 'wall' },
      dorm_wall:     { id: 'dorm_wall',     label: '宿舍磚牆',   walkable: false, height: 2.2,  color: '#6d5e72', kind: 'wall' },
      fountain:      { id: 'fountain',      label: '噴泉池',     walkable: false, height: 0.65, color: '#4fc3f7', kind: 'obstacle' },
      garden_flower: { id: 'garden_flower', label: '花圃',       walkable: true,  height: 0.35, color: '#e57373', kind: 'deco' }
    },
    definitions: {
      desert: {
        id: 'desert',
        name: '荒漠前哨營地',
        mode: 'static_compat',
        width: 15,
        height: 15,
        tileSize: 1.3,
        chunkSize: 32,
        loadRadiusChunks: 1,
        spawn: { x: 8, y: 12 },
        portals: [
          { id: 'to_dungeon', x: 8, y: 2, targetMap: 'dungeon', targetX: 8, targetY: 13, label: '幽暗地下遺跡' }
        ],
        anchors: []
      },
      dungeon: {
        id: 'dungeon',
        name: '幽暗地下遺跡',
        mode: 'static_compat',
        width: 15,
        height: 15,
        tileSize: 1.3,
        chunkSize: 32,
        loadRadiusChunks: 1,
        spawn: { x: 8, y: 13 },
        portals: [
          { id: 'to_desert', x: 8, y: 14, targetMap: 'desert', targetX: 8, targetY: 3, label: '荒漠前哨營地' }
        ],
        anchors: []
      },
      stress_300: {
        id: 'stress_300',
        name: '300×300 壓力測試地圖',
        mode: 'chunked',
        width: 300,
        height: 300,
        tileSize: 1.3,
        chunkSize: 32,
        loadRadiusChunks: 1,
        spawn: { x: 150, y: 150 },
        spawnProfile: 'field',
        encounterPool: 'stress_300',
        safeZone: false,
        procedural: {
          seed: 20261221,
          borderWidth: 1,
          obstacleChance: 0.025,
          decoChance: 0.055,
          altGroundChance: 0.28
        },
        portals: [
          { id: 'return_desert', x: 150, y: 150, targetMap: 'desert', targetX: 8, targetY: 12, label: '返回荒漠營地' }
        ],
        anchors: []
      },
      item_shop_interior: {
        id: 'item_shop_interior',
        name: '荒漠道具店',
        mode: 'interior',
        width: 20,
        height: 20,
        tileSize: 1.1,
        chunkSize: 32,
        loadRadiusChunks: 1,
        safeZone: true,
        spawnProfile: 'town',
        lighting: 'interior_warm',
        spawn: { x: 10, y: 18 },
        exitReturn: { zone: 'desert', gridCol: 10, gridRow: 11, facing: 1 },
        layout: {
          floorTile: 'wood_floor',
          floorAltTile: 'wood_floor_alt',
          wallTile: 'interior_wall',
          doorTiles: [[10, 20], [11, 20]],
          carpetRects: [
            { x1: 9, y1: 8, x2: 12, y2: 19 }
          ],
          counterRects: [
            { x1: 7, y1: 6, x2: 14, y2: 6 },
            { x1: 7, y1: 5, x2: 7, y2: 5 },
            { x1: 14, y1: 5, x2: 14, y2: 5 }
          ],
          shelfRects: [
            { x1: 3, y1: 4, x2: 4, y2: 9 },
            { x1: 3, y1: 12, x2: 4, y2: 16 },
            { x1: 17, y1: 4, x2: 18, y2: 9 },
            { x1: 17, y1: 12, x2: 18, y2: 16 },
            { x1: 8, y1: 2, x2: 13, y2: 2 }
          ],
          decoTiles: [[2, 18], [19, 18], [6, 3], [15, 3]]
        },
        portals: [
          { id: 'exit_to_desert', x: 10, y: 20, x2: 11, y2: 20, targetZone: 'desert', targetCol: 10, targetRow: 11, label: '離開道具店（返回荒漠營地）' }
        ],
        npcs: [
          {
            id: 'npc_item_shopkeeper',
            name: '道具店老闆・瑪莎',
            spriteType: 'woman',
            palette: { hair: '#6d4c41', outfit: '#c0392b', skin: '#ffdbb8', accent: '#fff3e0' },
            x: 10,
            y: 5,
            facing: 'south',
            interactionType: 'shop',
            shopId: 'desert_item_shop',
            dialog: [
              '歡迎光臨荒漠道具店！出門探險前先補齊藥水同封印卡吧。',
              '店內貨架都係剛運到嘅旅人補給，有需要隨時同我講！'
            ]
          }
        ],
        interactables: [
          { id: 'counter_shop', label: '櫃檯交易', x: 10, y: 7, radius: 2.4, type: 'shop', npcId: 'npc_item_shopkeeper', shopId: 'desert_item_shop' },
          { id: 'shelf_west', label: '藥水貨架', x: 5, y: 7, radius: 1.8, type: 'talk', name: '藥水貨架', dialog: ['架上整齊擺滿咗生命藥水同萬能淨化草，散發住淡淡草藥香。'] },
          { id: 'shelf_east', label: '封印卡展示櫃', x: 16, y: 7, radius: 1.8, type: 'talk', name: '封印卡展示櫃', dialog: ['玻璃櫃入面陳列住閃亮嘅魔物封印卡，去前面櫃檯就可以直接購買！'] }
        ],
        anchors: [
          { id: 'counter_center', x: 10, y: 6 },
          { id: 'door_entry', x: 10, y: 19 }
        ]
      },
      village_200: {
        id: 'village_200',
        name: '沙風村（200×200）',
        mode: 'chunked',
        layoutType: 'village',
        width: 200,
        height: 200,
        tileSize: 1.3,
        chunkSize: 32,
        loadRadiusChunks: 1,
        safeZone: true,
        spawnProfile: 'town',
        spawn: { x: 100, y: 111 },
        plazaCampfire: { x: 100, y: 100 },
        layout: {
          borderWidth: 2,
          plazaRect: { x1: 90, y1: 90, x2: 110, y2: 110 },
          mainRoads: [
            { x1: 98, y1: 3, x2: 102, y2: 198 },
            { x1: 3, y1: 98, x2: 198, y2: 102 }
          ],
          buildings: [
            { id: 'v_bldg_shop', name: '沙風村道具店', tile: 'shop_wall', x1: 84, y1: 92, x2: 89, y2: 95, doorX: 87, doorY: 96, targetMapId: 'village_item_shop' },
            { id: 'v_bldg_house_a', name: '旅人之家', tile: 'house_wall', x1: 111, y1: 92, x2: 116, y2: 95, doorX: 113, doorY: 96, targetMapId: 'village_house_a' },
            { id: 'v_bldg_house_b', name: '草藥師小屋', tile: 'house_wall', x1: 91, y1: 84, x2: 95, y2: 87, doorX: 93, doorY: 88, targetMapId: 'village_house_b' }
          ],
          wells: [[106, 97], [86, 106], [114, 106], [100, 74], [100, 128]],
          farmZones: [
            { x1: 14, y1: 24, x2: 36, y2: 86 },
            { x1: 14, y1: 114, x2: 36, y2: 176 },
            { x1: 164, y1: 24, x2: 186, y2: 86 },
            { x1: 164, y1: 114, x2: 186, y2: 176 }
          ],
          residentialZones: [
            { x1: 44, y1: 44, x2: 82, y2: 84 },
            { x1: 118, y1: 44, x2: 156, y2: 84 },
            { x1: 44, y1: 116, x2: 82, y2: 156 },
            { x1: 118, y1: 116, x2: 156, y2: 156 }
          ]
        },
        portals: [
          { id: 'v_south_to_desert', type: 'exit_to_zone', x: 100, y: 113, targetZone: 'desert', targetCol: 4, targetRow: 11, label: '南村口（返回荒漠營地）' },
          { id: 'v_north_to_cave', type: 'enter_chunk_map', x: 100, y: 86, targetMapId: 'cave_100', targetX: 50, targetY: 90, label: '北村口・進入【幽晶洞窟】' },
          { id: 'v_east_to_overworld', type: 'enter_chunk_map', x: 114, y: 100, targetMapId: 'overworld_300', targetX: 43, targetY: 150, label: '東村口・前往【廣闊野外 300×300】' },
          { id: 'v_enter_shop', type: 'enter_interior', x: 87, y: 96, targetMapId: 'village_item_shop', returnChunkMapId: 'village_200', returnX: 87, returnY: 97, label: '進入【沙風村道具店】' },
          { id: 'v_enter_house_a', type: 'enter_interior', x: 113, y: 96, targetMapId: 'village_house_a', returnChunkMapId: 'village_200', returnX: 113, returnY: 97, label: '進入【旅人之家】' },
          { id: 'v_enter_house_b', type: 'enter_interior', x: 93, y: 88, targetMapId: 'village_house_b', returnChunkMapId: 'village_200', returnX: 93, returnY: 89, label: '進入【草藥師小屋】' }
        ],
        npcs: [
          {
            id: 'npc_villager_elder',
            name: '村長・奧爾登',
            spriteType: 'elderA',
            palette: { hair: '#eceff1', outfit: '#3f51b5', skin: '#f5d0b5', accent: '#8d6e63' },
            x: 100,
            y: 96,
            facing: 'south',
            interactionType: 'talk',
            dialog: [
              '歡迎來到沙風村！這裡是沙漠與綠洲交界的安寧聚落，村內不會有魔物闖入。',
              '廣場西邊有道具店，東邊同北邊住咗幾戶熱心村民，旅途累了不妨四處逛逛。'
            ]
          },
          {
            id: 'npc_villager_scout',
            name: '巡邏隊員・凱恩',
            spriteType: 'man',
            palette: { hair: '#3e2723', outfit: '#2e7d32', skin: '#e8b88a', accent: '#5d4037' },
            x: 96,
            y: 102,
            facing: 'east',
            interactionType: 'talk',
            dialog: [
              '最近村外偶爾見到身上泛住金色微光的精英魔物，比平時棘手得多。',
              '不過聽聞如果能趁破防時用封印卡收服，牠們的天賦下限也比普通魔物高一截！'
            ]
          },
          {
            id: 'npc_villager_tamer',
            name: '見習馴獸師・米婭',
            spriteType: 'woman',
            palette: { hair: '#d87a2a', outfit: '#39748a', skin: '#ffe0c2', accent: '#fff8e1' },
            x: 104,
            y: 102,
            facing: 'west',
            interactionType: 'talk',
            dialog: [
              '封印魔物最重要的訣竅就是先打碎護盾再壓低血量，這樣成功率會大幅提升。',
              '出門前記得去西邊找老吉姆多備幾張魔物封印卡喔！'
            ]
          },
          {
            id: 'npc_villager_merchant',
            name: '行商・托馬斯',
            spriteType: 'man',
            palette: { hair: '#5d4037', outfit: '#b87333', skin: '#f2c6a0', accent: '#3e2723' },
            x: 95,
            y: 97,
            facing: 'south',
            interactionType: 'talk',
            dialog: [
              '荒漠營地嘅營火適合緊急休整，但想舒舒服服採購補給，始終係村裡道具店最齊全。',
              '聽講北方山路遲啲會修通往更廣闊嘅野外，到時商隊生意肯定更熱鬧！'
            ]
          },
          {
            id: 'npc_villager_child_a',
            name: '活潑男童・小豆',
            spriteType: 'childA',
            palette: { hair: '#4e342e', outfit: '#ef6c00', skin: '#ffdbb8', accent: '#37474f' },
            x: 98,
            y: 103,
            facing: 'south',
            interactionType: 'talk',
            dialog: [
              '哇！你係咪外地來嘅旅人？我大個仔都想帶住寵物去探險！',
              '聽講北面幽晶洞窟入面有好多發光晶石，不過村長唔俾我哋行過去。'
            ]
          },
          {
            id: 'npc_villager_child_b',
            name: '愛笑女童・小花',
            spriteType: 'childB',
            palette: { hair: '#6d3b2b', outfit: '#ec407a', skin: '#ffe0c2', accent: '#fff59d' },
            x: 102,
            y: 103,
            facing: 'south',
            interactionType: 'talk',
            dialog: [
              '我今日幫莉娜姐姐執咗好多草藥，佢獎勵咗我一粒蜂蜜糖！',
              '廣場中間個營火夜晚好暖，大家都會圍埋聽村長講古仔。'
            ]
          }
        ],
        interactables: [
          { id: 'v_plaza_well', label: '廣場古井', x: 106, y: 97, radius: 2.0, type: 'talk', name: '廣場古井', dialog: ['清涼的地下水映出藍天，係成條沙風村賴以維生嘅綠洲水源。'] }
        ],
        anchors: [
          { id: 'plaza_center', x: 100, y: 100 },
          { id: 'south_gate', x: 100, y: 113 },
          { id: 'north_gate_reserved', x: 100, y: 86 }
        ]
      },
      village_item_shop: {
        id: 'village_item_shop',
        templateId: 'item_shop_interior',
        name: '沙風村道具店',
        exitReturn: { chunkMapId: 'village_200', x: 87, y: 97, facing: 1 },
        portals: [
          { id: 'exit_to_village_shop', x: 10, y: 20, x2: 11, y2: 20, targetChunkMapId: 'village_200', targetX: 87, targetY: 97, label: '離開道具店（返回沙風村）' }
        ],
        npcs: [
          {
            id: 'npc_village_shopkeeper',
            name: '村莊店主・老吉姆',
            spriteType: 'elderA',
            palette: { hair: '#cfd8dc', outfit: '#6d4c41', skin: '#f0c4a0', accent: '#ffb300' },
            x: 10,
            y: 5,
            facing: 'south',
            interactionType: 'shop',
            shopId: 'village_item_shop',
            dialog: [
              '歡迎來到沙風村道具店！這裡貨源充足，旅人補給應有盡有。',
              '要補藥水、麵包定封印卡？儘管挑選！'
            ]
          }
        ],
        interactables: [
          { id: 'v_counter_shop', label: '櫃檯交易', x: 10, y: 7, radius: 2.4, type: 'shop', npcId: 'npc_village_shopkeeper', shopId: 'village_item_shop' },
          { id: 'v_shelf_west', label: '村莊雜貨架', x: 5, y: 7, radius: 1.8, type: 'talk', name: '村莊雜貨架', dialog: ['貨架上整齊碼放住沙風村特產乾糧同藥草瓶。'] }
        ]
      },
      village_house_a: {
        id: 'village_house_a',
        name: '旅人之家',
        mode: 'interior',
        width: 20,
        height: 20,
        tileSize: 1.1,
        chunkSize: 32,
        loadRadiusChunks: 1,
        safeZone: true,
        spawnProfile: 'town',
        lighting: 'interior_warm',
        spawn: { x: 10, y: 18 },
        exitReturn: { chunkMapId: 'village_200', x: 113, y: 97, facing: 1 },
        layout: {
          floorTile: 'wood_floor',
          floorAltTile: 'wood_floor_alt',
          wallTile: 'interior_wall',
          doorTiles: [[10, 20], [11, 20]],
          carpetRects: [{ x1: 8, y1: 9, x2: 13, y2: 14 }],
          counterRects: [{ x1: 9, y1: 11, x2: 12, y2: 12 }],
          shelfRects: [
            { x1: 3, y1: 3, x2: 6, y2: 4 },
            { x1: 15, y1: 3, x2: 18, y2: 4 },
            { x1: 3, y1: 14, x2: 4, y2: 17 }
          ],
          decoTiles: [[2, 18], [19, 18], [18, 15]]
        },
        portals: [
          { id: 'exit_house_a', x: 10, y: 20, x2: 11, y2: 20, targetChunkMapId: 'village_200', targetX: 113, targetY: 97, label: '離開旅人之家（返回沙風村）' }
        ],
        npcs: [
          {
            id: 'npc_house_a_hunter',
            name: '老獵人・巴魯',
            spriteType: 'elderA',
            palette: { hair: '#b0bec5', outfit: '#4e5d3a', skin: '#d9a070', accent: '#5d4037' },
            x: 10,
            y: 8,
            facing: 'south',
            interactionType: 'talk',
            dialog: [
              '年輕旅人，屋企簡陋啲唔好介意，隨便坐！',
              '我後生嗰陣成日去沙漠狩獵，記得遇到成群魔物伏擊時，優先集火破盾最穩陣。',
              '屋角書架放住我以前畫嘅魔物習性筆記，得閒可以睇下。'
            ]
          }
        ],
        interactables: [
          { id: 'house_a_books', label: '狩獵筆記架', x: 4, y: 5, radius: 1.9, type: 'talk', name: '狩獵筆記架', dialog: ['發黃嘅羊皮紙上記滿咗地、水、火、風元素相剋同光暗雙克心得。'] }
        ],
        anchors: [{ id: 'door_entry', x: 10, y: 19 }]
      },
      village_house_b: {
        id: 'village_house_b',
        name: '草藥師小屋',
        mode: 'interior',
        width: 20,
        height: 20,
        tileSize: 1.1,
        chunkSize: 32,
        loadRadiusChunks: 1,
        safeZone: true,
        spawnProfile: 'town',
        lighting: 'interior_warm',
        spawn: { x: 10, y: 18 },
        exitReturn: { chunkMapId: 'village_200', x: 93, y: 89, facing: 1 },
        layout: {
          floorTile: 'wood_floor',
          floorAltTile: 'wood_floor_alt',
          wallTile: 'interior_wall',
          doorTiles: [[10, 20], [11, 20]],
          carpetRects: [{ x1: 7, y1: 7, x2: 14, y2: 13 }],
          counterRects: [{ x1: 8, y1: 6, x2: 13, y2: 6 }],
          shelfRects: [
            { x1: 3, y1: 4, x2: 4, y2: 11 },
            { x1: 17, y1: 4, x2: 18, y2: 11 }
          ],
          decoTiles: [[3, 17], [18, 17], [6, 4], [15, 4]]
        },
        portals: [
          { id: 'exit_house_b', x: 10, y: 20, x2: 11, y2: 20, targetChunkMapId: 'village_200', targetX: 93, targetY: 89, label: '離開草藥師小屋（返回沙風村）' }
        ],
        npcs: [
          {
            id: 'npc_house_b_herbalist',
            name: '草藥師・莉娜',
            spriteType: 'woman',
            palette: { hair: '#3e5c3e', outfit: '#558b2f', skin: '#ffe0c2', accent: '#f5f5dc' },
            x: 11,
            y: 5,
            facing: 'south',
            interactionType: 'talk',
            dialog: [
              '唔好意思，屋企成陣草藥味，我啱啱曬好一批萬能淨化草。',
              '沙漠仙人掌怪嘅劇毒同法老嘅混亂好難纏，旅人出門一定要袋定幾束淨化草旁身！'
            ]
          }
        ],
        interactables: [
          { id: 'house_b_herbs', label: '乾草藥架', x: 5, y: 8, radius: 1.9, type: 'talk', name: '乾草藥架', dialog: ['木架上掛滿一束束翠綠乾燥草藥，香氣清新提神。'] }
        ],
        anchors: [{ id: 'door_entry', x: 10, y: 19 }]
      },
      cave_100: {
        id: 'cave_100',
        name: '幽晶洞窟（100×100）',
        mode: 'chunked',
        layoutType: 'cave',
        width: 100,
        height: 100,
        tileSize: 1.3,
        chunkSize: 32,
        loadRadiusChunks: 1,
        safeZone: false,
        spawnProfile: 'cave',
        encounterPool: 'cave_100',
        lighting: 'cave_dim',
        spawn: { x: 50, y: 90 },
        layout: {
          borderWidth: 3,
          chambers: [
            { x1: 44, y1: 82, x2: 56, y2: 94 },
            { x1: 47, y1: 62, x2: 53, y2: 83 },
            { x1: 34, y1: 58, x2: 53, y2: 64 },
            { x1: 34, y1: 36, x2: 40, y2: 62 },
            { x1: 34, y1: 36, x2: 64, y2: 42 },
            { x1: 47, y1: 18, x2: 53, y2: 42 },
            { x1: 42, y1: 8,  x2: 58, y2: 22 },
            { x1: 53, y1: 68, x2: 74, y2: 74 },
            { x1: 70, y1: 64, x2: 78, y2: 78 },
            { x1: 20, y1: 46, x2: 34, y2: 52 },
            { x1: 16, y1: 42, x2: 24, y2: 56 },
            { x1: 58, y1: 24, x2: 72, y2: 30 },
            { x1: 53, y1: 24, x2: 60, y2: 30 }
          ],
          waterPools: [
            { x1: 72, y1: 65, x2: 76, y2: 67 },
            { x1: 17, y1: 43, x2: 19, y2: 46 },
            { x1: 43, y1: 10, x2: 45, y2: 12 },
            { x1: 55, y1: 10, x2: 57, y2: 12 }
          ],
          crystals: [
            [45, 84], [55, 84], [46, 72], [54, 72],
            [35, 59], [35, 44], [62, 37], [44, 18], [56, 18],
            [71, 76], [77, 76], [17, 54], [23, 54], [70, 25]
          ],
          pillars: [
            [46, 87], [54, 87], [46, 15], [54, 15], [37, 48]
          ]
        },
        portals: [
          { id: 'cave_exit_to_village', type: 'enter_chunk_map', x: 50, y: 92, targetMapId: 'village_200', targetX: 100, targetY: 88, label: '離開幽晶洞窟（返回沙風村北口）' }
        ],
        gatherPoints: [
          { id: 'cave_gather_crystal_east', name: '幽藍晶簇', x: 74, y: 71, kind: 'crystal', reward: { gold: 45 }, color: '#4dd0e1' },
          { id: 'cave_gather_herb_west', name: '洞窟螢光草', x: 20, y: 49, kind: 'herb', reward: { itemId: 'herb', qty: 1, itemName: '萬能淨化草' }, color: '#69f0ae' },
          { id: 'cave_gather_crystal_ne', name: '回復晶露', x: 68, y: 27, kind: 'crystal', reward: { itemId: 'potion', qty: 1, itemName: '生命藥水' }, color: '#b388ff' }
        ],
        chests: [
          { id: 'cave_100_deep_chest', name: '洞窟深處古寶箱', x: 50, y: 12, reward: { gold: 120, sealCards: 2 } }
        ],
        npcs: [],
        interactables: [],
        anchors: [
          { id: 'cave_entrance', x: 50, y: 90 },
          { id: 'deep_boss_reserved', x: 50, y: 15 },
          { id: 'deep_chest', x: 50, y: 12 }
        ]
      },
      overworld_300: {
        id: 'overworld_300',
        name: '風沙草原野外（300×300）',
        mode: 'chunked',
        layoutType: 'overworld',
        width: 300,
        height: 300,
        tileSize: 1.3,
        chunkSize: 32,
        loadRadiusChunks: 1,
        safeZone: false,
        spawnProfile: 'field',
        encounterPool: 'overworld_300',
        spawn: { x: 43, y: 150 },
        layout: {
          borderWidth: 3,
          roadY: 150,
          roadHalfWidth: 2,
          roadXStart: 38,
          roadXEnd: 262,
          northBranchX: 150,
          northBranchYStart: 40,
          lakes: [
            { x1: 108, y1: 82, x2: 132, y2: 116 },
            { x1: 178, y1: 182, x2: 210, y2: 214 }
          ],
          forestZones: [
            { x1: 158, y1: 58, x2: 224, y2: 124 },
            { x1: 68, y1: 178, x2: 136, y2: 238 }
          ],
          desertEdgeX: 108
        },
        portals: [
          { id: 'ow_west_to_village', type: 'enter_chunk_map', x: 40, y: 150, targetMapId: 'village_200', targetX: 112, targetY: 100, label: '返回【沙風村】東村口' },
          { id: 'ow_east_to_city', type: 'enter_chunk_map', x: 260, y: 150, targetMapId: 'city_300', targetX: 150, targetY: 224, label: '進入【王都・風城（300×300）】南城門' },
          { id: 'ow_north_to_cave', type: 'enter_chunk_map', x: 150, y: 42, targetMapId: 'cave_100', targetX: 50, targetY: 90, label: '山路捷徑・進入【幽晶洞窟】' }
        ],
        gatherPoints: [
          { id: 'ow_gather_1', name: '草原野薄荷', x: 78, y: 147, kind: 'herb', reward: { itemId: 'herb', qty: 1, itemName: '萬能淨化草' }, color: '#69f0ae' },
          { id: 'ow_gather_2', name: '路邊沙晶礦', x: 116, y: 153, kind: 'crystal', reward: { gold: 40 }, color: '#4dd0e1' },
          { id: 'ow_gather_3', name: '湖畔露水草', x: 138, y: 112, kind: 'herb', reward: { itemId: 'potion', qty: 1, itemName: '生命藥水' }, color: '#81c784' },
          { id: 'ow_gather_4', name: '林間古錢袋', x: 184, y: 146, kind: 'crystal', reward: { gold: 55 }, color: '#ffd54f' },
          { id: 'ow_gather_5', name: '城郊回復花', x: 234, y: 153, kind: 'herb', reward: { itemId: 'potion', qty: 1, itemName: '生命藥水' }, color: '#b388ff' }
        ],
        chests: [],
        npcs: [],
        interactables: [],
        anchors: [
          { id: 'village_gate', x: 40, y: 150 },
          { id: 'crossroads', x: 150, y: 150 },
          { id: 'city_gate', x: 260, y: 150 },
          { id: 'cave_shortcut', x: 150, y: 42 }
        ]
      },
      city_300: {
        id: 'city_300',
        name: '王都・風城（300×300）',
        mode: 'chunked',
        layoutType: 'city',
        width: 300,
        height: 300,
        tileSize: 1.3,
        chunkSize: 32,
        loadRadiusChunks: 1,
        safeZone: true,
        spawnProfile: 'town',
        spawn: { x: 150, y: 224 },
        layout: {
          borderWidth: 3,
          wallRect: { x1: 70, y1: 70, x2: 230, y2: 230 },
          wallThickness: 3,
          gateSouth: { x1: 147, x2: 153 },
          plazaRect: { x1: 136, y1: 136, x2: 164, y2: 164 },
          fountainRect: { x1: 149, y1: 149, x2: 151, y2: 151 },
          mainRoads: [
            { x1: 147, y1: 74, x2: 153, y2: 232 },
            { x1: 74, y1: 147, x2: 226, y2: 153 }
          ],
          buildings: [
            { id: 'b_city_shop', x1: 126, y1: 156, x2: 136, y2: 164, doorX: 132, doorY: 164, tile: 'shop_wall' },
            { id: 'b_city_house_a', x1: 164, y1: 156, x2: 174, y2: 164, doorX: 168, doorY: 164, tile: 'house_wall' },
            { id: 'b_city_house_b', x1: 164, y1: 136, x2: 174, y2: 144, doorX: 168, doorY: 144, tile: 'house_wall' },
            { id: 'b_city_guild', x1: 124, y1: 126, x2: 138, y2: 138, doorX: 131, doorY: 138, tile: 'guild_wall' },
            { id: 'b_city_dorm', x1: 106, y1: 128, x2: 118, y2: 138, doorX: 112, doorY: 138, tile: 'dorm_wall' },
            { id: 'b_city_tavern', x1: 164, y1: 118, x2: 178, y2: 130, doorX: 171, doorY: 130, tile: 'tavern_wall' }
          ],
          gardenZones: [
            { x1: 184, y1: 86, x2: 218, y2: 136 },
            { x1: 84, y1: 166, x2: 116, y2: 214 }
          ]
        },
        portals: [
          { id: 'c_south_to_overworld', type: 'enter_chunk_map', x: 150, y: 229, targetMapId: 'overworld_300', targetX: 256, targetY: 150, label: '南城門・離開王都前往【野外】' },
          { id: 'c_enter_shop', type: 'enter_interior', x: 132, y: 164, targetMapId: 'city_item_shop', returnChunkMapId: 'city_300', returnX: 132, returnY: 166, label: '進入【王都風華道具店】' },
          { id: 'c_enter_house_a', type: 'enter_interior', x: 168, y: 164, targetMapId: 'city_house_a', returnChunkMapId: 'city_300', returnX: 168, returnY: 166, label: '進入【王都商賈宅邸】' },
          { id: 'c_enter_house_b', type: 'enter_interior', x: 168, y: 144, targetMapId: 'city_house_b', returnChunkMapId: 'city_300', returnX: 168, returnY: 146, label: '進入【旅人學舍民居】' },
          { id: 'c_reserved_guild', type: 'reserved_portal', x: 131, y: 138, label: '冒險者公會（籌備中）', message: '🏛️ 冒險者公會正在籌備中，將於 B.2.3 開放轉職與公會設施！' },
          { id: 'c_reserved_dorm', type: 'reserved_portal', x: 112, y: 138, label: '旅人宿舍（籌備中）', message: '🛏️ 旅人宿舍正在籌備中，將於 B.2.3 開放休息與寵物寄宿！' },
          { id: 'c_reserved_tavern', type: 'reserved_portal', x: 171, y: 130, label: '星光酒館（籌備中）', message: '🍺 星光酒館正在籌備中，將於 B.2.3 開放夥伴招募與情報！' }
        ],
        npcs: [
          {
            id: 'npc_city_guard', name: '城門衛兵・雷奧', spriteType: 'man',
            palette: { hair: '#37474f', outfit: '#3949ab', skin: '#ecc098', accent: '#ffd54f' },
            x: 148, y: 222, facing: 'south', interactionType: 'talk',
            dialog: ['歡迎來到王都・風城！城內為安全區，可以安心採購補給同逛街。', '一直向北行就到中央噴泉廣場，東西兩側係商業區同住宅區。']
          },
          {
            id: 'npc_city_scholar', name: '老學者・賽門', spriteType: 'elderA',
            palette: { hair: '#eceff1', outfit: '#5c4d7d', skin: '#f5d4bc', accent: '#d4af37' },
            x: 146, y: 152, facing: 'east', interactionType: 'talk',
            dialog: ['中央噴泉引自北方雪山融水，建城至今已經三百年了。', '西北邊嗰棟係籌備中嘅冒險者公會，好快就會對旅人開放！']
          },
          {
            id: 'npc_city_lady', name: '貴婦・海倫', spriteType: 'elderB',
            palette: { hair: '#cfd8dc', outfit: '#7b3f61', skin: '#ffdbb8', accent: '#f48fb1' },
            x: 154, y: 152, facing: 'west', interactionType: 'talk',
            dialog: ['呢度嘅噴泉風水好好，黃昏嚟散步特別寫意。', '如果你要去西面沙風村，記得喺道具店備足藥水。']
          },
          {
            id: 'npc_city_vendor', name: '花販・貝拉', spriteType: 'woman',
            palette: { hair: '#8d5524', outfit: '#e67e22', skin: '#ffe0c2', accent: '#fff8e1' },
            x: 154, y: 145, facing: 'south', interactionType: 'talk',
            dialog: ['新鮮摘嘅風城太陽花！東北角嘅花園區開得最靚喇！']
          },
          {
            id: 'npc_city_smith', name: '鐵匠・格倫', spriteType: 'man',
            palette: { hair: '#212121', outfit: '#6d4c41', skin: '#d9a070', accent: '#ff7043' },
            x: 144, y: 157, facing: 'south', interactionType: 'talk',
            dialog: ['我啲武器暫時未開張，但等公會起好，我一定第一個擺攤！']
          },
          {
            id: 'npc_city_kid_a', name: '跑腿小童・米奇', spriteType: 'childA',
            palette: { hair: '#5d4037', outfit: '#0288d1', skin: '#ffdbb8', accent: '#455a64' },
            x: 147, y: 144, facing: 'south', interactionType: 'talk',
            dialog: ['我每日都喺廣場幫商會送貨，大城真係大到行極都行唔完！']
          },
          {
            id: 'npc_city_kid_b', name: '小畫家・莉莉', spriteType: 'childB',
            palette: { hair: '#795548', outfit: '#26a69a', skin: '#ffe0c2', accent: '#ffe082' },
            x: 152, y: 157, facing: 'north', interactionType: 'talk',
            dialog: ['我好鍾意畫中央噴泉同飛過嘅白鴿，大個要畫遍全大陸！']
          },
          {
            id: 'npc_city_citizen_m', name: '市民・安東', spriteType: 'man',
            palette: { hair: '#4e342e', outfit: '#2e7d32', skin: '#f2c6a0', accent: '#8d6e63' },
            x: 150, y: 184, facing: 'south', interactionType: 'talk',
            dialog: ['由南城門行入來呢條主街好闊落，商隊馬車每日都會經過。']
          },
          {
            id: 'npc_city_citizen_w', name: '旅行詩人・菲奧娜', spriteType: 'woman',
            palette: { hair: '#3e2723', outfit: '#5e35b1', skin: '#ffdbb8', accent: '#ffd54f' },
            x: 145, y: 165, facing: 'east', interactionType: 'talk',
            dialog: ['星光酒館遲啲重開之後，我就要喺入面唱我寫嘅英雄歌謠！']
          }
        ],
        interactables: [],
        anchors: [
          { id: 'south_gate', x: 150, y: 229 },
          { id: 'plaza_center', x: 150, y: 150 },
          { id: 'guild_reserved', x: 131, y: 138 },
          { id: 'tavern_reserved', x: 171, y: 130 },
          { id: 'dorm_reserved', x: 112, y: 138 }
        ]
      },
      city_item_shop: {
        id: 'city_item_shop',
        templateId: 'item_shop_interior',
        name: '王都風華道具店',
        spawn: { x: 10, y: 18 },
        exitReturn: { chunkMapId: 'city_300', x: 132, y: 166 },
        portals: [
          { id: 'exit_city_shop', x: 10, y: 20, x2: 11, y2: 20, targetChunkMapId: 'city_300', targetX: 132, targetY: 166, label: '離開道具店（返回王都）' }
        ],
        npcs: [
          {
            id: 'npc_city_shopkeeper',
            name: '王都店長・艾蓮娜',
            spriteType: 'woman',
            palette: { hair: '#4a148c', outfit: '#1565c0', skin: '#ffdbb8', accent: '#ffd54f' },
            x: 10, y: 5, facing: 'south', interactionType: 'shop', shopId: 'village_item_shop',
            dialog: ['歡迎光臨王都風華道具店！旅人需要藥水、麵包定封印卡？', '本店同沙風村共用王國商會貨源，價錢公道童叟無欺！']
          }
        ]
      },
      city_house_a: {
        id: 'city_house_a',
        name: '王都商賈宅邸',
        mode: 'interior',
        width: 20,
        height: 20,
        tileSize: 1.1,
        chunkSize: 32,
        loadRadiusChunks: 1,
        safeZone: true,
        spawnProfile: 'town',
        lighting: 'interior_warm',
        spawn: { x: 10, y: 18 },
        exitReturn: { chunkMapId: 'city_300', x: 168, y: 166 },
        layout: {
          wallTile: 'interior_wall', floorTile: 'wood_floor', floorAltTile: 'wood_floor_alt',
          counterRects: [{ x1: 6, y1: 6, x2: 14, y2: 6 }],
          shelfRects: [{ x1: 3, y1: 3, x2: 5, y2: 3 }, { x1: 15, y1: 3, x2: 17, y2: 3 }],
          carpetRects: [{ x1: 8, y1: 8, x2: 12, y2: 16 }],
          doorTiles: [[10, 20], [11, 20]],
          decoTiles: [[3, 10], [17, 10]]
        },
        portals: [
          { id: 'exit_city_house_a', x: 10, y: 20, x2: 11, y2: 20, targetChunkMapId: 'city_300', targetX: 168, targetY: 166, label: '離開商賈宅邸（返回王都）' }
        ],
        npcs: [
          {
            id: 'npc_city_house_a_owner',
            name: '商會長・亨利',
            spriteType: 'elderA',
            palette: { hair: '#b0bec5', outfit: '#283593', skin: '#f5d0b5', accent: '#ffb300' },
            x: 10, y: 8, facing: 'south', interactionType: 'talk',
            dialog: ['能穿過風沙草原嚟到王都，你哋果然係實力唔錯嘅旅人。', '等日後商隊全面通車，王都嘅交易所就會更加繁榮。']
          }
        ],
        interactables: []
      },
      city_house_b: {
        id: 'city_house_b',
        name: '旅人學舍民居',
        mode: 'interior',
        width: 20,
        height: 20,
        tileSize: 1.1,
        chunkSize: 32,
        loadRadiusChunks: 1,
        safeZone: true,
        spawnProfile: 'town',
        lighting: 'interior_warm',
        spawn: { x: 10, y: 18 },
        exitReturn: { chunkMapId: 'city_300', x: 168, y: 146 },
        layout: {
          wallTile: 'interior_wall', floorTile: 'wood_floor', floorAltTile: 'wood_floor_alt',
          counterRects: [{ x1: 7, y1: 6, x2: 13, y2: 6 }],
          shelfRects: [{ x1: 3, y1: 3, x2: 7, y2: 3 }, { x1: 13, y1: 3, x2: 17, y2: 3 }],
          carpetRects: [{ x1: 9, y1: 9, x2: 11, y2: 16 }],
          doorTiles: [[10, 20], [11, 20]],
          decoTiles: [[4, 14], [16, 14]]
        },
        portals: [
          { id: 'exit_city_house_b', x: 10, y: 20, x2: 11, y2: 20, targetChunkMapId: 'city_300', targetX: 168, targetY: 146, label: '離開旅人學舍（返回王都）' }
        ],
        npcs: [
          {
            id: 'npc_city_house_b_owner',
            name: '紀錄官・克拉拉',
            spriteType: 'elderB',
            palette: { hair: '#cfd8dc', outfit: '#2e7d32', skin: '#ffdbb8', accent: '#ffe082' },
            x: 10, y: 8, facing: 'south', interactionType: 'talk',
            dialog: ['我喺度記錄每位冒險者走過嘅城鎮同洞窟。', '沙風村、幽晶洞窟同王都・風城嘅主路已經全部貫通喇！']
          }
        ],
        interactables: []
      }
    }
  }
};

// 掛載至全域方便開發除錯或直接 JSON.stringify(GAME_DATA) 匯出為 Sprint 5 外部設定檔
// 任務 1.2 第 4 步：純資料層 JSON 序列化驗證工具 (確保零函式、零 Three.js 執行期物件混雜)
export function verifyGameDataPurity(data = GAME_DATA) {
  const issues = [];
  const seen = new WeakSet();
  const walk = (val, path) => {
    if (val === null) return;
    const t = typeof val;
    if (t === 'function') {
      issues.push(`發現函式: ${path}`);
      return;
    }
    if (t === 'undefined' || t === 'symbol' || t === 'bigint') {
      issues.push(`發現非 JSON 型別 (${t}): ${path}`);
      return;
    }
    if (t === 'number' && !Number.isFinite(val)) {
      issues.push(`發現非有限數值 (${val}): ${path}`);
      return;
    }
    if (t === 'object') {
      if (seen.has(val)) {
        issues.push(`發現循環參照: ${path}`);
        return;
      }
      seen.add(val);
      if (val.isObject3D || val.isTexture || val.isMaterial || val.isVector3) {
        issues.push(`發現 Three.js 物件: ${path}`);
        return;
      }
      if (Array.isArray(val)) {
        val.forEach((item, idx) => walk(item, `${path}[${idx}]`));
      } else {
        Object.keys(val).forEach(k => walk(val[k], `${path}.${k}`));
      }
    }
  };
  walk(data, 'GAME_DATA');
  let serialized = '';
  try {
    serialized = JSON.stringify(data);
    JSON.parse(serialized);
  } catch (err) {
    issues.push(`JSON.stringify 失敗: ${err.message}`);
  }
  return {
    valid: issues.length === 0,
    topLevelKeys: Object.keys(data),
    byteLength: serialized.length,
    issues
  };
}
// 唯讀別名常數（統一指向 GAME_DATA，確保單一事實來源）
export const CRYSTAL_CATALOG = GAME_DATA.crystals.catalog;
export const CRYSTAL_COUNTERS = GAME_DATA.crystals.counters;
export const ITEM_CATALOG = GAME_DATA.items;
export const STATUS_META = GAME_DATA.statuses;
export const BESTIARY_CATALOG = GAME_DATA.bestiary;
export const ENEMY_FORMATIONS = GAME_DATA.formations;
export const CAPTURED_MONSTER_TEMPLATES = GAME_DATA.capturedPets;
export const PARTY_TEMPLATE = GAME_DATA.party;
export const OW_GRID_SIZE = GAME_DATA.world.gridSize;
export const OW_TILE_SIZE = GAME_DATA.world.tileSize;
export const OVERWORLD_MAP = GAME_DATA.world.zones.desert.map;
export const DUNGEON_MAP = GAME_DATA.world.zones.dungeon.map;
