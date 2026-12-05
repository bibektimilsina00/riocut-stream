'use client';

import { useState, Suspense } from 'react';
import Image from 'next/image';
import { signIn } from 'next-auth/react';
import { useRouter, useSearchParams } from 'next/navigation';
import { AlertCircle, ArrowRight, Eye, EyeOff, Loader2, Lock, Mail } from 'lucide-react';

/** Where to go after sign-in: the page that sent us here (same origin only), else the dashboard. */
function safeCallback(raw: string | null) {
    if (!raw) return '/admin';
    try {
        const url = new URL(raw, window.location.origin);
        return url.origin === window.location.origin ? url.pathname + url.search : '/admin';
    } catch {
        return '/admin';
    }
}

const FIELD =
    'peer h-12 w-full rounded-2xl border border-white/10 bg-white/[0.05] pl-11 pr-4 text-[15px] text-white placeholder-white/30 outline-none transition focus:border-white/30 focus:bg-white/[0.08]';

function LoginForm() {
    const router = useRouter();
    const searchParams = useSearchParams();
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [show, setShow] = useState(false);
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(false);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError('');
        setLoading(true);
        try {
            const result = await signIn('credentials', { email, password, redirect: false });
            if (result?.error) {
                setError('That email and password don’t match an admin account.');
                setLoading(false);
                return;
            }
            router.push(safeCallback(searchParams.get('callbackUrl')));
            router.refresh();
        } catch {
            setError('Couldn’t reach the server. Check your connection and try again.');
            setLoading(false);
        }
    };

    return (
        <main className="relative grid min-h-screen place-items-center overflow-hidden bg-[#0b0d10] px-5 py-12 text-white">
            <div aria-hidden className="pointer-events-none absolute inset-0">
                <div className="absolute -left-[10%] -top-[30%] h-[70vh] w-[60vw] rounded-full bg-teal-500/25 blur-[120px]" />
                <div className="absolute -bottom-[35%] -right-[10%] h-[60vh] w-[50vw] rounded-full bg-cyan-600/15 blur-[140px]" />
            </div>

            <div className="relative w-full max-w-[400px]">
                <div className="mb-8 flex items-center justify-center gap-2.5">
                    <Image src="/logo.svg" alt="Riocut" width={566} height={118} priority className="h-8 w-auto" />
                    <span className="rounded-full border border-white/15 bg-white/[0.06] px-2.5 py-0.5 text-xs font-medium text-white/70">Admin</span>
                </div>

                <div className="rounded-[28px] border border-white/10 bg-white/[0.04] p-7 shadow-[0_30px_80px_-20px_rgba(0,0,0,0.8)] backdrop-blur-2xl sm:p-8">
                    <h1 className="text-2xl font-semibold tracking-tight">Sign in</h1>
                    <p className="mt-1.5 text-sm text-white/50">Use your admin account to open the dashboard.</p>

                    <form onSubmit={handleSubmit} className="mt-7 space-y-4">
                        {error && (
                            <p role="alert" className="flex items-start gap-2.5 rounded-2xl border border-rose-400/20 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
                                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                                {error}
                            </p>
                        )}

                        <label className="block">
                            <span className="mb-1.5 block text-xs font-medium text-white/60">Email</span>
                            <span className="relative block">
                                <input
                                    id="email"
                                    type="email"
                                    autoComplete="username"
                                    autoFocus
                                    required
                                    value={email}
                                    onChange={(e) => setEmail(e.target.value)}
                                    placeholder="you@riocut.com"
                                    className={FIELD}
                                />
                                <Mail className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-white/35 transition peer-focus:text-white/70" />
                            </span>
                        </label>

                        <label className="block">
                            <span className="mb-1.5 block text-xs font-medium text-white/60">Password</span>
                            <span className="relative block">
                                <input
                                    id="password"
                                    type={show ? 'text' : 'password'}
                                    autoComplete="current-password"
                                    required
                                    value={password}
                                    onChange={(e) => setPassword(e.target.value)}
                                    placeholder="Your password"
                                    className={`${FIELD} pr-12`}
                                />
                                <Lock className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-white/35 transition peer-focus:text-white/70" />
                                <button
                                    type="button"
                                    onClick={() => setShow((s) => !s)}
                                    aria-label={show ? 'Hide password' : 'Show password'}
                                    className="absolute right-2 top-1/2 grid h-9 w-9 -translate-y-1/2 place-items-center rounded-full text-white/40 transition hover:bg-white/10 hover:text-white"
                                >
                                    {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                                </button>
                            </span>
                        </label>

                        <button
                            type="submit"
                            disabled={loading || !email || !password}
                            className="group mt-2 flex h-12 w-full items-center justify-center gap-2 rounded-full bg-white font-semibold text-black transition hover:bg-white/85 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40"
                        >
                            {loading ? (
                                <><Loader2 className="h-4 w-4 animate-spin" /> Signing in…</>
                            ) : (
                                <>Continue <ArrowRight className="h-4 w-4 transition group-hover:translate-x-0.5" /></>
                            )}
                        </button>
                    </form>
                </div>

                <p className="mt-6 text-center text-xs text-white/35">Admins only. Ask the site owner if you need access.</p>
            </div>
        </main>
    );
}

export default function LoginPage() {
    return (
        <Suspense fallback={<main className="min-h-screen bg-[#0b0d10]" />}>
            <LoginForm />
        </Suspense>
    );
}
