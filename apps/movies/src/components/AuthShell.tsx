'use client';

import { forwardRef, useState, type ComponentType, type InputHTMLAttributes, type ReactNode } from 'react';
import Image from 'next/image';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, Eye, EyeOff, Loader2 } from 'lucide-react';
import { tmdb } from '@/components/home/tmdb';
import { getImageUrl } from '@/lib/api/tmdb';

const COLUMNS = 7;

/** Slowly drifting, tilted wall of this week's trending posters. */
function PosterWall() {
    const { data: posters = [] } = useQuery({
        queryKey: ['auth-posters'],
        staleTime: 60 * 60_000,
        queryFn: () => tmdb<{ results: { poster_path: string | null }[] }>('trending/all/week')
            .then((r) => r.results.map((m) => m.poster_path).filter((p): p is string => !!p)),
    });
    if (posters.length < COLUMNS) return null;
    return (
        <div aria-hidden className="pointer-events-none fixed inset-0 -z-[5] overflow-hidden">
            <div className="absolute -inset-[20%] flex -rotate-[8deg] gap-4 opacity-40">
                {Array.from({ length: COLUMNS }, (_, c) => {
                    const col = posters.filter((_, i) => i % COLUMNS === c);
                    return (
                        <div
                            key={c}
                            className="flex flex-1 flex-col gap-4 motion-safe:animate-[wall-up_linear_infinite]"
                            style={{ animationDuration: `${60 + (c % 3) * 18}s`, animationDirection: c % 2 ? 'reverse' : 'normal' }}
                        >
                            {/* repeated: moving by half the column loops seamlessly */}
                            {[...col, ...col, ...col, ...col].map((p, i) => (
                                <div key={i} className="relative aspect-[2/3] w-full shrink-0 overflow-hidden rounded-2xl">
                                    <Image src={getImageUrl(p, 'w342')} alt="" fill sizes="15vw" className="object-cover" />
                                </div>
                            ))}
                        </div>
                    );
                })}
            </div>
            <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(11,13,16,0.55)_0%,rgba(11,13,16,0.92)_65%,#0b0d10_100%)]" />
            <style>{'@keyframes wall-up{from{transform:translateY(0)}to{transform:translateY(-50%)}}'}</style>
        </div>
    );
}

export default function AuthShell({ title, subtitle, children, footer }: { title: string; subtitle: string; children: ReactNode; footer: ReactNode }) {
    return (
        <>
            <PosterWall />
            <main className="relative z-10 flex min-h-[calc(100vh-6rem)] items-center justify-center px-5 py-10">
                <div className="w-full max-w-md animate-[auth-in_0.5s_cubic-bezier(0.2,0.8,0.2,1)] rounded-[2rem] border border-white/10 bg-black/45 p-7 shadow-[0_30px_80px_-20px_rgba(0,0,0,0.8)] backdrop-blur-2xl backdrop-saturate-150 md:p-9">
                    <h1 className="text-center text-3xl font-bold tracking-tight">{title}</h1>
                    <p className="mt-2 text-center text-white/60">{subtitle}</p>
                    <div className="mt-8">{children}</div>
                    <p className="mt-7 text-center text-sm text-white/60">{footer}</p>
                </div>
                <style>{'@keyframes auth-in{from{opacity:0;transform:translateY(12px) scale(.98)}to{opacity:1;transform:none}}'}</style>
            </main>
        </>
    );
}

type FieldProps = InputHTMLAttributes<HTMLInputElement> & { icon: ComponentType<{ className?: string }>; label: string };

/** Pill input with a leading icon; password fields get a show/hide toggle. */
export const AuthField = forwardRef<HTMLInputElement, FieldProps>(function AuthField({ icon: Icon, label, type, ...rest }, ref) {
    const [show, setShow] = useState(false);
    const isPw = type === 'password';
    return (
        <label className="group/f relative block">
            <span className="sr-only">{label}</span>
            <Icon className="pointer-events-none absolute left-5 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-white/45 transition group-focus-within/f:text-white" />
            <input
                ref={ref}
                type={isPw && show ? 'text' : type}
                placeholder={label}
                required
                {...rest}
                className="h-14 w-full rounded-full border border-white/12 bg-white/[0.06] pl-12 pr-12 text-[15px] text-white outline-none transition placeholder:text-white/40 focus:border-white/35 focus:bg-white/[0.1] disabled:opacity-60"
            />
            {isPw && (
                <button
                    type="button"
                    onClick={() => setShow((s) => !s)}
                    aria-label={show ? 'Hide password' : 'Show password'}
                    className="absolute right-3 top-1/2 grid h-9 w-9 -translate-y-1/2 place-items-center rounded-full text-white/50 transition hover:bg-white/10 hover:text-white"
                >
                    {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
            )}
        </label>
    );
});

export function AuthButton({ pending, children, pendingText }: { pending: boolean; children: ReactNode; pendingText: string }) {
    return (
        <button
            type="submit"
            disabled={pending}
            className="group/b flex h-14 w-full items-center justify-center gap-2 rounded-full bg-white text-[15px] font-semibold text-black shadow-lg shadow-black/30 transition hover:bg-white/90 active:scale-[0.98] disabled:opacity-70"
        >
            {pending ? <><Loader2 className="h-4 w-4 animate-spin" /> {pendingText}</> : <>{children} <ArrowRight className="h-4 w-4 transition-transform group-hover/b:translate-x-1" /></>}
        </button>
    );
}

export function AuthNotice({ tone, children }: { tone: 'error' | 'ok'; children: ReactNode }) {
    return (
        <p role={tone === 'error' ? 'alert' : 'status'} className={`animate-[auth-in_0.25s_ease-out] rounded-2xl border px-4 py-3 text-sm ${tone === 'error' ? 'border-red-400/30 bg-red-500/10 text-red-200' : 'border-emerald-400/30 bg-emerald-500/10 text-emerald-200'}`}>
            {children}
        </p>
    );
}

/** Only follow callback URLs that stay on this site. */
export function safeCallback(raw: string | null | undefined) {
    return raw && raw.startsWith('/') && !raw.startsWith('//') ? raw : '/';
}
