import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { asc, count, eq, like } from 'drizzle-orm';

import { db } from '#/db';
import { emails, platforms } from '#/db/schema';
import { requireUserId } from '#/server/guards';
import { checkAccessToken, getInbox, getMailDetail, refreshTokens } from '#/server/oauth';
import type { MailDetail, MailSummary } from '#/server/oauth';
import { recomputeBindCounts } from '#/server/platforms';
import {
    emailCreateSchema,
    emailImportSchema,
    emailUpdateSchema,
    idSchema,
    listQuerySchema,
    type EmailDTO,
    type Paginated,
    type PlatformConfig
} from '#/lib/validators';

import type { Email } from '#/db/schema';

/* --------------------------------- helpers -------------------------------- */

function toDTO(row: Email): EmailDTO {
    let platformConfig: Record<string, number> = {};
    try {
        platformConfig = JSON.parse(row.platformConfig || '{}');
    } catch {
        platformConfig = {};
    }
    return {
        emailId: row.emailId,
        email: row.email,
        password: row.password,
        clientId: row.clientId,
        secondaryEmail: row.secondaryEmail,
        refreshToken: row.refreshToken,
        accessToken: row.accessToken,
        expireAt: row.expireAt ? row.expireAt.getTime() : null,
        platformConfig,
        createDate: row.createDate.getTime(),
        updateDate: row.updateDate.getTime()
    };
}

/** Build the default `{ "<id>": 0 }` config covering every known platform. */
async function defaultPlatformConfig(): Promise<Record<string, 0 | 1>> {
    const plats = await db.select({ platformId: platforms.platformId }).from(platforms);
    const cfg: Record<string, 0 | 1> = {};
    for (const p of plats) cfg[String(p.platformId)] = 0;
    return cfg;
}

/** Normalize an incoming config: keep only known platforms, coerce to 0|1. */
function normalizeConfig(base: Record<string, 0 | 1>, incoming?: PlatformConfig): Record<string, number> {
    const merged: Record<string, number> = { ...base };
    if (incoming) {
        for (const [pid, value] of Object.entries(incoming)) {
            if (pid in merged) merged[pid] = value === 1 ? 1 : 0;
        }
    }
    return merged;
}

/* --------------------------------- queries -------------------------------- */

export const listEmails = createServerFn({ method: 'POST' })
    .validator((input: unknown) => listQuerySchema.parse(input))
    .handler(async ({ data }): Promise<Paginated<EmailDTO>> => {
        await requireUserId();
        const { page, pageSize, search } = data;
        const where = search ? like(emails.email, `%${search}%`) : undefined;

        const [{ value: total }] = await db.select({ value: count() }).from(emails).where(where);

        const rows = await db
            .select()
            .from(emails)
            .where(where)
            .orderBy(asc(emails.emailId))
            .limit(pageSize)
            .offset((page - 1) * pageSize);

        return {
            rows: rows.map(toDTO),
            total,
            page,
            pageSize,
            totalPages: Math.max(1, Math.ceil(total / pageSize))
        };
    });

export const createEmail = createServerFn({ method: 'POST' })
    .validator((input: unknown) => emailCreateSchema.parse(input))
    .handler(async ({ data }): Promise<EmailDTO> => {
        await requireUserId();
        const base = await defaultPlatformConfig();
        const platformConfig = normalizeConfig(base, data.platformConfig);
        try {
            const [row] = await db
                .insert(emails)
                .values({
                    email: data.email,
                    password: data.password ?? null,
                    clientId: data.clientId ?? null,
                    secondaryEmail: data.secondaryEmail ?? null,
                    refreshToken: data.refreshToken ?? null,
                    accessToken: data.accessToken ?? null,
                    expireAt: data.expireAt != null ? new Date(data.expireAt) : null,
                    platformConfig: JSON.stringify(platformConfig)
                })
                .returning();
            await recomputeBindCounts();
            return toDTO(row);
        } catch (err) {
            if (String(err).includes('UNIQUE')) {
                throw new Error('An email with this address already exists.');
            }
            throw err;
        }
    });

export const updateEmail = createServerFn({ method: 'POST' })
    .validator((input: unknown) => emailUpdateSchema.parse(input))
    .handler(async ({ data }): Promise<EmailDTO> => {
        await requireUserId();

        const set: Partial<Email> = {};
        if (data.email !== undefined) set.email = data.email;
        if (data.password !== undefined) set.password = data.password ?? null;
        if (data.clientId !== undefined) set.clientId = data.clientId ?? null;
        if (data.secondaryEmail !== undefined) set.secondaryEmail = data.secondaryEmail ?? null;
        if (data.refreshToken !== undefined) set.refreshToken = data.refreshToken ?? null;
        if (data.accessToken !== undefined) set.accessToken = data.accessToken ?? null;
        if (data.expireAt !== undefined) set.expireAt = data.expireAt != null ? new Date(data.expireAt) : null;

        if (data.platformConfig !== undefined) {
            const base = await defaultPlatformConfig();
            set.platformConfig = JSON.stringify(normalizeConfig(base, data.platformConfig));
        }

        try {
            const [row] = await db.update(emails).set(set).where(eq(emails.emailId, data.emailId)).returning();
            if (!row) throw new Error('Email not found.');
            await recomputeBindCounts();
            return toDTO(row);
        } catch (err) {
            if (String(err).includes('UNIQUE')) {
                throw new Error('An email with this address already exists.');
            }
            throw err;
        }
    });

