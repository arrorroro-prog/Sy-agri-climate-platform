import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut, User } from 'firebase/auth';
import {
  disableNetwork,
  doc,
  enableNetwork,
  getDocFromServer,
  getFirestore,
  setLogLevel,
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();

export const SUPER_ADMIN_EMAIL = 'a.r.r.orroro@gmail.com';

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

async function probeFirestoreRest(timeoutMs = 3500): Promise<'ok' | 'bad-config' | 'unreachable'> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return 'unreachable';
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const restUrl = `https://firestore.googleapis.com/v1/projects/${firebaseConfig.projectId}/databases/${firebaseConfig.firestoreDatabaseId}/documents/test/connection?key=${firebaseConfig.apiKey}`;
    const res = await fetch(restUrl, { signal: controller.signal });
    if (res.status === 404 || res.status === 400) {
      return 'bad-config';
    }
    return 'ok';
  } catch {
    return 'unreachable';
  } finally {
    clearTimeout(timer);
  }
}

async function enterOfflineFallback(reason: string): Promise<false> {
  setLogLevel('silent');
  await disableNetwork(db).catch(() => {});
  console.warn(reason);
  return false;
}

export async function testConnection(): Promise<boolean> {
  const restState = await probeFirestoreRest(3500);
  if (restState === 'bad-config') {
    console.error('Please check your Firebase configuration.');
    return false;
  }
  if (restState === 'unreachable') {
    return enterOfflineFallback(
      'Cloud Firestore (firestore.googleapis.com) is unreachable from the current network; operating in offline mode.'
    );
  }

  let guardTimer: ReturnType<typeof setTimeout> | undefined;
  try {
    const serverCheck = getDocFromServer(doc(db, 'test', 'connection')).then(
      () => 'connected' as const,
      (error: unknown) => {
        if (error instanceof Error && error.message.includes('the client is offline')) {
          return 'offline' as const;
        }
        // Server responded (e.g. permission-denied on test/connection) -> backend is reachable
        return 'connected' as const;
      }
    );

    const timeoutCheck = new Promise<'timeout'>((resolve) => {
      guardTimer = setTimeout(() => resolve('timeout'), 8000);
    });

    const outcome = await Promise.race([serverCheck, timeoutCheck]);
    if (guardTimer !== undefined) clearTimeout(guardTimer);

    if (outcome === 'connected') {
      setLogLevel('error');
      return true;
    }

    return enterOfflineFallback(
      'Firestore real-time stream did not respond within 8 seconds; operating in offline mode until stream recovers.'
    );
  } catch {
    if (guardTimer !== undefined) clearTimeout(guardTimer);
    return enterOfflineFallback(
      'Cloud Firestore connection check failed; operating in offline mode.'
    );
  }
}

let connectionPromise: Promise<boolean> = testConnection();

export function whenFirestoreReady(): Promise<boolean> {
  return connectionPromise;
}

export async function retryFirestoreConnection(): Promise<boolean> {
  setLogLevel('error');
  await enableNetwork(db).catch(() => {});
  connectionPromise = testConnection();
  return connectionPromise;
}

export async function signInWithGoogle(): Promise<User> {
  const result = await signInWithPopup(auth, googleProvider);
  return result.user;
}

export async function logoutUser(): Promise<void> {
  await signOut(auth);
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
