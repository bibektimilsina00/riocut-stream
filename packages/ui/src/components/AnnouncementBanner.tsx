'use client';

import { useEffect, useState } from 'react';

type A = { id: string; title: string; message: string; type: string; link: string | null };

const KEY = 'riocut:dismissed-announcements';
const STYLE: Record<string, { ring: string; dot: string }> = {
    info: { ring: 'border-sky-400/25', dot: 'bg-sky-400' },
    warning: { ring: 'border-amber-400/30', dot: 'bg-amber-400' },
    error: { ring: 'border-rose-400/30', dot: 'bg-rose-400' },
    maintenance: { ring: 'border-violet-400/30', dot: 'bg-violet-400' },
};

/** Site-wide notice written in Admin → Announcements. Floats at the bottom; dismissal is remembered per announcement. */
export default function AnnouncementBanner() {
    const [items, setItems] = useState<A[]>([]);
    useEffect(() => {
        const t = setTimeout(() => {
            fetch('/api/announcements')
                .then((r) => (r.ok ? r.json() : []))
                .then((all: A[]) => {
                    let gone: string[] = [];
                    try { gone = JSON.parse(localStorage.getItem(KEY) || '[]'); } catch { /* private mode */ }
                    setItems(all.filter((a) => !gone.includes(a.id)));
                })
                .catch(() => {});
        }, 1500); // after the page has settled; never competes with first paint
        return () => clearTimeout(t);
    }, []);

    const a = items[0];
    if (!a) return null;
    const s = STYLE[a.type] ?? STYLE.info;
    const dismiss = () => {
        try {
            const gone: string[] = JSON.parse(localStorage.getItem(KEY) || '[]');
            localStorage.setItem(KEY, JSON.stringify([...gone, a.id].slice(-50)));
        } catch { /* ignore */ }
        setItems((x) => x.slice(1));
    };

    return (
        <div role="status" className="pointer-events-none fixed inset-x-0 bottom-4 z-[60] flex justify-center px-4 pb-[env(safe-area-inset-bottom)]">
            <div className={`pointer-events-auto flex w-full max-w-xl items-start gap-3 rounded-2xl border ${s.ring} bg-neutral-900/90 px-4 py-3 text-sm text-white shadow-2xl backdrop-blur-xl`}>
                <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${s.dot}`} />
                <div className="min-w-0 flex-1">
                    <p className="font-semibold">{a.title}</p>
                    <p className="mt-0.5 text-white/70">{a.message}</p>
                    {a.link && (
                        <a href={a.link} target={a.link.startsWith('/') ? undefined : '_blank'} rel="noopener noreferrer" className="mt-1.5 inline-block font-medium text-white underline-offset-4 hover:underline">
                            Learn more →
                        </a>
                    )}
                </div>
                <button onClick={dismiss} aria-label="Dismiss" className="-mr-1 grid h-7 w-7 shrink-0 place-items-center rounded-full text-white/50 transition hover:bg-white/10 hover:text-white">
                    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2"><path d="M18 6 6 18M6 6l12 12" /></svg>
                </button>
            </div>
        </div>
    );
}
