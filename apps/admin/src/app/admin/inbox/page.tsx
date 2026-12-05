'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'react-toastify';
import Link from 'next/link';
import { Activity, CheckCheck, Flag, Inbox as InboxIcon, Languages, MessageSquare, Power, Server, Trash2, TrendingUp, Trophy } from 'lucide-react';
import { Badge, Button, EmptyState, PageHeader, Spinner, api, timeAgo } from '@/components/ui';
import type { InboxItem } from '@/lib/inbox';

const KIND = {
    video: { icon: Server, label: 'Movie server' },
    sports: { icon: Trophy, label: 'Sports source' },
    language: { icon: Languages, label: 'Language' },
    health: { icon: Activity, label: 'Health check' },
    trend: { icon: TrendingUp, label: 'Unusual change' },
    comment: { icon: Flag, label: 'Reported comment' },
    review: { icon: MessageSquare, label: 'Moderation' },
} as const;
type Action = 'dismiss' | 'disable' | 'delete' | 'keep';
const DONE: Record<Action, string> = { disable: 'Disabled and moved out of the inbox', dismiss: 'Dismissed. It returns if new reports come in', delete: 'Comment deleted', keep: 'Comment kept and shown again' };

export default function Inbox() {
    const qc = useQueryClient();
    const { data, isLoading } = useQuery({ queryKey: ['admin', 'inbox'], queryFn: () => api<{ items: InboxItem[] }>('/api/admin/inbox'), refetchInterval: 120_000 });
    const act = useMutation({
        mutationFn: (v: { key: string; action: Action }) => api('/api/admin/inbox', { method: 'POST', json: v }),
        onMutate: async (v) => {
            // Remove the row straight away; it comes back on error.
            await qc.cancelQueries({ queryKey: ['admin', 'inbox'] });
            const prev = qc.getQueryData<{ items: InboxItem[] }>(['admin', 'inbox']);
            qc.setQueryData(['admin', 'inbox'], { items: prev?.items.filter((i) => i.key !== v.key) ?? [] });
            return { prev };
        },
        onSuccess: (_r, v) => toast.success(DONE[v.action]),
        onError: (e: Error, _v, ctx) => { if (ctx?.prev) qc.setQueryData(['admin', 'inbox'], ctx.prev); toast.error(e.message); },
        onSettled: () => { qc.invalidateQueries({ queryKey: ['admin', 'inbox'] }); },
    });

    return (
        <>
            <PageHeader title="Inbox" description="Problems worth a look: failing or down servers, unusual traffic, reported comments. Dismissed items return if something new happens." />
            {isLoading ? <Spinner /> : !data?.items.length ? (
                <EmptyState icon={<InboxIcon />} title="All clear">Nothing needs attention. Servers are up, traffic looks normal and no comments are reported.</EmptyState>
            ) : (
                <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line">
                    {data.items.map((i) => {
                        const K = KIND[i.kind];
                        return (
                            <li key={i.key} className="bg-raised/40 px-4 py-3.5">
                                <div className="flex items-start gap-3">
                                    <span className={`mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-md border border-line text-fg-3`}><K.icon className="h-3.5 w-3.5" /></span>
                                    <div className="min-w-0 flex-1">
                                        <div className="flex flex-wrap items-center gap-2">
                                            <p className="text-13 font-medium text-fg">{i.title}</p>
                                            <Badge tone={i.severity === 'high' ? 'red' : 'amber'}>{i.severity === 'high' ? 'High' : 'Medium'}</Badge>
                                            <span className="text-xs text-fg-4">{K.label} · last report {timeAgo(i.lastAt)}</span>
                                        </div>
                                        <p className="mt-0.5 text-13 text-fg-3">{i.detail}</p>
                                        {i.comment && (
                                            <blockquote className="mt-2 rounded-md border border-line bg-canvas px-3 py-2 text-13">
                                                <p className="whitespace-pre-line text-fg-2">{i.comment.content}</p>
                                                <p className="mt-1 text-xs text-fg-4">{i.comment.author} · {i.comment.where}</p>
                                            </blockquote>
                                        )}
                                        {!!i.samples?.length && (
                                            <div className="mt-2 flex flex-wrap gap-1.5">
                                                {i.samples.map((s) => (
                                                    <Link key={s.label} href={s.href ?? '#'} className="inline-flex h-6 items-center gap-1 rounded border border-line px-1.5 text-xs text-fg-3 hover:border-line-strong hover:text-fg">
                                                        {s.label} <span className="text-fg-4">×{s.count}</span>
                                                    </Link>
                                                ))}
                                            </div>
                                        )}
                                    </div>
                                    <div className="flex shrink-0 gap-1.5">
                                        {i.link && <Link href={i.link.href} className="inline-flex h-7 items-center rounded-md border border-line bg-raised px-2.5 text-13 text-fg-2 hover:bg-raised-hover">{i.link.label}</Link>}
                                        {i.comment && <>
                                            <Button size="sm" variant="danger" icon={<Trash2 className="h-3.5 w-3.5" />} onClick={() => act.mutate({ key: i.key, action: 'delete' })}>Delete</Button>
                                            <Button size="sm" onClick={() => act.mutate({ key: i.key, action: 'keep' })}>Keep</Button>
                                        </>}
                                        {i.target?.enabled && (
                                            <Button size="sm" icon={<Power className="h-3.5 w-3.5" />} onClick={() => act.mutate({ key: i.key, action: 'disable' })}>Disable {i.target.name}</Button>
                                        )}
                                        {i.kind !== 'review' && <Button size="sm" variant="ghost" icon={<CheckCheck className="h-3.5 w-3.5" />} onClick={() => act.mutate({ key: i.key, action: 'dismiss' })}>Dismiss</Button>}
                                    </div>
                                </div>
                            </li>
                        );
                    })}
                </ul>
            )}
        </>
    );
}
