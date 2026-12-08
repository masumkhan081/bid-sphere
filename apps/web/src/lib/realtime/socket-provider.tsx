'use client';

import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { io, type Socket } from 'socket.io-client';
import { apiFetch } from '../api/client';
import { useSession } from '../auth/use-session';
import { clientEnv } from '../env';
import { qk } from '../query/keys';
import { registerEventReconcilers } from './event-reconcilers';
import { SocketContext } from './socket-context';

/**
 * Single Socket.IO connection per browser session. Connects directly to the
 * API's WebSocket server (`NEXT_PUBLIC_SOCKET_URL`).
 *
 * When authenticated, fetches a short-lived socket-specific token from the
 * same-origin `/api/auth/socket-token` endpoint and passes it in `auth: { token }`,
 * enabling cross-origin user notification rooms without exposing HTTP cookies.
 */
export function SocketProvider({ children }: { children: React.ReactNode }) {
  const queryClient = useQueryClient();
  const session = useSession();
  const userId = session.data?.user.id ?? null;
  const [socket, setSocket] = useState<Socket | null>(null);

  useEffect(() => {
    const socketUrl =
      clientEnv.NEXT_PUBLIC_SOCKET_URL ??
      (clientEnv.NEXT_PUBLIC_API_URL.startsWith('http')
        ? clientEnv.NEXT_PUBLIC_API_URL
        : clientEnv.NEXT_PUBLIC_WEB_URL);

    const sock = io(socketUrl, {
      withCredentials: true,
      transports: ['websocket', 'polling'],
      reconnectionDelay: 500,
      reconnectionDelayMax: 5_000,
      auth: (cb) => {
        if (!userId) {
          cb({});
          return;
        }
        apiFetch<{ token: string }>('/auth/socket-token')
          .then((res) => cb({ token: res.token }))
          .catch(() => cb({}));
      },
    });

    let hadDisconnect = false;
    sock.on('disconnect', () => {
      hadDisconnect = true;
    });
    sock.on('connect', () => {
      if (hadDisconnect) {
        // Backfill missed events.
        queryClient.invalidateQueries({ queryKey: qk.auctions.all() });
        queryClient.invalidateQueries({ queryKey: qk.notifications.all() });
        hadDisconnect = false;
      }
    });

    registerEventReconcilers(sock, queryClient);
    setSocket(sock);

    return () => {
      sock.disconnect();
      setSocket(null);
    };
  }, [queryClient, userId]);

  return <SocketContext.Provider value={socket}>{children}</SocketContext.Provider>;
}
