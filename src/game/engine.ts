import {
  ACHIEVEMENTS,
  BASE_STORAGE,
  BUILDING_MAP,
  BUILDINGS,
  CITIZEN_FOOD_COST,
  DAILY_TEMPLATES,
  EPOCHS,
  FACTION_MAP,
  FACTIONS,
  FOOD_PER_CITIZEN_SEC,
  GIFT_COOLDOWN_MS,
  JOB_MAP,
  JOBS,
  MAX_CHRONICLE,
  POWER_UP_MAP,
  RESOURCES,
  SCHEMA_VERSION,
  STAGES,
  TECH_MAP,
  TREATY_META,
  UNIT_MAP,
  UNITS,
} from './catalog';
import { getUtcDateKey, sanitizeEmpireName } from './format';
import type {
  ActiveBattle,
  AfkReport,
  BasicResourceKey,
  BuildingId,
  CaravanOffer,
  ChronicleEntry,
  DailyChallenge,
  DailyGoalType,
  EmpireState,
  FactionId,
  FactionState,
  GlobalModifiers,
  JobId,
  PartialCost,
  PowerUpId,
  RateSummary,
  ResourceKey,
  ShopState,
  SimEvent,
  StepMode,
  TaxMode,
  TreatyType,
  UnitId,
} from './types';

function emptyResources(): Record<ResourceKey, number> {
  return {
    food: 0,
    wood: 0,
    stone: 0,
    skins: 0,
    herbs: 0,
    ore: 0,
    leather: 0,
    metal: 0,
    piety: 0,
    knowledge: 0,
    gold: 0,
    shards: 0,
  };
}

function emptyBuildings(): Record<BuildingId, number> {
  return Object.fromEntries(BUILDINGS.map((b) => [b.id, 0])) as Record<BuildingId, number>;
}

function emptyJobs(): Record<JobId, number> {
  return Object.fromEntries(JOBS.map((j) => [j.id, 0])) as Record<JobId, number>;
}

function emptyArmy(): Record<UnitId, number> {
  return Object.fromEntries(UNITS.map((u) => [u.id, 0])) as Record<UnitId, number>;
}

