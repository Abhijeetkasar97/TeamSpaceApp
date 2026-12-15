import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useSelector } from 'react-redux';
import toast from 'react-hot-toast';
import {
  CheckCheck,
  Hash,
  MessageSquarePlus,
  Send,
  Users,
} from 'lucide-react';
import { api, getErrorMessage } from '../services/api';
import { getSocket } from '../services/socket';
import Avatar from '../components/ui/Avatar';
import Badge from '../components/ui/Badge';
import Modal from '../components/ui/Modal';

const Chat = () => {
  const { user } = useSelector((state) => state.auth);
  const [conversations, setConversations] = useState([]);
  const [activeConv, setActiveConv] = useState(null);
  const [messages, setMessages] = useState([]);
  const [text, setText] = useState('');
  const [typingUsers, setTypingUsers] = useState({});
  const [users, setUsers] = useState([]);

  const [newChatOpen, setNewChatOpen] = useState(false);
  const [chatType, setChatType] = useState('direct');
  const [groupName, setGroupName] = useState('');
  const [selectedUserIds, setSelectedUserIds] = useState([]);

  const messagesEndRef = useRef(null);
  const typingTimeoutRef = useRef(null);

  const loadConversations = useCallback(async () => {
    try {
      const res = await api.get('/chat/conversations');
      setConversations(res.data.data || []);
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  }, []);

  useEffect(() => {
    loadConversations();
    api
      .get('/users', { params: { limit: 100 } })
      .then((res) => setUsers((res.data.data || []).filter((u) => u._id !== user?.id)))
      .catch(() => null);
  }, [loadConversations, user?.id]);

  const selectConversation = useCallback(async (conv) => {
    setActiveConv(conv);
    try {
      const res = await api.get(`/chat/conversations/${conv._id}/messages`);
      setMessages(res.data.data || []);
      await api.post(`/chat/conversations/${conv._id}/read`);
      setConversations((prev) =>
        prev.map((c) => (c._id === conv._id ? { ...c, unreadCount: 0 } : c))
      );
      const socket = getSocket();
      socket?.emit('conversation:join', { conversationId: conv._id });
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  }, []);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  useEffect(() => {
    const socket = getSocket();
    if (!socket) return undefined;

    const onNewMessage = ({ conversationId, message }) => {
      if (activeConv?._id === conversationId) {
        setMessages((prev) =>
          prev.some((m) => m._id === message._id) ? prev : [...prev, message]
        );
        socket.emit('message:read', { conversationId });
      } else {
        setConversations((prev) =>
          prev.map((c) =>
            c._id === conversationId
              ? { ...c, lastMessage: message, unreadCount: (c.unreadCount || 0) + 1 }
              : c
          )
        );
      }
    };

    const onTypingStart = ({ conversationId, userId, userName }) => {
      if (conversationId === activeConv?._id && userId !== user?.id) {
        setTypingUsers((prev) => ({ ...prev, [userId]: userName }));
      }
    };

    const onTypingStop = ({ conversationId, userId }) => {
      if (conversationId === activeConv?._id) {
        setTypingUsers((prev) => {
          const copy = { ...prev };
          delete copy[userId];
          return copy;
        });
      }
    };

    const onReadReceipt = ({ conversationId, userId, readAt }) => {
      if (conversationId === activeConv?._id) {
        setMessages((prev) =>
          prev.map((m) => ({
            ...m,
            readBy: m.readBy?.some((r) => r.user === userId)
              ? m.readBy
              : [...(m.readBy || []), { user: userId, readAt }],
          }))
        );
      }
    };

    const onUserStatus = ({ userId, isOnline }) => {
      setConversations((prev) =>
        prev.map((c) => ({
          ...c,
          participants: (c.participants || []).map((p) =>
            p._id === userId ? { ...p, isOnline } : p
          ),
        }))
      );
    };

    socket.on('message:new', onNewMessage);
    socket.on('typing:start', onTypingStart);
    socket.on('typing:stop', onTypingStop);
    socket.on('message:read', onReadReceipt);
    socket.on('user:status', onUserStatus);

    return () => {
      socket.off('message:new', onNewMessage);
      socket.off('typing:start', onTypingStart);
      socket.off('typing:stop', onTypingStop);
      socket.off('message:read', onReadReceipt);
      socket.off('user:status', onUserStatus);
    };
  }, [activeConv?._id, user?.id]);

  const handleTyping = (value) => {
    setText(value);
    const socket = getSocket();
    if (!socket || !activeConv) return;
    socket.emit('typing:start', { conversationId: activeConv._id });
    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
    typingTimeoutRef.current = setTimeout(() => {
      socket.emit('typing:stop', { conversationId: activeConv._id });
    }, 1200);
  };

  const handleSend = async (e) => {
    e.preventDefault();
    if (!text.trim() || !activeConv) return;
    const content = text;
    setText('');
    try {
      const res = await api.post(`/chat/conversations/${activeConv._id}/messages`, {
        content,
      });
      const sent = res.data.data;
      setMessages((prev) => (prev.some((m) => m._id === sent._id) ? prev : [...prev, sent]));
      loadConversations();
    } catch (err) {
      toast.error(getErrorMessage(err));
      setText(content);
    }
  };

  const handleCreateConversation = async (e) => {
    e.preventDefault();
    if (selectedUserIds.length === 0) {
      toast.error('Select at least one person');
      return;
    }
    try {
      const res = await api.post('/chat/conversations', {
        type: chatType,
        name: chatType === 'group' ? groupName || 'Group Chat' : undefined,
        participantIds: selectedUserIds,
      });
      setNewChatOpen(false);
      setSelectedUserIds([]);
      setGroupName('');
      await loadConversations();
      selectConversation(res.data.data);
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  const getConversationDisplay = (conv) => {
    if (conv.type === 'direct') {
      const other = (conv.participants || []).find((p) => p._id !== user?.id);
      return {
        title: other?.name || 'Direct Message',
        subtitle: other?.isOnline ? 'Online' : 'Offline',
        other,
      };
    }
    return {
      title: conv.name || conv.project?.name || conv.team?.name || 'Channel',
      subtitle: `${conv.participants?.length || 0} members • ${conv.type}`,
      other: null,
    };
  };

  const activeTyping = Object.values(typingUsers);

  return (
    <div className="ts-card h-[calc(100vh-8rem)] flex overflow-hidden">
      {/* Sidebar Conversations */}
      <div className="w-72 sm:w-80 border-r border-slate-200 dark:border-slate-800 flex flex-col shrink-0">
        <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <h2 className="font-semibold">Messages</h2>
          <button
            type="button"
            onClick={() => setNewChatOpen(true)}
            className="p-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white"
            title="New Conversation"
          >
            <MessageSquarePlus className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-slate-200/60 dark:divide-slate-800/60">
          {conversations.length === 0 ? (
            <p className="p-6 text-xs text-slate-500 text-center">
              No conversations yet. Start a direct message or create a team/project.
            </p>
          ) : (
            conversations.map((conv) => {
              const meta = getConversationDisplay(conv);
              const isSelected = activeConv?._id === conv._id;
              return (
                <button
                  key={conv._id}
                  type="button"
                  onClick={() => selectConversation(conv)}
                  className={`w-full p-3.5 text-left flex items-center gap-3 transition ${
                    isSelected
                      ? 'bg-indigo-500/10'
                      : 'hover:bg-slate-100 dark:hover:bg-slate-800/50'
                  }`}
                >
                  {meta.other ? (
                    <Avatar user={meta.other} size="sm" showStatus />
                  ) : (
                    <div className="w-8 h-8 rounded-full bg-indigo-500/15 text-indigo-500 flex items-center justify-center shrink-0">
                      {conv.type === 'group' ? (
                        <Users className="w-4 h-4" />
                      ) : (
                        <Hash className="w-4 h-4" />
                      )}
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-medium truncate">{meta.title}</p>
                      {conv.unreadCount > 0 && (
                        <span className="px-1.5 py-0.5 text-[10px] font-bold rounded-full bg-indigo-600 text-white">
                          {conv.unreadCount}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-500 truncate">
                      {conv.lastMessage?.content || meta.subtitle}
                    </p>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>

      {/* Chat Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {!activeConv ? (
          <div className="flex-1 flex items-center justify-center text-sm text-slate-500">
            Select a conversation or start a new chat.
          </div>
        ) : (
          <>
            <div className="h-16 px-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div>
                <h3 className="font-semibold text-sm">
                  {getConversationDisplay(activeConv).title}
                </h3>
                <p className="text-xs text-slate-500">
                  {getConversationDisplay(activeConv).subtitle}
                </p>
              </div>
              <Badge tone="indigo">{activeConv.type}</Badge>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-3">
              {messages.map((msg) => {
                const isMine = msg.sender?._id === user?.id || msg.sender?._id === user?._id;
                const readCount = (msg.readBy || []).length;
                return (
                  <div
                    key={msg._id}
                    className={`flex gap-2.5 ${isMine ? 'justify-end' : 'justify-start'}`}
                  >
                    {!isMine && <Avatar user={msg.sender} size="xs" className="mt-1" />}
                    <div
                      className={`max-w-[70%] rounded-2xl px-4 py-2.5 text-sm ${
                        isMine
                          ? 'bg-indigo-600 text-white rounded-br-xs'
                          : 'ts-surface-muted rounded-bl-xs'
                      }`}
                    >
                      {!isMine && (
                        <p className="text-[11px] font-semibold text-indigo-400 mb-0.5">
                          {msg.sender?.name}
                        </p>
                      )}
                      <p className="whitespace-pre-wrap break-words">{msg.content}</p>
                      <div
                        className={`flex items-center justify-end gap-1 mt-1 text-[10px] ${
                          isMine ? 'text-indigo-200' : 'text-slate-400'
                        }`}
                      >
                        <span>
                          {new Date(msg.createdAt).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                        {isMine && (
                          <CheckCheck
                            className={`w-3 h-3 ${readCount > 1 ? 'text-emerald-300' : ''}`}
                          />
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
              <div ref={messagesEndRef} />
            </div>

            {activeTyping.length > 0 && (
              <div className="px-5 py-1 text-xs text-indigo-400 italic">
                {activeTyping.join(', ')} typing...
              </div>
            )}

            <form
              onSubmit={handleSend}
              className="p-4 border-t border-slate-200 dark:border-slate-800 flex gap-2"
            >
              <input
                type="text"
                value={text}
                onChange={(e) => handleTyping(e.target.value)}
                placeholder="Write a message..."
                className="flex-1 px-4 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-slate-800 bg-transparent focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
              />
              <button
                type="submit"
                className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white flex items-center gap-1.5 text-sm font-medium"
              >
                <Send className="w-4 h-4" /> Send
              </button>
            </form>
          </>
        )}
      </div>

      {/* New Conversation Modal */}
      <Modal
        isOpen={newChatOpen}
        onClose={() => setNewChatOpen(false)}
        title="Start Conversation"
      >
        <form onSubmit={handleCreateConversation} className="space-y-4">
          <div className="flex gap-2">
            {['direct', 'group'].map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => {
                  setChatType(t);
                  setSelectedUserIds([]);
                }}
                className={`flex-1 py-2 rounded-xl text-sm font-medium border capitalize ${
                  chatType === t
                    ? 'bg-indigo-600 text-white border-indigo-600'
                    : 'border-slate-300 dark:border-slate-700'
                }`}
              >
                {t} Message
              </button>
            ))}
          </div>

          {chatType === 'group' && (
            <div>
              <label className="block text-xs font-medium mb-1">Group Name</label>
              <input
                type="text"
                required
                value={groupName}
                onChange={(e) => setGroupName(e.target.value)}
                placeholder="e.g. Frontend Sync"
                className="w-full px-3 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent"
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-medium mb-1.5">
              Select {chatType === 'direct' ? 'Recipient' : 'Participants'}
            </label>
            <div className="max-h-56 overflow-y-auto space-y-1.5">
              {users.map((u) => {
                const selected = selectedUserIds.includes(u._id);
                return (
                  <button
                    key={u._id}
                    type="button"
                    onClick={() => {
                      if (chatType === 'direct') {
                        setSelectedUserIds([u._id]);
                      } else {
                        setSelectedUserIds((prev) =>
                          selected ? prev.filter((id) => id !== u._id) : [...prev, u._id]
                        );
                      }
                    }}
                    className={`w-full p-2.5 rounded-xl flex items-center justify-between text-left border ${
                      selected
                        ? 'border-indigo-500 bg-indigo-500/10'
                        : 'border-slate-200 dark:border-slate-800'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <Avatar user={u} size="xs" showStatus />
                      <div>
                        <p className="text-sm font-medium">{u.name}</p>
                        <p className="text-xs text-slate-500">{u.email}</p>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setNewChatOpen(false)}
              className="px-4 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 text-sm rounded-xl bg-indigo-600 text-white font-medium"
            >
              Start Chat
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

export default Chat;
