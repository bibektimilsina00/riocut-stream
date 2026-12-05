'use client';

import { useState } from 'react';
import { useSession } from 'next-auth/react';
import { useRouter } from 'next/navigation';
import { Bell, X, Check, Trash2, Users } from 'lucide-react';
import {
    useNotifications,
    useUnreadNotificationsCount,
    useMarkNotificationAsRead,
    useMarkAllNotificationsAsRead,
    useDeleteNotification,
    type Notification as NotificationType,
} from '@riocut/realtime/client/useNotifications';

interface Notification extends NotificationType {
    roomCode?: string;
    mediaId?: number;
    mediaType?: string;
    mediaTitle?: string;
    embedUrl?: string;
    fromUser?: {
        id: string;
        name: string;
        email: string;
    };
}

export default function NotificationBell() {
    const { data: session, status } = useSession();
    const router = useRouter();
    const [showDropdown, setShowDropdown] = useState(false);

    // React Query hooks
    const { data: unreadCount = 0 } = useUnreadNotificationsCount({ enabled: status === 'authenticated' });
    const { data: notifications = [], isLoading: loading } = useNotifications({
        enabled: showDropdown && status === 'authenticated',
    });

    const markAsReadMutation = useMarkNotificationAsRead();
    const markAllAsReadMutation = useMarkAllNotificationsAsRead();
    const deleteNotificationMutation = useDeleteNotification();

    const markAsRead = async (notificationId: string) => {
        try {
            await markAsReadMutation.mutateAsync(notificationId);
        } catch (error) {
            console.error('Error marking as read:', error);
        }
    };

    const markAllAsRead = async () => {
        try {
            await markAllAsReadMutation.mutateAsync();
        } catch (error) {
            console.error('Error marking all as read:', error);
        }
    };

    const deleteNotification = async (notificationId: string) => {
        try {
            await deleteNotificationMutation.mutateAsync(notificationId);
        } catch (error) {
            console.error('Error deleting notification:', error);
        }
    };

    const handleJoinRoom = async (notification: Notification) => {
        if (!notification.roomCode) return;

        // Mark as read
        await markAsRead(notification.id);

        // Navigate to watch together page
        const username = session?.user?.name || session?.user?.email?.split('@')[0] || 'User';
        router.push(`/watch-together?room=${notification.roomCode}&username=${encodeURIComponent(username)}`);
        setShowDropdown(false);
    };

    const formatTime = (dateString: string) => {
        const date = new Date(dateString);
        const now = new Date();
        const diffInMs = now.getTime() - date.getTime();
        const diffInMinutes = Math.floor(diffInMs / 60000);
        const diffInHours = Math.floor(diffInMinutes / 60);
        const diffInDays = Math.floor(diffInHours / 24);

        if (diffInMinutes < 1) return 'Just now';
        if (diffInMinutes < 60) return `${diffInMinutes}m ago`;
        if (diffInHours < 24) return `${diffInHours}h ago`;
        if (diffInDays < 7) return `${diffInDays}d ago`;
        return date.toLocaleDateString();
    };

    if (status !== 'authenticated') {
        return null;
    }

    return (
        <div className="relative">
            <button
                onClick={() => setShowDropdown(!showDropdown)}
                aria-label={unreadCount ? `Notifications, ${unreadCount} unread` : 'Notifications'}
                aria-expanded={showDropdown}
                className={`relative grid h-10 w-10 place-items-center rounded-full transition ${showDropdown ? 'bg-white/15 text-white' : 'text-white/70 hover:bg-white/10 hover:text-white'}`}
            >
                <Bell className="h-5 w-5" />
                {unreadCount > 0 && (
                    <span className="absolute right-1 top-1 grid h-4 min-w-4 place-items-center rounded-full bg-teal-400 px-1 text-[10px] font-bold text-black ring-2 ring-black/60">
                        {unreadCount > 9 ? '9+' : unreadCount}
                    </span>
                )}
            </button>

            {showDropdown && (
                <>
                    <div className="fixed inset-0 z-40" onClick={() => setShowDropdown(false)} />
                    <div className="absolute right-0 z-50 mt-3 flex max-h-[min(560px,75vh)] w-[min(24rem,calc(100vw-2rem))] origin-top-right animate-[menu-in_0.18s_ease-out] flex-col overflow-hidden rounded-3xl border border-white/10 bg-neutral-900/85 text-white shadow-[0_30px_70px_-15px_rgba(0,0,0,0.85)] backdrop-blur-2xl backdrop-saturate-150">
                        <div className="flex items-center justify-between gap-3 py-2.5 pl-5 pr-2.5">
                            <p className="text-sm font-semibold">
                                Notifications {unreadCount > 0 && <span className="font-normal text-white/40">· {unreadCount} new</span>}
                            </p>
                            <div className="flex items-center gap-1">
                                {unreadCount > 0 && (
                                    <button onClick={markAllAsRead} className="rounded-full px-3 py-1.5 text-xs font-medium text-teal-300 transition hover:bg-white/10">
                                        Mark all read
                                    </button>
                                )}
                                <button onClick={() => setShowDropdown(false)} aria-label="Close" className="grid h-8 w-8 place-items-center rounded-full text-white/50 transition hover:bg-white/10 hover:text-white">
                                    <X className="h-4 w-4" />
                                </button>
                            </div>
                        </div>

                        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-2 pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                            {loading ? (
                                <div className="space-y-2 p-1">
                                    {[0, 1, 2].map((k) => <div key={k} className="h-16 animate-pulse rounded-2xl bg-white/[0.05]" />)}
                                </div>
                            ) : notifications.length === 0 ? (
                                <div className="px-6 pb-8 pt-4 text-center">
                                    <span className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-white/[0.06]">
                                        <Bell className="h-6 w-6 text-white/50" />
                                    </span>
                                    <p className="mt-4 font-medium">You&apos;re all caught up</p>
                                    <p className="mt-1 text-sm text-white/50">Watch Party invites and updates will show up here.</p>
                                </div>
                            ) : (
                                <ul className="space-y-1">
                                    {(notifications as Notification[]).map((n) => (
                                        <li key={n.id} className={`group/n relative flex gap-3 rounded-2xl p-3 transition ${n.isRead ? 'hover:bg-white/[0.06]' : 'bg-white/[0.06] hover:bg-white/[0.09]'}`}>
                                            <span className={`mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-full ${n.isRead ? 'bg-white/[0.06] text-white/50' : 'bg-gradient-to-br from-teal-300 to-cyan-500 text-black'}`}>
                                                {n.type === 'watch_invite' ? <Users className="h-4 w-4" /> : <Bell className="h-4 w-4" />}
                                            </span>
                                            <div className="min-w-0 flex-1">
                                                <p className={`text-sm ${n.isRead ? 'text-white/80' : 'font-semibold text-white'}`}>{n.title}</p>
                                                <p className="mt-0.5 text-sm text-white/55">{n.message}</p>
                                                <p className="mt-1 text-xs text-white/35">{formatTime(n.createdAt)}</p>
                                                {n.type === 'watch_invite' && n.roomCode && (
                                                    <div className="mt-2.5 flex items-center gap-2">
                                                        <button onClick={() => handleJoinRoom(n)} className="rounded-full bg-white px-4 py-1.5 text-xs font-semibold text-black transition hover:bg-white/85">Join now</button>
                                                        {!n.isRead && <button onClick={() => markAsRead(n.id)} className="rounded-full px-3 py-1.5 text-xs text-white/60 transition hover:bg-white/10 hover:text-white">Dismiss</button>}
                                                    </div>
                                                )}
                                            </div>
                                            <div className="flex shrink-0 flex-col gap-1 opacity-0 transition group-hover/n:opacity-100 focus-within:opacity-100">
                                                {!n.isRead && (
                                                    <button onClick={() => markAsRead(n.id)} title="Mark as read" aria-label="Mark as read" className="grid h-7 w-7 place-items-center rounded-full text-white/50 hover:bg-white/10 hover:text-teal-300">
                                                        <Check className="h-3.5 w-3.5" />
                                                    </button>
                                                )}
                                                <button onClick={() => deleteNotification(n.id)} title="Delete" aria-label="Delete" className="grid h-7 w-7 place-items-center rounded-full text-white/50 hover:bg-white/10 hover:text-rose-300">
                                                    <Trash2 className="h-3.5 w-3.5" />
                                                </button>
                                            </div>
                                        </li>
                                    ))}
                                </ul>
                            )}
                        </div>
                    </div>
                    <style>{'@keyframes menu-in{from{opacity:0;transform:translateY(-6px) scale(.98)}to{opacity:1;transform:none}}'}</style>
                </>
            )}
        </div>
    );
}
