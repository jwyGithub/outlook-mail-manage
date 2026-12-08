import { ChevronLeft, ChevronRight } from 'lucide-react';

import { Button } from '#/components/ui/button';

interface PaginationBarProps {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
    onPageChange: (page: number) => void;
}

export function PaginationBar({ page, pageSize, total, totalPages, onPageChange }: PaginationBarProps) {
    const from = total === 0 ? 0 : (page - 1) * pageSize + 1;
    const to = Math.min(page * pageSize, total);

    return (
        <div className='flex flex-wrap items-center justify-between gap-3 py-1 text-sm'>
            <p className='text-muted-foreground'>{total === 0 ? 'No results' : `Showing ${from}–${to} of ${total}`}</p>
            <div className='flex items-center gap-2'>
                <Button variant='outline' size='sm' disabled={page <= 1} onClick={() => onPageChange(page - 1)}>
                    <ChevronLeft />
                    Prev
                </Button>
                <span className='min-w-20 text-center text-muted-foreground'>
                    Page {page} / {totalPages}
                </span>
                <Button variant='outline' size='sm' disabled={page >= totalPages} onClick={() => onPageChange(page + 1)}>
                    Next
                    <ChevronRight />
                </Button>
            </div>
        </div>
    );
}
