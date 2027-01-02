import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeftRight,
  Bell,
  BellOff,
  BellRing,
  CalendarClock,
  CheckCheck,
  CheckCircle2,
  ExternalLink,
  RotateCw,
  Trash2,
  Undo2,
  XCircle
} from 'lucide-react';
import { api, withForceRefresh } from '../services/api';
import { useAuth } from '../context/appContexts';
import { uiConfirm, uiAlert } from '../utils/uiConfirm';
import {
  disableWebPushAlerts,
  enableWebPushAlerts,
  getActivePushEndpoint,
  isWebPushSupported
} from '../utils/pushNotifications';

type NotifFilter = 'ALL' | 'UNREAD' | 'FOLLOW_UPS' | 'TRANSFERS' | 'REVERSALS';

export const Notifications: React.FC = () => {
  const { user } = useAuth();
  const isMainAdmin = user?.role === 'MAIN_ADMIN';
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [filter, setFilter] = useState<NotifFilter>('ALL');
  const [pushSubscribed, setPushSubscribed] = useState(false);
  const [pushBusy, setPushBusy] = useState(false);

  useEffect(() => {
    let mounted = true;
    if (isWebPushSupported()) {
      void getActivePushEndpoint().then((ep) => {
        if (mounted) setPushSubscribed(Boolean(ep) && Notification.permission === 'granted');
      });
    }
    return () => {
      mounted = false;
    };
  }, []);

  const handleTogglePush = async () => {
    if (pushBusy) return;
    setPushBusy(true);
    try {
      if (pushSubscribed) {
        await disableWebPushAlerts();
        setPushSubscribed(false);
        uiAlert('PWA Push Alerts disabled for this device.');
      } else {
        const res = await enableWebPushAlerts();
        if (res.ok) {
          setPushSubscribed(true);
          uiAlert('PWA Push Alerts enabled! You will receive live alerts while logged in.');
        } else {
          uiAlert(res.reason || 'Could not enable push notifications.');
        }
      }
    } finally {
      setPushBusy(false);
    }
  };

  const { data, isLoading, isFetching } = useQuery({
    queryKey: ['notifications', 'page', 120],
    queryFn: () => api.getNotifications({ limit: 120 }),
    refetchInterval: 5 * 60 * 1000,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: true,
    staleTime: 5 * 60 * 1000,
    networkMode: 'online'
  });

  const notifications: any[] = useMemo(() => data?.notifications || [], [data?.notifications]);
  const unreadCount: number = data?.unreadCount || 0;

  const markReadMutation = useMutation({
    mutationFn: (id: string) => api.markNotificationRead(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['notifications'] }),
    onError: (err: any) => uiAlert(err?.message || 'Failed to mark notification as read')
  });

  const markAllMutation = useMutation({
    mutationFn: () => api.markAllNotificationsRead(),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['notifications'] }),
    onError: (err: any) => uiAlert(err?.message || 'Failed to mark all notifications as read')
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => api.deleteNotification(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['notifications'] }),
    onError: (err: any) => uiAlert(err?.message || 'Failed to dismiss notification')
  });

  const deleteForAllMutation = useMutation({
    mutationFn: (id: string) => api.deleteNotificationForAll(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['notifications'] }),
    onError: (err: any) => uiAlert(err?.message || 'Failed to delete notification for all users')
  });

  const deleteAllForAllMutation = useMutation({
    mutationFn: () => api.deleteAllNotificationsForAll(),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['notifications'] }),
    onError: (err: any) => uiAlert(err?.message || 'Failed to clear notifications for all users')
  });

  const storedNotificationCount = notifications.filter((n) => !n.isLivePendingTransfer).length;

  const filtered = useMemo(() => {
    return notifications.filter((n) => {
      if (filter === 'UNREAD') return !n.isRead;
      if (filter === 'FOLLOW_UPS') return n.type === 'FOLLOW_UP_ACTION';
      if (filter === 'TRANSFERS') return n.type === 'TRANSFER_INITIATED' || n.type === 'TRANSFER_RECEIVED';
      if (filter === 'REVERSALS')
        return n.type === 'REVERSAL_REQUESTED' || n.type === 'REVERSAL_APPROVED' || n.type === 'REVERSAL_REJECTED';
      return true;
    });
  }, [notifications, filter]);

  const handleOpen = (n: any) => {
    if (!n.isRead && !n.isLivePendingTransfer) {
      markReadMutation.mutate(n.id || n._id);
    }
    if (n.link) {
      navigate(n.link);
    }
  };

  const renderIcon = (type: string) => {
    switch (type) {
      case 'TRANSFER_INITIATED':
      case 'TRANSFER_RECEIVED':
        return <ArrowLeftRight className="w-4 h-4 text-amber-700 dark:text-amber-300" />;
      case 'REVERSAL_REQUESTED':
        return <Undo2 className="w-4 h-4 text-rose-700 dark:text-rose-300" />;
      case 'REVERSAL_APPROVED':
        return <CheckCircle2 className="w-4 h-4 text-emerald-700 dark:text-emerald-300" />;
      case 'FOLLOW_UP_ACTION':
        return <CalendarClock className="w-4 h-4 text-rose-700 dark:text-rose-300" />;
      case 'REVERSAL_REJECTED':
        return <XCircle className="w-4 h-4 text-rose-700 dark:text-rose-300" />;
      default:
        return <Bell className="w-4 h-4 text-amber-700 dark:text-amber-300" />;
    }
  };

  return (
    <div className="space-y-4 max-w-5xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-black text-stone-900 dark:text-amber-100 flex items-center gap-2">
            <Bell className="w-6 h-6 text-amber-600 dark:text-amber-400" />
            <span>Notification Center</span>
            {unreadCount > 0 && (
              <span className="px-2 py-0.5 rounded-full bg-rose-600 text-white text-xs font-black">
                {unreadCount} Unread
              </span>
            )}
          </h1>
          <p className="text-xs text-stone-600 dark:text-stone-400 font-medium mt-0.5">
            Live branch transfers, collection deletion requests, approvals, and direct messages
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {isWebPushSupported() && (
            <button
              type="button"
              disabled={pushBusy}
              onClick={handleTogglePush}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer disabled:opacity-50 ${
                pushSubscribed
                  ? 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border-emerald-300 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800'
                  : 'bg-amber-50 hover:bg-amber-100 text-amber-900 border-amber-300 dark:bg-amber-950/40 dark:text-amber-200 dark:border-amber-800'
              }`}
              title={pushSubscribed ? 'Push notifications active on this device (click to disable)' : 'Enable free PWA push alerts on this device'}
            >
              {pushSubscribed ? <BellRing className="w-3.5 h-3.5" /> : <BellOff className="w-3.5 h-3.5" />}
              <span>{pushBusy ? 'Updating...' : pushSubscribed ? 'Push Alerts On' : 'Enable Push Alerts'}</span>
            </button>
          )}
          <button
            type="button"
            disabled={isFetching}
            onClick={() => withForceRefresh(() => queryClient.invalidateQueries({ queryKey: ['notifications'] }))}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#f6f0e4] hover:bg-[#ebdcc4] dark:bg-[#251b14] dark:hover:bg-[#34271e] text-stone-800 dark:text-amber-200 border border-[#ded3be] dark:border-[#442a1b] rounded-xl text-xs font-bold cursor-pointer transition disabled:opacity-50"
          >
            <RotateCw className={`w-3.5 h-3.5 ${isFetching ? 'animate-spin' : ''}`} />
            <span>{isFetching ? 'Refreshing...' : 'Refresh'}</span>
          </button>
          <button
            type="button"
            disabled={markAllMutation.isPending || unreadCount === 0}
            onClick={() => markAllMutation.mutate()}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-gradient-to-r from-amber-600 via-amber-500 to-yellow-600 hover:from-amber-500 hover:to-yellow-500 text-white rounded-xl text-xs font-black shadow-md shadow-amber-900/20 cursor-pointer transition disabled:opacity-50"
          >
            <CheckCheck className="w-3.5 h-3.5" />
            <span>{markAllMutation.isPending ? 'Marking...' : 'Mark All Read'}</span>
          </button>
          {isMainAdmin && (
            <button
              type="button"
              disabled={deleteAllForAllMutation.isPending || storedNotificationCount === 0}
              onClick={async () => {
                const ok = await uiConfirm({
                  title: 'Delete All Notifications',
                  subtitle: 'Main Admin Action • Global',
                  message: 'Permanently delete ALL notifications for ALL users (Staff, Branch Managers, Branch Admins, and Main Admin)?',
                  details: 'This action cannot be undone.',
                  tone: 'danger',
                  confirmLabel: 'Yes, Delete All'
                });
                if (ok) {
                  deleteAllForAllMutation.mutate();
                }
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-rose-700 hover:bg-rose-600 text-white rounded-xl text-xs font-black cursor-pointer transition disabled:opacity-50 shadow-xs"
              title="Main Admin only: delete all stored notifications for all users"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>{deleteAllForAllMutation.isPending ? 'Deleting...' : 'Delete All (For All Users)'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Filter Bar */}
      <div className="flex items-center gap-1.5 flex-wrap bg-white/80 dark:bg-[#1a120c] p-1.5 rounded-2xl border border-[#ded3be] dark:border-[#442a1b]">
        {(
          [
            { key: 'ALL', label: `All (${notifications.length})` },
            { key: 'UNREAD', label: `Unread (${unreadCount})` },
            { key: 'FOLLOW_UPS', label: 'Follow-Up Actions' },
            { key: 'TRANSFERS', label: 'Branch Transfers' },
            { key: 'REVERSALS', label: 'Collection Requests' }
          ] as { key: NotifFilter; label: string }[]
        ).map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setFilter(tab.key)}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
              filter === tab.key
                ? 'bg-[#251b14] dark:bg-amber-600 text-amber-200 dark:text-white shadow-xs'
                : 'text-stone-700 dark:text-stone-300 hover:bg-[#f6f0e4] dark:hover:bg-[#281b13]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Notification Cards */}
      <div className="space-y-2.5">
        {isLoading ? (
          <div className="space-y-2.5">
            {[0, 1, 2, 3, 4].map((idx) => (
              <div key={idx} className="glass-skeleton rounded-2xl p-4 flex items-start gap-3">
                <div className="w-9 h-9 rounded-xl bg-amber-500/15 dark:bg-amber-400/10 shrink-0 mt-0.5" />
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="h-4 w-48 max-w-full bg-stone-300/80 dark:bg-stone-700 rounded" />
                  <div className="h-3.5 w-80 max-w-full bg-stone-200/80 dark:bg-stone-800 rounded" />
                  <div className="h-3 w-40 max-w-full bg-stone-200/60 dark:bg-stone-800/70 rounded" />
                </div>
              </div>
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-10 text-center space-y-2 bg-white/70 dark:bg-[#1a120c] rounded-2xl border border-[#ded3be] dark:border-[#442a1b]">
            <Bell className="w-8 h-8 text-amber-600/40 mx-auto" />
            <p className="text-sm font-black text-stone-800 dark:text-amber-200">No notifications in this view</p>
            <p className="text-xs text-stone-500 dark:text-stone-400">You are all caught up.</p>
          </div>
        ) : (
          filtered.map((n: any) => {
            const id = n.id || n._id;
            const timeStr = n.createdAt
              ? new Date(n.createdAt).toLocaleString('en-IN', {
                  day: '2-digit',
                  month: 'short',
                  year: 'numeric',
                  hour: '2-digit',
                  minute: '2-digit',
                  timeZone: 'Asia/Kolkata'
                })
              : '';
            return (
              <div
                key={id}
                className={`rounded-2xl border p-4 transition flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                  !n.isRead
                    ? 'bg-[#fffaf0] dark:bg-[#241810] border-amber-400/70 dark:border-amber-600/60 shadow-xs'
                    : 'bg-white/80 dark:bg-[#1a120c] border-[#ded3be] dark:border-[#442a1b]'
                }`}
              >
                <div className="flex items-start gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-[#f6f0e4] dark:bg-[#2a1d14] border border-[#ded3be] dark:border-[#442a1b] flex items-center justify-center shrink-0 mt-0.5">
                    {renderIcon(n.type)}
                  </div>
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      {!n.isRead && (
                        <span className="w-2 h-2 rounded-full bg-rose-600 shrink-0" title="Unread" />
                      )}
                      <h3 className="text-xs sm:text-sm font-black text-stone-900 dark:text-amber-100">
                        {n.title}
                      </h3>
                      {n.recipientBranchCode && (
                        <span className="text-[10px] font-black px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-950/60 text-amber-900 dark:text-amber-300 border border-amber-300/60 dark:border-amber-800">
                          {n.recipientBranchCode}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-stone-700 dark:text-stone-300 leading-relaxed">{n.message}</p>
                    <p className="text-[10px] text-stone-500 dark:text-stone-400 font-medium">
                      {timeStr}
                      {n.actorName ? ` • By ${n.actorName}` : ''}
                      {n.actorBranchName ? ` (${n.actorBranchName})` : ''}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 self-end sm:self-center shrink-0">
                  {n.link && (
                    <button
                      type="button"
                      onClick={() => handleOpen(n)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 bg-gradient-to-r from-amber-600 via-amber-500 to-yellow-600 hover:from-amber-500 hover:to-yellow-500 text-white rounded-xl text-xs font-bold shadow-sm shadow-amber-900/20 cursor-pointer transition"
                    >
                      <span>Open</span>
                      <ExternalLink className="w-3 h-3" />
                    </button>
                  )}
                  {!n.isRead && !n.isLivePendingTransfer && (
                    <button
                      type="button"
                      disabled={markReadMutation.isPending}
                      onClick={() => markReadMutation.mutate(id)}
                      className="px-2.5 py-1.5 bg-[#f6f0e4] hover:bg-[#ebdcc4] dark:bg-[#251b14] dark:hover:bg-[#34271e] text-stone-800 dark:text-amber-200 border border-[#ded3be] dark:border-[#442a1b] rounded-xl text-[11px] font-bold cursor-pointer transition disabled:opacity-50"
                    >
                      {markReadMutation.isPending ? 'Marking...' : 'Mark Read'}
                    </button>
                  )}
                  {!n.isLivePendingTransfer && (
                    <button
                      type="button"
                      disabled={deleteMutation.isPending}
                      onClick={async () => {
                        const ok = await uiConfirm({
                          title: 'Dismiss Notification?',
                          subtitle: n.title || 'Notification',
                          message: `Dismiss notification "${n.title}" from your inbox?`,
                          tone: 'warning',
                          confirmLabel: 'Yes, Dismiss'
                        });
                        if (ok) deleteMutation.mutate(id);
                      }}
                      title="Dismiss notification (for me only)"
                      className="inline-flex items-center gap-1 p-1.5 rounded-xl bg-[#f6f0e4] hover:bg-rose-500/15 text-stone-500 hover:text-rose-600 dark:bg-[#251b14] dark:text-stone-400 dark:hover:text-rose-400 border border-[#ded3be] dark:border-[#442a1b] cursor-pointer transition disabled:opacity-50 text-[10px] font-bold"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      {deleteMutation.isPending && <span>Dismissing...</span>}
                    </button>
                  )}
                  {isMainAdmin && !n.isLivePendingTransfer && (
                    <button
                      type="button"
                      disabled={deleteForAllMutation.isPending}
                      onClick={async () => {
                        const ok = await uiConfirm({
                          title: 'Delete Notification',
                          subtitle: 'Main Admin Action • Global',
                          message: `Permanently delete notification "${n.title}" for ALL users?`,
                          details: 'This action cannot be undone.',
                          tone: 'danger',
                          confirmLabel: 'Yes, Delete'
                        });
                        if (ok) {
                          deleteForAllMutation.mutate(id);
                        }
                      }}
                      title="Main Admin only: permanently delete for all users"
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 dark:bg-rose-950/50 dark:hover:bg-rose-950/80 dark:text-rose-300 border border-rose-300 dark:border-rose-800 text-[11px] font-bold cursor-pointer transition disabled:opacity-50"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>{deleteForAllMutation.isPending ? 'Deleting...' : 'Delete for All'}</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
