import React, { useState, useEffect, useRef } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  Building2,
  Calendar,
  ShieldCheck,
  User as UserIcon,
  PanelLeftClose,
  PanelLeftOpen,
  Sun,
  Moon,
  Menu,
  LogOut,
  RotateCw,
  WifiOff,
  CloudUpload,
  AlertTriangle,
  Bell,
  MoreVertical,
  CheckCheck,
  ExternalLink,
  Trash2,
  KeyRound,
  X
} from 'lucide-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth, useBranch, useSidebar, useTheme } from '../context/appContexts';
import { getOutboxItems, OUTBOX_CHANGED_EVENT } from '../utils/offlineDb';
import { syncOfflineOutbox } from '../utils/offlineSync';
import { api, withForceRefresh } from '../services/api';
import { getPageCapabilities, getRoutePageKey } from '../utils/permissions';
import { useScopedState } from '../hooks/useScopedState';
import { uiConfirm, uiAlert } from '../utils/uiConfirm';
import { isMobilePwa } from '../utils/authStorage';
import { getDeviceModelLabel } from '../utils/deviceInfo';

export const Navbar: React.FC = () => {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const { user, login, logout, isOnline, refreshUser, updateUserLocally } = useAuth();
  const {
    accessibleBranches,
    selectedBranchId,
    setSelectedBranchId,
    selectedBranch,
    refreshBranches,
    canSwitchBranch,
    canViewConsolidated
  } = useBranch();
  const { isCollapsed, toggleSidebar, toggleMobile } = useSidebar();
  const { isDark, toggleTheme } = useTheme();
  const location = useLocation();
  const currentPageKey = getRoutePageKey(location.pathname);
  const pageCaps = currentPageKey ? getPageCapabilities(user, currentPageKey, selectedBranchId) : null;
  const [isManualRefreshing, setIsManualRefreshing] = useState(false);
  const [outboxCounts, setOutboxCounts] = useState<{ pending: number; conflict: number }>({ pending: 0, conflict: 0 });
  const [isNotifOpen, setIsNotifOpen] = useScopedState<boolean>(false, location.pathname);
  const [isActionsOpen, setIsActionsOpen] = useScopedState<boolean>(false, location.pathname);
  const [isChangePwdOpen, setIsChangePwdOpen] = useState(false);
  const [pwdForm, setPwdForm] = useState({ currentPassword: '', newPassword: '', confirmPassword: '' });
  const notifContainerRef = useRef<HTMLDivElement | null>(null);
  const actionsContainerRef = useRef<HTMLDivElement | null>(null);

  const { data: notifData } = useQuery({
    queryKey: ['notifications', 'navbar', 20],
    queryFn: () => api.getNotifications({ limit: 20 }),
    enabled: Boolean(user) && isOnline,
    refetchInterval: isOnline ? 5 * 60 * 1000 : false,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: true,
    staleTime: 5 * 60 * 1000,
    gcTime: 5 * 60 * 1000,
    networkMode: 'online'
  });

  useEffect(() => {
    if (!user || !isOnline) return;
    const onMutationSuccess = () => {
      void queryClient.invalidateQueries({ queryKey: ['notifications'] });
    };
    window.addEventListener('app:mutation-success', onMutationSuccess);
    return () => {
      window.removeEventListener('app:mutation-success', onMutationSuccess);
    };
  }, [user, isOnline, queryClient]);

  const notifications: any[] = notifData?.notifications || [];
  const notifUnreadCount: number = notifData?.unreadCount || 0;

  const markNotifReadMutation = useMutation({
    mutationFn: (id: string) => api.markNotificationRead(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['notifications'] })
  });

  const markAllNotifReadMutation = useMutation({
    mutationFn: () => api.markAllNotificationsRead(),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['notifications'] })
  });

  const deleteNotifForAllMutation = useMutation({
    mutationFn: (id: string) => api.deleteNotificationForAll(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['notifications'] })
  });

  const deleteAllNotifsForAllMutation = useMutation({
    mutationFn: () => api.deleteAllNotificationsForAll(),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['notifications'] })
  });

  const isMainAdmin = user?.role === 'MAIN_ADMIN';

  const changePwdMutation = useMutation({
    mutationFn: async () => {
      const deviceLabel = await getDeviceModelLabel();
      return api.changePassword({
        currentPassword: pwdForm.currentPassword,
        newPassword: pwdForm.newPassword.trim(),
        clientType: isMobilePwa() ? 'PWA' : 'BROWSER',
        ...(deviceLabel ? { deviceLabel } : {})
      });
    },
    onSuccess: (res: any) => {
      if (res?.pendingApproval && user) {
        updateUserLocally({ pendingPasswordChange: res.pendingPasswordChange || { requestedAt: new Date().toISOString() } });
      } else if (res?.token && user) {
        const updatedUser = { ...user, forcePasswordChange: false, pendingPasswordChange: null };
        login(res.token, updatedUser, isMobilePwa(), false);
        updateUserLocally({ forcePasswordChange: false, pendingPasswordChange: null });
      }
      setIsChangePwdOpen(false);
      setPwdForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
      void uiAlert(res?.message || 'Password request updated.');
    },
    onError: (err: any) => {
      void uiAlert(err?.message || 'Failed to change password');
    }
  });

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (notifContainerRef.current && !notifContainerRef.current.contains(e.target as Node)) {
        setIsNotifOpen(false);
      }
      if (actionsContainerRef.current && !actionsContainerRef.current.contains(e.target as Node)) {
        setIsActionsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [setIsNotifOpen, setIsActionsOpen]);

  useEffect(() => {
    const refreshCounts = async () => {
      if (!user) {
        setOutboxCounts({ pending: 0, conflict: 0 });
        return;
      }
      const userId = String(user._id || user.id || '');
      const items = await getOutboxItems(userId);
      const pending = items.filter((i) => i.status === 'PENDING' || i.status === 'SYNCING' || i.status === 'FAILED').length;
      const conflict = items.filter((i) => i.status === 'CONFLICT').length;
      setOutboxCounts({ pending, conflict });
    };

    void refreshCounts();
    window.addEventListener(OUTBOX_CHANGED_EVENT, refreshCounts);
    return () => window.removeEventListener(OUTBOX_CHANGED_EVENT, refreshCounts);
  }, [user]);

  const handleSafeLogout = async () => {
    if (user) {
      const userId = String(user._id || user.id || '');
      const items = await getOutboxItems(userId);
      if (items.length > 0) {
        const confirmed = await uiConfirm({
          title: 'Unsynced Offline Collections',
          subtitle: 'Logout Warning',
          message: `You have ${items.length} offline collection(s) waiting to sync to the server. Your records stay safely saved on this device, but you should connect to internet and sync first.`,
          details: 'Log out anyway?',
          tone: 'warning',
          confirmLabel: 'Log Out Anyway',
          cancelLabel: 'Stay Logged In'
        });
        if (!confirmed) return;
      }
    }
    logout();
  };

  const handleManualRefresh = async () => {
    setIsManualRefreshing(true);
    try {
      if (navigator.onLine && user?.role === 'COLLECTION_STAFF') {
        await syncOfflineOutbox(queryClient, {
          userId: String(user._id || user.id || ''),
          branchId: selectedBranchId || String(user.branchId || '')
        });
      }
      await withForceRefresh(async () => {
        await Promise.all([
          Promise.resolve(refreshUser()),
          Promise.resolve(refreshBranches()),
          queryClient.invalidateQueries()
        ]);
      });
      if ('serviceWorker' in navigator) {
        const reg = await navigator.serviceWorker.getRegistration();
        if (reg) await reg.update();
      }
    } catch (err) {
      console.warn('Manual refresh notice:', err);
    } finally {
      setTimeout(() => setIsManualRefreshing(false), 600);
    }
  };

  const [{ todayStr, todayWeekday }] = useState(() => {
    const now = new Date();
    return {
      todayStr: now.toLocaleDateString('en-IN', {
        weekday: 'short',
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        timeZone: 'Asia/Kolkata'
      }),
      todayWeekday: now.toLocaleDateString('en-US', {
        weekday: 'long',
        timeZone: 'Asia/Kolkata'
      }).toUpperCase()
    };
  });

  return (
    <header className="min-h-16 pt-safe shrink-0 bg-[#fffdfa] dark:bg-[#18120e] border-b border-[#ece3d4] dark:border-[#382d24] px-2.5 sm:px-6 flex items-center no-print z-30 shadow-xs transition-colors duration-200">
      <div className="h-16 w-full flex items-center justify-between gap-1.5 sm:gap-2">
      <div className="flex items-center gap-1.5 sm:gap-3 min-w-0">
        {/* Mobile Hamburger Drawer Button */}
        <button
          type="button"
          onClick={toggleMobile}
          title="Open menu"
          className="md:hidden p-2 rounded-xl bg-[#f6f0e4] hover:bg-[#ebdcc4] dark:bg-[#251b14] dark:hover:bg-[#34271e] text-stone-700 dark:text-amber-300 border border-[#ded3be] dark:border-amber-900/50 transition cursor-pointer flex items-center justify-center shrink-0"
          aria-label="Open mobile menu"
        >
          <Menu className="w-5 h-5 text-amber-800 dark:text-amber-400" />
        </button>

        {/* Desktop Sidebar Toggle Button */}
        <button
          type="button"
          onClick={toggleSidebar}
          title={isCollapsed ? 'Expand sidebar' : 'Close / Collapse sidebar'}
          className="hidden md:flex p-2 rounded-xl bg-[#f6f0e4] hover:bg-[#ebdcc4] dark:bg-[#251b14] dark:hover:bg-[#34271e] text-stone-700 dark:text-amber-300 border border-[#ded3be] dark:border-amber-900/50 transition cursor-pointer items-center justify-center shrink-0"
          aria-label={isCollapsed ? 'Expand sidebar' : 'Close sidebar'}
        >
          {isCollapsed ? (
            <PanelLeftOpen className="w-4 h-4 text-amber-700 dark:text-amber-400" />
          ) : (
            <PanelLeftClose className="w-4 h-4 text-stone-600 dark:text-stone-300" />
          )}
        </button>

        {/* Branch Selector */}
        <div className="flex items-center gap-1 sm:gap-2 bg-[#f6f0e4] dark:bg-[#251b14] rounded-xl p-1.5 px-2 sm:px-3 border border-[#ded3be] dark:border-amber-900/40 min-w-0">
          <Building2 className="w-3.5 sm:w-4 h-3.5 sm:h-4 text-amber-700 dark:text-amber-400 shrink-0" />
          <span className="hidden sm:inline text-xs font-bold text-amber-900/80 dark:text-amber-300/80 uppercase tracking-wider shrink-0">Branch:</span>

          {canSwitchBranch ? (
            <select
              value={selectedBranchId}
              onChange={(e) => setSelectedBranchId(e.target.value)}
              className="bg-transparent text-[11px] sm:text-xs font-bold text-stone-800 dark:text-stone-100 focus:outline-none cursor-pointer truncate max-w-[110px] sm:max-w-none"
            >
              {canViewConsolidated && (
                <option value="" className="dark:bg-[#1f1610] dark:text-stone-100">All Branches</option>
              )}
              {accessibleBranches.map((b) => (
                <option key={b._id} value={b._id} className="dark:bg-[#1f1610] dark:text-stone-100">
                  {b.name} ({b.code}) • {(b.dbMode === 'DEDICATED' || b.hasDedicatedDb) ? 'Dedicated' : 'Primary'}
                </option>
              ))}
            </select>
          ) : (
            <span className="text-[11px] sm:text-xs font-bold text-stone-800 dark:text-stone-100 truncate max-w-[110px] sm:max-w-none">
              {selectedBranch?.name || user?.branch?.name || 'Assigned Branch'}
            </span>
          )}
          {(() => {
            const activeBranchMeta: any = selectedBranch || (!canSwitchBranch ? user?.branch : null);
            if (!activeBranchMeta) return null;
            const isDedicated = activeBranchMeta.dbMode === 'DEDICATED' || Boolean(activeBranchMeta.hasDedicatedDb);
            return (
              <span
                title={
                  isDedicated
                    ? `Dedicated MongoDB${activeBranchMeta.dbHostMasked ? `: ${activeBranchMeta.dbHostMasked}` : ''}`
                    : 'Primary MongoDB Cluster'
                }
                className={`hidden sm:inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-black uppercase tracking-wider shrink-0 border ${
                  isDedicated
                    ? 'bg-emerald-100 text-emerald-900 border-emerald-300 dark:bg-emerald-950/70 dark:text-emerald-300 dark:border-emerald-700/60'
                    : 'bg-stone-200/80 text-stone-700 border-stone-300 dark:bg-stone-800 dark:text-stone-300 dark:border-stone-700'
                }`}
              >
                {isDedicated ? 'Dedicated' : 'Primary'}
              </span>
            );
          })()}
          {user?.role !== 'MAIN_ADMIN' && pageCaps && pageCaps.level !== 'DELETE' && (
            <span
              className={`px-1.5 py-0.5 rounded text-[10px] font-black uppercase tracking-wider shrink-0 border ${
                pageCaps.level === 'EDIT'
                  ? 'bg-sky-100 text-sky-900 border-sky-300 dark:bg-sky-900/50 dark:text-sky-200 dark:border-sky-700/60'
                  : 'bg-amber-200 text-amber-950 border-amber-300 dark:bg-amber-900/60 dark:text-amber-200 dark:border-amber-700/60'
              }`}
            >
              {pageCaps.level === 'EDIT' ? 'Edit Only' : 'View Only'}
            </span>
          )}
        </div>

        {/* Date Display */}
        <div className="hidden sm:flex items-center gap-2 text-xs font-semibold text-stone-600 dark:text-stone-300 bg-[#f9f5ed] dark:bg-[#201813] px-3 py-1.5 rounded-xl border border-[#e5dcce] dark:border-[#382d24]">
          <Calendar className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
          <span>{todayStr}</span>
        </div>

        {/* Today's Working Route Quick Shortcut */}
        <Link
          to="/collections"
          className="hidden lg:flex items-center gap-2 text-xs font-black bg-[#251b14] text-amber-300 px-3.5 py-1.5 rounded-xl border border-amber-800/60 shadow-xs hover:bg-[#34271e] transition cursor-pointer"
          title={todayWeekday === 'SUNDAY' ? 'Sunday (No scheduled weekly route) — Open Collection Register' : "Open Today's Collection Register"}
        >
          <span className={`w-2 h-2 rounded-full ${todayWeekday === 'SUNDAY' ? 'bg-amber-400' : 'bg-emerald-400 animate-pulse'}`} />
          {todayWeekday === 'SUNDAY' ? (
            <>
              <span className="text-[10px] text-amber-400/80 uppercase tracking-wider font-bold">Today:</span>
              <span>SUNDAY (NO ROUTE)</span>
            </>
          ) : (
            <>
              <span className="text-[10px] text-amber-400/80 uppercase tracking-wider font-bold">Today Working:</span>
              <span>{todayWeekday} ROUTE</span>
            </>
          )}
        </Link>
      </div>

      {/* Right User Bar */}
      <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
        {/* Network & Offline Outbox Status Badges */}
        {!isOnline && (
          <div
            className="flex items-center gap-1 px-2 py-1 rounded-xl bg-amber-100 dark:bg-amber-950/60 border border-amber-300 dark:border-amber-700/60 text-amber-900 dark:text-amber-300 text-[10px] font-black uppercase tracking-wider shrink-0"
            title="No internet connection — using cached routes"
          >
            <WifiOff className="w-3 h-3 text-amber-700 dark:text-amber-400" />
            <span className="hidden sm:inline">Offline</span>
          </div>
        )}

        {outboxCounts.conflict > 0 && (
          <Link
            to="/collections"
            className="flex items-center gap-1 px-2 py-1 rounded-xl bg-rose-100 dark:bg-rose-950/60 border border-rose-300 dark:border-rose-700/60 text-rose-800 dark:text-rose-300 text-[10px] font-black shrink-0"
            title="Collection sync conflicts need review"
          >
            <AlertTriangle className="w-3 h-3" />
            <span>{outboxCounts.conflict} Review</span>
          </Link>
        )}

        {outboxCounts.pending > 0 && (
          <Link
            to="/collections"
            className="flex items-center gap-1 px-2 py-1 rounded-xl bg-sky-100 dark:bg-sky-950/60 border border-sky-300 dark:border-sky-700/60 text-sky-900 dark:text-sky-300 text-[10px] font-black shrink-0"
            title="Offline collections queued for sync"
          >
            <CloudUpload className="w-3 h-3" />
            <span>{outboxCounts.pending} Queued</span>
          </Link>
        )}

        {/* Desktop Top Bar Actions (Visible directly on PC, hidden on Mobile) */}
        <div className="hidden md:flex items-center gap-2 shrink-0">
          {/* Quick Refresh Button */}
          <button
            type="button"
            onClick={handleManualRefresh}
            title="Refresh Application & Live Data"
            className="p-2 rounded-xl bg-[#f6f0e4] hover:bg-[#ebdcc4] dark:bg-[#251b14] dark:hover:bg-[#34271e] text-stone-700 dark:text-emerald-400 border border-[#ded3be] dark:border-amber-800/60 shadow-xs transition cursor-pointer flex items-center justify-center shrink-0"
            aria-label="Refresh Data"
          >
            <RotateCw className={`w-4 h-4 text-amber-700 dark:text-amber-400 ${isManualRefreshing ? 'animate-spin' : ''}`} />
          </button>

          {/* Notifications Floating Bell Dropdown + Link to Full-Screen /notifications */}
          <div className="relative" ref={notifContainerRef}>
            <button
              type="button"
              onClick={() =>
                setIsNotifOpen((prev) => {
                  const next = !prev;
                  if (next) queryClient.invalidateQueries({ queryKey: ['notifications'] });
                  return next;
                })
              }
              title="Notifications"
              aria-label="Notifications"
              className="relative p-2 rounded-xl bg-[#f6f0e4] hover:bg-[#ebdcc4] dark:bg-[#251b14] dark:hover:bg-[#34271e] text-stone-700 dark:text-amber-300 border border-[#ded3be] dark:border-amber-800/60 shadow-xs transition cursor-pointer flex items-center justify-center shrink-0"
            >
              <Bell className="w-4 h-4 text-amber-700 dark:text-amber-400" />
              {notifUnreadCount > 0 && (
                <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-600 text-white text-[10px] font-black flex items-center justify-center shadow-xs">
                  {notifUnreadCount}
                </span>
              )}
            </button>

            {isNotifOpen && (
              <div className="absolute right-0 top-full mt-2 w-80 sm:w-96 bg-[#fffdfa] dark:bg-[#1a120c] border border-[#ded3be] dark:border-[#442a1b] rounded-2xl shadow-2xl z-50 overflow-hidden">
                <div className="px-3.5 py-2.5 bg-[#f6f0e4] dark:bg-[#251b14] border-b border-[#e8dfcf] dark:border-[#382316] flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Bell className="w-4 h-4 text-amber-700 dark:text-amber-400" />
                    <span className="text-xs font-black text-stone-900 dark:text-amber-100">Notifications</span>
                    {notifUnreadCount > 0 && (
                      <span className="px-1.5 py-0.5 rounded-full bg-rose-600 text-white text-[10px] font-black">
                        {notifUnreadCount}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    {notifUnreadCount > 0 && (
                      <button
                        type="button"
                        disabled={markAllNotifReadMutation.isPending}
                        onClick={() => markAllNotifReadMutation.mutate()}
                        className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-800 dark:text-amber-300 hover:underline cursor-pointer disabled:opacity-50"
                      >
                        <CheckCheck className="w-3 h-3" />
                        <span>{markAllNotifReadMutation.isPending ? 'Marking...' : 'Mark all read'}</span>
                      </button>
                    )}
                    {isMainAdmin && notifications.some((n: any) => !n.isLivePendingTransfer) && (
                      <button
                        type="button"
                        disabled={deleteAllNotifsForAllMutation.isPending}
                        onClick={async () => {
                          const ok = await uiConfirm({
                            title: 'Delete All Notifications',
                            subtitle: 'Main Admin Action • Global',
                            message: 'Permanently delete ALL notifications for ALL users?',
                            details: 'This clears notifications for Staff, Branch Managers, Branch Admins, and Main Admin and cannot be undone.',
                            tone: 'danger',
                            confirmLabel: 'Yes, Delete All'
                          });
                          if (ok) {
                            deleteAllNotifsForAllMutation.mutate();
                          }
                        }}
                        className="inline-flex items-center gap-1 text-[10px] font-bold text-rose-700 dark:text-rose-400 hover:underline cursor-pointer disabled:opacity-50"
                        title="Main Admin only: delete all notifications for all users"
                      >
                        <Trash2 className="w-3 h-3" />
                        <span>{deleteAllNotifsForAllMutation.isPending ? 'Deleting...' : 'Delete all'}</span>
                      </button>
                    )}
                  </div>
                </div>

                <div className="max-h-80 overflow-y-auto divide-y divide-[#ece3d4] dark:divide-[#322218]">
                  {notifications.length === 0 ? (
                    <div className="p-6 text-center text-xs text-stone-500 dark:text-stone-400">
                      No recent notifications.
                    </div>
                  ) : (
                    notifications.slice(0, 20).map((n: any) => {
                      const nId = n.id || n._id;
                      return (
                        <div
                          key={nId}
                          className={`w-full text-left px-3.5 py-2.5 transition flex items-start justify-between gap-2.5 ${
                            !n.isRead ? 'bg-[#fffaf0] dark:bg-[#221710]' : ''
                          }`}
                        >
                          <div className="flex items-start gap-2.5 min-w-0 flex-1">
                            <span
                              className={`mt-1.5 w-2 h-2 rounded-full shrink-0 ${
                                !n.isRead ? 'bg-rose-600' : 'bg-stone-300 dark:bg-stone-700'
                              }`}
                              title={!n.isRead ? 'Unread' : 'Read'}
                            />
                            <div className="min-w-0 flex-1">
                              <p className="text-xs font-bold text-stone-900 dark:text-amber-100 truncate">
                                {n.title}
                              </p>
                              <p className="text-[11px] text-stone-600 dark:text-stone-300 line-clamp-2 mt-0.5">
                                {n.message}
                              </p>
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0 self-center">
                            <button
                              type="button"
                              disabled={markNotifReadMutation.isPending}
                              onClick={() => {
                                if (!n.isRead && !n.isLivePendingTransfer) {
                                  markNotifReadMutation.mutate(nId);
                                }
                                setIsNotifOpen(false);
                                if (n.link) navigate(n.link);
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#251b14] hover:bg-amber-900 dark:bg-amber-600 dark:hover:bg-amber-500 text-amber-200 dark:text-stone-950 text-[10px] font-black cursor-pointer transition disabled:opacity-50"
                            >
                              <span>{markNotifReadMutation.isPending ? 'Opening...' : 'Open'}</span>
                              <ExternalLink className="w-2.5 h-2.5" />
                            </button>
                            {isMainAdmin && !n.isLivePendingTransfer && (
                              <button
                                type="button"
                                disabled={deleteNotifForAllMutation.isPending}
                                onClick={async () => {
                                  const ok = await uiConfirm({
                                    title: 'Delete Notification',
                                    subtitle: 'Main Admin Action • Global',
                                    message: `Delete "${n.title}" permanently for ALL users?`,
                                    tone: 'danger',
                                    confirmLabel: 'Yes, Delete'
                                  });
                                  if (ok) {
                                    deleteNotifForAllMutation.mutate(nId);
                                  }
                                }}
                                title="Main Admin only: delete for all users"
                                className="p-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300 border border-rose-200 dark:border-rose-800 cursor-pointer transition disabled:opacity-50"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>

                <Link
                  to="/notifications"
                  onClick={() => setIsNotifOpen(false)}
                  className="flex items-center justify-center gap-1.5 px-3.5 py-2.5 bg-[#f6f0e4] hover:bg-[#ebdcc4] dark:bg-[#251b14] dark:hover:bg-[#34271e] border-t border-[#e8dfcf] dark:border-[#382316] text-xs font-black text-amber-950 dark:text-amber-200 transition"
                >
                  <span>View All Notifications (Full Screen)</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </Link>
              </div>
            )}
          </div>

          {/* Dark Theme Toggle Button */}
          <button
            type="button"
            onClick={toggleTheme}
            title={isDark ? 'Switch to Light Theme' : 'Switch to Dark Theme'}
            aria-label={isDark ? 'Switch to Light Theme' : 'Switch to Dark Theme'}
            className="p-2 rounded-xl bg-[#f6f0e4] hover:bg-[#ebdcc4] dark:bg-[#251b14] dark:hover:bg-[#34271e] text-stone-700 dark:text-amber-300 border border-[#ded3be] dark:border-amber-800/60 shadow-xs transition cursor-pointer flex items-center justify-center shrink-0"
          >
            {isDark ? (
              <Sun className="w-4 h-4 text-amber-400 animate-spin-slow" />
            ) : (
              <Moon className="w-4 h-4 text-stone-700 hover:text-amber-900" />
            )}
          </button>

          {/* Log Out Button */}
          <button
            type="button"
            onClick={handleSafeLogout}
            title="Log Out"
            className="p-2 rounded-xl bg-[#f6f0e4] hover:bg-rose-500/10 hover:text-rose-600 dark:bg-[#251b14] dark:hover:bg-rose-500/15 text-stone-600 dark:text-stone-300 border border-[#ded3be] dark:border-amber-900/50 shadow-xs transition cursor-pointer flex items-center justify-center shrink-0"
            aria-label="Log Out"
          >
            <LogOut className="w-4 h-4 text-stone-600 dark:text-stone-300 hover:text-rose-600 dark:hover:text-rose-400" />
          </button>
        </div>

        {/* Mobile Quick Refresh Button (outside Actions menu for 1-tap access) */}
        <button
          type="button"
          onClick={handleManualRefresh}
          title="Refresh Application & Live Data"
          aria-label="Refresh Data"
          className="md:hidden p-2 rounded-xl bg-[#f6f0e4] hover:bg-[#ebdcc4] dark:bg-[#251b14] dark:hover:bg-[#34271e] text-stone-700 dark:text-emerald-400 border border-[#ded3be] dark:border-amber-800/60 shadow-xs transition cursor-pointer flex items-center justify-center shrink-0"
        >
          <RotateCw className={`w-4 h-4 text-amber-700 dark:text-amber-400 ${isManualRefreshing ? 'animate-spin' : ''}`} />
        </button>

        {/* Mobile Compact Icon Actions Dropdown (Notifications, Theme Switch, Logout) */}
        <div className="relative md:hidden shrink-0" ref={actionsContainerRef}>
          <button
            type="button"
            onClick={() => setIsActionsOpen((prev) => !prev)}
            title="Actions (Notifications, Theme, Log Out)"
            aria-label="Actions"
            className="relative p-2 rounded-xl bg-[#f6f0e4] hover:bg-[#ebdcc4] dark:bg-[#251b14] dark:hover:bg-[#34271e] text-stone-800 dark:text-amber-200 border border-[#ded3be] dark:border-amber-800/60 shadow-xs transition cursor-pointer flex items-center justify-center"
          >
            <MoreVertical className="w-4 h-4 text-amber-700 dark:text-amber-400" />
            {notifUnreadCount > 0 && (
              <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-600 text-white text-[10px] font-black flex items-center justify-center shadow-xs">
                {notifUnreadCount}
              </span>
            )}
          </button>

          {isActionsOpen && (
            <div className="absolute right-0 top-full mt-2 w-60 bg-[#fffdfa] dark:bg-[#1a120c] border border-[#ded3be] dark:border-[#442a1b] rounded-2xl shadow-2xl z-50 overflow-hidden py-1.5">
              <Link
                to="/notifications"
                onClick={() => setIsActionsOpen(false)}
                className="flex items-center justify-between px-3.5 py-2.5 text-xs font-bold text-stone-800 dark:text-stone-100 hover:bg-[#f6f0e4] dark:hover:bg-[#281b13] transition"
              >
                <span className="flex items-center gap-2.5">
                  <Bell className="w-4 h-4 text-amber-700 dark:text-amber-400" />
                  <span>Notifications</span>
                </span>
                {notifUnreadCount > 0 && (
                  <span className="px-1.5 py-0.5 rounded-full bg-rose-600 text-white text-[10px] font-black">
                    {notifUnreadCount}
                  </span>
                )}
              </Link>

              <button
                type="button"
                onClick={() => {
                  toggleTheme();
                  setIsActionsOpen(false);
                }}
                className="w-full flex items-center justify-between px-3.5 py-2.5 text-xs font-bold text-stone-800 dark:text-stone-100 hover:bg-[#f6f0e4] dark:hover:bg-[#281b13] transition cursor-pointer"
              >
                <span className="flex items-center gap-2.5">
                  {isDark ? (
                    <Sun className="w-4 h-4 text-amber-400" />
                  ) : (
                    <Moon className="w-4 h-4 text-stone-700" />
                  )}
                  <span>{isDark ? 'Light Theme' : 'Dark Theme'}</span>
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setIsActionsOpen(false);
                  setIsChangePwdOpen(true);
                }}
                className="w-full flex items-center justify-between px-3.5 py-2.5 text-xs font-bold text-stone-800 dark:text-stone-100 hover:bg-[#f6f0e4] dark:hover:bg-[#281b13] transition cursor-pointer"
              >
                <span className="flex items-center gap-2.5">
                  <KeyRound className="w-4 h-4 text-amber-700 dark:text-amber-400" />
                  <span>Change Password</span>
                </span>
                {user?.forcePasswordChange && <span className="w-2 h-2 rounded-full bg-amber-500" />}
              </button>

              <div className="my-1 border-t border-[#e8dfcf] dark:border-[#382316]" />

              <button
                type="button"
                onClick={() => {
                  setIsActionsOpen(false);
                  void handleSafeLogout();
                }}
                className="w-full flex items-center gap-2.5 px-3.5 py-2.5 text-xs font-bold text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                <span>Log Out</span>
              </button>
            </div>
          )}
        </div>

        {/* User Info (Name, Role, Avatar) — Click to Change Password */}
        <button
          type="button"
          onClick={() => setIsChangePwdOpen(true)}
          title={user?.forcePasswordChange ? 'Password change recommended — click to change password' : 'Account / Change Password'}
          className="relative flex items-center gap-2 sm:gap-2.5 text-left rounded-xl px-1.5 py-1 hover:bg-[#f6f0e4] dark:hover:bg-[#251b14] transition cursor-pointer"
        >
          <div className="text-right hidden md:block">
            <p className="text-xs font-bold text-stone-900 dark:text-stone-100">{user?.name}</p>
            <div className="flex items-center gap-1.5 justify-end">
              <ShieldCheck className="w-3 h-3 text-amber-600 dark:text-amber-400" />
              <span className="text-[11px] text-amber-800/80 dark:text-amber-300 font-semibold">
                {user?.role === 'MAIN_ADMIN' ? 'Main Administrator' : user?.role === 'BRANCH_ADMIN' ? 'Branch Admin' : user?.role === 'BRANCH_MANAGER' ? 'Branch Manager' : 'Collection Staff'}
              </span>
            </div>
          </div>
          <div className="relative w-8 sm:w-9 h-8 sm:h-9 rounded-xl bg-gradient-to-tr from-amber-600 via-amber-500 to-yellow-500 flex items-center justify-center text-stone-950 text-xs sm:text-sm font-black shadow-sm border border-amber-400/40 shrink-0">
            {user?.name?.charAt(0) || <UserIcon className="w-4 h-4" />}
            {user?.forcePasswordChange && (
              <span className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-rose-600 border-2 border-[#fffdfa] dark:border-[#18120e]" />
            )}
          </div>
        </button>
      </div>
      </div>

      {/* Change Password Modal */}
      {isChangePwdOpen && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-900/60 dark:bg-black/75 p-4">
          <div className="bg-[#fffdfa] dark:bg-[#1f1610] rounded-2xl max-w-sm w-full p-5 space-y-4 shadow-2xl border border-[#ded3be] dark:border-[#442a1b] text-xs">
            <div className="flex items-center justify-between border-b border-[#e8dfcf] dark:border-[#382316] pb-2.5">
              <h3 className="text-sm font-black text-stone-900 dark:text-amber-100 flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                <span>Change Password ({user?.username})</span>
              </h3>
              <button
                type="button"
                onClick={() => setIsChangePwdOpen(false)}
                className="p-1 rounded-lg text-stone-400 hover:text-stone-700 dark:hover:text-stone-200 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {user?.forcePasswordChange && (
              <div className="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-950/50 border border-amber-300 dark:border-amber-800 text-amber-900 dark:text-amber-200 text-[11px] font-semibold">
                Your administrator recommended updating your password.
              </div>
            )}
            {user?.pendingPasswordChange?.requestedAt && (
              <div className="p-2.5 rounded-xl bg-sky-50 dark:bg-sky-950/50 border border-sky-300 dark:border-sky-800 text-sky-900 dark:text-sky-200 text-[11px] font-semibold">
                Password change request pending Admin approval (submitted{' '}
                {new Date(user.pendingPasswordChange.requestedAt).toLocaleString('en-IN', {
                  timeZone: 'Asia/Kolkata',
                  day: '2-digit',
                  month: 'short',
                  hour: '2-digit',
                  minute: '2-digit',
                  hour12: true
                })}). Submitting again replaces your pending request.
              </div>
            )}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!pwdForm.newPassword || pwdForm.newPassword.trim().length < 6) {
                  void uiAlert('New password must be at least 6 characters.');
                  return;
                }
                if (pwdForm.newPassword !== pwdForm.confirmPassword) {
                  void uiAlert('New password and confirm password do not match.');
                  return;
                }
                changePwdMutation.mutate();
              }}
              className="space-y-3"
            >
              <div>
                <label className="block font-semibold text-stone-700 dark:text-stone-300 mb-1">Current Password *</label>
                <input
                  type="password"
                  required
                  value={pwdForm.currentPassword}
                  onChange={(e) => setPwdForm({ ...pwdForm, currentPassword: e.target.value })}
                  className="w-full px-3 py-2 bg-[#fcfaf7] dark:bg-[#150e09] border border-[#ded3be] dark:border-[#442a1b] rounded-xl text-stone-900 dark:text-stone-100 focus:outline-none focus:border-amber-500"
                />
              </div>
              <div>
                <label className="block font-semibold text-stone-700 dark:text-stone-300 mb-1">New Password (min 6 chars) *</label>
                <input
                  type="password"
                  required
                  value={pwdForm.newPassword}
                  onChange={(e) => setPwdForm({ ...pwdForm, newPassword: e.target.value })}
                  className="w-full px-3 py-2 bg-[#fcfaf7] dark:bg-[#150e09] border border-[#ded3be] dark:border-[#442a1b] rounded-xl text-stone-900 dark:text-stone-100 focus:outline-none focus:border-amber-500"
                />
              </div>
              <div>
                <label className="block font-semibold text-stone-700 dark:text-stone-300 mb-1">Confirm New Password *</label>
                <input
                  type="password"
                  required
                  value={pwdForm.confirmPassword}
                  onChange={(e) => setPwdForm({ ...pwdForm, confirmPassword: e.target.value })}
                  className="w-full px-3 py-2 bg-[#fcfaf7] dark:bg-[#150e09] border border-[#ded3be] dark:border-[#442a1b] rounded-xl text-stone-900 dark:text-stone-100 focus:outline-none focus:border-amber-500"
                />
              </div>
              <p className="text-[10px] text-stone-500 dark:text-stone-400">
                {isMainAdmin
                  ? 'Updating your password automatically signs out older sessions on other devices.'
                  : 'Your password change request will be sent to an Administrator (Main Admin / Branch Admin) for approval before taking effect.'}
              </p>
              <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#e8dfcf] dark:border-[#382316]">
                <button
                  type="button"
                  onClick={() => setIsChangePwdOpen(false)}
                  className="px-3.5 py-2 border border-[#ded3be] dark:border-[#442a1b] rounded-xl font-semibold text-stone-600 dark:text-stone-300 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={changePwdMutation.isPending}
                  className="px-4 py-2 bg-gradient-to-r from-amber-600 via-amber-500 to-yellow-600 text-stone-950 rounded-xl font-bold shadow-xs cursor-pointer disabled:opacity-50"
                >
                  {changePwdMutation.isPending
                    ? 'Submitting...'
                    : isMainAdmin
                    ? 'Update Password'
                    : 'Request Password Change'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </header>
  );
};
