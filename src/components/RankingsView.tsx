import React from 'react';
import { RefreshCw } from 'lucide-react';
import { EPOCHS } from '../game/catalog';
import { formatDuration, formatNumber } from '../game/format';
import type { LeaderboardCategory, LeaderboardRecord } from '../game/types';

interface RankingsViewProps {
  category: LeaderboardCategory;
  rows: LeaderboardRecord[];
  loading: boolean;
  error: string | null;
  fromCache: boolean;
  isOnline: boolean;
  currentUid: string | null;
  submitting: boolean;
  onChangeCategory: (cat: LeaderboardCategory) => void;
  onRefresh: () => void;
  onSubmitScore: () => void;
  onSignIn: () => void;
}

const CATEGORIES: Array<{ id: LeaderboardCategory; label: string; colLabel: string }> = [
  { id: 'empirePower', label: 'Empire Power', colLabel: 'Power' },
  { id: 'worldEaterClears', label: 'World-Eater Clears', colLabel: 'Clears' },
  { id: 'dailyScore', label: 'Daily Score', colLabel: 'Score' },
];

export const RankingsView: React.FC<RankingsViewProps> = ({
  category,
  rows,
  loading,
  error,
  fromCache,
  isOnline,
  currentUid,
  submitting,
  onChangeCategory,
  onRefresh,
  onSubmitScore,
  onSignIn,
}) => {
  const activeCat = CATEGORIES.find((c) => c.id === category) ?? CATEGORIES[0];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-xl sm:text-2xl font-bold text-[var(--fg)]">Global Rankings</h1>
          <p className="text-xs text-[var(--muted)]">
            Top 50 public empires{fromCache || !isOnline ? ' · Showing cached snapshot' : ''}
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onRefresh}
            disabled={loading || !isOnline}
            aria-label="Refresh rankings"
            className="min-h-[42px] px-3 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-xs font-semibold text-[var(--fg)] inline-flex items-center gap-1.5 pressable cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
            Refresh
          </button>
          {currentUid ? (
            <button
              type="button"
              onClick={onSubmitScore}
              disabled={submitting || !isOnline}
              className="accent-btn min-h-[42px] px-4 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
            >
              {submitting ? 'Submitting...' : 'Submit Score'}
            </button>
          ) : (
            <button
              type="button"
              onClick={onSignIn}
              className="accent-btn min-h-[42px] px-4 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
            >
              Sign in to Submit
            </button>
          )}
        </div>
      </div>

      <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-[var(--surface-subtle)] overflow-x-auto max-w-full">
        {CATEGORIES.map((c) => (
          <button
            key={c.id}
            type="button"
            onClick={() => onChangeCategory(c.id)}
            className={`min-h-[38px] px-3.5 text-xs font-semibold rounded-md whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
              category === c.id
                ? 'bg-[var(--surface)] text-[var(--fg)] border border-[var(--border)]'
                : 'text-[var(--muted)] hover:text-[var(--fg)]'
            }`}
          >
            {c.label}
          </button>
        ))}
      </div>

      <section className="surface-panel rounded-xl overflow-hidden">
        {loading && rows.length === 0 ? (
          <div className="p-8 text-center text-sm text-[var(--muted)]">Loading global rankings...</div>
        ) : error && rows.length === 0 ? (
          <div className="p-8 text-center space-y-3">
            <p className="text-sm text-[var(--fg)] font-semibold">Could not load rankings</p>
            <p className="text-xs text-[var(--muted)] max-w-md mx-auto">{error}</p>
            <button
              type="button"
              onClick={onRefresh}
              className="min-h-[40px] px-4 rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] text-xs font-semibold text-[var(--fg)] cursor-pointer"
            >
              Retry
            </button>
          </div>
        ) : rows.length === 0 ? (
          <div className="p-8 text-center space-y-2">
            <p className="text-sm font-semibold text-[var(--fg)]">No empires ranked yet</p>
            <p className="text-xs text-[var(--muted)]">
              Sign in with Google and submit your current score to claim the first rank.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-[var(--border)] text-xs text-[var(--muted)]">
                  <th className="py-3 px-4 font-semibold w-14">Rank</th>
                  <th className="py-3 px-4 font-semibold">Empire</th>
                  <th className="py-3 px-4 font-semibold">Commander</th>
                  <th className="py-3 px-4 font-semibold">Epoch</th>
                  <th className="py-3 px-4 font-semibold text-right">{activeCat.colLabel}</th>
                  {category === 'worldEaterClears' ? (
                    <th className="py-3 px-4 font-semibold text-right">Fastest</th>
                  ) : null}
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {rows.map((r, i) => {
                  const isSelf = Boolean(currentUid && r.uid === currentUid);
                  const epName = EPOCHS[Math.min(4, Math.max(0, r.epoch - 1))]?.name ?? `Epoch ${r.epoch}`;
                  const metricVal =
                    category === 'empirePower'
                      ? formatNumber(r.empirePower)
                      : category === 'worldEaterClears'
                      ? formatNumber(r.worldEaterClears)
                      : formatNumber(r.dailyScore);
                  return (
                    <tr key={r.uid} className={isSelf ? 'bg-[var(--surface-subtle)] font-semibold' : ''}>
                      <td className="py-3 px-4 font-ledger text-[var(--muted)]">#{i + 1}</td>
                      <td className="py-3 px-4 text-[var(--fg)] whitespace-nowrap">
                        {r.empireName}
                        {isSelf ? <span className="text-xs text-[var(--accent)]"> · You</span> : null}
                      </td>
                      <td className="py-3 px-4 text-[var(--muted)] whitespace-nowrap">{r.displayName}</td>
                      <td className="py-3 px-4 text-[var(--muted)] whitespace-nowrap">{epName}</td>
                      <td className="py-3 px-4 font-ledger text-right text-[var(--fg)] whitespace-nowrap">{metricVal}</td>
                      {category === 'worldEaterClears' ? (
                        <td className="py-3 px-4 font-ledger text-right text-[var(--muted)] whitespace-nowrap">
                          {r.fastestClearSec > 0 ? formatDuration(r.fastestClearSec) : '—'}
                        </td>
                      ) : null}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
