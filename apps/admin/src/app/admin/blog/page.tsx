'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'react-toastify';
import { BookOpen, Copy, Eye, EyeOff, Pencil, Plus, Search, Send, Trash2 } from 'lucide-react';
import { ActionMenu, Badge, Button, EmptyState, Input, PageHeader, Pagination, Select, Spinner, Table, api, timeAgo, useConfirm } from '@/components/ui';
import { Tabs } from '@/components/admin/analytics/parts';

type Row = {
    id: string; slug: string; title: string; status: string; category: string; featuredImage: string | null; mediaTitle: string | null; mediaPosterPath: string | null;
    viewCount: number; readingTime: number; publishedAt: string | null; updatedAt: string; author: { name: string }; _count: { comments: number; likes: number };
};
type Res = { posts: Row[]; total: number; page: number; pages: number; counts: Record<string, number> };
type Status = '' | 'published' | 'draft';

export default function BlogList() {
    const router = useRouter();
    const qc = useQueryClient();
    const [confirm, confirmNode] = useConfirm();
    const [status, setStatus] = useState<Status>('');
    const [category, setCategory] = useState('');
    const [sort, setSort] = useState('updated');
    const [search, setSearch] = useState('');
    const [q, setQ] = useState('');
    const [page, setPage] = useState(1);
    const [selected, setSelected] = useState<Set<string>>(new Set());
    useEffect(() => { const t = setTimeout(() => { setQ(search.trim()); setPage(1); }, 250); return () => clearTimeout(t); }, [search]);
    useEffect(() => setSelected(new Set()), [status, category, q, page]);

    const qs = new URLSearchParams({ page: String(page), sort, ...(status && { status }), ...(category && { category }), ...(q && { search: q }) });
    const { data, isLoading, isFetching } = useQuery({ queryKey: ['admin', 'blog', 'list', qs.toString()], queryFn: () => api<Res>(`/api/admin/blog?${qs}`), placeholderData: keepPreviousData });

    const BLOG = process.env.NODE_ENV === 'production' ? 'https://blog.riocut.com' : 'http://localhost:4444';
    const one = useMutation({
        mutationFn: ({ id, action }: { id: string; action: string; title: string }) => api('/api/admin/blog/bulk', { method: 'POST', json: { ids: [id], action } }),
        onSuccess: (_r, v) => { toast.success(`“${v.title}” ${v.action === 'delete' ? 'deleted' : v.action === 'publish' ? 'published' : 'moved to drafts'}`); qc.invalidateQueries({ queryKey: ['admin', 'blog'] }); },
        onError: (e: Error) => toast.error(e.message),
    });
    const bulk = useMutation({
        mutationFn: (action: string) => api<{ count: number }>('/api/admin/blog/bulk', { method: 'POST', json: { ids: [...selected], action } }),
        onSuccess: (r, action) => { toast.success(`${r.count} posts ${action === 'delete' ? 'deleted' : action === 'publish' ? 'published' : 'moved to drafts'}`); setSelected(new Set()); qc.invalidateQueries({ queryKey: ['admin', 'blog'] }); },
        onError: (e: Error) => toast.error(e.message),
    });

    const all = data?.posts ?? [];
    const allOn = all.length > 0 && all.every((p) => selected.has(p.id));
    const toggle = (id: string) => setSelected((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; });
    const total = data ? (data.counts.published ?? 0) + (data.counts.draft ?? 0) : 0;

    return (
        <>
            {confirmNode}
            <PageHeader title="Blog" description="Posts on blog.riocut.com."
                actions={<Link href="/admin/blog/new"><Button variant="primary" icon={<Plus className="h-3.5 w-3.5" />}>New post</Button></Link>} />

            <div className="mb-3 flex flex-wrap items-center gap-2">
                <Tabs<Status> tabs={[
                    { id: '', label: `All${data ? ` ${total}` : ''}` },
                    { id: 'published', label: `Published${data ? ` ${data.counts.published ?? 0}` : ''}` },
                    { id: 'draft', label: `Drafts${data ? ` ${data.counts.draft ?? 0}` : ''}` },
                ]} value={status} onChange={(s) => { setStatus(s); setPage(1); }} />
                <div className="relative min-w-[200px] flex-1">
                    <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-fg-4" />
                    <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search title or linked movie" className="pl-8" aria-label="Search posts" />
                </div>
                <Select value={category} onChange={(e) => { setCategory(e.target.value); setPage(1); }} className="w-auto" aria-label="Category">
                    <option value="">All categories</option><option value="review">Reviews</option><option value="news">News</option><option value="guide">Guides</option><option value="analysis">Analysis</option>
                </Select>
                <Select value={sort} onChange={(e) => { setSort(e.target.value); setPage(1); }} className="w-auto" aria-label="Sort">
                    <option value="updated">Recently edited</option><option value="published">Recently published</option><option value="views">Most viewed</option>
                </Select>
                {isFetching && !isLoading && <Spinner />}
            </div>

            {selected.size > 0 && (
                <div className="mb-3 flex items-center gap-2 rounded-lg border border-line-strong bg-raised px-3 py-2 text-13">
                    <span className="text-fg">{selected.size} selected</span>
                    <div className="ml-auto flex gap-1.5">
                        <Button size="sm" loading={bulk.isPending && bulk.variables === 'publish'} onClick={() => bulk.mutate('publish')}>Publish</Button>
                        <Button size="sm" loading={bulk.isPending && bulk.variables === 'unpublish'} onClick={() => bulk.mutate('unpublish')}>Move to drafts</Button>
                        <Button size="sm" variant="danger" onClick={async () => { if (await confirm({ title: `Delete ${selected.size} posts?`, body: 'Their comments and likes are deleted too.', action: 'Delete', danger: true })) bulk.mutate('delete'); }}>Delete</Button>
                        <Button size="sm" variant="ghost" onClick={() => setSelected(new Set())}>Clear</Button>
                    </div>
                </div>
            )}

            {!isLoading && total === 0 ? (
                <EmptyState icon={<BookOpen />} title="No posts yet" action={<Link href="/admin/blog/new"><Button variant="primary">Write the first post</Button></Link>}>Reviews, news and guides show up on blog.riocut.com.</EmptyState>
            ) : (
                <>
                    <Table loading={isLoading} empty="No posts match these filters."
                        head={[<input key="all" type="checkbox" aria-label="Select all" checked={allOn} onChange={() => setSelected(allOn ? new Set() : new Set(all.map((p) => p.id)))} className="accent-[#2dd4bf]" />, 'Post', 'Status', 'Views', 'Comments', 'Edited', '']}>
                        {all.map((p) => (
                            <tr key={p.id} className="cursor-pointer" onClick={() => router.push(`/admin/blog/${p.id}`)}>
                                <td onClick={(e) => e.stopPropagation()} className="w-8"><input type="checkbox" aria-label={`Select ${p.title}`} checked={selected.has(p.id)} onChange={() => toggle(p.id)} className="accent-[#2dd4bf]" /></td>
                                <td>
                                    <div className="flex items-center gap-3">
                                        <span className="h-9 w-14 shrink-0 overflow-hidden rounded bg-canvas">
                                            {(p.featuredImage || p.mediaPosterPath) && <img src={p.featuredImage || `https://image.tmdb.org/t/p/w185${p.mediaPosterPath}`} alt="" loading="lazy" className="h-full w-full object-cover" />}
                                        </span>
                                        <div className="min-w-0">
                                            <p className="truncate text-fg">{p.title}</p>
                                            <p className="truncate text-xs capitalize text-fg-4">{p.category}{p.mediaTitle ? ` · ${p.mediaTitle}` : ''} · {p.readingTime} min · {p.author.name}</p>
                                        </div>
                                    </div>
                                </td>
                                <td>{p.status === 'published' ? <Badge tone="green" dot>Published</Badge> : <Badge>Draft</Badge>}</td>
                                <td className="tabular-nums text-fg-3">{p.viewCount.toLocaleString()}</td>
                                <td className="tabular-nums text-fg-3">{p._count.comments}</td>
                                <td className="whitespace-nowrap text-fg-3">{timeAgo(p.updatedAt)}</td>
                                <td className="w-10" onClick={(e) => e.stopPropagation()}><ActionMenu items={[
                                    { label: 'Edit', icon: <Pencil />, href: `/admin/blog/${p.id}` },
                                    { label: 'View on blog', icon: <Eye />, href: `${BLOG}/blog/${p.slug}`, external: true, disabled: p.status !== 'published' },
                                    { label: 'Copy link', icon: <Copy />, onClick: () => navigator.clipboard.writeText(`${BLOG}/blog/${p.slug}`).then(() => toast.success('Link copied')) },
                                    'divider',
                                    p.status === 'published'
                                        ? { label: 'Move to drafts', icon: <EyeOff />, onClick: () => one.mutate({ id: p.id, action: 'unpublish', title: p.title }) }
                                        : { label: 'Publish', icon: <Send />, onClick: () => one.mutate({ id: p.id, action: 'publish', title: p.title }) },
                                    { label: 'Delete', icon: <Trash2 />, danger: true, onClick: async () => { if (await confirm({ title: `Delete “${p.title}”?`, body: 'Its comments and likes are deleted too.', action: 'Delete', danger: true })) one.mutate({ id: p.id, action: 'delete', title: p.title }); } },
                                ]} /></td>
                            </tr>
                        ))}
                    </Table>
                    {data && <Pagination page={data.page} pages={data.pages} total={data.total} onPage={setPage} />}
                </>
            )}
        </>
    );
}
