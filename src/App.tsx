import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  LogOut,
  Menu,
  Plus,
  Search,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { AdminDashboard } from './components/AdminDashboard';
import { AuthPortal } from './components/AuthPortal';
import { ConfirmSignOutModal } from './components/ConfirmSignOutModal';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ItemCard } from './components/ItemCard';
import { ItemDetailModal } from './components/ItemDetailModal';
import { MessagingCenter } from './components/MessagingCenter';
import { ReportItemModal } from './components/ReportItemModal';
import { SetupGuideModal } from './components/SetupGuideModal';
import { StudentDashboard } from './components/StudentDashboard';
import { VerifyEmailGate } from './components/VerifyEmailGate';
import { AuthProvider, useAuth } from './context/AuthContext';
import { formatFirestoreErrorMessage } from './firebase';
import {
  fetchApprovedFoundItems,
  fetchApprovedLostItems,
  startOrGetInquiryThread,
} from './services/firestoreService';
import {
  CAMPUS_LOCATIONS,
  ITEM_CATEGORIES,
  type UnifiedItem,
} from './types/campus';

type AppPage = 'browse' | 'dashboard' | 'messages' | 'admin';

function CampusAppShell() {
  const {
    user,
    authReady,
    emailVerified,
    authError,
    clearAuthError,
    profile,
    isAdmin,
    unreadCount,
    logout,
  } = useAuth();

  const [page, setPage] = useState<AppPage>('browse');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [setupGuideOpen, setSetupGuideOpen] = useState(false);
  const [signOutModalOpen, setSignOutModalOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [signOutError, setSignOutError] = useState<string | null>(null);

  // Browse directory state
  const [items, setItems] = useState<UnifiedItem[]>([]);
  const [loadingItems, setLoadingItems] = useState(false);
  const [directoryError, setDirectoryError] = useState<string | null>(null);
  const [refreshTick, setRefreshTick] = useState(0);

  // Search & filters
  const [searchTerm, setSearchTerm] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | 'lost' | 'found'>('all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [locationFilter, setLocationFilter] = useState<string>('all');
  const [dateFilter, setDateFilter] = useState<string>('');
  const [sortOrder, setSortOrder] = useState<'newest' | 'oldest' | 'title'>('newest');
  const [showFilters, setShowFilters] = useState(false);

  // Modals & messaging
  const [reportModalOpen, setReportModalOpen] = useState(false);
  const [reportInitialType, setReportInitialType] = useState<'lost' | 'found'>('lost');
  const [editingItem, setEditingItem] = useState<UnifiedItem | null>(null);
  const [selectedItem, setSelectedItem] = useState<UnifiedItem | null>(null);
  const [activeThreadId, setActiveThreadId] = useState<string | null>(null);

  const loadDirectory = useCallback(async () => {
    if (!user || !emailVerified) return;
    setLoadingItems(true);
    setDirectoryError(null);
    try {
      const [lostList, foundList] = await Promise.all([
        fetchApprovedLostItems(),
        fetchApprovedFoundItems(),
      ]);
      const merged: UnifiedItem[] = [
        ...lostList.map((i) => ({ ...i, reportType: 'lost' as const })),
        ...foundList.map((i) => ({ ...i, reportType: 'found' as const })),
      ];
      setItems(merged);
      setSelectedItem((prev) => {
        if (!prev) return null;
        return merged.find((m) => m.id === prev.id && m.reportType === prev.reportType) || prev;
      });
    } catch (error) {
      setDirectoryError(formatFirestoreErrorMessage(error));
    } finally {
      setLoadingItems(false);
    }
  }, [user, emailVerified]);

  useEffect(() => {
    if (authReady && user && emailVerified) {
      void loadDirectory();
    }
  }, [authReady, user, emailVerified, loadDirectory, refreshTick]);

  const filteredItems = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    const list = items.filter((item) => {
      if (typeFilter !== 'all' && item.reportType !== typeFilter) return false;
      if (categoryFilter !== 'all' && item.category !== categoryFilter) return false;
      if (locationFilter !== 'all' && item.location !== locationFilter) return false;
      const itemDate = item.reportType === 'lost' ? item.lostDate : item.foundDate;
      if (dateFilter && itemDate < dateFilter) return false;
      if (q) {
        const hay = `${item.title} ${item.description} ${item.category} ${item.location} ${item.reporterName}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (sortOrder === 'title') return a.title.localeCompare(b.title);
      const aMs = a.createdAt?.toMillis() ?? 0;
      const bMs = b.createdAt?.toMillis() ?? 0;
      return sortOrder === 'newest' ? bMs - aMs : aMs - bMs;
    });
  }, [items, searchTerm, typeFilter, categoryFilter, locationFilter, dateFilter, sortOrder]);

  const handleOpenReportModal = (type: 'lost' | 'found', item?: UnifiedItem) => {
    setReportInitialType(type);
    setEditingItem(item || null);
    setReportModalOpen(true);
  };

  const handleOpenChatWithItem = async (item: UnifiedItem) => {
    if (!user) return;
    const thread = await startOrGetInquiryThread({
      itemId: item.id,
      itemType: item.reportType,
      itemTitle: item.title,
      reporterId: item.reporterId,
      reporterName: item.reporterName,
      inquirerId: user.uid,
      inquirerName: profile?.displayName || user.displayName || 'Student',
    });
    setSelectedItem(null);
    setActiveThreadId(thread.id);
    setPage('messages');
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <p className="text-sm font-medium text-slate-600">Connecting to Campus Lost &amp; Found...</p>
      </div>
    );
  }

  if (!user) {
    return (
      <>
        <AuthPortal onOpenSetupGuide={() => setSetupGuideOpen(true)} />
        <SetupGuideModal
          isOpen={setupGuideOpen}
          onClose={() => setSetupGuideOpen(false)}
        />
      </>
    );
  }

  if (!emailVerified) {
    return <VerifyEmailGate />;
  }

  const navigate = (next: AppPage) => {
    setPage(next);
    setMobileMenuOpen(false);
  };

  const requestSignOut = () => {
    setMobileMenuOpen(false);
    setSignOutError(null);
    setSignOutModalOpen(true);
  };

  const handleConfirmLogout = async () => {
    setSigningOut(true);
    setSignOutError(null);
    try {
      await logout();
      setSignOutModalOpen(false);
      setSelectedItem(null);
      setReportModalOpen(false);
      setSetupGuideOpen(false);
      setPage('browse');
    } catch (err) {
      setSignOutError(formatFirestoreErrorMessage(err));
    } finally {
      setSigningOut(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      {/* Top Bar Contract: 3 zones separated by gap-8 */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single text element wordmark */}
          <button
            type="button"
            onClick={() => navigate('browse')}
            className="text-lg font-bold tracking-tight text-[#0B1F3A] whitespace-nowrap shrink-0 text-left"
          >
            Campus Lost &amp; Found
          </button>

          {/* Zone 2: 4-5 concise single-line nav links */}
          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600"
          >
            <button
              type="button"
              onClick={() => navigate('browse')}
              className={`whitespace-nowrap shrink-0 transition-colors ${
                page === 'browse'
                  ? 'text-[#0B1F3A] font-semibold underline underline-offset-8 decoration-2 decoration-blue-700'
                  : 'hover:text-[#0B1F3A]'
              }`}
            >
              Browse
            </button>
            <button
              type="button"
              onClick={() => navigate('dashboard')}
              className={`whitespace-nowrap shrink-0 transition-colors ${
                page === 'dashboard'
                  ? 'text-[#0B1F3A] font-semibold underline underline-offset-8 decoration-2 decoration-blue-700'
                  : 'hover:text-[#0B1F3A]'
              }`}
            >
              Dashboard
            </button>
            <button
              type="button"
              onClick={() => navigate('messages')}
              className={`whitespace-nowrap shrink-0 transition-colors ${
                page === 'messages'
                  ? 'text-[#0B1F3A] font-semibold underline underline-offset-8 decoration-2 decoration-blue-700'
                  : 'hover:text-[#0B1F3A]'
              }`}
            >
              {unreadCount > 0 ? `Messages (${unreadCount})` : 'Messages'}
            </button>
            {isAdmin && (
              <button
                type="button"
                onClick={() => navigate('admin')}
                className={`whitespace-nowrap shrink-0 transition-colors ${
                  page === 'admin'
                    ? 'text-[#0B1F3A] font-semibold underline underline-offset-8 decoration-2 decoration-blue-700'
                    : 'hover:text-[#0B1F3A]'
                }`}
              >
                Admin
              </button>
            )}
            <button
              type="button"
              onClick={() => setSetupGuideOpen(true)}
              className="whitespace-nowrap shrink-0 hover:text-[#0B1F3A] transition-colors"
            >
              Setup
            </button>
          </nav>

          {/* Zone 3: 1 primary action + mobile menu button */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => handleOpenReportModal('lost')}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>Report Item</span>
            </button>

            <button
              type="button"
              onClick={requestSignOut}
              className="hidden md:inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 hover:text-red-700 hover:bg-red-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Sign Out</span>
            </button>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label="Toggle navigation menu"
              className="md:hidden p-2 text-slate-700 hover:bg-slate-100 rounded-lg"
            >
              {mobileMenuOpen ? (
                <X className="w-5 h-5" aria-hidden="true" />
              ) : (
                <Menu className="w-5 h-5" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>

        {/* Mobile Nav Drawer */}
        {mobileMenuOpen && (
          <div className="md:hidden border-t border-slate-200 bg-white px-4 py-3 space-y-1">
            <button
              type="button"
              onClick={() => navigate('browse')}
              className="block w-full text-left px-3 py-2 text-sm font-medium rounded-lg hover:bg-slate-50"
            >
              Browse Items
            </button>
            <button
              type="button"
              onClick={() => navigate('dashboard')}
              className="block w-full text-left px-3 py-2 text-sm font-medium rounded-lg hover:bg-slate-50"
            >
              Student Dashboard
            </button>
            <button
              type="button"
              onClick={() => navigate('messages')}
              className="block w-full text-left px-3 py-2 text-sm font-medium rounded-lg hover:bg-slate-50"
            >
              Messages {unreadCount > 0 ? `(${unreadCount})` : ''}
            </button>
            {isAdmin && (
              <button
                type="button"
                onClick={() => navigate('admin')}
                className="block w-full text-left px-3 py-2 text-sm font-medium rounded-lg hover:bg-slate-50"
              >
                Admin Console
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                setSetupGuideOpen(true);
              }}
              className="block w-full text-left px-3 py-2 text-sm font-medium rounded-lg hover:bg-slate-50"
            >
              Setup Guide
            </button>
            <button
              type="button"
              onClick={requestSignOut}
              className="flex w-full items-center gap-2 text-left px-3 py-2 text-sm font-medium text-red-700 rounded-lg hover:bg-red-50"
            >
              <LogOut className="w-4 h-4" aria-hidden="true" />
              <span>Sign Out</span>
            </button>
          </div>
        )}
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {(authError || directoryError) && (
          <div
            role="alert"
            className="mb-6 p-4 rounded-xl bg-red-50 border border-red-200 text-xs text-red-900 flex items-start justify-between gap-4"
          >
            <span className="break-words">{authError || directoryError}</span>
            <button
              type="button"
              onClick={() => {
                clearAuthError();
                setDirectoryError(null);
              }}
              className="text-red-700 font-semibold hover:underline shrink-0"
            >
              Dismiss
            </button>
          </div>
        )}

        {profile?.status === 'suspended' && (
          <div
            role="alert"
            className="mb-6 p-4 rounded-xl bg-red-50 border border-red-200 text-xs text-red-900"
          >
            Your account is currently suspended from creating new reports or claims. Contact campus administrators if you believe this is an error.
          </div>
        )}

        {page === 'browse' && (
          <div className="space-y-6">
            {/* Directory Hero Strip */}
            <section className="bg-[#0B1F3A] text-white rounded-xl p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
              <div className="space-y-2 max-w-2xl">
                <p className="text-xs font-semibold text-blue-300">
                  Signed in as {profile?.displayName || user.displayName || user.email}
                </p>
                <h1 className="text-2xl sm:text-3xl font-bold tracking-tight [text-wrap:balance]">
                  Campus Lost &amp; Found Directory
                </h1>
                <p className="text-sm text-slate-300 leading-relaxed">
                  Search reported lost and found items across campus buildings, submit verified ownership claims, or message reporters securely.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3 shrink-0">
                <button
                  type="button"
                  onClick={() => handleOpenReportModal('lost')}
                  className="px-4 py-2.5 text-xs font-semibold bg-white text-[#0B1F3A] hover:bg-slate-100 rounded-lg transition-colors whitespace-nowrap"
                >
                  Report Lost Item
                </button>
                <button
                  type="button"
                  onClick={() => handleOpenReportModal('found')}
                  className="px-4 py-2.5 text-xs font-semibold bg-blue-600 text-white hover:bg-blue-500 rounded-lg transition-colors whitespace-nowrap"
                >
                  Report Found Item
                </button>
              </div>
            </section>

            {/* Search & Filter Toolbar */}
            <section className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-4">
              <div className="flex flex-col md:flex-row gap-3">
                <div className="relative flex-1">
                  <Search
                    className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    placeholder="Search by item name, brand, building, or keywords..."
                    aria-label="Search lost and found items"
                    className="w-full pl-10 pr-4 py-2.5 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>

                {/* Segmented Report Type Filter */}
                <div className="inline-flex p-1 bg-slate-100 rounded-lg shrink-0">
                  {(
                    [
                      ['all', 'All Reports'],
                      ['lost', 'Lost'],
                      ['found', 'Found'],
                    ] as const
                  ).map(([val, label]) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setTypeFilter(val)}
                      className={`px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                        typeFilter === val
                          ? 'bg-white text-[#0B1F3A] shadow-sm'
                          : 'text-slate-600 hover:text-[#0B1F3A]'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => setShowFilters((v) => !v)}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-[#0B1F3A] bg-white border border-slate-300 hover:bg-slate-50 rounded-lg whitespace-nowrap"
                >
                  <SlidersHorizontal className="w-4 h-4" aria-hidden="true" />
                  <span>Filters</span>
                </button>
              </div>

              {showFilters && (
                <div className="pt-4 border-t border-slate-200 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <div>
                    <label
                      htmlFor="filter-category"
                      className="block text-xs font-semibold text-slate-600 mb-1"
                    >
                      Category
                    </label>
                    <select
                      id="filter-category"
                      value={categoryFilter}
                      onChange={(e) => setCategoryFilter(e.target.value)}
                      className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
                    >
                      <option value="all">All Categories</option>
                      {ITEM_CATEGORIES.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="filter-location"
                      className="block text-xs font-semibold text-slate-600 mb-1"
                    >
                      Campus Location
                    </label>
                    <select
                      id="filter-location"
                      value={locationFilter}
                      onChange={(e) => setLocationFilter(e.target.value)}
                      className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
                    >
                      <option value="all">All Locations</option>
                      {CAMPUS_LOCATIONS.map((loc) => (
                        <option key={loc} value={loc}>
                          {loc}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="filter-date"
                      className="block text-xs font-semibold text-slate-600 mb-1"
                    >
                      Reported On or After
                    </label>
                    <input
                      id="filter-date"
                      type="date"
                      value={dateFilter}
                      onChange={(e) => setDateFilter(e.target.value)}
                      className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg font-mono"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="filter-sort"
                      className="block text-xs font-semibold text-slate-600 mb-1"
                    >
                      Sort By
                    </label>
                    <select
                      id="filter-sort"
                      value={sortOrder}
                      onChange={(e) =>
                        setSortOrder(e.target.value as 'newest' | 'oldest' | 'title')
                      }
                      className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
                    >
                      <option value="newest">Newest Reports First</option>
                      <option value="oldest">Oldest Reports First</option>
                      <option value="title">Item Name (A–Z)</option>
                    </select>
                  </div>
                </div>
              )}

              <div className="flex items-center justify-between text-xs text-slate-500">
                <span className="font-mono tabular-nums">
                  Showing {filteredItems.length} of {items.length} verified reports
                </span>
                {(searchTerm ||
                  typeFilter !== 'all' ||
                  categoryFilter !== 'all' ||
                  locationFilter !== 'all' ||
                  dateFilter) && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchTerm('');
                      setTypeFilter('all');
                      setCategoryFilter('all');
                      setLocationFilter('all');
                      setDateFilter('');
                    }}
                    className="text-blue-700 font-semibold hover:underline"
                  >
                    Clear All Filters
                  </button>
                )}
              </div>
            </section>

            {/* Directory Grid */}
            {loadingItems ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                {[1, 2, 3, 4, 5, 6].map((idx) => (
                  <div
                    key={idx}
                    className="bg-white border border-slate-200 rounded-xl h-80 animate-pulse p-5 flex flex-col justify-between"
                  >
                    <div className="h-44 bg-slate-100 rounded-lg" />
                    <div className="space-y-2">
                      <div className="h-4 bg-slate-100 rounded w-2/3" />
                      <div className="h-3 bg-slate-100 rounded w-full" />
                    </div>
                  </div>
                ))}
              </div>
            ) : filteredItems.length === 0 ? (
              <div className="bg-white border border-slate-200 rounded-xl p-12 text-center space-y-3">
                <h2 className="text-base font-bold text-[#0B1F3A]">
                  {items.length === 0
                    ? 'No campus reports logged yet'
                    : 'No items match your current filters'}
                </h2>
                <p className="text-xs text-slate-500 max-w-md mx-auto">
                  {items.length === 0
                    ? 'Be the first to report a lost belonging or found campus item so students can reconnect with their property.'
                    : 'Try broadening your search keywords, changing the category, or clearing date filters.'}
                </p>
                <div className="pt-2 flex items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={() => handleOpenReportModal('lost')}
                    className="px-4 py-2 text-xs font-semibold text-white bg-[#0B1F3A] hover:bg-blue-900 rounded-lg"
                  >
                    Report Lost Item
                  </button>
                  <button
                    type="button"
                    onClick={() => handleOpenReportModal('found')}
                    className="px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg"
                  >
                    Report Found Item
                  </button>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                {filteredItems.map((item) => (
                  <ItemCard
                    key={`${item.reportType}_${item.id}`}
                    item={item}
                    onSelect={(it) => setSelectedItem(it)}
                  />
                ))}
              </div>
            )}
          </div>
        )}

        {page === 'dashboard' && (
          <StudentDashboard
            onOpenReportModal={handleOpenReportModal}
            onSelectItem={(it) => setSelectedItem(it)}
            onChanged={() => setRefreshTick((t) => t + 1)}
            onRequestSignOut={requestSignOut}
            refreshTrigger={refreshTick}
          />
        )}

        {page === 'messages' && <MessagingCenter initialThreadId={activeThreadId} />}

        {page === 'admin' && <AdminDashboard />}
      </main>

      <footer className="bg-white border-t border-slate-200 py-6 mt-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500">
          <span>Campus Lost &amp; Found · Verified University Property Registry</span>
          <button
            type="button"
            onClick={() => setSetupGuideOpen(true)}
            className="text-blue-700 font-medium hover:underline"
          >
            Firebase Setup &amp; Security Rules Guide
          </button>
        </div>
      </footer>

      <ReportItemModal
        isOpen={reportModalOpen}
        initialType={reportInitialType}
        editingItem={editingItem}
        onClose={() => {
          setReportModalOpen(false);
          setEditingItem(null);
        }}
        onSaved={() => setRefreshTick((t) => t + 1)}
      />

      <ItemDetailModal
        item={selectedItem}
        onClose={() => setSelectedItem(null)}
        onEdit={(item) => {
          setSelectedItem(null);
          handleOpenReportModal(item.reportType, item);
        }}
        onChanged={() => setRefreshTick((t) => t + 1)}
        onOpenChatWithItem={handleOpenChatWithItem}
      />

      <SetupGuideModal
        isOpen={setupGuideOpen}
        onClose={() => setSetupGuideOpen(false)}
      />

      <ConfirmSignOutModal
        isOpen={signOutModalOpen}
        busy={signingOut}
        error={signOutError}
        onCancel={() => {
          setSignOutError(null);
          setSignOutModalOpen(false);
        }}
        onConfirm={() => void handleConfirmLogout()}
      />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <CampusAppShell />
      </AuthProvider>
    </ErrorBoundary>
  );
}
