import { FACTIONS, JOBS, STAGES, UNIT_MAP } from './catalog';
import {
  DILEMMAS,
  DILEMMA_MAP,
  getPyreUpgradeCost,
  PYRE_UPGRADE_MAP,
  RELIC_MAP,
  SEASONS,
  SEASON_DURATION_SEC,
  SEASON_ORDER,
  STAGE_SOULS_PROFILES,
  TORMENT_SEALS,
  WORKER_PRESETS,
} from './crucibleData';
import type {
  ActiveBattle,
  ActiveDecreeMod,
  BloodstainState,
  CombatStance,
  CrucibleState,
  EmpireState,
  FloatingBattleText,
  JobId,
  PartialCost,
  PyreUpgradeId,
  RaidState,
  RateSummary,
  ResolveState,
  ResourceKey,
  SeasonId,
  SimEvent,
  TormentSealId,
  UnitId,
  WorkerPresetId,
} from './types';

const RAID_NAMES = [
  'Ash-Skin Reavers',
  'Mirewolf Raiders',
  'Broken-Oath Freeblades',
  'Cinderhorn Pillagers',
  'Ironjaw Outriders',
  'Eclipse Zealots',
  'Dreadbanner Vanguard',
];

const ALL_PYRE_IDS: PyreUpgradeId[] = [
  'kindledFlasks',
  'ironPoise',
  'enduringStamina',
  'winterStores',
  'purifyingAsh',
  'bloodstainGrace',
  'tacticalFocus',
  'ancestralDrills',
];

const ALL_TORMENT_IDS: TormentSealId[] = TORMENT_SEALS.map((t) => t.id);

function clamp(v: number, min: number, max: number): number {
  return Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : min;
}

export function createEmptyPyreUpgrades(): Record<PyreUpgradeId, number> {
  return {
    kindledFlasks: 0,
    ironPoise: 0,
    enduringStamina: 0,
    winterStores: 0,
    purifyingAsh: 0,
    bloodstainGrace: 0,
    tacticalFocus: 0,
    ancestralDrills: 0,
  };
}

export function getTormentMultiplier(torments: TormentSealId[]): number {
  let mult = 1;
  for (const id of torments) {
    const def = TORMENT_SEALS.find((t) => t.id === id);
    if (def) mult += def.oathBonus;
  }
  return Number(mult.toFixed(2));
}

export function hasTorment(state: EmpireState, id: TormentSealId): boolean {
  return state.crucible.activeTorments.includes(id);
}

export function spawnNextRaid(
  epoch: number,
  raidCount: number,
  torments: TormentSealId[],
  rng: () => number = Math.random
): RaidState {
  const bloodmoon = torments.includes('bloodmoonRaids');
  const baseEta = Math.max(210, 420 - epoch * 32 - Math.min(120, raidCount * 14));
  const etaSec = Math.round(baseEta * (bloodmoon ? 0.65 : 1));
  const stances: CombatStance[] = ['flank', 'bulwark', 'breaker'];
  const stance = stances[(raidCount + epoch + Math.floor(rng() * 3)) % stances.length];
  const strength = Math.round(
    (180 + raidCount * 115) * Math.pow(2.05, Math.max(0, epoch - 1)) * (1 + raidCount * 0.14) * (bloodmoon ? 1.45 : 1)
  );
  const name = RAID_NAMES[(raidCount + epoch - 1) % RAID_NAMES.length];
  return {
    phase: 'calm',
    etaSec,
    enemyName: name,
    strength,
    stance,
    tributeGold: Math.max(28, Math.round(strength * 0.22)),
    tributeFood: Math.max(45, Math.round(strength * 0.34)),
    raidCount,
  };
}

export function createInitialCrucibleState(carry?: Partial<CrucibleState>, migratedNotice = false): CrucibleState {
  const pyre = { ...createEmptyPyreUpgrades(), ...(carry?.pyreUpgrades ?? {}) };
  const nextTorments = Array.isArray(carry?.nextCycleTorments) ? [...carry.nextCycleTorments] : [];
  const startBells = (carry?.recallBells ?? 0) + (pyre.bloodstainGrace >= 3 ? 1 : 0);
  return {
    year: 1,
    season: 'thaw',
    seasonProgress: 0,
    blizzardActive: false,
    hearthLit: true,
    blight: 0,
    corruption: 0,
    zealotry: 10,
    activeDecrees: [],
    pendingDilemmaId: null,
    queuedDilemmaId: null,
    dilemmaCooldownSec: 155,
    resolvedDilemmas: [],
    raid: spawnNextRaid(1, 0, nextTorments, () => 0.2),
    bloodstain: null,
    ownedRelics: Array.isArray(carry?.ownedRelics) ? Array.from(new Set(carry.ownedRelics)).slice(0, 24) : [],
    equippedRelics: Array.isArray(carry?.equippedRelics) ? Array.from(new Set(carry.equippedRelics)).slice(0, 3) : [],
    recallBells: clamp(Math.floor(startBells), 0, 99),
    bossMemories: Array.isArray(carry?.bossMemories) ? Array.from(new Set(carry.bossMemories)).slice(0, 16) : [],
    oathstones: clamp(Math.floor(carry?.oathstones ?? 0), 0, 1_000_000),
    lifetimeOathstones: clamp(Math.floor(carry?.lifetimeOathstones ?? 0), 0, 10_000_000),
    pyreUpgrades: pyre,
    activeTorments: nextTorments,
    nextCycleTorments: nextTorments,
    cycleFalls: clamp(Math.floor(carry?.cycleFalls ?? 0), 0, 10_000),
    highestTormentCleared: clamp(Math.floor(carry?.highestTormentCleared ?? 0), 0, 12),
    totalParries: clamp(Math.floor(carry?.totalParries ?? 0), 0, 1_000_000),
    totalRipostes: clamp(Math.floor(carry?.totalRipostes ?? 0), 0, 1_000_000),
    raidsRepelled: clamp(Math.floor(carry?.raidsRepelled ?? 0), 0, 1_000_000),
    migratedNotice,
  };
}

