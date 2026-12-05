'use client';

import { Children, forwardRef, isValidElement, useEffect, useRef, useState, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown, ChevronLeft, ChevronRight, ExternalLink, Loader2, MoreHorizontal, X } from 'lucide-react';
import { extendTailwindMerge } from 'tailwind-merge';

// Teach tailwind-merge our custom font sizes (text-13, text-2xs) so they aren't mistaken for colours.
const twMerge = extendTailwindMerge({ extend: { classGroups: { 'font-size': [{ text: ['13', '2xs'] }] } } });

/* Linear-style primitives shared by every admin page. Colours come from tailwind.config.ts. */

export function PageHeader({ title, description, actions, children }: { title: string; description?: ReactNode; actions?: ReactNode; children?: ReactNode }) {
    return (
        <div className="mb-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                    <h1 className="text-xl font-semibold tracking-tight text-fg">{title}</h1>
                    {description && <p className="mt-1 text-13 text-fg-3">{description}</p>}
                </div>
                {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
            </div>
            {children && <div className="mt-4">{children}</div>}
        </div>
    );
}

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger';
const VARIANT: Record<Variant, string> = {
    primary: 'bg-accent text-accent-fg hover:bg-accent-hover',
    secondary: 'border border-line bg-raised text-fg-2 hover:bg-raised-hover hover:text-fg',
    ghost: 'text-fg-3 hover:bg-raised-hover hover:text-fg',
    danger: 'bg-red-500 text-white hover:bg-red-400',
};

export const Button = forwardRef<HTMLButtonElement, ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: 'sm' | 'md'; loading?: boolean; icon?: ReactNode }>(
    function Button({ variant = 'secondary', size = 'md', loading, icon, className = '', children, disabled, ...rest }, ref) {
        return (
            <button
                ref={ref}
                disabled={disabled || loading}
                className={twMerge(`inline-flex shrink-0 items-center justify-center gap-1.5 rounded-md font-medium transition disabled:cursor-not-allowed disabled:opacity-50 ${size === 'sm' ? 'h-7 px-2.5 text-xs' : 'h-8 px-3 text-13'} ${VARIANT[variant]}`, className)}
                {...rest}
            >
                {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : icon}
                {children}
            </button>
        );
    },
);

export const IconButton = forwardRef<HTMLButtonElement, ButtonHTMLAttributes<HTMLButtonElement> & { label: string; tone?: 'default' | 'danger' }>(
    function IconButton({ label, tone = 'default', className = '', children, ...rest }, ref) {
        return (
            <button ref={ref} aria-label={label} title={label}
                className={twMerge(`grid h-7 w-7 shrink-0 place-items-center rounded-full transition disabled:opacity-40 ${tone === 'danger' ? 'text-fg-3 hover:bg-raised-hover hover:text-red-400' : 'text-fg-3 hover:bg-raised-hover hover:text-fg'}`, className)} {...rest}>
                {children}
            </button>
        );
    },
);

const FIELD = 'w-full rounded-md border border-line bg-canvas px-2.5 text-13 text-fg placeholder-fg-4 outline-none transition focus:border-line-strong focus:ring-1 focus:ring-fg-4 disabled:opacity-50';

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(function Input({ className = '', ...rest }, ref) {
    return <input ref={ref} className={twMerge(`${FIELD} h-8`, className)} {...rest} />;
});

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement>>(function Textarea({ className = '', ...rest }, ref) {
    return <textarea ref={ref} className={twMerge(`${FIELD} py-2 leading-5`, className)} {...rest} />;
});

type Opt = { value: string; label: ReactNode; disabled?: boolean };

