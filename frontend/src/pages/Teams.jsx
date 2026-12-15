import React, { useEffect, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import toast from 'react-hot-toast';
import {
  Check,
  Edit3,
  Mail,
  Plus,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  createTeam,
  fetchInvitations,
  fetchTeams,
  respondInvitation,
} from '../redux/slices/teamSlice';
import { api, getErrorMessage } from '../services/api';
import Modal from '../components/ui/Modal';
import ConfirmDialog from '../components/ui/ConfirmDialog';
import Badge from '../components/ui/Badge';
import Avatar from '../components/ui/Avatar';
import EmptyState from '../components/ui/EmptyState';
import { CardSkeleton } from '../components/ui/Skeleton';

const TEAM_ROLES = ['Team Manager', 'Project Manager', 'Team Member'];

const Teams = () => {
  const dispatch = useDispatch();
  const { items: teams, invitations, loading } = useSelector((state) => state.teams);
  const { user } = useSelector((state) => state.auth);
  const { globalSearch } = useSelector((state) => state.ui);

  const [selectedTeamId, setSelectedTeamId] = useState(null);
  const [teamDetail, setTeamDetail] = useState(null);
  const [teamDashboard, setTeamDashboard] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);

  const [createOpen, setCreateOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);

  const [teamForm, setTeamForm] = useState({ name: '', description: '' });
  const [inviteForm, setInviteForm] = useState({ email: '', role: 'Team Member' });
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    dispatch(fetchTeams(globalSearch));
    dispatch(fetchInvitations());
  }, [dispatch, globalSearch]);

  const loadTeamDetail = async (id) => {
    setSelectedTeamId(id);
    setDetailLoading(true);
    try {
      const [detailRes, dashRes] = await Promise.all([
        api.get(`/teams/${id}`),
        api.get(`/teams/${id}/dashboard`),
      ]);
      setTeamDetail(detailRes.data.data);
      setTeamDashboard(dashRes.data.data);
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setDetailLoading(false);
    }
  };

  const handleCreateTeam = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    const result = await dispatch(createTeam(teamForm));
    setSubmitting(false);
    if (createTeam.fulfilled.match(result)) {
      toast.success('Team created');
      setCreateOpen(false);
      setTeamForm({ name: '', description: '' });
      loadTeamDetail(result.payload._id);
    } else {
      toast.error(result.payload);
    }
  };

  const handleEditTeam = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await api.patch(`/teams/${selectedTeamId}`, teamForm);
      toast.success('Team updated');
      setEditOpen(false);
      dispatch(fetchTeams());
      loadTeamDetail(selectedTeamId);
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteTeam = async () => {
    if (!deleteTarget) return;
    setSubmitting(true);
    try {
      await api.delete(`/teams/${deleteTarget._id}`);
      toast.success('Team archived');
      setDeleteTarget(null);
      if (selectedTeamId === deleteTarget._id) {
        setSelectedTeamId(null);
        setTeamDetail(null);
      }
      dispatch(fetchTeams());
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleInvite = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await api.post(`/teams/${selectedTeamId}/invite`, inviteForm);
      toast.success(`Invitation sent to ${inviteForm.email}`);
      setInviteOpen(false);
      setInviteForm({ email: '', role: 'Team Member' });
      loadTeamDetail(selectedTeamId);
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleRoleChange = async (userId, role) => {
    try {
      await api.patch(`/teams/${selectedTeamId}/members/${userId}`, { role });
      toast.success('Member role updated');
      loadTeamDetail(selectedTeamId);
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  const handleRemoveMember = async (userId) => {
    try {
      await api.delete(`/teams/${selectedTeamId}/members/${userId}`);
      toast.success('Member removed');
      loadTeamDetail(selectedTeamId);
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  const handleInvitationAction = async (id, action) => {
    const res = await dispatch(respondInvitation({ id, action }));
    if (respondInvitation.fulfilled.match(res)) {
      toast.success(`Invitation ${action}ed`);
      dispatch(fetchTeams());
    } else {
      toast.error(res.payload);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Teams & Workspaces</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Organize teams, invite collaborators, manage roles, and inspect team metrics.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setTeamForm({ name: '', description: '' });
            setCreateOpen(true);
          }}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-medium transition"
        >
          <Plus className="w-4 h-4" /> Create Team
        </button>
      </div>

      {/* Pending Invitations */}
      {invitations.length > 0 && (
        <div className="ts-card p-5 border-indigo-500/40">
          <h2 className="text-sm font-semibold flex items-center gap-2 mb-3">
            <Mail className="w-4 h-4 text-indigo-500" />
            Pending Team Invitations ({invitations.length})
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {invitations.map((inv) => (
              <div
                key={inv._id}
                className="p-3.5 rounded-xl ts-surface-muted flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <p className="text-sm font-semibold truncate">{inv.team?.name}</p>
                  <p className="text-xs text-slate-500 truncate">
                    Invited by {inv.invitedBy?.name} as <Badge tone="indigo">{inv.role}</Badge>
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleInvitationAction(inv._id, 'accept')}
                    className="p-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white"
                    title="Accept"
                  >
                    <Check className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleInvitationAction(inv._id, 'reject')}
                    className="p-2 rounded-lg bg-rose-600 hover:bg-rose-500 text-white"
                    title="Reject"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {loading && teams.length === 0 ? (
        <CardSkeleton count={3} />
      ) : teams.length === 0 ? (
        <EmptyState
          icon={Users}
          title="No teams yet"
          description="Create your first team to start organizing projects, tasks, and real-time discussions."
          action={
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-sm font-medium"
            >
              Create First Team
            </button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Team List */}
          <div className="space-y-3">
            {teams.map((team) => {
              const active = selectedTeamId === team._id;
              return (
                <button
                  key={team._id}
                  type="button"
                  onClick={() => loadTeamDetail(team._id)}
                  className={`w-full text-left ts-card p-4 transition ${
                    active
                      ? 'border-indigo-500 ring-2 ring-indigo-500/20'
                      : 'hover:border-indigo-500/40'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="font-semibold truncate">{team.name}</h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2 mt-1">
                        {team.description || 'No description'}
                      </p>
                    </div>
                    <Badge tone="indigo">{team.myRole}</Badge>
                  </div>
                  <div className="flex items-center gap-4 mt-3 text-xs text-slate-500">
                    <span>{team.memberCount} members</span>
                    <span>{team.projectCount} projects</span>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Team Detail & Dashboard */}
          <div className="lg:col-span-2">
            {!selectedTeamId ? (
              <div className="ts-card p-10 text-center text-sm text-slate-500">
                Select a team on the left to inspect its dashboard, members, and activity.
              </div>
            ) : detailLoading || !teamDetail ? (
              <CardSkeleton count={2} />
            ) : (
              <div className="ts-card p-6 space-y-6">
                <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
                  <div>
                    <h2 className="text-xl font-bold">{teamDetail.team.name}</h2>
                    <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                      {teamDetail.team.description || 'No description provided'}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setInviteOpen(true)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-medium"
                    >
                      <UserPlus className="w-3.5 h-3.5" /> Invite
                    </button>
                    {teamDetail.isManager && (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            setTeamForm({
                              name: teamDetail.team.name,
                              description: teamDetail.team.description || '',
                            });
                            setEditOpen(true);
                          }}
                          className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
                          title="Edit Team"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(teamDetail.team)}
                          className="p-2 rounded-xl border border-rose-500/30 text-rose-500 hover:bg-rose-500/10"
                          title="Delete Team"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </>
                    )}
                  </div>
                </div>

                {/* Team Mini Dashboard */}
                {teamDashboard && (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div className="p-3 rounded-xl ts-surface-muted">
                      <p className="text-xs text-slate-500">Projects</p>
                      <p className="text-xl font-bold mt-1">
                        {teamDashboard.metrics.totalProjects}
                      </p>
                    </div>
                    <div className="p-3 rounded-xl ts-surface-muted">
                      <p className="text-xs text-slate-500">Total Tasks</p>
                      <p className="text-xl font-bold mt-1">
                        {teamDashboard.metrics.totalTasks}
                      </p>
                    </div>
                    <div className="p-3 rounded-xl ts-surface-muted">
                      <p className="text-xs text-slate-500">Completed</p>
                      <p className="text-xl font-bold text-emerald-500 mt-1">
                        {teamDashboard.metrics.completedTasks}
                      </p>
                    </div>
                    <div className="p-3 rounded-xl ts-surface-muted">
                      <p className="text-xs text-slate-500">Overdue</p>
                      <p className="text-xl font-bold text-rose-500 mt-1">
                        {teamDashboard.metrics.overdueTasks}
                      </p>
                    </div>
                  </div>
                )}

                {/* Members */}
                <div>
                  <h3 className="text-sm font-semibold mb-3">
                    Members ({teamDetail.members.length})
                  </h3>
                  <div className="divide-y divide-slate-200 dark:divide-slate-800">
                    {teamDetail.members.map((m) => {
                      const isOwner = teamDetail.team.owner?._id === m.user?._id;
                      return (
                        <div
                          key={m._id}
                          className="py-3 flex items-center justify-between gap-3"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <Avatar user={m.user} size="sm" showStatus />
                            <div className="min-w-0">
                              <p className="text-sm font-medium truncate">
                                {m.user?.name} {isOwner && <Badge tone="violet">Owner</Badge>}
                              </p>
                              <p className="text-xs text-slate-500 truncate">{m.user?.email}</p>
                            </div>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            {teamDetail.isManager && !isOwner ? (
                              <>
                                <select
                                  value={m.role}
                                  onChange={(e) => handleRoleChange(m.user._id, e.target.value)}
                                  className="text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent px-2 py-1"
                                >
                                  {TEAM_ROLES.map((r) => (
                                    <option key={r} value={r} className="bg-slate-900 text-white">
                                      {r}
                                    </option>
                                  ))}
                                </select>
                                {m.user._id !== user?.id && (
                                  <button
                                    type="button"
                                    onClick={() => handleRemoveMember(m.user._id)}
                                    className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-500/10"
                                    title="Remove member"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </>
                            ) : (
                              <Badge>{m.role}</Badge>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Activity */}
                <div>
                  <h3 className="text-sm font-semibold mb-3">Team Activity History</h3>
                  <div className="space-y-2 max-h-48 overflow-y-auto">
                    {teamDetail.activities.length === 0 ? (
                      <p className="text-xs text-slate-500">No activity recorded yet.</p>
                    ) : (
                      teamDetail.activities.map((act) => (
                        <div key={act._id} className="text-xs flex items-center justify-between gap-2 py-1">
                          <span>{act.summary}</span>
                          <span className="text-slate-500 shrink-0">
                            {new Date(act.createdAt).toLocaleDateString()}
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Create Team Modal */}
      <Modal
        isOpen={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Create New Team"
        subtitle="Teams organize members, projects, and shared channels."
      >
        <form onSubmit={handleCreateTeam} className="space-y-4">
          <div>
            <label className="block text-xs font-medium mb-1">Team Name</label>
            <input
              type="text"
              required
              value={teamForm.name}
              onChange={(e) => setTeamForm({ ...teamForm, name: e.target.value })}
              placeholder="e.g. Product Engineering"
              className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent"
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Description</label>
            <textarea
              rows={3}
              value={teamForm.description}
              onChange={(e) => setTeamForm({ ...teamForm, description: e.target.value })}
              placeholder="What does this team focus on?"
              className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className="px-4 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 text-sm rounded-xl bg-indigo-600 text-white font-medium"
            >
              {submitting ? 'Creating...' : 'Create Team'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Edit Team Modal */}
      <Modal isOpen={editOpen} onClose={() => setEditOpen(false)} title="Edit Team">
        <form onSubmit={handleEditTeam} className="space-y-4">
          <div>
            <label className="block text-xs font-medium mb-1">Team Name</label>
            <input
              type="text"
              required
              value={teamForm.name}
              onChange={(e) => setTeamForm({ ...teamForm, name: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent"
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Description</label>
            <textarea
              rows={3}
              value={teamForm.description}
              onChange={(e) => setTeamForm({ ...teamForm, description: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setEditOpen(false)}
              className="px-4 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 text-sm rounded-xl bg-indigo-600 text-white font-medium"
            >
              Save Changes
            </button>
          </div>
        </form>
      </Modal>

      {/* Invite Modal */}
      <Modal
        isOpen={inviteOpen}
        onClose={() => setInviteOpen(false)}
        title="Invite Team Member"
        subtitle="Send an email and in-app invitation to collaborate."
      >
        <form onSubmit={handleInvite} className="space-y-4">
          <div>
            <label className="block text-xs font-medium mb-1">Email Address</label>
            <input
              type="email"
              required
              value={inviteForm.email}
              onChange={(e) => setInviteForm({ ...inviteForm, email: e.target.value })}
              placeholder="teammate@company.com"
              className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent"
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Team Role</label>
            <select
              value={inviteForm.role}
              onChange={(e) => setInviteForm({ ...inviteForm, role: e.target.value })}
              className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent"
            >
              {TEAM_ROLES.map((r) => (
                <option key={r} value={r} className="bg-slate-900 text-white">
                  {r}
                </option>
              ))}
            </select>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setInviteOpen(false)}
              className="px-4 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 text-sm rounded-xl bg-indigo-600 text-white font-medium"
            >
              {submitting ? 'Sending...' : 'Send Invite'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDeleteTeam}
        title="Archive Team?"
        message={`Are you sure you want to archive "${deleteTarget?.name}"?`}
        confirmLabel="Archive Team"
        loading={submitting}
      />
    </div>
  );
};

export default Teams;
