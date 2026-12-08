import { createFileRoute } from '@tanstack/react-router';
import { and, asc, count, like, sql } from 'drizzle-orm';

import { db } from '#/db';
import { emails, platforms } from '#/db/schema';
import { authenticateBearer, unauthorizedResponse } from '#/lib/api-auth';
import { errorJson, json, parseListParams } from '#/lib/api-response';
import { toApiEmail } from '#/lib/serializers';
import { emailCreateSchema } from '#/lib/validators';
import { recomputeBindCounts } from '#/server/platforms';

/**
 * Public Open API for email accounts, authenticated with a Bearer API key.
 *
 *   GET  /api/v1/emails?page=1&pageSize=10&search=foo&unboundPlatformId=3   -> paginated list
 *   POST /api/v1/emails   { email, password?, ... }     -> create
 */
export const Route = createFileRoute('/api/v1/emails')({
    server: {
        handlers: {
            GET: async ({ request }) => {
                const key = await authenticateBearer(request);
                if (!key) return unauthorizedResponse();

                const url = new URL(request.url);
                const { page, pageSize, search } = parseListParams(url);

                // Optional filter: only emails NOT bound to this platform (flag != 1 or key missing).
                const rawUnbound = url.searchParams.get('unboundPlatformId');
                let unboundId: number | null = null;
                if (rawUnbound !== null) {
                    unboundId = Number(rawUnbound);
                    if (!Number.isInteger(unboundId) || unboundId < 1) {
                        return errorJson(400, 'Bad Request', 'Invalid unboundPlatformId.');
                    }
                }

                const where = and(
                    search ? like(emails.email, `%${search}%`) : undefined,
                    unboundId !== null ? sql`coalesce(json_extract(${emails.platformConfig}, ${`$."${unboundId}"`}), 0) != 1` : undefined
                );

                const [{ value: total }] = await db.select({ value: count() }).from(emails).where(where);

                const rows = await db
                    .select()
                    .from(emails)
                    .where(where)
                    .orderBy(asc(emails.emailId))
                    .limit(pageSize)
                    .offset((page - 1) * pageSize);

                return json({
                    data: rows.map(toApiEmail),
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

                const parsed = emailCreateSchema.safeParse(body);
                if (!parsed.success) {
                    return errorJson(422, 'Validation Error', parsed.error.issues.map(i => i.message).join('; '));
                }

                // Build the default config for every known platform, then merge flags.
                const plats = await db.select({ platformId: platforms.platformId }).from(platforms);
                const config: Record<string, number> = {};
                for (const p of plats) config[String(p.platformId)] = 0;
                if (parsed.data.platformConfig) {
                    for (const [pid, v] of Object.entries(parsed.data.platformConfig)) {
                        if (pid in config) config[pid] = v === 1 ? 1 : 0;
                    }
                }

                try {
                    const [row] = await db
                        .insert(emails)
                        .values({
                            email: parsed.data.email,
                            password: parsed.data.password ?? null,
                            clientId: parsed.data.clientId ?? null,
                            secondaryEmail: parsed.data.secondaryEmail ?? null,
                            refreshToken: parsed.data.refreshToken ?? null,
                            accessToken: parsed.data.accessToken ?? null,
                            expireAt: parsed.data.expireAt != null ? new Date(parsed.data.expireAt) : null,
                            platformConfig: JSON.stringify(config)
                        })
                        .returning();
                    await recomputeBindCounts();
                    return json({ data: toApiEmail(row) }, { status: 201 });
                } catch (err) {
                    if (String(err).includes('UNIQUE')) {
                        return errorJson(409, 'Conflict', 'An email with this address already exists.');
                    }
                    throw err;
                }
            }
        }
    }
});
