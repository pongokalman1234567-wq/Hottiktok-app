import { useEffect, useState } from 'react';
import { collection, onSnapshot, orderBy, query } from 'firebase/firestore';
import {
  Award,
  Bell,
  CheckCircle,
  Eye,
  EyeOff,
  Flag,
  FolderKanban,
  LifeBuoy,
  Mail,
  Megaphone,
  MessageSquare,
  Plus,
  Radio,
  ScrollText,
  Send,
  Shield,
  Snowflake,
  Sparkles,
  Trash2,
  Users,
  Video,
} from 'lucide-react';
import { AdminMessagesCenter } from './AdminMessagesCenter';
import { HoEloAdminPanel } from './HoEloAdminPanel';
import { HoKozlemenyManager } from './HoKozlemenyManager';
import { HoRendszerKozpont } from './HoRendszerKozpont';
import { HoTamogatasAdminPanel } from './HoTamogatasAdminPanel';
import { DEFAULT_SYSTEM_CONTROL } from '../data/defaults';
import { ADMIN_EMAIL, db } from '../lib/firebase';
import {
  adminAdjustUserPoints,
  adminDeleteCategory,
  adminDeleteChallenge,
  adminDeleteRank,
  adminDeleteVideo,
  adminFetchAllComments,
  adminModerateComment,
  adminSaveCategory,
  adminSaveChallenge,
  adminSaveRank,
  adminSaveSiteRules,
  adminSendNotification,
  adminSetUserAdmin,
  adminToggleUserBan,
  adminUpdateReport,
  adminUpdateVideo,
  seedInitialFirestoreData,
} from '../services/hotiktokService';
import {
  CategoryItem,
  ChallengeItem,
  PublicProfile,
  RankItem,
  ReportItem,
  SiteRules,
  SystemControlState,
  UserPrivate,
  VideoItem,
} from '../types';

type AdminTab =
  | 'horendszerkozpont'
  | 'users'
  | 'videos'
  | 'comments'
  | 'reports'
  | 'rules'
  | 'categories'
  | 'ranks'
  | 'notifications'
  | 'hokozlemeny'
  | 'hotamogatas'
  | 'messages'
  | 'hoelo';

interface AdminDashboardProps {
  currentAdminProfile: PublicProfile | null;
  isOwner: boolean;
  isOwnerCandidate?: boolean;
  ownerVerifying?: boolean;
  onRetryOwnerVerify?: () => void;
  supportUnreadCount?: number;
  ownerMessagesUnreadCount?: number;
  openMessagesSignal?: number;
  openSystemControlSignal?: number;
  systemControl?: SystemControlState;
  profiles: PublicProfile[];
  videos: VideoItem[];
  categories: CategoryItem[];
  ranks: RankItem[];
  challenges: ChallengeItem[];
  rules: SiteRules;
  onWatchLiveStream?: (stream: import('../types').LiveStreamItem) => void;
  onNotifyToast: (msg: string) => void;
}

