'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'react-toastify';
import { Activity, Pencil, Plus, Radio, Trash2 } from 'lucide-react';
import { Badge, Button, Dialog, EmptyState, Field, IconButton, Input, PageHeader, Select, Spinner, Switch, api, useConfirm } from '@/components/ui';
import { SortableList } from '@/components/SortableList';
import { HealthDot } from '@/components/HealthDot';
import { SPORTS_KINDS, type SportsKind } from '@/lib/sports-providers';

type P = {
    id: string; kind: string; name: string; baseUrl: string | null; isEnabled: boolean; sortOrder: number;
    lastChecked: string | null; lastStatus: string | null; lastResponseTime: number | null; uptime24h: number | null; reports24h: number;
};
type Form = { kind: string; name: string; baseUrl: string; isEnabled: boolean };
const KEY = ['admin', 'sports-providers'];
const kindLabel = (k: string) => SPORTS_KINDS[k as SportsKind]?.label ?? k;

export default function SportsProviders() {
    const qc = useQueryClient();
    const [confirm, confirmNode] = useConfirm();
    const [edit, setEdit] = useState<{ id?: string; f: Form } | null>(null);
    const { data, isLoading } = useQuery({ queryKey: KEY, queryFn: () => api<{ providers: P[] }>('/api/admin/sports-providers'), refetchInterval: 30_000 });
    const list = data?.providers ?? [];
    const refresh = () => qc.invalidateQueries({ queryKey: KEY });

    const toggle = useMutation({
        mutationFn: ({ id, isEnabled }: { id: string; isEnabled: boolean }) => api(`/api/admin/sports-providers/${id}`, { method: 'PATCH', json: { isEnabled } }),
        onMutate: ({ id, isEnabled }) => qc.setQueryData<{ providers: P[] }>(KEY, (o) => o && { providers: o.providers.map((p) => (p.id === id ? { ...p, isEnabled } : p)) }),
        onSuccess: () => toast.success('Saved. The sports site picks it up within a minute'),
        onError: (e: Error) => toast.error(e.message), onSettled: refresh,
    });
    const reorder = useMutation({ mutationFn: (order: string[]) => api('/api/admin/sports-providers', { method: 'PATCH', json: { order } }), onError: (e: Error) => { toast.error(e.message); refresh(); } });
    const test = useMutation({
        mutationFn: (id: string) => api<{ status: string; probe: { ms: number; httpStatus: number } }>(`/api/admin/sports-providers/${id}/test`, { method: 'POST' }),
        onSuccess: (r) => (r.status === 'offline' ? toast.error('Provider did not respond') : toast.success(`${r.status === 'healthy' ? 'Responded' : 'Slow or unusual response'} in ${r.probe.ms} ms`)),
        onError: (e: Error) => toast.error(e.message), onSettled: refresh,
    });
    const remove = useMutation({ mutationFn: (id: string) => api(`/api/admin/sports-providers/${id}`, { method: 'DELETE' }), onSuccess: () => toast.success('Provider deleted'), onError: (e: Error) => toast.error(e.message), onSettled: refresh });
    const save = useMutation({
        mutationFn: ({ id, f }: { id?: string; f: Form }) => api(id ? `/api/admin/sports-providers/${id}` : '/api/admin/sports-providers', { method: id ? 'PATCH' : 'POST', json: f }),
        onSuccess: (_r, v) => { toast.success(v.id ? 'Provider saved' : 'Provider added'); setEdit(null); refresh(); },
        onError: (e: Error) => toast.error(e.message),
    });
    const set = (k: Partial<Form>) => setEdit((e) => e && { ...e, f: { ...e.f, ...k } });

    return (
        <>
            {confirmNode}
            <PageHeader title="Sports providers" description="Where match lists and streams come from. Higher providers are tried first when the same match appears twice. Drag to reorder."
                actions={<Button variant="primary" icon={<Plus className="h-3.5 w-3.5" />} onClick={() => setEdit({ f: { kind: 'streamed', name: '', baseUrl: '', isEnabled: true } })}>Add provider</Button>} />

            {isLoading ? <Spinner /> : !list.length ? (
                <EmptyState icon={<Radio />} title="No providers in the database">The sports site falls back to its built-in defaults until you add one.</EmptyState>
            ) : (
                <SortableList items={list} label={(p) => p.name}
                    onReorder={(next) => { qc.setQueryData(KEY, { providers: next }); reorder.mutate(next.map((p) => p.id)); }}
                    row={(p, i) => (
                        <>
                            <span className="w-4 text-right text-xs tabular-nums text-fg-4">{i + 1}</span>
                            <div className={`min-w-0 flex-1 ${p.isEnabled ? '' : 'opacity-50'}`}>
                                <div className="flex items-center gap-2">
                                    <span className="truncate font-medium text-fg">{p.name}</span>
                                    <Badge>{kindLabel(p.kind)}</Badge>
                                </div>
                                <p className="truncate font-mono text-2xs text-fg-4">{p.baseUrl ?? 'Built-in address'}</p>
                            </div>
                            <span className={`hidden w-28 text-xs tabular-nums md:block ${p.reports24h >= 5 ? 'text-amber-400' : 'text-fg-4'}`} title="Broken-stream reports in the last 24 hours">{p.reports24h ? `${p.reports24h} reports` : 'No reports'}</span>
                            <div className="hidden w-32 lg:block"><HealthDot status={p.lastStatus} ms={p.lastResponseTime} checked={p.lastChecked} uptime={p.uptime24h} /></div>
                            <div className="flex items-center gap-0.5">
                                <IconButton label="Test now" onClick={() => test.mutate(p.id)} disabled={test.isPending && test.variables === p.id}>
                                    {test.isPending && test.variables === p.id ? <Spinner /> : <Activity className="h-3.5 w-3.5" />}
                                </IconButton>
                                <IconButton label="Edit" onClick={() => setEdit({ id: p.id, f: { kind: p.kind, name: p.name, baseUrl: p.baseUrl ?? '', isEnabled: p.isEnabled } })}><Pencil className="h-3.5 w-3.5" /></IconButton>
                                <IconButton label="Delete" tone="danger" onClick={async () => { if (await confirm({ title: `Delete ${p.name}?`, body: 'Its matches disappear from the sports site. If it is a built-in provider, disable it instead: deleting lets the site re-add it with defaults.', action: 'Delete', danger: true })) remove.mutate(p.id); }}><Trash2 className="h-3.5 w-3.5" /></IconButton>
                                <span className="ml-2"><Switch label={p.isEnabled ? 'Disable' : 'Enable'} checked={p.isEnabled} onChange={(v) => toggle.mutate({ id: p.id, isEnabled: v })} /></span>
                            </div>
                        </>
                    )} />
            )}

            <Dialog open={!!edit} onClose={() => setEdit(null)} title={edit?.id ? 'Edit provider' : 'Add provider'}
                footer={<><Button variant="ghost" onClick={() => setEdit(null)}>Cancel</Button><Button variant="primary" loading={save.isPending} onClick={() => edit && save.mutate(edit)}>{edit?.id ? 'Save' : 'Add provider'}</Button></>}>
                {edit && (
                    <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); save.mutate(edit); }}>
                        <Field label="Type">
                            <Select value={edit.f.kind} onChange={(e) => set({ kind: e.target.value })} disabled={!!edit.id}>
                                {Object.entries(SPORTS_KINDS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
                            </Select>
                        </Field>
                        <Field label="Name" hint="Shown to viewers as the source name."><Input value={edit.f.name} onChange={(e) => set({ name: e.target.value })} placeholder="streamed.pk" autoFocus /></Field>
                        <Field label="Base URL" hint={SPORTS_KINDS[edit.f.kind as SportsKind]?.needsUrl ? 'Required for mirrors.' : 'Leave empty to use the built-in address.'}>
                            <Input value={edit.f.baseUrl} onChange={(e) => set({ baseUrl: e.target.value })} placeholder="https://" className="font-mono text-xs" />
                        </Field>
                        <button type="submit" hidden />
                    </form>
                )}
            </Dialog>
        </>
    );
}
