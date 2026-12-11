import React, { useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { RESOURCES } from '../game/catalog';
import { formatNumber, formatRate } from '../game/format';
import type { BasicResourceKey, EmpireState, RateSummary, ResourceGroup, SparklineMap, TaxMode } from '../game/types';

interface ResourceLedgerProps {
  state: EmpireState;
  rates: RateSummary;
  sparklines: SparklineMap;
  onSetTax: (mode: TaxMode) => void;
  onBuryCorpses: () => void;
}

const Sparkline: React.FC<{ values?: number[] }> = ({ values }) => {
  if (!values || values.length < 2) return <span className="w-10 inline-block" aria-hidden="true" />;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const pts = values
    .map((v, i) => {
      const x = (i / (values.length - 1)) * 38;
      const y = 13 - ((v - min) / span) * 11;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');
  const rising = values[values.length - 1] >= values[0];
  return (
    <svg width="40" height="14" viewBox="0 0 40 14" aria-hidden="true" className="shrink-0">
      <polyline
        fill="none"
        stroke={rising ? '#10B981' : '#EF4444'}
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        points={pts}
        opacity="0.85"
      />
    </svg>
  );
};

const GROUPS: Array<{ id: ResourceGroup; title: string }> = [
  { id: 'basic', title: 'Basic Stock' },
  { id: 'byproduct', title: 'Byproducts' },
  { id: 'crafted', title: 'Crafted' },
  { id: 'treasury', title: 'Treasury' },
];

export const ResourceLedger: React.FC<ResourceLedgerProps> = ({
  state,
  rates,
  sparklines,
  onSetTax,
  onBuryCorpses,
}) => {
  const [mobileOpen, setMobileOpen] = useState(false);

  const doomLabel =
    state.victory.bossCleared && state.endlessMode
      ? 'Pacified'
      : state.doom >= 100
      ? 'Awakened'
      : state.doom >= 75
      ? 'Critical'
      : state.doom >= 40
      ? 'Rising'
      : state.doom >= 15
      ? 'Stirring'
      : 'Dormant';

  const doomTone =
    state.doom >= 75
      ? 'text-red-700 dark:text-red-400'
      : state.doom >= 40
      ? 'text-amber-700 dark:text-amber-400'
      : 'text-[var(--muted)]';

  const moraleLabel = rates.famine
    ? 'Famine'
    : rates.plagueRisk
    ? 'Plague Risk'
    : rates.unrest
    ? 'Unrest'
    : 'Steady';

  const ledgerBody = (
    <div className="divide-y divide-[var(--border)]">
      {/* Doom Clock */}
      <section className="p-3.5 space-y-1.5">
        <div className="flex items-baseline justify-between gap-2">
          <h2 className="text-sm font-semibold text-[var(--fg)]">Doom Clock</h2>
          <span className={`text-xs font-semibold ${doomTone}`}>{doomLabel}</span>
        </div>
        <div className="h-2 w-full rounded-xs bg-[var(--surface-subtle)] overflow-hidden">
          <div
            className="h-full bg-red-700 dark:bg-red-500 origin-left transition-transform duration-200"
            style={{ transform: `scaleX(${Math.min(1, state.doom / 100)})` }}
          />
        </div>
        <div className="flex items-center justify-between text-xs font-ledger text-[var(--muted)]">
          <span>{state.doom.toFixed(1)}%</span>
          <span>+{rates.doomPerMin.toFixed(2)}%/min</span>
        </div>
      </section>

      {/* Tiered Resources */}
      <section className="p-3.5 space-y-3">
        {GROUPS.map((group) => {
          const items = RESOURCES.filter((r) => r.group === group.id);
          return (
            <div key={group.id} className="space-y-1.5">
              <h3 className="text-xs font-semibold text-[var(--muted)]">{group.title}</h3>
              <div className="space-y-1">
                {items.map((r) => {
                  const val = state.resources[r.key];
                  const net = rates.net[r.key];
                  const cap = r.capped ? rates.caps[r.key as BasicResourceKey] : null;
                  const isFull = cap !== null && val >= cap - 0.1;
                  const isShort = r.key === 'food' && rates.famine;
                  const spark =
                    r.key === 'food' || r.key === 'wood' || r.key === 'stone' || r.key === 'gold' || r.key === 'knowledge'
                      ? sparklines[r.key]
                      : undefined;
                  const rateClass =
                    net > 0.04
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : net < -0.04
                      ? 'text-red-700 dark:text-red-400'
                      : 'text-[var(--muted)]';

                  return (
                    <div key={r.key} className="space-y-1">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="text-[var(--fg)] font-medium truncate">
                          {r.label}
                          {isShort ? (
                            <span className="text-red-700 dark:text-red-400 font-semibold"> · Shortage</span>
                          ) : isFull ? (
                            <span className="text-amber-700 dark:text-amber-400 font-semibold"> · Full</span>
                          ) : null}
                        </span>
                        <div className="flex items-center gap-2 shrink-0">
                          {spark ? <Sparkline values={spark} /> : null}
                          <span className="font-ledger font-semibold text-[var(--fg)]" data-testid={`res-${r.key}`}>
                            {formatNumber(val)}
                            {cap !== null ? <span className="text-[var(--muted)] font-normal">/{formatNumber(cap)}</span> : null}
                          </span>
                        </div>
                      </div>
                      {cap !== null || Math.abs(net) >= 0.05 ? (
                        <div className="flex items-center justify-between gap-2">
                          {cap !== null ? (
                            <div className="h-1 flex-1 bg-[var(--surface-subtle)] overflow-hidden">
                              <div
                                className={`h-full origin-left ${
                                  isFull ? 'bg-amber-600 dark:bg-amber-400' : 'bg-[var(--accent)]'
                                }`}
                                style={{ transform: `scaleX(${Math.min(1, val / Math.max(1, cap))})` }}
                              />
                            </div>
                          ) : (
                            <div className="flex-1" />
                          )}
                          <span className={`font-ledger text-[11px] shrink-0 ${rateClass}`}>{formatRate(net)}</span>
                        </div>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </section>

      {/* Civic Posture */}
      <section className="p-3.5 space-y-2.5">
        <div className="flex items-baseline justify-between text-xs">
          <span className="font-semibold text-[var(--fg)]">Civic Morale</span>
          <span
            className={`font-ledger font-semibold ${
              rates.famine || rates.unrest || rates.plagueRisk
                ? 'text-red-700 dark:text-red-400'
                : 'text-emerald-700 dark:text-emerald-400'
            }`}
          >
            {Math.round(state.morale)}% · {moraleLabel}
          </span>
        </div>
        <div className="space-y-1.5">
          <span className="text-xs text-[var(--muted)] block">Tax Policy</span>
          <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-[var(--surface-subtle)]">
            {(['low', 'balanced', 'heavy'] as TaxMode[]).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => onSetTax(mode)}
                className={`min-h-[34px] text-xs font-semibold rounded-md capitalize whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  state.taxMode === mode
                    ? 'bg-[var(--surface)] text-[var(--fg)] border border-[var(--border)]'
                    : 'text-[var(--muted)] hover:text-[var(--fg)]'
                }`}
              >
                {mode}
              </button>
            ))}
          </div>
        </div>
        {state.corpses > 0 ? (
          <div className="flex items-center justify-between gap-2 pt-1 text-xs">
            <span className="text-amber-700 dark:text-amber-400 font-medium">
              Unburied fallen: <span className="font-ledger">{state.corpses}</span>
            </span>
            <button
              type="button"
              onClick={onBuryCorpses}
              className="px-2.5 py-1.5 rounded-md border border-[var(--border)] bg-[var(--surface-subtle)] hover:text-[var(--accent)] text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
            >
              Hold Rites
            </button>
          </div>
        ) : null}
      </section>

      {/* Chronicle Feed */}
      <section className="p-3.5 space-y-1.5">
        <h3 className="text-xs font-semibold text-[var(--muted)]">Chronicle</h3>
        <ul className="space-y-1.5 max-h-44 overflow-y-auto pr-1 text-xs">
          {state.chronicle.slice(0, 14).map((entry) => (
            <li
              key={entry.id}
              className={`leading-snug pb-1.5 border-b border-[var(--border)] last:border-b-0 ${
                entry.tone === 'danger'
                  ? 'text-red-700 dark:text-red-400'
                  : entry.tone === 'warn'
                  ? 'text-amber-700 dark:text-amber-400'
                  : entry.tone === 'good'
                  ? 'text-emerald-700 dark:text-emerald-400'
                  : 'text-[var(--muted)]'
              }`}
            >
              {entry.text}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );

  return (
    <>
      {/* Mobile collapsible compact resource strip */}
      <div className="lg:hidden surface-panel rounded-xl overflow-hidden">
        <button
          type="button"
          aria-expanded={mobileOpen}
          onClick={() => setMobileOpen((o) => !o)}
          className="w-full min-h-[44px] px-3 py-2.5 flex items-center justify-between gap-2 text-left cursor-pointer"
        >
          <div className="font-ledger text-[11px] text-[var(--fg)] flex items-center gap-2 overflow-x-auto whitespace-nowrap">
            <span>Food {formatNumber(state.resources.food)}</span>
            <span aria-hidden="true" className="text-[var(--muted)]">·</span>
            <span>Wood {formatNumber(state.resources.wood)}</span>
            <span aria-hidden="true" className="text-[var(--muted)]">·</span>
            <span>Stone {formatNumber(state.resources.stone)}</span>
            <span aria-hidden="true" className="text-[var(--muted)]">·</span>
            <span>Gold {formatNumber(state.resources.gold)}</span>
          </div>
          {mobileOpen ? <ChevronUp className="w-4 h-4 shrink-0 text-[var(--muted)]" /> : <ChevronDown className="w-4 h-4 shrink-0 text-[var(--muted)]" />}
        </button>
        {mobileOpen ? <div className="border-t border-[var(--border)]">{ledgerBody}</div> : null}
      </div>

      {/* Desktop persistent sidebar */}
      <aside className="hidden lg:block w-[280px] shrink-0">
        <div className="surface-panel rounded-xl overflow-hidden sticky top-[76px] max-h-[calc(100vh-92px)] overflow-y-auto">
          {ledgerBody}
        </div>
      </aside>
    </>
  );
};
