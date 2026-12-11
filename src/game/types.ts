export type ResourceKey =
  | 'food'
  | 'wood'
  | 'stone'
  | 'skins'
  | 'herbs'
  | 'ore'
  | 'leather'
  | 'metal'
  | 'piety'
  | 'knowledge'
  | 'gold'
  | 'shards';

export type BasicResourceKey = 'food' | 'wood' | 'stone';

export type ResourceGroup = 'basic' | 'byproduct' | 'crafted' | 'treasury';

export type BuildingId =
  | 'tent'
  | 'woodenHut'
  | 'cottage'
  | 'estate'
  | 'barn'
  | 'stockpile'
  | 'farmstead'
  | 'lumberMill'
  | 'quarry'
  | 'tannery'
  | 'smithy'
  | 'apothecary'
  | 'temple'
  | 'library'
  | 'graveyard'
  | 'barracks'
  | 'watchtower'
  | 'citadel';

export type JobId =
  | 'farmer'
  | 'woodcutter'
  | 'miner'
  | 'tanner'
  | 'blacksmith'
  | 'apothecary'
  | 'cleric'
  | 'scholar';

export type UnitId = 'militia' | 'archer' | 'cavalry' | 'siege' | 'vanguard';

export type PowerUpId =
  | 'shieldWall'
  | 'artillery'
  | 'apothecaryField'
  | 'warHorn'
  | 'astralAegis';

export type FactionId = 'verdant' | 'ashen' | 'aurelian' | 'steppe';

export type TreatyType = 'nap' | 'trade' | 'research' | 'alliance';

export type DoctrineBranch = 'agronomy' | 'diplomacy' | 'military';

export type ExclusiveGroup = 'economyDoctrine' | 'armyDoctrine';

export type TaxMode = 'low' | 'balanced' | 'heavy';

export type StepMode = 1 | 10 | 'max';

export type TabId = 'empire' | 'research' | 'diplomacy' | 'campaign' | 'rankings';

export type EmpireSubTab = 'manage' | 'pyre' | 'relics' | 'shop' | 'daily' | 'medals';

export type SeasonId = 'thaw' | 'highsun' | 'cinderfall' | 'ashWinter';

export type CombatStance = 'bulwark' | 'flank' | 'breaker';

export type EnemyIntentType = 'cleave' | 'sweep' | 'crush' | 'blight';

export type ResolveState = 'stalwart' | 'steady' | 'shaken' | 'routing';

export type WorkerPresetId = 'balanced' | 'winter' | 'war' | 'purge' | 'scholar';

export type PyreUpgradeId =
  | 'kindledFlasks'
  | 'ironPoise'
  | 'enduringStamina'
  | 'winterStores'
  | 'purifyingAsh'
  | 'bloodstainGrace'
  | 'tacticalFocus'
  | 'ancestralDrills';

export type TormentSealId =
  | 'keenerBlades'
  | 'scarceHarvest'
  | 'bloodmoonRaids'
  | 'hollowFlasks'
  | 'relentlessDoom'
  | 'ironResolve';

export type RaidPhase = 'calm' | 'scouting' | 'approaching' | 'gates';

export interface ActiveDecreeMod {
  id: string;
  label: string;
  expiresAt: number;
  prodMult?: number;
  foodMult?: number;
  attackMult?: number;
  doomMult?: number;
  blightDeltaPerMin?: number;
  moraleDelta?: number;
}

export interface RaidState {
  phase: RaidPhase;
  etaSec: number;
  enemyName: string;
  strength: number;
  stance: CombatStance;
  tributeGold: number;
  tributeFood: number;
  raidCount: number;
}

export interface BloodstainState {
  stageIndex: number;
  stageName: string;
  gold: number;
  knowledge: number;
  shards: number;
  createdAt: number;
}

