'use client';

import { useParams } from 'next/navigation';
import DetailPage from '@/components/detail/DetailPage';

export default function MovieDetailPage() {
    const params = useParams();
    return <DetailPage type="movie" id={Number(params?.id)} />;
}