/** Popover anchored to a trigger, rendered in a portal so overflow-hidden panels and dialogs can't clip it. */
function Popover({ anchor, open, onClose, children, align = 'start', minWidth }: { anchor: HTMLElement | null; open: boolean; onClose: () => void; children: ReactNode; align?: 'start' | 'end'; minWidth?: number }) {
    const ref = useRef<HTMLDivElement>(null);
    const [pos, setPos] = useState<{ top: number; left: number; width: number; up: boolean } | null>(null);
    useEffect(() => {
        if (!open || !anchor) return;
        const place = () => {
            const r = anchor.getBoundingClientRect();
            const up = r.bottom + 280 > window.innerHeight && r.top > 280;
            setPos({ top: up ? r.top - 4 : r.bottom + 4, left: align === 'end' ? r.right : r.left, width: r.width, up });
        };
        place();
        const down = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node) && !anchor.contains(e.target as Node)) onClose(); };
        const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); onClose(); anchor.focus(); } };
        const scroll = (e: Event) => {
            if (ref.current?.contains(e.target as Node)) return;
            const r = anchor.getBoundingClientRect();
            if (r.bottom < 0 || r.top > window.innerHeight) onClose(); else place();
        };
        document.addEventListener('mousedown', down);
        document.addEventListener('keydown', key, true);
        window.addEventListener('scroll', scroll, true);
        window.addEventListener('resize', onClose);
        return () => { document.removeEventListener('mousedown', down); document.removeEventListener('keydown', key, true); window.removeEventListener('scroll', scroll, true); window.removeEventListener('resize', onClose); };
    }, [open, anchor, align, onClose]);
    if (!open || !pos || typeof document === 'undefined') return null;
    return createPortal(
        <div ref={ref} role="menu"
            style={{ position: 'fixed', top: pos.top, left: pos.left, minWidth: Math.max(minWidth ?? 0, pos.width), transform: `translate(${align === 'end' ? '-100%' : '0'}, ${pos.up ? '-100%' : '0'})` }}
            className="z-[80] max-h-72 overflow-y-auto rounded-lg border border-line-strong bg-raised p-1 text-13 shadow-pop">
            {children}
        </div>,
        document.body,
    );
}

function optionsOf(children: ReactNode): Opt[] {
    const out: Opt[] = [];
    Children.forEach(children, (c) => {
        if (!isValidElement(c)) return;
        const p = c.props as { value?: string | number; children?: ReactNode; disabled?: boolean };
        if (c.type === 'option') out.push({ value: String(p.value ?? ''), label: p.children, disabled: p.disabled });
        else if (p.children) out.push(...optionsOf(p.children));
    });
    return out;
}

/**
 * Linear-style dropdown with the same API as a native <select>: pass <option> children, read
 * e.target.value in onChange. Keyboard: Enter/Space/↓ opens, ↑↓ move, Enter picks, Esc closes.
 */
