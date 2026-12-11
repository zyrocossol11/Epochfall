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
import {
  getStanceMatch,
  POWER_UP_STAMINA_COST,
  RELIC_MAP,
  SEASONS,
  STAGE_SOULS_PROFILES,
  STANCE_META,
} from './crucibleData';
import {
  buildSoulsBattle,
  calculateOathstoneReward,
  createInitialCrucibleState,
  getCrucibleBonuses,
  getResolveState,
  getScaledTechCost,
  getTormentMultiplier,
  pillageSettlement,
  pushBattleFloat,
  pushBattleSpark,
  sanitizeCrucibleState,
  spawnNextRaid,
  stepCrucibleTick,
  triggerCycleFall,
} from './crucibleEngine';
import { getUtcDateKey, sanitizeEmpireName } from './format';
import type {
  ActiveBattle,
  AfkReport,
  BasicResourceKey,
  BloodstainState,
  BuildingId,
  CaravanOffer,
  ChronicleEntry,
  CrucibleState,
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

export {
  applyWorkerPreset,
  buyPyreUpgrade,
  calculateOathstoneReward,
  defendRaidBehindWalls,
  dismissMigratedNotice,
  drinkCrimsonFlask,
  estimateWallDefenseOutcome,
  getCrucibleBonuses,
  getResolveState,
  getScaledTechCost,
  getTormentMultiplier,
  payRaidTribute,
  resolveDilemmaChoice,
  setBattleStance,
  toggleBattlePause,
  toggleBattleSlowMo,
  toggleHearth,
  toggleNextTorment,
  toggleRelicEquip,
  triggerDeflect,
  triggerRiposte,
  useRecallBell,
} from './crucibleEngine';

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
    crucible?: Partial<CrucibleState>;
    startChronicle?: string;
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
      carry?.startChronicle ??
      (ascensions > 0
        ? `Cycle ${ascensions + 1} dawns for ${sanitizeEmpireName(empireName)} (${legacyMultiplier}× legacy).`
        : `${sanitizeEmpireName(empireName)} lights its first hearth along the ash-choked valley.`),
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
    crucible: createInitialCrucibleState(carry?.crucible, false),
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

  const cb = getCrucibleBonuses(state.crucible, nowMs);
  const seasonDef = SEASONS[state.crucible.season];
  const blizzardDrag = state.crucible.blizzardActive ? 0.8 : 1;

  // Steepened multi-week pace tempered by Ashen Pyre & Relics
  let allProdMult = state.legacyMultiplier * 0.62 * cb.prodMult;
  if (has('steamFoundry')) allProdMult *= 1.35;
  if (harvestFestivalActive) allProdMult *= 1.4;

  // Morale scaling: 0.58× at 0 morale, 1.0× at 70 morale, 1.16× at 100 morale
  const moraleFactor = state.morale >= 70
    ? 1 + ((state.morale - 70) / 30) * 0.16
    : 0.58 + (state.morale / 70) * 0.42;
  allProdMult *= moraleFactor;

  resourceMult.food *= seasonDef.foodMult * cb.foodMult * blizzardDrag;
  resourceMult.wood *= seasonDef.woodMult * blizzardDrag;
  resourceMult.stone *= seasonDef.stoneMult;
  resourceMult.knowledge *= cb.knowledgeMult;
  resourceMult.gold *= cb.goldMult;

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

  let armyAttackMult = state.legacyMultiplier * cb.attackMult;
  let armyHpMult = state.legacyMultiplier * cb.hpMult;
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

  let doomRateMult = cb.doomMult * (state.crucible.season === 'ashWinter' ? 1.15 : 1) * (state.crucible.blizzardActive ? 1.18 : 1);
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

  moraleBonus += cb.moraleDelta;

  const gatherMult = (1 + state.shop.gatherBoostLevel * 0.35) * (1 + (state.epoch - 1) * 0.22) * state.legacyMultiplier;
  const critChance = Math.min(0.45, 0.08 + state.shop.gatherBoostLevel * 0.03);
  const storageMult = (has('masonry') ? 1.3 : 1) * cb.storageMult;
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

  const cb = getCrucibleBonuses(state.crucible, nowMs);
  const seasonDef = SEASONS[state.crucible.season];
  const blizzardDrag = state.crucible.blizzardActive ? 0.8 : 1;
  const baseFuelPerPop = seasonDef.fuelPerPop * (state.crucible.blizzardActive ? 1.55 : 1) * cb.fuelMult;
  const fuelNeeded = state.population * baseFuelPerPop;
  const woodFuelPerSec = state.crucible.hearthLit ? Number(fuelNeeded.toFixed(2)) : 0;
  if (woodFuelPerSec > 0) {
    net.wood -= woodFuelPerSec;
  }
  const freezing = fuelNeeded > 0.01 && (!state.crucible.hearthLit || (state.resources.wood <= 0.1 && net.wood < 0));

  const graveCap = (state.buildings.graveyard ?? 0) * 40 + (state.jobs.apothecary ?? 0) * 12;
  const unburiedExcess = Math.max(0, state.corpses - graveCap);
  const plagueRisk = unburiedExcess >= 4;
  const famine = state.resources.food <= 0.1 && net.food < -0.05;

  const rawBlightGain =
    (unburiedExcess * 0.32 +
      (famine ? 1.4 : 0) +
      (freezing ? 2.1 : 0) +
      (state.crucible.blizzardActive ? 0.65 : 0) +
      state.epoch * 0.12 +
      cb.blightFlatPerMin) *
    cb.blightRateMult;
  const blightCleanse = (state.jobs.apothecary ?? 0) * 0.65 + (state.jobs.cleric ?? 0) * 0.42 + (state.buildings.apothecary ?? 0) * 0.25;
  const blightPerMin = Number((rawBlightGain - blightCleanse).toFixed(2));

  const clericCalming = Math.max(0.45, 1 - (state.jobs.cleric ?? 0) * 0.04);
  const corruptionTarget = Math.round(
    Math.max(0, Math.min(100, cb.corruptionFloor + (state.crucible.zealotry >= 55 ? -10 : 0) - (state.jobs.cleric ?? 0) * 2))
  );
  const zealotryTarget = Math.round(
    Math.max(
      0,
      Math.min(
        100,
        14 +
          (state.jobs.cleric ?? 0) * 9 +
          (state.buildings.temple ?? 0) * 7 +
          (state.taxMode === 'heavy' ? 8 : 0) -
          (state.jobs.scholar ?? 0) * 4
      )
    )
  );
  const wallDefense = Math.round(
    (state.buildings.watchtower ?? 0) * 55 + (state.buildings.citadel ?? 0) * 185 + (state.techs.includes('fortifications') ? 75 : 0)
  );

  const taxMorale = state.taxMode === 'low' ? 12 : state.taxMode === 'balanced' ? 0 : -20;
  const crowdingPenalty = Math.max(0, Math.floor((state.population - 10) * 0.3));
  const corpsePenalty = Math.min(34, unburiedExcess * 1.6);
  const faminePenalty = famine ? 24 : 0;
  const freezePenalty = freezing ? 20 : 0;
  const moraleTarget = Math.max(
    5,
    Math.min(100, Math.round(70 + taxMorale + mods.moraleBonus - crowdingPenalty - corpsePenalty - faminePenalty - freezePenalty))
  );
  const unrest = state.morale < 42;

  const baseDoomPerMin = state.victory.bossCleared && state.endlessMode ? 0 : 0.44 + (state.epoch - 1) * 0.28;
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
      state.epoch * 120 +
      wallDefense * 0.6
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
    woodFuelPerSec,
    freezing,
    blightPerMin,
    corruptionTarget,
    zealotryTarget,
    wallDefense,
    seasonFoodMult: Number((seasonDef.foodMult * blizzardDrag).toFixed(2)),
    seasonWoodMult: Number((seasonDef.woodMult * blizzardDrag).toFixed(2)),
    oathstoneProjection: calculateOathstoneReward(state),
    tormentMult: getTormentMultiplier(state.crucible.activeTorments),
  };
}

