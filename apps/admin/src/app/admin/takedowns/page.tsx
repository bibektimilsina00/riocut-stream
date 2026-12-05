'use client';

import { Suspense, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'react-toastify';
import { Ban, Loader2, Search, Undo2 } from 'lucide-react';
import { Button, Dialog, EmptyState, Field, Input, PageHeader, Select, Spinner, Table, Textarea, api, timeAgo, useConfirm } from '@/components/ui';
import { Tabs } from '@/components/admin/analytics/parts';
import { TAKEDOWN_REASONS } from '@/lib/takedown-input';

type T = { id: string; kind: 'movie' | 'tv' | 'match'; ref: string; title: string; reason: keyof typeof TAKEDOWN_REASONS; note: string | null; createdBy: string | null; createdAt: string };
type Form = { kind: 'movie' | 'tv' | 'match'; ref: string; title: string; reason: string; note: string };
type Hit = { id: number; type: 'movie' | 'tv'; title: string; poster: string | null; year: string };
const KEY = ['admin', 'takedowns'];
const KIND = { movie: 'Movie', tv: 'Show', match: 'Match' };

function Takedowns() {
    const qc = useQueryClient();
    const sp = useSearchParams();
    const [confirm, confirmNode] = useConfirm();
    const [form, setForm] = useState<Form | null>(null);
    const { data, isLoading } = useQuery({ queryKey: KEY, queryFn: () => api<{ takedowns: T[] }>('/api/admin/takedowns') });

    // /admin/takedowns?kind=movie&ref=550&title=… opens the form pre-filled (from title / match pages).
    useEffect(() => {
        const kind = sp.get('kind');
        if (kind === 'movie' || kind === 'tv' || kind === 'match') setForm({ kind, ref: sp.get('ref') ?? '', title: sp.get('title') ?? '', reason: 'copyright', note: '' });
    }, [sp]);

    const create = useMutation({
        mutationFn: (f: Form) => api('/api/admin/takedowns', { method: 'POST', json: f }),
        onSuccess: (_r, f) => { toast.success(`“${f.title || f.ref}” is hidden from the sites within 30 seconds`); setForm(null); qc.invalidateQueries({ queryKey: KEY }); },
        onError: (e: Error) => toast.error(e.message),
    });
    const restore = useMutation({
        mutationFn: (t: T) => api(`/api/admin/takedowns/${t.id}`, { method: 'DELETE' }),
        onSuccess: (_r, t) => { toast.success(`“${t.title}” is back on the sites`); qc.invalidateQueries({ queryKey: KEY }); },
        onError: (e: Error) => toast.error(e.message),
    });
    const list = data?.takedowns ?? [];

    return (
        <>
            {confirmNode}
            <PageHeader title="Takedowns" description="Titles and matches hidden from the sites, for example after a copyright notice. Their pages answer “not available” and they drop out of lists."
                actions={<Button variant="primary" icon={<Ban className="h-3.5 w-3.5" />} onClick={() => setForm({ kind: 'movie', ref: '', title: '', reason: 'copyright', note: '' })}>Take something down</Button>} />

            {isLoading ? <Spinner /> : !list.length ? (
                <EmptyState icon={<Ban />} title="Nothing taken down">When you receive a takedown request, hide the title or match here. It can be restored any time.</EmptyState>
            ) : (
                <Table head={['Title', 'Type', 'Reason', 'By', 'When', '']}>
                    {list.map((t) => (
                        <tr key={t.id}>
                            <td className="max-w-[320px]"><p className="truncate text-fg">{t.title}</p>{t.note && <p className="truncate text-xs text-fg-4" title={t.note}>{t.note}</p>}</td>
                            <td className="text-fg-3">{KIND[t.kind]} <span className="font-mono text-2xs text-fg-4">{t.ref}</span></td>
                            <td className="text-fg-3">{TAKEDOWN_REASONS[t.reason] ?? t.reason}</td>
                            <td className="text-fg-3">{t.createdBy ?? '—'}</td>
                            <td className="whitespace-nowrap text-fg-3">{timeAgo(t.createdAt)}</td>
                            <td className="w-24 text-right">
                                <Button size="sm" variant="ghost" icon={<Undo2 className="h-3.5 w-3.5" />} loading={restore.isPending && restore.variables?.id === t.id}
                                    onClick={async () => { if (await confirm({ title: `Restore “${t.title}”?`, body: 'It becomes available on the sites again within 30 seconds.', action: 'Restore' })) restore.mutate(t); }}>Restore</Button>
                            </td>
                        </tr>
                    ))}
                </Table>
            )}

            <Dialog open={!!form} onClose={() => setForm(null)} title="Take something down" description="Viewers see a “not available” page instead. Recorded in the audit log."
                footer={<><Button variant="ghost" onClick={() => setForm(null)}>Cancel</Button><Button variant="danger" disabled={!form?.ref} loading={create.isPending} onClick={() => form && create.mutate(form)}>Take down</Button></>}>
                {form && (
                    <div className="space-y-4">
                        <Tabs<'title' | 'match'> tabs={[{ id: 'title', label: 'Movie or show' }, { id: 'match', label: 'Sports match' }]} value={form.kind === 'match' ? 'match' : 'title'}
                            onChange={(v) => setForm({ ...form, kind: v === 'match' ? 'match' : 'movie', ref: '', title: '' })} />
                        {form.kind === 'match' ? (
                            <>
                                <Field label="Match link" hint="Open the match on the sports site and paste its address.">
                                    <Input value={form.ref} onChange={(e) => setForm({ ...form, ref: e.target.value })} placeholder="https://sports.riocut.com/match/football/…" className="font-mono text-xs" autoFocus />
                                </Field>
                                <Field label="Name" hint="For this list only."><Input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="PSG vs Bayern" /></Field>
                            </>
                        ) : (
                            <TitlePicker value={form.ref ? { id: Number(form.ref), type: form.kind as 'movie' | 'tv', title: form.title } : null}
                                onChange={(h) => setForm({ ...form, kind: h?.type ?? 'movie', ref: h ? String(h.id) : '', title: h?.title ?? '' })} />
                        )}
                        <Field label="Reason">
                            <Select value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })}>
                                {Object.entries(TAKEDOWN_REASONS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                            </Select>
                        </Field>
                        <Field label="Note" hint="Who asked, reference number, anything you'll want later."><Textarea rows={2} value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} /></Field>
                    </div>
                )}
            </Dialog>
        </>
    );
}

