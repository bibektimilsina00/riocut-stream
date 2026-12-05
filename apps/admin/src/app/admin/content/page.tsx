'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'react-toastify';
import { Activity, Pencil, Plus, Server, Star, Trash2 } from 'lucide-react';
import { Badge, Button, Dialog, EmptyState, Field, IconButton, Input, PageHeader, Spinner, Switch, api, useConfirm } from '@/components/ui';
import { SortableList } from '@/components/SortableList';
import { HealthDot } from '@/components/HealthDot';

type P = {
    id: string; name: string; slug: string; movieTemplate: string; tvTemplate: string; quality: string; languages: string[]; subtitleParam: string | null;
    description: string | null; isEnabled: boolean; isDefault: boolean; hasSubtitles: boolean; sortOrder: number;
    lastChecked: string | null; lastStatus: string | null; lastResponseTime: number | null; uptime24h: number | null; plays7d: number; ok7d: number;
};
type Form = { name: string; movieTemplate: string; tvTemplate: string; quality: string; languages: string; subtitleParam: string; description: string; hasSubtitles: boolean; isEnabled: boolean };
const EMPTY: Form = { name: '', movieTemplate: 'https://', tvTemplate: 'https://', quality: 'HD', languages: '', subtitleParam: '', description: '', hasSubtitles: true, isEnabled: true };
const KEY = ['admin', 'video-providers'];

function rate(p: P) {
    if (p.plays7d < 5) return <span className="text-xs text-fg-4" title="Fewer than 5 plays in 7 days">—</span>;
    const r = (p.ok7d / p.plays7d) * 100;
    return <span className={`text-xs tabular-nums ${r < 60 ? 'text-red-400' : r < 85 ? 'text-amber-400' : 'text-fg-2'}`} title={`${p.ok7d} of ${p.plays7d} plays loaded in the last 7 days`}>{r.toFixed(0)}% <span className="text-fg-4">of {p.plays7d}</span></span>;
}