export function AdminDashboard({
  currentAdminProfile,
  isOwner,
  isOwnerCandidate = false,
  ownerVerifying = false,
  onRetryOwnerVerify,
  supportUnreadCount = 0,
  ownerMessagesUnreadCount = 0,
  openMessagesSignal = 0,
  openSystemControlSignal = 0,
  systemControl = DEFAULT_SYSTEM_CONTROL,
  profiles,
  videos,
  categories,
  ranks,
  challenges,
  rules,
  onWatchLiveStream,
  onNotifyToast,
}: AdminDashboardProps) {
  const [tab, setTab] = useState<AdminTab>('users');
  const [privateUsers, setPrivateUsers] = useState<UserPrivate[]>([]);
  const [reports, setReports] = useState<ReportItem[]>([]);
  const [commentsList, setCommentsList] = useState<
    Array<{
      videoId: string;
      videoTitle: string;
      id: string;
      authorUsername: string;
      authorDisplayName: string;
      text: string;
      isHidden: boolean;
    }>
  >([]);
  const [userSearch, setUserSearch] = useState('');
  const [videoSearch, setVideoSearch] = useState('');

  // Editable Rules
  const [rulesTitle, setRulesTitle] = useState(rules.title);
  const [rulesVersion, setRulesVersion] = useState(rules.version);
  const [rulesContent, setRulesContent] = useState(rules.content);

  // New Category
  const [newCatName, setNewCatName] = useState('');
  const [newCatDesc, setNewCatDesc] = useState('');

  // New Rank
  const [newRankName, setNewRankName] = useState('');
  const [newRankPoints, setNewRankPoints] = useState(200);
  const [newRankColor, setNewRankColor] = useState('#38bdf8');

  // New Challenge
  const [newChalTitle, setNewChalTitle] = useState('');
  const [newChalDesc, setNewChalDesc] = useState('');
  const [newChalTag, setNewChalTag] = useState('#HóTikTokKihívás');
  const [newChalPoints, setNewChalPoints] = useState(150);

  // Notification Broadcast
  const [notifRecipient, setNotifRecipient] = useState('all');
  const [notifMessage, setNotifMessage] = useState('');

  useEffect(() => {
    setRulesTitle(rules.title);
    setRulesVersion(rules.version);
    setRulesContent(rules.content);
  }, [rules]);

  useEffect(() => {
    const unsubUsers = onSnapshot(collection(db, 'users'), (snap) => {
      setPrivateUsers(snap.docs.map((d) => d.data() as UserPrivate));
    });

    const unsubReports = onSnapshot(
      query(collection(db, 'reports'), orderBy('createdAt', 'desc')),
      (snap) => {
        setReports(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<ReportItem, 'id'>),
          }))
        );
      }
    );

    return () => {
      unsubUsers();
      unsubReports();
    };
  }, []);

  useEffect(() => {
    if (openMessagesSignal > 0 && isOwner) {
      setTab('messages');
    }
  }, [openMessagesSignal, isOwner]);

  useEffect(() => {
    if (openSystemControlSignal > 0 && isOwner) {
      setTab('horendszerkozpont');
    }
  }, [openSystemControlSignal, isOwner]);

  useEffect(() => {
    if (tab === 'comments') {
      void adminFetchAllComments(videos).then(setCommentsList);
    }
  }, [tab, videos]);

  const navItems: Array<{
    id: AdminTab;
    label: string;
    icon: React.ReactNode;
    badgeCount?: number;
    highlighted?: boolean;
  }> = [
    ...(isOwner
      ? [
          {
            id: 'horendszerkozpont' as const,
            label: '❄️ HóRendszerközpont',
            icon: <Snowflake className="w-4 h-4 shrink-0" />,
            highlighted: true,
          },
        ]
      : []),
    { id: 'users', label: 'Felhasználók', icon: <Users className="w-4 h-4" /> },
    { id: 'videos', label: 'Videók', icon: <Video className="w-4 h-4" /> },
    { id: 'comments', label: 'Kommentek', icon: <MessageSquare className="w-4 h-4" /> },
    { id: 'reports', label: `Bejelentések (${reports.filter((r) => r.status === 'open').length})`, icon: <Flag className="w-4 h-4" /> },
    { id: 'rules', label: 'Szabályzat', icon: <ScrollText className="w-4 h-4" /> },
    { id: 'categories', label: 'Kategóriák', icon: <FolderKanban className="w-4 h-4" /> },
    { id: 'ranks', label: 'Rangok & Kihívások', icon: <Award className="w-4 h-4" /> },
    { id: 'notifications', label: 'Értesítések', icon: <Bell className="w-4 h-4" /> },
    ...(isOwner
      ? [
          {
            id: 'hoelo' as const,
            label: 'HóÉlő kezelés',
            icon: <Radio className="w-4 h-4 text-rose-400" />,
          },
          {
            id: 'messages' as const,
            label: 'Üzenetek',
            icon: <Mail className="w-4 h-4" />,
            badgeCount: ownerMessagesUnreadCount,
          },
          {
            id: 'hokozlemeny' as const,
            label: 'HóKözlemény létrehozása',
            icon: <Megaphone className="w-4 h-4" />,
          },
          {
            id: 'hotamogatas' as const,
            label:
              supportUnreadCount > 0
                ? `HóTámogatás (${supportUnreadCount})`
                : 'HóTámogatás',
            icon: <LifeBuoy className="w-4 h-4" />,
          },
        ]
      : []),
  ];

  const mergedUsers = profiles.map((p) => {
    const priv = privateUsers.find((u) => u.uid === p.uid);
    return { profile: p, priv };
  });

  const filteredUsers = mergedUsers.filter(({ profile, priv }) => {
    const q = userSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      profile.displayName.toLowerCase().includes(q) ||
      profile.username.toLowerCase().includes(q) ||
      (priv?.email || '').toLowerCase().includes(q)
    );
  });

  const filteredVideos = videos.filter((v) => {
    const q = videoSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      v.title.toLowerCase().includes(q) ||
      v.authorUsername.toLowerCase().includes(q) ||
      v.category.toLowerCase().includes(q)
    );
  });

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 pb-24 sm:pb-12 space-y-5">
      {/* Owner Verification In-Progress / Retry Banner if Owner Email Is Signed In */}
      {isOwnerCandidate && !isOwner && (
        <div className="rounded-2xl border border-sky-300/30 bg-[#081734]/95 px-4 sm:px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-xs sm:text-sm text-sky-100">
            <Snowflake className="w-4 h-4 text-sky-300 shrink-0" />
            <span>
              {ownerVerifying
                ? 'Tulajdonosi jogosultság szerveroldali ellenőrzése folyamatban (❄️ HóRendszerközpont)...'
                : 'A szerveroldali tulajdonosi hitelesítés megszakadt. Kattints az újrapróbálásra a ❄️ HóRendszerközpont eléréséhez.'}
            </span>
          </div>
          {!ownerVerifying && onRetryOwnerVerify && (
            <button
              type="button"
              onClick={onRetryOwnerVerify}
              className="min-h-[40px] px-4 rounded-xl bg-sky-400 hover:bg-sky-300 text-slate-950 font-bold text-xs transition-colors"
            >
              Újrapróbálás
            </button>
          )}
        </div>
      )}

      {/* Owner Top Bar with ❄️ HóRendszerközpont, Envelope "Üzenetek" Icon & HóTámogatás */}
      {isOwner && (
        <div className="rounded-2xl border border-sky-300/30 bg-gradient-to-r from-[#0b234d]/95 via-[#081734]/95 to-[#061229]/95 px-4 sm:px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 shadow-lg">
          <div className="flex items-center gap-2.5">
            <Shield className="w-5 h-5 text-amber-300 shrink-0" />
            <div>
              <p className="font-display text-sm sm:text-base font-extrabold text-white">
                Tulajdonosi Adminisztrációs Központ
              </p>
              <p className="text-[11px] text-sky-200/80">
                Közvetlen tulajdonosi vezérlőpult, rendszerirányítás, közlemények és felhasználói üzenetek
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setTab('horendszerkozpont')}
              className={`min-h-[44px] px-4 rounded-xl border text-xs sm:text-sm font-extrabold flex items-center gap-2 transition-all ${
                tab === 'horendszerkozpont'
                  ? 'bg-gradient-to-r from-sky-300 to-blue-300 text-slate-950 border-sky-200 shadow-[0_0_20px_rgba(56,189,248,0.35)]'
                  : 'bg-sky-400/15 border-sky-300/45 text-sky-100 hover:bg-sky-400/25 hover:border-sky-300'
              }`}
            >
              <Snowflake className="w-4 h-4 shrink-0" />
              <span>❄️ HóRendszerközpont</span>
            </button>

            <button
              type="button"
              onClick={() => setTab('messages')}
              aria-label="Adminisztrátori Üzenetek"
              className={`relative min-h-[44px] px-4 rounded-xl border text-xs sm:text-sm font-bold flex items-center gap-2 transition-all ${
                tab === 'messages'
                  ? 'bg-sky-400 text-slate-950 border-sky-300 shadow'
                  : 'bg-[#040e21]/90 border-sky-300/30 text-white hover:border-sky-300/70 hover:bg-sky-400/15'
              }`}
            >
              <Mail className="w-4 h-4 shrink-0" />
              <span>Üzenetek</span>
              {ownerMessagesUnreadCount > 0 && (
                <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-rose-500 text-white text-[11px] font-mono font-extrabold tabular-nums flex items-center justify-center shadow">
                  {ownerMessagesUnreadCount > 99 ? '99+' : ownerMessagesUnreadCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setTab('hotamogatas')}
              className={`min-h-[44px] px-3.5 rounded-xl border text-xs font-bold flex items-center gap-1.5 transition-all ${
                tab === 'hotamogatas'
                  ? 'bg-amber-300 text-slate-950 border-amber-300'
                  : 'bg-[#040e21]/85 border-sky-300/20 text-sky-200 hover:text-white'
              }`}
            >
              <LifeBuoy className="w-4 h-4 shrink-0" />
              <span>HóTámogatás</span>
              {supportUnreadCount > 0 && (
                <span className="px-1.5 py-0.5 rounded-full bg-rose-500 text-white text-[10px] font-mono font-extrabold">
                  {supportUnreadCount}
                </span>
              )}
            </button>
          </div>
        </div>
      )}

      <div className="flex flex-col lg:flex-row gap-6">
        {/* Sidebar / Main Admin Menu */}
        <aside className="w-full lg:w-64 shrink-0 space-y-4">
          <div className="rounded-2xl border border-sky-300/20 bg-[#081734]/95 p-4 space-y-3">
            <div className="flex items-center gap-2 text-amber-300">
              <Shield className="w-5 h-5" />
              <h2 className="font-display font-bold text-base text-white">
                Adminisztrációs Központ
              </h2>
            </div>
            <p className="text-xs text-slate-400">
              Teljes körű moderáció, tartalom- és közösségkezelés.
            </p>
            <button
              type="button"
              onClick={async () => {
                await seedInitialFirestoreData();
                onNotifyToast('Kezdő magyar tartalmak és beállítások szinkronizálva!');
              }}
              className="w-full min-h-[38px] px-3 rounded-xl bg-sky-400/15 hover:bg-sky-400/25 border border-sky-300/25 text-xs font-semibold text-sky-200 transition-colors"
            >
              Adatbázis kezdő adatok szinkronizálása
            </button>
          </div>

          <nav
            aria-label="Adminisztrációs főmenü"
            className="grid grid-cols-2 sm:grid-cols-3 lg:flex lg:flex-col gap-2 pb-1"
          >
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`min-h-[44px] px-3.5 rounded-xl text-xs sm:text-sm font-medium flex items-center justify-between gap-2 transition-colors ${
                  item.highlighted ? 'col-span-2 sm:col-span-3 lg:col-span-1' : ''
                } ${
                  tab === item.id
                    ? item.highlighted
                      ? 'bg-gradient-to-r from-sky-300 to-blue-300 text-slate-950 font-extrabold border border-sky-200 shadow-[0_0_20px_rgba(56,189,248,0.3)]'
                      : 'bg-sky-400 text-slate-950 font-semibold'
                    : item.highlighted
                    ? 'bg-gradient-to-r from-sky-400/20 via-blue-400/15 to-slate-200/10 text-white hover:from-sky-400/30 hover:to-blue-400/25 border border-sky-300/55 font-bold'
                    : 'bg-[#081734]/80 text-slate-300 hover:text-white border border-sky-300/10'
                }`}
              >
                <span className="flex items-center gap-2 min-w-0 truncate">
                  {item.icon}
                  <span className="truncate">{item.label}</span>
                </span>
                {typeof item.badgeCount === 'number' && item.badgeCount > 0 && (
                  <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-rose-500 text-white text-[10px] font-mono font-extrabold tabular-nums flex items-center justify-center shrink-0">
                    {item.badgeCount > 99 ? '99+' : item.badgeCount}
                  </span>
                )}
              </button>
            ))}
          </nav>
        </aside>

        {/* Main Workspace */}
        <main className="flex-1 min-w-0 rounded-2xl border border-sky-300/20 bg-[#081734]/90 p-5 sm:p-6 space-y-6">
          {/* 1. USERS */}
          {tab === 'users' && (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <h3 className="font-display text-xl font-bold text-white">
                  Felhasználók kezelése ({filteredUsers.length})
                </h3>
                <input
                  type="search"
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                  placeholder="Keresés név, @felhasználónév vagy e-mail..."
                  className="w-full sm:w-72 min-h-[40px] px-3.5 rounded-xl bg-[#040e21] border border-sky-300/20 text-sm text-white"
                />
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-sky-300/15 text-xs text-slate-400">
                      <th className="py-2.5 pr-4">Felhasználó</th>
                      <th className="py-2.5 pr-4">Szabályzat</th>
                      <th className="py-2.5 pr-4">Pont / Rang</th>
                      <th className="py-2.5 pr-4">Állapot</th>
                      <th className="py-2.5 text-right">Műveletek</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-sky-300/10">
                    {filteredUsers.map(({ profile, priv }) => (
                      <tr key={profile.uid} className="hover:bg-sky-400/[0.04]">
                        <td className="py-3 pr-4">
                          <p className="font-semibold text-white">{profile.displayName}</p>
                          <p className="text-xs text-slate-400">
                            @{profile.username} {priv?.email ? `· ${priv.email}` : ''}
                          </p>
                        </td>
                        <td className="py-3 pr-4 text-xs text-slate-300">
                          {priv ? (
                            <span className="text-emerald-300">
                              Elfogadva (v{priv.rulesVersion})
                            </span>
                          ) : (
                            <span className="text-slate-500">Kiemelt alkotó</span>
                          )}
                        </td>
                        <td className="py-3 pr-4">
                          <div className="flex items-center gap-2">
                            <span className="font-mono tabular-nums text-sky-300 text-xs">
                              {profile.points} pt
                            </span>
                            <span className="text-xs text-slate-400">· {profile.rankName}</span>
                            <button
                              type="button"
                              onClick={async () => {
                                await adminAdjustUserPoints(profile.uid, profile.points + 100, ranks);
                                onNotifyToast(`${profile.displayName} +100 hópontot kapott!`);
                              }}
                              className="px-2 py-1 rounded bg-sky-400/15 text-sky-200 text-[11px] hover:bg-sky-400/25"
                            >
                              +100 pt
                            </button>
                          </div>
                        </td>
                        <td className="py-3 pr-4 text-xs">
                          {profile.isBanned ? (
                            <span className="text-rose-400 font-semibold">Tiltva</span>
                          ) : priv?.role === 'admin' ? (
                            <span className="text-amber-300 font-semibold">Admin</span>
                          ) : (
                            <span className="text-emerald-300">Aktív</span>
                          )}
                        </td>
                        <td className="py-3 text-right">
                          <div className="inline-flex items-center gap-2">
                            {isOwner && priv && currentAdminProfile && profile.uid !== currentAdminProfile.uid && (
                              <button
                                type="button"
                                onClick={async () => {
                                  const makeAdmin = priv.role !== 'admin';
                                  await adminSetUserAdmin(profile.uid, makeAdmin, currentAdminProfile.uid);
                                  onNotifyToast(
                                    makeAdmin
                                      ? `${profile.displayName} admin jogot kapott.`
                                      : `${profile.displayName} admin joga visszavonva.`
                                  );
                                }}
                                className="px-2.5 py-1.5 rounded-lg border border-sky-300/20 text-xs text-sky-200 hover:bg-sky-400/10"
                              >
                                {priv.role === 'admin' ? 'Admin elvétel' : 'Adminná tétel'}
                              </button>
                            )}
                            {currentAdminProfile?.uid !== profile.uid && (
                              <button
                                type="button"
                                onClick={async () => {
                                  await adminToggleUserBan(
                                    profile.uid,
                                    !profile.isBanned,
                                    'Moderátori felfüggesztés a közösségi szabályzat megszegése miatt.'
                                  );
                                  onNotifyToast(
                                    !profile.isBanned
                                      ? `${profile.displayName} tiltva lett.`
                                      : `${profile.displayName} tiltása feloldva.`
                                  );
                                }}
                                className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold ${
                                  profile.isBanned
                                    ? 'bg-emerald-500/20 text-emerald-200'
                                    : 'bg-rose-500/20 text-rose-200 hover:bg-rose-500/30'
                                }`}
                              >
                                {profile.isBanned ? 'Feloldás' : 'Tiltás'}
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* 2. VIDEOS */}
          {tab === 'videos' && (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <h3 className="font-display text-xl font-bold text-white">
                  Videók kezelése ({filteredVideos.length})
                </h3>
                <input
                  type="search"
                  value={videoSearch}
                  onChange={(e) => setVideoSearch(e.target.value)}
                  placeholder="Keresés videócím vagy alkotó alapján..."
                  className="w-full sm:w-72 min-h-[40px] px-3.5 rounded-xl bg-[#040e21] border border-sky-300/20 text-sm text-white"
                />
              </div>

              <div className="divide-y divide-sky-300/10">
                {filteredVideos.map((vid) => (
                  <div
                    key={vid.id}
                    className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="min-w-0 space-y-1">
                      <p className="font-semibold text-sm text-white truncate">{vid.title}</p>
                      <p className="text-xs text-slate-400">
                        @{vid.authorUsername} · {vid.category} ·{' '}
                        <span className="tabular-nums">{vid.likesCount} lájk</span> ·{' '}
                        <span
                          className={
                            vid.status === 'active' ? 'text-emerald-300' : 'text-amber-300'
                          }
                        >
                          {vid.status === 'active' ? 'Aktív' : 'Rejtett'}
                        </span>
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0 flex-wrap">
                      {!vid.isDemoOnly ? (
                        <>
                          <button
                            type="button"
                            onClick={async () => {
                              await adminUpdateVideo(vid.id, { isFeatured: !vid.isFeatured });
                              onNotifyToast(
                                !vid.isFeatured
                                  ? 'Videó kiemelve a főoldalon!'
                                  : 'Kiemelés eltávolítva.'
                              );
                            }}
                            className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1 ${
                              vid.isFeatured
                                ? 'bg-sky-400 text-slate-950'
                                : 'border border-sky-300/25 text-sky-200'
                            }`}
                          >
                            <Sparkles className="w-3.5 h-3.5" />
                            <span>{vid.isFeatured ? 'Kiemelt' : 'Kiemelés'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              const next = vid.status === 'active' ? 'hidden' : 'active';
                              await adminUpdateVideo(vid.id, { status: next });
                              onNotifyToast(next === 'hidden' ? 'Videó elrejtve.' : 'Videó visszaállítva.');
                            }}
                            className="px-3 py-1.5 rounded-lg border border-sky-300/20 text-xs text-slate-200 flex items-center gap-1"
                          >
                            {vid.status === 'active' ? (
                              <>
                                <EyeOff className="w-3.5 h-3.5" />
                                <span>Elrejtés</span>
                              </>
                            ) : (
                              <>
                                <Eye className="w-3.5 h-3.5" />
                                <span>Megjelenítés</span>
                              </>
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              await adminDeleteVideo(vid.id);
                              onNotifyToast('Videó véglegesen törölve.');
                            }}
                            className="px-2.5 py-1.5 rounded-lg bg-rose-500/20 text-rose-200 hover:bg-rose-500/30 text-xs"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </>
                      ) : (
                        <span className="text-xs text-slate-400">
                          Szinkronizáld a kezdő adatokat a szerkesztéshez
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 3. COMMENTS */}
          {tab === 'comments' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-xl font-bold text-white">Komment moderáció</h3>
                <button
                  type="button"
                  onClick={() => void adminFetchAllComments(videos).then(setCommentsList)}
                  className="px-3 py-1.5 rounded-lg border border-sky-300/25 text-xs text-sky-200"
                >
                  Frissítés
                </button>
              </div>
              {commentsList.length === 0 ? (
                <p className="text-sm text-slate-400 py-8 text-center">
                  Még nincs adatbázisba mentett hozzászólás.
                </p>
              ) : (
                <div className="divide-y divide-sky-300/10">
                  {commentsList.map((c) => (
                    <div key={`${c.videoId}_${c.id}`} className="py-3 flex items-start justify-between gap-3">
                      <div className="space-y-1">
                        <p className="text-xs text-slate-400">
                          <strong className="text-sky-200">{c.authorDisplayName}</strong> (@{c.authorUsername}) ·{' '}
                          <span className="text-slate-500">{c.videoTitle}</span>
                        </p>
                        <p className="text-sm text-white">{c.text}</p>
                        {c.isHidden && <span className="text-[11px] text-amber-300">Rejtett</span>}
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={async () => {
                            await adminModerateComment(c.videoId, c.id, c.isHidden ? 'restore' : 'hide');
                            const updated = await adminFetchAllComments(videos);
                            setCommentsList(updated);
                          }}
                          className="px-2.5 py-1.5 rounded-lg border border-sky-300/20 text-xs text-slate-200"
                        >
                          {c.isHidden ? 'Visszaállít' : 'Elrejt'}
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await adminModerateComment(c.videoId, c.id, 'delete');
                            const updated = await adminFetchAllComments(videos);
                            setCommentsList(updated);
                          }}
                          className="px-2.5 py-1.5 rounded-lg bg-rose-500/20 text-rose-200 text-xs"
                        >
                          Törlés
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* 4. REPORTS */}
          {tab === 'reports' && (
            <div className="space-y-4">
              <h3 className="font-display text-xl font-bold text-white">
                Bejelentések és moderáció ({reports.length})
              </h3>
              {reports.length === 0 ? (
                <p className="text-sm text-slate-400 py-8 text-center">
                  Nincs aktív bejelentés. A közösség békésen ünnepel!
                </p>
              ) : (
                <div className="divide-y divide-sky-300/10">
                  {reports.map((rep) => (
                    <div key={rep.id} className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2 text-xs">
                          <span className="font-semibold text-sky-300 uppercase">{rep.targetType}</span>
                          <span className="text-slate-400">· Jelentette: @{rep.reporterUsername}</span>
                          <span
                            className={`font-semibold ${
                              rep.status === 'open'
                                ? 'text-amber-300'
                                : rep.status === 'resolved'
                                ? 'text-emerald-300'
                                : 'text-slate-400'
                            }`}
                          >
                            · {rep.status === 'open' ? 'Nyitott' : rep.status === 'resolved' ? 'Megoldva' : 'Elutasítva'}
                          </span>
                        </div>
                        <p className="text-sm text-white">{rep.reason}</p>
                        <p className="text-xs text-slate-400">Cél azonosító: {rep.targetId}</p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {rep.targetType === 'video' && (
                          <button
                            type="button"
                            onClick={async () => {
                              await adminUpdateVideo(rep.targetId, { status: 'hidden' });
                              await adminUpdateReport(rep.id, 'resolved', 'Videó elrejtve moderátor által.');
                              onNotifyToast('Videó elrejtve és jelentés lezárva.');
                            }}
                            className="px-3 py-1.5 rounded-lg bg-rose-500/20 text-rose-200 text-xs font-semibold"
                          >
                            Videó elrejtése
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={async () => {
                            await adminUpdateReport(rep.id, 'resolved', 'Kivizsgálva és lezárva.');
                            onNotifyToast('Bejelentés megoldottnak jelölve.');
                          }}
                          className="px-3 py-1.5 rounded-lg bg-emerald-500/20 text-emerald-200 text-xs font-semibold flex items-center gap-1"
                        >
                          <CheckCircle className="w-3.5 h-3.5" />
                          <span>Megoldva</span>
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await adminUpdateReport(rep.id, 'dismissed', 'Nem ütközik szabályzatba.');
                            onNotifyToast('Bejelentés elutasítva.');
                          }}
                          className="px-3 py-1.5 rounded-lg border border-sky-300/20 text-xs text-slate-300"
                        >
                          Elutasítás
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* 5. RULES */}
          {tab === 'rules' && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await adminSaveSiteRules({
                  title: rulesTitle,
                  version: rulesVersion,
                  content: rulesContent,
                  updatedBy: currentAdminProfile?.displayName || 'Krisztofer',
                });
                onNotifyToast('A közösségi szabályzat frissült!');
              }}
              className="space-y-4"
            >
              <h3 className="font-display text-xl font-bold text-white">Szabályzat szerkesztése</h3>
              <p className="text-xs text-slate-400">
                Minden új regisztráló felhasználónak ezt a szabályzatot kell elfogadnia belépés előtt.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs text-sky-200 mb-1">Szabályzat címe</label>
                  <input
                    type="text"
                    required
                    value={rulesTitle}
                    onChange={(e) => setRulesTitle(e.target.value)}
                    className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#040e21] border border-sky-300/20 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-sky-200 mb-1">Verzió</label>
                  <input
                    type="text"
                    required
                    value={rulesVersion}
                    onChange={(e) => setRulesVersion(e.target.value)}
                    className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#040e21] border border-sky-300/20 text-sm text-white"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs text-sky-200 mb-1">Szabályzat szövege</label>
                <textarea
                  rows={11}
                  required
                  value={rulesContent}
                  onChange={(e) => setRulesContent(e.target.value)}
                  className="w-full p-3.5 rounded-xl bg-[#040e21] border border-sky-300/20 text-sm text-white leading-relaxed"
                />
              </div>
              <button
                type="submit"
                className="min-h-[44px] px-5 rounded-xl bg-sky-400 hover:bg-sky-300 text-slate-950 font-bold text-sm"
              >
                Szabályzat mentése
              </button>
            </form>
          )}

          {/* 6. CATEGORIES */}
          {tab === 'categories' && (
            <div className="space-y-6">
              <h3 className="font-display text-xl font-bold text-white">Magyar kategóriák kezelése</h3>

              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!newCatName.trim()) return;
                  await adminSaveCategory({
                    name: newCatName,
                    description: newCatDesc,
                    order: categories.length + 1,
                    isActive: true,
                  });
                  setNewCatName('');
                  setNewCatDesc('');
                  onNotifyToast('Új kategória létrehozva!');
                }}
                className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-4 rounded-xl bg-[#040e21] border border-sky-300/15"
              >
                <input
                  type="text"
                  required
                  value={newCatName}
                  onChange={(e) => setNewCatName(e.target.value)}
                  placeholder="Új kategória neve..."
                  className="min-h-[42px] px-3 rounded-lg bg-[#081734] border border-sky-300/20 text-sm text-white"
                />
                <input
                  type="text"
                  value={newCatDesc}
                  onChange={(e) => setNewCatDesc(e.target.value)}
                  placeholder="Rövid leírás..."
                  className="min-h-[42px] px-3 rounded-lg bg-[#081734] border border-sky-300/20 text-sm text-white"
                />
                <button
                  type="submit"
                  className="min-h-[42px] px-4 rounded-lg bg-sky-400 hover:bg-sky-300 text-slate-950 font-bold text-sm flex items-center justify-center gap-1.5"
                >
                  <Plus className="w-4 h-4" />
                  <span>Hozzáadás</span>
                </button>
              </form>

              <div className="divide-y divide-sky-300/10">
                {categories.map((cat) => (
                  <div key={cat.id} className="py-3 flex items-center justify-between gap-3">
                    <div>
                      <p className="font-semibold text-sm text-white">{cat.name}</p>
                      <p className="text-xs text-slate-400">{cat.description || cat.slug}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={async () => {
                          await adminSaveCategory({ ...cat, isActive: !cat.isActive });
                          onNotifyToast('Kategória állapota frissítve.');
                        }}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                          cat.isActive
                            ? 'bg-emerald-500/20 text-emerald-200'
                            : 'bg-slate-700 text-slate-300'
                        }`}
                      >
                        {cat.isActive ? 'Aktív' : 'Inaktív'}
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await adminDeleteCategory(cat.id);
                          onNotifyToast('Kategória törölve.');
                        }}
                        className="px-2.5 py-1.5 rounded-lg bg-rose-500/20 text-rose-200 text-xs"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 7. RANKS & CHALLENGES */}
          {tab === 'ranks' && (
            <div className="space-y-8">
              <div className="space-y-4">
                <h3 className="font-display text-xl font-bold text-white">Rangrendszer kezelése</h3>
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (!newRankName.trim()) return;
                    await adminSaveRank({
                      name: newRankName,
                      minPoints: newRankPoints,
                      colorHex: newRankColor,
                      order: ranks.length + 1,
                    });
                    setNewRankName('');
                    onNotifyToast('Új rang elmentve!');
                  }}
                  className="grid grid-cols-1 sm:grid-cols-4 gap-3 p-4 rounded-xl bg-[#040e21] border border-sky-300/15"
                >
                  <input
                    type="text"
                    required
                    value={newRankName}
                    onChange={(e) => setNewRankName(e.target.value)}
                    placeholder="Rang neve..."
                    className="min-h-[40px] px-3 rounded-lg bg-[#081734] border border-sky-300/20 text-sm text-white"
                  />
                  <input
                    type="number"
                    min={0}
                    value={newRankPoints}
                    onChange={(e) => setNewRankPoints(Number(e.target.value))}
                    placeholder="Min. pont"
                    className="min-h-[40px] px-3 rounded-lg bg-[#081734] border border-sky-300/20 text-sm text-white"
                  />
                  <input
                    type="color"
                    value={newRankColor}
                    onChange={(e) => setNewRankColor(e.target.value)}
                    className="w-full h-[40px] rounded-lg bg-[#081734] border border-sky-300/20 p-1 cursor-pointer"
                  />
                  <button
                    type="submit"
                    className="min-h-[40px] px-4 rounded-lg bg-sky-400 text-slate-950 font-bold text-sm"
                  >
                    Rang hozzáadása
                  </button>
                </form>

                <div className="divide-y divide-sky-300/10">
                  {ranks.map((r) => (
                    <div key={r.id} className="py-2.5 flex items-center justify-between text-sm">
                      <div className="flex items-center gap-2.5">
                        <span
                          className="w-3 h-3 rounded-full"
                          style={{ backgroundColor: r.colorHex || '#38bdf8' }}
                        />
                        <span className="font-semibold text-white">{r.name}</span>
                        <span className="text-xs font-mono text-sky-300">
                          ({r.minPoints} ponttól)
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={async () => {
                          await adminDeleteRank(r.id);
                          onNotifyToast('Rang törölve.');
                        }}
                        className="px-2.5 py-1 rounded bg-rose-500/20 text-rose-200 text-xs"
                      >
                        Törlés
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <div className="space-y-4 pt-4 border-t border-sky-300/15">
                <h3 className="font-display text-xl font-bold text-white">Karácsonyi kihívások kezelése</h3>
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (!newChalTitle.trim()) return;
                    await adminSaveChallenge({
                      title: newChalTitle,
                      description: newChalDesc || 'Készíts vicces ünnepi videót ehhez a kihíváshoz!',
                      hashtag: newChalTag,
                      rewardPoints: newChalPoints,
                      isActive: true,
                    });
                    setNewChalTitle('');
                    setNewChalDesc('');
                    onNotifyToast('Új karácsonyi kihívás közzétéve!');
                  }}
                  className="space-y-3 p-4 rounded-xl bg-[#040e21] border border-sky-300/15"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <input
                      type="text"
                      required
                      value={newChalTitle}
                      onChange={(e) => setNewChalTitle(e.target.value)}
                      placeholder="Kihívás címe..."
                      className="min-h-[40px] px-3 rounded-lg bg-[#081734] border border-sky-300/20 text-sm text-white"
                    />
                    <input
                      type="text"
                      required
                      value={newChalTag}
                      onChange={(e) => setNewChalTag(e.target.value)}
                      placeholder="#Hashtag"
                      className="min-h-[40px] px-3 rounded-lg bg-[#081734] border border-sky-300/20 text-sm text-white"
                    />
                    <input
                      type="number"
                      min={1}
                      max={5000}
                      value={newChalPoints}
                      onChange={(e) => setNewChalPoints(Number(e.target.value))}
                      placeholder="Jutalom pont"
                      className="min-h-[40px] px-3 rounded-lg bg-[#081734] border border-sky-300/20 text-sm text-white"
                    />
                  </div>
                  <div className="flex flex-col sm:flex-row gap-3">
                    <input
                      type="text"
                      value={newChalDesc}
                      onChange={(e) => setNewChalDesc(e.target.value)}
                      placeholder="Kihívás leírása..."
                      className="flex-1 min-h-[40px] px-3 rounded-lg bg-[#081734] border border-sky-300/20 text-sm text-white"
                    />
                    <button
                      type="submit"
                      className="min-h-[40px] px-5 rounded-lg bg-sky-400 text-slate-950 font-bold text-sm"
                    >
                      Kihívás létrehozása
                    </button>
                  </div>
                </form>

                <div className="divide-y divide-sky-300/10">
                  {challenges.map((ch) => (
                    <div key={ch.id} className="py-3 flex items-center justify-between gap-3">
                      <div>
                        <p className="font-semibold text-sm text-white">
                          {ch.title} <span className="text-sky-300 text-xs">({ch.hashtag})</span>
                        </p>
                        <p className="text-xs text-slate-400">
                          +{ch.rewardPoints} pont · {ch.participantsCount} résztvevő
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={async () => {
                            await adminSaveChallenge({ ...ch, isActive: !ch.isActive });
                          }}
                          className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                            ch.isActive ? 'bg-emerald-500/20 text-emerald-200' : 'bg-slate-700 text-slate-300'
                          }`}
                        >
                          {ch.isActive ? 'Aktív' : 'Lezárva'}
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await adminDeleteChallenge(ch.id);
                            onNotifyToast('Kihívás törölve.');
                          }}
                          className="px-2.5 py-1.5 rounded-lg bg-rose-500/20 text-rose-200 text-xs"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* 8. NOTIFICATIONS */}
          {tab === 'notifications' && (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!notifMessage.trim() || !currentAdminProfile) return;
                await adminSendNotification({
                  recipientId: notifRecipient,
                  senderId: currentAdminProfile.uid,
                  senderName: `${currentAdminProfile.displayName} (Admin)`,
                  message: notifMessage,
                });
                setNotifMessage('');
                onNotifyToast('Értesítés elküldve!');
              }}
              className="space-y-4 max-w-xl"
            >
              <h3 className="font-display text-xl font-bold text-white">
                Központi értesítés küldése
              </h3>
              <div>
                <label className="block text-xs text-sky-200 mb-1">Címzett</label>
                <select
                  value={notifRecipient}
                  onChange={(e) => setNotifRecipient(e.target.value)}
                  className="w-full min-h-[42px] px-3 rounded-xl bg-[#040e21] border border-sky-300/20 text-sm text-white"
                >
                  <option value="all">Minden felhasználó (Közlemény)</option>
                  {profiles.map((p) => (
                    <option key={p.uid} value={p.uid}>
                      {p.displayName} (@{p.username})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs text-sky-200 mb-1">Üzenet szövege</label>
                <textarea
                  rows={3}
                  required
                  maxLength={240}
                  value={notifMessage}
                  onChange={(e) => setNotifMessage(e.target.value)}
                  placeholder="pl. Boldog karácsonyt kíván Krisztofer! Új ünnepi kihívás indult!"
                  className="w-full p-3.5 rounded-xl bg-[#040e21] border border-sky-300/20 text-sm text-white"
                />
              </div>
              <button
                type="submit"
                className="min-h-[44px] px-5 rounded-xl bg-sky-400 hover:bg-sky-300 text-slate-950 font-bold text-sm flex items-center gap-2"
              >
                <Send className="w-4 h-4" />
                <span>Értesítés küldése</span>
              </button>
            </form>
          )}

          {/* 9. OWNER-ONLY HÓKÖZLEMÉNY EDITOR */}
          {tab === 'hokozlemeny' && isOwner && (
            <HoKozlemenyManager
              currentUserProfile={currentAdminProfile}
              onNotifyToast={onNotifyToast}
            />
          )}

          {/* 10. OWNER-ONLY HÓTÁMOGATÁS HELPDESK */}
          {tab === 'hotamogatas' && isOwner && (
            <HoTamogatasAdminPanel
              currentUserProfile={currentAdminProfile}
              onNotifyToast={onNotifyToast}
            />
          )}

          {/* 11. OWNER-ONLY ADMIN ÜZENETKÖZPONT */}
          {tab === 'messages' && isOwner && (
            <AdminMessagesCenter
              currentUserProfile={currentAdminProfile}
              profiles={profiles}
              onNotifyToast={onNotifyToast}
            />
          )}

          {/* 12. OWNER-ONLY ❄️ HÓRENDSZERKÖZPONT */}
          {tab === 'horendszerkozpont' && isOwner && (
            <HoRendszerKozpont
              currentUserProfile={currentAdminProfile}
              systemControl={systemControl}
              onNotifyToast={onNotifyToast}
            />
          )}

          {/* 13. OWNER-ONLY HÓÉLŐ KEZELŐFELÜLET */}
          {tab === 'hoelo' && isOwner && (
            <HoEloAdminPanel
              currentAdminEmail={ADMIN_EMAIL}
              profiles={profiles}
              reports={reports}
              onWatchLiveStream={(stream) => onWatchLiveStream?.(stream)}
              onNotifyToast={onNotifyToast}
            />
          )}
        </main>
      </div>
    </div>
  );
}
