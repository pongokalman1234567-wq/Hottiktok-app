import { useEffect, useState } from 'react';
import {
  Award,
  Bookmark,
  Edit3,
  Film,
  LifeBuoy,
  Lock,
  LogOut,
  Play,
  ShieldAlert,
  Smartphone,
  Snowflake,
  Upload,
  UserCheck,
  UserPlus,
  X,
} from 'lucide-react';
import { ASSET_IMAGES } from '../data/defaults';
import {
  fetchFollowsForProfile,
  updateOwnProfile,
  uploadMediaFile,
} from '../services/hotiktokService';
import { PublicProfile, RankItem, VideoItem } from '../types';

interface ProfileViewProps {
  profile: PublicProfile | null;
  isOwnProfile: boolean;
  isAdmin: boolean;
  isFollowing: boolean;
  isFollowerAccepted: boolean;
  videos: VideoItem[];
  favoriteVideoIds: Set<string>;
  allCreators: PublicProfile[];
  ranks: RankItem[];
  onPlayVideo: (videoId: string) => void;
  onToggleFollow: (target: PublicProfile) => void;
  onOpenAuth: () => void;
  onSignOut: () => void;
  onOpenUpload: () => void;
  onOpenAdmin: () => void;
  isOwner?: boolean;
  onOpenSystemControl?: () => void;
  onOpenNotifications: () => void;
  unreadNotificationsCount: number;
  onOpenSupport?: () => void;
  supportUnreadCount?: number;
  onOpenDownload?: () => void;
  onOpenProfile: (uid: string) => void;
}

