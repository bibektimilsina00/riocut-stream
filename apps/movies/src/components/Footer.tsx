import Link from 'next/link';
import Image from 'next/image';
import type { ComponentType } from 'react';
import { ArrowUpRight, Bookmark, Clapperboard, History, Mail, Newspaper, Search, Trophy, Tv, Users } from 'lucide-react';

const BLOG_SITE_URL = process.env.NEXT_PUBLIC_BLOG_SITE_URL || 'https://blog.riocut.com';
const RIOCUT_SPORTS_URL = process.env.NEXT_PUBLIC_RIOCUT_SPORTS_URL || 'https://sports.riocut.com';
const EMAIL = 'contact@riocut.com';

type Item = { href: string; label: string; icon: ComponentType<{ className?: string }> };

const COLUMNS: { title: string; items: Item[] }[] = [
    {
        title: 'Browse',
        items: [
            { href: '/movies', label: 'Movies', icon: Clapperboard },
            { href: '/tv', label: 'Shows', icon: Tv },
            { href: '/search', label: 'Search', icon: Search },
            { href: RIOCUT_SPORTS_URL, label: 'Live Sports', icon: Trophy },
        ],
    },
    {
        title: 'Your stuff',
        items: [
            { href: '/watchlist', label: 'My List', icon: Bookmark },
            { href: '/continue-watching', label: 'Continue Watching', icon: History },
            { href: '/watch-party', label: 'Watch Party', icon: Users },
        ],
    },
    {
        title: 'More',
        items: [
            { href: BLOG_SITE_URL, label: 'Blog', icon: Newspaper },
            { href: `mailto:${EMAIL}`, label: 'Contact us', icon: Mail },
        ],
    },
];

function FooterLink({ href, label, icon: Icon }: Item) {
    const external = /^(https?:|mailto:)/.test(href);
    const body = (
        <>
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-white/[0.06] text-white/55 transition group-hover/fl:bg-white group-hover/fl:text-black">
                <Icon className="h-4 w-4" />
            </span>
            <span>{label}</span>
            {href.startsWith('http') && <ArrowUpRight className="h-3.5 w-3.5 opacity-0 transition group-hover/fl:opacity-60" />}
        </>
    );
    const cls = 'group/fl flex w-fit items-center gap-3 text-[15px] text-white/60 transition hover:text-white';
    return external
        ? <a href={href} className={cls} {...(href.startsWith('http') ? { target: '_blank', rel: 'noopener noreferrer' } : {})}>{body}</a>
        : <Link href={href} className={cls}>{body}</Link>;
}

export default function Footer() {
    return (
        <footer className="relative mt-24 px-6 pb-10 pt-16 md:px-14">
            {/* soft divider that fades at the edges */}
            <div aria-hidden className="absolute inset-x-6 top-0 h-px bg-gradient-to-r from-transparent via-white/15 to-transparent md:inset-x-14" />

            <div className="grid gap-12 md:grid-cols-2 lg:grid-cols-[1.6fr_1fr_1fr_1fr]">
                <div className="max-w-sm">
                    <Link href="/" aria-label="Riocut home" className="inline-block transition hover:opacity-90">
                        <Image src="/logo.svg" alt="Riocut" width={566} height={118} className="h-8 w-auto drop-shadow-[0_0_24px_rgba(45,212,191,0.25)]" />
                    </Link>
                    <p className="mt-5 text-[15px] leading-relaxed text-white/60">
                        Movies, shows and live sports in one place. Pick something, press play.
                    </p>
                    <a href={`mailto:${EMAIL}`} className="mt-6 inline-flex h-10 items-center gap-2 rounded-full border border-white/15 bg-white/[0.06] px-4 text-sm text-white/80 backdrop-blur-md transition hover:bg-white hover:text-black">
                        <Mail className="h-4 w-4" /> {EMAIL}
                    </a>
                </div>

                {COLUMNS.map((col) => (
                    <nav key={col.title} aria-label={col.title}>
                        <p className="mb-5 text-xs font-semibold uppercase tracking-[0.18em] text-white/40">{col.title}</p>
                        <ul className="space-y-3.5">
                            {col.items.map((item) => <li key={item.label}><FooterLink {...item} /></li>)}
                        </ul>
                    </nav>
                ))}
            </div>

            <div className="mt-14 flex flex-col gap-3 border-t border-white/10 pt-6 text-sm text-white/40 md:flex-row md:items-center md:justify-between">
                <p>© {new Date().getFullYear()} Riocut</p>
                <p className="max-w-2xl md:text-right">
                    Riocut doesn&apos;t host, store or distribute any media. All content comes from third-party providers.
                </p>
            </div>
        </footer>
    );
}
