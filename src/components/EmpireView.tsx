import { Flame, Gem, Lock, Shield, Sparkles, X } from 'lucide-react';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ACHIEVEMENTS,
  BUILDINGS,
  CITIZEN_FOOD_COST,
  JOBS,
  RESOURCE_MAP,
  TECH_MAP,
} from '../game/catalog';
import {
  getPyreUpgradeCost,
  PYRE_UPGRADES,
  RELICS,
  SEASONS,
  TORMENT_SEALS,
  WORKER_PRESETS,
} from '../game/crucibleData';
import {
  canAfford,
  getBuildingStepAmount,
  getJobSlotCap,
  getModifiers,
  getScaledBuildingCost,
  getShopItemCost,
  getTormentMultiplier,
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
  PyreUpgradeId,
  RateSummary,
  ResourceKey,
  StepMode,
  TormentSealId,
  WorkerPresetId,
} from '../game/types';
import { CollapsibleSection } from './CollapsibleSection';
import { SettlementCanvas, type SettlementCanvasHandle } from './SettlementCanvas';

interface EmpireViewProps {
  state: EmpireState;
  rates: RateSummary;
  stepMode: StepMode;
  nowMs: number;
  subTab: EmpireSubTab;
  activeWorkerPreset: WorkerPresetId;
  collapsedSections: Record<string, boolean>;
  canvasRef: React.RefObject<SettlementCanvasHandle | null>;
  onChangeSubTab: (tab: EmpireSubTab) => void;
  onToggleSection: (id: string) => void;
  onChangeStep: (mode: StepMode) => void;
  onGather: (kind: BasicResourceKey) => void;
  onBuyBuilding: (id: BuildingId) => void;
  onRecruitCitizen: () => void;
  onAssignJob: (id: JobId, delta: number) => void;
  onApplyWorkerPreset: (preset: WorkerPresetId) => void;
  onBuyPyreUpgrade: (id: PyreUpgradeId) => void;
  onToggleRelicEquip: (relicId: string) => void;
  onToggleNextTorment: (id: TormentSealId) => void;
  onDismissMigratedNotice: () => void;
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

const HOLD_DELAYS_MS = [320, 260, 210, 165, 140];

export const EmpireView: React.FC<EmpireViewProps> = ({
  state,
  rates,
  stepMode,
  nowMs,
  subTab,
  activeWorkerPreset,
  collapsedSections,
  canvasRef,
  onChangeSubTab,
  onToggleSection,
  onChangeStep,
  onGather,
  onBuyBuilding,
  onRecruitCitizen,
  onAssignJob,
  onApplyWorkerPreset,
  onBuyPyreUpgrade,
  onToggleRelicEquip,
  onToggleNextTorment,
  onDismissMigratedNotice,
  onBuyShop,
  onClaimAchievement,
  onClaimDaily,
}) => {
  const [bFilter, setBFilter] = useState<'all' | 'housing' | 'storage' | 'industry' | 'civic' | 'military'>('all');
  const [holdingKey, setHoldingKey] = useState<BasicResourceKey | null>(null);
  const holdTimerRef = useRef<number | null>(null);
  const holdKeyRef = useRef<BasicResourceKey | null>(null);
  const pointerTriggeredRef = useRef(false);
  const gatherFnRef = useRef(onGather);
  const fullMapRef = useRef<Record<BasicResourceKey, boolean>>({ food: false, wood: false, stone: false });

  gatherFnRef.current = onGather;
  fullMapRef.current = {
    food: state.resources.food >= rates.caps.food,
    wood: state.resources.wood >= rates.caps.wood,
    stone: state.resources.stone >= rates.caps.stone,
  };

  const stopHoldGather = useCallback(() => {
    if (holdTimerRef.current !== null) {
      window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
    holdKeyRef.current = null;
    setHoldingKey(null);
  }, []);

  const startHoldGather = useCallback(
    (kind: BasicResourceKey) => {
      stopHoldGather();
      pointerTriggeredRef.current = true;
      gatherFnRef.current(kind);
      if (fullMapRef.current[kind]) return;
      holdKeyRef.current = kind;
      setHoldingKey(kind);
      let step = 0;
      const tick = () => {
        if (holdKeyRef.current !== kind) return;
        if (fullMapRef.current[kind]) {
          stopHoldGather();
          return;
        }
        gatherFnRef.current(kind);
        step = Math.min(HOLD_DELAYS_MS.length - 1, step + 1);
        holdTimerRef.current = window.setTimeout(tick, HOLD_DELAYS_MS[step]);
      };
      holdTimerRef.current = window.setTimeout(tick, HOLD_DELAYS_MS[0]);
    },
    [stopHoldGather]
  );

  useEffect(() => stopHoldGather, [stopHoldGather]);

  const mods = getModifiers(state, nowMs);
  const c = state.crucible;
  const seasonDef = SEASONS[c.season];

  const unclaimedMedals = state.achievements.filter((id) => !state.claimedAchievements.includes(id)).length;
  const unclaimedDaily = state.daily.challenges.filter((ch) => !ch.claimed && ch.progress >= ch.target).length;
  const visibleBuildings = BUILDINGS.filter((b) => (bFilter === 'all' ? true : b.category === bFilter));

  const canRecruit = state.population < rates.housingCap && state.resources.food >= CITIZEN_FOOD_COST;
  const recruitReason =
    state.population >= rates.housingCap
      ? 'Needs Housing'
      : state.resources.food < CITIZEN_FOOD_COST
      ? `Needs ${Math.ceil(CITIZEN_FOOD_COST - state.resources.food)} Food`
      : '';

  const festivalLeft = Math.max(0, Math.floor((state.activeEdicts.harvestFestivalUntil - nowMs) / 1000));
  const nextTormentMult = getTormentMultiplier(c.nextCycleTorments);

  const totalBuildingsOwned = Object.values(state.buildings).reduce((sum, n) => sum + (n ?? 0), 0);

  return (
    <div className="space-y-4">
      {c.migratedNotice ? (
        <div className="rounded-xl border border-amber-600/50 bg-amber-600/10 px-4 py-3 flex items-start justify-between gap-3 text-xs text-amber-900 dark:text-amber-200">
          <div className="space-y-0.5">
            <p className="font-semibold">Chronicle Rekindled: Ash &amp; Oath</p>
            <p className="opacity-90">
              Your legacy save has been carried into the Crucible era with harsh seasons, settlement raids, Blight, and Souls-borne combat. You received starter Oathstones and Recall Bells at the Ashen Pyre.
            </p>
          </div>
          <button
            type="button"
            aria-label="Dismiss update notice"
            onClick={onDismissMigratedNotice}
            className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg hover:bg-amber-600/20 shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      ) : null}

      <CollapsibleSection
        id="empire-canvas"
        title={state.empireName}
        summary={`Y${c.year} ${seasonDef.name} · Epoch ${state.epoch} · Pop ${state.population}/${rates.housingCap}`}
        collapsed={Boolean(collapsedSections['empire-canvas'])}
        onToggle={onToggleSection}
        bodyClassName="!p-0 overflow-hidden rounded-b-xl [&>div]:rounded-none [&>div]:border-0"
      >
        <SettlementCanvas ref={canvasRef} state={state} rates={rates} />
      </CollapsibleSection>

      {/* Primary Hold-to-Gather Strip */}
      <div className="grid grid-cols-3 gap-2.5 sm:gap-3" data-no-swipe="true">
        {(
          [
            { key: 'food', label: 'Gather Food', sub: 'Hold · +Skins' },
            { key: 'wood', label: 'Gather Wood', sub: 'Hold · +Herbs' },
            { key: 'stone', label: 'Gather Stone', sub: 'Hold · +Ore' },
          ] as Array<{ key: BasicResourceKey; label: string; sub: string }>
        ).map((item) => {
          const full = state.resources[item.key] >= rates.caps[item.key];
          const isHolding = holdingKey === item.key;
          return (
            <button
              key={item.key}
              type="button"
              onPointerDown={(e) => {
                if (e.button !== 0 && e.pointerType === 'mouse') return;
                startHoldGather(item.key);
              }}
              onPointerUp={stopHoldGather}
              onPointerCancel={stopHoldGather}
              onPointerLeave={stopHoldGather}
              onClick={() => {
                if (pointerTriggeredRef.current) {
                  pointerTriggeredRef.current = false;
                  return;
                }
                onGather(item.key);
              }}
              className={`min-h-[56px] px-3 sm:px-4 py-2.5 rounded-xl border text-left select-none touch-manipulation pressable cursor-pointer flex flex-col justify-center transition-colors ${
                full
                  ? 'surface-muted border-[var(--border)] text-[var(--muted)]'
                  : isHolding
                  ? 'bg-[var(--accent)]/15 border-[var(--accent)] text-[var(--fg)]'
                  : 'surface-panel hover:border-[var(--accent)] text-[var(--fg)]'
              }`}
            >
              <span className="text-xs sm:text-sm font-semibold whitespace-nowrap truncate">{item.label}</span>
              <span className="text-[11px] text-[var(--muted)] whitespace-nowrap truncate">
                {full ? 'Storage full' : isHolding ? 'Gathering…' : item.sub}
              </span>
            </button>
          );
        })}
      </div>

      {/* Workspace Sub-tab & Step Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div
          role="tablist"
          aria-label="Empire sections"
          data-no-swipe="true"
          className="inline-flex items-center gap-1 p-1 rounded-lg bg-[var(--surface-subtle)] overflow-x-auto max-w-full"
        >
          {(
            [
              { id: 'manage', label: 'Manage' },
              { id: 'pyre', label: c.oathstones > 0 ? `Pyre (${c.oathstones})` : 'Pyre' },
              { id: 'relics', label: `Relics (${c.equippedRelics.length}/3)` },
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
              onClick={() => onChangeSubTab(t.id)}
              className={`min-h-[38px] px-3 py-1.5 text-xs font-semibold rounded-md whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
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
                className={`min-h-[38px] min-w-[44px] px-2.5 text-xs font-ledger font-semibold rounded-md whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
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
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-5 items-start">
          {/* Buildings Column */}
          <CollapsibleSection
            id="empire-buildings"
            title="Buildings"
            summary={`${totalBuildingsOwned} built · ${rates.freeLand} Land free`}
            collapsed={Boolean(collapsedSections['empire-buildings'])}
            onToggle={onToggleSection}
            bodyClassName="!p-0"
          >
            <div
              data-no-swipe="true"
              className="px-4 pt-2.5 pb-1 border-b border-[var(--border)] flex items-center gap-3.5 overflow-x-auto text-xs"
            >
              {(['all', 'housing', 'storage', 'industry', 'civic', 'military'] as const).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setBFilter(cat)}
                  className={`capitalize pb-2 min-h-[36px] whitespace-nowrap shrink-0 cursor-pointer border-b-2 transition-colors ${
                    bFilter === cat
                      ? 'border-[var(--accent)] text-[var(--fg)] font-semibold'
                      : 'border-transparent text-[var(--muted)] hover:text-[var(--fg)]'
                  }`}
                >
                  {cat}
                </button>
              ))}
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
          </CollapsibleSection>

