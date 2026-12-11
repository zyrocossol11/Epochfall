import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyOfflineProgress,
  applyWorkerPreset,
  ascendEmpire,
  assignJob,
  buyBuilding,
  buyPyreUpgrade,
  canAfford,
  createInitialState,
  defendRaidBehindWalls,
  diplomacyGift,
  drinkCrimsonFlask,
  executeCycleFall,
  gatherResource,
  getJobSlotCap,
  getRates,
  getScaledBuildingCost,
  getScaledTechCost,
  getTechStatus,
  getTormentMultiplier,
  payRaidTribute,
  recruitUnit,
  resolveDilemmaChoice,
  setBattleStance,
  signTreaty,
  spendCost,
  startBattle,
  stepBattle,
  toggleBattlePause,
  toggleBattleSlowMo,
  toggleHearth,
  toggleNextTorment,
  toggleRelicEquip,
  triggerDeflect,
  triggerPowerUp,
  triggerRiposte,
  unlockTech,
  useRecallBell,
  validateImportedState,
} from './engine';

const NOW = 1_750_000_000_000;

test('gathering respects storage caps and grants byproducts + crits deterministically', () => {
  const s0 = createInitialState(NOW, 'Solis');
  const res = gatherResource(s0, 'food', NOW, () => 0.01); // forces crit and byproduct
  assert.ok(res.gained > 0);
  assert.equal(res.crit, true);
  assert.equal(res.byproduct?.key, 'skins');
  assert.equal(res.state.totalClicks, 1);

  const fullState = { ...s0, resources: { ...s0.resources, food: 9999 } };
  const fullRes = gatherResource(fullState, 'food', NOW, () => 0.5);
  assert.equal(fullRes.full, true);
  assert.equal(fullRes.gained, 0);
});

test('building and tech costs scale geometrically for multi-week progression', () => {
  const s0 = createInitialState(NOW);
  const cost1 = getScaledBuildingCost('tent', s0.buildings.tent, 1, 1);
  assert.ok((cost1.wood ?? 0) > 10);
  const bought = buyBuilding({ ...s0, resources: { ...s0.resources, wood: 500 } }, 'tent', 1, NOW);
  assert.equal(bought.bought, 1);
  assert.equal(bought.state.buildings.tent, s0.buildings.tent + 1);
  assert.equal(bought.state.usedLand, s0.usedLand + 1);

  const tier1Tech = getScaledTechCost({ knowledge: 100 }, 1);
  const tier4Tech = getScaledTechCost({ knowledge: 100 }, 4);
  assert.ok((tier4Tech.knowledge ?? 0) > (tier1Tech.knowledge ?? 0));
});

test('worker assignment and one-tap presets conserve total population', () => {
  const s0 = createInitialState(NOW);
  const before = getRates(s0, NOW).net.food;
  const s1 = assignJob(s0, 'farmer', 1);
  assert.equal(s1.idle, s0.idle - 1);
  assert.equal(s1.jobs.farmer, s0.jobs.farmer + 1);
  assert.ok(getRates(s1, NOW).net.food > before);

  const seeded = { ...s0, population: 12, idle: 12 };
  const wintered = applyWorkerPreset(seeded, 'winter', getJobSlotCap);
  const assigned = Object.values(wintered.jobs).reduce((a, b) => a + b, 0);
  assert.equal(assigned + wintered.idle, seeded.population);
  assert.ok(wintered.jobs.farmer >= 4);
  assert.ok(wintered.jobs.woodcutter >= 3);
});

test('Ash Winter burns Hearth Wood fuel and banking the Hearth causes freezing', () => {
  const s0 = createInitialState(NOW);
  const winterState = {
    ...s0,
    population: 10,
    resources: { ...s0.resources, wood: 200 },
    crucible: { ...s0.crucible, season: 'ashWinter' as const, hearthLit: true },
  };
  const litRates = getRates(winterState, NOW);
  assert.ok(litRates.woodFuelPerSec > 0);
  assert.equal(litRates.freezing, false);

  const unlit = toggleHearth(winterState);
  assert.equal(unlit.crucible.hearthLit, false);
  const unlitRates = getRates(unlit, NOW);
  assert.equal(unlitRates.woodFuelPerSec, 0);
  assert.equal(unlitRates.freezing, true);
});

test('mutually exclusive doctrine locks opposing tech permanently for the cycle', () => {
  let s = createInitialState(NOW);
  s.resources.food = 10000;
  s.resources.wood = 10000;
  s.resources.stone = 10000;
  s.resources.knowledge = 10000;
  s.resources.gold = 10000;
  s = unlockTech(s, 'agriculture', NOW).state;
  s = unlockTech(s, 'oralLaw', NOW).state;
  const picked = unlockTech(s, 'stateGranaries', NOW);
  assert.equal(picked.ok, true);
  assert.equal(getTechStatus(picked.state, 'tradeGuilds'), 'exclusive_locked');
  const blocked = unlockTech(picked.state, 'tradeGuilds', NOW);
  assert.equal(blocked.ok, false);
});

