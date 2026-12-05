'use client';

import { use } from 'react';
import { useQuery } from '@tanstack/react-query';
import PostEditor, { type Post } from '@/components/blog/PostEditor';
import { EmptyState, Spinner, api } from '@/components/ui';

export default function EditPost({ params }: { params: Promise<{ id: string }> }) {
    const { id } = use(params);
    // Fresh copy every time the editor opens; never reuse a cached version.
    const { data, error } = useQuery({ queryKey: ['admin', 'blog', 'post', id], queryFn: () => api<Post>(`/api/admin/blog/${id}`), gcTime: 0, staleTime: 0, refetchOnWindowFocus: false });
    if (error) return <EmptyState title="Couldn’t open this post">{(error as Error).message}</EmptyState>;
    if (!data) return <Spinner className="mx-auto mt-16" />;
    return <PostEditor key={data.id} initial={data} />;
}