export function sanitizeCrucibleState(raw: unknown, nowMs: number): CrucibleState {
  if (!raw || typeof raw !== 'object') {
    return createInitialCrucibleState(undefined, true);
  }
  const o = raw as Record<string, unknown>;
  const season: SeasonId =
    o.season === 'thaw' || o.season === 'highsun' || o.season === 'cinderfall' || o.season === 'ashWinter'
      ? o.season
      : 'thaw';

  const pyre = createEmptyPyreUpgrades();
  if (o.pyreUpgrades && typeof o.pyreUpgrades === 'object') {
    const pObj = o.pyreUpgrades as Record<string, unknown>;
    for (const id of ALL_PYRE_IDS) {
      pyre[id] = Math.floor(clamp(Number(pObj[id] ?? 0), 0, PYRE_UPGRADE_MAP[id].maxLevel));
    }
  }

  const ownedRelics = Array.isArray(o.ownedRelics)
    ? Array.from(new Set(o.ownedRelics.filter((x): x is string => typeof x === 'string' && Boolean(RELIC_MAP[x])))).slice(0, 24)
    : [];
  const equippedRelics = Array.isArray(o.equippedRelics)
    ? Array.from(new Set(o.equippedRelics.filter((x): x is string => typeof x === 'string' && ownedRelics.includes(x)))).slice(0, 3)
    : [];

  const activeTorments = Array.isArray(o.activeTorments)
    ? Array.from(new Set(o.activeTorments.filter((x): x is TormentSealId => typeof x === 'string' && ALL_TORMENT_IDS.includes(x as TormentSealId))))
    : [];
  const nextCycleTorments = Array.isArray(o.nextCycleTorments)
    ? Array.from(new Set(o.nextCycleTorments.filter((x): x is TormentSealId => typeof x === 'string' && ALL_TORMENT_IDS.includes(x as TormentSealId))))
    : [];

  const activeDecrees: ActiveDecreeMod[] = Array.isArray(o.activeDecrees)
    ? o.activeDecrees
        .filter((d): d is ActiveDecreeMod => Boolean(d) && typeof d === 'object' && typeof (d as ActiveDecreeMod).id === 'string')
        .filter((d) => Number(d.expiresAt) > nowMs)
        .slice(0, 8)
        .map((d) => ({
          id: String(d.id).slice(0, 40),
          label: String(d.label ?? 'Decree').slice(0, 48),
          expiresAt: Math.floor(clamp(Number(d.expiresAt), nowMs, nowMs + 86_400_000)),
          ...(typeof d.prodMult === 'number' ? { prodMult: clamp(d.prodMult, 0.25, 3) } : {}),
          ...(typeof d.foodMult === 'number' ? { foodMult: clamp(d.foodMult, 0.25, 3) } : {}),
          ...(typeof d.attackMult === 'number' ? { attackMult: clamp(d.attackMult, 0.25, 3) } : {}),
          ...(typeof d.doomMult === 'number' ? { doomMult: clamp(d.doomMult, 0.25, 3) } : {}),
          ...(typeof d.blightDeltaPerMin === 'number' ? { blightDeltaPerMin: clamp(d.blightDeltaPerMin, -10, 10) } : {}),
          ...(typeof d.moraleDelta === 'number' ? { moraleDelta: clamp(d.moraleDelta, -50, 50) } : {}),
        }))
    : [];

  let raid = spawnNextRaid(1, 0, activeTorments, () => 0.2);
  if (o.raid && typeof o.raid === 'object') {
    const r = o.raid as Record<string, unknown>;
    const phase =
      r.phase === 'calm' || r.phase === 'scouting' || r.phase === 'approaching' || r.phase === 'gates'
        ? r.phase
        : 'calm';
    const stance: CombatStance =
      r.stance === 'bulwark' || r.stance === 'flank' || r.stance === 'breaker' ? r.stance : 'flank';
    raid = {
      phase,
      etaSec: clamp(Number(r.etaSec ?? 360), 0, 3600),
      enemyName: typeof r.enemyName === 'string' && r.enemyName.trim() ? r.enemyName.slice(0, 48) : 'Ash-Skin Reavers',
      strength: Math.floor(clamp(Number(r.strength ?? 180), 40, 1_000_000_000)),
      stance,
      tributeGold: Math.floor(clamp(Number(r.tributeGold ?? 35), 10, 1_000_000_000)),
      tributeFood: Math.floor(clamp(Number(r.tributeFood ?? 55), 15, 1_000_000_000)),
      raidCount: Math.floor(clamp(Number(r.raidCount ?? 0), 0, 100_000)),
    };
  }

  let bloodstain: BloodstainState | null = null;
  if (o.bloodstain && typeof o.bloodstain === 'object') {
    const b = o.bloodstain as Record<string, unknown>;
    bloodstain = {
      stageIndex: Math.floor(clamp(Number(b.stageIndex ?? 0), 0, STAGES.length - 1)),
      stageName: typeof b.stageName === 'string' ? b.stageName.slice(0, 48) : STAGES[0].name,
      gold: Math.floor(clamp(Number(b.gold ?? 0), 0, 1_000_000_000)),
      knowledge: Math.floor(clamp(Number(b.knowledge ?? 0), 0, 1_000_000_000)),
      shards: Math.floor(clamp(Number(b.shards ?? 0), 0, 1_000_000)),
      createdAt: Math.floor(clamp(Number(b.createdAt ?? nowMs), 0, nowMs + 60_000)),
    };
  }

  const pendingDilemmaId =
    typeof o.pendingDilemmaId === 'string' && DILEMMA_MAP[o.pendingDilemmaId] ? o.pendingDilemmaId : null;
  const queuedDilemmaId =
    typeof o.queuedDilemmaId === 'string' && DILEMMA_MAP[o.queuedDilemmaId] ? o.queuedDilemmaId : null;

  return {
    year: Math.floor(clamp(Number(o.year ?? 1), 1, 100_000)),
    season,
    seasonProgress: clamp(Number(o.seasonProgress ?? 0), 0, 0.9999),
    blizzardActive: Boolean(o.blizzardActive),
    hearthLit: typeof o.hearthLit === 'boolean' ? o.hearthLit : true,
    blight: clamp(Number(o.blight ?? 0), 0, 100),
    corruption: clamp(Number(o.corruption ?? 0), 0, 100),
    zealotry: clamp(Number(o.zealotry ?? 10), 0, 100),
    activeDecrees,
    pendingDilemmaId,
    queuedDilemmaId,
    dilemmaCooldownSec: clamp(Number(o.dilemmaCooldownSec ?? 155), 0, 3600),
    resolvedDilemmas: Array.isArray(o.resolvedDilemmas)
      ? o.resolvedDilemmas.filter((x): x is string => typeof x === 'string').slice(-32)
      : [],
    raid,
    bloodstain,
    ownedRelics,
    equippedRelics,
    recallBells: Math.floor(clamp(Number(o.recallBells ?? 0), 0, 99)),
    bossMemories: Array.isArray(o.bossMemories)
      ? Array.from(new Set(o.bossMemories.filter((x): x is string => typeof x === 'string'))).slice(0, 16)
      : [],
    oathstones: Math.floor(clamp(Number(o.oathstones ?? 0), 0, 1_000_000)),
    lifetimeOathstones: Math.floor(clamp(Number(o.lifetimeOathstones ?? 0), 0, 10_000_000)),
    pyreUpgrades: pyre,
    activeTorments,
    nextCycleTorments,
    cycleFalls: Math.floor(clamp(Number(o.cycleFalls ?? 0), 0, 10_000)),
    highestTormentCleared: Math.floor(clamp(Number(o.highestTormentCleared ?? 0), 0, 12)),
    totalParries: Math.floor(clamp(Number(o.totalParries ?? 0), 0, 1_000_000)),
    totalRipostes: Math.floor(clamp(Number(o.totalRipostes ?? 0), 0, 1_000_000)),
    raidsRepelled: Math.floor(clamp(Number(o.raidsRepelled ?? 0), 0, 1_000_000)),
    migratedNotice: Boolean(o.migratedNotice),
  };
}

export function getScaledTechCost(baseCost: PartialCost, tier: number): PartialCost {
  const mults: Record<number, number> = { 1: 1.35, 2: 2.25, 3: 3.7, 4: 6.0, 5: 9.2 };
  const m = mults[tier] ?? 1.5;
  const out: PartialCost = {};
  for (const [k, v] of Object.entries(baseCost)) {
    if (typeof v === 'number' && v > 0) {
      out[k as ResourceKey] = Math.ceil(v * m);
    }
  }
  return out;
}