test('diplomacy gifts increase standing and alliance lowers Doom acceleration', () => {
  let s = createInitialState(NOW);
  s.resources.wood = 500;
  s.resources.gold = 500;
  const baseDoom = getRates(s, NOW).doomPerMin;
  const gifted = diplomacyGift(s, 'verdant', NOW);
  assert.equal(gifted.ok, true);
  assert.ok(gifted.state.factions.verdant.standing > s.factions.verdant.standing);

  s = gifted.state;
  s.factions.verdant.standing = 85;
  const allied = signTreaty(s, 'verdant', 'alliance', NOW);
  assert.equal(allied.ok, true);
  assert.ok(getRates(allied.state, NOW).doomPerMin < baseDoom);
});

test('Souls-borne combat supports stances, Perfect Parry, Riposte, Flask, Pause, Slow-Mo, and Boss phases', () => {
  let s = createInitialState(NOW);
  s.buildings.barracks = 3;
  s.resources.food = 2000;
  s.resources.wood = 2000;
  s = recruitUnit(s, 'militia', 10, NOW).state;
  const launched = startBattle(s, 0, NOW);
  assert.ok(launched.battle);

  let bt = launched.battle!;
  // Stance switch consumes stamina
  const stRes = setBattleStance(bt, 'breaker');
  assert.equal(stRes.changed, true);
  assert.equal(stRes.battle.playerStance, 'breaker');

  // Perfect Parry during telegraph windup
  bt = { ...stRes.battle, enemyIntent: 'cleave', telegraphActive: true, telegraphWindup: 0.02 };
  const def = triggerDeflect(s, bt, NOW);
  assert.equal(def.fired, true);
  const parried = stepBattle(s, def.battle, 0.03, NOW);
  assert.ok(parried.events.some((e) => e.type === 'parry'));
  assert.ok(parried.battle.enemyPosture > bt.enemyPosture);

  // Riposte executes heavy damage and reclaims active Bloodstain
  const stainState = {
    ...s,
    crucible: {
      ...s.crucible,
      bloodstain: { stageIndex: 0, stageName: 'Ravine', gold: 120, knowledge: 50, shards: 4, createdAt: NOW },
    },
  };
  const staggeredBt = {
    ...parried.battle,
    staggerTimer: 2.0,
    riposteReady: true,
    bloodstainAvailable: true,
    bloodstainRecovered: false,
  };
  const rip = triggerRiposte(stainState, staggeredBt, NOW);
  assert.equal(rip.fired, true);
  assert.equal(rip.recoveredBloodstain, true);
  assert.equal(rip.state.crucible.bloodstain, null);
  assert.equal(rip.state.resources.gold, stainState.resources.gold + 120);
  assert.ok(rip.battle.enemyHp < staggeredBt.enemyHp);

  // Crimson Flask heals injured host
  const hurt = { ...rip.battle, playerHp: Math.floor(rip.battle.playerMaxHp * 0.4) };
  const healed = drinkCrimsonFlask(s, hurt, NOW);
  assert.equal(healed.fired, true);
  assert.ok(healed.battle.playerHp > hurt.playerHp);
  assert.equal(healed.battle.flasksLeft, hurt.flasksLeft - 1);

  // Pause and Slow-Mo toggles
  const paused = toggleBattlePause(healed.battle);
  assert.equal(paused.paused, true);
  const slow = toggleBattleSlowMo({ ...healed.battle, focus: 80 });
  assert.equal(slow.slowMoActive, true);

  // Shield Wall block check
  const swBt = { ...launched.battle!, telegraphActive: true, telegraphWindup: 0.02, enemyIntent: 'cleave' as const };
  const sw = triggerPowerUp(s, swBt, 'shieldWall', NOW);
  assert.equal(sw.fired, true);
  const blocked = stepBattle(sw.state, sw.battle, 0.04, NOW);
  assert.ok(blocked.events.some((e) => e.type === 'block'));

  // Boss 3-phase transition check
  s.clearedStages = [0, 1, 2, 3, 4, 5, 6, 7];
  const bossStart = startBattle(s, 8, NOW);
  assert.ok(bossStart.battle);
  const midBoss = { ...bossStart.battle!, enemyHp: bossStart.battle!.enemyMaxHp * 0.25 };
  const phaseStep = stepBattle(s, midBoss, 0.04, NOW);
  assert.equal(phaseStep.battle.bossPhase, 3);
});

