'use client';

import { useEffect } from 'react';
import { usePathname } from 'next/navigation';

/**
 * First-party analytics tracker. Mount once per app: `<Analytics />` in the root layout.
 * Sends to the app's own `/api/v` (same origin, so no CORS and fewer blocklist hits).
 * No cookies: a random visitor id in localStorage, a session id that expires after 30 min idle.
 */

const ENDPOINT = '/api/v';
const SESSION_IDLE_MS = 30 * 60_000;

const rid = () =>
    (crypto.randomUUID?.() ?? `${Date.now().toString(36)}${Math.random().toString(36).slice(2)}`).replace(/-/g, '').slice(0, 24);

function stored(key: string, store: Storage | undefined, make = rid) {
    try {
        const v = store?.getItem(key);
        if (v) return v;
        const n = make();
        store?.setItem(key, n);
        return n;
    } catch {
        return make();
    }
}

function ids() {
    const vid = stored('riocut_vid', typeof localStorage === 'undefined' ? undefined : localStorage);
    let sid: string;
    try {
        const last = Number(localStorage.getItem('riocut_seen') || 0);
        sid = localStorage.getItem('riocut_sid') || '';
        if (!sid || Date.now() - last > SESSION_IDLE_MS) {
            sid = rid();
            localStorage.setItem('riocut_sid', sid);
        }
        localStorage.setItem('riocut_seen', String(Date.now()));
    } catch {
        sid = rid();
    }
    return { vid, sid };
}

function send(body: Record<string, unknown>, beacon = false) {
    if (typeof window === 'undefined' || navigator.webdriver) return;
    const json = JSON.stringify(body);
    try {
        if (beacon && navigator.sendBeacon?.(ENDPOINT, new Blob([json], { type: 'application/json' }))) return;
        void fetch(ENDPOINT, { method: 'POST', body: json, keepalive: true, headers: { 'Content-Type': 'application/json' } }).catch(() => {});
    } catch { /* never break the page */ }
}

const base = () => ({
    ...ids(),
    path: location.pathname + location.search,
    title: document.title,
    lang: navigator.language,
    screen: `${screen.width}x${screen.height}`,
});

/** Custom event, e.g. `trackEvent('play', { tmdbId: 1, type: 'movie', title: 'Dune', server: 'vidora' })`. */
export function trackEvent(name: string, props?: Record<string, string | number | boolean | null | undefined>) {
    if (typeof window === 'undefined') return;
    const clean = props && Object.fromEntries(Object.entries(props).filter(([, v]) => v !== null && v !== undefined));
    send({ t: 'event', id: rid(), name, props: clean, ...base() });
}

/** Engaged-time clock for the current pageview: only counts while the tab is visible. */
let current: { id: string; ms: number; since: number | null } | null = null;

function flush() {
    if (!current) return;
    if (current.since !== null) current.ms += Date.now() - current.since;
    if (current.ms > 0) send({ t: 'leave', id: current.id, ms: current.ms }, true);
    current = null;
}

export function Analytics() {
    const pathname = usePathname();

    useEffect(() => {
        flush();
        // Let the new page set its <title> before we read it.
        const t = window.setTimeout(() => {
            const id = rid();
            current = { id, ms: 0, since: document.visibilityState === 'visible' ? Date.now() : null };
            send({ t: 'pageview', id, ref: document.referrer, ...base() });
        }, 300);
        return () => window.clearTimeout(t);
    }, [pathname]);

    useEffect(() => {
        const onVis = () => {
            if (!current) return;
            if (document.visibilityState === 'hidden') {
                if (current.since !== null) current.ms += Date.now() - current.since;
                current.since = null;
                // Report what we have so far; the page may never come back.
                if (current.ms > 0) send({ t: 'leave', id: current.id, ms: current.ms }, true);
            } else {
                current.since = Date.now();
                ids(); // keeps the session alive
            }
        };
        document.addEventListener('visibilitychange', onVis);
        window.addEventListener('pagehide', flush);
        return () => {
            document.removeEventListener('visibilitychange', onVis);
            window.removeEventListener('pagehide', flush);
        };
    }, []);

    return null;
}