export default function MovieServers() {
    const qc = useQueryClient();
    const [confirm, confirmNode] = useConfirm();
    const [edit, setEdit] = useState<{ id?: string; f: Form } | null>(null);
    const { data, isLoading } = useQuery({ queryKey: KEY, queryFn: () => api<{ providers: P[] }>('/api/admin/content/sources') });
    const list = data?.providers ?? [];
    const refresh = () => qc.invalidateQueries({ queryKey: KEY });

    const patch = useMutation({
        mutationFn: ({ id, body }: { id: string; body: Record<string, unknown> }) => api(`/api/admin/content/sources/${id}`, { method: 'PATCH', json: body }),
        onMutate: ({ id, body }) => qc.setQueryData<{ providers: P[] }>(KEY, (o) => o && { providers: o.providers.map((p) => (p.id === id ? { ...p, ...body } : body.isDefault ? { ...p, isDefault: false } : p)) }),
        onError: (e: Error) => toast.error(e.message), onSettled: refresh,
    });
    const reorder = useMutation({ mutationFn: (order: string[]) => api('/api/admin/content/sources', { method: 'PATCH', json: { order } }), onError: (e: Error) => { toast.error(e.message); refresh(); } });
    const test = useMutation({
        mutationFn: (id: string) => api<{ status: string; ms: number; httpStatus: number }>(`/api/admin/content/sources/${id}/test`, { method: 'POST' }),
        onSuccess: (r) => (r.status === 'offline' ? toast.error('Server did not respond') : toast.success(`${r.status === 'healthy' ? 'Responded' : 'Slow or unusual response'} in ${r.ms} ms${r.httpStatus ? ` (HTTP ${r.httpStatus})` : ''}`)),
        onError: (e: Error) => toast.error(e.message), onSettled: refresh,
    });
    const remove = useMutation({ mutationFn: (id: string) => api(`/api/admin/content/sources/${id}`, { method: 'DELETE' }), onSuccess: () => toast.success('Server deleted'), onError: (e: Error) => toast.error(e.message), onSettled: refresh });
    const save = useMutation({
        mutationFn: ({ id, f }: { id?: string; f: Form }) => api(id ? `/api/admin/content/sources/${id}` : '/api/admin/content/sources', { method: id ? 'PATCH' : 'POST', json: f }),
        onSuccess: (_r, v) => { toast.success(v.id ? 'Server saved' : 'Server added'); setEdit(null); refresh(); },
        onError: (e: Error) => toast.error(e.message),
    });

    const set = (k: Partial<Form>) => setEdit((e) => e && { ...e, f: { ...e.f, ...k } });
    const open = (p?: P) => setEdit(p ? { id: p.id, f: { name: p.name, movieTemplate: p.movieTemplate, tvTemplate: p.tvTemplate, quality: p.quality, languages: p.languages.join(', '), subtitleParam: p.subtitleParam ?? '', description: p.description ?? '', hasSubtitles: p.hasSubtitles, isEnabled: p.isEnabled } } : { f: EMPTY });

    return (
        <>
            {confirmNode}
            <PageHeader title="Movie servers" description="The embed servers the movie player tries, top to bottom. Drag to change the order. Viewers start on the default server."
                actions={<Button variant="primary" icon={<Plus className="h-3.5 w-3.5" />} onClick={() => open()}>Add server</Button>} />

            {isLoading ? <Spinner /> : !list.length ? (
                <EmptyState icon={<Server />} title="No movie servers" action={<Button variant="primary" onClick={() => open()}>Add server</Button>}>Without a server the movie player has nothing to play.</EmptyState>
            ) : (
                <SortableList items={list} label={(p) => p.name}
                    onReorder={(next) => { qc.setQueryData(KEY, { providers: next }); reorder.mutate(next.map((p) => p.id)); }}
                    row={(p, i) => (
                        <>
                            <span className="w-4 text-right text-xs tabular-nums text-fg-4">{i + 1}</span>
                            <div className={`min-w-0 flex-1 ${p.isEnabled ? '' : 'opacity-50'}`}>
                                <div className="flex items-center gap-2">
                                    <span className="truncate font-medium text-fg">{p.name}</span>
                                    {p.isDefault && <Badge tone="accent">Default</Badge>}
                                    <Badge>{p.quality}</Badge>
                                    {p.languages.length > 0 && <span className="text-xs uppercase text-fg-4">{p.languages.join(' ')}</span>}
                                </div>
                                <p className="truncate font-mono text-2xs text-fg-4">{p.movieTemplate}</p>
                            </div>
                            <div className="hidden w-28 md:block">{rate(p)}</div>
                            <div className="hidden w-32 lg:block"><HealthDot status={p.lastStatus} ms={p.lastResponseTime} checked={p.lastChecked} uptime={p.uptime24h} /></div>
                            <div className="flex items-center gap-0.5">
                                <IconButton label="Test now" onClick={() => test.mutate(p.id)} disabled={test.isPending && test.variables === p.id}>
                                    {test.isPending && test.variables === p.id ? <Spinner /> : <Activity className="h-3.5 w-3.5" />}
                                </IconButton>
                                <IconButton label={p.isDefault ? 'Default server' : 'Make default'} disabled={p.isDefault || !p.isEnabled} onClick={() => patch.mutate({ id: p.id, body: { isDefault: true } })}>
                                    <Star className={`h-3.5 w-3.5 ${p.isDefault ? 'fill-current text-accent' : ''}`} />
                                </IconButton>
                                <IconButton label="Edit" onClick={() => open(p)}><Pencil className="h-3.5 w-3.5" /></IconButton>
                                <IconButton label="Delete" tone="danger" onClick={async () => { if (await confirm({ title: `Delete ${p.name}?`, body: 'Viewers will no longer be offered this server.', action: 'Delete', danger: true })) remove.mutate(p.id); }}><Trash2 className="h-3.5 w-3.5" /></IconButton>
                                <span className="ml-2"><Switch label={p.isEnabled ? 'Disable' : 'Enable'} checked={p.isEnabled} disabled={p.isDefault && p.isEnabled} onChange={(v) => patch.mutate({ id: p.id, body: { isEnabled: v } })} /></span>
                            </div>
                        </>
                    )} />
            )}
            {list.length > 0 && <p className="mt-2 text-xs text-fg-4">Success rate = share of plays that loaded, reported by viewers&apos; players over the last 7 days. The default server can&apos;t be disabled; make another one default first.</p>}

            <Dialog open={!!edit} onClose={() => setEdit(null)} wide title={edit?.id ? 'Edit server' : 'Add server'}
                footer={<><Button variant="ghost" onClick={() => setEdit(null)}>Cancel</Button><Button variant="primary" loading={save.isPending} onClick={() => edit && save.mutate(edit)}>{edit?.id ? 'Save' : 'Add server'}</Button></>}>
                {edit && (
                    <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); save.mutate(edit); }}>
                        <div className="grid gap-4 sm:grid-cols-[1fr_120px]">
                            <Field label="Name"><Input value={edit.f.name} onChange={(e) => set({ name: e.target.value })} placeholder="VidLink" autoFocus /></Field>
                            <Field label="Quality"><Input value={edit.f.quality} onChange={(e) => set({ quality: e.target.value })} placeholder="1080p" /></Field>
                        </div>
                        <Field label="Movie URL" hint={<>Use <code className="text-fg-2">{'{tmdbId}'}</code> where the TMDB id goes.</>}>
                            <Input value={edit.f.movieTemplate} onChange={(e) => set({ movieTemplate: e.target.value })} placeholder="https://example.com/movie/{tmdbId}" className="font-mono text-xs" />
                        </Field>
                        <Field label="TV episode URL" hint={<>Use <code className="text-fg-2">{'{tmdbId}'}</code>, <code className="text-fg-2">{'{season}'}</code> and <code className="text-fg-2">{'{episode}'}</code>.</>}>
                            <Input value={edit.f.tvTemplate} onChange={(e) => set({ tvTemplate: e.target.value })} placeholder="https://example.com/tv/{tmdbId}/{season}/{episode}" className="font-mono text-xs" />
                        </Field>
                        <div className="grid gap-4 sm:grid-cols-2">
                            <Field label="Audio languages" hint="Two-letter codes, comma separated. Leave empty if mixed."><Input value={edit.f.languages} onChange={(e) => set({ languages: e.target.value })} placeholder="en, hi" /></Field>
                            <Field label="Subtitle language parameter" hint="Query parameter the server reads for the default subtitle, if any."><Input value={edit.f.subtitleParam} onChange={(e) => set({ subtitleParam: e.target.value })} placeholder="ds_lang" className="font-mono text-xs" /></Field>
                        </div>
                        <Field label="Note" hint="Only shown here."><Input value={edit.f.description} onChange={(e) => set({ description: e.target.value })} /></Field>
                        <div className="flex flex-wrap gap-6">
                            <label className="flex items-center gap-2 text-13 text-fg-2"><Switch label="Has subtitles" checked={edit.f.hasSubtitles} onChange={(v) => set({ hasSubtitles: v })} />Has subtitles</label>
                            {!edit.id && <label className="flex items-center gap-2 text-13 text-fg-2"><Switch label="Enabled" checked={edit.f.isEnabled} onChange={(v) => set({ isEnabled: v })} />Enabled</label>}
                        </div>
                        <button type="submit" hidden />
                    </form>
                )}
            </Dialog>
        </>
    );
}
