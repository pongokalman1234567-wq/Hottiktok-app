import { useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signOut, User } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  onSnapshot,
  orderBy,
  query,
  where,
} from 'firebase/firestore';
import {
  AlertTriangle,
  Bell,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Coins,
  Compass,
  Flame,
  Home,
  LifeBuoy,
  MessagesSquare,
  PauseCircle,
  PlusSquare,
  Radio,
  Shield,
  Snowflake,
  Timer,
  Trophy,
  User as UserIcon,
  Wrench,
} from 'lucide-react';
import { AuthModal } from './components/AuthModal';
import { AdminDashboard } from './components/AdminDashboard';
import { ChallengesView } from './components/ChallengesView';
import { ChristmasOnboardingFlow } from './components/ChristmasOnboardingFlow';
import { CommentsDrawer } from './components/CommentsDrawer';
import { DownloadPage } from './components/DownloadPage';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ExploreView } from './components/ExploreView';
import { HoCoinOwnerAdminView } from './components/HoCoinOwnerAdminView';
import { HoCoinStoreView } from './components/HoCoinStoreView';
import { HoEloRoom } from './components/HoEloRoom';
import { HoEloView } from './components/HoEloView';
import { formatCountdownParts } from './components/HoRendszerKozpont';
import { HoTamogatasView } from './components/HoTamogatasView';
import { MessengerView } from './components/MessengerView';
import { NotificationsView } from './components/NotificationsView';
import { OfflineIndicator } from './components/OfflineIndicator';
import { ProfileView } from './components/ProfileView';
import { PWAInstallButton } from './components/PWAInstallButton';
import { ReportModal } from './components/ReportModal';
import { ChristmasLights, SnowfallCanvas } from './components/SnowfallCanvas';
import { UploadModal } from './components/UploadModal';
import { VideoPlayerCard } from './components/VideoPlayerCard';
import {
  DEFAULT_CATEGORIES,
  DEFAULT_CHALLENGES,
  DEFAULT_CREATORS,
  DEFAULT_HOCOIN_PACKAGES,
  DEFAULT_HOCOIN_SETTINGS,
  DEFAULT_HOELO_SETTINGS,
  DEFAULT_RANKS,
  DEFAULT_RULES,
  DEFAULT_SYSTEM_CONTROL,
  DEFAULT_VIDEOS,
} from './data/defaults';
import { ADMIN_EMAIL, auth, db } from './lib/firebase';
import { stopMediaStream } from './services/hoeloRealtime';
import {
  incrementShareCount,
  ownerPublishScheduledHoKozlemeny,
  ownerSeedInitialHoCoinData,
  seedInitialFirestoreData,
  setUserPresence,
  toggleFavoriteVideo,
  toggleFollowCreator,
  toggleLikeVideo,
  verifyOwnerServerAccess,
} from './services/hotiktokService';
import {
  AppView,
  CategoryItem,
  ChallengeItem,
  GroupMembership,
  HoCoinPackage,
  HoCoinSetting,
  HoCoinTransaction,
  HoCoinWallet,
  HoEloSetting,
  HoKozlemeny,
  LiveStreamItem,
  LiveStreamPermission,
  NotificationItem,
  OwnerDirectThread,
  PublicProfile,
  RankItem,
  SiteRules,
  SupportTicket,
  SystemControlState,
  UserPresence,
  UserPrivate,
  VideoItem,
} from './types';

function isDownloadUrlLocation(): boolean {
  if (typeof window === 'undefined') return false;
  let normalizedPath = window.location.pathname.toLowerCase();
  try {
    normalizedPath = decodeURIComponent(window.location.pathname).toLowerCase();
  } catch {
    // keep raw lowercase pathname
  }
  normalizedPath = normalizedPath.replace(/\/+$/, '');
  const params = new URLSearchParams(window.location.search);
  return (
    normalizedPath === '/letoltes' ||
    normalizedPath === '/letoltes.html' ||
    normalizedPath === '/letöltés' ||
    window.location.hash.toLowerCase() === '#letoltes' ||
    params.has('letoltes') ||
    params.get('page') === 'letoltes'
  );
}