export function Select({ value, onChange, children, className = '', disabled, id, 'aria-label': ariaLabel }: SelectHTMLAttributes<HTMLSelectElement>) {
    const opts = optionsOf(children);
    const [open, setOpen] = useState(false);
    const [hi, setHi] = useState(0);
    const btn = useRef<HTMLButtonElement>(null);
    const current = opts.find((o) => o.value === String(value ?? '')) ?? opts[0];
    const choose = (o: Opt) => {
        if (o.disabled) return;
        setOpen(false);
        btn.current?.focus();
        if (o.value !== String(value ?? '')) onChange?.({ target: { value: o.value }, currentTarget: { value: o.value } } as unknown as React.ChangeEvent<HTMLSelectElement>);
    };
    const openMenu = () => { setHi(Math.max(0, opts.indexOf(current))); setOpen(true); };
    const onKey = (e: React.KeyboardEvent) => {
        if (!open) { if (['Enter', ' ', 'ArrowDown', 'ArrowUp'].includes(e.key)) { e.preventDefault(); openMenu(); } return; }
        if (e.key === 'ArrowDown') { e.preventDefault(); setHi((h) => Math.min(opts.length - 1, h + 1)); }
        else if (e.key === 'ArrowUp') { e.preventDefault(); setHi((h) => Math.max(0, h - 1)); }
        else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (opts[hi]) choose(opts[hi]); }
        else if (e.key === 'Tab') setOpen(false);
    };
    return (
        <>
            <button ref={btn} type="button" id={id} disabled={disabled} aria-haspopup="listbox" aria-expanded={open} aria-label={ariaLabel}
                onClick={() => (open ? setOpen(false) : openMenu())} onKeyDown={onKey}
                className={twMerge('flex h-8 w-full items-center justify-between gap-2 rounded-md border border-line bg-raised px-2.5 text-left text-13 text-fg transition hover:border-line-strong hover:bg-raised-hover focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-fg-4 disabled:opacity-50', className)}>
                <span className="truncate">{current?.label ?? ''}</span>
                <ChevronDown className="h-3.5 w-3.5 shrink-0 text-fg-4" />
            </button>
            <Popover anchor={btn.current} open={open} onClose={() => setOpen(false)}>
                <div role="listbox" aria-label={ariaLabel}>
                    {opts.map((o, i) => (
                        <button key={o.value} type="button" role="option" aria-selected={o.value === current?.value} disabled={o.disabled}
                            onMouseEnter={() => setHi(i)} onClick={() => choose(o)}
                            className={`flex h-8 w-full items-center justify-between gap-6 rounded-md px-2 text-left disabled:opacity-40 ${i === hi ? 'bg-raised-hover text-fg' : 'text-fg-2'}`}>
                            <span className="truncate">{o.label}</span>
                            {o.value === current?.value && <Check className="h-3.5 w-3.5 shrink-0 text-fg-3" />}
                        </button>
                    ))}
                </div>
            </Popover>
        </>
    );
}

export type MenuItem = { label: string; icon?: ReactNode; onClick?: () => void; href?: string; external?: boolean; danger?: boolean; disabled?: boolean } | 'divider';

/** "⋯" row menu. Items can run an action or open a link. */
export function ActionMenu({ items, label = 'Actions', className = '' }: { items: MenuItem[]; label?: string; className?: string }) {
    const [open, setOpen] = useState(false);
    const btn = useRef<HTMLButtonElement>(null);
    return (
        <>
            <button ref={btn} type="button" aria-label={label} title={label} aria-haspopup="menu" aria-expanded={open}
                onClick={(e) => { e.stopPropagation(); setOpen((o) => !o); }}
                className={twMerge(`grid h-7 w-7 shrink-0 place-items-center rounded-full text-fg-3 transition hover:bg-raised-hover hover:text-fg ${open ? 'bg-raised-hover text-fg' : ''}`, className)}>
                <MoreHorizontal className="h-4 w-4" />
            </button>
            <Popover anchor={btn.current} open={open} onClose={() => setOpen(false)} align="end" minWidth={190}>
                {items.map((it, i) => it === 'divider' ? <div key={i} className="my-1 h-px bg-line" /> : (() => {
                    const cls = `flex h-8 w-full items-center gap-2 rounded-md px-2 text-left transition hover:bg-raised-hover disabled:pointer-events-none disabled:opacity-40 ${it.danger ? 'text-red-400' : 'text-fg-2 hover:text-fg'}`;
                    const body = <><span className="grid w-4 place-items-center text-fg-4 [&>svg]:h-3.5 [&>svg]:w-3.5">{it.icon}</span><span className="flex-1 truncate">{it.label}</span>{it.external && <ExternalLink className="h-3 w-3 text-fg-4" />}</>;
                    return it.href ? (
                        <a key={i} href={it.href} target={it.external ? '_blank' : undefined} rel={it.external ? 'noopener noreferrer' : undefined} onClick={(e) => { e.stopPropagation(); setOpen(false); }} className={cls} role="menuitem">{body}</a>
                    ) : (
                        <button key={i} type="button" role="menuitem" disabled={it.disabled} onClick={(e) => { e.stopPropagation(); setOpen(false); it.onClick?.(); }} className={cls}>{body}</button>
                    );
                })())}
            </Popover>
        </>
    );
}

