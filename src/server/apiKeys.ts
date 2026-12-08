import { createServerFn } from '@tanstack/react-start';
import { asc, count, eq, like } from 'drizzle-orm';

import { db } from '#/db';
import { apiKeys } from '#/db/schema';
import { requireUserId } from '#/server/guards';
import { generateApiToken, sha256Hex, tokenPrefix } from '#/lib/crypto';
import { apiKeyCreateSchema, apiKeyUpdateSchema, idSchema, listQuerySchema, type ApiKeyDTO, type Paginated } from '#/lib/validators';

import type { ApiKey } from '#/db/schema';

/** Map a row to a DTO. The secret hash is never returned to the client. */
function toDTO(row: ApiKey): ApiKeyDTO {
    return {
        apiKeyId: row.apiKeyId,
        name: row.name,
        keyPrefix: row.keyPrefix,
        token: row.token,
        enabled: row.enabled,
        lastUsedAt: row.lastUsedAt ? row.lastUsedAt.getTime() : null,
        createDate: row.createDate.getTime(),
        updateDate: row.updateDate.getTime()
    };
}

export const listApiKeys = createServerFn({ method: 'POST' })
    .validator((input: unknown) => listQuerySchema.parse(input))
    .handler(async ({ data }): Promise<Paginated<ApiKeyDTO>> => {
        await requireUserId();
        const { page, pageSize, search } = data;
        const where = search ? like(apiKeys.name, `%${search}%`) : undefined;

        const [{ value: total }] = await db.select({ value: count() }).from(apiKeys).where(where);

        const rows = await db
            .select()
            .from(apiKeys)
            .where(where)
            .orderBy(asc(apiKeys.apiKeyId))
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

/**
 * Create an API key. Auth checks use the SHA-256 hash; the plaintext token is
 * also stored so the list can offer a copy button.
 */
export const createApiKey = createServerFn({ method: 'POST' })
    .validator((input: unknown) => apiKeyCreateSchema.parse(input))
    .handler(async ({ data }): Promise<{ apiKey: ApiKeyDTO; token: string }> => {
        await requireUserId();
        const token = generateApiToken();
        const keyHash = await sha256Hex(token);
        const [row] = await db
            .insert(apiKeys)
            .values({
                name: data.name,
                keyPrefix: tokenPrefix(token),
                keyHash,
                token
            })
            .returning();
        return { apiKey: toDTO(row), token };
    });

export const updateApiKey = createServerFn({ method: 'POST' })
    .validator((input: unknown) => apiKeyUpdateSchema.parse(input))
    .handler(async ({ data }): Promise<ApiKeyDTO> => {
        await requireUserId();
        const set: Partial<ApiKey> = {};
        if (data.name !== undefined) set.name = data.name;
        if (data.enabled !== undefined) set.enabled = data.enabled;

        const [row] = await db.update(apiKeys).set(set).where(eq(apiKeys.apiKeyId, data.apiKeyId)).returning();
        if (!row) throw new Error('API key not found.');
        return toDTO(row);
    });

export const deleteApiKey = createServerFn({ method: 'POST' })
    .validator((input: unknown) => idSchema.parse(input))
    .handler(async ({ data }): Promise<{ ok: true }> => {
        await requireUserId();
        await db.delete(apiKeys).where(eq(apiKeys.apiKeyId, data.id));
        return { ok: true };
    });
