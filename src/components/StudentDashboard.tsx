import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Edit3,
  KeyRound,
  LogOut,
  Plus,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { formatFirestoreErrorMessage } from '../firebase';
import {
  deleteFoundItem,
  deleteLostItem,
  disputeClaim,
  fetchClaimsForMyItems,
  fetchMyFoundItems,
  fetchMyLostItems,
  fetchMySubmittedClaims,
  getVerificationSecret,
  respondToClaim,
  updateFoundAvailability,
  updateLostStatus,
} from '../services/firestoreService';
import type {
  Claim,
  FoundAvailabilityStatus,
  FoundItem,
  LostItem,
  LostItemStatus,
  UnifiedItem,
} from '../types/campus';

interface StudentDashboardProps {
  onOpenReportModal: (type: 'lost' | 'found', item?: UnifiedItem) => void;
  onSelectItem: (item: UnifiedItem) => void;
  onChanged?: () => void;
  onRequestSignOut?: () => void;
  refreshTrigger: number;
}

type DashTab = 'lost' | 'found' | 'claims' | 'activity' | 'profile';

export function StudentDashboard({
  onOpenReportModal,
  onSelectItem,
  onChanged,
  onRequestSignOut,
  refreshTrigger,
}: StudentDashboardProps) {
  const { user, profile, privateInfo, notifications, saveProfile, sendResetPassword, logout } =
    useAuth();

  const [tab, setTab] = useState<DashTab>('lost');
  const [myLost, setMyLost] = useState<LostItem[]>([]);
  const [myFound, setMyFound] = useState<FoundItem[]>([]);
  const [incomingClaims, setIncomingClaims] = useState<Claim[]>([]);
  const [submittedClaims, setSubmittedClaims] = useState<Claim[]>([]);
  const [secretsByItem, setSecretsByItem] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);

  const [resolutionDraft, setResolutionDraft] = useState<Record<string, string>>({});
  const [disputeDraft, setDisputeDraft] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Profile form state
  const [displayName, setDisplayName] = useState('');
  const [department, setDepartment] = useState('');
  const [studentId, setStudentId] = useState('');
  const [phone, setPhone] = useState('');
  const [preferredContact, setPreferredContact] = useState<'in_app' | 'email'>('in_app');
  const [savingProfile, setSavingProfile] = useState(false);

  const loadDashboard = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const [lostList, foundList, incClaims, subClaims] = await Promise.all([
        fetchMyLostItems(user.uid),
        fetchMyFoundItems(user.uid),
        fetchClaimsForMyItems(user.uid),
        fetchMySubmittedClaims(user.uid),
      ]);
      setMyLost(lostList);
      setMyFound(foundList);
      setIncomingClaims(incClaims);
      setSubmittedClaims(subClaims);

      // Load private verification secrets for valuable items owned by user
      const valuablePairs = [
        ...foundList.filter((i) => i.isValuable).map((i) => ({ type: 'found' as const, id: i.id })),
        ...lostList.filter((i) => i.isValuable).map((i) => ({ type: 'lost' as const, id: i.id })),
      ];
      const secretEntries = await Promise.all(
        valuablePairs.map(async (p) => {
          const sec = await getVerificationSecret(p.type, p.id).catch(() => null);
          return [p.id, sec?.sensitiveDetails || ''] as const;
        })
      );
      setSecretsByItem(Object.fromEntries(secretEntries));
    } catch (err) {
      setFeedback({
        type: 'err',
        text: formatFirestoreErrorMessage(err),
      });
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard, refreshTrigger]);

  useEffect(() => {
    if (profile) {
      setDisplayName(profile.displayName || '');
      setDepartment(profile.department || '');
    }
    if (privateInfo) {
      setStudentId(privateInfo.studentId || '');
      setPhone(privateInfo.phone || '');
      setPreferredContact(privateInfo.preferredContact || 'in_app');
    }
  }, [profile, privateInfo]);

  const handleClaimDecision = async (claim: Claim, decision: 'approved' | 'rejected') => {
    if (!user) return;
    setBusyId(claim.id);
    setFeedback(null);
    try {
      await respondToClaim({
        claim,
        decision,
        resolutionNotes: resolutionDraft[claim.id] || '',
        responderId: user.uid,
        responderName: profile?.displayName || user.displayName || 'Student',
      });
      setFeedback({
        type: 'ok',
        text: `Claim ${decision}. Notification sent to ${claim.claimantName}.`,
      });
      await loadDashboard();
      onChanged?.();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: formatFirestoreErrorMessage(err),
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleDispute = async (claim: Claim) => {
    if (!user) return;
    const reason = (disputeDraft[claim.id] || '').trim();
    if (reason.length < 5) {
      setFeedback({
        type: 'err',
        text: 'Please enter a brief explanation before disputing this claim.',
      });
      return;
    }
    setBusyId(claim.id);
    setFeedback(null);
    try {
      await disputeClaim({
        claim,
        reason,
        claimantId: user.uid,
        claimantName: profile?.displayName || user.displayName || 'Student',
      });
      setFeedback({
        type: 'ok',
        text: 'Dispute submitted for campus administrator review.',
      });
      await loadDashboard();
    } catch (err) {
      setFeedback({
        type: 'err',
        text: formatFirestoreErrorMessage(err),
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setSavingProfile(true);
    setFeedback(null);
    try {
      await saveProfile({
        displayName,
        department,
        email: privateInfo?.email || user.email || '',
        studentId,
        phone,
        preferredContact,
      });
      setFeedback({ type: 'ok', text: 'Profile and privacy settings saved.' });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: formatFirestoreErrorMessage(err),
      });
    } finally {
      setSavingProfile(false);
    }
  };

  const handlePasswordReset = async () => {
    if (!user?.email) return;
    setFeedback(null);
    try {
      await sendResetPassword(user.email);
      setFeedback({
        type: 'ok',
        text: `Password reset link sent to ${user.email}.`,
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: formatFirestoreErrorMessage(err),
      });
    }
  };

  const pendingIncomingCount = incomingClaims.filter((c) => c.status === 'pending').length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#0B1F3A]">Student Dashboard</h1>
          <p className="text-sm text-slate-600 mt-1">
            Manage your lost and found reports, review ownership claims, and update account settings.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => onOpenReportModal('lost')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#0B1F3A] hover:bg-blue-900 rounded-lg transition-colors whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            Report Lost
          </button>
          <button
            type="button"
            onClick={() => onOpenReportModal('found')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            Report Found
          </button>
        </div>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500">My Lost Reports</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-[#0B1F3A] mt-1">
            {myLost.length}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500">My Found Reports</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-[#0B1F3A] mt-1">
            {myFound.length}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500">Claims to Review</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-blue-700 mt-1">
            {pendingIncomingCount}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs font-medium text-slate-500">My Submitted Claims</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-[#0B1F3A] mt-1">
            {submittedClaims.length}
          </p>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex flex-wrap gap-1 p-1 bg-slate-100 rounded-lg w-fit">
        {(
          [
            ['lost', `My Lost Reports (${myLost.length})`],
            ['found', `My Found Reports (${myFound.length})`],
            ['claims', `My Claims (${incomingClaims.length + submittedClaims.length})`],
            ['activity', 'Recent Activity'],
            ['profile', 'Profile & Settings'],
          ] as Array<[DashTab, string]>
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={`px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
              tab === key
                ? 'bg-white text-[#0B1F3A] shadow-sm'
                : 'text-slate-600 hover:text-[#0B1F3A]'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {feedback && (
        <div
          role={feedback.type === 'err' ? 'alert' : 'status'}
          className={`p-3.5 rounded-lg border flex items-start gap-2.5 text-xs ${
            feedback.type === 'err'
              ? 'bg-red-50 border-red-200 text-red-800'
              : 'bg-emerald-50 border-emerald-200 text-emerald-900'
          }`}
        >
          {feedback.type === 'err' ? (
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-700" aria-hidden="true" />
          ) : (
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-700" aria-hidden="true" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {loading ? (
        <div className="bg-white border border-slate-200 rounded-xl p-8 text-sm text-slate-500">
          Loading your dashboard records...
        </div>
      ) : (
        <>
          {/* Lost Reports Tab */}
          {tab === 'lost' && (
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              {myLost.length === 0 ? (
                <div className="p-10 text-center space-y-3">
                  <p className="text-sm font-semibold text-[#0B1F3A]">
                    No lost item reports yet
                  </p>
                  <p className="text-xs text-slate-500">
                    If you misplaced something on campus, create a report so finders can contact you.
                  </p>
                  <button
                    type="button"
                    onClick={() => onOpenReportModal('lost')}
                    className="px-4 py-2 text-xs font-semibold text-white bg-[#0B1F3A] hover:bg-blue-900 rounded-lg"
                  >
                    Create Lost Report
                  </button>
                </div>
              ) : (
                <div className="divide-y divide-slate-200">
                  {myLost.map((item) => (
                    <div
                      key={item.id}
                      className="p-5 flex flex-col md:flex-row md:items-center justify-between gap-4"
                    >
                      <div className="space-y-1">
                        <p className="text-xs text-slate-500">
                          {item.category} · {item.location} ·{' '}
                          <span className="font-mono tabular-nums">{item.lostDate}</span>
                          {item.moderationStatus !== 'approved' && (
                            <span className="text-red-700 font-semibold">
                              {' '}
                              · Moderation: {item.moderationStatus}
                            </span>
                          )}
                        </p>
                        <button
                          type="button"
                          onClick={() => onSelectItem({ ...item, reportType: 'lost' })}
                          className="text-base font-bold text-[#0B1F3A] hover:text-blue-700 text-left"
                        >
                          {item.title}
                        </button>
                        <p className="text-xs text-slate-600 line-clamp-1">{item.description}</p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <select
                          aria-label={`Status for ${item.title}`}
                          value={item.status}
                          disabled={item.status === 'closed' || busyId === item.id}
                          onChange={async (e) => {
                            const nextStatus = e.target.value as LostItemStatus;
                            setBusyId(item.id);
                            setFeedback(null);
                            try {
                              await updateLostStatus(item.id, nextStatus);
                              setMyLost((prev) =>
                                prev.map((it) =>
                                  it.id === item.id ? { ...it, status: nextStatus } : it
                                )
                              );
                              setFeedback({
                                type: 'ok',
                                text:
                                  nextStatus === 'found_by_owner'
                                    ? 'Lost report marked as recovered.'
                                    : nextStatus === 'closed'
                                      ? 'Lost report closed.'
                                      : 'Lost report status updated.',
                              });
                              onChanged?.();
                            } catch (err) {
                              setFeedback({
                                type: 'err',
                                text: formatFirestoreErrorMessage(err),
                              });
                            } finally {
                              setBusyId(null);
                              await loadDashboard();
                            }
                          }}
                          className="px-3 py-1.5 text-xs font-medium bg-white border border-slate-300 rounded-lg disabled:opacity-60"
                        >
                          <option value="open">Open (Seeking)</option>
                          <option value="matched">Match Identified</option>
                          <option value="found_by_owner">Recovered</option>
                          <option value="closed">Closed (Locked)</option>
                        </select>

                        {item.status !== 'closed' && item.status !== 'found_by_owner' && (
                          <button
                            type="button"
                            disabled={busyId === item.id}
                            onClick={async () => {
                              setBusyId(item.id);
                              setFeedback(null);
                              try {
                                await updateLostStatus(item.id, 'found_by_owner');
                                setMyLost((prev) =>
                                  prev.map((it) =>
                                    it.id === item.id ? { ...it, status: 'found_by_owner' } : it
                                  )
                                );
                                setFeedback({
                                  type: 'ok',
                                  text: 'Lost report marked as recovered.',
                                });
                                onChanged?.();
                              } catch (err) {
                                setFeedback({
                                  type: 'err',
                                  text: formatFirestoreErrorMessage(err),
                                });
                              } finally {
                                setBusyId(null);
                                await loadDashboard();
                              }
                            }}
                            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 rounded-lg"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                            Mark Recovered
                          </button>
                        )}

                        {item.status !== 'closed' && (
                          <>
                            <button
                              type="button"
                              disabled={busyId === item.id}
                              onClick={() =>
                                onOpenReportModal('lost', { ...item, reportType: 'lost' })
                              }
                              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 disabled:opacity-60 rounded-lg"
                            >
                              <Edit3 className="w-3.5 h-3.5" aria-hidden="true" />
                              Edit
                            </button>
                            {confirmDeleteId === item.id ? (
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  disabled={busyId === item.id}
                                  onClick={async () => {
                                    setBusyId(item.id);
                                    setFeedback(null);
                                    try {
                                      await deleteLostItem(item.id, item.imagePath);
                                      setConfirmDeleteId(null);
                                      setFeedback({ type: 'ok', text: 'Lost report deleted.' });
                                      onChanged?.();
                                    } catch (err) {
                                      setFeedback({
                                        type: 'err',
                                        text: formatFirestoreErrorMessage(err),
                                      });
                                    } finally {
                                      setBusyId(null);
                                      await loadDashboard();
                                    }
                                  }}
                                  className="px-2.5 py-1.5 text-xs font-semibold text-white bg-red-700 hover:bg-red-800 disabled:opacity-60 rounded-lg"
                                >
                                  Confirm
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(null)}
                                  className="px-2 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900"
                                >
                                  Cancel
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                disabled={busyId === item.id}
                                onClick={() => setConfirmDeleteId(item.id)}
                                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-60 rounded-lg"
                              >
                                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                                Delete
                              </button>
                            )}
                          </>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Found Reports Tab */}
          {tab === 'found' && (
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              {myFound.length === 0 ? (
                <div className="p-10 text-center space-y-3">
                  <p className="text-sm font-semibold text-[#0B1F3A]">
                    No found item reports yet
                  </p>
                  <p className="text-xs text-slate-500">
                    Found an unattended item on campus? Log it here to help return it to its owner.
                  </p>
                  <button
                    type="button"
                    onClick={() => onOpenReportModal('found')}
                    className="px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg"
                  >
                    Create Found Report
                  </button>
                </div>
              ) : (
                <div className="divide-y divide-slate-200">
                  {myFound.map((item) => (
                    <div
                      key={item.id}
                      className="p-5 flex flex-col md:flex-row md:items-center justify-between gap-4"
                    >
                      <div className="space-y-1">
                        <p className="text-xs text-slate-500">
                          {item.category} · {item.location} ·{' '}
                          <span className="font-mono tabular-nums">{item.foundDate}</span>
                        </p>
                        <button
                          type="button"
                          onClick={() => onSelectItem({ ...item, reportType: 'found' })}
                          className="text-base font-bold text-[#0B1F3A] hover:text-blue-700 text-left"
                        >
                          {item.title}
                        </button>
                        <p className="text-xs text-slate-600 line-clamp-1">
                          Custody: {item.dropoffLocation || 'With finder'}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <select
                          aria-label={`Availability for ${item.title}`}
                          value={item.availabilityStatus}
                          disabled={item.availabilityStatus === 'returned' || busyId === item.id}
                          onChange={async (e) => {
                            const nextStatus = e.target.value as FoundAvailabilityStatus;
                            setBusyId(item.id);
                            setFeedback(null);
                            try {
                              await updateFoundAvailability(item.id, nextStatus);
                              setMyFound((prev) =>
                                prev.map((it) =>
                                  it.id === item.id
                                    ? { ...it, availabilityStatus: nextStatus }
                                    : it
                                )
                              );
                              setFeedback({
                                type: 'ok',
                                text:
                                  nextStatus === 'returned'
                                    ? 'Item marked as returned.'
                                    : 'Item availability updated.',
                              });
                              onChanged?.();
                            } catch (err) {
                              setFeedback({
                                type: 'err',
                                text: formatFirestoreErrorMessage(err),
                              });
                            } finally {
                              setBusyId(null);
                              await loadDashboard();
                            }
                          }}
                          className="px-3 py-1.5 text-xs font-medium bg-white border border-slate-300 rounded-lg disabled:opacity-60"
                        >
                          <option value="available">Available</option>
                          <option value="claim_pending">Claim Pending</option>
                          <option value="returned">Returned (Final)</option>
                        </select>

                        {item.availabilityStatus !== 'returned' && (
                          <>
                            <button
                              type="button"
                              disabled={busyId === item.id}
                              onClick={async () => {
                                setBusyId(item.id);
                                setFeedback(null);
                                try {
                                  await updateFoundAvailability(item.id, 'returned');
                                  setMyFound((prev) =>
                                    prev.map((it) =>
                                      it.id === item.id
                                        ? { ...it, availabilityStatus: 'returned' }
                                        : it
                                    )
                                  );
                                  setFeedback({
                                    type: 'ok',
                                    text: 'Item marked as returned to owner.',
                                  });
                                  onChanged?.();
                                } catch (err) {
                                  setFeedback({
                                    type: 'err',
                                    text: formatFirestoreErrorMessage(err),
                                  });
                                } finally {
                                  setBusyId(null);
                                  await loadDashboard();
                                }
                              }}
                              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 rounded-lg"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                              Mark Returned
                            </button>
                            <button
                              type="button"
                              disabled={busyId === item.id}
                              onClick={() =>
                                onOpenReportModal('found', { ...item, reportType: 'found' })
                              }
                              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 disabled:opacity-60 rounded-lg"
                            >
                              <Edit3 className="w-3.5 h-3.5" aria-hidden="true" />
                              Edit
                            </button>
                            {confirmDeleteId === item.id ? (
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  disabled={busyId === item.id}
                                  onClick={async () => {
                                    setBusyId(item.id);
                                    setFeedback(null);
                                    try {
                                      await deleteFoundItem(item.id, item.imagePath);
                                      setConfirmDeleteId(null);
                                      setFeedback({ type: 'ok', text: 'Found report deleted.' });
                                      onChanged?.();
                                    } catch (err) {
                                      setFeedback({
                                        type: 'err',
                                        text: formatFirestoreErrorMessage(err),
                                      });
                                    } finally {
                                      setBusyId(null);
                                      await loadDashboard();
                                    }
                                  }}
                                  className="px-2.5 py-1.5 text-xs font-semibold text-white bg-red-700 hover:bg-red-800 disabled:opacity-60 rounded-lg"
                                >
                                  Confirm
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(null)}
                                  className="px-2 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900"
                                >
                                  Cancel
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                disabled={busyId === item.id}
                                onClick={() => setConfirmDeleteId(item.id)}
                                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-60 rounded-lg"
                              >
                                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                                Delete
                              </button>
                            )}
                          </>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Claims Tab */}
          {tab === 'claims' && (
            <div className="space-y-6">
              <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="px-6 py-4 border-b border-slate-200 bg-slate-50">
                  <h2 className="text-sm font-bold text-[#0B1F3A]">
                    Incoming Claims to Review ({incomingClaims.length})
                  </h2>
                </div>
                {incomingClaims.length === 0 ? (
                  <p className="p-6 text-xs text-slate-500">
                    No ownership or match claims have been submitted on your reports yet.
                  </p>
                ) : (
                  <div className="divide-y divide-slate-200">
                    {incomingClaims.map((claim) => (
                      <div key={claim.id} className="p-6 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <p className="text-xs text-slate-500">
                              {claim.itemType === 'found' ? 'Found Item' : 'Lost Item'} · From{' '}
                              <span className="font-medium text-slate-700">{claim.claimantName}</span>
                              {claim.claimantEmail ? ` (${claim.claimantEmail})` : ''}
                            </p>
                            <h3 className="text-base font-bold text-[#0B1F3A]">
                              {claim.itemTitle}
                            </h3>
                          </div>
                          <span className="text-xs font-semibold text-blue-700 capitalize">
                            Status: {claim.status}
                          </span>
                        </div>

                        <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 text-xs space-y-1.5">
                          <p>
                            <span className="font-semibold text-[#0B1F3A]">Claimant Proof: </span>
                            {claim.proofDescription}
                          </p>
                          {claim.identifyingMarks && (
                            <p>
                              <span className="font-semibold text-[#0B1F3A]">
                                Identifying Marks:{' '}
                              </span>
                              {claim.identifyingMarks}
                            </p>
                          )}
                          {secretsByItem[claim.itemId] && (
                            <p className="text-blue-800 pt-1 border-t border-slate-200">
                              <span className="font-semibold">Your Private Verification Secret: </span>
                              {secretsByItem[claim.itemId]}
                            </p>
                          )}
                        </div>

                        {claim.status === 'pending' ? (
                          <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
                            <input
                              type="text"
                              maxLength={500}
                              value={resolutionDraft[claim.id] || ''}
                              onChange={(e) =>
                                setResolutionDraft((prev) => ({
                                  ...prev,
                                  [claim.id]: e.target.value,
                                }))
                              }
                              placeholder="Optional note (e.g., handover time or reason for rejection)"
                              className="flex-1 px-3 py-2 text-xs border border-slate-300 rounded-lg"
                            />
                            <button
                              type="button"
                              disabled={busyId === claim.id}
                              onClick={() => handleClaimDecision(claim, 'approved')}
                              className="px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg whitespace-nowrap"
                            >
                              Accept Claim
                            </button>
                            <button
                              type="button"
                              disabled={busyId === claim.id}
                              onClick={() => handleClaimDecision(claim, 'rejected')}
                              className="px-4 py-2 text-xs font-semibold text-red-700 bg-white border border-red-300 hover:bg-red-50 rounded-lg whitespace-nowrap"
                            >
                              Reject
                            </button>
                          </div>
                        ) : (
                          claim.resolutionNotes && (
                            <p className="text-xs text-slate-600">
                              <span className="font-semibold">Resolution Notes: </span>
                              {claim.resolutionNotes}
                            </p>
                          )
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </section>

              <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="px-6 py-4 border-b border-slate-200 bg-slate-50">
                  <h2 className="text-sm font-bold text-[#0B1F3A]">
                    My Submitted Claims ({submittedClaims.length})
                  </h2>
                </div>
                {submittedClaims.length === 0 ? (
                  <p className="p-6 text-xs text-slate-500">
                    You have not submitted any ownership claims yet.
                  </p>
                ) : (
                  <div className="divide-y divide-slate-200">
                    {submittedClaims.map((claim) => (
                      <div key={claim.id} className="p-6 space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <h3 className="text-sm font-bold text-[#0B1F3A]">{claim.itemTitle}</h3>
                            {claim.claimantEmail && (
                              <p className="text-xs text-slate-500 mt-0.5">
                                {claim.claimantName} · {claim.claimantEmail}
                              </p>
                            )}
                          </div>
                          <span className="text-xs font-semibold text-[#0B1F3A] capitalize">
                            Status: {claim.status}
                          </span>
                        </div>
                        <p className="text-xs text-slate-600">{claim.proofDescription}</p>
                        {claim.resolutionNotes && (
                          <p className="text-xs text-slate-700 bg-slate-50 p-2.5 rounded-lg border border-slate-200">
                            <span className="font-semibold">Notes: </span>
                            {claim.resolutionNotes}
                          </p>
                        )}
                        {claim.status === 'rejected' && (
                          <div className="flex flex-col sm:flex-row gap-2 pt-2">
                            <input
                              type="text"
                              maxLength={500}
                              value={disputeDraft[claim.id] || ''}
                              onChange={(e) =>
                                setDisputeDraft((prev) => ({
                                  ...prev,
                                  [claim.id]: e.target.value,
                                }))
                              }
                              placeholder="Explain why an admin should review this rejected claim..."
                              className="flex-1 px-3 py-2 text-xs border border-slate-300 rounded-lg"
                            />
                            <button
                              type="button"
                              disabled={busyId === claim.id}
                              onClick={() => handleDispute(claim)}
                              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-amber-800 bg-amber-50 border border-amber-300 hover:bg-amber-100 rounded-lg whitespace-nowrap"
                            >
                              <ShieldAlert className="w-3.5 h-3.5" aria-hidden="true" />
                              Raise Dispute
                            </button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          )}

          {/* Recent Activity Tab */}
          {tab === 'activity' && (
            <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
              {notifications.length === 0 ? (
                <p className="p-8 text-xs text-slate-500 text-center">
                  No recent claim or message activity yet.
                </p>
              ) : (
                notifications.slice(0, 20).map((n) => (
                  <div key={n.id} className="p-4 sm:px-6 flex items-center justify-between gap-4">
                    <div>
                      <p className="text-sm font-semibold text-[#0B1F3A]">{n.title}</p>
                      <p className="text-xs text-slate-600 mt-0.5">{n.message}</p>
                    </div>
                    <span className="text-xs font-mono tabular-nums text-slate-400 shrink-0">
                      {n.createdAt?.toDate().toLocaleDateString() || 'Recent'}
                    </span>
                  </div>
                ))
              )}
            </div>
          )}

          {/* Profile & Settings Tab */}
          {tab === 'profile' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <form
                onSubmit={handleSaveProfile}
                className="lg:col-span-8 bg-white border border-slate-200 rounded-xl p-6 space-y-4"
              >
                <h2 className="text-base font-bold text-[#0B1F3A]">
                  Student Profile &amp; Contact Privacy
                </h2>
                <p className="text-xs text-slate-500">
                  Your email, phone number, and Student ID are stored in a private isolated subcollection and are never shown publicly on item cards.
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                  <div>
                    <label
                      htmlFor="prof-name"
                      className="block text-xs font-semibold text-slate-700 mb-1.5"
                    >
                      Display Name
                    </label>
                    <input
                      id="prof-name"
                      type="text"
                      required
                      maxLength={80}
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="prof-dept"
                      className="block text-xs font-semibold text-slate-700 mb-1.5"
                    >
                      Department / Major
                    </label>
                    <input
                      id="prof-dept"
                      type="text"
                      maxLength={80}
                      value={department}
                      onChange={(e) => setDepartment(e.target.value)}
                      placeholder="e.g., Computer Science"
                      className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="prof-sid"
                      className="block text-xs font-semibold text-slate-700 mb-1.5"
                    >
                      Campus Student ID (Private)
                    </label>
                    <input
                      id="prof-sid"
                      type="text"
                      maxLength={32}
                      value={studentId}
                      onChange={(e) => setStudentId(e.target.value)}
                      placeholder="e.g., STU-2026-8412"
                      className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg font-mono"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="prof-phone"
                      className="block text-xs font-semibold text-slate-700 mb-1.5"
                    >
                      Phone (Private, Optional)
                    </label>
                    <input
                      id="prof-phone"
                      type="tel"
                      maxLength={32}
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="(555) 014-8920"
                      className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="prof-pref"
                      className="block text-xs font-semibold text-slate-700 mb-1.5"
                    >
                      Preferred Contact Channel
                    </label>
                    <select
                      id="prof-pref"
                      value={preferredContact}
                      onChange={(e) =>
                        setPreferredContact(e.target.value as 'in_app' | 'email')
                      }
                      className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg"
                    >
                      <option value="in_app">In-App Messaging Only (Recommended)</option>
                      <option value="email">Campus Email Notifications</option>
                    </select>
                  </div>
                  <div>
                    <span className="block text-xs font-semibold text-slate-700 mb-1.5">
                      Verified Account Email
                    </span>
                    <p className="px-3.5 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg text-slate-600 truncate">
                      {privateInfo?.email || user?.email}
                    </p>
                  </div>
                </div>

                <div className="pt-2">
                  <button
                    type="submit"
                    disabled={savingProfile}
                    className="px-5 py-2 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-60 rounded-lg"
                  >
                    {savingProfile ? 'Saving...' : 'Save Profile Changes'}
                  </button>
                </div>
              </form>

              <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-6 space-y-4 h-fit">
                <h2 className="text-base font-bold text-[#0B1F3A]">Account Security</h2>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Role: <span className="font-semibold capitalize">{profile?.role || 'student'}</span> ·
                  Status: <span className="font-semibold capitalize">{profile?.status || 'active'}</span>
                </p>

                <button
                  type="button"
                  onClick={handlePasswordReset}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-[#0B1F3A] bg-white border border-slate-300 hover:bg-slate-50 rounded-lg"
                >
                  <KeyRound className="w-4 h-4" aria-hidden="true" />
                  <span>Send Password Reset Email</span>
                </button>

                <button
                  type="button"
                  onClick={() => (onRequestSignOut ? onRequestSignOut() : void logout())}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-red-700 bg-red-50 border border-red-200 hover:bg-red-100 rounded-lg"
                >
                  <LogOut className="w-4 h-4" aria-hidden="true" />
                  <span>Sign Out</span>
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
