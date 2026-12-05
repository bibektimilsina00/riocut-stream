import {
    Activity, Ban, BarChart3, BookOpen, FileClock, Home, Inbox, Megaphone, MessageSquare,
    Plug, Radio, Server, Settings, Trophy, Tv, Users, UsersRound, type LucideIcon,
} from 'lucide-react';

export type NavItem = { href: string; label: string; icon: LucideIcon; exact?: boolean; keywords?: string };
export type NavGroup = { label?: string; items: NavItem[] };

/** Single source for the sidebar, the top bar's breadcrumb and the Cmd+K menu. */
export const NAV: NavGroup[] = [
    {
        items: [
            { href: '/admin/dashboard', label: 'Home', icon: Home, exact: true, keywords: 'dashboard overview' },
            { href: '/admin/inbox', label: 'Inbox', icon: Inbox, keywords: 'reports issues failing broken' },
            { href: '/admin/analytics', label: 'Analytics', icon: BarChart3, keywords: 'traffic visitors stats speed sessions journeys' },
        ],
    },
    {
        label: 'Streaming',
        items: [
            { href: '/admin/content', label: 'Movie servers', icon: Server, keywords: 'video providers sources embeds' },
            { href: '/admin/sports/providers', label: 'Sports providers', icon: Trophy, keywords: 'sports sources' },
            { href: '/admin/sports/live', label: 'Live now', icon: Radio, keywords: 'sports viewers matches' },
            { href: '/admin/tv', label: 'TV channels', icon: Tv, keywords: 'iptv channels hide pin' },
            { href: '/admin/takedowns', label: 'Takedowns', icon: Ban, keywords: 'dmca copyright remove hide block title match' },
        ],
    },
    {
        label: 'Community',
        items: [
            { href: '/admin/users', label: 'Users', icon: Users, keywords: 'accounts members ban role' },
            { href: '/admin/comments', label: 'Comments', icon: MessageSquare, keywords: 'moderation chat' },
            { href: '/admin/rooms', label: 'Watch rooms', icon: UsersRound, keywords: 'watch party together' },
        ],
    },
    {
        label: 'Publishing',
        items: [
            { href: '/admin/blog', label: 'Blog', icon: BookOpen, keywords: 'posts articles write' },
            { href: '/admin/announcements', label: 'Announcements', icon: Megaphone, keywords: 'banner notifications message' },
        ],
    },
    {
        label: 'Settings',
        items: [
            { href: '/admin/settings', label: 'General', icon: Settings, exact: true, keywords: 'site settings contact retention' },
            { href: '/admin/settings/integrations', label: 'Integrations', icon: Plug, keywords: 'tmdb api key' },
            { href: '/admin/settings/system', label: 'System status', icon: Activity, keywords: 'health database version' },
            { href: '/admin/settings/audit', label: 'Audit log', icon: FileClock, keywords: 'history who changed' },
        ],
    },
];

export const ALL_NAV = NAV.flatMap((g) => g.items.map((i) => ({ ...i, group: g.label })));

export function activeNav(pathname: string) {
    // Longest matching prefix wins (so /admin/settings/audit beats /admin/settings).
    return ALL_NAV.filter((i) => (i.exact ? pathname === i.href : pathname === i.href || pathname.startsWith(i.href + '/')))
        .sort((a, b) => b.href.length - a.href.length)[0];
}

export const isActive = (item: NavItem, pathname: string) => activeNav(pathname)?.href === item.href;

