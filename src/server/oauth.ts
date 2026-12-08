/**
 * Calls to the external OAuth service (see oauth.openapi.yaml), shared by the
 * admin UI server functions and the public Open API routes.
 * Env: OAUTH_API_URL (required), OAUTH_ORIGIN (sent as `origin` on refresh, needed by SPA client_ids).
 */
import { eq } from 'drizzle-orm';

import { db } from '#/db';
import { emails } from '#/db/schema';
import { errorJson } from '#/lib/api-response';

import type { Email } from '#/db/schema';

/** An error carrying the HTTP status the Open API should answer with. */
export class OAuthError extends Error {
    constructor(
        public status: number,
        message: string
    ) {
        super(message);
    }
}

/** Map an OAuthError to the Open API error response; rethrows anything else. */
export function oauthErrorResponse(err: unknown): Response {
    if (!(err instanceof OAuthError)) throw err;
    const name = { 404: 'Not Found', 422: 'Validation Error', 502: 'Bad Gateway' }[err.status] ?? 'Internal Server Error';
    return errorJson(err.status, name, err.message);
}

async function loadEmail(emailId: number): Promise<Email> {
    const [row] = await db.select().from(emails).where(eq(emails.emailId, emailId)).limit(1);
    if (!row) throw new OAuthError(404, 'Email not found.');
    return row;
}

async function post(path: string, body: unknown): Promise<Response> {
    const base = process.env.OAUTH_API_URL;
    if (!base) throw new OAuthError(500, '未配置 OAUTH_API_URL。');
    try {
        return await fetch(`${base.replace(/\/$/, '')}${path}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body)
        });
    } catch (err) {
        throw new OAuthError(502, `OAuth 服务不可达：${String(err)}`);
    }
}

/** Read-only: is the stored access_token still accepted by Microsoft Graph? */
export async function checkAccessToken(emailId: number): Promise<{ valid: boolean }> {
    const row = await loadEmail(emailId);
    if (!row.accessToken) throw new OAuthError(422, '缺少 Access Token，无法检查。');

    const resp = await post('/check_token', { access_token: row.accessToken });
    if (resp.ok) return { valid: true };
    if (resp.status === 401) return { valid: false };
    throw new OAuthError(502, `检查失败（${resp.status}）：${(await resp.text()).slice(0, 150)}`);
}

/**
 * Exchange the stored refresh_token for new tokens and persist them. Microsoft
 * rotates the refresh_token (the old one dies), so the new one is saved too.
 */
export async function refreshTokens(emailId: number): Promise<Email> {
    const row = await loadEmail(emailId);
    if (!row.refreshToken || !row.clientId) throw new OAuthError(422, '缺少 Refresh Token 或客户端ID，无法刷新。');

    const origin = process.env.OAUTH_ORIGIN;
    const resp = await post('/refresh_token', {
        refresh_token: row.refreshToken,
        client_id: row.clientId,
        ...(origin ? { origin } : {})
    });
    const body = (await resp.json().catch(() => ({}))) as {
        access_token?: string;
        refresh_token?: string;
        expires_in?: number;
        error?: string;
        error_description?: string;
    };
    if (!resp.ok || !body.access_token) {
        throw new OAuthError(502, `刷新失败（${resp.status}）：${body.error ?? ''} ${(body.error_description ?? '').slice(0, 150)}`.trim());
    }

    const [updated] = await db
        .update(emails)
        .set({
            accessToken: body.access_token,
            expireAt: new Date(Date.now() + (body.expires_in ?? 3600) * 1000),
            ...(body.refresh_token ? { refreshToken: body.refresh_token } : {})
        })
        .where(eq(emails.emailId, emailId))
        .returning();
    return updated;
}

export interface MailAddress {
    emailAddress?: { name?: string; address?: string };
}
export interface MailSummary {
    id: string;
    subject: string | null;
    from?: MailAddress;
    receivedDateTime?: string;
    bodyPreview?: string;
    isRead?: boolean;
}
export interface MailDetail extends MailSummary {
    toRecipients?: MailAddress[];
    hasAttachments?: boolean;
    body?: { contentType?: 'html' | 'text'; content?: string };
}

/** POST to a Graph-proxy mail endpoint with the stored access_token and unwrap the JSON. */
async function mailCall<T>(emailId: number, path: string, extra: Record<string, unknown>): Promise<T> {
    const row = await loadEmail(emailId);
    if (!row.accessToken) throw new OAuthError(422, '缺少 Access Token，请先刷新。');

    const resp = await post(path, { access_token: row.accessToken, ...extra });
    const body = (await resp.json().catch(() => ({}))) as T & { error?: string | { code?: string; message?: string } };
    if (resp.ok) return body;
    if (resp.status === 401) throw new OAuthError(422, 'Access Token 无效或已过期，请先刷新。');
    const err = body.error;
    const msg = typeof err === 'string' ? err : (err?.message ?? err?.code ?? '');
    throw new OAuthError(resp.status === 404 ? 404 : 502, `${path.slice(1)} 失败（${resp.status}）：${msg}`.slice(0, 300));
}

/** Newest inbox messages (Graph order: receivedDateTime desc). */
export async function getInbox(emailId: number): Promise<MailSummary[]> {
    const res = await mailCall<{ value?: MailSummary[] }>(emailId, '/get_mails', { folder: 'inbox', top: 50 });
    return res.value ?? [];
}

export function getMailDetail(emailId: number, messageId: string): Promise<MailDetail> {
    return mailCall<MailDetail>(emailId, '/get_mail_detail', { message_id: messageId });
}
