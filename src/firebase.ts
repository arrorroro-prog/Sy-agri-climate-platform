import { getApp, getApps, initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut, User } from 'firebase/auth';
import {
  disableNetwork,
  doc,
  enableNetwork,
  getDocFromServer,
  getFirestore,
  initializeFirestore,
  setLogLevel,
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';

const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
function createFirestoreInstance() {
  try {
    return initializeFirestore(
      app,
      {
        // Force reliable HTTPS long-polling so embedded iframes/proxies avoid WebChannel [code=unavailable] drops
        experimentalForceLongPolling: true,
      },
      firebaseConfig.firestoreDatabaseId
    );
  } catch {
    return getFirestore(app, firebaseConfig.firestoreDatabaseId);
  }
}
export const db = createFirestoreInstance();
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export const SUPER_ADMIN_EMAIL = 'a.r.r.orroro@gmail.com';
export const SUPER_ADMIN_TITLE_AR =
  'المهندسة ربا عشي — مؤسسة المنظومة الذكية ومشرفة معتمدة';
export const SUPER_ADMIN_TITLE_EN =
  'Eng. Ruba Oshi — Smart Platform Founder & Verified Super Admin';

export function resolveAccountDisplayName(
  email?: string | null,
  fallbackName?: string | null
): string {
  if (email && email.toLowerCase() === SUPER_ADMIN_EMAIL) {
    return SUPER_ADMIN_TITLE_AR;
  }
  const clean = fallbackName?.trim();
  if (clean) return clean;
  if (email) return email.split('@')[0] || 'User';
  return 'User';
}

export function isSuperAdminUser(user: User | null): boolean {
  if (!user || !user.email || !user.emailVerified) return false;
  return user.email.toLowerCase() === SUPER_ADMIN_EMAIL;
}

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

export function isTransientTargetIdError(error: unknown): boolean {
  const code =
    error && typeof error === 'object' && 'code' in error
      ? String((error as { code?: unknown }).code)
      : '';
  const msg = error instanceof Error ? error.message : String(error);
  return (
    code === 'unavailable' ||
    msg.includes('Target ID already exists') ||
    msg.includes('Could not reach Cloud Firestore backend') ||
    msg.includes('the client is offline')
  );
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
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

export function handleSnapshotError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
  onTransientTargetCollision?: () => void
): void {
  if (isTransientTargetIdError(error)) {
    console.warn(`Firestore transient stream issue on ${path ?? 'unknown'}; retrying listener.`);
    onTransientTargetCollision?.();
    return;
  }
  handleFirestoreError(error, operationType, path);
}

async function probeFirestoreRest(timeoutMs = 6000): Promise<'ok' | 'bad-config' | 'unreachable'> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return 'unreachable';
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    // Probe a public settings document (returns 200 OK instead of noisy 403 console logs)
    const restUrl = `https://firestore.googleapis.com/v1/projects/${firebaseConfig.projectId}/databases/${firebaseConfig.firestoreDatabaseId}/documents/appSettings/dataHub?key=${firebaseConfig.apiKey}`;
    const res = await fetch(restUrl, { signal: controller.signal });
    if (res.status === 400) {
      return 'bad-config';
    }
    if (res.status === 404) {
      const body = await res.text().catch(() => '');
      if (body.includes('does not exist') && body.includes('database')) {
        return 'bad-config';
      }
      return 'ok';
    }
    return 'ok';
  } catch {
    return 'unreachable';
  } finally {
    clearTimeout(timer);
  }
}

let networkDisabledByFallback = false;
let lastKnownOnline: boolean | null = null;

async function enterOfflineFallback(reason: string): Promise<false> {
  setLogLevel('silent');
  lastKnownOnline = false;
  if (!networkDisabledByFallback) {
    networkDisabledByFallback = true;
    await disableNetwork(db).catch(() => {});
  }
  console.warn(reason);
  return false;
}

