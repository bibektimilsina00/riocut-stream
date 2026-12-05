'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import { toast } from 'react-toastify';
import { ArrowLeft, ChevronDown, ExternalLink, Film, Loader2, Search, X } from 'lucide-react';
import RichTextEditor from '@/components/RichTextEditor';
import { Badge, Button, Field, IconButton, Input, Select, Textarea, api, timeAgo, useConfirm } from '@/components/ui';

export type Post = {
    id?: string; title: string; slug: string; excerpt: string; content: string; category: string; tags: string[];
    featuredImage: string | null; status: string; publishedAt: string | null; updatedAt?: string;
    metaTitle: string | null; metaDescription: string | null; keywords: string[]; ogImage: string | null; canonicalUrl: string | null; robotsMeta: string;
    mediaId: number | null; mediaType: string | null; mediaTitle: string | null; mediaPosterPath: string | null; mediaReleaseDate?: string | null;
    viewCount?: number; _count?: { comments: number; likes: number };
};

export const EMPTY_POST: Post = {
    title: '', slug: '', excerpt: '', content: '', category: 'review', tags: [], featuredImage: null, status: 'draft', publishedAt: null,
    metaTitle: null, metaDescription: null, keywords: [], ogImage: null, canonicalUrl: null, robotsMeta: 'index,follow',
    mediaId: null, mediaType: null, mediaTitle: null, mediaPosterPath: null,
};

const BLOG = process.env.NODE_ENV === 'production' ? 'https://blog.riocut.com' : 'http://localhost:4444';
const CATEGORIES = [['review', 'Review'], ['news', 'News'], ['guide', 'Guide'], ['analysis', 'Analysis']];
const EDITABLE: (keyof Post)[] = ['title', 'slug', 'excerpt', 'content', 'category', 'tags', 'featuredImage', 'metaTitle', 'metaDescription', 'keywords', 'ogImage', 'canonicalUrl', 'robotsMeta', 'mediaId', 'mediaType', 'publishedAt'];
const toLocal = (d: string | null) => (d ? new Date(new Date(d).getTime() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 16) : '');

