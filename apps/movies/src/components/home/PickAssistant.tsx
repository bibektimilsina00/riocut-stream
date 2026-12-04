'use client';

import { useEffect, useRef, useState, type ComponentType } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import {
    ArrowLeft, Baby, Brain, CalendarClock, Clapperboard, Clock, CloudRain, Drama, Fingerprint, Gem, Ghost, Globe,
    Heart, HeartHandshake, History, Hourglass, Info, Laugh, Languages, Mountain, Play, Popcorn, RotateCcw, Rocket,
    Shuffle, Star, Timer, User, Users, UsersRound, WandSparkles, X, Zap,
} from 'lucide-react';
import { getImageUrl } from '@/lib/api/tmdb';
import type { MediaItem } from '@/lib/api/tmdb';
import { genreName, tmdb, titleOf, yearOf } from './tmdb';

type Params = Record<string, string | number>;
type Icon = ComponentType<{ className?: string }>;
interface Option { label: string; icon: Icon; params: Params }
interface Question { ask: string; hint: string; icon: Icon; options: Option[] }

// ponytail: rule-based picker — each answer adds TMDB discover filters. Swap in an LLM later if free-text chat is wanted.
const QUESTIONS: Question[] = [
    {
        ask: 'What are you in the mood for?', hint: 'Pick the feeling you want tonight', icon: Drama, options: [
            { label: 'A good laugh', icon: Laugh, params: { with_genres: '35' } },
            { label: 'Edge of my seat', icon: Zap, params: { with_genres: '53|28' } },
            { label: 'Something scary', icon: Ghost, params: { with_genres: '27' } },
            { label: 'Feel-good', icon: Heart, params: { with_genres: '10749|10751' } },
            { label: 'Make me think', icon: Brain, params: { with_genres: '878|9648' } },
            { label: 'A good cry', icon: CloudRain, params: { with_genres: '18' } },
            { label: 'Epic adventure', icon: Mountain, params: { with_genres: '12|14' } },
            { label: 'Crime & mystery', icon: Fingerprint, params: { with_genres: '80|9648' } },
        ],
    },
    {
        ask: 'Who are you watching with?', hint: "We'll keep it right for the room", icon: Users, options: [
            { label: 'Just me', icon: User, params: {} },
            { label: 'My partner', icon: HeartHandshake, params: {} },
            { label: 'Friends', icon: UsersRound, params: {} },
            { label: 'Family & kids', icon: Baby, params: { certification_country: 'US', 'certification.lte': 'PG-13', without_genres: '27' } },
        ],
    },
    {
        ask: 'New or classic?', hint: 'When should it be from?', icon: CalendarClock, options: [
            { label: 'Brand new', icon: Rocket, params: { 'primary_release_date.gte': '2022-01-01' } },
            { label: 'The 2010s', icon: Clapperboard, params: { 'primary_release_date.gte': '2010-01-01', 'primary_release_date.lte': '2019-12-31' } },
            { label: 'The 2000s', icon: Popcorn, params: { 'primary_release_date.gte': '2000-01-01', 'primary_release_date.lte': '2009-12-31' } },
            { label: 'Classics', icon: History, params: { 'primary_release_date.lte': '1999-12-31' } },
            { label: "Don't mind", icon: Gem, params: {} },
        ],
    },
    {
        ask: 'How much time do you have?', hint: 'Runtime, roughly', icon: Clock, options: [
            { label: 'Under 1h 40m', icon: Timer, params: { 'with_runtime.lte': 100 } },
            { label: 'About 2 hours', icon: Clock, params: { 'with_runtime.gte': 90, 'with_runtime.lte': 140 } },
            { label: 'Long is fine', icon: Hourglass, params: {} },
        ],
    },
    {
        ask: 'Any language preference?', hint: 'Original language of the film', icon: Languages, options: [
            { label: 'English', icon: Globe, params: { with_original_language: 'en' } },
            { label: 'Indian', icon: Globe, params: { with_original_language: 'hi|ta|te|ml|kn' } },
            { label: 'Korean', icon: Globe, params: { with_original_language: 'ko' } },
            { label: 'Japanese', icon: Globe, params: { with_original_language: 'ja' } },
            { label: 'Any language', icon: Languages, params: {} },
        ],
    },
];

