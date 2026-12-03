import { useMemo } from 'react';
import {
  AlertTriangle,
  Bell,
  CalendarClock,
  CheckCheck,
  Coins,
  Heart,
  LifeBuoy,
  Mail,
  Megaphone,
  MessageCircle,
  Plus,
  Radio,
  Sparkles,
  UserPlus,
  Wrench,
} from 'lucide-react';
import { getHoKozlemenyTypeLabel, markNotificationRead } from '../services/hotiktokService';
import { HoKozlemeny, HoKozlemenyType, NotificationItem } from '../types';

interface NotificationsViewProps {
  notifications: NotificationItem[];
  publishedAnnouncements: HoKozlemeny[];
  readBroadcastIds: Set<string>;
  onMarkBroadcastRead: (id: string) => void;
  onMarkAllBroadcastsRead: (ids: string[]) => void;
  isSignedIn: boolean;
  onOpenAuth: () => void;
  onOpenVideo: (videoId: string) => void;
  onOpenSupport?: (ticketId?: string) => void;
  onOpenDirectMessage?: (threadId?: string, isOwnerInboxAlert?: boolean) => void;
  onOpenLiveStream?: (streamId: string) => void;
}

function getTimeSec(ts: unknown): number {
  if (!ts) return 0;
  if (typeof ts === 'number') return Math.floor(ts / 1000);
  if (typeof ts === 'object' && ts !== null) {
    const t = ts as { seconds?: number; toMillis?: () => number };
    if (typeof t.seconds === 'number') return t.seconds;
    if (typeof t.toMillis === 'function') return Math.floor(t.toMillis() / 1000);
  }
  return 0;
}

