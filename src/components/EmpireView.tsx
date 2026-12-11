import React, { useState } from 'react';
import {
  ACHIEVEMENTS,
  BUILDINGS,
  CITIZEN_FOOD_COST,
  JOBS,
  RESOURCE_MAP,
  TECH_MAP,
} from '../game/catalog';
import {
  canAfford,
  getBuildingStepAmount,
  getJobSlotCap,
  getModifiers,
  getScaledBuildingCost,
  getShopItemCost,
  type ShopItemId,
} from '../game/engine';
import { formatCountdownToUtcMidnight, formatDuration, formatNumber } from '../game/format';
import type {
  BasicResourceKey,
  BuildingId,
  EmpireState,
  EmpireSubTab,
  JobId,
  PartialCost,
  RateSummary,
  ResourceKey,
  StepMode,
} from '../game/types';
import { SettlementCanvas, type SettlementCanvasHandle } from './SettlementCanvas';

interface EmpireViewProps {
  state: EmpireState;
  rates: RateSummary;
  stepMode: StepMode;
  nowMs: number;
  canvasRef: React.RefObject<SettlementCanvasHandle | null>;
  onChangeStep: (mode: StepMode) => void;
  onGather: (kind: BasicResourceKey) => void;
  onBuyBuilding: (id: BuildingId) => void;
  onRecruitCitizen: () => void;
  onAssignJob: (id: JobId, delta: number) => void;
  onBuyShop: (id: ShopItemId) => void;
  onClaimAchievement: (id: string) => void;
  onClaimDaily: (id: string) => void;
}

function formatCostInline(cost: PartialCost): string {
  return Object.entries(cost)
    .filter(([, v]) => (v ?? 0) > 0)
    .map(([k, v]) => `${formatNumber(v ?? 0)} ${RESOURCE_MAP[k as ResourceKey]?.label ?? k}`)
    .join(' · ');
}

const SHOP_ITEMS: Array<{ id: ShopItemId; title: string; desc: string }> = [
  { id: 'offlineRate', title: 'Offline Efficiency', desc: 'Raise passive production earned while away (up to 100%).' },
  { id: 'offlineCap', title: 'Max Away Window', desc: 'Extend maximum offline catch-up duration by +2 hours.' },
  { id: 'gatherBoost', title: 'Forged Harvest Tools', desc: 'Boost manual gather output by +35% and crit chance by +3%.' },
  { id: 'aegisCharge', title: 'Astral Aegis Charge', desc: 'Stockpile one consumable ward & radiant blast for combat.' },
  { id: 'harvestFestival', title: 'Harvest Festival Edict', desc: 'Increase all empire output by +40% for 3 minutes.' },
  { id: 'doomReprieve', title: 'Eclipse Ward Rite', desc: 'Push back the awakening Doom Clock by 6% immediately.' },
];

