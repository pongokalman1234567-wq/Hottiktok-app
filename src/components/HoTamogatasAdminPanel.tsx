import { useEffect, useMemo, useRef, useState } from 'react';
import { collection, onSnapshot, orderBy, query } from 'firebase/firestore';
import {
  ArrowLeft,
  CheckCircle2,
  LifeBuoy,
  Lock,
  Mail,
  RotateCcw,
  Search,
  Send,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import { ASSET_IMAGES } from '../data/defaults';
import { ADMIN_EMAIL, auth, db } from '../lib/firebase';
import {
  fetchSupportEmailStatus,
  getSupportCategoryLabel,
  markSupportTicketReadByOwner,
  ownerSetSupportTicketStatus,
  sendSupportOwnerReply,
  verifyOwnerServerAccess,
} from '../services/hotiktokService';
import { PublicProfile, SupportMessage, SupportTicket } from '../types';

interface HoTamogatasAdminPanelProps {
  currentUserProfile: PublicProfile | null;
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

export function HoTamogatasAdminPanel({
  currentUserProfile,
  onNotifyToast,
}: HoTamogatasAdminPanelProps) {
  const [verifying, setVerifying] = useState(true);
  const [serverVerified, setServerVerified] = useState(false);
  const [verifyError, setVerifyError] = useState('');

  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [selectedTicketId, setSelectedTicketId] = useState<string | null>(null);
  const [messages, setMessages] = useState<SupportMessage[]>([]);
  const [statusFilter, setStatusFilter] = useState<'all' | 'unread' | 'open' | 'closed'>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const [replyText, setReplyText] = useState('');
  const [sendingReply, setSendingReply] = useState(false);
  const [togglingStatus, setTogglingStatus] = useState(false);
  const [mobilePane, setMobilePane] = useState<'list' | 'thread'>('list');
  const [emailStatus, setEmailStatus] = useState<{ configured: boolean; targetEmail: string }>({
    configured: false,
    targetEmail: 'krisztoferhangacsi233@gmail.com',
  });

  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  // Mandatory Server-Side Owner Verification before subscribing to support tickets
  useEffect(() => {
    let cancelled = false;
    async function verify() {
      setVerifying(true);
      const user = auth.currentUser;
      if (!user || !user.emailVerified || user.email?.toLowerCase() !== ADMIN_EMAIL) {
        if (!cancelled) {
          setServerVerified(false);
          setVerifyError('A HóTámogatás adminisztrációs központot kizárólag a weboldal tulajdonosa érheti el.');
          setVerifying(false);
        }
        return;
      }

      const res = await verifyOwnerServerAccess();
      if (!cancelled) {
        setServerVerified(res.isOwner);
        setVerifyError(res.error || '');
        setVerifying(false);
        if (res.isOwner) {
          void fetchSupportEmailStatus().then((st) => {
            if (!cancelled) setEmailStatus(st);
          });
        }
      }
    }
    void verify();
    return () => {
      cancelled = true;
    };
  }, []);

  // Subscribe to all support tickets once server-verified
  useEffect(() => {
    if (!serverVerified) return;

    const unsub = onSnapshot(
      query(collection(db, 'supportTickets'), orderBy('lastMessageAt', 'desc')),
      (snap) => {
        setTickets(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<SupportTicket, 'id'>),
          }))
        );
      },
      () => setTickets([])
    );

    return () => unsub();
  }, [serverVerified]);

  const filteredTickets = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return tickets.filter((t) => {
      if (statusFilter === 'unread' && !(t.unreadForOwner > 0)) return false;
      if (statusFilter === 'open' && t.status !== 'open') return false;
      if (statusFilter === 'closed' && t.status !== 'closed') return false;
      if (!q) return true;
      return (
        t.subject.toLowerCase().includes(q) ||
        t.userDisplayName.toLowerCase().includes(q) ||
        t.username.toLowerCase().includes(q) ||
        (t.userEmail || '').toLowerCase().includes(q) ||
        t.id.toLowerCase().includes(q)
      );
    });
  }, [tickets, statusFilter, searchQuery]);

  const selectedTicket = useMemo(
    () => tickets.find((t) => t.id === selectedTicketId) || null,
    [tickets, selectedTicketId]
  );

  // Auto-select first ticket if none selected
  useEffect(() => {
    if (!selectedTicketId && filteredTickets.length > 0) {
      setSelectedTicketId(filteredTickets[0].id);
    }
  }, [selectedTicketId, filteredTickets]);

  // Subscribe to messages for the selected ticket & mark owner read
  useEffect(() => {
    if (!serverVerified || !selectedTicket) {
      setMessages([]);
      return;
    }

    if (selectedTicket.unreadForOwner > 0) {
      void markSupportTicketReadByOwner(selectedTicket);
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
  }, [serverVerified, selectedTicket?.id, selectedTicket?.unreadForOwner]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  if (verifying) {
    return (
      <div className="rounded-2xl border border-sky-200/20 bg-[#040e21]/90 p-8 text-center space-y-3">
        <ShieldCheck className="w-8 h-8 text-amber-300 mx-auto animate-pulse" />
        <p className="text-sm font-semibold text-white">
          Tulajdonosi jogosultság ellenőrzése...
        </p>
      </div>
    );
  }

  if (!serverVerified) {
    return (
      <div className="rounded-2xl border border-rose-400/35 bg-[#040e21]/95 p-8 text-center space-y-3">
        <ShieldAlert className="w-9 h-9 text-rose-400 mx-auto" />
        <h3 className="font-display text-lg font-extrabold text-white">Hozzáférés megtagadva</h3>
        <p className="text-xs sm:text-sm text-slate-300">
          {verifyError || 'Kizárólag a weboldal hitelesített tulajdonosa kezelheti a HóTámogatás jegyeket.'}
        </p>
      </div>
    );
  }

  const unreadTicketsCount = tickets.filter((t) => (t.unreadForOwner || 0) > 0).length;
  const openCount = tickets.filter((t) => t.status === 'open').length;
  const closedCount = tickets.filter((t) => t.status === 'closed').length;

  const ownerUid = auth.currentUser?.uid || '';
  const ownerEmail = auth.currentUser?.email || ADMIN_EMAIL;
  const ownerName = currentUserProfile?.displayName || 'Krisztofer';

  const handleSendOwnerReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTicket || !replyText.trim()) return;
    setSendingReply(true);
    try {
      await sendSupportOwnerReply({
        ticket: selectedTicket,
        ownerUid,
        ownerName,
        ownerAvatar: currentUserProfile?.avatarUrl,
        text: replyText,
      });
      setReplyText('');
      onNotifyToast(`Válasz elküldve ${selectedTicket.userDisplayName} részére!`);
    } catch (err) {
      onNotifyToast(err instanceof Error ? err.message : 'Válasz küldése sikertelen.');
    } finally {
      setSendingReply(false);
    }
  };

  const handleToggleTicketStatus = async () => {
    if (!selectedTicket) return;
    const nextStatus = selectedTicket.status === 'open' ? 'closed' : 'open';
    setTogglingStatus(true);
    try {
      await ownerSetSupportTicketStatus({
        ticket: selectedTicket,
        nextStatus,
        ownerUid,
        ownerEmail,
      });
      onNotifyToast(
        nextStatus === 'closed'
          ? 'Támogatási jegy sikeresen lezárva.'
          : 'Támogatási jegy újranyitva.'
      );
    } catch (err) {
      onNotifyToast(err instanceof Error ? err.message : 'Állapotmódosítás sikertelen.');
    } finally {
      setTogglingStatus(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Admin Header & Email Notice */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-4 border-b border-sky-200/15">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <LifeBuoy className="w-5 h-5 text-amber-300" />
            <h3 className="font-display text-xl font-extrabold text-white">
              HóTámogatás · Beérkezett jegyek ({tickets.length})
            </h3>
            {unreadTicketsCount > 0 && (
              <span className="px-2.5 py-0.5 rounded-md bg-amber-300 text-slate-950 text-xs font-extrabold">
                {unreadTicketsCount} új válasz / jegy
              </span>
            )}
          </div>
          <p className="text-xs text-slate-300">
            Kétirányú ügyfélszolgálat — minden válasz elmentődik, és a felhasználó azonnal értesítést kap róla.
          </p>
        </div>

        <div className="rounded-xl border border-sky-200/20 bg-[#040e21]/90 px-3.5 py-2.5 text-xs flex items-center gap-2.5 shrink-0">
          <Mail className={`w-4 h-4 shrink-0 ${emailStatus.configured ? 'text-emerald-300' : 'text-amber-300'}`} />
          <div>
            <p className="text-slate-200 font-semibold">
              E-mail értesítés: <span className="text-sky-300">{emailStatus.targetEmail}</span>
            </p>
            <p className="text-[11px] text-slate-400">
              {emailStatus.configured
                ? 'SMTP küldés aktív minden új jegyre és felhasználói válaszra.'
                : 'SMTP hitelesítésre vár (állítsd be a SMTP_USER és SMTP_PASS változókat a kimenő e-mailhez).'}
            </p>
          </div>
        </div>
      </div>

      {/* Filters & Search */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { id: 'all' as const, label: `Összes (${tickets.length})` },
            { id: 'unread' as const, label: `Új válasz (${unreadTicketsCount})` },
            { id: 'open' as const, label: `Nyitott (${openCount})` },
            { id: 'closed' as const, label: `Lezárva (${closedCount})` },
          ].map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setStatusFilter(f.id)}
              className={`min-h-[36px] px-3 rounded-xl text-xs font-bold transition-colors ${
                statusFilter === f.id
                  ? 'bg-amber-300 text-slate-950'
                  : 'bg-[#040e21] border border-sky-200/15 text-slate-300 hover:text-white'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Keresés tárgy, név, @username..."
            className="w-full min-h-[38px] pl-9 pr-3 rounded-xl bg-[#040e21] border border-sky-200/20 text-xs text-white"
          />
        </div>
      </div>

      {/* Split Inbox & Conversation View */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        {/* Ticket List */}
        <div
          className={`lg:col-span-5 rounded-2xl border border-sky-200/20 bg-[#040e21]/90 overflow-hidden flex flex-col min-h-[440px] max-h-[65vh] ${
            mobilePane === 'thread' ? 'hidden lg:flex' : 'flex'
          }`}
        >
          <div className="flex-1 overflow-y-auto divide-y divide-sky-200/10">
            {filteredTickets.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-400">
                Nincs a szűrésnek megfelelő támogatási jegy.
              </div>
            ) : (
              filteredTickets.map((t) => {
                const isSelected = selectedTicket?.id === t.id;
                const hasNewReply = (t.unreadForOwner || 0) > 0;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => {
                      setSelectedTicketId(t.id);
                      setMobilePane('thread');
                    }}
                    className={`w-full text-left p-4 space-y-1.5 transition-colors ${
                      isSelected
                        ? 'bg-sky-400/15 border-l-4 border-l-amber-300'
                        : hasNewReply
                        ? 'bg-amber-400/[0.08] hover:bg-amber-400/[0.12]'
                        : 'hover:bg-sky-400/[0.05]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                            t.status === 'open'
                              ? 'bg-emerald-500/20 text-emerald-200'
                              : 'bg-slate-600/35 text-slate-300'
                          }`}
                        >
                          {t.status === 'open' ? 'Nyitott' : 'Lezárva'}
                        </span>
                        {hasNewReply && (
                          <span className="px-2 py-0.5 rounded bg-amber-300 text-slate-950 text-[10px] font-extrabold">
                            {(t.messagesCount || 1) <= 1
                              ? 'Új jegy'
                              : `Új válasz (${t.unreadForOwner})`}
                          </span>
                        )}
                      </div>
                      <span className="text-[11px] text-slate-400">
                        {formatDateHu(t.lastMessageAt || t.createdAt)}
                      </span>
                    </div>

                    <p className="font-bold text-sm text-white line-clamp-1">{t.subject}</p>
                    <p className="text-xs text-sky-300 font-medium">
                      {t.userDisplayName} (@{t.username}) · {getSupportCategoryLabel(t.category)}
                    </p>
                    <p className="text-xs text-slate-300 line-clamp-2">{t.lastMessageText}</p>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Selected Ticket Conversation */}
        <div
          className={`lg:col-span-7 rounded-2xl border border-sky-200/20 bg-[#040e21]/95 overflow-hidden flex flex-col min-h-[480px] max-h-[65vh] ${
            mobilePane === 'list' ? 'hidden lg:flex' : 'flex'
          }`}
        >
          {!selectedTicket ? (
            <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-2">
              <CheckCircle2 className="w-8 h-8 text-sky-300" />
              <p className="text-sm text-slate-300">
                Válassz egy jegyet a listából a teljes beszélgetés megtekintéséhez és válaszadáshoz.
              </p>
            </div>
          ) : (
            <>
              {/* Conversation Header */}
              <div className="px-4 sm:px-5 py-3.5 border-b border-sky-200/15 bg-[#081734]/90 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-2.5 min-w-0">
                  <button
                    type="button"
                    onClick={() => setMobilePane('list')}
                    aria-label="Vissza a jegylistához"
                    className="lg:hidden min-w-[38px] min-h-[38px] rounded-xl border border-sky-200/20 flex items-center justify-center text-sky-200 shrink-0"
                  >
                    <ArrowLeft className="w-4 h-4" />
                  </button>
                  <div className="min-w-0">
                    <h4 className="font-display font-extrabold text-sm sm:text-base text-white truncate">
                      {selectedTicket.subject}
                    </h4>
                    <p className="text-xs text-slate-300 truncate">
                      {selectedTicket.userDisplayName} (@{selectedTicket.username})
                      {selectedTicket.userEmail ? ` · ${selectedTicket.userEmail}` : ''}
                    </p>
                    <p className="text-[11px] text-sky-300">
                      {getSupportCategoryLabel(selectedTicket.category)} · #{selectedTicket.id.slice(-6)}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={togglingStatus}
                  onClick={() => void handleToggleTicketStatus()}
                  className={`min-h-[38px] px-3.5 rounded-xl text-xs font-extrabold flex items-center gap-1.5 shrink-0 self-start sm:self-auto ${
                    selectedTicket.status === 'open'
                      ? 'bg-rose-500/20 border border-rose-400/35 text-rose-200 hover:bg-rose-500/30'
                      : 'bg-emerald-500/20 border border-emerald-400/35 text-emerald-200 hover:bg-emerald-500/30'
                  }`}
                >
                  {selectedTicket.status === 'open' ? (
                    <>
                      <Lock className="w-3.5 h-3.5" />
                      <span>Jegy lezárása</span>
                    </>
                  ) : (
                    <>
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Jegy újranyitása</span>
                    </>
                  )}
                </button>
              </div>

              {/* Messages */}
              <div className="flex-1 overflow-y-auto p-4 space-y-3">
                {messages.map((msg) => {
                  const isOwnerMsg = msg.senderRole === 'owner';
                  return (
                    <div
                      key={msg.id}
                      className={`flex items-end gap-2.5 ${isOwnerMsg ? 'justify-end' : 'justify-start'}`}
                    >
                      {!isOwnerMsg && (
                        <img
                          src={selectedTicket.userAvatar || ASSET_IMAGES.santaWelcome}
                          alt={selectedTicket.userDisplayName}
                          referrerPolicy="no-referrer"
                          className="w-8 h-8 rounded-full object-cover border border-sky-300/35 shrink-0"
                        />
                      )}

                      <div
                        className={`max-w-[82%] rounded-2xl px-4 py-3 space-y-1 border ${
                          isOwnerMsg
                            ? 'bg-amber-400/15 border-amber-300/35 text-white rounded-br-sm'
                            : 'bg-[#081734] border-sky-300/25 text-slate-100 rounded-bl-sm'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-3 text-[11px]">
                          <span className={`font-bold ${isOwnerMsg ? 'text-amber-300' : 'text-sky-300'}`}>
                            {isOwnerMsg ? `${msg.senderName} (Tulajdonos)` : msg.senderName}
                          </span>
                          <span className="text-slate-400">{formatDateHu(msg.createdAt)}</span>
                        </div>
                        <p className="text-sm leading-relaxed whitespace-pre-wrap break-words">
                          {msg.text}
                        </p>
                      </div>

                      {isOwnerMsg && (
                        <div className="w-8 h-8 rounded-full bg-amber-300/20 border border-amber-300/40 flex items-center justify-center shrink-0">
                          <ShieldCheck className="w-4 h-4 text-amber-300" />
                        </div>
                      )}
                    </div>
                  );
                })}
                <div ref={messagesEndRef} />
              </div>

              {/* Owner Direct Reply Input */}
              <form
                onSubmit={(e) => void handleSendOwnerReply(e)}
                className="p-3.5 border-t border-sky-200/15 bg-[#081734]/95 space-y-2"
              >
                {selectedTicket.status === 'closed' && (
                  <p className="text-[11px] text-amber-300">
                    Megjegyzés: Ez a jegy le van zárva. Ha válaszolsz, a felhasználó látni fogja, vagy újranyithatod a jegyet felül.
                  </p>
                )}
                <div className="flex flex-col sm:flex-row items-stretch sm:items-end gap-2">
                  <textarea
                    rows={2}
                    maxLength={2000}
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    placeholder={`Válasz írása ${selectedTicket.userDisplayName} részére...`}
                    className="flex-1 p-3 rounded-xl bg-[#040e21] border border-sky-200/25 text-sm text-white resize-none"
                  />
                  <button
                    type="submit"
                    disabled={sendingReply || !replyText.trim()}
                    className="min-h-[44px] px-5 rounded-xl bg-amber-300 hover:bg-amber-200 text-slate-950 font-extrabold text-xs sm:text-sm flex items-center justify-center gap-2 disabled:opacity-45 shrink-0"
                  >
                    <Send className="w-4 h-4" />
                    <span>{sendingReply ? 'Küldés...' : 'Válasz küldése'}</span>
                  </button>
                </div>
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
