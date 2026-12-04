'use client';

import { trackEvent } from '@riocut/analytics/tracker';
import { Suspense, useState } from 'react';
import { signIn } from 'next-auth/react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { Lock, Mail } from 'lucide-react';
import AuthShell, { AuthButton, AuthField, AuthNotice, safeCallback } from '@/components/AuthShell';

function LoginForm() {
    const router = useRouter();
    const params = useSearchParams();
    const callbackUrl = safeCallback(params?.get('callbackUrl'));
    const justRegistered = params?.get('registered') === 'true';
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [error, setError] = useState<string | null>(null);
    const [pending, setPending] = useState(false);

    const onSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setPending(true);
        setError(null);
        try {
            const result = await signIn('credentials', { email, password, redirect: false });
            if (result?.error) {
                setError('That email and password don’t match. Try again.');
                setPending(false);
                return;
            }
            trackEvent('login');
            router.push(callbackUrl);
            router.refresh();
        } catch {
            setError('Something went wrong. Please try again.');
            setPending(false);
        }
    };

    const registerHref = callbackUrl === '/' ? '/register' : `/register?callbackUrl=${encodeURIComponent(callbackUrl)}`;

    return (
        <AuthShell
            title="Welcome back"
            subtitle="Sign in to pick up where you left off."
            footer={<>New to Riocut? <Link href={registerHref} className="font-semibold text-white underline-offset-4 hover:underline">Create an account</Link></>}
        >
            <form onSubmit={onSubmit} className="space-y-3.5">
                {justRegistered && !error && <AuthNotice tone="ok">Your account is ready. Sign in to continue.</AuthNotice>}
                <AuthField icon={Mail} label="Email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" autoFocus disabled={pending} />
                <AuthField icon={Lock} label="Password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" disabled={pending} />
                {error && <AuthNotice tone="error">{error}</AuthNotice>}
                <div className="pt-2">
                    <AuthButton pending={pending} pendingText="Signing in…">Sign in</AuthButton>
                </div>
            </form>
        </AuthShell>
    );
}

export default function LoginPage() {
    return (
        <Suspense fallback={null}>
            <LoginForm />
        </Suspense>
    );
}
