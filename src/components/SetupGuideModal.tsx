import React, { useState } from 'react';
import { Check, Copy, Download, X } from 'lucide-react';
import firebaseConfig from '../../firebase-applet-config.json';
import firestoreRulesText from '../../firestore.rules?raw';

interface SetupGuideModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function SetupGuideModal({ isOpen, onClose }: SetupGuideModalProps) {
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState<string | null>(null);

  if (!isOpen) return null;

  const lineCount = firestoreRulesText.replace(/\r?\n$/, '').split(/\r?\n/).length;

  const handleCopyRules = async () => {
    setCopyError(null);
    try {
      await navigator.clipboard.writeText(firestoreRulesText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setCopyError(
        'Clipboard access was blocked by the browser. Click inside the rules box below and press Ctrl+A / Cmd+A, then Ctrl+C / Cmd+C — or use the Download button.'
      );
    }
  };

  const handleDownloadRules = () => {
    const blob = new Blob([firestoreRulesText], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'firestore.rules';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="setup-guide-title"
      className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 overflow-y-auto"
    >
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-2xl max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 sticky top-0 bg-white z-10">
          <h2 id="setup-guide-title" className="text-lg font-bold text-[#0B1F3A]">
            Firebase Configuration &amp; Deployment Guide
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close setup guide"
            className="p-2 text-slate-500 hover:text-slate-900 rounded-lg hover:bg-slate-100"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        <div className="p-6 space-y-5 text-sm text-slate-700 leading-relaxed">
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-1">
            <p className="font-semibold text-[#0B1F3A]">Connected Firebase Project</p>
            <p className="font-mono">Project ID: {firebaseConfig.projectId}</p>
            <p className="font-mono">Firestore DB: {firebaseConfig.firestoreDatabaseId}</p>
          </div>

          <section className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-[#0B1F3A]">
                01. Export or Copy <span className="font-mono">firestore.rules</span> ({lineCount} lines)
              </h3>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleCopyRules()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#0B1F3A] bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors"
                >
                  {copied ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-700" aria-hidden="true" />
                      <span>Copied!</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Copy Rules</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={handleDownloadRules}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors"
                >
                  <Download className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Download firestore.rules</span>
                </button>
              </div>
            </div>

            {copyError && (
              <p className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900">
                {copyError}
              </p>
            )}

            <textarea
              readOnly
              aria-label="Verified firestore.rules content"
              value={firestoreRulesText}
              onFocus={(e) => e.currentTarget.select()}
              className="w-full h-56 p-3 rounded-lg bg-[#0B1F3A] text-slate-100 text-xs font-mono leading-relaxed border border-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
            <p className="text-xs text-slate-600">
              In Firebase Console for <span className="font-mono">{firebaseConfig.projectId}</span>, open{' '}
              <span className="font-semibold">Build → Firestore Database → Rules</span>, replace the entire editor contents with this file, and click <span className="font-semibold">Publish</span>.
            </p>
          </section>

          <section className="space-y-2">
            <h3 className="text-sm font-bold text-[#0B1F3A]">
              02. Enable Email/Password &amp; Google Authentication
            </h3>
            <p className="text-xs text-slate-600">
              In the Firebase Console for project{' '}
              <span className="font-mono">{firebaseConfig.projectId}</span>, open{' '}
              <span className="font-semibold">Authentication → Sign-in method</span> to verify{' '}
              <span className="font-semibold">Email/Password</span> (and optionally{' '}
              <span className="font-semibold">Google</span>) is enabled. Also add your hosted app
              domain under <span className="font-semibold">Authentication → Settings → Authorized domains</span>.
            </p>
          </section>

          <section className="space-y-2">
            <h3 className="text-sm font-bold text-[#0B1F3A]">
              03. Optional CLI Deployment
            </h3>
            <pre className="p-3 rounded-lg bg-[#0B1F3A] text-slate-100 text-xs font-mono overflow-x-auto">
{`npx firebase-tools login
npx firebase-tools deploy --only firestore:rules --project ${firebaseConfig.projectId}`}
            </pre>
          </section>
        </div>
      </div>
    </div>
  );
}
