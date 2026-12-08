import { sql } from 'drizzle-orm';
import { integer, sqliteTable, text, index } from 'drizzle-orm/sqlite-core';

/* -------------------------------------------------------------------------- */
/*                         better-auth managed tables                         */
/* -------------------------------------------------------------------------- */

export const user = sqliteTable('user', {
    id: text('id').primaryKey(),
    name: text('name').notNull(),
    email: text('email').notNull().unique(),
    emailVerified: integer('email_verified', { mode: 'boolean' }).default(false).notNull(),
    image: text('image'),
    // added by the username plugin
    username: text('username').unique(),
    displayUsername: text('display_username'),
    createdAt: integer('created_at', { mode: 'timestamp_ms' })
        .default(sql`(cast(unixepoch('subsecond') * 1000 as integer))`)
        .notNull(),
    updatedAt: integer('updated_at', { mode: 'timestamp_ms' })
        .default(sql`(cast(unixepoch('subsecond') * 1000 as integer))`)
        .$onUpdate(() => new Date())
        .notNull()
});

export const session = sqliteTable(
    'session',
    {
        id: text('id').primaryKey(),
        expiresAt: integer('expires_at', { mode: 'timestamp_ms' }).notNull(),
        token: text('token').notNull().unique(),
        createdAt: integer('created_at', { mode: 'timestamp_ms' })
            .default(sql`(cast(unixepoch('subsecond') * 1000 as integer))`)
            .notNull(),
        updatedAt: integer('updated_at', { mode: 'timestamp_ms' })
            .$onUpdate(() => new Date())
            .notNull(),
        ipAddress: text('ip_address'),
        userAgent: text('user_agent'),
        userId: text('user_id')
            .notNull()
            .references(() => user.id, { onDelete: 'cascade' })
    },
    table => [index('session_user_id_idx').on(table.userId)]
);

export const account = sqliteTable(
    'account',
    {
        id: text('id').primaryKey(),
        accountId: text('account_id').notNull(),
        providerId: text('provider_id').notNull(),
        userId: text('user_id')
            .notNull()
            .references(() => user.id, { onDelete: 'cascade' }),
        accessToken: text('access_token'),
        refreshToken: text('refresh_token'),
        idToken: text('id_token'),
        accessTokenExpiresAt: integer('access_token_expires_at', {
            mode: 'timestamp_ms'
        }),
        refreshTokenExpiresAt: integer('refresh_token_expires_at', {
            mode: 'timestamp_ms'
        }),
        scope: text('scope'),
        password: text('password'),
        createdAt: integer('created_at', { mode: 'timestamp_ms' })
            .default(sql`(cast(unixepoch('subsecond') * 1000 as integer))`)
            .notNull(),
        updatedAt: integer('updated_at', { mode: 'timestamp_ms' })
            .$onUpdate(() => new Date())
            .notNull()
    },
    table => [index('account_user_id_idx').on(table.userId)]
);

export const verification = sqliteTable(
    'verification',
    {
        id: text('id').primaryKey(),
        identifier: text('identifier').notNull(),
        value: text('value').notNull(),
        expiresAt: integer('expires_at', { mode: 'timestamp_ms' }).notNull(),
        createdAt: integer('created_at', { mode: 'timestamp_ms' })
            .default(sql`(cast(unixepoch('subsecond') * 1000 as integer))`)
            .notNull(),
        updatedAt: integer('updated_at', { mode: 'timestamp_ms' })
            .default(sql`(cast(unixepoch('subsecond') * 1000 as integer))`)
            .$onUpdate(() => new Date())
            .notNull()
    },
    table => [index('verification_identifier_idx').on(table.identifier)]
);

/* -------------------------------------------------------------------------- */
/*                             application tables                             */
/* -------------------------------------------------------------------------- */

/** Platforms that an email account can be registered to (e.g. raycast, cloudflare). */
export const platforms = sqliteTable(
    'platforms',
    {
        platformId: integer('platform_id').primaryKey({ autoIncrement: true }),
        platformName: text('platform_name').notNull().unique(),
        /** Number of emails registered to this platform. Recomputed on email mutations. */
        bindCount: integer('bind_count').notNull().default(0),
        createDate: integer('create_date', { mode: 'timestamp_ms' })
            .default(sql`(cast(unixepoch('subsecond') * 1000 as integer))`)
            .notNull(),
        updateDate: integer('update_date', { mode: 'timestamp_ms' })
            .default(sql`(cast(unixepoch('subsecond') * 1000 as integer))`)
            .$onUpdate(() => new Date())
            .notNull()
    },
    table => [index('platforms_name_idx').on(table.platformName)]
);

/** Outlook / Hotmail email accounts. */
export const emails = sqliteTable(
    'emails',
    {
        emailId: integer('email_id').primaryKey({ autoIncrement: true }),
        email: text('email').notNull().unique(),
        password: text('password'),
        clientId: text('client_id'),
        secondaryEmail: text('secondary_email'),
        refreshToken: text('refresh_token'),
        accessToken: text('access_token'),
        expireAt: integer('expire_at', { mode: 'timestamp_ms' }),
        /**
         * JSON map of platformId -> 0 | 1 describing which platforms this email is
         * registered to. Example: {"1":1,"2":0}
         */
        platformConfig: text('platform_config').notNull().default('{}'),
        createDate: integer('create_date', { mode: 'timestamp_ms' })
            .default(sql`(cast(unixepoch('subsecond') * 1000 as integer))`)
            .notNull(),
        updateDate: integer('update_date', { mode: 'timestamp_ms' })
            .default(sql`(cast(unixepoch('subsecond') * 1000 as integer))`)
            .$onUpdate(() => new Date())
            .notNull()
    },
    table => [index('emails_email_idx').on(table.email)]
);

/** API keys used to authenticate the public Open API with a Bearer token. */
export const apiKeys = sqliteTable(
    'api_keys',
    {
        apiKeyId: integer('api_key_id').primaryKey({ autoIncrement: true }),
        name: text('name').notNull(),
        /** First characters of the token, shown in the UI for identification. */
        keyPrefix: text('key_prefix').notNull(),
        /** SHA-256 hex digest of the full token. The raw token is shown only once. */
        keyHash: text('key_hash').notNull().unique(),
        /** Full plaintext token so it can be copied again. Null for keys created before this column existed. */
        token: text('token'),
        enabled: integer('enabled', { mode: 'boolean' }).notNull().default(true),
        lastUsedAt: integer('last_used_at', { mode: 'timestamp_ms' }),
        createDate: integer('create_date', { mode: 'timestamp_ms' })
            .default(sql`(cast(unixepoch('subsecond') * 1000 as integer))`)
            .notNull(),
        updateDate: integer('update_date', { mode: 'timestamp_ms' })
            .default(sql`(cast(unixepoch('subsecond') * 1000 as integer))`)
            .$onUpdate(() => new Date())
            .notNull()
    },
    table => [index('api_keys_hash_idx').on(table.keyHash)]
);

export type Platform = typeof platforms.$inferSelect;
export type NewPlatform = typeof platforms.$inferInsert;
export type Email = typeof emails.$inferSelect;
export type NewEmail = typeof emails.$inferInsert;
export type ApiKey = typeof apiKeys.$inferSelect;
export type NewApiKey = typeof apiKeys.$inferInsert;
