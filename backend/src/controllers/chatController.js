import mongoose from 'mongoose';
import { z } from 'zod';
import {
  Conversation,
  Message,
  Project,
  ProjectMember,
  TeamMember,
  User,
} from '../models/index.js';
import { ApiError } from '../utils/ApiError.js';
import { asyncHandler, sendSuccess } from '../utils/ApiResponse.js';
import { isAdminRole } from '../middleware/authMiddleware.js';
import { createBulkNotifications } from '../services/notificationService.js';
import { emitToRoom, emitToUser } from '../sockets/socketEmitter.js';
import { buildPaginationMeta, parsePagination } from '../utils/pagination.js';

export const createConversationSchema = z.object({
  type: z.enum(['direct', 'group', 'project', 'team']),
  name: z.string().trim().max(120).optional(),
  participantIds: z.array(z.string()).optional(),
  teamId: z.string().optional(),
  projectId: z.string().optional(),
});

export const sendMessageSchema = z.object({
  content: z.string().trim().max(4000).optional().default(''),
  attachments: z.array(z.string()).optional(),
  replyTo: z.string().optional().nullable(),
});

export const ensureConversationAccess = async (user, conversationId) => {
  if (!mongoose.Types.ObjectId.isValid(conversationId)) {
    throw new ApiError(400, 'Invalid conversation ID');
  }
  const conversation = await Conversation.findById(conversationId);
  if (!conversation) {
    throw new ApiError(404, 'Conversation not found');
  }

  if (isAdminRole(user.role)) return conversation;

  const isParticipant = conversation.participants.some(
    (p) => p.toString() === user._id.toString()
  );
  if (isParticipant) return conversation;

  if (conversation.team) {
    const member = await TeamMember.findOne({ team: conversation.team, user: user._id });
    if (member) {
      conversation.participants.addToSet(user._id);
      await conversation.save();
      return conversation;
    }
  }

  if (conversation.project) {
    const pMember = await ProjectMember.findOne({ project: conversation.project, user: user._id });
    if (pMember) {
      conversation.participants.addToSet(user._id);
      await conversation.save();
      return conversation;
    }
  }

  throw new ApiError(403, 'You do not have access to this conversation');
};

export const listConversations = asyncHandler(async (req, res) => {
  const [teamMemberships, projectMemberships] = await Promise.all([
    TeamMember.find({ user: req.user._id }).select('team'),
    ProjectMember.find({ user: req.user._id }).select('project'),
  ]);

  const filter = {
    $or: [
      { participants: req.user._id },
      { team: { $in: teamMemberships.map((m) => m.team) }, type: 'team' },
      { project: { $in: projectMemberships.map((m) => m.project) }, type: 'project' },
    ],
  };

  const conversations = await Conversation.find(filter)
    .populate('participants', 'name email avatar isOnline lastSeen role')
    .populate('team', 'name')
    .populate('project', 'name key')
    .populate({
      path: 'lastMessage',
      populate: { path: 'sender', select: 'name avatar' },
    })
    .sort({ lastMessageAt: -1 })
    .lean();

  const convIds = conversations.map((c) => c._id);
  const unreadAgg = await Message.aggregate([
    {
      $match: {
        conversation: { $in: convIds },
        sender: { $ne: req.user._id },
        isDeleted: false,
        'readBy.user': { $ne: req.user._id },
      },
    },
    { $group: { _id: '$conversation', count: { $sum: 1 } } },
  ]);

  const unreadMap = new Map(unreadAgg.map((u) => [u._id.toString(), u.count]));
  const enriched = conversations.map((c) => ({
    ...c,
    unreadCount: unreadMap.get(c._id.toString()) || 0,
  }));

  return sendSuccess(res, {
    message: 'Conversations retrieved',
    data: enriched,
  });
});

