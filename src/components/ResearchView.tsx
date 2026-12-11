import React, { useMemo, useState } from 'react';
import { Check, Lock, Sparkles, X } from 'lucide-react';
import { CollapsibleSection } from './CollapsibleSection';
import { RESOURCE_MAP, TECH_MAP, TECHS } from '../game/catalog';
import { canAfford, getScaledTechCost, getTechStatus } from '../game/engine';
import { formatNumber } from '../game/format';
import type { DoctrineBranch, EmpireState, ResourceKey, TechDef } from '../game/types';

interface ResearchViewProps {
  state: EmpireState;
  collapsedSections: Record<string, boolean>;
  onToggleSection: (id: string) => void;
  onUnlockTech: (techId: string) => void;
}

const BRANCH_LABELS: Record<'all' | DoctrineBranch, string> = {
  all: 'All Doctrines',
  agronomy: 'Agronomy & Industry',
  diplomacy: 'Diplomacy & Civic Law',
  military: 'Military & Siegecraft',
};

const NODE_COORDS: Record<string, { col: number; row: number }> = {
  // Agronomy (rows 0-1)
  agriculture: { col: 0, row: 0 },
  carpentry: { col: 0, row: 1 },
  masonry: { col: 1, row: 0 },
  stateGranaries: { col: 1, row: 1 },
  steamFoundry: { col: 3, row: 0.5 },
  urbanPlanning: { col: 4, row: 0.5 },
  // Diplomacy (rows 2-3)
  oralLaw: { col: 0, row: 2.5 },
  tradeGuilds: { col: 1, row: 2 },
  herbalism: { col: 1, row: 3 },
  embassies: { col: 2, row: 2.5 },
  grandAccord: { col: 3, row: 2.5 },
  astralSovereignty: { col: 4, row: 3.5 },
  // Military (rows 4-5)
  bronzeWorking: { col: 0, row: 4.5 },
  fortifications: { col: 1, row: 5 },
  ironSmelting: { col: 2, row: 4.5 },
  feudalLevy: { col: 3, row: 4 },
  standingArmy: { col: 3, row: 5 },
  siegeEngineering: { col: 4, row: 4.8 },
};

const COL_W = 200;
const ROW_H = 112;
const NODE_W = 176;
const NODE_H = 88;
const PAD_X = 16;
const PAD_Y = 18;

