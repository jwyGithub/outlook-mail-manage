import { createFileRoute } from '@tanstack/react-router';
import { eq } from 'drizzle-orm';

import { db } from '#/db';
import { platforms } from '#/db/schema';
import { authenticateBearer, unauthorizedResponse } from '#/lib/api-auth';
import { errorJson, json } from '#/lib/api-response';
import { toApiPlatform } from '#/lib/serializers';
import { platformUpdateSchema } from '#/lib/validators';

/**
 * Public Open API for a single platform, authenticated with a Bearer key.
 *
 *   GET    /api/v1/platforms/:platformId   -> fetch one
 *   PATCH  /api/v1/platforms/:platformId   -> update (platformName)
 *   DELETE /api/v1/platforms/:platformId   -> delete
 */
export const Route = createFileRoute('/api/v1/platforms/$platformId')({
    server: {
        handlers: {
            GET: async ({ request, params }) => {
                const key = await authenticateBearer(request);
                if (!key) return unauthorizedResponse();

                const platformId = parseId(params.platformId);
                if (platformId == null) return errorJson(400, 'Bad Request', 'Invalid platform id.');

                const [row] = await db.select().from(platforms).where(eq(platforms.platformId, platformId)).limit(1);
                if (!row) return errorJson(404, 'Not Found', 'Platform not found.');

                return json({ data: toApiPlatform(row) });
            },

            PATCH: async ({ request, params }) => {
                const key = await authenticateBearer(request);
                if (!key) return unauthorizedResponse();

                const platformId = parseId(params.platformId);
                if (platformId == null) return errorJson(400, 'Bad Request', 'Invalid platform id.');

                let body: unknown;
                try {
                    body = await request.json();
                } catch {
                    return errorJson(400, 'Bad Request', 'Invalid JSON body.');
                }
                if (typeof body !== 'object' || body === null || Array.isArray(body)) {
                    return errorJson(422, 'Validation Error', 'Expected a JSON object.');
                }

                const parsed = platformUpdateSchema.safeParse({
                    ...(body as Record<string, unknown>),
                    platformId
                });
                if (!parsed.success) {
                    return errorJson(422, 'Validation Error', parsed.error.issues.map(i => i.message).join('; '));
                }

                try {
                    const [row] = await db
                        .update(platforms)
                        .set({ platformName: parsed.data.platformName })
                        .where(eq(platforms.platformId, platformId))
                        .returning();
                    if (!row) return errorJson(404, 'Not Found', 'Platform not found.');
                    return json({ data: toApiPlatform(row) });
                } catch (err) {
                    if (String(err).includes('UNIQUE')) {
                        return errorJson(409, 'Conflict', 'A platform with this name already exists.');
                    }
                    throw err;
                }
            },

            DELETE: async ({ request, params }) => {
                const key = await authenticateBearer(request);
                if (!key) return unauthorizedResponse();

                const platformId = parseId(params.platformId);
                if (platformId == null) return errorJson(400, 'Bad Request', 'Invalid platform id.');

                const [row] = await db.delete(platforms).where(eq(platforms.platformId, platformId)).returning();
                if (!row) return errorJson(404, 'Not Found', 'Platform not found.');
                return json({ data: { ok: true } });
            }
        }
    }
});

/** Parse a positive-integer path param, or `null` when invalid. */
function parseId(raw: string): number | null {
    const n = Number(raw);
    return Number.isInteger(n) && n > 0 ? n : null;
}
