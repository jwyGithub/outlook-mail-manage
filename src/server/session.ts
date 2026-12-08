import { createServerFn } from '@tanstack/react-start';
import { getRequest } from '@tanstack/react-start/server';

import { auth } from '#/lib/auth';

export interface SessionUser {
    id: string;
    name: string;
    username: string | null;
    email: string;
}

/**
 * Server function used by route guards to read the current session.
 * Returns the authenticated user, or `null` when signed out.
 */
export const fetchSession = createServerFn({ method: 'GET' }).handler(async (): Promise<{ user: SessionUser } | null> => {
    const request = getRequest();
    const data = await auth.api.getSession({ headers: request.headers });
    if (!data?.user) return null;
    return {
        user: {
            id: data.user.id,
            name: data.user.name,
            username: (data.user as { username?: string | null }).username ?? null,
            email: data.user.email
        }
    };
});
