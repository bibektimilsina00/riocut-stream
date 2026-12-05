import Link from 'next/link';
import { Home, Search } from 'lucide-react';

export default function NotFound() {
    return (
        <main className="grid min-h-[80vh] place-items-center px-6 text-center text-white">
            <div>
                <p className="text-8xl font-bold tracking-tight text-white/25 md:text-9xl">404</p>
                <h1 className="mt-4 text-2xl font-semibold">This page isn&apos;t showing</h1>
                <p className="mt-2 text-white/55">The link may be old, or the title was removed.</p>
                <div className="mt-8 flex flex-wrap justify-center gap-3">
                    <Link href="/" className="flex h-12 items-center gap-2 rounded-full bg-white px-6 font-semibold text-black transition hover:bg-white/85 active:scale-95"><Home className="h-4 w-4" /> Home</Link>
                    <Link href="/search" className="flex h-12 items-center gap-2 rounded-full border border-white/15 bg-white/10 px-6 font-semibold backdrop-blur-md transition hover:bg-white/20 active:scale-95"><Search className="h-4 w-4" /> Search</Link>
                </div>
            </div>
        </main>
    );
}
