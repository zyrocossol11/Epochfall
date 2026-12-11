import { initializeApp } from 'firebase/app';
import {
  browserPopupRedirectResolver,
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  doc,
  documentId,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import { MAX_CHRONICLE, SCHEMA_VERSION } from '../game/catalog';
import { validateImportedState } from '../game/engine';
import { sanitizeDisplayName, sanitizeEmpireName } from '../game/format';
import type { EmpireState, LeaderboardCategory, LeaderboardRecord } from '../game/types';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

if (typeof window !== 'undefined') {
  void testConnection();
}

export function subscribeToAuth(cb: (user: User | null) => void): () => void {
  return onAuthStateChanged(auth, cb);
}

export async function signInWithGoogle(): Promise<User> {
  const result = await signInWithPopup(auth, googleProvider, browserPopupRedirectResolver);
  return result.user;
}

export function formatAuthError(error: unknown): string {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code ?? '')
      : '';
  switch (code) {
    case 'auth/unauthorized-domain':
      return 'This domain is not authorized for Google Sign-In. Open the hosted app URL or add this domain in Firebase Auth settings.';
    case 'auth/popup-blocked':
      return 'The sign-in popup was blocked by your browser. Allow popups for this site and try again.';
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return 'Google sign-in was cancelled.';
    case 'auth/operation-not-supported-in-this-environment':
    case 'auth/web-storage-unsupported':
      return 'Google sign-in is blocked in this embedded view or privacy mode. Open the app in a standalone browser tab to sign in.';
    case 'auth/invalid-action-code':
    case 'auth/invalid-continue-uri':
    case 'auth/missing-continue-uri':
    case 'auth/unauthorized-continue-uri':
      return 'The sign-in request was invalid or expired. Open the app in a new browser tab and try again.';
    case 'auth/network-request-failed':
      return 'Network error during Google sign-in. Check your connection and try again.';
    default:
      return code
        ? `Google sign-in failed (${code}). Try opening the app in a standalone browser tab.`
        : 'Google sign-in could not complete. Try opening the app in a standalone browser tab.';
  }
}

export async function signOutAccount(): Promise<void> {
  await signOut(auth);
}

function serializeSaveStateForFirestore(state: EmpireState) {
  return {
    resources: state.resources,
    population: Math.min(10_000_000, Math.max(0, state.population)),
    idle: Math.min(10_000_000, Math.max(0, state.idle)),
    land: Math.min(10_000_000, Math.max(1, state.land)),
    usedLand: Math.min(10_000_000, Math.max(0, state.usedLand)),
    morale: Math.min(100, Math.max(0, state.morale)),
    corpses: Math.min(10_000_000, Math.max(0, state.corpses)),
    taxMode: state.taxMode,
    buildings: state.buildings,
    jobs: state.jobs,
    techs: state.techs.slice(0, 64),
    doctrines: state.doctrines,
    shop: state.shop,
    factions: state.factions,
    doom: Math.min(100, Math.max(0, state.doom)),
    army: state.army,
    clearedStages: state.clearedStages.slice(0, 16),
    victory: state.victory,
    achievements: state.achievements.slice(0, 64),
    claimedAchievements: state.claimedAchievements.slice(0, 64),
    daily: state.daily,
    chronicle: state.chronicle.slice(0, MAX_CHRONICLE),
    startedAt: Math.max(0, Math.floor(state.startedAt)),
    endlessMode: Boolean(state.endlessMode),
    legacyMultiplier: Math.min(100_000, Math.max(1, state.legacyMultiplier)),
    totalClicks: Math.max(0, Math.floor(state.totalClicks)),
    totalBattlesWon: Math.max(0, Math.floor(state.totalBattlesWon)),
    activeEdicts: state.activeEdicts,
    caravan: state.caravan,
  };
}

export interface LoadedCloudSave {
  empireName: string;
  epoch: number;
  empirePower: number;
  ascensions: number;
  bossCleared: boolean;
  clientSavedAt: number;
  state: EmpireState;
}