function MainApp() {
  const [view, setView] = useState<AppView>(() =>
    isDownloadUrlLocation() ? 'download' : 'feed'
  );
  const [feedFilter, setFeedFilter] = useState<'forYou' | 'following' | 'featured'>('forYou');
  const [activeIndex, setActiveIndex] = useState(0);

  // Firebase Auth & User State
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [userPrivate, setUserPrivate] = useState<UserPrivate | null>(null);
  const [ownProfile, setOwnProfile] = useState<PublicProfile | null>(null);
  const [hasAdminDoc, setHasAdminDoc] = useState(false);
  const [needsRegistrationCompletion, setNeedsRegistrationCompletion] = useState(false);
  const [hasEnteredApp, setHasEnteredApp] = useState(false);
  const [isDownloadRoute, setIsDownloadRoute] = useState<boolean>(() =>
    isDownloadUrlLocation()
  );

  // Domain Collections
  const [firestoreVideos, setFirestoreVideos] = useState<VideoItem[]>([]);
  const [firestoreProfiles, setFirestoreProfiles] = useState<PublicProfile[]>([]);
  const [firestoreCategories, setFirestoreCategories] = useState<CategoryItem[]>([]);
  const [firestoreRanks, setFirestoreRanks] = useState<RankItem[]>([]);
  const [firestoreChallenges, setFirestoreChallenges] = useState<ChallengeItem[]>([]);
  const [siteRules, setSiteRules] = useState<SiteRules>(DEFAULT_RULES);
  const [personalNotifs, setPersonalNotifs] = useState<NotificationItem[]>([]);
  const [broadcastNotifs, setBroadcastNotifs] = useState<NotificationItem[]>([]);
  const [ownerInboxNotifs, setOwnerInboxNotifs] = useState<NotificationItem[]>([]);
  const [groupMemberships, setGroupMemberships] = useState<GroupMembership[]>([]);
  const [presenceMap, setPresenceMap] = useState<Map<string, UserPresence>>(new Map());
  const [hocoinSetting, setHocoinSetting] = useState<HoCoinSetting>(DEFAULT_HOCOIN_SETTINGS);
  const [hocoinPackages, setHocoinPackages] = useState<HoCoinPackage[]>([]);
  const [ownWallet, setOwnWallet] = useState<HoCoinWallet | null>(null);
  const [ownHoCoinTxs, setOwnHoCoinTxs] = useState<HoCoinTransaction[]>([]);
  const [isServerVerifiedOwner, setIsServerVerifiedOwner] = useState(false);
  const [ownerVerifying, setOwnerVerifying] = useState(false);
  const [ownerVerifyAttempt, setOwnerVerifyAttempt] = useState(0);
  const [showHoCoinOwnerCenter, setShowHoCoinOwnerCenter] = useState(false);
  const [publishedAnnouncements, setPublishedAnnouncements] = useState<HoKozlemeny[]>([]);
  const [readBroadcastIds, setReadBroadcastIds] = useState<Set<string>>(new Set());
  const [userSupportTickets, setUserSupportTickets] = useState<SupportTicket[]>([]);
  const [selectedSupportTicketId, setSelectedSupportTicketId] = useState<string | null>(null);
  const [ownerUnreadSupportCount, setOwnerUnreadSupportCount] = useState(0);
  const [ownDirectThread, setOwnDirectThread] = useState<OwnerDirectThread | null>(null);
  const [ownerMessagesUnreadCount, setOwnerMessagesUnreadCount] = useState(0);
  const [openDirectChatInMessenger, setOpenDirectChatInMessenger] = useState(false);
  const [adminOpenMessagesSignal, setAdminOpenMessagesSignal] = useState(0);
  const [adminOpenSystemControlSignal, setAdminOpenSystemControlSignal] = useState(0);
  const [systemControl, setSystemControl] = useState<SystemControlState>(DEFAULT_SYSTEM_CONTROL);
  const [systemNowMs, setSystemNowMs] = useState(() => Date.now());
  const [liveStreams, setLiveStreams] = useState<LiveStreamItem[]>([]);
  const [ownLiveHistory, setOwnLiveHistory] = useState<LiveStreamItem[]>([]);
  const [hoeloSetting, setHoeloSetting] = useState<HoEloSetting>(DEFAULT_HOELO_SETTINGS);
  const [ownLivePermission, setOwnLivePermission] = useState<LiveStreamPermission | null>(null);
  const [activeLiveRoomStream, setActiveLiveRoomStream] = useState<LiveStreamItem | null>(null);
  const [activeLiveHostMedia, setActiveLiveHostMedia] = useState<MediaStream | null>(null);

  // User Interaction Sets
  const [likedIds, setLikedIds] = useState<Set<string>>(new Set());
  const [favoritedIds, setFavoritedIds] = useState<Set<string>>(new Set());
  const [followingIds, setFollowingIds] = useState<Set<string>>(new Set());
  const [followerIds, setFollowerIds] = useState<Set<string>>(new Set());

  // Modals & Drawers
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [uploadModalOpen, setUploadModalOpen] = useState(false);
  const [preselectedChallengeId, setPreselectedChallengeId] = useState<string | undefined>(undefined);
  const [commentsVideoId, setCommentsVideoId] = useState<string | null>(null);
  const [viewedProfileUid, setViewedProfileUid] = useState<string | null>(null);
  const [reportTarget, setReportTarget] = useState<{
    targetType: 'video' | 'comment' | 'user' | 'live_stream' | 'live_comment';
    targetId: string;
    videoId?: string;
    streamId?: string;
    label: string;
  } | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const feedContainerRef = useRef<HTMLDivElement | null>(null);
  const seededOnceRef = useRef(false);
  const hocoinSeededOnceRef = useRef(false);
  const publishingScheduledRef = useRef<Set<string>>(new Set());
  const prevOwnerDmUnreadRef = useRef<number | null>(null);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => {
      setToastMsg((prev) => (prev === msg ? null : prev));
    }, 3400);
  };

  // Auth State Listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
      setAuthReady(true);
      if (!user) {
        setUserPrivate(null);
        setOwnProfile(null);
        setHasAdminDoc(false);
        setNeedsRegistrationCompletion(false);
        setLikedIds(new Set());
        setFavoritedIds(new Set());
        setFollowingIds(new Set());
        setFollowerIds(new Set());
        setPersonalNotifs([]);
        setBroadcastNotifs([]);
        setOwnerInboxNotifs([]);
        setGroupMemberships([]);
        setPresenceMap(new Map());
        setOwnWallet(null);
        setOwnHoCoinTxs([]);
        setReadBroadcastIds(new Set());
        setUserSupportTickets([]);
        setSelectedSupportTicketId(null);
        setOwnerUnreadSupportCount(0);
        setOwnDirectThread(null);
        setOwnerMessagesUnreadCount(0);
        setOpenDirectChatInMessenger(false);
        setAdminOpenMessagesSignal(0);
        prevOwnerDmUnreadRef.current = null;
        setIsServerVerifiedOwner(false);
        setShowHoCoinOwnerCenter(false);
        setOwnLiveHistory([]);
        setOwnLivePermission(null);
        setHasEnteredApp(false);
      } else {
        try {
          const saved = window.localStorage.getItem(`hotiktok_read_broadcasts_${user.uid}`);
          setReadBroadcastIds(saved ? new Set(JSON.parse(saved) as string[]) : new Set());
        } catch {
          setReadBroadcastIds(new Set());
        }
      }
    });
    return () => unsub();
  }, []);

  const isBootstrappedAdminEmail =
    Boolean(firebaseUser?.emailVerified) &&
    firebaseUser?.email?.toLowerCase() === ADMIN_EMAIL;
  const isAdmin =
    isBootstrappedAdminEmail || userPrivate?.role === 'admin' || hasAdminDoc;

  // Auto-seed starter Hungarian data when Admin signs in for the first time
  useEffect(() => {
    if (authReady && firebaseUser && isAdmin && !seededOnceRef.current) {
      seededOnceRef.current = true;
      void seedInitialFirestoreData();
    }
  }, [authReady, firebaseUser, isAdmin]);

  // Real Server-Side Verification exclusively for the Website Owner (HóCoin & HóRendszerközpont)
  useEffect(() => {
    if (!authReady || !firebaseUser || !isBootstrappedAdminEmail) {
      setIsServerVerifiedOwner(false);
      setOwnerVerifying(false);
      setShowHoCoinOwnerCenter(false);
      return;
    }

    let cancelled = false;
    let retryTimer: number | undefined;
    setOwnerVerifying(true);

    void verifyOwnerServerAccess().then((res) => {
      if (cancelled) return;
      setIsServerVerifiedOwner(res.isOwner);
      setOwnerVerifying(false);
      if (res.isOwner && !hocoinSeededOnceRef.current && firebaseUser.email) {
        hocoinSeededOnceRef.current = true;
        void ownerSeedInitialHoCoinData(firebaseUser.uid, firebaseUser.email);
      } else if (!res.isOwner && ownerVerifyAttempt < 2) {
        retryTimer = window.setTimeout(() => {
          if (!cancelled) setOwnerVerifyAttempt((a) => a + 1);
        }, 1500);
      }
    });

    return () => {
      cancelled = true;
      if (retryTimer) window.clearTimeout(retryTimer);
    };
  }, [authReady, firebaseUser?.uid, isBootstrappedAdminEmail, ownerVerifyAttempt]);

  // Hidden Owner Route (#hocoin-mester) & Shortcut (Ctrl+Shift+H) guarded by server verification
  useEffect(() => {
    const openHiddenOwnerCenter = async () => {
      const res = await verifyOwnerServerAccess();
      if (res.isOwner) {
        setIsServerVerifiedOwner(true);
        setHasEnteredApp(true);
        setShowHoCoinOwnerCenter(true);
        setView('hocoin');
      } else {
        setShowHoCoinOwnerCenter(false);
        showToast(res.error || 'Hozzáférés megtagadva: kizárólag a weboldal tulajdonosa léphet be.');
      }
    };

    const handleHash = () => {
      if (isDownloadUrlLocation()) {
        setIsDownloadRoute(true);
        setView('download');
        return;
      }
      if (window.location.hash === '#hocoin-mester') {
        void openHiddenOwnerCenter();
      } else if (window.location.hash.startsWith('#hoelo=')) {
        const sid = window.location.hash.slice('#hoelo='.length).trim();
        if (sid && /^[a-zA-Z0-9_-]+$/.test(sid)) {
          void getDoc(doc(db, 'liveStreams', sid)).then((snap) => {
            if (snap.exists()) {
              setHasEnteredApp(true);
              setActiveLiveHostMedia(null);
              setActiveLiveRoomStream({
                id: snap.id,
                ...(snap.data() as Omit<LiveStreamItem, 'id'>),
              });
              setView('hoelo');
            }
          });
        }
      } else {
        setIsDownloadRoute(false);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'h') {
        e.preventDefault();
        void openHiddenOwnerCenter();
      }
    };

    handleHash();
    window.addEventListener('hashchange', handleHash);
    window.addEventListener('popstate', handleHash);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('hashchange', handleHash);
      window.removeEventListener('popstate', handleHash);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  // Listen to Own Private User & Public Profile
  useEffect(() => {
    if (!firebaseUser) return;

    const unsubPriv = onSnapshot(doc(db, 'users', firebaseUser.uid), (snap) => {
      if (snap.exists()) {
        setUserPrivate(snap.data() as UserPrivate);
        setNeedsRegistrationCompletion(false);
      } else {
        setUserPrivate(null);
        setNeedsRegistrationCompletion(true);
        if (hasEnteredApp) {
          setAuthModalOpen(true);
        }
      }
    });

    const unsubProf = onSnapshot(doc(db, 'publicProfiles', firebaseUser.uid), (snap) => {
      if (snap.exists()) {
        setOwnProfile(snap.data() as PublicProfile);
      } else {
        setOwnProfile(null);
      }
    });

    const unsubAdm = onSnapshot(
      doc(db, 'admins', firebaseUser.uid),
      (snap) => setHasAdminDoc(snap.exists()),
      () => setHasAdminDoc(false)
    );

    return () => {
      unsubPriv();
      unsubProf();
      unsubAdm();
    };
  }, [firebaseUser]);

  // Public Collections Subscriptions
  useEffect(() => {
    const unsubVideos = onSnapshot(
      query(collection(db, 'videos'), where('status', '==', 'active')),
      (snap) => {
        const items = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<VideoItem, 'id'>),
        }));
        items.sort((a, b) => {
          const aSec = (a.createdAt as { seconds?: number } | undefined)?.seconds || 0;
          const bSec = (b.createdAt as { seconds?: number } | undefined)?.seconds || 0;
          return bSec - aSec;
        });
        setFirestoreVideos(items);
      },
      (err) => console.warn('Videók lekérése:', err)
    );

    const unsubProfiles = onSnapshot(
      query(collection(db, 'publicProfiles'), where('isBanned', '==', false)),
      (snap) => {
        setFirestoreProfiles(snap.docs.map((d) => d.data() as PublicProfile));
      },
      (err) => console.warn('Profilok lekérése:', err)
    );

    const unsubCats = onSnapshot(
      query(collection(db, 'categories'), orderBy('order', 'asc')),
      (snap) => {
        setFirestoreCategories(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<CategoryItem, 'id'>) }))
        );
      },
      () => {}
    );

    const unsubRanks = onSnapshot(
      query(collection(db, 'ranks'), orderBy('order', 'asc')),
      (snap) => {
        setFirestoreRanks(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<RankItem, 'id'>) }))
        );
      },
      () => {}
    );

    const unsubChals = onSnapshot(
      collection(db, 'challenges'),
      (snap) => {
        setFirestoreChallenges(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ChallengeItem, 'id'>) }))
        );
      },
      () => {}
    );

    const unsubRules = onSnapshot(
      doc(db, 'siteSettings', 'rules'),
      (snap) => {
        if (snap.exists()) {
          setSiteRules({ id: snap.id, ...(snap.data() as Omit<SiteRules, 'id'>) });
        }
      },
      () => {}
    );

    const unsubHoCoinSettings = onSnapshot(
      doc(db, 'hocoinSettings', 'global'),
      (snap) => {
        if (snap.exists()) {
          setHocoinSetting(snap.data() as HoCoinSetting);
        }
      },
      () => {}
    );

    const unsubHoCoinPackages = onSnapshot(
      query(collection(db, 'hocoinPackages'), where('isActive', '==', true)),
      (snap) => {
        setHocoinPackages(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<HoCoinPackage, 'id'>),
          }))
        );
      },
      () => {}
    );

    const unsubPublishedAnnouncements = onSnapshot(
      query(collection(db, 'hokozlemenyek'), where('status', '==', 'published')),
      (snap) => {
        setPublishedAnnouncements(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<HoKozlemeny, 'id'>),
          }))
        );
      },
      () => {}
    );

    const unsubSystemControl = onSnapshot(
      doc(db, 'systemControl', 'global'),
      (snap) => {
        if (snap.exists()) {
          setSystemControl({
            ...DEFAULT_SYSTEM_CONTROL,
            ...(snap.data() as SystemControlState),
          });
        } else {
          setSystemControl(DEFAULT_SYSTEM_CONTROL);
        }
      },
      () => {}
    );

    const unsubLiveStreams = onSnapshot(
      query(collection(db, 'liveStreams'), where('status', '==', 'live')),
      (snap) => {
        setLiveStreams(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<LiveStreamItem, 'id'>),
          }))
        );
      },
      () => {}
    );

    const unsubHoEloSettings = onSnapshot(
      doc(db, 'liveSettings', 'global'),
      (snap) => {
        if (snap.exists()) {
          setHoeloSetting({
            ...DEFAULT_HOELO_SETTINGS,
            ...(snap.data() as HoEloSetting),
          });
        } else {
          setHoeloSetting(DEFAULT_HOELO_SETTINGS);
        }
      },
      () => {}
    );

    return () => {
      unsubVideos();
      unsubProfiles();
      unsubCats();
      unsubRanks();
      unsubChals();
      unsubRules();
      unsubHoCoinSettings();
      unsubHoCoinPackages();
      unsubPublishedAnnouncements();
      unsubSystemControl();
      unsubLiveStreams();
      unsubHoEloSettings();
    };
  }, []);

  // Live 1s countdown tick when HóVisszaszámláló is active
  useEffect(() => {
    if (!systemControl.countdownEnabled || !systemControl.countdownTargetIso) return;
    setSystemNowMs(Date.now());
    const id = window.setInterval(() => setSystemNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [systemControl.countdownEnabled, systemControl.countdownTargetIso]);

  // Automatic Background Publisher for Owner-Scheduled HóKözlemények
  useEffect(() => {
    if (!isServerVerifiedOwner || !firebaseUser) return;

    let scheduledItems: HoKozlemeny[] = [];

    const checkAndPublishDue = () => {
      const nowMs = Date.now();
      for (const item of scheduledItems) {
        if (publishingScheduledRef.current.has(item.id)) continue;
        const schedObj = item.scheduledAt as { seconds?: number; toMillis?: () => number } | undefined;
        const schedMs =
          typeof schedObj?.toMillis === 'function'
            ? schedObj.toMillis()
            : typeof schedObj?.seconds === 'number'
            ? schedObj.seconds * 1000
            : 0;
        if (schedMs > 0 && schedMs <= nowMs) {
          publishingScheduledRef.current.add(item.id);
          void ownerPublishScheduledHoKozlemeny(item, firebaseUser.uid)
            .then(() => {
              showToast(`Időzített HóKözlemény közzétéve: ${item.title}`);
            })
            .catch(() => {
              publishingScheduledRef.current.delete(item.id);
            });
        }
      }
    };

    const unsubScheduled = onSnapshot(
      query(collection(db, 'hokozlemenyek'), where('status', '==', 'scheduled')),
      (snap) => {
        scheduledItems = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<HoKozlemeny, 'id'>),
        }));
        checkAndPublishDue();
      },
      () => {}
    );

    const intervalId = window.setInterval(checkAndPublishDue, 10000);

    const unsubOwnerSupportUnread = onSnapshot(
      query(collection(db, 'supportTickets'), where('unreadForOwner', '>', 0)),
      (snap) => {
        setOwnerUnreadSupportCount(snap.docs.length);
      },
      () => setOwnerUnreadSupportCount(0)
    );

    const unsubOwnerDirectThreads = onSnapshot(
      collection(db, 'ownerDirectThreads'),
      (snap) => {
        const totalUnread = snap.docs.reduce((sum, d) => {
          const data = d.data() as Partial<OwnerDirectThread>;
          return sum + (data.unreadForOwner || 0);
        }, 0);
        if (
          prevOwnerDmUnreadRef.current !== null &&
          totalUnread > prevOwnerDmUnreadRef.current
        ) {
          showToast('Új üzenet érkezett az Adminisztrátori Üzenetek közé!');
        }
        prevOwnerDmUnreadRef.current = totalUnread;
        setOwnerMessagesUnreadCount(totalUnread);
      },
      () => setOwnerMessagesUnreadCount(0)
    );

    const unsubOwnerInboxNotifs = onSnapshot(
      query(collection(db, 'notifications'), where('recipientId', '==', 'owner_inbox')),
      (snap) => {
        setOwnerInboxNotifs(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<NotificationItem, 'id'>),
          }))
        );
      },
      () => setOwnerInboxNotifs([])
    );

    return () => {
      unsubScheduled();
      unsubOwnerSupportUnread();
      unsubOwnerDirectThreads();
      unsubOwnerInboxNotifs();
      window.clearInterval(intervalId);
    };
  }, [isServerVerifiedOwner, firebaseUser?.uid]);

  // User-specific Likes, Favorites, Follows & Notifications
  useEffect(() => {
    if (!firebaseUser) return;

    const unsubLikes = onSnapshot(
      query(collection(db, 'videoLikes'), where('userId', '==', firebaseUser.uid)),
      (snap) => {
        setLikedIds(new Set(snap.docs.map((d) => String(d.data().videoId))));
      },
      () => {}
    );

    const unsubFavs = onSnapshot(
      query(collection(db, 'videoFavorites'), where('userId', '==', firebaseUser.uid)),
      (snap) => {
        setFavoritedIds(new Set(snap.docs.map((d) => String(d.data().videoId))));
      },
      () => {}
    );

    const unsubFollows = onSnapshot(
      query(collection(db, 'follows'), where('followerId', '==', firebaseUser.uid)),
      (snap) => {
        setFollowingIds(new Set(snap.docs.map((d) => String(d.data().followingId))));
      },
      () => {}
    );

    const unsubFollowers = onSnapshot(
      query(collection(db, 'follows'), where('followingId', '==', firebaseUser.uid)),
      (snap) => {
        setFollowerIds(new Set(snap.docs.map((d) => String(d.data().followerId))));
      },
      () => {}
    );

    const unsubGroupMemberships = onSnapshot(
      query(collection(db, 'groupMemberships'), where('userId', '==', firebaseUser.uid)),
      (snap) => {
        setGroupMemberships(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<GroupMembership, 'id'>),
          }))
        );
      },
      () => {}
    );

    const unsubPresence = onSnapshot(
      query(collection(db, 'presence'), where('isOnline', '==', true)),
      (snap) => {
        const nextMap = new Map<string, UserPresence>();
        snap.docs.forEach((d) => {
          const data = d.data() as UserPresence;
          nextMap.set(data.uid, data);
        });
        setPresenceMap(nextMap);
      },
      () => {}
    );

    const unsubPersonalNotifs = onSnapshot(
      query(collection(db, 'notifications'), where('recipientId', '==', firebaseUser.uid)),
      (snap) => {
        setPersonalNotifs(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<NotificationItem, 'id'>),
          }))
        );
      },
      () => {}
    );

    const unsubBroadcastNotifs = onSnapshot(
      query(collection(db, 'notifications'), where('recipientId', '==', 'all')),
      (snap) => {
        setBroadcastNotifs(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<NotificationItem, 'id'>),
          }))
        );
      },
      () => {}
    );

    const unsubOwnWallet = onSnapshot(
      doc(db, 'hocoinWallets', firebaseUser.uid),
      (snap) => {
        if (snap.exists()) {
          setOwnWallet(snap.data() as HoCoinWallet);
        } else {
          setOwnWallet(null);
        }
      },
      () => setOwnWallet(null)
    );

    const unsubOwnHoCoinTxs = onSnapshot(
      query(collection(db, 'hocoinTransactions'), where('userId', '==', firebaseUser.uid)),
      (snap) => {
        setOwnHoCoinTxs(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<HoCoinTransaction, 'id'>),
          }))
        );
      },
      () => setOwnHoCoinTxs([])
    );

    const unsubOwnSupportTickets = onSnapshot(
      query(collection(db, 'supportTickets'), where('userId', '==', firebaseUser.uid)),
      (snap) => {
        setUserSupportTickets(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<SupportTicket, 'id'>),
          }))
        );
      },
      () => setUserSupportTickets([])
    );

    const unsubOwnDirectThread = onSnapshot(
      doc(db, 'ownerDirectThreads', firebaseUser.uid),
      (snap) => {
        if (snap.exists()) {
          setOwnDirectThread({
            id: snap.id,
            ...(snap.data() as Omit<OwnerDirectThread, 'id'>),
          });
        } else {
          setOwnDirectThread(null);
        }
      },
      () => setOwnDirectThread(null)
    );

    const unsubOwnLiveHistory = onSnapshot(
      query(collection(db, 'liveStreams'), where('hostId', '==', firebaseUser.uid)),
      (snap) => {
        const items = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<LiveStreamItem, 'id'>),
        }));
        items.sort((a, b) => {
          const aSec = (a.startedAt as { seconds?: number } | undefined)?.seconds || 0;
          const bSec = (b.startedAt as { seconds?: number } | undefined)?.seconds || 0;
          return bSec - aSec;
        });
        setOwnLiveHistory(items);
      },
      () => setOwnLiveHistory([])
    );

    const unsubOwnLivePerm = onSnapshot(
      doc(db, 'livePermissions', firebaseUser.uid),
      (snap) => {
        setOwnLivePermission(snap.exists() ? (snap.data() as LiveStreamPermission) : null);
      },
      () => setOwnLivePermission(null)
    );

    return () => {
      unsubLikes();
      unsubFavs();
      unsubFollows();
      unsubFollowers();
      unsubGroupMemberships();
      unsubPresence();
      unsubPersonalNotifs();
      unsubBroadcastNotifs();
      unsubOwnWallet();
      unsubOwnHoCoinTxs();
      unsubOwnSupportTickets();
      unsubOwnDirectThread();
      unsubOwnLiveHistory();
      unsubOwnLivePerm();
    };
  }, [firebaseUser]);

  // Real-time Online Presence Heartbeat
  useEffect(() => {
    if (!firebaseUser || !ownProfile || ownProfile.isBanned) return;

    void setUserPresence(ownProfile, true);
    const intervalId = window.setInterval(() => {
      void setUserPresence(ownProfile, true);
    }, 25000);

    const handleBeforeUnload = () => {
      void setUserPresence(ownProfile, false);
    };
    window.addEventListener('beforeunload', handleBeforeUnload);

    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener('beforeunload', handleBeforeUnload);
      void setUserPresence(ownProfile, false);
    };
  }, [firebaseUser, ownProfile?.uid, ownProfile?.isBanned]);

  // Effective merged datasets (live Firestore or curated defaults before first admin seed)
  const categories = firestoreCategories.length > 0 ? firestoreCategories : DEFAULT_CATEGORIES;
  const ranks = firestoreRanks.length > 0 ? firestoreRanks : DEFAULT_RANKS;
  const challenges = firestoreChallenges.length > 0 ? firestoreChallenges : DEFAULT_CHALLENGES;

  const creators = useMemo(() => {
    const map = new Map<string, PublicProfile>();
    for (const c of DEFAULT_CREATORS) map.set(c.uid, c);
    for (const p of firestoreProfiles) map.set(p.uid, p);
    if (ownProfile) map.set(ownProfile.uid, ownProfile);
    return Array.from(map.values());
  }, [firestoreProfiles, ownProfile]);

  const allVideos = useMemo(() => {
    if (firestoreVideos.length > 0) return firestoreVideos;
    return DEFAULT_VIDEOS.map((v) => ({ ...v, isDemoOnly: true }));
  }, [firestoreVideos]);

  const feedVideos = useMemo(() => {
    const visible = allVideos.filter((v) => {
      if (v.status !== 'active') return false;
      if (v.isPrivateAuthor && v.authorId !== ownProfile?.uid && !followingIds.has(v.authorId) && !isAdmin) {
        return false;
      }
      if (feedFilter === 'featured') return v.isFeatured;
      if (feedFilter === 'following') return followingIds.has(v.authorId);
      return true;
    });
    return visible;
  }, [allVideos, feedFilter, ownProfile?.uid, followingIds, isAdmin]);

  const markBroadcastIdsRead = (ids: string[]) => {
    setReadBroadcastIds((prev) => {
      const next = new Set(prev);
      ids.forEach((id) => next.add(id));
      if (firebaseUser) {
        try {
          window.localStorage.setItem(
            `hotiktok_read_broadcasts_${firebaseUser.uid}`,
            JSON.stringify(Array.from(next))
          );
        } catch {
          // ignore storage quota errors
        }
      }
      return next;
    });
  };

  const notifications = useMemo(() => {
    return [...personalNotifs, ...broadcastNotifs, ...ownerInboxNotifs];
  }, [personalNotifs, broadcastNotifs, ownerInboxNotifs]);

  const unreadNotifCount = useMemo(() => {
    const seenAnnIds = new Set<string>();
    let count = 0;
    for (const n of notifications) {
      if (n.announcementId) seenAnnIds.add(n.announcementId);
      if (n.recipientId === 'all') {
        if (!readBroadcastIds.has(n.id)) count += 1;
      } else if (!n.isRead) {
        count += 1;
      }
    }
    for (const ann of publishedAnnouncements) {
      if (seenAnnIds.has(ann.id)) continue;
      const syntheticId = ann.notificationId || `hokoz_${ann.id}`;
      if (!readBroadcastIds.has(syntheticId)) count += 1;
    }
    return count;
  }, [notifications, publishedAnnouncements, readBroadcastIds]);
  const unreadMessagesCount =
    groupMemberships.reduce(
      (acc, m) => acc + (m.status === 'invited' ? 1 : m.unreadCount || 0),
      0
    ) + (ownDirectThread?.unreadForUser || 0);
  const userSupportUnreadCount = userSupportTickets.reduce(
    (acc, t) => acc + (t.unreadForUser || 0),
    0
  );

  const activeVideo = feedVideos[activeIndex] || feedVideos[0] || null;
  const commentsVideo = allVideos.find((v) => v.id === commentsVideoId) || null;

  const scrollToVideoIndex = (idx: number) => {
    const clamped = Math.max(0, Math.min(feedVideos.length - 1, idx));
    setActiveIndex(clamped);
    const container = feedContainerRef.current;
    if (container) {
      const child = container.children[clamped] as HTMLElement | undefined;
      if (child) {
        child.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }
  };

  const jumpToVideoInFeed = (videoId: string) => {
    setFeedFilter('forYou');
    setView('feed');
    window.setTimeout(() => {
      const idx = allVideos.findIndex((v) => v.id === videoId);
      if (idx >= 0) scrollToVideoIndex(idx);
    }, 60);
  };

  const requireSignedInProfile = (): PublicProfile | null => {
    if (!firebaseUser || !ownProfile) {
      setAuthModalOpen(true);
      return null;
    }
    if (ownProfile.isBanned) {
      showToast('Fiókod fel van függesztve, ezért ez a művelet nem engedélyezett.');
      return null;
    }
    return ownProfile;
  };

  const handleToggleLike = async (vid: VideoItem) => {
    const prof = requireSignedInProfile();
    if (!prof) return;
    const currentlyLiked = likedIds.has(vid.id);
    if (vid.isDemoOnly) {
      setLikedIds((prev) => {
        const next = new Set(prev);
        if (currentlyLiked) next.delete(vid.id);
        else next.add(vid.id);
        return next;
      });
      return;
    }
    await toggleLikeVideo(vid, prof, currentlyLiked);
  };

  const handleToggleFavorite = async (vid: VideoItem) => {
    const prof = requireSignedInProfile();
    if (!prof) return;
    const currentlyFav = favoritedIds.has(vid.id);
    if (vid.isDemoOnly) {
      setFavoritedIds((prev) => {
        const next = new Set(prev);
        if (currentlyFav) next.delete(vid.id);
        else next.add(vid.id);
        return next;
      });
      showToast(currentlyFav ? 'Eltávolítva a kedvencekből.' : 'Mentve a kedvencek közé!');
      return;
    }
    await toggleFavoriteVideo(vid, prof, currentlyFav);
    showToast(currentlyFav ? 'Eltávolítva a kedvencekből.' : 'Mentve a kedvencek közé!');
  };

  const handleToggleFollow = async (targetUid: string) => {
    const prof = requireSignedInProfile();
    if (!prof || targetUid === prof.uid) return;
    const target = creators.find((c) => c.uid === targetUid) || {
      uid: targetUid,
      username: 'alkoto',
      displayName: 'Alkotó',
      isPrivate: false,
      points: 0,
      rankName: 'Hópehely Újonc',
      followersCount: 0,
      followingCount: 0,
      likesCount: 0,
      isBanned: false,
    };
    const currentlyFollowing = followingIds.has(targetUid);
    await toggleFollowCreator(prof, target, currentlyFollowing);
    showToast(currentlyFollowing ? 'Követés leállítva.' : `Elkezdted követni: ${target.displayName}`);
  };

  const handleShareVideo = async (vid: VideoItem) => {
    const shareUrl = `${window.location.origin}/?video=${vid.id}`;
    try {
      if (navigator.share) {
        await navigator.share({
          title: `HóTikTok — ${vid.title}`,
          text: 'Nézd meg ezt a vicces magyar karácsonyi videót a HóTikTokon!',
          url: shareUrl,
        });
      } else {
        await navigator.clipboard.writeText(shareUrl);
        showToast('Videó linkje vágólapra másolva!');
      }
      await incrementShareCount(vid);
    } catch {
      // User canceled share
    }
  };

  const openProfilePage = (uid: string | null) => {
    setViewedProfileUid(uid);
    setView('profile');
  };

  const openDownloadPage = () => {
    setIsDownloadRoute(true);
    setView('download');
    try {
      if (window.location.pathname !== '/letoltes') {
        window.history.pushState({ view: 'download' }, '', '/letoltes');
      }
    } catch {
      window.location.hash = 'letoltes';
    }
  };

  const closeDownloadPage = () => {
    setIsDownloadRoute(false);
    setView('feed');
    try {
      if (window.location.pathname === '/letoltes' || window.location.hash === '#letoltes') {
        window.history.pushState(null, '', '/');
      }
    } catch {
      if (window.location.hash === '#letoltes') {
        window.location.hash = '';
      }
    }
  };

  const profileBeingViewed =
    viewedProfileUid && viewedProfileUid !== ownProfile?.uid
      ? creators.find((c) => c.uid === viewedProfileUid) || null
      : ownProfile;

  const isViewingOwnProfile =
    !viewedProfileUid || viewedProfileUid === ownProfile?.uid;

  const isOwnerVerified = isBootstrappedAdminEmail && isServerVerifiedOwner;
  const countdownParts = formatCountdownParts(
    systemControl.countdownTargetIso,
    systemNowMs
  );

  // Public "HóTikTok letöltése" (/letoltes) page — accessible to everyone, even during maintenance mode
  if (isDownloadRoute || view === 'download') {
    return (
      <>
        <DownloadPage
          systemControl={systemControl}
          countdownParts={countdownParts}
          onBackToApp={closeDownloadPage}
          onNotifyToast={showToast}
        />
        <OfflineIndicator />
        {toastMsg && (
          <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-[80] px-5 py-3 rounded-2xl bg-[#0b234d] border border-sky-300/40 text-sm font-semibold text-white shadow-2xl flex items-center gap-2 whitespace-nowrap">
            <Bell className="w-4 h-4 text-sky-300 shrink-0" />
            <span>{toastMsg}</span>
          </div>
        )}
      </>
    );
  }

  // Full-site Maintenance Mode (HóLeállítás) for visitors & non-owner accounts
  if (systemControl.maintenanceEnabled && !isOwnerVerified) {
    return (
      <div className="min-h-screen bg-[radial-gradient(ellipse_at_top,_#0f2b5c_0%,_#06132b_50%,_#040c1a_100%)] text-slate-100 relative overflow-hidden flex items-center justify-center p-4 sm:p-6">
        <SnowfallCanvas />
        <ChristmasLights />
        <div className="relative z-10 w-full max-w-xl rounded-3xl border border-sky-300/30 bg-[#071630]/92 backdrop-blur-xl p-6 sm:p-10 text-center space-y-6 shadow-2xl">
          <div className="w-16 h-16 rounded-2xl bg-sky-400/15 border border-sky-300/35 text-sky-200 flex items-center justify-center mx-auto">
            <Wrench className="w-8 h-8" />
          </div>

          <div className="space-y-2">
            <p className="text-xs font-bold uppercase tracking-wider text-sky-300">
              HóTikTok · {systemControl.statusLabel}
            </p>
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-white">
              {systemControl.maintenanceTitle || 'HóLeállítás — Karbantartás folyamatban'}
            </h1>
            <p className="text-sm sm:text-base text-slate-300 leading-relaxed">
              {systemControl.maintenanceMessage ||
                'A HóTikTok jelenleg tervezett karbantartás alatt áll. Hamarosan visszatérünk!'}
            </p>
          </div>

          {systemControl.countdownEnabled && countdownParts.valid && (
            <div className="p-4 rounded-2xl border border-sky-300/25 bg-[#040e21]/90 space-y-1">
              <p className="text-xs text-sky-300 font-semibold">
                {systemControl.countdownTitle || 'Várható újraindulásig hátralévő idő'}
              </p>
              <p className="font-mono tabular-nums text-2xl sm:text-3xl font-extrabold text-white">
                {countdownParts.expired ? 'Hamarosan indulunk!' : countdownParts.formatted}
              </p>
            </div>
          )}

          {systemControl.incidentActive && systemControl.incidentTitle && (
            <div className="p-4 rounded-2xl border border-amber-300/35 bg-amber-500/10 text-left space-y-1">
              <div className="flex items-center gap-2 text-xs font-bold text-amber-200">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{systemControl.incidentTitle}</span>
              </div>
              {systemControl.incidentMessage && (
                <p className="text-xs text-amber-100/90 leading-relaxed">
                  {systemControl.incidentMessage}
                </p>
              )}
            </div>
          )}

          <div className="pt-2 border-t border-sky-300/15 flex flex-col sm:flex-row items-center justify-between gap-3">
            <span className="text-xs text-slate-400">
              Boldog karácsonyt! · Készítette: Krisztofer
            </span>
            <div className="flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                onClick={openDownloadPage}
                className="min-h-[42px] px-4 rounded-xl border border-sky-300/35 bg-sky-400/15 hover:bg-sky-400/25 text-xs font-semibold text-sky-100 transition-colors"
              >
                HóTikTok letöltése
              </button>
              <button
                type="button"
                onClick={() => setAuthModalOpen(true)}
                className="min-h-[42px] px-4 rounded-xl border border-sky-300/25 bg-[#040e21]/80 hover:bg-sky-400/15 text-xs font-semibold text-sky-200 transition-colors"
              >
                Tulajdonosi belépés
              </button>
            </div>
          </div>
        </div>

        <AuthModal
          isOpen={authModalOpen}
          rules={siteRules}
          needsRegistrationCompletion={needsRegistrationCompletion}
          pendingUserEmail={firebaseUser?.email || ''}
          pendingUserUid={firebaseUser?.uid}
          pendingDisplayName={firebaseUser?.displayName || ''}
          pendingPhotoUrl={firebaseUser?.photoURL || ''}
          onClose={() => {
            if (!needsRegistrationCompletion) setAuthModalOpen(false);
          }}
          onRegistered={() => showToast('Sikeres belépés!')}
        />
      </div>
    );
  }

  if (!hasEnteredApp) {
    return (
      <>
        <ChristmasOnboardingFlow
          initialStep="welcome"
          rules={siteRules}
          firebaseUser={firebaseUser}
          userPrivate={userPrivate}
          ownProfile={ownProfile}
          onEnterApp={() => setHasEnteredApp(true)}
          onOpenDownload={openDownloadPage}
          onToast={showToast}
        />
        <OfflineIndicator />
        {toastMsg && (
          <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-[80] px-5 py-3 rounded-2xl bg-[#0b234d] border border-sky-300/40 text-sm font-semibold text-white shadow-2xl flex items-center gap-2 whitespace-nowrap">
            <Bell className="w-4 h-4 text-sky-300 shrink-0" />
            <span>{toastMsg}</span>
          </div>
        )}
      </>
    );
  }

  return (
    <div className="min-h-screen bg-[radial-gradient(ellipse_at_top,_#0f2b5c_0%,_#06132b_48%,_#040c1a_100%)] text-slate-100 relative overflow-x-hidden">
      {/* Continuous snowfall & twinkling Christmas lights */}
      <SnowfallCanvas blizzard={authModalOpen} />
      <ChristmasLights />

      {/* Top Navigation Bar (Strict 3-Zone Contract) */}
      <header className="sticky top-0 z-30 h-14 sm:h-16 bg-[#040e21]/85 backdrop-blur-xl border-b border-sky-300/15">
        <div className="max-w-7xl mx-auto h-full px-3 sm:px-6 flex items-center justify-between gap-2 sm:gap-6">
          {/* Zone 1: Brand Title */}
          <button
            type="button"
            onClick={() => setView('feed')}
            className="flex items-center gap-1.5 sm:gap-2 font-display text-lg sm:text-xl font-extrabold tracking-tight text-white whitespace-nowrap shrink-0"
          >
            <Snowflake className="w-5 h-5 text-sky-300" />
            <span>HóTikTok</span>
          </button>

          {/* Zone 2: Concise Single-Line Nav Links */}
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-300">
            <button
              type="button"
              onClick={() => setView('feed')}
              className={`hover:text-white transition-colors whitespace-nowrap shrink-0 pb-0.5 ${
                view === 'feed' ? 'text-sky-300 border-b-2 border-sky-300' : ''
              }`}
            >
              Folyam
            </button>
            <button
              type="button"
              onClick={() => setView('explore')}
              className={`hover:text-white transition-colors whitespace-nowrap shrink-0 pb-0.5 ${
                view === 'explore' ? 'text-sky-300 border-b-2 border-sky-300' : ''
              }`}
            >
              Felfedezés
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveLiveRoomStream(null);
                stopMediaStream(activeLiveHostMedia);
                setActiveLiveHostMedia(null);
                setView('hoelo');
              }}
              className={`hover:text-white transition-colors whitespace-nowrap shrink-0 pb-0.5 flex items-center gap-1.5 ${
                view === 'hoelo' ? 'text-rose-300 border-b-2 border-rose-400' : ''
              }`}
            >
              <Radio className="w-3.5 h-3.5 text-rose-400" />
              <span>HóÉlő</span>
              {liveStreams.length > 0 && (
                <span className="px-1.5 py-0.5 rounded bg-rose-500 text-white text-[10px] font-extrabold font-mono leading-none">
                  {liveStreams.length}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setView('messages')}
              className={`hover:text-white transition-colors whitespace-nowrap shrink-0 pb-0.5 ${
                view === 'messages' ? 'text-sky-300 border-b-2 border-sky-300' : ''
              }`}
            >
              Üzenetek{unreadMessagesCount > 0 ? ` (${unreadMessagesCount})` : ''}
            </button>
            <button
              type="button"
              onClick={() => setView('challenges')}
              className={`hover:text-white transition-colors whitespace-nowrap shrink-0 pb-0.5 ${
                view === 'challenges' ? 'text-sky-300 border-b-2 border-sky-300' : ''
              }`}
            >
              Kihívások
            </button>
            <button
              type="button"
              onClick={() => setView('notifications')}
              className={`hover:text-white transition-colors whitespace-nowrap shrink-0 pb-0.5 ${
                view === 'notifications' ? 'text-sky-300 border-b-2 border-sky-300' : ''
              }`}
            >
              Értesítések{unreadNotifCount > 0 ? ` (${unreadNotifCount})` : ''}
            </button>
            <button
              type="button"
              onClick={() => openProfilePage(null)}
              className={`hover:text-white transition-colors whitespace-nowrap shrink-0 pb-0.5 ${
                view === 'profile' ? 'text-sky-300 border-b-2 border-sky-300' : ''
              }`}
            >
              Profil
            </button>
            {isAdmin && (
              <button
                type="button"
                onClick={() => setView('admin')}
                className={`hover:text-amber-200 transition-colors whitespace-nowrap shrink-0 pb-0.5 flex items-center gap-1.5 ${
                  view === 'admin' ? 'text-amber-300 border-b-2 border-amber-300' : 'text-amber-300/80'
                }`}
              >
                <span>Admin</span>
                {isBootstrappedAdminEmail && isServerVerifiedOwner && ownerMessagesUnreadCount > 0 && (
                  <span
                    title="Olvasatlan privát üzenetek"
                    className="px-1.5 py-0.5 rounded-full bg-rose-500 text-white text-[10px] font-extrabold font-mono leading-none"
                  >
                    {ownerMessagesUnreadCount}
                  </span>
                )}
                {isBootstrappedAdminEmail && isServerVerifiedOwner && ownerUnreadSupportCount > 0 && (
                  <span
                    title="Olvasatlan HóTámogatás jegyek"
                    className="px-1.5 py-0.5 rounded bg-amber-300 text-slate-950 text-[10px] font-extrabold font-mono leading-none"
                  >
                    {ownerUnreadSupportCount}
                  </span>
                )}
              </button>
            )}
          </nav>

          {/* Zone 3: PWA Install, HóTámogatás, Mobile Admin, HóCoin Wallet Shortcut & Primary Action */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <PWAInstallButton
              compact
              onOpenDownloadPage={openDownloadPage}
              onNotifyToast={showToast}
            />
            <button
              type="button"
              onClick={() => setView('support')}
              aria-label="HóTámogatás ügyfélszolgálat"
              className={`relative min-w-[38px] sm:min-w-[40px] min-h-[40px] px-2 sm:px-2.5 rounded-xl border flex items-center justify-center gap-1.5 text-xs font-bold whitespace-nowrap shrink-0 transition-colors ${
                view === 'support'
                  ? 'bg-sky-400 text-slate-950 border-sky-300'
                  : 'border-sky-300/25 bg-[#081734]/80 text-sky-200 hover:text-white hover:bg-sky-400/15'
              }`}
            >
              <LifeBuoy className="w-4 h-4 shrink-0" />
              <span className="hidden lg:inline">HóTámogatás</span>
              {userSupportUnreadCount > 0 && (
                <span className="px-1.5 py-0.5 rounded bg-amber-300 text-slate-950 text-[10px] font-extrabold font-mono leading-none">
                  {userSupportUnreadCount}
                </span>
              )}
            </button>
            {isAdmin && (
              <button
                type="button"
                onClick={() => setView('admin')}
                aria-label="Adminisztrációs Központ"
                className={`md:hidden relative min-w-[38px] min-h-[40px] px-2 rounded-xl border flex items-center justify-center gap-1 text-[11px] font-bold whitespace-nowrap shrink-0 transition-colors ${
                  view === 'admin'
                    ? 'bg-amber-300 text-slate-950 border-amber-200'
                    : 'border-amber-300/40 bg-amber-400/10 text-amber-200 hover:bg-amber-400/20'
                }`}
              >
                <Shield className="w-4 h-4 shrink-0" />
                <span className="hidden sm:inline">Admin</span>
                {isBootstrappedAdminEmail &&
                  isServerVerifiedOwner &&
                  ownerMessagesUnreadCount + ownerUnreadSupportCount > 0 && (
                    <span className="px-1 py-0.5 rounded-full bg-rose-500 text-white text-[9px] font-extrabold font-mono leading-none">
                      {ownerMessagesUnreadCount + ownerUnreadSupportCount}
                    </span>
                  )}
              </button>
            )}
            <button
              type="button"
              onClick={() => setView('challenges')}
              aria-label="Karácsonyi kihívások"
              className={`md:hidden min-w-[40px] min-h-[40px] rounded-xl border flex items-center justify-center transition-colors ${
                view === 'challenges'
                  ? 'bg-sky-400/20 border-sky-300 text-sky-300'
                  : 'border-sky-300/20 text-slate-200 hover:text-white'
              }`}
            >
              <Trophy className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                setShowHoCoinOwnerCenter(false);
                setView('hocoin');
              }}
              aria-label="HóCoin Áruház és saját egyenleg"
              className={`min-h-[40px] px-2.5 sm:px-3 rounded-xl border flex items-center gap-1.5 text-xs font-extrabold whitespace-nowrap shrink-0 transition-colors ${
                view === 'hocoin'
                  ? 'border-amber-300 bg-amber-300 text-slate-950'
                  : 'border-amber-300/35 bg-amber-400/10 hover:bg-amber-400/20 text-amber-200'
              }`}
            >
              <Coins className={`w-4 h-4 shrink-0 ${view === 'hocoin' ? 'text-slate-950' : 'text-amber-300'}`} />
              <span className="font-mono tabular-nums">
                {ownProfile ? (ownWallet?.balance ?? 0).toLocaleString('hu-HU') : 'HóCoin'}
              </span>
              {ownProfile && <span className="hidden sm:inline">HóCoin</span>}
            </button>
            {ownProfile ? (
              <button
                type="button"
                onClick={() => {
                  setPreselectedChallengeId(undefined);
                  setUploadModalOpen(true);
                }}
                className="min-h-[40px] px-3 sm:px-4 py-2 rounded-xl bg-sky-400 hover:bg-sky-300 text-slate-950 font-bold text-xs sm:text-sm whitespace-nowrap shrink-0 transition-colors"
              >
                <span className="sm:hidden">Feltöltés</span>
                <span className="hidden sm:inline">Videó feltöltése</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setAuthModalOpen(true)}
                className="min-h-[40px] px-3 sm:px-4 py-2 rounded-xl bg-sky-400 hover:bg-sky-300 text-slate-950 font-bold text-xs sm:text-sm whitespace-nowrap shrink-0 transition-colors"
              >
                Bejelentkezés
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Owner Notice When Maintenance Mode Is Active */}
      {isOwnerVerified && systemControl.maintenanceEnabled && (
        <div className="relative z-20 bg-rose-500/20 border-b border-rose-400/40 px-4 py-2.5">
          <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-2 text-xs text-rose-100">
            <span className="font-semibold flex items-center gap-2">
              <Wrench className="w-4 h-4 text-rose-300 shrink-0" />
              HóLeállítás aktív — a látogatók karbantartási képernyőt látnak, tulajdonosként te továbbra is eléred az oldalt.
            </span>
            <button
              type="button"
              onClick={() => {
                setAdminOpenSystemControlSignal((n) => n + 1);
                setView('admin');
              }}
              className="px-3 py-1.5 rounded-lg bg-rose-400 text-slate-950 font-bold hover:bg-rose-300"
            >
              ❄️ HóRendszerközpont megnyitása
            </button>
          </div>
        </div>
      )}

      {/* Main Content */}
      <div className="relative z-10">
        {view === 'feed' && (
          <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-3 pb-20 sm:pb-6">
            {/* Live Website Status, Countdown, Incident Alert & Feature Pause Strip */}
            <div className="mb-3 space-y-2">
              <div
                className={`rounded-2xl border px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 ${
                  systemControl.statusCode === 'partial_outage'
                    ? 'border-rose-400/35 bg-rose-500/10'
                    : systemControl.statusCode === 'maintenance'
                    ? 'border-amber-300/35 bg-amber-500/10'
                    : 'border-sky-300/20 bg-[#081734]/85'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  {systemControl.statusCode === 'partial_outage' ? (
                    <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
                  ) : systemControl.statusCode === 'maintenance' ? (
                    <Wrench className="w-4 h-4 text-amber-300 shrink-0" />
                  ) : (
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  )}
                  <div className="min-w-0">
                    <p className="text-xs sm:text-sm font-bold text-white">
                      Weboldal állapota:{' '}
                      <span
                        className={
                          systemControl.statusCode === 'partial_outage'
                            ? 'text-rose-300'
                            : systemControl.statusCode === 'maintenance'
                            ? 'text-amber-200'
                            : 'text-emerald-300'
                        }
                      >
                        {systemControl.statusLabel}
                      </span>
                    </p>
                    {systemControl.statusDescription && (
                      <p className="text-[11px] text-slate-300 truncate">
                        {systemControl.statusDescription}
                      </p>
                    )}
                  </div>
                </div>

                {systemControl.countdownEnabled && countdownParts.valid && (
                  <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#040e21]/90 border border-sky-300/25 shrink-0">
                    <Timer className="w-4 h-4 text-sky-300 shrink-0" />
                    <span className="text-[11px] text-sky-200 font-medium">
                      {systemControl.countdownTitle || 'Visszaszámláló'}:
                    </span>
                    <span className="font-mono tabular-nums text-xs sm:text-sm font-extrabold text-white">
                      {countdownParts.expired ? '00:00:00' : countdownParts.formatted}
                    </span>
                  </div>
                )}
              </div>

              {systemControl.incidentActive && systemControl.incidentTitle && (
                <div
                  className={`rounded-2xl border px-4 py-3 flex items-start gap-3 ${
                    systemControl.incidentSeverity === 'critical'
                      ? 'border-rose-400/45 bg-rose-500/15 text-rose-100'
                      : systemControl.incidentSeverity === 'warning'
                      ? 'border-amber-300/40 bg-amber-500/12 text-amber-100'
                      : 'border-sky-300/35 bg-sky-500/12 text-sky-100'
                  }`}
                >
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <div className="text-xs space-y-0.5">
                    <p className="font-bold">{systemControl.incidentTitle}</p>
                    {systemControl.incidentMessage && (
                      <p className="opacity-90 leading-relaxed">
                        {systemControl.incidentMessage}
                      </p>
                    )}
                  </div>
                </div>
              )}

              {(systemControl.videoUploadPaused ||
                systemControl.messagingPaused ||
                systemControl.commentsPaused) && (
                <div className="rounded-2xl border border-amber-300/35 bg-amber-500/10 px-4 py-2.5 flex items-start gap-2.5 text-xs text-amber-100">
                  <PauseCircle className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
                  <div>
                    <span className="font-bold text-amber-200">HóSzünet aktív: </span>
                    <span>
                      {[
                        systemControl.videoUploadPaused && 'Videófeltöltés',
                        systemControl.messagingPaused && 'Üzenetküldés',
                        systemControl.commentsPaused && 'Kommentelés',
                      ]
                        .filter(Boolean)
                        .join(', ')}{' '}
                      átmenetileg szünetel.
                    </span>
                    {systemControl.pauseNotice && (
                      <span className="text-amber-100/85"> — {systemControl.pauseNotice}</span>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Home Hero Header with "Boldog karácsonyt!" & "Készítette: Krisztofer" */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-3 border-b border-sky-300/15 mb-4">
              <div>
                <h1 className="font-display text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight text-transparent bg-clip-text bg-gradient-to-r from-white via-sky-200 to-slate-300">
                  Boldog karácsonyt!
                </h1>
                <p className="text-xs sm:text-sm text-sky-200/90 mt-0.5">
                  Készítette: <strong className="text-white">Krisztofer</strong> · Magyar karácsonyi videómegosztó közösség
                </p>
              </div>

              {/* Feed Filter Tabs */}
              <div className="flex items-center gap-1 p-1 rounded-xl bg-[#081734]/90 border border-sky-300/20 self-start">
                <button
                  type="button"
                  onClick={() => {
                    setFeedFilter('forYou');
                    setActiveIndex(0);
                  }}
                  className={`min-h-[36px] px-3.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
                    feedFilter === 'forYou' ? 'bg-sky-400 text-slate-950' : 'text-slate-300 hover:text-white'
                  }`}
                >
                  Neked
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setFeedFilter('featured');
                    setActiveIndex(0);
                  }}
                  className={`min-h-[36px] px-3.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
                    feedFilter === 'featured' ? 'bg-sky-400 text-slate-950' : 'text-slate-300 hover:text-white'
                  }`}
                >
                  Kiemelt videók
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setFeedFilter('following');
                    setActiveIndex(0);
                  }}
                  className={`min-h-[36px] px-3.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
                    feedFilter === 'following' ? 'bg-sky-400 text-slate-950' : 'text-slate-300 hover:text-white'
                  }`}
                >
                  Követettek
                </button>
              </div>
            </div>

            {/* Vertical Swipeable Video Feed + Desktop Context Rail */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Left Desktop Quick Info & Challenges */}
              <aside className="hidden lg:flex lg:col-span-3 flex-col gap-5">
                <div className="rounded-2xl border border-sky-300/15 bg-[#081734]/80 p-5 space-y-3">
                  <div className="flex items-center gap-2 text-sky-300 text-xs font-semibold">
                    <Flame className="w-4 h-4" />
                    <span>Aktív karácsonyi kihívások</span>
                  </div>
                  <div className="divide-y divide-sky-300/10">
                    {challenges
                      .filter((c) => c.isActive)
                      .slice(0, 3)
                      .map((ch) => (
                        <button
                          key={ch.id}
                          type="button"
                          onClick={() => {
                            if (!ownProfile) {
                              setAuthModalOpen(true);
                              return;
                            }
                            setPreselectedChallengeId(ch.id);
                            setUploadModalOpen(true);
                          }}
                          className="w-full py-2.5 text-left hover:text-sky-300 transition-colors"
                        >
                          <p className="text-sm font-semibold text-white">{ch.title}</p>
                          <p className="text-xs text-slate-400">
                            {ch.hashtag} · +{ch.rewardPoints} pt
                          </p>
                        </button>
                      ))}
                  </div>
                </div>

                <div className="rounded-2xl border border-sky-300/15 bg-[#081734]/80 p-5 space-y-3">
                  <h3 className="font-display text-sm font-bold text-white">Magyar kategóriák</h3>
                  <div className="flex flex-wrap gap-2">
                    {categories
                      .filter((c) => c.isActive)
                      .map((cat) => (
                        <button
                          key={cat.id}
                          type="button"
                          onClick={() => setView('explore')}
                          className="px-3 py-1.5 rounded-lg bg-[#040e21] border border-sky-300/15 text-xs text-slate-200 hover:border-sky-300/45 hover:text-white transition-colors"
                        >
                          {cat.name}
                        </button>
                      ))}
                  </div>
                </div>
              </aside>

              {/* Center Vertical Snap-Scroll Video Feed */}
              <div className="lg:col-span-6 flex items-center justify-center gap-3">
                {feedVideos.length === 0 ? (
                  <div className="w-full max-w-[430px] h-[68vh] rounded-2xl border border-sky-300/20 bg-[#081734]/85 flex flex-col items-center justify-center p-8 text-center space-y-4">
                    <Snowflake className="w-10 h-10 text-sky-300" />
                    <h2 className="font-display text-xl font-bold text-white">
                      {feedFilter === 'following'
                        ? 'Még nem követsz alkotókat'
                        : 'Nincs megjeleníthető videó'}
                    </h2>
                    <p className="text-sm text-slate-300">
                      {feedFilter === 'following'
                        ? 'Kövess magyar alkotókat a Neked vagy a Felfedezés fülön, és itt jelennek meg az új videóik!'
                        : 'Tölts fel egy vicces karácsonyi videót, és indítsd el a hóesést!'}
                    </p>
                    <button
                      type="button"
                      onClick={() => setFeedFilter('forYou')}
                      className="min-h-[44px] px-5 rounded-xl bg-sky-400 text-slate-950 font-bold text-sm"
                    >
                      Vissza a Neked folyamhoz
                    </button>
                  </div>
                ) : (
                  <>
                    <div
                      ref={feedContainerRef}
                      onScroll={(e) => {
                        const el = e.currentTarget;
                        const itemH = el.clientHeight;
                        if (itemH > 0) {
                          const idx = Math.round(el.scrollTop / itemH);
                          if (idx !== activeIndex && idx >= 0 && idx < feedVideos.length) {
                            setActiveIndex(idx);
                          }
                        }
                      }}
                      className="w-full h-[74vh] sm:h-[78vh] max-h-[820px] overflow-y-scroll snap-y snap-mandatory no-scrollbar space-y-4"
                    >
                      {feedVideos.map((vid, idx) => (
                        <div
                          key={vid.id}
                          className="w-full h-[74vh] sm:h-[78vh] max-h-[820px] snap-start snap-always flex items-center justify-center"
                        >
                          <VideoPlayerCard
                            video={vid}
                            isActive={idx === activeIndex}
                            isLiked={likedIds.has(vid.id)}
                            isFavorited={favoritedIds.has(vid.id)}
                            isFollowingAuthor={followingIds.has(vid.authorId)}
                            isOwnVideo={ownProfile?.uid === vid.authorId}
                            onToggleLike={() => void handleToggleLike(vid)}
                            onToggleFavorite={() => void handleToggleFavorite(vid)}
                            onOpenComments={() => setCommentsVideoId(vid.id)}
                            onShare={() => void handleShareVideo(vid)}
                            onToggleFollow={() => void handleToggleFollow(vid.authorId)}
                            onOpenProfile={(uid) => openProfilePage(uid)}
                            onOpenReport={() => {
                              const prof = requireSignedInProfile();
                              if (!prof) return;
                              setReportTarget({
                                targetType: 'video',
                                targetId: vid.id,
                                label: vid.title,
                              });
                            }}
                          />
                        </div>
                      ))}
                    </div>

                    {/* Desktop Vertical Stepper Buttons */}
                    <div className="hidden sm:flex flex-col gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={activeIndex <= 0}
                        onClick={() => scrollToVideoIndex(activeIndex - 1)}
                        aria-label="Előző videó"
                        className="w-11 h-11 rounded-full bg-[#081734]/90 border border-sky-300/25 flex items-center justify-center text-white hover:bg-sky-400 hover:text-slate-950 disabled:opacity-35 transition-colors"
                      >
                        <ChevronUp className="w-5 h-5" />
                      </button>
                      <span className="text-center text-[11px] font-mono tabular-nums text-slate-400">
                        {activeIndex + 1}/{feedVideos.length}
                      </span>
                      <button
                        type="button"
                        disabled={activeIndex >= feedVideos.length - 1}
                        onClick={() => scrollToVideoIndex(activeIndex + 1)}
                        aria-label="Következő videó"
                        className="w-11 h-11 rounded-full bg-[#081734]/90 border border-sky-300/25 flex items-center justify-center text-white hover:bg-sky-400 hover:text-slate-950 disabled:opacity-35 transition-colors"
                      >
                        <ChevronDown className="w-5 h-5" />
                      </button>
                    </div>
                  </>
                )}
              </div>

              {/* Right Desktop Active Video Details & Creator Spotlight */}
              <aside className="hidden lg:flex lg:col-span-3 flex-col gap-5">
                {activeVideo && (
                  <div className="rounded-2xl border border-sky-300/15 bg-[#081734]/80 p-5 space-y-3">
                    <p className="text-xs text-sky-300 font-semibold">Jelenlegi videó</p>
                    <h3 className="font-display text-base font-bold text-white leading-snug">
                      {activeVideo.title}
                    </h3>
                    {activeVideo.description && (
                      <p className="text-xs text-slate-300 leading-relaxed">
                        {activeVideo.description}
                      </p>
                    )}
                    <div className="pt-2 border-t border-sky-300/10 flex items-center justify-between text-xs text-slate-400 tabular-nums">
                      <span>{activeVideo.viewsCount.toLocaleString('hu-HU')} megtekintés</span>
                      <span>{activeVideo.commentsCount.toLocaleString('hu-HU')} komment</span>
                    </div>
                  </div>
                )}

                <div className="rounded-2xl border border-sky-300/15 bg-[#081734]/80 p-5 space-y-3">
                  <p className="text-xs text-slate-400">
                    {ownProfile
                      ? `Bejelentkezve: ${ownProfile.displayName} (${ownProfile.rankName} · ${ownProfile.points} pt)`
                      : 'Csatlakozz a magyar karácsonyi közösséghez!'}
                  </p>
                  {!ownProfile && (
                    <button
                      type="button"
                      onClick={() => setAuthModalOpen(true)}
                      className="w-full min-h-[42px] rounded-xl bg-sky-400 hover:bg-sky-300 text-slate-950 font-bold text-xs transition-colors"
                    >
                      Belépés / Regisztráció
                    </button>
                  )}
                </div>
              </aside>
            </div>
          </div>
        )}

        {view === 'explore' && (
          <ExploreView
            videos={allVideos}
            categories={categories}
            creators={creators}
            onPlayVideo={jumpToVideoInFeed}
            onOpenProfile={(uid) => openProfilePage(uid)}
          />
        )}

        {view === 'hoelo' && (
          activeLiveRoomStream ? (
            <HoEloRoom
              initialStream={activeLiveRoomStream}
              initialHostMedia={activeLiveHostMedia}
              currentUserProfile={ownProfile}
              ownWallet={ownWallet}
              ownPermission={ownLivePermission}
              creators={creators}
              isOwner={isOwnerVerified}
              isAdmin={isAdmin}
              commentsPaused={systemControl.commentsPaused}
              onRequireAuth={() => setAuthModalOpen(true)}
              onOpenReport={(target) => setReportTarget(target)}
              onOpenProfile={(uid) => {
                setActiveLiveRoomStream(null);
                stopMediaStream(activeLiveHostMedia);
                setActiveLiveHostMedia(null);
                openProfilePage(uid);
              }}
              onOpenHoCoinStore={() => {
                setActiveLiveRoomStream(null);
                stopMediaStream(activeLiveHostMedia);
                setActiveLiveHostMedia(null);
                setShowHoCoinOwnerCenter(false);
                setView('hocoin');
              }}
              onCloseRoom={() => {
                stopMediaStream(activeLiveHostMedia);
                setActiveLiveHostMedia(null);
                setActiveLiveRoomStream(null);
              }}
              onNotifyToast={showToast}
            />
          ) : (
            <HoEloView
              currentUserProfile={ownProfile}
              liveStreams={liveStreams}
              ownStreamHistory={ownLiveHistory}
              hoeloSetting={hoeloSetting}
              ownPermission={ownLivePermission}
              categories={categories}
              followerIds={Array.from(followerIds)}
              isOwner={isOwnerVerified}
              onRequireAuth={() => setAuthModalOpen(true)}
              onOpenRoom={(stream, hostMedia) => {
                setActiveLiveHostMedia(hostMedia ?? null);
                setActiveLiveRoomStream(stream);
              }}
              onNotifyToast={showToast}
            />
          )
        )}

        {view === 'messages' && (
          <MessengerView
            currentUserProfile={ownProfile}
            isPlatformAdmin={isAdmin}
            isOwner={isOwnerVerified}
            messagingPaused={systemControl.messagingPaused}
            pauseNotice={systemControl.pauseNotice}
            userEmail={firebaseUser?.email || userPrivate?.email || ''}
            directThread={ownDirectThread}
            openDirectChatInitial={openDirectChatInMessenger}
            onClearOpenDirectChat={() => setOpenDirectChatInMessenger(false)}
            onOpenAdminMessages={() => {
              setAdminOpenMessagesSignal((n) => n + 1);
              setView('admin');
            }}
            memberships={groupMemberships}
            presenceMap={presenceMap}
            registeredProfiles={firestoreProfiles}
            followingIds={followingIds}
            followerIds={followerIds}
            onOpenAuth={() => setAuthModalOpen(true)}
            onOpenProfile={(uid) => openProfilePage(uid)}
            onNotifyToast={showToast}
          />
        )}

        {view === 'challenges' && (
          <ChallengesView
            challenges={challenges}
            ranks={ranks}
            currentUserProfile={ownProfile}
            creators={creators}
            onJoinChallenge={(challengeId) => {
              if (!ownProfile) {
                setAuthModalOpen(true);
                return;
              }
              setPreselectedChallengeId(challengeId);
              setUploadModalOpen(true);
            }}
            onOpenProfile={(uid) => openProfilePage(uid)}
          />
        )}

        {view === 'notifications' && (
          <NotificationsView
            notifications={notifications}
            publishedAnnouncements={publishedAnnouncements}
            readBroadcastIds={readBroadcastIds}
            onMarkBroadcastRead={(id) => markBroadcastIdsRead([id])}
            onMarkAllBroadcastsRead={(ids) => markBroadcastIdsRead(ids)}
            isSignedIn={Boolean(ownProfile)}
            onOpenAuth={() => setAuthModalOpen(true)}
            onOpenVideo={jumpToVideoInFeed}
            onOpenSupport={(ticketId) => {
              if (ticketId) setSelectedSupportTicketId(ticketId);
              setView('support');
            }}
            onOpenDirectMessage={(_threadId, isOwnerInboxAlert) => {
              if (isOwnerInboxAlert && isBootstrappedAdminEmail && isServerVerifiedOwner) {
                setAdminOpenMessagesSignal((n) => n + 1);
                setView('admin');
              } else {
                setOpenDirectChatInMessenger(true);
                setView('messages');
              }
            }}
            onOpenLiveStream={(streamId) => {
              const target = liveStreams.find((s) => s.id === streamId && s.status === 'live');
              setActiveLiveHostMedia(null);
              if (target) {
                setActiveLiveRoomStream(target);
              } else {
                setActiveLiveRoomStream(null);
                showToast('Ez az élő adás már véget ért — nézd meg az aktív HóÉlő közvetítéseket!');
              }
              setView('hoelo');
            }}
          />
        )}

        {view === 'support' && (
          <HoTamogatasView
            currentUserProfile={ownProfile}
            userEmail={firebaseUser?.email || userPrivate?.email || ''}
            tickets={userSupportTickets}
            selectedTicketId={selectedSupportTicketId}
            onSelectTicket={setSelectedSupportTicketId}
            onOpenAuth={() => setAuthModalOpen(true)}
            onNotifyToast={showToast}
          />
        )}

        {view === 'profile' && (
          <ProfileView
            profile={profileBeingViewed}
            isOwnProfile={isViewingOwnProfile}
            isAdmin={isAdmin}
            isFollowing={profileBeingViewed ? followingIds.has(profileBeingViewed.uid) : false}
            isFollowerAccepted={profileBeingViewed ? followingIds.has(profileBeingViewed.uid) : false}
            videos={allVideos}
            favoriteVideoIds={favoritedIds}
            allCreators={creators}
            ranks={ranks}
            onPlayVideo={jumpToVideoInFeed}
            onToggleFollow={(target) => void handleToggleFollow(target.uid)}
            onOpenAuth={() => setAuthModalOpen(true)}
            onSignOut={() => {
              if (ownProfile) void setUserPresence(ownProfile, false);
              setHasEnteredApp(false);
              void signOut(auth);
            }}
            onOpenUpload={() => {
              setPreselectedChallengeId(undefined);
              setUploadModalOpen(true);
            }}
            onOpenAdmin={() => setView('admin')}
            isOwner={isOwnerVerified}
            onOpenSystemControl={() => {
              setAdminOpenSystemControlSignal((n) => n + 1);
              setView('admin');
            }}
            onOpenNotifications={() => setView('notifications')}
            unreadNotificationsCount={unreadNotifCount}
            onOpenSupport={() => setView('support')}
            supportUnreadCount={userSupportUnreadCount}
            onOpenDownload={openDownloadPage}
            onOpenProfile={(uid) => openProfilePage(uid)}
          />
        )}

        {view === 'hocoin' && (
          showHoCoinOwnerCenter ? (
            <HoCoinOwnerAdminView
              currentUserProfile={ownProfile}
              supportUnreadCount={ownerUnreadSupportCount}
              ownerMessagesUnreadCount={ownerMessagesUnreadCount}
              systemControl={systemControl}
              profiles={firestoreProfiles}
              onBackToStore={() => setShowHoCoinOwnerCenter(false)}
              onNotifyToast={showToast}
            />
          ) : (
            <HoCoinStoreView
              currentUserProfile={ownProfile}
              wallet={ownWallet}
              packages={hocoinPackages.length > 0 ? hocoinPackages : DEFAULT_HOCOIN_PACKAGES}
              transactions={ownHoCoinTxs}
              settings={hocoinSetting}
              isServerVerifiedOwner={isServerVerifiedOwner}
              onOpenOwnerCenter={() => setShowHoCoinOwnerCenter(true)}
              onOpenAuth={() => setAuthModalOpen(true)}
              onNotifyToast={showToast}
            />
          )
        )}

        {view === 'admin' && (
          isAdmin ? (
            <AdminDashboard
              currentAdminProfile={ownProfile}
              isOwner={isOwnerVerified}
              isOwnerCandidate={isBootstrappedAdminEmail}
              ownerVerifying={ownerVerifying}
              onRetryOwnerVerify={() => setOwnerVerifyAttempt((a) => a + 1)}
              supportUnreadCount={ownerUnreadSupportCount}
              ownerMessagesUnreadCount={ownerMessagesUnreadCount}
              openMessagesSignal={adminOpenMessagesSignal}
              openSystemControlSignal={adminOpenSystemControlSignal}
              systemControl={systemControl}
              profiles={creators}
              videos={allVideos}
              categories={categories}
              ranks={ranks}
              challenges={challenges}
              rules={siteRules}
              onWatchLiveStream={(stream) => {
                setActiveLiveHostMedia(null);
                setActiveLiveRoomStream(stream);
                setView('hoelo');
              }}
              onNotifyToast={showToast}
            />
          ) : (
            <div className="max-w-lg mx-auto px-4 py-16 text-center space-y-4">
              <div className="rounded-2xl border border-rose-400/30 bg-[#081734]/90 p-8 space-y-3">
                <Shield className="w-8 h-8 text-rose-400 mx-auto" />
                <h2 className="font-display text-xl font-bold text-white">Hozzáférés megtagadva</h2>
                <p className="text-sm text-slate-300">
                  Az Adminisztrációs Központ csak jogosult adminisztrátorok számára érhető el.
                </p>
              </div>
            </div>
          )
        )}
      </div>

      {/* Mobile Fixed Thumb-Zone Bottom Navigation (<= 15% cap with top bar) */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 z-40 h-14 bg-[#040e21]/95 backdrop-blur-xl border-t border-sky-300/15 grid grid-cols-6 items-center">
        <button
          type="button"
          onClick={() => setView('feed')}
          className={`flex flex-col items-center justify-center h-full px-0.5 ${
            view === 'feed' ? 'text-sky-300' : 'text-slate-400'
          }`}
        >
          <Home className="w-5 h-5" />
          <span className="text-[10px] font-medium mt-0.5 truncate">Folyam</span>
        </button>

        <button
          type="button"
          onClick={() => setView('explore')}
          className={`flex flex-col items-center justify-center h-full px-0.5 ${
            view === 'explore' ? 'text-sky-300' : 'text-slate-400'
          }`}
        >
          <Compass className="w-5 h-5" />
          <span className="text-[10px] font-medium mt-0.5 truncate">Felfedezés</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveLiveRoomStream(null);
            stopMediaStream(activeLiveHostMedia);
            setActiveLiveHostMedia(null);
            setView('hoelo');
          }}
          className={`relative flex flex-col items-center justify-center h-full px-0.5 ${
            view === 'hoelo' ? 'text-rose-300' : 'text-slate-300'
          }`}
        >
          <Radio className="w-5 h-5 text-rose-400" />
          {liveStreams.length > 0 && (
            <span className="absolute top-1.5 right-2 min-w-[15px] h-3.5 px-1 rounded-full bg-rose-500 text-white text-[9px] font-extrabold font-mono flex items-center justify-center">
              {liveStreams.length}
            </span>
          )}
          <span className="text-[10px] font-semibold mt-0.5 truncate">HóÉlő</span>
        </button>

        <button
          type="button"
          onClick={() => {
            if (!ownProfile) setAuthModalOpen(true);
            else {
              setPreselectedChallengeId(undefined);
              setUploadModalOpen(true);
            }
          }}
          className="flex flex-col items-center justify-center h-full px-0.5 text-sky-300"
        >
          <PlusSquare className="w-5 h-5" />
          <span className="text-[10px] font-semibold mt-0.5 truncate">Feltöltés</span>
        </button>

        <button
          type="button"
          onClick={() => setView('messages')}
          className={`relative flex flex-col items-center justify-center h-full px-0.5 ${
            view === 'messages' ? 'text-sky-300' : 'text-slate-400'
          }`}
        >
          <MessagesSquare className="w-5 h-5" />
          {unreadMessagesCount > 0 && (
            <span className="absolute top-1.5 right-2 min-w-[16px] h-4 px-1 rounded-md bg-sky-300 text-slate-950 text-[10px] font-extrabold font-mono tabular-nums flex items-center justify-center">
              {unreadMessagesCount > 9 ? '9+' : unreadMessagesCount}
            </span>
          )}
          <span className="text-[10px] font-medium mt-0.5 truncate">Üzenetek</span>
        </button>

        <button
          type="button"
          onClick={() => openProfilePage(null)}
          className={`relative flex flex-col items-center justify-center h-full px-0.5 ${
            view === 'profile' || view === 'notifications' || view === 'admin'
              ? 'text-sky-300'
              : 'text-slate-400'
          }`}
        >
          <UserIcon className="w-5 h-5" />
          <span className="text-[10px] font-medium mt-0.5 truncate">Profil</span>
        </button>
      </nav>

      {/* Modals & Drawers */}
      <AuthModal
        isOpen={authModalOpen}
        rules={siteRules}
        needsRegistrationCompletion={needsRegistrationCompletion}
        pendingUserEmail={firebaseUser?.email || ''}
        pendingUserUid={firebaseUser?.uid}
        pendingDisplayName={firebaseUser?.displayName || ''}
        pendingPhotoUrl={firebaseUser?.photoURL || ''}
        onClose={() => {
          if (!needsRegistrationCompletion) setAuthModalOpen(false);
        }}
        onRegistered={() => showToast('Sikeres regisztráció! Boldog karácsonyt! +25 hópont')}
      />

      <UploadModal
        isOpen={uploadModalOpen}
        profile={ownProfile}
        categories={categories}
        challenges={challenges}
        ranks={ranks}
        preselectedChallengeId={preselectedChallengeId}
        uploadPaused={systemControl.videoUploadPaused}
        pauseNotice={systemControl.pauseNotice}
        isOwner={isOwnerVerified}
        onClose={() => setUploadModalOpen(false)}
        onPublished={(vidId) => {
          showToast('Videód sikeresen megjelent a HóTikTokon!');
          jumpToVideoInFeed(vidId);
        }}
      />

      <CommentsDrawer
        video={commentsVideo}
        currentUserProfile={ownProfile}
        isAdmin={isAdmin}
        isOwner={isOwnerVerified}
        commentsPaused={systemControl.commentsPaused}
        pauseNotice={systemControl.pauseNotice}
        ranks={ranks}
        onClose={() => setCommentsVideoId(null)}
        onRequireAuth={() => {
          setCommentsVideoId(null);
          setAuthModalOpen(true);
        }}
        onReportComment={(commentId) => {
          const prof = requireSignedInProfile();
          if (!prof || !commentsVideo) return;
          setReportTarget({
            targetType: 'comment',
            targetId: commentId,
            videoId: commentsVideo.id,
            label: `Hozzászólás (${commentsVideo.title.slice(0, 30)}...)`,
          });
        }}
      />

      <ReportModal
        target={reportTarget}
        reporter={ownProfile}
        onClose={() => setReportTarget(null)}
        onSubmitted={() => showToast('Köszönjük! A jelentést továbbítottuk az Adminisztrációs Központba.')}
      />

      {/* Offline Status Banner */}
      <OfflineIndicator />

      {/* Toast Feedback */}
      {toastMsg && (
        <div className="fixed bottom-20 sm:bottom-6 left-1/2 -translate-x-1/2 z-[80] px-5 py-3 rounded-2xl bg-[#0b234d] border border-sky-300/40 text-sm font-semibold text-white shadow-2xl flex items-center gap-2 whitespace-nowrap">
          <Bell className="w-4 h-4 text-sky-300 shrink-0" />
          <span>{toastMsg}</span>
        </div>
      )}

      {/* Subtle Footer Credit + Download Link */}
      <footer className="hidden sm:flex items-center justify-center gap-3 py-4 text-center text-xs text-slate-400 border-t border-sky-300/10">
        <span>HóTikTok · Boldog karácsonyt! · Készítette: Krisztofer</span>
        <span aria-hidden="true">·</span>
        <button
          type="button"
          onClick={openDownloadPage}
          className="text-sky-300 hover:text-sky-200 underline underline-offset-4 transition-colors"
        >
          HóTikTok letöltése (Android / iPhone)
        </button>
      </footer>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <MainApp />
    </ErrorBoundary>
  );
}
