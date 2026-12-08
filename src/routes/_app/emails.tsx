import { useState } from 'react';
import { createFileRoute } from '@tanstack/react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
    Check,
    Copy,
    ShieldCheck,
    Download,
    Loader2,
    Mail,
    Pencil,
    Plus,
    Eye,
    RefreshCw,
    Search,
    Settings,
    Trash2,
    Upload
} from 'lucide-react';

import {
    checkEmailToken,
    createEmail,
    deleteEmail,
    exportEmails,
    getMail,
    importEmails,
    listEmails,
    listMails,
    refreshEmailToken,
    updateEmail
} from '#/server/emails';
import { allPlatforms } from '#/server/platforms';
import { formatDateTime, fromDateTimeLocalValue, toDateTimeLocalValue } from '#/lib/format';
import { toast } from '#/components/ui/toaster';
import { Button } from '#/components/ui/button';
import { Input } from '#/components/ui/input';
import { Textarea } from '#/components/ui/textarea';
import { Label } from '#/components/ui/label';
import { Badge } from '#/components/ui/badge';
import { Checkbox } from '#/components/ui/checkbox';
import { RowActions } from '#/components/row-actions';
import { PaginationBar } from '#/components/pagination-bar';
import { DateTimePicker } from '#/components/date-time-picker';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '#/components/ui/table';
import { Tooltip, TooltipContent, TooltipTrigger } from '#/components/ui/tooltip';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '#/components/ui/dialog';

import type { EmailDTO } from '#/lib/validators';

export const Route = createFileRoute('/_app/emails')({
    component: EmailsPage
});

const PAGE_SIZE = 10;

interface EmailForm {
    email: string;
    password: string;
    clientId: string;
    secondaryEmail: string;
    refreshToken: string;
    accessToken: string;
    expireAt: string;
}

const EMPTY_FORM: EmailForm = {
    email: '',
    password: '',
    clientId: '',
    secondaryEmail: '',
    refreshToken: '',
    accessToken: '',
    expireAt: ''
};

/**
 * One account per line: `邮箱---密码---refresh_token---access_token---expire_at---辅助邮箱`.
 * expire_at is a unix timestamp in seconds (may be fractional). Empty fields are left
 * undefined so an import never blanks existing data.
 */
function parseImportText(text: string) {
    const items: {
        email: string;
        password?: string;
        refreshToken?: string;
        accessToken?: string;
        expireAt?: number;
        secondaryEmail?: string;
    }[] = [];
    let invalid = 0;
    for (const line of text.split(/\r?\n/)) {
        if (!line.trim()) continue;
        const [email, password, refreshToken, accessToken, expireAt, secondaryEmail] = line.split('---').map(v => v.trim());
        const ts = Number(expireAt);
        if (!/^\S+@\S+$/.test(email)) {
            invalid += 1;
            continue;
        }
        items.push({
            email,
            password: password || undefined,
            refreshToken: refreshToken || undefined,
            accessToken: accessToken || undefined,
            expireAt: expireAt && Number.isFinite(ts) ? Math.round(ts * 1000) : undefined,
            secondaryEmail: secondaryEmail || undefined
        });
    }
    return { items, invalid };
}

function formatAddress(a?: { emailAddress?: { name?: string; address?: string } }) {
    const { name, address } = a?.emailAddress ?? {};
    return name && address && name !== address ? `${name} <${address}>` : (address ?? name ?? '—');
}

function mailTime(iso?: string) {
    return iso ? formatDateTime(new Date(iso).getTime()) : '—';
}

/** Render a message body in a script-less sandboxed iframe so the sender's HTML can't touch the app. */
function MailBody({ type, content }: { type?: string; content?: string }) {
    const body = content ?? '';
    const doc =
        type === 'html'
            ? `<base target="_blank"><style>body{margin:0;padding:16px;font:14px/1.5 system-ui,sans-serif;word-break:break-word}img{max-width:100%;height:auto}</style>${body}`
            : `<base target="_blank"><style>body{margin:0;padding:16px;font:14px/1.5 system-ui,sans-serif;white-space:pre-wrap;word-break:break-word}</style>${body.replace(/&/g, '&amp;').replace(/</g, '&lt;')}`;
    return (
        <iframe
            title='mail-body'
            srcDoc={doc}
            sandbox='allow-popups allow-popups-to-escape-sandbox'
            className='min-h-0 w-full flex-1 rounded-md border bg-white'
        />
    );
}

