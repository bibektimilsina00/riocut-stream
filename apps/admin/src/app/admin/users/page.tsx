'use client';

import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'react-toastify';
import { Ban, Copy, KeyRound, MessageSquare, Search, ShieldCheck, Trash2, User as UserIcon, UserCheck, Users as UsersIcon } from 'lucide-react';
import { ActionMenu, Badge, Button, Dialog, Drawer, Field, Input, PageHeader, Pagination, Select, Spinner, Table, api, timeAgo, useConfirm } from '@/components/ui';
import { countryName, flag } from '@/components/admin/analytics/parts';

type Row = { id: string; name: string; email: string; role: string; isActive: boolean; isBanned: boolean; createdAt: string; lastSeenAt: string | null };
const TABS = [
    { id: 'all', label: 'All', empty: 'No one has signed up yet.' },
    { id: 'members', label: 'Members', empty: 'No members yet.' },
    { id: 'admins', label: 'Admins', empty: 'No admins.' },
    { id: 'new', label: 'New this week', empty: 'Nobody signed up in the last 7 days.' },
    { id: 'banned', label: 'Banned', empty: 'Nobody is banned.' },
] as const;
type TabId = (typeof TABS)[number]['id'];
type List = { users: Row[]; total: number; page: number; pages: number; counts: Record<TabId, number>; me: string };

const TMDB_IMG = 'https://image.tmdb.org/t/p/w92';

function status(u: Pick<Row, 'isBanned' | 'isActive'>) {
    if (u.isBanned) return <Badge tone="red" dot>Banned</Badge>;
    if (!u.isActive) return <Badge tone="amber" dot>Inactive</Badge>;
    return <Badge tone="green" dot>Active</Badge>;
}

