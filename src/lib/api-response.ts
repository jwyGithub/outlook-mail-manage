/** Helpers for building JSON responses in the public Open API routes. */

export function json(data: unknown, init?: ResponseInit): Response {
    return new Response(JSON.stringify(data), {
        ...init,
        headers: { 'content-type': 'application/json', ...init?.headers }
    });
}

export function errorJson(status: number, error: string, message?: string): Response {
    return json({ error, message }, { status });
}

/** Parse `page` / `pageSize` / `search` from a request URL with safe bounds. */
export function parseListParams(url: URL): {
    page: number;
    pageSize: number;
    search: string;
} {
    const page = Math.max(1, Number(url.searchParams.get('page')) || 1);
    const rawSize = Number(url.searchParams.get('pageSize')) || 10;
    const pageSize = Math.min(100, Math.max(1, rawSize));
    const search = (url.searchParams.get('search') ?? '').trim();
    return { page, pageSize, search };
}