export interface CrucibleState {
  year: number;
  season: SeasonId;
  seasonProgress: number;
  blizzardActive: boolean;
  hearthLit: boolean;
  blight: number;
  corruption: number;
  zealotry: number;
  activeDecrees: ActiveDecreeMod[];
  pendingDilemmaId: string | null;
  queuedDilemmaId: string | null;
  dilemmaCooldownSec: number;
  resolvedDilemmas: string[];
  raid: RaidState;
  bloodstain: BloodstainState | null;
  ownedRelics: string[];
  equippedRelics: string[];
  recallBells: number;
  bossMemories: string[];
  oathstones: number;
  lifetimeOathstones: number;
  pyreUpgrades: Record<PyreUpgradeId, number>;
  activeTorments: TormentSealId[];
  nextCycleTorments: TormentSealId[];
  cycleFalls: number;
  highestTormentCleared: number;
  totalParries: number;
  totalRipostes: number;
  raidsRepelled: number;
  migratedNotice: boolean;
}

export interface RelicDef {
  id: string;
  name: string;
  origin: string;
  blessing: string;
  curse: string;
  corruptionFloor: number;
  attackMult?: number;
  hpMult?: number;
  postureDamageMult?: number;
  parryWindowBonusSec?: number;
  staminaRegenMult?: number;
  knowledgeMult?: number;
  goldMult?: number;
  blightPerMin?: number;
  doomMult?: number;
  resolveBonus?: number;
  flaskHealBonus?: number;
}

export interface PyreUpgradeDef {
  id: PyreUpgradeId;
  name: string;
  description: string;
  baseCost: number;
  costGrowth: number;
  maxLevel: number;
  perLevelLabel: string;
}

export interface TormentSealDef {
  id: TormentSealId;
  name: string;
  effect: string;
  oathBonus: number;
}

export interface DilemmaChoiceDef {
  id: string;
  label: string;
  summary: string;
  cost?: PartialCost;
  gain?: PartialCost;
  popDelta?: number;
  corpsesDelta?: number;
  moraleDelta?: number;
  blightDelta?: number;
  corruptionDelta?: number;
  zealotryDelta?: number;
  doomDelta?: number;
  standingAllDelta?: number;
  grantRelicId?: string;
  grantRecallBell?: number;
  followUpDilemmaId?: string;
  decree?: Omit<ActiveDecreeMod, 'expiresAt'> & { durationSec: number };
}

export interface DilemmaDef {
  id: string;
  title: string;
  kicker: string;
  body: string;
  minEpoch?: number;
  seasonOnly?: SeasonId;
  minBlight?: number;
  isFollowUp?: boolean;
  choices: DilemmaChoiceDef[];
}

export interface StageSoulsProfile {
  stageIndex: number;
  isGatekeeper: boolean;
  bossTitle?: string;
  phases: 1 | 2 | 3;
  armor: number;
  maxPosture: number;
  postureRegen: number;
  baseStance: CombatStance;
  phaseStances?: CombatStance[];
  intents: Array<{
    type: EnemyIntentType;
    label: string;
    damageMult: number;
    windupSec: number;
    postureHit: number;
    resolveHit: number;
    blightAdd?: number;
  }>;
  firstClearRelicId?: string;
  oathstoneReward: number;
  memoryName?: string;
}

export interface FloatingBattleText {
  id: number;
  text: string;
  side: 'player' | 'enemy' | 'center';
  tone: 'neutral' | 'gold' | 'crimson' | 'emerald' | 'blight';
  age: number;
  ttl: number;
}

export interface SparkBurst {
  id: number;
  xNorm: number;
  yNorm: number;
  color: string;
  age: number;
  ttl: number;
  count: number;
}

export type ScreenMode = 'title' | 'playing' | 'paused' | 'gameover';

export type ThemeMode = 'system' | 'light' | 'dark';

export type LeaderboardCategory = 'empirePower' | 'worldEaterClears' | 'dailyScore';

export type PartialCost = Partial<Record<ResourceKey, number>>;

export interface EpochDef {
  id: number;
  name: string;
  subtitle: string;
  skyTint: string;
}