const PICKS = 3;

/** The first question's answers, for the home page's mood tiles. */
export const MOODS = QUESTIONS[0].options;

function shuffle<T>(a: T[]) {
    return a.map((v) => [Math.random(), v] as const).sort((x, y) => x[0] - y[0]).map(([, v]) => v);
}

/** Two pages of well-rated matches, shuffled; loosens the filters if nothing matches. */
async function findMovies(answers: Params[]): Promise<MediaItem[]> {
    const base: Params = { sort_by: 'popularity.desc', 'vote_average.gte': 6.5, 'vote_count.gte': 300 };
    for (const a of [answers, answers.slice(0, 1), []]) { // all answers → mood only → anything good
        const params = Object.assign({}, base, ...a);
        const pages = await Promise.all([1, 2].map((page) => tmdb<{ results: MediaItem[] }>('discover/movie', { ...params, page })));
        const list = pages.flatMap((p) => p.results).filter((m) => m.poster_path && m.backdrop_path);
        if (list.length) return shuffle(list);
    }
    return [];
}

function TopPick({ m, onClose }: { m: MediaItem; onClose: () => void }) {
    return (
        <div className="group/top relative overflow-hidden rounded-2xl ring-1 ring-white/10">
            <div className="relative aspect-video">
                <Image src={getImageUrl(m.backdrop_path, 'w780')} alt="" fill sizes="400px" className="object-cover transition duration-700 group-hover/top:scale-105" />
                <div className="absolute inset-0 bg-gradient-to-t from-neutral-950 via-neutral-950/40 to-transparent" />
                <span className="absolute left-3 top-3 flex items-center gap-1 rounded-full bg-teal-400 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wide text-black">
                    <WandSparkles className="h-3 w-3" /> Top pick
                </span>
            </div>
            <div className="relative -mt-14 space-y-2 p-4">
                <p className="text-lg font-bold leading-tight">{titleOf(m)}</p>
                <p className="flex items-center gap-2 text-xs text-white/60">
                    <span className="flex items-center gap-1 text-white"><Star className="h-3.5 w-3.5 fill-yellow-400 text-yellow-400" />{m.vote_average.toFixed(1)}</span>
                    <span>·</span>{yearOf(m)}
                    {genreName(m.genre_ids?.[0]) && <><span>·</span>{genreName(m.genre_ids?.[0])}</>}
                </p>
                <p className="line-clamp-2 text-xs leading-relaxed text-white/60">{m.overview}</p>
                <div className="flex gap-2 pt-1">
                    <Link href={`/movie/${m.id}/watch`} onClick={onClose} className="flex flex-1 items-center justify-center gap-2 rounded-full bg-white py-2.5 text-sm font-semibold text-black transition hover:bg-white/85">
                        <Play className="h-4 w-4 fill-black" /> Watch now
                    </Link>
                    <Link href={`/movie/${m.id}`} onClick={onClose} aria-label="Details" className="grid h-10 w-10 place-items-center rounded-full bg-white/10 transition hover:bg-white/20">
                        <Info className="h-4 w-4" />
                    </Link>
                </div>
            </div>
        </div>
    );
}

function SmallPick({ m, onClose }: { m: MediaItem; onClose: () => void }) {
    return (
        <Link href={`/movie/${m.id}`} onClick={onClose} className="group/sm flex items-center gap-3 rounded-2xl bg-white/[0.04] p-2 ring-1 ring-white/5 transition hover:bg-white/10">
            <span className="relative aspect-[2/3] w-12 shrink-0 overflow-hidden rounded-lg">
                <Image src={getImageUrl(m.poster_path, 'w185')} alt="" fill sizes="48px" className="object-cover" />
            </span>
            <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold">{titleOf(m)}</span>
                <span className="flex items-center gap-2 text-xs text-white/55">
                    <span className="flex items-center gap-1"><Star className="h-3 w-3 fill-yellow-400 text-yellow-400" />{m.vote_average.toFixed(1)}</span>
                    {yearOf(m)}
                </span>
            </span>
            <Play className="mr-2 h-4 w-4 text-white/40 transition group-hover/sm:text-teal-300" />
        </Link>
    );
}

