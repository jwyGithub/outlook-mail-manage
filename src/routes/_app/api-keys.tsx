import { useState } from 'react';
import { createFileRoute } from '@tanstack/react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Copy, KeyRound, Loader2, Pencil, Plus, Search, Trash2 } from 'lucide-react';

import { createApiKey, deleteApiKey, listApiKeys, updateApiKey } from '#/server/apiKeys';
import { formatDateTime } from '#/lib/format';
import { toast } from '#/components/ui/toaster';
import { Button } from '#/components/ui/button';
import { Input } from '#/components/ui/input';
import { Label } from '#/components/ui/label';
import { Badge } from '#/components/ui/badge';
import { Switch } from '#/components/ui/switch';
import { RowActions } from '#/components/row-actions';
import { PaginationBar } from '#/components/pagination-bar';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '#/components/ui/table';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '#/components/ui/dialog';

import type { ApiKeyDTO } from '#/lib/validators';

export const Route = createFileRoute('/_app/api-keys')({
    component: ApiKeysPage
});

const PAGE_SIZE = 10;

function ApiKeysPage() {
    const queryClient = useQueryClient();
    const [page, setPage] = useState(1);
    const [search, setSearch] = useState('');
    const [appliedSearch, setAppliedSearch] = useState('');

    const [editing, setEditing] = useState<ApiKeyDTO | null>(null);
    const [dialogOpen, setDialogOpen] = useState(false);
    const [name, setName] = useState('');
    const [deleteTarget, setDeleteTarget] = useState<ApiKeyDTO | null>(null);
    const [newToken, setNewToken] = useState<string | null>(null);

    const query = useQuery({
        queryKey: ['api-keys', { page, search: appliedSearch }],
        queryFn: () =>
            listApiKeys({
                data: { page, pageSize: PAGE_SIZE, search: appliedSearch }
            })
    });

    function invalidate() {
        void queryClient.invalidateQueries({ queryKey: ['api-keys'] });
    }

    const saveMutation = useMutation({
        mutationFn: async () => {
            if (editing) {
                await updateApiKey({
                    data: { apiKeyId: editing.apiKeyId, name: name.trim() }
                });
                return null;
            }
            const res = await createApiKey({ data: { name: name.trim() } });
            return res.token;
        },
        onSuccess: token => {
            setDialogOpen(false);
            invalidate();
            if (token) {
                setNewToken(token);
                toast.success('API Key 已创建');
            } else {
                toast.success('API Key 已更新');
            }
        },
        onError: (err: Error) => toast.error('保存失败', { description: err.message })
    });

    const toggleMutation = useMutation({
        mutationFn: (row: ApiKeyDTO) => updateApiKey({ data: { apiKeyId: row.apiKeyId, enabled: !row.enabled } }),
        onSuccess: () => invalidate(),
        onError: (err: Error) => toast.error('更新失败', { description: err.message })
    });

    const deleteMutation = useMutation({
        mutationFn: (id: number) => deleteApiKey({ data: { id } }),
        onSuccess: () => {
            toast.success('API Key 已删除');
            setDeleteTarget(null);
            invalidate();
        },
        onError: (err: Error) => toast.error('删除失败', { description: err.message })
    });

    function openCreate() {
        setEditing(null);
        setName('');
        setDialogOpen(true);
    }

    function openEdit(row: ApiKeyDTO) {
        setEditing(row);
        setName(row.name);
        setDialogOpen(true);
    }

    async function copyText(text: string) {
        try {
            await navigator.clipboard.writeText(text);
            toast.success('已复制到剪贴板');
        } catch {
            toast.error('复制失败，请手动复制');
        }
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
                        <Input placeholder='搜索名称…' className='pl-8' value={search} onChange={e => setSearch(e.target.value)} />
                    </div>
                    <Button type='submit' variant='secondary'>
                        <Search />
                        查询
                    </Button>
                </form>
                <Button onClick={openCreate}>
                    <Plus />
                    新增 API Key
                </Button>
            </div>

            <div className='min-h-0 flex-1 overflow-auto rounded-lg border'>
                <Table>
                    <TableHeader>
                        <TableRow>
                            <TableHead className='w-20'>ID</TableHead>
                            <TableHead>名称</TableHead>
                            <TableHead>令牌前缀</TableHead>
                            <TableHead className='w-20'>启用</TableHead>
                            <TableHead className='w-24'>状态</TableHead>
                            <TableHead className='w-44'>最近使用</TableHead>
                            <TableHead className='w-44'>创建时间</TableHead>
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
                                    暂无 API Key
                                </TableCell>
                            </TableRow>
                        ) : (
                            rows.map(row => (
                                <TableRow key={row.apiKeyId}>
                                    <TableCell className='text-muted-foreground'>{row.apiKeyId}</TableCell>
                                    <TableCell className='font-medium'>{row.name}</TableCell>
                                    <TableCell>
                                        <div className='flex items-center gap-1.5'>
                                            <code className='rounded bg-muted px-1.5 py-0.5 text-xs'>{row.keyPrefix}…</code>
                                            <Button
                                                variant='ghost'
                                                size='icon'
                                                className='size-6'
                                                aria-label='复制完整令牌'
                                                title={row.token ? '复制完整令牌' : '旧密钥未保存完整令牌，无法复制'}
                                                disabled={!row.token}
                                                onClick={() => row.token && void copyText(row.token)}
                                            >
                                                <Copy className='size-3.5' />
                                            </Button>
                                        </div>
                                    </TableCell>
                                    <TableCell>
                                        <Switch checked={row.enabled} onCheckedChange={() => toggleMutation.mutate(row)} />
                                    </TableCell>
                                    <TableCell>
                                        <Badge variant={row.enabled ? 'default' : 'secondary'}>{row.enabled ? '启用' : '停用'}</Badge>
                                    </TableCell>
                                    <TableCell className='text-muted-foreground'>{formatDateTime(row.lastUsedAt)}</TableCell>
                                    <TableCell className='text-muted-foreground'>{formatDateTime(row.createDate)}</TableCell>
                                    <TableCell>
                                        <RowActions
                                            actions={[
                                                { label: '编辑', icon: <Pencil />, onClick: () => openEdit(row) },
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

            {/* create / edit */}
            <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
                <DialogContent>
                    <form
                        onSubmit={e => {
                            e.preventDefault();
                            if (!name.trim()) return;
                            saveMutation.mutate();
                        }}
                    >
                        <DialogHeader>
                            <DialogTitle>{editing ? '编辑 API Key' : '新增 API Key'}</DialogTitle>
                            <DialogDescription>{editing ? '修改名称。' : '创建后将生成令牌，可在列表中复制。'}</DialogDescription>
                        </DialogHeader>
                        <div className='space-y-4 py-4'>
                            <div className='space-y-2'>
                                <Label htmlFor='key-name'>名称</Label>
                                <Input
                                    id='key-name'
                                    value={name}
                                    onChange={e => setName(e.target.value)}
                                    placeholder='例如：生产环境集成'
                                    autoFocus
                                    required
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

            {/* one-time token reveal */}
            <Dialog open={newToken !== null} onOpenChange={open => !open && setNewToken(null)}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle className='flex items-center gap-2'>
                            <KeyRound className='size-4' />
                            保存你的 API Key
                        </DialogTitle>
                        <DialogDescription>请复制并妥善保存此令牌，之后也可在列表中点击复制图标再次获取。</DialogDescription>
                    </DialogHeader>
                    <div className='flex items-center gap-2 py-2'>
                        <code className='flex-1 overflow-x-auto rounded-md bg-muted px-3 py-2 text-sm'>{newToken}</code>
                        <Button variant='outline' size='icon' onClick={() => newToken && void copyText(newToken)}>
                            <Copy />
                        </Button>
                    </div>
                    <DialogFooter>
                        <Button onClick={() => setNewToken(null)}>我已保存</Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* delete */}
            <Dialog open={deleteTarget !== null} onOpenChange={open => !open && setDeleteTarget(null)}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>删除 API Key</DialogTitle>
                        <DialogDescription>确定要删除「{deleteTarget?.name}」吗？使用该令牌的集成将立即失效。</DialogDescription>
                    </DialogHeader>
                    <DialogFooter>
                        <Button variant='outline' onClick={() => setDeleteTarget(null)}>
                            取消
                        </Button>
                        <Button
                            variant='destructive'
                            disabled={deleteMutation.isPending}
                            onClick={() => deleteTarget && deleteMutation.mutate(deleteTarget.apiKeyId)}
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
