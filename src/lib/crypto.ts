/**
 * Small crypto helpers built on the Web Crypto API (available in both the
 * Cloudflare Workers runtime and Node 18+). Used to mint and fingerprint the
 * Bearer tokens that authenticate the public Open API.
 */

const TOKEN_PREFIX = 'omm_';

/** Generate a URL-safe random API token, e.g. `omm_a1b2...`. */
export function generateApiToken(): string {
    const bytes = new Uint8Array(32);
    crypto.getRandomValues(bytes);
    let binary = '';
    for (const byte of bytes) binary += String.fromCharCode(byte);
    const base64url = btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    return `${TOKEN_PREFIX}${base64url}`;
}

/** The short, non-secret identifier we persist/show for a token. */
export function tokenPrefix(token: string): string {
    return token.slice(0, TOKEN_PREFIX.length + 6);
}

/** SHA-256 hex digest. We only ever store the hash of an API token. */
export async function sha256Hex(input: string): Promise<string> {
    const data = new TextEncoder().encode(input);
    const digest = await crypto.subtle.digest('SHA-256', data);
    return Array.from(new Uint8Array(digest))
        .map(b => b.toString(16).padStart(2, '0'))
        .join('');
}