/** `mood`: index into MOODS to start with that answered (from the home mood tiles); null starts fresh. */
export default function PickAssistant({ open, onClose, mood = null }: { open: boolean; onClose: () => void; mood?: number | null }) {
    const [answers, setAnswers] = useState<{ q: number; o: Option }[]>([]);
    const [pool, setPool] = useState<MediaItem[] | null>(null);
    const [offset, setOffset] = useState(0);
    const [loading, setLoading] = useState(false);
    const [failed, setFailed] = useState(false);
    const body = useRef<HTMLDivElement>(null);

    // Each time it opens, start from the tile that was tapped (or from scratch).
    useEffect(() => {
        if (!open) return;
        setPool(null); setOffset(0); setFailed(false);
        setAnswers(mood == null ? [] : [{ q: 0, o: MOODS[mood] }]);
    }, [open, mood]);

    const step = answers.length;
    const q = QUESTIONS[step];
    const done = step >= QUESTIONS.length;

    useEffect(() => { body.current?.scrollTo({ top: 0, behavior: 'smooth' }); }, [step, offset]);
    useEffect(() => {
        if (!open) return;
        const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [open, onClose]);

    const answer = async (o: Option) => {
        const next = [...answers, { q: step, o }];
        setAnswers(next);
        if (next.length < QUESTIONS.length) return;
        setLoading(true);
        setFailed(false);
        try {
            setPool(await findMovies(next.map((a) => a.o.params)));
            setOffset(0);
        } catch {
            setFailed(true);
        } finally {
            setLoading(false);
        }
    };
    const back = () => { setAnswers((a) => a.slice(0, -1)); setPool(null); };
    const restart = () => { setAnswers([]); setPool(null); setOffset(0); setFailed(false); };

    const picks = pool?.slice(offset, offset + PICKS) ?? [];

    return (
        <div
            role="dialog"
            aria-label="Movie picker"
            aria-hidden={!open}
            inert={!open}
            className={`fixed inset-x-3 bottom-24 z-50 flex max-h-[min(640px,calc(100vh-8rem))] origin-bottom-right flex-col overflow-hidden rounded-[28px] border border-white/10 bg-neutral-950/90 text-white shadow-[0_30px_80px_-20px_rgba(0,0,0,0.8),0_0_0_1px_rgba(45,212,191,0.08)] backdrop-blur-2xl transition duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] sm:inset-x-auto sm:right-6 sm:w-[420px] ${open ? 'scale-100 opacity-100' : 'pointer-events-none translate-y-3 scale-95 opacity-0'}`}
        >
            {/* Theme glow */}
            <div aria-hidden className="pointer-events-none absolute -top-24 left-1/2 h-48 w-72 -translate-x-1/2 rounded-full bg-teal-500/25 blur-3xl" />

            <header className="relative flex items-center gap-3 px-5 pb-3 pt-5">
                <span className="relative grid h-11 w-11 place-items-center rounded-2xl bg-gradient-to-br from-teal-300 via-teal-500 to-cyan-600 shadow-lg shadow-teal-500/30">
                    <WandSparkles className="h-5 w-5 text-black" />
                </span>
                <div className="flex-1">
                    <p className="font-semibold leading-tight">Riocut Picks</p>
                    <p className="text-xs text-white/50">Your movie matchmaker</p>
                </div>
                {step > 0 && (
                    <button onClick={restart} aria-label="Start over" title="Start over" className="grid h-9 w-9 place-items-center rounded-full text-white/60 transition hover:bg-white/10 hover:text-white">
                        <RotateCcw className="h-4 w-4" />
                    </button>
                )}
                <button onClick={onClose} aria-label="Close" className="grid h-9 w-9 place-items-center rounded-full text-white/60 transition hover:bg-white/10 hover:text-white">
                    <X className="h-5 w-5" />
                </button>
            </header>

            {/* Progress */}
            <div className="relative flex gap-1.5 px-5 pb-4">
                {QUESTIONS.map((_, i) => (
                    <span key={i} className="h-1 flex-1 overflow-hidden rounded-full bg-white/10">
                        <span className={`block h-full rounded-full bg-gradient-to-r from-teal-300 to-cyan-400 transition-all duration-500 ${i < step ? 'w-full' : 'w-0'}`} />
                    </span>
                ))}
            </div>

            <div ref={body} className="relative flex-1 overflow-y-auto px-5 pb-5 [scrollbar-width:thin]">
                {/* What you've chosen so far */}
                {answers.length > 0 && (
                    <div className="mb-4 flex flex-wrap gap-1.5">
                        {answers.map(({ o }, i) => (
                            <span key={i} className="flex items-center gap-1.5 rounded-full bg-teal-400/10 px-2.5 py-1 text-xs text-teal-200 ring-1 ring-teal-400/20">
                                <o.icon className="h-3 w-3" />{o.label}
                            </span>
                        ))}
                    </div>
                )}

                {q && (
                    <div key={step} className="animate-[pick-in_0.35s_ease-out]">
                        <div className="mb-4 flex items-start gap-3">
                            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-white/[0.06] ring-1 ring-white/10">
                                <q.icon className="h-4 w-4 text-teal-300" />
                            </span>
                            <div>
                                <p className="text-lg font-semibold leading-snug">{q.ask}</p>
                                <p className="text-xs text-white/45">{q.hint}</p>
                            </div>
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                            {q.options.map((o, i) => (
                                <button
                                    key={o.label}
                                    onClick={() => answer(o)}
                                    style={{ animationDelay: `${i * 35}ms` }}
                                    className="group/opt flex animate-[pick-in_0.35s_ease-out_both] items-center gap-2.5 rounded-2xl bg-white/[0.04] p-3 text-left text-sm font-medium ring-1 ring-white/10 transition hover:bg-teal-400/10 hover:ring-teal-400/40 active:scale-[0.97]"
                                >
                                    <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-white/[0.06] transition group-hover/opt:bg-teal-400 group-hover/opt:text-black">
                                        <o.icon className="h-4 w-4" />
                                    </span>
                                    {o.label}
                                </button>
                            ))}
                        </div>
                        {step > 0 && (
                            <button onClick={back} className="mt-4 flex items-center gap-1.5 text-xs text-white/50 transition hover:text-white">
                                <ArrowLeft className="h-3.5 w-3.5" /> Back
                            </button>
                        )}
                    </div>
                )}

                {done && loading && (
                    <div className="flex flex-col items-center gap-3 py-12 text-sm text-white/60">
                        <span className="flex gap-1.5">
                            {[0, 1, 2].map((i) => <span key={i} className="h-2 w-2 animate-bounce rounded-full bg-teal-300" style={{ animationDelay: `${i * 120}ms` }} />)}
                        </span>
                        Finding your movie…
                    </div>
                )}

                {done && !loading && (failed || pool?.length === 0) && (
                    <div className="py-10 text-center text-sm text-white/60">
                        {failed ? "Couldn't reach the movie database. Try again." : 'No match for that combination.'}
                        <button onClick={restart} className="mx-auto mt-4 flex items-center gap-2 rounded-full bg-white px-4 py-2 font-semibold text-black"><RotateCcw className="h-4 w-4" />Try again</button>
                    </div>
                )}

                {done && !loading && picks.length > 0 && (
                    <div key={offset} className="animate-[pick-in_0.4s_ease-out] space-y-2.5">
                        <p className="mb-1 text-sm text-white/60">Based on your answers, you&apos;ll like:</p>
                        <TopPick m={picks[0]} onClose={onClose} />
                        {picks.slice(1).map((m) => <SmallPick key={m.id} m={m} onClose={onClose} />)}
                        {pool!.length > PICKS && (
                            <button
                                onClick={() => setOffset((o) => (o + PICKS >= pool!.length ? 0 : o + PICKS))}
                                className="mt-2 flex w-full items-center justify-center gap-2 rounded-full py-2.5 text-sm font-medium text-teal-200 ring-1 ring-teal-400/30 transition hover:bg-teal-400/10"
                            >
                                <Shuffle className="h-4 w-4" /> Show me 3 more
                            </button>
                        )}
                    </div>
                )}
            </div>
            <style>{'@keyframes pick-in{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}'}</style>
        </div>
    );
}
