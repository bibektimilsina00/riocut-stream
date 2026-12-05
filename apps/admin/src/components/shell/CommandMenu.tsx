'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { signOut } from 'next-auth/react';
import { CornerDownLeft, ExternalLink, LogOut, Megaphone, PenSquare, Search, User, type LucideIcon } from 'lucide-react';
import { ALL_NAV } from '@/lib/nav';

type Cmd = { id: string; label: string; hint?: string; group: string; icon: LucideIcon; keywords?: string; run: () => void };

const SITE = process.env.NEXT_PUBLIC_RIOCUT_URL || 'https://riocut.com';

/** Cmd+K: jump to any page, run common actions, or find a user by name/email. */
export default function CommandMenu({ open, onClose }: { open: boolean; onClose: () => void }) {
    const router = useRouter();
    const [q, setQ] = useState('');
    const [sel, setSel] = useState(0);
    const [users, setUsers] = useState<{ id: string; name: string; email: string }[]>([]);
    const input = useRef<HTMLInputElement>(null);
    const list = useRef<HTMLDivElement>(null);

    useEffect(() => {
        if (!open) return;
        setQ(''); setSel(0); setUsers([]);
        requestAnimationFrame(() => input.current?.focus());
    }, [open]);

    // User search (debounced) once the query looks like a name or email.
    useEffect(() => {
        if (!open || q.trim().length < 2) { setUsers([]); return; }
        const ctl = new AbortController();
        const t = setTimeout(async () => {
            try {
                const r = await fetch(`/api/admin/users?search=${encodeURIComponent(q.trim())}&limit=5`, { signal: ctl.signal });
                if (r.ok) setUsers(((await r.json()).users ?? []).slice(0, 5));
            } catch { /* aborted */ }
        }, 200);
        return () => { clearTimeout(t); ctl.abort(); };
    }, [q, open]);

    const go = (href: string) => () => { onClose(); router.push(href); };

    const commands = useMemo<Cmd[]>(() => [
        ...ALL_NAV.map((n) => ({ id: n.href, label: n.label, hint: n.group, group: 'Go to', icon: n.icon, keywords: n.keywords, run: go(n.href) })),
        { id: 'new-post', label: 'Write a blog post', group: 'Actions', icon: PenSquare, keywords: 'new create article', run: go('/admin/blog/new') },
        { id: 'new-ann', label: 'New announcement', group: 'Actions', icon: Megaphone, keywords: 'banner create', run: go('/admin/announcements?new=1') },
        { id: 'site', label: 'Open riocut.com', group: 'Actions', icon: ExternalLink, keywords: 'website live', run: () => { onClose(); window.open(SITE, '_blank', 'noopener'); } },
        { id: 'out', label: 'Sign out', group: 'Actions', icon: LogOut, keywords: 'logout log out', run: () => signOut({ callbackUrl: '/login' }) },
        // eslint-disable-next-line react-hooks/exhaustive-deps
    ], []);

    const results = useMemo(() => {
        const s = q.trim().toLowerCase();
        const match = (c: Cmd) => !s || `${c.label} ${c.hint ?? ''} ${c.keywords ?? ''}`.toLowerCase().includes(s);
        const userCmds: Cmd[] = users.map((u) => ({ id: `u:${u.id}`, label: u.name || u.email, hint: u.email, group: 'Users', icon: User, run: go(`/admin/users?u=${u.id}`) }));
        return [...commands.filter(match), ...userCmds];
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [q, users, commands]);

    useEffect(() => setSel((i) => Math.min(i, Math.max(0, results.length - 1))), [results.length]);
    useEffect(() => { list.current?.querySelector(`[data-i="${sel}"]`)?.scrollIntoView({ block: 'nearest' }); }, [sel]);

    if (!open) return null;

    const onKey = (e: React.KeyboardEvent) => {
        if (e.key === 'ArrowDown') { e.preventDefault(); setSel((i) => (i + 1) % Math.max(1, results.length)); }
        else if (e.key === 'ArrowUp') { e.preventDefault(); setSel((i) => (i - 1 + results.length) % Math.max(1, results.length)); }
        else if (e.key === 'Enter') { e.preventDefault(); results[sel]?.run(); }
        else if (e.key === 'Escape') { e.preventDefault(); onClose(); }
    };

    let lastGroup = '';
    return (
        <div className="fixed inset-0 z-[100] flex items-start justify-center bg-black/50 px-4 pt-[14vh]" onMouseDown={onClose}>
            <div role="dialog" aria-modal aria-label="Command menu" onMouseDown={(e) => e.stopPropagation()} onKeyDown={onKey}
                className="w-full max-w-[620px] overflow-hidden rounded-xl bg-raised shadow-pop animate-[cmd-in_0.12s_ease-out]">
                <div className="flex items-center gap-3 border-b border-line px-4">
                    <Search className="h-4 w-4 text-fg-3" />
                    <input
                        ref={input}
                        value={q}
                        onChange={(e) => { setQ(e.target.value); setSel(0); }}
                        placeholder="Type a command, page or user…"
                        className="h-12 flex-1 bg-transparent text-[15px] text-fg placeholder-fg-4 outline-none"
                        aria-label="Search commands"
                    />
                </div>
                <div ref={list} className="max-h-[52vh] overflow-y-auto p-1.5">
                    {results.length === 0 && <p className="px-3 py-8 text-center text-13 text-fg-3">No results for “{q}”</p>}
                    {results.map((c, i) => {
                        const header = c.group !== lastGroup ? (lastGroup = c.group) : null;
                        const Icon = c.icon;
                        return (
                            <div key={c.id}>
                                {header && <p className="px-2.5 pb-1 pt-2.5 text-2xs font-medium text-fg-4">{header}</p>}
                                <button
                                    data-i={i}
                                    onMouseMove={() => setSel(i)}
                                    onClick={c.run}
                                    className={`flex h-9 w-full items-center gap-3 rounded-md px-2.5 text-left text-13 ${i === sel ? 'bg-raised-hover text-fg' : 'text-fg-2'}`}
                                >
                                    <Icon className="h-4 w-4 shrink-0 text-fg-3" />
                                    <span className="truncate">{c.label}</span>
                                    {c.hint && <span className="truncate text-fg-4">{c.hint}</span>}
                                    {i === sel && <CornerDownLeft className="ml-auto h-3.5 w-3.5 shrink-0 text-fg-4" />}
                                </button>
                            </div>
                        );
                    })}
                </div>
                <div className="flex items-center gap-4 border-t border-line px-4 py-2 text-2xs text-fg-4">
                    <span>↑↓ to move</span><span>↵ to open</span><span>esc to close</span>
                    <span className="ml-auto">G then H / I / A / U jumps to Home, Inbox, Analytics, Users</span>
                </div>
            </div>
            <style>{'@keyframes cmd-in{from{opacity:0;transform:scale(.98) translateY(-4px)}to{opacity:1;transform:none}}'}</style>
        </div>
    );
}