export function getCrucibleBonuses(crucible: CrucibleState, nowMs: number) {
  const pyre = crucible.pyreUpgrades;
  const torments = crucible.activeTorments;
  const memBonus = crucible.bossMemories.length * 0.08;

  let attackMult = 1 + pyre.ancestralDrills * 0.12 + memBonus;
  let hpMult = 1 + pyre.ancestralDrills * 0.12 + memBonus * 0.75;
  let prodMult = 1 + pyre.ancestralDrills * 0.08;
  let foodMult = 1;
  let knowledgeMult = 1;
  let goldMult = 1;
  let storageMult = 1 + pyre.winterStores * 0.14;
  let fuelMult = Math.max(0.32, 1 - pyre.winterStores * 0.08);
  let postureDamageMult = 1 + memBonus * 0.6;
  let parryWindowSec = 0.29 + pyre.ironPoise * 0.018;
  let playerPoiseMult = 1 + pyre.ironPoise * 0.12;
  let playerMaxStamina = 100 + pyre.enduringStamina * 12;
  let staminaRegenMult = 1 + pyre.enduringStamina * 0.09;
  let blightRateMult = Math.max(0.35, 1 - pyre.purifyingAsh * 0.1);
  let blightFlatPerMin = 0;
  let doomMult = 1;
  let resolveBonus = pyre.purifyingAsh * 5;
  let flaskHealFrac = 0.32;
  let flasksMax = 3 + pyre.kindledFlasks;
  let focusEfficiency = 1 + pyre.tacticalFocus * 0.18;
  let dropWealthFrac = Math.max(0.18, 0.45 - pyre.bloodstainGrace * 0.06);
  let corruptionFloor = 0;
  let moraleDelta = 0;

  for (const id of crucible.equippedRelics) {
    const r = RELIC_MAP[id];
    if (!r) continue;
    corruptionFloor += r.corruptionFloor;
    if (r.attackMult) attackMult *= r.attackMult;
    if (r.hpMult) hpMult *= r.hpMult;
    if (r.postureDamageMult) postureDamageMult *= r.postureDamageMult;
    if (r.parryWindowBonusSec) parryWindowSec += r.parryWindowBonusSec;
    if (r.staminaRegenMult) staminaRegenMult *= r.staminaRegenMult;
    if (r.knowledgeMult) knowledgeMult *= r.knowledgeMult;
    if (r.goldMult) goldMult *= r.goldMult;
    if (r.blightPerMin) blightFlatPerMin += r.blightPerMin;
    if (r.doomMult) doomMult *= r.doomMult;
    if (r.resolveBonus) resolveBonus += r.resolveBonus;
    if (r.flaskHealBonus) flaskHealFrac += r.flaskHealBonus;
  }

  for (const d of crucible.activeDecrees) {
    if (d.expiresAt <= nowMs) continue;
    if (d.prodMult) prodMult *= d.prodMult;
    if (d.foodMult) foodMult *= d.foodMult;
    if (d.attackMult) attackMult *= d.attackMult;
    if (d.doomMult) doomMult *= d.doomMult;
    if (d.blightDeltaPerMin) blightFlatPerMin += d.blightDeltaPerMin;
    if (d.moraleDelta) moraleDelta += d.moraleDelta;
  }

  // Equilibrium meter modifiers
  // Blight drags down output & morale
  if (crucible.blight >= 70) {
    prodMult *= 0.68;
    moraleDelta -= 18;
  } else if (crucible.blight >= 40) {
    prodMult *= 0.85;
    moraleDelta -= 8;
  }
  // Corruption empowers attack & knowledge at steep Doom + Resolve cost
  attackMult *= 1 + crucible.corruption * 0.004;
  knowledgeMult *= 1 + crucible.corruption * 0.005;
  doomMult *= 1 + crucible.corruption * 0.0065;
  resolveBonus -= Math.floor(crucible.corruption * 0.22);

  // Zealotry hardens Resolve & calms Corruption, drags Knowledge at fanatical levels
  resolveBonus += Math.floor(crucible.zealotry * 0.24);
  if (crucible.zealotry >= 75) {
    knowledgeMult *= 0.72;
  }

  // Torment seals
  if (torments.includes('scarceHarvest')) {
    foodMult *= 0.7;
    fuelMult *= 1.4;
  }
  if (torments.includes('hollowFlasks')) {
    flasksMax = Math.max(1, flasksMax - 1);
    flaskHealFrac *= 0.75;
  }
  if (torments.includes('relentlessDoom')) {
    doomMult *= 1.45;
  }

  return {
    attackMult,
    hpMult,
    prodMult,
    foodMult,
    knowledgeMult,
    goldMult,
    storageMult,
    fuelMult,
    postureDamageMult,
    parryWindowSec: clamp(parryWindowSec, 0.16, 0.52),
    playerPoiseMult,
    playerMaxStamina,
    staminaRegenMult,
    blightRateMult,
    blightFlatPerMin,
    doomMult,
    resolveBonus,
    flaskHealFrac: clamp(flaskHealFrac, 0.16, 0.75),
    flasksMax,
    focusEfficiency,
    dropWealthFrac,
    corruptionFloor: clamp(corruptionFloor, 0, 85),
    moraleDelta,
    enemyDamageMult: torments.includes('keenerBlades') ? 1.45 : 1,
    enemyWindupMult: torments.includes('keenerBlades') ? 0.84 : 1,
    enemyHpMult: torments.includes('ironResolve') ? 1.5 : 1,
    enemyPostureMult: torments.includes('ironResolve') ? 1.35 : 1,
  };
}

export function calculateOathstoneReward(state: EmpireState): number {
  const torMult = getTormentMultiplier(state.crucible.activeTorments);
  const raw =
    state.epoch * 3 +
    state.clearedStages.length * 2.5 +
    state.crucible.raidsRepelled * 1.5 +
    Math.floor(state.techs.length * 0.8) +
    Math.min(18, state.crucible.year * 1.5) +
    Math.min(12, Math.floor(state.crucible.totalParries / 6));
  return Math.max(2, Math.floor(raw * torMult));
}

export function toggleHearth(state: EmpireState): EmpireState {
  return {
    ...state,
    crucible: {
      ...state.crucible,
      hearthLit: !state.crucible.hearthLit,
    },
  };
}

export function dismissMigratedNotice(state: EmpireState): EmpireState {
  if (!state.crucible.migratedNotice) return state;
  return {
    ...state,
    crucible: { ...state.crucible, migratedNotice: false },
  };
}

export function applyWorkerPreset(
  state: EmpireState,
  presetId: WorkerPresetId,
  getSlotCap: (s: EmpireState, jobId: JobId) => number | null
): EmpireState {
  const preset = WORKER_PRESETS.find((p) => p.id === presetId) ?? WORKER_PRESETS[0];
  const totalPop = Math.max(0, Math.floor(state.population));
  const eligible = JOBS.filter((j) => {
    if (j.epochReq > state.epoch) return false;
    if (j.techReq && !state.techs.includes(j.techReq)) return false;
    const cap = getSlotCap(state, j.id);
    return cap === null || cap > 0;
  });

  const nextJobs: Record<JobId, number> = {
    farmer: 0,
    woodcutter: 0,
    miner: 0,
    tanner: 0,
    blacksmith: 0,
    apothecary: 0,
    cleric: 0,
    scholar: 0,
  };

  let remaining = totalPop;
  const totalWeight = eligible.reduce((sum, j) => sum + (preset.weights[j.id] || 0), 0) || 1;

  for (const job of eligible) {
    const cap = getSlotCap(state, job.id);
    const desired = Math.floor((totalPop * (preset.weights[job.id] || 0)) / totalWeight);
    const assigned = Math.min(remaining, cap === null ? desired : Math.min(cap, desired));
    nextJobs[job.id] = assigned;
    remaining -= assigned;
  }

  // Distribute leftover settlers by descending weight
  const byWeight = [...eligible].sort((a, b) => (preset.weights[b.id] || 0) - (preset.weights[a.id] || 0));
  let safety = 0;
  while (remaining > 0 && safety < totalPop + 10) {
    safety += 1;
    let placed = false;
    for (const job of byWeight) {
      if (remaining <= 0) break;
      const cap = getSlotCap(state, job.id);
      if (cap === null || nextJobs[job.id] < cap) {
        nextJobs[job.id] += 1;
        remaining -= 1;
        placed = true;
      }
    }
    if (!placed) break;
  }

  return {
    ...state,
    jobs: nextJobs,
    idle: remaining,
  };
}