export const deleteEmail = createServerFn({ method: 'POST' })
    .validator((input: unknown) => idSchema.parse(input))
    .handler(async ({ data }): Promise<{ ok: true }> => {
        await requireUserId();
        await db.delete(emails).where(eq(emails.emailId, data.id));
        await recomputeBindCounts();
        return { ok: true };
    });

/** Export every email (optionally filtered by search) for a JSON download. */
export const exportEmails = createServerFn({ method: 'POST' })
    .validator((input: unknown) => listQuerySchema.pick({ search: true }).parse(input))
    .handler(async ({ data }): Promise<EmailDTO[]> => {
        await requireUserId();
        const where = data.search ? like(emails.email, `%${data.search}%`) : undefined;
        const rows = await db.select().from(emails).where(where).orderBy(asc(emails.emailId));
        return rows.map(toDTO);
    });

/**
 * Bulk import. Existing emails (matched by address) are updated; new ones are
 * inserted with a full default platform config merged with any provided flags.
 */
export const importEmails = createServerFn({ method: 'POST' })
    .validator((input: unknown) => emailImportSchema.parse(input))
    .handler(async ({ data }): Promise<{ inserted: number; updated: number; failed: number }> => {
        await requireUserId();
        const base = await defaultPlatformConfig();

        let inserted = 0;
        let updated = 0;
        let failed = 0;

        for (const item of data.items) {
            try {
                const existing = await db.select({ emailId: emails.emailId }).from(emails).where(eq(emails.email, item.email)).limit(1);

                const platformConfig = JSON.stringify(normalizeConfig(base, item.platformConfig));

                if (existing.length > 0) {
                    // Only overwrite fields the import row actually provides (text imports omit clientId / platformConfig).
                    const set: Partial<Email> = {};
                    if (item.password !== undefined) set.password = item.password;
                    if (item.clientId !== undefined) set.clientId = item.clientId;
                    if (item.secondaryEmail !== undefined) set.secondaryEmail = item.secondaryEmail;
                    if (item.refreshToken !== undefined) set.refreshToken = item.refreshToken;
                    if (item.accessToken !== undefined) set.accessToken = item.accessToken;
                    if (item.expireAt !== undefined) set.expireAt = item.expireAt != null ? new Date(item.expireAt) : null;
                    if (item.platformConfig !== undefined) set.platformConfig = platformConfig;
                    if (Object.keys(set).length > 0) await db.update(emails).set(set).where(eq(emails.emailId, existing[0].emailId));
                    updated += 1;
                } else {
                    await db.insert(emails).values({
                        email: item.email,
                        password: item.password ?? null,
                        clientId: item.clientId ?? null,
                        secondaryEmail: item.secondaryEmail ?? null,
                        refreshToken: item.refreshToken ?? null,
                        accessToken: item.accessToken ?? null,
                        expireAt: item.expireAt != null ? new Date(item.expireAt) : null,
                        platformConfig
                    });
                    inserted += 1;
                }
            } catch {
                failed += 1;
            }
        }

        await recomputeBindCounts();
        return { inserted, updated, failed };
    });

/* ------------------------------ token refresh ----------------------------- */

/** Check the access_token via the external OAuth service. Read-only. */
export const checkEmailToken = createServerFn({ method: 'POST' })
    .validator((input: unknown) => idSchema.parse(input))
    .handler(async ({ data }): Promise<{ status: 'valid' | 'invalid' }> => {
        await requireUserId();
        const { valid } = await checkAccessToken(data.id);
        return { status: valid ? 'valid' : 'invalid' };
    });

/** Refresh via the external OAuth service and persist the new tokens. */
export const refreshEmailToken = createServerFn({ method: 'POST' })
    .validator((input: unknown) => idSchema.parse(input))
    .handler(async ({ data }): Promise<EmailDTO> => {
        await requireUserId();
        return toDTO(await refreshTokens(data.id));
    });

/** Inbox of an email account, via the external OAuth service. */
export const listMails = createServerFn({ method: 'POST' })
    .validator((input: unknown) => idSchema.parse(input))
    .handler(async ({ data }): Promise<MailSummary[]> => {
        await requireUserId();
        return getInbox(data.id);
    });

/** Full content (incl. body) of one message. */
export const getMail = createServerFn({ method: 'POST' })
    .validator((input: unknown) => idSchema.extend({ messageId: z.string().min(1).max(256) }).parse(input))
    .handler(async ({ data }): Promise<MailDetail> => {
        await requireUserId();
        return getMailDetail(data.id, data.messageId);
    });
