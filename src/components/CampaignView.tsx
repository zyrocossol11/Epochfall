import { Bell, Clock, FlaskConical, Gem, Pause, Play, Shield, ShieldAlert, Skull, Swords } from 'lucide-react';
import React from 'react';
import { POWER_UPS, RESOURCE_MAP, STAGES, TECH_MAP, UNITS } from '../game/catalog';
import {
  getStanceMatch,
  INTENT_META,
  POWER_UP_STAMINA_COST,
  RELIC_MAP,
  STAGE_SOULS_PROFILES,
  STANCE_META,
} from '../game/crucibleData';
import {
  canAfford,
  estimateWallDefenseOutcome,
  getHighestUnlockedStage,
  getModifiers,
  getUnitCost,
} from '../game/engine';
import { formatDuration, formatNumber } from '../game/format';
import type {
  ActiveBattle,
  CombatStance,
  EmpireState,
  PowerUpId,
  RateSummary,
  ResourceKey,
  StepMode,
  UnitId,
} from '../game/types';
import { BattleCanvas } from './BattleCanvas';
import { CollapsibleSection } from './CollapsibleSection';

interface CampaignViewProps {
  state: EmpireState;
  rates: RateSummary;
  battle: ActiveBattle | null;
  selectedStageIndex: number;
  stepMode: StepMode;
  nowMs: number;
  mobileNavHidden: boolean;
  collapsedSections: Record<string, boolean>;
  onToggleSection: (id: string) => void;
  onOpenRelics: () => void;
  onSelectStage: (idx: number) => void;
  onChangeStep: (mode: StepMode) => void;
  onRecruitUnit: (id: UnitId) => void;
  onLaunchBattle: (idx: number) => void;
  onSallyForthRaid: () => void;
  onPayRaidTribute: () => void;
  onHoldBehindWalls: () => void;
  onUseRecallBell: () => void;
  onSetStance: (stance: CombatStance) => void;
  onDeflect: () => void;
  onRiposte: () => void;
  onDrinkFlask: () => void;
  onToggleBattlePause: () => void;
  onToggleBattleSlowMo: () => void;
  onPowerUp: (id: PowerUpId) => void;
  onRetreat: () => void;
  onDismissBattle: () => void;
}

const STANCE_ORDER: CombatStance[] = ['bulwark', 'flank', 'breaker'];

const RESOLVE_TONE: Record<ActiveBattle['resolveState'], string> = {
  stalwart: 'text-amber-600 dark:text-amber-400',
  steady: 'text-[var(--fg)]',
  shaken: 'text-orange-600 dark:text-orange-400',
  routing: 'text-red-700 dark:text-red-400',
};

