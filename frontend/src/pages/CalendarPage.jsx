import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  addDays,
  addMonths,
  endOfMonth,
  endOfWeek,
  format,
  isSameDay,
  isSameMonth,
  startOfMonth,
  startOfWeek,
  subDays,
  subMonths,
} from 'date-fns';
import toast from 'react-hot-toast';
import { CalendarDays, ChevronLeft, ChevronRight, Plus, Trash2 } from 'lucide-react';
import { api, getErrorMessage } from '../services/api';
import Modal from '../components/ui/Modal';
import Badge from '../components/ui/Badge';

const EVENT_TYPES = ['meeting', 'deadline', 'milestone', 'reminder', 'event'];

const CalendarPage = () => {
  const [currentDate, setCurrentDate] = useState(new Date());
  const [view, setView] = useState('month'); // month | week | day
  const [typeFilter, setTypeFilter] = useState('');
  const [items, setItems] = useState([]);
  const [modalOpen, setModalOpen] = useState(false);

  const [form, setForm] = useState({
    title: '',
    description: '',
    type: 'meeting',
    startDate: new Date().toISOString().slice(0, 16),
    endDate: new Date(Date.now() + 3600000).toISOString().slice(0, 16),
    location: '',
  });

  const loadCalendar = useCallback(async () => {
    try {
      const res = await api.get('/calendar', {
        params: typeFilter ? { type: typeFilter } : {},
      });
      setItems(res.data.data || []);
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  }, [typeFilter]);

  useEffect(() => {
    loadCalendar();
  }, [loadCalendar]);

  const handleCreateEvent = async (e) => {
    e.preventDefault();
    try {
      await api.post('/calendar', form);
      toast.success('Event created');
      setModalOpen(false);
      loadCalendar();
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  const handleDeleteEvent = async (id) => {
    try {
      await api.delete(`/calendar/${id}`);
      toast.success('Event deleted');
      loadCalendar();
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  const daysToRender = useMemo(() => {
    if (view === 'day') return [currentDate];
    if (view === 'week') {
      const start = startOfWeek(currentDate);
      return Array.from({ length: 7 }, (_, i) => addDays(start, i));
    }
    const start = startOfWeek(startOfMonth(currentDate));
    const end = endOfWeek(endOfMonth(currentDate));
    const days = [];
    let d = start;
    while (d <= end) {
      days.push(d);
      d = addDays(d, 1);
    }
    return days;
  }, [currentDate, view]);

  const navigatePeriod = (dir) => {
    if (view === 'month') {
      setCurrentDate(dir > 0 ? addMonths(currentDate, 1) : subMonths(currentDate, 1));
    } else if (view === 'week') {
      setCurrentDate(dir > 0 ? addDays(currentDate, 7) : subDays(currentDate, 7));
    } else {
      setCurrentDate(dir > 0 ? addDays(currentDate, 1) : subDays(currentDate, 1));
    }
  };

  const upcomingEvents = useMemo(
    () =>
      items
        .filter((item) => new Date(item.startDate) >= subDays(new Date(), 1))
        .slice(0, 8),
    [items]
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Calendar & Deadlines</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Unified view of meetings, milestones, project timelines, and task deadlines.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-medium"
        >
          <Plus className="w-4 h-4" /> New Event
        </button>
      </div>

      {/* Controls */}
      <div className="ts-card p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => navigatePeriod(-1)}
            className="p-2 rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setCurrentDate(new Date())}
            className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-800"
          >
            Today
          </button>
          <button
            type="button"
            onClick={() => navigatePeriod(1)}
            className="p-2 rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
          <h2 className="text-base font-semibold ml-2">
            {format(currentDate, view === 'day' ? 'EEEE, MMM d, yyyy' : 'MMMM yyyy')}
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="px-3 py-1.5 text-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent"
          >
            <option value="">All Types</option>
            {EVENT_TYPES.map((t) => (
              <option key={t} value={t} className="bg-slate-900 text-white capitalize">
                {t}
              </option>
            ))}
          </select>

          <div className="inline-flex rounded-xl border border-slate-200 dark:border-slate-800 p-0.5">
            {['month', 'week', 'day'].map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setView(mode)}
                className={`px-3 py-1 text-xs font-medium rounded-lg capitalize ${
                  view === mode ? 'bg-indigo-600 text-white' : 'text-slate-500'
                }`}
              >
                {mode}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-4 gap-6">
        {/* Calendar Grid */}
        <div className="xl:col-span-3 ts-card p-4 overflow-x-auto">
          {view !== 'day' && (
            <div className="grid grid-cols-7 gap-2 mb-2 text-center text-xs font-semibold text-slate-500">
              {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
                <div key={d}>{d}</div>
              ))}
            </div>
          )}

          <div
            className={`grid gap-2 ${
              view === 'day' ? 'grid-cols-1' : 'grid-cols-7'
            }`}
          >
            {daysToRender.map((day) => {
              const dayEvents = items.filter((ev) =>
                isSameDay(new Date(ev.startDate), day)
              );
              const isToday = isSameDay(day, new Date());
              const inMonth = isSameMonth(day, currentDate);

              return (
                <div
                  key={day.toISOString()}
                  className={`rounded-xl border p-2 ${
                    view === 'day' ? 'min-h-[320px]' : 'min-h-[110px]'
                  } ${
                    isToday
                      ? 'border-indigo-500 bg-indigo-500/5'
                      : 'border-slate-200 dark:border-slate-800'
                  } ${!inMonth && view === 'month' ? 'opacity-45' : ''}`}
                >
                  <div className="text-xs font-semibold mb-1.5">
                    {format(day, view === 'day' ? 'EEEE, MMM d' : 'd')}
                  </div>
                  <div className="space-y-1">
                    {dayEvents.map((ev) => (
                      <div
                        key={ev._id}
                        className="px-2 py-1 rounded-md text-[11px] font-medium truncate text-white flex items-center justify-between gap-1"
                        style={{ backgroundColor: ev.color || '#6366f1' }}
                        title={ev.title}
                      >
                        <span className="truncate">{ev.title}</span>
                        {ev.source === 'event' && (
                          <button
                            type="button"
                            onClick={() => handleDeleteEvent(ev._id)}
                            className="hover:opacity-75 shrink-0"
                            title="Delete event"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Upcoming Events Sidebar */}
        <div className="ts-card p-5 space-y-4">
          <h3 className="font-semibold text-sm flex items-center gap-2">
            <CalendarDays className="w-4 h-4 text-indigo-500" />
            Upcoming Schedule
          </h3>
          <div className="space-y-2.5">
            {upcomingEvents.length === 0 ? (
              <p className="text-xs text-slate-500">No upcoming events or deadlines.</p>
            ) : (
              upcomingEvents.map((ev) => (
                <div key={ev._id} className="p-3 rounded-xl ts-surface-muted space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-semibold truncate">{ev.title}</p>
                    <Badge>{ev.type}</Badge>
                  </div>
                  <p className="text-[11px] text-slate-500">
                    {format(new Date(ev.startDate), 'MMM d, yyyy • p')}
                  </p>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Create Event Modal */}
      <Modal isOpen={modalOpen} onClose={() => setModalOpen(false)} title="Create Calendar Event">
        <form onSubmit={handleCreateEvent} className="space-y-4">
          <div>
            <label className="block text-xs font-medium mb-1">Title</label>
            <input
              type="text"
              required
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent"
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Type</label>
            <select
              value={form.type}
              onChange={(e) => setForm({ ...form, type: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent"
            >
              {EVENT_TYPES.map((t) => (
                <option key={t} value={t} className="bg-slate-900 text-white capitalize">
                  {t}
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1">Start</label>
              <input
                type="datetime-local"
                required
                value={form.startDate}
                onChange={(e) => setForm({ ...form, startDate: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">End</label>
              <input
                type="datetime-local"
                required
                value={form.endDate}
                onChange={(e) => setForm({ ...form, endDate: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Description</label>
            <textarea
              rows={2}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 text-sm rounded-xl bg-indigo-600 text-white font-medium"
            >
              Create Event
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

export default CalendarPage;
