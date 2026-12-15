import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import { DndProvider, useDrag, useDrop } from 'react-dnd';
import { HTML5Backend } from 'react-dnd-html5-backend';
import toast from 'react-hot-toast';
import {
  Calendar,
  CheckSquare,
  LayoutGrid,
  List,
  MessageSquare,
  Paperclip,
  Plus,
  Send,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  createTask,
  deleteTask,
  fetchTasks,
  moveTask,
  optimisticMoveTask,
  updateTask,
} from '../redux/slices/taskSlice';
import { fetchProjects } from '../redux/slices/projectSlice';
import { api, getErrorMessage } from '../services/api';
import { getSocket } from '../services/socket';
import Modal from '../components/ui/Modal';
import ConfirmDialog from '../components/ui/ConfirmDialog';
import Badge from '../components/ui/Badge';
import Avatar from '../components/ui/Avatar';
import EmptyState from '../components/ui/EmptyState';

const COLUMNS = ['To Do', 'In Progress', 'In Review', 'Completed'];
const PRIORITIES = ['Low', 'Medium', 'High', 'Urgent'];

const DraggableTaskCard = ({ task, onSelect, onDelete }) => {
  const [{ isDragging }, dragRef] = useDrag(
    () => ({
      type: 'TASK_CARD',
      item: { id: task._id, status: task.status },
      collect: (monitor) => ({ isDragging: monitor.isDragging() }),
    }),
    [task._id, task.status]
  );

  const isOverdue =
    task.deadline && new Date(task.deadline) < new Date() && task.status !== 'Completed';

  return (
    <div
      ref={dragRef}
      onClick={() => onSelect(task._id)}
      className={`ts-card p-3.5 cursor-pointer hover:border-indigo-500/50 transition group ${
        isDragging ? 'opacity-40' : ''
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <Badge>{task.priority}</Badge>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onDelete(task);
          }}
          className="opacity-0 group-hover:opacity-100 p-1 rounded-md text-slate-400 hover:text-rose-500 transition"
          title="Delete task"
        >
          <Trash2 className="w-3.5 h-3.5" />
        </button>
      </div>

      <h4 className="font-medium text-sm mt-2 line-clamp-2">{task.title}</h4>

      {task.labels?.length > 0 && (
        <div className="flex flex-wrap gap-1 mt-2">
          {task.labels.slice(0, 3).map((lbl) => (
            <span
              key={lbl}
              className="px-1.5 py-0.5 text-[10px] rounded bg-indigo-500/10 text-indigo-400"
            >
              {lbl}
            </span>
          ))}
        </div>
      )}

      <div className="flex items-center justify-between mt-3 pt-2.5 border-t border-slate-200 dark:border-slate-800 text-[11px] text-slate-500">
        <div className="flex items-center gap-2">
          {task.deadline && (
            <span className={`inline-flex items-center gap-1 ${isOverdue ? 'text-rose-500 font-medium' : ''}`}>
              <Calendar className="w-3 h-3" />
              {new Date(task.deadline).toLocaleDateString()}
            </span>
          )}
          {task.subtaskStats?.total > 0 && (
            <span>
              ✓ {task.subtaskStats.completed}/{task.subtaskStats.total}
            </span>
          )}
          {task.commentsCount > 0 && (
            <span className="inline-flex items-center gap-0.5">
              <MessageSquare className="w-3 h-3" /> {task.commentsCount}
            </span>
          )}
        </div>

        <div className="flex -space-x-1.5">
          {(task.assignees || []).slice(0, 3).map((a) => (
            <Avatar key={a._id} user={a} size="xs" />
          ))}
        </div>
      </div>
    </div>
  );
};

const KanbanColumn = ({ status, tasks, onDropTask, onSelectTask, onDeleteTask }) => {
  const [{ isOver }, dropRef] = useDrop(
    () => ({
      accept: 'TASK_CARD',
      drop: (item) => {
        if (item.status !== status) onDropTask(item.id, status);
      },
      collect: (monitor) => ({ isOver: monitor.isOver() }),
    }),
    [status, onDropTask]
  );

  return (
    <div
      ref={dropRef}
      className={`rounded-2xl p-3.5 border transition min-h-[420px] flex flex-col ${
        isOver
          ? 'border-indigo-500 bg-indigo-500/5'
          : 'border-slate-200 dark:border-slate-800 bg-slate-100/60 dark:bg-slate-900/40'
      }`}
    >
      <div className="flex items-center justify-between mb-3 px-1">
        <div className="flex items-center gap-2">
          <h3 className="text-sm font-semibold">{status}</h3>
          <span className="px-2 py-0.5 text-xs rounded-full bg-slate-200 dark:bg-slate-800 font-medium">
            {tasks.length}
          </span>
        </div>
      </div>

      <div className="space-y-2.5 flex-1">
        {tasks.map((task) => (
          <DraggableTaskCard
            key={task._id}
            task={task}
            onSelect={onSelectTask}
            onDelete={onDeleteTask}
          />
        ))}
      </div>
    </div>
  );
};

const TaskBoard = () => {
  const dispatch = useDispatch();
  const [searchParams] = useSearchParams();
  const initialProject = searchParams.get('project') || '';

  const { items: tasks, loading } = useSelector((state) => state.tasks);
  const { items: projects } = useSelector((state) => state.projects);
  const { globalSearch } = useSelector((state) => state.ui);

  const [projectFilter, setProjectFilter] = useState(initialProject);
  const [priorityFilter, setPriorityFilter] = useState('');
  const [viewMode, setViewMode] = useState('kanban');
  const [users, setUsers] = useState([]);

  const [createOpen, setCreateOpen] = useState(false);
  const [detailData, setDetailData] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [aiBusy, setAiBusy] = useState(false);

  const [form, setForm] = useState({
    title: '',
    description: '',
    project: initialProject,
    priority: 'Medium',
    status: 'To Do',
    deadline: '',
    labels: '',
    category: 'General',
    assignees: [],
  });

  const [subtaskInput, setSubtaskInput] = useState('');
  const [commentInput, setCommentInput] = useState('');

  useEffect(() => {
    dispatch(fetchProjects());
    api
      .get('/users', { params: { limit: 100 } })
      .then((res) => setUsers(res.data.data || []))
      .catch(() => null);
  }, [dispatch]);

  useEffect(() => {
    dispatch(
      fetchTasks({
        project: projectFilter || undefined,
        priority: priorityFilter || undefined,
        search: globalSearch || undefined,
      })
    );
    const socket = getSocket();
    if (socket && projectFilter) {
      socket.emit('project:join', { projectId: projectFilter });
    }
  }, [dispatch, projectFilter, priorityFilter, globalSearch]);

  const filteredTasks = useMemo(() => tasks, [tasks]);

  const handleDropTask = async (taskId, newStatus) => {
    dispatch(optimisticMoveTask({ id: taskId, status: newStatus }));
    const res = await dispatch(moveTask({ id: taskId, status: newStatus }));
    if (moveTask.rejected.match(res)) {
      toast.error(res.payload || 'Failed to update task');
      dispatch(fetchTasks({ project: projectFilter || undefined }));
    } else {
      toast.success(`Moved to ${newStatus}`);
    }
  };

  const openCreateModal = () => {
    setForm({
      title: '',
      description: '',
      project: projectFilter || projects[0]?._id || '',
      priority: 'Medium',
      status: 'To Do',
      deadline: '',
      labels: '',
      category: 'General',
      assignees: [],
    });
    setCreateOpen(true);
  };

  const handleGenerateAiDescription = async () => {
    if (!form.title.trim()) {
      toast.error('Enter a task title first');
      return;
    }
    setAiBusy(true);
    try {
      const res = await api.post('/ai/task-description', {
        title: form.title,
        priority: form.priority,
      });
      setForm((prev) => ({ ...prev, description: res.data.data.description }));
      toast.success('AI description generated');
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setAiBusy(false);
    }
  };

  const handleCreateTask = async (e) => {
    e.preventDefault();
    const payload = {
      ...form,
      deadline: form.deadline || null,
      labels: form.labels
        .split(',')
        .map((l) => l.trim())
        .filter(Boolean),
    };
    const res = await dispatch(createTask(payload));
    if (createTask.fulfilled.match(res)) {
      toast.success('Task created');
      setCreateOpen(false);
    } else {
      toast.error(res.payload);
    }
  };

  const openTaskDetail = async (id) => {
    try {
      const res = await api.get(`/tasks/${id}`);
      setDetailData(res.data.data);
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  const handleUpdateTaskStatus = async (newStatus) => {
    if (!detailData) return;
    await dispatch(updateTask({ id: detailData.task._id, data: { status: newStatus } }));
    openTaskDetail(detailData.task._id);
  };

  const handleAddSubtask = async (e) => {
    e.preventDefault();
    if (!subtaskInput.trim() || !detailData) return;
    try {
      await api.post(`/tasks/${detailData.task._id}/subtasks`, { title: subtaskInput });
      setSubtaskInput('');
      openTaskDetail(detailData.task._id);
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  const handleAiBreakdown = async () => {
    if (!detailData) return;
    setAiBusy(true);
    try {
      const res = await api.post('/ai/task-breakdown', {
        title: detailData.task.title,
        description: detailData.task.description,
      });
      const suggestions = res.data.data.subtasks || [];
      for (const title of suggestions) {
        await api.post(`/tasks/${detailData.task._id}/subtasks`, { title });
      }
      toast.success(`Added ${suggestions.length} AI subtasks`);
      openTaskDetail(detailData.task._id);
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setAiBusy(false);
    }
  };

  const handleToggleSubtask = async (sub) => {
    try {
      await api.patch(`/tasks/${detailData.task._id}/subtasks/${sub._id}`, {
        completed: !sub.completed,
      });
      openTaskDetail(detailData.task._id);
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  const handleAddComment = async (e) => {
    e.preventDefault();
    if (!commentInput.trim() || !detailData) return;
    try {
      await api.post(`/tasks/${detailData.task._id}/comments`, { content: commentInput });
      setCommentInput('');
      openTaskDetail(detailData.task._id);
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  const handleTaskAttachmentUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file || !detailData) return;
    const formData = new FormData();
    formData.append('file', file);
    formData.append('task', detailData.task._id);
    formData.append('project', detailData.task.project._id);
    try {
      await api.post('/files/upload', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      toast.success('File attached to task');
      openTaskDetail(detailData.task._id);
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    const res = await dispatch(deleteTask(deleteTarget._id));
    if (deleteTask.fulfilled.match(res)) {
      toast.success('Task deleted');
      setDeleteTarget(null);
      if (detailData?.task?._id === deleteTarget._id) setDetailData(null);
    } else {
      toast.error(res.payload);
    }
  };

  return (
    <DndProvider backend={HTML5Backend}>
      <div className="space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight">Task Board</h1>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Drag and drop tasks across stages. All changes sync in real time.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <div className="inline-flex rounded-xl border border-slate-200 dark:border-slate-800 p-0.5">
              <button
                type="button"
                onClick={() => setViewMode('kanban')}
                className={`p-2 rounded-lg text-xs font-medium ${
                  viewMode === 'kanban' ? 'bg-indigo-600 text-white' : 'text-slate-500'
                }`}
                title="Kanban View"
              >
                <LayoutGrid className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setViewMode('list')}
                className={`p-2 rounded-lg text-xs font-medium ${
                  viewMode === 'list' ? 'bg-indigo-600 text-white' : 'text-slate-500'
                }`}
                title="List View"
              >
                <List className="w-4 h-4" />
              </button>
            </div>

            <button
              type="button"
              onClick={openCreateModal}
              disabled={projects.length === 0}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-medium disabled:opacity-50"
            >
              <Plus className="w-4 h-4" /> New Task
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <select
            value={projectFilter}
            onChange={(e) => setProjectFilter(e.target.value)}
            className="px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
          >
            <option value="">All Projects</option>
            {projects.map((p) => (
              <option key={p._id} value={p._id}>
                {p.name}
              </option>
            ))}
          </select>

          <select
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value)}
            className="px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
          >
            <option value="">All Priorities</option>
            {PRIORITIES.map((pr) => (
              <option key={pr} value={pr}>
                {pr}
              </option>
            ))}
          </select>
        </div>

        {projects.length === 0 && !loading ? (
          <EmptyState
            icon={CheckSquare}
            title="No projects available"
            description="Create a project first, then add tasks and manage them on the Kanban board."
          />
        ) : viewMode === 'kanban' ? (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
            {COLUMNS.map((col) => (
              <KanbanColumn
                key={col}
                status={col}
                tasks={filteredTasks.filter((t) => t.status === col)}
                onDropTask={handleDropTask}
                onSelectTask={openTaskDetail}
                onDeleteTask={setDeleteTarget}
              />
            ))}
          </div>
        ) : (
          <div className="ts-card overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 uppercase">
                <tr>
                  <th className="px-4 py-3">Task</th>
                  <th className="px-4 py-3">Project</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Priority</th>
                  <th className="px-4 py-3">Deadline</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {filteredTasks.map((t) => (
                  <tr
                    key={t._id}
                    onClick={() => openTaskDetail(t._id)}
                    className="hover:bg-slate-50 dark:hover:bg-slate-900/50 cursor-pointer"
                  >
                    <td className="px-4 py-3 font-medium">{t.title}</td>
                    <td className="px-4 py-3 text-slate-500">{t.project?.name}</td>
                    <td className="px-4 py-3">
                      <Badge>{t.status}</Badge>
                    </td>
                    <td className="px-4 py-3">
                      <Badge>{t.priority}</Badge>
                    </td>
                    <td className="px-4 py-3 text-slate-500">
                      {t.deadline ? new Date(t.deadline).toLocaleDateString() : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Create Task Modal */}
        <Modal isOpen={createOpen} onClose={() => setCreateOpen(false)} title="Create Task" size="lg">
          <form onSubmit={handleCreateTask} className="space-y-4">
            <div>
              <label className="block text-xs font-medium mb-1">Task Title</label>
              <input
                type="text"
                required
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                placeholder="e.g. Implement OAuth callback endpoint"
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-medium">Description</label>
                <button
                  type="button"
                  disabled={aiBusy}
                  onClick={handleGenerateAiDescription}
                  className="inline-flex items-center gap-1 text-xs text-indigo-500 hover:text-indigo-400 font-medium"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  {aiBusy ? 'Generating...' : 'AI Generate'}
                </button>
              </div>
              <textarea
                rows={4}
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium mb-1">Project</label>
                <select
                  required
                  value={form.project}
                  onChange={(e) => setForm({ ...form, project: e.target.value })}
                  className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent"
                >
                  {projects.map((p) => (
                    <option key={p._id} value={p._id} className="bg-slate-900 text-white">
                      {p.name}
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
                  {PRIORITIES.map((pr) => (
                    <option key={pr} value={pr} className="bg-slate-900 text-white">
                      {pr}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium mb-1">Deadline</label>
                <input
                  type="date"
                  value={form.deadline}
                  onChange={(e) => setForm({ ...form, deadline: e.target.value })}
                  className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent"
                />
              </div>

              <div>
                <label className="block text-xs font-medium mb-1">Labels (comma separated)</label>
                <input
                  type="text"
                  value={form.labels}
                  onChange={(e) => setForm({ ...form, labels: e.target.value })}
                  placeholder="Frontend, API, Urgent"
                  className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium mb-1">Assign Members</label>
              <div className="flex flex-wrap gap-2 max-h-28 overflow-y-auto p-2 rounded-xl border border-slate-300 dark:border-slate-700">
                {users.map((u) => {
                  const selected = form.assignees.includes(u._id);
                  return (
                    <button
                      key={u._id}
                      type="button"
                      onClick={() =>
                        setForm((prev) => ({
                          ...prev,
                          assignees: selected
                            ? prev.assignees.filter((id) => id !== u._id)
                            : [...prev.assignees, u._id],
                        }))
                      }
                      className={`px-2.5 py-1 rounded-lg text-xs border transition ${
                        selected
                          ? 'bg-indigo-600 text-white border-indigo-600'
                          : 'border-slate-300 dark:border-slate-700'
                      }`}
                    >
                      {u.name}
                    </button>
                  );
                })}
              </div>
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
                className="px-4 py-2 text-sm rounded-xl bg-indigo-600 text-white font-medium"
              >
                Create Task
              </button>
            </div>
          </form>
        </Modal>

        {/* Task Detail Modal */}
        <Modal
          isOpen={Boolean(detailData)}
          onClose={() => setDetailData(null)}
          title={detailData?.task?.title || 'Task Details'}
          subtitle={`${detailData?.task?.project?.name || ''} • ${detailData?.task?.category || 'General'}`}
          size="xl"
        >
          {detailData && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center gap-3">
                <select
                  value={detailData.task.status}
                  onChange={(e) => handleUpdateTaskStatus(e.target.value)}
                  className="px-3 py-1.5 text-xs font-medium rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent"
                >
                  {COLUMNS.map((c) => (
                    <option key={c} value={c} className="bg-slate-900 text-white">
                      {c}
                    </option>
                  ))}
                </select>
                <Badge>{detailData.task.priority}</Badge>
                {detailData.task.deadline && (
                  <span className="text-xs text-slate-500">
                    Due {new Date(detailData.task.deadline).toLocaleDateString()}
                  </span>
                )}
              </div>

              <div className="p-4 rounded-xl ts-surface-muted whitespace-pre-wrap text-sm">
                {detailData.task.description || 'No description provided.'}
              </div>

              {/* Subtasks */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <h4 className="text-sm font-semibold">
                    Subtasks ({detailData.subtasks.filter((s) => s.completed).length}/
                    {detailData.subtasks.length})
                  </h4>
                  <button
                    type="button"
                    disabled={aiBusy}
                    onClick={handleAiBreakdown}
                    className="inline-flex items-center gap-1 text-xs text-indigo-500 hover:text-indigo-400 font-medium"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    {aiBusy ? 'Breaking down...' : 'AI Subtask Breakdown'}
                  </button>
                </div>

                <form onSubmit={handleAddSubtask} className="flex gap-2">
                  <input
                    type="text"
                    value={subtaskInput}
                    onChange={(e) => setSubtaskInput(e.target.value)}
                    placeholder="Add a subtask..."
                    className="flex-1 px-3 py-1.5 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent"
                  />
                  <button
                    type="submit"
                    className="px-3 py-1.5 text-sm rounded-xl bg-indigo-600 text-white"
                  >
                    Add
                  </button>
                </form>

                <div className="space-y-1.5">
                  {detailData.subtasks.map((sub) => (
                    <label
                      key={sub._id}
                      className="flex items-center gap-2.5 p-2 rounded-lg ts-surface-muted cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={sub.completed}
                        onChange={() => handleToggleSubtask(sub)}
                        className="accent-indigo-600 w-4 h-4"
                      />
                      <span className={`text-sm ${sub.completed ? 'line-through text-slate-500' : ''}`}>
                        {sub.title}
                      </span>
                    </label>
                  ))}
                </div>
              </div>

              {/* Attachments */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <h4 className="text-sm font-semibold flex items-center gap-1.5">
                    <Paperclip className="w-4 h-4" /> Attachments ({detailData.attachments.length})
                  </h4>
                  <label className="cursor-pointer text-xs text-indigo-500 hover:underline font-medium">
                    + Attach file
                    <input type="file" className="hidden" onChange={handleTaskAttachmentUpload} />
                  </label>
                </div>
                <div className="flex flex-wrap gap-2">
                  {detailData.attachments.map((att) => (
                    <a
                      key={att._id}
                      href={att.url}
                      target="_blank"
                      rel="noreferrer"
                      className="px-3 py-1.5 rounded-xl ts-surface-muted text-xs hover:text-indigo-500"
                    >
                      {att.originalName}
                    </a>
                  ))}
                </div>
              </div>

              {/* Comments */}
              <div className="space-y-3">
                <h4 className="text-sm font-semibold">
                  Comments ({detailData.comments.length})
                </h4>
                <div className="space-y-2 max-h-48 overflow-y-auto">
                  {detailData.comments.map((c) => (
                    <div key={c._id} className="p-3 rounded-xl ts-surface-muted">
                      <div className="flex items-center gap-2 mb-1">
                        <Avatar user={c.author} size="xs" />
                        <span className="text-xs font-semibold">{c.author?.name}</span>
                        <span className="text-[11px] text-slate-500">
                          {new Date(c.createdAt).toLocaleString()}
                        </span>
                      </div>
                      <p className="text-sm">{c.content}</p>
                    </div>
                  ))}
                </div>
                <form onSubmit={handleAddComment} className="flex gap-2">
                  <input
                    type="text"
                    value={commentInput}
                    onChange={(e) => setCommentInput(e.target.value)}
                    placeholder="Write a comment..."
                    className="flex-1 px-3 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent"
                  />
                  <button
                    type="submit"
                    className="px-3 py-2 rounded-xl bg-indigo-600 text-white"
                  >
                    <Send className="w-4 h-4" />
                  </button>
                </form>
              </div>
            </div>
          )}
        </Modal>

        <ConfirmDialog
          isOpen={Boolean(deleteTarget)}
          onClose={() => setDeleteTarget(null)}
          onConfirm={handleConfirmDelete}
          title="Delete Task?"
          message={`Delete "${deleteTarget?.title}" permanently?`}
          confirmLabel="Delete Task"
        />
      </div>
    </DndProvider>
  );
};

export default TaskBoard;
