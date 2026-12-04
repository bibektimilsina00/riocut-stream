'use client';

import { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import LiquidTabs from './LiquidTabs';
import Link from 'next/link';
import Image from 'next/image';
import { usePathname, useRouter } from 'next/navigation';
import { useSession, signOut } from 'next-auth/react';
import { Film, Search, Home, Bookmark, Clapperboard, Tv, Heart, LogIn, LogOut, BookOpen, Loader2, Activity, Users, LifeBuoy, PlayCircle, Settings, History } from 'lucide-react';
import NotificationBell from './NotificationBell';


export default function Navigation() {
    const [userMenuOpen, setUserMenuOpen] = useState(false);
    const [isSigningOut, setIsSigningOut] = useState(false);
    // Shrink the header once the page is scrolled.
    const [compact, setCompact] = useState(false);
    useEffect(() => {
        const onScroll = () => setCompact(window.scrollY > 24);
        onScroll();
        window.addEventListener('scroll', onScroll, { passive: true });
        return () => window.removeEventListener('scroll', onScroll);
    }, []);
    const pathname = usePathname();
    // A movie or show page lights up its section's tab.
    const section = pathname?.startsWith('/movie/') ? '/movies' : pathname?.startsWith('/tv/') ? '/tv' : pathname;
    const router = useRouter();
    const { data: session } = useSession();
    const userMenuRef = useRef<HTMLDivElement>(null);

    // Close user menu when clicking outside
    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            if (userMenuRef.current && !userMenuRef.current.contains(event.target as Node)) {
                setUserMenuOpen(false);
            }
        };

        if (userMenuOpen) {
            document.addEventListener('mousedown', handleClickOutside);
        }

        return () => {
            document.removeEventListener('mousedown', handleClickOutside);
        };
    }, [userMenuOpen]);

    // Memoize navLinks to prevent recreation
    const navLinks = useMemo(() => [
        { href: '/', label: 'Home', icon: Home },
        { href: '/movies', label: 'Movies', icon: Film },
        { href: '/tv', label: 'Shows', icon: Tv },
        { href: '/watchlist', label: 'My List', icon: Bookmark },
        { href: process.env.NEXT_PUBLIC_RIOCUT_SPORTS_URL || 'https://sports.riocut.com', label: 'Sports', icon: Activity, external: true },
        { href: '/search', label: 'Search', icon: Search, iconOnly: true },
    ], []);

    // Memoize handlers to prevent recreation
    const toggleUserMenu = useCallback(() => {
        setUserMenuOpen(prev => !prev);
    }, []);

    const handleSignOut = useCallback(async () => {
        setIsSigningOut(true);
        try {
            await signOut();
            setUserMenuOpen(false);
        } finally {
            setIsSigningOut(false);
        }
    }, []);

    return (
        <>
        <header data-compact={compact} className="group/nav sticky top-0 z-50">
            <div className="px-6 py-5 transition-[padding] duration-300 ease-out group-data-[compact=true]/nav:py-3 md:px-14">
                <div className="relative flex items-center justify-between gap-3">
                    {/* Logo */}
                    <div className="flex shrink-0 items-center">
                    <Link href="/" className="flex items-center gap-2 group shrink-0">
                        <div className="relative">
                            <Image
                                src="/logo.svg"
                                alt="Riocut"
                                width={566}
                                height={118}
                                className="h-8 w-auto origin-left drop-shadow-lg transition-transform duration-300 ease-out group-hover:scale-105 group-data-[compact=true]/nav:scale-90"
                                priority
                            />
                        </div>
                    </Link>
                    </div>

                    <div className="hidden items-center gap-2 rounded-full border border-white/10 bg-black/30 p-1.5 md:flex shadow-2xl shadow-black/30 backdrop-blur-xl origin-right transition-[scale,background-color,box-shadow] duration-300 ease-out group-data-[compact=true]/nav:scale-[0.88] group-data-[compact=true]/nav:bg-black/55 lg:absolute lg:left-1/2 lg:-translate-x-1/2 lg:origin-center">
                    {/* Desktop Navigation */}
                    <LiquidTabs links={navLinks} active={section} />

                    {/* Right Side - Search & Auth */}
                    <div className="flex items-center gap-1">
                        {/* Auth Section - Compact with Dropdown */}
                        <div className="hidden md:flex items-center gap-2">
                            {/* Notification Bell */}
                            <NotificationBell />

                            <div className="relative" ref={userMenuRef}>
                                {session ? (
                                    <>
                                        <button
                                            onClick={toggleUserMenu}
                                            aria-label="Open user menu"
                                            aria-haspopup="menu"
                                            aria-expanded={userMenuOpen}
                                            className="relative h-10 w-10 rounded-full bg-gradient-to-br from-teal-500 to-cyan-600 ring-2 ring-white/10 hover:ring-white/40 transition-all flex items-center justify-center shadow-md focus:outline-none focus-visible:ring-white/60"
                                        >
                                            <span className="text-sm font-semibold text-white select-none">
                                                {((session.user?.name || session.user?.email || 'U').trim().charAt(0) || 'U').toUpperCase()}
                                            </span>
                                        </button>

                                        {userMenuOpen && (
                                            <div
                                                role="menu"
                                                className="absolute right-0 mt-3 w-72 bg-gray-900/95 backdrop-blur-md border border-gray-800 rounded-2xl shadow-2xl shadow-black/40 py-2 z-50 animate-in fade-in slide-in-from-top-2 max-h-[80vh] overflow-y-auto"
                                            >
                                                {/* Header card */}
                                                <div className="px-4 py-3 flex items-center gap-3 border-b border-gray-800/60">
                                                    <div className="h-11 w-11 rounded-full bg-gradient-to-br from-teal-500 to-cyan-600 flex items-center justify-center shadow-md flex-shrink-0 ring-2 ring-teal-500/20">
                                                        <span className="text-base font-bold text-white select-none">
                                                            {((session.user?.name || session.user?.email || 'U').trim().charAt(0) || 'U').toUpperCase()}
                                                        </span>
                                                    </div>
                                                    <div className="min-w-0">
                                                        <p className="text-sm text-white font-semibold truncate">{session.user?.name ?? 'Account'}</p>
                                                        <p className="text-xs text-gray-400 truncate">{session.user?.email}</p>
                                                    </div>
                                                </div>

                                                {/* My Library */}
                                                <MenuSection label="My Library">
                                                    <MenuLink href="/watchlist" icon={Heart} label="Watchlist" onSelect={() => setUserMenuOpen(false)} />
                                                    <MenuLink href="/continue-watching" icon={History} label="Continue Watching" onSelect={() => setUserMenuOpen(false)} />
                                                    <MenuLink href="/watch-party" icon={Users} label="Watch Party" onSelect={() => setUserMenuOpen(false)} />
                                                    <MenuLink href="/movies" icon={PlayCircle} label="Browse Movies" onSelect={() => setUserMenuOpen(false)} />
                                                </MenuSection>

                                                {/* Account */}
                                                <MenuSection label="Account">
                                                    <MenuLink href="/account" icon={Settings} label="Profile & Password" onSelect={() => setUserMenuOpen(false)} />
                                                </MenuSection>

                                                {/* Apps */}
                                                <MenuSection label="More from Riocut">
                                                    <MenuExternal href={process.env.NEXT_PUBLIC_RIOCUT_SPORTS_URL || 'https://sports.riocut.com'} icon={Activity} label="Live Sports" sub="RioSports" />
                                                    <MenuExternal href={process.env.NEXT_PUBLIC_RIOCUT_TV_URL || 'https://tv.riocut.com'} icon={Tv} label="Live TV" sub="Riocut TV" />
                                                    <MenuExternal href={process.env.NEXT_PUBLIC_BLOG_URL || process.env.NEXT_PUBLIC_BLOG_SITE_URL || 'https://blog.riocut.com'} icon={BookOpen} label="Blog" />
                                                </MenuSection>

                                                {/* Support */}
                                                <MenuSection label="Support">
                                                    <MenuExternal href="mailto:support@khareedlow.com" icon={LifeBuoy} label="Help & Feedback" />
                                                </MenuSection>

                                                {/* Sign out */}
                                                <div className="border-t border-gray-800/60 mt-1 pt-1">
                                                    <button
                                                        onClick={handleSignOut}
                                                        disabled={isSigningOut}
                                                        role="menuitem"
                                                        className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-red-400 hover:bg-red-500/10 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                                                    >
                                                        {isSigningOut ? (
                                                            <Loader2 className="w-4 h-4 animate-spin" />
                                                        ) : (
                                                            <LogOut className="w-4 h-4" />
                                                        )}
                                                        <span>{isSigningOut ? 'Signing out…' : 'Sign out'}</span>
                                                    </button>
                                                </div>

                                                <p className="px-4 pt-2 pb-1 text-[10px] text-gray-600 text-center">
                                                    Riocut · v{process.env.NEXT_PUBLIC_BUILD_VERSION?.slice(0, 12) || 'dev'}
                                                </p>
                                            </div>
                                        )}
                                    </>
                                ) : (
                                    <Link
                                        href="/login"
                                        className="flex h-10 items-center gap-1.5 rounded-full px-4 text-sm font-medium text-white/80 transition hover:bg-white/10 hover:text-white"
                                    >
                                        <LogIn className="w-4 h-4" />
                                        <span>Sign In</span>
                                    </Link>
                                )}
                            </div>
                        </div>

                    </div>
                    </div>
                </div>

            </div>
        </header>
        <MobileTabBar session={!!session} pathname={section ?? '/'} />
        </>
    );
}

