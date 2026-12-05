// Pre-built on first visit and cached (ISR): home pre-loads these links, so without this each pre-load
// was a full server render.
export const revalidate = 3600;
export function generateStaticParams() { return []; }

export default function Layout({ children }: { children: React.ReactNode }) {
    return children;
}
