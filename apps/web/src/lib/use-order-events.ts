'use client';

import { useEffect } from 'react';
import { io } from 'socket.io-client';
import { apiUrl } from '@/lib/api';

/** Refresh on updates and reconnect, so a missed notification cannot leave an old status. */
export function useOrderEvents(reload: () => void, enabled = true) {
  useEffect(() => {
    if (!enabled) return;
    const socket = io(apiUrl, { withCredentials: true });
    socket.on('order.changed', reload);
    socket.on('connect', reload);
    return () => { socket.disconnect(); };
  }, [reload, enabled]);
}
