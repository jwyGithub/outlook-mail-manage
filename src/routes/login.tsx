import { useState } from 'react';
import { createFileRoute, redirect, useNavigate, useRouter } from '@tanstack/react-router';
import { Loader2, Mail } from 'lucide-react';

import { fetchSession } from '#/server/session';
import { authClient } from '#/lib/auth-client';
import { Button } from '#/components/ui/button';
import { Input } from '#/components/ui/input';
import { Label } from '#/components/ui/label';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '#/components/ui/card';
import { toast } from '#/components/ui/toaster';

export const Route = createFileRoute('/login')({
    beforeLoad: async () => {
        const session = await fetchSession();
        if (session) throw redirect({ to: '/emails' });
    },
    component: LoginPage
});

function LoginPage() {
    const navigate = useNavigate();
    const router = useRouter();
    const [username, setUsername] = useState('');
    const [password, setPassword] = useState('');
    const [loading, setLoading] = useState(false);

    async function onSubmit(event: React.FormEvent) {
        event.preventDefault();
        if (loading) return;
        setLoading(true);
        const { error } = await authClient.signIn.username({ username, password });
        setLoading(false);

        if (error) {
            toast.error('Sign in failed', {
                description: error.message ?? 'Invalid username or password.'
            });
            return;
        }

        await router.invalidate();
        await navigate({ to: '/emails' });
    }

    return (
        <div className='flex min-h-screen items-center justify-center p-4'>
            <Card className='w-full max-w-sm'>
                <CardHeader className='text-center'>
                    <div className='mx-auto mb-2 flex size-11 items-center justify-center rounded-xl bg-primary text-primary-foreground'>
                        <Mail className='size-5' />
                    </div>
                    <CardTitle className='text-xl'>Mail Manager</CardTitle>
                    <CardDescription>Sign in to manage your mailboxes</CardDescription>
                </CardHeader>
                <CardContent>
                    <form onSubmit={onSubmit} className='space-y-4'>
                        <div className='space-y-2'>
                            <Label htmlFor='username'>Username</Label>
                            <Input
                                id='username'
                                autoComplete='username'
                                value={username}
                                onChange={e => setUsername(e.target.value)}
                                required
                            />
                        </div>
                        <div className='space-y-2'>
                            <Label htmlFor='password'>Password</Label>
                            <Input
                                id='password'
                                type='password'
                                autoComplete='current-password'
                                value={password}
                                onChange={e => setPassword(e.target.value)}
                                required
                            />
                        </div>
                        <Button type='submit' className='w-full' disabled={loading}>
                            {loading ? <Loader2 className='animate-spin' /> : null}
                            Sign in
                        </Button>
                    </form>
                </CardContent>
            </Card>
        </div>
    );
}