          {/* Workforce Column */}
          <CollapsibleSection
            id="empire-workforce"
            title="Workforce"
            summary={`Idle ${state.idle} · ${state.population}/${rates.housingCap}`}
            collapsed={Boolean(collapsedSections['empire-workforce'])}
            onToggle={onToggleSection}
            bodyClassName="!p-0"
          >
            <div className="px-4 py-3 border-b border-[var(--border)] space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs text-[var(--muted)]">
                  {!canRecruit && recruitReason ? (
                    <span className="text-amber-700 dark:text-amber-400">{recruitReason}</span>
                  ) : (
                    'Grow your levy for fields & hearths'
                  )}
                </span>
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

              {/* 5 One-Tap Worker Allocation Presets */}
              <div className="space-y-1.5">
                <p className="text-[11px] uppercase tracking-wider font-semibold text-[var(--muted)]">
                  One-Tap Allocation Presets
                </p>
                <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5" data-no-swipe="true">
                  {WORKER_PRESETS.map((preset) => {
                    const active = activeWorkerPreset === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        title={preset.desc}
                        onClick={() => onApplyWorkerPreset(preset.id)}
                        className={`min-h-[38px] px-2.5 rounded-lg border text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                          active
                            ? 'border-[var(--accent)] bg-[var(--accent)]/15 text-[var(--fg)]'
                            : 'border-[var(--border)] bg-[var(--surface-subtle)] text-[var(--muted)] hover:text-[var(--fg)]'
                        }`}
                      >
                        {preset.label}
                      </button>
                    );
                  })}
                </div>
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
                        className="min-h-[44px] min-w-[44px] rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] text-sm font-ledger font-semibold text-[var(--fg)] pressable cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                      >
                        −
                      </button>
                      <button
                        type="button"
                        disabled={!canAdd}
                        aria-label={`Assign ${job.name}`}
                        onClick={() => onAssignJob(job.id, stepNum)}
                        className="min-h-[44px] min-w-[44px] rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] hover:border-[var(--accent)] text-sm font-ledger font-semibold text-[var(--fg)] pressable cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                      >
                        +
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </CollapsibleSection>
        </div>
      ) : null}

      {subTab === 'pyre' ? (
        <div className="space-y-5">
          <section className="surface-panel rounded-xl overflow-hidden">
            <div className="px-4 py-3.5 border-b border-[var(--border)] flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Flame className="w-4 h-4 text-[var(--accent)]" aria-hidden="true" />
                <div>
                  <h2 className="text-sm font-semibold text-[var(--fg)]">The Ashen Pyre</h2>
                  <p className="text-xs text-[var(--muted)]">
                    Permanent vows that survive Cycle Falls and Ascensions.
                  </p>
                </div>
              </div>
              <div className="text-right font-ledger text-xs">
                <p className="font-semibold text-[var(--accent)]">{formatNumber(c.oathstones)} Oathstones</p>
                <p className="text-[11px] text-[var(--muted)]">
                  Projected on Cycle end: +{rates.oathstoneProjection} · Recall Bells: {c.recallBells}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:gap-px bg-[var(--border)]">
              {PYRE_UPGRADES.map((up) => {
                const level = c.pyreUpgrades[up.id] ?? 0;
                const maxed = level >= up.maxLevel;
                const cost = getPyreUpgradeCost(up.id, level);
                const afford = !maxed && c.oathstones >= cost;
                return (
                  <div key={up.id} className="bg-[var(--surface)] px-4 py-3.5 flex items-center justify-between gap-3">
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex items-baseline gap-2">
                        <h3 className="text-sm font-semibold text-[var(--fg)] truncate">{up.name}</h3>
                        <span className="font-ledger text-xs text-[var(--muted)] shrink-0">
                          {level}/{up.maxLevel}
                        </span>
                      </div>
                      <p className="text-xs text-[var(--muted)] leading-snug">{up.description}</p>
                      <p className="font-ledger text-[11px] text-amber-700 dark:text-amber-400">{up.perLevelLabel}</p>
                    </div>
                    <button
                      type="button"
                      disabled={!afford}
                      onClick={() => onBuyPyreUpgrade(up.id)}
                      className={`min-h-[44px] px-3.5 rounded-lg text-xs font-ledger font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
                        afford
                          ? 'accent-btn'
                          : 'bg-[var(--surface-subtle)] text-[var(--muted)] cursor-not-allowed opacity-70'
                      }`}
                    >
                      {maxed ? 'Maxed' : `${cost} Oath`}
                    </button>
                  </div>
                );
              })}
            </div>
          </section>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* Torment Seals for NG+ / Next Cycle */}
            <section className="lg:col-span-8 surface-panel rounded-xl overflow-hidden">
              <div className="px-4 py-3.5 border-b border-[var(--border)] flex flex-wrap items-baseline justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Shield className="w-4 h-4 text-red-600 dark:text-red-400" aria-hidden="true" />
                  <div>
                    <h3 className="text-sm font-semibold text-[var(--fg)]">Torment Seals (Next Cycle)</h3>
                    <p className="text-xs text-[var(--muted)]">
                      Bind curses before ascending or falling to compound Oathstone rewards.
                    </p>
                  </div>
                </div>
                <span className="font-ledger text-xs font-semibold text-[var(--accent)]">
                  Active {rates.tormentMult}× → Next {nextTormentMult}×
                </span>
              </div>
              <div className="divide-y divide-[var(--border)]">
                {TORMENT_SEALS.map((seal) => {
                  const selected = c.nextCycleTorments.includes(seal.id);
                  const activeNow = c.activeTorments.includes(seal.id);
                  return (
                    <button
                      key={seal.id}
                      type="button"
                      onClick={() => onToggleNextTorment(seal.id)}
                      aria-pressed={selected}
                      className={`w-full px-4 py-3 text-left flex items-center justify-between gap-3 cursor-pointer transition-colors ${
                        selected ? 'bg-red-600/10' : 'hover:bg-[var(--surface-subtle)]'
                      }`}
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-semibold text-[var(--fg)] truncate">{seal.name}</span>
                          {activeNow ? (
                            <span className="text-[10px] font-semibold uppercase tracking-wide text-red-700 dark:text-red-400">
                              Bound Now
                            </span>
                          ) : null}
                        </div>
                        <p className="text-xs text-[var(--muted)]">{seal.effect}</p>
                      </div>
                      <span
                        className={`shrink-0 font-ledger text-xs font-semibold px-2.5 py-1 rounded-md border ${
                          selected
                            ? 'border-red-600/60 bg-red-700 text-white'
                            : 'border-[var(--border)] bg-[var(--surface-subtle)] text-[var(--muted)]'
                        }`}
                      >
                        +{Math.round(seal.oathBonus * 100)}% Oath
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Boss Memories & Cycle Record */}
            <section className="lg:col-span-4 surface-panel rounded-xl p-4 space-y-3">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[var(--accent)]" aria-hidden="true" />
                <h3 className="text-sm font-semibold text-[var(--fg)]">Boss Memories</h3>
              </div>
              <p className="font-ledger text-xs text-[var(--muted)]">
                Cycle {state.ascensions + 1} · Falls {c.cycleFalls} · Parries {c.totalParries} · Ripostes {c.totalRipostes} · Raids Repelled {c.raidsRepelled}
              </p>
              {c.bossMemories.length > 0 ? (
                <ul className="space-y-2 border-t border-[var(--border)] pt-3">
                  {c.bossMemories.map((mem) => (
                    <li
                      key={mem}
                      className="rounded-lg bg-[var(--surface-subtle)] border border-[var(--border)] px-3 py-2 text-xs font-medium text-[var(--fg)]"
                    >
                      {mem}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-xs text-[var(--muted)] border-t border-[var(--border)] pt-3 leading-relaxed">
                  Defeat Gatekeeper mini-bosses (Stages 3, 6, 8) and the World-Eater Jörmun-Kael to etch their Memories here permanently.
                </p>
              )}
            </section>
          </div>
        </div>
      ) : null}

      {subTab === 'relics' ? (
        <section className="surface-panel rounded-xl overflow-hidden">
          <div className="px-4 py-3.5 border-b border-[var(--border)] flex flex-wrap items-baseline justify-between gap-2">
            <div className="flex items-center gap-2">
              <Gem className="w-4 h-4 text-[var(--accent)]" aria-hidden="true" />
              <div>
                <h2 className="text-sm font-semibold text-[var(--fg)]">Cursed Cinder Relics</h2>
                <p className="text-xs text-[var(--muted)]">
                  Every blessing carries a weight of Corruption or Doom. Earned from bastion first-clears and Council Decrees.
                </p>
              </div>
            </div>
            <span className="font-ledger text-xs font-semibold text-[var(--fg)]">
              Sockets {c.equippedRelics.length}/3 · Owned {c.ownedRelics.length}/{RELICS.length}
            </span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:gap-px bg-[var(--border)]">
            {RELICS.map((relic) => {
              const owned = c.ownedRelics.includes(relic.id);
              const equipped = c.equippedRelics.includes(relic.id);
              const socketsFull = c.equippedRelics.length >= 3 && !equipped;
              return (
                <div
                  key={relic.id}
                  className={`px-4 py-3.5 flex items-center justify-between gap-3 ${
                    equipped ? 'bg-[var(--accent)]/10' : 'bg-[var(--surface)]'
                  }`}
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-2">
                      {!owned ? <Lock className="w-3.5 h-3.5 text-[var(--muted)] shrink-0" aria-hidden="true" /> : null}
                      <h3 className={`text-sm font-semibold truncate ${owned ? 'text-[var(--fg)]' : 'text-[var(--muted)]'}`}>
                        {relic.name}
                      </h3>
                    </div>
                    <p className="text-[11px] text-[var(--muted)]">Origin: {relic.origin}</p>
                    <p className="text-xs text-emerald-700 dark:text-emerald-400">{relic.blessing}</p>
                    <p className="text-xs text-red-700 dark:text-red-400">{relic.curse}</p>
                  </div>
                  <button
                    type="button"
                    disabled={!owned || socketsFull}
                    onClick={() => onToggleRelicEquip(relic.id)}
                    className={`min-h-[44px] px-3.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
                      equipped
                        ? 'border border-[var(--accent)] text-[var(--accent)] bg-[var(--surface)]'
                        : owned && !socketsFull
                        ? 'accent-btn'
                        : 'bg-[var(--surface-subtle)] text-[var(--muted)] cursor-not-allowed opacity-65'
                    }`}
                  >
                    {equipped ? 'Unequip' : owned ? (socketsFull ? 'Full' : 'Socket') : 'Locked'}
                  </button>
                </div>
              );
            })}
          </div>
        </section>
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
            {state.daily.challenges.map((ch) => {
              const pct = Math.min(100, (ch.progress / Math.max(1, ch.target)) * 100);
              const ready = !ch.claimed && ch.progress >= ch.target;
              return (
                <div key={ch.id} className="px-4 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex-1 min-w-0 space-y-1.5">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="text-sm font-semibold text-[var(--fg)]">{ch.title}</span>
                      <span className="font-ledger text-xs text-[var(--muted)] shrink-0">
                        {Math.floor(ch.progress)}/{ch.target}
                      </span>
                    </div>
                    <div className="h-1.5 w-full bg-[var(--surface-subtle)] overflow-hidden">
                      <div
                        className="h-full bg-[var(--accent)] origin-left"
                        style={{ transform: `scaleX(${pct / 100})` }}
                      />
                    </div>
                    <p className="font-ledger text-[11px] text-[var(--muted)]">
                      Reward: {ch.rewardGold} Gold · {ch.rewardShards} Shards · +{ch.rewardScore} Score
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={!ready}
                    onClick={() => onClaimDaily(ch.id)}
                    className={`min-h-[44px] px-4 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
                      ready
                        ? 'accent-btn'
                        : 'bg-[var(--surface-subtle)] text-[var(--muted)] cursor-not-allowed opacity-70'
                    }`}
                  >
                    {ch.claimed ? 'Claimed' : ready ? 'Claim' : 'In Progress'}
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
