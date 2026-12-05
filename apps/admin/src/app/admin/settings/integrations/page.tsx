'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'react-toastify';
import { CheckCircle2, ExternalLink } from 'lucide-react';
import { Badge, Button, Field, Input, PageHeader, Panel, Spinner, api, timeAgo, useConfirm } from '@/components/ui';

type Status = { hasKey: boolean; masked: string | null; updatedAt: string | null; updatedBy: string | null; envFallback: boolean };

export default function Integrations() {
    const qc = useQueryClient();
    const [confirm, confirmNode] = useConfirm();
    const [key, setKey] = useState('');
    const { data, isLoading } = useQuery({ queryKey: ['admin', 'tmdb'], queryFn: () => api<Status>('/api/admin/settings/tmdb') });
    const done = (msg: string) => { qc.invalidateQueries({ queryKey: ['admin', 'tmdb'] }); toast.success(msg); setKey(''); };
    const save = useMutation({ mutationFn: () => api('/api/admin/settings/tmdb', { method: 'PUT', json: { tmdbApiKey: key } }), onSuccess: () => done('Key checked and saved'), onError: (e: Error) => toast.error(e.message) });
    const clear = useMutation({ mutationFn: () => api('/api/admin/settings/tmdb', { method: 'DELETE' }), onSuccess: () => done('Stored key removed'), onError: (e: Error) => toast.error(e.message) });

    return (
        <>
            {confirmNode}
            <PageHeader title="Integrations" description="Services the sites depend on." />
            <Panel
                title={<span className="flex items-center gap-2">TMDB {data && (data.hasKey ? <Badge tone="green" dot>Stored key</Badge> : data.envFallback ? <Badge tone="blue" dot>Using server key</Badge> : <Badge tone="red" dot>No key</Badge>)}</span>}
                description="Movie and TV data, posters and search on all four sites."
                actions={<a href="https://www.themoviedb.org/settings/api" target="_blank" rel="noopener noreferrer" className="flex items-center gap-1 text-xs text-fg-3 hover:text-fg">TMDB API settings <ExternalLink className="h-3 w-3" /></a>}
            >
                {isLoading || !data ? <Spinner /> : (
                    <div className="space-y-4">
                        {data.hasKey && (
                            <div className="flex flex-wrap items-center gap-3 rounded-md border border-line bg-canvas px-3 py-2.5 text-13">
                                <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                                <span className="font-mono text-fg-2">{data.masked}</span>
                                <span className="text-fg-4">set {timeAgo(data.updatedAt)}{data.updatedBy ? ` by ${data.updatedBy}` : ''}</span>
                                <Button size="sm" variant="ghost" className="ml-auto" loading={clear.isPending} onClick={async () => {
                                    if (await confirm({ title: 'Remove the stored key?', body: data.envFallback ? 'Sites go back to the key in the server environment.' : 'There is no server key: movie data stops loading until you add a key.', action: 'Remove key', danger: !data.envFallback })) clear.mutate();
                                }}>Remove</Button>
                            </div>
                        )}
                        <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); save.mutate(); }}>
                            <Field label={data.hasKey ? 'Replace key' : 'API key (v3)'} hint="Checked with TMDB before saving. Sites pick it up within 5 minutes." className="min-w-[280px] flex-1">
                                <Input value={key} onChange={(e) => setKey(e.target.value)} placeholder="32-character key" autoComplete="off" spellCheck={false} className="font-mono" />
                            </Field>
                            <Button type="submit" variant="primary" disabled={key.trim().length !== 32} loading={save.isPending} className="mb-[22px]">Check and save</Button>
                        </form>
                    </div>
                )}
            </Panel>
        </>
    );
}
