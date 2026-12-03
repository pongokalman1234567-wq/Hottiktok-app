import { useEffect, useMemo, useRef, useState } from 'react';
import { collection, doc, onSnapshot, query, where } from 'firebase/firestore';
import {
  ArrowLeft,
  Coins,
  Eye,
  Flag,
  Gift,
  Heart,
  MessageCircle,
  Mic,
  MicOff,
  PhoneOff,
  Pin,
  Radio,
  RefreshCw,
  Send,
  Share2,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
  UserPlus,
  UserX,
  Video,
  VideoOff,
  X,
} from 'lucide-react';
import { HOELO_VIRTUAL_GIFTS } from '../data/defaults';
import { db } from '../lib/firebase';
import {
  HoEloBroadcasterSession,
  HoEloViewerSession,
  requestLiveCameraAndMic,
  stopMediaStream,
} from '../services/hoeloRealtime';
import {
  addLiveModerator,
  adminStopLiveStream,
  banLiveViewer,
  endLiveStream,
  hideLiveComment,
  likeLiveStream,
  removeLiveModerator,
  sendLiveComment,
  sendLiveVirtualGift,
  shareLiveStream,
  syncLiveStreamViewers,
  togglePinLiveComment,
} from '../services/hotiktokService';
import {
  HoCoinWallet,
  LiveBan,
  LiveComment,
  LiveGiftCatalogItem,
  LiveGiftRecord,
  LiveModerator,
  LiveStreamItem,
  LiveStreamPermission,
  PublicProfile,
} from '../types';

interface HoEloRoomProps {
  initialStream: LiveStreamItem;
  initialHostMedia?: MediaStream | null;
  currentUserProfile: PublicProfile | null;
  ownWallet: HoCoinWallet | null;
  ownPermission: LiveStreamPermission | null;
  creators: PublicProfile[];
  isOwner: boolean;
  isAdmin: boolean;
  commentsPaused?: boolean;
  onRequireAuth: () => void;
  onOpenReport: (target: {
    targetType: 'live_stream' | 'live_comment';
    targetId: string;
    streamId: string;
    label: string;
  }) => void;
  onOpenProfile: (uid: string) => void;
  onOpenHoCoinStore: () => void;
  onCloseRoom: () => void;
  onNotifyToast: (msg: string) => void;
}

function getCreatedSeconds(ts: unknown): number {
  const obj = ts as { seconds?: number; toMillis?: () => number } | undefined;
  if (obj && typeof obj.toMillis === 'function') return obj.toMillis() / 1000;
  if (obj && typeof obj.seconds === 'number') return obj.seconds;
  return 0;
}

