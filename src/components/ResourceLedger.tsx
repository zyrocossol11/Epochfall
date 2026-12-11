import React, { useState } from 'react';
import { ChevronDown, ChevronRight, ChevronUp, Flame, Snowflake } from 'lucide-react';
import { RESOURCES } from '../game/catalog';
import { SEASONS } from '../game/crucibleData';
import { formatNumber, formatRate } from '../game/format';
import type { BasicResourceKey, EmpireState, RateSummary, ResourceGroup, SparklineMap, TaxMode } from '../game/types';

interface ResourceLedgerProps {
  state: EmpireState;
  rates: RateSummary;
  sparklines: SparklineMap;
  collapsedSections: Record<string, boolean>;
  onToggleSection: (id: string) => void;
  onSetTax: (mode: TaxMode) => void;
  onBuryCorpses: () => void;
  onToggleHearth: () => void;
}

const Sparkline: React.FC<{ values?: number[] }> = ({ values }) => {
  if (!values || values.length < 2) return <span className="w-9 inline-block" aria-hidden="true" />;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const pts = values
    .map((v, i) => {
      const x = (i / (values.length - 1)) * 34;
      const y = 13 - ((v - min) / span) * 11;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');
  const rising = values[values.length - 1] >= values[0];
  return (
    <svg width="36" height="14" viewBox="0 0 36 14" aria-hidden="true" className="shrink-0">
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

const LedgerDisclosure: React.FC<{
  id: string;
  title: string;
  summary?: string;
  collapsed: boolean;
  onToggle: (id: string) => void;
  children: React.ReactNode;
}> = ({ id, title, summary, collapsed, onToggle, children }) => (
  <section className="px-3.5 py-2">
    <button
      type="button"
      onClick={() => onToggle(id)}
      aria-expanded={!collapsed}
      className="w-full min-h-[34px] flex items-center gap-1.5 text-left cursor-pointer"
    >
      {collapsed ? (
        <ChevronRight className="w-3.5 h-3.5 shrink-0 text-[var(--muted)]" aria-hidden="true" />
      ) : (
        <ChevronDown className="w-3.5 h-3.5 shrink-0 text-[var(--muted)]" aria-hidden="true" />
      )}
      <span className="text-xs font-semibold text-[var(--fg)] truncate">{title}</span>
      {summary ? (
        <span className="ml-auto font-ledger text-[11px] text-[var(--muted)] truncate pl-1.5">{summary}</span>
      ) : null}
    </button>
    {!collapsed ? <div className="pt-2 pb-1.5 space-y-2">{children}</div> : null}
  </section>
);

export const ResourceLedger: React.FC<ResourceLedgerProps> = ({
  state,
  rates,
  sparklines,
  collapsedSections,
  onToggleSection,
  onSetTax,
  onBuryCorpses,
  onToggleHearth,
}) => {
  const [mobileOpen, setMobileOpen] = useState(false);
  const c = state.crucible;
  const seasonDef = SEASONS[c.season];
  const isCollapsed = (id: string) => Boolean(collapsedSections[id]);

  const doomLabel =
    state.victory.bossCleared && state.endlessMode
      ? 'Pacified'
      : state.doom >= 100
      ? 'Cycle Fall'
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

  const moraleLabel = rates.freezing
    ? 'Freezing'
    : rates.famine
    ? 'Famine'
    : rates.plagueRisk
    ? 'Plague Risk'
    : rates.unrest
    ? 'Unrest'
    : 'Steady';

  const blightStatus = c.blight >= 70 ? '-32% out' : c.blight >= 40 ? '-15% out' : 'Low';
  const corruptStatus = `+${Math.round(c.corruption * 0.4)}% atk`;
  const zealStatus = c.zealotry >= 75 ? '-28% know' : `+${Math.floor(c.zealotry * 0.24)} res`;

  const ledgerBody = (
    <div className="divide-y divide-[var(--border)]">
      {/* Season, Year & Winter Hearth */}
      <LedgerDisclosure
        id="ledger-season"
        title={`Y${c.year} · ${seasonDef.name}`}
        summary={c.blizzardActive ? 'Blizzard' : rates.freezing ? 'Freezing' : c.hearthLit ? 'Hearth Lit' : 'Unlit'}
        collapsed={isCollapsed('ledger-season')}
        onToggle={onToggleSection}
      >
        <div className="h-1.5 w-full bg-[var(--surface-subtle)] overflow-hidden">
          <div
            className={`h-full origin-left transition-transform duration-300 ${
              c.season === 'ashWinter' ? 'bg-sky-500' : c.season === 'cinderfall' ? 'bg-amber-600' : 'bg-[var(--accent)]'
            }`}
            style={{ transform: `scaleX(${Math.min(1, c.seasonProgress)})` }}
          />
        </div>
        <div className="flex items-center justify-between gap-2 text-[11px] font-ledger text-[var(--muted)]">
          <span>Food {Math.round(rates.seasonFoodMult * 100)}%</span>
          <span>Wood {Math.round(rates.seasonWoodMult * 100)}%</span>
          {rates.woodFuelPerSec > 0 ? <span className="text-amber-700 dark:text-amber-400">-{rates.woodFuelPerSec}/s</span> : null}
        </div>
        <div className="flex items-center justify-between gap-2">
          <span className={`text-[11px] ${rates.freezing ? 'text-red-700 dark:text-red-400 font-semibold' : 'text-[var(--muted)]'}`}>
            {rates.freezing
              ? 'Settlers freezing!'
              : c.blizzardActive
              ? 'Ash Blizzard raging'
              : seasonDef.shortDesc}
          </span>
          <button
            type="button"
            onClick={onToggleHearth}
            className={`min-h-[32px] px-2.5 rounded-md border text-[11px] font-semibold inline-flex items-center gap-1 shrink-0 cursor-pointer transition-colors ${
              c.hearthLit
                ? 'border-amber-600/50 bg-amber-600/15 text-amber-800 dark:text-amber-300'
                : 'border-[var(--border)] bg-[var(--surface-subtle)] text-[var(--muted)]'
            }`}
          >
            {c.hearthLit ? <Flame className="w-3 h-3" aria-hidden="true" /> : <Snowflake className="w-3 h-3" aria-hidden="true" />}
            {c.hearthLit ? 'Hearth On' : 'Hearth Off'}
          </button>
        </div>
      </LedgerDisclosure>

      {/* Doom Clock */}
      <LedgerDisclosure
        id="ledger-doom"
        title="Eclipse Doom"
        summary={`${state.doom.toFixed(1)}% · ${doomLabel}`}
        collapsed={isCollapsed('ledger-doom')}
        onToggle={onToggleSection}
      >
        <div className="h-2 w-full rounded-xs bg-[var(--surface-subtle)] overflow-hidden">
          <div
            className="h-full bg-red-700 dark:bg-red-500 origin-left transition-transform duration-200"
            style={{ transform: `scaleX(${Math.min(1, state.doom / 100)})` }}
          />
        </div>
        <div className="flex items-center justify-between text-[11px] font-ledger">
          <span className={doomTone}>+{rates.doomPerMin.toFixed(2)}%/min</span>
          <span className="text-[var(--muted)]">{state.endlessMode ? 'Endless' : '100% = Cycle Fall'}</span>
        </div>
      </LedgerDisclosure>

      {/* Blight, Corruption & Zealotry Equilibrium */}
      <LedgerDisclosure
        id="ledger-equilibrium"
        title="Afflictions"
        summary={`B ${Math.round(c.blight)} · C ${Math.round(c.corruption)} · Z ${Math.round(c.zealotry)}`}
        collapsed={isCollapsed('ledger-equilibrium')}
        onToggle={onToggleSection}
      >
        {[
          {
            label: 'Blight',
            val: c.blight,
            meta: `${blightStatus} (${rates.blightPerMin >= 0 ? '+' : ''}${rates.blightPerMin}/m)`,
            bar: 'bg-lime-600 dark:bg-lime-500',
            warn: c.blight >= 60,
          },
          {
            label: 'Corruption',
            val: c.corruption,
            meta: `${corruptStatus} · +${Math.round(c.corruption * 0.65)}% doom`,
            bar: 'bg-purple-700 dark:bg-purple-500',
            warn: c.corruption >= 65,
          },
          {
            label: 'Zealotry',
            val: c.zealotry,
            meta: zealStatus,
            bar: 'bg-amber-600 dark:bg-amber-400',
            warn: c.zealotry >= 75,
          },
        ].map((m) => (
          <div key={m.label} className="space-y-1">
            <div className="flex items-center justify-between gap-2 text-[11px]">
              <span className={`font-medium ${m.warn ? 'text-amber-700 dark:text-amber-400' : 'text-[var(--fg)]'}`}>
                {m.label} <span className="font-ledger">{Math.round(m.val)}</span>
              </span>
              <span className="font-ledger text-[10px] text-[var(--muted)] truncate">{m.meta}</span>
            </div>
            <div className="h-1 w-full bg-[var(--surface-subtle)] overflow-hidden">
              <div className={`h-full origin-left ${m.bar}`} style={{ transform: `scaleX(${Math.min(1, m.val / 100)})` }} />
            </div>
          </div>
        ))}
      </LedgerDisclosure>

      {/* Tiered Resources (individually collapsible) */}
      {GROUPS.map((group) => {
        const items = RESOURCES.filter((r) => r.group === group.id);
        const summary = items
          .slice(0, 3)
          .map((r) => `${r.label[0]}:${formatNumber(state.resources[r.key])}`)
          .join(' ');
        return (
          <LedgerDisclosure
            key={group.id}
            id={`ledger-res-${group.id}`}
            title={group.title}
            summary={isCollapsed(`ledger-res-${group.id}`) ? summary : undefined}
            collapsed={isCollapsed(`ledger-res-${group.id}`)}
            onToggle={onToggleSection}
          >
            <div className="space-y-1.5">
              {items.map((r) => {
                const val = state.resources[r.key];
                const net = rates.net[r.key];
                const cap = r.capped ? rates.caps[r.key as BasicResourceKey] : null;
                const isFull = cap !== null && val >= cap - 0.1;
                const isShort = (r.key === 'food' && rates.famine) || (r.key === 'wood' && rates.freezing);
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
                  <div key={r.key} className="space-y-0.5">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="text-[var(--fg)] font-medium truncate">
                        {r.label}
                        {isShort ? (
                          <span className="text-red-700 dark:text-red-400 font-semibold"> · Low</span>
                        ) : isFull ? (
                          <span className="text-amber-700 dark:text-amber-400 font-semibold"> · Full</span>
                        ) : null}
                      </span>
                      <div className="flex items-center gap-1.5 shrink-0">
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
                              className={`h-full origin-left ${isFull ? 'bg-amber-600 dark:bg-amber-400' : 'bg-[var(--accent)]'}`}
                              style={{ transform: `scaleX(${Math.min(1, val / Math.max(1, cap))})` }}
                            />
                          </div>
                        ) : (
                          <div className="flex-1" />
                        )}
                        <span className={`font-ledger text-[10px] shrink-0 ${rateClass}`}>{formatRate(net)}</span>
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>
          </LedgerDisclosure>
        );
      })}

      {/* Civic Posture */}
      <LedgerDisclosure
        id="ledger-civic"
        title="Civic Morale"
        summary={`${Math.round(state.morale)}% · ${moraleLabel}`}
        collapsed={isCollapsed('ledger-civic')}
        onToggle={onToggleSection}
      >
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-[11px] text-[var(--muted)]">
            <span>Tax Policy</span>
            <span className="font-ledger">Oathstones {c.oathstones}</span>
          </div>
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
              Fallen: <span className="font-ledger">{state.corpses}</span>
            </span>
            <button
              type="button"
              onClick={onBuryCorpses}
              className="min-h-[34px] px-2.5 rounded-md border border-[var(--border)] bg-[var(--surface-subtle)] hover:text-[var(--accent)] text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
            >
              Hold Rites
            </button>
          </div>
        ) : null}
      </LedgerDisclosure>

      {/* Chronicle Feed */}
      <LedgerDisclosure
        id="ledger-chronicle"
        title="Chronicle"
        summary={`${state.chronicle.length} logs`}
        collapsed={isCollapsed('ledger-chronicle')}
        onToggle={onToggleSection}
      >
        <ul className="space-y-1.5 max-h-40 overflow-y-auto pr-1 text-xs">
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
      </LedgerDisclosure>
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
          className="w-full min-h-[44px] px-3 py-2 flex items-center justify-between gap-2 text-left cursor-pointer"
        >
          <div className="font-ledger text-[11px] text-[var(--fg)] flex items-center gap-2 overflow-x-auto whitespace-nowrap">
            <span>{seasonDef.name}</span>
            <span aria-hidden="true" className="text-[var(--muted)]">·</span>
            <span>F {formatNumber(state.resources.food)}</span>
            <span aria-hidden="true" className="text-[var(--muted)]">·</span>
            <span>W {formatNumber(state.resources.wood)}</span>
            <span aria-hidden="true" className="text-[var(--muted)]">·</span>
            <span>S {formatNumber(state.resources.stone)}</span>
            <span aria-hidden="true" className="text-[var(--muted)]">·</span>
            <span>G {formatNumber(state.resources.gold)}</span>
          </div>
          {mobileOpen ? <ChevronUp className="w-4 h-4 shrink-0 text-[var(--muted)]" /> : <ChevronDown className="w-4 h-4 shrink-0 text-[var(--muted)]" />}
        </button>
        {mobileOpen ? <div className="border-t border-[var(--border)]">{ledgerBody}</div> : null}
      </div>

      {/* Desktop persistent sidebar */}
      <aside className="hidden lg:block w-[280px] shrink-0">
        <div className="surface-panel rounded-xl overflow-hidden sticky top-[72px] max-h-[calc(100vh-88px)] overflow-y-auto">
          {ledgerBody}
        </div>
      </aside>
    </>
  );
};
