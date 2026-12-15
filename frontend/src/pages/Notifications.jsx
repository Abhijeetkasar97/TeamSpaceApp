import React, { useEffect, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import toast from 'react-hot-toast';
import { Bell, CheckCheck, Clock, Trash2 } from 'lucide-react';
import { formatDistanceToNow } from 'date-fns';
import {
  fetchNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from '../redux/slices/notificationSlice';
import { api, getErrorMessage } from '../services/api';
import Badge from '../components/ui/Badge';
import EmptyState from '../components/ui/EmptyState';

const Notifications = () => {
  const dispatch = useDispatch();
  const { items, unreadCount, loading } = useSelector((state) => state.notifications);
  const [filter, setFilter] = useState('all');

  useEffect(() => {
    dispatch(fetchNotifications({ unreadOnly: filter === 'unread' ? 'true' : undefined }));
  }, [dispatch, filter]);

  const handleDelete = async (id) => {
    try {
      await api.delete(`/notifications/${id}`);
      dispatch(fetchNotifications({ unreadOnly: filter === 'unread' ? 'true' : undefined }));
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  const handleCheckDeadlines = async () => {
    try {
      const res = await api.post('/notifications/check-deadlines');
      toast.success(`Checked deadlines (${res.data.data.remindersCreated} new alerts)`);
      dispatch(fetchNotifications());
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Notifications</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {unreadCount} unread notification{unreadCount === 1 ? '' : 's'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleCheckDeadlines}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 text-xs font-medium"
          >
            <Clock className="w-3.5 h-3.5" /> Check Deadlines
          </button>
          <button
            type="button"
            onClick={() => dispatch(markAllNotificationsRead())}
            disabled={unreadCount === 0}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-indigo-600 text-white text-xs font-medium disabled:opacity-50"
          >
            <CheckCheck className="w-3.5 h-3.5" /> Mark all read
          </button>
        </div>
      </div>

      <div className="flex gap-2">
        {['all', 'unread'].map((mode) => (
          <button
            key={mode}
            type="button"
            onClick={() => setFilter(mode)}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-medium capitalize border ${
              filter === mode
                ? 'bg-indigo-600 text-white border-indigo-600'
                : 'border-slate-200 dark:border-slate-800'
            }`}
          >
            {mode}
          </button>
        ))}
      </div>

      {!loading && items.length === 0 ? (
        <EmptyState
          icon={Bell}
          title="You're all caught up"
          description="Task assignments, invitations, mentions, and deadline reminders appear here."
        />
      ) : (
        <div className="ts-card divide-y divide-slate-200 dark:divide-slate-800">
          {items.map((n) => (
            <div
              key={n._id}
              className={`p-4 flex items-start justify-between gap-4 ${
                !n.isRead ? 'bg-indigo-500/5' : ''
              }`}
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  {!n.isRead && <span className="w-2 h-2 rounded-full bg-indigo-500 shrink-0" />}
                  <h3 className="text-sm font-semibold">{n.title}</h3>
                  <Badge>{n.type.replace(/_/g, ' ')}</Badge>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">{n.message}</p>
                <p className="text-[11px] text-slate-500 mt-1">
                  {formatDistanceToNow(new Date(n.createdAt), { addSuffix: true })}
                </p>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                {!n.isRead && (
                  <button
                    type="button"
                    onClick={() => dispatch(markNotificationRead(n._id))}
                    className="px-2.5 py-1 rounded-lg text-xs text-indigo-500 hover:bg-indigo-500/10"
                  >
                    Mark read
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => handleDelete(n._id)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500"
                  title="Delete"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default Notifications;