export function buyPyreUpgrade(
  state: EmpireState,
  id: PyreUpgradeId
): { state: EmpireState; ok: boolean; reason?: string } {
  const def = PYRE_UPGRADE_MAP[id];
  const cur = state.crucible.pyreUpgrades[id] ?? 0;
  if (cur >= def.maxLevel) return { state, ok: false, reason: 'Already at max rank.' };
  const cost = getPyreUpgradeCost(id, cur);
  if (state.crucible.oathstones < cost) {
    return { state, ok: false, reason: `Needs ${cost} Oathstones.` };
  }
  return {
    ok: true,
    state: {
      ...state,
      crucible: {
        ...state.crucible,
        oathstones: state.crucible.oathstones - cost,
        pyreUpgrades: {
          ...state.crucible.pyreUpgrades,
          [id]: cur + 1,
        },
        recallBells: id === 'bloodstainGrace' && cur + 1 === 3 ? state.crucible.recallBells + 1 : state.crucible.recallBells,
      },
    },
  };
}

export function toggleRelicEquip(
  state: EmpireState,
  relicId: string
): { state: EmpireState; ok: boolean; reason?: string } {
  if (!state.crucible.ownedRelics.includes(relicId)) {
    return { state, ok: false, reason: 'Relic not unlocked yet.' };
  }
  const equipped = state.crucible.equippedRelics;
  if (equipped.includes(relicId)) {
    return {
      ok: true,
      state: {
        ...state,
        crucible: {
          ...state.crucible,
          equippedRelics: equipped.filter((id) => id !== relicId),
        },
      },
    };
  }
  if (equipped.length >= 3) {
    return { state, ok: false, reason: 'All 3 relic sockets are full. Unequip one first.' };
  }
  const relic = RELIC_MAP[relicId];
  const nextCorruption = Math.max(state.crucible.corruption, state.crucible.corruption + (relic?.corruptionFloor ?? 0) * 0.35);
  return {
    ok: true,
    state: {
      ...state,
      crucible: {
        ...state.crucible,
        equippedRelics: [...equipped, relicId],
        corruption: clamp(nextCorruption, 0, 100),
      },
    },
  };
}

export function toggleNextTorment(state: EmpireState, id: TormentSealId): EmpireState {
  const cur = state.crucible.nextCycleTorments;
  const next = cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id];
  return {
    ...state,
    crucible: {
      ...state.crucible,
      nextCycleTorments: next,
    },
  };
}

export function useRecallBell(
  state: EmpireState,
  nowMs: number
): { state: EmpireState; ok: boolean; reason?: string } {
  const stain = state.crucible.bloodstain;
  if (!stain) return { state, ok: false, reason: 'No active Bloodstain to reclaim.' };
  if (state.crucible.recallBells <= 0) return { state, ok: false, reason: 'No Recall Bells remaining.' };
  return {
    ok: true,
    state: {
      ...state,
      resources: {
        ...state.resources,
        gold: state.resources.gold + stain.gold,
        knowledge: state.resources.knowledge + stain.knowledge,
        shards: state.resources.shards + stain.shards,
      },
      crucible: {
        ...state.crucible,
        recallBells: state.crucible.recallBells - 1,
        bloodstain: null,
      },
      chronicle: [
        {
          id: `c_${nowMs}_bell`,
          at: Math.floor(nowMs),
          text: `Tolled a Recall Bell: reclaimed ${stain.gold} Gold, ${stain.knowledge} Knowledge, and ${stain.shards} Shards from ${stain.stageName}.`,
          tone: 'good' as const,
        },
        ...state.chronicle,
      ].slice(0, 32),
    },
  };
}

export function resolveDilemmaChoice(
  state: EmpireState,
  choiceId: string,
  nowMs: number,
  canAffordFn: (res: Record<ResourceKey, number>, cost: PartialCost) => { ok: boolean; missing?: { key: ResourceKey; need: number } },
  spendCostFn: (res: Record<ResourceKey, number>, cost: PartialCost) => Record<ResourceKey, number>,
  housingCap: number
): { state: EmpireState; ok: boolean; reason?: string; grantedRelic?: string } {
  const dId = state.crucible.pendingDilemmaId;
  if (!dId) return { state, ok: false, reason: 'No active decree.' };
  const def = DILEMMA_MAP[dId];
  const choice = def?.choices.find((c) => c.id === choiceId);
  if (!def || !choice) return { state, ok: false, reason: 'Invalid choice.' };

  if (choice.cost) {
    const chk = canAffordFn(state.resources, choice.cost);
    if (!chk.ok) {
      return { state, ok: false, reason: 'Insufficient stockpiles for this decree.' };
    }
  }

  const nextRes = choice.cost ? spendCostFn(state.resources, choice.cost) : { ...state.resources };
  if (choice.gain) {
    for (const [k, v] of Object.entries(choice.gain)) {
      if (typeof v === 'number') {
        nextRes[k as ResourceKey] = (nextRes[k as ResourceKey] ?? 0) + v;
      }
    }
  }

  let nextPop = state.population;
  let nextIdle = state.idle;
  const nextJobs = { ...state.jobs };
  if (typeof choice.popDelta === 'number' && choice.popDelta !== 0) {
    if (choice.popDelta > 0) {
      const gained = Math.min(choice.popDelta, Math.max(0, housingCap - state.population));
      nextPop += gained;
      nextIdle += gained;
    } else {
      let remove = Math.min(Math.abs(choice.popDelta), Math.max(0, state.population - 1));
      nextPop -= remove;
      const fromIdle = Math.min(remove, nextIdle);
      nextIdle -= fromIdle;
      remove -= fromIdle;
      for (const j of JOBS) {
        if (remove <= 0) break;
        const take = Math.min(remove, nextJobs[j.id]);
        nextJobs[j.id] -= take;
        remove -= take;
      }
    }
  }

  const nextFactions = { ...state.factions };
  if (typeof choice.standingAllDelta === 'number') {
    for (const f of FACTIONS) {
      nextFactions[f.id] = {
        ...nextFactions[f.id],
        standing: Math.round(clamp(nextFactions[f.id].standing + choice.standingAllDelta, -100, 100)),
      };
    }
  }

  const nextOwned = [...state.crucible.ownedRelics];
  let grantedRelic: string | undefined;
  if (choice.grantRelicId && RELIC_MAP[choice.grantRelicId] && !nextOwned.includes(choice.grantRelicId)) {
    nextOwned.push(choice.grantRelicId);
    grantedRelic = RELIC_MAP[choice.grantRelicId].name;
  }

  const nextDecrees = state.crucible.activeDecrees.filter((d) => d.expiresAt > nowMs);
  if (choice.decree) {
    nextDecrees.push({
      id: choice.decree.id,
      label: choice.decree.label,
      expiresAt: Math.floor(nowMs + choice.decree.durationSec * 1000),
      prodMult: choice.decree.prodMult,
      foodMult: choice.decree.foodMult,
      attackMult: choice.decree.attackMult,
      doomMult: choice.decree.doomMult,
      blightDeltaPerMin: choice.decree.blightDeltaPerMin,
      moraleDelta: choice.decree.moraleDelta,
    });
  }

  return {
    ok: true,
    grantedRelic,
    state: {
      ...state,
      resources: nextRes,
      population: nextPop,
      idle: nextIdle,
      jobs: nextJobs,
      corpses: Math.max(0, state.corpses + (choice.corpsesDelta ?? 0)),
      morale: clamp(state.morale + (choice.moraleDelta ?? 0), 0, 100),
      doom: clamp(state.doom + (choice.doomDelta ?? 0), 0, 99.5),
      factions: nextFactions,
      crucible: {
        ...state.crucible,
        blight: clamp(state.crucible.blight + (choice.blightDelta ?? 0), 0, 100),
        corruption: clamp(state.crucible.corruption + (choice.corruptionDelta ?? 0), 0, 100),
        zealotry: clamp(state.crucible.zealotry + (choice.zealotryDelta ?? 0), 0, 100),
        pendingDilemmaId: null,
        queuedDilemmaId: choice.followUpDilemmaId ?? state.crucible.queuedDilemmaId,
        dilemmaCooldownSec: 190,
        resolvedDilemmas: [...state.crucible.resolvedDilemmas.slice(-28), `${dId}:${choiceId}`],
        ownedRelics: nextOwned,
        recallBells: state.crucible.recallBells + (choice.grantRecallBell ?? 0),
        activeDecrees: nextDecrees.slice(-6),
      },
      chronicle: [
        {
          id: `c_${nowMs}_dec`,
          at: Math.floor(nowMs),
          text: `Decree — ${def.title}: "${choice.label}".${grantedRelic ? ` Claimed ${grantedRelic}.` : ''}`,
          tone: (choice.corruptionDelta ?? 0) > 10 ? ('warn' as const) : ('neutral' as const),
        },
        ...state.chronicle,
      ].slice(0, 32),
    },
  };
}

