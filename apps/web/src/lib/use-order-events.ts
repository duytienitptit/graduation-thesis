'use client';

import { useEffect } from 'react';
import { onSocket } from '@/lib/socket';

/** Refresh on updates and reconnect, so a missed notification cannot leave an old status. */
export function useOrderEvents(reload: () => void, enabled = true, event = 'order.changed') {
  useEffect(() => {
    if (!enabled) return;
    return onSocket({ connect: () => reload(), [event]: () => reload() });
  }, [reload, enabled, event]);
}
