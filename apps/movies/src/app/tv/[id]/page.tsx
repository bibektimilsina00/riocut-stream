'use client';

import { useParams } from 'next/navigation';
import DetailPage from '@/components/detail/DetailPage';

export default function TVDetailPage() {
    const params = useParams();
    return <DetailPage type="tv" id={Number(params?.id)} />;
}