function CopyButton({ value, label }: { value: string; label?: string }) {
    const [copied, setCopied] = useState(false);

    async function copy() {
        try {
            await navigator.clipboard.writeText(value);
            setCopied(true);
            toast.success(label ? `已复制${label}` : '已复制');
            setTimeout(() => setCopied(false), 1500);
        } catch {
            toast.error('复制失败');
        }
    }

    return (
        <Button
            type='button'
            variant='ghost'
            size='icon'
            className='size-6 shrink-0 text-muted-foreground'
            title={label ? `复制${label}` : '复制'}
            onClick={copy}
        >
            {copied ? <Check className='size-3.5 text-green-600' /> : <Copy className='size-3.5' />}
        </Button>
    );
}

function EmailsPage() {
    const queryClient = useQueryClient();

    const [page, setPage] = useState(1);
    const [search, setSearch] = useState('');
    const [appliedSearch, setAppliedSearch] = useState('');

    const [editing, setEditing] = useState<EmailDTO | null>(null);
    const [dialogOpen, setDialogOpen] = useState(false);
    const [form, setForm] = useState<EmailForm>(EMPTY_FORM);
    const [deleteTarget, setDeleteTarget] = useState<EmailDTO | null>(null);

    const [mailTarget, setMailTarget] = useState<EmailDTO | null>(null);
    const [selectedMailId, setSelectedMailId] = useState<string | null>(null);

    const [importOpen, setImportOpen] = useState(false);
    const [importText, setImportText] = useState('');

    const [detailTarget, setDetailTarget] = useState<EmailDTO | null>(null);

    const [configTarget, setConfigTarget] = useState<EmailDTO | null>(null);
    const [configOpen, setConfigOpen] = useState(false);
    const [configForm, setConfigForm] = useState<Record<string, number>>({});

    const platformsQuery = useQuery({
        queryKey: ['all-platforms'],
        queryFn: () => allPlatforms()
    });
    const platforms = platformsQuery.data ?? [];

    const query = useQuery({
        queryKey: ['emails', { page, search: appliedSearch }],
        queryFn: () =>
            listEmails({
                data: { page, pageSize: PAGE_SIZE, search: appliedSearch }
            })
    });

    const mailsQuery = useQuery({
        queryKey: ['mails', mailTarget?.emailId],
        queryFn: () => listMails({ data: { id: mailTarget!.emailId } }),
        enabled: mailTarget !== null,
        retry: false
    });
    const mails = mailsQuery.data ?? [];
    const activeMailId = selectedMailId ?? mails[0]?.id ?? null;

    const mailQuery = useQuery({
        queryKey: ['mail', mailTarget?.emailId, activeMailId],
        queryFn: () => getMail({ data: { id: mailTarget!.emailId, messageId: activeMailId! } }),
        enabled: mailTarget !== null && activeMailId !== null,
        retry: false
    });
    const mail = mailQuery.data;

    function invalidate() {
        void queryClient.invalidateQueries({ queryKey: ['emails'] });
        // bind_count changes ripple into the platform views
        void queryClient.invalidateQueries({ queryKey: ['platforms'] });
        void queryClient.invalidateQueries({ queryKey: ['all-platforms'] });
    }

    const saveMutation = useMutation({
        mutationFn: async () => {
            const payload = {
                email: form.email.trim(),
                password: form.password.trim() || null,
                clientId: form.clientId.trim() || null,
                secondaryEmail: form.secondaryEmail.trim() || null,
                refreshToken: form.refreshToken.trim() || null,
                accessToken: form.accessToken.trim() || null,
                expireAt: fromDateTimeLocalValue(form.expireAt)
            };
            if (editing) {
                return updateEmail({ data: { emailId: editing.emailId, ...payload } });
            }
            return createEmail({ data: payload });
        },
        onSuccess: () => {
            toast.success(editing ? '邮箱已更新' : '邮箱已创建');
            setDialogOpen(false);
            invalidate();
        },
        onError: (err: Error) => toast.error('保存失败', { description: err.message })
    });

    const configMutation = useMutation({
        mutationFn: () => {
            if (!configTarget) throw new Error('未选择邮箱');
            return updateEmail({
                data: { emailId: configTarget.emailId, platformConfig: configForm }
            });
        },
        onSuccess: () => {
            toast.success('平台配置已更新');
            setConfigOpen(false);
            invalidate();
        },
        onError: (err: Error) => toast.error('保存失败', { description: err.message })
    });

    const deleteMutation = useMutation({
        mutationFn: (id: number) => deleteEmail({ data: { id } }),
        onSuccess: () => {
            toast.success('邮箱已删除');
            setDeleteTarget(null);
            invalidate();
        },
        onError: (err: Error) => toast.error('删除失败', { description: err.message })
    });

    const importMutation = useMutation({
        mutationFn: async (text: string) => {
            const { items, invalid } = parseImportText(text);
            if (items.length === 0) throw new Error('没有可导入的有效行。');
            return { ...(await importEmails({ data: { items } })), invalid };
        },
        onSuccess: res => {
            toast.success('导入完成', {
                description: `新增 ${res.inserted} · 更新 ${res.updated} · 失败 ${res.failed}${res.invalid ? ` · 格式无效 ${res.invalid}` : ''}`
            });
            setImportOpen(false);
            setImportText('');
            invalidate();
        },
        onError: (err: Error) => toast.error('导入失败', { description: err.message })
    });

    const checkMutation = useMutation({
        mutationFn: (id: number) => checkEmailToken({ data: { id } }),
        onSuccess: res => {
            if (res.status === 'valid') toast.success('Access Token 有效');
            else toast.error('Access Token 无效或已过期');
        },
        onError: (err: Error) => toast.error('检查失败', { description: err.message })
    });

    const refreshMutation = useMutation({
        mutationFn: (id: number) => refreshEmailToken({ data: { id } }),
        onSuccess: () => {
            toast.success('Token 已刷新');
            invalidate();
        },
        onError: (err: Error) => toast.error('刷新失败', { description: err.message })
    });

    const exportMutation = useMutation({
        mutationFn: () => exportEmails({ data: { search: appliedSearch } }),
        onSuccess: rows => {
            const blob = new Blob([JSON.stringify(rows, null, 2)], {
                type: 'application/json'
            });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `emails-export-${new Date().toISOString().slice(0, 10)}.json`;
            a.click();
            URL.revokeObjectURL(url);
            toast.success(`已导出 ${rows.length} 条记录`);
        },
        onError: (err: Error) => toast.error('导出失败', { description: err.message })
    });

    function openCreate() {
        setEditing(null);
        setForm(EMPTY_FORM);
        setDialogOpen(true);
    }

    function openEdit(row: EmailDTO) {
        setEditing(row);
        setForm({
            email: row.email,
            password: row.password ?? '',
            clientId: row.clientId ?? '',
            secondaryEmail: row.secondaryEmail ?? '',
            refreshToken: row.refreshToken ?? '',
            accessToken: row.accessToken ?? '',
            expireAt: toDateTimeLocalValue(row.expireAt)
        });
        setDialogOpen(true);
    }

    function openConfig(row: EmailDTO) {
        setConfigTarget(row);
        const config: Record<string, number> = {};
        for (const p of platforms) {
            config[String(p.platformId)] = row.platformConfig[p.platformId] === 1 ? 1 : 0;
        }
        setConfigForm(config);
        setConfigOpen(true);
    }

    const data = query.data;
    const rows = data?.rows ?? [];

    return (
        <div className='flex h-full flex-col gap-4'>
            <div className='flex flex-wrap items-center justify-between gap-3'>
                <form
                    className='flex w-full max-w-sm items-center gap-2 sm:w-auto sm:flex-1'
                    onSubmit={e => {
                        e.preventDefault();
                        setPage(1);
                        setAppliedSearch(search.trim());
                    }}
                >
                    <div className='relative flex-1'>
                        <Search className='pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground' />
                        <Input placeholder='搜索邮箱地址…' className='pl-8' value={search} onChange={e => setSearch(e.target.value)} />
                    </div>
                    <Button type='submit' variant='secondary'>
                        <Search />
                        查询
                    </Button>
                </form>
                <div className='flex flex-wrap items-center gap-2'>
                    <Button variant='outline' onClick={() => setImportOpen(true)}>
                        <Upload />
                        导入
                    </Button>
                    <Button variant='outline' onClick={() => exportMutation.mutate()} disabled={exportMutation.isPending}>
                        {exportMutation.isPending ? <Loader2 className='animate-spin' /> : <Download />}
                        导出
                    </Button>
                    <Button onClick={openCreate}>
                        <Plus />
                        新增邮箱
                    </Button>
                </div>
            </div>

            <div className='min-h-0 flex-1 overflow-auto rounded-lg border'>
                <Table>
                    <TableHeader>
                        <TableRow>
                            <TableHead className='w-16'>ID</TableHead>
                            <TableHead>邮箱</TableHead>
                            <TableHead>密码</TableHead>
                            <TableHead>Access Token</TableHead>
                            <TableHead>Refresh Token</TableHead>
                            <TableHead className='w-44'>过期时间</TableHead>
                            <TableHead className='w-px'>操作</TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {query.isLoading ? (
                            <TableRow>
                                <TableCell colSpan={8} className='h-24 text-center'>
                                    <Loader2 className='mx-auto size-5 animate-spin text-muted-foreground' />
                                </TableCell>
                            </TableRow>
                        ) : rows.length === 0 ? (
                            <TableRow>
                                <TableCell colSpan={8} className='h-24 text-center text-muted-foreground'>
                                    暂无邮箱
                                </TableCell>
                            </TableRow>
                        ) : (
                            rows.map(row => (
                                <TableRow key={row.emailId}>
                                    <TableCell className='text-muted-foreground'>{row.emailId}</TableCell>
                                    <TableCell className='font-medium'>
                                        <div className='flex items-center gap-1'>
                                            <span className='break-all'>{row.email}</span>
                                            <CopyButton value={row.email} label='邮箱' />
                                        </div>
                                    </TableCell>
                                    <TableCell className='text-muted-foreground'>
                                        {row.password ? (
                                            <div className='flex items-center gap-1'>
                                                <span className='font-mono text-xs break-all'>{row.password}</span>
                                                <CopyButton value={row.password} label='密码' />
                                            </div>
                                        ) : (
                                            '—'
                                        )}
                                    </TableCell>
                                    <TableCell className='text-muted-foreground'>
                                        {row.accessToken ? (
                                            <div className='flex items-center gap-1'>
                                                <Tooltip>
                                                    <TooltipTrigger asChild>
                                                        <span className='block max-w-40 cursor-default truncate font-mono text-xs'>
                                                            {row.accessToken}
                                                        </span>
                                                    </TooltipTrigger>
                                                    <TooltipContent className='max-w-xs break-all'>{row.accessToken}</TooltipContent>
                                                </Tooltip>
                                                <CopyButton value={row.accessToken} label='Access Token' />
                                            </div>
                                        ) : (
                                            '—'
                                        )}
                                    </TableCell>
                                    <TableCell className='text-muted-foreground'>
                                        {row.refreshToken ? (
                                            <div className='flex items-center gap-1'>
                                                <Tooltip>
                                                    <TooltipTrigger asChild>
                                                        <span className='block max-w-40 cursor-default truncate font-mono text-xs'>
                                                            {row.refreshToken}
                                                        </span>
                                                    </TooltipTrigger>
                                                    <TooltipContent className='max-w-xs break-all'>{row.refreshToken}</TooltipContent>
                                                </Tooltip>
                                                <CopyButton value={row.refreshToken} label='Refresh Token' />
                                            </div>
                                        ) : (
                                            '—'
                                        )}
                                    </TableCell>
                                    <TableCell className='text-muted-foreground'>{formatDateTime(row.expireAt)}</TableCell>
                                    <TableCell>
                                        <RowActions
                                            actions={[
                                                { label: '详情', icon: <Eye />, onClick: () => setDetailTarget(row) },
                                                { label: '编辑', icon: <Pencil />, onClick: () => openEdit(row) },
                                                { label: '检查', icon: <ShieldCheck />, onClick: () => checkMutation.mutate(row.emailId) },
                                                { label: '刷新', icon: <RefreshCw />, onClick: () => refreshMutation.mutate(row.emailId) },
                                                {
                                                    label: '邮件',
                                                    icon: <Mail />,
                                                    onClick: () => {
                                                        setSelectedMailId(null);
                                                        setMailTarget(row);
                                                    }
                                                },
                                                { label: '配置', icon: <Settings />, onClick: () => openConfig(row) },
                                                { label: '删除', icon: <Trash2 />, onClick: () => setDeleteTarget(row), destructive: true }
                                            ]}
                                        />
                                    </TableCell>
                                </TableRow>
                            ))
                        )}
                    </TableBody>
                </Table>
            </div>

            <PaginationBar
                page={data?.page ?? page}
                pageSize={data?.pageSize ?? PAGE_SIZE}
                total={data?.total ?? 0}
                totalPages={data?.totalPages ?? 1}
                onPageChange={setPage}
            />

            {/* detail */}
            <Dialog open={detailTarget !== null} onOpenChange={open => !open && setDetailTarget(null)}>
                <DialogContent className='max-h-[90vh] overflow-y-auto sm:max-w-lg'>
                    <DialogHeader>
                        <DialogTitle>邮箱详情</DialogTitle>
                        <DialogDescription>{detailTarget?.email}</DialogDescription>
                    </DialogHeader>
                    {detailTarget && (
                        <dl className='space-y-3 text-sm'>
                            {[
                                ['辅助邮箱', detailTarget.secondaryEmail],
                                ['客户端ID', detailTarget.clientId]
                            ].map(([label, value]) => (
                                <div key={label} className='flex items-center justify-between gap-4'>
                                    <dt className='shrink-0 text-muted-foreground'>{label}</dt>
                                    <dd className='flex min-w-0 items-center gap-1'>
                                        {value ? (
                                            <>
                                                <span className='break-all font-mono text-xs'>{value}</span>
                                                <CopyButton value={value} label={label ?? undefined} />
                                            </>
                                        ) : (
                                            '—'
                                        )}
                                    </dd>
                                </div>
                            ))}
                            <div className='flex items-center justify-between gap-4'>
                                <dt className='shrink-0 text-muted-foreground'>创建时间</dt>
                                <dd>{formatDateTime(detailTarget.createDate)}</dd>
                            </div>
                            <div className='flex items-center justify-between gap-4'>
                                <dt className='shrink-0 text-muted-foreground'>更新时间</dt>
                                <dd>{formatDateTime(detailTarget.updateDate)}</dd>
                            </div>
                            <div className='flex items-start justify-between gap-4'>
                                <dt className='shrink-0 text-muted-foreground'>平台绑定</dt>
                                <dd className='flex flex-wrap justify-end gap-1'>
                                    {(() => {
                                        const bound = platforms.filter(p => detailTarget.platformConfig[p.platformId] === 1);
                                        if (bound.length === 0) return <span className='text-muted-foreground'>未绑定</span>;
                                        return bound.map(p => <Badge key={p.platformId}>{p.platformName}</Badge>);
                                    })()}
                                </dd>
                            </div>
                        </dl>
                    )}
                </DialogContent>
            </Dialog>

            {/* mails */}
            <Dialog open={mailTarget !== null} onOpenChange={open => !open && setMailTarget(null)}>
                <DialogContent className='flex h-[85vh] flex-col gap-3 sm:max-w-6xl'>
                    <DialogHeader className='text-left'>
                        <DialogTitle>邮件管理</DialogTitle>
                        <DialogDescription>{mailTarget?.email}</DialogDescription>
                    </DialogHeader>
                    {mailsQuery.isLoading ? (
                        <Loader2 className='mx-auto mt-10 size-5 animate-spin text-muted-foreground' />
                    ) : mailsQuery.error ? (
                        <p className='text-sm text-destructive'>{(mailsQuery.error as Error).message}</p>
                    ) : mails.length === 0 ? (
                        <p className='text-sm text-muted-foreground'>收件箱为空</p>
                    ) : (
                        <div className='flex min-h-0 flex-1 gap-3'>
                            <ul className='w-72 shrink-0 divide-y overflow-y-auto rounded-md border'>
                                {mails.map(m => (
                                    <li key={m.id}>
                                        <button
                                            type='button'
                                            onClick={() => setSelectedMailId(m.id)}
                                            className={`w-full px-3 py-2 text-left text-sm hover:bg-accent ${m.id === activeMailId ? 'bg-accent' : ''}`}
                                        >
                                            <div className='flex items-center justify-between gap-2'>
                                                <span className={`truncate ${m.isRead ? '' : 'font-semibold'}`}>
                                                    {m.from?.emailAddress?.name || m.from?.emailAddress?.address || '—'}
                                                </span>
                                                <span className='shrink-0 text-xs text-muted-foreground'>
                                                    {m.receivedDateTime ? new Date(m.receivedDateTime).toLocaleDateString() : ''}
                                                </span>
                                            </div>
                                            <div className='truncate'>{m.subject || '(无主题)'}</div>
                                            <div className='truncate text-xs text-muted-foreground'>{m.bodyPreview}</div>
                                        </button>
                                    </li>
                                ))}
                            </ul>
                            <div className='flex min-w-0 flex-1 flex-col gap-3'>
                                {mailQuery.isLoading ? (
                                    <Loader2 className='mx-auto mt-10 size-5 animate-spin text-muted-foreground' />
                                ) : mailQuery.error ? (
                                    <p className='text-sm text-destructive'>{(mailQuery.error as Error).message}</p>
                                ) : mail ? (
                                    <>
                                        <div className='space-y-1 text-sm'>
                                            <h3 className='text-base font-semibold break-words'>{mail.subject || '(无主题)'}</h3>
                                            <div className='text-muted-foreground'>发件人：{formatAddress(mail.from)}</div>
                                            <div className='text-muted-foreground break-all'>
                                                收件人：{mail.toRecipients?.map(formatAddress).join(', ') || '—'}
                                            </div>
                                            <div className='text-muted-foreground'>时间：{mailTime(mail.receivedDateTime)}</div>
                                        </div>
                                        <MailBody type={mail.body?.contentType} content={mail.body?.content} />
                                    </>
                                ) : null}
                            </div>
                        </div>
                    )}
                </DialogContent>
            </Dialog>

            {/* import */}
            <Dialog open={importOpen} onOpenChange={setImportOpen}>
                <DialogContent className='max-h-[90vh] overflow-y-auto sm:max-w-2xl'>
                    <DialogHeader className='text-left'>
                        <DialogTitle>导入邮箱</DialogTitle>
                        <DialogDescription>
                            每行一个账号，格式：邮箱---密码---refresh_token---access_token---expire_at---辅助邮箱。邮箱已存在则更新，留空的字段不会覆盖原值。
                        </DialogDescription>
                    </DialogHeader>
                    <Textarea
                        value={importText}
                        onChange={e => setImportText(e.target.value)}
                        placeholder='name@outlook.com---password---refresh_token---access_token---1796714868.584575---backup@example.com'
                        className='h-64 field-sizing-fixed overflow-auto font-mono text-xs break-all'
                    />
                    <DialogFooter>
                        <Button type='button' variant='outline' onClick={() => setImportOpen(false)}>
                            取消
                        </Button>
                        <Button onClick={() => importMutation.mutate(importText)} disabled={importMutation.isPending || !importText.trim()}>
                            {importMutation.isPending ? <Loader2 className='animate-spin' /> : null}
                            导入
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* create / edit */}
            <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
                <DialogContent className='max-h-[90vh] overflow-y-auto sm:max-w-2xl'>
                    <form
                        onSubmit={e => {
                            e.preventDefault();
                            if (!form.email.trim()) return;
                            saveMutation.mutate();
                        }}
                    >
                        <DialogHeader className='text-left'>
                            <DialogTitle>{editing ? '编辑邮箱' : '新增邮箱'}</DialogTitle>
                            <DialogDescription>填写邮箱账号信息。平台绑定请在列表「配置」中设置。</DialogDescription>
                        </DialogHeader>
                        <div className='grid grid-cols-1 gap-4 py-4 sm:grid-cols-2'>
                            <div className='space-y-2'>
                                <Label htmlFor='email'>邮箱地址</Label>
                                <Input
                                    id='email'
                                    type='email'
                                    value={form.email}
                                    onChange={e => setForm({ ...form, email: e.target.value })}
                                    placeholder='name@outlook.com'
                                    autoFocus
                                    required
                                />
                            </div>
                            <div className='space-y-2'>
                                <Label htmlFor='password'>密码</Label>
                                <Input id='password' value={form.password} onChange={e => setForm({ ...form, password: e.target.value })} />
                            </div>
                            <div className='space-y-2'>
                                <Label htmlFor='accessToken'>Access Token</Label>
                                <Input
                                    id='accessToken'
                                    value={form.accessToken}
                                    onChange={e => setForm({ ...form, accessToken: e.target.value })}
                                />
                            </div>
                            <div className='space-y-2'>
                                <Label htmlFor='refreshToken'>Refresh Token</Label>
                                <Input
                                    id='refreshToken'
                                    value={form.refreshToken}
                                    onChange={e => setForm({ ...form, refreshToken: e.target.value })}
                                />
                            </div>
                            <div className='space-y-2'>
                                <Label htmlFor='secondaryEmail'>辅助邮箱</Label>
                                <Input
                                    id='secondaryEmail'
                                    type='email'
                                    value={form.secondaryEmail}
                                    onChange={e => setForm({ ...form, secondaryEmail: e.target.value })}
                                />
                            </div>
                            <div className='space-y-2'>
                                <Label htmlFor='clientId'>客户端ID</Label>
                                <Input id='clientId' value={form.clientId} onChange={e => setForm({ ...form, clientId: e.target.value })} />
                            </div>
                            <div className='space-y-2'>
                                <Label htmlFor='expireAt'>过期时间</Label>
                                <DateTimePicker
                                    id='expireAt'
                                    value={form.expireAt}
                                    onChange={value => setForm({ ...form, expireAt: value })}
                                />
                            </div>
                        </div>
                        <DialogFooter>
                            <Button type='button' variant='outline' onClick={() => setDialogOpen(false)}>
                                取消
                            </Button>
                            <Button type='submit' disabled={saveMutation.isPending}>
                                {saveMutation.isPending ? <Loader2 className='animate-spin' /> : null}
                                保存
                            </Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>

            {/* platform config */}
            <Dialog
                open={configOpen}
                onOpenChange={open => {
                    setConfigOpen(open);
                    if (!open) setConfigTarget(null);
                }}
            >
                <DialogContent className='max-h-[90vh] overflow-y-auto sm:max-w-lg'>
                    <DialogHeader>
                        <DialogTitle>平台配置</DialogTitle>
                        <DialogDescription>为「{configTarget?.email}」选择要绑定的平台。</DialogDescription>
                    </DialogHeader>
                    <div className='py-4'>
                        {platforms.length === 0 ? (
                            <p className='text-sm text-muted-foreground'>暂无平台，请先在「平台管理」中创建。</p>
                        ) : (
                            <div className='grid grid-cols-2 gap-2 rounded-md border p-3'>
                                {platforms.map(p => {
                                    const id = String(p.platformId);
                                    const checked = configForm[id] === 1;
                                    return (
                                        <label key={p.platformId} className='flex items-center gap-2 text-sm'>
                                            <Checkbox
                                                checked={checked}
                                                onCheckedChange={v =>
                                                    setConfigForm({
                                                        ...configForm,
                                                        [id]: v === true ? 1 : 0
                                                    })
                                                }
                                            />
                                            {p.platformName}
                                        </label>
                                    );
                                })}
                            </div>
                        )}
                    </div>
                    <DialogFooter>
                        <Button type='button' variant='outline' onClick={() => setConfigOpen(false)}>
                            取消
                        </Button>
                        <Button onClick={() => configMutation.mutate()} disabled={configMutation.isPending || platforms.length === 0}>
                            {configMutation.isPending ? <Loader2 className='animate-spin' /> : null}
                            保存
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* delete */}
            <Dialog open={deleteTarget !== null} onOpenChange={open => !open && setDeleteTarget(null)}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>删除邮箱</DialogTitle>
                        <DialogDescription>确定要删除「{deleteTarget?.email}」吗？此操作无法撤销。</DialogDescription>
                    </DialogHeader>
                    <DialogFooter>
                        <Button variant='outline' onClick={() => setDeleteTarget(null)}>
                            取消
                        </Button>
                        <Button
                            variant='destructive'
                            disabled={deleteMutation.isPending}
                            onClick={() => deleteTarget && deleteMutation.mutate(deleteTarget.emailId)}
                        >
                            {deleteMutation.isPending ? <Loader2 className='animate-spin' /> : null}
                            删除
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </div>
    );
}