export function payRaidTribute(
  state: EmpireState,
  nowMs: number
): { state: EmpireState; ok: boolean; reason?: string } {
  const r = state.crucible.raid;
  if (r.phase === 'calm') return { state, ok: false, reason: 'No warband close enough to bribe.' };
  if (state.resources.gold < r.tributeGold) {
    return { state, ok: false, reason: `Needs ${r.tributeGold} Gold for tribute.` };
  }
  if (state.resources.food < r.tributeFood) {
    return { state, ok: false, reason: `Needs ${r.tributeFood} Food for tribute.` };
  }
  const nextRaid = spawnNextRaid(state.epoch, r.raidCount + 1, state.crucible.activeTorments);
  return {
    ok: true,
    state: {
      ...state,
      resources: {
        ...state.resources,
        gold: state.resources.gold - r.tributeGold,
        food: state.resources.food - r.tributeFood,
      },
      morale: clamp(state.morale - 6, 0, 100),
      crucible: {
        ...state.crucible,
        zealotry: clamp(state.crucible.zealotry + 8, 0, 100),
        raid: nextRaid,
      },
      chronicle: [
        {
          id: `c_${nowMs}_trib`,
          at: Math.floor(nowMs),
          text: `Paid Danegeld (${r.tributeGold} Gold, ${r.tributeFood} Food) to turn back ${r.enemyName}.`,
          tone: 'warn' as const,
        },
        ...state.chronicle,
      ].slice(0, 32),
    },
  };
}

export function estimateWallDefenseOutcome(
  state: EmpireState,
  rates: RateSummary
): { wallPower: number; raidPower: number; oddsLabel: string } {
  const wallPower = Math.round(rates.wallDefense + rates.armyAttack * 5.2 + rates.armyHp * 0.48);
  const raidPower = Math.max(1, Math.round(state.crucible.raid.strength * 1.15));
  const ratio = wallPower / raidPower;
  const oddsLabel = ratio >= 1.25 ? 'Favored' : ratio >= 0.9 ? 'Bloody' : 'Grim';
  return { wallPower, raidPower, oddsLabel };
}

function applyArmyCasualtiesFraction(army: Record<UnitId, number>, frac: number): { army: Record<UnitId, number>; lost: number } {
  const next = { ...army };
  let lost = 0;
  for (const id of Object.keys(next) as UnitId[]) {
    const count = next[id] ?? 0;
    if (count <= 0) continue;
    const drop = Math.min(count, Math.ceil(count * frac));
    next[id] = count - drop;
    lost += drop;
  }
  return { army: next, lost };
}

export function pillageSettlement(state: EmpireState, nowMs: number, severity: number, label: string): EmpireState {
  const r = state.crucible.raid;
  const foodLost = Math.floor(state.resources.food * 0.28 * severity);
  const woodLost = Math.floor(state.resources.wood * 0.24 * severity);
  const goldLost = Math.floor(state.resources.gold * 0.34 * severity);

  const popLost = state.population > 2 ? Math.min(state.population - 2, Math.max(1, Math.floor(state.population * 0.14 * severity))) : 0;
  let nextIdle = state.idle;
  const nextJobs = { ...state.jobs };
  let rem = popLost;
  const fromIdle = Math.min(rem, nextIdle);
  nextIdle -= fromIdle;
  rem -= fromIdle;
  for (const j of JOBS) {
    if (rem <= 0) break;
    const take = Math.min(rem, nextJobs[j.id]);
    nextJobs[j.id] -= take;
    rem -= take;
  }

  const nextBuildings = { ...state.buildings };
  let burnedLand = 0;
  let burnedNote = '';
  const burnOrder: Array<keyof typeof nextBuildings> = ['farmstead', 'lumberMill', 'barn', 'stockpile', 'tannery', 'tent'];
  if (severity >= 0.9) {
    for (const bid of burnOrder) {
      if ((nextBuildings[bid] ?? 0) > (bid === 'tent' ? 1 : 0)) {
        nextBuildings[bid] -= 1;
        burnedLand = bid === 'farmstead' || bid === 'lumberMill' ? 2 : 1;
        burnedNote = ` Torched 1 ${bid}.`;
        break;
      }
    }
  }

  const armyLoss = applyArmyCasualtiesFraction(state.army, 0.45 * severity);

  return {
    ...state,
    resources: {
      ...state.resources,
      food: Math.max(0, state.resources.food - foodLost),
      wood: Math.max(0, state.resources.wood - woodLost),
      gold: Math.max(0, state.resources.gold - goldLost),
    },
    population: Math.max(1, state.population - popLost),
    idle: nextIdle,
    jobs: nextJobs,
    army: armyLoss.army,
    buildings: nextBuildings,
    usedLand: Math.max(0, state.usedLand - burnedLand),
    corpses: state.corpses + popLost + armyLoss.lost,
    morale: clamp(state.morale - Math.round(18 * severity), 0, 100),
    doom: clamp(state.doom + 2.5 * severity, 0, 100),
    crucible: {
      ...state.crucible,
      blight: clamp(state.crucible.blight + Math.round(9 * severity), 0, 100),
      raid: spawnNextRaid(state.epoch, r.raidCount + 1, state.crucible.activeTorments),
    },
    chronicle: [
      {
        id: `c_${nowMs}_breach`,
        at: Math.floor(nowMs),
        text: `${label} Plundered ${goldLost} Gold, ${foodLost} Food, ${woodLost} Wood · ${popLost + armyLoss.lost} fallen.${burnedNote}`,
        tone: 'danger' as const,
      },
      ...state.chronicle,
    ].slice(0, 32),
  };
}

export function defendRaidBehindWalls(
  state: EmpireState,
  rates: RateSummary,
  nowMs: number,
  rng: () => number = Math.random
): { state: EmpireState; won: boolean; summary: string } {
  const r = state.crucible.raid;
  const { wallPower, raidPower } = estimateWallDefenseOutcome(state, rates);
  const roll = 0.88 + rng() * 0.24;
  if (wallPower * roll >= raidPower) {
    const lossFrac = clamp(0.18 * (raidPower / Math.max(1, wallPower)), 0.05, 0.36);
    const armyLoss = applyArmyCasualtiesFraction(state.army, lossFrac);
    const goldBounty = Math.round(r.tributeGold * 0.65);
    const summary = `Walls held against ${r.enemyName} (${armyLoss.lost} fallen · +${goldBounty} Gold).`;
    return {
      won: true,
      summary,
      state: {
        ...state,
        resources: { ...state.resources, gold: state.resources.gold + goldBounty },
        army: armyLoss.army,
        corpses: state.corpses + armyLoss.lost,
        crucible: {
          ...state.crucible,
          raidsRepelled: state.crucible.raidsRepelled + 1,
          oathstones: state.crucible.oathstones + 1,
          lifetimeOathstones: state.crucible.lifetimeOathstones + 1,
          raid: spawnNextRaid(state.epoch, r.raidCount + 1, state.crucible.activeTorments, rng),
        },
        chronicle: [
          { id: `c_${nowMs}_hold`, at: Math.floor(nowMs), text: summary, tone: 'good' as const },
          ...state.chronicle,
        ].slice(0, 32),
      },
    };
  }
  const breached = pillageSettlement(state, nowMs, 0.82, `${r.enemyName} breached the outer palisade!`);
  return { won: false, summary: `${r.enemyName} broke the walls and pillaged your stores.`, state: breached };
}