test('Recall Bell, Raid tribute/wall defense, and Dilemma decree resolve cleanly', () => {
  const s0 = createInitialState(NOW);
  const withStain = {
    ...s0,
    resources: { ...s0.resources, gold: 300, food: 300, wood: 300 },
    crucible: {
      ...s0.crucible,
      recallBells: 1,
      bloodstain: { stageIndex: 1, stageName: 'Outpost', gold: 80, knowledge: 25, shards: 3, createdAt: NOW },
      pendingDilemmaId: 'frostbittenStragglers',
      raid: { ...s0.crucible.raid, phase: 'approaching' as const, tributeGold: 40, tributeFood: 30, strength: 10 },
    },
  };

  const recalled = useRecallBell(withStain, NOW);
  assert.equal(recalled.ok, true);
  assert.equal(recalled.state.crucible.bloodstain, null);
  assert.equal(recalled.state.crucible.recallBells, 0);
  assert.equal(recalled.state.resources.gold, 380);

  const bribed = payRaidTribute(recalled.state, NOW);
  assert.equal(bribed.ok, true);
  assert.equal(bribed.state.crucible.raid.phase, 'calm');
  assert.equal(bribed.state.resources.gold, 340);

  const wallState = {
    ...bribed.state,
    buildings: { ...bribed.state.buildings, watchtower: 5, citadel: 2 },
    crucible: { ...bribed.state.crucible, raid: { ...bribed.state.crucible.raid, phase: 'gates' as const, strength: 20 } },
  };
  const held = defendRaidBehindWalls(wallState, getRates(wallState, NOW), NOW, () => 0.9);
  assert.equal(held.won, true);
  assert.equal(held.state.crucible.raidsRepelled, 1);

  const decreed = resolveDilemmaChoice(held.state, 'takeTimberOnly', NOW, canAfford, spendCost, 20);
  assert.equal(decreed.ok, true);
  assert.equal(decreed.state.crucible.pendingDilemmaId, null);
  assert.ok(decreed.state.crucible.corruption > 0);
});

test('Ashen Pyre upgrades, Cinder Relics, Torment Seals, and Cycle Fall persist meta progression', () => {
  let s = createInitialState(NOW);
  s.crucible.oathstones = 20;
  s.crucible.ownedRelics = ['tarnishedSpur'];
  s.clearedStages = [0, 1];

  const upgraded = buyPyreUpgrade(s, 'winterStores');
  assert.equal(upgraded.ok, true);
  assert.equal(upgraded.state.crucible.pyreUpgrades.winterStores, 1);

  const equipped = toggleRelicEquip(upgraded.state, 'tarnishedSpur');
  assert.equal(equipped.ok, true);
  assert.deepEqual(equipped.state.crucible.equippedRelics, ['tarnishedSpur']);

  const tormented = toggleNextTorment(equipped.state, 'keenerBlades');
  assert.ok(getTormentMultiplier(tormented.crucible.nextCycleTorments) > 1);

  const fallen = executeCycleFall(tormented, NOW + 5000);
  assert.ok(fallen.earnedOathstones >= 1);
  assert.equal(fallen.state.crucible.cycleFalls, 1);
  assert.equal(fallen.state.crucible.pyreUpgrades.winterStores, 1);
  assert.ok(fallen.state.crucible.ownedRelics.includes('tarnishedSpur'));
  assert.ok(fallen.state.crucible.activeTorments.includes('keenerBlades'));
  assert.equal(fallen.state.doom, 0);
});

test('offline catch-up respects safe population floor and caps Doom at 99.0%', () => {
  const s = createInitialState(NOW);
  s.population = 10;
  s.idle = 10;
  s.jobs.farmer = 0;
  s.resources.food = 0;
  s.doom = 97.5;
  const later = NOW + 4 * 3600 * 1000;
  const { state: after, report } = applyOfflineProgress(s, later);
  assert.ok(report);
  assert.equal(report!.starvationOccurred, true);
  assert.ok(after.population >= 6);
  assert.ok(after.doom <= 99);
});

test('ascension grants permanent legacy multiplier and preserves meta upgrades', () => {
  const s = createInitialState(NOW);
  s.shop.offlineRateLevel = 3;
  s.victory.bossCleared = true;
  s.victory.totalClears = 1;
  const next = ascendEmpire(s, NOW + 1000);
  assert.equal(next.ascensions, 1);
  assert.ok(next.legacyMultiplier > 1);
  assert.equal(next.shop.offlineRateLevel, 3);
  assert.equal(next.epoch, 1);
});

test('validateImportedState rejects invalid payloads and clamps tampered saves including legacy migration', () => {
  assert.equal(validateImportedState(null, NOW), null);
  assert.equal(validateImportedState({ bad: true }, NOW), null);
  const sanitized = validateImportedState({
    empireName: '<script>BadName!</script>',
    epoch: 99,
    resources: { food: -100, wood: 50 },
    buildings: { tent: 2 },
    jobs: { farmer: 1 },
    doom: 250,
  }, NOW);
  assert.ok(sanitized);
  assert.equal(sanitized!.epoch, 5);
  assert.equal(sanitized!.resources.food, 0);
  assert.equal(sanitized!.doom, 100);
  assert.ok(sanitized!.crucible.year >= 1);
  assert.ok(/^[a-zA-Z0-9 '\-]+$/.test(sanitized!.empireName));
});
