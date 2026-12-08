import { createFileRoute } from '@tanstack/react-router';
import { asc, count, like } from 'drizzle-orm';

import { db } from '#/db';
import { platforms } from '#/db/schema';
import { authenticateBearer, unauthorizedResponse } from '#/lib/api-auth';
import { errorJson, json, parseListParams } from '#/lib/api-response';
import { toApiPlatform } from '#/lib/serializers';
import { platformCreateSchema } from '#/lib/validators';

/**
 * Public Open API for platforms, authenticated with a Bearer API key.
 *
 *   GET  /api/v1/platforms?page=1&pageSize=10&search=ray  -> paginated list
 *   POST /api/v1/platforms   { platformName }             -> create
 */
export const Route = createFileRoute('/api/v1/platforms')({
    server: {
        handlers: {
            GET: async ({ request }) => {
                const key = await authenticateBearer(request);
                if (!key) return unauthorizedResponse();

                const { page, pageSize, search } = parseListParams(new URL(request.url));
                const where = search ? like(platforms.platformName, `%${search}%`) : undefined;

                const [{ value: total }] = await db.select({ value: count() }).from(platforms).where(where);

                const rows = await db
                    .select()
                    .from(platforms)
                    .where(where)
                    .orderBy(asc(platforms.platformId))
                    .limit(pageSize)
                    .offset((page - 1) * pageSize);

                return json({
                    data: rows.map(toApiPlatform),
                    page,
                    pageSize,
                    total,
                    totalPages: Math.max(1, Math.ceil(total / pageSize))
                });
            },

            POST: async ({ request }) => {
                const key = await authenticateBearer(request);
                if (!key) return unauthorizedResponse();

                let body: unknown;
                try {
                    body = await request.json();
                } catch {
                    return errorJson(400, 'Bad Request', 'Invalid JSON body.');
                }

                const parsed = platformCreateSchema.safeParse(body);
                if (!parsed.success) {
                    return errorJson(422, 'Validation Error', parsed.error.issues.map(i => i.message).join('; '));
                }

                try {
                    const [row] = await db.insert(platforms).values({ platformName: parsed.data.platformName }).returning();
                    return json({ data: toApiPlatform(row) }, { status: 201 });
                } catch (err) {
                    if (String(err).includes('UNIQUE')) {
                        return errorJson(409, 'Conflict', 'A platform with this name already exists.');
                    }
                    throw err;
                }
            }
        }
    }
});
