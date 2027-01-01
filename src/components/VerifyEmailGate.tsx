import React, { useState } from 'react';
import { CheckCircle2, LogOut, MailCheck, RefreshCw, AlertCircle } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { mapFirebaseAuthError } from './AuthPortal';

export function VerifyEmailGate() {
  const { user, authError, clearAuthError, resendVerificationEmail, refreshVerificationStatus, logout } = useAuth();
  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleResend = async () => {
    setBusy(true);
    setErrorMsg(null);
    setStatusMsg(null);
    clearAuthError();
    try {
      await resendVerificationEmail();
      setStatusMsg('A new verification link has been sent to your email address.');
    } catch (err) {
      setErrorMsg(mapFirebaseAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleRefresh = async () => {
    setBusy(true);
    setErrorMsg(null);
    setStatusMsg(null);
    clearAuthError();
    try {
      const verified = await refreshVerificationStatus();
      if (!verified) {
        setStatusMsg(
          'Your email is not marked verified yet. Please click the link in your inbox and try again.'
        );
      }
    } catch (err) {
      setErrorMsg(mapFirebaseAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
      <div className="max-w-md w-full bg-white border border-slate-200 rounded-xl p-8">
        <div className="w-11 h-11 rounded-lg bg-blue-50 border border-blue-200 flex items-center justify-center text-blue-700 mb-5">
          <MailCheck className="w-5 h-5" aria-hidden="true" />
        </div>
        <h1 className="text-xl font-bold text-[#0B1F3A]">Verify Your Email Address</h1>
        <p className="text-sm text-slate-600 mt-2 leading-relaxed">
          We sent a verification link to{' '}
          <span className="font-semibold text-[#0B1F3A]">{user?.email}</span>. Email
          verification is required before browsing campus reports, submitting claims, or
          messaging reporters.
        </p>

        {statusMsg && (
          <div
            role="status"
            className="mt-4 p-3 rounded-lg bg-emerald-50 border border-emerald-200 flex items-start gap-2 text-xs text-emerald-900"
          >
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-700" aria-hidden="true" />
            <span>{statusMsg}</span>
          </div>
        )}

        {(errorMsg || authError) && (
          <div
            role="alert"
            className="mt-4 p-3 rounded-lg bg-red-50 border border-red-200 flex items-start gap-2 text-xs text-red-800"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-700" aria-hidden="true" />
            <span>{errorMsg || authError}</span>
          </div>
        )}

        <div className="mt-6 space-y-3">
          <button
            type="button"
            disabled={busy}
            onClick={handleRefresh}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-60 rounded-lg transition-colors"
          >
            <RefreshCw className={`w-4 h-4 ${busy ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>I Verified My Email</span>
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={handleResend}
            className="w-full px-4 py-2.5 text-sm font-semibold text-[#0B1F3A] bg-white border border-slate-300 hover:bg-slate-50 disabled:opacity-60 rounded-lg transition-colors"
          >
            Resend Verification Email
          </button>

          <button
            type="button"
            onClick={() => void logout()}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-medium text-slate-600 hover:text-slate-900 transition-colors"
          >
            <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Sign out and use another account</span>
          </button>
        </div>
      </div>
    </div>
  );
}
