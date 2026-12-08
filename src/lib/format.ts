/** Formatting helpers shared across the management tables. */

/** Format an epoch-ms timestamp as a compact local date-time string. */
export function formatDateTime(ms: number | null | undefined): string {
    if (ms == null) return '—';
    const d = new Date(ms);
    if (Number.isNaN(d.getTime())) return '—';
    return d.toLocaleString(undefined, {
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit'
    });
}

/** Epoch-ms -> value for an `<input type="datetime-local">` (local time). */
export function toDateTimeLocalValue(ms: number | null | undefined): string {
    if (ms == null) return '';
    const d = new Date(ms);
    if (Number.isNaN(d.getTime())) return '';
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** `<input type="datetime-local">` value -> epoch ms (or null when empty). */
export function fromDateTimeLocalValue(value: string): number | null {
    if (!value) return null;
    const ms = new Date(value).getTime();
    return Number.isNaN(ms) ? null : ms;
}
