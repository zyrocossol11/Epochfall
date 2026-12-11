import React, { useEffect, useRef, useState } from 'react';
import { Download, Upload, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import type { EmpireState, ThemeMode, UserPreferences } from '../game/types';

interface SettingsDrawerProps {
  open: boolean;
  state: EmpireState;
  prefs: UserPreferences;
  userName: string | null;
  isOnline: boolean;
  syncing: boolean;
  signingIn: boolean;
  lastSyncedAt: number | null;
  syncError: string | null;
  onClose: () => void;
  onUpdatePrefs: (patch: Partial<UserPreferences>) => void;
  onToggleNotifications: () => void;
  onRenameEmpire: (name: string) => void;
  onSignIn: () => void;
  onSignOut: () => void;
  onSyncNow: () => void;
  onExportJson: () => void;
  onImportJson: (text: string) => void;
  onAscend: () => void;
  onResetLocal: () => void;
  onExpandAllSections: () => void;
}

export const SettingsDrawer: React.FC<SettingsDrawerProps> = ({
  open,
  state,
  prefs,
  userName,
  isOnline,
  syncing,
  signingIn,
  lastSyncedAt,
  syncError,
  onClose,
  onUpdatePrefs,
  onToggleNotifications,
  onRenameEmpire,
  onSignIn,
  onSignOut,
  onSyncNow,
  onExportJson,
  onImportJson,
  onAscend,
  onResetLocal,
  onExpandAllSections,
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [nameDraft, setNameDraft] = useState(state.empireName);
  const [confirmReset, setConfirmReset] = useState(false);
  const [confirmAscend, setConfirmAscend] = useState(false);
  const [showIOSGuide, setShowIOSGuide] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      setNameDraft(state.empireName);
    } else {
      setConfirmReset(false);
      setConfirmAscend(false);
    }
  }, [open, state.empireName]);

  if (!open) return null;

  const canAscend = state.epoch >= 2 || state.victory.bossCleared;
  const nextLegacy = (1 + (state.ascensions + 1) * 0.35 + state.victory.totalClears * 0.5).toFixed(2);
  const bonusShards = state.victory.bossCleared ? 10 : Math.max(2, state.epoch * 2);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-stretch sm:justify-end bg-black/55"
      role="dialog"
      aria-modal="true"
      aria-label="Settings and Account"
      onClick={onClose}
    >
      <div
        className="w-full sm:w-[420px] max-h-[88vh] sm:max-h-full bg-[var(--surface)] text-[var(--fg)] border-t sm:border-t-0 sm:border-l border-[var(--border)] rounded-t-2xl sm:rounded-none flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sm:hidden w-10 h-1 rounded-full bg-[var(--border)] mx-auto mt-2.5" aria-hidden="true" />
        <div className="px-5 py-4 border-b border-[var(--border)] flex items-center justify-between">
          <h2 className="font-display text-lg font-bold">Settings &amp; Account</h2>
          <button
            type="button"
            aria-label="Close settings"
            onClick={onClose}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg hover:bg-[var(--surface-subtle)] text-[var(--muted)] hover:text-[var(--fg)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-[var(--border)] text-sm">
          {/* Empire Name */}
          <section className="p-5 space-y-2.5">
            <label htmlFor="empire-name-input" className="text-xs font-semibold text-[var(--muted)] block">
              Empire Name
            </label>
            <form
              className="flex items-center gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                onRenameEmpire(nameDraft);
              }}
            >
              <input
                id="empire-name-input"
                type="text"
                maxLength={32}
                value={nameDraft}
                onChange={(e) => setNameDraft(e.target.value)}
                className="flex-1 min-h-[42px] px-3 rounded-lg border border-[var(--border)] bg-[var(--bg)] text-sm text-[var(--fg)]"
              />
              <button
                type="submit"
                className="accent-btn min-h-[42px] px-4 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
              >
                Save
              </button>
            </form>
          </section>

          {/* Appearance */}
          <section className="p-5 space-y-2.5">
            <span className="text-xs font-semibold text-[var(--muted)] block">Appearance</span>
            <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-[var(--surface-subtle)]">
              {(['system', 'light', 'dark'] as ThemeMode[]).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => onUpdatePrefs({ theme: mode })}
                  className={`min-h-[40px] rounded-md text-xs font-semibold capitalize cursor-pointer transition-colors ${
                    prefs.theme === mode
                      ? 'bg-[var(--surface)] text-[var(--fg)] border border-[var(--border)]'
                      : 'text-[var(--muted)] hover:text-[var(--fg)]'
                  }`}
                >
                  {mode}
                </button>
              ))}
            </div>
          </section>

          {/* Audio */}
          <section className="p-5 space-y-4">
            <span className="text-xs font-semibold text-[var(--muted)] block">Audio</span>
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label htmlFor="music-vol" className="text-xs font-medium">
                  Background Music ({Math.round(prefs.musicVolume * 100)}%)
                </label>
                <button
                  type="button"
                  onClick={() => onUpdatePrefs({ musicEnabled: !prefs.musicEnabled })}
                  className="min-h-[34px] px-3 rounded-md border border-[var(--border)] bg-[var(--surface-subtle)] text-xs font-semibold cursor-pointer"
                >
                  {prefs.musicEnabled ? 'On' : 'Muted'}
                </button>
              </div>
              <input
                id="music-vol"
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={prefs.musicVolume}
                onChange={(e) => onUpdatePrefs({ musicVolume: Number(e.target.value) })}
                className="w-full accent-[var(--accent)]"
              />
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label htmlFor="sfx-vol" className="text-xs font-medium">
                  Sound Effects ({Math.round(prefs.sfxVolume * 100)}%)
                </label>
                <button
                  type="button"
                  onClick={() => onUpdatePrefs({ sfxEnabled: !prefs.sfxEnabled })}
                  className="min-h-[34px] px-3 rounded-md border border-[var(--border)] bg-[var(--surface-subtle)] text-xs font-semibold cursor-pointer"
                >
                  {prefs.sfxEnabled ? 'On' : 'Muted'}
                </button>
              </div>
              <input
                id="sfx-vol"
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={prefs.sfxVolume}
                onChange={(e) => onUpdatePrefs({ sfxVolume: Number(e.target.value) })}
                className="w-full accent-[var(--accent)]"
              />
            </div>

            <div className="flex items-center justify-between pt-1">
              <div>
                <p className="text-xs font-medium">Browser Alerts</p>
                <p className="text-[11px] text-[var(--muted)]">Notify on famine, raids, or Cycle Fall.</p>
              </div>
              <button
                type="button"
                onClick={onToggleNotifications}
                className="min-h-[36px] px-3 rounded-md border border-[var(--border)] bg-[var(--surface-subtle)] text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
              >
                {prefs.notificationsEnabled ? 'Enabled' : 'Enable'}
              </button>
            </div>
          </section>

          {/* Mobile & Layout Controls */}
          <section className="p-5 space-y-3">
            <span className="text-xs font-semibold text-[var(--muted)] block">Mobile &amp; Layout Controls</span>
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-xs font-medium">Haptic Vibration</p>
                <p className="text-[11px] text-[var(--muted)]">Tactile pulse on parries, ripostes, and raid horns.</p>
              </div>
              <button
                type="button"
                onClick={() => onUpdatePrefs({ hapticsEnabled: !prefs.hapticsEnabled })}
                className="min-h-[36px] px-3 rounded-md border border-[var(--border)] bg-[var(--surface-subtle)] text-xs font-semibold cursor-pointer shrink-0"
              >
                {prefs.hapticsEnabled ? 'On' : 'Off'}
              </button>
            </div>
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-xs font-medium">Swipe Tab Navigation</p>
                <p className="text-[11px] text-[var(--muted)]">Swipe horizontally between main screens outside combat.</p>
              </div>
              <button
                type="button"
                onClick={() => onUpdatePrefs({ swipeNavEnabled: !prefs.swipeNavEnabled })}
                className="min-h-[36px] px-3 rounded-md border border-[var(--border)] bg-[var(--surface-subtle)] text-xs font-semibold cursor-pointer shrink-0"
              >
                {prefs.swipeNavEnabled ? 'On' : 'Off'}
              </button>
            </div>
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-xs font-medium">Mobile Bottom Tab Bar</p>
                <p className="text-[11px] text-[var(--muted)]">Tuck away the bottom bar for extra scanning room.</p>
              </div>
              <button
                type="button"
                onClick={() => onUpdatePrefs({ mobileNavHidden: !prefs.mobileNavHidden })}
                className="min-h-[36px] px-3 rounded-md border border-[var(--border)] bg-[var(--surface-subtle)] text-xs font-semibold cursor-pointer shrink-0"
              >
                {prefs.mobileNavHidden ? 'Hidden' : 'Visible'}
              </button>
            </div>
            <button
              type="button"
              onClick={onExpandAllSections}
              className="min-h-[38px] px-3.5 rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] text-xs font-semibold cursor-pointer"
            >
              Expand All Collapsed Sections
            </button>
          </section>

          {/* Cloud Account & Sync */}
          <section className="p-5 space-y-3">
            <span className="text-xs font-semibold text-[var(--muted)] block">Cloud Sync &amp; Account</span>
            {userName ? (
              <>
                <p className="text-xs text-[var(--fg)]">
                  Signed in as <strong>{userName}</strong>
                  {lastSyncedAt ? (
                    <span className="text-[var(--muted)]">
                      {' '}
                      · Synced {new Date(lastSyncedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </span>
                  ) : null}
                </p>
                {syncError ? <p className="text-xs text-red-700 dark:text-red-400">{syncError}</p> : null}
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={syncing || !isOnline}
                    onClick={onSyncNow}
                    className="accent-btn min-h-[40px] px-4 rounded-lg text-xs font-semibold cursor-pointer disabled:opacity-60"
                  >
                    {syncing ? 'Syncing...' : 'Sync Now'}
                  </button>
                  <button
                    type="button"
                    onClick={onSignOut}
                    className="min-h-[40px] px-3.5 rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] text-xs font-semibold cursor-pointer"
                  >
                    Sign Out
                  </button>
                </div>
              </>
            ) : (
              <>
                <p className="text-xs text-[var(--muted)]">
                  Progress saves automatically on this device. Sign in optionally with Google for cross-device cloud sync and global rankings.
                </p>
                {syncError ? <p className="text-xs text-red-700 dark:text-red-400">{syncError}</p> : null}
                <button
                  type="button"
                  disabled={signingIn || !isOnline}
                  onClick={onSignIn}
                  className="accent-btn min-h-[42px] px-4 rounded-lg text-xs font-semibold cursor-pointer disabled:opacity-60"
                >
                  {signingIn ? 'Signing in...' : 'Sign in with Google'}
                </button>
              </>
            )}
          </section>

          {/* PWA Install */}
          {!isInstalled && (isInstallable || isIOS) ? (
            <section className="p-5 space-y-2.5">
              <span className="text-xs font-semibold text-[var(--muted)] block">Install App</span>
              <p className="text-xs text-[var(--muted)]">
                Add Epochfall to your home screen for offline fullscreen play.
              </p>
              {isInstallable ? (
                <button
                  type="button"
                  onClick={() => void install()}
                  className="accent-btn min-h-[42px] px-4 rounded-lg text-xs font-semibold cursor-pointer"
                >
                  Install App
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setShowIOSGuide((s) => !s)}
                  className="min-h-[42px] px-4 rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] text-xs font-semibold cursor-pointer"
                >
                  Install on iOS
                </button>
              )}
              {showIOSGuide ? (
                <p className="text-xs text-[var(--muted)] pt-1 leading-relaxed">
                  1. Tap the <strong>Share</strong> button in Safari&apos;s toolbar.
                  <br />
                  2. Scroll down and tap <strong>Add to Home Screen</strong>.
                </p>
              ) : null}
            </section>
          ) : null}

          {/* Export / Import Backup */}
          <section className="p-5 space-y-2.5">
            <span className="text-xs font-semibold text-[var(--muted)] block">Save Backup</span>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={onExportJson}
                className="min-h-[40px] px-3.5 rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                Export JSON
              </button>
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="min-h-[40px] px-3.5 rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                Import JSON
              </button>
              <input
                ref={fileRef}
                type="file"
                accept="application/json"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (!f) return;
                  f.text().then(onImportJson).catch(() => {});
                  e.target.value = '';
                }}
              />
            </div>
          </section>

          {/* Ascension & Reset */}
          <section className="p-5 space-y-3">
            <span className="text-xs font-semibold text-[var(--muted)] block">Empire Cycle</span>
            <div className="space-y-1.5">
              <p className="text-xs text-[var(--muted)]">
                Ascension restarts at Epoch 1 while keeping Shards, Shop upgrades, and Medals. Next Legacy:{' '}
                <strong className="font-ledger text-[var(--fg)]">{nextLegacy}×</strong> (+{bonusShards} Shards).
              </p>
              {!confirmAscend ? (
                <button
                  type="button"
                  disabled={!canAscend}
                  onClick={() => setConfirmAscend(true)}
                  className="min-h-[40px] px-3.5 rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] text-xs font-semibold cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {canAscend ? 'Ascend Empire' : 'Ascend (Reach Epoch 2)'}
                </button>
              ) : (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setConfirmAscend(false);
                      onAscend();
                    }}
                    className="accent-btn min-h-[40px] px-3.5 rounded-lg text-xs font-semibold cursor-pointer"
                  >
                    Confirm Ascension
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmAscend(false)}
                    className="min-h-[40px] px-3 rounded-lg border border-[var(--border)] text-xs font-semibold cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              )}
            </div>

            <div className="pt-2 border-t border-[var(--border)] space-y-1.5">
              {!confirmReset ? (
                <button
                  type="button"
                  onClick={() => setConfirmReset(true)}
                  className="min-h-[40px] px-3.5 rounded-lg border border-red-600/40 text-red-700 dark:text-red-400 text-xs font-semibold cursor-pointer"
                >
                  Reset Local Save
                </button>
              ) : (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setConfirmReset(false);
                      onResetLocal();
                    }}
                    className="min-h-[40px] px-3.5 rounded-lg bg-red-700 text-white text-xs font-semibold cursor-pointer"
                  >
                    Confirm Wipe
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmReset(false)}
                    className="min-h-[40px] px-3 rounded-lg border border-[var(--border)] text-xs font-semibold cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
