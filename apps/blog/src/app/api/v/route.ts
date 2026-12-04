import { collect } from '@riocut/analytics/collect';
import { auth } from '@/lib/auth';

// First-party analytics intake (see packages/analytics). Kept on a neutral path so blocklists skip it.
export const POST = collect('blog', async () => (await auth())?.user?.id);
