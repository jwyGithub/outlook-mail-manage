import { createServerFn } from '@tanstack/react-start';
import { asc, count, eq, like } from 'drizzle-orm';

import { db } from '#/db';
import { emails, platforms } from '#/db/schema';
import { requireUserId } from '#/server/guards';
import { idSchema, listQuerySchema, platformCreateSchema, platformUpdateSchema, type Paginated } from '#/lib/validators';

import type { Platform } from '#/db/schema';

/**
 * Recompute every platform's `bind_count` from the emails' `platform_config`
 * JSON. Called after any email mutation. Only writes rows whose count changed
 * so we don't needlessly bump `update_date`.
 */
export async function recomputeBindCounts(): Promise<void> {
    const [plats, configs] = await Promise.all([
        db.select({ platformId: platforms.platformId, bindCount: platforms.bindCount }).from(platforms),
        db.select({ platformConfig: emails.platformConfig }).from(emails)
    ]);

    const tally = new Map<number, number>();
    for (const p of plats) tally.set(p.platformId, 0);

    for (const row of configs) {
        let cfg: Record<string, number> = {};
        try {
            cfg = JSON.parse(row.platformConfig || '{}');
        } catch {
            cfg = {};
        }
        for (const [pid, value] of Object.entries(cfg)) {
            if (value === 1) {
                const key = Number(pid);
                if (tally.has(key)) tally.set(key, (tally.get(key) ?? 0) + 1);
            }
        }
    }

    await Promise.all(
        plats
            .filter(p => (tally.get(p.platformId) ?? 0) !== p.bindCount)
            .map(p =>
                db
                    .update(platforms)
                    .set({ bindCount: tally.get(p.platformId) ?? 0 })
                    .where(eq(platforms.platformId, p.platformId))
            )
    );
}

export const listPlatforms = createServerFn({ method: 'POST' })
    .validator((input: unknown) => listQuerySchema.parse(input))
    .handler(async ({ data }): Promise<Paginated<Platform>> => {
        await requireUserId();
        const { page, pageSize, search } = data;
        const where = search ? like(platforms.platformName, `%${search}%`) : undefined;

        const [{ value: total }] = await db.select({ value: count() }).from(platforms).where(where);

        const rows = await db
            .select()
            .from(platforms)
            .where(where)
            .orderBy(asc(platforms.platformId))
            .limit(pageSize)
            .offset((page - 1) * pageSize);

        return {
            rows,
            total,
            page,
            pageSize,
            totalPages: Math.max(1, Math.ceil(total / pageSize))
        };
    });

/** Lightweight list of all platforms (id + name + count) for selectors/binding. */
export const allPlatforms = createServerFn({ method: 'GET' }).handler(async (): Promise<Platform[]> => {
    await requireUserId();
    return db.select().from(platforms).orderBy(asc(platforms.platformId));
});

export const createPlatform = createServerFn({ method: 'POST' })
    .validator((input: unknown) => platformCreateSchema.parse(input))
    .handler(async ({ data }): Promise<Platform> => {
        await requireUserId();
        try {
            const [row] = await db.insert(platforms).values({ platformName: data.platformName }).returning();
            return row;
        } catch (err) {
            if (String(err).includes('UNIQUE')) {
                throw new Error('A platform with this name already exists.');
            }
            throw err;
        }
    });

export const updatePlatform = createServerFn({ method: 'POST' })
    .validator((input: unknown) => platformUpdateSchema.parse(input))
    .handler(async ({ data }): Promise<Platform> => {
        await requireUserId();
        try {
            const [row] = await db
                .update(platforms)
                .set({ platformName: data.platformName })
                .where(eq(platforms.platformId, data.platformId))
                .returning();
            if (!row) throw new Error('Platform not found.');
            return row;
        } catch (err) {
            if (String(err).includes('UNIQUE')) {
                throw new Error('A platform with this name already exists.');
            }
            throw err;
        }
    });

export const deletePlatform = createServerFn({ method: 'POST' })
    .validator((input: unknown) => idSchema.parse(input))
    .handler(async ({ data }): Promise<{ ok: true }> => {
        await requireUserId();
        await db.delete(platforms).where(eq(platforms.platformId, data.id));
        return { ok: true };
    });
