import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Shield,
  Trash2,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { formatFirestoreErrorMessage } from '../firebase';
import {
  adminHandleAbuseReport,
  adminModerateItem,
  adminResolveClaim,
  adminToggleAdminRole,
  adminUpdateUserStatus,
  deleteFoundItem,
  deleteLostItem,
  fetchAllAdminData,
} from '../services/firestoreService';
import type {
  AbuseReport,
  AdminRoleRecord,
  Claim,
  ClaimStatus,
  FoundItem,
  LostItem,
  ModerationLog,
  ModerationStatus,
  UserProfile,
} from '../types/campus';

type AdminTab = 'items' | 'claims' | 'reports' | 'users' | 'logs';

export function AdminDashboard() {
  const { user, profile, isAdmin } = useAuth();
  const [tab, setTab] = useState<AdminTab>('items');
  const [loading, setLoading] = useState(true);
  const [lostItems, setLostItems] = useState<LostItem[]>([]);
  const [foundItems, setFoundItems] = useState<FoundItem[]>([]);
  const [claims, setClaims] = useState<Claim[]>([]);
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [reports, setReports] = useState<AbuseReport[]>([]);
  const [logs, setLogs] = useState<ModerationLog[]>([]);
  const [admins, setAdmins] = useState<AdminRoleRecord[]>([]);

  const [itemFilter, setItemFilter] = useState('');
  const [notesDraft, setNotesDraft] = useState<Record<string, string>>({});
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const loadAdminConsole = useCallback(async () => {
    if (!isAdmin) return;
    setLoading(true);
    try {
      const data = await fetchAllAdminData();
      setLostItems(data.lostItems);
      setFoundItems(data.foundItems);
      setClaims(data.claims);
      setUsers(data.users);
      setReports(data.reports);
      setLogs(data.logs);
      setAdmins(data.admins);
    } finally {
      setLoading(false);
    }
  }, [isAdmin]);

  useEffect(() => {
    void loadAdminConsole();
  }, [loadAdminConsole]);

  if (!isAdmin || !user) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
        <Shield className="w-8 h-8 text-red-700 mx-auto mb-3" aria-hidden="true" />
        <h2 className="text-lg font-bold text-[#0B1F3A]">Administrator Access Required</h2>
        <p className="text-sm text-slate-600 mt-1">
          This area is protected by role-based Firestore security rules.
        </p>
      </div>
    );
  }

  const adminName = profile?.displayName || user.displayName || 'Campus Admin';
  const totalReturned =
    foundItems.filter((i) => i.availabilityStatus === 'returned').length +
    lostItems.filter((i) => i.status === 'found_by_owner' || i.status === 'closed').length;
  const openDisputes = claims.filter((c) => c.status === 'disputed').length;
  const openAbuse = reports.filter((r) => r.status === 'open').length;

  const combinedItems = [
    ...lostItems.map((i) => ({ ...i, reportType: 'lost' as const })),
    ...foundItems.map((i) => ({ ...i, reportType: 'found' as const })),
  ].filter(
    (item) =>
      !itemFilter.trim() ||
      item.title.toLowerCase().includes(itemFilter.toLowerCase()) ||
      item.reporterName.toLowerCase().includes(itemFilter.toLowerCase())
  );

  const adminUids = new Set(admins.map((a) => a.uid));

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#0B1F3A]">Admin Moderation Console</h1>
          <p className="text-sm text-slate-600 mt-1">
            Monitor campus reports, resolve ownership disputes, manage accounts, and audit moderation logs.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadAdminConsole()}
          className="px-4 py-2 text-xs font-semibold text-[#0B1F3A] bg-white border border-slate-300 hover:bg-slate-50 rounded-lg self-start"
        >
          Refresh Console Data
        </button>
      </div>

      {/* KPI Metrics Strip */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500">Lost Reports</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-[#0B1F3A] mt-1">
            {lostItems.length}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500">Found Reports</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-[#0B1F3A] mt-1">
            {foundItems.length}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500">Returned / Closed</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-emerald-700 mt-1">
            {totalReturned}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500">Disputed Claims</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-amber-700 mt-1">
            {openDisputes}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500">Flagged Queue</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-red-700 mt-1">
            {openAbuse}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500">Student Accounts</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-[#0B1F3A] mt-1">
            {users.length}
          </p>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-1 p-1 bg-slate-100 rounded-lg w-fit">
        {(
          [
            ['items', `All Reports (${combinedItems.length})`],
            ['claims', `Claims & Disputes (${claims.length})`],
            ['reports', `Flagged Listings (${reports.length})`],
            ['users', `Users (${users.length})`],
            ['logs', `Audit Logs (${logs.length})`],
          ] as Array<[AdminTab, string]>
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
          Loading administrative records...
        </div>
      ) : (
        <>
          {/* All Reports */}
          {tab === 'items' && (
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="p-4 border-b border-slate-200 bg-slate-50">
                <input
                  type="search"
                  value={itemFilter}
                  onChange={(e) => setItemFilter(e.target.value)}
                  placeholder="Search reports by title or reporter..."
                  className="w-full max-w-md px-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg"
                />
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                    <tr>
                      <th className="px-4 py-3 font-semibold">Item</th>
                      <th className="px-4 py-3 font-semibold">Type</th>
                      <th className="px-4 py-3 font-semibold">Reporter</th>
                      <th className="px-4 py-3 font-semibold">Moderation</th>
                      <th className="px-4 py-3 font-semibold text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {combinedItems.map((item) => (
                      <tr key={`${item.reportType}_${item.id}`} className="hover:bg-slate-50">
                        <td className="px-4 py-3 font-semibold text-[#0B1F3A]">
                          {item.title}
                          <p className="text-[11px] font-normal text-slate-500">
                            {item.category} · {item.location}
                          </p>
                        </td>
                        <td className="px-4 py-3 capitalize">{item.reportType}</td>
                        <td className="px-4 py-3">{item.reporterName}</td>
                        <td className="px-4 py-3">
                          <select
                            aria-label={`Moderation status for ${item.title}`}
                            value={item.moderationStatus}
                            onChange={async (e) => {
                              await adminModerateItem({
                                itemType: item.reportType,
                                itemId: item.id,
                                itemTitle: item.title,
                                reporterId: item.reporterId,
                                moderationStatus: e.target.value as ModerationStatus,
                                adminId: user.uid,
                                adminName,
                              });
                              setFeedback({ type: 'ok', text: `Updated "${item.title}" moderation status.` });
                              await loadAdminConsole();
                            }}
                            className="px-2.5 py-1 bg-white border border-slate-300 rounded-md"
                          >
                            <option value="approved">Approved</option>
                            <option value="flagged">Flagged</option>
                            <option value="removed">Removed</option>
                          </select>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            onClick={async () => {
                              if (item.reportType === 'lost') {
                                await deleteLostItem(item.id, item.imagePath);
                              } else {
                                await deleteFoundItem(item.id, item.imagePath);
                              }
                              setFeedback({ type: 'ok', text: `Deleted "${item.title}".` });
                              await loadAdminConsole();
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-red-700 hover:bg-red-50 rounded-md font-semibold"
                          >
                            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                            Delete
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Claims & Disputes */}
          {tab === 'claims' && (
            <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-200">
              {claims.length === 0 ? (
                <p className="p-8 text-xs text-slate-500 text-center">No claims recorded yet.</p>
              ) : (
                claims.map((claim) => (
                  <div key={claim.id} className="p-5 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-xs text-slate-500">
                          Claimant: <span className="font-medium text-slate-700">{claim.claimantName}</span>
                          {claim.claimantEmail ? ` (${claim.claimantEmail})` : ''} · Item Type: {claim.itemType}
                        </p>
                        <h3 className="text-sm font-bold text-[#0B1F3A]">{claim.itemTitle}</h3>
                      </div>
                      <span className="text-xs font-semibold capitalize text-blue-700">
                        {claim.status}
                      </span>
                    </div>
                    <div className="text-xs text-slate-700 bg-slate-50 p-3 rounded-lg border border-slate-200 space-y-1">
                      <p>
                        <span className="font-semibold text-[#0B1F3A]">Proof of Ownership: </span>
                        {claim.proofDescription}
                      </p>
                      {claim.identifyingMarks && (
                        <p>
                          <span className="font-semibold text-[#0B1F3A]">Identifying Marks: </span>
                          {claim.identifyingMarks}
                        </p>
                      )}
                    </div>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        type="text"
                        maxLength={500}
                        value={notesDraft[claim.id] ?? claim.resolutionNotes ?? ''}
                        onChange={(e) =>
                          setNotesDraft((prev) => ({ ...prev, [claim.id]: e.target.value }))
                        }
                        placeholder="Admin resolution notes..."
                        className="flex-1 px-3 py-1.5 text-xs border border-slate-300 rounded-lg"
                      />
                      {(claim.status === 'pending' || claim.status === 'disputed') && (
                        <>
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                await adminResolveClaim({
                                  claim,
                                  status: 'approved',
                                  resolutionNotes:
                                    notesDraft[claim.id] ?? claim.resolutionNotes ?? '',
                                  adminId: user.uid,
                                  adminName,
                                });
                                setFeedback({ type: 'ok', text: 'Claim approved.' });
                                await loadAdminConsole();
                              } catch (err) {
                                setFeedback({
                                  type: 'err',
                                  text: formatFirestoreErrorMessage(err),
                                });
                              }
                            }}
                            className="px-3 py-1.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg whitespace-nowrap"
                          >
                            Approve
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                await adminResolveClaim({
                                  claim,
                                  status: 'rejected',
                                  resolutionNotes:
                                    notesDraft[claim.id] ?? claim.resolutionNotes ?? '',
                                  adminId: user.uid,
                                  adminName,
                                });
                                setFeedback({ type: 'ok', text: 'Claim rejected.' });
                                await loadAdminConsole();
                              } catch (err) {
                                setFeedback({
                                  type: 'err',
                                  text: formatFirestoreErrorMessage(err),
                                });
                              }
                            }}
                            className="px-3 py-1.5 text-xs font-semibold text-red-700 bg-white border border-red-300 hover:bg-red-50 rounded-lg whitespace-nowrap"
                          >
                            Reject
                          </button>
                        </>
                      )}
                      <select
                        aria-label={`Resolve claim ${claim.id}`}
                        value={claim.status}
                        onChange={async (e) => {
                          try {
                            await adminResolveClaim({
                              claim,
                              status: e.target.value as ClaimStatus,
                              resolutionNotes: notesDraft[claim.id] ?? claim.resolutionNotes ?? '',
                              adminId: user.uid,
                              adminName,
                            });
                            setFeedback({ type: 'ok', text: `Claim updated to ${e.target.value}.` });
                            await loadAdminConsole();
                          } catch (err) {
                            setFeedback({
                              type: 'err',
                              text: formatFirestoreErrorMessage(err),
                            });
                          }
                        }}
                        className="px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg font-medium"
                      >
                        <option value="pending">Pending</option>
                        <option value="approved">Approved</option>
                        <option value="rejected">Rejected</option>
                        <option value="disputed">Disputed</option>
                        <option value="resolved">Resolved</option>
                      </select>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {/* Flagged Listings */}
          {tab === 'reports' && (
            <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-200">
              {reports.length === 0 ? (
                <p className="p-8 text-xs text-slate-500 text-center">
                  No flagged or fraudulent listing reports in the queue.
                </p>
              ) : (
                reports.map((rep) => (
                  <div key={rep.id} className="p-5 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-xs text-slate-500">
                          Reason: {rep.reason} · Flagged by {rep.reporterName}
                        </p>
                        <h3 className="text-sm font-bold text-[#0B1F3A]">{rep.targetItemTitle}</h3>
                      </div>
                      <span className="text-xs font-semibold capitalize text-red-700">
                        {rep.status}
                      </span>
                    </div>
                    <p className="text-xs text-slate-700">{rep.details}</p>
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        type="text"
                        maxLength={500}
                        value={notesDraft[rep.id] ?? rep.adminNotes ?? ''}
                        onChange={(e) =>
                          setNotesDraft((prev) => ({ ...prev, [rep.id]: e.target.value }))
                        }
                        placeholder="Moderator notes..."
                        className="flex-1 min-w-[200px] px-3 py-1.5 text-xs border border-slate-300 rounded-lg"
                      />
                      <button
                        type="button"
                        onClick={async () => {
                          await adminHandleAbuseReport({
                            report: rep,
                            status: 'action_taken',
                            adminNotes: notesDraft[rep.id] || 'Removed listing after review.',
                            removeTargetItem: true,
                            adminId: user.uid,
                            adminName,
                          });
                          setFeedback({ type: 'ok', text: 'Listing removed and report closed.' });
                          await loadAdminConsole();
                        }}
                        className="px-3.5 py-1.5 text-xs font-semibold text-white bg-red-700 hover:bg-red-800 rounded-lg"
                      >
                        Remove Listing
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await adminHandleAbuseReport({
                            report: rep,
                            status: 'dismissed',
                            adminNotes: notesDraft[rep.id] || 'No violation found.',
                            removeTargetItem: false,
                            adminId: user.uid,
                            adminName,
                          });
                          setFeedback({ type: 'ok', text: 'Report dismissed.' });
                          await loadAdminConsole();
                        }}
                        className="px-3.5 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg"
                      >
                        Dismiss
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {/* Users */}
          {tab === 'users' && (
            <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <tr>
                    <th className="px-4 py-3 font-semibold">User</th>
                    <th className="px-4 py-3 font-semibold">Department</th>
                    <th className="px-4 py-3 font-semibold">Role</th>
                    <th className="px-4 py-3 font-semibold">Status</th>
                    <th className="px-4 py-3 font-semibold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {users.map((u) => {
                    const isTargetAdmin = u.role === 'admin' || adminUids.has(u.uid);
                    return (
                      <tr key={u.uid} className="hover:bg-slate-50">
                        <td className="px-4 py-3 font-semibold text-[#0B1F3A]">
                          {u.displayName}
                          <p className="text-[11px] font-mono text-slate-400">{u.uid}</p>
                        </td>
                        <td className="px-4 py-3">{u.department || '—'}</td>
                        <td className="px-4 py-3 capitalize">{isTargetAdmin ? 'admin' : 'student'}</td>
                        <td className="px-4 py-3 capitalize">
                          <span
                            className={
                              u.status === 'suspended' ? 'text-red-700 font-semibold' : 'text-emerald-700 font-semibold'
                            }
                          >
                            {u.status}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right space-x-2">
                          {u.uid !== user.uid && (
                            <>
                              <button
                                type="button"
                                onClick={async () => {
                                  await adminUpdateUserStatus({
                                    targetUser: u,
                                    status: u.status === 'active' ? 'suspended' : 'active',
                                    adminId: user.uid,
                                    adminName,
                                  });
                                  await loadAdminConsole();
                                }}
                                className="px-2.5 py-1 border border-slate-300 rounded-md font-semibold hover:bg-slate-100"
                              >
                                {u.status === 'active' ? 'Suspend' : 'Reactivate'}
                              </button>
                              <button
                                type="button"
                                onClick={async () => {
                                  await adminToggleAdminRole({
                                    targetUser: u,
                                    makeAdmin: !isTargetAdmin,
                                    adminId: user.uid,
                                    adminName,
                                  });
                                  await loadAdminConsole();
                                }}
                                className="px-2.5 py-1 border border-blue-200 text-blue-700 rounded-md font-semibold hover:bg-blue-50"
                              >
                                {isTargetAdmin ? 'Revoke Admin' : 'Make Admin'}
                              </button>
                            </>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {/* Moderation Logs */}
          {tab === 'logs' && (
            <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
              {logs.length === 0 ? (
                <p className="p-8 text-xs text-slate-500 text-center">
                  No moderation actions logged yet.
                </p>
              ) : (
                logs.map((log) => (
                  <div key={log.id} className="p-4 sm:px-6 flex items-center justify-between gap-4">
                    <div>
                      <p className="text-xs font-semibold text-[#0B1F3A]">
                        {log.action} · {log.adminName}
                      </p>
                      <p className="text-xs text-slate-600 mt-0.5">{log.summary}</p>
                    </div>
                    <span className="text-[11px] font-mono tabular-nums text-slate-400 shrink-0">
                      {log.createdAt?.toDate().toLocaleString() || 'Logged'}
                    </span>
                  </div>
                ))
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}
