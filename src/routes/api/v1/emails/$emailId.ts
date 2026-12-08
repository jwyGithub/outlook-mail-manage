import { createFileRoute } from '@tanstack/react-router';
import { eq } from 'drizzle-orm';

import { db } from '#/db';
import { emails, platforms } from '#/db/schema';
import { authenticateBearer, unauthorizedResponse } from '#/lib/api-auth';
import { errorJson, json } from '#/lib/api-response';
import { toApiEmail } from '#/lib/serializers';
import { emailUpdateSchema } from '#/lib/validators';
import { recomputeBindCounts } from '#/server/platforms';

import type { Email } from '#/db/schema';

/**
 * Public Open API for a single email account, authenticated with a Bearer key.
 *
 *   GET    /api/v1/emails/:emailId   -> fetch one
 *   PATCH  /api/v1/emails/:emailId   -> partial update
 *   DELETE /api/v1/emails/:emailId   -> delete
 */
export const Route = createFileRoute('/api/v1/emails/$emailId')({
    server: {
        handlers: {
            GET: async ({ request, params }) => {
                const key = await authenticateBearer(request);
                if (!key) return unauthorizedResponse();

                const emailId = parseId(params.emailId);
                if (emailId == null) return errorJson(400, 'Bad Request', 'Invalid email id.');

                const [row] = await db.select().from(emails).where(eq(emails.emailId, emailId)).limit(1);
                if (!row) return errorJson(404, 'Not Found', 'Email not found.');

                return json({ data: toApiEmail(row) });
            },

            PATCH: async ({ request, params }) => {
                const key = await authenticateBearer(request);
                if (!key) return unauthorizedResponse();

                const emailId = parseId(params.emailId);
                if (emailId == null) return errorJson(400, 'Bad Request', 'Invalid email id.');

                let body: unknown;
                try {
                    body = await request.json();
                } catch {
                    return errorJson(400, 'Bad Request', 'Invalid JSON body.');
                }
                if (typeof body !== 'object' || body === null || Array.isArray(body)) {
                    return errorJson(422, 'Validation Error', 'Expected a JSON object.');
                }

                const parsed = emailUpdateSchema.safeParse({
                    ...(body as Record<string, unknown>),
                    emailId
                });
                if (!parsed.success) {
                    return errorJson(422, 'Validation Error', parsed.error.issues.map(i => i.message).join('; '));
                }

                const data = parsed.data;
                const set: Partial<Email> = {};
                if (data.email !== undefined) set.email = data.email;
                if (data.password !== undefined) set.password = data.password ?? null;
                if (data.clientId !== undefined) set.clientId = data.clientId ?? null;
                if (data.secondaryEmail !== undefined) set.secondaryEmail = data.secondaryEmail ?? null;
                if (data.refreshToken !== undefined) set.refreshToken = data.refreshToken ?? null;
                if (data.accessToken !== undefined) set.accessToken = data.accessToken ?? null;
                if (data.expireAt !== undefined) set.expireAt = data.expireAt != null ? new Date(data.expireAt) : null;

                if (data.platformConfig !== undefined) {
                    // Rebuild a full config covering every known platform, merging flags.
                    const plats = await db.select({ platformId: platforms.platformId }).from(platforms);
                    const config: Record<string, number> = {};
                    for (const p of plats) config[String(p.platformId)] = 0;
                    for (const [pid, v] of Object.entries(data.platformConfig)) {
                        if (pid in config) config[pid] = v === 1 ? 1 : 0;
                    }
                    set.platformConfig = JSON.stringify(config);
                }

                try {
                    const [row] = await db.update(emails).set(set).where(eq(emails.emailId, emailId)).returning();
                    if (!row) return errorJson(404, 'Not Found', 'Email not found.');
                    await recomputeBindCounts();
                    return json({ data: toApiEmail(row) });
                } catch (err) {
                    if (String(err).includes('UNIQUE')) {
                        return errorJson(409, 'Conflict', 'An email with this address already exists.');
                    }
                    throw err;
                }
            },

            DELETE: async ({ request, params }) => {
                const key = await authenticateBearer(request);
                if (!key) return unauthorizedResponse();

                const emailId = parseId(params.emailId);
                if (emailId == null) return errorJson(400, 'Bad Request', 'Invalid email id.');

                const [row] = await db.delete(emails).where(eq(emails.emailId, emailId)).returning();
                if (!row) return errorJson(404, 'Not Found', 'Email not found.');
                await recomputeBindCounts();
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
