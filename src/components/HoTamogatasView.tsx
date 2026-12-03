import { useEffect, useMemo, useRef, useState } from 'react';
import { collection, onSnapshot, orderBy, query } from 'firebase/firestore';
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  LifeBuoy,
  Lock,
  MessageSquarePlus,
  Send,
  ShieldCheck,
  Snowflake,
} from 'lucide-react';
import { ASSET_IMAGES } from '../data/defaults';
import { db } from '../lib/firebase';
import {
  createSupportTicket,
  getSupportCategoryLabel,
  markSupportTicketReadByUser,
  sendSupportUserReply,
  SUPPORT_CATEGORIES,
} from '../services/hotiktokService';
import { PublicProfile, SupportCategory, SupportMessage, SupportTicket } from '../types';

interface HoTamogatasViewProps {
  currentUserProfile: PublicProfile | null;
  userEmail: string;
  tickets: SupportTicket[];
  selectedTicketId: string | null;
  onSelectTicket: (ticketId: string | null) => void;
  onOpenAuth: () => void;
  onNotifyToast: (msg: string) => void;
}

function getTimeMs(ts: unknown): number {
  if (!ts) return 0;
  if (typeof ts === 'number') return ts;
  if (typeof ts === 'object' && ts !== null) {
    const t = ts as { seconds?: number; toMillis?: () => number };
    if (typeof t.toMillis === 'function') return t.toMillis();
    if (typeof t.seconds === 'number') return t.seconds * 1000;
  }
  return 0;
}

