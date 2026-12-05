'use client';

import { useEffect, useState } from 'react';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'react-toastify';
import { DndContext, PointerSensor, closestCenter, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core';
import { SortableContext, arrayMove, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { Eye, EyeOff, GripVertical, Pin, PinOff, Search } from 'lucide-react';
import { Badge, IconButton, Input, PageHeader, Pagination, Select, Spinner, Table, api } from '@/components/ui';
import { Tabs } from '@/components/admin/analytics/parts';

type Ch = { id: string; name: string; logo: string | null; country: string | null; flag: string | null; categories: string[]; streams: number; hidden: boolean; pinned: boolean; sortOrder: number | null };
type Res = { channels: Ch[]; total: number; page: number; pages: number; counts: { all: number; pinned: number; hidden: number }; categories: string[] };
type Filter = 'all' | 'pinned' | 'hidden';

const TV = process.env.NODE_ENV === 'production' ? 'https://tv.riocut.com' : 'http://localhost:3333';

export default function TvChannels() {
    const qc = useQueryClient();
    const [filter, setFilter] = useState<Filter>('all');
    const [search, setSearch] = useState('');
    const [q, setQ] = useState('');
    const [category, setCategory] = useState('');
    const [page, setPage] = useState(1);
    useEffect(() => { const t = setTimeout(() => { setQ(search.trim()); setPage(1); }, 250); return () => clearTimeout(t); }, [search]);

    const qs = new URLSearchParams({ filter, page: String(page), ...(q && { search: q }), ...(category && { category }) });
    const key = ['admin', 'tv', qs.toString()];
    const { data, isLoading, isFetching } = useQuery({ queryKey: key, queryFn: () => api<Res>(`/api/admin/tv?${qs}`), placeholderData: keepPreviousData });

    const patch = useMutation({
        mutationFn: (b: { channelId: string; name: string; hidden?: boolean; pinned?: boolean }) => api('/api/admin/tv', { method: 'PATCH', json: b }),
        onMutate: (b) => qc.setQueryData<Res>(key, (old) => old && { ...old, channels: old.channels.map((c) => (c.id === b.channelId ? { ...c, ...('hidden' in b && { hidden: b.hidden! }), ...('pinned' in b && { pinned: b.pinned! }) } : c)) }),
        onSuccess: (_r, b) => toast.success(`${b.name} ${b.hidden === true ? 'hidden' : b.hidden === false ? 'visible again' : b.pinned ? 'pinned' : 'unpinned'}. Live on the TV site within 5 minutes`),
        onError: (e: Error) => toast.error(e.message),
        onSettled: () => qc.invalidateQueries({ queryKey: ['admin', 'tv'] }),
    });
    const reorder = useMutation({
        mutationFn: (order: string[]) => api('/api/admin/tv', { method: 'PATCH', json: { order } }),
        onError: (e: Error) => { toast.error(e.message); qc.invalidateQueries({ queryKey: ['admin', 'tv'] }); },
    });
    const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }));
    const onDragEnd = ({ active, over }: DragEndEvent) => {
        if (!data || !over || active.id === over.id) return;
        const ids = data.channels.map((c) => c.id);
        const next = arrayMove(data.channels, ids.indexOf(String(active.id)), ids.indexOf(String(over.id)));
        qc.setQueryData<Res>(key, { ...data, channels: next });
        reorder.mutate(next.map((c) => c.id));
    };

    const actions = (c: Ch) => (
        <div className="flex justify-end gap-0.5">
            <IconButton label={c.pinned ? 'Unpin' : 'Pin to the top'} onClick={() => patch.mutate({ channelId: c.id, name: c.name, pinned: !c.pinned })} disabled={c.hidden}>
                {c.pinned ? <PinOff className="h-3.5 w-3.5" /> : <Pin className="h-3.5 w-3.5" />}
            </IconButton>
            <IconButton label={c.hidden ? 'Show again' : 'Hide from the site'} tone={c.hidden ? 'default' : 'danger'} onClick={() => patch.mutate({ channelId: c.id, name: c.name, hidden: !c.hidden })}>
                {c.hidden ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
            </IconButton>
        </div>
    );

    return (
        <>
            <PageHeader title="TV channels" description="Channels come from iptv-org. Hide broken or unwanted ones and pin the best to the top of the TV site." />
            <div className="mb-3 flex flex-wrap items-center gap-2">
                <Tabs<Filter> tabs={[
                    { id: 'all', label: `All${data ? ` ${data.counts.all.toLocaleString()}` : ''}` },
                    { id: 'pinned', label: `Pinned${data ? ` ${data.counts.pinned}` : ''}` },
                    { id: 'hidden', label: `Hidden${data ? ` ${data.counts.hidden}` : ''}` },
                ]} value={filter} onChange={(f) => { setFilter(f); setPage(1); }} />
                <div className="relative min-w-[220px] flex-1">
                    <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-fg-4" />
                    <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Channel, id or country" className="pl-8" aria-label="Search channels" />
                </div>
                <Select value={category} onChange={(e) => { setCategory(e.target.value); setPage(1); }} className="w-auto capitalize" aria-label="Category">
                    <option value="">All categories</option>
                    {data?.categories.map((c) => <option key={c} value={c}>{c}</option>)}
                </Select>
                {isFetching && !isLoading && <Spinner />}
            </div>

            {filter === 'pinned' && !q && !category && data?.channels.length ? (
                <>
                    <p className="mb-2 text-xs text-fg-4">Drag to set the order they appear in on the TV site.</p>
                    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
                        <SortableContext items={data.channels.map((c) => c.id)} strategy={verticalListSortingStrategy}>
                            <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line">
                                {data.channels.map((c, i) => <SortableRow key={c.id} c={c} n={i + 1} actions={actions(c)} />)}
                            </ul>
                        </SortableContext>
                    </DndContext>
                </>
            ) : (
                <>
                    <Table head={['Channel', 'Country', 'Categories', 'Streams', 'Status', '']} loading={isLoading}
                        empty={filter === 'pinned' ? 'No pinned channels. Pin one from All.' : filter === 'hidden' ? 'No hidden channels.' : 'No channels match.'}>
                        {data?.channels.map((c) => (
                            <tr key={c.id} className={c.hidden ? 'opacity-60' : ''}>
                                <td><ChannelCell c={c} /></td>
                                <td className="whitespace-nowrap text-fg-3">{c.flag} {c.country ?? '—'}</td>
                                <td className="max-w-[220px] truncate capitalize text-fg-3">{c.categories.join(', ') || '—'}</td>
                                <td className="tabular-nums text-fg-3">{c.streams}</td>
                                <td>{c.hidden ? <Badge tone="red">Hidden</Badge> : c.pinned ? <Badge tone="accent">Pinned</Badge> : <span className="text-fg-4">—</span>}</td>
                                <td>{actions(c)}</td>
                            </tr>
                        ))}
                    </Table>
                    {data && <Pagination page={data.page} pages={data.pages} total={data.total} onPage={setPage} />}
                </>
            )}
        </>
    );
}

