import { HydrationBoundary } from '@tanstack/react-query';
import DetailPage from '@/components/detail/DetailPage';
import { detailState } from '@/lib/tmdb-server';

// Rendered on the server with the title's data, so the page arrives filled in (no skeleton, no second trip).
export default async function TVDetailPage({ params }: { params: Promise<{ id: string }> }) {
    const id = Number((await params).id);
    return (
        <HydrationBoundary state={await detailState('tv', id)}>
            <DetailPage type="tv" id={id} />
        </HydrationBoundary>
    );
}