export function triggerCycleFall(
  state: EmpireState,
  nowMs: number,
  reason: string
): { carry: Partial<CrucibleState>; earnedOathstones: number; chronicleText: string } {
  const earnedOathstones = calculateOathstoneReward(state);
  const c = state.crucible;
  const carry: Partial<CrucibleState> = {
    ownedRelics: c.ownedRelics,
    equippedRelics: c.equippedRelics,
    recallBells: c.recallBells,
    bossMemories: c.bossMemories,
    oathstones: c.oathstones + earnedOathstones,
    lifetimeOathstones: c.lifetimeOathstones + earnedOathstones,
    pyreUpgrades: c.pyreUpgrades,
    nextCycleTorments: c.nextCycleTorments,
    cycleFalls: c.cycleFalls + 1,
    highestTormentCleared: c.highestTormentCleared,
    totalParries: c.totalParries,
    totalRipostes: c.totalRipostes,
    raidsRepelled: c.raidsRepelled,
  };
  return {
    carry,
    earnedOathstones,
    chronicleText: `${reason} Claimed ${earnedOathstones} Oathstones for the Ashen Pyre.`,
  };
}

export function stepCrucibleTick(
  state: EmpireState,
  rates: RateSummary,
  dt: number,
  nowMs: number,
  inBattle: boolean,
  rng: () => number = Math.random
): { state: EmpireState; events: SimEvent[] } {
  const events: SimEvent[] = [];
  let c = { ...state.crucible };
  let resources = state.resources;
  let morale = state.morale;
  let corpses = state.corpses;
  let population = state.population;
  let idle = state.idle;
  let jobs = state.jobs;
  let chronicle = state.chronicle;

  // 1. Season & Year cycle
  const prevProgress = c.seasonProgress;
  c.seasonProgress += dt / SEASON_DURATION_SEC;
  if (c.seasonProgress >= 1) {
    c.seasonProgress -= 1;
    const idx = (SEASON_ORDER.indexOf(c.season) + 1) % SEASON_ORDER.length;
    c.season = SEASON_ORDER[idx];
    if (idx === 0) c.year += 1;
    const sDef = SEASONS[c.season];
    c.blizzardActive = sDef.blizzardChance > 0 && rng() < sDef.blizzardChance + Math.min(0.25, (state.epoch - 1) * 0.06);
    const label = `${sDef.name}${c.blizzardActive ? ' (Ash Blizzard!)' : ''} — Year ${c.year}`;
    events.push({ type: 'season', label, tone: c.season === 'ashWinter' ? 'danger' : 'neutral' });
    chronicle = [
      { id: `c_${nowMs}_sea`, at: Math.floor(nowMs), text: `${label}: ${sDef.shortDesc}.`, tone: c.season === 'ashWinter' ? 'warn' as const : 'neutral' as const },
      ...chronicle,
    ].slice(0, 32);
  } else if (c.season === 'ashWinter' && prevProgress < 0.5 && c.seasonProgress >= 0.5 && !c.blizzardActive) {
    if (rng() < 0.6) {
      c.blizzardActive = true;
      events.push({ type: 'season', label: 'An Ash Blizzard sweeps the valley!', tone: 'danger' });
    }
  }

  // 2. Hearth fuel consumption handled via rates.net.wood, freezing casualties if unlit/starved
  if (rates.freezing && dt > 0) {
    morale = clamp(morale - dt * 0.45, 0, 100);
    c.blight = clamp(c.blight + dt * 0.09, 0, 100);
    if (population > 2 && rng() < dt * 0.012) {
      population -= 1;
      corpses += 1;
      if (idle > 0) idle -= 1;
      else {
        jobs = { ...jobs };
        for (const j of JOBS) {
          if (jobs[j.id] > 0) {
            jobs[j.id] -= 1;
            break;
          }
        }
      }
      chronicle = [
        { id: `c_${nowMs}_frz`, at: Math.floor(nowMs), text: 'A settler succumbed to Ash Winter frostbite.', tone: 'danger' as const },
        ...chronicle,
      ].slice(0, 32);
    }
  }

  // 3. Blight, Corruption, Zealotry equilibrium drift
  const prevBlight = c.blight;
  c.blight = clamp(c.blight + (rates.blightPerMin / 60) * dt, 0, 100);
  if (prevBlight < 70 && c.blight >= 70) {
    events.push({ type: 'blightSurge', label: 'Severe Blight grips the settlement! (-32% output)', tone: 'danger' });
  }
  const cDelta = (rates.corruptionTarget - c.corruption) * Math.min(1, dt * 0.04);
  c.corruption = clamp(c.corruption + cDelta, 0, 100);
  const zDelta = (rates.zealotryTarget - c.zealotry) * Math.min(1, dt * 0.035);
  c.zealotry = clamp(c.zealotry + zDelta, 0, 100);

  // Expire finished decree buffs
  if (c.activeDecrees.some((d) => d.expiresAt <= nowMs)) {
    c.activeDecrees = c.activeDecrees.filter((d) => d.expiresAt > nowMs);
  }

  // 4. Council moral dilemma dispatch (paused during active battle or while one awaits a decision)
  if (!inBattle && !c.pendingDilemmaId && (state.totalClicks >= 3 || c.year >= 2)) {
    c.dilemmaCooldownSec = Math.max(0, c.dilemmaCooldownSec - dt);
    if (c.dilemmaCooldownSec <= 0) {
      if (c.queuedDilemmaId && DILEMMA_MAP[c.queuedDilemmaId]) {
        c.pendingDilemmaId = c.queuedDilemmaId;
        c.queuedDilemmaId = null;
      } else {
        const pool = DILEMMAS.filter((d) => {
          if (d.isFollowUp) return false;
          if (d.minEpoch && state.epoch < d.minEpoch) return false;
          if (d.seasonOnly && d.seasonOnly !== c.season) return false;
          if (d.minBlight && c.blight < d.minBlight) return false;
          const recentIds = c.resolvedDilemmas.slice(-4).map((x) => x.split(':')[0]);
          return !recentIds.includes(d.id);
        });
        if (pool.length > 0) {
          c.pendingDilemmaId = pool[Math.floor(rng() * pool.length)].id;
        } else {
          c.dilemmaCooldownSec = 90;
        }
      }
      if (c.pendingDilemmaId) {
        events.push({
          type: 'dilemma',
          label: `Council Dispatch: ${DILEMMA_MAP[c.pendingDilemmaId].title}`,
          tone: 'warn',
        });
      }
    }
  }

  // 5. Settlement Raid countdown (paused while player is in active combat or reviewing a decree)
  if (!inBattle && !c.pendingDilemmaId && (state.population >= 4 || state.clearedStages.length > 0)) {
    const r = { ...c.raid };
    r.etaSec = Math.max(0, r.etaSec - dt);
    const prevPhase = r.phase;
    if (r.etaSec <= 0) {
      r.phase = 'gates';
      if (prevPhase !== 'gates') {
        r.etaSec = 45; // 45s grace window at the gates before full pillage breach
        events.push({ type: 'raidHorn', label: `${r.enemyName} are at the gates!`, tone: 'danger' });
      } else {
        // Breach!
        const nextSt = pillageSettlement(
          { ...state, resources, morale, corpses, population, idle, jobs, chronicle, crucible: c },
          nowMs,
          1.0,
          `Left unanswered, ${r.enemyName} stormed the gates!`
        );
        events.push({ type: 'raidBreach', label: `${r.enemyName} pillaged your settlement!`, tone: 'danger' });
        return { state: nextSt, events };
      }
    } else if (prevPhase !== 'gates') {
      if (r.etaSec <= 90) {
        r.phase = 'approaching';
        if (prevPhase !== 'approaching') {
          events.push({ type: 'raidHorn', label: `Scouts spot ${r.enemyName} approaching!`, tone: 'warn' });
        }
      } else if (r.etaSec <= 200) {
        r.phase = 'scouting';
      } else {
        r.phase = 'calm';
      }
    }
    c.raid = r;
  }

  return {
    events,
    state: {
      ...state,
      resources,
      morale,
      corpses,
      population,
      idle,
      jobs,
      chronicle,
      crucible: c,
    },
  };
}