export const CampaignView: React.FC<CampaignViewProps> = ({
  state,
  rates,
  battle,
  selectedStageIndex,
  stepMode,
  nowMs,
  mobileNavHidden,
  collapsedSections,
  onToggleSection,
  onOpenRelics,
  onSelectStage,
  onChangeStep,
  onRecruitUnit,
  onLaunchBattle,
  onSallyForthRaid,
  onPayRaidTribute,
  onHoldBehindWalls,
  onUseRecallBell,
  onSetStance,
  onDeflect,
  onRiposte,
  onDrinkFlask,
  onToggleBattlePause,
  onToggleBattleSlowMo,
  onPowerUp,
  onRetreat,
  onDismissBattle,
}) => {
  const highestUnlocked = getHighestUnlockedStage(state);
  const mods = getModifiers(state, nowMs);
  const selectedStage = STAGES[selectedStageIndex] ?? STAGES[0];
  const canLaunchSelected = selectedStageIndex <= highestUnlocked && rates.armyCount > 0;
  const c = state.crucible;
  const raid = c.raid;
  const wallEst = estimateWallDefenseOutcome(state, rates);
  const canPayTribute =
    state.resources.gold >= raid.tributeGold && state.resources.food >= raid.tributeFood;

  const ongoing = battle?.outcome === 'ongoing';
  const stanceMatch = battle ? getStanceMatch(battle.playerStance, battle.enemyStance) : 'neutral';
  const intentMeta = battle ? INTENT_META[battle.enemyIntent] : null;
  const inSweetSpot = Boolean(ongoing && battle?.telegraphActive && battle.telegraphWindup <= 0.34);

  return (
    <div className="space-y-4">
      <BattleCanvas state={state} battle={battle} selectedStageIndex={selectedStageIndex} />

      {battle ? (
        <section
          className={`surface-panel rounded-xl p-3.5 sm:p-4 space-y-3 ${
            ongoing ? `sticky ${mobileNavHidden ? 'bottom-2' : 'bottom-[60px]'} md:static z-20` : ''
          }`}
          data-no-swipe="true"
        >
          {ongoing ? (
            <>
              {/* Compact Host & Enemy Souls-borne Telemetry Strip */}
              <div className="grid grid-cols-3 gap-2.5 text-[11px]">
                <div className="space-y-1">
                  <div className="flex items-center justify-between font-ledger">
                    <span className="text-[var(--muted)]">Stamina</span>
                    <span className="text-[var(--fg)] font-semibold">
                      {Math.floor(battle.playerStamina)}/{battle.playerMaxStamina}
                    </span>
                  </div>
                  <div className="h-1.5 w-full bg-[var(--surface-subtle)] overflow-hidden rounded-sm">
                    <div
                      className="h-full bg-emerald-600 dark:bg-emerald-500 origin-left"
                      style={{
                        transform: `scaleX(${Math.max(0, Math.min(1, battle.playerStamina / Math.max(1, battle.playerMaxStamina)))})`,
                      }}
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <div className="flex items-center justify-between font-ledger">
                    <span className={battle.playerStaggerTimer > 0 ? 'text-red-600 dark:text-red-400 font-semibold' : 'text-[var(--muted)]'}>
                      {battle.playerStaggerTimer > 0 ? 'BROKEN' : 'Posture'}
                    </span>
                    <span className="text-[var(--fg)] font-semibold">
                      {Math.floor(battle.playerPosture)}/{battle.playerMaxPosture}
                    </span>
                  </div>
                  <div className="h-1.5 w-full bg-[var(--surface-subtle)] overflow-hidden rounded-sm">
                    <div
                      className={`h-full origin-left ${
                        battle.playerStaggerTimer > 0 ? 'bg-red-600' : 'bg-amber-500'
                      }`}
                      style={{
                        transform: `scaleX(${Math.max(0, Math.min(1, battle.playerPosture / Math.max(1, battle.playerMaxPosture)))})`,
                      }}
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <div className="flex items-center justify-between font-ledger">
                    <span className="text-[var(--muted)]">Resolve</span>
                    <span className={`font-semibold capitalize ${RESOLVE_TONE[battle.resolveState]}`}>
                      {battle.resolveState}
                    </span>
                  </div>
                  <div className="h-1.5 w-full bg-[var(--surface-subtle)] overflow-hidden rounded-sm">
                    <div
                      className="h-full bg-sky-600 dark:bg-sky-400 origin-left"
                      style={{ transform: `scaleX(${Math.max(0, Math.min(1, battle.playerResolve / 100))})` }}
                    />
                  </div>
                </div>
              </div>

              {/* Matchup & Intent Hint Row */}
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-ledger text-[var(--muted)] border-y border-[var(--border)] py-1.5">
                <span>
                  Foe: <strong className="text-[var(--fg)]">{STANCE_META[battle.enemyStance].name}</strong> (
                  <span
                    className={
                      stanceMatch === 'advantage'
                        ? 'text-emerald-700 dark:text-emerald-400 font-semibold'
                        : stanceMatch === 'countered'
                        ? 'text-red-700 dark:text-red-400 font-semibold'
                        : 'text-[var(--muted)]'
                    }
                  >
                    {stanceMatch === 'advantage' ? 'Advantage' : stanceMatch === 'countered' ? 'Countered' : 'Neutral'}
                  </span>
                  ) · Armor {Math.round(battle.enemyArmor * 100)}%
                </span>
                <span className="truncate">
                  {battle.riposteReady
                    ? 'Foe staggered — strike RIPOSTE!'
                    : intentMeta
                    ? `${intentMeta.tag} · ${intentMeta.counterHint}`
                    : 'Hold line & watch telegraphs'}
                </span>
              </div>

              {/* 3-Stance Counter Selector */}
              <div className="grid grid-cols-3 gap-2" role="group" aria-label="Combat stance">
                {STANCE_ORDER.map((st) => {
                  const meta = STANCE_META[st];
                  const active = battle.playerStance === st;
                  const match = getStanceMatch(st, battle.enemyStance);
                  return (
                    <button
                      key={st}
                      type="button"
                      onClick={() => onSetStance(st)}
                      aria-pressed={active}
                      className={`min-h-[48px] px-2.5 py-1.5 rounded-lg border text-center pressable cursor-pointer flex flex-col items-center justify-center transition-colors ${
                        active
                          ? 'border-[var(--accent)] bg-[var(--accent)]/15 text-[var(--fg)]'
                          : 'border-[var(--border)] bg-[var(--surface-subtle)] text-[var(--muted)] hover:text-[var(--fg)]'
                      }`}
                    >
                      <span className="text-xs font-semibold leading-tight">{meta.name}</span>
                      <span
                        className={`text-[10px] leading-tight ${
                          match === 'advantage'
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : match === 'countered'
                            ? 'text-red-600 dark:text-red-400'
                            : 'text-[var(--muted)]'
                        }`}
                      >
                        {match === 'advantage' ? 'Strong' : match === 'countered' ? 'Weak' : 'Even'}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Primary Thumb Actions: Deflect / Riposte + Crimson Flask */}
              <div className="grid grid-cols-12 gap-2.5">
                {battle.riposteReady ? (
                  <button
                    type="button"
                    onClick={onRiposte}
                    className="col-span-8 min-h-[56px] px-4 rounded-xl bg-amber-500 hover:bg-amber-400 text-[#0A0D12] font-display font-bold text-sm sm:text-base tracking-wide flex items-center justify-center gap-2 pressable cursor-pointer border-2 border-amber-200"
                  >
                    <Swords className="w-5 h-5" aria-hidden="true" />
                    RIPOSTE! [Space]
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={onDeflect}
                    disabled={battle.paused || battle.playerStaggerTimer > 0 || battle.flaskLockTimer > 0 || battle.playerStamina < 10}
                    className={`col-span-8 min-h-[56px] px-4 rounded-xl font-semibold text-sm flex items-center justify-center gap-2 pressable cursor-pointer border transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${
                      inSweetSpot
                        ? 'bg-amber-500 text-[#0A0D12] border-amber-200 font-bold'
                        : battle.parryWindowTimer > 0
                        ? 'bg-sky-700 text-white border-sky-400'
                        : 'accent-btn border-transparent'
                    }`}
                  >
                    <Shield className="w-4 h-4" aria-hidden="true" />
                    {inSweetSpot
                      ? 'DEFLECT NOW! [Space]'
                      : battle.parryWindowTimer > 0
                      ? 'Parry Active…'
                      : 'Deflect / Guard [Space]'}
                  </button>
                )}

                <button
                  type="button"
                  onClick={onDrinkFlask}
                  disabled={battle.paused || battle.flasksLeft <= 0 || battle.flaskLockTimer > 0 || battle.playerStaggerTimer > 0}
                  className="col-span-4 min-h-[56px] px-2.5 rounded-xl border border-red-700/50 bg-red-700/15 hover:bg-red-700/25 text-red-800 dark:text-red-300 font-semibold text-xs flex flex-col items-center justify-center pressable cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                >
                  <span className="flex items-center gap-1">
                    <FlaskConical className="w-3.5 h-3.5" aria-hidden="true" />
                    Flask [F]
                  </span>
                  <span className="font-ledger text-[11px]">
                    {battle.flaskLockTimer > 0 ? 'Drinking…' : `${battle.flasksLeft}/${battle.flasksMax}`}
                  </span>
                </button>
              </div>

              {/* 5 Tactical Relic Orders */}
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                {POWER_UPS.map((pu) => {
                  const cd = battle.cooldowns[pu.id];
                  const maxCd = Math.max(0.1, pu.cooldownSec * mods.cooldownMult);
                  const stamCost = POWER_UP_STAMINA_COST[pu.id];
                  const noStam = battle.playerStamina < stamCost;
                  const noCharges = pu.consumable && state.shop.astralAegisCharges <= 0;
                  const disabled = battle.paused || cd > 0 || noCharges || noStam || battle.playerStaggerTimer > 0;
                  return (
                    <button
                      key={pu.id}
                      type="button"
                      disabled={disabled}
                      onClick={() => onPowerUp(pu.id)}
                      className={`relative min-h-[52px] px-2.5 py-2 rounded-lg border text-left overflow-hidden pressable cursor-pointer flex flex-col justify-between ${
                        disabled
                          ? 'surface-muted border-[var(--border)] text-[var(--muted)] cursor-not-allowed opacity-70'
                          : 'surface-panel border-[var(--accent)]/60 hover:border-[var(--accent)] text-[var(--fg)]'
                      }`}
                    >
                      {cd > 0 ? (
                        <div
                          className="absolute inset-x-0 bottom-0 h-1 bg-[var(--accent)] origin-left"
                          style={{ transform: `scaleX(${Math.min(1, cd / maxCd)})` }}
                        />
                      ) : null}
                      <div className="flex items-center justify-between gap-1 text-[11px] font-semibold">
                        <span className="truncate">{pu.name}</span>
                        <span className="font-ledger text-[10px] text-[var(--muted)] shrink-0">[{pu.keyHint}]</span>
                      </div>
                      <span className="font-ledger text-[10px] text-[var(--muted)] truncate">
                        {cd > 0
                          ? `${cd.toFixed(1)}s`
                          : pu.consumable
                          ? `${state.shop.astralAegisCharges} left`
                          : pu.role}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Pause, 0.35× Focus & Retreat Utility Row */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={onToggleBattlePause}
                    aria-pressed={battle.paused}
                    className={`min-h-[40px] px-3 rounded-lg border text-xs font-semibold flex items-center gap-1.5 cursor-pointer ${
                      battle.paused
                        ? 'border-[var(--accent)] bg-[var(--accent)]/15 text-[var(--fg)]'
                        : 'border-[var(--border)] bg-[var(--surface-subtle)] text-[var(--fg)]'
                    }`}
                  >
                    {battle.paused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
                    {battle.paused ? 'Resume [P]' : 'Pause [P]'}
                  </button>
                  <button
                    type="button"
                    onClick={onToggleBattleSlowMo}
                    aria-pressed={battle.slowMoActive}
                    disabled={!battle.slowMoActive && battle.focus < 12}
                    className={`min-h-[40px] px-3 rounded-lg border text-xs font-ledger font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                      battle.slowMoActive
                        ? 'border-sky-500 bg-sky-600/20 text-sky-800 dark:text-sky-300'
                        : 'border-[var(--border)] bg-[var(--surface-subtle)] text-[var(--fg)]'
                    }`}
                  >
                    <Clock className="w-3.5 h-3.5" />
                    0.35× Focus [T] {Math.round(battle.focus)}%
                  </button>
                </div>
                <button
                  type="button"
                  onClick={onRetreat}
                  className="min-h-[40px] px-3 rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] text-xs font-semibold text-[var(--fg)] hover:text-red-700 dark:hover:text-red-400 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Retreat
                </button>
              </div>
            </>
          ) : !battle.isBoss || battle.outcome === 'defeat' ? (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <h2
                  className={`font-display text-lg font-bold tracking-wide ${
                    battle.outcome === 'victory'
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-red-700 dark:text-red-400'
                  }`}
                >
                  {battle.outcome === 'victory'
                    ? battle.isRaidDefense
                      ? 'RAID REPELLED'
                      : 'FOE FELLED'
                    : 'HOST SHATTERED'}
                </h2>
                <p className="font-ledger text-xs text-[var(--muted)]">
                  Parries {battle.parriesLanded} · Ripostes {battle.ripostesLanded} · Casualties {battle.casualties}
                  {battle.oathstonesEarned > 0 ? ` · +${battle.oathstonesEarned} Oathstones` : ''}
                </p>
                {battle.outcome === 'victory' && battle.lastReward ? (
                  <p className="font-ledger text-xs text-emerald-700 dark:text-emerald-400">
                    +{battle.lastReward.land} Land · +{battle.lastReward.gold} Gold · +{battle.lastReward.shards} Shards · +{battle.lastReward.knowledge} Knowledge
                  </p>
                ) : battle.outcome === 'defeat' ? (
                  <p className="text-xs text-red-700 dark:text-red-400">
                    {battle.isRaidDefense
                      ? 'Raiders broke past your vanguard and plundered the settlement.'
                      : 'A Bloodstain marks where your host fell. Reclaim it with a Riposte, a clear, or a Recall Bell.'}
                  </p>
                ) : null}
                {battle.bloodstainRecovered ? (
                  <p className="text-xs font-semibold text-amber-700 dark:text-amber-400">
                    Bloodstain wealth reclaimed!
                  </p>
                ) : null}
                {battle.relicUnlockedName ? (
                  <p className="text-xs font-semibold text-[var(--accent)]">
                    Relic Claimed: {battle.relicUnlockedName}
                  </p>
                ) : null}
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {battle.outcome === 'victory' && !battle.isRaidDefense && battle.stageIndex < 8 && rates.armyCount > 0 ? (
                  <button
                    type="button"
                    data-start="true"
                    onClick={() => {
                      onSelectStage(battle.stageIndex + 1);
                      onLaunchBattle(battle.stageIndex + 1);
                    }}
                    className="accent-btn min-h-[44px] px-4 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Next Bastion
                  </button>
                ) : battle.outcome === 'defeat' && !battle.isRaidDefense && rates.armyCount > 0 ? (
                  <button
                    type="button"
                    data-start="true"
                    onClick={() => onLaunchBattle(battle.stageIndex)}
                    className="accent-btn min-h-[44px] px-4 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    March Again
                  </button>
                ) : null}
                <button
                  type="button"
                  onClick={onDismissBattle}
                  className="min-h-[44px] px-4 rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] text-xs font-semibold text-[var(--fg)] whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Return
                </button>
              </div>
            </div>
          ) : null}
        </section>
      ) : (
        <div className="space-y-4">
          {/* Incoming Raid Forecast / Intercept Banner */}
          {raid.phase !== 'calm' ? (
            <section
              className={`rounded-xl border p-4 space-y-3 ${
                raid.phase === 'gates'
                  ? 'border-red-600/60 bg-red-600/10'
                  : raid.phase === 'approaching'
                  ? 'border-amber-600/60 bg-amber-600/10'
                  : 'border-[var(--border)] bg-[var(--surface)]'
              }`}
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="flex items-start gap-2.5">
                  <ShieldAlert
                    className={`w-5 h-5 mt-0.5 shrink-0 ${
                      raid.phase === 'gates'
                        ? 'text-red-700 dark:text-red-400'
                        : raid.phase === 'approaching'
                        ? 'text-amber-700 dark:text-amber-400'
                        : 'text-[var(--muted)]'
                    }`}
                    aria-hidden="true"
                  />
                  <div className="space-y-0.5">
                    <h2 className="text-sm font-semibold text-[var(--fg)]">
                      {raid.phase === 'gates'
                        ? `At the Gates: ${raid.enemyName}`
                        : raid.phase === 'approaching'
                        ? `Warband Approaching: ${raid.enemyName}`
                        : `Scouts Spotted: ${raid.enemyName}`}
                    </h2>
                    <p className="font-ledger text-xs text-[var(--muted)]">
                      Strength {formatNumber(raid.strength)} · Stance {STANCE_META[raid.stance].name} · ETA{' '}
                      {formatDuration(raid.etaSec)} · Wall Power {formatNumber(wallEst.wallPower)} ({wallEst.oddsLabel})
                    </p>
                  </div>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={rates.armyCount <= 0}
                  onClick={onSallyForthRaid}
                  className={`min-h-[44px] px-3.5 rounded-lg text-xs font-semibold cursor-pointer ${
                    rates.armyCount > 0
                      ? 'accent-btn'
                      : 'bg-[var(--surface-subtle)] text-[var(--muted)] cursor-not-allowed opacity-65'
                  }`}
                >
                  Sally Forth
                </button>
                <button
                  type="button"
                  onClick={onHoldBehindWalls}
                  className="min-h-[44px] px-3.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-xs font-semibold text-[var(--fg)] hover:border-[var(--accent)] cursor-pointer"
                >
                  Hold Behind Walls ({wallEst.oddsLabel})
                </button>
                <button
                  type="button"
                  disabled={!canPayTribute}
                  onClick={onPayRaidTribute}
                  className="min-h-[44px] px-3.5 rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] text-xs font-ledger font-semibold text-[var(--fg)] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  Pay Danegeld ({raid.tributeGold}g · {raid.tributeFood}f)
                </button>
              </div>
            </section>
          ) : null}

          {/* Active Bloodstain Banner */}
          {c.bloodstain ? (
            <section className="rounded-xl border border-red-700/50 bg-red-700/10 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <Skull className="w-5 h-5 text-red-700 dark:text-red-400 shrink-0" aria-hidden="true" />
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-red-900 dark:text-red-200 truncate">
                    Bloodstain left at {c.bloodstain.stageName}
                  </p>
                  <p className="font-ledger text-[11px] text-red-800/90 dark:text-red-300/90">
                    {formatNumber(c.bloodstain.gold)} Gold · {formatNumber(c.bloodstain.knowledge)} Knowledge ·{' '}
                    {formatNumber(c.bloodstain.shards)} Shards (shattered if wiped again)
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => onSelectStage(c.bloodstain!.stageIndex)}
                  className="min-h-[40px] px-3 rounded-lg border border-red-700/50 bg-[var(--surface)] text-xs font-semibold text-[var(--fg)] cursor-pointer"
                >
                  Select Bastion
                </button>
                <button
                  type="button"
                  disabled={c.recallBells <= 0}
                  onClick={onUseRecallBell}
                  className="min-h-[40px] px-3 rounded-lg bg-amber-600 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                >
                  <Bell className="w-3.5 h-3.5" aria-hidden="true" />
                  Recall Bell ({c.recallBells})
                </button>
              </div>
            </section>
          ) : null}

          {/* Equipped Cinder Relics Strip */}
          <div className="surface-panel rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 min-w-0 flex-wrap">
              <Gem className="w-4 h-4 text-[var(--accent)] shrink-0" aria-hidden="true" />
              <span className="font-semibold text-[var(--fg)]">Cinder Relics ({c.equippedRelics.length}/3):</span>
              {c.equippedRelics.length > 0 ? (
                c.equippedRelics.map((id) => (
                  <span
                    key={id}
                    className="px-2 py-0.5 rounded-md bg-[var(--surface-subtle)] border border-[var(--border)] text-[11px] text-[var(--fg)]"
                  >
                    {RELIC_MAP[id]?.name ?? id}
                  </span>
                ))
              ) : (
                <span className="text-[var(--muted)]">None socketed</span>
              )}
            </div>
            <button
              type="button"
              onClick={onOpenRelics}
              className="min-h-[36px] px-2.5 text-xs font-semibold text-[var(--accent)] hover:underline cursor-pointer shrink-0"
            >
              Manage Relics
            </button>
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
            {/* Stages List */}
            <div className="xl:col-span-7">
              <CollapsibleSection
                id="campaign-frontier"
                title="Campaign Frontier"
                summary={`${state.clearedStages.filter((i) => i < 8).length}/8 bastions`}
                collapsed={Boolean(collapsedSections['campaign-frontier'])}
                onToggle={onToggleSection}
                rightSlot={
                  <button
                    type="button"
                    disabled={!canLaunchSelected}
                    onClick={() => onLaunchBattle(selectedStageIndex)}
                    className={`min-h-[38px] px-3.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
                      canLaunchSelected
                        ? 'accent-btn'
                        : 'bg-[var(--surface-subtle)] text-[var(--muted)] cursor-not-allowed opacity-70'
                    }`}
                  >
                    {rates.armyCount <= 0
                      ? 'Recruit Troops'
                      : selectedStage.isBoss
                      ? 'Challenge Boss'
                      : 'Launch Assault'}
                  </button>
                }
                bodyClassName="!p-0"
              >
                <div className="divide-y divide-[var(--border)]">
                  {STAGES.map((st) => {
                    const locked = st.index > highestUnlocked;
                    const cleared = state.clearedStages.includes(st.index);
                    const active = selectedStageIndex === st.index;
                    const profile = STAGE_SOULS_PROFILES[st.index];
                    const hasStainHere = c.bloodstain?.stageIndex === st.index;
                    const firstRelic = profile?.firstClearRelicId ? RELIC_MAP[profile.firstClearRelicId] : null;
                    return (
                      <button
                        key={st.index}
                        type="button"
                        disabled={locked}
                        onClick={() => onSelectStage(st.index)}
                        className={`w-full px-4 py-3 text-left flex items-center justify-between gap-3 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                          active ? 'bg-[var(--surface-subtle)]' : 'hover:bg-[var(--surface-subtle)]/60'
                        }`}
                      >
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex items-center gap-2">
                            <p className="text-sm font-semibold text-[var(--fg)] truncate">
                              {st.isBoss
                                ? `Final Boss · ${st.enemyName}`
                                : profile?.isGatekeeper
                                ? `${st.index + 1}. ${profile.bossTitle ?? st.name}`
                                : `${st.index + 1}. ${st.name}`}
                            </p>
                            {hasStainHere ? (
                              <Skull className="w-3.5 h-3.5 text-red-600 dark:text-red-400 shrink-0" aria-label="Bloodstain here" />
                            ) : null}
                          </div>
                          {profile ? (
                            <p className="font-ledger text-[11px] text-[var(--muted)]">
                              {STANCE_META[profile.baseStance].name} · Armor {Math.round(profile.armor * 100)}% · Poise{' '}
                              {profile.maxPosture}
                              {profile.phases > 1 ? ` · ${profile.phases} Phases` : ''} · +{profile.oathstoneReward} Oath
                            </p>
                          ) : null}
                          <p className="font-ledger text-[11px] text-[var(--muted)] truncate">
                            +{st.reward.land} Land · +{st.reward.gold} Gold · +{st.reward.shards} Shards
                            {firstRelic && !cleared && !c.ownedRelics.includes(firstRelic.id) ? ` · Relic: ${firstRelic.name}` : ''}
                          </p>
                        </div>
                        <div className="text-right shrink-0 space-y-0.5">
                          <span
                            className={`text-xs font-semibold block ${
                              cleared
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : locked
                                ? 'text-[var(--muted)]'
                                : st.isBoss || profile?.isGatekeeper
                                ? 'text-red-700 dark:text-red-400'
                                : 'text-[var(--accent)]'
                            }`}
                          >
                            {cleared ? 'Cleared' : locked ? 'Locked' : st.isBoss ? 'Awakened' : profile?.isGatekeeper ? 'Gatekeeper' : 'Ready'}
                          </span>
                          <span className="font-ledger text-[11px] text-[var(--muted)] block">
                            Rec {formatNumber(st.recommendedPower)}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </CollapsibleSection>
            </div>

            {/* Garrison & Unit Recruitment */}
            <div className="xl:col-span-5">
              <CollapsibleSection
                id="campaign-garrison"
                title="Garrison"
                summary={`ATK ${rates.armyAttack} · HP ${rates.armyHp} · ${rates.usedBarracks}/${rates.barracksCap}`}
                collapsed={Boolean(collapsedSections['campaign-garrison'])}
                onToggle={onToggleSection}
                rightSlot={
                  <div className="inline-flex items-center gap-0.5 p-0.5 rounded-lg bg-[var(--surface-subtle)]">
                    {([1, 10, 'max'] as StepMode[]).map((m) => (
                      <button
                        key={String(m)}
                        type="button"
                        onClick={() => onChangeStep(m)}
                        className={`min-h-[32px] px-2 text-[11px] font-ledger font-semibold rounded-md whitespace-nowrap shrink-0 cursor-pointer ${
                          stepMode === m
                            ? 'bg-[var(--surface)] text-[var(--fg)] border border-[var(--border)]'
                            : 'text-[var(--muted)] hover:text-[var(--fg)]'
                        }`}
                      >
                        {m === 'max' ? 'Max' : `×${m}`}
                      </button>
                    ))}
                  </div>
                }
                bodyClassName="!p-0"
              >
                <div className="divide-y divide-[var(--border)]">
                  {UNITS.map((u) => {
                    const count = state.army[u.id] ?? 0;
                    const lockedEpoch = u.epochReq > state.epoch;
                    const lockedTech = Boolean(u.techReq && !state.techs.includes(u.techReq));
                    const slotRoom = Math.floor(Math.max(0, rates.barracksCap - rates.usedBarracks) / u.slotCost);
                    const qty = stepMode === 'max' ? Math.max(1, Math.min(slotRoom, 10)) : stepMode;
                    const cost = getUnitCost(u.id, qty, mods.armyCostMult);
                    const afford = canAfford(state.resources, cost);
                    const disabled = lockedEpoch || lockedTech || slotRoom < (stepMode === 'max' ? 1 : qty) || !afford.ok;
                    const reason = lockedEpoch
                      ? `Epoch ${u.epochReq}`
                      : lockedTech
                      ? `Needs ${TECH_MAP[u.techReq!]?.name ?? u.techReq}`
                      : slotRoom < 1
                      ? 'Build Barracks for slots'
                      : !afford.ok && afford.missing
                      ? `Needs ${formatNumber(afford.missing.need)} ${RESOURCE_MAP[afford.missing.key].label}`
                      : '';

                    return (
                      <div key={u.id} className="px-4 py-3 flex items-center justify-between gap-3">
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex items-baseline gap-2">
                            <span className="text-sm font-semibold text-[var(--fg)] truncate">{u.name}</span>
                            <span className="font-ledger text-xs text-[var(--muted)] shrink-0">{count}</span>
                          </div>
                          <p className="text-xs text-[var(--muted)]">
                            {u.role} · ATK {u.attack} · HP {u.hp}
                          </p>
                          <p className="font-ledger text-[11px] text-[var(--muted)]">
                            {Object.entries(cost)
                              .map(([k, v]) => `${formatNumber(v ?? 0)} ${RESOURCE_MAP[k as ResourceKey].label}`)
                              .join(' · ')}
                          </p>
                          {disabled && reason ? (
                            <p className="text-[11px] text-amber-700 dark:text-amber-400">{reason}</p>
                          ) : null}
                        </div>
                        <button
                          type="button"
                          disabled={disabled}
                          onClick={() => onRecruitUnit(u.id)}
                          className={`min-h-[44px] px-3.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
                            disabled
                              ? 'bg-[var(--surface-subtle)] text-[var(--muted)] cursor-not-allowed opacity-70'
                              : 'accent-btn'
                          }`}
                        >
                          Train
                        </button>
                      </div>
                    );
                  })}
                </div>
              </CollapsibleSection>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
