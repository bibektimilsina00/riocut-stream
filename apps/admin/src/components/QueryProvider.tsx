'use client';

import { useState, type ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

/** Admin data changes often and is edited here, so keep it fresh (the shared site provider caches for 30 min). */
export default function QueryProvider({ children }: { children: ReactNode }) {
    const [client] = useState(() => new QueryClient({ defaultOptions: { queries: { staleTime: 15_000, retry: 1, refetchOnWindowFocus: true } } }));
    return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}
