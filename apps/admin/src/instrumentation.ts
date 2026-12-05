export { onRequestError } from '@riocut/analytics/instrumentation';

// Background jobs: health checks, alerts, weekly digest, daily cleanup (lib/jobs.ts).
// Off in dev unless ADMIN_JOBS=1, so a local server doesn't ping providers or message you.
export async function register() {
    if (process.env.NEXT_RUNTIME !== 'nodejs') return;
    if (process.env.NODE_ENV !== 'production' && process.env.ADMIN_JOBS !== '1') return;
    (await import('./lib/jobs')).startJobs();
}
