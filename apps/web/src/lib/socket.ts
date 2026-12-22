import { io, type Socket } from 'socket.io-client';
import { socketUrl } from '@/lib/api';

let socket: Socket | null = null;
let listeners = 0;

/** The connection is open, so `onSocket` will run `connect` at once and nothing need load before it. */
export const socketOpen = () => !!socket?.connected;

/**
 * Listens on the tab's one connection to the API, opened by the first listener and closed by the
 * last. `connect` also runs at once when the connection is already open, so each listener can use
 * it to load what it may have missed.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- each event has its own payload
export function onSocket(handlers: Record<string, (payload: any) => void>): () => void {
  const shared = (socket ??= io(socketUrl, { withCredentials: true }));
  listeners++;
  for (const [event, handler] of Object.entries(handlers)) shared.on(event, handler);
  if (shared.connected) handlers.connect?.(undefined);
  // Refused or ended by the API, for example before the login: it does not try again by itself.
  else if (!shared.active) shared.connect();

  return () => {
    for (const [event, handler] of Object.entries(handlers)) shared.off(event, handler);
    if (--listeners > 0) return;
    shared.disconnect();
    socket = null;
  };
}