export const ResearchView: React.FC<ResearchViewProps> = ({
  state,
  collapsedSections,
  onToggleSection,
  onUnlockTech,
}) => {
  const [branch, setBranch] = useState<'all' | DoctrineBranch>('all');
  const [selectedId, setSelectedId] = useState<string>('agriculture');

  const visibleTechs = useMemo(
    () => TECHS.filter((t) => (branch === 'all' ? true : t.branch === branch)),
    [branch]
  );

  const selected: TechDef = TECH_MAP[selectedId] ?? TECHS[0];
  const selStatus = getTechStatus(state, selected.id);
  const selCost = getScaledTechCost(selected.cost, selected.tier);
  const selAfford = canAfford(state.resources, selCost);

  const canvasW = PAD_X * 2 + 5 * COL_W - (COL_W - NODE_W);
  const rowList = visibleTechs.map((t) => NODE_COORDS[t.id]?.row ?? 0);
  const minRow = rowList.length ? Math.min(...rowList) : 0;
  const maxRow = rowList.length ? Math.max(...rowList) : 5;
  const canvasH = PAD_Y * 2 + (maxRow - minRow + 1) * ROW_H;

  const getPos = (id: string) => {
    const c = NODE_COORDS[id] ?? { col: 0, row: 0 };
    return {
      x: PAD_X + c.col * COL_W,
      y: PAD_Y + (c.row - minRow) * ROW_H,
    };
  };

  const exclusivePairs: Array<[string, string]> = [
    ['stateGranaries', 'tradeGuilds'],
    ['feudalLevy', 'standingArmy'],
  ];

  const statusMeta = (st: ReturnType<typeof getTechStatus>) => {
    if (st === 'researched') {
      return { label: 'Researched', icon: <Check className="w-3.5 h-3.5" aria-hidden="true" />, cls: 'text-emerald-700 dark:text-emerald-400' };
    }
    if (st === 'available') {
      return { label: 'Available', icon: <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />, cls: 'text-[var(--accent)]' };
    }
    if (st === 'exclusive_locked') {
      return { label: 'Excluded', icon: <X className="w-3.5 h-3.5" aria-hidden="true" />, cls: 'text-red-700 dark:text-red-400' };
    }
    return { label: 'Locked', icon: <Lock className="w-3.5 h-3.5" aria-hidden="true" />, cls: 'text-[var(--muted)]' };
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-[var(--surface-subtle)] overflow-x-auto max-w-full">
          {(['all', 'agronomy', 'diplomacy', 'military'] as const).map((b) => (
            <button
              key={b}
              type="button"
              onClick={() => setBranch(b)}
              className={`min-h-[38px] px-3 text-xs font-semibold rounded-md whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                branch === b
                  ? 'bg-[var(--surface)] text-[var(--fg)] border border-[var(--border)]'
                  : 'text-[var(--muted)] hover:text-[var(--fg)]'
              }`}
            >
              {BRANCH_LABELS[b]}
            </button>
          ))}
        </div>
        <p className="font-ledger text-xs text-[var(--muted)]">
          Knowledge {formatNumber(state.resources.knowledge)} · {state.techs.length}/{TECHS.length} researched
        </p>
      </div>

      {/* Selected Tech Inspector */}
      <CollapsibleSection
        id="research-inspector"
        title={selected.name}
        summary={`T${selected.tier} · ${statusMeta(selStatus).label}`}
        collapsed={Boolean(collapsedSections['research-inspector'])}
        onToggle={onToggleSection}
      >
        <div className="pt-2 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--muted)]">
              <span>{BRANCH_LABELS[selected.branch]}</span>
              <span aria-hidden="true">·</span>
              <span>Tier {selected.tier}</span>
              <span aria-hidden="true">·</span>
              <span className={`inline-flex items-center gap-1 font-semibold ${statusMeta(selStatus).cls}`}>
                {statusMeta(selStatus).icon}
                {statusMeta(selStatus).label}
              </span>
            </div>
            <p className="text-sm text-[var(--muted)]">{selected.description}</p>
            <p className="text-xs font-semibold text-[var(--fg)] pt-0.5">{selected.effectText}</p>
            <p className="font-ledger text-xs text-[var(--muted)] pt-0.5">
              Cost:{' '}
              {Object.entries(selCost)
                .map(([k, v]) => `${formatNumber(v ?? 0)} ${RESOURCE_MAP[k as ResourceKey].label}`)
                .join(' · ')}
            </p>
            {selected.prereqs.length > 0 ? (
              <p className="text-xs text-[var(--muted)]">
                Requires: {selected.prereqs.map((id) => TECH_MAP[id]?.name ?? id).join(', ')}
              </p>
            ) : null}
          </div>
          <div className="flex flex-col items-start md:items-end gap-1.5 shrink-0">
            <button
              type="button"
              disabled={selStatus !== 'available' || !selAfford.ok}
              onClick={() => onUnlockTech(selected.id)}
              className={`min-h-[44px] px-5 rounded-lg text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
                selStatus === 'available' && selAfford.ok
                  ? 'accent-btn'
                  : 'bg-[var(--surface-subtle)] text-[var(--muted)] cursor-not-allowed opacity-70'
              }`}
            >
              {selStatus === 'researched'
                ? 'Researched'
                : selStatus === 'exclusive_locked'
                ? 'Excluded'
                : 'Research'}
            </button>
            {selStatus === 'available' && !selAfford.ok && selAfford.missing ? (
              <span className="text-xs text-amber-700 dark:text-amber-400">
                Needs {formatNumber(selAfford.missing.need)} {RESOURCE_MAP[selAfford.missing.key].label}
              </span>
            ) : null}
          </div>
        </div>
      </CollapsibleSection>

      {/* Scrollable Connected Branching Tech Graph */}
      <div data-no-swipe="true" className="surface-panel rounded-xl overflow-x-auto">
        <div className="relative" style={{ width: canvasW, height: canvasH }}>
          <svg
            width={canvasW}
            height={canvasH}
            aria-hidden="true"
            className="absolute inset-0 pointer-events-none"
          >
            {visibleTechs.map((tech) =>
              tech.prereqs.map((pid) => {
                if (!visibleTechs.some((v) => v.id === pid)) return null;
                const from = getPos(pid);
                const to = getPos(tech.id);
                const x1 = from.x + NODE_W;
                const y1 = from.y + NODE_H / 2;
                const x2 = to.x;
                const y2 = to.y + NODE_H / 2;
                const mx = (x1 + x2) / 2;
                const done = state.techs.includes(pid) && state.techs.includes(tech.id);
                const ready = state.techs.includes(pid);
                return (
                  <path
                    key={`${pid}-${tech.id}`}
                    d={`M ${x1} ${y1} C ${mx} ${y1}, ${mx} ${y2}, ${x2} ${y2}`}
                    fill="none"
                    stroke={done ? '#10B981' : ready ? 'var(--accent)' : 'var(--border)'}
                    strokeWidth={done || ready ? 2 : 1.5}
                  />
                );
              })
            )}
            {exclusivePairs.map(([a, b]) => {
              if (!visibleTechs.some((v) => v.id === a) || !visibleTechs.some((v) => v.id === b)) return null;
              const pa = getPos(a);
              const pb = getPos(b);
              return (
                <line
                  key={`ex-${a}-${b}`}
                  x1={pa.x + NODE_W / 2}
                  y1={pa.y + NODE_H}
                  x2={pb.x + NODE_W / 2}
                  y2={pb.y}
                  stroke="#D97706"
                  strokeWidth="1.5"
                  strokeDasharray="4 4"
                />
              );
            })}
          </svg>

          {visibleTechs.map((tech) => {
            const pos = getPos(tech.id);
            const st = getTechStatus(state, tech.id);
            const meta = statusMeta(st);
            const isSel = selected.id === tech.id;
            const scaled = getScaledTechCost(tech.cost, tech.tier);
            const affordable = st === 'available' && canAfford(state.resources, scaled).ok;
            return (
              <button
                key={tech.id}
                type="button"
                onClick={() => setSelectedId(tech.id)}
                style={{ left: pos.x, top: pos.y, width: NODE_W, height: NODE_H }}
                className={`absolute rounded-lg px-3 py-2.5 text-left border transition-colors cursor-pointer flex flex-col justify-between ${
                  isSel
                    ? 'border-[var(--accent)] bg-[var(--surface-subtle)]'
                    : st === 'researched'
                    ? 'border-emerald-600/45 bg-[var(--surface)]'
                    : affordable
                    ? 'border-[var(--accent)]/60 bg-[var(--surface)]'
                    : 'border-[var(--border)] bg-[var(--surface)] opacity-85'
                }`}
              >
                <div className="flex items-center justify-between gap-1 text-[11px]">
                  <span className={`inline-flex items-center gap-1 font-semibold ${meta.cls}`}>
                    {meta.icon}
                    {meta.label}
                  </span>
                  <span className="font-ledger text-[var(--muted)]">T{tech.tier}</span>
                </div>
                <span className="text-xs font-semibold text-[var(--fg)] truncate">{tech.name}</span>
                <span className="font-ledger text-[10px] text-[var(--muted)] truncate">
                  {tech.exclusiveGroup
                    ? 'Exclusive choice'
                    : tech.advancesToEpoch
                    ? `Unlocks Epoch ${tech.advancesToEpoch}`
                    : Object.entries(scaled)
                        .slice(0, 2)
                        .map(([k, v]) => `${formatNumber(v ?? 0)} ${RESOURCE_MAP[k as ResourceKey]?.label ?? k}`)
                        .join(' · ')}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