function formatDateHu(ts: unknown): string {
  const sec = getTimeSec(ts);
  if (!sec) return 'Most';
  return new Date(sec * 1000).toLocaleString('hu-HU', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function getAnnouncementBadge(type?: HoKozlemenyType) {
  switch (type) {
    case 'uj_funkcio':
      return {
        cls: 'bg-emerald-400/15 border-emerald-300/35 text-emerald-200',
        icon: <Plus className="w-3.5 h-3.5 text-emerald-300" />,
      };
    case 'karbantartas':
      return {
        cls: 'bg-amber-400/15 border-amber-300/35 text-amber-200',
        icon: <Wrench className="w-3.5 h-3.5 text-amber-300" />,
      };
    case 'esemeny':
      return {
        cls: 'bg-indigo-400/15 border-indigo-300/35 text-indigo-200',
        icon: <CalendarClock className="w-3.5 h-3.5 text-indigo-300" />,
      };
    case 'fontos_tajekoztatas':
      return {
        cls: 'bg-rose-400/15 border-rose-300/35 text-rose-200',
        icon: <AlertTriangle className="w-3.5 h-3.5 text-rose-300" />,
      };
    case 'unnepi_uzenet':
    default:
      return {
        cls: 'bg-sky-400/15 border-sky-300/35 text-sky-200',
        icon: <Sparkles className="w-3.5 h-3.5 text-sky-300" />,
      };
  }
}

export function NotificationsView({
  notifications,
  publishedAnnouncements,
  readBroadcastIds,
  onMarkBroadcastRead,
  onMarkAllBroadcastsRead,
  isSignedIn,
  onOpenAuth,
  onOpenVideo,
  onOpenSupport,
  onOpenDirectMessage,
  onOpenLiveStream,
}: NotificationsViewProps) {
  const announcementsById = useMemo(() => {
    const map = new Map<string, HoKozlemeny>();
    for (const a of publishedAnnouncements) {
      map.set(a.id, a);
    }
    return map;
  }, [publishedAnnouncements]);

  // Combine notifications + any published HóKözlemény without an active notification item
  const mergedNotifications = useMemo(() => {
    const seenAnnouncementIds = new Set<string>();
    const list: Array<{
      id: string;
      notif: NotificationItem;
      announcement?: HoKozlemeny;
      isBroadcast: boolean;
      isReadEffective: boolean;
      sortSec: number;
    }> = [];

    for (const n of notifications) {
      const ann = n.announcementId ? announcementsById.get(n.announcementId) : undefined;
      if (n.announcementId) seenAnnouncementIds.add(n.announcementId);
      const isBroadcast = n.recipientId === 'all';
      const isReadEffective = isBroadcast ? readBroadcastIds.has(n.id) : n.isRead;
      list.push({
        id: n.id,
        notif: n,
        announcement: ann,
        isBroadcast,
        isReadEffective,
        sortSec: getTimeSec(n.createdAt),
      });
    }

    for (const ann of publishedAnnouncements) {
      if (seenAnnouncementIds.has(ann.id)) continue;
      const syntheticId = ann.notificationId || `hokoz_${ann.id}`;
      list.push({
        id: syntheticId,
        notif: {
          id: syntheticId,
          recipientId: 'all',
          senderId: ann.authorUid,
          senderName: 'HóKözlemény · Tulajdonos',
          type: 'hokozlemeny',
          title: ann.title,
          message: ann.body,
          announcementId: ann.id,
          announcementType: ann.type,
          imageUrl: ann.imageUrl,
          isRead: false,
          createdAt: ann.publishedAt || ann.updatedAt || ann.createdAt,
        },
        announcement: ann,
        isBroadcast: true,
        isReadEffective: readBroadcastIds.has(syntheticId),
        sortSec: getTimeSec(ann.publishedAt || ann.updatedAt || ann.createdAt),
      });
    }

    list.sort((a, b) => b.sortSec - a.sortSec);
    return list;
  }, [notifications, publishedAnnouncements, announcementsById, readBroadcastIds]);

  if (!isSignedIn) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16 text-center">
        <div className="rounded-3xl border border-sky-300/20 bg-[#081734]/90 p-8 space-y-4">
          <Bell className="w-8 h-8 text-sky-300 mx-auto" />
          <h2 className="font-display text-xl font-bold text-white">Értesítések</h2>
          <p className="text-sm text-slate-300">
            Jelentkezz be, hogy lásd a lájkokat, hozzászólásokat, új követőket és a hivatalos HóKözleményeket!
          </p>
          <button
            type="button"
            onClick={onOpenAuth}
            className="min-h-[44px] px-5 rounded-xl bg-sky-400 hover:bg-sky-300 text-slate-950 font-bold text-sm"
          >
            Bejelentkezés
          </button>
        </div>
      </div>
    );
  }

  const getIcon = (type: NotificationItem['type']) => {
    if (type === 'like') return <Heart className="w-4 h-4 text-rose-400" />;
    if (type === 'comment' || type === 'message') return <MessageCircle className="w-4 h-4 text-sky-300" />;
    if (type === 'follow' || type === 'group_invite') return <UserPlus className="w-4 h-4 text-emerald-300" />;
    if (type === 'hocoin') return <Coins className="w-4 h-4 text-amber-300" />;
    if (type === 'hokozlemeny') return <Megaphone className="w-4 h-4 text-sky-300" />;
    if (type === 'support') return <LifeBuoy className="w-4 h-4 text-sky-300" />;
    if (type === 'owner_dm') return <Mail className="w-4 h-4 text-rose-300" />;
    if (type === 'hoelo') return <Radio className="w-4 h-4 text-rose-400" />;
    return <Sparkles className="w-4 h-4 text-amber-300" />;
  };

  const hasUnread = mergedNotifications.some((item) => !item.isReadEffective);

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-6 pb-24 sm:pb-10 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-extrabold text-white">Értesítések</h2>
          <p className="text-sm text-slate-300">
            Közösségi események, ünnepi hírek és hivatalos HóKözlemények
          </p>
        </div>
        {hasUnread && (
          <button
            type="button"
            onClick={() => {
              const broadcastIds: string[] = [];
              mergedNotifications.forEach((item) => {
                if (!item.isReadEffective) {
                  if (item.isBroadcast) {
                    broadcastIds.push(item.id);
                  } else {
                    void markNotificationRead(item.id);
                  }
                }
              });
              if (broadcastIds.length > 0) {
                onMarkAllBroadcastsRead(broadcastIds);
              }
            }}
            className="min-h-[40px] px-3.5 rounded-xl border border-sky-300/25 text-xs font-semibold text-sky-200 hover:bg-sky-400/10 flex items-center gap-1.5 self-start sm:self-auto"
          >
            <CheckCheck className="w-4 h-4" />
            <span>Összes olvasottnak jelölése</span>
          </button>
        )}
      </div>

      {mergedNotifications.length === 0 ? (
        <div className="rounded-2xl border border-sky-300/15 bg-[#081734]/80 p-10 text-center text-sm text-slate-400">
          Még nincs értesítésed. Tölts fel egy vicces karácsonyi videót, és induljon a móka!
        </div>
      ) : (
        <div className="divide-y divide-sky-300/10 rounded-2xl border border-sky-300/15 bg-[#081734]/90 overflow-hidden">
          {mergedNotifications.map(({ id, notif, announcement, isBroadcast, isReadEffective }) => {
            const isHoKozlemeny = notif.type === 'hokozlemeny' || Boolean(announcement);
            const annType = announcement?.type || notif.announcementType;
            const annTitle = announcement?.title || notif.title;
            const annBody = announcement?.body || notif.message;
            const annImage = announcement?.imageUrl || notif.imageUrl;
            const annBadge = getAnnouncementBadge(annType);

            return (
              <div
                key={id}
                className={`p-4 sm:p-5 flex flex-col gap-3 transition-colors ${
                  isReadEffective
                    ? 'opacity-80'
                    : isHoKozlemeny
                    ? 'bg-gradient-to-r from-sky-400/[0.11] via-sky-500/[0.06] to-transparent'
                    : 'bg-sky-400/[0.06]'
                }`}
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="flex items-start gap-3 min-w-0">
                    <div
                      className={`w-9 h-9 rounded-full border flex items-center justify-center shrink-0 mt-0.5 ${
                        isHoKozlemeny
                          ? 'bg-sky-400/15 border-sky-300/35'
                          : 'bg-[#040e21] border-sky-300/20'
                      }`}
                    >
                      {getIcon(notif.type)}
                    </div>

                    <div className="space-y-1.5 min-w-0">
                      {isHoKozlemeny && annType && (
                        <div className="flex items-center gap-2 flex-wrap">
                          <span
                            className={`px-2 py-0.5 rounded-md border text-[11px] font-bold inline-flex items-center gap-1 ${annBadge.cls}`}
                          >
                            {annBadge.icon}
                            <span>{getHoKozlemenyTypeLabel(annType)}</span>
                          </span>
                          <span className="text-[11px] font-semibold text-amber-300">
                            Hivatalos HóKözlemény
                          </span>
                        </div>
                      )}

                      {annTitle && (
                        <h3 className="font-display text-base font-extrabold text-white leading-snug">
                          {annTitle}
                        </h3>
                      )}

                      <p className="text-sm text-slate-100 leading-relaxed whitespace-pre-line">
                        {isHoKozlemeny ? annBody : notif.message}
                      </p>

                      {annImage && (
                        <div className="pt-1.5">
                          <img
                            src={annImage}
                            alt={annTitle || 'HóKözlemény kép'}
                            className="w-full max-w-md max-h-60 object-cover rounded-xl border border-sky-200/20"
                          />
                        </div>
                      )}

                      <p className="text-xs text-slate-400">
                        {notif.senderName} · {formatDateHu(announcement?.publishedAt || notif.createdAt)}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {notif.targetVideoId && (
                      <button
                        type="button"
                        onClick={() => onOpenVideo(notif.targetVideoId!)}
                        className="min-h-[36px] px-3 rounded-lg bg-sky-400/15 text-sky-200 hover:bg-sky-400/25 text-xs font-semibold"
                      >
                        Megnyitás
                      </button>
                    )}
                    {notif.type === 'support' && onOpenSupport && (
                      <button
                        type="button"
                        onClick={() => {
                          if (!isReadEffective) void markNotificationRead(id);
                          onOpenSupport(notif.supportTicketId);
                        }}
                        className="min-h-[36px] px-3 rounded-lg bg-sky-400/15 text-sky-200 hover:bg-sky-400/25 text-xs font-semibold"
                      >
                        Jegy megnyitása
                      </button>
                    )}
                    {notif.type === 'owner_dm' && onOpenDirectMessage && (
                      <button
                        type="button"
                        onClick={() => {
                          if (!isReadEffective) void markNotificationRead(id);
                          onOpenDirectMessage(
                            notif.directThreadId,
                            notif.recipientId === 'owner_inbox'
                          );
                        }}
                        className="min-h-[36px] px-3 rounded-lg bg-rose-500/20 text-rose-200 hover:bg-rose-500/30 border border-rose-400/30 text-xs font-semibold"
                      >
                        Üzenet megnyitása
                      </button>
                    )}
                    {notif.type === 'hoelo' && notif.streamId && onOpenLiveStream && (
                      <button
                        type="button"
                        onClick={() => {
                          if (!isReadEffective) void markNotificationRead(id);
                          onOpenLiveStream(notif.streamId!);
                        }}
                        className="min-h-[36px] px-3 rounded-lg bg-rose-500/20 text-rose-200 hover:bg-rose-500/30 border border-rose-400/30 text-xs font-semibold"
                      >
                        Élő adás megnyitása
                      </button>
                    )}
                    {!isReadEffective && (
                      <button
                        type="button"
                        onClick={() => {
                          if (isBroadcast) onMarkBroadcastRead(id);
                          else void markNotificationRead(id);
                        }}
                        className="min-h-[36px] px-2.5 rounded-lg border border-sky-300/20 text-xs text-slate-300 hover:text-white"
                      >
                        Olvasva
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
