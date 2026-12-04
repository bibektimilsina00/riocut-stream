'use client';

import { usePathname } from 'next/navigation';
import Navigation from './Navigation';
import { VisitTracker } from './BackButton';

// Routes that show the main nav. It lives in the root layout so it persists across these pages:
// only the page content changes, and the tab pill animates without remounting.
const WITH_NAV = /^\/(movies|tv|watchlist|continue-watching|search|watch-party|register|login|account)?$|^\/(provider|browse)\/|^\/(movie|tv)\/[^/]+(\/watch)?$/;

export default function SiteNav() {
    const pathname = usePathname() ?? '/';
    return <><VisitTracker />{WITH_NAV.test(pathname) && <Navigation />}</>;
}
