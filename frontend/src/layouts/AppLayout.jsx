import React, { useEffect } from 'react';
import { Outlet } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import toast from 'react-hot-toast';
import Sidebar from '../components/Sidebar';
import Navbar from '../components/Navbar';
import { connectSocket, disconnectSocket } from '../services/socket';
import { fetchNotifications, pushNotification } from '../redux/slices/notificationSlice';
import {
  removeTaskFromSocket,
  upsertTaskFromSocket,
} from '../redux/slices/taskSlice';

const AppLayout = () => {
  const dispatch = useDispatch();
  const { user, accessToken } = useSelector((state) => state.auth);

  useEffect(() => {
    if (!user || !accessToken) return undefined;

    dispatch(fetchNotifications());
    const socket = connectSocket(accessToken);

    if (!socket) return undefined;

    const onNotification = (notification) => {
      dispatch(pushNotification(notification));
      toast(notification.title, { icon: '🔔' });
    };

    const onTaskUpsert = (task) => {
      dispatch(upsertTaskFromSocket(task));
    };

    const onTaskDelete = ({ _id }) => {
      dispatch(removeTaskFromSocket(_id));
    };

    socket.on('notification:new', onNotification);
    socket.on('task:created', onTaskUpsert);
    socket.on('task:updated', onTaskUpsert);
    socket.on('task:moved', onTaskUpsert);
    socket.on('task:deleted', onTaskDelete);

    return () => {
      socket.off('notification:new', onNotification);
      socket.off('task:created', onTaskUpsert);
      socket.off('task:updated', onTaskUpsert);
      socket.off('task:moved', onTaskUpsert);
      socket.off('task:deleted', onTaskDelete);
      disconnectSocket();
    };
  }, [user, accessToken, dispatch]);

  return (
    <div className="min-h-screen flex bg-[var(--ts-bg)] text-[var(--ts-text)]">
      <Sidebar />
      <div className="flex-1 flex flex-col min-w-0">
        <Navbar />
        <main className="flex-1 p-4 lg:p-6 max-w-[1600px] w-full mx-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
};

export default AppLayout;
