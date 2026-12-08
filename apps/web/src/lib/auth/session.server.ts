import 'server-only';
import { cache } from 'react';
import { unstable_noStore as noStore } from 'next/cache';
import { cookies } from 'next/headers';
import type { AuthSession } from '@auction/shared';
import { getServerEnv } from '../env';
import { apiFetchServer } from '../api/server';

/**
 * Reads the current session from the api using the explicit auth cookie.
 * Returns `null` when unauthenticated. Wrapped in `react/cache` so multiple
 * server components in the same render share one network round-trip.
 *
 * Marked `noStore()` so session-backed renders are never statically cached.
 */
export const getServerSession = cache(async (): Promise<AuthSession | null> => {
  noStore();
  try {
    const env = getServerEnv();
    const cookieStore = await cookies();
    if (!cookieStore.get(env.COOKIE_ACCESS_NAME)?.value) {
      return null;
    }
    return await apiFetchServer<AuthSession>('/auth/me');
  } catch {
    // If unauthenticated (401 ApiError) or backend is cold-starting / offline (TransportError),
    // safely treat as unauthenticated rather than crashing the entire root layout.
    return null;
  }
});