const MOBILE_TABS = [
    { href: '/', label: 'Home', icon: Home },
    { href: '/movies', label: 'Movies', icon: Clapperboard },
    { href: '/tv', label: 'Shows', icon: Tv },
    { href: '/watchlist', label: 'My List', icon: Bookmark },
    { href: '/search', label: 'Search', icon: Search },
];

/** Phones and tablets: floating glass tab bar at the bottom; a soft pill slides to the active tab. */
function MobileTabBar({ session, pathname }: { session: boolean; pathname: string }) {
    const tabs = [...MOBILE_TABS, { href: session ? '/account' : '/login', label: session ? 'Account' : 'Sign in', icon: Settings }];
    const active = tabs.findIndex((t) => t.href === pathname || (t.icon === Settings && /^\/(account|login|register)$/.test(pathname)));
    return (
        <nav data-tabbar aria-label="Main" className="fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-50 mx-auto max-w-md rounded-full border border-white/10 bg-black/45 p-1.5 shadow-2xl shadow-black/50 backdrop-blur-2xl backdrop-saturate-150 lg:hidden">
            <div className="relative grid grid-cols-6">
                {active >= 0 && (
                    <span
                        aria-hidden
                        className="absolute inset-y-0 left-0 rounded-full bg-white/15 transition-transform duration-500 ease-[cubic-bezier(0.65,0,0.25,1)]"
                        style={{ width: `${100 / tabs.length}%`, transform: `translateX(${active * 100}%)` }}
                    />
                )}
                {tabs.map(({ href, label, icon: Icon }, i) => (
                    <Link
                        key={label}
                        href={href}
                        aria-label={label}
                        aria-current={i === active ? 'page' : undefined}
                        className={`relative grid h-12 place-items-center rounded-full transition active:scale-90 ${i === active ? 'text-white' : 'text-white/60'}`}
                    >
                        <Icon className="h-[22px] w-[22px]" />
                    </Link>
                ))}
            </div>
        </nav>
    );
}

