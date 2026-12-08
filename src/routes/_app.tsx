import { Link, Outlet, createFileRoute, redirect, useNavigate, useRouter } from '@tanstack/react-router';
import { KeyRound, Layers, LogOut, Mail } from 'lucide-react';

import { fetchSession } from '#/server/session';
import { authClient } from '#/lib/auth-client';
import { Button } from '#/components/ui/button';

export const Route = createFileRoute('/_app')({
    beforeLoad: async () => {
        const session = await fetchSession();
        if (!session) throw redirect({ to: '/login' });
        return { user: session.user };
    },
    component: AppLayout
});

const NAV = [
    { to: '/emails', label: '邮箱管理', icon: Mail },
    { to: '/platforms', label: '平台管理', icon: Layers },
    { to: '/api-keys', label: 'API 管理', icon: KeyRound }
] as const;

function AppLayout() {
    const { user } = Route.useRouteContext();
    const navigate = useNavigate();
    const router = useRouter();

    async function signOut() {
        await authClient.signOut();
        await router.invalidate();
        await navigate({ to: '/login' });
    }

    return (
        <div className='flex h-screen flex-col overflow-hidden'>
            <header className='shrink-0 border-b border-border/60 bg-card/70 backdrop-blur supports-backdrop-filter:bg-card/60'>
                <div className='flex h-14 items-center gap-2 px-4 sm:gap-4'>
                    <Link to='/emails' className='flex items-center gap-2 font-semibold'>
                        <span className='flex size-7 items-center justify-center rounded-md bg-primary text-primary-foreground'>
                            <Mail className='size-4' />
                        </span>
                        <span className='hidden sm:inline'>Mail Manager</span>
                    </Link>

                    <nav className='flex items-center gap-1'>
                        {NAV.map(({ to, label, icon: Icon }) => (
                            <Link
                                key={to}
                                to={to}
                                className='flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-sm font-medium transition-colors hover:bg-accent sm:px-3'
                                activeProps={{ className: 'bg-accent text-foreground' }}
                                inactiveProps={{
                                    className: 'text-muted-foreground hover:text-foreground'
                                }}
                            >
                                <Icon className='size-4' />
                                <span className='hidden sm:inline'>{label}</span>
                            </Link>
                        ))}
                    </nav>

                    <div className='ml-auto flex items-center gap-3'>
                        <span className='hidden text-sm text-muted-foreground md:inline'>{user.username ?? user.name}</span>
                        <Button variant='outline' size='sm' onClick={() => void signOut()}>
                            <LogOut />
                            <span className='hidden sm:inline'>退出登录</span>
                        </Button>
                    </div>
                </div>
            </header>

            <main className='min-h-0 flex-1 overflow-hidden px-4 py-6'>
                <Outlet />
            </main>
        </div>
    );
}
