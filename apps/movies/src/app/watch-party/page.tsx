import Link from 'next/link';
import { ArrowRight, Film, MessageCircle, MousePointerClick, ShieldCheck, Users, Video } from 'lucide-react';
import Footer from '@/components/Footer';

const STEPS = [
    { icon: Film, title: 'Pick something', text: 'Open any movie or show you want to watch.' },
    { icon: MousePointerClick, title: 'Press Watch Together', text: 'It’s on the title page, next to Play.' },
    { icon: Users, title: 'Share the code', text: 'Friends join with the 6-digit room code.' },
];
const FEATURES = [
    { icon: Video, title: 'Video calling', text: 'See each other while you watch.' },
    { icon: MessageCircle, title: 'Live chat', text: 'React to every scene as it happens.' },
    { icon: ShieldCheck, title: 'Private rooms', text: 'Sign-in required; only people with the code get in.' },
];

export const metadata = { title: 'Watch Party' };

export default function WatchPartyPage() {
    return (
        <div className="relative min-h-screen text-white">
            <main className="relative z-10 mx-auto max-w-5xl px-6 pb-16 pt-12 md:pt-20">
                <span className="grid h-14 w-14 place-items-center rounded-full bg-gradient-to-br from-teal-300 to-cyan-500 text-black">
                    <Users className="h-6 w-6" />
                </span>
                <h1 className="mt-6 text-5xl font-bold tracking-tight md:text-6xl">Watch Party</h1>
                <p className="mt-3 max-w-xl text-lg text-white/60">Watch movies and shows in sync with friends, with video and chat built in.</p>

                <ol className="mt-12 grid gap-3 md:grid-cols-3">
                    {STEPS.map(({ icon: Icon, title, text }, i) => (
                        <li key={title} className="rounded-3xl border border-white/10 bg-white/[0.04] p-6 backdrop-blur-md">
                            <div className="flex items-center justify-between">
                                <span className="grid h-10 w-10 place-items-center rounded-full bg-white/[0.08] text-white/80"><Icon className="h-5 w-5" /></span>
                                <span className="text-sm text-white/30">0{i + 1}</span>
                            </div>
                            <p className="mt-5 font-semibold">{title}</p>
                            <p className="mt-1 text-sm text-white/55">{text}</p>
                        </li>
                    ))}
                </ol>

                <div className="mt-8 flex flex-wrap gap-3">
                    <Link href="/movies" className="flex h-12 items-center gap-2 rounded-full bg-white px-6 font-semibold text-black transition hover:bg-white/85 active:scale-95">
                        Browse movies <ArrowRight className="h-4 w-4" />
                    </Link>
                    <Link href="/tv" className="flex h-12 items-center gap-2 rounded-full border border-white/15 bg-white/10 px-6 font-semibold backdrop-blur-md transition hover:bg-white/20 active:scale-95">
                        Browse shows
                    </Link>
                </div>

                <ul className="mt-16 grid gap-6 border-t border-white/10 pt-10 md:grid-cols-3">
                    {FEATURES.map(({ icon: Icon, title, text }) => (
                        <li key={title} className="flex gap-4">
                            <Icon className="mt-0.5 h-5 w-5 shrink-0 text-teal-300" />
                            <div>
                                <p className="font-medium">{title}</p>
                                <p className="mt-1 text-sm text-white/55">{text}</p>
                            </div>
                        </li>
                    ))}
                </ul>
            </main>
            <Footer />
        </div>
    );
}
