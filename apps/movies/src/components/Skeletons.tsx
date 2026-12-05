// Route-level skeletons (used by loading.tsx files) so a click paints something immediately.
const tiles = (n: number) => Array.from({ length: n }, (_, i) => <div key={i} className="aspect-[2/3] shimmer rounded-2xl" />);

/** Catalog, search, lists: title bar plus a poster grid. */
export function GridSkeleton() {
    return (
        <div aria-busy className="px-6 pt-8 md:px-14 md:pt-12">
            <div className="h-12 w-64 shimmer rounded-2xl" />
            <div className="mt-10 grid grid-cols-2 gap-5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">{tiles(12)}</div>
        </div>
    );
}

/** Movie / show detail: full-bleed backdrop, same as DetailPage's own loading state. */
export function DetailSkeleton() {
    return <div aria-busy className="-mt-[88px] h-[92vh] shimmer" />;
}

/** Watch pages: the player box, same as their own loading state. */
export function PlayerSkeleton() {
    return <div aria-busy className="mx-auto max-w-[1500px] px-4 pt-2 md:px-10"><div className="shimmer aspect-video rounded-3xl" /></div>;
}