export async function loadCloudEmpire(uid: string): Promise<LoadedCloudSave | null> {
  const path = `saves/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'saves', uid));
    if (!snap.exists()) return null;
    const data = snap.data();
    const mergedRaw = {
      ...(typeof data.state === 'object' && data.state ? data.state : {}),
      empireName: data.empireName,
      epoch: data.epoch,
      ascensions: data.ascensions,
      lastActiveAt: typeof data.clientSavedAt === 'number' ? data.clientSavedAt : Date.now(),
      schemaVersion: data.schemaVersion,
    };
    const validated = validateImportedState(mergedRaw);
    if (!validated) return null;
    return {
      empireName: sanitizeEmpireName(String(data.empireName ?? validated.empireName)),
      epoch: validated.epoch,
      empirePower: typeof data.empirePower === 'number' ? data.empirePower : 0,
      ascensions: validated.ascensions,
      bossCleared: Boolean(data.bossCleared),
      clientSavedAt: typeof data.clientSavedAt === 'number' ? data.clientSavedAt : validated.lastActiveAt,
      state: validated,
    };
  } catch (error) {
    if (error instanceof Error && error.message.toLowerCase().includes('permission')) {
      handleFirestoreError(error, OperationType.GET, path);
    }
    throw error;
  }
}

export async function saveCloudEmpire(uid: string, state: EmpireState, empirePower: number): Promise<void> {
  const path = `saves/${uid}`;
  const ref = doc(db, 'saves', uid);
  const commonFields = {
    empireName: sanitizeEmpireName(state.empireName),
    epoch: Math.min(5, Math.max(1, Math.floor(state.epoch))),
    empirePower: Math.min(1_000_000_000_000, Math.max(0, Math.round(empirePower))),
    ascensions: Math.min(10_000, Math.max(0, Math.floor(state.ascensions))),
    bossCleared: Boolean(state.victory.bossCleared),
    clientSavedAt: Math.max(0, Math.floor(state.lastActiveAt || Date.now())),
    schemaVersion: SCHEMA_VERSION,
    state: serializeSaveStateForFirestore(state),
    updatedAt: serverTimestamp(),
  };

  try {
    const existingSnap = await getDoc(ref);
    if (existingSnap.exists()) {
      await updateDoc(ref, commonFields);
    } else {
      await setDoc(ref, {
        uid,
        ...commonFields,
        createdAt: serverTimestamp(),
      });
    }
  } catch (error) {
    if (error instanceof Error && error.message.toLowerCase().includes('permission')) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
    throw error;
  }
}

export async function submitLeaderboardScore(
  user: User,
  state: EmpireState,
  empirePower: number
): Promise<void> {
  const path = `leaderboard/${user.uid}`;
  const ref = doc(db, 'leaderboard', user.uid);
  const commonFields = {
    displayName: sanitizeDisplayName(user.displayName ?? state.empireName),
    empireName: sanitizeEmpireName(state.empireName),
    epoch: Math.min(5, Math.max(1, Math.floor(state.epoch))),
    empirePower: Math.min(1_000_000_000_000, Math.max(0, Math.round(empirePower))),
    worldEaterClears: Math.min(10_000, Math.max(0, Math.floor(state.victory.totalClears))),
    fastestClearSec: Math.min(1_000_000_000, Math.max(0, Math.floor(state.victory.fastestClearSec))),
    dailyScore: Math.min(100_000_000, Math.max(0, Math.floor(state.daily.dailyScore))),
    isPublic: true,
    updatedAt: serverTimestamp(),
  };

  try {
    const existingSnap = await getDoc(ref);
    if (existingSnap.exists()) {
      await updateDoc(ref, commonFields);
    } else {
      await setDoc(ref, {
        uid: user.uid,
        ...commonFields,
        createdAt: serverTimestamp(),
      });
    }
  } catch (error) {
    if (error instanceof Error && error.message.toLowerCase().includes('permission')) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
    throw error;
  }
}

export async function fetchLeaderboard(category: LeaderboardCategory): Promise<LeaderboardRecord[]> {
  const path = 'leaderboard';
  try {
    const q = query(
      collection(db, path),
      where('isPublic', '==', true),
      orderBy(category, 'desc'),
      orderBy(documentId(), 'asc'),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        uid: String(data.uid ?? d.id),
        displayName: sanitizeDisplayName(String(data.displayName ?? 'Commander')),
        empireName: sanitizeEmpireName(String(data.empireName ?? 'Aurelia')),
        epoch: typeof data.epoch === 'number' ? data.epoch : 1,
        empirePower: typeof data.empirePower === 'number' ? data.empirePower : 0,
        worldEaterClears: typeof data.worldEaterClears === 'number' ? data.worldEaterClears : 0,
        fastestClearSec: typeof data.fastestClearSec === 'number' ? data.fastestClearSec : 0,
        dailyScore: typeof data.dailyScore === 'number' ? data.dailyScore : 0,
        isPublic: Boolean(data.isPublic),
      };
    });
  } catch (error) {
    const msg = error instanceof Error ? error.message.toLowerCase() : '';
    if (msg.includes('permission')) {
      handleFirestoreError(error, OperationType.LIST, path);
    }
    throw error;
  }
}

export function isQuotaError(error: unknown): boolean {
  const msg = error instanceof Error ? error.message.toLowerCase() : String(error).toLowerCase();
  return msg.includes('quota exceeded') || msg.includes('resource-exhausted');
}
