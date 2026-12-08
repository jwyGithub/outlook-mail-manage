/**
 * Serializers that turn raw DB rows into the JSON shape returned by the public
 * Open API routes. Dates are emitted as epoch milliseconds and the stored
 * `platform_config` JSON string is parsed back into an object.
 */
import type { Email, Platform } from '#/db/schema';

export interface ApiEmail {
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

export interface ApiPlatform {
    platformId: number;
    platformName: string;
    bindCount: number;
    createDate: number;
    updateDate: number;
}

export function toApiEmail(row: Email): ApiEmail {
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

export function toApiPlatform(row: Platform): ApiPlatform {
    return {
        platformId: row.platformId,
        platformName: row.platformName,
        bindCount: row.bindCount,
        createDate: row.createDate.getTime(),
        updateDate: row.updateDate.getTime()
    };
}