function MenuSection({ label, children }: { label: string; children: React.ReactNode }) {
    return (
        <div className="py-1">
            <p className="px-4 pt-2 pb-1 text-[10px] font-semibold uppercase tracking-widest text-gray-500">{label}</p>
            <div className="mt-0.5">{children}</div>
        </div>
    );
}

function MenuLink({
    href,
    icon: Icon,
    label,
    sub,
    onSelect,
}: {
    href: string;
    icon: React.ComponentType<{ className?: string }>;
    label: string;
    sub?: string;
    onSelect?: () => void;
}) {
    return (
        <Link
            href={href}
            onClick={onSelect}
            role="menuitem"
            className="flex items-center gap-3 px-4 py-2 text-sm text-gray-200 hover:bg-gray-800/60 transition-colors"
        >
            <Icon className="w-4 h-4 text-gray-400 flex-shrink-0" />
            <span className="flex-1 truncate">{label}</span>
            {sub ? <span className="text-[10px] text-gray-500 uppercase tracking-wider">{sub}</span> : null}
        </Link>
    );
}

function MenuExternal({
    href,
    icon: Icon,
    label,
    sub,
}: {
    href: string;
    icon: React.ComponentType<{ className?: string }>;
    label: string;
    sub?: string;
}) {
    return (
        <a
            href={href}
            target={href.startsWith('mailto:') ? undefined : '_blank'}
            rel={href.startsWith('mailto:') ? undefined : 'noopener noreferrer'}
            role="menuitem"
            className="flex items-center gap-3 px-4 py-2 text-sm text-gray-200 hover:bg-gray-800/60 transition-colors"
        >
            <Icon className="w-4 h-4 text-gray-400 flex-shrink-0" />
            <span className="flex-1 truncate">{label}</span>
            {sub ? <span className="text-[10px] text-gray-500 uppercase tracking-wider">{sub}</span> : null}
        </a>
    );
}
