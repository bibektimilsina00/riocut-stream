'use client';

import { trackEvent } from '@riocut/analytics/tracker';
import { Suspense, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { Lock, Mail, User } from 'lucide-react';
import AuthShell, { AuthButton, AuthField, AuthNotice, safeCallback } from '@/components/AuthShell';

function RegisterForm() {
    const router = useRouter();
    const callbackUrl = safeCallback(useSearchParams()?.get('callbackUrl'));
    const [name, setName] = useState('');
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [error, setError] = useState<string | null>(null);
    const [pending, setPending] = useState(false);

    const onSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError(null);
        if (password.length < 6) {
            setError('Password must be at least 6 characters.');
            return;
        }
        setPending(true);
        try {
            const res = await fetch('/api/auth/register', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ name, email, password }),
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) {
                setError(data.error ?? 'Couldn’t create the account.');
                setPending(false);
                return;
            }
            trackEvent('signup');
            router.push(`/login?registered=true${callbackUrl === '/' ? '' : `&callbackUrl=${encodeURIComponent(callbackUrl)}`}`);
        } catch {
            setError('Something went wrong. Please try again.');
            setPending(false);
        }
    };

    const loginHref = callbackUrl === '/' ? '/login' : `/login?callbackUrl=${encodeURIComponent(callbackUrl)}`;

    return (
        <AuthShell
            title="Create your account"
            subtitle="Save titles to My List and watch on any device."
            footer={<>Already have an account? <Link href={loginHref} className="font-semibold text-white underline-offset-4 hover:underline">Sign in</Link></>}
        >
            <form onSubmit={onSubmit} className="space-y-3.5">
                <AuthField icon={User} label="Name" type="text" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" autoFocus disabled={pending} />
                <AuthField icon={Mail} label="Email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" disabled={pending} />
                <AuthField icon={Lock} label="Password (6+ characters)" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" minLength={6} disabled={pending} />
                {error && <AuthNotice tone="error">{error}</AuthNotice>}
                <div className="pt-2">
                    <AuthButton pending={pending} pendingText="Creating account…">Create account</AuthButton>
                </div>
            </form>
        </AuthShell>
    );
}

export default function RegisterPage() {
    return (
        <Suspense fallback={null}>
            <RegisterForm />
        </Suspense>
    );
}
