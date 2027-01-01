import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Edit3,
  Flag,
  Lock,
  MessageSquare,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { formatFirestoreErrorMessage } from '../firebase';
import {
  deleteFoundItem,
  deleteLostItem,
  fetchMyClaimForItem,
  getVerificationSecret,
  submitAbuseReport,
  submitClaim,
  updateFoundAvailability,
  updateLostStatus,
} from '../services/firestoreService';
import {
  BLUEPRINT_LIMITS,
  type AbuseReason,
  type Claim,
  type InquiryThread,
  type UnifiedItem,
} from '../types/campus';
import { getItemStatusDisplay } from './ItemCard';

interface ItemDetailModalProps {
  item: UnifiedItem | null;
  onClose: () => void;
  onEdit: (item: UnifiedItem) => void;
  onChanged: () => void;
  onOpenChatWithItem: (item: UnifiedItem) => Promise<InquiryThread | void>;
}

export function ItemDetailModal({
  item,
  onClose,
  onEdit,
  onChanged,
  onOpenChatWithItem,
}: ItemDetailModalProps) {
  const { user, profile, privateInfo, isAdmin } = useAuth();

  const [privateSecret, setPrivateSecret] = useState<string | null>(null);
  const [activeAction, setActiveAction] = useState<'none' | 'claim' | 'report'>('none');

  const [claimantName, setClaimantName] = useState('');
  const [claimantEmail, setClaimantEmail] = useState('');
  const [proofDescription, setProofDescription] = useState('');
  const [identifyingMarks, setIdentifyingMarks] = useState('');

  const [abuseReason, setAbuseReason] = useState<AbuseReason>('spam');
  const [abuseDetails, setAbuseDetails] = useState('');

  const [existingClaim, setExistingClaim] = useState<Claim | null>(null);
  const [resolvedOverride, setResolvedOverride] = useState(false);
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const isOwner = Boolean(user && item && user.uid === item.reporterId);
  const itemKey = item ? `${item.reportType}_${item.id}` : null;
  const prevItemKeyRef = useRef<string | null>(null);

  useEffect(() => {
    const isNewItem = prevItemKeyRef.current !== itemKey;
    prevItemKeyRef.current = itemKey;

    if (isNewItem) {
      setActiveAction('none');
      setClaimantName(profile?.displayName || user?.displayName || '');
      setClaimantEmail(privateInfo?.email || user?.email || '');
      setProofDescription('');
      setIdentifyingMarks('');
      setAbuseDetails('');
      setConfirmDelete(false);
      setErrorMsg(null);
      setSuccessMsg(null);
      setPrivateSecret(null);
      setExistingClaim(null);
      setResolvedOverride(false);
    }

    if (item && item.isValuable && (isOwner || isAdmin)) {
      void getVerificationSecret(item.reportType, item.id)
        .then((sec) => setPrivateSecret(sec?.sensitiveDetails || null))
        .catch(() => setPrivateSecret(null));
    }
    if (item && user && !isOwner) {
      void fetchMyClaimForItem(user.uid, item.id)
        .then((claim) => {
          if (claim) setExistingClaim(claim);
        })
        .catch(() => undefined);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [itemKey, user?.uid, isOwner, isAdmin]);

  if (!item || !user) return null;

  const effectiveItem: UnifiedItem = resolvedOverride
    ? item.reportType === 'found'
      ? { ...item, availabilityStatus: 'returned' }
      : { ...item, status: 'found_by_owner' }
    : item;
  const statusInfo = getItemStatusDisplay(effectiveItem);
  const dateLabel = item.reportType === 'lost' ? 'Last seen' : 'Found on';
  const dateValue = item.reportType === 'lost' ? item.lostDate : item.foundDate;

  const hasActiveClaim = Boolean(existingClaim && existingClaim.status !== 'rejected');

  const handleClaimSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    if (isOwner) {
      setErrorMsg('You cannot submit a claim on your own reported item.');
      return;
    }
    if (statusInfo.isResolved) {
      setErrorMsg('This item has already been resolved or returned.');
      return;
    }
    if (hasActiveClaim && existingClaim) {
      setErrorMsg(
        `You have already submitted a claim for this item (status: ${existingClaim.status}).`
      );
      return;
    }

    const cleanName = claimantName.trim();
    const cleanEmail = claimantEmail.trim().toLowerCase();

    if (cleanName.length < 2) {
      setErrorMsg('Please enter your full name (at least 2 characters).');
      return;
    }
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setErrorMsg('Please enter a valid college email address.');
      return;
    }
    if (proofDescription.trim().length < BLUEPRINT_LIMITS.CLAIM_PROOF_MIN) {
      setErrorMsg(
        `Please provide at least ${BLUEPRINT_LIMITS.CLAIM_PROOF_MIN} characters describing ownership or match proof.`
      );
      return;
    }

    setBusy(true);
    try {
      const claimId = await submitClaim({
        itemId: item.id,
        itemType: item.reportType,
        itemTitle: item.title,
        ownerReporterId: item.reporterId,
        claimantId: user.uid,
        claimantName: cleanName,
        claimantEmail: cleanEmail,
        proofDescription,
        identifyingMarks,
      });
      setExistingClaim({
        id: claimId,
        itemId: item.id,
        itemType: item.reportType,
        itemTitle: item.title,
        ownerReporterId: item.reporterId,
        claimantId: user.uid,
        claimantName: cleanName,
        claimantEmail: cleanEmail,
        proofDescription: proofDescription.trim(),
        identifyingMarks: identifyingMarks.trim(),
        status: 'pending',
        resolutionNotes: '',
        createdAt: null,
        updatedAt: null,
      });
      setSuccessMsg(
        'Claim submitted successfully! The item reporter and campus admin can now review your verification details in the Claims dashboard.'
      );
      setActiveAction('none');
      onChanged();
    } catch (err) {
      setErrorMsg(formatFirestoreErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleAbuseSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (abuseDetails.trim().length < BLUEPRINT_LIMITS.REPORT_DETAILS_MIN) {
      setErrorMsg('Please describe why this listing should be reviewed.');
      return;
    }
    setBusy(true);
    try {
      await submitAbuseReport({
        targetItemId: item.id,
        targetItemType: item.reportType,
        targetItemTitle: item.title,
        reporterId: user.uid,
        reporterName: profile?.displayName || user.displayName || 'Student',
        reason: abuseReason,
        details: abuseDetails,
      });
      setSuccessMsg('Listing flagged for campus administrator review.');
      setActiveAction('none');
    } catch (err) {
      setErrorMsg(formatFirestoreErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleMarkReturned = async () => {
    if (statusInfo.isResolved) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      if (item.reportType === 'found') {
        await updateFoundAvailability(item.id, 'returned');
      } else {
        await updateLostStatus(item.id, 'found_by_owner');
      }
      setResolvedOverride(true);
      setSuccessMsg(
        item.reportType === 'found'
          ? 'Marked as returned to owner.'
          : 'Marked as recovered.'
      );
      onChanged();
    } catch (err) {
      setErrorMsg(formatFirestoreErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    setBusy(true);
    setErrorMsg(null);
    try {
      if (item.reportType === 'lost') {
        await deleteLostItem(item.id, item.imagePath);
      } else {
        await deleteFoundItem(item.id, item.imagePath);
      }
      onChanged();
      onClose();
    } catch (err) {
      setErrorMsg(formatFirestoreErrorMessage(err));
      setBusy(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="detail-modal-title"
      className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 overflow-y-auto"
    >
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-2xl max-h-[92vh] overflow-y-auto">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 sticky top-0 bg-white z-10">
          <div>
            <p className="text-xs font-medium text-slate-500">
              {item.reportType === 'lost' ? 'Lost Item Report' : 'Found Item Report'} ·{' '}
              {item.category}
            </p>
            <h2 id="detail-modal-title" className="text-lg font-bold text-[#0B1F3A]">
              {item.title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close details"
            className="p-2 text-slate-500 hover:text-slate-900 rounded-lg hover:bg-slate-100 transition-colors"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        <div className="p-6 space-y-6">
          {item.imageUrl && (
            <div className="rounded-xl overflow-hidden border border-slate-200 bg-slate-100">
              <img
                src={item.imageUrl}
                alt={item.title}
                referrerPolicy="no-referrer"
                className="w-full max-h-80 object-cover"
              />
            </div>
          )}

          {errorMsg && (
            <div
              role="alert"
              className="p-3.5 rounded-lg bg-red-50 border border-red-200 flex items-start gap-2.5 text-xs text-red-800"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-700" aria-hidden="true" />
              <span>{errorMsg}</span>
            </div>
          )}

          {successMsg && (
            <div
              role="status"
              className="p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 flex items-start gap-2.5 text-xs text-emerald-900"
            >
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-700" aria-hidden="true" />
              <span>{successMsg}</span>
            </div>
          )}

          {/* Structured Key Metadata Grid */}
          <dl className="grid grid-cols-2 sm:grid-cols-4 gap-4 p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs">
            <div>
              <dt className="text-slate-500 font-medium">Status</dt>
              <dd className={`mt-1 font-semibold ${statusInfo.toneClass}`}>{statusInfo.label}</dd>
            </div>
            <div>
              <dt className="text-slate-500 font-medium">Location</dt>
              <dd className="mt-1 font-semibold text-[#0B1F3A]">{item.location}</dd>
            </div>
            <div>
              <dt className="text-slate-500 font-medium">{dateLabel}</dt>
              <dd className="mt-1 font-semibold font-mono tabular-nums text-[#0B1F3A]">
                {dateValue}
              </dd>
            </div>
            <div>
              <dt className="text-slate-500 font-medium">Reported By</dt>
              <dd className="mt-1 font-semibold text-[#0B1F3A]">{item.reporterName}</dd>
            </div>
          </dl>

          {item.reportType === 'found' && item.dropoffLocation && (
            <div className="text-sm text-slate-700">
              <span className="font-semibold text-[#0B1F3A]">Current Custody / Drop-off: </span>
              <span>{item.dropoffLocation}</span>
            </div>
          )}

          <div>
            <h3 className="text-xs font-semibold text-slate-500 mb-1.5">Description</h3>
            <p className="text-sm text-slate-700 leading-relaxed whitespace-pre-line">
              {item.description}
            </p>
          </div>

          {item.isValuable && (
            <div className="p-4 rounded-xl bg-blue-50/70 border border-blue-200 text-xs text-slate-700 space-y-1.5">
              <div className="flex items-center gap-2 font-semibold text-[#0B1F3A]">
                <Lock className="w-4 h-4 text-blue-700" aria-hidden="true" />
                <span>Valuable Item Verification Protection Active</span>
              </div>
              {isOwner || isAdmin ? (
                <p className="text-slate-700">
                  <span className="font-semibold">Private verification notes: </span>
                  {privateSecret || 'Loading or none entered.'}
                </p>
              ) : (
                <p className="text-slate-600">
                  Sensitive identifying details are hidden publicly. Include serial numbers, unique marks, or contents when submitting your ownership claim.
                </p>
              )}
            </div>
          )}

          {/* Action Buttons */}
          {isOwner ? (
            <div className="pt-4 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2.5">
                {!statusInfo.isResolved && (
                  <>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => onEdit(item)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#0B1F3A] bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors"
                    >
                      <Edit3 className="w-3.5 h-3.5" aria-hidden="true" />
                      Edit Report
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={handleMarkReturned}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                      {item.reportType === 'found' ? 'Mark as Returned' : 'Mark as Recovered'}
                    </button>
                  </>
                )}
              </div>

              {!statusInfo.isResolved && (
                <div>
                  {confirmDelete ? (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={handleDelete}
                        className="px-3 py-2 text-xs font-semibold text-white bg-red-700 hover:bg-red-800 rounded-lg"
                      >
                        Confirm Delete
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDelete(false)}
                        className="px-3 py-2 text-xs font-medium text-slate-600 hover:text-slate-900"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(true)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-red-700 hover:bg-red-50 rounded-lg transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      Delete
                    </button>
                  )}
                </div>
              )}
              {statusInfo.isResolved && (
                <p className="text-xs font-medium text-slate-500">
                  This report is already {item.reportType === 'found' ? 'returned' : 'closed'} and cannot be edited or deleted.
                </p>
              )}
            </div>
          ) : (
            <div className="pt-4 border-t border-slate-200 space-y-3">
              {hasActiveClaim && existingClaim && (
                <div
                  role="status"
                  className="p-3 rounded-lg bg-blue-50 border border-blue-200 text-xs text-blue-900"
                >
                  You have already submitted a claim for this item (status:{' '}
                  <span className="font-semibold capitalize">{existingClaim.status}</span>). You can
                  track it under <span className="font-semibold">Dashboard → My Claims</span>.
                </div>
              )}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2.5">
                  {!statusInfo.isResolved && !hasActiveClaim && (
                    <button
                      type="button"
                      onClick={() =>
                        setActiveAction(activeAction === 'claim' ? 'none' : 'claim')
                      }
                      className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors"
                    >
                      <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                      {item.reportType === 'found' ? 'Claim Item' : 'I Found This Item'}
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={busy}
                    onClick={async () => {
                      setErrorMsg(null);
                      setBusy(true);
                      try {
                        await onOpenChatWithItem(item);
                      } catch (err) {
                        setErrorMsg(formatFirestoreErrorMessage(err));
                      } finally {
                        setBusy(false);
                      }
                    }}
                    className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-[#0B1F3A] bg-white border border-slate-300 hover:bg-slate-50 disabled:opacity-60 rounded-lg transition-colors"
                  >
                    <MessageSquare className="w-4 h-4" aria-hidden="true" />
                    Message Reporter
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() =>
                    setActiveAction(activeAction === 'report' ? 'none' : 'report')
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-600 hover:text-red-700 hover:bg-red-50 rounded-lg transition-colors"
                >
                  <Flag className="w-3.5 h-3.5" aria-hidden="true" />
                  Report Listing
                </button>
              </div>
            </div>
          )}

          {/* Claim Submission Form */}
          {activeAction === 'claim' && !isOwner && !hasActiveClaim && (
            <form
              onSubmit={handleClaimSubmit}
              className="p-5 rounded-xl bg-slate-50 border border-slate-200 space-y-4"
            >
              <h3 className="text-sm font-bold text-[#0B1F3A]">
                {item.reportType === 'found'
                  ? 'Submit Ownership Verification Claim'
                  : 'Report Match / Found Item'}
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="claim-name"
                    className="block text-xs font-semibold text-slate-700 mb-1.5"
                  >
                    Full Name
                  </label>
                  <input
                    id="claim-name"
                    type="text"
                    required
                    minLength={2}
                    maxLength={BLUEPRINT_LIMITS.DISPLAY_NAME_MAX}
                    value={claimantName}
                    onChange={(e) => setClaimantName(e.target.value)}
                    placeholder="Your full name"
                    className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
                <div>
                  <label
                    htmlFor="claim-email"
                    className="block text-xs font-semibold text-slate-700 mb-1.5"
                  >
                    College Email
                  </label>
                  <input
                    id="claim-email"
                    type="email"
                    required
                    maxLength={BLUEPRINT_LIMITS.EMAIL_MAX}
                    value={claimantEmail}
                    onChange={(e) => setClaimantEmail(e.target.value)}
                    placeholder="name@college.edu"
                    className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
              </div>
              <div>
                <label
                  htmlFor="claim-proof"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  Proof of Ownership / Match Details
                </label>
                <textarea
                  id="claim-proof"
                  rows={3}
                  required
                  minLength={BLUEPRINT_LIMITS.CLAIM_PROOF_MIN}
                  maxLength={BLUEPRINT_LIMITS.CLAIM_PROOF_MAX}
                  value={proofDescription}
                  onChange={(e) => setProofDescription(e.target.value)}
                  placeholder="Describe where/when you lost or found it, unique contents, lockscreen image, stickers, or serial number..."
                  className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
              <div>
                <label
                  htmlFor="claim-marks"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  Identifying Marks or Serial Info (Optional)
                </label>
                <input
                  id="claim-marks"
                  type="text"
                  maxLength={BLUEPRINT_LIMITS.CLAIM_MARKS_MAX}
                  value={identifyingMarks}
                  onChange={(e) => setIdentifyingMarks(e.target.value)}
                  placeholder="e.g., Engraved initials J.P. on back cover"
                  className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setActiveAction('none')}
                  className="px-3.5 py-2 text-xs font-semibold text-slate-600 hover:text-slate-900"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-60 rounded-lg"
                >
                  {busy ? 'Submitting...' : 'Submit Claim'}
                </button>
              </div>
            </form>
          )}

          {/* Flag / Report Listing Form */}
          {activeAction === 'report' && !isOwner && (
            <form
              onSubmit={handleAbuseSubmit}
              className="p-5 rounded-xl bg-red-50/50 border border-red-200 space-y-4"
            >
              <h3 className="text-sm font-bold text-[#0B1F3A]">
                Flag Inappropriate or Fraudulent Listing
              </h3>
              <div>
                <label
                  htmlFor="abuse-reason"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  Reason
                </label>
                <select
                  id="abuse-reason"
                  value={abuseReason}
                  onChange={(e) => setAbuseReason(e.target.value as AbuseReason)}
                  className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                >
                  <option value="fraudulent_claim">Suspected Fraudulent Listing</option>
                  <option value="spam">Spam or Irrelevant Post</option>
                  <option value="inappropriate_content">Inappropriate Content or PII Exposure</option>
                  <option value="duplicate">Duplicate Report</option>
                  <option value="other">Other Policy Concern</option>
                </select>
              </div>
              <div>
                <label
                  htmlFor="abuse-details"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  Details for Campus Moderators
                </label>
                <textarea
                  id="abuse-details"
                  rows={2}
                  required
                  minLength={BLUEPRINT_LIMITS.REPORT_DETAILS_MIN}
                  maxLength={BLUEPRINT_LIMITS.REPORT_DETAILS_MAX}
                  value={abuseDetails}
                  onChange={(e) => setAbuseDetails(e.target.value)}
                  placeholder="Provide specific context so admins can review this listing..."
                  className="w-full px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setActiveAction('none')}
                  className="px-3.5 py-2 text-xs font-semibold text-slate-600 hover:text-slate-900"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="px-4 py-2 text-xs font-semibold text-white bg-red-700 hover:bg-red-800 disabled:opacity-60 rounded-lg"
                >
                  {busy ? 'Submitting...' : 'Submit Report'}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
