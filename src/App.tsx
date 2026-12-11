import type { User } from 'firebase/auth';
import { BookOpen, Castle, ChevronDown, ChevronUp, Handshake, Swords, Trophy } from 'lucide-react';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CampaignView } from './components/CampaignView';
import { CrisisAlertStrip } from './components/CrisisAlertStrip';
import { DiplomacyView } from './components/DiplomacyView';
import { EmpireView } from './components/EmpireView';
import { ErrorBoundary } from './components/ErrorBoundary';
import {
  CycleFallModal,
  DilemmaModal,
  PauseModal,
  SaveConflictModal,
  VictoryModal,
  WelcomeBackModal,
} from './components/GameModals';
import { RankingsView } from './components/RankingsView';
import { ResearchView } from './components/ResearchView';
import { ResourceLedger } from './components/ResourceLedger';
import { SettingsDrawer } from './components/SettingsDrawer';
import type { SettlementCanvasHandle } from './components/SettlementCanvas';
import { TitleScreen } from './components/TitleScreen';
import { audioEngine } from './game/audio';
import {
  acceptCaravan,
  applyOfflineProgress,
  applyWorkerPreset,
  ascendEmpire,
  assignJob,
  buryCorpses,
  buyBuilding,
  buyPyreUpgrade,
  buyShopUpgrade,
  canAfford,
  claimAchievement,
  claimDailyChallenge,
  createInitialState,
  defendRaidBehindWalls,
  diplomacyGift,
  dismissMigratedNotice,
  drinkCrimsonFlask,
  executeCycleFall,
  gatherResource,
  getHighestUnlockedStage,
  getJobSlotCap,
  getRates,
  payRaidTribute,
  recruitCitizen,
  recruitUnit,
  renameEmpire,
  resolveDilemmaChoice,
  retreatBattle,
  setBattleStance,
  setTaxMode,
  signTreaty,
  spendCost,
  startBattle,
  startRaidBattle,
  stepBattle,
  stepSimulation,
  toggleBattlePause,
  toggleBattleSlowMo,
  toggleHearth,
  toggleNextTorment,
  toggleRelicEquip,
  triggerDeflect,
  triggerPowerUp,
  triggerRiposte,
  unlockTech,
  useRecallBell,
  validateImportedState,
  type ShopItemId,
} from './game/engine';
import { triggerHaptic } from './game/haptics';
import type {
  ActiveBattle,
  AfkReport,
  BasicResourceKey,
  BuildingId,
  CombatStance,
  EmpireState,
  EmpireSubTab,
  FactionId,
  JobId,
  LeaderboardCategory,
  LeaderboardRecord,
  PowerUpId,
  PyreUpgradeId,
  SaveConflict,
  ScreenMode,
  SparklineMap,
  TabId,
  TaxMode,
  ToastMessage,
  TormentSealId,
  TreatyType,
  UnitId,
  UserPreferences,
  WorkerPresetId,
} from './game/types';
import { useOnlineStatus } from './hooks/usePWAInstall';
import {
  fetchLeaderboard,
  formatAuthError,
  isQuotaError,
  loadCloudEmpire,
  saveCloudEmpire,
  signInWithGoogle,
  signOutAccount,
  submitLeaderboardScore,
  subscribeToAuth,
} from './services/firebase';
import {
  clearLocalState,
  hasLocalSave,
  loadCachedLeaderboard,
  loadLocalState,
  loadPreferences,
  saveCachedLeaderboard,
  saveLocalState,
  savePreferences,
} from './services/storage';

const NAV_TABS: Array<{ id: TabId; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'empire', label: 'Empire', icon: Castle },
  { id: 'research', label: 'Research', icon: BookOpen },
  { id: 'diplomacy', label: 'Diplomacy', icon: Handshake },
  { id: 'campaign', label: 'Campaign', icon: Swords },
  { id: 'rankings', label: 'Rankings', icon: Trophy },
];

const STANCE_CYCLE: CombatStance[] = ['bulwark', 'flank', 'breaker'];

function initSparklines(st: EmpireState): SparklineMap {
  return {
    food: [st.resources.food],
    wood: [st.resources.wood],
    stone: [st.resources.stone],
    gold: [st.resources.gold],
    knowledge: [st.resources.knowledge],
    population: [st.population],
  };
}

function shouldIgnoreSwipeTarget(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  if (target.closest('[data-no-swipe="true"], input, textarea, select, [role="slider"]')) return true;
  let el: Element | null = target;
  while (el && el !== document.body) {
    if (el.classList.contains('overflow-x-auto') && el.scrollWidth > el.clientWidth + 2) {
      return true;
    }
    el = el.parentElement;
  }
  return false;
}

