import { initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { doc, getDocFromServer, initializeFirestore } from 'firebase/firestore';
import { getStorage } from 'firebase/storage';
import firebaseConfig from '../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);

export const auth = getAuth(app);
const configuredDbId = firebaseConfig.firestoreDatabaseId?.trim();
export const db =
  configuredDbId && configuredDbId !== '(default)'
    ? initializeFirestore(app, { experimentalAutoDetectLongPolling: true }, configuredDbId)
    : initializeFirestore(app, { experimentalAutoDetectLongPolling: true });
export const storage = getStorage(app);
storage.maxUploadRetryTime = 15000;
storage.maxOperationRetryTime = 15000;

export const BOOTSTRAP_ADMIN_EMAIL = 'incharabg11@gmail.com';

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

export function formatFirestoreErrorMessage(error: unknown): string {
  const raw = error instanceof Error ? error.message : String(error);
  let detail = raw;
  try {
    const parsed = JSON.parse(raw) as { error?: string };
    if (parsed && typeof parsed.error === 'string') {
      detail = parsed.error;
    }
  } catch {
    // Plain error string
  }

  const lower = detail.toLowerCase();
  if (lower.includes('client is offline') || lower.includes('unavailable')) {
    return `Unable to reach Cloud Firestore for project "${firebaseConfig.projectId}". Make sure the (default) Firestore database is created and enabled in Firebase Console (Build → Firestore Database), and check your internet connection.`;
  }
  if (lower.includes('permission') || lower.includes('missing or insufficient')) {
    return `Firestore blocked this request due to security rules. Deploy firestore.rules to "${firebaseConfig.projectId}" and confirm your email is verified.`;
  }
  return detail;
}

export async function testConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.warn(
        `Cloud Firestore is unreachable for project "${firebaseConfig.projectId}". Verify that the (default) Firestore database is created and enabled in Firebase Console.`
      );
    }
  }
}

void testConnection();
