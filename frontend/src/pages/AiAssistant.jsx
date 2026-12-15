import React, { useEffect, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import toast from 'react-hot-toast';
import {
  AlertTriangle,
  FileText,
  Lightbulb,
  ListChecks,
  Rocket,
  Sparkles,
} from 'lucide-react';
import { api, getErrorMessage } from '../services/api';
import { fetchProjects } from '../redux/slices/projectSlice';
import Badge from '../components/ui/Badge';

const AiAssistant = () => {
  const dispatch = useDispatch();
  const { items: projects } = useSelector((state) => state.projects);
  const [activeTab, setActiveTab] = useState('insights');
  const [loading, setLoading] = useState(false);

  // Insights & Deadline Risks
  const [insights, setInsights] = useState([]);
  const [risks, setRisks] = useState([]);

  // Project Plan
  const [planForm, setPlanForm] = useState({ name: '', goal: '', durationWeeks: 4 });
  const [planResult, setPlanResult] = useState(null);

  // Meeting Summary
  const [meetingNotes, setMeetingNotes] = useState('');
  const [meetingResult, setMeetingResult] = useState(null);

  // Project Status Summary
  const [selectedProjectId, setSelectedProjectId] = useState('');
  const [projectSummary, setProjectSummary] = useState(null);

  // Task Breakdown / Description
  const [taskTitle, setTaskTitle] = useState('');
  const [taskDescResult, setTaskDescResult] = useState('');
  const [subtasksResult, setSubtasksResult] = useState([]);

  useEffect(() => {
    dispatch(fetchProjects());
    Promise.all([
      api.get('/ai/productivity-insights'),
      api.get('/ai/deadline-risks'),
    ])
      .then(([insRes, riskRes]) => {
        setInsights(insRes.data.data.insights || []);
        setRisks(riskRes.data.data.risks || []);
      })
      .catch(() => null);
  }, [dispatch]);

  useEffect(() => {
    if (!selectedProjectId && projects.length > 0) {
      setSelectedProjectId(projects[0]._id);
    }
  }, [projects, selectedProjectId]);

  const handleGeneratePlan = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await api.post('/ai/project-plan', {
        ...planForm,
        durationWeeks: Number(planForm.durationWeeks),
      });
      setPlanResult(res.data.data.plan);
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  const handleSummarizeMeeting = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      const res = await api.post('/ai/meeting-summary', { notes: meetingNotes });
      setMeetingResult(res.data.data.summary);
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  const handleProjectSummary = async () => {
    if (!selectedProjectId) return;
    setLoading(true);
    try {
      const res = await api.post('/ai/project-summary', { projectId: selectedProjectId });
      setProjectSummary(res.data.data.summary);
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  const handleTaskAssist = async () => {
    if (!taskTitle.trim()) return;
    setLoading(true);
    try {
      const [descRes, subRes] = await Promise.all([
        api.post('/ai/task-description', { title: taskTitle }),
        api.post('/ai/task-breakdown', { title: taskTitle }),
      ]);
      setTaskDescResult(descRes.data.data.description);
      setSubtasksResult(subRes.data.data.subtasks || []);
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  const TABS = [
    { id: 'insights', label: 'Insights & Risks', icon: Lightbulb },
    { id: 'planner', label: 'Project Planner', icon: Rocket },
    { id: 'status', label: 'Project Summary', icon: FileText },
    { id: 'meeting', label: 'Meeting Notes', icon: Sparkles },
    { id: 'tasks', label: 'Task Breakdown', icon: ListChecks },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
          <Sparkles className="w-6 h-6 text-indigo-500" />
          TeamSpace AI Assistant
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Generate project roadmaps, summarize meetings, break down tasks, and spot deadline risks.
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        {TABS.map((tab) => {
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium border transition ${
                activeTab === tab.id
                  ? 'bg-indigo-600 text-white border-indigo-600'
                  : 'border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <Icon className="w-4 h-4" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {activeTab === 'insights' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="ts-card p-5 space-y-4">
            <h2 className="font-semibold flex items-center gap-2">
              <Lightbulb className="w-4 h-4 text-amber-500" /> Productivity Insights
            </h2>
            <div className="space-y-3">
              {insights.map((ins, i) => (
                <div key={i} className="p-3.5 rounded-xl ts-surface-muted">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-semibold">{ins.title}</span>
                    <Badge tone="indigo">{ins.metric}</Badge>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">{ins.detail}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="ts-card p-5 space-y-4">
            <h2 className="font-semibold flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-rose-500" /> Deadline Risk Identification
            </h2>
            {risks.length === 0 ? (
              <p className="text-sm text-slate-500 py-8 text-center">
                No at-risk task deadlines detected right now.
              </p>
            ) : (
              <div className="space-y-2.5">
                {risks.map((r) => (
                  <div
                    key={r.taskId}
                    className="p-3 rounded-xl ts-surface-muted flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium truncate">{r.title}</p>
                      <p className="text-xs text-slate-500">{r.reason}</p>
                    </div>
                    <Badge>{r.riskLevel}</Badge>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {activeTab === 'planner' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <form onSubmit={handleGeneratePlan} className="ts-card p-5 space-y-4">
            <h2 className="font-semibold">AI Project Planning Assistant</h2>
            <div>
              <label className="block text-xs font-medium mb-1">Project Name</label>
              <input
                type="text"
                required
                value={planForm.name}
                onChange={(e) => setPlanForm({ ...planForm, name: e.target.value })}
                placeholder="e.g. Customer Portal v2"
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Goal & Scope</label>
              <textarea
                rows={4}
                required
                value={planForm.goal}
                onChange={(e) => setPlanForm({ ...planForm, goal: e.target.value })}
                placeholder="Describe objectives, key deliverables, and constraints..."
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Duration (Weeks)</label>
              <input
                type="number"
                min={1}
                max={52}
                value={planForm.durationWeeks}
                onChange={(e) => setPlanForm({ ...planForm, durationWeeks: e.target.value })}
                className="w-32 px-3 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-sm font-medium"
            >
              {loading ? 'Generating...' : 'Generate Roadmap'}
            </button>
          </form>

          <div className="ts-card p-5 space-y-4">
            <h2 className="font-semibold">Generated Roadmap</h2>
            {!planResult ? (
              <p className="text-sm text-slate-500">Submit a project goal to generate phases and starter tasks.</p>
            ) : (
              <div className="space-y-4">
                <p className="text-sm">{planResult.overview}</p>
                <div className="space-y-2">
                  <h3 className="text-xs font-semibold uppercase text-slate-500">Milestones</h3>
                  {planResult.milestones?.map((m, idx) => (
                    <div key={idx} className="p-3 rounded-xl ts-surface-muted">
                      <p className="text-sm font-semibold">
                        {m.title} (Week {m.week})
                      </p>
                      <ul className="list-disc pl-5 text-xs text-slate-400 mt-1">
                        {m.deliverables?.map((d, i) => (
                          <li key={i}>{d}</li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {activeTab === 'status' && (
        <div className="ts-card p-5 space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <select
              value={selectedProjectId}
              onChange={(e) => setSelectedProjectId(e.target.value)}
              className="px-3 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent"
            >
              {projects.map((p) => (
                <option key={p._id} value={p._id} className="bg-slate-900 text-white">
                  {p.name}
                </option>
              ))}
            </select>
            <button
              type="button"
              disabled={loading || !selectedProjectId}
              onClick={handleProjectSummary}
              className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-sm font-medium disabled:opacity-50"
            >
              {loading ? 'Analyzing...' : 'Summarize Project Status'}
            </button>
          </div>

          {projectSummary && (
            <div className="p-4 rounded-xl ts-surface-muted space-y-3">
              <div className="flex items-center gap-2">
                <h3 className="font-semibold">{projectSummary.projectName}</h3>
                <Badge>{projectSummary.health}</Badge>
                <Badge tone="indigo">{projectSummary.metrics.completionRate}% Complete</Badge>
              </div>
              <p className="text-sm">{projectSummary.narrative}</p>
              <ul className="list-disc pl-5 text-xs text-slate-400 space-y-1">
                {projectSummary.recommendations.map((rec, i) => (
                  <li key={i}>{rec}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      {activeTab === 'meeting' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <form onSubmit={handleSummarizeMeeting} className="ts-card p-5 space-y-4">
            <h2 className="font-semibold">AI Meeting Summary Generator</h2>
            <textarea
              rows={8}
              required
              value={meetingNotes}
              onChange={(e) => setMeetingNotes(e.target.value)}
              placeholder="Paste raw meeting transcript or bullet notes..."
              className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent"
            />
            <button
              type="submit"
              disabled={loading}
              className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-sm font-medium"
            >
              {loading ? 'Summarizing...' : 'Extract Summary & Action Items'}
            </button>
          </form>

          <div className="ts-card p-5 space-y-4">
            <h2 className="font-semibold">Structured Summary</h2>
            {!meetingResult ? (
              <p className="text-sm text-slate-500">Paste notes on the left to extract action items and key decisions.</p>
            ) : (
              <div className="space-y-3 text-sm">
                <h3 className="font-semibold">{meetingResult.headline}</h3>
                <div>
                  <p className="text-xs font-semibold uppercase text-slate-500 mb-1">Action Items</p>
                  <ul className="list-disc pl-5 space-y-1">
                    {meetingResult.actionItems?.map((item, idx) => (
                      <li key={idx}>{item}</li>
                    ))}
                  </ul>
                </div>
                {meetingResult.decisions?.length > 0 && (
                  <div>
                    <p className="text-xs font-semibold uppercase text-slate-500 mb-1">Decisions</p>
                    <ul className="list-disc pl-5 space-y-1">
                      {meetingResult.decisions.map((d, idx) => (
                        <li key={idx}>{d}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {activeTab === 'tasks' && (
        <div className="ts-card p-5 space-y-4">
          <h2 className="font-semibold">AI Task Description & Subtask Generator</h2>
          <div className="flex gap-2">
            <input
              type="text"
              value={taskTitle}
              onChange={(e) => setTaskTitle(e.target.value)}
              placeholder="Enter task title (e.g. Build Stripe webhook handler)..."
              className="flex-1 px-3 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent"
            />
            <button
              type="button"
              disabled={loading}
              onClick={handleTaskAssist}
              className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-sm font-medium"
            >
              {loading ? 'Generating...' : 'Generate'}
            </button>
          </div>
          {taskDescResult && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="p-4 rounded-xl ts-surface-muted whitespace-pre-wrap text-sm">
                {taskDescResult}
              </div>
              <div className="p-4 rounded-xl ts-surface-muted space-y-2">
                <h4 className="text-xs font-semibold uppercase text-slate-500">Suggested Subtasks</h4>
                <ul className="list-disc pl-5 text-sm space-y-1">
                  {subtasksResult.map((s, idx) => (
                    <li key={idx}>{s}</li>
                  ))}
                </ul>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default AiAssistant;