export interface ResourceDef {
  key: ResourceKey;
  label: string;
  group: ResourceGroup;
  capped: boolean;
  byproductOf?: BasicResourceKey;
}

export interface BuildingDef {
  id: BuildingId;
  name: string;
  category: 'housing' | 'storage' | 'industry' | 'civic' | 'military';
  description: string;
  baseCost: PartialCost;
  costGrowth: number;
  landCost: number;
  epochReq: number;
  techReq?: string;
  housing?: number;
  storage?: Partial<Record<BasicResourceKey, number>>;
  jobSlot?: { job: JobId; slots: number };
  graveCapacity?: number;
  barracksSlots?: number;
  defenseBonus?: number;
  gatherBonus?: Partial<Record<BasicResourceKey, number>>;
  outputMultiplier?: Partial<Record<ResourceKey, number>>;
}

export interface JobDef {
  id: JobId;
  name: string;
  description: string;
  consumes: PartialCost;
  produces: PartialCost;
  byproduct?: { key: ResourceKey; rate: number };
  buildingSlot?: BuildingId;
  moraleBonus?: number;
  plagueReduction?: number;
  epochReq: number;
  techReq?: string;
}

export interface TechDef {
  id: string;
  name: string;
  branch: DoctrineBranch;
  tier: number;
  description: string;
  effectText: string;
  cost: PartialCost;
  prereqs: string[];
  exclusiveGroup?: ExclusiveGroup;
  advancesToEpoch?: number;
}

export interface FactionDef {
  id: FactionId;
  name: string;
  archetype: string;
  bannerColor: string;
  giftResource: ResourceKey;
  giftAmount: number;
  tradeSummary: string;
  alliancePerk: string;
  startingStanding: number;
}

export interface UnitDef {
  id: UnitId;
  name: string;
  role: string;
  cost: PartialCost;
  attack: number;
  hp: number;
  foodUpkeep: number;
  goldUpkeep: number;
  slotCost: number;
  epochReq: number;
  techReq?: string;
}

export interface StageDef {
  index: number;
  name: string;
  region: string;
  terrainNote: string;
  isBoss: boolean;
  enemyName: string;
  enemyHp: number;
  enemyDps: number;
  telegraphName: string;
  telegraphInterval: number;
  telegraphWindup: number;
  telegraphDamage: number;
  recommendedPower: number;
  epochUnlock?: number;
  reward: {
    land: number;
    gold: number;
    shards: number;
    knowledge: number;
  };
}

export interface PowerUpDef {
  id: PowerUpId;
  keyHint: string;
  name: string;
  role: string;
  cooldownSec: number;
  consumable?: boolean;
}

export interface ShopState {
  offlineRateLevel: number;
  offlineCapLevel: number;
  gatherBoostLevel: number;
  astralAegisCharges: number;
}

export interface FactionState {
  standing: number;
  treaties: Record<TreatyType, boolean>;
  lastGiftAt: number;
}

export interface CaravanOffer {
  active: boolean;
  traderName: string;
  expiresAt: number;
  nextArrivalAt: number;
  giveKey: ResourceKey;
  giveAmount: number;
  receiveKey: ResourceKey;
  receiveAmount: number;
}

