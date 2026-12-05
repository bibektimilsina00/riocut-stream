'use client';

import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'react-toastify';
import { Check, Flag, Search, Trash2 } from 'lucide-react';
import { Badge, Button, IconButton, Input, PageHeader, Pagination, Spinner, Table, api, timeAgo, useConfirm } from '@/components/ui';
import { Tabs } from '@/components/admin/analytics/parts';

type Type = 'match' | 'blog';
type Row = { id: string; content: string; createdAt: string; isReply: boolean; status: string; reports: number; author: { id: string | null; name: string; email: string | null; guest: boolean }; where: { label: string; href: string | null } };
type Res = { rows: Row[]; total: number; page: number; pages: number; counts: { blog: number; match: number; pending: number; reported: number } };
type Status = 'all' | 'pending' | 'reported';

function Comments() {
    const router = useRouter();
    const sp = useSearchParams();
    const qc = useQueryClient();
    const [confirm, confirmNode] = useConfirm();
    const type: Type = sp.get('type') === 'blog' ? 'blog' : 'match';
    const q = sp.get('search') ?? '';
    const page = Number(sp.get('page')) || 1;
    const st = (['pending', 'reported'].includes(sp.get('status') ?? '') ? sp.get('status') : 'all') as Status;
    const [search, setSearch] = useState(q);
    const [selected, setSelected] = useState<Set<string>>(new Set());

    const go = (next: Record<string, string | number | null>) => {
        const p = new URLSearchParams(sp.toString());
        for (const [k, v] of Object.entries(next)) v ? p.set(k, String(v)) : p.delete(k);
        router.replace(`/admin/comments?${p}`);
    };
    useEffect(() => { const t = setTimeout(() => search.trim() !== q && go({ search: search.trim() || null, page: null }), 250); return () => clearTimeout(t); }, [search]); // eslint-disable-line react-hooks/exhaustive-deps
    useEffect(() => setSelected(new Set()), [type, q, page, st]);

    const qs = new URLSearchParams({ type, page: String(page), ...(q && { search: q }), ...(st !== 'all' && { status: st }) });
    const { data, isLoading, isFetching } = useQuery({ queryKey: ['admin', 'comments', qs.toString()], queryFn: () => api<Res>(`/api/admin/comments?${qs}`), placeholderData: keepPreviousData });

    const del = useMutation({
        mutationFn: (ids: string[]) => api<{ count: number }>('/api/admin/comments', { method: 'POST', json: { type, ids } }),
        onSuccess: (r) => { toast.success(`${r.count} comment${r.count === 1 ? '' : 's'} deleted`); setSelected(new Set()); qc.invalidateQueries({ queryKey: ['admin', 'comments'] }); },
        onError: (e: Error) => toast.error(e.message),
    });
    const approve = useMutation({
        mutationFn: (ids: string[]) => api<{ count: number }>('/api/admin/comments', { method: 'POST', json: { type, ids, action: 'approve' } }),
        onSuccess: (r) => { toast.success(`${r.count} comment${r.count === 1 ? '' : 's'} approved`); setSelected(new Set()); qc.invalidateQueries({ queryKey: ['admin', 'comments'] }); qc.invalidateQueries({ queryKey: ['admin', 'inbox'] }); },
        onError: (e: Error) => toast.error(e.message),
    });
    const ask = async (ids: string[]) => {
        if (await confirm({ title: ids.length === 1 ? 'Delete this comment?' : `Delete ${ids.length} comments?`, body: 'Replies to them are deleted too. This cannot be undone.', action: 'Delete', danger: true })) del.mutate(ids);
    };

    const rows = data?.rows ?? [];
    const allOn = rows.length > 0 && rows.every((r) => selected.has(r.id));
    const toggle = (id: string) => setSelected((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; });

    return (
        <>
            {confirmNode}
            <PageHeader title="Comments" description="Comments on sports matches and blog posts. Deleting a comment also deletes its replies. Moderation rules are in Settings → General." />
            <div className="mb-3 flex flex-wrap items-center gap-2">
                <Tabs<Type> tabs={[{ id: 'match', label: 'Sports' }, { id: 'blog', label: 'Blog' }]} value={type} onChange={(t) => go({ type: t === 'match' ? null : t, page: null })} />
                <Tabs<Status> tabs={[{ id: 'all', label: 'All' }, { id: 'pending', label: `Waiting${data?.counts.pending ? ` · ${data.counts.pending}` : ''}` }, { id: 'reported', label: `Reported${data?.counts.reported ? ` · ${data.counts.reported}` : ''}` }]} value={st} onChange={(v) => go({ status: v === 'all' ? null : v, page: null })} />
                <div className="relative min-w-[220px] flex-1">
                    <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-fg-4" />
                    <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder={type === 'blog' ? 'Text, author or post' : 'Text, author or match'} className="pl-8" aria-label="Search comments" />
                </div>
                {isFetching && !isLoading && <Spinner />}
            </div>

            {selected.size > 0 && (
                <div className="mb-3 flex items-center gap-2 rounded-lg border border-line-strong bg-raised px-3 py-2 text-13">
                    <span className="text-fg">{selected.size} selected</span>
                    <div className="ml-auto flex gap-1.5">
                        {st !== 'all' && <Button size="sm" loading={approve.isPending} onClick={() => approve.mutate([...selected])}>Approve</Button>}
                        <Button size="sm" variant="danger" loading={del.isPending} onClick={() => ask([...selected])}>Delete</Button>
                        <Button size="sm" variant="ghost" onClick={() => setSelected(new Set())}>Clear</Button>
                    </div>
                </div>
            )}

            <Table loading={isLoading} empty={q ? 'No comments match this search.' : 'No comments yet.'}
                head={[<input key="all" type="checkbox" aria-label="Select all" checked={allOn} onChange={() => setSelected(allOn ? new Set() : new Set(rows.map((r) => r.id)))} className="accent-[#2dd4bf]" />, 'Comment', 'Author', type === 'blog' ? 'Post' : 'Match', 'Posted', '']}>
                {rows.map((c) => (
                    <tr key={c.id}>
                        <td className="w-8"><input type="checkbox" aria-label="Select comment" checked={selected.has(c.id)} onChange={() => toggle(c.id)} className="accent-[#2dd4bf]" /></td>
                        <td className="max-w-[420px]">
                            <p className="line-clamp-2 whitespace-pre-line text-fg-2">{c.content}</p>
                            <span className="flex gap-2 text-2xs text-fg-4">
                                {c.isReply && <span>Reply</span>}
                                {c.status === 'pending' && <span className="text-amber-400">Hidden · waiting for review</span>}
                                {c.reports > 0 && <span className="flex items-center gap-1"><Flag className="h-3 w-3" />{c.reports} report{c.reports === 1 ? '' : 's'}</span>}
                            </span>
                        </td>
                        <td className="whitespace-nowrap">
                            {c.author.id ? <Link href={`/admin/users?u=${c.author.id}`} className="text-fg-2 hover:text-fg hover:underline">{c.author.name}</Link> : <span className="text-fg-3">{c.author.name}</span>}
                            {c.author.guest && <span className="ml-1.5"><Badge>Guest</Badge></span>}
                        </td>
                        <td className="max-w-[220px] truncate">{c.where.href ? <a href={c.where.href} target="_blank" rel="noopener noreferrer" className="text-fg-3 hover:text-fg hover:underline">{c.where.label}</a> : c.where.label}</td>
                        <td className="whitespace-nowrap text-fg-3">{timeAgo(c.createdAt)}</td>
                        <td className="whitespace-nowrap">
                            {(c.status === 'pending' || c.reports > 0) && <IconButton label="Approve" onClick={() => approve.mutate([c.id])}><Check className="h-3.5 w-3.5" /></IconButton>}
                            <IconButton label="Delete" tone="danger" onClick={() => ask([c.id])}><Trash2 className="h-3.5 w-3.5" /></IconButton>
                        </td>
                    </tr>
                ))}
            </Table>
            {data && <Pagination page={data.page} pages={data.pages} total={data.total} onPage={(p) => go({ page: p })} />}
        </>
    );
}

export default function CommentsPage() {
    return <Suspense fallback={<Spinner />}><Comments /></Suspense>;
}
