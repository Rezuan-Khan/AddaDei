import { io, type Socket } from 'socket.io-client';
import type { ClientToServerEvents, ServerToClientEvents } from '@/shared/chat-types';

export type ChatSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

let socketInstance: ChatSocket | null = null;

export function getChatSocket(): ChatSocket {
  if (!socketInstance) {
    socketInstance = io({
      path: '/socket.io',
      autoConnect: false,
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 600,
      reconnectionDelayMax: 5000,
      timeout: 15000,
      transports: ['websocket', 'polling'],
    });
  }
  return socketInstance;
}
