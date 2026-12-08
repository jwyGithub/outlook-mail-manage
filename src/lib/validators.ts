import { z } from 'zod';

/* -------------------------------------------------------------------------- */
/*                              shared list query                             */
/* -------------------------------------------------------------------------- */

export const listQuerySchema = z.object({
    page: z.number().int().min(1).default(1),
    pageSize: z.number().int().min(1).max(100).default(10),
    /** Fuzzy (LIKE %...%) search term. */
    search: z.string().trim().default('')
});
export type ListQuery = z.infer<typeof listQuerySchema>;
export type ListQueryInput = z.input<typeof listQuerySchema>;

export interface Paginated<T> {
    rows: T[];
    total: number;
    page: number;
    pageSize: number;
    totalPages: number;
}

/** `{ id }` shape used by delete/get-by-id endpoints. */
export const idSchema = z.object({ id: z.number().int().positive() });

/* -------------------------------------------------------------------------- */
/*                                  platforms                                 */
/* -------------------------------------------------------------------------- */

export const platformCreateSchema = z.object({
    platformName: z.string().trim().min(1, 'Platform name is required').max(64)
});
export type PlatformCreateInput = z.input<typeof platformCreateSchema>;

export const platformUpdateSchema = z.object({
    platformId: z.number().int().positive(),
    platformName: z.string().trim().min(1, 'Platform name is required').max(64)
});
export type PlatformUpdateInput = z.input<typeof platformUpdateSchema>;

/* -------------------------------------------------------------------------- */
/*                                   emails                                   */
/* -------------------------------------------------------------------------- */

const emailString = z
    .string()
    .trim()
    .min(1, 'Email is required')
    .max(254)
    .refine(v => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v), 'Invalid email address');

/** Map of platformId -> 0 | 1 (registered flag). */
export const platformConfigSchema = z.record(z.string(), z.union([z.literal(0), z.literal(1)]));
export type PlatformConfig = z.infer<typeof platformConfigSchema>;

export const emailCreateSchema = z.object({
    email: emailString,
    password: z.string().max(1024).nullish(),
    clientId: z.string().nullish(),
    secondaryEmail: z.string().max(254).nullish(),
    refreshToken: z.string().nullish(),
    accessToken: z.string().nullish(),
    /** Epoch milliseconds. */
    expireAt: z.number().int().nullish(),
    platformConfig: platformConfigSchema.optional()
});
export type EmailCreateInput = z.input<typeof emailCreateSchema>;

export const emailUpdateSchema = emailCreateSchema.partial().extend({
    emailId: z.number().int().positive()
});
export type EmailUpdateInput = z.input<typeof emailUpdateSchema>;

export const emailImportSchema = z.object({
    items: z.array(emailCreateSchema).min(1, 'No rows to import').max(5000)
});
export type EmailImportInput = z.input<typeof emailImportSchema>;

export interface EmailDTO {
    emailId: number;
    email: string;
    password: string | null;
    clientId: string | null;
    secondaryEmail: string | null;
    refreshToken: string | null;
    accessToken: string | null;
    expireAt: number | null;
    platformConfig: Record<string, number>;
    createDate: number;
    updateDate: number;
}

/* -------------------------------------------------------------------------- */
/*                                  api keys                                  */
/* -------------------------------------------------------------------------- */

export const apiKeyCreateSchema = z.object({
    name: z.string().trim().min(1, 'Name is required').max(64)
});
export type ApiKeyCreateInput = z.input<typeof apiKeyCreateSchema>;

export const apiKeyUpdateSchema = z.object({
    apiKeyId: z.number().int().positive(),
    name: z.string().trim().min(1).max(64).optional(),
    enabled: z.boolean().optional()
});
export type ApiKeyUpdateInput = z.input<typeof apiKeyUpdateSchema>;

export interface ApiKeyDTO {
    apiKeyId: number;
    name: string;
    keyPrefix: string;
    /** Full token; null for legacy keys created before tokens were stored. */
    token: string | null;
    enabled: boolean;
    lastUsedAt: number | null;
    createDate: number;
    updateDate: number;
}
