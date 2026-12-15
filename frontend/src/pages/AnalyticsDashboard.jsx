import React, { useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import toast from 'react-hot-toast';
import { api, getErrorMessage } from '../services/api';
import { CardSkeleton, Skeleton } from '../components/ui/Skeleton';

const COLORS = ['#6366f1', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6'];

const AnalyticsDashboard = () => {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api
      .get('/dashboard/overview')
      .then((res) => setData(res.data.data))
      .catch((err) => toast.error(getErrorMessage(err)))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-8 w-56" />
        <CardSkeleton count={4} />
      </div>
    );
  }

  const summary = data?.summary || {};
  const charts = data?.charts || {};

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Analytics & Performance</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Live metrics computed from your projects, tasks, and team throughput.
        </p>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="ts-card p-5">
          <p className="text-xs text-slate-500">Completion Rate</p>
          <p className="text-3xl font-bold mt-1 text-emerald-500">
            {summary.completionRate ?? 0}%
          </p>
        </div>
        <div className="ts-card p-5">
          <p className="text-xs text-slate-500">Active Projects</p>
          <p className="text-3xl font-bold mt-1 text-indigo-500">
            {summary.activeProjects ?? 0}
          </p>
        </div>
        <div className="ts-card p-5">
          <p className="text-xs text-slate-500">Pending Tasks</p>
          <p className="text-3xl font-bold mt-1 text-amber-500">
            {summary.pendingTasks ?? 0}
          </p>
        </div>
        <div className="ts-card p-5">
          <p className="text-xs text-slate-500">Overdue Tasks</p>
          <p className="text-3xl font-bold mt-1 text-rose-500">
            {summary.overdueTasks ?? 0}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="ts-card p-5">
          <h2 className="text-base font-semibold mb-4">Tasks by Status</h2>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={charts.taskDistribution || []}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  outerRadius={95}
                  label
                >
                  {(charts.taskDistribution || []).map((entry, idx) => (
                    <Cell key={entry.name} fill={COLORS[idx % COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="ts-card p-5">
          <h2 className="text-base font-semibold mb-4">Tasks by Priority</h2>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={charts.priorityDistribution || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.15)" />
                <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                <YAxis allowDecimals={false} />
                <Tooltip />
                <Bar dataKey="value" name="Tasks" fill="#8b5cf6" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="ts-card p-5">
          <h2 className="text-base font-semibold mb-4">Project Performance (%)</h2>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={charts.projectPerformance || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.15)" />
                <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                <YAxis domain={[0, 100]} />
                <Tooltip />
                <Bar dataKey="progress" name="Progress %" fill="#6366f1" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="ts-card p-5">
          <h2 className="text-base font-semibold mb-4">Team Productivity</h2>
          {(charts.teamProductivity || []).length === 0 ? (
            <div className="h-72 flex items-center justify-center text-sm text-slate-500">
              Assign tasks to team members to view individual productivity.
            </div>
          ) : (
            <div className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={charts.teamProductivity}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.15)" />
                  <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                  <YAxis allowDecimals={false} />
                  <Tooltip />
                  <Legend />
                  <Bar dataKey="completed" name="Completed" fill="#10b981" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="active" name="Active" fill="#f59e0b" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default AnalyticsDashboard;