export const createOrGetConversation = asyncHandler(async (req, res) => {
  const { type, name, participantIds = [], teamId, projectId } = req.body;

  if (type === 'direct') {
    const otherId = participantIds.find((id) => id !== req.user._id.toString());
    if (!otherId) {
      throw new ApiError(400, 'Please select a user for direct messaging');
    }
    const otherUser = await User.findById(otherId);
    if (!otherUser) {
      throw new ApiError(404, 'Recipient user not found');
    }

    const existing = await Conversation.findOne({
      type: 'direct',
      participants: { $all: [req.user._id, otherId], $size: 2 },
    })
      .populate('participants', 'name email avatar isOnline lastSeen role')
      .populate('lastMessage');

    if (existing) {
      return sendSuccess(res, { message: 'Conversation retrieved', data: existing });
    }

    const created = await Conversation.create({
      type: 'direct',
      participants: [req.user._id, otherId],
      createdBy: req.user._id,
    });
    const populated = await Conversation.findById(created._id).populate(
      'participants',
      'name email avatar isOnline lastSeen role'
    );
    return sendSuccess(res, {
      statusCode: 201,
      message: 'Direct conversation created',
      data: populated,
    });
  }

  if (type === 'team' && teamId) {
    const existing = await Conversation.findOne({ type: 'team', team: teamId }).populate(
      'participants',
      'name email avatar isOnline'
    );
    if (existing) return sendSuccess(res, { message: 'Team conversation retrieved', data: existing });
  }

  if (type === 'project' && projectId) {
    const existing = await Conversation.findOne({ type: 'project', project: projectId }).populate(
      'participants',
      'name email avatar isOnline'
    );
    if (existing) return sendSuccess(res, { message: 'Project conversation retrieved', data: existing });
    const proj = await Project.findById(projectId);
    if (!proj) throw new ApiError(404, 'Project not found');
  }

  const uniqueParticipants = [...new Set([req.user._id.toString(), ...participantIds])];
  const conversation = await Conversation.create({
    type,
    name: name || 'Group Chat',
    team: teamId || null,
    project: projectId || null,
    participants: uniqueParticipants,
    admins: [req.user._id],
    createdBy: req.user._id,
  });

  const populated = await Conversation.findById(conversation._id)
    .populate('participants', 'name email avatar isOnline lastSeen role')
    .populate('team', 'name')
    .populate('project', 'name key');

  return sendSuccess(res, {
    statusCode: 201,
    message: 'Conversation created',
    data: populated,
  });
});

export const getMessages = asyncHandler(async (req, res) => {
  const conversation = await ensureConversationAccess(req.user, req.params.id);
  const { page, limit, skip } = parsePagination(req.query, { limit: 40 });

  const [messages, total] = await Promise.all([
    Message.find({ conversation: conversation._id, isDeleted: false })
      .populate('sender', 'name email avatar isOnline')
      .populate('attachments')
      .populate({
        path: 'replyTo',
        populate: { path: 'sender', select: 'name' },
      })
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Message.countDocuments({ conversation: conversation._id, isDeleted: false }),
  ]);

  return sendSuccess(res, {
    message: 'Messages retrieved',
    data: messages.reverse(),
    meta: buildPaginationMeta({ page, limit, total }),
  });
});

export const sendMessage = asyncHandler(async (req, res) => {
  const conversation = await ensureConversationAccess(req.user, req.params.id);
  const { content, attachments = [], replyTo = null } = req.body;

  if (!content && attachments.length === 0) {
    throw new ApiError(400, 'Message content or attachment is required');
  }

  const message = await Message.create({
    conversation: conversation._id,
    sender: req.user._id,
    content,
    attachments,
    replyTo,
    readBy: [{ user: req.user._id, readAt: new Date() }],
  });

  conversation.lastMessage = message._id;
  conversation.lastMessageAt = new Date();
  await conversation.save();

  const populated = await Message.findById(message._id)
    .populate('sender', 'name email avatar isOnline')
    .populate('attachments')
    .populate({
      path: 'replyTo',
      populate: { path: 'sender', select: 'name' },
    })
    .lean();

  emitToRoom(`conversation:${conversation._id}`, 'message:new', {
    conversationId: conversation._id,
    message: populated,
  });

  const recipients = conversation.participants
    .map((id) => id.toString())
    .filter((id) => id !== req.user._id.toString());

  for (const recipientId of recipients) {
    emitToUser(recipientId, 'conversation:updated', {
      conversationId: conversation._id,
      lastMessage: populated,
    });
  }

  if (recipients.length) {
    await createBulkNotifications(recipients, {
      sender: req.user._id,
      type: 'new_message',
      title: conversation.name ? `New message in ${conversation.name}` : `Message from ${req.user.name}`,
      message: content ? content.slice(0, 120) : 'Sent an attachment',
      link: `/chat?conversation=${conversation._id}`,
      metadata: { conversationId: conversation._id, messageId: message._id },
    });
  }

  return sendSuccess(res, {
    statusCode: 201,
    message: 'Message sent',
    data: populated,
  });
});

export const markConversationRead = asyncHandler(async (req, res) => {
  const conversation = await ensureConversationAccess(req.user, req.params.id);

  await Message.updateMany(
    {
      conversation: conversation._id,
      sender: { $ne: req.user._id },
      'readBy.user': { $ne: req.user._id },
    },
    {
      $push: { readBy: { user: req.user._id, readAt: new Date() } },
    }
  );

  emitToRoom(`conversation:${conversation._id}`, 'message:read', {
    conversationId: conversation._id,
    userId: req.user._id,
    readAt: new Date(),
  });

  return sendSuccess(res, { message: 'Messages marked as read' });
});