export interface ActiveBattle {
  stageIndex: number;
  isBoss: boolean;
  isGatekeeper: boolean;
  isRaidDefense: boolean;
  encounterTitle: string;
  enemyName: string;
  maxPhases: 1 | 2 | 3;
  playerHp: number;
  playerMaxHp: number;
  playerStamina: number;
  playerMaxStamina: number;
  playerPosture: number;
  playerMaxPosture: number;
  playerStaggerTimer: number;
  playerStance: CombatStance;
  playerResolve: number;
  resolveState: ResolveState;
  flasksLeft: number;
  flasksMax: number;
  flaskLockTimer: number;
  focus: number;
  slowMoActive: boolean;
  paused: boolean;
  parryWindowTimer: number;
  parryRecoveryTimer: number;
  guardActiveTimer: number;
  riposteReady: boolean;
  enemyHp: number;
  enemyMaxHp: number;
  enemyDps: number;
  enemyArmor: number;
  enemyPosture: number;
  enemyMaxPosture: number;
  enemyPostureRegen: number;
  enemyStance: CombatStance;
  enemyIntent: EnemyIntentType;
  enemyIntentIndex: number;
  bossPhase: 1 | 2 | 3;
  telegraphTimer: number;
  telegraphInterval: number;
  telegraphWindup: number;
  telegraphMaxWindup: number;
  telegraphActive: boolean;
  telegraphLabel: string;
  telegraphDamage: number;
  telegraphPostureHit: number;
  telegraphResolveHit: number;
  telegraphBlightAdd: number;
  staggerTimer: number;
  ashBurnTimer: number;
  blightDotTimer: number;
  shieldWallTimer: number;
  warHornTimer: number;
  astralAegisTimer: number;
  watchtowerVolleyTimer: number;
  cooldowns: Record<PowerUpId, number>;
  elapsedSec: number;
  startingUnits: number;
  outcome: 'ongoing' | 'victory' | 'defeat';
  outcomeDelay: number;
  casualties: number;
  parriesLanded: number;
  ripostesLanded: number;
  bloodstainAvailable: boolean;
  bloodstainRecovered: boolean;
  oathstonesEarned: number;
  relicUnlockedName?: string;
  lastReward?: StageDef['reward'];
  playerHitFlash: number;
  enemyHitFlash: number;
  screenTrauma: number;
  hitStopTimer: number;
  floatingTexts: FloatingBattleText[];
  sparkBursts: SparkBurst[];
  fxSeq: number;
}

export interface VictoryRecord {
  bossCleared: boolean;
  totalClears: number;
  fastestClearSec: number;
  lastClearDurationSec: number;
  totalCasualties: number;
}

export type DailyGoalType = 'gather' | 'build' | 'battle' | 'diplomacy' | 'tech' | 'goldEarned';

export interface DailyChallenge {
  id: string;
  title: string;
  type: DailyGoalType;
  target: number;
  progress: number;
  rewardGold: number;
  rewardShards: number;
  rewardScore: number;
  claimed: boolean;
}

export interface DailyState {
  dateKey: string;
  challenges: DailyChallenge[];
  dailyScore: number;
}

export interface ChronicleEntry {
  id: string;
  at: number;
  text: string;
  tone: 'neutral' | 'good' | 'warn' | 'danger';
}

export interface ActiveEdicts {
  harvestFestivalUntil: number;
}

export interface EmpireState {
  schemaVersion: number;
  empireName: string;
  epoch: number;
  startedAt: number;
  lastActiveAt: number;
  ascensions: number;
  legacyMultiplier: number;
  endlessMode: boolean;
  resources: Record<ResourceKey, number>;
  population: number;
  idle: number;
  land: number;
  usedLand: number;
  morale: number;
  corpses: number;
  taxMode: TaxMode;
  buildings: Record<BuildingId, number>;
  jobs: Record<JobId, number>;
  techs: string[];
  doctrines: Partial<Record<ExclusiveGroup, string>>;
  shop: ShopState;
  factions: Record<FactionId, FactionState>;
  caravan: CaravanOffer;
  doom: number;
  army: Record<UnitId, number>;
  clearedStages: number[];
  victory: VictoryRecord;
  achievements: string[];
  claimedAchievements: string[];
  daily: DailyState;
  chronicle: ChronicleEntry[];
  activeEdicts: ActiveEdicts;
  crucible: CrucibleState;
  totalClicks: number;
  totalBattlesWon: number;
}

