'use client';

import { useEffect, useRef, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { Menu, X } from 'lucide-react';
import { ToastContainer } from 'react-toastify';
import 'react-toastify/dist/ReactToastify.css';
import Sidebar, { type Me } from './Sidebar';
import CommandMenu from './CommandMenu';
import { activeNav } from '@/lib/nav';
import QueryProvider from '@/components/QueryProvider';

// "G then <key>" jumps, like Linear.
const JUMPS: Record<string, string> = { h: '/admin/dashboard', i: '/admin/inbox', a: '/admin/analytics', u: '/admin/users', b: '/admin/blog', s: '/admin/settings' };

const typing = (el: EventTarget | null) =>
    el instanceof HTMLElement && (el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName));

/** Provider lives here (same bundle as the sidebar) so the dev server can't hand them different react-query copies. */
export default function Shell(props: { me: Me; children: React.ReactNode }) {
    return <QueryProvider><ShellInner {...props} /></QueryProvider>;
}

function ShellInner({ me, children }: { me: Me; children: React.ReactNode }) {
    const pathname = usePathname() ?? '';
    const router = useRouter();
    const [cmd, setCmd] = useState(false);
    const [mobileNav, setMobileNav] = useState(false);
    const gPressed = useRef(0);

    useEffect(() => setMobileNav(false), [pathname]);

    useEffect(() => {
        const onKey = (e: KeyboardEvent) => {
            if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setCmd((o) => !o); return; }
            if (typing(e.target) || e.metaKey || e.ctrlKey || e.altKey) return;
            const k = e.key.toLowerCase();
            if (k === 'g') { gPressed.current = Date.now(); return; }
            if (Date.now() - gPressed.current < 900 && JUMPS[k]) { gPressed.current = 0; router.push(JUMPS[k]); }
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [router]);

    const current = activeNav(pathname);

    return (
        <div className="flex h-screen overflow-hidden bg-canvas text-fg">
            <div className="hidden md:block">
                <Sidebar me={me} onSearch={() => setCmd(true)} />
            </div>

            {mobileNav && (
                <div className="fixed inset-0 z-50 flex md:hidden">
                    <div className="h-full bg-canvas shadow-pop"><Sidebar me={me} onSearch={() => { setMobileNav(false); setCmd(true); }} onNavigate={() => setMobileNav(false)} /></div>
                    <button aria-label="Close menu" className="flex-1 bg-black/50" onClick={() => setMobileNav(false)} />
                </div>
            )}

            <div className="flex min-w-0 flex-1 flex-col p-0 md:py-2 md:pr-2">
                <div className="flex min-h-0 flex-1 flex-col overflow-hidden border-line bg-panel md:rounded-xl md:border md:shadow-[0_1px_0_rgba(255,255,255,0.03)_inset]">
                    <header className="flex h-12 shrink-0 items-center gap-2 border-b border-line px-4">
                        <button className="-ml-1 grid h-7 w-7 place-items-center rounded-md text-fg-3 hover:bg-raised-hover md:hidden" aria-label="Open menu" onClick={() => setMobileNav(true)}>
                            {mobileNav ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
                        </button>
                        <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1.5 text-13">
                            {current?.group && <><span className="text-fg-3">{current.group}</span><span className="text-fg-4">/</span></>}
                            <span className="truncate font-medium text-fg">{current?.label ?? 'Admin'}</span>
                        </nav>
                        <div id="topbar-actions" className="ml-auto flex items-center gap-2" />
                    </header>
                    <main className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden overscroll-contain">
                        <div className="mx-auto w-full max-w-[1320px] px-4 py-6 md:px-8">{children}</div>
                    </main>
                </div>
            </div>

            <CommandMenu open={cmd} onClose={() => setCmd(false)} />
            <ToastContainer position="bottom-right" theme="dark" autoClose={3500} hideProgressBar closeButton={false}
                toastClassName="!bg-raised !text-fg !text-13 !rounded-lg !shadow-pop !min-h-0 !py-2.5" />
        </div>
    );
}
