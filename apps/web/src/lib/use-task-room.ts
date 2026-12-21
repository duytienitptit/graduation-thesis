'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { io } from 'socket.io-client';
import {
  ApiError,
  socketUrl,
  getTask,
  getTaskMessages,
  TaskDetail,
  TaskMessage,
  TaskReceipt,
} from '@/lib/api';

/** A task and its chat, kept live over Socket.IO. */
export function useTaskRoom(taskId: string) {
  const [task, setTask] = useState<TaskDetail | null>(null);
  const [messages, setMessages] = useState<TaskMessage[]>([]);
  const [error, setError] = useState<ApiError | null>(null);
  // Kept apart from the messages: a receipt can come before its message, or while an older
  // list is still loading.
  const [receipts, setReceipts] = useState<Record<string, TaskReceipt['messages'][number]>>({});

  const reloadTask = useCallback(async () => {
    try {
      setTask(await getTask(taskId));
    } catch (e) {
      setError(e as ApiError);
    }
  }, [taskId]);

  const reload = useCallback(async () => {
    try {
      const [nextTask, nextMessages] = await Promise.all([
        getTask(taskId),
        getTaskMessages(taskId),
      ]);
      setTask(nextTask);
      setMessages(nextMessages);
    } catch (e) {
      setError(e as ApiError);
    }
  }, [taskId]);

  useEffect(() => {
    void reload();
    const socket = io(socketUrl, { withCredentials: true });
    // Reloading on connect also covers anything missed while offline.
    socket.on('connect', () => void reload());
    socket.on('task.message', (message: TaskMessage) => {
      if (message.taskId !== taskId) return;
      setMessages((current) =>
        current.some((known) => known.id === message.id) ? current : [...current, message],
      );
    });
    socket.on('task.receipt', (event: TaskReceipt) => {
      if (event.taskId !== taskId) return;
      setReceipts((current) => {
        const next = { ...current };
        for (const receipt of event.messages) {
          // "Received" must not undo a "seen" that came first.
          next[receipt.id] = {
            ...receipt,
            seenAt: receipt.seenAt ?? next[receipt.id]?.seenAt ?? null,
          };
        }
        return next;
      });
    });
    socket.on('design.task', (event: { taskId: string }) => {
      if (event.taskId === taskId) void reloadTask();
    });
    return () => {
      socket.disconnect();
    };
  }, [reload, reloadTask, taskId]);

  const withReceipts = useMemo(
    () =>
      messages.map((message) => ({
        ...message,
        receivedAt: message.receivedAt ?? receipts[message.id]?.receivedAt ?? null,
        seenAt: message.seenAt ?? receipts[message.id]?.seenAt ?? null,
      })),
    [messages, receipts],
  );

  return { task, messages: withReceipts, error, reloadTask };
}

export type TaskRoom = ReturnType<typeof useTaskRoom>;
