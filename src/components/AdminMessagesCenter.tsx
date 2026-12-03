import { useEffect, useMemo, useRef, useState } from 'react';
import { collection, onSnapshot, orderBy, query } from 'firebase/firestore';
import {
  ArrowLeft,
  Check,
  CheckCheck,
  Lock,
  Mail,
  MailOpen,
  MessageSquarePlus,
  Search,
  Send,
  ShieldAlert,
  ShieldCheck,
  User as UserIcon,
  X,
} from 'lucide-react';
import { ASSET_IMAGES } from '../data/defaults';
import { ADMIN_EMAIL, auth, db } from '../lib/firebase';
import {
  markOwnerDirectThreadReadByOwner,
  ownerSetDirectThreadReadState,
  sendOwnerDirectReply,
  verifyOwnerServerAccess,
} from '../services/hotiktokService';
import { OwnerDirectMessage, OwnerDirectThread, PublicProfile } from '../types';

interface AdminMessagesCenterProps {
  currentUserProfile: PublicProfile | null;
  profiles: PublicProfile[];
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
  const d = new Date(ms);
  const now = new Date();
  const sameDay =
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate();
  if (sameDay) {
    return d.toLocaleTimeString('hu-HU', { hour: '2-digit', minute: '2-digit' });
  }
  return d.toLocaleString('hu-HU', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function AdminMessagesCenter({
  currentUserProfile,
  profiles,
  onNotifyToast,
}: AdminMessagesCenterProps) {
  const [verifying, setVerifying] = useState(true);
  const [serverVerified, setServerVerified] = useState(false);
  const [verifyError, setVerifyError] = useState('');

  const [threads, setThreads] = useState<OwnerDirectThread[]>([]);
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);
  const [draftTargetUser, setDraftTargetUser] = useState<PublicProfile | null>(null);
  const [messages, setMessages] = useState<OwnerDirectMessage[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [readFilter, setReadFilter] = useState<'all' | 'unread' | 'read'>('all');
  const [mobilePane, setMobilePane] = useState<'list' | 'thread'>('list');

  const [replyText, setReplyText] = useState('');
  const [sendingReply, setSendingReply] = useState(false);
  const [togglingRead, setTogglingRead] = useState(false);
  const [showNewChatPicker, setShowNewChatPicker] = useState(false);
  const [userPickerSearch, setUserPickerSearch] = useState('');

  // Prevents auto-mark-read from immediately undoing an explicit "Olvasatlannak jelölés" click
  const manualUnreadLockRef = useRef<Set<string>>(new Set());
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  // Mandatory Server-Side Owner Verification before accessing any direct message threads
  useEffect(() => {
    let cancelled = false;
    async function verify() {
      setVerifying(true);
      const user = auth.currentUser;
      if (!user || !user.emailVerified || user.email?.toLowerCase() !== ADMIN_EMAIL) {
        if (!cancelled) {
          setServerVerified(false);
          setVerifyError(
            'Az adminisztrátori üzenetközponthoz kizárólag a weboldal tulajdonosa férhet hozzá.'
          );
          setVerifying(false);
        }
        return;
      }

      const res = await verifyOwnerServerAccess();
      if (!cancelled) {
        setServerVerified(res.isOwner);
        setVerifyError(res.error || '');
        setVerifying(false);
      }
    }
    void verify();
    return () => {
      cancelled = true;
    };
  }, []);

  // Real-time subscription to all owner direct message threads
  useEffect(() => {
    if (!serverVerified) return;

    const unsub = onSnapshot(
      query(collection(db, 'ownerDirectThreads'), orderBy('lastMessageAt', 'desc')),
      (snap) => {
        setThreads(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<OwnerDirectThread, 'id'>),
          }))
        );
      },
      () => setThreads([])
    );

