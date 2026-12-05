'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { signOut } from 'next-auth/react';
import { ChevronDown, ChevronsUpDown, ExternalLink, LogOut, Search, SquarePen } from 'lucide-react';
import { NAV, isActive } from '@/lib/nav';
import { useInboxCount } from '@/lib/hooks/useInboxCount';

export type Me = { id: string; name: string; email: string };

const SITE = process.env.NEXT_PUBLIC_RIOCUT_URL || 'https://riocut.com';

export default function Sidebar({ me, onSearch, onNavigate }: { me: Me; onSearch: () => void; onNavigate?: () => void }) {
    const pathname = usePathname() ?? '';
    const inbox = useInboxCount();
    // Collapsed sections are remembered, like Linear.
    const [collapsed, setCollapsed] = useState<string[]>([]);
    useEffect(() => { try { setCollapsed(JSON.parse(localStorage.getItem('admin:nav-collapsed') || '[]')); } catch { /* ignore */ } }, []);
    const toggle = (label: string) => setCollapsed((c) => {
        const next = c.includes(label) ? c.filter((x) => x !== label) : [...c, label];
        localStorage.setItem('admin:nav-collapsed', JSON.stringify(next));
        return next;
    });

    return (
        <aside className="flex h-full w-[244px] shrink-0 flex-col">
            <div className="flex h-14 items-center gap-1 px-3">
                <Link href="/admin/dashboard" onClick={onNavigate} className="flex min-w-0 flex-1 items-center gap-2 rounded-md px-2 py-1.5 transition hover:bg-raised-hover">
                    <span className="grid h-5 w-5 shrink-0 place-items-center rounded-[5px] bg-accent text-[11px] font-bold text-accent-fg">R</span>
                    <span className="truncate text-[15px] font-semibold text-fg">Riocut</span>
                    <span className="text-xs text-fg-4">Admin</span>
                </Link>
                <button onClick={onSearch} aria-label="Search (⌘K)" title="Search  ⌘K" className="grid h-8 w-8 place-items-center rounded-full text-fg-3 transition hover:bg-raised-hover hover:text-fg">
                    <Search className="h-4 w-4" />
                </button>
                <Link href="/admin/blog/new" onClick={onNavigate} aria-label="Write a post" title="Write a post" className="grid h-8 w-8 place-items-center rounded-full border border-line bg-raised text-fg-2 transition hover:bg-raised-hover hover:text-fg">
                    <SquarePen className="h-4 w-4" />
                </Link>
            </div>

            <nav className="flex-1 space-y-5 overflow-y-auto px-3 pb-4 pt-2">
                {NAV.map((group, gi) => {
                    const shut = !!group.label && collapsed.includes(group.label);
                    return (
                        <div key={group.label ?? gi}>
                            {group.label && (
                                <button onClick={() => toggle(group.label!)} aria-expanded={!shut} className="mb-1 flex items-center gap-1 rounded px-2.5 py-0.5 text-[13px] text-fg-4 transition hover:text-fg-3">
                                    {group.label}
                                    <ChevronDown className={`h-3 w-3 transition-transform ${shut ? '-rotate-90' : ''}`} />
                                </button>
                            )}
                            {!shut && (
                                <ul className="space-y-0.5">
                                    {group.items.map((item) => {
                                        const active = isActive(item, pathname);
                                        const Icon = item.icon;
                                        const badge = item.href === '/admin/inbox' && inbox > 0 ? inbox : null;
                                        return (
                                            <li key={item.href}>
                                                <Link
                                                    href={item.href}
                                                    onClick={onNavigate}
                                                    aria-current={active ? 'page' : undefined}
                                                    className={`group flex h-8 items-center gap-2.5 rounded-md px-2.5 text-sm transition ${active ? 'bg-raised-hover text-fg' : 'text-fg-2 hover:bg-raised hover:text-fg'}`}
                                                >
                                                    <Icon className={`h-4 w-4 shrink-0 ${active ? 'text-fg' : 'text-fg-3 group-hover:text-fg-2'}`} strokeWidth={1.75} />
                                                    <span className="flex-1 truncate">{item.label}</span>
                                                    {badge !== null && (
                                                        <span className="text-xs tabular-nums text-fg-3">{badge > 99 ? '99+' : badge}</span>
                                                    )}
                                                </Link>
                                            </li>
                                        );
                                    })}
                                </ul>
                            )}
                        </div>
                    );
                })}
            </nav>

            <UserMenu me={me} />
        </aside>
    );
}

function UserMenu({ me }: { me: Me }) {
    const [open, setOpen] = useState(false);
    const ref = useRef<HTMLDivElement>(null);
    useEffect(() => {
        if (!open) return;
        const close = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
        const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
        document.addEventListener('mousedown', close);
        document.addEventListener('keydown', esc);
        return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', esc); };
    }, [open]);

    return (
        <div ref={ref} className="relative border-t border-line p-3">
            {open && (
                <div role="menu" className="absolute bottom-full left-3 right-3 mb-1 rounded-lg bg-raised p-1 shadow-pop">
                    <a href={SITE} target="_blank" rel="noopener noreferrer" role="menuitem" className="flex h-8 items-center gap-2 rounded-md px-2 text-13 text-fg-2 hover:bg-raised-hover hover:text-fg">
                        <ExternalLink className="h-3.5 w-3.5" /> Open riocut.com
                    </a>
                    <button role="menuitem" onClick={() => signOut({ callbackUrl: '/login' })} className="flex h-8 w-full items-center gap-2 rounded-md px-2 text-13 text-fg-2 hover:bg-raised-hover hover:text-fg">
                        <LogOut className="h-3.5 w-3.5" /> Sign out
                    </button>
                </div>
            )}
            <button onClick={() => setOpen((o) => !o)} aria-expanded={open} className="flex w-full items-center gap-2 rounded-md p-1.5 text-left transition hover:bg-raised">
                <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-gray-700 text-2xs font-semibold text-fg">{(me.name || me.email).charAt(0).toUpperCase()}</span>
                <span className="min-w-0 flex-1">
                    <span className="block truncate text-13 text-fg">{me.name || 'Admin'}</span>
                    <span className="block truncate text-2xs text-fg-4">{me.email}</span>
                </span>
                <ChevronsUpDown className="h-3.5 w-3.5 text-fg-4" />
            </button>
        </div>
    );
}
