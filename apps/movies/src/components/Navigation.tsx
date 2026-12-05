'use client';

import { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import LiquidTabs from './LiquidTabs';
import Link from 'next/link';
import Image from 'next/image';
import { usePathname, useRouter } from 'next/navigation';
import { useSession, signOut } from 'next-auth/react';
import { Film, Search, Home, Bookmark, Clapperboard, Tv, LogIn, LogOut, BookOpen, Loader2, Activity, Users, LifeBuoy, Settings, History, ArrowUpRight } from 'lucide-react';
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
                                                className="absolute right-0 z-50 mt-3 w-72 max-h-[80vh] origin-top-right animate-[menu-in_0.18s_ease-out] overflow-y-auto overscroll-contain rounded-3xl border border-white/10 bg-neutral-900/85 p-2 text-white shadow-[0_30px_70px_-15px_rgba(0,0,0,0.85)] backdrop-blur-2xl backdrop-saturate-150 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
                                            >
                                                <Link href="/account" onClick={() => setUserMenuOpen(false)} role="menuitem" className="flex items-center gap-3 rounded-2xl p-2.5 transition hover:bg-white/[0.07]">
                                                    <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-gradient-to-br from-teal-300 to-cyan-500 text-base font-bold text-black">
                                                        {((session.user?.name || session.user?.email || 'U').trim().charAt(0) || 'U').toUpperCase()}
                                                    </span>
                                                    <span className="min-w-0">
                                                        <span className="block truncate text-sm font-semibold">{session.user?.name ?? 'Account'}</span>
                                                        <span className="block truncate text-xs text-white/50">{session.user?.email}</span>
                                                    </span>
                                                </Link>

                                                <div className="my-1.5 h-px bg-white/10" />
                                                <MenuLink href="/watchlist" icon={Bookmark} label="My List" onSelect={() => setUserMenuOpen(false)} />
                                                <MenuLink href="/continue-watching" icon={History} label="Continue Watching" onSelect={() => setUserMenuOpen(false)} />
                                                <MenuLink href="/watch-party" icon={Users} label="Watch Party" onSelect={() => setUserMenuOpen(false)} />
                                                <MenuLink href="/account" icon={Settings} label="Account settings" onSelect={() => setUserMenuOpen(false)} />

                                                <MenuSection label="More from Riocut">
                                                    <MenuExternal href={process.env.NEXT_PUBLIC_RIOCUT_SPORTS_URL || 'https://sports.riocut.com'} icon={Activity} label="Live Sports" />
                                                    <MenuExternal href={process.env.NEXT_PUBLIC_RIOCUT_TV_URL || 'https://tv.riocut.com'} icon={Tv} label="Live TV" />
                                                    <MenuExternal href={process.env.NEXT_PUBLIC_BLOG_URL || process.env.NEXT_PUBLIC_BLOG_SITE_URL || 'https://blog.riocut.com'} icon={BookOpen} label="Blog" />
                                                    <MenuExternal href="mailto:support@khareedlow.com" icon={LifeBuoy} label="Help & Feedback" />
                                                </MenuSection>

                                                <div className="my-1.5 h-px bg-white/10" />
                                                <button
                                                    onClick={handleSignOut}
                                                    disabled={isSigningOut}
                                                    role="menuitem"
                                                    className="group/m flex w-full items-center gap-3 rounded-2xl px-2.5 py-2 text-sm text-rose-300 transition hover:bg-rose-500/10 disabled:cursor-not-allowed disabled:opacity-50"
                                                >
                                                    <span className="grid h-8 w-8 place-items-center rounded-full bg-rose-500/10">
                                                        {isSigningOut ? <Loader2 className="h-4 w-4 animate-spin" /> : <LogOut className="h-4 w-4" />}
                                                    </span>
                                                    {isSigningOut ? 'Signing out…' : 'Sign out'}
                                                </button>
                                                <p className="pb-1 pt-2 text-center text-[10px] text-white/25">Riocut · v{process.env.NEXT_PUBLIC_BUILD_VERSION?.slice(0, 12) || 'dev'}</p>
                                                <style>{'@keyframes menu-in{from{opacity:0;transform:translateY(-6px) scale(.98)}to{opacity:1;transform:none}}'}</style>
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
        <div className="pt-2">
            <p className="px-3 pb-1 text-[11px] font-medium text-white/35">{label}</p>
            {children}
        </div>
    );
}

const MENU_ROW = 'group/m flex items-center gap-3 rounded-2xl px-2.5 py-2 text-sm text-white/80 transition hover:bg-white/[0.07] hover:text-white';
const MenuIcon = ({ icon: Icon }: { icon: React.ComponentType<{ className?: string }> }) => (
    <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-white/[0.06] text-white/60 transition group-hover/m:bg-white group-hover/m:text-black">
        <Icon className="h-4 w-4" />
    </span>
);

function MenuLink({ href, icon, label, onSelect }: { href: string; icon: React.ComponentType<{ className?: string }>; label: string; onSelect?: () => void }) {
    return (
        <Link href={href} onClick={onSelect} role="menuitem" className={MENU_ROW}>
            <MenuIcon icon={icon} />
            <span className="flex-1 truncate">{label}</span>
        </Link>
    );
}

function MenuExternal({ href, icon, label }: { href: string; icon: React.ComponentType<{ className?: string }>; label: string }) {
    const mail = href.startsWith('mailto:');
    return (
        <a href={href} target={mail ? undefined : '_blank'} rel={mail ? undefined : 'noopener noreferrer'} role="menuitem" className={MENU_ROW}>
            <MenuIcon icon={icon} />
            <span className="flex-1 truncate">{label}</span>
            {!mail && <ArrowUpRight className="h-3.5 w-3.5 text-white/30 opacity-0 transition group-hover/m:opacity-100" />}
        </a>
    );
}