    return () => unsub();
  }, [serverVerified]);

  const totalUnreadMessages = useMemo(
    () => threads.reduce((acc, t) => acc + (t.unreadForOwner || 0), 0),
    [threads]
  );
  const unreadThreadsCount = useMemo(
    () => threads.filter((t) => t.unreadForOwner > 0).length,
    [threads]
  );
  const readThreadsCount = useMemo(
    () => threads.filter((t) => t.unreadForOwner === 0).length,
    [threads]
  );

  const filteredThreads = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return threads.filter((t) => {
      if (readFilter === 'unread' && !(t.unreadForOwner > 0)) return false;
      if (readFilter === 'read' && t.unreadForOwner > 0) return false;
      if (!q) return true;
      return (
        t.username.toLowerCase().includes(q) ||
        t.userDisplayName.toLowerCase().includes(q) ||
        (t.userEmail || '').toLowerCase().includes(q) ||
        t.lastMessageText.toLowerCase().includes(q)
      );
    });
  }, [threads, readFilter, searchQuery]);

  const selectedThread = useMemo(
    () => threads.find((t) => t.userId === selectedUserId) || null,
    [threads, selectedUserId]
  );

  const activeTargetProfile: PublicProfile | null = useMemo(() => {
    if (selectedThread) {
      const fromProfiles = profiles.find((p) => p.uid === selectedThread.userId);
      if (fromProfiles) return fromProfiles;
      return {
        uid: selectedThread.userId,
        username: selectedThread.username,
        displayName: selectedThread.userDisplayName,
        avatarUrl: selectedThread.userAvatar,
        isPrivate: false,
        points: 0,
        rankName: 'Hópehely Újonc',
        followersCount: 0,
        followingCount: 0,
        likesCount: 0,
        isBanned: false,
      };
    }
    return draftTargetUser;
  }, [selectedThread, draftTargetUser, profiles]);

  // Auto-select first conversation on desktop if none selected yet
  useEffect(() => {
    if (!selectedUserId && !draftTargetUser && filteredThreads.length > 0 && window.innerWidth >= 1024) {
      setSelectedUserId(filteredThreads[0].userId);
    }
  }, [selectedUserId, draftTargetUser, filteredThreads]);

  // Real-time messages listener for the selected conversation
  useEffect(() => {
    const activeUid = selectedThread?.userId || draftTargetUser?.uid;
    if (!serverVerified || !activeUid) {
      setMessages([]);
      return;
    }

    const unsub = onSnapshot(
      query(
        collection(db, 'ownerDirectThreads', activeUid, 'messages'),
        orderBy('createdAt', 'asc')
      ),
      (snap) => {
        setMessages(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<OwnerDirectMessage, 'id'>),
          }))
        );
      },
      () => setMessages([])
    );

    return () => unsub();
  }, [serverVerified, selectedThread?.userId, draftTargetUser?.uid]);

  // Automatically mark messages read when owner opens or receives messages in the active conversation
  useEffect(() => {
    if (!serverVerified || !selectedThread) return;
    if (manualUnreadLockRef.current.has(selectedThread.userId)) return;
    const hasUnread =
      selectedThread.unreadForOwner > 0 || messages.some((m) => !m.isReadByOwner);
    if (hasUnread) {
      void markOwnerDirectThreadReadByOwner(selectedThread, messages);
    }
  }, [
    serverVerified,
    selectedThread?.userId,
    selectedThread?.unreadForOwner,
    messages.length,
  ]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, selectedThread?.userId, draftTargetUser?.uid]);

  const pickerCandidates = useMemo(() => {
    const ownerUid = auth.currentUser?.uid || currentUserProfile?.uid;
    const q = userPickerSearch.trim().toLowerCase();
    return profiles
      .filter((p) => p.uid !== ownerUid && !p.uid.startsWith('demo_'))
      .filter((p) => {
        if (!q) return true;
        return (
          p.username.toLowerCase().includes(q) ||
          p.displayName.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => a.displayName.localeCompare(b.displayName, 'hu'));
  }, [profiles, currentUserProfile?.uid, userPickerSearch]);

  if (verifying) {
    return (
      <div className="rounded-2xl border border-sky-200/20 bg-[#040e21]/90 p-8 text-center space-y-3">
        <ShieldCheck className="w-8 h-8 text-amber-300 mx-auto animate-pulse" />
        <p className="text-sm font-semibold text-white">
          Tulajdonosi üzenetközpont hitelesítése...
        </p>
      </div>
    );
  }

  if (!serverVerified) {
    return (
      <div className="rounded-2xl border border-rose-400/35 bg-[#040e21]/95 p-8 text-center space-y-3">
        <ShieldAlert className="w-10 h-10 text-rose-400 mx-auto" />
        <h3 className="font-display text-xl font-bold text-white">Hozzáférés megtagadva</h3>
        <p className="text-sm text-slate-300 max-w-md mx-auto">
          {verifyError ||
            'Az adminisztrátori üzenetközpontot kizárólag a weboldal tulajdonosa érheti el.'}
        </p>
      </div>
    );
  }

  const handleOpenThread = (userId: string) => {
    manualUnreadLockRef.current.delete(userId);
    setDraftTargetUser(null);
    setSelectedUserId(userId);
    setMobilePane('thread');
  };

  const handleStartChatWithUser = (user: PublicProfile) => {
    manualUnreadLockRef.current.delete(user.uid);
    const existing = threads.find((t) => t.userId === user.uid);
    if (existing) {
      setDraftTargetUser(null);
      setSelectedUserId(existing.userId);
    } else {
      setSelectedUserId(null);
      setDraftTargetUser(user);
    }
    setShowNewChatPicker(false);
    setUserPickerSearch('');
    setMobilePane('thread');
  };

  const handleSendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    const currentUser = auth.currentUser;
    if (!activeTargetProfile || !currentUser || sendingReply) return;
    if (!replyText.trim()) return;

    setSendingReply(true);
    manualUnreadLockRef.current.delete(activeTargetProfile.uid);
    try {
      await sendOwnerDirectReply({
        targetUser: activeTargetProfile,
        targetEmail: selectedThread?.userEmail,
        existingThread: selectedThread,
        ownerUid: currentUser.uid,
        ownerName: currentUserProfile?.displayName
          ? `${currentUserProfile.displayName} (Tulajdonos)`
          : 'HóTikTok Tulajdonos · Krisztofer',
        ownerAvatar: currentUserProfile?.avatarUrl,
        text: replyText,
      });
      setReplyText('');
      if (!selectedUserId) {
        setSelectedUserId(activeTargetProfile.uid);
        setDraftTargetUser(null);
      }
      onNotifyToast(`Válasz elküldve: ${activeTargetProfile.displayName}`);
    } catch (err) {
      onNotifyToast(err instanceof Error ? err.message : 'Válasz küldése sikertelen.');
    } finally {
      setSendingReply(false);
    }
  };

  const handleToggleReadState = async () => {
    if (!selectedThread || togglingRead) return;
    const markAsRead = selectedThread.unreadForOwner > 0;
    setTogglingRead(true);
    try {
      if (markAsRead) {
        manualUnreadLockRef.current.delete(selectedThread.userId);
      } else {
        manualUnreadLockRef.current.add(selectedThread.userId);
      }
      await ownerSetDirectThreadReadState(selectedThread, markAsRead, messages);
      onNotifyToast(
        markAsRead ? 'Beszélgetés olvasottnak jelölve.' : 'Beszélgetés olvasatlannak jelölve.'
      );
    } catch (err) {
      onNotifyToast(err instanceof Error ? err.message : 'Állapot módosítása sikertelen.');
    } finally {
      setTogglingRead(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header Banner */}
      <div className="rounded-2xl border border-sky-300/25 bg-gradient-to-r from-[#0c2754] via-[#091c3e] to-[#06132b] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 text-xs font-bold text-amber-300">
            <Lock className="w-3.5 h-3.5" />
            <span>Kizárólagos Tulajdonosi Üzenetközpont · Valós idejű kapcsolat</span>
          </div>
          <h2 className="font-display text-xl sm:text-2xl font-extrabold text-white flex items-center gap-2.5">
            <Mail className="w-5 h-5 text-sky-300" />
            <span>Adminisztrátori Üzenetek</span>
            {totalUnreadMessages > 0 && (
              <span className="px-2 py-0.5 rounded-md bg-rose-500 text-white text-xs font-mono font-extrabold tabular-nums">
                {totalUnreadMessages} olvasatlan
              </span>
            )}
          </h2>
          <p className="text-xs text-slate-300">
            Olvasd el a felhasználók közvetlen üzeneteit, szűrj felhasználónévre, és válaszolj nekik azonnal!
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowNewChatPicker((v) => !v)}
          className="min-h-[42px] px-4 rounded-xl bg-sky-400 hover:bg-sky-300 text-slate-950 font-bold text-xs flex items-center gap-2 self-start sm:self-auto shrink-0 transition-colors"
        >
          <MessageSquarePlus className="w-4 h-4" />
          <span>Új beszélgetés indítása</span>
        </button>
      </div>

      {/* Optional User Picker Modal / Drawer for Initiating New DM */}
      {showNewChatPicker && (
        <div className="rounded-2xl border border-sky-300/30 bg-[#040e21]/95 p-4 space-y-3 shadow-xl">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-display text-sm font-bold text-white">
              Válassz felhasználót új üzenet küldéséhez
            </h3>
            <button
              type="button"
              onClick={() => setShowNewChatPicker(false)}
              className="p-1.5 rounded-lg text-slate-400 hover:text-white"
              aria-label="Bezárás"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={userPickerSearch}
              onChange={(e) => setUserPickerSearch(e.target.value)}
              placeholder="Keresés @felhasználónév vagy név alapján..."
              className="w-full min-h-[40px] pl-9 pr-3 rounded-xl bg-[#081734] border border-sky-300/20 text-xs text-white placeholder:text-slate-400"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2 max-h-52 overflow-y-auto pr-1">
            {pickerCandidates.length === 0 ? (
              <p className="text-xs text-slate-400 py-4 col-span-full text-center">
                Nincs a keresésnek megfelelő regisztrált felhasználó.
              </p>
            ) : (
              pickerCandidates.map((u) => (
                <button
                  key={u.uid}
                  type="button"
                  onClick={() => handleStartChatWithUser(u)}
                  className="min-h-[48px] p-2.5 rounded-xl border border-sky-300/15 bg-[#081734] hover:border-sky-300/50 flex items-center gap-2.5 text-left transition-colors"
                >
                  <img
                    src={u.avatarUrl || ASSET_IMAGES.profileCover}
                    alt={u.displayName}
                    className="w-8 h-8 rounded-full object-cover shrink-0 border border-sky-200/25"
                  />
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-white truncate">{u.displayName}</p>
                    <p className="text-[11px] text-sky-300/80 truncate">@{u.username}</p>
                  </div>
                </button>
              ))
            )}
          </div>
        </div>
      )}

      {/* Search + Read/Unread Filter Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          {(
            [
              { id: 'all', label: `Összes (${threads.length})` },
              { id: 'unread', label: `Olvasatlan (${unreadThreadsCount})` },
              { id: 'read', label: `Olvasott (${readThreadsCount})` },
            ] as const
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setReadFilter(f.id)}
              className={`min-h-[38px] px-3.5 rounded-xl text-xs font-bold whitespace-nowrap transition-colors ${
                readFilter === f.id
                  ? f.id === 'unread'
                    ? 'bg-rose-500 text-white'
                    : 'bg-sky-400 text-slate-950'
                  : 'bg-[#040e21] border border-sky-200/15 text-slate-300 hover:text-white'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        <div className="relative w-full md:w-80">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Keresés felhasználónév (@nev) vagy név alapján..."
            className="w-full min-h-[40px] pl-10 pr-3.5 rounded-xl bg-[#040e21] border border-sky-200/20 text-xs text-white placeholder:text-slate-400 focus:outline-none focus:border-sky-300"
          />
        </div>
      </div>

      {/* Main Split View: User Thread List + Active Conversation */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* LEFT: Conversations List */}
        <div
          className={`lg:col-span-5 space-y-2.5 max-h-[640px] overflow-y-auto pr-1 ${
            mobilePane === 'thread' ? 'hidden lg:block' : 'block'
          }`}
        >
          {filteredThreads.length === 0 ? (
            <div className="rounded-2xl border border-sky-200/15 bg-[#040e21]/85 p-8 text-center space-y-2">
              <Mail className="w-8 h-8 text-sky-300/60 mx-auto" />
              <p className="text-sm font-bold text-white">Nincs megjeleníthető beszélgetés</p>
              <p className="text-xs text-slate-400">
                {searchQuery.trim()
                  ? 'Próbálj másik felhasználónévre keresni, vagy indíts új beszélgetést fent.'
                  : 'Amikor egy felhasználó ír neked, itt azonnal megjelenik piros jelzéssel.'}
              </p>
            </div>
          ) : (
            filteredThreads.map((t) => {
              const isSelected = activeTargetProfile?.uid === t.userId;
              const hasUnread = t.unreadForOwner > 0;
              return (
                <button
                  key={t.userId}
                  type="button"
                  onClick={() => handleOpenThread(t.userId)}
                  className={`w-full text-left p-3.5 rounded-2xl border transition-all ${
                    isSelected
                      ? 'bg-gradient-to-r from-sky-400/20 via-[#0e2752] to-slate-200/10 border-sky-300'
                      : hasUnread
                      ? 'bg-[#0b234d]/95 border-rose-400/50 hover:border-rose-300'
                      : 'bg-[#040e21]/85 border-sky-200/15 hover:border-sky-300/35'
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <div className="relative shrink-0">
                      <img
                        src={t.userAvatar || ASSET_IMAGES.profileCover}
                        alt={t.userDisplayName}
                        className="w-11 h-11 rounded-full object-cover border border-sky-200/30"
                      />
                      {hasUnread && (
                        <span className="absolute -top-1 -right-1 min-w-[20px] h-5 px-1 rounded-full bg-rose-500 text-white text-[10px] font-mono font-extrabold flex items-center justify-center shadow">
                          {t.unreadForOwner > 99 ? '99+' : t.unreadForOwner}
                        </span>
                      )}
                    </div>

                    <div className="flex-1 min-w-0 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <p className="font-display text-sm font-bold text-white truncate">
                            {t.userDisplayName}
                          </p>
                          <p className="text-[11px] font-semibold text-sky-300 truncate">
                            @{t.username}
                          </p>
                        </div>
                        <span className="text-[10px] font-mono text-slate-400 shrink-0">
                          {formatDateHu(t.lastMessageAt || t.updatedAt)}
                        </span>
                      </div>

                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs text-slate-300 truncate">
                          {t.lastMessageSenderRole === 'owner' ? 'Te: ' : ''}
                          {t.lastMessageText}
                        </p>
                        <span
                          className={`px-2 py-0.5 rounded-md text-[10px] font-bold shrink-0 ${
                            hasUnread
                              ? 'bg-rose-500/20 text-rose-200 border border-rose-400/40'
                              : 'bg-emerald-500/10 text-emerald-300 border border-emerald-400/25'
                          }`}
                        >
                          {hasUnread ? 'Olvasatlan' : 'Olvasott'}
                        </span>
                      </div>
                    </div>
                  </div>
                </button>
              );
            })
          )}
        </div>

        {/* RIGHT: Active Conversation Thread */}
        <div
          className={`lg:col-span-7 ${
            mobilePane === 'list' ? 'hidden lg:block' : 'block'
          }`}
        >
          {!activeTargetProfile ? (
            <div className="h-[540px] rounded-2xl border border-sky-200/15 bg-[#040e21]/85 flex flex-col items-center justify-center p-8 text-center space-y-3">
              <MailOpen className="w-10 h-10 text-sky-300/60" />
              <h3 className="font-display text-lg font-bold text-white">
                Válassz egy beszélgetést
              </h3>
              <p className="text-xs text-slate-400 max-w-sm">
                Kattints egy felhasználóra a bal oldali listából az üzenetei megnyitásához és a válaszadáshoz.
              </p>
            </div>
          ) : (
            <div className="rounded-2xl border border-sky-200/25 bg-[#040e21]/95 overflow-hidden flex flex-col h-[620px]">
              {/* Conversation Header */}
              <div className="p-4 border-b border-sky-200/15 bg-[#081a3a] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <button
                    type="button"
                    onClick={() => setMobilePane('list')}
                    className="lg:hidden min-w-[38px] min-h-[38px] rounded-xl border border-sky-200/20 flex items-center justify-center text-sky-200 shrink-0"
                    aria-label="Vissza a listához"
                  >
                    <ArrowLeft className="w-4 h-4" />
                  </button>
                  <img
                    src={activeTargetProfile.avatarUrl || ASSET_IMAGES.profileCover}
                    alt={activeTargetProfile.displayName}
                    className="w-10 h-10 rounded-full object-cover border border-sky-300/35 shrink-0"
                  />
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="font-display text-sm sm:text-base font-extrabold text-white truncate">
                        {activeTargetProfile.displayName}
                      </h3>
                      <span className="text-xs font-semibold text-sky-300">
                        @{activeTargetProfile.username}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-400 truncate flex items-center gap-1.5">
                      <UserIcon className="w-3 h-3 shrink-0" />
                      <span>
                        {selectedThread?.userEmail || 'Közvetlen tulajdonosi beszélgetés'}
                      </span>
                      {selectedThread && (
                        <>
                          <span>·</span>
                          <span
                            className={
                              selectedThread.unreadForOwner > 0
                                ? 'text-rose-300 font-bold'
                                : 'text-emerald-300 font-semibold'
                            }
                          >
                            {selectedThread.unreadForOwner > 0
                              ? `Olvasatlan (${selectedThread.unreadForOwner})`
                              : 'Olvasott'}
                          </span>
                        </>
                      )}
                    </p>
                  </div>
                </div>

                {selectedThread && (
                  <button
                    type="button"
                    disabled={togglingRead}
                    onClick={() => void handleToggleReadState()}
                    className={`min-h-[38px] px-3 rounded-xl border text-xs font-bold flex items-center gap-1.5 shrink-0 transition-colors ${
                      selectedThread.unreadForOwner > 0
                        ? 'bg-emerald-500/15 border-emerald-400/35 text-emerald-200 hover:bg-emerald-500/25'
                        : 'bg-rose-500/15 border-rose-400/35 text-rose-200 hover:bg-rose-500/25'
                    }`}
                  >
                    {selectedThread.unreadForOwner > 0 ? (
                      <>
                        <CheckCheck className="w-3.5 h-3.5" />
                        <span>Olvasottnak jelölés</span>
                      </>
                    ) : (
                      <>
                        <Mail className="w-3.5 h-3.5" />
                        <span>Olvasatlannak jelölés</span>
                      </>
                    )}
                  </button>
                )}
              </div>

              {/* Messages Feed */}
              <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-[radial-gradient(circle_at_top,_rgba(56,189,248,0.06),transparent_65%)]">
                {messages.length === 0 ? (
                  <div className="h-full flex flex-col items-center justify-center text-center space-y-2 text-slate-400">
                    <Mail className="w-8 h-8 text-sky-300/50" />
                    <p className="text-sm font-semibold text-white">
                      Még nincs üzenet ebben a beszélgetésben
                    </p>
                    <p className="text-xs max-w-xs">
                      Írj egy üzenetet {activeTargetProfile.displayName} (@
                      {activeTargetProfile.username}) részére alul!
                    </p>
                  </div>
                ) : (
                  messages.map((m) => {
                    const isOwnerMsg = m.senderRole === 'owner';
                    return (
                      <div
                        key={m.id}
                        className={`flex flex-col ${isOwnerMsg ? 'items-end' : 'items-start'}`}
                      >
                        <div className="flex items-center gap-1.5 mb-1 px-1">
                          <span
                            className={`text-[11px] font-bold ${
                              isOwnerMsg ? 'text-amber-300' : 'text-sky-200'
                            }`}
                          >
                            {isOwnerMsg ? 'Te (Tulajdonos)' : m.senderName}
                          </span>
                          <span className="text-[10px] text-slate-500 font-mono">
                            {formatDateHu(m.createdAt)}
                          </span>
                        </div>
                        <div
                          className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed whitespace-pre-wrap shadow ${
                            isOwnerMsg
                              ? 'bg-gradient-to-br from-amber-300/25 to-sky-400/20 border border-amber-300/35 text-white rounded-br-sm'
                              : 'bg-[#0c234d] border border-sky-200/25 text-slate-100 rounded-bl-sm'
                          }`}
                        >
                          {m.text}
                        </div>
                        {isOwnerMsg ? (
                          <span className="mt-1 px-1 text-[10px] text-slate-400 flex items-center gap-1">
                            {m.isReadByUser ? (
                              <>
                                <CheckCheck className="w-3 h-3 text-sky-300" />
                                <span>Elolvasta a felhasználó</span>
                              </>
                            ) : (
                              <>
                                <Check className="w-3 h-3 text-slate-400" />
                                <span>Kézbesítve</span>
                              </>
                            )}
                          </span>
                        ) : (
                          <span className="mt-1 px-1 text-[10px] text-slate-400">
                            {m.isReadByOwner ? 'Olvasva' : 'Új üzenet'}
                          </span>
                        )}
                      </div>
                    );
                  })
                )}
                <div ref={messagesEndRef} />
              </div>

              {/* Direct Reply Composer */}
              <form
                onSubmit={(e) => void handleSendReply(e)}
                className="p-3.5 border-t border-sky-200/15 bg-[#081734] flex items-end gap-2.5"
              >
                <textarea
                  rows={2}
                  maxLength={2000}
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      void handleSendReply(e);
                    }
                  }}
                  placeholder={`Írj közvetlen választ ${activeTargetProfile.displayName} (@${activeTargetProfile.username}) részére...`}
                  className="flex-1 min-h-[48px] max-h-28 px-3.5 py-2.5 rounded-xl bg-[#040e21] border border-sky-200/25 text-sm text-white placeholder:text-slate-400 focus:outline-none focus:border-sky-300 resize-none"
                />
                <button
                  type="submit"
                  disabled={sendingReply || !replyText.trim()}
                  className="min-h-[48px] px-4 rounded-xl bg-gradient-to-r from-sky-300 to-slate-200 hover:from-sky-200 hover:to-white text-slate-950 font-extrabold text-xs flex items-center gap-1.5 disabled:opacity-50 shrink-0 transition-all"
                >
                  <Send className="w-4 h-4" />
                  <span>{sendingReply ? 'Küldés...' : 'Válasz küldése'}</span>
                </button>
              </form>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