export function Field({ label, hint, error, children, className = '' }: { label: string; hint?: ReactNode; error?: string; children: ReactNode; className?: string }) {
    return (
        <label className={twMerge(`block`, className)}>
            <span className="mb-1.5 block text-xs font-medium text-fg-2">{label}</span>
            {children}
            {error ? <span className="mt-1 block text-xs text-red-400">{error}</span> : hint ? <span className="mt-1 block text-xs text-fg-4">{hint}</span> : null}
        </label>
    );
}

export function Switch({ checked, onChange, label, disabled }: { checked: boolean; onChange: (v: boolean) => void; label: string; disabled?: boolean }) {
    return (
        <button type="button" role="switch" aria-checked={checked} aria-label={label} disabled={disabled} onClick={() => onChange(!checked)}
            className={`relative h-[18px] w-8 shrink-0 rounded-full transition disabled:opacity-50 ${checked ? 'bg-accent' : 'bg-gray-700'}`}>
            <span className={`absolute top-0.5 h-3.5 w-3.5 rounded-full bg-white shadow transition-all ${checked ? 'left-[16px]' : 'left-0.5'}`} />
        </button>
    );
}

type Tone = 'gray' | 'green' | 'amber' | 'red' | 'accent' | 'blue';
const DOT: Record<Tone, string> = {
    gray: 'bg-fg-4', green: 'bg-emerald-400', amber: 'bg-amber-400', red: 'bg-red-400', accent: 'bg-accent', blue: 'bg-sky-400',
};
/** Linear-style label: neutral chip, colour only in the dot. */
export function Badge({ tone = 'gray', children, dot }: { tone?: Tone; children: ReactNode; dot?: boolean }) {
    const showDot = dot ?? tone !== 'gray';
    return (
        <span className="inline-flex h-5 items-center gap-1.5 whitespace-nowrap rounded border border-line px-1.5 text-2xs font-medium text-fg-2">
            {showDot && <span className={`h-1.5 w-1.5 rounded-full ${DOT[tone]}`} />}
            {children}
        </span>
    );
}

