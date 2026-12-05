'use client';

import { Suspense, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'react-toastify';
import { Megaphone, Pencil, Plus, Trash2 } from 'lucide-react';
import { Badge, Button, Dialog, EmptyState, Field, IconButton, Input, PageHeader, Select, Spinner, Switch, Textarea, api, timeAgo, useConfirm } from '@/components/ui';

type Item = { id: string; title: string; message: string; type: string; link: string | null; apps: string[]; startsAt: string | null; expiresAt: string | null; isActive: boolean; createdAt: string; creator: { name: string; email: string } };
type Form = { title: string; message: string; type: string; link: string; apps: string[]; startsAt: string; expiresAt: string };

const APPS = ['movies', 'sports', 'tv', 'blog'];
const TYPES: Record<string, { label: string; tone: 'blue' | 'amber' | 'red' | 'accent'; dot: string }> = {
    info: { label: 'Info', tone: 'blue', dot: 'bg-sky-400' },
    warning: { label: 'Warning', tone: 'amber', dot: 'bg-amber-400' },
    error: { label: 'Problem', tone: 'red', dot: 'bg-rose-400' },
    maintenance: { label: 'Maintenance', tone: 'accent', dot: 'bg-violet-400' },
};
const EMPTY: Form = { title: '', message: '', type: 'info', link: '', apps: [], startsAt: '', expiresAt: '' };

// <input type="datetime-local"> wants local time without a zone.
const toLocal = (d: string | null) => (d ? new Date(new Date(d).getTime() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 16) : '');

function state(a: Item) {
    const now = Date.now();
    if (!a.isActive) return <Badge>Stopped</Badge>;
    if (a.expiresAt && +new Date(a.expiresAt) < now) return <Badge>Ended</Badge>;
    if (a.startsAt && +new Date(a.startsAt) > now) return <Badge tone="blue">Scheduled</Badge>;
    return <Badge tone="green" dot>Live</Badge>;
}

function Announcements() {
    const qc = useQueryClient();
    const sp = useSearchParams();
    const [confirm, confirmNode] = useConfirm();
    const [editing, setEditing] = useState<{ id: string | null; form: Form } | null>(null);
    useEffect(() => { if (sp.get('new')) setEditing({ id: null, form: EMPTY }); }, [sp]);

    const { data, isLoading } = useQuery({ queryKey: ['admin', 'announcements'], queryFn: () => api<{ items: Item[] }>('/api/admin/announcements') });
    const refresh = () => qc.invalidateQueries({ queryKey: ['admin', 'announcements'] });

    const save = useMutation({
        mutationFn: ({ id, form }: { id: string | null; form: Form }) => api(id ? `/api/admin/announcements/${id}` : '/api/admin/announcements', {
            method: id ? 'PATCH' : 'POST',
            json: { ...form, startsAt: form.startsAt ? new Date(form.startsAt).toISOString() : null, expiresAt: form.expiresAt ? new Date(form.expiresAt).toISOString() : null },
        }),
        onSuccess: (_r, v) => { refresh(); setEditing(null); toast.success(v.id ? 'Saved' : 'Published. Sites show it within a minute'); },
        onError: (e: Error) => toast.error(e.message),
    });
    const toggle = useMutation({ mutationFn: (a: Item) => api(`/api/admin/announcements/${a.id}`, { method: 'PATCH', json: { isActive: !a.isActive } }), onSuccess: refresh, onError: (e: Error) => toast.error(e.message) });
    const del = useMutation({ mutationFn: (id: string) => api(`/api/admin/announcements/${id}`, { method: 'DELETE' }), onSuccess: () => { refresh(); toast.success('Deleted'); }, onError: (e: Error) => toast.error(e.message) });

    const f = editing?.form;
    const set = (patch: Partial<Form>) => setEditing((e) => e && { ...e, form: { ...e.form, ...patch } });

    return (
        <>
            {confirmNode}
            <PageHeader title="Announcements" description="A notice that floats at the bottom of the sites. Visitors can dismiss it; it shows once per announcement."
                actions={<Button variant="primary" icon={<Plus className="h-3.5 w-3.5" />} onClick={() => setEditing({ id: null, form: EMPTY })}>New announcement</Button>} />

            {isLoading ? <Spinner /> : !data?.items.length ? (
                <EmptyState icon={<Megaphone />} title="No announcements yet" action={<Button variant="primary" onClick={() => setEditing({ id: null, form: EMPTY })}>Write one</Button>}>
                    Use them for outages, maintenance windows or new features.
                </EmptyState>
            ) : (
                <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line">
                    {data.items.map((a) => (
                        <li key={a.id} className="flex items-start gap-3 bg-raised/40 px-4 py-3 hover:bg-raised/70">
                            <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${TYPES[a.type]?.dot ?? 'bg-sky-400'}`} />
                            <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center gap-2">
                                    <p className="text-13 font-medium text-fg">{a.title}</p>
                                    {state(a)}
                                    <Badge tone={TYPES[a.type]?.tone}>{TYPES[a.type]?.label ?? a.type}</Badge>
                                </div>
                                <p className="mt-0.5 text-13 text-fg-3">{a.message}</p>
                                <p className="mt-1 text-xs text-fg-4">
                                    {a.apps.length ? a.apps.join(', ') : 'All sites'}
                                    {a.startsAt && ` · from ${new Date(a.startsAt).toLocaleString()}`}
                                    {a.expiresAt && ` · until ${new Date(a.expiresAt).toLocaleString()}`}
                                    {` · ${a.creator.name || a.creator.email} · ${timeAgo(a.createdAt)}`}
                                </p>
                            </div>
                            <div className="flex shrink-0 items-center gap-1">
                                <Switch label={a.isActive ? 'Stop' : 'Resume'} checked={a.isActive} onChange={() => toggle.mutate(a)} />
                                <IconButton label="Edit" onClick={() => setEditing({ id: a.id, form: { title: a.title, message: a.message, type: a.type, link: a.link ?? '', apps: a.apps, startsAt: toLocal(a.startsAt), expiresAt: toLocal(a.expiresAt) } })}><Pencil className="h-3.5 w-3.5" /></IconButton>
                                <IconButton label="Delete" tone="danger" onClick={async () => { if (await confirm({ title: `Delete “${a.title}”?`, action: 'Delete', danger: true })) del.mutate(a.id); }}><Trash2 className="h-3.5 w-3.5" /></IconButton>
                            </div>
                        </li>
                    ))}
                </ul>
            )}

            <Dialog wide open={!!editing} onClose={() => setEditing(null)} title={editing?.id ? 'Edit announcement' : 'New announcement'}
                footer={<><Button variant="ghost" onClick={() => setEditing(null)}>Cancel</Button><Button variant="primary" loading={save.isPending} disabled={!f?.title.trim() || !f?.message.trim()} onClick={() => editing && save.mutate(editing)}>{editing?.id ? 'Save' : 'Publish'}</Button></>}>
                {f && (
                    <form className="grid gap-4 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); if (editing) save.mutate(editing); }}>
                        <Field label="Title" className="sm:col-span-2" hint={`${f.title.length}/80`}><Input value={f.title} maxLength={80} onChange={(e) => set({ title: e.target.value })} placeholder="Scheduled maintenance tonight" /></Field>
                        <Field label="Message" className="sm:col-span-2" hint={`${f.message.length}/280`}><Textarea rows={3} value={f.message} maxLength={280} onChange={(e) => set({ message: e.target.value })} placeholder="Streams may drop for about 10 minutes from 02:00 UTC." /></Field>
                        <Field label="Type">
                            <Select value={f.type} onChange={(e) => set({ type: e.target.value })}>{Object.entries(TYPES).map(([k, t]) => <option key={k} value={k}>{t.label}</option>)}</Select>
                        </Field>
                        <Field label="Link (optional)" hint="https://… or a path like /tv"><Input value={f.link} onChange={(e) => set({ link: e.target.value })} placeholder="https://" /></Field>
                        <Field label="Show from (optional)"><Input type="datetime-local" value={f.startsAt} onChange={(e) => set({ startsAt: e.target.value })} /></Field>
                        <Field label="Show until (optional)"><Input type="datetime-local" value={f.expiresAt} onChange={(e) => set({ expiresAt: e.target.value })} /></Field>
                        <fieldset className="sm:col-span-2">
                            <legend className="mb-1.5 text-xs font-medium text-fg-2">Sites</legend>
                            <div className="flex flex-wrap gap-1.5">
                                <button type="button" onClick={() => set({ apps: [] })} className={`h-7 rounded-md border px-2.5 text-xs ${!f.apps.length ? 'border-line-strong bg-raised-hover text-fg' : 'border-line text-fg-3 hover:text-fg'}`}>All sites</button>
                                {APPS.map((a) => {
                                    const on = f.apps.includes(a);
                                    return <button key={a} type="button" onClick={() => set({ apps: on ? f.apps.filter((x) => x !== a) : [...f.apps, a] })} className={`h-7 rounded-md border px-2.5 text-xs capitalize ${on ? 'border-line-strong bg-raised-hover text-fg' : 'border-line text-fg-3 hover:text-fg'}`}>{a}</button>;
                                })}
                            </div>
                        </fieldset>
                        <button type="submit" hidden />
                    </form>
                )}
            </Dialog>
        </>
    );
}

export default function Page() {
    return <Suspense><Announcements /></Suspense>;
}
