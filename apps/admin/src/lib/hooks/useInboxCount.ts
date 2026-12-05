'use client';

import { useQuery } from '@tanstack/react-query';

/** Open Inbox items, for the sidebar badge. Refreshes every 2 minutes. */
export function useInboxCount() {
    const { data } = useQuery({
        queryKey: ['admin', 'inbox', 'count'],
        queryFn: async () => {
            const r = await fetch('/api/admin/inbox?count=1');
            return r.ok ? ((await r.json()) as { open: number }).open : 0;
        },
        refetchInterval: 120_000,
        staleTime: 60_000,
    });
    return data ?? 0;
}
