import { io } from 'socket.io-client';
import type { AppNotification, ProgramChatMessage, TripMessage } from './types';

const apiBase = import.meta.env.VITE_API_URL || import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000/api/v1';
const socketUrl = import.meta.env.VITE_SOCKET_URL || new URL(apiBase).origin;

export function subscribeToNotifications(onNotification: (notification: AppNotification) => void) {
  const token = localStorage.getItem('gocity_access_token');
  if (!token) return () => {};
  const socket = io(`${socketUrl}/notifications`, { auth: { token }, transports: ['websocket', 'polling'] });
  socket.on('notification:new', onNotification);
  return () => socket.disconnect();
}

/** Subscribes only after the server confirms the signed-in user belongs to the trip. */
export function subscribeToTripChat(tripId: string | number, onMessage: (message: TripMessage) => void) {
  const token = localStorage.getItem('gocity_access_token');
  if (!token) return () => {};
  const socket = io(`${socketUrl}/trips`, { auth: { token }, transports: ['websocket', 'polling'] });
  socket.on('connect', () => socket.emit('trip:join', { tripId: Number(tripId) }));
  socket.on('trip:message', onMessage);
  return () => socket.disconnect();
}

export interface ProgramChatHandlers {
  onMessage?: (message: ProgramChatMessage) => void;
  onDeleted?: (event: { programId: number; id: number }) => void;
  /** The user left the program (or was refused) and no longer receives its messages. */
  onRemoved?: (programId: number) => void;
  onStatus?: (connected: boolean) => void;
}

/**
 * Live group chat for one or more programs. socket.io reconnects by itself; the rooms are joined
 * again on every (re)connect, and the server only admits members of each program.
 */
export function subscribeToProgramChats(programIds: number[], handlers: ProgramChatHandlers) {
  const token = localStorage.getItem('gocity_access_token');
  if (!token || !programIds.length) return () => {};
  const socket = io(`${socketUrl}/programs`, { auth: { token }, transports: ['websocket', 'polling'] });
  socket.on('connect', () => {
    handlers.onStatus?.(true);
    programIds.forEach((programId) => socket.emit('program:join', { programId }, (ack?: { ok: boolean }) => { if (ack && !ack.ok) handlers.onRemoved?.(programId); }));
  });
  socket.on('disconnect', () => handlers.onStatus?.(false));
  socket.on('connect_error', () => handlers.onStatus?.(false));
  socket.on('program:message', (message: ProgramChatMessage) => handlers.onMessage?.(message));
  socket.on('program:message-deleted', (event: { programId: number; id: number }) => handlers.onDeleted?.(event));
  socket.on('program:removed', (event: { programId: number }) => handlers.onRemoved?.(event.programId));
  return () => { socket.disconnect(); };
}