function EpochfallApp() {
  const autostart =
    typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('autostart') === '1';

  const initialLoaded = useMemo(() => loadLocalState(Date.now()), []);
  const [hasSave, setHasSave] = useState<boolean>(() => Boolean(initialLoaded) || hasLocalSave());
  const [screen, setScreen] = useState<ScreenMode>(autostart ? 'playing' : 'title');
  const [activeTab, setActiveTab] = useState<TabId>('empire');
  const [empireSubTab, setEmpireSubTab] = useState<EmpireSubTab>('manage');
  const [prefs, setPrefs] = useState<UserPreferences>(() => loadPreferences());
  const [empire, setEmpire] = useState<EmpireState>(() => initialLoaded ?? createInitialState(Date.now()));
  const [battle, setBattle] = useState<ActiveBattle | null>(null);
  const [selectedStageIndex, setSelectedStageIndex] = useState<number>(() =>
    getHighestUnlockedStage(initialLoaded ?? createInitialState(Date.now()))
  );
  const [sparklines, setSparklines] = useState<SparklineMap>(() => initSparklines(empire));
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [dilemmaOpen, setDilemmaOpen] = useState(false);
  const [showCycleFallModal, setShowCycleFallModal] = useState(false);
  const [afkReport, setAfkReport] = useState<AfkReport | null>(null);
  const [saveConflict, setSaveConflict] = useState<SaveConflict | null>(null);
  const [showVictoryModal, setShowVictoryModal] = useState(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  // Firebase Auth & Leaderboard state
  const isOnline = useOnlineStatus();
  const [user, setUser] = useState<User | null>(null);
  const [signingIn, setSigningIn] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<number | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [lbCategory, setLbCategory] = useState<LeaderboardCategory>('empirePower');
  const [lbRows, setLbRows] = useState<LeaderboardRecord[]>(() => loadCachedLeaderboard());
  const [lbLoading, setLbLoading] = useState(false);
  const [lbError, setLbError] = useState<string | null>(null);
  const [lbFromCache, setLbFromCache] = useState(false);
  const [submittingScore, setSubmittingScore] = useState(false);

  // Refs for decoupled simulation loop & touch gestures
  const stateRef = useRef<EmpireState>(empire);
  const battleRef = useRef<ActiveBattle | null>(battle);
  const screenRef = useRef<ScreenMode>(screen);
  const prefsRef = useRef<UserPreferences>(prefs);
  const activeTabRef = useRef<TabId>(activeTab);
  const showCycleFallRef = useRef<boolean>(showCycleFallModal);
  const settlementCanvasRef = useRef<SettlementCanvasHandle | null>(null);
  const accumRef = useRef({ starve: 0, immigrate: 0, plague: 0, goldFrac: 0 });
  const lastCloudHashRef = useRef<string>('');
  const lastCloudSyncRef = useRef<number>(0);
  const swipeStartRef = useRef<{ x: number; y: number; time: number } | null>(null);

  screenRef.current = screen;
  prefsRef.current = prefs;
  activeTabRef.current = activeTab;
  showCycleFallRef.current = showCycleFallModal;

  const pushToast = useCallback((text: string, tone: ToastMessage['tone'] = 'neutral') => {
    const id = `t_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`;
    setToasts((prev) => {
      if (prev.some((t) => t.text === text)) return prev;
      return [{ id, text, tone, createdAt: Date.now() }, ...prev].slice(0, 3);
    });
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3800);
  }, []);

  const maybeNotify = useCallback((title: string, body: string) => {
    if (!prefsRef.current.notificationsEnabled) return;
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    if (Notification.permission === 'granted' && document.hidden) {
      try {
        new Notification(title, { body, icon: '/pwa-192x192.png' });
      } catch {
        // Ignore browser notification errors in restricted iframes
      }
    }
  }, []);

  // Sync document.body.dataset.state immediately
  useEffect(() => {
    document.body.dataset.state = showVictoryModal || showCycleFallModal ? 'gameover' : screen;
    audioEngine.setPaused(screen === 'paused');
  }, [screen, showCycleFallModal, showVictoryModal]);

  // Apply dual theme synced with prefers-color-scheme when set to 'system'
  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const apply = () => {
      const dark = prefs.theme === 'dark' || (prefs.theme === 'system' && mq.matches);
      document.documentElement.classList.toggle('dark', dark);
    };
    apply();
    mq.addEventListener('change', apply);
    return () => mq.removeEventListener('change', apply);
  }, [prefs.theme]);

  // Configure Web Audio engine and save prefs
  useEffect(() => {
    audioEngine.configure(prefs);
    savePreferences(prefs);
  }, [prefs]);

  useEffect(() => {
    audioEngine.setMode(battle?.outcome === 'ongoing' ? (battle.isBoss || battle.isGatekeeper ? 'boss' : 'battle') : 'calm');
  }, [battle?.outcome, battle?.isBoss, battle?.isGatekeeper]);

  useEffect(() => {
    audioEngine.setAtmosphere({
      doom: empire.doom,
      blizzard: empire.crucible.blizzardActive,
      winter: empire.crucible.season === 'ashWinter',
    });
  }, [empire.doom, empire.crucible.blizzardActive, empire.crucible.season]);

  // Register VitePWA SW gently in supporting browsers
  useEffect(() => {
    import('virtual:pwa-register')
      .then(({ registerSW }) => registerSW({ immediate: true }))
      .catch(() => {});
  }, []);

  // Autostart AFK check when resuming via query param
  useEffect(() => {
    if (autostart && initialLoaded) {
      const { state: caught, report } = applyOfflineProgress(initialLoaded, Date.now());
      stateRef.current = caught;
      setEmpire(caught);
      if (report) setAfkReport(report);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const syncToCloud = useCallback(
    async (force = false, explicitUser?: User | null) => {
      const activeUser = explicitUser ?? user;
      if (!activeUser || !isOnline) return;
      const now = Date.now();
      if (!force && now - lastCloudSyncRef.current < 60_000) return;
      const st = stateRef.current;
      const hash = `${st.empireName}|${st.epoch}|${Math.floor(st.resources.gold)}|${st.population}|${st.techs.length}|${st.clearedStages.length}|${st.totalClicks}|${st.crucible.oathstones}|${st.crucible.year}|${st.crucible.season}`;
      if (!force && hash === lastCloudHashRef.current) return;

      setSyncing(true);
      setSyncError(null);
      try {
        const power = getRates(st, now).empirePower;
        await saveCloudEmpire(activeUser.uid, st, power);
        lastCloudHashRef.current = hash;
        lastCloudSyncRef.current = now;
        setLastSyncedAt(now);
        if (force) pushToast('Empire synced to cloud.', 'good');
      } catch (err) {
        const msg = isQuotaError(err)
          ? 'Cloud daily quota reached (resets midnight Pacific). Local saving continues.'
          : 'Could not sync to cloud right now. Local saving continues.';
        setSyncError(msg);
        if (force) pushToast(msg, 'warn');
      } finally {
        setSyncing(false);
      }
    },
    [isOnline, pushToast, user]
  );

  // Firebase Auth listener
  useEffect(() => {
    const unsub = subscribeToAuth((nextUser) => {
      setUser(nextUser);
    });
    return unsub;
  }, []);

  const loadRankings = useCallback(
    async (cat: LeaderboardCategory) => {
      if (!isOnline) {
        setLbRows(loadCachedLeaderboard());
        setLbFromCache(true);
        setLbError(null);
        return;
      }
      setLbLoading(true);
      setLbError(null);
      try {
        const rows = await fetchLeaderboard(cat);
        setLbRows(rows);
        setLbFromCache(false);
        if (cat === 'empirePower') saveCachedLeaderboard(rows);
      } catch (err) {
        const cached = loadCachedLeaderboard();
        if (cached.length > 0) {
          setLbRows(cached);
          setLbFromCache(true);
        }
        setLbError(
          isQuotaError(err)
            ? 'Daily Firestore read quota reached (resets midnight Pacific).'
            : 'Unable to reach global rankings right now.'
        );
      } finally {
        setLbLoading(false);
      }
    },
    [isOnline]
  );

  useEffect(() => {
    if (screen === 'playing' && activeTab === 'rankings') {
      void loadRankings(lbCategory);
    }
  }, [activeTab, lbCategory, loadRankings, screen]);

  const handleSignIn = useCallback(async () => {
    if (!isOnline) {
      pushToast('Connect to the internet to sign in with Google.', 'warn');
      return;
    }
    setSigningIn(true);
    setSyncError(null);
    try {
      const signedUser = await signInWithGoogle();
      setUser(signedUser);
      pushToast(`Signed in as ${signedUser.displayName ?? 'Commander'}.`, 'good');
      try {
        const cloud = await loadCloudEmpire(signedUser.uid);
        const local = stateRef.current;
        const localPower = getRates(local).empirePower;
        if (cloud && Math.abs(cloud.clientSavedAt - local.lastActiveAt) > 15_000 && hasLocalSave()) {
          setSaveConflict({
            localSavedAt: local.lastActiveAt,
            cloudSavedAt: cloud.clientSavedAt,
            localEpoch: local.epoch,
            cloudEpoch: cloud.epoch,
            localPower,
            cloudPower: cloud.empirePower,
            cloudEmpireName: cloud.empireName,
            cloudState: cloud.state,
          });
        } else if (cloud && !hasLocalSave()) {
          stateRef.current = cloud.state;
          setEmpire(cloud.state);
          saveLocalState(cloud.state);
          setHasSave(true);
        } else {
          await syncToCloud(true, signedUser);
        }
      } catch {
        setSyncError('Signed in, but cloud save check failed.');
      }
    } catch (err) {
      console.error('Google sign-in failed:', err);
      const msg = formatAuthError(err);
      setSyncError(msg);
      pushToast(msg, 'warn');
    } finally {
      setSigningIn(false);
    }
  }, [isOnline, pushToast, syncToCloud]);

  const handleSignOut = useCallback(async () => {
    await signOutAccount();
    setUser(null);
    setLastSyncedAt(null);
    pushToast('Signed out. Local saving remains active.', 'neutral');
  }, [pushToast]);

  const handleSubmitScore = useCallback(async () => {
    if (!user) {
      await handleSignIn();
      return;
    }
    if (!isOnline) {
      pushToast('Reconnect online to submit your leaderboard score.', 'warn');
      return;
    }
    setSubmittingScore(true);
    try {
      const st = stateRef.current;
      const power = getRates(st).empirePower;
      await submitLeaderboardScore(user, st, power);
      pushToast('Leaderboard score submitted.', 'good');
      void loadRankings(lbCategory);
    } catch (err) {
      pushToast(
        isQuotaError(err) ? 'Daily Firestore write quota reached.' : 'Could not submit score right now.',
        'warn'
      );
    } finally {
      setSubmittingScore(false);
    }
  }, [handleSignIn, isOnline, lbCategory, loadRankings, pushToast, user]);

  // Fixed-timestep simulation loop decoupled from React renders
  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    let hudTimer = 0;
    let saveTimer = 0;
    let sparkTimer = 0;
    let cloudTimer = 0;

    const frame = (now: number) => {
      const rawDt = Math.min(0.05, Math.max(0, (now - last) / 1000));
      last = now;

      if (screenRef.current === 'playing' && !showCycleFallRef.current) {
        const wallNow = Date.now();
        let nextSt = stateRef.current;
        const inOngoingBattle = battleRef.current?.outcome === 'ongoing';
        const simRes = stepSimulation(nextSt, rawDt, wallNow, accumRef.current, inOngoingBattle);
        nextSt = simRes.state;
        const hapticsOn = prefsRef.current.hapticsEnabled;

        for (const ev of simRes.events) {
          if (ev.type === 'achievement') {
            audioEngine.playTech();
            pushToast(ev.label ?? 'Achievement unlocked!', 'good');
          } else if (ev.type === 'famine') {
            pushToast(ev.label ?? 'Starvation warning!', 'danger');
            maybeNotify('Epochfall — Famine', 'Food ran dry in your settlement.');
          } else if (ev.type === 'caravan') {
            pushToast(ev.label ?? 'A caravan has arrived.', 'neutral');
          } else if (ev.type === 'doomAwaken') {
            audioEngine.playTelegraph();
            pushToast(ev.label ?? 'Jörmun-Kael has awakened!', 'danger');
            maybeNotify('Epochfall — Doom Clock', 'The Ancient World-Eater awaits in Campaign.');
          } else if (ev.type === 'raidHorn') {
            audioEngine.playRaidHorn();
            triggerHaptic('horn', hapticsOn);
            pushToast(ev.label ?? 'Raid horn echoes beyond the walls!', ev.tone ?? 'warn');
            maybeNotify('Epochfall — Incoming Raid', ev.label ?? 'Raiders march on your gates.');
          } else if (ev.type === 'raidBreach') {
            audioEngine.playDefeat();
            triggerHaptic('guardBreak', hapticsOn);
            pushToast(ev.label ?? 'Raiders breached the settlement!', 'danger');
          } else if (ev.type === 'dilemma') {
            audioEngine.playBell();
            pushToast(ev.label ?? 'A Council Dispatch awaits your decree.', 'warn');
          } else if (ev.type === 'season') {
            pushToast(ev.label ?? 'The season has turned.', ev.tone ?? 'neutral');
          } else if (ev.type === 'cycleFall') {
            audioEngine.playDefeat();
            triggerHaptic('guardBreak', hapticsOn);
            showCycleFallRef.current = true;
            setShowCycleFallModal(true);
            saveLocalState(nextSt);
          } else if (ev.type === 'blightSurge') {
            pushToast(ev.label ?? 'Blight spreads through the lower quarter.', 'danger');
          }
        }

        let nextBt = battleRef.current;
        if (nextBt) {
          const btRes = stepBattle(nextSt, nextBt, rawDt, wallNow);
          nextSt = btRes.state;
          nextBt = btRes.battle;
          for (const ev of btRes.events) {
            if (ev.type === 'telegraph') audioEngine.playTelegraph();
            else if (ev.type === 'parry') {
              audioEngine.playParry();
              triggerHaptic('parry', hapticsOn);
            } else if (ev.type === 'guardBreak') {
              audioEngine.playGuardBreak();
              triggerHaptic('guardBreak', hapticsOn);
              if (ev.label) pushToast(ev.label, ev.tone ?? 'warn');
            } else if (ev.type === 'block') {
              audioEngine.playGuardHit();
              triggerHaptic('hit', hapticsOn);
            } else if (ev.type === 'hitPlayer') {
              audioEngine.playHitPlayer();
              triggerHaptic('hit', hapticsOn);
            } else if (ev.type === 'rout' || ev.type === 'stalwart') {
              if (ev.label) pushToast(ev.label, ev.tone ?? 'neutral');
            } else if (ev.type === 'phase') {
              audioEngine.playRaidHorn();
              triggerHaptic('horn', hapticsOn);
              pushToast(ev.label ?? 'Boss phase shift!', 'warn');
            } else if (ev.type === 'bloodstainDrop') {
              audioEngine.playBell();
              if (ev.label) pushToast(ev.label, 'danger');
            } else if (ev.type === 'bloodstainRecover') {
              audioEngine.playBell();
              triggerHaptic('bell', hapticsOn);
              if (ev.label) pushToast(ev.label, 'good');
            } else if (ev.type === 'victory') {
              audioEngine.playVictory();
              triggerHaptic('riposte', hapticsOn);
              pushToast(ev.label ?? 'Foe felled!', 'good');
              saveLocalState(nextSt);
              void syncToCloud(false);
            } else if (ev.type === 'bossVictory') {
              audioEngine.playVictory();
              triggerHaptic('riposte', hapticsOn);
              saveLocalState(nextSt);
              setShowVictoryModal(true);
              void syncToCloud(true);
            } else if (ev.type === 'defeat') {
              audioEngine.playDefeat();
              triggerHaptic('guardBreak', hapticsOn);
              pushToast(ev.label ?? 'Host shattered.', 'danger');
              saveLocalState(nextSt);
            }
          }
          battleRef.current = nextBt;
        }

        stateRef.current = nextSt;
        hudTimer += rawDt;
        const hudInterval = nextBt ? 0.08 : 0.25;
        if (hudTimer >= hudInterval || simRes.events.length > 0) {
          hudTimer = 0;
          setEmpire(nextSt);
          setBattle(nextBt);
          setNowMs(wallNow);
        }

        sparkTimer += rawDt;
        if (sparkTimer >= 1.5) {
          sparkTimer = 0;
          setSparklines((prev) => ({
            food: [...prev.food.slice(-17), nextSt.resources.food],
            wood: [...prev.wood.slice(-17), nextSt.resources.wood],
            stone: [...prev.stone.slice(-17), nextSt.resources.stone],
            gold: [...prev.gold.slice(-17), nextSt.resources.gold],
            knowledge: [...prev.knowledge.slice(-17), nextSt.resources.knowledge],
            population: [...prev.population.slice(-17), nextSt.population],
          }));
        }

        saveTimer += rawDt;
        if (saveTimer >= 4) {
          saveTimer = 0;
          saveLocalState(nextSt);
        }

        cloudTimer += rawDt;
        if (cloudTimer >= 65) {
          cloudTimer = 0;
          void syncToCloud(false);
        }
      }

      raf = window.requestAnimationFrame(frame);
    };

    raf = window.requestAnimationFrame(frame);
    const flush = () => {
      if (screenRef.current === 'playing') saveLocalState(stateRef.current);
    };
    window.addEventListener('beforeunload', flush);
    window.addEventListener('blur', flush);
    document.addEventListener('visibilitychange', flush);

    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener('beforeunload', flush);
      window.removeEventListener('blur', flush);
      document.removeEventListener('visibilitychange', flush);
    };
  }, [maybeNotify, pushToast, syncToCloud]);

  const commitState = useCallback((next: EmpireState, immediateSave = false) => {
    stateRef.current = next;
    setEmpire(next);
    if (immediateSave) {
      saveLocalState(next);
      setHasSave(true);
    }
  }, []);

  const handleToggleSection = useCallback((id: string) => {
    setPrefs((p) => ({
      ...p,
      collapsedSections: {
        ...p.collapsedSections,
        [id]: !p.collapsedSections[id],
      },
    }));
  }, []);

  const handleExpandAllSections = useCallback(() => {
    setPrefs((p) => ({ ...p, collapsedSections: {}, mobileNavHidden: false }));
    pushToast('All sections expanded.', 'neutral');
  }, [pushToast]);

  const handleStart = useCallback(
    (continueExisting: boolean) => {
      audioEngine.unlock();
      const now = Date.now();
      document.body.dataset.state = 'playing';
      if (continueExisting) {
        const loaded = loadLocalState(now) ?? stateRef.current;
        const { state: caught, report } = applyOfflineProgress(loaded, now);
        commitState(caught, true);
        setSelectedStageIndex(getHighestUnlockedStage(caught));
        if (report) setAfkReport(report);
      } else {
        const fresh = createInitialState(now);
        commitState(fresh, true);
        setSparklines(initSparklines(fresh));
        setBattle(null);
        battleRef.current = null;
        setSelectedStageIndex(0);
        setAfkReport(null);
        setShowVictoryModal(false);
        setShowCycleFallModal(false);
        setDilemmaOpen(false);
      }
      setScreen('playing');
    },
    [commitState]
  );

  const handleGather = useCallback(
    (kind: BasicResourceKey) => {
      audioEngine.unlock();
      const res = gatherResource(stateRef.current, kind, Date.now());
      if (res.full) {
        settlementCanvasRef.current?.spawnPopup('Full', '#FCD34D', kind);
        return;
      }
      commitState(res.state);
      audioEngine.playGather(res.crit);
      triggerHaptic('tap', prefsRef.current.hapticsEnabled);
      const label = `${res.crit ? 'Crit ' : ''}+${res.gained} ${kind[0].toUpperCase()}${kind.slice(1)}`;
      settlementCanvasRef.current?.spawnPopup(label, res.crit ? '#FDE047' : '#F8FAFC', kind);
      if (res.byproduct) {
        settlementCanvasRef.current?.spawnPopup(`+${res.byproduct.amount} ${res.byproduct.key}`, '#6EE7B7', 'center');
      }
    },
    [commitState]
  );

  const handleBuyBuilding = useCallback(
    (id: BuildingId) => {
      audioEngine.unlock();
      const res = buyBuilding(stateRef.current, id, prefsRef.current.stepMode, Date.now());
      if (res.bought > 0) {
        commitState(res.state, true);
        audioEngine.playBuild();
        triggerHaptic('tap', prefsRef.current.hapticsEnabled);
      }
    },
    [commitState]
  );

  const handleRecruitCitizen = useCallback(() => {
    audioEngine.unlock();
    const res = recruitCitizen(stateRef.current, prefsRef.current.stepMode);
    if (res.recruited > 0) {
      commitState(res.state, true);
      audioEngine.playBuild();
      triggerHaptic('tap', prefsRef.current.hapticsEnabled);
    }
  }, [commitState]);

  const handleAssignJob = useCallback(
    (id: JobId, delta: number) => {
      commitState(assignJob(stateRef.current, id, delta));
    },
    [commitState]
  );

  const handleApplyWorkerPreset = useCallback(
    (preset: WorkerPresetId) => {
      audioEngine.unlock();
      const next = applyWorkerPreset(stateRef.current, preset, getJobSlotCap);
      commitState(next, true);
      setPrefs((p) => ({ ...p, workerPreset: preset }));
      audioEngine.playStance();
      triggerHaptic('tap', prefsRef.current.hapticsEnabled);
      pushToast(`Workforce shifted to ${preset} preset.`, 'neutral');
    },
    [commitState, pushToast]
  );

  const handleToggleHearth = useCallback(() => {
    audioEngine.unlock();
    const next = toggleHearth(stateRef.current);
    commitState(next, true);
    audioEngine.playBuild();
    triggerHaptic('tap', prefsRef.current.hapticsEnabled);
    pushToast(next.crucible.hearthLit ? 'Central Hearth lit.' : 'Central Hearth banked to save Wood.', 'neutral');
  }, [commitState, pushToast]);

  const handleBuyPyreUpgrade = useCallback(
    (id: PyreUpgradeId) => {
      audioEngine.unlock();
      const res = buyPyreUpgrade(stateRef.current, id);
      if (res.ok) {
        commitState(res.state, true);
        audioEngine.playTech();
        triggerHaptic('bell', prefsRef.current.hapticsEnabled);
        pushToast('Ashen Pyre vow kindled.', 'good');
      } else if (res.reason) {
        pushToast(res.reason, 'warn');
      }
    },
    [commitState, pushToast]
  );

  const handleToggleRelicEquip = useCallback(
    (relicId: string) => {
      audioEngine.unlock();
      const res = toggleRelicEquip(stateRef.current, relicId);
      if (res.ok) {
        commitState(res.state, true);
        audioEngine.playStance();
        triggerHaptic('stance', prefsRef.current.hapticsEnabled);
      } else if (res.reason) {
        pushToast(res.reason, 'warn');
      }
    },
    [commitState, pushToast]
  );

  const handleToggleNextTorment = useCallback(
    (id: TormentSealId) => {
      audioEngine.unlock();
      commitState(toggleNextTorment(stateRef.current, id), true);
      audioEngine.playStance();
    },
    [commitState]
  );

  const handleUseRecallBell = useCallback(() => {
    audioEngine.unlock();
    const res = useRecallBell(stateRef.current, Date.now());
    if (res.ok) {
      commitState(res.state, true);
      audioEngine.playBell();
      triggerHaptic('bell', prefsRef.current.hapticsEnabled);
      pushToast('Bloodstain wealth reclaimed by Recall Bell.', 'good');
    } else if (res.reason) {
      pushToast(res.reason, 'warn');
    }
  }, [commitState, pushToast]);

  const handleResolveDilemma = useCallback(
    (choiceId: string) => {
      audioEngine.unlock();
      const now = Date.now();
      const housingCap = getRates(stateRef.current, now).housingCap;
      const res = resolveDilemmaChoice(stateRef.current, choiceId, now, canAfford, spendCost, housingCap);
      if (res.ok) {
        commitState(res.state, true);
        setDilemmaOpen(false);
        audioEngine.playTech();
        triggerHaptic('bell', prefsRef.current.hapticsEnabled);
        pushToast(
          res.grantedRelic ? `Decree enacted · Relic claimed!` : 'Council decree enacted.',
          'good'
        );
      } else if (res.reason) {
        pushToast(res.reason, 'warn');
      }
    },
    [commitState, pushToast]
  );

  const handleSallyForthRaid = useCallback(() => {
    audioEngine.unlock();
    const res = startRaidBattle(stateRef.current, Date.now());
    if (res.battle) {
      battleRef.current = res.battle;
      setBattle(res.battle);
      audioEngine.playRaidHorn();
      triggerHaptic('horn', prefsRef.current.hapticsEnabled);
    } else if (res.reason) {
      pushToast(res.reason, 'warn');
    }
  }, [pushToast]);

  const handlePayRaidTribute = useCallback(() => {
    audioEngine.unlock();
    const res = payRaidTribute(stateRef.current, Date.now());
    if (res.ok) {
      commitState(res.state, true);
      audioEngine.playBuild();
      pushToast('Danegeld paid — the warband withdraws.', 'neutral');
    } else if (res.reason) {
      pushToast(res.reason, 'warn');
    }
  }, [commitState, pushToast]);

  const handleHoldBehindWalls = useCallback(() => {
    audioEngine.unlock();
    const now = Date.now();
    const curRates = getRates(stateRef.current, now);
    const res = defendRaidBehindWalls(stateRef.current, curRates, now);
    commitState(res.state, true);
    if (res.won) {
      audioEngine.playVictory();
      triggerHaptic('riposte', prefsRef.current.hapticsEnabled);
      pushToast(res.summary, 'good');
    } else {
      audioEngine.playDefeat();
      triggerHaptic('guardBreak', prefsRef.current.hapticsEnabled);
      pushToast(res.summary, 'danger');
    }
  }, [commitState, pushToast]);

  const handleSetStance = useCallback((stance: CombatStance) => {
    const bt = battleRef.current;
    if (!bt || bt.outcome !== 'ongoing') return;
    audioEngine.unlock();
    const res = setBattleStance(bt, stance);
    if (res.changed) {
      battleRef.current = res.battle;
      setBattle(res.battle);
      audioEngine.playStance();
      triggerHaptic('stance', prefsRef.current.hapticsEnabled);
    }
  }, []);

  const handleDeflect = useCallback(() => {
    const bt = battleRef.current;
    if (!bt || bt.outcome !== 'ongoing') return;
    audioEngine.unlock();
    const res = triggerDeflect(stateRef.current, bt, Date.now());
    if (res.fired) {
      battleRef.current = res.battle;
      setBattle(res.battle);
      audioEngine.playStance();
      triggerHaptic('tap', prefsRef.current.hapticsEnabled);
    } else if (res.reason) {
      pushToast(res.reason, 'warn');
    }
  }, [pushToast]);

  const handleRiposte = useCallback(() => {
    const bt = battleRef.current;
    if (!bt || bt.outcome !== 'ongoing') return;
    audioEngine.unlock();
    const res = triggerRiposte(stateRef.current, bt, Date.now());
    if (res.fired) {
      commitState(res.state, res.recoveredBloodstain);
      battleRef.current = res.battle;
      setBattle(res.battle);
      audioEngine.playRiposte();
      triggerHaptic('riposte', prefsRef.current.hapticsEnabled);
      if (res.recoveredBloodstain) {
        pushToast('Bloodstain wealth reclaimed via Riposte!', 'good');
      }
    }
  }, [commitState, pushToast]);

  const handleDrinkFlask = useCallback(() => {
    const bt = battleRef.current;
    if (!bt || bt.outcome !== 'ongoing') return;
    audioEngine.unlock();
    const res = drinkCrimsonFlask(stateRef.current, bt, Date.now());
    if (res.fired) {
      battleRef.current = res.battle;
      setBattle(res.battle);
      audioEngine.playFlask();
      triggerHaptic('flask', prefsRef.current.hapticsEnabled);
    } else if (res.reason) {
      pushToast(res.reason, 'warn');
    }
  }, [pushToast]);

  const handleToggleBattlePause = useCallback(() => {
    const bt = battleRef.current;
    if (!bt || bt.outcome !== 'ongoing') return;
    const next = toggleBattlePause(bt);
    battleRef.current = next;
    setBattle(next);
  }, []);

  const handleToggleBattleSlowMo = useCallback(() => {
    const bt = battleRef.current;
    if (!bt || bt.outcome !== 'ongoing') return;
    const next = toggleBattleSlowMo(bt);
    if (next !== bt) {
      battleRef.current = next;
      setBattle(next);
      triggerHaptic('tap', prefsRef.current.hapticsEnabled);
    }
  }, []);

  const handleUnlockTech = useCallback(
    (techId: string) => {
      audioEngine.unlock();
      const res = unlockTech(stateRef.current, techId, Date.now());
      if (res.ok) {
        commitState(res.state, true);
        audioEngine.playTech();
        if (res.epochAdvanced) {
          pushToast(`Advanced to Epoch ${res.epochAdvanced}!`, 'good');
          void syncToCloud(false);
        }
      }
    },
    [commitState, pushToast, syncToCloud]
  );

  const handlePowerUp = useCallback(
    (id: PowerUpId) => {
      const bt = battleRef.current;
      if (!bt || bt.outcome !== 'ongoing') return;
      audioEngine.unlock();
      const res = triggerPowerUp(stateRef.current, bt, id, Date.now());
      if (res.fired) {
        commitState(res.state);
        battleRef.current = res.battle;
        setBattle(res.battle);
        audioEngine.playPowerUp(id);
        triggerHaptic('tap', prefsRef.current.hapticsEnabled);
      } else if (res.reason) {
        pushToast(res.reason, 'warn');
      }
    },
    [commitState, pushToast]
  );

  // Keyboard bindings during active play
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (screenRef.current === 'title') return;
      const key = e.key.toLowerCase();

      if (e.key === 'Escape') {
        if (settingsOpen) {
          setSettingsOpen(false);
          return;
        }
        if (dilemmaOpen) {
          setDilemmaOpen(false);
          return;
        }
        if (showVictoryModal || showCycleFallModal || afkReport || saveConflict) return;
        e.preventDefault();
        setScreen((prev) => (prev === 'paused' ? 'playing' : 'paused'));
        return;
      }

      if (key === 'p' && !e.repeat) {
        if (settingsOpen || dilemmaOpen || showVictoryModal || showCycleFallModal || afkReport || saveConflict) return;
        e.preventDefault();
        if (battleRef.current?.outcome === 'ongoing' && screenRef.current === 'playing') {
          handleToggleBattlePause();
        } else {
          setScreen((prev) => (prev === 'paused' ? 'playing' : 'paused'));
        }
        return;
      }

      if (screenRef.current !== 'playing' || settingsOpen || dilemmaOpen || showCycleFallModal) return;

      const bt = battleRef.current;
      if (bt?.outcome === 'ongoing' && !e.repeat) {
        if (e.key === ' ') {
          e.preventDefault();
          if (bt.riposteReady) handleRiposte();
          else handleDeflect();
          return;
        }
        if (key === 'f') {
          e.preventDefault();
          handleDrinkFlask();
          return;
        }
        if (key === 't') {
          e.preventDefault();
          handleToggleBattleSlowMo();
          return;
        }
        if (key === 'q' || key === 'e') {
          e.preventDefault();
          const idx = STANCE_CYCLE.indexOf(bt.playerStance);
          const nextIdx = (idx + (key === 'e' ? 1 : STANCE_CYCLE.length - 1)) % STANCE_CYCLE.length;
          handleSetStance(STANCE_CYCLE[nextIdx]);
          return;
        }
        const map: Record<string, PowerUpId> = {
          '1': 'shieldWall',
          '2': 'artillery',
          '3': 'apothecaryField',
          '4': 'warHorn',
          '5': 'astralAegis',
        };
        if (map[e.key]) {
          e.preventDefault();
          handlePowerUp(map[e.key]);
          return;
        }
      } else if (e.key === ' ' && activeTab === 'empire' && !e.repeat) {
        e.preventDefault();
        handleGather('food');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    activeTab,
    afkReport,
    dilemmaOpen,
    handleDeflect,
    handleDrinkFlask,
    handleGather,
    handlePowerUp,
    handleRiposte,
    handleSetStance,
    handleToggleBattlePause,
    handleToggleBattleSlowMo,
    saveConflict,
    settingsOpen,
    showCycleFallModal,
    showVictoryModal,
  ]);

  // Mobile horizontal swipe tab navigation
  const handleTouchStart = useCallback((e: React.TouchEvent<HTMLDivElement>) => {
    if (!prefsRef.current.swipeNavEnabled) return;
    if (battleRef.current?.outcome === 'ongoing') return;
    if (e.touches.length !== 1) return;
    if (shouldIgnoreSwipeTarget(e.target)) return;
    const t = e.touches[0];
    swipeStartRef.current = { x: t.clientX, y: t.clientY, time: Date.now() };
  }, []);

  const handleTouchEnd = useCallback((e: React.TouchEvent<HTMLDivElement>) => {
    const start = swipeStartRef.current;
    swipeStartRef.current = null;
    if (!start || !prefsRef.current.swipeNavEnabled) return;
    if (battleRef.current?.outcome === 'ongoing') return;
    if (e.changedTouches.length !== 1) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - start.x;
    const dy = t.clientY - start.y;
    const dt = Date.now() - start.time;
    if (dt > 550 || Math.abs(dx) < 64 || Math.abs(dx) < Math.abs(dy) * 1.45) return;
    const idx = NAV_TABS.findIndex((tab) => tab.id === activeTabRef.current);
    if (idx < 0) return;
    const nextIdx = dx < 0 ? Math.min(NAV_TABS.length - 1, idx + 1) : Math.max(0, idx - 1);
    if (nextIdx !== idx) {
      setActiveTab(NAV_TABS[nextIdx].id);
      triggerHaptic('tap', prefsRef.current.hapticsEnabled);
    }
  }, []);

  const handleToggleNotifications = useCallback(async () => {
    if (prefs.notificationsEnabled) {
      setPrefs((p) => ({ ...p, notificationsEnabled: false }));
      return;
    }
    if (typeof window === 'undefined' || !('Notification' in window)) {
      pushToast('Browser alerts are not supported here.', 'warn');
      return;
    }
    const perm = await Notification.requestPermission();
    if (perm === 'granted') {
      setPrefs((p) => ({ ...p, notificationsEnabled: true }));
      pushToast('Browser alerts enabled.', 'good');
    } else {
      pushToast('Notification permission declined.', 'warn');
    }
  }, [prefs.notificationsEnabled, pushToast]);

  const handleExportJson = useCallback(() => {
    const blob = new Blob([JSON.stringify(stateRef.current, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `epochfall-${stateRef.current.empireName.toLowerCase().replace(/\s+/g, '-')}.json`;
    a.click();
    URL.revokeObjectURL(url);
    pushToast('Exported JSON save backup.', 'good');
  }, [pushToast]);

  const handleImportJson = useCallback(
    (text: string) => {
      try {
        const parsed = JSON.parse(text);
        const valid = validateImportedState(parsed, Date.now());
        if (!valid) {
          pushToast('Invalid Epochfall save file.', 'danger');
          return;
        }
        commitState(valid, true);
        setSparklines(initSparklines(valid));
        setSelectedStageIndex(getHighestUnlockedStage(valid));
        setBattle(null);
        battleRef.current = null;
        setShowCycleFallModal(false);
        setDilemmaOpen(false);
        pushToast(`Imported ${valid.empireName}.`, 'good');
      } catch {
        pushToast('Could not read JSON file.', 'danger');
      }
    },
    [commitState, pushToast]
  );

  const handleAscend = useCallback(() => {
    const next = ascendEmpire(stateRef.current, Date.now());
    commitState(next, true);
    setSparklines(initSparklines(next));
    setBattle(null);
    battleRef.current = null;
    setSelectedStageIndex(0);
    setShowVictoryModal(false);
    setShowCycleFallModal(false);
    setSettingsOpen(false);
    setActiveTab('empire');
    audioEngine.playTech();
    pushToast(`Ascended to Cycle ${next.ascensions + 1} (${next.legacyMultiplier}× legacy)!`, 'good');
    void syncToCloud(true);
  }, [commitState, pushToast, syncToCloud]);

  const handleRekindleCycleFall = useCallback(() => {
    const { state: next, earnedOathstones } = executeCycleFall(stateRef.current, Date.now());
    commitState(next, true);
    setSparklines(initSparklines(next));
    setBattle(null);
    battleRef.current = null;
    setSelectedStageIndex(0);
    setShowCycleFallModal(false);
    setDilemmaOpen(false);
    setActiveTab('empire');
    setEmpireSubTab('pyre');
    audioEngine.playBell();
    triggerHaptic('bell', prefsRef.current.hapticsEnabled);
    pushToast(`Cycle rekindled · +${earnedOathstones} Oathstones carved into the Pyre.`, 'good');
    void syncToCloud(true);
  }, [commitState, pushToast, syncToCloud]);

  const rates = useMemo(() => getRates(empire, nowMs), [empire, nowMs]);

  if (screen === 'title') {
    return (
      <>
        <TitleScreen
          hasSave={hasSave}
          savedEmpireName={hasSave ? empire.empireName : undefined}
          savedEpoch={hasSave ? empire.epoch : undefined}
          savedCycle={hasSave ? empire.ascensions + 1 : undefined}
          savedOathstones={hasSave ? empire.crucible.oathstones : undefined}
          savedTorments={hasSave ? empire.crucible.activeTorments.length : undefined}
          userName={user?.displayName ?? null}
          onStart={handleStart}
          onSignIn={() => void handleSignIn()}
          signingIn={signingIn}
          authError={syncError}
        />
        {saveConflict ? (
          <SaveConflictModal
            conflict={saveConflict}
            onKeepLocal={() => {
              setSaveConflict(null);
              void syncToCloud(true);
            }}
            onLoadCloud={() => {
              const loaded = saveConflict.cloudState;
              setSaveConflict(null);
              commitState(loaded, true);
              setSparklines(initSparklines(loaded));
              setSelectedStageIndex(getHighestUnlockedStage(loaded));
              pushToast(`Loaded ${loaded.empireName} from cloud.`, 'good');
            }}
          />
        ) : null}
      </>
    );
  }

  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--fg)] flex flex-col">
      {/* Strict one-row, three-zone top bar on desktop; compact 48px bar on mobile */}
      <header className="sticky top-0 z-30 h-12 md:h-[60px] bg-[var(--surface)] border-b border-[var(--border)]">
        <div className="max-w-[1440px] mx-auto h-full px-4 md:px-6 flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={() => {
              saveLocalState(stateRef.current);
              setHasSave(true);
              setScreen('title');
            }}
            className="font-display text-base md:text-lg font-bold tracking-[0.06em] text-[var(--fg)] whitespace-nowrap shrink-0 cursor-pointer"
          >
            Epochfall
          </button>

          <nav aria-label="Primary sections" className="hidden md:flex items-center gap-7">
            {NAV_TABS.map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  aria-current={active ? 'page' : undefined}
                  className={`py-1.5 text-sm font-semibold border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'border-[var(--accent)] text-[var(--fg)]'
                      : 'border-transparent text-[var(--muted)] hover:text-[var(--fg)]'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </nav>

          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            className="min-h-[36px] md:min-h-[38px] px-3.5 md:px-4 rounded-lg border border-[var(--border)] bg-[var(--surface-subtle)] hover:border-[var(--accent)] text-xs font-semibold text-[var(--fg)] whitespace-nowrap shrink-0 cursor-pointer"
          >
            Settings
          </button>
        </div>
      </header>

      {/* Main Workspace */}
      <div
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
        className={`flex-1 w-full max-w-[1440px] mx-auto px-4 md:px-6 pt-4 md:pt-5 ${
          prefs.mobileNavHidden ? 'pb-16' : 'pb-[76px]'
        } md:pb-8 flex flex-col lg:flex-row gap-5 lg:gap-6 items-stretch lg:items-start`}
      >
        <ResourceLedger
          state={empire}
          rates={rates}
          sparklines={sparklines}
          collapsedSections={prefs.collapsedSections}
          onToggleSection={handleToggleSection}
          onToggleHearth={handleToggleHearth}
          onSetTax={(m: TaxMode) => commitState(setTaxMode(stateRef.current, m))}
          onBuryCorpses={() => commitState(buryCorpses(stateRef.current, Date.now()), true)}
        />

        <main className="flex-1 min-w-0 space-y-4">
          <CrisisAlertStrip
            state={empire}
            rates={rates}
            onJumpTab={setActiveTab}
            onOpenDilemma={() => setDilemmaOpen(true)}
            onToggleHearth={handleToggleHearth}
          />

          {activeTab === 'empire' ? (
            <EmpireView
              state={empire}
              rates={rates}
              stepMode={prefs.stepMode}
              nowMs={nowMs}
              subTab={empireSubTab}
              activeWorkerPreset={prefs.workerPreset}
              collapsedSections={prefs.collapsedSections}
              canvasRef={settlementCanvasRef}
              onChangeSubTab={setEmpireSubTab}
              onToggleSection={handleToggleSection}
              onChangeStep={(stepMode) => setPrefs((p) => ({ ...p, stepMode }))}
              onGather={handleGather}
              onBuyBuilding={handleBuyBuilding}
              onRecruitCitizen={handleRecruitCitizen}
              onAssignJob={handleAssignJob}
              onApplyWorkerPreset={handleApplyWorkerPreset}
              onBuyPyreUpgrade={handleBuyPyreUpgrade}
              onToggleRelicEquip={handleToggleRelicEquip}
              onToggleNextTorment={handleToggleNextTorment}
              onDismissMigratedNotice={() => commitState(dismissMigratedNotice(stateRef.current), true)}
              onBuyShop={(id: ShopItemId) => {
                const res = buyShopUpgrade(stateRef.current, id, Date.now());
                if (res.ok) {
                  commitState(res.state, true);
                  audioEngine.playTech();
                  pushToast('Upgrade applied.', 'good');
                }
              }}
              onClaimAchievement={(id) => {
                commitState(claimAchievement(stateRef.current, id), true);
                audioEngine.playTech();
              }}
              onClaimDaily={(id) => {
                commitState(claimDailyChallenge(stateRef.current, id), true);
                audioEngine.playTech();
              }}
            />
          ) : null}

          {activeTab === 'research' ? (
            <ResearchView
              state={empire}
              collapsedSections={prefs.collapsedSections}
              onToggleSection={handleToggleSection}
              onUnlockTech={handleUnlockTech}
            />
          ) : null}

          {activeTab === 'diplomacy' ? (
            <DiplomacyView
              state={empire}
              nowMs={nowMs}
              collapsedSections={prefs.collapsedSections}
              onToggleSection={handleToggleSection}
              onGift={(fid: FactionId) => {
                const res = diplomacyGift(stateRef.current, fid, Date.now());
                if (res.ok) {
                  commitState(res.state, true);
                  audioEngine.playBuild();
                } else if (res.reason) {
                  pushToast(res.reason, 'warn');
                }
              }}
              onSignTreaty={(fid: FactionId, treaty: TreatyType) => {
                const res = signTreaty(stateRef.current, fid, treaty, Date.now());
                if (res.ok) {
                  commitState(res.state, true);
                  audioEngine.playTech();
                  pushToast('Treaty signed.', 'good');
                }
              }}
              onAcceptCaravan={() => {
                const res = acceptCaravan(stateRef.current, Date.now());
                if (res.ok) {
                  commitState(res.state, true);
                  audioEngine.playBuild();
                  pushToast('Caravan trade completed.', 'good');
                }
              }}
            />
          ) : null}

          {activeTab === 'campaign' ? (
            <CampaignView
              state={empire}
              rates={rates}
              battle={battle}
              selectedStageIndex={selectedStageIndex}
              stepMode={prefs.stepMode}
              nowMs={nowMs}
              mobileNavHidden={prefs.mobileNavHidden}
              collapsedSections={prefs.collapsedSections}
              onToggleSection={handleToggleSection}
              onOpenRelics={() => {
                setEmpireSubTab('relics');
                setActiveTab('empire');
              }}
              onSelectStage={setSelectedStageIndex}
              onChangeStep={(stepMode) => setPrefs((p) => ({ ...p, stepMode }))}
              onRecruitUnit={(uid: UnitId) => {
                const res = recruitUnit(stateRef.current, uid, prefsRef.current.stepMode, Date.now());
                if (res.recruited > 0) {
                  commitState(res.state, true);
                  audioEngine.playBuild();
                }
              }}
              onLaunchBattle={(idx) => {
                audioEngine.unlock();
                const res = startBattle(stateRef.current, idx, Date.now());
                if (res.battle) {
                  battleRef.current = res.battle;
                  setBattle(res.battle);
                  setSelectedStageIndex(idx);
                } else if (res.reason) {
                  pushToast(res.reason, 'warn');
                }
              }}
              onSallyForthRaid={handleSallyForthRaid}
              onPayRaidTribute={handlePayRaidTribute}
              onHoldBehindWalls={handleHoldBehindWalls}
              onUseRecallBell={handleUseRecallBell}
              onSetStance={handleSetStance}
              onDeflect={handleDeflect}
              onRiposte={handleRiposte}
              onDrinkFlask={handleDrinkFlask}
              onToggleBattlePause={handleToggleBattlePause}
              onToggleBattleSlowMo={handleToggleBattleSlowMo}
              onPowerUp={handlePowerUp}
              onRetreat={() => {
                if (!battleRef.current) return;
                commitState(retreatBattle(stateRef.current, battleRef.current, Date.now()), true);
                battleRef.current = null;
                setBattle(null);
              }}
              onDismissBattle={() => {
                battleRef.current = null;
                setBattle(null);
                setSelectedStageIndex(getHighestUnlockedStage(stateRef.current));
              }}
            />
          ) : null}

          {activeTab === 'rankings' ? (
            <RankingsView
              category={lbCategory}
              rows={lbRows}
              loading={lbLoading}
              error={lbError}
              fromCache={lbFromCache}
              isOnline={isOnline}
              currentUid={user?.uid ?? null}
              submitting={submittingScore}
              onChangeCategory={setLbCategory}
              onRefresh={() => void loadRankings(lbCategory)}
              onSubmitScore={() => void handleSubmitScore()}
              onSignIn={() => void handleSignIn()}
            />
          ) : null}
        </main>
      </div>

      {/* Collapsible / Tuckable Mobile Bottom Tab Bar (56px when visible; 48+56 = 104px <= 15% of 844px) */}
      {prefs.mobileNavHidden ? (
        <button
          type="button"
          aria-label="Show navigation tabs"
          onClick={() => setPrefs((p) => ({ ...p, mobileNavHidden: false }))}
          className="md:hidden fixed bottom-2.5 left-1/2 -translate-x-1/2 z-30 min-h-[44px] px-4 rounded-xl bg-[var(--surface)] border border-[var(--border)] text-xs font-semibold text-[var(--fg)] flex items-center gap-1.5 shadow-lg cursor-pointer"
        >
          <ChevronUp className="w-4 h-4 text-[var(--accent)]" aria-hidden="true" />
          Tabs
        </button>
      ) : (
        <nav
          aria-label="Mobile navigation"
          className="md:hidden fixed bottom-0 left-0 right-0 z-30 h-14 pb-safe bg-[var(--surface)] border-t border-[var(--border)] grid grid-cols-6"
        >
          {NAV_TABS.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                aria-current={active ? 'page' : undefined}
                className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 cursor-pointer transition-colors ${
                  active ? 'text-[var(--accent)] font-semibold' : 'text-[var(--muted)]'
                }`}
              >
                <Icon className="w-[18px] h-[18px]" aria-hidden="true" />
                <span className="text-[10px] leading-none whitespace-nowrap">{tab.label}</span>
              </button>
            );
          })}
          <button
            type="button"
            aria-label="Hide navigation tabs"
            onClick={() => setPrefs((p) => ({ ...p, mobileNavHidden: true }))}
            className="min-h-[44px] flex flex-col items-center justify-center gap-0.5 border-l border-[var(--border)] text-[var(--muted)] hover:text-[var(--fg)] cursor-pointer"
          >
            <ChevronDown className="w-[18px] h-[18px]" aria-hidden="true" />
            <span className="text-[10px] leading-none whitespace-nowrap">Hide</span>
          </button>
        </nav>
      )}

      {/* Non-intrusive offline indicator */}
      {!isOnline ? (
        <div
          role="status"
          className={`fixed ${prefs.mobileNavHidden ? 'bottom-3' : 'bottom-16'} md:bottom-4 left-4 z-40 px-3 py-1.5 rounded-lg bg-amber-700 text-white text-xs font-semibold`}
        >
          Offline Mode — Saving locally
        </div>
      ) : null}

      {/* Toast stack */}
      <div
        aria-live="polite"
        className={`fixed ${prefs.mobileNavHidden ? 'bottom-16' : 'bottom-16'} md:bottom-5 right-4 z-40 flex flex-col gap-2 max-w-xs w-full pointer-events-none`}
      >
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`px-3.5 py-2.5 rounded-lg border text-xs font-medium bg-[var(--surface)] ${
              t.tone === 'danger'
                ? 'border-red-600/60 text-red-700 dark:text-red-400'
                : t.tone === 'warn'
                ? 'border-amber-600/60 text-amber-700 dark:text-amber-400'
                : t.tone === 'good'
                ? 'border-emerald-600/60 text-emerald-700 dark:text-emerald-400'
                : 'border-[var(--border)] text-[var(--fg)]'
            }`}
          >
            {t.text}
          </div>
        ))}
      </div>

      {/* Drawers & Modals */}
      <SettingsDrawer
        open={settingsOpen}
        state={empire}
        prefs={prefs}
        userName={user?.displayName ?? null}
        isOnline={isOnline}
        syncing={syncing}
        signingIn={signingIn}
        lastSyncedAt={lastSyncedAt}
        syncError={syncError}
        onClose={() => setSettingsOpen(false)}
        onUpdatePrefs={(patch) => setPrefs((p) => ({ ...p, ...patch }))}
        onExpandAllSections={handleExpandAllSections}
        onToggleNotifications={() => void handleToggleNotifications()}
        onRenameEmpire={(name) => {
          commitState(renameEmpire(stateRef.current, name), true);
          pushToast('Empire name updated.', 'good');
        }}
        onSignIn={() => void handleSignIn()}
        onSignOut={() => void handleSignOut()}
        onSyncNow={() => void syncToCloud(true)}
        onExportJson={handleExportJson}
        onImportJson={handleImportJson}
        onAscend={handleAscend}
        onResetLocal={() => {
          clearLocalState();
          const fresh = createInitialState(Date.now());
          commitState(fresh, false);
          setHasSave(false);
          setSparklines(initSparklines(fresh));
          setBattle(null);
          battleRef.current = null;
          setSelectedStageIndex(0);
          setShowCycleFallModal(false);
          setDilemmaOpen(false);
          setSettingsOpen(false);
          pushToast('Local save reset.', 'neutral');
        }}
      />

      {dilemmaOpen && empire.crucible.pendingDilemmaId ? (
        <DilemmaModal
          state={empire}
          onChoose={handleResolveDilemma}
          onDefer={() => setDilemmaOpen(false)}
        />
      ) : null}

      {showCycleFallModal ? (
        <CycleFallModal
          state={empire}
          rates={rates}
          onRekindle={handleRekindleCycleFall}
        />
      ) : null}

      {afkReport ? <WelcomeBackModal report={afkReport} onClose={() => setAfkReport(null)} /> : null}

      {saveConflict ? (
        <SaveConflictModal
          conflict={saveConflict}
          onKeepLocal={() => {
            setSaveConflict(null);
            void syncToCloud(true);
          }}
          onLoadCloud={() => {
            const loaded = saveConflict.cloudState;
            setSaveConflict(null);
            commitState(loaded, true);
            setSparklines(initSparklines(loaded));
            setSelectedStageIndex(getHighestUnlockedStage(loaded));
            pushToast(`Loaded ${loaded.empireName} from cloud.`, 'good');
          }}
        />
      ) : null}

      {showVictoryModal ? (
        <VictoryModal
          state={empire}
          empirePower={rates.empirePower}
          signedIn={Boolean(user)}
          submitting={submittingScore}
          onSubmitScore={() => void handleSubmitScore()}
          onEndless={() => {
            const next = { ...stateRef.current, endlessMode: true, doom: 0 };
            commitState(next, true);
            battleRef.current = null;
            setBattle(null);
            setShowVictoryModal(false);
            pushToast('Entered Endless Mode.', 'good');
          }}
          onAscend={handleAscend}
        />
      ) : null}

      {screen === 'paused' ? (
        <PauseModal
          onResume={() => setScreen('playing')}
          onOpenSettings={() => setSettingsOpen(true)}
          onTitle={() => {
            saveLocalState(stateRef.current);
            setHasSave(true);
            setScreen('title');
          }}
        />
      ) : null}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <EpochfallApp />
    </ErrorBoundary>
  );
}
