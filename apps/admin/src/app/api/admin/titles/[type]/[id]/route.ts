import { NextRequest, NextResponse } from 'next/server';
import { requireAdminAuth } from '@/lib/admin-auth';
import { titleDetail } from '@/lib/detail';

export async function GET(_req: NextRequest, { params }: { params: Promise<{ type: string; id: string }> }) {
    const { error } = await requireAdminAuth();
    if (error) return error;
    const { type, id } = await params;
    if ((type !== 'movie' && type !== 'tv') || !/^\d{1,9}$/.test(id)) return NextResponse.json({ error: 'Not found' }, { status: 404 });
    return NextResponse.json(await titleDetail(type, Number(id)));
}
