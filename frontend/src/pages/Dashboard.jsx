import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useSelector } from 'react-redux';
import {
  AlertTriangle,
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  FolderKanban,
  ListTodo,
  RefreshCw,
  Users,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { formatDistanceToNow } from 'date-fns';
import { api, getErrorMessage } from '../services/api';
import { CardSkeleton, Skeleton } from '../components/ui/Skeleton';
import Badge from '../components/ui/Badge';
import Avatar from '../components/ui/Avatar';

const STATUS_COLORS = {
  'To Do': '#64748b',
  'In Progress': '#6366f1',
  'In Review': '#f59e0b',
  Completed: '#10b981',
};

const Dashboard = () => {
  const { user } = useSelector((state) => state.auth);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await api.get('/dashboard/overview');
      setData(res.data.data);
    } catch (err) {
      setError(getErrorMessage(err, 'Failed to load dashboard overview'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  if (loading && !data) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-8 w-64" />
        <CardSkeleton count={4} />
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Skeleton className="h-72" />
          <Skeleton className="h-72" />
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="ts-card p-8 text-center space-y-3">
        <AlertTriangle className="w-8 h-8 text-rose-500 mx-auto" />
        <h2 className="text-lg font-semibold">Unable to load dashboard</h2>
        <p className="text-sm text-slate-500">{error}</p>
        <button
          type="button"
          onClick={loadOverview}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-indigo-600 text-white text-sm font-medium"
        >
          <RefreshCw className="w-4 h-4" /> Retry
        </button>
      </div>
    );
  }

  const summary = data?.summary || {};
  const charts = data?.charts || {};

  const statsCards = [
    {
      label: 'Total Teams',
      value: summary.totalTeams ?? 0,
      sub: 'Active workspaces',
      icon: Users,
      tone: 'text-indigo-500 bg-indigo-500/10',
      to: '/teams',
    },
    {
      label: 'Total Projects',
      value: summary.totalProjects ?? 0,
      sub: `${summary.activeProjects ?? 0} active • ${summary.completedProjects ?? 0} completed`,
      icon: FolderKanban,
      tone: 'text-violet-500 bg-violet-500/10',
      to: '/projects',
    },
    {
      label: 'Total Tasks',
      value: summary.totalTasks ?? 0,
      sub: `${summary.pendingTasks ?? 0} pending • ${summary.completedTasks ?? 0} done`,
      icon: ListTodo,
      tone: 'text-emerald-500 bg-emerald-500/10',
      to: '/tasks',
    },
    {
      label: 'Overdue Tasks',
      value: summary.overdueTasks ?? 0,
      sub: `${summary.completionRate ?? 0}% overall completion`,
      icon: AlertTriangle,
      tone:
        (summary.overdueTasks ?? 0) > 0
          ? 'text-rose-500 bg-rose-500/10'
          : 'text-emerald-500 bg-emerald-500/10',
      to: '/tasks',
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">
            Welcome back, {user?.name?.split(' ')[0] || 'there'}
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Real-time overview of your teams, projects, tasks, and upcoming deadlines.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={loadOverview}
            className="inline-flex items-center gap-2 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 text-sm font-medium hover:bg-slate-100 dark:hover:bg-slate-800 transition"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          <Link
            to="/tasks"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-medium transition"
          >
            Open Task Board <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {statsCards.map((card) => {
          const Icon = card.icon;
          return (
            <Link
              key={card.label}
              to={card.to}
              className="ts-card p-5 hover:border-indigo-500/40 transition group"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  {card.label}
                </span>
                <div className={`w-9 h-9 rounded-xl flex items-center justify-center ${card.tone}`}>
                  <Icon className="w-4 h-4" />
                </div>
              </div>
              <p className="text-3xl font-bold mt-2 tracking-tight">{card.value}</p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">{card.sub}</p>
            </Link>
          );
        })}
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="ts-card p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-base font-semibold">Task Distribution</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Breakdown across workflow stages
              </p>
            </div>
          </div>
          {summary.totalTasks > 0 ? (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={charts.taskDistribution || []}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={55}
                    outerRadius={88}
                    paddingAngle={4}
                  >
                    {(charts.taskDistribution || []).map((entry) => (
                      <Cell
                        key={entry.name}
                        fill={STATUS_COLORS[entry.name] || '#6366f1'}
                      />
                    ))}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="h-64 flex items-center justify-center text-sm text-slate-500">
              Create tasks in a project to view distribution charts.
            </div>
          )}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mt-2">
            {(charts.taskDistribution || []).map((item) => (
              <div
                key={item.name}
                className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300"
              >
                <span
                  className="w-2.5 h-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: STATUS_COLORS[item.name] || '#6366f1' }}
                />
                <span className="truncate">{item.name}:</span>
                <span className="font-semibold">{item.value}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="ts-card p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-base font-semibold">Project Progress</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Completion percentage by project
              </p>
            </div>
            <Link to="/analytics" className="text-xs text-indigo-500 hover:underline">
              Full analytics
            </Link>
          </div>
          {(charts.projectPerformance || []).length > 0 ? (
            <div className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={charts.projectPerformance}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.15)" />
                  <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Bar dataKey="progress" name="Progress %" fill="#6366f1" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="h-72 flex items-center justify-center text-sm text-slate-500">
              No projects yet. Create a team and project to track progress.
            </div>
          )}
        </div>
      </div>

      {/* Bottom Panels */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Upcoming Deadlines */}
        <div className="ts-card p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-semibold flex items-center gap-2">
              <CalendarClock className="w-4 h-4 text-amber-500" />
              Upcoming Deadlines
            </h2>
            <Link to="/calendar" className="text-xs text-indigo-500 hover:underline">
              Calendar
            </Link>
          </div>
          <div className="space-y-3">
            {(data?.upcomingDeadlines || []).length === 0 ? (
              <p className="text-sm text-slate-500 py-6 text-center">
                No upcoming task deadlines.
              </p>
            ) : (
              data.upcomingDeadlines.map((task) => (
                <div
                  key={task._id}
                  className="p-3 rounded-xl ts-surface-muted flex items-start justify-between gap-2"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium truncate">{task.title}</p>
                    <p className="text-xs text-slate-500 truncate">
                      {task.project?.name || 'Project'} • Due{' '}
                      {new Date(task.deadline).toLocaleDateString()}
                    </p>
                  </div>
                  <Badge>{task.priority}</Badge>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Recently Assigned */}
        <div className="ts-card p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-semibold flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-500" />
              Assigned to You
            </h2>
            <Link to="/tasks" className="text-xs text-indigo-500 hover:underline">
              View board
            </Link>
          </div>
          <div className="space-y-3">
            {(data?.recentlyAssignedTasks || []).length === 0 ? (
              <p className="text-sm text-slate-500 py-6 text-center">
                No tasks assigned to you yet.
              </p>
            ) : (
              data.recentlyAssignedTasks.map((task) => (
                <div
                  key={task._id}
                  className="p-3 rounded-xl ts-surface-muted flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium truncate">{task.title}</p>
                    <p className="text-xs text-slate-500 truncate">
                      {task.project?.name || 'Project'}
                    </p>
                  </div>
                  <Badge>{task.status}</Badge>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Recent Activity */}
        <div className="ts-card p-5">
          <h2 className="text-base font-semibold mb-4">Recent Activity</h2>
          <div className="space-y-3 max-h-80 overflow-y-auto pr-1">
            {(data?.recentActivities || []).length === 0 ? (
              <p className="text-sm text-slate-500 py-6 text-center">No recent activity.</p>
            ) : (
              data.recentActivities.map((act) => (
                <div key={act._id} className="flex items-start gap-3">
                  <Avatar user={act.actor} size="xs" className="mt-0.5" />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs leading-relaxed">{act.summary}</p>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      {formatDistanceToNow(new Date(act.createdAt), { addSuffix: true })}
                    </p>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default Dashboard;