function TitlePicker({ value, onChange }: { value: { id: number; type: 'movie' | 'tv'; title: string } | null; onChange: (h: Hit | null) => void }) {
    const [q, setQ] = useState('');
    const [hits, setHits] = useState<Hit[]>([]);
    const [busy, setBusy] = useState(false);
    useEffect(() => {
        if (q.trim().length < 2) { setHits([]); return; }
        const ctl = new AbortController();
        const t = setTimeout(async () => {
            setBusy(true);
            try { setHits((await api<{ results: Hit[] }>(`/api/admin/tmdb/search?q=${encodeURIComponent(q)}`, { signal: ctl.signal })).results); } catch { /* aborted */ } finally { setBusy(false); }
        }, 300);
        return () => { clearTimeout(t); ctl.abort(); };
    }, [q]);
    if (value) return (
        <Field label="Title">
            <div className="flex items-center gap-2 rounded-md border border-line bg-canvas px-3 py-2 text-13">
                <span className="min-w-0 flex-1 truncate text-fg">{value.title || `TMDB ${value.id}`}</span>
                <span className="text-2xs uppercase text-fg-4">{value.type} · {value.id}</span>
                <button type="button" onClick={() => onChange(null)} className="text-xs text-fg-3 hover:text-fg">Change</button>
            </div>
        </Field>
    );
    return (
        <Field label="Title">
            <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-fg-4" />
                <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search movies and shows" className="pl-8" autoFocus />
                {busy && <Loader2 className="absolute right-2.5 top-2 h-3.5 w-3.5 animate-spin text-fg-4" />}
                {hits.length > 0 && (
                    <ul className="absolute z-20 mt-1 w-full overflow-hidden rounded-lg border border-line bg-raised p-1 shadow-pop">
                        {hits.map((h) => (
                            <li key={`${h.type}${h.id}`}>
                                <button type="button" onClick={() => onChange(h)} className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-13 hover:bg-raised-hover">
                                    {h.poster ? <img src={`https://image.tmdb.org/t/p/w92${h.poster}`} alt="" className="h-9 w-6 rounded object-cover" /> : <span className="h-9 w-6 rounded bg-canvas" />}
                                    <span className="min-w-0 flex-1 truncate text-fg-2">{h.title}</span>
                                    <span className="text-2xs uppercase text-fg-4">{h.type} {h.year}</span>
                                </button>
                            </li>
                        ))}
                    </ul>
                )}
            </div>
        </Field>
    );
}

export default function Page() {
    return <Suspense fallback={<Spinner />}><Takedowns /></Suspense>;
}
