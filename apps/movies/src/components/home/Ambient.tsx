'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { ArrowUp } from 'lucide-react';

export const BASE_COLOR = '#0b0d10';

/**
 * Page wrapper that tints the site background (layout.tsx) with `color`, e.g. the hero's colour.
 * The colour lives on <html> as --ambient (a registered @property, so it animates), which means it
 * carries over between pages instead of resetting. `null` leaves the current colour alone.
 */
export function AmbientShell({ color, children }: { color: string | null; children: ReactNode }) {
    useEffect(() => {
        if (color) document.documentElement.style.setProperty('--ambient', color);
    }, [color]);
    return <div className="relative min-h-screen text-white">{children}</div>;
}

export function BackToTop() {
    const [show, setShow] = useState(false);
    useEffect(() => {
        const onScroll = () => setShow(window.scrollY > 800);
        window.addEventListener('scroll', onScroll, { passive: true });
        return () => window.removeEventListener('scroll', onScroll);
    }, []);
    return (
        <button
            onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
            aria-label="Back to top"
            className={`fixed bottom-8 right-8 z-40 hidden h-14 w-14 lg:grid place-items-center rounded-full border-2 border-teal-400/80 bg-black/40 text-white shadow-[0_0_20px_rgba(45,212,191,0.3)] backdrop-blur-md transition duration-300 hover:bg-black/60 ${show ? 'translate-y-0 opacity-100' : 'pointer-events-none translate-y-4 opacity-0'}`}
        >
            <ArrowUp className="h-6 w-6" />
        </button>
    );
}