export default function PostEditor({ initial }: { initial: Post }) {
    const router = useRouter();
    const qc = useQueryClient();
    const [confirm, confirmNode] = useConfirm();
    const [post, setPost] = useState<Post>(initial);
    const [saved, setSaved] = useState<Post>(initial);
    const [saving, setSaving] = useState<null | 'save' | 'publish' | 'unpublish' | 'auto'>(null);
    const [slugTouched, setSlugTouched] = useState(!!initial.id);
    const [seoOpen, setSeoOpen] = useState(false);
    const [lastSaved, setLastSaved] = useState<string | null>(initial.updatedAt ?? null);

    const dirty = EDITABLE.some((k) => JSON.stringify(post[k] ?? null) !== JSON.stringify(saved[k] ?? null));
    const set = (patch: Partial<Post>) => setPost((p) => ({ ...p, ...patch }));

    const payload = (p: Post) => Object.fromEntries(EDITABLE.map((k) => [k, k === 'publishedAt' ? (p.publishedAt ? new Date(p.publishedAt).toISOString() : null) : p[k]]));

    const save = useCallback(async (mode: 'save' | 'publish' | 'unpublish' | 'auto', force = false) => {
        if (!post.title.trim()) { if (mode !== 'auto') toast.error('Add a title first'); return; }
        setSaving(mode);
        try {
            const body = { ...payload(post), ...(mode === 'publish' && { status: 'published' }), ...(mode === 'unpublish' && { status: 'draft' }), ...(mode === 'auto' && { autosave: true }), baseUpdatedAt: saved.updatedAt, force };
            if (!post.id) {
                const created = await api<{ id: string }>('/api/admin/blog', { method: 'POST', json: { ...body, status: mode === 'publish' ? 'published' : 'draft' } });
                setSaved(post); // avoid the leave-page warning while we navigate
                qc.invalidateQueries({ queryKey: ['admin', 'blog'] });
                toast.success(mode === 'publish' ? 'Published' : 'Draft saved');
                router.replace(`/admin/blog/${created.id}`);
                return;
            }
            const r = await api<{ slug: string; status: string; publishedAt: string | null; updatedAt: string }>(`/api/admin/blog/${post.id}`, { method: 'PATCH', json: body });
            const next = { ...post, slug: r.slug, status: r.status, publishedAt: r.publishedAt, updatedAt: r.updatedAt };
            setPost((p) => ({ ...p, slug: r.slug, status: r.status, publishedAt: r.publishedAt, updatedAt: r.updatedAt }));
            setSaved(next);
            setLastSaved(r.updatedAt);
            qc.invalidateQueries({ queryKey: ['admin', 'blog'] });
            if (mode !== 'auto') toast.success(mode === 'publish' ? 'Published' : mode === 'unpublish' ? 'Moved back to drafts' : 'Saved');
        } catch (e) {
            const msg = (e as Error).message;
            if (mode === 'auto') return; // stay quiet; the "Unsaved changes" label tells the story
            if (/changed elsewhere/.test(msg) && (await confirm({ title: 'Post changed elsewhere', body: msg, action: 'Save anyway', danger: true }))) return save(mode, true);
            toast.error(msg);
        } finally {
            setSaving(null);
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [post, saved]);

    // Autosave drafts 20 s after the last change (published posts only save on purpose).
    const saveRef = useRef(save);
    saveRef.current = save;
    useEffect(() => {
        if (!dirty || !post.id || post.status !== 'draft') return;
        const t = setTimeout(() => saveRef.current('auto'), 20_000);
        return () => clearTimeout(t);
    }, [post, dirty]);

    // ⌘S saves; warn before leaving with unsaved changes.
    useEffect(() => {
        const key = (e: KeyboardEvent) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') { e.preventDefault(); saveRef.current('save'); } };
        const leave = (e: BeforeUnloadEvent) => { if (dirty) { e.preventDefault(); e.returnValue = ''; } };
        window.addEventListener('keydown', key);
        window.addEventListener('beforeunload', leave);
        return () => { window.removeEventListener('keydown', key); window.removeEventListener('beforeunload', leave); };
    }, [dirty]);

    const del = async () => {
        if (!post.id || !(await confirm({ title: `Delete “${post.title}”?`, body: 'The post, its comments and likes are deleted for good.', action: 'Delete post', danger: true }))) return;
        try { await api(`/api/admin/blog/${post.id}`, { method: 'DELETE' }); setSaved(post); toast.success('Post deleted'); qc.invalidateQueries({ queryKey: ['admin', 'blog'] }); router.push('/admin/blog'); }
        catch (e) { toast.error((e as Error).message); }
    };

    const published = post.status === 'published';
    const status = saving === 'auto' ? 'Saving…' : dirty ? 'Unsaved changes' : lastSaved ? `Saved ${timeAgo(lastSaved)}` : 'Not saved yet';

    return (
        <div className="-mx-4 -my-6 md:-mx-8">
            {confirmNode}
            <div className="sticky top-0 z-10 flex flex-wrap items-center gap-2 border-b border-line bg-panel/95 px-4 py-2.5 backdrop-blur md:px-8">
                <Link href="/admin/blog" className="flex items-center gap-1.5 text-13 text-fg-3 hover:text-fg"><ArrowLeft className="h-3.5 w-3.5" /> Blog</Link>
                <span className="text-fg-4">/</span>
                <span className="max-w-[40ch] truncate text-13 text-fg-2">{post.title || 'Untitled'}</span>
                {published ? <Badge tone="green" dot>Published</Badge> : <Badge>Draft</Badge>}
                <span className={`text-xs ${dirty ? 'text-amber-300' : 'text-fg-4'}`}>{status}</span>
                <div className="ml-auto flex items-center gap-2">
                    {published && post.slug && <a href={`${BLOG}/blog/${saved.slug}`} target="_blank" rel="noopener noreferrer" className="flex h-8 items-center gap-1 px-2 text-13 text-fg-3 hover:text-fg">View <ExternalLink className="h-3 w-3" /></a>}
                    {published ? (
                        <>
                            <Button variant="ghost" loading={saving === 'unpublish'} onClick={() => save('unpublish')}>Unpublish</Button>
                            <Button variant="primary" loading={saving === 'save'} disabled={!dirty} onClick={() => save('save')}>Update</Button>
                        </>
                    ) : (
                        <>
                            <Button loading={saving === 'save'} disabled={!!post.id && !dirty} onClick={() => save('save')}>Save draft</Button>
                            <Button variant="primary" loading={saving === 'publish'} onClick={() => save('publish')}>Publish</Button>
                        </>
                    )}
                </div>
            </div>

            <div className="grid gap-8 px-4 py-6 md:px-8 lg:grid-cols-[minmax(0,1fr)_280px]">
                <div className="min-w-0 space-y-4">
                    <textarea
                        value={post.title}
                        onChange={(e) => set({ title: e.target.value.replace(/\n/g, ''), ...(!slugTouched && { slug: '' }) })}
                        placeholder="Post title"
                        rows={1}
                        aria-label="Title"
                        className="w-full resize-none bg-transparent text-[28px] font-semibold leading-tight tracking-tight text-fg placeholder-fg-4 outline-none [field-sizing:content]"
                    />
                    <Textarea value={post.excerpt} onChange={(e) => set({ excerpt: e.target.value })} rows={2} maxLength={300}
                        placeholder="Short summary shown in lists and search results (written for you from the post if left empty)" aria-label="Excerpt" className="border-transparent bg-transparent px-0 text-[15px] text-fg-2 focus:border-transparent focus:ring-0" />
                    <RichTextEditor value={post.content} onChange={(content) => set({ content })} placeholder="Write your post…" onSave={() => save('save')} />

                    <section className="rounded-xl border border-line">
                        <button type="button" onClick={() => setSeoOpen((o) => !o)} aria-expanded={seoOpen} className="flex w-full items-center gap-2 px-4 py-3 text-left">
                            <span className="text-13 font-medium text-fg">Search & social</span>
                            <span className="text-xs text-fg-4">How the post looks on Google and when shared</span>
                            <ChevronDown className={`ml-auto h-4 w-4 text-fg-4 transition ${seoOpen ? 'rotate-180' : ''}`} />
                        </button>
                        {seoOpen && (
                            <div className="space-y-4 border-t border-line p-4">
                                <SearchPreview post={post} />
                                <div className="grid gap-4 sm:grid-cols-2">
                                    <Field label="SEO title" hint={`${(post.metaTitle ?? '').length}/60 · defaults to the post title`} className="sm:col-span-2">
                                        <Input value={post.metaTitle ?? ''} maxLength={70} onChange={(e) => set({ metaTitle: e.target.value || null })} placeholder={post.title} />
                                    </Field>
                                    <Field label="SEO description" hint={`${(post.metaDescription ?? '').length}/160 · defaults to the excerpt`} className="sm:col-span-2">
                                        <Textarea rows={2} maxLength={170} value={post.metaDescription ?? ''} onChange={(e) => set({ metaDescription: e.target.value || null })} placeholder={post.excerpt} />
                                    </Field>
                                    <Field label="Keywords" hint="Comma separated"><Input value={post.keywords.join(', ')} onChange={(e) => set({ keywords: e.target.value.split(',').map((x) => x.trimStart()) })} /></Field>
                                    <Field label="Search engines">
                                        <Select value={post.robotsMeta} onChange={(e) => set({ robotsMeta: e.target.value })}>
                                            <option value="index,follow">Show in search results</option>
                                            <option value="noindex,follow">Hide from search results</option>
                                            <option value="index,nofollow">Show, don’t follow links</option>
                                            <option value="noindex,nofollow">Hide, don’t follow links</option>
                                        </Select>
                                    </Field>
                                    <Field label="Social image" hint="https:// · defaults to the featured image"><Input value={post.ogImage ?? ''} onChange={(e) => set({ ogImage: e.target.value || null })} placeholder="https://" /></Field>
                                    <Field label="Canonical URL" hint="Only if this post first appeared elsewhere"><Input value={post.canonicalUrl ?? ''} onChange={(e) => set({ canonicalUrl: e.target.value || null })} placeholder="https://" /></Field>
                                </div>
                            </div>
                        )}
                    </section>
                </div>

                <aside className="space-y-5 lg:sticky lg:top-16 lg:self-start">
                    <Prop label="Category">
                        <Select value={post.category} onChange={(e) => set({ category: e.target.value })}>{CATEGORIES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</Select>
                    </Prop>
                    <Prop label="About">
                        <MediaPicker post={post} onChange={(m) => set(m)} />
                    </Prop>
                    <Prop label="Featured image">
                        <Input value={post.featuredImage ?? ''} onChange={(e) => set({ featuredImage: e.target.value || null })} placeholder="https://" />
                        {(post.featuredImage || post.mediaPosterPath) && (
                            <img src={post.featuredImage || `https://image.tmdb.org/t/p/w500${post.mediaPosterPath}`} alt="" className="mt-2 aspect-video w-full rounded-md border border-line object-cover" />
                        )}
                        {!post.featuredImage && post.mediaPosterPath && <p className="mt-1 text-2xs text-fg-4">Using the linked title’s artwork</p>}
                    </Prop>
                    <Prop label="Tags">
                        <Input value={post.tags.join(', ')} onChange={(e) => set({ tags: e.target.value.split(',').map((x) => x.trimStart()) })} placeholder="action, nolan" />
                    </Prop>
                    <Prop label="URL">
                        <div className="flex items-center rounded-md border border-line bg-canvas pl-2.5 text-13 focus-within:border-accent/70">
                            <span className="shrink-0 text-fg-4">/blog/</span>
                            <input value={post.slug} onChange={(e) => { setSlugTouched(true); set({ slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '-') }); }}
                                placeholder="from the title" aria-label="Slug" className="h-8 min-w-0 flex-1 bg-transparent pr-2 text-fg outline-none" />
                        </div>
                    </Prop>
                    {published && (
                        <Prop label="Publish date">
                            <Input type="datetime-local" value={toLocal(post.publishedAt)} onChange={(e) => set({ publishedAt: e.target.value ? new Date(e.target.value).toISOString() : null })} />
                        </Prop>
                    )}
                    {post.id && (
                        <div className="space-y-1 border-t border-line pt-4 text-xs text-fg-4">
                            {typeof post.viewCount === 'number' && <p>{post.viewCount.toLocaleString()} views · {post._count?.likes ?? 0} likes · {post._count?.comments ?? 0} comments</p>}
                            <button onClick={del} className="text-fg-4 hover:text-red-400">Delete post</button>
                        </div>
                    )}
                </aside>
            </div>
        </div>
    );
}

function Prop({ label, children }: { label: string; children: React.ReactNode }) {
    return <div><p className="mb-1.5 text-xs text-fg-3">{label}</p>{children}</div>;
}

function SearchPreview({ post }: { post: Post }) {
    const title = post.metaTitle || post.title || 'Post title';
    const desc = post.metaDescription || post.excerpt || 'The excerpt appears here.';
    return (
        <div className="rounded-lg bg-canvas p-3">
            <p className="text-xs text-fg-4">blog.riocut.com › blog › {post.slug || 'post-url'}</p>
            <p className="mt-0.5 truncate text-[15px] text-[#8ab4f8]">{title} | Riocut Blog</p>
            <p className="line-clamp-2 text-13 text-fg-3">{desc}</p>
        </div>
    );
}

type Hit = { id: number; type: string; title: string; poster: string | null; year: string };

function MediaPicker({ post, onChange }: { post: Post; onChange: (m: Partial<Post>) => void }) {
    const [q, setQ] = useState('');
    const [hits, setHits] = useState<Hit[]>([]);
    const [busy, setBusy] = useState(false);
    const [err, setErr] = useState('');
    useEffect(() => {
        if (q.trim().length < 2) { setHits([]); setErr(''); return; }
        const ctl = new AbortController();
        const t = setTimeout(async () => {
            setBusy(true);
            try { setHits((await api<{ results: Hit[] }>(`/api/admin/tmdb/search?q=${encodeURIComponent(q)}`, { signal: ctl.signal })).results); setErr(''); }
            catch (e) { if ((e as Error).name !== 'AbortError') setErr((e as Error).message); }
            finally { setBusy(false); }
        }, 300);
        return () => { clearTimeout(t); ctl.abort(); };
    }, [q]);

    if (post.mediaId) {
        return (
            <div className="flex items-center gap-2.5 rounded-md border border-line bg-canvas p-2">
                {post.mediaPosterPath ? <img src={`https://image.tmdb.org/t/p/w92${post.mediaPosterPath}`} alt="" className="h-12 w-8 rounded object-cover" /> : <Film className="h-4 w-4 text-fg-4" />}
                <div className="min-w-0 flex-1">
                    <p className="truncate text-13 text-fg">{post.mediaTitle ?? `TMDB ${post.mediaId}`}</p>
                    <p className="text-2xs uppercase text-fg-4">{post.mediaType}{post.mediaReleaseDate ? ` · ${post.mediaReleaseDate.slice(0, 4)}` : ''}</p>
                </div>
                <IconButton label="Remove linked title" onClick={() => onChange({ mediaId: null, mediaType: null, mediaTitle: null, mediaPosterPath: null })}><X className="h-3.5 w-3.5" /></IconButton>
            </div>
        );
    }
    return (
        <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-fg-4" />
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Link a movie or show" className="pl-8" aria-label="Search TMDB" />
            {busy && <Loader2 className="absolute right-2.5 top-2 h-3.5 w-3.5 animate-spin text-fg-4" />}
            {err && <p className="mt-1 text-xs text-red-400">{err}</p>}
            {hits.length > 0 && (
                <ul className="absolute z-20 mt-1 w-full overflow-hidden rounded-lg bg-raised p-1 shadow-pop">
                    {hits.map((h) => (
                        <li key={`${h.type}${h.id}`}>
                            <button type="button" onClick={() => { onChange({ mediaId: h.id, mediaType: h.type, mediaTitle: h.title, mediaPosterPath: h.poster, mediaReleaseDate: h.year }); setQ(''); setHits([]); }}
                                className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-13 hover:bg-raised-hover">
                                {h.poster ? <img src={`https://image.tmdb.org/t/p/w92${h.poster}`} alt="" className="h-9 w-6 rounded object-cover" /> : <span className="h-9 w-6 rounded bg-canvas" />}
                                <span className="min-w-0 flex-1 truncate text-fg-2">{h.title}</span>
                                <span className="text-2xs uppercase text-fg-4">{h.type} {h.year}</span>
                            </button>
                        </li>
                    ))}
                </ul>
            )}
        </div>
    );
}
