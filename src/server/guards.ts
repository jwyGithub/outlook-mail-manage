import { getRequest } from '@tanstack/react-start/server';

import { auth } from '#/lib/auth';

/**
 * Guard for use *inside* server function handlers and server routes. Throws
 * when there is no authenticated session; returns the user id otherwise.
 *
 * Lives in its own module (not `session.ts`) because it references the
 * server-only `@tanstack/react-start/server` entry: keeping it out of any
 * module that client route files import avoids the client bundle pulling in
 * server-only code.
 */
export async function requireUserId(): Promise<string> {
    const request = getRequest();
    const data = await auth.api.getSession({ headers: request.headers });
    if (!data?.user) {
        throw new Error('UNAUTHORIZED');
    }
    return data.user.id;
}