function UsersPage() {
    const router = useRouter();
    const pathname = usePathname();
    const sp = useSearchParams();
    const [search, setSearch] = useState(sp.get('search') ?? '');
    const [debounced, setDebounced] = useState(search);
    const tab = (TABS.find((t) => t.id === sp.get('tab'))?.id ?? 'all') as TabId;
    const sort = sp.get('sort') ?? 'newest';
    const page = Number(sp.get('page')) || 1;
    const openId = sp.get('u');

    const setParam = (patch: Record<string, string | null>) => {
        const next = new URLSearchParams(sp.toString());
        for (const [k, v] of Object.entries(patch)) v ? next.set(k, v) : next.delete(k);
        if (!('page' in patch) && !('u' in patch)) next.delete('page');
        router.replace(`${pathname}?${next}`, { scroll: false });
    };

    useEffect(() => { const t = setTimeout(() => setDebounced(search.trim()), 250); return () => clearTimeout(t); }, [search]);
    useEffect(() => { if (debounced !== (sp.get('search') ?? '')) setParam({ search: debounced || null }); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [debounced]);

    const qs = new URLSearchParams({ page: String(page), sort, ...(debounced && { search: debounced }), ...(tab !== 'all' && { tab }) });
    const { data, isLoading, isFetching } = useQuery({ queryKey: ['admin', 'users', qs.toString()], queryFn: () => api<List>(`/api/admin/users?${qs}`), placeholderData: keepPreviousData });
    const qc = useQueryClient();
    const [confirm, confirmNode] = useConfirm();
    const act = useMutation({
        mutationFn: ({ u, body }: { u: Row; body: Record<string, unknown> | null; msg: string }) => api(`/api/admin/users/${u.id}`, body ? { method: 'PATCH', json: body } : { method: 'DELETE' }),
        onSuccess: (_r, v) => toast.success(v.msg), onError: (e: Error) => toast.error(e.message),
        onSettled: () => qc.invalidateQueries({ queryKey: ['admin', 'users'] }),
    });
    const rowMenu = (u: Row) => [
        { label: 'Open', icon: <UserIcon />, onClick: () => setParam({ u: u.id }) },
        { label: 'Comments', icon: <MessageSquare />, href: `/admin/comments?search=${encodeURIComponent(u.email)}` },
        { label: 'Copy email', icon: <Copy />, onClick: () => navigator.clipboard.writeText(u.email).then(() => toast.success('Email copied')) },
        // no role change, ban or delete on your own account (the server refuses those too)
        ...(u.id === data?.me ? [] : ['divider' as const,
        u.role === 'admin'
            ? { label: 'Remove admin', icon: <ShieldCheck />, onClick: async () => { if (await confirm({ title: `Remove admin from ${u.name}?`, body: 'They lose access to this panel within a minute.', action: 'Remove admin', danger: true })) act.mutate({ u, body: { role: 'user' }, msg: `${u.name} is no longer an admin` }); } }
            : { label: 'Make admin', icon: <ShieldCheck />, onClick: async () => { if (await confirm({ title: `Make ${u.name} an admin?`, body: 'They get full access to this panel.', action: 'Make admin' })) act.mutate({ u, body: { role: 'admin' }, msg: `${u.name} is now an admin` }); } },
        u.isBanned
            ? { label: 'Unban', icon: <UserCheck />, onClick: () => act.mutate({ u, body: { isBanned: false }, msg: `${u.name} unbanned` }) }
            : { label: 'Ban', icon: <Ban />, danger: true, onClick: async () => { if (await confirm({ title: `Ban ${u.name}?`, body: 'They are signed out within a minute and can’t sign in again until unbanned.', action: 'Ban', danger: true })) act.mutate({ u, body: { isBanned: true }, msg: `${u.name} banned` }); } },
        { label: 'Delete', icon: <Trash2 />, danger: true, onClick: async () => { if (await confirm({ title: `Delete ${u.name}?`, body: 'Their account, watchlist, history and comments are removed for good.', action: 'Delete', danger: true })) act.mutate({ u, body: null, msg: `${u.name} deleted` }); } }]),
    ];
    // keep showing the last counts while the next page loads
    const [counts, setCounts] = useState<List['counts']>();
    useEffect(() => { if (data?.counts) setCounts(data.counts); }, [data?.counts]);
    const me = data?.me;

    return (
        <>
            {confirmNode}
            <PageHeader
                title="Users"
                description="Everyone who signed up on a Riocut site. Click a row for their activity, or use ⋯ to change role, ban or delete."
            />

            <nav className="mb-4 flex gap-5 overflow-x-auto border-b border-line">
                {TABS.map((t) => (
                    <button key={t.id} onClick={() => setParam({ tab: t.id === 'all' ? null : t.id })}
                        className={`-mb-px flex shrink-0 items-center gap-1.5 border-b-2 pb-2.5 text-13 font-medium transition ${tab === t.id ? 'border-fg text-fg' : 'border-transparent text-fg-3 hover:text-fg'}`}>
                        {t.label}{counts && <span className="tabular-nums text-fg-4">{counts[t.id].toLocaleString()}</span>}
                    </button>
                ))}
            </nav>

            <div className="mb-3 flex flex-wrap items-center gap-2">
                <div className="relative min-w-[220px] flex-1">
                    <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-fg-4" />
                    <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search name or email" className="pl-8" aria-label="Search users" />
                </div>
                <Select value={sort} onChange={(e) => setParam({ sort: e.target.value })} className="w-auto" aria-label="Sort">
                    <option value="newest">Newest first</option><option value="oldest">Oldest first</option><option value="name">Name A–Z</option>
                </Select>
                {isFetching && !isLoading && <Spinner />}
            </div>

            <Table head={['Name', 'Role', 'Status', 'Last seen', 'Joined', '']} loading={isLoading}
                empty={debounced ? 'No users match this search.' : TABS.find((t) => t.id === tab)?.empty}>
                {data?.users.map((u) => (
                    <tr key={u.id} onClick={() => setParam({ u: u.id })} className="cursor-pointer">
                        <td>
                            <div className="flex items-center gap-2.5">
                                <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-gray-700 text-2xs font-semibold">{(u.name || u.email).charAt(0).toUpperCase()}</span>
                                <div className="min-w-0">
                                    <p className="truncate text-fg">{u.name}{u.id === me && <span className="ml-1.5 text-xs text-fg-4">You</span>}</p>
                                    <p className="truncate text-xs text-fg-4">{u.email}</p>
                                </div>
                            </div>
                        </td>
                        <td>{u.role === 'admin' ? <Badge tone="accent">Admin</Badge> : <span className="text-fg-3">User</span>}</td>
                        <td>{status(u)}</td>
                        <td className="whitespace-nowrap text-fg-3">{timeAgo(u.lastSeenAt)}</td>
                        <td className="whitespace-nowrap text-fg-3">{new Date(u.createdAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}</td>
                        <td className="w-10" onClick={(e) => e.stopPropagation()}><ActionMenu items={rowMenu(u)} /></td>
                    </tr>
                ))}
            </Table>
            {data && <Pagination page={data.page} pages={data.pages} total={data.total} onPage={(p) => setParam({ page: String(p) })} />}

            <UserDrawer id={openId} onClose={() => setParam({ u: null })} />
        </>
    );
}

type Detail = {
    user: Row & { updatedAt: string; _count: Record<'watchlist' | 'continueWatching' | 'watchRooms' | 'blogComments' | 'matchComments' | 'tvFavorites', number> };
    watching: { mediaId: number; mediaType: string; title: string; posterPath: string | null; progress: number; season: number | null; episode: number | null; updatedAt: string }[];
    watchlist: { mediaId: number; mediaType: string; title: string; posterPath: string | null; addedAt: string }[];
    matchComments: { id: string; content: string; matchKey: string; createdAt: string }[];
    blogComments: { id: string; content: string; createdAt: string; post: { title: string; slug: string } }[];
    rooms: { id: string; roomCode: string; mediaTitle: string; isActive: boolean; createdAt: string }[];
    events: { app: string; path: string; title: string | null; createdAt: string }[];
    history: { action: string; summary: string; actorEmail: string; createdAt: string }[];
    sessions30d: number; lastSeenAt: string | null; lastCountry: string | null; lastDevice: string | null;
};

function UserDrawer({ id, onClose }: { id: string | null; onClose: () => void }) {
    const qc = useQueryClient();
    const [confirm, confirmNode] = useConfirm();
    const [pw, setPw] = useState<string | null>(null);
    const { data, isLoading, error } = useQuery({ queryKey: ['admin', 'user', id], queryFn: () => api<Detail>(`/api/admin/users/${id}`), enabled: !!id });

    const patch = useMutation({
        mutationFn: (body: Record<string, unknown>) => api(`/api/admin/users/${id}`, { method: 'PATCH', json: body }),
        onSuccess: (_d, body) => {
            qc.invalidateQueries({ queryKey: ['admin', 'users'] });
            qc.invalidateQueries({ queryKey: ['admin', 'user', id] });
            toast.success(body.password ? 'Password changed' : 'Saved');
            setPw(null);
        },
        onError: (e: Error) => toast.error(e.message),
    });
    const del = useMutation({
        mutationFn: () => api(`/api/admin/users/${id}`, { method: 'DELETE' }),
        onSuccess: () => { qc.invalidateQueries({ queryKey: ['admin', 'users'] }); toast.success('User deleted'); onClose(); },
        onError: (e: Error) => toast.error(e.message),
    });

    const u = data?.user;
    return (
        <Drawer open={!!id} onClose={onClose} title={u ? u.name : 'User'}>
            {confirmNode}
            {isLoading && <Spinner className="mx-auto mt-10" />}
            {error && <p className="text-13 text-red-400">{(error as Error).message}</p>}
            {u && data && (
                <div className="space-y-6">
                    <div className="flex items-start gap-3">
                        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-gray-700 text-base font-semibold">{u.name.charAt(0).toUpperCase()}</span>
                        <div className="min-w-0 flex-1">
                            <p className="truncate text-[15px] font-medium text-fg">{u.name}</p>
                            <p className="truncate text-13 text-fg-3">{u.email}</p>
                            <div className="mt-2 flex flex-wrap gap-1.5">
                                {status(u)}
                                {u.role === 'admin' && <Badge tone="accent">Admin</Badge>}
                            </div>
                        </div>
                    </div>

                    <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-13">
                        {[
                            ['Joined', new Date(u.createdAt).toLocaleDateString(undefined, { dateStyle: 'medium' })],
                            ['Last seen', data.lastSeenAt ? `${timeAgo(data.lastSeenAt)}${data.lastCountry ? ` · ${flag(data.lastCountry)} ${countryName(data.lastCountry)}` : ''}` : 'Never'],
                            ['Sessions (30 days)', data.sessions30d],
                            ['Device', data.lastDevice ?? '—'],
                            ['Watchlist', u._count.watchlist],
                            ['Comments', u._count.matchComments + u._count.blogComments],
                            ['Rooms hosted', u._count.watchRooms],
                            ['TV favourites', u._count.tvFavorites],
                        ].map(([k, v]) => (
                            <div key={String(k)}><dt className="text-xs text-fg-4">{k}</dt><dd className="mt-0.5 text-fg-2">{v}</dd></div>
                        ))}
                    </dl>

                    <div className="flex flex-wrap gap-2">
                        {u.isBanned ? (
                            <Button size="sm" icon={<UserCheck className="h-3.5 w-3.5" />} loading={patch.isPending} onClick={() => patch.mutate({ isBanned: false })}>Unban</Button>
                        ) : (
                            <Button size="sm" icon={<Ban className="h-3.5 w-3.5" />} onClick={async () => {
                                if (await confirm({ title: `Ban ${u.name}?`, body: 'They’re signed out within a minute and can’t sign in again until unbanned.', action: 'Ban user', danger: true })) patch.mutate({ isBanned: true });
                            }}>Ban</Button>
                        )}
                        <Button size="sm" icon={<ShieldCheck className="h-3.5 w-3.5" />} onClick={async () => {
                            const toAdmin = u.role !== 'admin';
                            if (await confirm({ title: toAdmin ? `Make ${u.name} an admin?` : `Remove admin from ${u.name}?`, body: toAdmin ? 'Admins can change everything in this panel.' : 'They lose access to this panel immediately.', action: toAdmin ? 'Make admin' : 'Remove admin', danger: !toAdmin }))
                                patch.mutate({ role: toAdmin ? 'admin' : 'user' });
                        }}>{u.role === 'admin' ? 'Remove admin' : 'Make admin'}</Button>
                        <Button size="sm" icon={<KeyRound className="h-3.5 w-3.5" />} onClick={() => setPw('')}>Reset password</Button>
                        <Button size="sm" variant="ghost" className="hover:!text-red-400" icon={<Trash2 className="h-3.5 w-3.5" />} onClick={async () => {
                            if (await confirm({ title: `Delete ${u.name}?`, body: 'Their account, watchlist, history and comments are deleted for good.', action: 'Delete user', danger: true })) del.mutate();
                        }}>Delete</Button>
                    </div>

                    {data.watching.length > 0 && (
                        <Section title="Continue watching">
                            <MediaStrip items={data.watching.map((w) => ({ key: `${w.mediaType}${w.mediaId}`, title: w.title, poster: w.posterPath, sub: w.mediaType === 'tv' && w.season ? `S${w.season} E${w.episode} · ${w.progress}%` : `${w.progress}%`, href: w.mediaType === 'match' ? null : `https://riocut.com/${w.mediaType}/${w.mediaId}` }))} />
                        </Section>
                    )}
                    {data.watchlist.length > 0 && (
                        <Section title="Watchlist">
                            <MediaStrip items={data.watchlist.map((w) => ({ key: `${w.mediaType}${w.mediaId}`, title: w.title, poster: w.posterPath, sub: timeAgo(w.addedAt), href: w.mediaType === 'match' ? null : `https://riocut.com/${w.mediaType}/${w.mediaId}` }))} />
                        </Section>
                    )}
                    {data.events.length > 0 && (
                        <Section title="Recent pages">
                            <ul className="divide-y divide-line rounded-md border border-line">
                                {data.events.map((e, i) => (
                                    <li key={i} className="flex items-center gap-2 px-3 py-1.5 text-13">
                                        <Badge>{e.app}</Badge>
                                        <span className="min-w-0 flex-1 truncate text-fg-2" title={e.path}>{e.title || e.path}</span>
                                        <span className="shrink-0 text-xs text-fg-4">{timeAgo(e.createdAt)}</span>
                                    </li>
                                ))}
                            </ul>
                        </Section>
                    )}
                    {(data.matchComments.length > 0 || data.blogComments.length > 0) && (
                        <Section title="Comments" action={<Link href={`/admin/comments?search=${encodeURIComponent(u.email)}`} className="text-xs text-fg-3 hover:text-fg">See all</Link>}>
                            <ul className="space-y-2">
                                {[...data.matchComments.map((c) => ({ ...c, where: `Match ${c.matchKey.split(':')[0]}` })), ...data.blogComments.map((c) => ({ ...c, where: c.post.title }))]
                                    .sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt)).slice(0, 6).map((c) => (
                                        <li key={c.id} className="rounded-md border border-line px-3 py-2 text-13">
                                            <p className="line-clamp-2 text-fg-2">{c.content}</p>
                                            <p className="mt-1 text-xs text-fg-4">{c.where} · {timeAgo(c.createdAt)}</p>
                                        </li>
                                    ))}
                            </ul>
                        </Section>
                    )}
                    {data.history.length > 0 && (
                        <Section title="Admin history">
                            <ul className="space-y-1.5 text-13">
                                {data.history.map((h, i) => (
                                    <li key={i} className="flex gap-2"><span className="text-fg-2">{h.summary}</span><span className="ml-auto shrink-0 text-xs text-fg-4">{h.actorEmail.split('@')[0]} · {timeAgo(h.createdAt)}</span></li>
                                ))}
                            </ul>
                        </Section>
                    )}

                    <Dialog open={pw !== null} onClose={() => setPw(null)} title="Reset password" description={`Set a new password for ${u.email}. Tell them yourself; no email is sent.`}
                        footer={<><Button variant="ghost" onClick={() => setPw(null)}>Cancel</Button><Button variant="primary" loading={patch.isPending} disabled={(pw ?? '').length < 8} onClick={() => patch.mutate({ password: pw })}>Set password</Button></>}>
                        <Field label="New password" hint="At least 8 characters."><Input type="text" autoComplete="new-password" value={pw ?? ''} onChange={(e) => setPw(e.target.value)} /></Field>
                    </Dialog>
                </div>
            )}
        </Drawer>
    );
}

