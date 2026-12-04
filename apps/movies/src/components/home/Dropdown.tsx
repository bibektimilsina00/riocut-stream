'use client';

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Check } from 'lucide-react';

export interface DropdownOption { value: string; label: string; icon?: ReactNode }

const GAP = 10;
const MAX_H = 380;

/**
 * Glass dropdown. The list is portalled to <body> with fixed coordinates, so scrolling or blurred
 * parents can't clip it; it opens upward when there isn't room below (e.g. the floating filter bar).
 */
export default function Dropdown({ value, options, onChange, label, children, width = 288, className = '' }: {
    value: string;
    options: DropdownOption[];
    onChange: (v: string) => void;
    label: string;
    /** The trigger's contents. */
    children: ReactNode;
    width?: number;
    className?: string;
}) {
    const [open, setOpen] = useState(false);
    const [pos, setPos] = useState<{ left: number; top?: number; bottom?: number } | null>(null);
    const trigger = useRef<HTMLButtonElement>(null);
    const panel = useRef<HTMLDivElement>(null);

    useLayoutEffect(() => {
        if (!open || !trigger.current) return;
        const r = trigger.current.getBoundingClientRect();
        const left = Math.min(Math.max(12, r.left), window.innerWidth - width - 12);
        const below = window.innerHeight - r.bottom;
        setPos(below > Math.min(MAX_H, 260) + GAP || below > r.top
            ? { left, top: r.bottom + GAP }
            : { left, bottom: window.innerHeight - r.top + GAP });
    }, [open, width]);

    useEffect(() => {
        if (!open) return;
        const close = () => setOpen(false);
        const onDown = (e: PointerEvent) => {
            const t = e.target as Node;
            if (!panel.current?.contains(t) && !trigger.current?.contains(t)) close();
        };
        const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { close(); trigger.current?.focus(); } };
        document.addEventListener('pointerdown', onDown);
        document.addEventListener('keydown', onKey);
        window.addEventListener('scroll', close, { passive: true });
        window.addEventListener('resize', close);
        panel.current?.querySelector<HTMLElement>('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' });
        return () => {
            document.removeEventListener('pointerdown', onDown);
            document.removeEventListener('keydown', onKey);
            window.removeEventListener('scroll', close);
            window.removeEventListener('resize', close);
        };
    }, [open]);

    const upward = pos?.bottom !== undefined;

    return (
        <>
            <button
                ref={trigger}
                type="button"
                aria-label={label}
                aria-haspopup="listbox"
                aria-expanded={open}
                onClick={() => setOpen((o) => !o)}
                className={className}
            >
                {children}
            </button>
            {open && pos && createPortal(
                <div
                    ref={panel}
                    role="listbox"
                    aria-label={label}
                    style={{ left: pos.left, top: pos.top, bottom: pos.bottom, width, maxHeight: MAX_H }}
                    className={`fixed z-[60] overflow-y-auto overscroll-contain rounded-3xl border border-white/10 bg-neutral-900/75 p-2 text-white shadow-[0_24px_60px_-12px_rgba(0,0,0,0.75)] backdrop-blur-2xl backdrop-saturate-150 [scrollbar-width:thin] ${upward ? 'origin-bottom animate-[dd-up_0.18s_ease-out]' : 'origin-top animate-[dd-down_0.18s_ease-out]'}`}
                >
                    {options.map((o) => {
                        const on = o.value === value;
                        return (
                            <button
                                key={o.value}
                                type="button"
                                role="option"
                                aria-selected={on}
                                onClick={() => { onChange(o.value); setOpen(false); }}
                                className={`flex w-full items-center gap-3.5 rounded-2xl px-3 py-2.5 text-left text-[15px] transition-colors hover:bg-white/10 ${on ? 'text-white' : 'text-white/75'}`}
                            >
                                {o.icon && <span className="grid h-9 w-9 shrink-0 place-items-center overflow-hidden rounded-full bg-white/5 ring-1 ring-white/10">{o.icon}</span>}
                                <span className="flex-1 truncate font-medium">{o.label}</span>
                                {on && <Check className="h-4 w-4 shrink-0 text-teal-300" />}
                            </button>
                        );
                    })}
                    <style>{'@keyframes dd-down{from{opacity:0;transform:translateY(-6px) scale(.97)}to{opacity:1;transform:none}}@keyframes dd-up{from{opacity:0;transform:translateY(6px) scale(.97)}to{opacity:1;transform:none}}'}</style>
                </div>,
                document.body,
            )}
        </>
    );
}
