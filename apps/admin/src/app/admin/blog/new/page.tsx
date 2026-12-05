'use client';

import { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import PostEditor, { EMPTY_POST } from '@/components/blog/PostEditor';

/** /admin/blog/new?media=movie:550&title=Fight%20Club pre-links a title (used by Analytics "Write a post about it"). */
function NewPost() {
    const sp = useSearchParams();
    const [type, id] = (sp.get('media') ?? '').split(':');
    const linked = (type === 'movie' || type === 'tv') && Number(id) > 0;
    return <PostEditor initial={linked ? { ...EMPTY_POST, mediaType: type, mediaId: Number(id), mediaTitle: sp.get('title') } : EMPTY_POST} />;
}

export default function Page() {
    return <Suspense><NewPost /></Suspense>;
}
