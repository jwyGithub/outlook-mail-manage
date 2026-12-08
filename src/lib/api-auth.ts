import { and, eq } from 'drizzle-orm';

import { db } from '#/db';
import { apiKeys } from '#/db/schema';
import { sha256Hex } from '#/lib/crypto';

import type { ApiKey } from '#/db/schema';

/**
 * Validate the `Authorization: Bearer <token>` header of an incoming Open API
 * request against the stored API keys. Returns the matching key row when valid,
 * or `null` otherwise. Updates `last_used_at` as a best-effort side effect.
 */
export async function authenticateBearer(request: Request): Promise<ApiKey | null> {
    const header = request.headers.get('authorization') ?? request.headers.get('Authorization');
    if (!header) return null;

    const match = /^Bearer\s+(.+)$/i.exec(header.trim());
    if (!match) return null;

    const token = match[1].trim();
    if (!token) return null;

    const keyHash = await sha256Hex(token);
    const rows = await db
        .select()
        .from(apiKeys)
        .where(and(eq(apiKeys.keyHash, keyHash), eq(apiKeys.enabled, true)))
        .limit(1);

    const key = rows[0];
    if (!key) return null;

    await db.update(apiKeys).set({ lastUsedAt: new Date() }).where(eq(apiKeys.apiKeyId, key.apiKeyId));

    return key;
}

/** JSON 401 response for unauthenticated Open API requests. */
export function unauthorizedResponse(): Response {
    return new Response(JSON.stringify({ error: 'Unauthorized', message: 'A valid Bearer token is required.' }), {
        status: 401,
        headers: { 'content-type': 'application/json' }
    });
}