function Section({ title, action, children }: { title: string; action?: React.ReactNode; children: React.ReactNode }) {
    return (
        <section>
            <div className="mb-2 flex items-center justify-between"><h3 className="text-xs font-medium text-fg-3">{title}</h3>{action}</div>
            {children}
        </section>
    );
}

function MediaStrip({ items }: { items: { key: string; title: string; poster: string | null; sub: string; href: string | null }[] }) {
    return (
        <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
            {items.map((m) => {
                const inner = (
                    <>
                        <div className="aspect-[2/3] w-full overflow-hidden rounded bg-raised">
                            {m.poster && <img src={m.poster.startsWith('http') ? m.poster : `${TMDB_IMG}${m.poster}`} alt="" loading="lazy" className="h-full w-full object-cover" />}
                        </div>
                        <p className="mt-1 truncate text-xs text-fg-2">{m.title}</p>
                        <p className="truncate text-2xs text-fg-4">{m.sub}</p>
                    </>
                );
                return m.href
                    ? <a key={m.key} href={m.href} target="_blank" rel="noopener noreferrer" className="w-[72px] shrink-0 hover:opacity-80">{inner}</a>
                    : <div key={m.key} className="w-[72px] shrink-0">{inner}</div>;
            })}
        </div>
    );
}

export default function Page() {
    return <Suspense fallback={<UsersIcon className="hidden" />}><UsersPage /></Suspense>;
}
