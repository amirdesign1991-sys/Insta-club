import { initializeApp } from 'firebase/app';
import { Browser } from '@capacitor/browser';
import {
  browserLocalPersistence,
  getAuth,
  getRedirectResult,
  GoogleAuthProvider,
  setPersistence,
  signInWithCredential,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  type User,
} from 'firebase/auth';
import {
  doc,
  getDoc,
  getDocFromServer,
  getFirestore,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  serverTimestamp,
  setDoc,
  type Firestore,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import type { UserProfile } from '../types';
import { isNativeApp } from './api';

export const ADMIN_EMAIL = 'amirdesign1991@gmail.com';
export const MOBILE_AUTH_SCHEME = 'ir.dokanoapp.instaclub://auth';

const app = initializeApp(firebaseConfig);

function initFirestoreClient(): Firestore {
  try {
    return initializeFirestore(
      app,
      {
        experimentalAutoDetectLongPolling: true,
        localCache: persistentLocalCache({
          tabManager: persistentMultipleTabManager(),
        }),
      },
      firebaseConfig.firestoreDatabaseId,
    );
  } catch {
    return getFirestore(app, firebaseConfig.firestoreDatabaseId);
  }
}

export const db = initFirestoreClient();
export const auth = getAuth(app);
const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export const OperationType = {
  CREATE: 'create',
  UPDATE: 'update',
  DELETE: 'delete',
  LIST: 'list',
  GET: 'get',
  WRITE: 'write',
} as const;

export type OperationTypeValue = (typeof OperationType)[keyof typeof OperationType];

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationTypeValue;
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
  operationType: OperationTypeValue,
  path: string | null,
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
  console.error('Firestore Error:', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function testConnection(): Promise<void> {
  if (!firebaseConfig.projectId || !firebaseConfig.firestoreDatabaseId) {
    console.error('Please check your Firebase configuration.');
    return;
  }
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return;
  }
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      await getDocFromServer(doc(db, 'test', 'connection'));
      return;
    } catch (error) {
      const code = (error as { code?: string })?.code;
      const msg = error instanceof Error ? error.message : String(error);
      if (attempt === 0 && (code === 'unavailable' || msg.includes('the client is offline'))) {
        await new Promise((resolve) => setTimeout(resolve, 1500));
        continue;
      }
      if (msg.includes('permission-denied')) {
        console.error('Firestore rules denied test/connection read.');
      }
      return;
    }
  }
}

void testConnection();

export function isVerifiedAdminUser(user: User | null): boolean {
  return Boolean(
    user &&
      user.email &&
      user.email.toLowerCase() === ADMIN_EMAIL.toLowerCase() &&
      user.emailVerified,
  );
}

export async function signInWithGoogle(): Promise<User | null> {
  if (isNativeApp()) {
    const authBridgeBase = (
      import.meta.env.VITE_API_BASE_URL || 'https://insta.dokanoapp.ir'
    ).replace(/\/+$/, '');
    await Browser.open({
      url: `${authBridgeBase}/?mobile_auth=1`,
      presentationStyle: 'popover',
    });
    return null;
  }
  const cred = await signInWithPopup(auth, googleProvider);
  return cred.user;
}

export async function startGoogleRedirectForMobileBridge(): Promise<void> {
  try {
    await setPersistence(auth, browserLocalPersistence);
  } catch {
    // continue with default persistence if browser storage is restricted
  }
  await signInWithRedirect(auth, googleProvider);
}

export async function resolveMobileBridgeRedirect(): Promise<string | null> {
  const res = await getRedirectResult(auth);
  if (!res) return null;
  const oauthCred = GoogleAuthProvider.credentialFromResult(res);
  const params = new URLSearchParams();
  if (oauthCred?.idToken) params.set('id_token', oauthCred.idToken);
  if (oauthCred?.accessToken) params.set('access_token', oauthCred.accessToken);
  if (!params.get('id_token') && !params.get('access_token')) return null;
  return `${MOBILE_AUTH_SCHEME}?${params.toString()}`;
}

export async function triggerGooglePopupForMobileBridge(): Promise<string> {
  try {
    await setPersistence(auth, browserLocalPersistence);
  } catch {
    // continue with default persistence
  }
  const res = await signInWithPopup(auth, googleProvider);
  const oauthCred = GoogleAuthProvider.credentialFromResult(res);
  const params = new URLSearchParams();
  if (oauthCred?.idToken) params.set('id_token', oauthCred.idToken);
  if (oauthCred?.accessToken) params.set('access_token', oauthCred.accessToken);
  return `${MOBILE_AUTH_SCHEME}?${params.toString()}`;
}

export async function completeMobileAuthFromUrl(incomingUrl: string): Promise<User | null> {
  if (!incomingUrl.startsWith(MOBILE_AUTH_SCHEME)) return null;
  try {
    await Browser.close();
  } catch {
    // ignore if browser already closed
  }
  const queryPart = incomingUrl.split('?')[1] || '';
  const params = new URLSearchParams(queryPart);
  const idToken = params.get('id_token');
  const accessToken = params.get('access_token');
  if (!idToken && !accessToken) return null;
  const credential = GoogleAuthProvider.credential(idToken || null, accessToken || null);
  const userCred = await signInWithCredential(auth, credential);
  return userCred.user;
}

export async function signOutAccount(): Promise<void> {
  await signOut(auth);
}

export async function ensureUserProfile(user: User): Promise<UserProfile> {
  const userRef = doc(db, 'users', user.uid);
  try {
    const existing = await getDoc(userRef);
    if (existing.exists()) {
      return existing.data() as UserProfile;
    }
    const newProfile: UserProfile = {
      uid: user.uid,
      email: user.email || `${user.uid}@instaclub.local`,
      displayName: (user.displayName || 'کاربر اینستا کلاب').slice(0, 100),
      role: 'user',
      status: 'active',
      planTier: 'free',
      niche: 'تولید محتوای فارسی',
      instagramHandle: '',
      instagramConnected: false,
      metaConnected: false,
      dailyEnergy: 4,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(userRef, newProfile);
    const created = await getDoc(userRef);
    return (created.exists() ? created.data() : newProfile) as UserProfile;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${user.uid}`);
  }
}
