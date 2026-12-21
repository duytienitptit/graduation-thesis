'use client';

import { useEffect } from 'react';
import { io } from 'socket.io-client';
import { socketUrl, markMessagesReceived, type TaskMessage } from '@/lib/api';
import { useApp } from '@/lib/app-context';

/**
 * On every page of a customer or designer: tells the API that messages sent to them have
 * arrived, so the writer sees "Đã nhận" before the chat itself is opened.
 */
export function MessageReceipts() {
  const { user } = useApp();
  const userId = user?.id;
  const chats = user?.role === 'CUSTOMER' || user?.role === 'DESIGNER';

  useEffect(() => {
    if (!userId || !chats) return;
    // A receipt that fails is sent again with the next message or connection.
    const received = () => void markMessagesReceived().catch(() => undefined);
    const socket = io(socketUrl, { withCredentials: true });
    // Also covers what was sent while this person was away.
    socket.on('connect', received);
    socket.on('task.message', (message: TaskMessage) => {
      if (message.senderId !== userId) received();
    });
    return () => {
      socket.disconnect();
    };
  }, [userId, chats]);

  return null;
}
