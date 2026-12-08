import * as React from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { DayPicker, getDefaultClassNames, type ChevronProps } from 'react-day-picker';
import 'react-day-picker/style.css';

import { cn } from 'cn';

function CalendarChevron({ orientation, className }: ChevronProps) {
    const Icon = orientation === 'left' ? ChevronLeft : ChevronRight;
    return <Icon className={cn('size-4', className)} />;
}

function Calendar({ className, classNames, ...props }: React.ComponentProps<typeof DayPicker>) {
    const defaults = getDefaultClassNames();

    return (
        <DayPicker
            data-slot='calendar'
            className={cn('p-3', className)}
            style={
                {
                    '--rdp-accent-color': 'var(--primary)',
                    '--rdp-accent-background-color': 'var(--accent)',
                    '--rdp-today-color': 'var(--primary)',
                    '--rdp-day-width': '2.25rem',
                    '--rdp-day-height': '2.25rem',
                    '--rdp-day_button-width': '2.25rem',
                    '--rdp-day_button-height': '2.25rem',
                    '--rdp-day_button-border-radius': 'var(--radius)',
                    '--rdp-day_button-border': 'none',
                    '--rdp-selected-border': 'none',
                    '--rdp-nav_button-width': '2rem',
                    '--rdp-nav_button-height': '2rem'
                } as React.CSSProperties
            }
            components={{ Chevron: CalendarChevron }}
            classNames={{
                caption_label: cn(defaults.caption_label, 'text-sm font-medium'),
                button_previous: cn(defaults.button_previous, 'rounded-md hover:bg-accent hover:text-accent-foreground'),
                button_next: cn(defaults.button_next, 'rounded-md hover:bg-accent hover:text-accent-foreground'),
                weekday: cn(defaults.weekday, 'text-xs font-normal text-muted-foreground'),
                day_button: cn(defaults.day_button, 'rounded-md transition-colors hover:bg-accent hover:text-accent-foreground'),
                today: cn(defaults.today, 'font-semibold'),
                selected: cn(
                    defaults.selected,
                    '!text-sm !font-normal [&_.rdp-day_button]:bg-primary [&_.rdp-day_button]:text-primary-foreground [&_.rdp-day_button]:hover:bg-primary'
                ),
                outside: cn(defaults.outside, 'text-muted-foreground'),
                disabled: cn(defaults.disabled, 'opacity-40'),
                ...classNames
            }}
            {...props}
        />
    );
}

export { Calendar };
