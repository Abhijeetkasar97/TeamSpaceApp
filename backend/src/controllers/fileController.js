import path from 'path';
import { Attachment, ProjectMember, TeamMember } from '../models/index.js';
import { ApiError } from '../utils/ApiError.js';
import { asyncHandler, sendSuccess } from '../utils/ApiResponse.js';
import {
  ensureProjectAccess,
  ensureTeamAccess,
  isAdminRole,
} from '../middleware/authMiddleware.js';
import { deleteStoredFile, uploadFileBuffer } from '../services/uploadService.js';
import { logActivity } from '../services/activityService.js';
import { buildPaginationMeta, parsePagination } from '../utils/pagination.js';

const canAccessAttachment = async (user, file) => {
  if (isAdminRole(user.role)) return true;
  if (file.uploadedBy.toString() === user._id.toString()) return true;
  if (file.sharedWith?.some((id) => id.toString() === user._id.toString())) return true;
  if (file.project) {
    const member = await ProjectMember.findOne({ project: file.project, user: user._id });
    if (member) return true;
  }
  if (file.team) {
    const tMember = await TeamMember.findOne({ team: file.team, user: user._id });
    if (tMember) return true;
  }
  return false;
};

export const listFiles = asyncHandler(async (req, res) => {
  const { page, limit, skip } = parsePagination(req.query, { limit: 30 });
  const filter = {};

  if (req.query.project) {
    await ensureProjectAccess(req.user, req.query.project);
    filter.project = req.query.project;
  } else if (req.query.team) {
    await ensureTeamAccess(req.user, req.query.team);
    filter.team = req.query.team;
  } else if (req.query.task) {
    filter.task = req.query.task;
  } else if (!isAdminRole(req.user.role)) {
    const [teamMemberships, projectMemberships] = await Promise.all([
      TeamMember.find({ user: req.user._id }).select('team'),
      ProjectMember.find({ user: req.user._id }).select('project'),
    ]);
    filter.$or = [
      { uploadedBy: req.user._id },
      { sharedWith: req.user._id },
      { team: { $in: teamMemberships.map((m) => m.team) } },
      { project: { $in: projectMemberships.map((m) => m.project) } },
    ];
  }

  if (req.query.search) {
    filter.originalName = { $regex: req.query.search, $options: 'i' };
  }

  const [files, total] = await Promise.all([
    Attachment.find(filter)
      .populate('uploadedBy', 'name email avatar')
      .populate('team', 'name')
      .populate('project', 'name key')
      .populate('task', 'title')
      .populate('sharedWith', 'name email')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit),
    Attachment.countDocuments(filter),
  ]);

  return sendSuccess(res, {
    message: 'Files retrieved',
    data: files,
    meta: buildPaginationMeta({ page, limit, total }),
  });
});

export const uploadFile = asyncHandler(async (req, res) => {
  if (!req.file) {
    throw new ApiError(400, 'Please select a file to upload');
  }

  const { team, project, task } = req.body;
  if (project) {
    await ensureProjectAccess(req.user, project);
  } else if (team) {
    await ensureTeamAccess(req.user, team);
  }

  const stored = await uploadFileBuffer(req.file, 'teamspace/files');

  const attachment = await Attachment.create({
    filename: stored.filename,
    originalName: req.file.originalname,
    mimeType: req.file.mimetype,
    size: req.file.size,
    url: stored.url,
    publicId: stored.publicId,
    storageProvider: stored.storageProvider,
    uploadedBy: req.user._id,
    team: team || null,
    project: project || null,
    task: task || null,
  });

  await logActivity({
    actor: req.user._id,
    action: 'file_uploaded',
    entityType: 'Attachment',
    entityId: attachment._id,
    team: team || null,
    project: project || null,
    task: task || null,
    summary: `${req.user.name} uploaded "${req.file.originalname}"`,
  });

  const populated = await Attachment.findById(attachment._id)
    .populate('uploadedBy', 'name email avatar')
    .populate('project', 'name key')
    .populate('team', 'name');

  return sendSuccess(res, {
    statusCode: 201,
    message: 'File uploaded successfully',
    data: populated,
  });
});

export const shareFile = asyncHandler(async (req, res) => {
  const file = await Attachment.findById(req.params.id);
  if (!file) throw new ApiError(404, 'File not found');

  const allowed = await canAccessAttachment(req.user, file);
  if (!allowed) throw new ApiError(403, 'Access denied');

  const userIds = Array.isArray(req.body.userIds) ? req.body.userIds : [];
  file.sharedWith = userIds;
  await file.save();

  const populated = await Attachment.findById(file._id).populate('sharedWith', 'name email');
  return sendSuccess(res, {
    message: 'File sharing updated',
    data: populated,
  });
});

export const downloadFile = asyncHandler(async (req, res) => {
  const file = await Attachment.findById(req.params.id);
  if (!file) throw new ApiError(404, 'File not found');

  const allowed = await canAccessAttachment(req.user, file);
  if (!allowed) throw new ApiError(403, 'Access denied');

  if (file.storageProvider === 'cloudinary') {
    return res.redirect(file.url);
  }

  const localPath = path.resolve(process.cwd(), 'uploads', path.basename(file.filename));
  return res.download(localPath, file.originalName);
});

export const deleteFile = asyncHandler(async (req, res) => {
  const file = await Attachment.findById(req.params.id);
  if (!file) throw new ApiError(404, 'File not found');

  if (
    file.uploadedBy.toString() !== req.user._id.toString() &&
    !isAdminRole(req.user.role)
  ) {
    throw new ApiError(403, 'Only the uploader or an admin can delete this file');
  }

  await deleteStoredFile({
    storageProvider: file.storageProvider,
    publicId: file.publicId,
    filename: file.filename,
    mimeType: file.mimeType,
  });

  await file.deleteOne();

  return sendSuccess(res, { message: 'File deleted successfully' });
});