// ---------- SOULS-BORNE COMBAT HELPERS ----------

export function getResolveState(resolve: number): ResolveState {
  if (resolve >= 85) return 'stalwart';
  if (resolve >= 45) return 'steady';
  if (resolve >= 20) return 'shaken';
  return 'routing';
}

export function pushBattleFloat(
  battle: ActiveBattle,
  text: string,
  side: FloatingBattleText['side'],
  tone: FloatingBattleText['tone']
): void {
  battle.fxSeq += 1;
  battle.floatingTexts = [
    ...battle.floatingTexts.slice(-6),
    { id: battle.fxSeq, text, side, tone, age: 0, ttl: 0.95 },
  ];
}

export function pushBattleSpark(battle: ActiveBattle, xNorm: number, yNorm: number, color: string, count = 10): void {
  battle.fxSeq += 1;
  battle.sparkBursts = [
    ...battle.sparkBursts.slice(-5),
    { id: battle.fxSeq, xNorm, yNorm, color, age: 0, ttl: 0.42, count },
  ];
}

export function buildSoulsBattle(
  state: EmpireState,
  rates: RateSummary,
  stageIndex: number,
  isRaidDefense: boolean,
  nowMs: number
): ActiveBattle {
  const bonuses = getCrucibleBonuses(state.crucible, nowMs);
  const startUnits = (Object.keys(UNIT_MAP) as UnitId[]).reduce((s, id) => s + (state.army[id] ?? 0), 0);
  const ngScale = Math.pow(1.42, state.victory.totalClears);
  const startResolve = clamp(65 + Math.round((state.morale - 60) * 0.45) + bonuses.resolveBonus, 25, 100);

  if (isRaidDefense) {
    const r = state.crucible.raid;
    const enemyHp = Math.round(r.strength * 2.15 * bonuses.enemyHpMult);
    const enemyDps = Math.round(r.strength * 0.11 * bonuses.enemyDamageMult);
    const maxPosture = Math.round((115 + state.epoch * 28) * bonuses.enemyPostureMult);
    return {
      stageIndex: Math.min(7, state.epoch),
      isBoss: false,
      isGatekeeper: false,
      isRaidDefense: true,
      encounterTitle: `Wall Defense · ${r.enemyName}`,
      enemyName: r.enemyName,
      maxPhases: 1,
      playerHp: rates.armyHp,
      playerMaxHp: rates.armyHp,
      playerStamina: bonuses.playerMaxStamina,
      playerMaxStamina: bonuses.playerMaxStamina,
      playerPosture: 0,
      playerMaxPosture: Math.round(100 * bonuses.playerPoiseMult),
      playerStaggerTimer: 0,
      playerStance: 'bulwark',
      playerResolve: clamp(startResolve + 10, 30, 100),
      resolveState: getResolveState(startResolve + 10),
      flasksLeft: bonuses.flasksMax,
      flasksMax: bonuses.flasksMax,
      flaskLockTimer: 0,
      focus: 100,
      slowMoActive: false,
      paused: false,
      parryWindowTimer: 0,
      parryRecoveryTimer: 0,
      guardActiveTimer: 0,
      riposteReady: false,
      enemyHp,
      enemyMaxHp: enemyHp,
      enemyDps,
      enemyArmor: clamp(0.1 + state.epoch * 0.05, 0.1, 0.35),
      enemyPosture: 0,
      enemyMaxPosture: maxPosture,
      enemyPostureRegen: 5.0 + state.epoch * 1.1,
      enemyStance: r.stance,
      enemyIntent: 'cleave',
      enemyIntentIndex: 0,
      bossPhase: 1,
      telegraphTimer: 2.8,
      telegraphInterval: 4.5,
      telegraphWindup: 1.45 * bonuses.enemyWindupMult,
      telegraphMaxWindup: 1.45 * bonuses.enemyWindupMult,
      telegraphActive: false,
      telegraphLabel: 'Breaching Charge',
      telegraphDamage: Math.round(enemyDps * 2.9),
      telegraphPostureHit: 32,
      telegraphResolveHit: 11,
      telegraphBlightAdd: 0,
      staggerTimer: 0,
      ashBurnTimer: 0,
      blightDotTimer: 0,
      shieldWallTimer: 0,
      warHornTimer: 0,
      astralAegisTimer: 0,
      watchtowerVolleyTimer: 3.5,
      cooldowns: { shieldWall: 0, artillery: 0, apothecaryField: 0, warHorn: 0, astralAegis: 0 },
      elapsedSec: 0,
      startingUnits: startUnits,
      outcome: 'ongoing',
      outcomeDelay: 0,
      casualties: 0,
      parriesLanded: 0,
      ripostesLanded: 0,
      bloodstainAvailable: false,
      bloodstainRecovered: false,
      oathstonesEarned: 0,
      playerHitFlash: 0,
      enemyHitFlash: 0,
      screenTrauma: 0,
      hitStopTimer: 0,
      floatingTexts: [],
      sparkBursts: [],
      fxSeq: 0,
    };
  }

  const stage = STAGES[stageIndex] ?? STAGES[0];
  const prof = STAGE_SOULS_PROFILES[stageIndex] ?? STAGE_SOULS_PROFILES[0];
  const firstIntent = prof.intents[0];
  const enemyHp = Math.round(stage.enemyHp * ngScale * bonuses.enemyHpMult);
  const enemyDps = Math.round(stage.enemyDps * ngScale * bonuses.enemyDamageMult);
  const maxPosture = Math.round(prof.maxPosture * (1 + state.victory.totalClears * 0.2) * bonuses.enemyPostureMult);
  const windup = Math.max(0.72, firstIntent.windupSec * bonuses.enemyWindupMult);
  const hasStainHere = Boolean(state.crucible.bloodstain && state.crucible.bloodstain.stageIndex === stageIndex);

  return {
    stageIndex: stage.index,
    isBoss: stage.isBoss,
    isGatekeeper: prof.isGatekeeper,
    isRaidDefense: false,
    encounterTitle: prof.bossTitle ?? stage.name,
    enemyName: stage.enemyName,
    maxPhases: prof.phases,
    playerHp: rates.armyHp,
    playerMaxHp: rates.armyHp,
    playerStamina: bonuses.playerMaxStamina,
    playerMaxStamina: bonuses.playerMaxStamina,
    playerPosture: 0,
    playerMaxPosture: Math.round(100 * bonuses.playerPoiseMult),
    playerStaggerTimer: 0,
    playerStance: 'bulwark',
    playerResolve: startResolve,
    resolveState: getResolveState(startResolve),
    flasksLeft: bonuses.flasksMax,
    flasksMax: bonuses.flasksMax,
    flaskLockTimer: 0,
    focus: 100,
    slowMoActive: false,
    paused: false,
    parryWindowTimer: 0,
    parryRecoveryTimer: 0,
    guardActiveTimer: 0,
    riposteReady: false,
    enemyHp,
    enemyMaxHp: enemyHp,
    enemyDps,
    enemyArmor: prof.armor,
    enemyPosture: 0,
    enemyMaxPosture: maxPosture,
    enemyPostureRegen: prof.postureRegen,
    enemyStance: prof.baseStance,
    enemyIntent: firstIntent.type,
    enemyIntentIndex: 0,
    bossPhase: 1,
    telegraphTimer: 2.6,
    telegraphInterval: stage.telegraphInterval,
    telegraphWindup: windup,
    telegraphMaxWindup: windup,
    telegraphActive: false,
    telegraphLabel: firstIntent.label,
    telegraphDamage: Math.round(stage.telegraphDamage * firstIntent.damageMult * ngScale * bonuses.enemyDamageMult),
    telegraphPostureHit: firstIntent.postureHit,
    telegraphResolveHit: firstIntent.resolveHit,
    telegraphBlightAdd: firstIntent.blightAdd ?? 0,
    staggerTimer: 0,
    ashBurnTimer: 0,
    blightDotTimer: 0,
    shieldWallTimer: 0,
    warHornTimer: 0,
    astralAegisTimer: 0,
    watchtowerVolleyTimer: 0,
    cooldowns: { shieldWall: 0, artillery: 0, apothecaryField: 0, warHorn: 0, astralAegis: 0 },
    elapsedSec: 0,
    startingUnits: startUnits,
    outcome: 'ongoing',
    outcomeDelay: 0,
    casualties: 0,
    parriesLanded: 0,
    ripostesLanded: 0,
    bloodstainAvailable: hasStainHere,
    bloodstainRecovered: false,
    oathstonesEarned: 0,
    playerHitFlash: 0,
    enemyHitFlash: 0,
    screenTrauma: 0,
    hitStopTimer: 0,
    floatingTexts: [],
    sparkBursts: [],
    fxSeq: 0,
  };
}

