import React from 'react';
import { POWER_UPS, RESOURCE_MAP, STAGES, TECH_MAP, UNITS } from '../game/catalog';
import { canAfford, getHighestUnlockedStage, getModifiers, getUnitCost } from '../game/engine';
import { formatNumber } from '../game/format';
import type { ActiveBattle, EmpireState, PowerUpId, RateSummary, ResourceKey, StepMode, UnitId } from '../game/types';
import { BattleCanvas } from './BattleCanvas';

interface CampaignViewProps {
  state: EmpireState;
  rates: RateSummary;
  battle: ActiveBattle | null;
  selectedStageIndex: number;
  stepMode: StepMode;
  nowMs: number;
  onSelectStage: (idx: number) => void;
  onChangeStep: (mode: StepMode) => void;
  onRecruitUnit: (id: UnitId) => void;
  onLaunchBattle: (idx: number) => void;
  onPowerUp: (id: PowerUpId) => void;
  onRetreat: () => void;
  onDismissBattle: () => void;
}

export const CampaignView: React.FC<CampaignViewProps> = ({
  state,
  rates,
  battle,
  selectedStageIndex,
  stepMode,
  nowMs,
  onSelectStage,
  onChangeStep,
  onRecruitUnit,
  onLaunchBattle,
  onPowerUp,
  onRetreat,
  onDismissBattle,
}) => {
  const highestUnlocked = getHighestUnlockedStage(state);
  const mods = getModifiers(state, nowMs);
  const selectedStage = STAGES[selectedStageIndex] ?? STAGES[0];
  const canLaunchSelected = selectedStageIndex <= highestUnlocked && rates.armyCount > 0;

  return (
    <div className="space-y-5">
      <BattleCanvas state={state} battle={battle} selectedStageIndex={selectedStageIndex} />

      {battle ? (
        <section className="surface-panel rounded-xl p-4 space-y-4">
          {battle.outcome === 'ongoing' ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs text-[var(--muted)]">
                  React to incoming telegraphs with <strong className="text-[var(--fg)]">Shield Wall [1]</strong> to block 80% damage and stagger the foe.
                </p>
                <button
                  type="button"
                  onClick={onRetreat}
                  className="min-h-[38px] px-3 rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] text-xs font-semibold text-[var(--fg)] hover:text-red-700 dark:hover:text-red-400 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Retreat
                </button>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                {POWER_UPS.map((pu) => {
                  const cd = battle.cooldowns[pu.id];
                  const maxCd = Math.max(0.1, pu.cooldownSec * mods.cooldownMult);
                  const noCharges = pu.consumable && state.shop.astralAegisCharges <= 0;
                  const disabled = cd > 0 || noCharges;
                  return (
                    <button
                      key={pu.id}
                      type="button"
                      disabled={disabled}
                      onClick={() => onPowerUp(pu.id)}
                      className={`relative min-h-[60px] px-3 py-2.5 rounded-xl border text-left overflow-hidden pressable cursor-pointer flex flex-col justify-between ${
                        disabled
                          ? 'surface-muted border-[var(--border)] text-[var(--muted)] cursor-not-allowed'
                          : 'surface-panel border-[var(--accent)]/65 hover:border-[var(--accent)] text-[var(--fg)]'
                      }`}
                    >
                      {cd > 0 ? (
                        <div
                          className="absolute inset-x-0 bottom-0 h-1 bg-[var(--accent)] origin-left"
                          style={{ transform: `scaleX(${Math.min(1, cd / maxCd)})` }}
                        />
                      ) : null}
                      <div className="flex items-center justify-between gap-1 text-xs font-semibold">
                        <span className="truncate">{pu.name}</span>
                        <span className="font-ledger text-[11px] text-[var(--muted)] shrink-0">[{pu.keyHint}]</span>
                      </div>
                      <span className="font-ledger text-[11px] text-[var(--muted)] truncate">
                        {cd > 0
                          ? `${cd.toFixed(1)}s`
                          : pu.consumable
                          ? `${state.shop.astralAegisCharges} charges`
                          : pu.role}
                      </span>
                    </button>
                  );
                })}
              </div>
            </>
          ) : !battle.isBoss || battle.outcome === 'defeat' ? (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <h2
                  className={`font-display text-lg font-bold ${
                    battle.outcome === 'victory'
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-red-700 dark:text-red-400'
                  }`}
                >
                  {battle.outcome === 'victory' ? 'Stage Conquered' : 'Assault Repelled'}
                </h2>
                <p className="font-ledger text-xs text-[var(--muted)]">
                  Casualties: {battle.casualties}
                  {battle.outcome === 'victory' && battle.lastReward
                    ? ` · +${battle.lastReward.land} Land · +${battle.lastReward.gold} Gold · +${battle.lastReward.shards} Shards · +${battle.lastReward.knowledge} Knowledge`
                    : ' · Regroup and reinforce your garrison before returning.'}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {battle.outcome === 'victory' && battle.stageIndex < 8 && rates.armyCount > 0 ? (
                  <button
                    type="button"
                    data-start="true"
                    onClick={() => {
                      onSelectStage(battle.stageIndex + 1);
                      onLaunchBattle(battle.stageIndex + 1);
                    }}
                    className="accent-btn min-h-[44px] px-4 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Next Stage
                  </button>
                ) : battle.outcome === 'defeat' && rates.armyCount > 0 ? (
                  <button
                    type="button"
                    data-start="true"
                    onClick={() => onLaunchBattle(battle.stageIndex)}
                    className="accent-btn min-h-[44px] px-4 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    Try Again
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
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          {/* Stages List */}
          <section className="xl:col-span-7 surface-panel rounded-xl overflow-hidden">
            <div className="px-4 py-3.5 border-b border-[var(--border)] flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-[var(--fg)]">Campaign Frontier</h2>
                <p className="font-ledger text-xs text-[var(--muted)]">
                  {state.clearedStages.filter((i) => i < 8).length}/8 bastions cleared
                </p>
              </div>
              <button
                type="button"
                disabled={!canLaunchSelected}
                onClick={() => onLaunchBattle(selectedStageIndex)}
                className={`min-h-[44px] px-4 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
                  canLaunchSelected
                    ? 'accent-btn'
                    : 'bg-[var(--surface-subtle)] text-[var(--muted)] cursor-not-allowed opacity-70'
                }`}
              >
                {rates.armyCount <= 0
                  ? 'Recruit Troops First'
                  : selectedStage.isBoss
                  ? 'Challenge World-Eater'
                  : 'Launch Assault'}
              </button>
            </div>
            <div className="divide-y divide-[var(--border)]">
              {STAGES.map((st) => {
                const locked = st.index > highestUnlocked;
                const cleared = state.clearedStages.includes(st.index);
                const active = selectedStageIndex === st.index;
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
                      <p className="text-sm font-semibold text-[var(--fg)] truncate">
                        {st.isBoss ? `Final Boss · ${st.enemyName}` : `${st.index + 1}. ${st.name}`}
                      </p>
                      <p className="text-xs text-[var(--muted)] truncate">{st.terrainNote}</p>
                      <p className="font-ledger text-[11px] text-[var(--muted)]">
                        Reward: +{st.reward.land} Land · +{st.reward.gold} Gold · +{st.reward.shards} Shards
                      </p>
                    </div>
                    <div className="text-right shrink-0 space-y-0.5">
                      <span
                        className={`text-xs font-semibold block ${
                          cleared
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : locked
                            ? 'text-[var(--muted)]'
                            : st.isBoss
                            ? 'text-red-700 dark:text-red-400'
                            : 'text-[var(--accent)]'
                        }`}
                      >
                        {cleared ? 'Cleared' : locked ? 'Locked' : st.isBoss ? 'Awakened' : 'Ready'}
                      </span>
                      <span className="font-ledger text-[11px] text-[var(--muted)] block">
                        Rec {formatNumber(st.recommendedPower)}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Garrison & Unit Recruitment */}
          <section className="xl:col-span-5 surface-panel rounded-xl overflow-hidden">
            <div className="px-4 py-3.5 border-b border-[var(--border)] flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-[var(--fg)]">Garrison</h2>
                <p className="font-ledger text-xs text-[var(--muted)]">
                  ATK {rates.armyAttack} · HP {rates.armyHp} · Slots {rates.usedBarracks}/{rates.barracksCap}
                </p>
              </div>
              <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-[var(--surface-subtle)]">
                {([1, 10, 'max'] as StepMode[]).map((m) => (
                  <button
                    key={String(m)}
                    type="button"
                    onClick={() => onChangeStep(m)}
                    className={`min-h-[34px] px-2 text-xs font-ledger font-semibold rounded-md whitespace-nowrap shrink-0 cursor-pointer ${
                      stepMode === m
                        ? 'bg-[var(--surface)] text-[var(--fg)] border border-[var(--border)]'
                        : 'text-[var(--muted)] hover:text-[var(--fg)]'
                    }`}
                  >
                    {m === 'max' ? 'Max' : `×${m}`}
                  </button>
                ))}
              </div>
            </div>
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
          </section>
        </div>
      )}
    </div>
  );
};