export const EmpireView: React.FC<EmpireViewProps> = ({
  state,
  rates,
  stepMode,
  nowMs,
  canvasRef,
  onChangeStep,
  onGather,
  onBuyBuilding,
  onRecruitCitizen,
  onAssignJob,
  onBuyShop,
  onClaimAchievement,
  onClaimDaily,
}) => {
  const [subTab, setSubTab] = useState<EmpireSubTab>('manage');
  const [bFilter, setBFilter] = useState<'all' | 'housing' | 'storage' | 'industry' | 'civic' | 'military'>('all');
  const mods = getModifiers(state, nowMs);

  const unclaimedMedals = state.achievements.filter((id) => !state.claimedAchievements.includes(id)).length;
  const unclaimedDaily = state.daily.challenges.filter((c) => !c.claimed && c.progress >= c.target).length;
  const visibleBuildings = BUILDINGS.filter((b) => (bFilter === 'all' ? true : b.category === bFilter));

  const canRecruit =
    state.population < rates.housingCap && state.resources.food >= CITIZEN_FOOD_COST;
  const recruitReason =
    state.population >= rates.housingCap
      ? 'Needs Housing'
      : state.resources.food < CITIZEN_FOOD_COST
      ? `Needs ${Math.ceil(CITIZEN_FOOD_COST - state.resources.food)} Food`
      : '';

  const festivalLeft = Math.max(0, Math.floor((state.activeEdicts.harvestFestivalUntil - nowMs) / 1000));

  return (
    <div className="space-y-5">
      <SettlementCanvas ref={canvasRef} state={state} rates={rates} />

      {/* Primary Gather Strip */}
      <div className="grid grid-cols-3 gap-3">
        {(
          [
            { key: 'food', label: 'Gather Food', sub: 'Yields Skins' },
            { key: 'wood', label: 'Gather Wood', sub: 'Yields Herbs' },
            { key: 'stone', label: 'Gather Stone', sub: 'Yields Ore' },
          ] as Array<{ key: BasicResourceKey; label: string; sub: string }>
        ).map((item) => {
          const full = state.resources[item.key] >= rates.caps[item.key];
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => onGather(item.key)}
              className={`min-h-[54px] px-3 sm:px-4 py-2.5 rounded-xl border text-left pressable cursor-pointer flex flex-col justify-center ${
                full
                  ? 'surface-muted border-[var(--border)] text-[var(--muted)]'
                  : 'surface-panel hover:border-[var(--accent)] text-[var(--fg)]'
              }`}
            >
              <span className="text-xs sm:text-sm font-semibold whitespace-nowrap truncate">{item.label}</span>
              <span className="text-[11px] text-[var(--muted)] whitespace-nowrap truncate">
                {full ? 'Storage full' : item.sub}
              </span>
            </button>
          );
        })}
      </div>

      {/* Workspace Sub-tab & Step Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Empire sections"
          className="inline-flex items-center gap-1 p-1 rounded-lg bg-[var(--surface-subtle)] overflow-x-auto max-w-full"
        >
          {(
            [
              { id: 'manage', label: 'Manage' },
              { id: 'shop', label: 'Shop' },
              { id: 'daily', label: unclaimedDaily > 0 ? `Daily (${unclaimedDaily})` : 'Daily' },
              { id: 'medals', label: unclaimedMedals > 0 ? `Medals (${unclaimedMedals})` : 'Medals' },
            ] as Array<{ id: EmpireSubTab; label: string }>
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={subTab === t.id}
              onClick={() => setSubTab(t.id)}
              className={`min-h-[36px] px-3.5 py-1.5 text-xs font-semibold rounded-md whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                subTab === t.id
                  ? 'bg-[var(--surface)] text-[var(--fg)] border border-[var(--border)]'
                  : 'text-[var(--muted)] hover:text-[var(--fg)]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {subTab === 'manage' ? (
          <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-[var(--surface-subtle)]" aria-label="Bulk purchase amount">
            {([1, 10, 'max'] as StepMode[]).map((m) => (
              <button
                key={String(m)}
                type="button"
                onClick={() => onChangeStep(m)}
                className={`min-h-[36px] min-w-[44px] px-2.5 text-xs font-ledger font-semibold rounded-md whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  stepMode === m
                    ? 'bg-[var(--surface)] text-[var(--fg)] border border-[var(--border)]'
                    : 'text-[var(--muted)] hover:text-[var(--fg)]'
                }`}
              >
                {m === 'max' ? 'Max' : `×${m}`}
              </button>
            ))}
          </div>
        ) : null}
      </div>

      {subTab === 'manage' ? (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 items-start">
          {/* Buildings Column */}
          <section className="surface-panel rounded-xl overflow-hidden">
            <div className="px-4 py-3.5 border-b border-[var(--border)] space-y-2.5">
              <div className="flex items-baseline justify-between gap-2">
                <h2 className="text-sm font-semibold text-[var(--fg)]">Buildings</h2>
                <span className="font-ledger text-xs text-[var(--muted)]">{rates.freeLand} Land free</span>
              </div>
              <div className="flex items-center gap-3 overflow-x-auto text-xs pb-0.5">
                {(['all', 'housing', 'storage', 'industry', 'civic', 'military'] as const).map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setBFilter(cat)}
                    className={`capitalize pb-1 whitespace-nowrap shrink-0 cursor-pointer border-b-2 transition-colors ${
                      bFilter === cat
                        ? 'border-[var(--accent)] text-[var(--fg)] font-semibold'
                        : 'border-transparent text-[var(--muted)] hover:text-[var(--fg)]'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>

            <div className="divide-y divide-[var(--border)]">
              {visibleBuildings.map((b) => {
                const owned = state.buildings[b.id] ?? 0;
                const lockedEpoch = b.epochReq > state.epoch;
                const lockedTech = Boolean(b.techReq && !state.techs.includes(b.techReq));
                const qty = getBuildingStepAmount(state, b.id, stepMode, mods.buildingCostMult);
                const cost = getScaledBuildingCost(b.id, owned, qty, mods.buildingCostMult);
                const afford = canAfford(state.resources, cost);
                const landNeed = b.landCost * qty;
                const hasLand = rates.freeLand >= landNeed;
                const disabled = lockedEpoch || lockedTech || !afford.ok || !hasLand;

                let reason = '';
                if (lockedEpoch) reason = `Epoch ${b.epochReq}`;
                else if (lockedTech) reason = `Needs ${TECH_MAP[b.techReq!]?.name ?? b.techReq}`;
                else if (!hasLand) reason = `Needs ${landNeed - rates.freeLand} Land`;
                else if (!afford.ok && afford.missing) {
                  reason = `Needs ${formatNumber(afford.missing.need)} ${RESOURCE_MAP[afford.missing.key].label}`;
                }

                return (
                  <div key={b.id} className="px-4 py-3 flex items-center justify-between gap-3">
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex items-baseline gap-2">
                        <span className="text-sm font-semibold text-[var(--fg)] truncate">{b.name}</span>
                        <span className="font-ledger text-xs text-[var(--muted)] shrink-0">{owned}</span>
                      </div>
                      <p className="text-xs text-[var(--muted)] leading-snug">{b.description}</p>
                      <p className="font-ledger text-[11px] text-[var(--muted)]">
                        {formatCostInline(cost)} · {landNeed} Land
                      </p>
                      {disabled && reason ? (
                        <p className="text-[11px] text-amber-700 dark:text-amber-400">{reason}</p>
                      ) : null}
                    </div>
                    <button
                      type="button"
                      disabled={disabled}
                      onClick={() => onBuyBuilding(b.id)}
                      aria-label={`Build ${qty} ${b.name}`}
                      className={`min-h-[44px] px-3.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
                        disabled
                          ? 'bg-[var(--surface-subtle)] text-[var(--muted)] cursor-not-allowed opacity-70'
                          : 'accent-btn'
                      }`}
                    >
                      Build{qty > 1 ? ` ×${qty}` : ''}
                    </button>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Workforce Column */}
          <section className="surface-panel rounded-xl overflow-hidden">
            <div className="px-4 py-3.5 border-b border-[var(--border)] flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-[var(--fg)]">Workforce</h2>
                <p className="font-ledger text-xs text-[var(--muted)]">
                  Idle {state.idle} · Total {state.population}/{rates.housingCap}
                </p>
              </div>
              <div className="flex items-center gap-2">
                {!canRecruit && recruitReason ? (
                  <span className="text-[11px] text-amber-700 dark:text-amber-400">{recruitReason}</span>
                ) : null}
                <button
                  type="button"
                  disabled={!canRecruit}
                  onClick={onRecruitCitizen}
                  className={`min-h-[44px] px-3.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
                    canRecruit
                      ? 'accent-btn'
                      : 'bg-[var(--surface-subtle)] text-[var(--muted)] cursor-not-allowed opacity-70'
                  }`}
                >
                  Recruit ({CITIZEN_FOOD_COST} Food)
                </button>
              </div>
            </div>

            <div className="divide-y divide-[var(--border)]">
              {JOBS.map((job) => {
                const count = state.jobs[job.id] ?? 0;
                const cap = getJobSlotCap(state, job.id);
                const lockedEpoch = job.epochReq > state.epoch;
                const lockedTech = Boolean(job.techReq && !state.techs.includes(job.techReq));
                const stepNum = stepMode === 'max' ? Math.max(1, state.idle) : stepMode;
                const canAdd =
                  !lockedEpoch &&
                  !lockedTech &&
                  state.idle > 0 &&
                  (cap === null || count < cap);

                return (
                  <div key={job.id} className="px-4 py-3 flex items-center justify-between gap-3">
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex items-baseline gap-2">
                        <span className="text-sm font-semibold text-[var(--fg)] truncate">{job.name}</span>
                        <span className="font-ledger text-xs text-[var(--muted)] shrink-0" data-testid={`job-${job.id}`}>
                          {count}
                          {cap !== null ? `/${cap}` : ''}
                        </span>
                      </div>
                      <p className="text-xs text-[var(--muted)] leading-snug">{job.description}</p>
                      {lockedEpoch ? (
                        <p className="text-[11px] text-amber-700 dark:text-amber-400">Requires Epoch {job.epochReq}</p>
                      ) : lockedTech ? (
                        <p className="text-[11px] text-amber-700 dark:text-amber-400">
                          Requires {TECH_MAP[job.techReq!]?.name ?? job.techReq}
                        </p>
                      ) : cap !== null && cap === 0 ? (
                        <p className="text-[11px] text-amber-700 dark:text-amber-400">Build workshop to open slots</p>
                      ) : null}
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        disabled={count <= 0}
                        aria-label={`Remove ${job.name}`}
                        onClick={() => onAssignJob(job.id, -(stepMode === 'max' ? count : stepNum))}
                        className="min-h-[40px] min-w-[40px] rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] text-sm font-ledger font-semibold text-[var(--fg)] pressable cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                      >
                        −
                      </button>
                      <button
                        type="button"
                        disabled={!canAdd}
                        aria-label={`Assign ${job.name}`}
                        onClick={() => onAssignJob(job.id, stepNum)}
                        className="min-h-[40px] min-w-[40px] rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] hover:border-[var(--accent)] text-sm font-ledger font-semibold text-[var(--fg)] pressable cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                      >
                        +
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      ) : null}

      {subTab === 'shop' ? (
        <section className="surface-panel rounded-xl overflow-hidden">
          <div className="px-4 py-3.5 border-b border-[var(--border)] flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-sm font-semibold text-[var(--fg)]">Imperial Outfitter</h2>
            <span className="font-ledger text-xs text-[var(--muted)]">
              Gold {formatNumber(state.resources.gold)} · Shards {formatNumber(state.resources.shards)} · Piety{' '}
              {formatNumber(state.resources.piety)}
              {festivalLeft > 0 ? ` · Festival ${formatDuration(festivalLeft)}` : ''}
            </span>
          </div>
          <div className="divide-y divide-[var(--border)]">
            {SHOP_ITEMS.map((item) => {
              const info = getShopItemCost(state, item.id);
              const afford = !info.maxed && canAfford(state.resources, { [info.key]: info.amount }).ok;
              return (
                <div key={item.id} className="px-4 py-3.5 flex items-center justify-between gap-4">
                  <div className="min-w-0 space-y-0.5">
                    <h3 className="text-sm font-semibold text-[var(--fg)]">{item.title}</h3>
                    <p className="text-xs text-[var(--muted)]">{item.desc}</p>
                    <p className="font-ledger text-[11px] text-[var(--muted)]">
                      Current: {info.currentText} · Next: {info.nextText}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={!afford}
                    onClick={() => onBuyShop(item.id)}
                    className={`min-h-[44px] px-4 rounded-lg text-xs font-ledger font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
                      afford
                        ? 'accent-btn'
                        : 'bg-[var(--surface-subtle)] text-[var(--muted)] cursor-not-allowed opacity-70'
                    }`}
                  >
                    {info.maxed ? 'Maxed' : `${formatNumber(info.amount)} ${RESOURCE_MAP[info.key].label}`}
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      ) : null}

      {subTab === 'daily' ? (
        <section className="surface-panel rounded-xl overflow-hidden">
          <div className="px-4 py-3.5 border-b border-[var(--border)] flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-[var(--fg)]">Daily Challenges</h2>
              <p className="text-xs text-[var(--muted)]">Date {state.daily.dateKey}</p>
            </div>
            <span className="font-ledger text-xs text-[var(--muted)]">
              Score {formatNumber(state.daily.dailyScore)} · Resets in {formatCountdownToUtcMidnight(nowMs)}
            </span>
          </div>
          <div className="divide-y divide-[var(--border)]">
            {state.daily.challenges.map((c) => {
              const pct = Math.min(100, (c.progress / Math.max(1, c.target)) * 100);
              const ready = !c.claimed && c.progress >= c.target;
              return (
                <div key={c.id} className="px-4 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex-1 min-w-0 space-y-1.5">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="text-sm font-semibold text-[var(--fg)]">{c.title}</span>
                      <span className="font-ledger text-xs text-[var(--muted)] shrink-0">
                        {Math.floor(c.progress)}/{c.target}
                      </span>
                    </div>
                    <div className="h-1.5 w-full bg-[var(--surface-subtle)] overflow-hidden">
                      <div
                        className="h-full bg-[var(--accent)] origin-left"
                        style={{ transform: `scaleX(${pct / 100})` }}
                      />
                    </div>
                    <p className="font-ledger text-[11px] text-[var(--muted)]">
                      Reward: {c.rewardGold} Gold · {c.rewardShards} Shards · +{c.rewardScore} Score
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={!ready}
                    onClick={() => onClaimDaily(c.id)}
                    className={`min-h-[44px] px-4 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
                      ready
                        ? 'accent-btn'
                        : 'bg-[var(--surface-subtle)] text-[var(--muted)] cursor-not-allowed opacity-70'
                    }`}
                  >
                    {c.claimed ? 'Claimed' : ready ? 'Claim' : 'In Progress'}
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      ) : null}

      {subTab === 'medals' ? (
        <section className="surface-panel rounded-xl overflow-hidden">
          <div className="px-4 py-3.5 border-b border-[var(--border)] flex items-baseline justify-between gap-2">
            <h2 className="text-sm font-semibold text-[var(--fg)]">Achievements</h2>
            <span className="font-ledger text-xs text-[var(--muted)]">
              {state.achievements.length}/{ACHIEVEMENTS.length} unlocked
            </span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:gap-px bg-[var(--border)]">
            {ACHIEVEMENTS.map((ach) => {
              const unlocked = state.achievements.includes(ach.id);
              const claimed = state.claimedAchievements.includes(ach.id);
              const ready = unlocked && !claimed;
              return (
                <div key={ach.id} className="bg-[var(--surface)] px-4 py-3.5 flex items-center justify-between gap-3">
                  <div className="min-w-0 space-y-0.5">
                    <h3 className="text-sm font-semibold text-[var(--fg)] truncate">{ach.title}</h3>
                    <p className="text-xs text-[var(--muted)]">{ach.description}</p>
                    <p className="font-ledger text-[11px] text-[var(--muted)]">
                      {ach.rewardGold} Gold · {ach.rewardShards} Shards
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={!ready}
                    onClick={() => onClaimAchievement(ach.id)}
                    className={`min-h-[40px] px-3 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
                      ready
                        ? 'accent-btn'
                        : claimed
                        ? 'text-emerald-700 dark:text-emerald-400 bg-[var(--surface-subtle)] cursor-default'
                        : 'text-[var(--muted)] bg-[var(--surface-subtle)] opacity-65 cursor-not-allowed'
                    }`}
                  >
                    {claimed ? 'Claimed' : ready ? 'Claim' : 'Locked'}
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      ) : null}
    </div>
  );
};