export function buildDailyChallenges(dateKey: string): DailyChallenge[] {
  let hash = 2166136261;
  for (let i = 0; i < dateKey.length; i++) {
    hash ^= dateKey.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const pool = [...DAILY_TEMPLATES];
  const picked: DailyChallenge[] = [];
  for (let i = 0; i < 3 && pool.length > 0; i++) {
    const idx = Math.abs(hash + i * 7919) % pool.length;
    const tpl = pool.splice(idx, 1)[0];
    picked.push({ ...tpl, progress: 0, claimed: false });
  }
  return picked;
}

export function generateCaravanOffer(epoch: number, nowMs: number, rng: () => number = Math.random): CaravanOffer {
  const scale = Math.pow(1.75, epoch - 1);
  const traders = ['Dune Caravan', 'River Barge', 'Iron Peddlers', 'Sunroad Convoy'];
  const recipes: Array<{ giveKey: ResourceKey; giveBase: number; receiveKey: ResourceKey; recBase: number }> = [
    { giveKey: 'wood', giveBase: 55, receiveKey: 'gold', recBase: 26 },
    { giveKey: 'stone', giveBase: 50, receiveKey: 'gold', recBase: 28 },
    { giveKey: 'food', giveBase: 70, receiveKey: 'gold', recBase: 24 },
    { giveKey: 'skins', giveBase: 10, receiveKey: 'gold', recBase: 30 },
    { giveKey: 'gold', giveBase: 35, receiveKey: 'knowledge', recBase: 28 },
    { giveKey: 'gold', giveBase: 40, receiveKey: 'ore', recBase: 16 },
  ];
  const pick = recipes[Math.floor(rng() * recipes.length) % recipes.length];
  const traderName = traders[Math.floor(rng() * traders.length) % traders.length];
  return {
    active: true,
    traderName,
    expiresAt: nowMs + 75_000,
    nextArrivalAt: nowMs + 115_000,
    giveKey: pick.giveKey,
    giveAmount: Math.max(5, Math.round(pick.giveBase * scale)),
    receiveKey: pick.receiveKey,
    receiveAmount: Math.max(5, Math.round(pick.recBase * scale)),
  };
}

export function createInitialState(
  nowMs: number = Date.now(),
  empireName = 'Aurelia',
  carry?: {
    ascensions: number;
    shards: number;
    shop: ShopState;
    achievements: string[];
    claimedAchievements: string[];
    totalClears: number;
    fastestClearSec: number;
    dailyScore: number;
  }
): EmpireState {
  const ascensions = carry?.ascensions ?? 0;
  const totalClears = carry?.totalClears ?? 0;
  const legacyMultiplier = Number((1 + ascensions * 0.35 + totalClears * 0.5).toFixed(2));
  const dateKey = getUtcDateKey(nowMs);
  const buildings = emptyBuildings();
  buildings.tent = 2;
  const jobs = emptyJobs();
  jobs.farmer = 2;
  jobs.woodcutter = 1;
  const resources = emptyResources();
  resources.food = 30;
  resources.wood = 22;
  resources.stone = 10;
  resources.gold = 15;
  resources.shards = carry?.shards ?? 2;

  const factions = Object.fromEntries(
    FACTIONS.map((f): [FactionId, FactionState] => [
      f.id,
      {
        standing: f.startingStanding,
        treaties: { nap: false, trade: false, research: false, alliance: false },
        lastGiftAt: 0,
      },
    ])
  ) as Record<FactionId, FactionState>;

  const startEntry: ChronicleEntry = {
    id: `c_${nowMs}_0`,
    at: nowMs,
    text:
      ascensions > 0
        ? `Cycle ${ascensions + 1} dawns for ${sanitizeEmpireName(empireName)} (${legacyMultiplier}× legacy).`
        : `${sanitizeEmpireName(empireName)} lights its first hearth along the river valley.`,
    tone: 'neutral',
  };

  return {
    schemaVersion: SCHEMA_VERSION,
    empireName: sanitizeEmpireName(empireName),
    epoch: 1,
    startedAt: Math.floor(nowMs),
    lastActiveAt: Math.floor(nowMs),
    ascensions,
    legacyMultiplier,
    endlessMode: false,
    resources,
    population: 4,
    idle: 1,
    land: 48,
    usedLand: 2,
    morale: 76,
    corpses: 0,
    taxMode: 'balanced',
    buildings,
    jobs,
    techs: [],
    doctrines: {},
    shop: carry?.shop ?? {
      offlineRateLevel: 0,
      offlineCapLevel: 0,
      gatherBoostLevel: 0,
      astralAegisCharges: 2,
    },
    factions,
    caravan: generateCaravanOffer(1, nowMs, () => 0),
    doom: 0,
    army: emptyArmy(),
    clearedStages: [],
    victory: {
      bossCleared: false,
      totalClears,
      fastestClearSec: carry?.fastestClearSec ?? 0,
      lastClearDurationSec: 0,
      totalCasualties: 0,
    },
    achievements: carry?.achievements ?? [],
    claimedAchievements: carry?.claimedAchievements ?? [],
    daily: {
      dateKey,
      challenges: buildDailyChallenges(dateKey),
      dailyScore: carry?.dailyScore ?? 0,
    },
    chronicle: [startEntry],
    activeEdicts: {
      harvestFestivalUntil: 0,
    },
    totalClicks: 0,
    totalBattlesWon: 0,
  };
}

function appendChronicle(state: EmpireState, text: string, tone: ChronicleEntry['tone'], at: number): ChronicleEntry[] {
  const entry: ChronicleEntry = {
    id: `c_${Math.floor(at)}_${Math.random().toString(36).slice(2, 6)}`,
    at: Math.floor(at),
    text: text.slice(0, 140),
    tone,
  };
  return [entry, ...state.chronicle].slice(0, MAX_CHRONICLE);
}

function bumpDaily(state: EmpireState, type: DailyGoalType, amount: number): EmpireState['daily'] {
  if (amount <= 0) return state.daily;
  let changed = false;
  const challenges = state.daily.challenges.map((c) => {
    if (c.type !== type || c.claimed || c.progress >= c.target) return c;
    changed = true;
    return { ...c, progress: Math.min(c.target, c.progress + amount) };
  });
  return changed ? { ...state.daily, challenges } : state.daily;
}

export function getModifiers(state: EmpireState, nowMs: number = Date.now()): GlobalModifiers {
  const has = (id: string) => state.techs.includes(id);
  const harvestFestivalActive = state.activeEdicts.harvestFestivalUntil > nowMs;
  const resourceMult = Object.fromEntries(RESOURCES.map((r) => [r.key, 1])) as Record<ResourceKey, number>;

  let allProdMult = state.legacyMultiplier;
  if (has('steamFoundry')) allProdMult *= 1.35;
  if (harvestFestivalActive) allProdMult *= 1.4;

  // Morale scaling: 0.65× at 0 morale, 1.0× at 70 morale, 1.18× at 100 morale
  const moraleFactor = state.morale >= 70
    ? 1 + ((state.morale - 70) / 30) * 0.18
    : 0.65 + (state.morale / 70) * 0.35;
  allProdMult *= moraleFactor;

  if (has('agriculture')) resourceMult.food *= 1.25;
  if (has('carpentry')) resourceMult.wood *= 1.2;
  if (has('oralLaw')) resourceMult.knowledge *= 1.2;
  if (has('herbalism')) resourceMult.herbs *= 1.35;
  if (has('stateGranaries')) resourceMult.food *= 1.4;
  if (has('tradeGuilds')) {
    resourceMult.gold *= 1.45;
    resourceMult.knowledge *= 1.25;
  }
  if (has('embassies')) resourceMult.piety *= 1.25;
  if (has('ironSmelting')) resourceMult.metal *= 1.25;

  for (const b of BUILDINGS) {
    const count = state.buildings[b.id] ?? 0;
    if (count > 0 && b.outputMultiplier) {
      for (const [k, bonus] of Object.entries(b.outputMultiplier)) {
        const rk = k as ResourceKey;
        resourceMult[rk] *= 1 + count * (bonus ?? 0);
      }
    }
  }

  let armyAttackMult = state.legacyMultiplier;
  let armyHpMult = state.legacyMultiplier;
  if (has('bronzeWorking')) armyAttackMult *= 1.18;
  if (has('fortifications')) armyHpMult *= 1.2;
  if (has('standingArmy')) {
    armyAttackMult *= 1.32;
    armyHpMult *= 1.2;
  }
  if (has('astralSovereignty')) {
    armyAttackMult *= 1.35;
    armyHpMult *= 1.35;
  }

  const defenseBonus =
    (state.buildings.watchtower ?? 0) * (BUILDING_MAP.watchtower.defenseBonus ?? 0) +
    (state.buildings.citadel ?? 0) * (BUILDING_MAP.citadel.defenseBonus ?? 0);
  armyHpMult *= 1 + defenseBonus;

  let cooldownMult = 1;
  if (has('grandAccord')) cooldownMult *= 0.85;

  let artilleryMult = 1;
  if (has('siegeEngineering')) artilleryMult *= 1.4;

  let doomRateMult = 1;
  if (has('embassies')) doomRateMult *= 0.8;
  if (has('astralSovereignty')) doomRateMult *= 0.75;

  let alliedCount = 0;
  let bossRegenPerSec = 0;
  if (state.factions.verdant?.treaties.alliance) {
    alliedCount++;
    armyHpMult *= 1.15;
    bossRegenPerSec = 0.015;
  }
  if (state.factions.ashen?.treaties.alliance) {
    alliedCount++;
    resourceMult.metal *= 1.2;
    artilleryMult *= 1.25;
  }
  if (state.factions.aurelian?.treaties.alliance) {
    alliedCount++;
    resourceMult.knowledge *= 1.25;
    cooldownMult *= 0.85;
  }
  if (state.factions.steppe?.treaties.alliance) {
    alliedCount++;
    armyAttackMult *= 1.22;
  }

  doomRateMult *= Math.max(0.25, 1 - alliedCount * 0.18);

  let moraleBonus = 0;
  if (has('oralLaw')) moraleBonus += 8;
  if (has('grandAccord')) moraleBonus += 10;
  for (const f of Object.values(state.factions)) {
    if (f.treaties.nap) moraleBonus += 2;
  }
  moraleBonus += (state.jobs.apothecary ?? 0) * (JOB_MAP.apothecary.moraleBonus ?? 0);
  moraleBonus += (state.jobs.cleric ?? 0) * (JOB_MAP.cleric.moraleBonus ?? 0);

  const gatherMult = (1 + state.shop.gatherBoostLevel * 0.35) * (1 + (state.epoch - 1) * 0.25) * state.legacyMultiplier;
  const critChance = Math.min(0.45, 0.08 + state.shop.gatherBoostLevel * 0.03);
  const storageMult = has('masonry') ? 1.3 : 1;
  const foodUpkeepMult = has('stateGranaries') ? 0.75 : 1;
  const goldUpkeepMult = has('feudalLevy') ? 0.8 : 1;
  const armyCostMult = has('feudalLevy') ? 0.75 : 1;
  const buildingCostMult = has('urbanPlanning') ? 0.88 : 1;
  const offlineEfficiency = Math.min(1, 0.4 + state.shop.offlineRateLevel * 0.1);
  const offlineCapHours = Math.min(24, 2 + state.shop.offlineCapLevel * 2);

  return {
    gatherMult,
    critChance,
    allProdMult,
    resourceMult,
    storageMult,
    foodUpkeepMult,
    goldUpkeepMult,
    armyAttackMult,
    armyHpMult,
    armyCostMult,
    buildingCostMult,
    cooldownMult,
    artilleryMult,
    doomRateMult,
    moraleBonus,
    alliedCount,
    bossRegenPerSec,
    offlineEfficiency,
    offlineCapHours,
    harvestFestivalActive,
  };
}

export function getStorageCaps(state: EmpireState, mods: GlobalModifiers): Record<BasicResourceKey, number> {
  const foodCap = (BASE_STORAGE + (state.buildings.barn ?? 0) * 250) * mods.storageMult;
  const woodCap = (BASE_STORAGE + (state.buildings.stockpile ?? 0) * 250) * mods.storageMult;
  const stoneCap = (BASE_STORAGE + (state.buildings.stockpile ?? 0) * 250) * mods.storageMult;
  return {
    food: Math.round(foodCap),
    wood: Math.round(woodCap),
    stone: Math.round(stoneCap),
  };
}

export function getHousingCap(state: EmpireState): number {
  let cap = 0;
  for (const b of BUILDINGS) {
    if (b.housing) cap += (state.buildings[b.id] ?? 0) * b.housing;
  }
  return cap;
}

export function getJobSlotCap(state: EmpireState, jobId: JobId): number | null {
  const def = JOB_MAP[jobId];
  if (!def.buildingSlot) return null;
  const bDef = BUILDING_MAP[def.buildingSlot];
  const slotsPer = bDef.jobSlot?.slots ?? 0;
  return (state.buildings[def.buildingSlot] ?? 0) * slotsPer;
}

export function getBarracksInfo(state: EmpireState): { cap: number; used: number } {
  const cap =
    (state.buildings.barracks ?? 0) * (BUILDING_MAP.barracks.barracksSlots ?? 8) +
    (state.buildings.citadel ?? 0) * (BUILDING_MAP.citadel.barracksSlots ?? 16);
  let used = 0;
  for (const u of UNITS) {
    used += (state.army[u.id] ?? 0) * u.slotCost;
  }
  return { cap, used };
}

export function getRates(state: EmpireState, nowMs: number = Date.now()): RateSummary {
  const mods = getModifiers(state, nowMs);
  const caps = getStorageCaps(state, mods);
  const housingCap = getHousingCap(state);
  const freeLand = Math.max(0, state.land - state.usedLand);
  const barracks = getBarracksInfo(state);
  const gross = emptyResources();
  const net = emptyResources();

  for (const job of JOBS) {
    const count = state.jobs[job.id] ?? 0;
    if (count <= 0) continue;
    // Check if converter input exists (if stock is 0 and no incoming gross, throttle converter cleanly)
    let activeRatio = 1;
    for (const [k, perWorker] of Object.entries(job.consumes)) {
      const rk = k as ResourceKey;
      const needed = (perWorker ?? 0) * count;
      if (state.resources[rk] <= 0.01 && gross[rk] < needed) {
        activeRatio = Math.min(activeRatio, gross[rk] / Math.max(0.001, needed));
      }
    }
    for (const [k, perWorker] of Object.entries(job.consumes)) {
      const rk = k as ResourceKey;
      net[rk] -= (perWorker ?? 0) * count * activeRatio;
    }
    for (const [k, perWorker] of Object.entries(job.produces)) {
      const rk = k as ResourceKey;
      const val = (perWorker ?? 0) * count * activeRatio * mods.allProdMult * mods.resourceMult[rk];
      gross[rk] += val;
      net[rk] += val;
    }
    if (job.byproduct) {
      const rk = job.byproduct.key;
      const val = job.byproduct.rate * count * mods.allProdMult * mods.resourceMult[rk];
      gross[rk] += val;
      net[rk] += val;
    }
  }

  // Taxes yield Gold proportional to population
  const taxRate = state.taxMode === 'low' ? 0.04 : state.taxMode === 'balanced' ? 0.1 : 0.19;
  const taxGold = state.population * taxRate * mods.resourceMult.gold * state.legacyMultiplier;
  gross.gold += taxGold;
  net.gold += taxGold;

  // Diplomatic treaties
  if (state.factions.verdant.treaties.trade) {
    const g = 1.1 * mods.resourceMult.gold;
    const f = 1.6 * mods.resourceMult.food;
    gross.gold += g; net.gold += g;
    gross.food += f; net.food += f;
  }
  if (state.factions.ashen.treaties.trade) {
    const g = 1.3 * mods.resourceMult.gold;
    const o = 0.25 * mods.resourceMult.ore;
    gross.gold += g; net.gold += g;
    gross.ore += o; net.ore += o;
  }
  if (state.factions.aurelian.treaties.trade) {
    const g = 1.4 * mods.resourceMult.gold;
    gross.gold += g; net.gold += g;
  }
  if (state.factions.steppe.treaties.trade) {
    const g = 1.2 * mods.resourceMult.gold;
    const sk = 0.25 * mods.resourceMult.skins;
    gross.gold += g; net.gold += g;
    gross.skins += sk; net.skins += sk;
  }
  for (const f of Object.values(state.factions)) {
    if (f.treaties.research) {
      const kn = 0.9 * mods.resourceMult.knowledge;
      gross.knowledge += kn;
      net.knowledge += kn;
    }
  }

  // Population food upkeep
  const popFoodDrain = state.population * FOOD_PER_CITIZEN_SEC * mods.foodUpkeepMult;
  net.food -= popFoodDrain;

  // Army upkeep & stats
  let rawAttack = 0;
  let rawHp = 0;
  let armyCount = 0;
  for (const u of UNITS) {
    const c = state.army[u.id] ?? 0;
    if (c <= 0) continue;
    armyCount += c;
    rawAttack += c * u.attack;
    rawHp += c * u.hp;
    net.food -= c * u.foodUpkeep * mods.foodUpkeepMult;
    net.gold -= c * u.goldUpkeep * mods.goldUpkeepMult;
  }
  const armyAttack = Math.round(rawAttack * mods.armyAttackMult);
  const armyHp = Math.round(rawHp * mods.armyHpMult);

  const graveCap = (state.buildings.graveyard ?? 0) * 40 + (state.jobs.apothecary ?? 0) * 12;
  const unburiedExcess = Math.max(0, state.corpses - graveCap);
  const plagueRisk = unburiedExcess >= 5;
  const famine = state.resources.food <= 0.1 && net.food < -0.05;

  const taxMorale = state.taxMode === 'low' ? 12 : state.taxMode === 'balanced' ? 0 : -18;
  const crowdingPenalty = Math.max(0, Math.floor((state.population - 12) * 0.25));
  const corpsePenalty = Math.min(30, unburiedExcess * 1.4);
  const faminePenalty = famine ? 22 : 0;
  const moraleTarget = Math.max(10, Math.min(100, Math.round(74 + taxMorale + mods.moraleBonus - crowdingPenalty - corpsePenalty - faminePenalty)));
  const unrest = state.morale < 42;

  // Doom acceleration slows with clerics, techs, and allied factions; paused in endless mode after clearing boss
  const clericCalming = Math.max(0.45, 1 - (state.jobs.cleric ?? 0) * 0.04);
  const baseDoomPerMin = state.victory.bossCleared && state.endlessMode ? 0 : 0.35 + (state.epoch - 1) * 0.22;
  const doomPerMin = Number((baseDoomPerMin * mods.doomRateMult * clericCalming).toFixed(2));

  const buildingTotal = Object.values(state.buildings).reduce((sum, n) => sum + n, 0);
  const treatyTotal = Object.values(state.factions).reduce(
    (sum, f) => sum + Object.values(f.treaties).filter(Boolean).length,
    0
  );
  const empirePower = Math.round(
    state.population * 8 +
      buildingTotal * 12 +
      state.techs.length * 65 +
      treatyTotal * 55 +
      state.clearedStages.length * 140 +
      armyAttack * 3.5 +
      armyHp * 0.8 +
      state.epoch * 120
  );

  return {
    net,
    gross,
    caps,
    housingCap,
    freeLand,
    barracksCap: barracks.cap,
    usedBarracks: barracks.used,
    moraleTarget,
    doomPerMin,
    famine,
    unrest,
    plagueRisk,
    empirePower,
    armyAttack,
    armyHp,
    armyCount,
  };
}

export function getScaledBuildingCost(id: BuildingId, owned: number, count: number, costMult = 1): PartialCost {
  const def = BUILDING_MAP[id];
  const result: PartialCost = {};
  if (count <= 0) return result;
  for (const [k, base] of Object.entries(def.baseCost)) {
    const rk = k as ResourceKey;
    const bVal = (base ?? 0) * costMult;
    const sum = bVal * ((Math.pow(def.costGrowth, owned) * (Math.pow(def.costGrowth, count) - 1)) / (def.costGrowth - 1));
    result[rk] = Math.ceil(sum);
  }
  return result;
}

export function canAfford(resources: Record<ResourceKey, number>, cost: PartialCost): { ok: boolean; missing?: { key: ResourceKey; need: number } } {
  for (const [k, amt] of Object.entries(cost)) {
    const rk = k as ResourceKey;
    const need = amt ?? 0;
    if ((resources[rk] ?? 0) + 1e-6 < need) {
      return { ok: false, missing: { key: rk, need: Math.ceil(need - (resources[rk] ?? 0)) } };
    }
  }
  return { ok: true };
}

export function spendCost(resources: Record<ResourceKey, number>, cost: PartialCost): Record<ResourceKey, number> {
  const next = { ...resources };
  for (const [k, amt] of Object.entries(cost)) {
    const rk = k as ResourceKey;
    next[rk] = Math.max(0, (next[rk] ?? 0) - (amt ?? 0));
  }
  return next;
}

export function getBuildingStepAmount(state: EmpireState, id: BuildingId, step: StepMode, costMult: number): number {
  const def = BUILDING_MAP[id];
  const owned = state.buildings[id] ?? 0;
  const freeLand = Math.max(0, state.land - state.usedLand);
  if (step !== 'max') return step;
  const maxByLand = def.landCost > 0 ? Math.floor(freeLand / def.landCost) : 100;
  let qty = 0;
  while (qty < Math.min(maxByLand, 100)) {
    const cost = getScaledBuildingCost(id, owned, qty + 1, costMult);
    if (!canAfford(state.resources, cost).ok) break;
    qty++;
  }
  return Math.max(1, qty);
}

export function gatherResource(
  state: EmpireState,
  kind: BasicResourceKey,
  nowMs: number = Date.now(),
  rng: () => number = Math.random
): {
  state: EmpireState;
  gained: number;
  byproduct?: { key: ResourceKey; amount: number };
  crit: boolean;
  full: boolean;
} {
  const mods = getModifiers(state, nowMs);
  const caps = getStorageCaps(state, mods);
  const current = state.resources[kind];
  if (current >= caps[kind]) {
    return { state, gained: 0, crit: false, full: true };
  }

  let flatBonus = 0;
  for (const b of BUILDINGS) {
    if (b.gatherBonus?.[kind]) {
      flatBonus += (state.buildings[b.id] ?? 0) * (b.gatherBonus[kind] ?? 0);
    }
  }
  const crit = rng() < mods.critChance;
  const rawGain = (1.5 + flatBonus) * mods.gatherMult * (crit ? 2 : 1);
  const gained = Math.max(1, Math.min(caps[kind] - current, Math.round(rawGain)));

  const nextResources = { ...state.resources, [kind]: current + gained };
  let byproduct: { key: ResourceKey; amount: number } | undefined;
  const bpMap: Record<BasicResourceKey, ResourceKey> = {
    food: 'skins',
    wood: 'herbs',
    stone: 'ore',
  };
  const bpChance = kind === 'stone' ? 0.24 : 0.2;
  if (rng() < bpChance) {
    const bpKey = bpMap[kind];
    const bpAmt = crit ? 2 : 1;
    nextResources[bpKey] += bpAmt;
    byproduct = { key: bpKey, amount: bpAmt };
  }

  const next: EmpireState = {
    ...state,
    resources: nextResources,
    totalClicks: state.totalClicks + 1,
    daily: bumpDaily(state, 'gather', 1),
  };
  return { state: next, gained, byproduct, crit, full: false };
}

export function buyBuilding(state: EmpireState, id: BuildingId, step: StepMode, nowMs: number = Date.now()): { state: EmpireState; bought: number; reason?: string } {
  const def = BUILDING_MAP[id];
  if (def.epochReq > state.epoch) return { state, bought: 0, reason: `Requires Epoch ${def.epochReq}` };
  if (def.techReq && !state.techs.includes(def.techReq)) {
    return { state, bought: 0, reason: `Requires ${TECH_MAP[def.techReq]?.name ?? def.techReq}` };
  }
  const mods = getModifiers(state, nowMs);
  const qty = getBuildingStepAmount(state, id, step, mods.buildingCostMult);
  const landNeed = def.landCost * qty;
  const freeLand = state.land - state.usedLand;
  if (freeLand < landNeed) {
    return { state, bought: 0, reason: `Needs ${landNeed - freeLand} Land` };
  }
  const cost = getScaledBuildingCost(id, state.buildings[id] ?? 0, qty, mods.buildingCostMult);
  const afford = canAfford(state.resources, cost);
  if (!afford.ok && afford.missing) {
    return { state, bought: 0, reason: `Needs ${afford.missing.need} ${afford.missing.key}` };
  }

  const next: EmpireState = {
    ...state,
    resources: spendCost(state.resources, cost),
    usedLand: state.usedLand + landNeed,
    buildings: { ...state.buildings, [id]: (state.buildings[id] ?? 0) + qty },
    daily: bumpDaily(state, 'build', qty),
  };
  return { state: next, bought: qty };
}

export function recruitCitizen(state: EmpireState, step: StepMode): { state: EmpireState; recruited: number; reason?: string } {
  const cap = getHousingCap(state);
  const room = Math.max(0, cap - state.population);
  if (room <= 0) return { state, recruited: 0, reason: 'Needs Housing' };
  const affordable = Math.floor(state.resources.food / CITIZEN_FOOD_COST);
  if (affordable <= 0) return { state, recruited: 0, reason: `Needs ${CITIZEN_FOOD_COST - Math.floor(state.resources.food)} Food` };
  const target = step === 'max' ? Math.min(room, affordable) : Math.min(step, room, affordable);
  if (target <= 0) return { state, recruited: 0, reason: 'Insufficient Food' };
  return {
    state: {
      ...state,
      resources: { ...state.resources, food: state.resources.food - target * CITIZEN_FOOD_COST },
      population: state.population + target,
      idle: state.idle + target,
    },
    recruited: target,
  };
}

export function assignJob(state: EmpireState, jobId: JobId, delta: number): EmpireState {
  const def = JOB_MAP[jobId];
  if (delta > 0) {
    if (def.epochReq > state.epoch) return state;
    if (def.techReq && !state.techs.includes(def.techReq)) return state;
    const cap = getJobSlotCap(state, jobId);
    const current = state.jobs[jobId] ?? 0;
    const slotRoom = cap === null ? state.idle : Math.max(0, cap - current);
    const move = Math.min(delta, state.idle, slotRoom);
    if (move <= 0) return state;
    return {
      ...state,
      idle: state.idle - move,
      jobs: { ...state.jobs, [jobId]: current + move },
    };
  }
  const current = state.jobs[jobId] ?? 0;
  const move = Math.min(Math.abs(delta), current);
  if (move <= 0) return state;
  return {
    ...state,
    idle: state.idle + move,
    jobs: { ...state.jobs, [jobId]: current - move },
  };
}

export function setTaxMode(state: EmpireState, taxMode: TaxMode): EmpireState {
  return { ...state, taxMode };
}

export function buryCorpses(state: EmpireState, nowMs: number = Date.now()): EmpireState {
  if (state.corpses <= 0) return state;
  const pietyCost = Math.min(state.resources.piety, Math.ceil(state.corpses * 1.5));
  const buried = state.resources.piety >= 1.5 ? Math.min(state.corpses, Math.floor(pietyCost / 1.5)) : Math.min(state.corpses, 5);
  return {
    ...state,
    corpses: Math.max(0, state.corpses - buried),
    resources: { ...state.resources, piety: Math.max(0, state.resources.piety - (state.resources.piety >= 1.5 ? buried * 1.5 : 0)) },
    morale: Math.min(100, state.morale + 4),
    chronicle: appendChronicle(state, `Held solemn rites for ${buried} fallen citizens.`, 'neutral', nowMs),
  };
}

export function renameEmpire(state: EmpireState, rawName: string): EmpireState {
  return { ...state, empireName: sanitizeEmpireName(rawName) };
}

export function getTechStatus(state: EmpireState, techId: string): 'researched' | 'exclusive_locked' | 'available' | 'locked' {
  const def = TECH_MAP[techId];
  if (!def) return 'locked';
  if (state.techs.includes(techId)) return 'researched';
  if (def.exclusiveGroup && state.doctrines[def.exclusiveGroup] && state.doctrines[def.exclusiveGroup] !== techId) {
    return 'exclusive_locked';
  }
  if (def.prereqs.every((p) => state.techs.includes(p))) return 'available';
  return 'locked';
}

export function unlockTech(state: EmpireState, techId: string, nowMs: number = Date.now()): { state: EmpireState; ok: boolean; epochAdvanced?: number; reason?: string } {
  const def = TECH_MAP[techId];
  if (!def) return { state, ok: false, reason: 'Unknown tech' };
  const status = getTechStatus(state, techId);
  if (status === 'researched') return { state, ok: false, reason: 'Researched' };
  if (status === 'exclusive_locked') return { state, ok: false, reason: 'Locked by opposing doctrine' };
  if (status === 'locked') return { state, ok: false, reason: 'Prerequisites required' };
  const afford = canAfford(state.resources, def.cost);
  if (!afford.ok && afford.missing) {
    return { state, ok: false, reason: `Needs ${afford.missing.need} ${afford.missing.key}` };
  }

  let nextEpoch = state.epoch;
  let epochAdvanced: number | undefined;
  if (def.advancesToEpoch && def.advancesToEpoch > nextEpoch) {
    nextEpoch = def.advancesToEpoch;
    epochAdvanced = nextEpoch;
  }

  const nextDoctrines = def.exclusiveGroup
    ? { ...state.doctrines, [def.exclusiveGroup]: techId }
    : state.doctrines;

  let chronicle = appendChronicle(state, `Researched ${def.name}.`, 'good', nowMs);
  if (epochAdvanced) {
    const ep = EPOCHS.find((e) => e.id === epochAdvanced);
    chronicle = [{ id: `c_${nowMs}_ep`, at: Math.floor(nowMs), text: `Entered Epoch ${epochAdvanced}: ${ep?.name ?? ''}.`, tone: 'good' as const }, ...chronicle].slice(0, MAX_CHRONICLE);
  }

  return {
    state: {
      ...state,
      epoch: nextEpoch,
      resources: spendCost(state.resources, def.cost),
      techs: [...state.techs, techId],
      doctrines: nextDoctrines,
      daily: bumpDaily(state, 'tech', 1),
      chronicle,
    },
    ok: true,
    epochAdvanced,
  };
}

export function diplomacyGift(state: EmpireState, factionId: FactionId, nowMs: number = Date.now()): { state: EmpireState; ok: boolean; reason?: string } {
  const def = FACTION_MAP[factionId];
  const fState = state.factions[factionId];
  if (nowMs - fState.lastGiftAt < GIFT_COOLDOWN_MS) {
    const wait = Math.ceil((GIFT_COOLDOWN_MS - (nowMs - fState.lastGiftAt)) / 1000);
    return { state, ok: false, reason: `Wait ${wait}s` };
  }
  const cost: PartialCost = { [def.giftResource]: def.giftAmount };
  const afford = canAfford(state.resources, cost);
  if (!afford.ok && afford.missing) {
    return { state, ok: false, reason: `Needs ${afford.missing.need} ${afford.missing.key}` };
  }
  const nextStanding = Math.min(100, fState.standing + 18);
  return {
    state: {
      ...state,
      resources: spendCost(state.resources, cost),
      factions: {
        ...state.factions,
        [factionId]: { ...fState, standing: nextStanding, lastGiftAt: Math.floor(nowMs) },
      },
      daily: bumpDaily(state, 'diplomacy', 1),
      chronicle: appendChronicle(state, `Sent tribute to ${def.name}. Standing rose to ${nextStanding}.`, 'good', nowMs),
    },
    ok: true,
  };
}

export function signTreaty(state: EmpireState, factionId: FactionId, treaty: TreatyType, nowMs: number = Date.now()): { state: EmpireState; ok: boolean; reason?: string } {
  const def = FACTION_MAP[factionId];
  const fState = state.factions[factionId];
  const meta = TREATY_META[treaty];
  if (fState.treaties[treaty]) return { state, ok: false, reason: 'Already active' };
  if (fState.standing < meta.standingReq) return { state, ok: false, reason: `Requires ${meta.standingReq} Standing` };
  const afford = canAfford(state.resources, { gold: meta.goldCost });
  if (!afford.ok && afford.missing) return { state, ok: false, reason: `Needs ${afford.missing.need} Gold` };

  const nextTreaties = { ...fState.treaties, [treaty]: true };
  return {
    state: {
      ...state,
      resources: spendCost(state.resources, { gold: meta.goldCost }),
      factions: {
        ...state.factions,
        [factionId]: { ...fState, treaties: nextTreaties, standing: Math.min(100, fState.standing + 5) },
      },
      daily: bumpDaily(state, 'diplomacy', 1),
      chronicle: appendChronicle(state, `Signed ${meta.label} with ${def.name}.`, 'good', nowMs),
    },
    ok: true,
  };
}

export function acceptCaravan(state: EmpireState, nowMs: number = Date.now()): { state: EmpireState; ok: boolean; reason?: string } {
  const offer = state.caravan;
  if (!offer.active || nowMs > offer.expiresAt) {
    return { state, ok: false, reason: 'Caravan departed' };
  }
  const afford = canAfford(state.resources, { [offer.giveKey]: offer.giveAmount });
  if (!afford.ok && afford.missing) {
    return { state, ok: false, reason: `Needs ${afford.missing.need} ${afford.missing.key}` };
  }
  const nextRes = spendCost(state.resources, { [offer.giveKey]: offer.giveAmount });
  nextRes[offer.receiveKey] = (nextRes[offer.receiveKey] ?? 0) + offer.receiveAmount;
  const daily = offer.receiveKey === 'gold' ? bumpDaily(state, 'goldEarned', offer.receiveAmount) : state.daily;
  return {
    state: {
      ...state,
      resources: nextRes,
      caravan: { ...offer, active: false, nextArrivalAt: Math.floor(nowMs + 55_000) },
      daily,
      chronicle: appendChronicle(
        state,
        `Traded ${offer.giveAmount} ${offer.giveKey} for ${offer.receiveAmount} ${offer.receiveKey} with ${offer.traderName}.`,
        'good',
        nowMs
      ),
    },
    ok: true,
  };
}

export function getUnitCost(unitId: UnitId, qty: number, costMult: number): PartialCost {
  const def = UNIT_MAP[unitId];
  const res: PartialCost = {};
  for (const [k, v] of Object.entries(def.cost)) {
    res[k as ResourceKey] = Math.ceil((v ?? 0) * costMult * qty);
  }
  return res;
}

export function recruitUnit(state: EmpireState, unitId: UnitId, step: StepMode, nowMs: number = Date.now()): { state: EmpireState; recruited: number; reason?: string } {
  const def = UNIT_MAP[unitId];
  if (def.epochReq > state.epoch) return { state, recruited: 0, reason: `Requires Epoch ${def.epochReq}` };
  if (def.techReq && !state.techs.includes(def.techReq)) {
    return { state, recruited: 0, reason: `Requires ${TECH_MAP[def.techReq]?.name ?? def.techReq}` };
  }
  const mods = getModifiers(state, nowMs);
  const { cap, used } = getBarracksInfo(state);
  const slotRoom = Math.floor(Math.max(0, cap - used) / def.slotCost);
  if (slotRoom <= 0) return { state, recruited: 0, reason: 'Needs Barracks space' };
  const wanted = step === 'max' ? Math.min(slotRoom, 50) : Math.min(step, slotRoom);
  let qty = step === 'max' ? 0 : wanted;
  if (step === 'max') {
    while (qty < wanted && canAfford(state.resources, getUnitCost(unitId, qty + 1, mods.armyCostMult)).ok) {
      qty++;
    }
    if (qty === 0) qty = 1;
  }
  const cost = getUnitCost(unitId, qty, mods.armyCostMult);
  const afford = canAfford(state.resources, cost);
  if (!afford.ok && afford.missing) {
    return { state, recruited: 0, reason: `Needs ${afford.missing.need} ${afford.missing.key}` };
  }
  return {
    state: {
      ...state,
      resources: spendCost(state.resources, cost),
      army: { ...state.army, [unitId]: (state.army[unitId] ?? 0) + qty },
    },
    recruited: qty,
  };
}

export function getHighestUnlockedStage(state: EmpireState): number {
  if (state.doom >= 100) return 8;
  let highest = 0;
  for (let i = 0; i < 8; i++) {
    if (state.clearedStages.includes(i)) highest = i + 1;
  }
  return Math.min(8, highest);
}

export function startBattle(state: EmpireState, stageIndex: number, nowMs: number = Date.now()): { battle: ActiveBattle | null; reason?: string } {
  const stage = STAGES[stageIndex];
  if (!stage) return { battle: null, reason: 'Invalid stage' };
  const unlocked = getHighestUnlockedStage(state);
  if (stageIndex > unlocked) return { battle: null, reason: 'Clear previous stage first' };
  const rates = getRates(state, nowMs);
  if (rates.armyCount <= 0) return { battle: null, reason: 'Recruit troops first' };

  return {
    battle: {
      stageIndex,
      isBoss: stage.isBoss,
      playerHp: rates.armyHp,
      playerMaxHp: rates.armyHp,
      enemyHp: stage.enemyHp,
      enemyMaxHp: stage.enemyHp,
      bossPhase: 1,
      telegraphTimer: stage.telegraphInterval * 0.75,
      telegraphWindup: 0,
      telegraphActive: false,
      telegraphLabel: stage.telegraphName,
      telegraphDamage: stage.telegraphDamage,
      staggerTimer: 0,
      ashBurnTimer: 0,
      shieldWallTimer: 0,
      warHornTimer: 0,
      astralAegisTimer: 0,
      cooldowns: {
        shieldWall: 0,
        artillery: 0,
        apothecaryField: 0,
        warHorn: 0,
        astralAegis: 0,
      },
      elapsedSec: 0,
      startingUnits: rates.armyCount,
      outcome: 'ongoing',
      outcomeDelay: 0,
      casualties: 0,
      playerHitFlash: 0,
      enemyHitFlash: 0,
      screenTrauma: 0,
    },
  };
}

export function triggerPowerUp(
  state: EmpireState,
  battle: ActiveBattle,
  powerUpId: PowerUpId,
  nowMs: number = Date.now()
): { state: EmpireState; battle: ActiveBattle; fired: boolean; event?: SimEvent; reason?: string } {
  if (battle.outcome !== 'ongoing') return { state, battle, fired: false };
  if (battle.cooldowns[powerUpId] > 0) return { state, battle, fired: false, reason: 'Recharging' };
  const def = POWER_UP_MAP[powerUpId];
  const mods = getModifiers(state, nowMs);
  const rates = getRates(state, nowMs);
  const cd = Number((def.cooldownSec * mods.cooldownMult).toFixed(1));

  const nextBattle: ActiveBattle = {
    ...battle,
    cooldowns: { ...battle.cooldowns, [powerUpId]: cd },
  };
  let nextState = state;
  let event: SimEvent = { type: 'powerup', powerUpId, label: def.name };

  if (powerUpId === 'shieldWall') {
    nextBattle.shieldWallTimer = 3.2;
  } else if (powerUpId === 'artillery') {
    const burst = Math.round(Math.max(45, rates.armyAttack * 4.4) * mods.artilleryMult * (battle.staggerTimer > 0 ? 1.35 : 1));
    nextBattle.enemyHp = Math.max(0, nextBattle.enemyHp - burst);
    nextBattle.enemyHitFlash = 0.14;
    nextBattle.screenTrauma = Math.min(1, nextBattle.screenTrauma + 0.55);
    event = { type: 'hitEnemy', powerUpId, label: `Artillery -${burst}`, value: burst, crit: true };
  } else if (powerUpId === 'apothecaryField') {
    const heal = Math.round(nextBattle.playerMaxHp * 0.24);
    nextBattle.playerHp = Math.min(nextBattle.playerMaxHp, nextBattle.playerHp + heal);
    nextBattle.ashBurnTimer = 0;
    event = { type: 'powerup', powerUpId, label: `+${heal} HP`, value: heal, tone: 'good' };
  } else if (powerUpId === 'warHorn') {
    nextBattle.warHornTimer = 6.0;
  } else if (powerUpId === 'astralAegis') {
    if (state.shop.astralAegisCharges <= 0) {
      return { state, battle, fired: false, reason: 'No charges (buy in Shop)' };
    }
    nextState = {
      ...state,
      shop: { ...state.shop, astralAegisCharges: state.shop.astralAegisCharges - 1 },
    };
    const heal = Math.round(nextBattle.playerMaxHp * 0.18);
    const burst = Math.round(Math.max(90, rates.armyAttack * 5.2));
    nextBattle.playerHp = Math.min(nextBattle.playerMaxHp, nextBattle.playerHp + heal);
    nextBattle.astralAegisTimer = 4.0;
    nextBattle.ashBurnTimer = 0;
    nextBattle.enemyHp = Math.max(0, nextBattle.enemyHp - burst);
    nextBattle.enemyHitFlash = 0.18;
    nextBattle.screenTrauma = Math.min(1, nextBattle.screenTrauma + 0.7);
    event = { type: 'hitEnemy', powerUpId, label: `Astral Aegis -${burst}`, value: burst, crit: true };
  }

  return { state: nextState, battle: nextBattle, fired: true, event };
}

function applyArmyCasualties(army: Record<UnitId, number>, lossFraction: number): { army: Record<UnitId, number>; lost: number } {
  const next = { ...army };
  let lost = 0;
  for (const u of UNITS) {
    const count = next[u.id] ?? 0;
    if (count <= 0) continue;
    const removed = Math.min(count, Math.floor(count * lossFraction + (lossFraction > 0.25 && count >= 2 ? 0.5 : 0)));
    next[u.id] = count - removed;
    lost += removed;
  }
  return { army: next, lost };
}

export function stepBattle(
  state: EmpireState,
  battle: ActiveBattle,
  rawDt: number,
  nowMs: number = Date.now()
): { state: EmpireState; battle: ActiveBattle; events: SimEvent[] } {
  const dt = Math.min(0.05, Math.max(0, rawDt));
  const events: SimEvent[] = [];
  if (battle.outcome !== 'ongoing') {
    return {
      state,
      battle: {
        ...battle,
        outcomeDelay: Math.max(0, battle.outcomeDelay - dt),
        playerHitFlash: Math.max(0, battle.playerHitFlash - dt),
        enemyHitFlash: Math.max(0, battle.enemyHitFlash - dt),
        screenTrauma: Math.max(0, battle.screenTrauma - dt * 1.6),
      },
      events,
    };
  }

  const stage = STAGES[battle.stageIndex];
  const mods = getModifiers(state, nowMs);
  const rates = getRates(state, nowMs);
  const next: ActiveBattle = {
    ...battle,
    elapsedSec: battle.elapsedSec + dt,
    cooldowns: {
      shieldWall: Math.max(0, battle.cooldowns.shieldWall - dt),
      artillery: Math.max(0, battle.cooldowns.artillery - dt),
      apothecaryField: Math.max(0, battle.cooldowns.apothecaryField - dt),
      warHorn: Math.max(0, battle.cooldowns.warHorn - dt),
      astralAegis: Math.max(0, battle.cooldowns.astralAegis - dt),
    },
    shieldWallTimer: Math.max(0, battle.shieldWallTimer - dt),
    warHornTimer: Math.max(0, battle.warHornTimer - dt),
    astralAegisTimer: Math.max(0, battle.astralAegisTimer - dt),
    staggerTimer: Math.max(0, battle.staggerTimer - dt),
    ashBurnTimer: Math.max(0, battle.ashBurnTimer - dt),
    playerHitFlash: Math.max(0, battle.playerHitFlash - dt),
    enemyHitFlash: Math.max(0, battle.enemyHitFlash - dt),
    screenTrauma: Math.max(0, battle.screenTrauma - dt * 1.8),
  };

  // Verdant League coalition passive healing in boss battle
  if (next.isBoss && mods.bossRegenPerSec > 0) {
    next.playerHp = Math.min(next.playerMaxHp, next.playerHp + next.playerMaxHp * mods.bossRegenPerSec * dt);
  }

  // Boss 3-phase shift
  if (next.isBoss) {
    const ratio = next.enemyHp / next.enemyMaxHp;
    const targetPhase: 1 | 2 | 3 = ratio <= 0.33 ? 3 : ratio <= 0.66 ? 2 : 1;
    if (targetPhase > next.bossPhase) {
      next.bossPhase = targetPhase;
      next.screenTrauma = 0.85;
      if (targetPhase === 2) {
        next.ashBurnTimer = 6;
        events.push({ type: 'phase', label: 'Phase II: Ash Storm' });
      } else {
        events.push({ type: 'phase', label: 'Phase III: Eclipse Core' });
      }
    }
  }

  // Player army DPS
  const hornMult = next.warHornTimer > 0 ? 1.55 : 1;
  const staggerMult = next.staggerTimer > 0 ? 1.35 : 1;
  const effectivePlayerDps = Math.max(2, rates.armyAttack * hornMult * staggerMult);
  next.enemyHp = Math.max(0, next.enemyHp - effectivePlayerDps * dt);

  // Enemy DPS & telegraphed heavy strike
  const dmgReduction = next.astralAegisTimer > 0 ? 0.1 : next.shieldWallTimer > 0 ? 0.2 : 1;
  const phaseDpsMult = next.isBoss ? (next.bossPhase === 3 ? 1.35 : next.bossPhase === 2 ? 1.16 : 1) : 1;
  const enemyDps = next.staggerTimer > 0 ? stage.enemyDps * 0.45 : stage.enemyDps * phaseDpsMult;
  const burnDps = next.ashBurnTimer > 0 ? next.playerMaxHp * 0.025 : 0;
  next.playerHp = Math.max(0, next.playerHp - (enemyDps + burnDps) * dmgReduction * dt);

  if (next.telegraphActive) {
    next.telegraphWindup -= dt;
    if (next.telegraphWindup <= 0) {
      next.telegraphActive = false;
      next.telegraphTimer = Math.max(3.2, stage.telegraphInterval / phaseDpsMult);
      const mitigated = Math.round(next.telegraphDamage * dmgReduction);
      next.playerHp = Math.max(0, next.playerHp - mitigated);
      if (next.shieldWallTimer > 0 || next.astralAegisTimer > 0) {
        const reflect = Math.round(next.telegraphDamage * 0.5);
        next.enemyHp = Math.max(0, next.enemyHp - reflect);
        next.staggerTimer = 3.0;
        next.enemyHitFlash = 0.14;
        next.screenTrauma = Math.min(1, next.screenTrauma + 0.4);
        events.push({ type: 'block', label: `Blocked! Counter -${reflect}`, value: reflect });
      } else {
        next.playerHitFlash = 0.2;
        next.screenTrauma = Math.min(1, next.screenTrauma + 0.8);
        if (next.isBoss && next.bossPhase >= 2) next.ashBurnTimer = 4;
        events.push({ type: 'hitPlayer', label: `${next.telegraphLabel} -${mitigated}`, value: mitigated });
      }
    }
  } else {
    next.telegraphTimer -= dt;
    if (next.telegraphTimer <= 0) {
      next.telegraphActive = true;
      next.telegraphWindup = stage.telegraphWindup;
      if (next.isBoss) {
        next.telegraphLabel =
          next.bossPhase === 1 ? 'Tectonic Maw Slam' : next.bossPhase === 2 ? 'Ash Storm Tempest' : 'Eclipse Annihilation';
        next.telegraphDamage = Math.round(stage.telegraphDamage * phaseDpsMult);
      } else {
        next.telegraphLabel = stage.telegraphName;
        next.telegraphDamage = stage.telegraphDamage;
      }
      events.push({ type: 'telegraph', label: `Telegraph: ${next.telegraphLabel}` });
    }
  }

  // Resolution
  if (next.enemyHp <= 0) {
    next.outcome = 'victory';
    next.outcomeDelay = 0.35;
    const hpLostFrac = Math.max(0, 1 - next.playerHp / Math.max(1, next.playerMaxHp));
    const { army, lost } = applyArmyCasualties(state.army, hpLostFrac * 0.32);
    next.casualties = lost;
    const firstClear = !state.clearedStages.includes(stage.index);
    const mult = firstClear ? 1 : 0.45;
    const reward = {
      land: firstClear ? stage.reward.land : Math.max(2, Math.round(stage.reward.land * 0.25)),
      gold: Math.round(stage.reward.gold * mult),
      shards: firstClear ? stage.reward.shards : Math.max(1, Math.floor(stage.reward.shards * 0.35)),
      knowledge: Math.round(stage.reward.knowledge * mult),
    };
    next.lastReward = reward;
    const nextRes = {
      ...state.resources,
      gold: state.resources.gold + reward.gold,
      shards: state.resources.shards + reward.shards,
      knowledge: state.resources.knowledge + reward.knowledge,
    };
    const nextCleared = firstClear ? [...state.clearedStages, stage.index] : state.clearedStages;
    const nextEpoch = stage.epochUnlock && stage.epochUnlock > state.epoch ? stage.epochUnlock : state.epoch;
    let nextDaily = bumpDaily(state, 'battle', 1);
    nextDaily = bumpDaily({ ...state, daily: nextDaily }, 'goldEarned', reward.gold);
    let nextVictory = { ...state.victory, totalCasualties: state.victory.totalCasualties + lost };
    let nextDoom = stage.isBoss ? 0 : Math.max(0, state.doom - 3);
    if (stage.isBoss) {
      const clearSec = Math.max(1, Math.round((nowMs - state.startedAt) / 1000));
      nextVictory = {
        bossCleared: true,
        totalClears: state.victory.totalClears + 1,
        fastestClearSec: state.victory.fastestClearSec === 0 ? clearSec : Math.min(state.victory.fastestClearSec, clearSec),
        lastClearDurationSec: clearSec,
        totalCasualties: nextVictory.totalCasualties,
      };
      nextDoom = 0;
      events.push({ type: 'bossVictory', label: 'Jörmun-Kael defeated!' });
    } else {
      events.push({ type: 'victory', label: `Conquered ${stage.name}` });
    }

    const chronicle = appendChronicle(
      state,
      stage.isBoss
        ? `Victory! Slayed Jörmun-Kael with ${lost} casualties (+${reward.gold} Gold, +${reward.shards} Shards).`
        : `Captured ${stage.name}: +${reward.land} Land, +${reward.gold} Gold (${lost} fallen).`,
      'good',
      nowMs
    );

    return {
      state: {
        ...state,
        epoch: nextEpoch,
        land: state.land + reward.land,
        corpses: state.corpses + lost,
        resources: nextRes,
        army,
        clearedStages: nextCleared,
        victory: nextVictory,
        doom: nextDoom,
        totalBattlesWon: state.totalBattlesWon + 1,
        daily: nextDaily,
        chronicle,
      },
      battle: next,
      events,
    };
  }

  if (next.playerHp <= 0) {
    next.outcome = 'defeat';
    next.outcomeDelay = 0.55;
    const { army, lost } = applyArmyCasualties(state.army, 0.52);
    next.casualties = lost;
    events.push({ type: 'defeat', label: `Defeated at ${stage.name}` });
    return {
      state: {
        ...state,
        army,
        corpses: state.corpses + lost,
        morale: Math.max(15, state.morale - 6),
        victory: { ...state.victory, totalCasualties: state.victory.totalCasualties + lost },
        chronicle: appendChronicle(state, `Repelled at ${stage.name} (${lost} fallen). Regroup and fortify.`, 'danger', nowMs),
      },
      battle: next,
      events,
    };
  }

  return { state, battle: next, events };
}

export function retreatBattle(state: EmpireState, battle: ActiveBattle, nowMs: number = Date.now()): EmpireState {
  if (battle.outcome !== 'ongoing') return state;
  const { army, lost } = applyArmyCasualties(state.army, 0.15);
  return {
    ...state,
    army,
    corpses: state.corpses + lost,
    victory: { ...state.victory, totalCasualties: state.victory.totalCasualties + lost },
    chronicle: appendChronicle(state, `Ordered tactical retreat (${lost} fallen).`, 'warn', nowMs),
  };
}

export type ShopItemId = 'offlineRate' | 'offlineCap' | 'gatherBoost' | 'aegisCharge' | 'harvestFestival' | 'doomReprieve';

export function getShopItemCost(state: EmpireState, itemId: ShopItemId): { key: ResourceKey; amount: number; maxed?: boolean; currentText: string; nextText: string } {
  if (itemId === 'offlineRate') {
    const lvl = state.shop.offlineRateLevel;
    return {
      key: 'shards',
      amount: 2 + lvl * 2,
      maxed: lvl >= 6,
      currentText: `${40 + lvl * 10}% speed`,
      nextText: lvl >= 6 ? 'Max' : `${50 + lvl * 10}% speed`,
    };
  }
  if (itemId === 'offlineCap') {
    const lvl = state.shop.offlineCapLevel;
    return {
      key: 'shards',
      amount: 2 + lvl * 2,
      maxed: lvl >= 11,
      currentText: `${2 + lvl * 2}h cap`,
      nextText: lvl >= 11 ? 'Max' : `${4 + lvl * 2}h cap`,
    };
  }
  if (itemId === 'gatherBoost') {
    const lvl = state.shop.gatherBoostLevel;
    return {
      key: 'gold',
      amount: Math.round(45 * Math.pow(1.65, lvl)),
      maxed: lvl >= 12,
      currentText: `+${lvl * 35}% yield`,
      nextText: lvl >= 12 ? 'Max' : `+${(lvl + 1) * 35}% yield`,
    };
  }
  if (itemId === 'aegisCharge') {
    return { key: 'shards', amount: 2, currentText: `${state.shop.astralAegisCharges} held`, nextText: '+1 charge' };
  }
  if (itemId === 'harvestFestival') {
    return { key: 'gold', amount: 85, currentText: '+40% output', nextText: '3 min duration' };
  }
  return { key: 'piety', amount: 65, currentText: `${state.doom.toFixed(1)}% Doom`, nextText: '-6% Doom' };
}

export function buyShopUpgrade(state: EmpireState, itemId: ShopItemId, nowMs: number = Date.now()): { state: EmpireState; ok: boolean; reason?: string } {
  const info = getShopItemCost(state, itemId);
  if (info.maxed) return { state, ok: false, reason: 'Max level' };
  const afford = canAfford(state.resources, { [info.key]: info.amount });
  if (!afford.ok && afford.missing) return { state, ok: false, reason: `Needs ${afford.missing.need} ${afford.missing.key}` };
  const nextRes = spendCost(state.resources, { [info.key]: info.amount });

  if (itemId === 'offlineRate') {
    return { state: { ...state, resources: nextRes, shop: { ...state.shop, offlineRateLevel: state.shop.offlineRateLevel + 1 } }, ok: true };
  }
  if (itemId === 'offlineCap') {
    return { state: { ...state, resources: nextRes, shop: { ...state.shop, offlineCapLevel: state.shop.offlineCapLevel + 1 } }, ok: true };
  }
  if (itemId === 'gatherBoost') {
    return { state: { ...state, resources: nextRes, shop: { ...state.shop, gatherBoostLevel: state.shop.gatherBoostLevel + 1 } }, ok: true };
  }
  if (itemId === 'aegisCharge') {
    return { state: { ...state, resources: nextRes, shop: { ...state.shop, astralAegisCharges: state.shop.astralAegisCharges + 1 } }, ok: true };
  }
  if (itemId === 'harvestFestival') {
    const base = Math.max(nowMs, state.activeEdicts.harvestFestivalUntil);
    return {
      state: {
        ...state,
        resources: nextRes,
        activeEdicts: { harvestFestivalUntil: Math.floor(base + 180_000) },
        chronicle: appendChronicle(state, 'Proclaimed a Harvest Festival (+40% output for 3m).', 'good', nowMs),
      },
      ok: true,
    };
  }
  return {
    state: {
      ...state,
      resources: nextRes,
      doom: Math.max(0, state.doom - 6),
      chronicle: appendChronicle(state, 'Sanctified eclipse wards (-6% Doom).', 'good', nowMs),
    },
    ok: true,
  };
}

export function claimAchievement(state: EmpireState, achievementId: string): EmpireState {
  if (!state.achievements.includes(achievementId) || state.claimedAchievements.includes(achievementId)) {
    return state;
  }
  const def = ACHIEVEMENTS.find((a) => a.id === achievementId);
  if (!def) return state;
  return {
    ...state,
    resources: {
      ...state.resources,
      gold: state.resources.gold + def.rewardGold,
      shards: state.resources.shards + def.rewardShards,
    },
    claimedAchievements: [...state.claimedAchievements, achievementId],
    daily: bumpDaily(state, 'goldEarned', def.rewardGold),
  };
}

export function claimDailyChallenge(state: EmpireState, challengeId: string): EmpireState {
  const target = state.daily.challenges.find((c) => c.id === challengeId);
  if (!target || target.claimed || target.progress < target.target) return state;
  const challenges = state.daily.challenges.map((c) => (c.id === challengeId ? { ...c, claimed: true } : c));
  return {
    ...state,
    resources: {
      ...state.resources,
      gold: state.resources.gold + target.rewardGold,
      shards: state.resources.shards + target.rewardShards,
    },
    daily: {
      ...state.daily,
      challenges,
      dailyScore: state.daily.dailyScore + target.rewardScore,
    },
  };
}

export function refreshDailyIfNeeded(state: EmpireState, nowMs: number): EmpireState {
  const key = getUtcDateKey(nowMs);
  if (state.daily.dateKey === key) return state;
  return {
    ...state,
    daily: {
      dateKey: key,
      challenges: buildDailyChallenges(key),
      dailyScore: state.daily.dailyScore,
    },
  };
}

function removeOneWorker(jobs: Record<JobId, number>): Record<JobId, number> {
  const next = { ...jobs };
  for (const job of [...JOBS].reverse()) {
    if ((next[job.id] ?? 0) > 0) {
      next[job.id] -= 1;
      return next;
    }
  }
  return next;
}

export function stepSimulation(
  prevState: EmpireState,
  rawDt: number,
  nowMs: number,
  accumulators: { starve: number; immigrate: number; plague: number; goldFrac: number }
): { state: EmpireState; events: SimEvent[] } {
  const dt = Math.min(1, Math.max(0, rawDt));
  const events: SimEvent[] = [];
  let state = refreshDailyIfNeeded(prevState, nowMs);
  const rates = getRates(state, nowMs);
  const nextRes = { ...state.resources };

  for (const r of RESOURCES) {
    const delta = rates.net[r.key] * dt;
    let updated = nextRes[r.key] + delta;
    if (r.capped) {
      const cap = rates.caps[r.key as BasicResourceKey];
      updated = Math.min(cap, Math.max(0, updated));
    } else {
      updated = Math.max(0, updated);
    }
    nextRes[r.key] = updated;
  }

  let population = state.population;
  let idle = state.idle;
  let jobs = state.jobs;
  let corpses = state.corpses;
  let chronicle = state.chronicle;

  // Starvation check
  if (rates.famine && population > 1) {
    accumulators.starve += dt;
    if (accumulators.starve >= 7.5) {
      accumulators.starve = 0;
      population -= 1;
      corpses += 1;
      if (idle > 0) idle -= 1;
      else jobs = removeOneWorker(jobs);
      chronicle = appendChronicle(state, 'Food ran dry. A settler perished from famine.', 'danger', nowMs);
      events.push({ type: 'famine', label: 'Starvation casualty! Assign more Farmers.', tone: 'danger' });
    }
  } else {
    accumulators.starve = Math.max(0, accumulators.starve - dt * 0.5);
  }

  // Natural gentle immigration when housing open, surplus food, and stable morale
  if (population < rates.housingCap && nextRes.food >= 12 && rates.net.food > 0.25 && state.morale >= 60) {
    accumulators.immigrate += dt;
    if (accumulators.immigrate >= 12) {
      accumulators.immigrate = 0;
      population += 1;
      idle += 1;
    }
  }

  // Plague casualty if excess unburied fallen
  if (rates.plagueRisk && population > 2) {
    accumulators.plague += dt;
    if (accumulators.plague >= 16) {
      accumulators.plague = 0;
      population -= 1;
      corpses += 1;
      if (idle > 0) idle -= 1;
      else jobs = removeOneWorker(jobs);
      chronicle = appendChronicle({ ...state, chronicle }, 'Sickness spread from unburied fallen.', 'warn', nowMs);
    }
  }

  // Smooth morale drift toward target
  const moraleDiff = rates.moraleTarget - state.morale;
  const morale = Math.max(0, Math.min(100, state.morale + moraleDiff * Math.min(1, dt * 0.14)));

  // Gold earned daily tracker
  let daily = state.daily;
  if (rates.gross.gold > 0) {
    accumulators.goldFrac += rates.gross.gold * dt;
    if (accumulators.goldFrac >= 1) {
      const whole = Math.floor(accumulators.goldFrac);
      accumulators.goldFrac -= whole;
      daily = bumpDaily(state, 'goldEarned', whole);
    }
  }

  // Caravan lifecycle
  let caravan = state.caravan;
  if (caravan.active && nowMs >= caravan.expiresAt) {
    caravan = { ...caravan, active: false, nextArrivalAt: Math.floor(nowMs + 50_000) };
  } else if (!caravan.active && nowMs >= caravan.nextArrivalAt) {
    caravan = generateCaravanOffer(state.epoch, nowMs);
    chronicle = appendChronicle({ ...state, chronicle }, `${caravan.traderName} arrived in the Diplomacy hall.`, 'neutral', nowMs);
    events.push({ type: 'caravan', label: `${caravan.traderName} has arrived.` });
  }

  // Doom clock
  const prevDoom = state.doom;
  const doom = Math.min(100, prevDoom + (rates.doomPerMin / 60) * dt);
  if (prevDoom < 100 && doom >= 100 && !state.victory.bossCleared) {
    chronicle = appendChronicle({ ...state, chronicle }, 'The Doom Clock struck 100%! Jörmun-Kael awaits in Campaign.', 'danger', nowMs);
    events.push({ type: 'doomAwaken', label: 'Jörmun-Kael has awakened!', tone: 'danger' });
  }

  state = {
    ...state,
    lastActiveAt: Math.floor(nowMs),
    resources: nextRes,
    population,
    idle,
    jobs,
    corpses,
    morale,
    caravan,
    doom,
    daily,
    chronicle,
  };

  // Passive achievement scan
  const newlyUnlocked: string[] = [];
  for (const ach of ACHIEVEMENTS) {
    if (!state.achievements.includes(ach.id) && ach.check(state, rates)) {
      newlyUnlocked.push(ach.id);
      events.push({ type: 'achievement', label: `Medal unlocked: ${ach.title}`, tone: 'good' });
    }
  }
  if (newlyUnlocked.length > 0) {
    state = {
      ...state,
      achievements: [...state.achievements, ...newlyUnlocked],
    };
  }

  return { state, events };
}

export function applyOfflineProgress(state: EmpireState, nowMs: number): { state: EmpireState; report: AfkReport | null } {
  const elapsedSec = Math.floor((nowMs - state.lastActiveAt) / 1000);
  if (elapsedSec < 30) {
    return { state: { ...state, lastActiveAt: Math.floor(nowMs) }, report: null };
  }
  const mods = getModifiers(state, nowMs);
  const maxSec = mods.offlineCapHours * 3600;
  const cappedSec = Math.min(elapsedSec, maxSec);
  const effectiveSec = cappedSec * mods.offlineEfficiency;
  const rates = getRates(state, nowMs);
  const nextRes = { ...state.resources };
  const gained: Partial<Record<ResourceKey, number>> = {};

  let starvationOccurred = false;
  let popLost = 0;
  let population = state.population;
  let idle = state.idle;
  let jobs = { ...state.jobs };

  for (const r of RESOURCES) {
    const rawDelta = rates.net[r.key] * effectiveSec;
    if (r.key === 'food' && state.resources.food + rawDelta < 0) {
      starvationOccurred = true;
      nextRes.food = 0;
    } else if (r.capped) {
      const cap = rates.caps[r.key as BasicResourceKey];
      const nextVal = Math.min(cap, Math.max(0, nextRes[r.key] + rawDelta));
      const diff = Math.floor(nextVal - nextRes[r.key]);
      nextRes[r.key] = nextVal;
      if (diff > 0) gained[r.key] = diff;
    } else {
      const nextVal = Math.max(0, nextRes[r.key] + rawDelta);
      const diff = Math.floor(nextVal - nextRes[r.key]);
      nextRes[r.key] = nextVal;
      if (diff > 0) gained[r.key] = diff;
    }
  }

  // Safe-floor starvation limit so returning players never open a completely dead save
  if (starvationOccurred && population > 2) {
    const safeFloor = Math.max(2, Math.floor(population * 0.6));
    const potentialLoss = Math.floor(effectiveSec / 180);
    popLost = Math.min(population - safeFloor, potentialLoss);
    population -= popLost;
    for (let i = 0; i < popLost; i++) {
      if (idle > 0) idle -= 1;
      else jobs = removeOneWorker(jobs);
    }
  }

  const doomAdded = Number(Math.min(100 - state.doom, (rates.doomPerMin / 60) * cappedSec * 0.5).toFixed(1));
  const nextState: EmpireState = refreshDailyIfNeeded(
    {
      ...state,
      lastActiveAt: Math.floor(nowMs),
      resources: nextRes,
      population,
      idle,
      jobs,
      corpses: state.corpses + popLost,
      doom: Math.min(100, state.doom + doomAdded),
      chronicle: appendChronicle(
        state,
        starvationOccurred
          ? `Returned after away period. Granaries emptied (${popLost} lost).`
          : `Returned to empire and collected offline production.`,
        starvationOccurred ? 'warn' : 'good',
        nowMs
      ),
    },
    nowMs
  );

  return {
    state: nextState,
    report: {
      elapsedSec,
      cappedSec,
      efficiency: mods.offlineEfficiency,
      capHours: mods.offlineCapHours,
      gained,
      starvationOccurred,
      popLost,
      doomAdded,
    },
  };
}

export function ascendEmpire(state: EmpireState, nowMs: number = Date.now()): EmpireState {
  const bonusShards = state.victory.bossCleared ? 10 : Math.max(2, state.epoch * 2);
  return createInitialState(nowMs, state.empireName, {
    ascensions: state.ascensions + 1,
    shards: state.resources.shards + bonusShards,
    shop: { ...state.shop },
    achievements: [...state.achievements],
    claimedAchievements: [...state.claimedAchievements],
    totalClears: state.victory.totalClears,
    fastestClearSec: state.victory.fastestClearSec,
    dailyScore: state.daily.dailyScore,
  });
}

export function validateImportedState(raw: unknown, nowMs: number = Date.now()): EmpireState | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Partial<EmpireState>;
  if (!obj.resources || typeof obj.resources !== 'object') return null;
  if (!obj.buildings || typeof obj.buildings !== 'object') return null;
  if (!obj.jobs || typeof obj.jobs !== 'object') return null;

  const base = createInitialState(nowMs, typeof obj.empireName === 'string' ? obj.empireName : 'Aurelia');
  const clampNum = (v: unknown, fallback: number, min = 0, max = 1e12) => {
    const n = typeof v === 'number' && Number.isFinite(v) ? v : fallback;
    return Math.min(max, Math.max(min, n));
  };

  for (const r of RESOURCES) {
    base.resources[r.key] = clampNum((obj.resources as Record<string, unknown>)[r.key], base.resources[r.key]);
  }
  for (const b of BUILDINGS) {
    base.buildings[b.id] = Math.floor(clampNum((obj.buildings as Record<string, unknown>)[b.id], 0, 0, 10000));
  }
  for (const j of JOBS) {
    base.jobs[j.id] = Math.floor(clampNum((obj.jobs as Record<string, unknown>)[j.id], 0, 0, 100000));
  }
  if (obj.army && typeof obj.army === 'object') {
    for (const u of UNITS) {
      base.army[u.id] = Math.floor(clampNum((obj.army as Record<string, unknown>)[u.id], 0, 0, 100000));
    }
  }
  const assigned = Object.values(base.jobs).reduce((a, b) => a + b, 0);
  base.population = Math.max(assigned, Math.floor(clampNum(obj.population, base.population, 0, 1000000)));
  base.idle = Math.max(0, base.population - assigned);
  base.usedLand = BUILDINGS.reduce((sum, b) => sum + base.buildings[b.id] * b.landCost, 0);
  base.land = Math.max(base.usedLand + 4, Math.floor(clampNum(obj.land, base.land, 1, 10000000)));
  base.epoch = Math.floor(clampNum(obj.epoch, 1, 1, 5));
  base.morale = clampNum(obj.morale, 75, 0, 100);
  base.corpses = Math.floor(clampNum(obj.corpses, 0, 0, 10000000));
  base.taxMode = obj.taxMode === 'low' || obj.taxMode === 'balanced' || obj.taxMode === 'heavy' ? obj.taxMode : 'balanced';
  base.doom = clampNum(obj.doom, 0, 0, 100);
  base.ascensions = Math.floor(clampNum(obj.ascensions, 0, 0, 10000));
  base.legacyMultiplier = clampNum(obj.legacyMultiplier, 1, 1, 100000);
  base.endlessMode = Boolean(obj.endlessMode);
  base.startedAt = Math.floor(clampNum(obj.startedAt, nowMs, 0, nowMs + 86_400_000));
  base.lastActiveAt = Math.floor(clampNum(obj.lastActiveAt, nowMs, 0, nowMs + 86_400_000));
  base.totalClicks = Math.floor(clampNum(obj.totalClicks, 0, 0, 1e10));
  base.totalBattlesWon = Math.floor(clampNum(obj.totalBattlesWon, 0, 0, 1e8));
  base.techs = Array.isArray(obj.techs) ? obj.techs.filter((t): t is string => typeof t === 'string' && Boolean(TECH_MAP[t])).slice(0, 64) : [];
  if (obj.doctrines && typeof obj.doctrines === 'object') {
    const d = obj.doctrines as Record<string, unknown>;
    if (typeof d.economyDoctrine === 'string' && TECH_MAP[d.economyDoctrine]) base.doctrines.economyDoctrine = d.economyDoctrine;
    if (typeof d.armyDoctrine === 'string' && TECH_MAP[d.armyDoctrine]) base.doctrines.armyDoctrine = d.armyDoctrine;
  }
  if (obj.shop && typeof obj.shop === 'object') {
    const s = obj.shop as unknown as Record<string, unknown>;
    base.shop = {
      offlineRateLevel: Math.floor(clampNum(s.offlineRateLevel, 0, 0, 6)),
      offlineCapLevel: Math.floor(clampNum(s.offlineCapLevel, 0, 0, 11)),
      gatherBoostLevel: Math.floor(clampNum(s.gatherBoostLevel, 0, 0, 12)),
      astralAegisCharges: Math.floor(clampNum(s.astralAegisCharges, 2, 0, 999)),
    };
  }
  if (obj.factions && typeof obj.factions === 'object') {
    for (const f of FACTIONS) {
      const rawF = (obj.factions as Record<string, unknown>)[f.id] as Partial<FactionState> | undefined;
      if (!rawF) continue;
      base.factions[f.id] = {
        standing: Math.round(clampNum(rawF.standing, f.startingStanding, -100, 100)),
        treaties: {
          nap: Boolean(rawF.treaties?.nap),
          trade: Boolean(rawF.treaties?.trade),
          research: Boolean(rawF.treaties?.research),
          alliance: Boolean(rawF.treaties?.alliance),
        },
        lastGiftAt: Math.floor(clampNum(rawF.lastGiftAt, 0, 0, nowMs + 86_400_000)),
      };
    }
  }
  base.clearedStages = Array.isArray(obj.clearedStages)
    ? Array.from(new Set(obj.clearedStages.filter((n): n is number => typeof n === 'number' && Number.isInteger(n) && n >= 0 && n <= 8))).slice(0, 16)
    : [];
  if (obj.victory && typeof obj.victory === 'object') {
    const v = obj.victory as unknown as Record<string, unknown>;
    base.victory = {
      bossCleared: Boolean(v.bossCleared),
      totalClears: Math.floor(clampNum(v.totalClears, 0, 0, 10000)),
      fastestClearSec: Math.floor(clampNum(v.fastestClearSec, 0, 0, 1e9)),
      lastClearDurationSec: Math.floor(clampNum(v.lastClearDurationSec, 0, 0, 1e9)),
      totalCasualties: Math.floor(clampNum(v.totalCasualties, 0, 0, 1e9)),
    };
  }
  base.achievements = Array.isArray(obj.achievements) ? obj.achievements.filter((a): a is string => typeof a === 'string').slice(0, 64) : [];
  base.claimedAchievements = Array.isArray(obj.claimedAchievements) ? obj.claimedAchievements.filter((a): a is string => typeof a === 'string').slice(0, 64) : [];
  if (obj.daily && typeof obj.daily === 'object') {
    const dl = obj.daily as Partial<EmpireState['daily']>;
    if (typeof dl.dateKey === 'string' && Array.isArray(dl.challenges) && dl.challenges.length === 3) {
      base.daily = {
        dateKey: dl.dateKey.slice(0, 10),
        challenges: dl.challenges.map((c) => ({
          id: String(c.id).slice(0, 32),
          title: String(c.title).slice(0, 80),
          type: c.type,
          target: Math.max(1, Math.floor(clampNum(c.target, 1, 1, 100000))),
          progress: Math.floor(clampNum(c.progress, 0, 0, 100000)),
          rewardGold: Math.floor(clampNum(c.rewardGold, 25, 0, 100000)),
          rewardShards: Math.floor(clampNum(c.rewardShards, 1, 0, 1000)),
          rewardScore: Math.floor(clampNum(c.rewardScore, 100, 0, 100000)),
          claimed: Boolean(c.claimed),
        })),
        dailyScore: Math.floor(clampNum(dl.dailyScore, 0, 0, 1e8)),
      };
    }
  }
  if (obj.activeEdicts && typeof obj.activeEdicts === 'object') {
    base.activeEdicts.harvestFestivalUntil = Math.floor(clampNum(obj.activeEdicts.harvestFestivalUntil, 0, 0, nowMs + 86_400_000));
  }
  if (Array.isArray(obj.chronicle)) {
    base.chronicle = obj.chronicle
      .filter((c): c is ChronicleEntry => Boolean(c && typeof c.text === 'string'))
      .slice(0, MAX_CHRONICLE)
      .map((c, idx) => ({
        id: typeof c.id === 'string' ? c.id.slice(0, 40) : `imp_${idx}`,
        at: Math.floor(clampNum(c.at, nowMs, 0, nowMs + 86_400_000)),
        text: c.text.slice(0, 140),
        tone: c.tone === 'good' || c.tone === 'warn' || c.tone === 'danger' ? c.tone : 'neutral',
      }));
  }
  return base;
}
