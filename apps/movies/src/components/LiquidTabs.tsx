'use client';

import { useEffect, useLayoutEffect, useRef, useState, type ComponentType, type CSSProperties, type MouseEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';

interface Tab { href: string; label: string; icon: ComponentType<{ className?: string; style?: CSSProperties }>; external?: boolean; /** Round icon button after a divider (search). */ iconOnly?: boolean }

const EASE = 'cubic-bezier(0.65, 0, 0.25, 1)';
const LEAD = `0.38s ${EASE}`;
const TRAIL = `0.5s ${EASE} 0.05s`;
const SETTLE = `0.4s ${EASE}`;
// Let the pill get going before the new page renders; a heavy render mid-slide would drop frames.
const NAV_DELAY_MS = 180;

// The pill reaches past the tab so the icon fits in front of the label without the tabs ever changing width.
const PAD_LEFT = 12;
const PAD_RIGHT = 4;
const SHIFT = 8; // how far the active label moves right to make room for its icon

type Box = { left: number; right: number; dir: 1 | -1; animate: boolean };

const TAB = 'relative flex items-center rounded-full px-5 py-2.5 text-[15px] font-medium whitespace-nowrap';
const ICON_TAB = 'relative grid h-11 w-11 shrink-0 place-items-center rounded-full';
const Divider = () => <span aria-hidden className="mx-1 h-6 w-px shrink-0 bg-white/15" />;

/**
 * Nav tabs with a white pill that flows to the chosen tab: the leading edge moves first and the trailing
 * edge catches up, so it stretches and settles like liquid. The black labels and the icon live inside the
 * pill (a copy of the row, counter-shifted), so the colour change follows the pill exactly and nothing
 * underneath reflows. The nav sits in the root layout, so this survives page changes.
 */
export default function LiquidTabs({ links, active }: { links: Tab[]; active: string | null }) {
    const nav = useRef<HTMLElement>(null);
    const items = useRef(new Map<string, HTMLElement>());
    // Moves on click, before the new page has loaded; follows the real route when it changes.
    const [target, setTarget] = useState(active);
    useEffect(() => setTarget(active), [active]);
    const router = useRouter();
    const pending = useRef(0);
    useEffect(() => () => window.clearTimeout(pending.current), []);

    const go = (e: MouseEvent, href: string) => {
        // Leave new-tab / modified clicks to the browser.
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
        e.preventDefault();
        if (href === target) return;
        setTarget(href);
        window.clearTimeout(pending.current);
        pending.current = window.setTimeout(() => router.push(href), NAV_DELAY_MS);
    };

    const [box, setBox] = useState<Box | null>(null);
    const [width, setWidth] = useState(0);

    useLayoutEffect(() => {
        const el = target ? items.current.get(target) : undefined;
        const host = nav.current;
        if (!host) return;
        if (!el) return setBox(null); // a page with no tab (search, watch…): no pill
        const measure = (moved: boolean) => {
            setWidth(host.clientWidth);
            setBox((prev) => {
                // Icon-only tabs get a snug circle; text tabs get room for the icon in front.
                const iconOnly = links.find((l) => l.href === target)?.iconOnly;
                const left = el.offsetLeft - (iconOnly ? 0 : PAD_LEFT);
                const right = host.clientWidth - el.offsetLeft - el.offsetWidth - (iconOnly ? 0 : PAD_RIGHT);
                if (!moved && prev) return { ...prev, left, right }; // fonts loading etc.
                return { left, right, dir: prev && left < prev.left ? -1 : 1, animate: !!prev };
            });
        };
        measure(true);
        const ro = new ResizeObserver(() => measure(false));
        ro.observe(host);
        return () => ro.disconnect();
    }, [target]);

    const leftT = box?.animate ? (box.dir === 1 ? TRAIL : LEAD) : null;
    const rightT = box?.animate ? (box.dir === 1 ? LEAD : TRAIL) : null;

    return (
        <nav ref={nav} className="relative hidden items-center pl-3 lg:flex">
            {links.map(({ href, label, external, iconOnly, icon: Icon }, i) =>
                iconOnly ? (
                    <span key={href} className="contents">
                        {!links[i - 1]?.iconOnly && <Divider />}
                        <Link
                            href={href}
                            ref={(el) => { if (el) items.current.set(href, el); else items.current.delete(href); }}
                            onClick={(e) => go(e, href)}
                            aria-label={label}
                            aria-current={href === active ? 'page' : undefined}
                            className={`${ICON_TAB} ${!box && href === active ? 'bg-white text-black' : 'text-white/80 transition-colors hover:text-white'}`}
                        >
                            <Icon className="h-5 w-5" />
                        </Link>
                    </span>
                ) : external ? (
                    <a key={href} href={href} target="_blank" rel="noopener noreferrer" className={`${TAB} text-white/75 transition-colors hover:text-white`}>{label}</a>
                ) : (
                    <Link
                        key={href}
                        href={href}
                        ref={(el) => { if (el) items.current.set(href, el); else items.current.delete(href); }}
                        onClick={(e) => go(e, href)}
                        aria-current={href === active ? 'page' : undefined}
                        // Server render / first paint, before the pill is measured: a plain white tab.
                        className={`${TAB} ${!box && href === active ? 'bg-white text-black' : 'text-white/75 transition-colors hover:text-white'}`}
                    >
                        {label}
                    </Link>
                ),
            )}

            {box && (
                <span
                    aria-hidden
                    className="pointer-events-none absolute inset-y-0 overflow-hidden rounded-full bg-white shadow-md will-change-[left,right]"
                    style={{ left: box.left, right: box.right, transition: leftT ? `left ${leftT}, right ${rightT}` : 'none' }}
                >
                    {/* Same row in black, shifted back by the pill's offset so each label sits on the one beneath. */}
                    <span className="absolute inset-y-0 flex items-center pl-3" style={{ left: -box.left, width, transition: leftT ? `left ${leftT}` : 'none' }}>
                        {links.map(({ href, label, icon: Icon, iconOnly }, i) => {
                            const on = href === target;
                            if (iconOnly) return (
                                <span key={href} className="contents">
                                    {!links[i - 1]?.iconOnly && <Divider />}
                                    <span className={`${ICON_TAB} text-black`}><Icon className="h-5 w-5" /></span>
                                </span>
                            );
                            const t = box.animate ? SETTLE : '0s';
                            return (
                                <span key={href} className={`${TAB} text-black`}>
                                    <Icon
                                        className="absolute left-1 h-4 w-4"
                                        style={{ opacity: on ? 1 : 0, transform: `scale(${on ? 1 : 0.6})`, transition: `opacity ${t}, transform ${t}` }}
                                    />
                                    <span style={{ transform: `translateX(${on ? SHIFT : 0}px)`, transition: `transform ${t}` }}>{label}</span>
                                </span>
                            );
                        })}
                    </span>
                </span>
            )}
        </nav>
    );
}
