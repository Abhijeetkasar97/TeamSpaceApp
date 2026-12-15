import React, { useCallback, useEffect, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import toast from 'react-hot-toast';
import {
  Download,
  Eye,
  FileText,
  Image as ImageIcon,
  Paperclip,
  Share2,
  Trash2,
  UploadCloud,
} from 'lucide-react';
import { api, getErrorMessage } from '../services/api';
import { fetchProjects } from '../redux/slices/projectSlice';
import { fetchTeams } from '../redux/slices/teamSlice';
import Modal from '../components/ui/Modal';
import ConfirmDialog from '../components/ui/ConfirmDialog';
import EmptyState from '../components/ui/EmptyState';
import Avatar from '../components/ui/Avatar';

const formatBytes = (bytes = 0) => {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

const Workspace = () => {
  const dispatch = useDispatch();
  const { items: projects } = useSelector((state) => state.projects);
  const { items: teams } = useSelector((state) => state.teams);
  const { globalSearch } = useSelector((state) => state.ui);

  const [files, setFiles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedProject, setSelectedProject] = useState('');
  const [uploading, setUploading] = useState(false);

  const [previewFile, setPreviewFile] = useState(null);
  const [shareTarget, setShareTarget] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [users, setUsers] = useState([]);
  const [shareUserIds, setShareUserIds] = useState([]);

  const loadFiles = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get('/files', {
        params: {
          project: selectedProject || undefined,
          search: globalSearch || undefined,
        },
      });
      setFiles(res.data.data || []);
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [selectedProject, globalSearch]);

  useEffect(() => {
    dispatch(fetchProjects());
    dispatch(fetchTeams());
    api
      .get('/users', { params: { limit: 100 } })
      .then((res) => setUsers(res.data.data || []))
      .catch(() => null);
  }, [dispatch]);

  useEffect(() => {
    loadFiles();
  }, [loadFiles]);

  const handleUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    const formData = new FormData();
    formData.append('file', file);
    if (selectedProject) formData.append('project', selectedProject);
    else if (teams[0]?._id) formData.append('team', teams[0]._id);

    try {
      await api.post('/files/upload', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      toast.success('File uploaded');
      loadFiles();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleShareSave = async () => {
    if (!shareTarget) return;
    try {
      await api.patch(`/files/${shareTarget._id}/share`, { userIds: shareUserIds });
      toast.success('Sharing updated');
      setShareTarget(null);
      loadFiles();
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await api.delete(`/files/${deleteTarget._id}`);
      toast.success('File deleted');
      setDeleteTarget(null);
      loadFiles();
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Files & Documents</h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Upload, preview, share, and download team and project assets.
          </p>
        </div>

        <label className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-medium cursor-pointer">
          <UploadCloud className="w-4 h-4" />
          {uploading ? 'Uploading...' : 'Upload File'}
          <input type="file" className="hidden" onChange={handleUpload} disabled={uploading} />
        </label>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <select
          value={selectedProject}
          onChange={(e) => setSelectedProject(e.target.value)}
          className="px-3 py-2 text-sm rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
        >
          <option value="">All Accessible Files</option>
          {projects.map((p) => (
            <option key={p._id} value={p._id}>
              {p.name}
            </option>
          ))}
        </select>
      </div>

      {!loading && files.length === 0 ? (
        <EmptyState
          icon={Paperclip}
          title="No files uploaded yet"
          description="Upload documents, designs, spreadsheets, or PDFs up to 15 MB."
        />
      ) : (
        <div className="ts-card overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 uppercase">
              <tr>
                <th className="px-4 py-3">File Name</th>
                <th className="px-4 py-3">Uploaded By</th>
                <th className="px-4 py-3">Project / Team</th>
                <th className="px-4 py-3">Size</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {files.map((file) => {
                const isImage = file.mimeType?.startsWith('image/');
                return (
                  <tr key={file._id} className="hover:bg-slate-50 dark:hover:bg-slate-900/40">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2.5">
                        {isImage ? (
                          <ImageIcon className="w-4 h-4 text-indigo-500 shrink-0" />
                        ) : (
                          <FileText className="w-4 h-4 text-slate-400 shrink-0" />
                        )}
                        <span className="font-medium truncate max-w-[260px]">
                          {file.originalName}
                        </span>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <Avatar user={file.uploadedBy} size="xs" />
                        <span className="text-xs">{file.uploadedBy?.name}</span>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-500">
                      {file.project?.name || file.team?.name || 'Personal'}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-500">
                      {formatBytes(file.size)}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => setPreviewFile(file)}
                          className="p-1.5 rounded-lg text-slate-500 hover:text-indigo-500"
                          title="Preview"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        <a
                          href={`/api/files/${file._id}/download`}
                          target="_blank"
                          rel="noreferrer"
                          className="p-1.5 rounded-lg text-slate-500 hover:text-emerald-500"
                          title="Download"
                        >
                          <Download className="w-4 h-4" />
                        </a>
                        <button
                          type="button"
                          onClick={() => {
                            setShareTarget(file);
                            setShareUserIds((file.sharedWith || []).map((u) => u._id));
                          }}
                          className="p-1.5 rounded-lg text-slate-500 hover:text-indigo-500"
                          title="Share"
                        >
                          <Share2 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(file)}
                          className="p-1.5 rounded-lg text-slate-500 hover:text-rose-500"
                          title="Delete"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Preview Modal */}
      <Modal
        isOpen={Boolean(previewFile)}
        onClose={() => setPreviewFile(null)}
        title={previewFile?.originalName || 'Preview'}
        size="lg"
      >
        {previewFile && (
          <div className="space-y-4">
            {previewFile.mimeType?.startsWith('image/') ? (
              <img
                src={previewFile.url}
                alt={previewFile.originalName}
                className="max-h-[65vh] mx-auto rounded-xl"
              />
            ) : previewFile.mimeType === 'application/pdf' ? (
              <iframe
                src={previewFile.url}
                title={previewFile.originalName}
                className="w-full h-[65vh] rounded-xl border border-slate-700"
              />
            ) : (
              <div className="p-8 text-center space-y-3">
                <FileText className="w-10 h-10 text-indigo-500 mx-auto" />
                <p className="text-sm text-slate-500">
                  Direct inline preview is available for images and PDFs. Download to view this file.
                </p>
                <a
                  href={previewFile.url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-indigo-600 text-white text-sm font-medium"
                >
                  <Download className="w-4 h-4" /> Open / Download
                </a>
              </div>
            )}
          </div>
        )}
      </Modal>

      {/* Share Modal */}
      <Modal
        isOpen={Boolean(shareTarget)}
        onClose={() => setShareTarget(null)}
        title={`Share "${shareTarget?.originalName}"`}
      >
        <div className="space-y-4">
          <div className="max-h-60 overflow-y-auto space-y-1.5">
            {users.map((u) => {
              const checked = shareUserIds.includes(u._id);
              return (
                <label
                  key={u._id}
                  className="flex items-center gap-3 p-2 rounded-xl ts-surface-muted cursor-pointer"
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() =>
                      setShareUserIds((prev) =>
                        checked ? prev.filter((id) => id !== u._id) : [...prev, u._id]
                      )
                    }
                    className="accent-indigo-600"
                  />
                  <span className="text-sm">{u.name}</span>
                  <span className="text-xs text-slate-500 ml-auto">{u.email}</span>
                </label>
              );
            })}
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShareTarget(null)}
              className="px-4 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleShareSave}
              className="px-4 py-2 text-sm rounded-xl bg-indigo-600 text-white font-medium"
            >
              Save Sharing
            </button>
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        title="Delete File?"
        message={`Delete "${deleteTarget?.originalName}" permanently?`}
        confirmLabel="Delete"
      />
    </div>
  );
};

export default Workspace;