export function ProfileView({
  profile,
  isOwnProfile,
  isAdmin,
  isOwner = false,
  isFollowing,
  videos,
  favoriteVideoIds,
  allCreators,
  ranks,
  onPlayVideo,
  onToggleFollow,
  onOpenAuth,
  onSignOut,
  onOpenUpload,
  onOpenAdmin,
  onOpenSystemControl,
  onOpenNotifications,
  unreadNotificationsCount,
  onOpenSupport,
  supportUnreadCount = 0,
  onOpenDownload,
  onOpenProfile,
}: ProfileViewProps) {
  const [activeTab, setActiveTab] = useState<'videos' | 'favorites'>('videos');
  const [editOpen, setEditOpen] = useState(false);
  const [followsModal, setFollowsModal] = useState<'followers' | 'following' | null>(null);
  const [followIds, setFollowIds] = useState<{ followerIds: string[]; followingIds: string[] }>({
    followerIds: [],
    followingIds: [],
  });

  const [editUsername, setEditUsername] = useState('');
  const [editDisplayName, setEditDisplayName] = useState('');
  const [editBio, setEditBio] = useState('');
  const [editAvatar, setEditAvatar] = useState('');
  const [editCover, setEditCover] = useState('');
  const [editPrivate, setEditPrivate] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploadingField, setUploadingField] = useState<'avatar' | 'cover' | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!profile) return;
    setEditUsername(profile.username);
    setEditDisplayName(profile.displayName);
    setEditBio(profile.bio || '');
    setEditAvatar(profile.avatarUrl || '');
    setEditCover(profile.coverUrl || ASSET_IMAGES.profileCover);
    setEditPrivate(profile.isPrivate);
  }, [profile]);

  if (!profile) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16 text-center space-y-5">
        <div className="rounded-3xl border border-sky-300/20 bg-[#081734]/90 p-8 space-y-4">
          <h2 className="font-display text-2xl font-bold text-white">Saját HóTikTok profil</h2>
          <p className="text-sm text-slate-300 leading-relaxed">
            Jelentkezz be vagy regisztrálj, hogy személyre szabd a profilképedet, borítóképedet, megoszd a saját karácsonyi videóidat és gyűjtsd a hópontokat!
          </p>
          <button
            type="button"
            onClick={onOpenAuth}
            className="min-h-[48px] px-6 rounded-xl bg-sky-400 hover:bg-sky-300 text-slate-950 font-bold text-sm transition-colors"
          >
            Bejelentkezés / Regisztráció
          </button>
        </div>
      </div>
    );
  }

  const canViewPrivateVideos = !profile.isPrivate || isOwnProfile || isAdmin || isFollowing;
  const ownVideos = videos.filter((v) => v.authorId === profile.uid && v.status === 'active');
  const favoriteVideos = videos.filter((v) => favoriteVideoIds.has(v.id) && v.status === 'active');

  const sortedRanks = [...ranks].sort((a, b) => a.minPoints - b.minPoints);
  const nextRank = sortedRanks.find((r) => r.minPoints > profile.points);
  const progressPct = nextRank
    ? Math.min(100, Math.round((profile.points / nextRank.minPoints) * 100))
    : 100;

  const handleOpenFollowsModal = async (kind: 'followers' | 'following') => {
    setFollowsModal(kind);
    try {
      const res = await fetchFollowsForProfile(profile.uid);
      setFollowIds(res);
    } catch {
      // ignore if unauthenticated
    }
  };

  const handleImageUpload = async (file: File, target: 'avatar' | 'cover') => {
    setUploadingField(target);
    setError('');
    try {
      const res = await uploadMediaFile(file);
      if (target === 'avatar') setEditAvatar(res.url);
      else setEditCover(res.url);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Kép feltöltése sikertelen.');
    } finally {
      setUploadingField(null);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      await updateOwnProfile(profile, {
        username: editUsername,
        displayName: editDisplayName,
        bio: editBio,
        avatarUrl: editAvatar,
        coverUrl: editCover,
        isPrivate: editPrivate,
      });
      setEditOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Hiba történt a profil mentésekor.');
    } finally {
      setSaving(false);
    }
  };

  const displayedList = activeTab === 'videos' ? ownVideos : favoriteVideos;
  const modalUidList = followsModal === 'followers' ? followIds.followerIds : followIds.followingIds;

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-6 pb-24 sm:pb-12 space-y-6">
      {/* Cover & Identity Header */}
      <div className="rounded-3xl overflow-hidden border border-sky-300/20 bg-[#081734]/95">
        <div className="relative h-44 sm:h-56 w-full bg-[#040e21]">
          <img
            src={profile.coverUrl || ASSET_IMAGES.profileCover}
            alt="Profil borítókép"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#081734] via-[#081734]/20 to-transparent" />
        </div>

        <div className="px-6 pb-6 -mt-14 relative z-10 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div className="flex items-end gap-4">
              <div className="w-24 h-24 sm:w-28 sm:h-28 rounded-full overflow-hidden border-4 border-[#081734] ring-2 ring-sky-300/50 bg-[#040e21] shrink-0 shadow-xl">
                <img
                  src={profile.avatarUrl || ASSET_IMAGES.santaWelcome}
                  alt={profile.displayName}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="pb-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="font-display text-2xl font-extrabold text-white">
                    {profile.displayName}
                  </h2>
                  {profile.isPrivate && (
                    <span className="inline-flex items-center gap-1 text-xs text-sky-300 font-medium">
                      <Lock className="w-3.5 h-3.5" />
                      Privát profil
                    </span>
                  )}
                </div>
                <p className="text-sm text-slate-400">
                  @{profile.username} <span aria-hidden="true">·</span>{' '}
                  <span className="text-sky-300 font-medium">{profile.rankName}</span>
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              {isOwnProfile ? (
                <>
                  <button
                    type="button"
                    onClick={() => setEditOpen(true)}
                    className="min-h-[42px] px-4 rounded-xl bg-sky-400 hover:bg-sky-300 text-slate-950 font-semibold text-xs sm:text-sm flex items-center gap-1.5"
                  >
                    <Edit3 className="w-4 h-4" />
                    <span>Profil szerkesztése</span>
                  </button>
                  <button
                    type="button"
                    onClick={onOpenUpload}
                    className="min-h-[42px] px-4 rounded-xl border border-sky-300/30 text-sky-100 hover:bg-sky-400/10 font-semibold text-xs sm:text-sm flex items-center gap-1.5"
                  >
                    <Upload className="w-4 h-4" />
                    <span>Videó feltöltése</span>
                  </button>
                  <button
                    type="button"
                    onClick={onOpenNotifications}
                    className="min-h-[42px] px-4 rounded-xl border border-sky-300/30 text-sky-100 hover:bg-sky-400/10 font-semibold text-xs sm:text-sm"
                  >
                    Értesítések{unreadNotificationsCount > 0 ? ` (${unreadNotificationsCount})` : ''}
                  </button>
                  {onOpenSupport && (
                    <button
                      type="button"
                      onClick={onOpenSupport}
                      className="min-h-[42px] px-4 rounded-xl border border-sky-300/30 text-sky-100 hover:bg-sky-400/10 font-semibold text-xs sm:text-sm flex items-center gap-1.5"
                    >
                      <LifeBuoy className="w-4 h-4 text-sky-300" />
                      <span>
                        HóTámogatás{supportUnreadCount > 0 ? ` (${supportUnreadCount})` : ''}
                      </span>
                    </button>
                  )}
                  {isAdmin && (
                    <button
                      type="button"
                      onClick={onOpenAdmin}
                      className="min-h-[42px] px-4 rounded-xl border border-amber-300/40 text-amber-200 hover:bg-amber-400/10 font-semibold text-xs sm:text-sm"
                    >
                      Admin központ
                    </button>
                  )}
                  {isOwner && onOpenSystemControl && (
                    <button
                      type="button"
                      onClick={onOpenSystemControl}
                      className="min-h-[42px] px-4 rounded-xl border border-sky-300/45 bg-sky-400/15 hover:bg-sky-400/25 text-sky-100 font-bold text-xs sm:text-sm flex items-center gap-1.5"
                    >
                      <Snowflake className="w-4 h-4 shrink-0 text-sky-300" />
                      <span>❄️ HóRendszerközpont</span>
                    </button>
                  )}
                  {onOpenDownload && (
                    <button
                      type="button"
                      onClick={onOpenDownload}
                      className="min-h-[42px] px-4 rounded-xl border border-sky-300/30 text-sky-100 hover:bg-sky-400/10 font-semibold text-xs sm:text-sm flex items-center gap-1.5"
                    >
                      <Smartphone className="w-4 h-4 text-sky-300" />
                      <span>HóTikTok letöltése</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={onSignOut}
                    aria-label="Kijelentkezés"
                    className="min-h-[42px] px-3 rounded-xl border border-sky-300/20 text-slate-300 hover:text-white flex items-center gap-1.5 text-xs"
                  >
                    <LogOut className="w-4 h-4" />
                    <span className="hidden sm:inline">Kilépés</span>
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => onToggleFollow(profile)}
                  className={`min-h-[44px] px-5 rounded-xl font-bold text-sm flex items-center gap-2 transition-colors ${
                    isFollowing
                      ? 'bg-[#0b1f44] border border-sky-300/40 text-sky-200'
                      : 'bg-sky-400 hover:bg-sky-300 text-slate-950'
                  }`}
                >
                  {isFollowing ? <UserCheck className="w-4 h-4" /> : <UserPlus className="w-4 h-4" />}
                  <span>{isFollowing ? 'Követve' : 'Követés'}</span>
                </button>
              )}
            </div>
          </div>

          {profile.isBanned && (
            <div className="p-3.5 rounded-xl bg-rose-500/15 border border-rose-400/35 flex items-center gap-2.5 text-sm text-rose-200">
              <ShieldAlert className="w-5 h-5 shrink-0" />
              <span>Ez a fiók jelenleg fel van függesztve moderációs okokból.</span>
            </div>
          )}

          {profile.bio && (
            <p className="text-sm text-slate-200 leading-relaxed max-w-2xl">{profile.bio}</p>
          )}

          {/* Metrics & Points Progress */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-sky-300/15">
            <button
              type="button"
              onClick={() => void handleOpenFollowsModal('followers')}
              className="p-3 rounded-xl bg-[#040e21]/80 border border-sky-300/10 text-left hover:border-sky-300/30"
            >
              <span className="block text-lg font-bold font-mono tabular-nums text-white">
                {profile.followersCount.toLocaleString('hu-HU')}
              </span>
              <span className="text-xs text-slate-400">Követők</span>
            </button>
            <button
              type="button"
              onClick={() => void handleOpenFollowsModal('following')}
              className="p-3 rounded-xl bg-[#040e21]/80 border border-sky-300/10 text-left hover:border-sky-300/30"
            >
              <span className="block text-lg font-bold font-mono tabular-nums text-white">
                {profile.followingCount.toLocaleString('hu-HU')}
              </span>
              <span className="text-xs text-slate-400">Követések</span>
            </button>
            <div className="p-3 rounded-xl bg-[#040e21]/80 border border-sky-300/10">
              <span className="block text-lg font-bold font-mono tabular-nums text-white">
                {ownVideos.length}
              </span>
              <span className="text-xs text-slate-400">Feltöltött videók</span>
            </div>
            <div className="p-3 rounded-xl bg-[#040e21]/80 border border-sky-300/10">
              <div className="flex items-center justify-between">
                <span className="text-lg font-bold font-mono tabular-nums text-sky-300">
                  {profile.points.toLocaleString('hu-HU')} pt
                </span>
                <Award className="w-4 h-4 text-sky-300" />
              </div>
              <div className="mt-1.5 h-1.5 rounded-full bg-slate-800 overflow-hidden">
                <div className="h-full bg-sky-400 rounded-full" style={{ width: `${progressPct}%` }} />
              </div>
              <span className="block text-[11px] text-slate-400 mt-1 truncate">
                {nextRank ? `Következő: ${nextRank.name}` : 'Legmagasabb téli rang'}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Videos & Favorites Tabs */}
      <div className="flex items-center gap-2 border-b border-sky-300/15 pb-3">
        <button
          type="button"
          onClick={() => setActiveTab('videos')}
          className={`min-h-[42px] px-4 rounded-xl text-sm font-semibold flex items-center gap-2 transition-colors ${
            activeTab === 'videos'
              ? 'bg-sky-400 text-slate-950'
              : 'text-slate-300 hover:text-white bg-[#081734]'
          }`}
        >
          <Film className="w-4 h-4" />
          <span>Saját videók ({ownVideos.length})</span>
        </button>

        {isOwnProfile && (
          <button
            type="button"
            onClick={() => setActiveTab('favorites')}
            className={`min-h-[42px] px-4 rounded-xl text-sm font-semibold flex items-center gap-2 transition-colors ${
              activeTab === 'favorites'
                ? 'bg-sky-400 text-slate-950'
                : 'text-slate-300 hover:text-white bg-[#081734]'
            }`}
          >
            <Bookmark className="w-4 h-4" />
            <span>Kedvencek ({favoriteVideos.length})</span>
          </button>
        )}
      </div>

      {!canViewPrivateVideos && activeTab === 'videos' ? (
        <div className="rounded-2xl border border-sky-300/20 bg-[#081734]/80 p-10 text-center space-y-2">
          <Lock className="w-8 h-8 text-sky-300 mx-auto" />
          <h3 className="font-display text-lg font-bold text-white">Ez egy privát profil</h3>
          <p className="text-sm text-slate-300">
            Kövesd {profile.displayName} fiókját a feltöltött karácsonyi videók megtekintéséhez!
          </p>
        </div>
      ) : displayedList.length === 0 ? (
        <div className="rounded-2xl border border-sky-300/15 bg-[#081734]/70 p-10 text-center space-y-3">
          <p className="text-sm text-slate-300">
            {activeTab === 'videos'
              ? 'Még nincs feltöltött videó ezen a profilon.'
              : 'Még nem mentettél el kedvenc videót.'}
          </p>
          {isOwnProfile && activeTab === 'videos' && (
            <button
              type="button"
              onClick={onOpenUpload}
              className="min-h-[42px] px-5 rounded-xl bg-sky-400 hover:bg-sky-300 text-slate-950 font-semibold text-sm"
            >
              Első videó feltöltése
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
          {displayedList.map((vid) => (
            <button
              key={vid.id}
              type="button"
              onClick={() => onPlayVideo(vid.id)}
              className="group relative aspect-[9/14] rounded-2xl overflow-hidden border border-sky-300/15 bg-[#040e21] text-left"
            >
              <img
                src={vid.posterUrl || ASSET_IMAGES.szaloncukor}
                alt={vid.title}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#030916]/95 via-transparent to-transparent" />
              <div className="absolute top-2.5 right-2.5 w-8 h-8 rounded-full bg-slate-950/60 flex items-center justify-center text-white">
                <Play className="w-3.5 h-3.5 ml-0.5" />
              </div>
              <div className="absolute bottom-2.5 left-2.5 right-2.5">
                <p className="text-xs font-semibold text-white line-clamp-2">{vid.title}</p>
                <p className="text-[11px] text-sky-300 mt-0.5 tabular-nums">
                  {vid.likesCount.toLocaleString('hu-HU')} lájk
                </p>
              </div>
            </button>
          ))}
        </div>
      )}

      {/* Edit Profile Modal */}
      {editOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm overflow-y-auto">
          <div className="w-full max-w-lg rounded-3xl bg-[#071630] border border-sky-300/25 p-6 space-y-4 shadow-2xl my-auto">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-white">Profil szerkesztése</h3>
              <button
                type="button"
                onClick={() => setEditOpen(false)}
                className="min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center text-slate-300 hover:bg-sky-400/10"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveProfile} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-sky-200 mb-1">Felhasználónév</label>
                  <input
                    type="text"
                    required
                    value={editUsername}
                    onChange={(e) => setEditUsername(e.target.value)}
                    className="w-full min-h-[42px] px-3 rounded-xl bg-[#040e21] border border-sky-300/20 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-sky-200 mb-1">Megjelenített név</label>
                  <input
                    type="text"
                    required
                    value={editDisplayName}
                    onChange={(e) => setEditDisplayName(e.target.value)}
                    className="w-full min-h-[42px] px-3 rounded-xl bg-[#040e21] border border-sky-300/20 text-sm text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs text-sky-200 mb-1">Bemutatkozás</label>
                <textarea
                  rows={2}
                  maxLength={240}
                  value={editBio}
                  onChange={(e) => setEditBio(e.target.value)}
                  className="w-full p-3 rounded-xl bg-[#040e21] border border-sky-300/20 text-sm text-white"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="block text-xs text-sky-200">Profilkép feltöltése</label>
                  <label className="flex items-center justify-center min-h-[42px] px-3 rounded-xl bg-[#040e21] border border-dashed border-sky-300/30 text-xs text-sky-200 cursor-pointer hover:border-sky-300">
                    <span>{uploadingField === 'avatar' ? 'Feltöltés...' : 'Új profilkép (JPG/PNG)'}</span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) void handleImageUpload(f, 'avatar');
                      }}
                    />
                  </label>
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs text-sky-200">Borítókép feltöltése</label>
                  <label className="flex items-center justify-center min-h-[42px] px-3 rounded-xl bg-[#040e21] border border-dashed border-sky-300/30 text-xs text-sky-200 cursor-pointer hover:border-sky-300">
                    <span>{uploadingField === 'cover' ? 'Feltöltés...' : 'Új borítókép (JPG/PNG)'}</span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) void handleImageUpload(f, 'cover');
                      }}
                    />
                  </label>
                </div>
              </div>

              <label className="flex items-center gap-3 p-3 rounded-xl bg-[#040e21] border border-sky-300/15 cursor-pointer">
                <input
                  type="checkbox"
                  checked={editPrivate}
                  onChange={(e) => setEditPrivate(e.target.checked)}
                  className="w-5 h-5 accent-sky-400 rounded"
                />
                <div>
                  <span className="block text-sm font-semibold text-white">Privát profil</span>
                  <span className="block text-xs text-slate-400">
                    Ha bekapcsolod, csak a követőid láthatják a profilodon lévő videókat.
                  </span>
                </div>
              </label>

              {error && <p className="text-xs text-rose-300">{error}</p>}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditOpen(false)}
                  className="min-h-[42px] px-4 rounded-xl border border-sky-300/20 text-sm text-slate-300"
                >
                  Mégsem
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="min-h-[42px] px-5 rounded-xl bg-sky-400 hover:bg-sky-300 text-slate-950 font-bold text-sm"
                >
                  {saving ? 'Mentés...' : 'Változások mentése'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Followers / Following Modal */}
      {followsModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl bg-[#071630] border border-sky-300/25 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-white">
                {followsModal === 'followers' ? 'Követők' : 'Követések'}
              </h3>
              <button
                type="button"
                onClick={() => setFollowsModal(null)}
                className="min-h-[38px] min-w-[38px] rounded-lg flex items-center justify-center text-slate-300 hover:bg-sky-400/10"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="max-h-72 overflow-y-auto divide-y divide-sky-300/10">
              {modalUidList.length === 0 ? (
                <p className="py-8 text-center text-sm text-slate-400">Még nincs megjeleníthető felhasználó.</p>
              ) : (
                modalUidList.map((uid) => {
                  const found = allCreators.find((c) => c.uid === uid);
                  return (
                    <button
                      key={uid}
                      type="button"
                      onClick={() => {
                        setFollowsModal(null);
                        onOpenProfile(uid);
                      }}
                      className="w-full py-2.5 flex items-center gap-3 text-left hover:bg-sky-400/5 px-2 rounded-lg"
                    >
                      <img
                        src={found?.avatarUrl || ASSET_IMAGES.santaWelcome}
                        alt={found?.displayName || uid}
                        referrerPolicy="no-referrer"
                        className="w-9 h-9 rounded-full object-cover border border-sky-300/30"
                      />
                      <div>
                        <p className="text-sm font-semibold text-white">
                          {found?.displayName || 'HóTikTok Felhasználó'}
                        </p>
                        <p className="text-xs text-slate-400">@{found?.username || uid.slice(0, 8)}</p>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
