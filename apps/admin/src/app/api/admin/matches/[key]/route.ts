import { NextRequest, NextResponse } from 'next/server';
import { requireAdminAuth } from '@/lib/admin-auth';
import { matchDetail } from '@/lib/detail';

export async function GET(_req: NextRequest, { params }: { params: Promise<{ key: string }> }) {
    const { error } = await requireAdminAuth();
    if (error) return error;
    const key = decodeURIComponent((await params).key);
    if (!/^[\w-]+:[^\s/]+$/.test(key)) return NextResponse.json({ error: 'Not found' }, { status: 404 });
    return NextResponse.json(await matchDetail(key));
}
