import React, { useEffect, useRef, useState } from 'react';
import {
  Bell,
  Check,
  MessageSquare,
  Send,
  Shield,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  fetchMyInquiries,
  markNotificationRead,
  sendInquiryMessage,
  subscribeToThreadMessages,
} from '../services/firestoreService';
import type { InquiryMessage, InquiryThread } from '../types/campus';

interface MessagingCenterProps {
  initialThreadId?: string | null;
}

export function MessagingCenter({ initialThreadId = null }: MessagingCenterProps) {
  const { user, profile, notifications, unreadCount } = useAuth();
  const [threads, setThreads] = useState<InquiryThread[]>([]);
  const [selectedThreadId, setSelectedThreadId] = useState<string | null>(initialThreadId);
  const [messages, setMessages] = useState<InquiryMessage[]>([]);
  const [loadingThreads, setLoadingThreads] = useState(true);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [activeSubTab, setActiveSubTab] = useState<'messages' | 'notifications'>('messages');
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!user) return;
    setLoadingThreads(true);
    void fetchMyInquiries(user.uid)
      .then((list) => {
        setThreads(list);
        if (initialThreadId) {
          setSelectedThreadId(initialThreadId);
        } else if (list.length > 0 && !selectedThreadId) {
          setSelectedThreadId(list[0].id);
        }
      })
      .finally(() => setLoadingThreads(false));
  }, [user, initialThreadId]);

  useEffect(() => {
    if (!selectedThreadId) {
      setMessages([]);
      return;
    }
    const unsub = subscribeToThreadMessages(selectedThreadId, (msgs) => {
      setMessages(msgs);
      setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: 'smooth' }), 60);
    });
    return unsub;
  }, [selectedThreadId]);

  const selectedThread = threads.find((t) => t.id === selectedThreadId) || null;

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !selectedThread || !draft.trim()) return;
    setSending(true);
    try {
      const bodyText = draft;
      setDraft('');
      await sendInquiryMessage({
        thread: selectedThread,
        senderId: user.uid,
        senderName: profile?.displayName || user.displayName || 'Student',
        body: bodyText,
      });
      setThreads((prev) =>
        prev.map((t) => (t.id === selectedThread.id ? { ...t, lastMessage: bodyText } : t))
      );
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#0B1F3A]">Messages &amp; Notifications</h1>
          <p className="text-sm text-slate-600 mt-1">
            Secure item-specific communication without sharing personal phone numbers or emails.
          </p>
        </div>

        <div className="inline-flex p-1 bg-slate-100 rounded-lg self-start">
          <button
            type="button"
            onClick={() => setActiveSubTab('messages')}
            className={`px-4 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
              activeSubTab === 'messages'
                ? 'bg-white text-[#0B1F3A] shadow-sm'
                : 'text-slate-600 hover:text-[#0B1F3A]'
            }`}
          >
            Conversations ({threads.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveSubTab('notifications')}
            className={`px-4 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
              activeSubTab === 'notifications'
                ? 'bg-white text-[#0B1F3A] shadow-sm'
                : 'text-slate-600 hover:text-[#0B1F3A]'
            }`}
          >
            Notifications ({unreadCount} unread)
          </button>
        </div>
      </div>

      {activeSubTab === 'messages' ? (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden grid grid-cols-1 lg:grid-cols-12 min-h-[520px]">
          {/* Thread List */}
          <aside className="lg:col-span-4 border-b lg:border-b-0 lg:border-r border-slate-200 flex flex-col">
            <div className="px-4 py-3 border-b border-slate-200 bg-slate-50">
              <p className="text-xs font-semibold text-slate-600">Item Threads</p>
            </div>
            {loadingThreads ? (
              <div className="p-6 text-xs text-slate-500">Loading conversations...</div>
            ) : threads.length === 0 ? (
              <div className="p-6 text-center space-y-2 my-auto">
                <MessageSquare className="w-7 h-7 text-slate-300 mx-auto" aria-hidden="true" />
                <p className="text-sm font-semibold text-[#0B1F3A]">No conversations yet</p>
                <p className="text-xs text-slate-500">
                  Open any lost or found item in Browse and click &ldquo;Message Reporter&rdquo; to start a conversation.
                </p>
              </div>
            ) : (
              <ul className="divide-y divide-slate-100 overflow-y-auto max-h-[520px]">
                {threads.map((thread) => {
                  const otherName =
                    thread.reporterId === user?.uid
                      ? thread.inquirerName
                      : thread.reporterName;
                  const active = thread.id === selectedThreadId;
                  return (
                    <li key={thread.id}>
                      <button
                        type="button"
                        onClick={() => setSelectedThreadId(thread.id)}
                        className={`w-full text-left px-4 py-3.5 transition-colors ${
                          active ? 'bg-blue-50/70' : 'hover:bg-slate-50'
                        }`}
                      >
                        <p className="text-xs font-medium text-blue-700">
                          {thread.itemType === 'found' ? 'Found Item' : 'Lost Item'} · {otherName}
                        </p>
                        <p className="text-sm font-bold text-[#0B1F3A] truncate mt-0.5">
                          {thread.itemTitle}
                        </p>
                        {thread.lastMessage && (
                          <p className="text-xs text-slate-500 truncate mt-1">
                            {thread.lastMessage}
                          </p>
                        )}
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </aside>

          {/* Active Chat */}
          <section className="lg:col-span-8 flex flex-col justify-between">
            {selectedThread ? (
              <>
                <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50 flex items-center justify-between gap-4">
                  <div>
                    <h2 className="text-sm font-bold text-[#0B1F3A]">
                      {selectedThread.itemTitle}
                    </h2>
                    <p className="text-xs text-slate-500">
                      With{' '}
                      {selectedThread.reporterId === user?.uid
                        ? selectedThread.inquirerName
                        : selectedThread.reporterName}
                    </p>
                  </div>
                  <div className="hidden sm:flex items-center gap-1.5 text-xs text-slate-500">
                    <Shield className="w-3.5 h-3.5 text-blue-700" aria-hidden="true" />
                    <span>Protected In-App Thread</span>
                  </div>
                </div>

                <div className="flex-1 p-5 space-y-3 overflow-y-auto max-h-[380px] bg-white">
                  {messages.length === 0 ? (
                    <p className="text-xs text-slate-500 text-center py-10">
                      Send the first message below to coordinate verification or campus pickup.
                    </p>
                  ) : (
                    messages.map((msg) => {
                      const isMine = msg.senderId === user?.uid;
                      return (
                        <div
                          key={msg.id}
                          className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
                        >
                          <div
                            className={`max-w-[78%] rounded-xl px-4 py-2.5 text-sm ${
                              isMine
                                ? 'bg-[#0B1F3A] text-white'
                                : 'bg-slate-100 text-slate-900 border border-slate-200'
                            }`}
                          >
                            <p className="text-[11px] opacity-75 mb-1 font-medium">
                              {msg.senderName}
                            </p>
                            <p className="leading-relaxed whitespace-pre-wrap">{msg.body}</p>
                          </div>
                        </div>
                      );
                    })
                  )}
                  <div ref={bottomRef} />
                </div>

                <form
                  onSubmit={handleSend}
                  className="p-4 border-t border-slate-200 bg-slate-50 flex items-center gap-2.5"
                >
                  <input
                    type="text"
                    maxLength={1000}
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    placeholder="Write a message about this item..."
                    aria-label="Message text"
                    className="flex-1 px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                  <button
                    type="submit"
                    disabled={sending || !draft.trim()}
                    className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap"
                  >
                    <Send className="w-4 h-4" aria-hidden="true" />
                    <span>Send</span>
                  </button>
                </form>
              </>
            ) : (
              <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
                <MessageSquare className="w-8 h-8 text-slate-300 mb-2" aria-hidden="true" />
                <p className="text-sm font-semibold text-[#0B1F3A]">Select a conversation</p>
                <p className="text-xs text-slate-500 mt-1">
                  Choose an item thread on the left to view and reply to messages.
                </p>
              </div>
            )}
          </section>
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
          {notifications.length === 0 ? (
            <div className="p-10 text-center space-y-2">
              <Bell className="w-7 h-7 text-slate-300 mx-auto" aria-hidden="true" />
              <p className="text-sm font-semibold text-[#0B1F3A]">No notifications yet</p>
              <p className="text-xs text-slate-500">
                Alerts for new ownership claims, status changes, and messages will appear here.
              </p>
            </div>
          ) : (
            notifications.map((notif) => (
              <div
                key={notif.id}
                className={`p-4 sm:px-6 flex items-start justify-between gap-4 ${
                  notif.isRead ? 'bg-white' : 'bg-blue-50/40'
                }`}
              >
                <div className="space-y-1">
                  <p className="text-sm font-bold text-[#0B1F3A]">{notif.title}</p>
                  <p className="text-xs text-slate-600 leading-relaxed">{notif.message}</p>
                  <p className="text-[11px] text-slate-400 font-mono tabular-nums">
                    From {notif.senderName} ·{' '}
                    {notif.createdAt?.toDate().toLocaleString() || 'Just now'}
                  </p>
                </div>
                {!notif.isRead ? (
                  <button
                    type="button"
                    onClick={() => void markNotificationRead(notif.id)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-blue-700 bg-white border border-blue-200 hover:bg-blue-50 rounded-lg shrink-0"
                  >
                    <Check className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Mark Read</span>
                  </button>
                ) : (
                  <span className="text-xs text-slate-400 shrink-0">Read</span>
                )}
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}