export interface GlobalModifiers {
  gatherMult: number;
  critChance: number;
  allProdMult: number;
  resourceMult: Record<ResourceKey, number>;
  storageMult: number;
  foodUpkeepMult: number;
  goldUpkeepMult: number;
  armyAttackMult: number;
  armyHpMult: number;
  armyCostMult: number;
  buildingCostMult: number;
  cooldownMult: number;
  artilleryMult: number;
  doomRateMult: number;
  moraleBonus: number;
  alliedCount: number;
  bossRegenPerSec: number;
  offlineEfficiency: number;
  offlineCapHours: number;
  harvestFestivalActive: boolean;
}

export interface RateSummary {
  net: Record<ResourceKey, number>;
  gross: Record<ResourceKey, number>;
  caps: Record<BasicResourceKey, number>;
  housingCap: number;
  freeLand: number;
  barracksCap: number;
  usedBarracks: number;
  moraleTarget: number;
  doomPerMin: number;
  famine: boolean;
  unrest: boolean;
  plagueRisk: boolean;
  empirePower: number;
  armyAttack: number;
  armyHp: number;
  armyCount: number;
  woodFuelPerSec: number;
  freezing: boolean;
  blightPerMin: number;
  corruptionTarget: number;
  zealotryTarget: number;
  wallDefense: number;
  seasonFoodMult: number;
  seasonWoodMult: number;
  oathstoneProjection: number;
  tormentMult: number;
}

export type SparklineMap = Record<BasicResourceKey | 'gold' | 'knowledge' | 'population', number[]>;

export interface UserPreferences {
  theme: ThemeMode;
  musicEnabled: boolean;
  musicVolume: number;
  sfxEnabled: boolean;
  sfxVolume: number;
  notificationsEnabled: boolean;
  stepMode: StepMode;
  collapsedSections: Record<string, boolean>;
  mobileNavHidden: boolean;
  hapticsEnabled: boolean;
  swipeNavEnabled: boolean;
  workerPreset: WorkerPresetId;
}

export interface AfkReport {
  elapsedSec: number;
  cappedSec: number;
  efficiency: number;
  capHours: number;
  gained: Partial<Record<ResourceKey, number>>;
  starvationOccurred: boolean;
  popLost: number;
  doomAdded: number;
  raidQueued?: boolean;
}

export interface SimEvent {
  type:
    | 'gather'
    | 'build'
    | 'epoch'
    | 'telegraph'
    | 'hitPlayer'
    | 'hitEnemy'
    | 'block'
    | 'powerup'
    | 'phase'
    | 'victory'
    | 'bossVictory'
    | 'defeat'
    | 'achievement'
    | 'caravan'
    | 'famine'
    | 'doomAwaken'
    | 'parry'
    | 'guardBreak'
    | 'riposte'
    | 'flask'
    | 'stance'
    | 'rout'
    | 'stalwart'
    | 'bloodstainDrop'
    | 'bloodstainRecover'
    | 'raidHorn'
    | 'raidBreach'
    | 'dilemma'
    | 'season'
    | 'cycleFall'
    | 'blightSurge';
  label?: string;
  value?: number;
  crit?: boolean;
  tone?: 'neutral' | 'good' | 'warn' | 'danger';
  powerUpId?: PowerUpId;
}

export interface AchievementDef {
  id: string;
  title: string;
  description: string;
  rewardGold: number;
  rewardShards: number;
  check: (state: EmpireState, rates: RateSummary) => boolean;
}

export interface ToastMessage {
  id: string;
  text: string;
  tone: 'neutral' | 'good' | 'warn' | 'danger';
  createdAt: number;
}

export interface LeaderboardRecord {
  uid: string;
  displayName: string;
  empireName: string;
  epoch: number;
  empirePower: number;
  worldEaterClears: number;
  fastestClearSec: number;
  dailyScore: number;
  isPublic: boolean;
}

export interface SaveConflict {
  localSavedAt: number;
  cloudSavedAt: number;
  localEpoch: number;
  cloudEpoch: number;
  localPower: number;
  cloudPower: number;
  cloudEmpireName: string;
  cloudState: EmpireState;
}
