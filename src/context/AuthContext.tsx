import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  createUserWithEmailAndPassword,
  GoogleAuthProvider,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import { auth, formatFirestoreErrorMessage } from '../firebase';
import {
  ensureUserProfile,
  subscribeToNotifications,
  updateUserProfileAndContact,
} from '../services/firestoreService';
import type { AppNotification, UserPrivateInfo, UserProfile } from '../types/campus';

interface AuthContextValue {
  user: User | null;
  authReady: boolean;
  emailVerified: boolean;
  authError: string | null;
  profile: UserProfile | null;
  privateInfo: UserPrivateInfo | null;
  isAdmin: boolean;
  notifications: AppNotification[];
  unreadCount: number;
  profileLoading: boolean;
  clearAuthError: () => void;
  signInWithGoogle: () => Promise<void>;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  registerWithEmail: (params: {
    displayName: string;
    email: string;
    password: string;
  }) => Promise<{ verificationEmailSent: boolean; warning?: string }>;
  resendVerificationEmail: () => Promise<void>;
  refreshVerificationStatus: () => Promise<boolean>;
  sendResetPassword: (email: string) => Promise<void>;
  saveProfile: (updates: {
    displayName: string;
    department: string;
    email: string;
    studentId: string;
    phone: string;
    preferredContact: 'in_app' | 'email';
  }) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [emailVerified, setEmailVerified] = useState(false);
  const [authReady, setAuthReady] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [privateInfo, setPrivateInfo] = useState<UserPrivateInfo | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [profileLoading, setProfileLoading] = useState(false);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);

  const isRegisteringRef = useRef(false);
  const hydratingUidRef = useRef<string | null>(null);

  const clearAuthError = useCallback(() => setAuthError(null), []);

  const hydrateUserProfile = useCallback(async (firebaseUser: User) => {
    if (!firebaseUser.emailVerified) {
      setProfile(null);
      setPrivateInfo(null);
      setIsAdmin(false);
      return;
    }
    if (hydratingUidRef.current === firebaseUser.uid) {
      return;
    }
    hydratingUidRef.current = firebaseUser.uid;
    setProfileLoading(true);
    setAuthError(null);
    try {
      const result = await ensureUserProfile({
        uid: firebaseUser.uid,
        displayName:
          firebaseUser.displayName || firebaseUser.email?.split('@')[0] || 'Student',
        email: firebaseUser.email || '',
      });
      setProfile(result.profile);
      setPrivateInfo(result.privateInfo);
      setIsAdmin(result.isAdmin);
    } catch (error) {
      setAuthError(formatFirestoreErrorMessage(error));
    } finally {
      hydratingUidRef.current = null;
      setProfileLoading(false);
    }
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      if (isRegisteringRef.current) {
        return;
      }
      setUser(firebaseUser);
      setEmailVerified(Boolean(firebaseUser?.emailVerified));
      setAuthReady(true);
      if (firebaseUser && firebaseUser.emailVerified) {
        void hydrateUserProfile(firebaseUser);
      } else {
        setProfile(null);
        setPrivateInfo(null);
        setIsAdmin(false);
        setNotifications([]);
      }
    });
    return unsubscribe;
  }, [hydrateUserProfile]);

  const uid = user?.uid;

  useEffect(() => {
    if (!authReady || !uid || !emailVerified) return;
    const unsubscribe = subscribeToNotifications(uid, setNotifications, (error) => {
      setAuthError(formatFirestoreErrorMessage(error));
    });
    return unsubscribe;
  }, [authReady, uid, emailVerified]);

  const signInWithGoogle = useCallback(async () => {
    setAuthError(null);
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    await signInWithPopup(auth, provider);
  }, []);

  const signInWithEmail = useCallback(async (email: string, password: string) => {
    setAuthError(null);
    // onAuthStateChanged handles profile hydration cleanly once signed in
    await signInWithEmailAndPassword(auth, email.trim(), password);
  }, []);

  const registerWithEmail = useCallback(
    async (params: {
      displayName: string;
      email: string;
      password: string;
    }): Promise<{ verificationEmailSent: boolean; warning?: string }> => {
      setAuthError(null);
      isRegisteringRef.current = true;
      let createdUser: User | null = null;
      let verificationEmailSent = false;
      let warning: string | undefined;

      try {
        const cred = await createUserWithEmailAndPassword(
          auth,
          params.email.trim(),
          params.password
        );
        createdUser = cred.user;

        await updateProfile(cred.user, {
          displayName: params.displayName.trim(),
        }).catch(() => {
          warning =
            'Account created, but we could not save your display name right now. You can update it in your profile after verifying your email.';
        });

        try {
          await sendEmailVerification(cred.user);
          verificationEmailSent = true;
        } catch {
          warning =
            'Your account was created, but sending the verification email failed. Click "Resend Verification Email" on the next screen.';
        }

        return { verificationEmailSent, warning };
      } finally {
        isRegisteringRef.current = false;
        if (warning) {
          setAuthError(warning);
        }
        if (createdUser) {
          setUser(createdUser);
          setEmailVerified(Boolean(createdUser.emailVerified));
          setAuthReady(true);
        }
      }
    },
    []
  );

  const resendVerificationEmail = useCallback(async () => {
    if (!auth.currentUser) throw new Error('No authenticated account found.');
    await sendEmailVerification(auth.currentUser);
  }, []);

  const refreshVerificationStatus = useCallback(async (): Promise<boolean> => {
    if (!auth.currentUser) return false;
    await auth.currentUser.reload();
    await auth.currentUser.getIdToken(true);
    const updatedUser = auth.currentUser;
    const isNowVerified = Boolean(updatedUser?.emailVerified);
    setUser(updatedUser);
    setEmailVerified(isNowVerified);
    if (updatedUser && isNowVerified) {
      await hydrateUserProfile(updatedUser);
      return true;
    }
    return false;
  }, [hydrateUserProfile]);

  const sendResetPassword = useCallback(async (email: string) => {
    setAuthError(null);
    await sendPasswordResetEmail(auth, email.trim());
  }, []);

  const saveProfile = useCallback(
    async (updates: {
      displayName: string;
      department: string;
      email: string;
      studentId: string;
      phone: string;
      preferredContact: 'in_app' | 'email';
    }) => {
      if (!auth.currentUser) throw new Error('You must be signed in.');
      await updateUserProfileAndContact(auth.currentUser.uid, updates);
      if (updates.displayName.trim() !== auth.currentUser.displayName) {
        await updateProfile(auth.currentUser, {
          displayName: updates.displayName.trim(),
        }).catch(() => undefined);
      }
      await hydrateUserProfile(auth.currentUser);
    },
    [hydrateUserProfile]
  );

  const logout = useCallback(async () => {
    await signOut(auth);
    setUser(null);
    setEmailVerified(false);
    setAuthError(null);
    setProfile(null);
    setPrivateInfo(null);
    setIsAdmin(false);
    setNotifications([]);
  }, []);

  const unreadCount = useMemo(
    () => notifications.filter((n) => !n.isRead).length,
    [notifications]
  );

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      authReady,
      emailVerified,
      authError,
      profile,
      privateInfo,
      isAdmin,
      notifications,
      unreadCount,
      profileLoading,
      clearAuthError,
      signInWithGoogle,
      signInWithEmail,
      registerWithEmail,
      resendVerificationEmail,
      refreshVerificationStatus,
      sendResetPassword,
      saveProfile,
      logout,
    }),
    [
      user,
      authReady,
      emailVerified,
      authError,
      profile,
      privateInfo,
      isAdmin,
      notifications,
      unreadCount,
      profileLoading,
      clearAuthError,
      signInWithGoogle,
      signInWithEmail,
      registerWithEmail,
      resendVerificationEmail,
      refreshVerificationStatus,
      sendResetPassword,
      saveProfile,
      logout,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
