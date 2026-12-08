import { MoreHorizontal } from 'lucide-react';

import { Button } from '#/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '#/components/ui/dropdown-menu';

import type { ReactNode } from 'react';

export interface RowAction {
    label: string;
    icon: ReactNode;
    onClick: () => void;
    destructive?: boolean;
}

const MAX_VISIBLE = 2;

/** Table operation cell: at most 2 inline buttons, the rest fold into a "更多" dropdown. */
export function RowActions({ actions }: { actions: RowAction[] }) {
    const visible = actions.slice(0, MAX_VISIBLE);
    const overflow = actions.slice(MAX_VISIBLE);

    return (
        <div className='flex justify-start gap-1 whitespace-nowrap'>
            {visible.map(a => (
                <Button
                    key={a.label}
                    variant='ghost'
                    size='sm'
                    className={a.destructive ? 'text-destructive hover:text-destructive' : undefined}
                    onClick={a.onClick}
                >
                    {a.icon}
                    {a.label}
                </Button>
            ))}
            {overflow.length > 0 && (
                <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                        <Button variant='ghost' size='sm'>
                            <MoreHorizontal />
                            更多
                        </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align='end'>
                        {overflow.map(a => (
                            <DropdownMenuItem key={a.label} variant={a.destructive ? 'destructive' : 'default'} onSelect={a.onClick}>
                                {a.icon}
                                {a.label}
                            </DropdownMenuItem>
                        ))}
                    </DropdownMenuContent>
                </DropdownMenu>
            )}
        </div>
    );
}
