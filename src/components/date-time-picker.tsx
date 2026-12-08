import * as React from 'react';
import { CalendarIcon } from 'lucide-react';

import { cn } from 'cn';
import { formatDateTime, toDateTimeLocalValue } from '#/lib/format';
import { Button } from '#/components/ui/button';
import { Calendar } from '#/components/ui/calendar';
import { Popover, PopoverContent, PopoverTrigger } from '#/components/ui/popover';

interface DateTimePickerProps {
    id?: string;
    /** `datetime-local` string: `YYYY-MM-DDTHH:mm` (empty when unset). */
    value: string;
    onChange: (value: string) => void;
    placeholder?: string;
}

const HOURS = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, '0'));
const MINUTES = Array.from({ length: 60 }, (_, i) => String(i).padStart(2, '0'));

function TimeColumn({
    values,
    selected,
    onSelect,
    label
}: {
    values: string[];
    selected: string;
    onSelect: (value: string) => void;
    label: string;
}) {
    return (
        <div aria-label={label} className='flex max-h-[17rem] w-14 flex-col gap-1 overflow-y-auto p-2'>
            {values.map(v => (
                <Button
                    key={v}
                    type='button'
                    variant={v === selected ? 'default' : 'ghost'}
                    size='sm'
                    className='w-full justify-center font-mono'
                    onClick={() => onSelect(v)}
                >
                    {v}
                </Button>
            ))}
        </div>
    );
}

export function DateTimePicker({ id, value, onChange, placeholder = '选择时间' }: DateTimePickerProps) {
    const [open, setOpen] = React.useState(false);

    const parsed = value ? new Date(value) : undefined;
    const date = parsed && !Number.isNaN(parsed.getTime()) ? parsed : undefined;

    const hour = date ? String(date.getHours()).padStart(2, '0') : '00';
    const minute = date ? String(date.getMinutes()).padStart(2, '0') : '00';

    function emit(next: Date) {
        onChange(toDateTimeLocalValue(next.getTime()));
    }

    function handleDaySelect(day: Date | undefined) {
        if (!day) return;
        const base = date ?? new Date();
        const next = new Date(day);
        next.setHours(base.getHours(), base.getMinutes(), 0, 0);
        emit(next);
    }

    function handleHour(h: string) {
        const next = new Date(date ?? new Date());
        next.setHours(Number(h), next.getMinutes(), 0, 0);
        emit(next);
    }

    function handleMinute(m: string) {
        const next = new Date(date ?? new Date());
        next.setMinutes(Number(m), 0, 0);
        emit(next);
    }

    return (
        <Popover open={open} onOpenChange={setOpen}>
            <PopoverTrigger asChild>
                <Button
                    id={id}
                    type='button'
                    variant='outline'
                    className={cn('w-full justify-start text-left font-normal', !date && 'text-muted-foreground')}
                >
                    <CalendarIcon className='mr-2 size-4' />
                    {date ? formatDateTime(date.getTime()) : placeholder}
                </Button>
            </PopoverTrigger>
            <PopoverContent className='w-auto p-0' align='start'>
                <div className='flex'>
                    <Calendar mode='single' selected={date} onSelect={handleDaySelect} defaultMonth={date} autoFocus />
                    <div className='flex border-l'>
                        <TimeColumn label='小时' values={HOURS} selected={hour} onSelect={handleHour} />
                        <TimeColumn label='分钟' values={MINUTES} selected={minute} onSelect={handleMinute} />
                    </div>
                </div>
                <div className='flex items-center justify-between border-t p-2'>
                    <Button
                        type='button'
                        variant='ghost'
                        size='sm'
                        onClick={() => {
                            onChange('');
                            setOpen(false);
                        }}
                    >
                        清除
                    </Button>
                    <Button type='button' size='sm' onClick={() => setOpen(false)}>
                        确定
                    </Button>
                </div>
            </PopoverContent>
        </Popover>
    );
}
