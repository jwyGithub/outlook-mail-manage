/**
 * Seeds the single admin account from environment variables
 * (ADMIN_USERNAME / ADMIN_PASSWORD / ADMIN_EMAIL).
 *
 * Run once after `pnpm db:push`:
 *   pnpm db:seed
 *
 * Idempotent: if the admin user already exists it does nothing. We build a
 * dedicated better-auth instance *without* the TanStack Start cookie plugin so
 * it can run outside of a request context. Password hashing is independent of
 * the cookie plugin, so the main app's username sign-in verifies it correctly.
 */
import { config } from 'dotenv';

// `.dev.vars` is the single source of truth the running app uses (wrangler),
// so load it first; its values win over any legacy `.env.local` / `.env`.
config({ path: ['.dev.vars', '.env.local', '.env'] });

import { createClient } from '@libsql/client';
import { drizzle } from 'drizzle-orm/libsql';
import { eq } from 'drizzle-orm';
import { betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { username as usernamePlugin } from 'better-auth/plugins';

import * as schema from '../src/db/schema';

async function main() {
    const url = process.env.TURSO_URL;
    if (!url) throw new Error('TURSO_URL is not set (add it to .dev.vars).');

    const adminUsername = process.env.ADMIN_USERNAME ?? 'admin';
    const adminPassword = process.env.ADMIN_PASSWORD;
    const adminEmail = process.env.ADMIN_EMAIL ?? `${adminUsername}@example.com`;
    if (!adminPassword) {
        throw new Error('ADMIN_PASSWORD is not set (add it to .dev.vars).');
    }

    const client = createClient({ url, authToken: process.env.TURSO_AUTH_TOKEN });
    const db = drizzle({ client, schema });

    const existing = await db
        .select({ id: schema.user.id })
        .from(schema.user)
        .where(eq(schema.user.username, adminUsername.toLowerCase()))
        .limit(1);

    if (existing.length > 0) {
        console.log(`✓ Admin user "${adminUsername}" already exists — nothing to do.`);
        return;
    }

    const seedAuth = betterAuth({
        secret: process.env.BETTER_AUTH_SECRET,
        database: drizzleAdapter(db, {
            provider: 'sqlite',
            schema: {
                user: schema.user,
                session: schema.session,
                account: schema.account,
                verification: schema.verification
            }
        }),
        emailAndPassword: { enabled: true },
        plugins: [usernamePlugin()]
    });

    await seedAuth.api.signUpEmail({
        body: {
            email: adminEmail,
            password: adminPassword,
            name: adminUsername,
            username: adminUsername
        }
    });

    console.log(`✓ Created admin user "${adminUsername}" (${adminEmail}).`);
}

main()
    .then(() => process.exit(0))
    .catch(err => {
        console.error('✗ Seed failed:', err);
        process.exit(1);
    });
