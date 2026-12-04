'use client';

import { ArrowRight, WandSparkles } from 'lucide-react';
import { MOODS } from './PickAssistant';

// One accent per mood, in MOODS order: laugh, thrill, scary, feel-good, think, cry, epic, crime.
const ACCENTS = ['#facc15', '#f97316', '#a855f7', '#f472b6', '#38bdf8', '#60a5fa', '#34d399', '#94a3b8'];

/**
 * "What are you in the mood for?" — Riocut Picks as a native home row. A tile opens the picker with
 * that mood already answered; the last tile starts it from the first question.
 */
export default function MoodStrip({ onPick }: { onPick: (mood: number | null) => void }) {
    return (
        <section>
            <div className="mb-5 flex items-end justify-between gap-4 px-6 md:px-14">
                <div>
                    <h2 className="text-xl font-semibold text-white md:text-2xl">What are you in the mood for?</h2>
                    <p className="mt-1 text-sm text-white/55">Pick a feeling and Riocut Picks finds the movie.</p>
                </div>
            </div>
            <div className="flex snap-x gap-4 overflow-x-auto scroll-px-6 px-6 py-2 [scrollbar-width:none] md:scroll-px-14 md:px-14 [&::-webkit-scrollbar]:hidden">
                {MOODS.map((m, i) => (
                    <button
                        key={m.label}
                        onClick={() => onPick(i)}
                        style={{ ['--accent' as string]: ACCENTS[i] }}
                        className="group/mood relative flex h-28 w-40 shrink-0 snap-start flex-col justify-between overflow-hidden rounded-2xl border border-white/10 bg-white/[0.05] p-4 text-left backdrop-blur-md transition duration-300 hover:-translate-y-1 hover:border-[color:var(--accent)]/50 hover:bg-white/[0.09] active:scale-[0.97] md:w-44"
                    >
                        {/* accent glow, brighter on hover */}
                        <span aria-hidden className="pointer-events-none absolute -right-8 -top-8 h-24 w-24 rounded-full bg-[var(--accent)] opacity-20 blur-2xl transition-opacity duration-300 group-hover/mood:opacity-40" />
                        <span className="relative grid h-10 w-10 place-items-center rounded-xl bg-white/[0.07] text-[color:var(--accent)] ring-1 ring-white/10 transition duration-300 group-hover/mood:scale-110">
                            <m.icon className="h-5 w-5" />
                        </span>
                        <span className="relative text-[15px] font-semibold text-white">{m.label}</span>
                    </button>
                ))}
                <button
                    onClick={() => onPick(null)}
                    className="group/mood relative flex h-28 w-48 shrink-0 snap-start flex-col justify-between overflow-hidden rounded-2xl bg-gradient-to-br from-teal-300 via-teal-400 to-cyan-500 p-4 text-left text-black shadow-lg shadow-teal-500/20 transition duration-300 hover:-translate-y-1 hover:brightness-110 active:scale-[0.97]"
                >
                    <span className="grid h-10 w-10 place-items-center rounded-xl bg-black/10">
                        <WandSparkles className="h-5 w-5" />
                    </span>
                    <span className="flex items-center justify-between text-[15px] font-semibold">
                        Help me decide <ArrowRight className="h-4 w-4 transition group-hover/mood:translate-x-1" />
                    </span>
                </button>
            </div>
        </section>
    );
}
