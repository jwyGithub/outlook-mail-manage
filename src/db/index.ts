import { createClient } from '@libsql/client';
import { drizzle } from 'drizzle-orm/libsql';

import * as schema from './schema';

/**
 * Cloudflare Workers only populate `process.env` inside a request context, not
 * during top-level module evaluation. Creating the libSQL client at import time
 * therefore read an empty `process.env.TURSO_URL` and threw on boot. We defer
 * creation to first use (request time) via a lazy proxy, so `process.env` is
 * populated by then. The `import { db } from '#/db'` call sites are unchanged.
 */
function createDb() {
    const url = process.env.TURSO_URL;
    const authToken = process.env.TURSO_AUTH_TOKEN;

    if (!url) {
        throw new Error('TURSO_URL is not set. Add it to .dev.vars (local) or as a Worker secret (production).');
    }

    const client = createClient({ url, authToken });
    return drizzle({ client, schema });
}

export type DB = ReturnType<typeof createDb>;

let instance: DB | undefined;
function getDb(): DB {
    if (!instance) instance = createDb();
    return instance;
}

export const db = new Proxy({} as DB, {
    get(_target, prop, receiver) {
        const real = getDb();
        const value = Reflect.get(real as object, prop, receiver);
        return typeof value === 'function' ? value.bind(real) : value;
    }
});
