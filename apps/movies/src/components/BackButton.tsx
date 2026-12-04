'use client';

import { useEffect } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';

// Pages visited inside the site since load (counted by <VisitTracker/> in the root layout).
// Back only goes back while that's > 0, so someone arriving from Google isn't sent off the site.
let visited = -1;

export function VisitTracker() {
    const pathname = usePathname();
    useEffect(() => { visited += 1; }, [pathname]);
    return null;
}

/** Round glass back button for page headers. */
export default function BackButton({ className = '' }: { className?: string }) {
    const router = useRouter();
    return (
        <button
            onClick={() => (visited > 0 ? router.back() : router.push('/'))}
            aria-label="Go back"
            className={`group/back grid h-12 w-12 shrink-0 place-items-center rounded-full border border-white/15 bg-white/[0.08] text-white shadow-lg shadow-black/20 backdrop-blur-xl transition duration-300 hover:border-white/30 hover:bg-white/[0.16] active:scale-90 ${className}`}
        >
            <ArrowLeft className="h-5 w-5 transition-transform duration-300 group-hover/back:-translate-x-0.5" />
        </button>
    );
}
