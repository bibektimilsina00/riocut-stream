'use client';

import { useEffect, useState } from 'react';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'react-toastify';
import { Lock, Search, Trash2, Unlock } from 'lucide-react';
import { Badge, Button, Drawer, IconButton, Input, PageHeader, Pagination, Spinner, Stat, Table, api, timeAgo, useConfirm } from '@/components/ui';
import { Tabs } from '@/components/admin/analytics/parts';

type Room = {
    id: string; roomCode: string; mediaTitle: string; mediaType: string; posterPath: string | null; season: number | null; episode: number | null; sport: string | null;
    isActive: boolean; createdAt: string; lastActiveAt: string; here: number;
    creator: { id: string; name: string; email: string }; _count: { messages: number; participants: number };
};
type List = { rooms: Room[]; total: number; page: number; pages: number; live: number; today: number };
type Detail = Room & {
    participants: { id: string; username: string; userId: string | null; joinedAt: string; leftAt: string | null }[];
    messages: { id: string; username: string; userId: string | null; message: string; createdAt: string }[];
};

const what = (r: Pick<Room, 'mediaType' | 'season' | 'episode' | 'sport'>) =>
    r.mediaType === 'tv' && r.season ? `TV · S${r.season} E${r.episode}` : r.mediaType === 'match' ? `Sports${r.sport ? ` · ${r.sport}` : ''}` : r.mediaType === 'tv' ? 'TV' : 'Movie';

export default function Rooms() {
    const [status, setStatus] = useState<'live' | 'closed' | 'all'>('live');
    const [search, setSearch] = useState('');
    const [q, setQ] = useState('');
    const [page, setPage] = useState(1);
    const [open, setOpen] = useState<string | null>(null);
    useEffect(() => { const t = setTimeout(() => { setQ(search.trim()); setPage(1); }, 250); return () => clearTimeout(t); }, [search]);

    const qs = new URLSearchParams({ status, page: String(page), ...(q && { search: q }) });
    const { data, isLoading } = useQuery({ queryKey: ['admin', 'rooms', qs.toString()], queryFn: () => api<List>(`/api/admin/rooms?${qs}`), placeholderData: keepPreviousData, refetchInterval: 30_000 });

    return (
        <>
            <PageHeader title="Watch rooms" description="Watch-together rooms. Open one to see who’s inside and the chat." />
            {data && (
                <div className="mb-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
                    <Stat label="Open now" value={data.live} />
                    <Stat label="Created today" value={data.today} />
                </div>
            )}
            <div className="mb-3 flex flex-wrap items-center gap-2">
                <Tabs tabs={[{ id: 'live', label: 'Open' }, { id: 'closed', label: 'Closed' }, { id: 'all', label: 'All' }]} value={status} onChange={(s) => { setStatus(s); setPage(1); }} />
                <div className="relative min-w-[220px] flex-1">
                    <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-fg-4" />
                    <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Room code, title or host email" className="pl-8" aria-label="Search rooms" />
                </div>
            </div>
            <Table head={['Watching', 'Host', 'People', 'Chat', 'Last active', 'Status']} loading={isLoading}
                empty={status === 'live' ? 'No open rooms right now.' : 'No rooms found.'}>
                {data?.rooms.map((r) => (
                    <tr key={r.id} className="cursor-pointer" onClick={() => setOpen(r.id)}>
                        <td>
                            <p className="text-fg">{r.mediaTitle || 'Untitled'}</p>
                            <p className="text-xs text-fg-4">{what(r)} · <span className="font-mono">{r.roomCode}</span></p>
                        </td>
                        <td className="text-fg-2">{r.creator.name || r.creator.email}</td>
                        <td className="tabular-nums text-fg-2">{r.isActive ? <><span className="text-fg">{r.here}</span><span className="text-fg-4"> here · {r._count.participants} total</span></> : r._count.participants}</td>
                        <td className="tabular-nums text-fg-3">{r._count.messages}</td>
                        <td className="whitespace-nowrap text-fg-3">{timeAgo(r.lastActiveAt)}</td>
                        <td>{r.isActive ? <Badge tone="green" dot>Open</Badge> : <Badge>Closed</Badge>}</td>
                    </tr>
                ))}
            </Table>
            {data && <Pagination page={data.page} pages={data.pages} total={data.total} onPage={setPage} />}
            <RoomDrawer id={open} onClose={() => setOpen(null)} />
        </>
    );
}

