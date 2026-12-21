'use client';

import { useEffect } from 'react';
import { io } from 'socket.io-client';
import { socketUrl } from '@/lib/api';

/** Refresh on updates and reconnect, so a missed notification cannot leave an old status. */
export function useOrderEvents(reload: () => void, enabled = true, event = 'order.changed') {
  useEffect(() => {
    if (!enabled) return;
    const socket = io(socketUrl, { withCredentials: true });
    socket.on(event, reload);
    socket.on('connect', reload);
    return () => {
      socket.disconnect();
    };
  }, [reload, enabled, event]);
}