export async function testConnection(): Promise<boolean> {
  const restState = await probeFirestoreRest(6000);
  if (restState === 'bad-config') {
    lastKnownOnline = false;
    console.error('Please check your Firebase configuration.');
    return false;
  }
  if (restState === 'unreachable') {
    return enterOfflineFallback(
      'Cloud Firestore (firestore.googleapis.com) is unreachable from the current network; operating in offline mode.'
    );
  }

  // Silence transient SDK connection retry logs during startup handshake probe
  setLogLevel('silent');
  let guardTimer: ReturnType<typeof setTimeout> | undefined;
  try {
    const serverCheck = getDocFromServer(doc(db, 'test', 'connection')).then(
      () => 'connected' as const,
      (error: unknown) => {
        const msg = error instanceof Error ? error.message : String(error);
        const code =
          error && typeof error === 'object' && 'code' in error
            ? String((error as { code?: unknown }).code)
            : '';
        if (code === 'unavailable' || msg.includes('the client is offline')) {
          return 'offline' as const;
        }
        // Server responded (e.g. permission-denied on test/connection) -> backend is reachable
        return 'connected' as const;
      }
    );

    const timeoutCheck = new Promise<'timeout'>((resolve) => {
      guardTimer = setTimeout(() => resolve('timeout'), 12000);
    });

    const outcome = await Promise.race([serverCheck, timeoutCheck]);
    if (guardTimer !== undefined) clearTimeout(guardTimer);

    if (outcome === 'connected') {
      setLogLevel('error');
      lastKnownOnline = true;
      networkDisabledByFallback = false;
      return true;
    }

    return enterOfflineFallback(
      'Firestore real-time stream did not respond; operating in offline mode until stream recovers.'
    );
  } catch {
    if (guardTimer !== undefined) clearTimeout(guardTimer);
    return enterOfflineFallback(
      'Cloud Firestore connection check failed; operating in offline mode.'
    );
  }
}

let connectionPromise: Promise<boolean> = testConnection();
let activeRetryPromise: Promise<boolean> | null = null;

export function whenFirestoreReady(): Promise<boolean> {
  return connectionPromise;
}

export async function retryFirestoreConnection(): Promise<boolean> {
  if (activeRetryPromise) {
    return activeRetryPromise;
  }
  activeRetryPromise = (async () => {
    const initialOk = await connectionPromise.catch(() => false);
    if (initialOk && lastKnownOnline === true) {
      return true;
    }
    setLogLevel('error');
    if (networkDisabledByFallback) {
      networkDisabledByFallback = false;
      await enableNetwork(db).catch(() => {});
    }
    connectionPromise = testConnection();
    return connectionPromise;
  })().finally(() => {
    activeRetryPromise = null;
  });
  return activeRetryPromise;
}

let activeSignInPromise: Promise<User | null> | null = null;
let activeSignOutPromise: Promise<void> | null = null;

function isBenignPopupRaceError(error: unknown): boolean {
  const code =
    error && typeof error === 'object' && 'code' in error
      ? String((error as { code?: unknown }).code)
      : '';
  const msg = error instanceof Error ? error.message : String(error);
  return (
    code === 'auth/cancelled-popup-request' ||
    code === 'auth/popup-closed-by-user' ||
    msg.includes('Pending promise was never set')
  );
}

export async function signInWithGoogle(): Promise<User | null> {
  if (activeSignInPromise) {
    return activeSignInPromise;
  }

  // Keep signInWithPopup synchronous inside the click gesture when no sign-out is in flight
  const startPopup = (): Promise<User | null> =>
    signInWithPopup(auth, googleProvider).then(
      (result) => result.user,
      (error: unknown) => {
        // Firebase Auth 13.x can fire PopupOperation.reject twice during iframe/popup close races
        if (isBenignPopupRaceError(error)) {
          return auth.currentUser ?? null;
        }
        throw error;
      }
    );

  const pendingSignOut = activeSignOutPromise;
  const runPromise = pendingSignOut
    ? pendingSignOut.catch(() => undefined).then(() => startPopup())
    : startPopup();

  activeSignInPromise = runPromise.finally(() => {
    activeSignInPromise = null;
  });

  return activeSignInPromise;
}

export async function logoutUser(): Promise<void> {
  if (activeSignOutPromise) {
    return activeSignOutPromise;
  }
  const pendingSignIn = activeSignInPromise;
  activeSignOutPromise = (async () => {
    // Wait for any active popup handshake to finish before calling signOut to prevent auth state race assertions
    if (pendingSignIn) {
      await pendingSignIn.catch(() => null);
    }
    await signOut(auth);
  })().finally(() => {
    activeSignOutPromise = null;
  });
  return activeSignOutPromise;
}

// Validation helpers synchronized with firebase-blueprint.json
export const SAFE_ID_REGEX = /^[a-zA-Z0-9_-]+$/;

export function sanitizeText(value: string, maxLength: number): string {
  return value.trim().slice(0, maxLength);
}

export function clampSyriaLatLng(lat: number, lng: number): { lat: number; lng: number } {
  const safeLat = Number.isFinite(lat) ? Math.min(37.55, Math.max(32.05, lat)) : 33.5138;
  const safeLng = Number.isFinite(lng) ? Math.min(42.55, Math.max(35.55, lng)) : 36.2765;
  return {
    lat: Number(safeLat.toFixed(4)),
    lng: Number(safeLng.toFixed(4)),
  };
}
