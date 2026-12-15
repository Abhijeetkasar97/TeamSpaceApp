import { Server } from 'socket.io';
import { env } from '../config/env.js';
import { verifyAccessToken } from '../utils/jwt.js';
import {
  Conversation,
  Message,
  ProjectMember,
  TeamMember,
  User,
} from '../models/index.js';
import { ensureConversationAccess } from '../controllers/chatController.js';
import { ensureProjectAccess, ensureTeamAccess } from '../middleware/authMiddleware.js';
import { setSocketIO } from './socketEmitter.js';

const onlineUserSockets = new Map();

export const initSocketServer = (httpServer) => {
  const io = new Server(httpServer, {
    cors: {
      origin: env.clientUrls,
      credentials: true,
    },
  });

  setSocketIO(io);

  io.use(async (socket, next) => {
    try {
      const token =
        socket.handshake.auth?.token ||
        socket.handshake.headers?.authorization?.replace('Bearer ', '');
      if (!token) {
        return next(new Error('Authentication required'));
      }
      const decoded = verifyAccessToken(token);
      const user = await User.findById(decoded.sub);
      if (!user || !user.isActive) {
        return next(new Error('Unauthorized'));
      }
      socket.user = user;
      return next();
    } catch {
      return next(new Error('Invalid authentication token'));
    }
  });

  io.on('connection', async (socket) => {
    const userId = socket.user._id.toString();
    socket.join(`user:${userId}`);

    const sockets = onlineUserSockets.get(userId) || new Set();
    sockets.add(socket.id);
    onlineUserSockets.set(userId, sockets);

    if (sockets.size === 1) {
      await User.findByIdAndUpdate(userId, { isOnline: true, lastSeen: new Date() });
      io.emit('user:status', { userId, isOnline: true });
    }

    // Auto-join user's team, project, and conversation rooms
    try {
      const [teamMemberships, projectMemberships, conversations] = await Promise.all([
        TeamMember.find({ user: userId }).select('team'),
        ProjectMember.find({ user: userId }).select('project'),
        Conversation.find({ participants: userId }).select('_id'),
      ]);

      teamMemberships.forEach((m) => socket.join(`team:${m.team}`));
      projectMemberships.forEach((m) => socket.join(`project:${m.project}`));
      conversations.forEach((c) => socket.join(`conversation:${c._id}`));
    } catch (err) {
      console.error('[Socket] Error auto-joining rooms:', err.message);
    }

    socket.on('team:join', async ({ teamId }) => {
      try {
        await ensureTeamAccess(socket.user, teamId);
        socket.join(`team:${teamId}`);
      } catch {
        // ignore unauthorized join attempt
      }
    });

    socket.on('project:join', async ({ projectId }) => {
      try {
        await ensureProjectAccess(socket.user, projectId);
        socket.join(`project:${projectId}`);
      } catch {
        // ignore unauthorized join attempt
      }
    });

    socket.on('conversation:join', async ({ conversationId }) => {
      try {
        await ensureConversationAccess(socket.user, conversationId);
        socket.join(`conversation:${conversationId}`);
      } catch {
        // ignore unauthorized join attempt
      }
    });

    socket.on('typing:start', ({ conversationId }) => {
      if (!conversationId) return;
      socket.to(`conversation:${conversationId}`).emit('typing:start', {
        conversationId,
        userId,
        userName: socket.user.name,
      });
    });

    socket.on('typing:stop', ({ conversationId }) => {
      if (!conversationId) return;
      socket.to(`conversation:${conversationId}`).emit('typing:stop', {
        conversationId,
        userId,
      });
    });

    socket.on('message:read', async ({ conversationId }) => {
      try {
        const conv = await ensureConversationAccess(socket.user, conversationId);
        await Message.updateMany(
          {
            conversation: conv._id,
            sender: { $ne: socket.user._id },
            'readBy.user': { $ne: socket.user._id },
          },
          { $push: { readBy: { user: socket.user._id, readAt: new Date() } } }
        );
        socket.to(`conversation:${conv._id}`).emit('message:read', {
          conversationId: conv._id,
          userId,
          readAt: new Date(),
        });
      } catch {
        // ignore
      }
    });

    socket.on('disconnect', async () => {
      const userSockets = onlineUserSockets.get(userId);
      if (userSockets) {
        userSockets.delete(socket.id);
        if (userSockets.size === 0) {
          onlineUserSockets.delete(userId);
          await User.findByIdAndUpdate(userId, { isOnline: false, lastSeen: new Date() });
          io.emit('user:status', { userId, isOnline: false, lastSeen: new Date() });
        }
      }
    });
  });

  return io;
};
