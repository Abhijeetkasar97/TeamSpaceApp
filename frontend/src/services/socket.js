import { io } from 'socket.io-client';

let socketInstance = null;

export const connectSocket = (token) => {
  if (!token) return null;
  if (socketInstance?.connected) return socketInstance;

  const socketUrl = import.meta.env.VITE_SOCKET_URL || undefined;
  socketInstance = io(socketUrl, {
    auth: { token },
    withCredentials: true,
    transports: ['websocket', 'polling'],
  });

  return socketInstance;
};

export const getSocket = () => socketInstance;

export const disconnectSocket = () => {
  if (socketInstance) {
    socketInstance.disconnect();
    socketInstance = null;
  }
};
