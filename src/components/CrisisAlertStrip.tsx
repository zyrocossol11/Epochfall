import React from 'react';
import { AlertTriangle, Flame, ScrollText, ShieldAlert, Skull, Snowflake } from 'lucide-react';
import { DILEMMA_MAP } from '../game/crucibleData';
import type { EmpireState, RateSummary, TabId } from '../game/types';

interface CrisisAlertStripProps {
  state: EmpireState;
  rates: RateSummary;
  onJumpTab: (tab: TabId) => void;
  onOpenDilemma: () => void;
  onToggleHearth: () => void;
}

export const CrisisAlertStrip: React.FC<CrisisAlertStripProps> = ({
  state,
  rates,
  onJumpTab,
  onOpenDilemma,
  onToggleHearth,
}) => {
  const c = state.crucible;

  let alert: {
    tone: 'danger' | 'warn';
    icon: React.ReactNode;
    text: string;
    actionLabel: string;
    onAction: () => void;
  } | null = null;

  if (c.raid.phase === 'gates') {
    alert = {
      tone: 'danger',
      icon: <ShieldAlert className="w-4 h-4 shrink-0" aria-hidden="true" />,
      text: `${c.raid.enemyName} are at the gates (${Math.ceil(c.raid.etaSec)}s until breach).`,
      actionLabel: 'Defend',
      onAction: () => onJumpTab('campaign'),
    };
  } else if (c.pendingDilemmaId && DILEMMA_MAP[c.pendingDilemmaId]) {
    alert = {
      tone: 'warn',
      icon: <ScrollText className="w-4 h-4 shrink-0" aria-hidden="true" />,
      text: `Council Dispatch awaiting decree: ${DILEMMA_MAP[c.pendingDilemmaId].title}.`,
      actionLabel: 'Decide',
      onAction: onOpenDilemma,
    };
  } else if (rates.freezing) {
    alert = {
      tone: 'danger',
      icon: <Snowflake className="w-4 h-4 shrink-0" aria-hidden="true" />,
      text: !c.hearthLit
        ? 'Settlement freezing — Hearth is unlit during Ash Winter.'
        : 'Settlement freezing — Wood stockpiles exhausted for Hearth.',
      actionLabel: !c.hearthLit ? 'Light Hearth' : 'Gather Wood',
      onAction: !c.hearthLit ? onToggleHearth : () => onJumpTab('empire'),
    };
  } else if (rates.famine) {
    alert = {
      tone: 'danger',
      icon: <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />,
      text: 'Famine active — settlers are starving. Assign more Farmers.',
      actionLabel: 'Workforce',
      onAction: () => onJumpTab('empire'),
    };
  } else if (c.bloodstain) {
    alert = {
      tone: 'warn',
      icon: <Skull className="w-4 h-4 shrink-0" aria-hidden="true" />,
      text: `Bloodstain at ${c.bloodstain.stageName}: ${c.bloodstain.gold}g · ${c.bloodstain.knowledge}k · ${c.bloodstain.shards}s.`,
      actionLabel: 'Reclaim',
      onAction: () => onJumpTab('campaign'),
    };
  } else if (c.blight >= 60) {
    alert = {
      tone: 'danger',
      icon: <Flame className="w-4 h-4 shrink-0" aria-hidden="true" />,
      text: `Heavy Blight (${Math.round(c.blight)}%) — production suppressed. Assign Apothecaries.`,
      actionLabel: 'Purge',
      onAction: () => onJumpTab('empire'),
    };
  } else if (c.raid.phase === 'approaching') {
    alert = {
      tone: 'warn',
      icon: <ShieldAlert className="w-4 h-4 shrink-0" aria-hidden="true" />,
      text: `${c.raid.enemyName} approaching in ${Math.ceil(c.raid.etaSec)}s.`,
      actionLabel: 'Inspect',
      onAction: () => onJumpTab('campaign'),
    };
  }

  if (!alert) return null;

  const isDanger = alert.tone === 'danger';
  return (
    <div
      role="status"
      aria-live="polite"
      className={`rounded-xl border px-3 py-2 flex items-center justify-between gap-3 text-xs ${
        isDanger
          ? 'border-red-600/50 bg-red-600/10 text-red-800 dark:text-red-300'
          : 'border-amber-600/50 bg-amber-600/10 text-amber-900 dark:text-amber-300'
      }`}
    >
      <div className="flex items-center gap-2 min-w-0 font-medium">
        {alert.icon}
        <span className="truncate">{alert.text}</span>
      </div>
      <button
        type="button"
        onClick={alert.onAction}
        className={`shrink-0 min-h-[36px] px-3 rounded-lg font-semibold text-xs cursor-pointer transition-opacity hover:opacity-90 ${
          isDanger
            ? 'bg-red-700 text-white'
            : 'bg-amber-600 text-white dark:bg-amber-500 dark:text-[#0A0D12]'
        }`}
      >
        {alert.actionLabel}
      </button>
    </div>
  );
};
