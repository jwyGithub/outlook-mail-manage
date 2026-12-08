import { useState } from 'react';
import { createFileRoute } from '@tanstack/react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Loader2, Pencil, Plus, Search, Trash2 } from 'lucide-react';

import { createPlatform, deletePlatform, listPlatforms, updatePlatform } from '#/server/platforms';
import { formatDateTime } from '#/lib/format';
import { toast } from '#/components/ui/toaster';
import { Button } from '#/components/ui/button';
import { Input } from '#/components/ui/input';
import { Label } from '#/components/ui/label';
import { Badge } from '#/components/ui/badge';
import { RowActions } from '#/components/row-actions';
import { PaginationBar } from '#/components/pagination-bar';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '#/components/ui/table';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '#/components/ui/dialog';

import type { Platform } from '#/db/schema';

export const Route = createFileRoute('/_app/platforms')({
    component: PlatformsPage
});

const PAGE_SIZE = 10;

function PlatformsPage() {
    const queryClient = useQueryClient();
    const [page, setPage] = useState(1);
    const [search, setSearch] = useState('');
    const [appliedSearch, setAppliedSearch] = useState('');

    const [editing, setEditing] = useState<Platform | null>(null);
    const [dialogOpen, setDialogOpen] = useState(false);
    const [name, setName] = useState('');
    const [deleteTarget, setDeleteTarget] = useState<Platform | null>(null);

    const query = useQuery({
        queryKey: ['platforms', { page, search: appliedSearch }],
        queryFn: () =>
            listPlatforms({
                data: { page, pageSize: PAGE_SIZE, search: appliedSearch }
            })
    });

    function invalidate() {
        void queryClient.invalidateQueries({ queryKey: ['platforms'] });
        // bind badges in the email page depend on platforms too
        void queryClient.invalidateQueries({ queryKey: ['all-platforms'] });
    }

    const saveMutation = useMutation({
        mutationFn: async () => {
            if (editing) {
                return updatePlatform({
                    data: { platformId: editing.platformId, platformName: name.trim() }
                });
            }
            return createPlatform({ data: { platformName: name.trim() } });
        },
        onSuccess: () => {
            toast.success(editing ? '平台已更新' : '平台已创建');
            setDialogOpen(false);
            invalidate();
        },
        onError: (err: Error) => toast.error('保存失败', { description: err.message })
    });

    const deleteMutation = useMutation({
        mutationFn: (id: number) => deletePlatform({ data: { id } }),
        onSuccess: () => {
            toast.success('平台已删除');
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

    function openEdit(platform: Platform) {
        setEditing(platform);
        setName(platform.platformName);
        setDialogOpen(true);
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
                        <Input placeholder='搜索平台名称…' className='pl-8' value={search} onChange={e => setSearch(e.target.value)} />
                    </div>
                    <Button type='submit' variant='secondary'>
                        <Search />
                        查询
                    </Button>
                </form>
                <Button onClick={openCreate}>
                    <Plus />
                    新增平台
                </Button>
            </div>

            <div className='min-h-0 flex-1 overflow-auto rounded-lg border'>
                <Table>
                    <TableHeader>
                        <TableRow>
                            <TableHead className='w-20'>ID</TableHead>
                            <TableHead>平台名称</TableHead>
                            <TableHead className='w-32'>绑定邮箱数</TableHead>
                            <TableHead className='w-44'>创建时间</TableHead>
                            <TableHead className='w-44'>更新时间</TableHead>
                            <TableHead className='w-px'>操作</TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {query.isLoading ? (
                            <TableRow>
                                <TableCell colSpan={6} className='h-24 text-center'>
                                    <Loader2 className='mx-auto size-5 animate-spin text-muted-foreground' />
                                </TableCell>
                            </TableRow>
                        ) : rows.length === 0 ? (
                            <TableRow>
                                <TableCell colSpan={6} className='h-24 text-center text-muted-foreground'>
                                    暂无平台
                                </TableCell>
                            </TableRow>
                        ) : (
                            rows.map(platform => (
                                <TableRow key={platform.platformId}>
                                    <TableCell className='text-muted-foreground'>{platform.platformId}</TableCell>
                                    <TableCell className='font-medium'>{platform.platformName}</TableCell>
                                    <TableCell>
                                        <Badge variant='secondary'>{platform.bindCount}</Badge>
                                    </TableCell>
                                    <TableCell className='text-muted-foreground'>{formatDateTime(platform.createDate.getTime())}</TableCell>
                                    <TableCell className='text-muted-foreground'>{formatDateTime(platform.updateDate.getTime())}</TableCell>
                                    <TableCell>
                                        <RowActions
                                            actions={[
                                                { label: '编辑', icon: <Pencil />, onClick: () => openEdit(platform) },
                                                {
                                                    label: '删除',
                                                    icon: <Trash2 />,
                                                    onClick: () => setDeleteTarget(platform),
                                                    destructive: true
                                                }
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
                            <DialogTitle>{editing ? '编辑平台' : '新增平台'}</DialogTitle>
                            <DialogDescription>{editing ? '修改平台名称。' : '创建一个新平台，邮箱可以绑定到该平台。'}</DialogDescription>
                        </DialogHeader>
                        <div className='space-y-2 py-4'>
                            <Label htmlFor='platform-name'>平台名称</Label>
                            <Input
                                id='platform-name'
                                value={name}
                                onChange={e => setName(e.target.value)}
                                placeholder='例如：raycast'
                                autoFocus
                                required
                            />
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

            <Dialog open={deleteTarget !== null} onOpenChange={open => !open && setDeleteTarget(null)}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>删除平台</DialogTitle>
                        <DialogDescription>确定要删除平台「{deleteTarget?.platformName}」吗？此操作无法撤销。</DialogDescription>
                    </DialogHeader>
                    <DialogFooter>
                        <Button variant='outline' onClick={() => setDeleteTarget(null)}>
                            取消
                        </Button>
                        <Button
                            variant='destructive'
                            disabled={deleteMutation.isPending}
                            onClick={() => deleteTarget && deleteMutation.mutate(deleteTarget.platformId)}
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