export function HoEloRoom({
  initialStream,
  initialHostMedia = null,
  currentUserProfile,
  ownWallet,
  ownPermission,
  creators,
  isOwner,
  isAdmin,
  commentsPaused = false,
  onRequireAuth,
  onOpenReport,
  onOpenProfile,
  onOpenHoCoinStore,
  onCloseRoom,
  onNotifyToast,
}: HoEloRoomProps) {
  const [stream, setStream] = useState<LiveStreamItem>(initialStream);
  const [comments, setComments] = useState<LiveComment[]>([]);
  const [gifts, setGifts] = useState<LiveGiftRecord[]>([]);
  const [moderators, setModerators] = useState<LiveModerator[]>([]);
  const [isBannedInRoom, setIsBannedInRoom] = useState<LiveBan | null>(null);

  const [hostMedia, setHostMedia] = useState<MediaStream | null>(initialHostMedia);
  const [remoteMedia, setRemoteMedia] = useState<MediaStream | null>(null);
  const [fallbackFrame, setFallbackFrame] = useState<string | null>(null);
  const [hostOnline, setHostOnline] = useState<boolean>(initialStream.status === 'live');
  const [liveViewerCount, setLiveViewerCount] = useState<number>(initialStream.viewersCount || 1);
  const [micEnabled, setMicEnabled] = useState(true);
  const [camEnabled, setCamEnabled] = useState(true);
  const [facingMode, setFacingMode] = useState<'user' | 'environment'>('user');
  const [confirmEndOpen, setConfirmEndOpen] = useState(false);

  const [commentText, setCommentText] = useState('');
  const [sendingComment, setSendingComment] = useState(false);
  const [giftDrawerOpen, setGiftDrawerOpen] = useState(false);
  const [sendingGiftKey, setSendingGiftKey] = useState<string | null>(null);
  const [activeGiftBanner, setActiveGiftBanner] = useState<LiveGiftRecord | null>(null);
  const [modDrawerOpen, setModDrawerOpen] = useState(false);
  const [modSearch, setModSearch] = useState('');
  const [floatingReactions, setFloatingReactions] = useState<Array<{ id: string; emoji: string; left: number }>>([]);
  const [endedNotice, setEndedNotice] = useState<{ stoppedByAdmin: boolean; reason: string } | null>(null);

  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);
  const broadcasterRef = useRef<HoEloBroadcasterSession | null>(null);
  const viewerRef = useRef<HoEloViewerSession | null>(null);
  const hostMediaRef = useRef<MediaStream | null>(initialHostMedia);
  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const lastGiftIdRef = useRef<string | null>(null);

  const isHost = Boolean(currentUserProfile && currentUserProfile.uid === stream.hostId);
  const isMod = Boolean(
    currentUserProfile &&
      (moderators.some((m) => m.uid === currentUserProfile.uid) ||
        (stream.moderatorIds || []).includes(currentUserProfile.uid))
  );
  const canModerate = isHost || isMod || isAdmin || isOwner;

  const pushReaction = (emoji: string, id?: string) => {
    const item = {
      id: id || `${Date.now()}_${Math.random()}`,
      emoji,
      left: 15 + Math.floor(Math.random() * 68),
    };
    setFloatingReactions((prev) => [...prev.slice(-14), item]);
    window.setTimeout(() => {
      setFloatingReactions((prev) => prev.filter((r) => r.id !== item.id));
    }, 2400);
  };

  // Sync Firestore stream doc, comments, gifts, moderators, and personal ban status
  useEffect(() => {
    const unsubStream = onSnapshot(doc(db, 'liveStreams', initialStream.id), (snap) => {
      if (snap.exists()) {
        const next = { id: snap.id, ...(snap.data() as Omit<LiveStreamItem, 'id'>) };
        setStream(next);
        if (next.status !== 'live') {
          setEndedNotice({
            stoppedByAdmin: next.status === 'stopped_by_admin',
            reason:
              next.stopReason ||
              (next.status === 'stopped_by_admin'
                ? 'Az élő adást az adminisztrátor leállította.'
                : 'A közvetítő befejezte az élő adást.'),
          });
        }
      }
    });

    const unsubComments = onSnapshot(
      query(collection(db, 'liveStreams', initialStream.id, 'comments'), where('isHidden', '==', false)),
      (snap) => {
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<LiveComment, 'id'>),
        }));
        list.sort((a, b) => getCreatedSeconds(a.createdAt) - getCreatedSeconds(b.createdAt));
        setComments(list);
      },
      () => {}
    );

    const unsubGifts = onSnapshot(
      collection(db, 'liveStreams', initialStream.id, 'gifts'),
      (snap) => {
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<LiveGiftRecord, 'id'>),
        }));
        list.sort((a, b) => getCreatedSeconds(b.createdAt) - getCreatedSeconds(a.createdAt));
        setGifts(list);
        const latest = list[0];
        if (latest && latest.id !== lastGiftIdRef.current) {
          const isInitialLoad = lastGiftIdRef.current === null;
          lastGiftIdRef.current = latest.id;
          if (!isInitialLoad) {
            setActiveGiftBanner(latest);
            pushReaction(latest.giftEmoji, latest.id);
            window.setTimeout(() => {
              setActiveGiftBanner((prev) => (prev?.id === latest.id ? null : prev));
            }, 4200);
          }
        }
      },
      () => {}
    );

    const unsubMods = onSnapshot(
      collection(db, 'liveStreams', initialStream.id, 'moderators'),
      (snap) => {
        setModerators(snap.docs.map((d) => d.data() as LiveModerator));
      },
      () => {}
    );

    let unsubBan = () => {};
    if (currentUserProfile && currentUserProfile.uid !== initialStream.hostId) {
      unsubBan = onSnapshot(
        doc(db, 'liveStreams', initialStream.id, 'bans', currentUserProfile.uid),
        (snap) => {
          setIsBannedInRoom(snap.exists() ? (snap.data() as LiveBan) : null);
        },
        () => setIsBannedInRoom(null)
      );
    }

    return () => {
      unsubStream();
      unsubComments();
      unsubGifts();
      unsubMods();
      unsubBan();
    };
  }, [initialStream.id, initialStream.hostId, currentUserProfile?.uid]);

  // Auto-scroll live chat to bottom
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [comments.length]);

  // Attach host or viewer media stream to DOM <video>
  useEffect(() => {
    hostMediaRef.current = hostMedia;
    if (localVideoRef.current) {
      localVideoRef.current.srcObject = hostMedia;
      if (hostMedia) {
        void localVideoRef.current.play().catch(() => {});
      }
    }
  }, [hostMedia]);

  useEffect(() => {
    if (remoteVideoRef.current && remoteMedia) {
      remoteVideoRef.current.srcObject = remoteMedia;
      void remoteVideoRef.current.play().catch(() => {});
    }
  }, [remoteMedia]);

  // Connect WebRTC / WebSocket real-time session
  useEffect(() => {
    if (stream.status !== 'live') {
      broadcasterRef.current?.dispose();
      broadcasterRef.current = null;
      viewerRef.current?.dispose();
      viewerRef.current = null;
      if (hostMediaRef.current) {
        stopMediaStream(hostMediaRef.current);
        hostMediaRef.current = null;
        setHostMedia(null);
      }
      return;
    }

    if (isHost) {
      if (!hostMedia) return;
      const session = new HoEloBroadcasterSession({
        streamId: stream.id,
        displayName: currentUserProfile?.displayName || stream.hostDisplayName,
        stream: hostMedia,
        onViewerCountChange: (count) => {
          setLiveViewerCount(count);
          void syncLiveStreamViewers(stream.id, count, stream.peakViewersCount || 1);
        },
        onReaction: (emoji, id) => pushReaction(emoji, id),
        onStreamEnded: (stoppedByAdmin, reason) => {
          setEndedNotice({ stoppedByAdmin, reason });
          stopMediaStream(hostMediaRef.current);
          setHostMedia(null);
        },
        onError: (msg) => onNotifyToast(msg),
      });
      broadcasterRef.current = session;
      return () => {
        session.dispose();
        broadcasterRef.current = null;
      };
    }

    const viewerSession = new HoEloViewerSession({
      streamId: stream.id,
      displayName: currentUserProfile?.displayName || 'Vendég néző',
      onRemoteStream: (remote) => setRemoteMedia(remote),
      onFallbackFrame: (frame) => setFallbackFrame(frame),
      onViewerCountChange: (count) => setLiveViewerCount(count),
      onHostOnlineChange: (online) => setHostOnline(online),
      onReaction: (emoji, id) => pushReaction(emoji, id),
      onStreamEnded: (stoppedByAdmin, reason) => {
        setEndedNotice({ stoppedByAdmin, reason });
      },
    });
    viewerRef.current = viewerSession;

    return () => {
      viewerSession.dispose();
      viewerRef.current = null;
    };
  }, [isHost, hostMedia, stream.id, stream.status]);

  // Ensure camera/mic tracks are ALWAYS released when leaving the Live Room
  useEffect(() => {
    return () => {
      stopMediaStream(hostMediaRef.current);
      broadcasterRef.current?.dispose();
      viewerRef.current?.dispose();
    };
  }, []);

  const pinnedComment = useMemo(() => comments.find((c) => c.isPinned) || null, [comments]);

  const handleToggleMic = () => {
    const next = !micEnabled;
    setMicEnabled(next);
    broadcasterRef.current?.setMicEnabled(next);
  };

  const handleToggleCam = () => {
    const next = !camEnabled;
    setCamEnabled(next);
    broadcasterRef.current?.setCamEnabled(next);
  };

  const handleFlipCamera = async () => {
    const nextFacing = facingMode === 'user' ? 'environment' : 'user';
    try {
      const res = await requestLiveCameraAndMic({ facingMode: nextFacing });
      setFacingMode(nextFacing);
      broadcasterRef.current?.replaceMediaStream(res.stream);
      setHostMedia(res.stream);
      res.stream.getAudioTracks().forEach((t) => {
        t.enabled = micEnabled;
      });
      res.stream.getVideoTracks().forEach((t) => {
        t.enabled = camEnabled;
      });
    } catch (err) {
      onNotifyToast(err instanceof Error ? err.message : 'Nem sikerült kamerát váltani.');
    }
  };

  const handleReconnectHostCamera = async () => {
    try {
      const res = await requestLiveCameraAndMic({ facingMode });
      setHostMedia(res.stream);
      onNotifyToast('Kamera és mikrofon csatlakoztatva!');
    } catch (err) {
      onNotifyToast(err instanceof Error ? err.message : 'Kamera elindítása sikertelen.');
    }
  };

  const handleEndBroadcast = async () => {
    broadcasterRef.current?.endBroadcast();
    stopMediaStream(hostMediaRef.current);
    setHostMedia(null);
    await endLiveStream(stream.id);
    setConfirmEndOpen(false);
    onNotifyToast('Az élő adás sikeresen befejeződött.');
  };

  const handleAdminStop = async () => {
    await adminStopLiveStream({
      streamId: stream.id,
      reason: 'Tulajdonosi / adminisztrátori moderáció miatt leállítva.',
    });
    onNotifyToast('Az élő adás azonnal leállítva!');
  };

  const handleLike = async () => {
    if (stream.status !== 'live') return;
    pushReaction('❄️');
    pushReaction('❤️');
    broadcasterRef.current?.sendReaction('❄️');
    viewerRef.current?.sendReaction('❤️');
    if (currentUserProfile) {
      await likeLiveStream(stream.id, 1);
    }
  };

  const handleShare = async () => {
    const shareUrl = `${window.location.origin}/#hoelo=${stream.id}`;
    try {
      if (navigator.share) {
        await navigator.share({
          title: `HóÉlő: ${stream.title}`,
          text: `Nézd élőben ${stream.hostDisplayName} adását a HóTikTokon!`,
          url: shareUrl,
        });
      } else if (navigator.clipboard) {
        await navigator.clipboard.writeText(shareUrl);
      }
      if (currentUserProfile && stream.status === 'live') {
        await shareLiveStream(stream.id);
      }
      onNotifyToast('Élő adás linkje másolva! Küldd el barátaidnak!');
    } catch {
      onNotifyToast(`Élő adás link: ${shareUrl}`);
    }
  };

  const handleSendComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUserProfile) {
      onRequireAuth();
      return;
    }
    if (isBannedInRoom) {
      onNotifyToast('Ki vagy tiltva ebből az élő chatből.');
      return;
    }
    if (!commentText.trim() || sendingComment) return;

    setSendingComment(true);
    try {
      await sendLiveComment({
        streamId: stream.id,
        author: currentUserProfile,
        isHost,
        isModerator: isMod,
        text: commentText,
      });
      setCommentText('');
    } catch (err) {
      onNotifyToast(err instanceof Error ? err.message : 'Nem sikerült elküldeni a hozzászólást.');
    } finally {
      setSendingComment(false);
    }
  };

  const handleSendGift = async (gift: LiveGiftCatalogItem) => {
    if (!currentUserProfile) {
      onRequireAuth();
      return;
    }
    if (isHost) {
      onNotifyToast('Saját adásodnak nem küldhetsz ajándékot.');
      return;
    }
    if (ownPermission?.isMinorRestricted) {
      onNotifyToast('Kiskorú-védelmi korlátozás alatt álló fiókból fizetős ajándék nem küldhető.');
      return;
    }
    setSendingGiftKey(gift.key);
    try {
      await sendLiveVirtualGift({
        stream,
        sender: currentUserProfile,
        senderWallet: ownWallet,
        gift,
      });
      setGiftDrawerOpen(false);
      onNotifyToast(`Elküldtél egy ${gift.emoji} ${gift.name} ajándékot!`);
    } catch (err) {
      onNotifyToast(err instanceof Error ? err.message : 'Ajándékküldés sikertelen.');
    } finally {
      setSendingGiftKey(null);
    }
  };

  const modCandidates = useMemo(() => {
    const q = modSearch.trim().toLowerCase();
    return creators
      .filter((c) => c.uid !== stream.hostId && !c.isBanned)
      .filter((c) =>
        !q
          ? true
          : c.username.toLowerCase().includes(q) || c.displayName.toLowerCase().includes(q)
      )
      .slice(0, 12);
  }, [creators, stream.hostId, modSearch]);

  const effectiveEnded = stream.status !== 'live' || endedNotice !== null;

  return (
    <div className="max-w-7xl mx-auto px-3 sm:px-6 py-4 pb-24 md:pb-8 space-y-4">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-[#071530]/90 border border-sky-300/20 px-4 py-3 backdrop-blur-xl">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => {
              stopMediaStream(hostMediaRef.current);
              onCloseRoom();
            }}
            className="min-h-[40px] px-3 rounded-xl border border-sky-300/25 bg-[#040e21] text-slate-200 hover:text-white flex items-center gap-1.5 text-xs font-bold shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Vissza</span>
          </button>

          <button
            type="button"
            onClick={() => onOpenProfile(stream.hostId)}
            className="flex items-center gap-2.5 min-w-0 text-left"
          >
            <img
              src={stream.hostAvatar || stream.coverUrl}
              alt={stream.hostDisplayName}
              className="w-10 h-10 rounded-full object-cover border border-sky-300/40 shrink-0"
            />
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <p className="font-display font-bold text-sm text-white truncate">{stream.title}</p>
                {stream.familySafe && (
                  <span className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-emerald-500/15 border border-emerald-300/30 text-[10px] font-bold text-emerald-200 shrink-0">
                    <ShieldCheck className="w-3 h-3" />
                    Családbarát
                  </span>
                )}
              </div>
              <p className="text-xs text-sky-200/80 truncate">
                {stream.hostDisplayName} (@{stream.hostUsername}) · {stream.category}
              </p>
            </div>
          </button>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <span
            className={`px-2.5 py-1 rounded-lg text-xs font-extrabold flex items-center gap-1.5 ${
              effectiveEnded
                ? 'bg-slate-700/70 text-slate-300'
                : 'bg-rose-500 text-white shadow-lg shadow-rose-500/30'
            }`}
          >
            <Radio className="w-3.5 h-3.5" />
            <span>{effectiveEnded ? 'VÉGET ÉRT' : 'ÉLŐ'}</span>
          </span>

          <span className="px-2.5 py-1 rounded-lg bg-[#040e21] border border-sky-300/20 text-xs font-bold text-sky-100 flex items-center gap-1.5 font-mono tabular-nums">
            <Eye className="w-3.5 h-3.5 text-sky-300" />
            <span>{Math.max(liveViewerCount, stream.viewersCount || 1)} néző</span>
          </span>

          <button
            type="button"
            onClick={() => void handleShare()}
            className="min-h-[38px] px-3 rounded-xl border border-sky-300/25 bg-[#040e21] text-sky-200 hover:text-white text-xs font-bold flex items-center gap-1.5"
          >
            <Share2 className="w-3.5 h-3.5" />
            <span>Megosztás ({stream.sharesCount})</span>
          </button>

          {!isHost && (
            <button
              type="button"
              onClick={() => {
                if (!currentUserProfile) {
                  onRequireAuth();
                  return;
                }
                onOpenReport({
                  targetType: 'live_stream',
                  targetId: stream.id,
                  streamId: stream.id,
                  label: `HóÉlő adás: ${stream.title}`,
                });
              }}
              className="min-h-[38px] px-3 rounded-xl border border-amber-300/30 bg-amber-400/10 text-amber-200 hover:bg-amber-400/20 text-xs font-bold flex items-center gap-1.5"
            >
              <Flag className="w-3.5 h-3.5" />
              <span>Jelentés</span>
            </button>
          )}

          {(isOwner || isAdmin) && !effectiveEnded && (
            <button
              type="button"
              onClick={() => void handleAdminStop()}
              className="min-h-[38px] px-3 rounded-xl bg-rose-500 hover:bg-rose-400 text-white text-xs font-bold flex items-center gap-1.5"
            >
              <ShieldAlert className="w-3.5 h-3.5" />
              <span>Admin leállítás</span>
            </button>
          )}
        </div>
      </div>

      {/* Main Split Stage + Live Chat */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        {/* Video Stage */}
        <div className="lg:col-span-7 xl:col-span-8 flex flex-col gap-3">
          <div className="relative rounded-3xl overflow-hidden bg-[#030b1a] border border-sky-300/25 aspect-[9/12] sm:aspect-video flex items-center justify-center shadow-2xl">
            {isHost ? (
              hostMedia && camEnabled ? (
                <video
                  ref={localVideoRef}
                  muted
                  autoPlay
                  playsInline
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="flex flex-col items-center justify-center gap-3 p-6 text-center">
                  <img
                    src={stream.coverUrl}
                    alt={stream.title}
                    className="w-28 h-28 rounded-2xl object-cover border border-sky-300/30 opacity-80"
                  />
                  {!hostMedia && !effectiveEnded ? (
                    <button
                      type="button"
                      onClick={() => void handleReconnectHostCamera()}
                      className="min-h-[42px] px-5 rounded-xl bg-sky-400 hover:bg-sky-300 text-slate-950 font-bold text-sm flex items-center gap-2"
                    >
                      <Video className="w-4 h-4" />
                      <span>Kamera csatlakoztatása (engedélykérés)</span>
                    </button>
                  ) : (
                    <p className="text-sm text-sky-200 font-semibold">
                      Kamera szüneteltetve · Hang továbbra is aktív lehet
                    </p>
                  )}
                </div>
              )
            ) : remoteMedia ? (
              <video
                ref={remoteVideoRef}
                autoPlay
                playsInline
                controls={false}
                className="w-full h-full object-cover"
              />
            ) : fallbackFrame ? (
              <img
                src={fallbackFrame}
                alt={`${stream.hostDisplayName} élő közvetítése`}
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="relative w-full h-full flex flex-col items-center justify-center p-6 text-center">
                <img
                  src={stream.coverUrl}
                  alt={stream.title}
                  className="absolute inset-0 w-full h-full object-cover opacity-35 blur-sm"
                />
                <div className="relative z-10 max-w-sm rounded-2xl bg-[#071530]/90 border border-sky-300/30 p-5 space-y-2 backdrop-blur-md">
                  <Radio className="w-7 h-7 text-sky-300 mx-auto animate-pulse" />
                  <p className="font-display font-bold text-white text-base">
                    {hostOnline ? 'Valós idejű videójel csatlakoztatása...' : 'Várakozás a közvetítő jelére...'}
                  </p>
                  <p className="text-xs text-slate-300">
                    Amint a közvetítő kameraadatot küld, a kép valós időben megjelenik itt.
                  </p>
                </div>
              </div>
            )}

            {/* Floating Reactions */}
            <div className="pointer-events-none absolute inset-0 overflow-hidden">
              {floatingReactions.map((r) => (
                <span
                  key={r.id}
                  style={{ left: `${r.left}%` }}
                  className="absolute bottom-8 text-2xl animate-bounce drop-shadow-lg"
                >
                  {r.emoji}
                </span>
              ))}
            </div>

            {/* Live Gift Celebration Toast */}
            {activeGiftBanner && (
              <div className="absolute top-4 left-4 right-4 sm:right-auto sm:max-w-sm z-20 rounded-2xl bg-gradient-to-r from-[#0e2d61]/95 to-[#164285]/95 border border-amber-300/60 p-3 shadow-2xl flex items-center gap-3 backdrop-blur-md">
                <span className="text-3xl">{activeGiftBanner.giftEmoji}</span>
                <div className="min-w-0">
                  <p className="text-xs font-extrabold text-amber-200 truncate">
                    {activeGiftBanner.senderDisplayName} ajándékot küldött!
                  </p>
                  <p className="text-sm font-display font-bold text-white truncate">
                    {activeGiftBanner.giftName} (+{activeGiftBanner.coinCost} HóCoin)
                  </p>
                </div>
              </div>
            )}

            {/* Stream Ended / Admin Stopped Overlay */}
            {effectiveEnded && (
              <div className="absolute inset-0 z-30 bg-[#040e21]/90 backdrop-blur-md flex items-center justify-center p-6">
                <div className="max-w-md w-full rounded-2xl bg-[#081734] border border-sky-300/30 p-6 text-center space-y-4">
                  <div className="w-12 h-12 rounded-2xl bg-sky-400/15 border border-sky-300/30 flex items-center justify-center mx-auto">
                    {endedNotice?.stoppedByAdmin ? (
                      <ShieldAlert className="w-6 h-6 text-rose-300" />
                    ) : (
                      <Radio className="w-6 h-6 text-sky-300" />
                    )}
                  </div>
                  <h3 className="font-display text-xl font-bold text-white">
                    {endedNotice?.stoppedByAdmin ? 'Adminisztrátor leállította az adást' : 'Az élő adás véget ért'}
                  </h3>
                  <p className="text-sm text-slate-300">
                    {endedNotice?.reason || 'Köszönjük, hogy velünk tartottál a HóÉlőn!'}
                  </p>
                  <div className="grid grid-cols-3 gap-2 text-xs font-mono tabular-nums pt-1">
                    <div className="rounded-xl bg-[#040e21] p-2.5 border border-sky-300/15">
                      <p className="text-slate-400">Csúcs néző</p>
                      <p className="text-white font-bold text-sm mt-0.5">{stream.peakViewersCount}</p>
                    </div>
                    <div className="rounded-xl bg-[#040e21] p-2.5 border border-sky-300/15">
                      <p className="text-slate-400">Lájkok</p>
                      <p className="text-white font-bold text-sm mt-0.5">{stream.likesCount}</p>
                    </div>
                    <div className="rounded-xl bg-[#040e21] p-2.5 border border-sky-300/15">
                      <p className="text-slate-400">Ajándék HóCoin</p>
                      <p className="text-amber-300 font-bold text-sm mt-0.5">{stream.giftsCoinTotal}</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={onCloseRoom}
                    className="w-full min-h-[44px] rounded-xl bg-sky-400 hover:bg-sky-300 text-slate-950 font-bold text-sm"
                  >
                    Vissza a HóÉlő központba
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Control & Reaction Dock */}
          <div className="rounded-2xl bg-[#071530]/90 border border-sky-300/20 p-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 flex-wrap">
              {isHost && !effectiveEnded ? (
                <>
                  <button
                    type="button"
                    onClick={handleToggleMic}
                    className={`min-h-[40px] px-3.5 rounded-xl text-xs font-bold flex items-center gap-1.5 border ${
                      micEnabled
                        ? 'bg-[#040e21] border-sky-300/25 text-white'
                        : 'bg-rose-500/20 border-rose-400/40 text-rose-200'
                    }`}
                  >
                    {micEnabled ? <Mic className="w-4 h-4 text-sky-300" /> : <MicOff className="w-4 h-4" />}
                    <span>{micEnabled ? 'Mikrofon be' : 'Némítva'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleToggleCam}
                    className={`min-h-[40px] px-3.5 rounded-xl text-xs font-bold flex items-center gap-1.5 border ${
                      camEnabled
                        ? 'bg-[#040e21] border-sky-300/25 text-white'
                        : 'bg-rose-500/20 border-rose-400/40 text-rose-200'
                    }`}
                  >
                    {camEnabled ? <Video className="w-4 h-4 text-sky-300" /> : <VideoOff className="w-4 h-4" />}
                    <span>{camEnabled ? 'Kamera be' : 'Kamera ki'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => void handleFlipCamera()}
                    className="min-h-[40px] px-3.5 rounded-xl bg-[#040e21] border border-sky-300/25 text-sky-200 hover:text-white text-xs font-bold flex items-center gap-1.5"
                  >
                    <RefreshCw className="w-4 h-4" />
                    <span>Kamera váltás</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setModDrawerOpen(true)}
                    className="min-h-[40px] px-3.5 rounded-xl bg-[#040e21] border border-sky-300/25 text-sky-200 hover:text-white text-xs font-bold flex items-center gap-1.5"
                  >
                    <ShieldCheck className="w-4 h-4 text-emerald-300" />
                    <span>Moderátorok ({moderators.length})</span>
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => void handleLike()}
                    disabled={effectiveEnded}
                    className="min-h-[40px] px-4 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 border border-rose-400/40 text-rose-100 text-xs font-bold flex items-center gap-1.5 font-mono tabular-nums"
                  >
                    <Heart className="w-4 h-4 text-rose-400 fill-rose-400" />
                    <span>{stream.likesCount}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setGiftDrawerOpen((prev) => !prev)}
                    disabled={effectiveEnded}
                    className="min-h-[40px] px-4 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-extrabold flex items-center gap-1.5 shadow-lg shadow-amber-400/20"
                  >
                    <Gift className="w-4 h-4" />
                    <span>Ajándék küldése</span>
                  </button>
                </>
              )}
            </div>

            <div className="flex items-center gap-3 text-xs text-slate-300 font-mono tabular-nums">
              <span className="flex items-center gap-1">
                <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                {stream.giftsCoinTotal} HóCoin
              </span>
              <span className="flex items-center gap-1">
                <MessageCircle className="w-3.5 h-3.5 text-sky-300" />
                {stream.commentsCount}
              </span>

              {isHost && !effectiveEnded && (
                confirmEndOpen ? (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => void handleEndBroadcast()}
                      className="min-h-[38px] px-3 rounded-xl bg-rose-500 hover:bg-rose-400 text-white font-sans font-bold text-xs"
                    >
                      Befejezés megerősítése
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmEndOpen(false)}
                      className="min-h-[38px] px-2.5 rounded-xl border border-sky-300/25 text-slate-300 font-sans text-xs"
                    >
                      Mégsem
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmEndOpen(true)}
                    className="min-h-[40px] px-3.5 rounded-xl bg-rose-500 hover:bg-rose-400 text-white font-sans font-bold text-xs flex items-center gap-1.5"
                  >
                    <PhoneOff className="w-4 h-4" />
                    <span>Adás befejezése</span>
                  </button>
                )
              )}
            </div>
          </div>

          {/* Gift Drawer */}
          {giftDrawerOpen && !isHost && !effectiveEnded && (
            <div className="rounded-2xl bg-[#081734]/95 border border-amber-300/35 p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Gift className="w-4 h-4 text-amber-300" />
                  <h4 className="font-display font-bold text-sm text-white">
                    Virtuális ünnepi ajándék küldése
                  </h4>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-mono tabular-nums text-amber-200 font-bold flex items-center gap-1">
                    <Coins className="w-3.5 h-3.5" />
                    {(ownWallet?.balance ?? 0).toLocaleString('hu-HU')} HóCoin
                  </span>
                  <button
                    type="button"
                    onClick={onOpenHoCoinStore}
                    className="px-2.5 py-1 rounded-lg bg-amber-300/20 border border-amber-300/40 text-amber-200 text-xs font-bold"
                  >
                    Töltés
                  </button>
                </div>
              </div>

              {ownPermission?.isMinorRestricted ? (
                <p className="text-xs text-rose-200 bg-rose-500/15 border border-rose-400/30 rounded-xl p-3">
                  Kiskorú-védelmi korlátozás miatt ebből a fiókból fizetős HóCoin ajándék nem küldhető.
                </p>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                  {HOELO_VIRTUAL_GIFTS.map((gift) => (
                    <button
                      key={gift.key}
                      type="button"
                      disabled={sendingGiftKey === gift.key}
                      onClick={() => void handleSendGift(gift)}
                      className="rounded-xl bg-[#040e21] hover:bg-sky-400/15 border border-sky-300/20 hover:border-amber-300/50 p-3 text-center space-y-1 transition-colors"
                    >
                      <span className="text-2xl block">{gift.emoji}</span>
                      <p className="text-xs font-bold text-white truncate">{gift.name}</p>
                      <p className="text-[11px] font-mono tabular-nums text-amber-300 font-bold">
                        {gift.coinCost} HóCoin
                      </p>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Real-time Comments & Gifts Sidebar */}
        <div className="lg:col-span-5 xl:col-span-4 rounded-3xl bg-[#071530]/90 border border-sky-300/20 flex flex-col h-[520px] lg:h-[640px] overflow-hidden backdrop-blur-xl">
          <div className="px-4 py-3 border-b border-sky-300/15 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <MessageCircle className="w-4 h-4 text-sky-300" />
              <h3 className="font-display font-bold text-sm text-white">Valós idejű élő chat</h3>
            </div>
            <span className="text-[11px] text-emerald-200/90 flex items-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5" />
              Kiskorú-védett szűrő
            </span>
          </div>

          {pinnedComment && (
            <div className="px-4 py-2.5 bg-sky-400/15 border-b border-sky-300/25 flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="text-[10px] font-extrabold uppercase tracking-wider text-sky-200 flex items-center gap-1">
                  <Pin className="w-3 h-3" /> Kitűzött üzenet
                </p>
                <p className="text-xs text-white font-medium break-words">
                  <span className="text-sky-300 font-bold">{pinnedComment.authorDisplayName}: </span>
                  {pinnedComment.text}
                </p>
              </div>
              {canModerate && (
                <button
                  type="button"
                  onClick={() => void togglePinLiveComment(stream.id, pinnedComment.id, false)}
                  className="text-xs text-slate-300 hover:text-white shrink-0"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          )}

          {/* Recent Gifts Strip */}
          {gifts.length > 0 && (
            <div className="px-4 py-2 border-b border-sky-300/10 bg-[#040e21]/60 flex items-center gap-2 overflow-x-auto">
              {gifts.slice(0, 6).map((g) => (
                <span
                  key={g.id}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-amber-400/15 border border-amber-300/25 text-[11px] text-amber-100 whitespace-nowrap shrink-0"
                >
                  <span>{g.giftEmoji}</span>
                  <span className="font-bold">{g.senderDisplayName}</span>
                  <span className="font-mono text-amber-300">{g.coinCost}</span>
                </span>
              ))}
            </div>
          )}

          {/* Comments List */}
          <div className="flex-1 overflow-y-auto px-4 py-3 space-y-2.5">
            {comments.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center px-4 text-xs text-slate-400 space-y-1.5">
                <Sparkles className="w-5 h-5 text-sky-300/70" />
                <p>Még nincs élő hozzászólás. Köszöntsd elsőként a közvetítőt!</p>
              </div>
            ) : (
              comments.map((c) => (
                <div
                  key={c.id}
                  className="group rounded-xl bg-[#040e21]/75 border border-sky-300/10 px-3 py-2 space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="text-xs font-bold text-sky-200 truncate">
                        {c.authorDisplayName}
                      </span>
                      {c.isHost && (
                        <span className="px-1.5 py-0.5 rounded bg-sky-400/20 text-sky-200 text-[10px] font-bold">
                          Közvetítő
                        </span>
                      )}
                      {c.isModerator && !c.isHost && (
                        <span className="px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-200 text-[10px] font-bold">
                          Moderátor
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-1 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity shrink-0">
                      {canModerate && (
                        <>
                          <button
                            type="button"
                            title="Kitűzés"
                            onClick={() => void togglePinLiveComment(stream.id, c.id, !c.isPinned)}
                            className="p-1 rounded text-sky-300 hover:bg-sky-400/15"
                          >
                            <Pin className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            title="Komment elrejtése"
                            onClick={() => void hideLiveComment(stream.id, c.id, true)}
                            className="p-1 rounded text-amber-300 hover:bg-amber-400/15"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                          {c.authorId !== stream.hostId && (
                            <button
                              type="button"
                              title="Néző tiltása ebből az élő chatből"
                              onClick={async () => {
                                if (!currentUserProfile) return;
                                await banLiveViewer({
                                  streamId: stream.id,
                                  targetUid: c.authorId,
                                  targetUsername: c.authorUsername,
                                  reason: 'Moderátori tiltás élő chatben',
                                  bannedByUid: currentUserProfile.uid,
                                });
                                onNotifyToast(`@${c.authorUsername} letiltva ebből az élő adásból.`);
                              }}
                              className="p-1 rounded text-rose-300 hover:bg-rose-400/15"
                            >
                              <UserX className="w-3 h-3" />
                            </button>
                          )}
                        </>
                      )}
                      {currentUserProfile && c.authorId !== currentUserProfile.uid && (
                        <button
                          type="button"
                          title="Komment jelentése"
                          onClick={() =>
                            onOpenReport({
                              targetType: 'live_comment',
                              targetId: c.id,
                              streamId: stream.id,
                              label: `Élő komment (@${c.authorUsername}): ${c.text.slice(0, 40)}`,
                            })
                          }
                          className="p-1 rounded text-slate-400 hover:text-amber-300"
                        >
                          <Flag className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  </div>
                  <p className="text-xs text-slate-100 break-words leading-relaxed">{c.text}</p>
                </div>
              ))
            )}
            <div ref={chatEndRef} />
          </div>

          {/* Comment Composer */}
          <form onSubmit={handleSendComment} className="p-3 border-t border-sky-300/15 bg-[#040e21]/90 space-y-2">
            {isBannedInRoom ? (
              <p className="text-xs text-rose-300 text-center py-2">
                Moderátor által le lettél tiltva az élő chatből.
              </p>
            ) : commentsPaused && !isOwner ? (
              <p className="text-xs text-amber-200 text-center py-2">
                A hozzászólások átmenetileg szünetelnek.
              </p>
            ) : effectiveEnded ? (
              <p className="text-xs text-slate-400 text-center py-2">
                Az adás véget ért, a chat lezárult.
              </p>
            ) : (
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  maxLength={400}
                  value={commentText}
                  onChange={(e) => setCommentText(e.target.value)}
                  placeholder={currentUserProfile ? 'Írj élő hozzászólást...' : 'Jelentkezz be a chateléshez...'}
                  className="flex-1 min-h-[42px] px-3.5 rounded-xl bg-[#071530] border border-sky-300/20 text-xs sm:text-sm text-white focus:outline-none focus:border-sky-400"
                />
                <button
                  type="submit"
                  disabled={sendingComment}
                  className="min-h-[42px] min-w-[42px] px-3 rounded-xl bg-sky-400 hover:bg-sky-300 text-slate-950 font-bold flex items-center justify-center"
                >
                  <Send className="w-4 h-4" />
                </button>
              </div>
            )}
          </form>
        </div>
      </div>

      {/* Host Moderator Drawer Modal */}
      {modDrawerOpen && isHost && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-[#071630] border border-sky-300/25 p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-emerald-200 font-display font-bold">
                <ShieldCheck className="w-5 h-5" />
                <h3>Élő moderátorok kezelése</h3>
              </div>
              <button
                type="button"
                onClick={() => setModDrawerOpen(false)}
                className="min-h-[36px] min-w-[36px] rounded-lg flex items-center justify-center text-slate-300 hover:bg-sky-400/10"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {moderators.length > 0 && (
              <div className="space-y-2">
                <p className="text-xs font-bold text-sky-200">Aktív moderátorok</p>
                <div className="space-y-1.5 max-h-36 overflow-y-auto">
                  {moderators.map((m) => (
                    <div
                      key={m.uid}
                      className="flex items-center justify-between gap-2 rounded-xl bg-[#040e21] px-3 py-2 border border-sky-300/15"
                    >
                      <span className="text-xs text-white font-semibold truncate">
                        {m.displayName} (@{m.username})
                      </span>
                      <button
                        type="button"
                        onClick={async () => {
                          await removeLiveModerator(stream, m.uid);
                          onNotifyToast(`@${m.username} moderátori joga eltávolítva.`);
                        }}
                        className="px-2.5 py-1 rounded-lg bg-rose-500/20 text-rose-200 text-xs font-bold"
                      >
                        Eltávolítás
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="space-y-2">
              <p className="text-xs font-bold text-sky-200">Moderátor hozzáadása</p>
              <input
                type="text"
                value={modSearch}
                onChange={(e) => setModSearch(e.target.value)}
                placeholder="Keresés név vagy @felhasználónév alapján..."
                className="w-full min-h-[40px] px-3 rounded-xl bg-[#040e21] border border-sky-300/20 text-xs text-white"
              />
              <div className="space-y-1.5 max-h-48 overflow-y-auto">
                {modCandidates.map((cand) => {
                  const already = moderators.some((m) => m.uid === cand.uid);
                  return (
                    <div
                      key={cand.uid}
                      className="flex items-center justify-between gap-2 rounded-xl bg-[#040e21]/70 px-3 py-2 border border-sky-300/10"
                    >
                      <span className="text-xs text-slate-200 truncate">
                        {cand.displayName} (@{cand.username})
                      </span>
                      <button
                        type="button"
                        disabled={already}
                        onClick={async () => {
                          if (!currentUserProfile) return;
                          await addLiveModerator({
                            stream,
                            targetProfile: cand,
                            addedByUid: currentUserProfile.uid,
                          });
                          onNotifyToast(`${cand.displayName} mostantól moderátor az adásodban!`);
                        }}
                        className="px-2.5 py-1 rounded-lg bg-sky-400/20 text-sky-200 hover:bg-sky-400/30 disabled:opacity-40 text-xs font-bold flex items-center gap-1"
                      >
                        <UserPlus className="w-3 h-3" />
                        <span>{already ? 'Hozzáadva' : 'Hozzáadás'}</span>
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