function formatDateHu(ts: unknown): string {
  const ms = getTimeMs(ts);
  if (!ms) return 'Most';
  return new Date(ms).toLocaleString('hu-HU', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function HoTamogatasView({
  currentUserProfile,
  userEmail,
  tickets,
  selectedTicketId,
  onSelectTicket,
  onOpenAuth,
  onNotifyToast,
}: HoTamogatasViewProps) {
  const [creatingNew, setCreatingNew] = useState(false);
  const [category, setCategory] = useState<SupportCategory>('altalanos');
  const [subject, setSubject] = useState('');
  const [messageText, setMessageText] = useState('');
  const [submittingNew, setSubmittingNew] = useState(false);

  const [messages, setMessages] = useState<SupportMessage[]>([]);
  const [replyText, setReplyText] = useState('');
  const [sendingReply, setSendingReply] = useState(false);
  const [mobilePane, setMobilePane] = useState<'list' | 'thread'>('list');

  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  const sortedTickets = useMemo(() => {
    return [...tickets].sort((a, b) => {
      const aMs = getTimeMs(a.lastMessageAt) || getTimeMs(a.updatedAt) || getTimeMs(a.createdAt);
      const bMs = getTimeMs(b.lastMessageAt) || getTimeMs(b.updatedAt) || getTimeMs(b.createdAt);
      return bMs - aMs;
    });
  }, [tickets]);

  const selectedTicket = useMemo(
    () => sortedTickets.find((t) => t.id === selectedTicketId) || null,
    [sortedTickets, selectedTicketId]
  );

  // Auto-select first ticket on desktop if none selected and not creating new
  useEffect(() => {
    if (!creatingNew && !selectedTicketId && sortedTickets.length > 0) {
      onSelectTicket(sortedTickets[0].id);
    }
  }, [creatingNew, selectedTicketId, sortedTickets, onSelectTicket]);

  // Switch mobile pane when a ticket is explicitly selected
  useEffect(() => {
    if (selectedTicketId) {
      setMobilePane('thread');
    }
  }, [selectedTicketId]);

  // Subscribe to messages of the selected ticket
  useEffect(() => {
    if (!currentUserProfile || !selectedTicket) {
      setMessages([]);
      return;
    }

    if (selectedTicket.unreadForUser > 0) {
      void markSupportTicketReadByUser(selectedTicket);
    }

    const unsub = onSnapshot(
      query(collection(db, 'supportTickets', selectedTicket.id, 'messages'), orderBy('createdAt', 'asc')),
      (snap) => {
        setMessages(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<SupportMessage, 'id'>),
          }))
        );
      },
      () => setMessages([])
    );

    return () => unsub();
  }, [currentUserProfile?.uid, selectedTicket?.id, selectedTicket?.unreadForUser]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  if (!currentUserProfile) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16 text-center">
        <div className="rounded-3xl border border-sky-300/25 bg-[#081734]/95 p-8 space-y-4 shadow-2xl">
          <LifeBuoy className="w-10 h-10 text-sky-300 mx-auto" />
          <h2 className="font-display text-2xl font-extrabold text-white">
            HóTámogatás · Ügyfélszolgálat
          </h2>
          <p className="text-sm text-slate-300 leading-relaxed">
            Jelentkezz be a HóTikTok fiókodba, hogy új segítségkérést küldhess a weboldal tulajdonosának, és élőben lásd a válaszokat!
          </p>
          <button
            type="button"
            onClick={onOpenAuth}
            className="min-h-[46px] px-6 rounded-xl bg-sky-400 hover:bg-sky-300 text-slate-950 font-extrabold text-sm transition-colors"
          >
            Bejelentkezés / Regisztráció
          </button>
        </div>
      </div>
    );
  }

  const totalUnread = sortedTickets.reduce((acc, t) => acc + (t.unreadForUser || 0), 0);

  const handleCreateTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmittingNew(true);
    try {
      const res = await createSupportTicket({
        profile: currentUserProfile,
        email: userEmail,
        category,
        subject,
        messageText,
      });
      setSubject('');
      setMessageText('');
      setCreatingNew(false);
      onSelectTicket(res.ticketId);
      setMobilePane('thread');
      onNotifyToast('Segítségkérésed elküldve a HóTámogatásnak! Hamarosan válaszolunk.');
    } catch (err) {
      onNotifyToast(err instanceof Error ? err.message : 'Nem sikerült elküldeni a jegyet.');
    } finally {
      setSubmittingNew(false);
    }
  };

  const handleSendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTicket || !replyText.trim()) return;
    setSendingReply(true);
    try {
      await sendSupportUserReply({
        ticket: selectedTicket,
        profile: currentUserProfile,
        text: replyText,
      });
      setReplyText('');
    } catch (err) {
      onNotifyToast(err instanceof Error ? err.message : 'Válasz elküldése sikertelen.');
    } finally {
      setSendingReply(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-5 pb-24 sm:pb-10 space-y-5">
      {/* Header Banner */}
      <div className="rounded-3xl border border-sky-200/25 bg-gradient-to-r from-[#0a2149]/95 via-[#071734]/95 to-[#0b234d]/95 p-5 sm:p-6 shadow-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 text-xs font-bold text-sky-300">
            <LifeBuoy className="w-4 h-4" />
            <span>HóTámogatás · Kétirányú Ügyfélszolgálat</span>
            {totalUnread > 0 && (
              <span className="px-2 py-0.5 rounded-md bg-amber-300 text-slate-950 font-mono text-[11px] font-extrabold">
                {totalUnread} új válasz
              </span>
            )}
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-white">
            Segítségkérés és beszélgetések
          </h1>
          <p className="text-xs sm:text-sm text-slate-300">
            Írj közvetlenül Krisztofernek, a HóTikTok tulajdonosának — minden válasz azonnal megjelenik itt.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setCreatingNew(true);
            setMobilePane('thread');
          }}
          className="min-h-[44px] px-5 rounded-xl bg-sky-400 hover:bg-sky-300 text-slate-950 font-extrabold text-xs sm:text-sm flex items-center gap-2 shrink-0 self-start sm:self-auto transition-colors"
        >
          <MessageSquarePlus className="w-4 h-4" />
          <span>Új segítségkérés nyitása</span>
        </button>
      </div>

      {/* Main Two-Column Support Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* Left: User's Ticket List */}
        <aside
          className={`lg:col-span-4 rounded-3xl border border-sky-200/20 bg-[#081734]/92 overflow-hidden flex flex-col min-h-[420px] max-h-[72vh] ${
            mobilePane === 'thread' ? 'hidden lg:flex' : 'flex'
          }`}
        >
          <div className="px-5 py-4 border-b border-sky-200/15 flex items-center justify-between">
            <h2 className="font-display font-bold text-sm text-white">
              Saját jegyeim ({sortedTickets.length})
            </h2>
            <Snowflake className="w-4 h-4 text-sky-300/70" />
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-sky-200/10">
            {sortedTickets.length === 0 ? (
              <div className="p-8 text-center space-y-3">
                <p className="text-sm text-slate-300">Még nincs nyitott segítségkérésed.</p>
                <button
                  type="button"
                  onClick={() => {
                    setCreatingNew(true);
                    setMobilePane('thread');
                  }}
                  className="min-h-[40px] px-4 rounded-xl bg-sky-400/20 border border-sky-300/35 text-xs font-bold text-sky-200"
                >
                  Első jegy megnyitása
                </button>
              </div>
            ) : (
              sortedTickets.map((t) => {
                const isSelected = !creatingNew && selectedTicket?.id === t.id;
                const hasUnread = (t.unreadForUser || 0) > 0;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => {
                      setCreatingNew(false);
                      onSelectTicket(t.id);
                      setMobilePane('thread');
                    }}
                    className={`w-full text-left p-4 transition-colors space-y-1.5 ${
                      isSelected
                        ? 'bg-sky-400/15 border-l-4 border-l-sky-300'
                        : hasUnread
                        ? 'bg-amber-400/[0.08] hover:bg-amber-400/[0.12]'
                        : 'hover:bg-sky-400/[0.06]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                          t.status === 'open'
                            ? 'bg-emerald-500/20 text-emerald-200'
                            : 'bg-slate-600/30 text-slate-300'
                        }`}
                      >
                        {t.status === 'open' ? 'Nyitott' : 'Lezárva'}
                      </span>
                      <span className="text-[11px] text-slate-400">
                        {formatDateHu(t.lastMessageAt || t.createdAt)}
                      </span>
                    </div>

                    <div className="flex items-start justify-between gap-2">
                      <p className="font-bold text-sm text-white line-clamp-1">{t.subject}</p>
                      {hasUnread && (
                        <span className="px-2 py-0.5 rounded-md bg-amber-300 text-slate-950 text-[10px] font-extrabold shrink-0 animate-pulse">
                          Új válasz ({t.unreadForUser})
                        </span>
                      )}
                    </div>

                    <p className="text-[11px] text-sky-300 font-medium">
                      {getSupportCategoryLabel(t.category)}
                    </p>
                    <p className="text-xs text-slate-300 line-clamp-2">{t.lastMessageText}</p>
                  </button>
                );
              })
            )}
          </div>
        </aside>

        {/* Right: New Ticket Form OR Selected Ticket Conversation */}
        <section
          className={`lg:col-span-8 rounded-3xl border border-sky-200/20 bg-[#081734]/95 overflow-hidden flex flex-col min-h-[520px] max-h-[72vh] ${
            mobilePane === 'list' ? 'hidden lg:flex' : 'flex'
          }`}
        >
          {creatingNew || (!selectedTicket && sortedTickets.length === 0) ? (
            <form onSubmit={(e) => void handleCreateTicket(e)} className="p-5 sm:p-7 space-y-4 overflow-y-auto">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-xl font-extrabold text-white">
                    Új segítségkérés küldése
                  </h2>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Kérdésedet közvetlenül megkapja a HóTikTok tulajdonosa az adminisztrációs központban és e-mailben is.
                  </p>
                </div>
                {sortedTickets.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setCreatingNew(false);
                      setMobilePane('list');
                    }}
                    className="min-h-[38px] px-3 rounded-xl border border-sky-200/20 text-xs text-slate-300 hover:text-white"
                  >
                    Vissza
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-sky-200 mb-1">
                    Témakör *
                  </label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as SupportCategory)}
                    className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#040e21] border border-sky-200/25 text-sm text-white"
                  >
                    {SUPPORT_CATEGORIES.map((c) => (
                      <option key={c.value} value={c.value}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-sky-200 mb-1">
                    Jegy tárgya *
                  </label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={120}
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    placeholder="pl. Nem tudom megváltoztatni a profilképem"
                    className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#040e21] border border-sky-200/25 text-sm text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-sky-200 mb-1">
                  Részletes üzenet *
                </label>
                <textarea
                  rows={6}
                  required
                  minLength={2}
                  maxLength={2000}
                  value={messageText}
                  onChange={(e) => setMessageText(e.target.value)}
                  placeholder="Írd le pontosan, miben segíthetünk..."
                  className="w-full p-3.5 rounded-xl bg-[#040e21] border border-sky-200/25 text-sm text-white leading-relaxed"
                />
              </div>

              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="submit"
                  disabled={submittingNew}
                  className="min-h-[46px] px-6 rounded-xl bg-sky-400 hover:bg-sky-300 text-slate-950 font-extrabold text-sm flex items-center gap-2 disabled:opacity-50"
                >
                  <Send className="w-4 h-4" />
                  <span>{submittingNew ? 'Küldés...' : 'Segítségkérés elküldése'}</span>
                </button>
              </div>
            </form>
          ) : selectedTicket ? (
            <>
              {/* Thread Header */}
              <div className="px-5 py-4 border-b border-sky-200/15 bg-[#06132b]/80 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <button
                    type="button"
                    onClick={() => setMobilePane('list')}
                    aria-label="Vissza a jegyekhez"
                    className="lg:hidden min-w-[40px] min-h-[40px] rounded-xl border border-sky-200/20 flex items-center justify-center text-sky-200"
                  >
                    <ArrowLeft className="w-4 h-4" />
                  </button>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h2 className="font-display text-base sm:text-lg font-extrabold text-white truncate">
                        {selectedTicket.subject}
                      </h2>
                      <span
                        className={`px-2 py-0.5 rounded text-[11px] font-bold ${
                          selectedTicket.status === 'open'
                            ? 'bg-emerald-500/20 text-emerald-200'
                            : 'bg-slate-600/35 text-slate-300'
                        }`}
                      >
                        {selectedTicket.status === 'open' ? 'Nyitott jegy' : 'Lezárt jegy'}
                      </span>
                    </div>
                    <p className="text-xs text-slate-400">
                      {getSupportCategoryLabel(selectedTicket.category)} · Azonosító: #{selectedTicket.id.slice(-6)}
                    </p>
                  </div>
                </div>
              </div>

              {/* Conversation Thread */}
              <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-3 bg-[#040e21]/50">
                {messages.map((msg) => {
                  const isUser = msg.senderRole === 'user';
                  return (
                    <div
                      key={msg.id}
                      className={`flex items-end gap-2.5 ${isUser ? 'justify-end' : 'justify-start'}`}
                    >
                      {!isUser && (
                        <div className="w-8 h-8 rounded-full bg-amber-300/20 border border-amber-300/40 flex items-center justify-center shrink-0">
                          <ShieldCheck className="w-4 h-4 text-amber-300" />
                        </div>
                      )}

                      <div
                        className={`max-w-[82%] sm:max-w-[72%] rounded-2xl px-4 py-3 space-y-1.5 border ${
                          isUser
                            ? 'bg-sky-400/20 border-sky-300/35 text-white rounded-br-sm'
                            : 'bg-[#0b2046] border-amber-300/35 text-slate-100 rounded-bl-sm shadow-lg'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-3 text-[11px]">
                          <span
                            className={`font-bold ${
                              isUser ? 'text-sky-200' : 'text-amber-300'
                            }`}
                          >
                            {isUser ? `${msg.senderName} (Te)` : `${msg.senderName} · Tulajdonos`}
                          </span>
                          <span className="text-slate-400">{formatDateHu(msg.createdAt)}</span>
                        </div>
                        <p className="text-sm leading-relaxed whitespace-pre-wrap break-words">
                          {msg.text}
                        </p>
                      </div>

                      {isUser && (
                        <img
                          src={currentUserProfile.avatarUrl || ASSET_IMAGES.santaWelcome}
                          alt={currentUserProfile.displayName}
                          referrerPolicy="no-referrer"
                          className="w-8 h-8 rounded-full object-cover border border-sky-300/35 shrink-0"
                        />
                      )}
                    </div>
                  );
                })}
                <div ref={messagesEndRef} />
              </div>

              {/* Reply Box or Closed Notice */}
              {selectedTicket.status === 'open' ? (
                <form
                  onSubmit={(e) => void handleSendReply(e)}
                  className="p-4 border-t border-sky-200/15 bg-[#06132b]/90 flex flex-col sm:flex-row items-stretch sm:items-end gap-2.5"
                >
                  <textarea
                    rows={2}
                    maxLength={2000}
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    placeholder="Írd meg a válaszodat a tulajdonosnak..."
                    className="flex-1 p-3 rounded-xl bg-[#040e21] border border-sky-200/25 text-sm text-white resize-none"
                  />
                  <button
                    type="submit"
                    disabled={sendingReply || !replyText.trim()}
                    className="min-h-[46px] px-5 rounded-xl bg-sky-400 hover:bg-sky-300 text-slate-950 font-extrabold text-xs sm:text-sm flex items-center justify-center gap-2 disabled:opacity-45 shrink-0"
                  >
                    <Send className="w-4 h-4" />
                    <span>{sendingReply ? 'Küldés...' : 'Válasz küldése'}</span>
                  </button>
                </form>
              ) : (
                <div className="p-4 border-t border-sky-200/15 bg-[#06132b]/95 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-2 text-xs text-slate-300">
                    <Lock className="w-4 h-4 text-slate-400 shrink-0" />
                    <span>
                      Ez a jegy le lett zárva. Ha további segítségre van szükséged, nyiss új segítségkérést!
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setCreatingNew(true)}
                    className="min-h-[40px] px-4 rounded-xl bg-sky-400/20 border border-sky-300/35 text-xs font-bold text-sky-200 hover:bg-sky-400/30 shrink-0"
                  >
                    Új jegy nyitása
                  </button>
                </div>
              )}
            </>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-3">
              <CheckCircle2 className="w-8 h-8 text-sky-300" />
              <p className="text-sm text-slate-300">
                Válassz egy jegyet a bal oldalon, vagy hozz létre új segítségkérést.
              </p>
              <div className="inline-flex items-center gap-1.5 text-xs text-slate-400">
                <Clock className="w-3.5 h-3.5" />
                <span>Minden üzenet valós időben mentésre kerül.</span>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
