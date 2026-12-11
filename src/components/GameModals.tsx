import React from 'react';
import { RESOURCE_MAP } from '../game/catalog';
import { DILEMMA_MAP } from '../game/crucibleData';
import { canAfford } from '../game/engine';
import { formatDuration, formatNumber } from '../game/format';
import type { AfkReport, EmpireState, RateSummary, ResourceKey, SaveConflict } from '../game/types';

export const WelcomeBackModal: React.FC<{ report: AfkReport; onClose: () => void }> = ({ report, onClose }) => {
  const entries = Object.entries(report.gained).filter(([, v]) => (v ?? 0) > 0);
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" role="dialog" aria-modal="true" aria-label="Welcome back offline report">
      <div className="surface-panel rounded-xl max-w-md w-full p-6 space-y-4">
        <div className="space-y-1">
          <h2 className="font-display text-xl font-bold text-[var(--fg)]">Welcome Back</h2>
          <p className="text-xs text-[var(--muted)]">
            Away {formatDuration(report.elapsedSec)} · Counted {formatDuration(report.cappedSec)} at{' '}
            {Math.round(report.efficiency * 100)}% speed ({report.capHours}h cap)
          </p>
        </div>
        {entries.length > 0 ? (
          <div className="grid grid-cols-2 gap-x-4 gap-y-2 py-2 border-y border-[var(--border)] text-xs">
            {entries.map(([k, v]) => (
              <div key={k} className="flex items-center justify-between">
                <span className="text-[var(--muted)]">{RESOURCE_MAP[k as ResourceKey]?.label ?? k}</span>
                <span className="font-ledger font-semibold text-emerald-700 dark:text-emerald-400">
                  +{formatNumber(v ?? 0)}
                </span>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-xs text-[var(--muted)] py-2 border-y border-[var(--border)]">
            No net surplus gathered while away.
          </p>
        )}
        {report.starvationOccurred ? (
          <p className="text-xs text-amber-700 dark:text-amber-400">
            Food ran dry while away ({report.popLost} lost). Your settlement stopped above the recovery floor.
          </p>
        ) : null}
        {report.raidQueued ? (
          <p className="text-xs font-medium text-red-700 dark:text-red-400">
            Scouts held back a raiding column until your return — check Campaign to meet them at the gates.
          </p>
        ) : null}
        {report.doomAdded > 0 ? (
          <p className="font-ledger text-xs text-[var(--muted)]">
            Doom advanced +{report.doomAdded}% (offline Doom pauses at 99.0%).
          </p>
        ) : null}
        <button
          type="button"
          onClick={onClose}
          className="accent-btn w-full min-h-[44px] rounded-lg text-sm font-semibold cursor-pointer"
        >
          Collect &amp; Continue
        </button>
      </div>
    </div>
  );
};

export const DilemmaModal: React.FC<{
  state: EmpireState;
  onChoose: (choiceId: string) => void;
  onDefer: () => void;
}> = ({ state, onChoose, onDefer }) => {
  const id = state.crucible.pendingDilemmaId;
  const def = id ? DILEMMA_MAP[id] : null;
  if (!def) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4" role="dialog" aria-modal="true" aria-label={def.title}>
      <div className="surface-panel rounded-xl max-w-lg w-full p-6 space-y-4">
        <div className="space-y-1">
          <p className="text-[11px] uppercase tracking-wider font-semibold text-[var(--accent)]">{def.kicker}</p>
          <h2 className="font-display text-xl font-bold text-[var(--fg)]">{def.title}</h2>
          <p className="text-xs sm:text-sm text-[var(--muted)] leading-relaxed pt-1">{def.body}</p>
        </div>

        <div className="space-y-2.5 pt-1">
          {def.choices.map((ch) => {
            const check = ch.cost ? canAfford(state.resources, ch.cost) : { ok: true };
            return (
              <button
                key={ch.id}
                type="button"
                disabled={!check.ok}
                onClick={() => onChoose(ch.id)}
                className={`w-full min-h-[54px] px-4 py-3 rounded-xl border text-left space-y-0.5 transition-colors cursor-pointer ${
                  check.ok
                    ? 'border-[var(--border)] bg-[var(--surface-subtle)] hover:border-[var(--accent)] text-[var(--fg)]'
                    : 'border-[var(--border)] bg-[var(--surface-subtle)] opacity-50 cursor-not-allowed text-[var(--muted)]'
                }`}
              >
                <p className="text-sm font-semibold">{ch.label}</p>
                <p className="font-ledger text-[11px] text-[var(--muted)]">{ch.summary}</p>
                {!check.ok && check.missing ? (
                  <p className="text-[11px] text-amber-700 dark:text-amber-400">
                    Needs {formatNumber(check.missing.need)} {RESOURCE_MAP[check.missing.key].label}
                  </p>
                ) : null}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={onDefer}
          className="w-full min-h-[40px] rounded-lg border border-[var(--border)] text-xs font-semibold text-[var(--muted)] hover:text-[var(--fg)] cursor-pointer"
        >
          Hold Dispatch (decide from alert strip)
        </button>
      </div>
    </div>
  );
};

export const CycleFallModal: React.FC<{
  state: EmpireState;
  rates: RateSummary;
  onRekindle: () => void;
}> = ({ state, rates, onRekindle }) => {
  const c = state.crucible;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4" role="dialog" aria-modal="true" aria-label="Cycle Fallen">
      <div className="surface-panel rounded-xl max-w-lg w-full p-6 space-y-5 border-red-700/60">
        <div className="space-y-1.5">
          <p className="text-xs font-semibold uppercase tracking-wider text-red-700 dark:text-red-400">
            The Eclipse Descends
          </p>
          <h2 className="font-display text-2xl sm:text-3xl font-bold text-[var(--fg)]">
            Cycle Fallen
          </h2>
          <p className="text-sm text-[var(--muted)] leading-relaxed">
            The valley of {state.empireName} is buried beneath ash and cold fire. Your permanent Ashen Pyre vows, unlocked Cinder Relics, Boss Memories, and half your Shards endure.
          </p>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 py-3 border-y border-[var(--border)] text-xs">
          <div>
            <span className="text-[var(--muted)] block">Year Reached</span>
            <span className="font-ledger text-base font-semibold text-[var(--fg)]">Y{c.year}</span>
          </div>
          <div>
            <span className="text-[var(--muted)] block">Bastions</span>
            <span className="font-ledger text-base font-semibold text-[var(--fg)]">
              {state.clearedStages.filter((i) => i < 8).length}/8
            </span>
          </div>
          <div>
            <span className="text-[var(--muted)] block">Parries / Raids</span>
            <span className="font-ledger text-base font-semibold text-[var(--fg)]">
              {c.totalParries} / {c.raidsRepelled}
            </span>
          </div>
          <div>
            <span className="text-[var(--muted)] block">Oathstones</span>
            <span className="font-ledger text-base font-semibold text-[var(--accent)]">
              +{rates.oathstoneProjection}
            </span>
          </div>
        </div>

        <button
          type="button"
          data-start="true"
          onClick={onRekindle}
          className="accent-btn w-full min-h-[48px] rounded-xl text-sm font-display font-bold tracking-wide cursor-pointer"
        >
          Kindle Next Cycle
        </button>
      </div>
    </div>
  );
};

export const SaveConflictModal: React.FC<{
  conflict: SaveConflict;
  onKeepLocal: () => void;
  onLoadCloud: () => void;
}> = ({ conflict, onKeepLocal, onLoadCloud }) => (
  <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" role="dialog" aria-modal="true" aria-label="Resolve cloud save conflict">
    <div className="surface-panel rounded-xl max-w-md w-full p-6 space-y-4">
      <div className="space-y-1">
        <h2 className="font-display text-xl font-bold text-[var(--fg)]">Choose Save to Keep</h2>
        <p className="text-xs text-[var(--muted)]">A different empire save was found in your Google cloud account.</p>
      </div>
      <div className="grid grid-cols-2 gap-3 text-xs">
        <div className="surface-muted rounded-lg p-3 space-y-1">
          <p className="font-semibold text-[var(--fg)]">This Device</p>
          <p className="font-ledger text-[var(--muted)]">Epoch {conflict.localEpoch} · Power {formatNumber(conflict.localPower)}</p>
          <p className="text-[11px] text-[var(--muted)]">{new Date(conflict.localSavedAt).toLocaleString()}</p>
        </div>
        <div className="surface-muted rounded-lg p-3 space-y-1">
          <p className="font-semibold text-[var(--fg)]">Cloud ({conflict.cloudEmpireName})</p>
          <p className="font-ledger text-[var(--muted)]">Epoch {conflict.cloudEpoch} · Power {formatNumber(conflict.cloudPower)}</p>
          <p className="text-[11px] text-[var(--muted)]">{new Date(conflict.cloudSavedAt).toLocaleString()}</p>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-2.5">
        <button
          type="button"
          onClick={onKeepLocal}
          className="min-h-[44px] rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] text-xs font-semibold cursor-pointer"
        >
          Keep Local
        </button>
        <button
          type="button"
          onClick={onLoadCloud}
          className="accent-btn min-h-[44px] rounded-lg text-xs font-semibold cursor-pointer"
        >
          Load Cloud
        </button>
      </div>
    </div>
  </div>
);

export const VictoryModal: React.FC<{
  state: EmpireState;
  empirePower: number;
  signedIn: boolean;
  submitting: boolean;
  onSubmitScore: () => void;
  onEndless: () => void;
  onAscend: () => void;
}> = ({ state, empirePower, signedIn, submitting, onSubmitScore, onEndless, onAscend }) => {
  const treaties = Object.values(state.factions).reduce(
    (sum, f) => sum + Object.values(f.treaties).filter(Boolean).length,
    0
  );
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4" role="dialog" aria-modal="true" aria-label="Victory against Jormun-Kael">
      <div className="surface-panel rounded-xl max-w-lg w-full p-6 space-y-5">
        <div className="space-y-1.5">
          <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">Victory</p>
          <h2 className="font-display text-2xl sm:text-3xl font-bold text-[var(--fg)]">
            Jörmun-Kael Defeated
          </h2>
          <p className="text-sm text-[var(--muted)]">
            The caldera falls silent. {state.empireName} stands unbroken beyond the eclipse.
          </p>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 py-3 border-y border-[var(--border)] text-xs">
          <div>
            <span className="text-[var(--muted)] block">Clear Time</span>
            <span className="font-ledger text-base font-semibold text-[var(--fg)]">
              {formatDuration(state.victory.lastClearDurationSec)}
            </span>
          </div>
          <div>
            <span className="text-[var(--muted)] block">Empire Power</span>
            <span className="font-ledger text-base font-semibold text-[var(--fg)]">
              {formatNumber(empirePower)}
            </span>
          </div>
          <div>
            <span className="text-[var(--muted)] block">Casualties</span>
            <span className="font-ledger text-base font-semibold text-[var(--fg)]">
              {formatNumber(state.victory.totalCasualties)}
            </span>
          </div>
          <div>
            <span className="text-[var(--muted)] block">Treaties</span>
            <span className="font-ledger text-base font-semibold text-[var(--fg)]">{treaties}</span>
          </div>
        </div>
        <div className="flex flex-col sm:flex-row gap-2.5">
          <button
            type="button"
            disabled={submitting}
            onClick={onSubmitScore}
            className="accent-btn flex-1 min-h-[44px] rounded-lg text-xs font-semibold cursor-pointer"
          >
            {submitting ? 'Submitting...' : signedIn ? 'Submit Score' : 'Sign in & Submit'}
          </button>
          <button
            type="button"
            onClick={onEndless}
            className="flex-1 min-h-[44px] rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] text-xs font-semibold cursor-pointer"
          >
            Endless Mode
          </button>
          <button
            type="button"
            data-start="true"
            onClick={onAscend}
            className="flex-1 min-h-[44px] rounded-lg border border-[var(--accent)] text-xs font-semibold text-[var(--accent)] cursor-pointer"
          >
            Ascend Cycle
          </button>
        </div>
      </div>
    </div>
  );
};

export const PauseModal: React.FC<{
  onResume: () => void;
  onOpenSettings: () => void;
  onTitle: () => void;
}> = ({ onResume, onOpenSettings, onTitle }) => (
  <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" role="dialog" aria-modal="true" aria-label="Game paused">
    <div className="surface-panel rounded-xl max-w-xs w-full p-6 space-y-4">
      <h2 className="font-display text-xl font-bold text-[var(--fg)]">Paused</h2>
      <p className="text-xs text-[var(--muted)]">Simulation and audio loops are paused.</p>
      <div className="flex flex-col gap-2">
        <button
          type="button"
          onClick={onResume}
          className="accent-btn w-full min-h-[44px] rounded-lg text-sm font-semibold cursor-pointer"
        >
          Resume
        </button>
        <button
          type="button"
          onClick={() => {
            onResume();
            onOpenSettings();
          }}
          className="w-full min-h-[44px] rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] text-sm font-semibold cursor-pointer"
        >
          Settings
        </button>
        <button
          type="button"
          onClick={onTitle}
          className="w-full min-h-[44px] rounded-lg border border-[var(--border)] text-sm font-semibold text-[var(--muted)] hover:text-[var(--fg)] cursor-pointer"
        >
          Title Screen
        </button>
      </div>
    </div>
  </div>
);