function RoomDrawer({ id, onClose }: { id: string | null; onClose: () => void }) {
    const qc = useQueryClient();
    const [confirm, confirmNode] = useConfirm();
    const { data, isLoading } = useQuery({ queryKey: ['admin', 'room', id], queryFn: () => api<Detail>(`/api/admin/rooms/${id}`), enabled: !!id, refetchInterval: 15_000 });
    const refresh = () => { qc.invalidateQueries({ queryKey: ['admin', 'rooms'] }); qc.invalidateQueries({ queryKey: ['admin', 'room', id] }); };
    const toggle = useMutation({ mutationFn: (isActive: boolean) => api(`/api/admin/rooms/${id}`, { method: 'PATCH', json: { isActive } }), onSuccess: (_r, a) => { refresh(); toast.success(a ? 'Room reopened' : 'Room closed. Everyone is disconnected within 30 seconds'); }, onError: (e: Error) => toast.error(e.message) });
    const delMsg = useMutation({ mutationFn: (m: string) => api(`/api/admin/rooms/${id}?message=${m}`, { method: 'DELETE' }), onSuccess: refresh, onError: (e: Error) => toast.error(e.message) });
    const delRoom = useMutation({ mutationFn: () => api(`/api/admin/rooms/${id}`, { method: 'DELETE' }), onSuccess: () => { refresh(); onClose(); toast.success('Room deleted'); }, onError: (e: Error) => toast.error(e.message) });

    const here = data?.participants.filter((p) => !p.leftAt) ?? [];
    return (
        <Drawer open={!!id} onClose={onClose} title={data ? <span>{data.mediaTitle} <span className="font-mono text-fg-4">{data.roomCode}</span></span> : 'Room'}
            actions={data && (data.isActive
                ? <Button size="sm" icon={<Lock className="h-3.5 w-3.5" />} onClick={async () => { if (await confirm({ title: 'Close this room?', body: 'Everyone inside is disconnected and nobody can rejoin.', action: 'Close room', danger: true })) toggle.mutate(false); }}>Close room</Button>
                : <Button size="sm" icon={<Unlock className="h-3.5 w-3.5" />} onClick={() => toggle.mutate(true)}>Reopen</Button>)}>
            {confirmNode}
            {isLoading || !data ? <Spinner className="mx-auto mt-10" /> : (
                <div className="space-y-6">
                    <dl className="grid grid-cols-2 gap-3 text-13">
                        <div><dt className="text-xs text-fg-4">Host</dt><dd className="text-fg-2">{data.creator.name} <span className="text-fg-4">{data.creator.email}</span></dd></div>
                        <div><dt className="text-xs text-fg-4">Watching</dt><dd className="text-fg-2">{what(data)}</dd></div>
                        <div><dt className="text-xs text-fg-4">Created</dt><dd className="text-fg-2">{new Date(data.createdAt).toLocaleString()}</dd></div>
                        <div><dt className="text-xs text-fg-4">Last active</dt><dd className="text-fg-2">{timeAgo(data.lastActiveAt)}</dd></div>
                    </dl>

                    <section>
                        <h3 className="mb-2 text-xs font-medium text-fg-3">{data.isActive ? `In the room (${here.length})` : `People who joined (${data.participants.length})`}</h3>
                        <div className="flex flex-wrap gap-1.5">
                            {(data.isActive ? here : data.participants).map((p) => <Badge key={p.id} tone={p.userId ? 'gray' : 'blue'}>{p.username}{!p.userId && ' (guest)'}</Badge>)}
                            {!(data.isActive ? here : data.participants).length && <p className="text-13 text-fg-4">Nobody.</p>}
                        </div>
                    </section>

                    <section>
                        <h3 className="mb-2 text-xs font-medium text-fg-3">Chat ({data.messages.length}{data.messages.length === 200 ? ', latest' : ''})</h3>
                        {data.messages.length ? (
                            <ul className="space-y-1 rounded-md border border-line p-2">
                                {data.messages.map((m) => (
                                    <li key={m.id} className="group flex items-start gap-2 rounded px-1.5 py-1 text-13 hover:bg-raised">
                                        <span className="shrink-0 font-medium text-fg-2">{m.username}</span>
                                        <span className="min-w-0 flex-1 break-words text-fg-3">{m.message}</span>
                                        <span className="shrink-0 text-2xs text-fg-4">{new Date(m.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                                        <IconButton label="Delete message" tone="danger" className="h-5 w-5 opacity-0 group-hover:opacity-100" onClick={() => delMsg.mutate(m.id)}><Trash2 className="h-3 w-3" /></IconButton>
                                    </li>
                                ))}
                            </ul>
                        ) : <p className="text-13 text-fg-4">No messages.</p>}
                    </section>

                    <Button variant="ghost" size="sm" className="hover:!text-red-400" icon={<Trash2 className="h-3.5 w-3.5" />}
                        onClick={async () => { if (await confirm({ title: 'Delete this room?', body: 'The room, its participants list and chat history are deleted.', action: 'Delete room', danger: true })) delRoom.mutate(); }}>
                        Delete room and history
                    </Button>
                </div>
            )}
        </Drawer>
    );
}