export function getScaledBuildingCost(id: BuildingId, owned: number, count: number, costMult = 1): PartialCost {
  const def = BUILDING_MAP[id];
  const result: PartialCost = {};
  if (count <= 0) return result;
  const growth = Math.min(1.42, def.costGrowth + 0.08);
  for (const [k, base] of Object.entries(def.baseCost)) {
    const rk = k as ResourceKey;
    const bVal = (base ?? 0) * costMult;
    const sum = bVal * ((Math.pow(growth, owned) * (Math.pow(growth, count) - 1)) / (growth - 1));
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
  const scaledCost = getScaledTechCost(def.cost, def.tier);
  const afford = canAfford(state.resources, scaledCost);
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
      resources: spendCost(state.resources, scaledCost),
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
  return { battle: buildSoulsBattle(state, rates, stageIndex, false, nowMs) };
}

export function startRaidBattle(state: EmpireState, nowMs: number = Date.now()): { battle: ActiveBattle | null; reason?: string } {
  const rates = getRates(state, nowMs);
  if (rates.armyCount <= 0) return { battle: null, reason: 'Recruit troops to sally forth' };
  return { battle: buildSoulsBattle(state, rates, Math.min(7, state.epoch), true, nowMs) };
}

export function triggerPowerUp(
  state: EmpireState,
  battle: ActiveBattle,
  powerUpId: PowerUpId,
  nowMs: number = Date.now()
): { state: EmpireState; battle: ActiveBattle; fired: boolean; event?: SimEvent; reason?: string } {
  if (battle.outcome !== 'ongoing' || battle.paused) return { state, battle, fired: false };
  if (battle.playerStaggerTimer > 0) return { state, battle, fired: false, reason: 'Guard broken!' };
  if (battle.cooldowns[powerUpId] > 0) return { state, battle, fired: false, reason: 'Recharging' };
  const staminaCost = POWER_UP_STAMINA_COST[powerUpId] ?? 0;
  if (battle.playerStamina < staminaCost) {
    return { state, battle, fired: false, reason: `Needs ${staminaCost} Stamina` };
  }
  const def = POWER_UP_MAP[powerUpId];
  const mods = getModifiers(state, nowMs);
  const rates = getRates(state, nowMs);
  const cb = getCrucibleBonuses(state.crucible, nowMs);
  const cd = Number((def.cooldownSec * mods.cooldownMult).toFixed(1));

  const nextBattle: ActiveBattle = {
    ...battle,
    playerStamina: Math.max(0, battle.playerStamina - staminaCost),
    cooldowns: { ...battle.cooldowns, [powerUpId]: cd },
    floatingTexts: [...battle.floatingTexts],
    sparkBursts: [...battle.sparkBursts],
  };
  let nextState = state;
  let event: SimEvent = { type: 'powerup', powerUpId, label: def.name };

  if (powerUpId === 'shieldWall') {
    nextBattle.shieldWallTimer = 3.0;
    nextBattle.playerPosture = Math.max(0, nextBattle.playerPosture - 24);
    pushBattleFloat(nextBattle, 'SHIELD WALL', 'player', 'neutral');
  } else if (powerUpId === 'artillery') {
    const burst = Math.round(Math.max(52, rates.armyAttack * 4.1) * mods.artilleryMult * (battle.staggerTimer > 0 ? 1.35 : 1));
    const postureHit = Math.round(28 * cb.postureDamageMult);
    nextBattle.enemyHp = Math.max(0, nextBattle.enemyHp - burst);
    nextBattle.enemyPosture = Math.min(nextBattle.enemyMaxPosture, nextBattle.enemyPosture + postureHit);
    nextBattle.enemyHitFlash = 0.2;
    nextBattle.hitStopTimer = 0.045;
    nextBattle.screenTrauma = Math.min(1, nextBattle.screenTrauma + 0.58);
    pushBattleFloat(nextBattle, `VOLLEY -${burst}`, 'enemy', 'gold');
    pushBattleSpark(nextBattle, 0.72, 0.52, '#E08E45', 14);
    event = { type: 'hitEnemy', powerUpId, label: `Artillery -${burst}`, value: burst, crit: true };
  } else if (powerUpId === 'apothecaryField') {
    const heal = Math.round(nextBattle.playerMaxHp * 0.2);
    nextBattle.playerHp = Math.min(nextBattle.playerMaxHp, nextBattle.playerHp + heal);
    nextBattle.ashBurnTimer = 0;
    nextBattle.blightDotTimer = 0;
    pushBattleFloat(nextBattle, `+${heal} PURGE`, 'player', 'emerald');
    event = { type: 'powerup', powerUpId, label: `+${heal} HP · Blight purged`, value: heal, tone: 'good' };
  } else if (powerUpId === 'warHorn') {
    nextBattle.warHornTimer = 6.0;
    nextBattle.playerResolve = Math.min(100, nextBattle.playerResolve + 18);
    nextBattle.resolveState = getResolveState(nextBattle.playerResolve);
    pushBattleFloat(nextBattle, 'WAR HORN +RESOLVE', 'player', 'gold');
  } else if (powerUpId === 'astralAegis') {
    if (state.shop.astralAegisCharges <= 0) {
      return { state, battle, fired: false, reason: 'No charges (buy in Shop)' };
    }
    nextState = {
      ...state,
      shop: { ...state.shop, astralAegisCharges: state.shop.astralAegisCharges - 1 },
    };
    const heal = Math.round(nextBattle.playerMaxHp * 0.16);
    const burst = Math.round(Math.max(95, rates.armyAttack * 4.8));
    nextBattle.playerHp = Math.min(nextBattle.playerMaxHp, nextBattle.playerHp + heal);
    nextBattle.astralAegisTimer = 3.6;
    nextBattle.ashBurnTimer = 0;
    nextBattle.blightDotTimer = 0;
    nextBattle.enemyHp = Math.max(0, nextBattle.enemyHp - burst);
    nextBattle.enemyPosture = Math.min(nextBattle.enemyMaxPosture, nextBattle.enemyPosture + Math.round(32 * cb.postureDamageMult));
    nextBattle.enemyHitFlash = 0.24;
    nextBattle.hitStopTimer = 0.06;
    nextBattle.screenTrauma = Math.min(1, nextBattle.screenTrauma + 0.72);
    pushBattleFloat(nextBattle, `AEGIS -${burst}`, 'enemy', 'gold');
    pushBattleSpark(nextBattle, 0.7, 0.5, '#F5C451', 18);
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
  const unscaledDt = Math.min(0.05, Math.max(0, rawDt));
  const events: SimEvent[] = [];

  if (battle.outcome !== 'ongoing') {
    return {
      state,
      battle: {
        ...battle,
        outcomeDelay: Math.max(0, battle.outcomeDelay - unscaledDt),
        playerHitFlash: Math.max(0, battle.playerHitFlash - unscaledDt * 2.5),
        enemyHitFlash: Math.max(0, battle.enemyHitFlash - unscaledDt * 2.5),
        screenTrauma: Math.max(0, battle.screenTrauma - unscaledDt * 1.6),
        floatingTexts: battle.floatingTexts
          .map((t) => ({ ...t, age: t.age + unscaledDt }))
          .filter((t) => t.age < t.ttl),
        sparkBursts: battle.sparkBursts
          .map((s) => ({ ...s, age: s.age + unscaledDt }))
          .filter((s) => s.age < s.ttl),
      },
      events,
    };
  }

  if (battle.paused) {
    return { state, battle, events };
  }

  // Hit-stop freeze frames hold combat simulation briefly for crisp parry/riposte impact
  if (battle.hitStopTimer > 0) {
    return {
      state,
      battle: {
        ...battle,
        hitStopTimer: Math.max(0, battle.hitStopTimer - unscaledDt),
        screenTrauma: Math.max(0, battle.screenTrauma - unscaledDt * 0.4),
      },
      events,
    };
  }

  const cb = getCrucibleBonuses(state.crucible, nowMs);
  let focus = battle.focus;
  let slowMoActive = battle.slowMoActive;
  if (slowMoActive) {
    focus = Math.max(0, focus - (22 / cb.focusEfficiency) * unscaledDt);
    if (focus <= 0.1) {
      slowMoActive = false;
    }
  } else {
    focus = Math.min(100, focus + 6.5 * cb.focusEfficiency * unscaledDt);
  }
  const dt = unscaledDt * (slowMoActive ? 0.35 : 1);

  const stage = STAGES[battle.stageIndex] ?? STAGES[0];
  const prof = STAGE_SOULS_PROFILES[battle.stageIndex] ?? STAGE_SOULS_PROFILES[0];
  const mods = getModifiers(state, nowMs);
  const rates = getRates(state, nowMs);
  const ngScale = Math.pow(1.42, state.victory.totalClears);
  const prevResolveState = battle.resolveState;
  const prevStagger = battle.staggerTimer;
  let nextState = state;

  const next: ActiveBattle = {
    ...battle,
    focus,
    slowMoActive,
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
    playerStaggerTimer: Math.max(0, battle.playerStaggerTimer - dt),
    parryWindowTimer: Math.max(0, battle.parryWindowTimer - dt),
    parryRecoveryTimer: Math.max(0, battle.parryRecoveryTimer - dt),
    guardActiveTimer: Math.max(0, battle.guardActiveTimer - dt),
    flaskLockTimer: Math.max(0, battle.flaskLockTimer - dt),
    ashBurnTimer: Math.max(0, battle.ashBurnTimer - dt),
    blightDotTimer: Math.max(0, battle.blightDotTimer - dt),
    playerHitFlash: Math.max(0, battle.playerHitFlash - unscaledDt * 2.8),
    enemyHitFlash: Math.max(0, battle.enemyHitFlash - unscaledDt * 2.8),
    screenTrauma: Math.max(0, battle.screenTrauma - unscaledDt * 1.9),
    floatingTexts: battle.floatingTexts
      .map((t) => ({ ...t, age: t.age + unscaledDt }))
      .filter((t) => t.age < t.ttl),
    sparkBursts: battle.sparkBursts
      .map((s) => ({ ...s, age: s.age + unscaledDt }))
      .filter((s) => s.age < s.ttl),
  };

  if (prevStagger > 0 && next.staggerTimer <= 0) {
    next.riposteReady = false;
    next.enemyPosture = Math.round(next.enemyMaxPosture * 0.25);
  }

  // Stamina & posture recovery
  const stanceMeta = STANCE_META[next.playerStance];
  const winterStamMult = state.crucible.season === 'ashWinter' ? 0.85 : 1;
  const guardStamMult = next.guardActiveTimer > 0 || next.playerStaggerTimer > 0 ? 0.35 : 1;
  next.playerStamina = Math.min(
    next.playerMaxStamina,
    next.playerStamina + 18 * stanceMeta.staminaRegenMult * cb.staminaRegenMult * winterStamMult * guardStamMult * dt
  );
  if (next.playerStaggerTimer <= 0) {
    next.playerPosture = Math.max(0, next.playerPosture - 9.5 * dt);
  } else if (next.playerStaggerTimer <= dt) {
    next.playerPosture = 0;
  }

  // Enemy posture decays faster when healthy (Sekiro-style HP-coupled poise)
  const enemyHpRatio = next.enemyHp / Math.max(1, next.enemyMaxHp);
  if (next.staggerTimer <= 0 && !next.telegraphActive) {
    const poiseDecayScale = enemyHpRatio > 0.75 ? 1 : enemyHpRatio > 0.45 ? 0.55 : 0.22;
    next.enemyPosture = Math.max(0, next.enemyPosture - next.enemyPostureRegen * poiseDecayScale * dt);
  }

  // Verdant League coalition passive healing in boss battle
  if (next.isBoss && mods.bossRegenPerSec > 0) {
    next.playerHp = Math.min(next.playerMaxHp, next.playerHp + next.playerMaxHp * mods.bossRegenPerSec * dt);
  }

  // Phase shifts (3-phase World-Eater + 2-phase Gatekeepers)
  if (next.maxPhases === 3) {
    const targetPhase: 1 | 2 | 3 = enemyHpRatio <= 0.33 ? 3 : enemyHpRatio <= 0.66 ? 2 : 1;
    if (targetPhase > next.bossPhase) {
      next.bossPhase = targetPhase;
      next.screenTrauma = 0.9;
      next.hitStopTimer = 0.08;
      if (prof.phaseStances?.[targetPhase - 1]) {
        next.enemyStance = prof.phaseStances[targetPhase - 1];
      }
      if (targetPhase === 2) {
        next.ashBurnTimer = 6;
        pushBattleFloat(next, 'PHASE II · ASH STORM', 'center', 'crimson');
        events.push({ type: 'phase', label: 'Phase II: Ash Storm' });
      } else {
        pushBattleFloat(next, 'PHASE III · ECLIPSE CORE', 'center', 'crimson');
        events.push({ type: 'phase', label: 'Phase III: Eclipse Core' });
      }
    }
  } else if (next.maxPhases === 2) {
    const targetPhase: 1 | 2 = enemyHpRatio <= 0.5 ? 2 : 1;
    if (targetPhase > next.bossPhase) {
      next.bossPhase = targetPhase;
      next.screenTrauma = 0.8;
      next.hitStopTimer = 0.07;
      if (prof.phaseStances?.[1]) {
        next.enemyStance = prof.phaseStances[1];
      }
      pushBattleFloat(next, 'PHASE II · ENRAGED', 'center', 'crimson');
      events.push({ type: 'phase', label: `${next.enemyName} enters Phase II!` });
    }
  }

  // Player army DPS (armor, stance triangle, resolve state, stagger/horn)
  const stanceMatch = getStanceMatch(next.playerStance, next.enemyStance);
  const stanceDmgMult = stanceMatch === 'advantage' ? 1.28 : stanceMatch === 'countered' ? 0.74 : 1;
  const effectiveArmor = Math.max(0, next.enemyArmor - (next.playerStance === 'breaker' ? 0.24 : 0));
  const resolveDmgMult =
    next.resolveState === 'stalwart' ? 1.25 : next.resolveState === 'shaken' ? 0.84 : next.resolveState === 'routing' ? 0.6 : 1;
  const lockDmgMult = next.playerStaggerTimer > 0 || next.flaskLockTimer > 0 ? 0.25 : 1;
  const hornMult = next.warHornTimer > 0 ? 1.48 : 1;
  const staggerMult = next.staggerTimer > 0 ? 1.4 : 1;
  const stanceAtkMult = next.playerStance === 'breaker' ? 1.14 : next.playerStance === 'flank' ? 1.06 : 0.92;
  const effectivePlayerDps = Math.max(
    2,
    rates.armyAttack * stanceAtkMult * stanceDmgMult * (1 - effectiveArmor) * resolveDmgMult * lockDmgMult * hornMult * staggerMult
  );
  next.enemyHp = Math.max(0, next.enemyHp - effectivePlayerDps * dt);

  if (next.staggerTimer <= 0 && next.playerStaggerTimer <= 0) {
    const postureBuild =
      (4.2 + Math.min(10, rates.armyAttack / Math.max(12, next.enemyDps * 0.45))) *
      stanceMeta.postureOutMult *
      (stanceMatch === 'advantage' ? 1.3 : 1) *
      cb.postureDamageMult;
    next.enemyPosture = Math.min(next.enemyMaxPosture, next.enemyPosture + postureBuild * dt);
  }

  // Watchtower / Citadel support volley during wall raid defense
  if (next.isRaidDefense && rates.wallDefense > 0) {
    next.watchtowerVolleyTimer -= dt;
    if (next.watchtowerVolleyTimer <= 0) {
      next.watchtowerVolleyTimer = 4.2;
      const volleyDmg = Math.round(rates.wallDefense * 0.72);
      next.enemyHp = Math.max(0, next.enemyHp - volleyDmg);
      next.enemyPosture = Math.min(next.enemyMaxPosture, next.enemyPosture + 14);
      next.enemyHitFlash = 0.14;
      pushBattleFloat(next, `TOWERS -${volleyDmg}`, 'enemy', 'gold');
      pushBattleSpark(next, 0.72, 0.44, '#D9822B', 8);
    }
  }

  // Enemy passive DPS & DoTs
  const phaseMult = next.bossPhase === 3 ? 1.32 : next.bossPhase === 2 ? 1.15 : 1;
  const passiveMit =
    next.astralAegisTimer > 0
      ? 0.08
      : next.shieldWallTimer > 0
      ? 0.24
      : next.playerStaggerTimer > 0
      ? 1.4
      : stanceMeta.guardMult;
  const baseEnemyDps = next.staggerTimer > 0 ? next.enemyDps * 0.12 : next.enemyDps * phaseMult;
  const burnDps = next.ashBurnTimer > 0 ? next.playerMaxHp * 0.024 : 0;
  const blightDps = next.blightDotTimer > 0 ? next.playerMaxHp * 0.022 : 0;
  next.playerHp = Math.max(0, next.playerHp - (baseEnemyDps * passiveMit + burnDps + blightDps) * dt);

  // Trigger enemy stagger if posture filled from hits/volleys
  const checkEnemyStagger = () => {
    if (next.staggerTimer <= 0 && next.enemyPosture >= next.enemyMaxPosture) {
      next.enemyPosture = next.enemyMaxPosture;
      next.staggerTimer = 2.8;
      next.riposteReady = true;
      next.telegraphActive = false;
      next.telegraphTimer = Math.max(3.2, next.telegraphInterval / phaseMult);
      next.hitStopTimer = 0.075;
      next.screenTrauma = Math.min(1, next.screenTrauma + 0.65);
      pushBattleFloat(next, 'STAGGERED · RIPOSTE!', 'center', 'gold');
      pushBattleSpark(next, 0.7, 0.54, '#F5C451', 16);
      events.push({ type: 'guardBreak', label: 'Enemy posture shattered! Strike Riposte!', tone: 'good' });
    }
  };
  checkEnemyStagger();

  // Enemy telegraphed intent lifecycle
  if (next.telegraphActive) {
    next.telegraphWindup -= dt;
    if (next.telegraphWindup <= 0) {
      next.telegraphActive = false;
      next.telegraphTimer = Math.max(2.6, next.telegraphInterval / phaseMult);
      const isCrush = next.enemyIntent === 'crush';
      const isSweep = next.enemyIntent === 'sweep';
      const canParry = next.parryWindowTimer > 0 && (!isCrush || next.playerStance === 'breaker');

      if (next.astralAegisTimer > 0) {
        const postureCounter = Math.round(24 * cb.postureDamageMult);
        next.enemyPosture = Math.min(next.enemyMaxPosture, next.enemyPosture + postureCounter);
        next.parryWindowTimer = 0;
        pushBattleFloat(next, 'AEGIS WARDED', 'player', 'gold');
        events.push({ type: 'block', label: 'Astral Aegis negated the strike!' });
        checkEnemyStagger();
      } else if (canParry) {
        const postureCounter = Math.round((isCrush ? 48 : isSweep ? 38 : 36) * cb.postureDamageMult);
        const chipCounter = Math.round(rates.armyAttack * 1.1);
        next.enemyHp = Math.max(0, next.enemyHp - chipCounter);
        next.enemyPosture = Math.min(next.enemyMaxPosture, next.enemyPosture + postureCounter);
        next.playerStamina = Math.min(next.playerMaxStamina, next.playerStamina + 18);
        next.playerResolve = Math.min(100, next.playerResolve + 10);
        next.parriesLanded += 1;
        next.parryWindowTimer = 0;
        next.parryRecoveryTimer = 0;
        next.enemyHitFlash = 0.25;
        next.hitStopTimer = 0.075;
        next.screenTrauma = Math.min(1, next.screenTrauma + 0.75);
        pushBattleFloat(next, isCrush ? 'CRUSH DEFLECT!' : 'PARRY!', 'player', 'gold');
        pushBattleSpark(next, 0.46, 0.56, '#F5C451', 16);
        nextState = {
          ...nextState,
          crucible: { ...nextState.crucible, totalParries: nextState.crucible.totalParries + 1 },
        };
        events.push({ type: 'parry', label: `Parried ${next.telegraphLabel}!`, value: postureCounter, tone: 'good' });
        checkEnemyStagger();
      } else if (isSweep && next.playerStance === 'flank' && next.playerStaggerTimer <= 0) {
        const graze = Math.round(next.telegraphDamage * 0.24);
        next.playerHp = Math.max(0, next.playerHp - graze);
        next.enemyPosture = Math.min(next.enemyMaxPosture, next.enemyPosture + 14);
        next.playerResolve = Math.min(100, next.playerResolve + 4);
        pushBattleFloat(next, `EVADED -${graze}`, 'player', 'emerald');
        events.push({ type: 'block', label: `Flank sidestepped ${next.telegraphLabel}` });
        checkEnemyStagger();
      } else if (next.shieldWallTimer > 0 || next.guardActiveTimer > 0) {
        const blockFactor = next.shieldWallTimer > 0 ? 0.22 : isCrush ? 0.85 : 0.48 * stanceMeta.guardMult;
        const mitigated = Math.round(next.telegraphDamage * blockFactor);
        next.playerHp = Math.max(0, next.playerHp - mitigated);
        if (next.shieldWallTimer > 0) {
          const reflect = Math.round(next.telegraphDamage * 0.35);
          next.enemyHp = Math.max(0, next.enemyHp - reflect);
          next.enemyPosture = Math.min(next.enemyMaxPosture, next.enemyPosture + Math.round(28 * cb.postureDamageMult));
          pushBattleFloat(next, `BLOCKED -${mitigated}`, 'player', 'neutral');
          events.push({ type: 'block', label: `Shield Wall held! Counter -${reflect}`, value: reflect });
          checkEnemyStagger();
        } else {
          next.playerPosture = Math.min(next.playerMaxPosture, next.playerPosture + next.telegraphPostureHit * (isCrush ? 1.25 : 0.72));
          next.playerStamina = Math.max(0, next.playerStamina - 14);
          pushBattleFloat(next, isCrush ? `CRUSHED -${mitigated}` : `GUARD -${mitigated}`, 'player', isCrush ? 'crimson' : 'neutral');
          if (next.playerPosture >= next.playerMaxPosture || next.playerStamina <= 0.1) {
            next.playerStaggerTimer = 1.65;
            next.playerResolve = Math.max(0, next.playerResolve - 14);
            next.screenTrauma = 0.85;
            pushBattleFloat(next, 'GUARD BROKEN!', 'player', 'crimson');
            events.push({ type: 'guardBreak', label: 'Your line staggered — guard broken!', tone: 'danger' });
          } else {
            events.push({ type: 'block', label: `Guarded ${next.telegraphLabel} (-${mitigated})`, value: mitigated });
          }
        }
      } else {
        const hitDmg = Math.round(next.telegraphDamage * (next.playerStaggerTimer > 0 ? 1.35 : 1));
        next.playerHp = Math.max(0, next.playerHp - hitDmg);
        next.playerPosture = Math.min(next.playerMaxPosture, next.playerPosture + next.telegraphPostureHit);
        next.playerResolve = Math.max(0, next.playerResolve - next.telegraphResolveHit);
        next.playerHitFlash = 0.28;
        next.screenTrauma = Math.min(1, next.screenTrauma + 0.85);
        pushBattleFloat(next, `-${hitDmg}`, 'player', 'crimson');
        if (next.isBoss && next.bossPhase >= 2) next.ashBurnTimer = 4.5;
        if (next.enemyIntent === 'blight') {
          next.blightDotTimer = 5.5;
          pushBattleFloat(next, 'BLIGHTED!', 'player', 'blight');
          if (next.telegraphBlightAdd > 0) {
            nextState = {
              ...nextState,
              crucible: {
                ...nextState.crucible,
                blight: Math.min(100, nextState.crucible.blight + next.telegraphBlightAdd),
              },
            };
          }
        }
        if (next.playerPosture >= next.playerMaxPosture && next.playerStaggerTimer <= 0) {
          next.playerStaggerTimer = 1.5;
          pushBattleFloat(next, 'STAGGERED!', 'player', 'crimson');
        }
        events.push({ type: 'hitPlayer', label: `${next.telegraphLabel} -${hitDmg}`, value: hitDmg, tone: 'danger' });
      }
    }
  } else if (next.staggerTimer <= 0) {
    next.telegraphTimer -= dt;
    if (next.telegraphTimer <= 0) {
      next.telegraphActive = true;
      if (next.isRaidDefense) {
        const cycle = [
          { type: 'cleave' as const, label: 'Breaching Charge', mult: 2.8, wind: 1.4, pHit: 32, rHit: 10 },
          { type: 'sweep' as const, label: 'Raider Scythe', mult: 2.4, wind: 1.28, pHit: 26, rHit: 12 },
          { type: 'crush' as const, label: 'Battering Ram', mult: 3.3, wind: 1.62, pHit: 46, rHit: 15 },
        ];
        const pick = cycle[next.enemyIntentIndex % cycle.length];
        next.enemyIntentIndex += 1;
        next.enemyIntent = pick.type;
        next.telegraphLabel = pick.label;
        next.telegraphDamage = Math.round(next.enemyDps * pick.mult);
        const w = Math.max(0.75, pick.wind * cb.enemyWindupMult);
        next.telegraphWindup = w;
        next.telegraphMaxWindup = w;
        next.telegraphPostureHit = pick.pHit;
        next.telegraphResolveHit = pick.rHit;
        next.telegraphBlightAdd = 0;
      } else {
        const pick = prof.intents[next.enemyIntentIndex % prof.intents.length];
        next.enemyIntentIndex += 1;
        next.enemyIntent = pick.type;
        next.telegraphLabel = pick.label;
        next.telegraphDamage = Math.round(stage.telegraphDamage * pick.damageMult * phaseMult * ngScale * cb.enemyDamageMult);
        const w = Math.max(0.68, (pick.windupSec / Math.sqrt(phaseMult)) * cb.enemyWindupMult);
        next.telegraphWindup = w;
        next.telegraphMaxWindup = w;
        next.telegraphPostureHit = pick.postureHit;
        next.telegraphResolveHit = pick.resolveHit;
        next.telegraphBlightAdd = pick.blightAdd ?? 0;
      }
      events.push({ type: 'telegraph', label: `${next.telegraphLabel}` });
    }
  }

  // Update resolve state transitions
  next.resolveState = getResolveState(next.playerResolve);
  if (prevResolveState !== 'routing' && next.resolveState === 'routing') {
    pushBattleFloat(next, 'HOST ROUTING!', 'center', 'crimson');
    events.push({ type: 'rout', label: 'Army resolve broke — output severely weakened!', tone: 'danger' });
  } else if (prevResolveState !== 'stalwart' && next.resolveState === 'stalwart') {
    pushBattleFloat(next, 'STALWART!', 'player', 'gold');
    events.push({ type: 'stalwart', label: 'Host stands stalwart (+25% damage)!', tone: 'good' });
  }

  // Victory resolution
  if (next.enemyHp <= 0) {
    next.outcome = 'victory';
    next.outcomeDelay = 0.35;
    next.slowMoActive = false;
    const hpLostFrac = Math.max(0, 1 - next.playerHp / Math.max(1, next.playerMaxHp));
    const { army, lost } = applyArmyCasualties(nextState.army, hpLostFrac * 0.34);
    next.casualties = lost;
    const tormentMult = getTormentMultiplier(nextState.crucible.activeTorments);

    if (next.isRaidDefense) {
      const r = nextState.crucible.raid;
      const goldBounty = Math.round(r.tributeGold * 0.95 * tormentMult);
      const knowBounty = Math.round(14 * nextState.epoch * tormentMult);
      const oathGain = Math.max(2, Math.round((1 + nextState.epoch * 0.5) * tormentMult));
      next.lastReward = { land: 0, gold: goldBounty, shards: 1, knowledge: knowBounty };
      next.oathstonesEarned = oathGain;
      events.push({ type: 'victory', label: `Repelled ${r.enemyName}! (+${oathGain} Oathstones)`, tone: 'good' });
      return {
        state: {
          ...nextState,
          resources: {
            ...nextState.resources,
            gold: nextState.resources.gold + goldBounty,
            knowledge: nextState.resources.knowledge + knowBounty,
            shards: nextState.resources.shards + 1,
          },
          army,
          corpses: nextState.corpses + lost,
          morale: Math.min(100, nextState.morale + 6),
          totalBattlesWon: nextState.totalBattlesWon + 1,
          victory: { ...nextState.victory, totalCasualties: nextState.victory.totalCasualties + lost },
          crucible: {
            ...nextState.crucible,
            raidsRepelled: nextState.crucible.raidsRepelled + 1,
            oathstones: nextState.crucible.oathstones + oathGain,
            lifetimeOathstones: nextState.crucible.lifetimeOathstones + oathGain,
            raid: spawnNextRaid(nextState.epoch, r.raidCount + 1, nextState.crucible.activeTorments),
          },
          chronicle: appendChronicle(
            nextState,
            `Sallied forth and shattered ${r.enemyName} (+${goldBounty} Gold, +${oathGain} Oathstones, ${lost} fallen).`,
            'good',
            nowMs
          ),
        },
        battle: next,
        events,
      };
    }

    const firstClear = !nextState.clearedStages.includes(stage.index);
    const mult = (firstClear ? 1 : 0.45) * tormentMult;
    const reward = {
      land: firstClear ? stage.reward.land : Math.max(2, Math.round(stage.reward.land * 0.25)),
      gold: Math.round(stage.reward.gold * mult),
      shards: firstClear ? Math.round(stage.reward.shards * tormentMult) : Math.max(1, Math.floor(stage.reward.shards * 0.35)),
      knowledge: Math.round(stage.reward.knowledge * mult),
    };
    const oathGain = Math.max(1, Math.round(prof.oathstoneReward * (firstClear ? 1 : 0.35) * tormentMult));
    next.lastReward = reward;
    next.oathstonesEarned = oathGain;

    const nextRes = {
      ...nextState.resources,
      gold: nextState.resources.gold + reward.gold,
      shards: nextState.resources.shards + reward.shards,
      knowledge: nextState.resources.knowledge + reward.knowledge,
    };

    let nextBloodstain = nextState.crucible.bloodstain;
    if (nextBloodstain && nextBloodstain.stageIndex === stage.index) {
      nextRes.gold += nextBloodstain.gold;
      nextRes.knowledge += nextBloodstain.knowledge;
      nextRes.shards += nextBloodstain.shards;
      nextBloodstain = null;
      next.bloodstainRecovered = true;
      next.bloodstainAvailable = false;
      events.push({ type: 'bloodstainRecover', label: 'Bloodstain reclaimed!', tone: 'good' });
    }

    const nextOwnedRelics = [...nextState.crucible.ownedRelics];
    if (firstClear && prof.firstClearRelicId && !nextOwnedRelics.includes(prof.firstClearRelicId)) {
      nextOwnedRelics.push(prof.firstClearRelicId);
      next.relicUnlockedName = RELIC_MAP[prof.firstClearRelicId]?.name ?? prof.firstClearRelicId;
    }

    const nextMemories = [...nextState.crucible.bossMemories];
    if (firstClear && prof.memoryName && !nextMemories.includes(prof.memoryName)) {
      nextMemories.push(prof.memoryName);
    }

    const nextCleared = firstClear ? [...nextState.clearedStages, stage.index] : nextState.clearedStages;
    const nextEpoch = stage.epochUnlock && stage.epochUnlock > nextState.epoch ? stage.epochUnlock : nextState.epoch;
    let nextDaily = bumpDaily(nextState, 'battle', 1);
    nextDaily = bumpDaily({ ...nextState, daily: nextDaily }, 'goldEarned', reward.gold);
    let nextVictory = { ...nextState.victory, totalCasualties: nextState.victory.totalCasualties + lost };
    let nextDoom = stage.isBoss ? 0 : Math.max(0, nextState.doom - 3);
    let highestTormentCleared = nextState.crucible.highestTormentCleared;

    if (stage.isBoss) {
      const clearSec = Math.max(1, Math.round((nowMs - nextState.startedAt) / 1000));
      nextVictory = {
        bossCleared: true,
        totalClears: nextState.victory.totalClears + 1,
        fastestClearSec: nextState.victory.fastestClearSec === 0 ? clearSec : Math.min(nextState.victory.fastestClearSec, clearSec),
        lastClearDurationSec: clearSec,
        totalCasualties: nextVictory.totalCasualties,
      };
      highestTormentCleared = Math.max(highestTormentCleared, nextState.crucible.activeTorments.length);
      nextDoom = 0;
      events.push({ type: 'bossVictory', label: 'Jörmun-Kael felled!' });
    } else {
      events.push({ type: 'victory', label: `Conquered ${stage.name} (+${oathGain} Oathstones)` });
    }

    const relicNote = next.relicUnlockedName ? ` · Relic: ${next.relicUnlockedName}` : '';
    const chronicle = appendChronicle(
      nextState,
      stage.isBoss
        ? `Felled Jörmun-Kael (+${oathGain} Oathstones, ${next.parriesLanded} parries, ${lost} fallen)${relicNote}.`
        : `Captured ${stage.name}: +${reward.land} Land, +${oathGain} Oathstones (${lost} fallen)${relicNote}.`,
      'good',
      nowMs
    );

    return {
      state: {
        ...nextState,
        epoch: nextEpoch,
        land: nextState.land + reward.land,
        corpses: nextState.corpses + lost,
        resources: nextRes,
        army,
        clearedStages: nextCleared,
        victory: nextVictory,
        doom: nextDoom,
        totalBattlesWon: nextState.totalBattlesWon + 1,
        daily: nextDaily,
        crucible: {
          ...nextState.crucible,
          bloodstain: nextBloodstain,
          ownedRelics: nextOwnedRelics,
          bossMemories: nextMemories,
          oathstones: nextState.crucible.oathstones + oathGain,
          lifetimeOathstones: nextState.crucible.lifetimeOathstones + oathGain,
          highestTormentCleared,
        },
        chronicle,
      },
      battle: next,
      events,
    };
  }

  // Defeat resolution
  if (next.playerHp <= 0) {
    next.outcome = 'defeat';
    next.outcomeDelay = 0.55;
    next.slowMoActive = false;

    if (next.isRaidDefense) {
      const breached = pillageSettlement(nextState, nowMs, 0.9, `${next.enemyName} broke your sortie and sacked the gates!`);
      next.casualties = Math.max(0, breached.corpses - nextState.corpses);
      events.push({ type: 'defeat', label: `Sortie broken by ${next.enemyName}!`, tone: 'danger' });
      return { state: breached, battle: next, events };
    }

    const { army, lost } = applyArmyCasualties(nextState.army, 0.56);
    next.casualties = lost;
    const dropFrac = cb.dropWealthFrac;
    const lostGold = Math.floor(nextState.resources.gold * dropFrac);
    const lostKnowledge = Math.floor(nextState.resources.knowledge * dropFrac);
    const lostShards = Math.floor(nextState.resources.shards * dropFrac);
    const hadPrevious = Boolean(nextState.crucible.bloodstain);
    const hasDrop = lostGold + lostKnowledge + lostShards > 0;
    const newStain: BloodstainState | null = hasDrop
      ? {
          stageIndex: stage.index,
          stageName: stage.name,
          gold: lostGold,
          knowledge: lostKnowledge,
          shards: lostShards,
          createdAt: Math.floor(nowMs),
        }
      : null;

    if (hasDrop) {
      events.push({
        type: 'bloodstainDrop',
        label: hadPrevious
          ? `Prior Bloodstain shattered! Dropped ${lostGold}g / ${lostKnowledge}k / ${lostShards}s.`
          : `Bloodstain left at ${stage.name} (${lostGold}g / ${lostKnowledge}k / ${lostShards}s).`,
        tone: 'danger',
      });
    }
    events.push({ type: 'defeat', label: `Host shattered at ${stage.name}`, tone: 'danger' });

    const stainNote = hasDrop
      ? hadPrevious
        ? ` Prior Bloodstain lost forever. Dropped ${lostGold}g, ${lostKnowledge}k, ${lostShards}s.`
        : ` Left Bloodstain (${lostGold}g, ${lostKnowledge}k, ${lostShards}s).`
      : '';

    return {
      state: {
        ...nextState,
        resources: {
          ...nextState.resources,
          gold: Math.max(0, nextState.resources.gold - lostGold),
          knowledge: Math.max(0, nextState.resources.knowledge - lostKnowledge),
          shards: Math.max(0, nextState.resources.shards - lostShards),
        },
        army,
        corpses: nextState.corpses + lost,
        morale: Math.max(10, nextState.morale - 10),
        victory: { ...nextState.victory, totalCasualties: nextState.victory.totalCasualties + lost },
        crucible: {
          ...nextState.crucible,
          bloodstain: newStain,
          blight: Math.min(100, nextState.crucible.blight + 4),
        },
        chronicle: appendChronicle(
          nextState,
          `Host shattered at ${stage.name} (${lost} fallen).${stainNote}`,
          'danger',
          nowMs
        ),
      },
      battle: next,
      events,
    };
  }

  return { state: nextState, battle: next, events };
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
  accumulators: { starve: number; immigrate: number; plague: number; goldFrac: number },
  inBattle = false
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

  // Doom clock — reaching 100% triggers a forced Cycle Fall (unless in endless mode)
  const prevDoom = state.doom;
  const doom = Math.min(100, prevDoom + (rates.doomPerMin / 60) * dt);
  if (prevDoom < 100 && doom >= 100 && !state.endlessMode) {
    chronicle = appendChronicle({ ...state, chronicle }, 'The Eclipse reached 100%. The cycle falls into ash.', 'danger', nowMs);
    events.push({ type: 'cycleFall', label: 'The Eclipse consumes the realm.', tone: 'danger' });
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

  // Crucible survival simulation (seasons, blizzards, blight/corruption/zealotry, dilemmas, raids)
  const crucibleStep = stepCrucibleTick(state, rates, dt, nowMs, inBattle);
  state = crucibleStep.state;
  if (crucibleStep.events.length > 0) {
    events.push(...crucibleStep.events);
  }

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

  // Fair offline guard: halt Doom ignition at 99.0% and queue raid warning instead of killing offline players
  const maxOfflineDoom = state.doom >= 99 ? state.doom : 99.0;
  const doomAdded = Number(Math.max(0, Math.min(maxOfflineDoom - state.doom, (rates.doomPerMin / 60) * cappedSec * 0.45)).toFixed(1));
  let nextRaid = { ...state.crucible.raid };
  let raidQueued = false;
  if (state.population >= 4 || state.clearedStages.length > 0) {
    const reducedEta = nextRaid.etaSec - cappedSec * 0.4;
    if (reducedEta <= 60) {
      nextRaid = { ...nextRaid, phase: 'gates', etaSec: 90 };
      raidQueued = true;
    } else {
      nextRaid.etaSec = reducedEta;
      if (reducedEta <= 90) nextRaid.phase = 'approaching';
      else if (reducedEta <= 200) nextRaid.phase = 'scouting';
    }
  }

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
      crucible: {
        ...state.crucible,
        raid: nextRaid,
      },
      chronicle: appendChronicle(
        state,
        raidQueued
          ? `Returned after away period — scouts report ${nextRaid.enemyName} massing at the gates!`
          : starvationOccurred
          ? `Returned after away period. Granaries emptied (${popLost} lost).`
          : `Returned to empire and collected offline production.`,
        raidQueued || starvationOccurred ? 'warn' : 'good',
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
      raidQueued,
    },
  };
}

export function ascendEmpire(state: EmpireState, nowMs: number = Date.now()): EmpireState {
  const bonusShards = state.victory.bossCleared ? 10 : Math.max(2, state.epoch * 2);
  const earnedOathstones = calculateOathstoneReward(state);
  const c = state.crucible;
  return createInitialState(nowMs, state.empireName, {
    ascensions: state.ascensions + 1,
    shards: state.resources.shards + bonusShards,
    shop: { ...state.shop },
    achievements: [...state.achievements],
    claimedAchievements: [...state.claimedAchievements],
    totalClears: state.victory.totalClears,
    fastestClearSec: state.victory.fastestClearSec,
    dailyScore: state.daily.dailyScore,
    crucible: {
      ownedRelics: c.ownedRelics,
      equippedRelics: c.equippedRelics,
      recallBells: c.recallBells,
      bossMemories: c.bossMemories,
      oathstones: c.oathstones + earnedOathstones,
      lifetimeOathstones: c.lifetimeOathstones + earnedOathstones,
      pyreUpgrades: c.pyreUpgrades,
      nextCycleTorments: c.nextCycleTorments,
      cycleFalls: c.cycleFalls,
      highestTormentCleared: c.highestTormentCleared,
      totalParries: c.totalParries,
      totalRipostes: c.totalRipostes,
      raidsRepelled: c.raidsRepelled,
    },
    startChronicle: `Ascended to Cycle ${state.ascensions + 2}. Kindled +${earnedOathstones} Oathstones (${c.nextCycleTorments.length} Torment Seals).`,
  });
}

export function executeCycleFall(state: EmpireState, nowMs: number = Date.now(), reason = 'The Eclipse consumed the valley.'): {
  state: EmpireState;
  earnedOathstones: number;
} {
  const res = triggerCycleFall(state, nowMs, reason);
  const next = createInitialState(nowMs, state.empireName, {
    ascensions: state.ascensions,
    shards: Math.max(2, Math.floor(state.resources.shards * 0.5)),
    shop: { ...state.shop },
    achievements: [...state.achievements],
    claimedAchievements: [...state.claimedAchievements],
    totalClears: state.victory.totalClears,
    fastestClearSec: state.victory.fastestClearSec,
    dailyScore: state.daily.dailyScore,
    crucible: res.carry,
    startChronicle: res.chronicleText,
  });
  return { state: next, earnedOathstones: res.earnedOathstones };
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
  base.crucible = sanitizeCrucibleState(obj.crucible, nowMs);
  return base;
}
