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

export type EmpireSubTab = 'manage' | 'shop' | 'daily' | 'medals';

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
  playerHp: number;
  playerMaxHp: number;
  enemyHp: number;
  enemyMaxHp: number;
  bossPhase: 1 | 2 | 3;
  telegraphTimer: number;
  telegraphWindup: number;
  telegraphActive: boolean;
  telegraphLabel: string;
  telegraphDamage: number;
  staggerTimer: number;
  ashBurnTimer: number;
  shieldWallTimer: number;
  warHornTimer: number;
  astralAegisTimer: number;
  cooldowns: Record<PowerUpId, number>;
  elapsedSec: number;
  startingUnits: number;
  outcome: 'ongoing' | 'victory' | 'defeat';
  outcomeDelay: number;
  casualties: number;
  lastReward?: StageDef['reward'];
  playerHitFlash: number;
  enemyHitFlash: number;
  screenTrauma: number;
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
    | 'doomAwaken';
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
