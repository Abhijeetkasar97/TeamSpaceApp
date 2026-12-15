import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import toast from 'react-hot-toast';
import {
  CheckSquare,
  Edit3,
  Flag,
  FolderKanban,
  Plus,
  Trash2,
  UserPlus,
} from 'lucide-react';
import {
  createProject,
  deleteProject,
  fetchProjects,
  updateProject,
} from '../redux/slices/projectSlice';
import { fetchTeams } from '../redux/slices/teamSlice';
import { api, getErrorMessage } from '../services/api';
import Modal from '../components/ui/Modal';
import ConfirmDialog from '../components/ui/ConfirmDialog';
import Badge from '../components/ui/Badge';
import Avatar from '../components/ui/Avatar';
import EmptyState from '../components/ui/EmptyState';
import { CardSkeleton } from '../components/ui/Skeleton';

const STATUSES = ['Planning', 'Active', 'On Hold', 'Completed', 'Cancelled'];
const PRIORITIES = ['Low', 'Medium', 'High', 'Critical'];

const Projects = () => {
  const dispatch = useDispatch();
  const { items: projects, loading } = useSelector((state) => state.projects);
  const { items: teams } = useSelector((state) => state.teams);
  const { globalSearch } = useSelector((state) => state.ui);

  const [statusFilter, setStatusFilter] = useState('');
  const [teamFilter, setTeamFilter] = useState('');
  const [users, setUsers] = useState([]);

  const [formOpen, setFormOpen] = useState(false);
  const [editingProject, setEditingProject] = useState(null);
  const [detailModal, setDetailModal] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const [form, setForm] = useState({
    name: '',
    description: '',
    team: '',
    manager: '',
    status: 'Planning',
    priority: 'Medium',
    startDate: '',
    endDate: '',
  });

  const [milestoneTitle, setMilestoneTitle] = useState('');
  const [milestoneDue, setMilestoneDue] = useState('');
  const [addMemberId, setAddMemberId] = useState('');

  useEffect(() => {
    dispatch(fetchTeams());
    api
      .get('/users', { params: { limit: 100 } })
      .then((res) => setUsers(res.data.data || []))
      .catch(() => null);
  }, [dispatch]);

  useEffect(() => {
    dispatch(
      fetchProjects({
        status: statusFilter || undefined,
        team: teamFilter || undefined,
        search: globalSearch || undefined,
      })
    );
  }, [dispatch, statusFilter, teamFilter, globalSearch]);

  const openCreate = () => {
    setEditingProject(null);
    setForm({
      name: '',
      description: '',
      team: teams[0]?._id || '',
      manager: '',
      status: 'Planning',
      priority: 'Medium',
      startDate: new Date().toISOString().slice(0, 10),
      endDate: '',
    });
    setFormOpen(true);
  };

  const openEdit = (proj) => {
    setEditingProject(proj);
    setForm({
      name: proj.name,
      description: proj.description || '',
      team: proj.team?._id || proj.team || '',
      manager: proj.manager?._id || proj.manager || '',
      status: proj.status,
      priority: proj.priority,
      startDate: proj.startDate ? proj.startDate.slice(0, 10) : '',
      endDate: proj.endDate ? proj.endDate.slice(0, 10) : '',
    });
    setFormOpen(true);
  };

  const loadProjectDetail = async (id) => {
    try {
      const res = await api.get(`/projects/${id}`);
      setDetailModal(res.data.data);
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    const payload = {
      ...form,
      manager: form.manager || undefined,
      startDate: form.startDate || null,
      endDate: form.endDate || null,
    };

    if (editingProject) {
      const { team: _ignored, ...updateData } = payload;
      const res = await dispatch(updateProject({ id: editingProject._id, data: updateData }));
      setSubmitting(false);
      if (updateProject.fulfilled.match(res)) {
        toast.success('Project updated');
        setFormOpen(false);
        if (detailModal?.project?._id === editingProject._id) {
          loadProjectDetail(editingProject._id);
        }
      } else {
        toast.error(res.payload);
      }
    } else {
      const res = await dispatch(createProject(payload));
      setSubmitting(false);
      if (createProject.fulfilled.match(res)) {
        toast.success('Project created');
        setFormOpen(false);
      } else {
        toast.error(res.payload);
      }
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setSubmitting(true);
    const res = await dispatch(deleteProject(deleteTarget._id));
    setSubmitting(false);
    if (deleteProject.fulfilled.match(res)) {
      toast.success('Project archived');
      setDeleteTarget(null);
      if (detailModal?.project?._id === deleteTarget._id) setDetailModal(null);
    } else {
      toast.error(res.payload);
    }
  };

  const handleAddMilestone = async (e) => {
    e.preventDefault();
    if (!milestoneTitle.trim() || !detailModal) return;
    try {
      await api.post(`/projects/${detailModal.project._id}/milestones`, {
        title: milestoneTitle,
        dueDate: milestoneDue || null,
      });
      setMilestoneTitle('');
      setMilestoneDue('');
      toast.success('Milestone added');
      loadProjectDetail(detailModal.project._id);
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  const handleToggleMilestone = async (milestoneId, completed) => {
    try {
      await api.patch(`/projects/${detailModal.project._id}/milestones/${milestoneId}`, {
        completed: !completed,
      });
      loadProjectDetail(detailModal.project._id);
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  const handleAddMember = async () => {
    if (!addMemberId || !detailModal) return;
    try {
      await api.post(`/projects/${detailModal.project._id}/members`, {
        userId: addMemberId,
        role: 'Contributor',
      });
      setAddMemberId('');
      toast.success('Member added to project');
      loadProjectDetail(detailModal.project._id);
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Projects</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Track milestones, timelines, team members, and project progress.
          </p>
        </div>

        <button
          type="button"
          onClick={openCreate}
          disabled={teams.length === 0}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-medium transition disabled:opacity-50"
        >
          <Plus className="w-4 h-4" /> New Project
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3">
        <select
          value={teamFilter}
          onChange={(e) => setTeamFilter(e.target.value)}
          className="px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
        >
          <option value="">All Teams</option>
          {teams.map((t) => (
            <option key={t._id} value={t._id}>
              {t.name}
            </option>
          ))}
        </select>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
        >
          <option value="">All Statuses</option>
          {STATUSES.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
      </div>

      {loading && projects.length === 0 ? (
        <CardSkeleton count={4} />
      ) : teams.length === 0 ? (
        <EmptyState
          icon={FolderKanban}
          title="Create a team first"
          description="Projects live inside teams. Create a team in the Teams section before launching a project."
          action={
            <Link
              to="/teams"
              className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-sm font-medium"
            >
              Go to Teams
            </Link>
          }
        />
      ) : projects.length === 0 ? (
        <EmptyState
          icon={FolderKanban}
          title="No projects found"
          description="Create your first project to manage milestones, assign tasks, and track progress."
          action={
            <button
              type="button"
              onClick={openCreate}
              className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-sm font-medium"
            >
              Create Project
            </button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {projects.map((proj) => (
            <div
              key={proj._id}
              className="ts-card p-5 flex flex-col justify-between hover:border-indigo-500/40 transition"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <span className="text-[11px] font-mono text-indigo-500">
                      {proj.key} • {proj.team?.name}
                    </span>
                    <button
                      type="button"
                      onClick={() => loadProjectDetail(proj._id)}
                      className="block text-left font-semibold text-base hover:text-indigo-500 transition truncate mt-0.5"
                    >
                      {proj.name}
                    </button>
                  </div>
                  <Badge>{proj.status}</Badge>
                </div>

                <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2 mt-2 min-h-[32px]">
                  {proj.description || 'No description provided.'}
                </p>

                <div className="mt-4">
                  <div className="flex items-center justify-between text-xs mb-1">
                    <span className="text-slate-500">Progress</span>
                    <span className="font-semibold">{proj.progress || 0}%</span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                    <div
                      className="h-full bg-indigo-600 rounded-full transition-all"
                      style={{ width: `${proj.progress || 0}%` }}
                    />
                  </div>
                </div>
              </div>

              <div className="mt-5 pt-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Avatar user={proj.manager} size="xs" />
                  <Badge>{proj.priority}</Badge>
                </div>

                <div className="flex items-center gap-1">
                  <Link
                    to={`/tasks?project=${proj._id}`}
                    className="p-1.5 rounded-lg text-slate-500 hover:text-indigo-500 hover:bg-indigo-500/10"
                    title="Open Kanban Board"
                  >
                    <CheckSquare className="w-4 h-4" />
                  </Link>
                  <button
                    type="button"
                    onClick={() => openEdit(proj)}
                    className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800"
                    title="Edit"
                  >
                    <Edit3 className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(proj)}
                    className="p-1.5 rounded-lg text-slate-500 hover:text-rose-500 hover:bg-rose-500/10"
                    title="Delete"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Create / Edit Project Modal */}
      <Modal
        isOpen={formOpen}
        onClose={() => setFormOpen(false)}
        title={editingProject ? 'Edit Project' : 'Create Project'}
        size="lg"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium mb-1">Project Name</label>
              <input
                type="text"
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent"
              />
            </div>

            {!editingProject && (
              <div>
                <label className="block text-xs font-medium mb-1">Team</label>
                <select
                  required
                  value={form.team}
                  onChange={(e) => setForm({ ...form, team: e.target.value })}
                  className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent"
                >
                  {teams.map((t) => (
                    <option key={t._id} value={t._id} className="bg-slate-900 text-white">
                      {t.name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <label className="block text-xs font-medium mb-1">Status</label>
              <select
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent"
              >
                {STATUSES.map((s) => (
                  <option key={s} value={s} className="bg-slate-900 text-white">
                    {s}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium mb-1">Priority</label>
              <select
                value={form.priority}
                onChange={(e) => setForm({ ...form, priority: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent"
              >
                {PRIORITIES.map((p) => (
                  <option key={p} value={p} className="bg-slate-900 text-white">
                    {p}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium mb-1">Start Date</label>
              <input
                type="date"
                value={form.startDate}
                onChange={(e) => setForm({ ...form, startDate: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent"
              />
            </div>

            <div>
              <label className="block text-xs font-medium mb-1">Target End Date</label>
              <input
                type="date"
                value={form.endDate}
                onChange={(e) => setForm({ ...form, endDate: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium mb-1">Project Manager</label>
            <select
              value={form.manager}
              onChange={(e) => setForm({ ...form, manager: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent"
            >
              <option value="" className="bg-slate-900 text-white">
                Current User (Default)
              </option>
              {users.map((u) => (
                <option key={u._id} value={u._id} className="bg-slate-900 text-white">
                  {u.name} ({u.email})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium mb-1">Description</label>
            <textarea
              rows={3}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent"
            />
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="px-4 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 text-sm rounded-xl bg-indigo-600 text-white font-medium"
            >
              {submitting ? 'Saving...' : editingProject ? 'Update Project' : 'Create Project'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Project Detail Modal (Milestones, Members, Activity) */}
      <Modal
        isOpen={Boolean(detailModal)}
        onClose={() => setDetailModal(null)}
        title={detailModal?.project?.name || 'Project Details'}
        subtitle={`${detailModal?.project?.key || ''} • ${detailModal?.project?.team?.name || ''}`}
        size="xl"
      >
        {detailModal && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center gap-3">
              <Badge>{detailModal.project.status}</Badge>
              <Badge>{detailModal.project.priority}</Badge>
              <span className="text-xs text-slate-500">
                Progress: <strong>{detailModal.project.progress}%</strong>
              </span>
              <Link
                to={`/tasks?project=${detailModal.project._id}`}
                className="ml-auto text-xs font-medium text-indigo-500 hover:underline"
              >
                Open Kanban Board →
              </Link>
            </div>

            <p className="text-sm text-slate-600 dark:text-slate-300">
              {detailModal.project.description || 'No description.'}
            </p>

            {/* Milestones */}
            <div className="space-y-3">
              <h4 className="text-sm font-semibold flex items-center gap-2">
                <Flag className="w-4 h-4 text-violet-500" /> Milestones
              </h4>
              <form onSubmit={handleAddMilestone} className="flex flex-wrap gap-2">
                <input
                  type="text"
                  value={milestoneTitle}
                  onChange={(e) => setMilestoneTitle(e.target.value)}
                  placeholder="New milestone title..."
                  className="flex-1 min-w-[180px] px-3 py-1.5 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent"
                />
                <input
                  type="date"
                  value={milestoneDue}
                  onChange={(e) => setMilestoneDue(e.target.value)}
                  className="px-3 py-1.5 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent"
                />
                <button
                  type="submit"
                  className="px-3 py-1.5 text-sm rounded-xl bg-indigo-600 text-white font-medium"
                >
                  Add
                </button>
              </form>
              <div className="space-y-2">
                {(detailModal.project.milestones || []).map((m) => (
                  <label
                    key={m._id}
                    className="flex items-center justify-between p-2.5 rounded-xl ts-surface-muted cursor-pointer"
                  >
                    <div className="flex items-center gap-2.5">
                      <input
                        type="checkbox"
                        checked={m.completed}
                        onChange={() => handleToggleMilestone(m._id, m.completed)}
                        className="accent-indigo-600 w-4 h-4"
                      />
                      <span className={`text-sm ${m.completed ? 'line-through text-slate-500' : ''}`}>
                        {m.title}
                      </span>
                    </div>
                    {m.dueDate && (
                      <span className="text-xs text-slate-500">
                        {new Date(m.dueDate).toLocaleDateString()}
                      </span>
                    )}
                  </label>
                ))}
              </div>
            </div>

            {/* Members */}
            <div className="space-y-3">
              <h4 className="text-sm font-semibold flex items-center gap-2">
                <UserPlus className="w-4 h-4 text-indigo-500" /> Project Members (
                {detailModal.members.length})
              </h4>
              <div className="flex gap-2">
                <select
                  value={addMemberId}
                  onChange={(e) => setAddMemberId(e.target.value)}
                  className="flex-1 px-3 py-1.5 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent"
                >
                  <option value="" className="bg-slate-900 text-white">
                    Select user to add...
                  </option>
                  {users.map((u) => (
                    <option key={u._id} value={u._id} className="bg-slate-900 text-white">
                      {u.name} ({u.email})
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={handleAddMember}
                  className="px-3 py-1.5 text-sm rounded-xl bg-indigo-600 text-white font-medium"
                >
                  Add Member
                </button>
              </div>
              <div className="flex flex-wrap gap-2">
                {detailModal.members.map((pm) => (
                  <div
                    key={pm._id}
                    className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl ts-surface-muted text-xs"
                  >
                    <Avatar user={pm.user} size="xs" />
                    <span>{pm.user?.name}</span>
                    <Badge>{pm.role}</Badge>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        title="Archive Project?"
        message={`Are you sure you want to archive "${deleteTarget?.name}"?`}
        confirmLabel="Archive Project"
        loading={submitting}
      />
    </div>
  );
};

export default Projects;
