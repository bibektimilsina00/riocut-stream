'use client';

import { useEffect, useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Search } from 'lucide-react';
import { Badge, Input, PageHeader, Pagination, Select, Table, api, timeAgo } from '@/components/ui';

type Entry = { id: string; createdAt: string; actorEmail: string; action: string; targetType: string; targetId: string | null; summary: string };
type Res = { entries: Entry[]; total: number; page: number; pages: number; types: string[] };

const tone = (a: string) => (/delete|ban|remove|clear|disable/.test(a) ? 'red' : /create|publish|enable|unban/.test(a) ? 'green' : 'gray') as 'red' | 'green' | 'gray';

export default function AuditLog() {
    const [search, setSearch] = useState('');
    const [q, setQ] = useState('');
    const [type, setType] = useState('');
    const [page, setPage] = useState(1);
    useEffect(() => { const t = setTimeout(() => { setQ(search.trim()); setPage(1); }, 250); return () => clearTimeout(t); }, [search]);
    const qs = new URLSearchParams({ page: String(page), ...(q && { search: q }), ...(type && { type }) });
    const { data, isLoading } = useQuery({ queryKey: ['admin', 'audit', qs.toString()], queryFn: () => api<Res>(`/api/admin/settings/audit?${qs}`), placeholderData: keepPreviousData });

    return (
        <>
            <PageHeader title="Audit log" description="Every change made in this panel, and who made it." />
            <div className="mb-3 flex flex-wrap gap-2">
                <div className="relative min-w-[220px] flex-1">
                    <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-fg-4" />
                    <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search changes or admin" className="pl-8" aria-label="Search audit log" />
                </div>
                <Select value={type} onChange={(e) => { setType(e.target.value); setPage(1); }} className="w-auto" aria-label="Type">
                    <option value="">Everything</option>
                    {data?.types.map((t) => <option key={t} value={t}>{t}</option>)}
                </Select>
            </div>
            <Table head={['When', 'Admin', 'Action', 'Change']} loading={isLoading} empty="No changes recorded yet. They appear here as admins use the panel.">
                {data?.entries.map((e) => (
                    <tr key={e.id}>
                        <td className="whitespace-nowrap text-fg-3" title={new Date(e.createdAt).toLocaleString()}>{timeAgo(e.createdAt)}</td>
                        <td className="whitespace-nowrap text-fg-2">{e.actorEmail}</td>
                        <td><Badge tone={tone(e.action)}>{e.action}</Badge></td>
                        <td className="text-fg-2">{e.summary}</td>
                    </tr>
                ))}
            </Table>
            {data && <Pagination page={data.page} pages={data.pages} total={data.total} onPage={setPage} />}
        </>
    );
}