export function Panel({ title, description, actions, children, className = '', padded = true }: { title?: ReactNode; description?: ReactNode; actions?: ReactNode; children: ReactNode; className?: string; padded?: boolean }) {
    return (
        <section className={twMerge(`rounded-xl border border-line bg-raised/50`, className)}>
            {(title || actions) && (
                <header className="flex min-h-11 items-center justify-between gap-3 border-b border-line px-4 py-2">
                    <div className="min-w-0">
                        {title && <h2 className="text-13 font-medium text-fg">{title}</h2>}
                        {description && <p className="text-xs text-fg-4">{description}</p>}
                    </div>
                    {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
                </header>
            )}
            <div className={padded ? 'p-4' : ''}>{children}</div>
        </section>
    );
}

/** Table with Linear row styling. Pass `<tr>`s as children; header cells as `head`. */
export function Table({ head, children, empty, loading }: { head: ReactNode[]; children: ReactNode; empty?: ReactNode; loading?: boolean }) {
    const rows = Array.isArray(children) ? children.flat().filter(Boolean) : children ? [children] : [];
    return (
        <div className="overflow-x-auto rounded-xl border border-line">
            <table className="w-full text-13">
                <thead>
                    <tr className="border-b border-line bg-raised/60 text-left">
                        {head.map((h, i) => <th key={i} className="h-9 whitespace-nowrap px-3 text-xs font-medium text-fg-3">{h}</th>)}
                    </tr>
                </thead>
                <tbody className="divide-y divide-line [&>tr:hover]:bg-raised/70 [&>tr>td]:px-3 [&>tr>td]:py-2.5">
                    {loading ? (
                        <tr><td colSpan={head.length} className="py-12 text-center text-fg-4"><Loader2 className="mx-auto h-4 w-4 animate-spin" /></td></tr>
                    ) : rows.length ? children : (
                        <tr><td colSpan={head.length} className="py-12 text-center text-fg-3">{empty ?? 'Nothing here yet.'}</td></tr>
                    )}
                </tbody>
            </table>
        </div>
    );
}

export function Pagination({ page, pages, total, onPage }: { page: number; pages: number; total?: number; onPage: (p: number) => void }) {
    if (pages <= 1) return total !== undefined ? <p className="mt-3 text-xs text-fg-4">{total.toLocaleString()} total</p> : null;
    return (
        <div className="mt-3 flex items-center justify-between text-xs text-fg-3">
            <span>{total !== undefined && `${total.toLocaleString()} total · `}Page {page} of {pages}</span>
            <div className="flex gap-1">
                <IconButton label="Previous page" disabled={page <= 1} onClick={() => onPage(page - 1)}><ChevronLeft className="h-4 w-4" /></IconButton>
                <IconButton label="Next page" disabled={page >= pages} onClick={() => onPage(page + 1)}><ChevronRight className="h-4 w-4" /></IconButton>
            </div>
        </div>
    );
}

export function EmptyState({ icon, title, children, action }: { icon?: ReactNode; title: string; children?: ReactNode; action?: ReactNode }) {
    return (
        <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-line px-6 py-14 text-center">
            {icon && <div className="mb-3 text-fg-4 [&>svg]:h-6 [&>svg]:w-6">{icon}</div>}
            <p className="text-13 font-medium text-fg">{title}</p>
            {children && <p className="mt-1 max-w-sm text-13 text-fg-3">{children}</p>}
            {action && <div className="mt-4">{action}</div>}
        </div>
    );
}

export function Spinner({ className = '' }: { className?: string }) {
    return <Loader2 className={twMerge(`h-4 w-4 animate-spin text-fg-3`, className)} />;
}

/** Modal dialog. Closes on Escape and backdrop click; focus moves into it. */
export function Dialog({ open, onClose, title, description, children, footer, wide }: { open: boolean; onClose: () => void; title: string; description?: ReactNode; children?: ReactNode; footer?: ReactNode; wide?: boolean }) {
    const ref = useRef<HTMLDivElement>(null);
    useEffect(() => {
        if (!open) return;
        const prev = document.activeElement as HTMLElement | null;
        requestAnimationFrame(() => (ref.current?.querySelector<HTMLElement>('input,textarea,select,button[data-autofocus]') ?? ref.current)?.focus());
        const esc = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
        document.addEventListener('keydown', esc);
        return () => { document.removeEventListener('keydown', esc); prev?.focus?.(); };
    }, [open, onClose]);
    if (!open || typeof document === 'undefined') return null;
    return createPortal(
        <div className="fixed inset-0 z-[90] flex items-start justify-center overflow-y-auto bg-black/60 px-4 py-[10vh]" onMouseDown={onClose}>
            <div ref={ref} tabIndex={-1} role="dialog" aria-modal aria-label={title} onMouseDown={(e) => e.stopPropagation()}
                className={`w-full ${wide ? 'max-w-2xl' : 'max-w-md'} rounded-2xl bg-raised shadow-pop outline-none`}>
                <header className="flex items-start justify-between gap-4 px-5 pt-4">
                    <div>
                        <h2 className="text-[15px] font-medium text-fg">{title}</h2>
                        {description && <p className="mt-1 text-13 text-fg-3">{description}</p>}
                    </div>
                    <IconButton label="Close" onClick={onClose} className="-mr-1.5"><X className="h-4 w-4" /></IconButton>
                </header>
                {children && <div className="px-5 py-4">{children}</div>}
                {footer && <footer className="flex justify-end gap-2 border-t border-line px-5 py-3">{footer}</footer>}
            </div>
        </div>,
        document.body,
    );
}

/** `const confirm = useConfirm(); if (await confirm({...})) ...` — replaces window.confirm. */
export function useConfirm() {
    const [state, setState] = useState<null | { title: string; body?: ReactNode; action: string; danger?: boolean; resolve: (v: boolean) => void }>(null);
    const ask = (o: { title: string; body?: ReactNode; action?: string; danger?: boolean }) =>
        new Promise<boolean>((resolve) => setState({ action: 'Confirm', ...o, resolve }));
    const close = (v: boolean) => { state?.resolve(v); setState(null); };
    const node = (
        <Dialog open={!!state} onClose={() => close(false)} title={state?.title ?? ''} description={state?.body}
            footer={<>
                <Button variant="ghost" onClick={() => close(false)}>Cancel</Button>
                <Button data-autofocus variant={state?.danger ? 'danger' : 'primary'} onClick={() => close(true)}>{state?.action}</Button>
            </>} />
    );
    return [ask, node] as const;
}

/** Slide-over panel from the right (user detail, room detail). */
export function Drawer({ open, onClose, title, children, actions }: { open: boolean; onClose: () => void; title: ReactNode; children: ReactNode; actions?: ReactNode }) {
    useEffect(() => {
        if (!open) return;
        const esc = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
        document.addEventListener('keydown', esc);
        return () => document.removeEventListener('keydown', esc);
    }, [open, onClose]);
    if (!open || typeof document === 'undefined') return null;
    return createPortal(
        <div className="fixed inset-0 z-[80] flex justify-end bg-black/40" onMouseDown={onClose}>
            <aside role="dialog" aria-modal onMouseDown={(e) => e.stopPropagation()} className="flex h-full w-full max-w-[520px] flex-col border-l border-line bg-panel shadow-pop">
                <header className="flex h-12 shrink-0 items-center gap-2 border-b border-line px-4">
                    <div className="min-w-0 flex-1 truncate text-13 font-medium text-fg">{title}</div>
                    {actions}
                    <IconButton label="Close" onClick={onClose}><X className="h-4 w-4" /></IconButton>
                </header>
                <div className="min-h-0 flex-1 overflow-y-auto p-5">{children}</div>
            </aside>
        </div>,
        document.body,
    );
}

export function Stat({ label, value, sub }: { label: ReactNode; value: ReactNode; sub?: ReactNode }) {
    return (
        <div className="rounded-xl border border-line bg-raised/50 px-4 py-3">
            <p className="text-xs text-fg-3">{label}</p>
            <p className="mt-1 text-xl font-semibold tabular-nums text-fg">{value}</p>
            {sub && <p className="mt-0.5 text-xs text-fg-4">{sub}</p>}
        </div>
    );
}

export const timeAgo = (d: string | Date | null | undefined) => {
    if (!d) return '—';
    const s = Math.round((Date.now() - new Date(d).getTime()) / 1000);
    if (s < 45) return 'just now';
    const m = Math.round(s / 60); if (m < 60) return `${m}m ago`;
    const h = Math.round(m / 60); if (h < 24) return `${h}h ago`;
    const days = Math.round(h / 24); if (days < 30) return `${days}d ago`;
    return new Date(d).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: days > 300 ? 'numeric' : undefined });
};

/** JSON fetch that throws the API's `error` message, for useQuery/useMutation. */
export async function api<T = unknown>(url: string, init?: RequestInit & { json?: unknown }): Promise<T> {
    const { json, ...rest } = init ?? {};
    const r = await fetch(url, {
        ...rest,
        headers: { ...(json !== undefined ? { 'Content-Type': 'application/json' } : {}), ...rest.headers },
        body: json !== undefined ? JSON.stringify(json) : rest.body,
    });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error((data as { error?: string }).error || `Request failed (${r.status})`);
    return data as T;
}