export function setBattleStance(
  battle: ActiveBattle,
  stance: CombatStance
): { battle: ActiveBattle; changed: boolean } {
  if (battle.outcome !== 'ongoing' || battle.playerStance === stance || battle.playerStaggerTimer > 0) {
    return { battle, changed: false };
  }
  if (battle.playerStamina < 6) {
    return { battle, changed: false };
  }
  const next: ActiveBattle = {
    ...battle,
    playerStance: stance,
    playerStamina: Math.max(0, battle.playerStamina - 6),
    floatingTexts: [...battle.floatingTexts],
    sparkBursts: [...battle.sparkBursts],
  };
  return { battle: next, changed: true };
}

export function triggerDeflect(
  state: EmpireState,
  battle: ActiveBattle,
  nowMs: number
): { battle: ActiveBattle; fired: boolean; reason?: string } {
  if (battle.outcome !== 'ongoing' || battle.paused) return { battle, fired: false };
  if (battle.playerStaggerTimer > 0) return { battle, fired: false, reason: 'Guard broken!' };
  if (battle.flaskLockTimer > 0) return { battle, fired: false, reason: 'Drinking flask...' };
  if (battle.parryRecoveryTimer > 0) return { battle, fired: false };
  if (battle.playerStamina < 10) return { battle, fired: false, reason: 'Low stamina!' };

  const bonuses = getCrucibleBonuses(state.crucible, nowMs);
  const next: ActiveBattle = {
    ...battle,
    playerStamina: Math.max(0, battle.playerStamina - 10),
    parryWindowTimer: bonuses.parryWindowSec,
    guardActiveTimer: bonuses.parryWindowSec + 0.42,
    parryRecoveryTimer: bonuses.parryWindowSec + 0.34,
    floatingTexts: [...battle.floatingTexts],
    sparkBursts: [...battle.sparkBursts],
  };
  return { battle: next, fired: true };
}

export function triggerRiposte(
  state: EmpireState,
  battle: ActiveBattle,
  nowMs: number
): { state: EmpireState; battle: ActiveBattle; fired: boolean; recoveredBloodstain: boolean; damage: number } {
  if (battle.outcome !== 'ongoing' || battle.paused || !battle.riposteReady || battle.staggerTimer <= 0) {
    return { state, battle, fired: false, recoveredBloodstain: false, damage: 0 };
  }
  const next: ActiveBattle = {
    ...battle,
    floatingTexts: [...battle.floatingTexts],
    sparkBursts: [...battle.sparkBursts],
  };
  // Heavy armor-piercing execution burst
  const dmg = Math.max(45, Math.round(next.enemyMaxHp * (next.isBoss ? 0.14 : next.isGatekeeper ? 0.2 : 0.28)));
  next.enemyHp = Math.max(0, next.enemyHp - dmg);
  next.enemyPosture = 0;
  next.staggerTimer = 0.65;
  next.riposteReady = false;
  next.ripostesLanded += 1;
  next.playerResolve = clamp(next.playerResolve + 16, 0, 100);
  next.resolveState = getResolveState(next.playerResolve);
  next.playerStamina = Math.min(next.playerMaxStamina, next.playerStamina + 28);
  next.enemyHitFlash = 1;
  next.screenTrauma = 1;
  next.hitStopTimer = 0.095;
  pushBattleFloat(next, `RIPOSTE -${dmg}`, 'enemy', 'gold');
  pushBattleSpark(next, 0.72, 0.56, '#F5C451', 20);

  let nextState: EmpireState = {
    ...state,
    crucible: {
      ...state.crucible,
      totalRipostes: state.crucible.totalRipostes + 1,
    },
  };
  let recoveredBloodstain = false;
  if (next.bloodstainAvailable && !next.bloodstainRecovered && nextState.crucible.bloodstain) {
    const stain = nextState.crucible.bloodstain;
    next.bloodstainRecovered = true;
    next.bloodstainAvailable = false;
    recoveredBloodstain = true;
    nextState = {
      ...nextState,
      resources: {
        ...nextState.resources,
        gold: nextState.resources.gold + stain.gold,
        knowledge: nextState.resources.knowledge + stain.knowledge,
        shards: nextState.resources.shards + stain.shards,
      },
      crucible: {
        ...nextState.crucible,
        bloodstain: null,
      },
      chronicle: [
        {
          id: `c_${nowMs}_stain_rec`,
          at: Math.floor(nowMs),
          text: `Bloodstain reclaimed via Riposte: +${stain.gold} Gold, +${stain.knowledge} Knowledge, +${stain.shards} Shards.`,
          tone: 'good' as const,
        },
        ...nextState.chronicle,
      ].slice(0, 32),
    };
    pushBattleFloat(next, 'BLOODSTAIN RECLAIMED', 'center', 'gold');
  }

  return { state: nextState, battle: next, fired: true, recoveredBloodstain, damage: dmg };
}

export function drinkCrimsonFlask(
  state: EmpireState,
  battle: ActiveBattle,
  nowMs: number
): { battle: ActiveBattle; fired: boolean; reason?: string } {
  if (battle.outcome !== 'ongoing' || battle.paused) return { battle, fired: false };
  if (battle.flasksLeft <= 0) return { battle, fired: false, reason: 'Crimson Flasks empty.' };
  if (battle.flaskLockTimer > 0 || battle.playerStaggerTimer > 0) return { battle, fired: false, reason: 'Recovering...' };
  const bonuses = getCrucibleBonuses(state.crucible, nowMs);
  const heal = Math.round(battle.playerMaxHp * bonuses.flaskHealFrac);
  const next: ActiveBattle = {
    ...battle,
    flasksLeft: battle.flasksLeft - 1,
    flaskLockTimer: 0.72,
    playerHp: Math.min(battle.playerMaxHp, battle.playerHp + heal),
    playerResolve: clamp(battle.playerResolve + 12, 0, 100),
    blightDotTimer: 0,
    floatingTexts: [...battle.floatingTexts],
    sparkBursts: [...battle.sparkBursts],
  };
  next.resolveState = getResolveState(next.playerResolve);
  pushBattleFloat(next, `+${heal} FLASK`, 'player', 'emerald');
  return { battle: next, fired: true };
}

export function toggleBattlePause(battle: ActiveBattle): ActiveBattle {
  if (battle.outcome !== 'ongoing') return battle;
  return { ...battle, paused: !battle.paused };
}

export function toggleBattleSlowMo(battle: ActiveBattle): ActiveBattle {
  if (battle.outcome !== 'ongoing') return battle;
  if (!battle.slowMoActive && battle.focus < 12) return battle;
  return { ...battle, slowMoActive: !battle.slowMoActive };
}
