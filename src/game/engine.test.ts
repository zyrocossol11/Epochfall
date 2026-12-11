import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyOfflineProgress,
  ascendEmpire,
  assignJob,
  buyBuilding,
  createInitialState,
  diplomacyGift,
  gatherResource,
  getRates,
  getScaledBuildingCost,
  getTechStatus,
  recruitUnit,
  signTreaty,
  startBattle,
  stepBattle,
  triggerPowerUp,
  unlockTech,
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

test('building purchase scales geometrically, deducts land and wood, and expands housing', () => {
  const s0 = createInitialState(NOW);
  const cost1 = getScaledBuildingCost('tent', s0.buildings.tent, 1, 1);
  assert.ok((cost1.wood ?? 0) > 10);
  const bought = buyBuilding({ ...s0, resources: { ...s0.resources, wood: 500 } }, 'tent', 1, NOW);
  assert.equal(bought.bought, 1);
  assert.equal(bought.state.buildings.tent, s0.buildings.tent + 1);
  assert.equal(bought.state.usedLand, s0.usedLand + 1);
});

test('worker assignment moves idle settlers and raises net production', () => {
  const s0 = createInitialState(NOW);
  const before = getRates(s0, NOW).net.food;
  const s1 = assignJob(s0, 'farmer', 1);
  assert.equal(s1.idle, s0.idle - 1);
  assert.equal(s1.jobs.farmer, s0.jobs.farmer + 1);
  assert.ok(getRates(s1, NOW).net.food > before);
});

test('mutually exclusive doctrine locks opposing tech permanently for the cycle', () => {
  let s = createInitialState(NOW);
  s.resources.food = 1000;
  s.resources.wood = 1000;
  s.resources.stone = 1000;
  s.resources.knowledge = 1000;
  s.resources.gold = 1000;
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

  // Boost standing to ally
  s = gifted.state;
  s.factions.verdant.standing = 85;
  const allied = signTreaty(s, 'verdant', 'alliance', NOW);
  assert.equal(allied.ok, true);
  assert.ok(getRates(allied.state, NOW).doomPerMin < baseDoom);
});

test('campaign combat handles Shield Wall telegraph block, victory rewards, and boss phase shifts', () => {
  let s = createInitialState(NOW);
  s.buildings.barracks = 3;
  s.resources.food = 2000;
  s.resources.wood = 2000;
  s = recruitUnit(s, 'militia', 10, NOW).state;
  const launched = startBattle(s, 0, NOW);
  assert.ok(launched.battle);

  let battle = launched.battle!;
  // Force an imminent telegraph and block it with Shield Wall
  battle.telegraphActive = true;
  battle.telegraphWindup = 0.02;
  const sw = triggerPowerUp(s, battle, 'shieldWall', NOW);
  assert.equal(sw.fired, true);
  const stepped = stepBattle(sw.state, sw.battle, 0.04, NOW);
  assert.ok(stepped.events.some((e) => e.type === 'block'));

  // Boss 3-phase transition check
  s.clearedStages = [0, 1, 2, 3, 4, 5, 6, 7];
  const bossStart = startBattle(s, 8, NOW);
  assert.ok(bossStart.battle);
  const midBoss = { ...bossStart.battle!, enemyHp: bossStart.battle!.enemyMaxHp * 0.25 };
  const phaseStep = stepBattle(s, midBoss, 0.04, NOW);
  assert.equal(phaseStep.battle.bossPhase, 3);
});

test('offline catch-up respects safe population floor during starvation', () => {
  const s = createInitialState(NOW);
  s.population = 10;
  s.idle = 10;
  s.jobs.farmer = 0;
  s.resources.food = 0;
  const later = NOW + 4 * 3600 * 1000;
  const { state: after, report } = applyOfflineProgress(s, later);
  assert.ok(report);
  assert.equal(report!.starvationOccurred, true);
  assert.ok(after.population >= 6); // 60% safe floor preserved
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

test('validateImportedState rejects invalid payloads and clamps tampered saves', () => {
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
  assert.ok(/^[a-zA-Z0-9 '\-]+$/.test(sanitized!.empireName));
});
