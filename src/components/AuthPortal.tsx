import React, { useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  KeyRound,
  Lock,
  Mail,
  MapPin,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

type AuthMode = 'signin' | 'register' | 'reset';

interface AuthPortalProps {
  onOpenSetupGuide: () => void;
}

export function mapFirebaseAuthError(err: unknown): string {
  const code = (err as { code?: string })?.code || '';
  switch (code) {
    case 'auth/operation-not-allowed':
      return 'Email/Password sign-in is not enabled in the connected Firebase project. Enable it under Authentication -> Sign-in method, or use Continue with Google below.';
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Incorrect email or password. Please verify your credentials or reset your password.';
    case 'auth/email-already-in-use':
      return 'An account with this email already exists. Please sign in or reset your password.';
    case 'auth/weak-password':
      return 'Password must be at least 6 characters long.';
    case 'auth/invalid-email':
      return 'Please enter a valid email address.';
    case 'auth/user-disabled':
      return 'This account has been disabled. Contact a campus administrator for assistance.';
    case 'auth/popup-blocked':
      return 'Your browser blocked the Google sign-in popup. Please allow popups for this site or sign in using the email and password form above.';
    case 'auth/popup-closed-by-user':
      return 'Google sign-in popup was closed before completing authentication.';
    case 'auth/cancelled-popup-request':
      return 'Google sign-in was cancelled because another sign-in popup was opened.';
    case 'auth/unauthorized-domain':
      return 'This app domain is not authorized in Firebase Authentication. Add this domain under Authentication -> Settings -> Authorized domains.';
    case 'auth/network-request-failed':
      return 'Network error while reaching Firebase Authentication. Check your connection and try again.';
    case 'auth/invalid-api-key':
      return 'Firebase configuration error: invalid API key. Verify your firebase-applet-config.json file.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Please wait a moment and try again.';
    default:
      return err instanceof Error ? err.message : 'Authentication failed. Please try again.';
  }
}

export function AuthPortal({ onOpenSetupGuide }: AuthPortalProps) {
  const { signInWithGoogle, signInWithEmail, registerWithEmail, sendResetPassword } =
    useAuth();

  const [mode, setMode] = useState<AuthMode>('signin');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const handleGoogleLogin = async () => {
    setErrorMsg(null);
    setSuccessMsg(null);
    setSubmitting(true);
    try {
      await signInWithGoogle();
    } catch (err) {
      setErrorMsg(mapFirebaseAuthError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    if (!email.trim() || !email.includes('@')) {
      setErrorMsg('Please enter a valid campus or personal email address.');
      return;
    }

    if (mode === 'reset') {
      setSubmitting(true);
      try {
        await sendResetPassword(email);
        setSuccessMsg(
          'Password reset email sent. Check your inbox (and spam folder) for the reset link.'
        );
      } catch (err) {
        setErrorMsg(mapFirebaseAuthError(err));
      } finally {
        setSubmitting(false);
      }
      return;
    }

    if (password.length < 6) {
      setErrorMsg('Password must be at least 6 characters.');
      return;
    }

    if (mode === 'register') {
      if (displayName.trim().length < 2) {
        setErrorMsg('Please enter your full name (at least 2 characters).');
        return;
      }
      if (password !== confirmPassword) {
        setErrorMsg('Passwords do not match.');
        return;
      }
    }

    setSubmitting(true);
    try {
      if (mode === 'signin') {
        await signInWithEmail(email, password);
      } else {
        const result = await registerWithEmail({ displayName, email, password });
        if (result.verificationEmailSent) {
          setSuccessMsg(
            'Account created! A verification email has been sent to your inbox.'
          );
        } else {
          setSuccessMsg(
            'Account created. Please resend the verification email on the next screen.'
          );
        }
      }
    } catch (err) {
      setErrorMsg(mapFirebaseAuthError(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      {/* Top Bar Contract: 3 zones */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
          <a
            href="#top"
            className="text-lg font-bold tracking-tight text-[#0B1F3A] whitespace-nowrap shrink-0"
          >
            Campus Lost &amp; Found
          </a>
          <nav
            aria-label="Portal overview"
            className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600"
          >
            <a href="#how-it-works" className="hover:text-[#0B1F3A] transition-colors whitespace-nowrap shrink-0">
              How It Works
            </a>
            <a href="#campus-desks" className="hover:text-[#0B1F3A] transition-colors whitespace-nowrap shrink-0">
              Drop-Off Desks
            </a>
            <a href="#security" className="hover:text-[#0B1F3A] transition-colors whitespace-nowrap shrink-0">
              Verification
            </a>
            <button
              type="button"
              onClick={onOpenSetupGuide}
              className="hover:text-[#0B1F3A] transition-colors whitespace-nowrap shrink-0"
            >
              Setup Guide
            </button>
          </nav>
          <div className="shrink-0">
            <a
              href="#auth-panel"
              className="inline-flex items-center px-4 py-2 text-xs font-semibold text-white bg-[#0B1F3A] hover:bg-blue-900 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              Student Portal
            </a>
          </div>
        </div>
      </header>

      <main id="top" className="flex-1">
        {/* Hero Split */}
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 lg:py-16">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
            {/* Left Editorial + Visual */}
            <div className="lg:col-span-7 flex flex-col justify-between gap-8">
              <div className="space-y-5">
                <p className="text-xs font-semibold tracking-wide text-blue-700">
                  University Property Recovery Registry · Verified Student Access
                </p>
                <h1 className="text-3xl sm:text-5xl font-bold tracking-tight text-[#0B1F3A] leading-[1.12] [text-wrap:balance]">
                  Recover lost campus belongings with verified ownership checks.
                </h1>
                <p className="text-base text-slate-600 leading-relaxed max-w-2xl">
                  Report missing electronics, student IDs, keys, and textbooks across campus buildings.
                  Sensitive details on valuable items remain private until ownership claims are reviewed.
                </p>
              </div>

              <div className="relative rounded-xl overflow-hidden border border-slate-200 bg-slate-900 aspect-[16/9]">
                <img
                  src="/src/assets/images/hero_campus_library_1796892781489.jpg"
                  alt="University campus library and central quad"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#0B1F3A]/85 via-[#0B1F3A]/30 to-transparent" />
                <div className="absolute bottom-0 left-0 right-0 p-6 text-white">
                  <p className="text-sm font-semibold">Central Campus Recovery Network</p>
                  <p className="text-xs text-slate-200 mt-1">
                    Main Library · Student Union · Science &amp; Engineering Hall · Residence Quads
                  </p>
                </div>
              </div>
            </div>

            {/* Right Auth Panel */}
            <div
              id="auth-panel"
              className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 sm:p-8 flex flex-col justify-center"
            >
              <div className="mb-6">
                <h2 className="text-xl font-bold text-[#0B1F3A]">
                  {mode === 'signin'
                    ? 'Sign in to Campus Portal'
                    : mode === 'register'
                      ? 'Create Student Account'
                      : 'Reset Your Password'}
                </h2>
                <p className="text-sm text-slate-500 mt-1">
                  {mode === 'signin'
                    ? 'Access the lost & found directory, claims, and messages.'
                    : mode === 'register'
                      ? 'Register with your email to receive a verification link.'
                      : 'Enter your account email to receive a password reset link.'}
                </p>
              </div>

              {/* Segmented Tabs */}
              <div
                role="tablist"
                aria-label="Authentication mode"
                className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-lg mb-6"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'signin'}
                  onClick={() => {
                    setMode('signin');
                    setErrorMsg(null);
                    setSuccessMsg(null);
                  }}
                  className={`py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                    mode === 'signin'
                      ? 'bg-white text-[#0B1F3A] shadow-sm'
                      : 'text-slate-600 hover:text-[#0B1F3A]'
                  }`}
                >
                  Sign In
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'register'}
                  onClick={() => {
                    setMode('register');
                    setErrorMsg(null);
                    setSuccessMsg(null);
                  }}
                  className={`py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                    mode === 'register'
                      ? 'bg-white text-[#0B1F3A] shadow-sm'
                      : 'text-slate-600 hover:text-[#0B1F3A]'
                  }`}
                >
                  Register
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'reset'}
                  onClick={() => {
                    setMode('reset');
                    setErrorMsg(null);
                    setSuccessMsg(null);
                  }}
                  className={`py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                    mode === 'reset'
                      ? 'bg-white text-[#0B1F3A] shadow-sm'
                      : 'text-slate-600 hover:text-[#0B1F3A]'
                  }`}
                >
                  Reset
                </button>
              </div>

              {errorMsg && (
                <div
                  role="alert"
                  className="mb-4 p-3.5 rounded-lg bg-red-50 border border-red-200 flex items-start gap-2.5 text-xs text-red-800"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-700" aria-hidden="true" />
                  <span>{errorMsg}</span>
                </div>
              )}

              {successMsg && (
                <div
                  role="status"
                  className="mb-4 p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 flex items-start gap-2.5 text-xs text-emerald-900"
                >
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-700" aria-hidden="true" />
                  <span>{successMsg}</span>
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-4">
                {mode === 'register' && (
                  <div>
                    <label
                      htmlFor="auth-name"
                      className="block text-xs font-semibold text-slate-700 mb-1.5"
                    >
                      Full Name
                    </label>
                    <input
                      id="auth-name"
                      type="text"
                      required
                      maxLength={80}
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      placeholder="Jordan Patel"
                      className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
                    />
                  </div>
                )}

                <div>
                  <label
                    htmlFor="auth-email"
                    className="block text-xs font-semibold text-slate-700 mb-1.5"
                  >
                    Student Email
                  </label>
                  <div className="relative">
                    <Mail
                      className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2"
                      aria-hidden="true"
                    />
                    <input
                      id="auth-email"
                      type="email"
                      required
                      maxLength={160}
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="student@university.edu"
                      className="w-full pl-10 pr-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
                    />
                  </div>
                </div>

                {mode !== 'reset' && (
                  <div>
                    <label
                      htmlFor="auth-password"
                      className="block text-xs font-semibold text-slate-700 mb-1.5"
                    >
                      Password
                    </label>
                    <div className="relative">
                      <Lock
                        className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2"
                        aria-hidden="true"
                      />
                      <input
                        id="auth-password"
                        type="password"
                        required
                        minLength={6}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Minimum 6 characters"
                        className="w-full pl-10 pr-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
                      />
                    </div>
                  </div>
                )}

                {mode === 'register' && (
                  <div>
                    <label
                      htmlFor="auth-confirm-password"
                      className="block text-xs font-semibold text-slate-700 mb-1.5"
                    >
                      Confirm Password
                    </label>
                    <div className="relative">
                      <KeyRound
                        className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2"
                        aria-hidden="true"
                      />
                      <input
                        id="auth-confirm-password"
                        type="password"
                        required
                        minLength={6}
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="Re-enter password"
                        className="w-full pl-10 pr-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
                      />
                    </div>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-60 rounded-lg transition-colors"
                >
                  <span>
                    {submitting
                      ? 'Processing...'
                      : mode === 'signin'
                        ? 'Sign In'
                        : mode === 'register'
                          ? 'Create Verified Account'
                          : 'Send Reset Email'}
                  </span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </button>
              </form>

              <div className="my-5 flex items-center gap-3">
                <div className="h-px flex-1 bg-slate-200" />
                <span className="text-xs text-slate-400 font-medium">or</span>
                <div className="h-px flex-1 bg-slate-200" />
              </div>

              <button
                type="button"
                disabled={submitting}
                onClick={handleGoogleLogin}
                className="w-full inline-flex items-center justify-center gap-2.5 px-4 py-2.5 text-sm font-semibold text-[#0B1F3A] bg-white border border-slate-300 hover:bg-slate-50 disabled:opacity-60 rounded-lg transition-colors"
              >
                <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#4285F4"
                    d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                  />
                </svg>
                <span>Continue with Google</span>
              </button>

              {mode === 'signin' && (
                <p className="mt-4 text-center text-xs text-slate-500">
                  Forgot your password?{' '}
                  <button
                    type="button"
                    onClick={() => {
                      setMode('reset');
                      setErrorMsg(null);
                      setSuccessMsg(null);
                    }}
                    className="text-blue-700 font-semibold hover:underline"
                  >
                    Reset it here
                  </button>
                </p>
              )}
            </div>
          </div>
        </section>

        {/* How It Works & Campus Desks */}
        <section id="how-it-works" className="bg-white border-t border-slate-200 py-14">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="max-w-2xl mb-10">
              <h2 className="text-2xl font-bold text-[#0B1F3A]">
                Structured campus recovery workflow
              </h2>
              <p className="text-sm text-slate-600 mt-2">
                Designed to reunite students with lost property while protecting personal contact details and high-value items.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <div className="p-6 rounded-xl border border-slate-200 bg-slate-50">
                <UserCheck className="w-5 h-5 text-blue-700 mb-3" aria-hidden="true" />
                <h3 className="text-base font-bold text-[#0B1F3A]">01. Verified Reporting</h3>
                <p className="text-sm text-slate-600 mt-2 leading-relaxed">
                  Only email-verified students can submit lost or found reports with photographs, building locations, and timestamps.
                </p>
              </div>
              <div className="p-6 rounded-xl border border-slate-200 bg-slate-50">
                <ShieldCheck className="w-5 h-5 text-blue-700 mb-3" aria-hidden="true" />
                <h3 className="text-base font-bold text-[#0B1F3A]">02. Private Claim Review</h3>
                <p className="text-sm text-slate-600 mt-2 leading-relaxed">
                  Sensitive serial numbers or wallet contents are stored privately so finders can verify genuine ownership claims.
                </p>
              </div>
              <div className="p-6 rounded-xl border border-slate-200 bg-slate-50">
                <MapPin className="w-5 h-5 text-blue-700 mb-3" aria-hidden="true" />
                <h3 className="text-base font-bold text-[#0B1F3A]">03. Safe Campus Handover</h3>
                <p className="text-sm text-slate-600 mt-2 leading-relaxed">
                  Coordinate handovers via in-app item threads or designated campus service desks without publishing personal phone numbers.
                </p>
              </div>
            </div>
          </div>
        </section>

        <section id="campus-desks" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 items-stretch">
            <div className="rounded-xl overflow-hidden border border-slate-200 bg-white">
              <img
                src="/src/assets/images/campus_hub_desk_1796892779067.jpg"
                alt="Campus Student Services lost and found desk"
                referrerPolicy="no-referrer"
                className="w-full h-64 object-cover"
              />
              <div className="p-6">
                <h3 className="text-lg font-bold text-[#0B1F3A]">Student Union Service Desk</h3>
                <p className="text-sm text-slate-600 mt-1.5">
                  Monday – Friday · 08:00 AM – 06:00 PM · Ground Floor Atrium
                </p>
                <p className="text-sm text-slate-600 mt-3 leading-relaxed">
                  Found high-value electronics, wallets, or university ID cards can be logged online and deposited at the Student Union Service Desk for secure custody.
                </p>
              </div>
            </div>

            <div id="security" className="rounded-xl overflow-hidden border border-slate-200 bg-white">
              <img
                src="/src/assets/images/lost_found_accessories_1796892780470.jpg"
                alt="Everyday student belongings including backpack, headphones, keys, and notebook"
                referrerPolicy="no-referrer"
                className="w-full h-64 object-cover"
              />
              <div className="p-6">
                <h3 className="text-lg font-bold text-[#0B1F3A]">Protected Ownership Verification</h3>
                <p className="text-sm text-slate-600 mt-1.5">
                  Firestore Security Rules · Private Verification Vault · Admin Dispute Resolution
                </p>
                <p className="text-sm text-slate-600 mt-3 leading-relaxed">
                  Every claim and inquiry is tracked with notifications and moderation oversight. Rejected claims can be escalated to campus administrators for dispute resolution.
                </p>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="bg-[#0B1F3A] text-slate-300 border-t border-slate-800 py-8">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs">
          <p>Campus Lost &amp; Found · University Property Recovery System</p>
          <div className="flex items-center gap-6">
            <button
              type="button"
              onClick={onOpenSetupGuide}
              className="hover:text-white transition-colors"
            >
              Firebase Setup &amp; Deployment Guide
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
