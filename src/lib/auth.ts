import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { tanstackStartCookies } from 'better-auth/tanstack-start';
import { username } from 'better-auth/plugins';

import { db } from '#/db';
import { account, session, user, verification } from '#/db/schema';

/**
 * Built lazily for the same reason as the db client: `process.env`
 * (BETTER_AUTH_SECRET / BETTER_AUTH_URL) is only populated inside a request
 * context on Cloudflare Workers, not at top-level module evaluation. Deferring
 * construction to first use keeps the `import { auth }` call sites unchanged.
 */
function createAuth() {
    return betterAuth({
        baseURL: process.env.BETTER_AUTH_URL,
        secret: process.env.BETTER_AUTH_SECRET,
        database: drizzleAdapter(db, {
            provider: 'sqlite',
            schema: { user, session, account, verification }
        }),
        emailAndPassword: {
            enabled: true
        },
        plugins: [username(), tanstackStartCookies()]
    });
}

type Auth = ReturnType<typeof createAuth>;

let instance: Auth | undefined;
function getAuth(): Auth {
    if (!instance) instance = createAuth();
    return instance;
}

export const auth = new Proxy({} as Auth, {
    get(_target, prop, receiver) {
        const real = getAuth();
        const value = Reflect.get(real as object, prop, receiver);
        return typeof value === 'function' ? value.bind(real) : value;
    }
});
