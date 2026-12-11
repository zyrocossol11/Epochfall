import { validateImportedState } from '../game/engine';
import type { EmpireState, LeaderboardRecord, UserPreferences } from '../game/types';

const SAVE_KEY = 'epochfall_save_v1';
const PREFS_KEY = 'epochfall_prefs_v1';
const LB_CACHE_KEY = 'epochfall_lb_cache_v1';

export const DEFAULT_PREFS: UserPreferences = {
  theme: 'system',
  musicEnabled: true,
  musicVolume: 0.3,
  sfxEnabled: true,
  sfxVolume: 0.58,
  notificationsEnabled: false,
  stepMode: 1,
  collapsedSections: {},
  mobileNavHidden: false,
  hapticsEnabled: true,
  swipeNavEnabled: true,
  workerPreset: 'balanced',
};

export function hasLocalSave(): boolean {
  try {
    return Boolean(localStorage.getItem(SAVE_KEY));
  } catch {
    return false;
  }
}

export function loadLocalState(nowMs: number = Date.now()): EmpireState | null {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return validateImportedState(parsed, nowMs);
  } catch {
    return null;
  }
}

export function saveLocalState(state: EmpireState): void {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota restrictions gracefully
  }
}

export function clearLocalState(): void {
  try {
    localStorage.removeItem(SAVE_KEY);
  } catch {
    // Ignore
  }
}

export function loadPreferences(): UserPreferences {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (!raw) return DEFAULT_PREFS;
    const p = JSON.parse(raw) as Partial<UserPreferences>;
    return {
      theme: p.theme === 'light' || p.theme === 'dark' || p.theme === 'system' ? p.theme : 'system',
      musicEnabled: typeof p.musicEnabled === 'boolean' ? p.musicEnabled : DEFAULT_PREFS.musicEnabled,
      musicVolume: typeof p.musicVolume === 'number' ? Math.min(1, Math.max(0, p.musicVolume)) : DEFAULT_PREFS.musicVolume,
      sfxEnabled: typeof p.sfxEnabled === 'boolean' ? p.sfxEnabled : DEFAULT_PREFS.sfxEnabled,
      sfxVolume: typeof p.sfxVolume === 'number' ? Math.min(1, Math.max(0, p.sfxVolume)) : DEFAULT_PREFS.sfxVolume,
      notificationsEnabled: typeof p.notificationsEnabled === 'boolean' ? p.notificationsEnabled : false,
      stepMode: p.stepMode === 1 || p.stepMode === 10 || p.stepMode === 'max' ? p.stepMode : 1,
      collapsedSections:
        p.collapsedSections && typeof p.collapsedSections === 'object' && !Array.isArray(p.collapsedSections)
          ? Object.fromEntries(
              Object.entries(p.collapsedSections)
                .filter(([k, v]) => typeof k === 'string' && typeof v === 'boolean')
                .slice(0, 64)
            )
          : {},
      mobileNavHidden: typeof p.mobileNavHidden === 'boolean' ? p.mobileNavHidden : false,
      hapticsEnabled: typeof p.hapticsEnabled === 'boolean' ? p.hapticsEnabled : true,
      swipeNavEnabled: typeof p.swipeNavEnabled === 'boolean' ? p.swipeNavEnabled : true,
      workerPreset:
        p.workerPreset === 'balanced' ||
        p.workerPreset === 'winter' ||
        p.workerPreset === 'war' ||
        p.workerPreset === 'purge' ||
        p.workerPreset === 'scholar'
          ? p.workerPreset
          : 'balanced',
    };
  } catch {
    return DEFAULT_PREFS;
  }
}

export function savePreferences(prefs: UserPreferences): void {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore
  }
}

export function loadCachedLeaderboard(): LeaderboardRecord[] {
  try {
    const raw = localStorage.getItem(LB_CACHE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.slice(0, 50) : [];
  } catch {
    return [];
  }
}

export function saveCachedLeaderboard(rows: LeaderboardRecord[]): void {
  try {
    localStorage.setItem(LB_CACHE_KEY, JSON.stringify(rows.slice(0, 50)));
  } catch {
    // Ignore
  }
}