function ChannelCell({ c }: { c: Ch }) {
    return (
        <a href={`${TV}/channel/${encodeURIComponent(c.id)}`} target="_blank" rel="noopener noreferrer" className="flex items-center gap-2.5 hover:text-fg">
            <span className="grid h-7 w-10 shrink-0 place-items-center overflow-hidden rounded bg-white/5">
                {c.logo && <img src={c.logo} alt="" loading="lazy" className="max-h-6 max-w-9 object-contain" />}
            </span>
            <span className="min-w-0">
                <span className="block truncate text-fg-2">{c.name}</span>
                <span className="block truncate font-mono text-2xs text-fg-4">{c.id}</span>
            </span>
        </a>
    );
}

function SortableRow({ c, n, actions }: { c: Ch; n: number; actions: React.ReactNode }) {
    const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: c.id });
    return (
        <li ref={setNodeRef} style={{ transform: CSS.Transform.toString(transform), transition }} className={`flex items-center gap-3 bg-raised/50 px-3 py-2 text-13 ${isDragging ? 'relative z-10 bg-raised-hover shadow-pop' : ''}`}>
            <button {...attributes} {...listeners} aria-label={`Drag ${c.name}`} className="cursor-grab text-fg-4 hover:text-fg-2 active:cursor-grabbing"><GripVertical className="h-4 w-4" /></button>
            <span className="w-5 text-right tabular-nums text-fg-4">{n}</span>
            <div className="min-w-0 flex-1"><ChannelCell c={c} /></div>
            <span className="hidden text-fg-3 sm:block">{c.flag} {c.country}</span>
            {actions}
        </li>
    );
}
