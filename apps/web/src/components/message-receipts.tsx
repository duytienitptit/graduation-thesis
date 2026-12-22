'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  markMessagesReceived,
  listConversations,
  type Conversation,
  type TaskMessage,
} from '@/lib/api';
import { useApp } from '@/lib/app-context';
import { onSocket } from '@/lib/socket';

interface Inbox {
  threads: Conversation[] | null;
  error: boolean;
  refresh: () => void;
}
const InboxContext = createContext<Inbox>({ threads: null, error: false, refresh: () => {} });
export const useInbox = () => useContext(InboxContext);

/** Receipts and inbox updates for the signed-in account, on every page. */
export function MessageReceipts({ children }: { children: ReactNode }) {
  const { user } = useApp();
  const userId = user?.id;
  const customer = user?.role === 'CUSTOMER';
  const chats = customer || user?.role === 'DESIGNER';
  const [inbox, setInbox] = useState<{ owner: string; threads: Conversation[] } | null>(null);
  const threads = inbox && inbox.owner === userId ? inbox.threads : null;
  const [error, setError] = useState(false);
  const latest = useRef(0);
  const refresh = useCallback(() => {
    if (!customer || !userId) return;
    const version = ++latest.current;
    void listConversations().then(
      (rows) => {
        if (version !== latest.current) return;
        setInbox({ owner: userId, threads: rows });
        setError(false);
      },
      () => {
        if (version === latest.current) setError(true);
      },
    );
  }, [customer, userId]);
  useEffect(() => {
    if (!userId || !chats) return;
    refresh();
    const received = () => void markMessagesReceived().catch(() => undefined);
    let connected = false;
    const stop = onSocket({
      connect: () => {
        received();
        // Not the first time: the list may have missed something while offline.
        if (connected) refresh();
        connected = true;
      },
      'task.message': (message: TaskMessage) => {
        if (message.senderId !== userId) received();
        refresh();
      },
      'design.task': refresh,
      'task.receipt': refresh,
    });
    window.addEventListener('pageshow', refresh);
    window.addEventListener('focus', refresh);
    return () => {
      latest.current++;
      window.removeEventListener('pageshow', refresh);
      window.removeEventListener('focus', refresh);
      stop();
    };
  }, [userId, chats, refresh]);
  return (
    <InboxContext.Provider value={{ threads, error, refresh }}>{children}</InboxContext.Provider>
  );
}
