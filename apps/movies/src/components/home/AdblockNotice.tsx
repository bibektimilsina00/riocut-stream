'use client';

import { trackEvent } from '@riocut/analytics/tracker';
import { useEffect, useState } from 'react';
import { ArrowUpRight, ShieldCheck, X } from 'lucide-react';

const DISMISS_KEY = 'riocut_adblock_notice_dismissed';

interface Store { browser: string; name: string; url: string }

// Chrome-based browsers no longer allow the original uBlock Origin, so they get uBlock Origin Lite.
const STORES: Record<string, Store> = {
    chrome: { browser: 'Chrome', name: 'uBlock Origin Lite', url: 'https://chromewebstore.google.com/detail/ublock-origin-lite/ddkjiahejlhfcafbddmgiahcphecmpfh' },
    edge: { browser: 'Edge', name: 'uBlock Origin Lite', url: 'https://microsoftedge.microsoft.com/addons/detail/ublock-origin-lite/cimighlppcgcoapaliogpjjdehbnofhn' },
    firefox: { browser: 'Firefox', name: 'uBlock Origin', url: 'https://addons.mozilla.org/firefox/addon/ublock-origin/' },
    safari: { browser: 'Safari', name: 'uBlock Origin Lite', url: 'https://apps.apple.com/app/ublock-origin-lite/id6745342698' },
};

function detectStore(): Store | null {
    const ua = navigator.userAgent;
    if (/Android/.test(ua) && !/Firefox\//.test(ua)) return null; // Chrome on Android can't install extensions
    if (/iPhone|iPad|iPod/.test(ua)) return STORES.safari; // iOS: extensions only work in Safari
    if (/Firefox\//.test(ua)) return STORES.firefox;
    if (/Edg\//.test(ua)) return STORES.edge;
    if (/Safari\//.test(ua) && !/Chrome|Chromium|CriOS|OPR\//.test(ua)) return STORES.safari;
    return STORES.chrome; // Chrome, Brave, Opera, Arc, Vivaldi… all install from the Chrome Web Store
}

/** Dismissible tip: the video players' pop-up ads come from third parties; uBlock Origin blocks them. */
export default function AdblockNotice({ className = 'px-6 md:px-14', storageKey = DISMISS_KEY }: { className?: string; storageKey?: string }) {
    // Decided after mount: it depends on the browser and on localStorage.
    const [store, setStore] = useState<Store | null>(null);
    const [leaving, setLeaving] = useState(false);

    useEffect(() => {
        if (localStorage.getItem(storageKey)) return;
        setStore(detectStore());
    }, [storageKey]);

    if (!store) return null;

    const dismiss = () => {
        localStorage.setItem(storageKey, '1');
        trackEvent('adblock_dismiss', { browser: store.browser, where: storageKey === DISMISS_KEY ? 'home' : 'watch' });
        setLeaving(true);
        window.setTimeout(() => setStore(null), 300);
    };

    return (
        <section className={`${className} transition-all duration-300 ${leaving ? 'opacity-0' : 'animate-[notice-in_0.5s_ease-out]'}`}>
            <div className="inline-flex max-w-full items-center gap-3 rounded-full border border-white/10 bg-black/20 py-1.5 pl-4 pr-1.5 text-sm text-white/65 backdrop-blur-md">
                <ShieldCheck className="h-4 w-4 shrink-0 text-white/50" />
                <span className="min-w-0 truncate">Pop-up ads in the player? Block them with {store.name}.</span>
                <a
                    href={store.url}
                    onClick={() => trackEvent('adblock_install', { browser: store.browser, where: storageKey === DISMISS_KEY ? 'home' : 'watch' })}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex shrink-0 items-center gap-1 font-medium text-white underline-offset-4 transition hover:underline"
                >
                    Install for {store.browser} <ArrowUpRight className="h-3.5 w-3.5" />
                </a>
                <button onClick={dismiss} aria-label="Dismiss" className="grid h-7 w-7 shrink-0 place-items-center rounded-full text-white/40 transition hover:bg-white/10 hover:text-white">
                    <X className="h-3.5 w-3.5" />
                </button>
            </div>
            <style>{'@keyframes notice-in{from{opacity:0}to{opacity:1}}'}</style>
        </section>
    );
}
