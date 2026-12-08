import * as React from 'react';
import { CheckCircle2, Info, XCircle, X } from 'lucide-react';

import { cn } from 'cn';

/**
 * A tiny, dependency-free toast system (sonner is not installed). Exposes a
 * `toast` helper callable from anywhere and a `<Toaster />` component mounted
 * once at the app root.
 */

type ToastVariant = 'default' | 'success' | 'error' | 'info';

interface ToastRecord {
    id: number;
    title: string;
    description?: string;
    variant: ToastVariant;
    duration: number;
}

type Listener = (toasts: ToastRecord[]) => void;

let toasts: ToastRecord[] = [];
const listeners = new Set<Listener>();
let counter = 0;

function emit() {
    for (const l of listeners) l([...toasts]);
}

function dismiss(id: number) {
    toasts = toasts.filter(t => t.id !== id);
    emit();
}

function push(title: string, opts?: { description?: string; variant?: ToastVariant; duration?: number }) {
    const id = ++counter;
    const record: ToastRecord = {
        id,
        title,
        description: opts?.description,
        variant: opts?.variant ?? 'default',
        duration: opts?.duration ?? 4000
    };
    toasts = [...toasts, record];
    emit();
    if (record.duration > 0) {
        setTimeout(() => dismiss(id), record.duration);
    }
    return id;
}

export const toast = Object.assign((title: string, opts?: { description?: string; duration?: number }) => push(title, opts), {
    success: (title: string, opts?: { description?: string; duration?: number }) => push(title, { ...opts, variant: 'success' }),
    error: (title: string, opts?: { description?: string; duration?: number }) => push(title, { ...opts, variant: 'error' }),
    info: (title: string, opts?: { description?: string; duration?: number }) => push(title, { ...opts, variant: 'info' }),
    dismiss
});

const variantIcon: Record<ToastVariant, React.ReactNode> = {
    default: null,
    success: <CheckCircle2 className='size-4 text-emerald-500' />,
    error: <XCircle className='size-4 text-destructive' />,
    info: <Info className='size-4 text-sky-500' />
};

export function Toaster() {
    const [items, setItems] = React.useState<ToastRecord[]>([]);

    React.useEffect(() => {
        listeners.add(setItems);
        setItems([...toasts]);
        return () => {
            listeners.delete(setItems);
        };
    }, []);

    return (
        <div className='pointer-events-none fixed top-4 right-4 z-100 flex w-full max-w-sm flex-col gap-2'>
            {items.map(t => (
                <div
                    key={t.id}
                    className={cn(
                        'pointer-events-auto flex items-start gap-3 rounded-lg border bg-popover p-4 text-popover-foreground shadow-lg',
                        'data-[variant=error]:border-destructive/40'
                    )}
                    data-variant={t.variant}
                    role='status'
                >
                    {variantIcon[t.variant]}
                    <div className='flex-1 space-y-1'>
                        <p className='text-sm font-medium leading-none'>{t.title}</p>
                        {t.description ? <p className='text-sm text-muted-foreground'>{t.description}</p> : null}
                    </div>
                    <button
                        type='button'
                        onClick={() => dismiss(t.id)}
                        className='text-muted-foreground transition-colors hover:text-foreground'
                        aria-label='Dismiss'
                    >
                        <X className='size-4' />
                    </button>
                </div>
            ))}
        </div>
    );
}
