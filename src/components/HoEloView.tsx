import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BarChart3,
  Camera,
  Coins,
  Eye,
  Heart,
  Image as ImageIcon,
  MessageCircle,
  Radio,
  Search,
  Share2,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Upload,
  Video,
  X,
} from 'lucide-react';
import { ASSET_IMAGES } from '../data/defaults';
import { requestLiveCameraAndMic, stopMediaStream } from '../services/hoeloRealtime';
import {
  createLiveStream,
  saveSelfLiveSafetyAck,
  uploadMediaFile,
} from '../services/hotiktokService';
import {
  CategoryItem,
  HoEloSetting,
  LiveStreamItem,
  LiveStreamPermission,
  PublicProfile,
} from '../types';

interface HoEloViewProps {
  currentUserProfile: PublicProfile | null;
  liveStreams: LiveStreamItem[];
  ownStreamHistory: LiveStreamItem[];
  hoeloSetting: HoEloSetting;
  ownPermission: LiveStreamPermission | null;
  categories: CategoryItem[];
  followerIds: string[];
  isOwner: boolean;
  onRequireAuth: () => void;
  onOpenRoom: (stream: LiveStreamItem, hostMedia?: MediaStream | null) => void;
  onNotifyToast: (msg: string) => void;
}

const PRESET_COVERS = [
  { label: 'Mikulás stúdió', url: ASSET_IMAGES.santaWelcome },
  { label: 'Adventi fények', url: ASSET_IMAGES.forraltbor },
  { label: 'Téli szánkó kaland', url: ASSET_IMAGES.szanko },
  { label: 'Téli beigli konyha', url: ASSET_IMAGES.beigli },
];

export function HoEloView({
  currentUserProfile,
  liveStreams,
  ownStreamHistory,
  hoeloSetting,
  ownPermission,
  categories,
  followerIds,
  isOwner,
  onRequireAuth,
  onOpenRoom,
  onNotifyToast,
}: HoEloViewProps) {
  const [subTab, setSubTab] = useState<'discover' | 'stats'>('discover');
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');

  // Go-Live Modal State
  const [studioOpen, setStudioOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState(categories[0]?.name || 'Karácsonyi poénok');
  const [coverUrl, setCoverUrl] = useState(ASSET_IMAGES.santaWelcome);
  const [familySafe, setFamilySafe] = useState(true);
  const [ageConfirmed18Plus, setAgeConfirmed18Plus] = useState(
    Boolean(ownPermission?.ageConfirmed18Plus)
  );
  const [uploadingCover, setUploadingCover] = useState(false);
  const [previewStream, setPreviewStream] = useState<MediaStream | null>(null);
  const [permissionLoading, setPermissionLoading] = useState(false);
  const [permissionError, setPermissionError] = useState('');
  const [startingStream, setStartingStream] = useState(false);

  const previewVideoRef = useRef<HTMLVideoElement | null>(null);
  const previewStreamRef = useRef<MediaStream | null>(null);

  useEffect(() => {
    if (ownPermission?.ageConfirmed18Plus) {
      setAgeConfirmed18Plus(true);
    }
  }, [ownPermission?.ageConfirmed18Plus]);

  useEffect(() => {
    previewStreamRef.current = previewStream;
    if (previewVideoRef.current) {
      previewVideoRef.current.srcObject = previewStream;
      if (previewStream) {
        void previewVideoRef.current.play().catch(() => {});
      }
    }
  }, [previewStream]);

  useEffect(() => {
    return () => {
      stopMediaStream(previewStreamRef.current);
    };
  }, []);

  const filteredLiveStreams = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return [...liveStreams]
      .filter((s) => s.status === 'live')
      .filter((s) => (categoryFilter === 'all' ? true : s.category === categoryFilter))
      .filter((s) => {
        if (!q) return true;
        return (
          s.title.toLowerCase().includes(q) ||
          s.hostDisplayName.toLowerCase().includes(q) ||
          s.hostUsername.toLowerCase().includes(q) ||
          s.category.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        if (a.isFeatured !== b.isFeatured) return a.isFeatured ? -1 : 1;
        return (b.viewersCount || 0) - (a.viewersCount || 0);
      });
  }, [liveStreams, searchQuery, categoryFilter]);

  const featuredStreams = useMemo(
    () => filteredLiveStreams.filter((s) => s.isFeatured),
    [filteredLiveStreams]
  );

  const personalStats = useMemo(() => {
    return ownStreamHistory.reduce(
      (acc, s) => ({
        count: acc.count + 1,
        peakViewers: Math.max(acc.peakViewers, s.peakViewersCount || 0),
        likes: acc.likes + (s.likesCount || 0),
        comments: acc.comments + (s.commentsCount || 0),
        giftsCoins: acc.giftsCoins + (s.giftsCoinTotal || 0),
        shares: acc.shares + (s.sharesCount || 0),
      }),
      { count: 0, peakViewers: 0, likes: 0, comments: 0, giftsCoins: 0, shares: 0 }
    );
  }, [ownStreamHistory]);

  const handleOpenStudio = () => {
    if (!currentUserProfile) {
      onRequireAuth();
      return;
    }
    if (!hoeloSetting.isLiveEnabled && !isOwner) {
      onNotifyToast(
        hoeloSetting.disabledMessage || 'A HóÉlő közvetítések jelenleg szünetelnek.'
      );
      return;
    }
    if (ownPermission?.isMinorRestricted) {
      onNotifyToast(
        'Fiókod kiskorú-védelmi korlátozás alatt áll, ezért jelenleg nem indíthatsz élő adást.'
      );
      return;
    }
    if (ownPermission?.revokedReason && !ownPermission.canGoLive) {
      onNotifyToast(`Élőzési jogosultságod fel van függesztve: ${ownPermission.revokedReason}`);
      return;
    }
    setPermissionError('');
    setStudioOpen(true);
  };

  const handleCloseStudio = () => {
    stopMediaStream(previewStreamRef.current);
    setPreviewStream(null);
    setStudioOpen(false);
    setPermissionError('');
  };

  const handleRequestCameraMic = async () => {
    setPermissionLoading(true);
    setPermissionError('');
    try {
      stopMediaStream(previewStreamRef.current);
      const res = await requestLiveCameraAndMic({ facingMode: 'user' });
      setPreviewStream(res.stream);
      onNotifyToast('Kamera és mikrofon engedély megadva!');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Nem sikerült elérni a kamerát.';
      setPermissionError(msg);
      onNotifyToast(msg);
    } finally {
      setPermissionLoading(false);
    }
  };

  const handleUploadCover = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingCover(true);
    try {
      const uploaded = await uploadMediaFile(file);
      if (uploaded.mediaType !== 'image') {
        throw new Error('Borítóképnek csak JPG, PNG vagy WebP kép választható!');
      }
      setCoverUrl(uploaded.url);
      onNotifyToast('Egyedi élő borítókép feltöltve!');
    } catch (err) {
      onNotifyToast(err instanceof Error ? err.message : 'Borítókép feltöltése sikertelen.');
    } finally {
      setUploadingCover(false);
      e.target.value = '';
    }
  };

  const handleStartLive = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUserProfile || startingStream) return;

    if (!ageConfirmed18Plus) {
      setPermissionError('Jelöld be a 18+ életkori és kiskorú-védelmi nyilatkozatot!');
      return;
    }
    if (!previewStream) {
      setPermissionError('Előbb engedélyezd a kamerát és a mikrofont az élő közvetítéshez!');
      return;
    }

    setStartingStream(true);
    setPermissionError('');
    try {
      if (!isOwner) {
        await saveSelfLiveSafetyAck({
          profile: currentUserProfile,
          ageConfirmed18Plus: true,
          requireAdminApproval: hoeloSetting.requireAdminApprovalToStream,
        });
      }

      if (hoeloSetting.requireAdminApprovalToStream && !isOwner && !ownPermission?.canGoLive) {
        onNotifyToast(
          'A kérelmed és életkori nyilatkozatod rögzítve lett! Az élő adás indításához tulajdonosi jóváhagyás szükséges.'
        );
        handleCloseStudio();
        return;
      }

      const created = await createLiveStream({
        host: currentUserProfile,
        title,
        category,
        coverUrl,
        familySafe,
        followerIds,
      });

      const streamToHandOff = previewStream;
      previewStreamRef.current = null;
      setPreviewStream(null);
      setStudioOpen(false);
      setTitle('');
      onOpenRoom(created, streamToHandOff);
      onNotifyToast('Élő adásod elindult a HóÉlőn!');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Nem sikerült elindítani az élő adást.';
      setPermissionError(msg);
      onNotifyToast(msg);
    } finally {
      setStartingStream(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 pb-24 md:pb-10 space-y-6">
      {/* Hero & Actions Header */}
      <div className="rounded-3xl bg-gradient-to-br from-[#0b234d]/95 via-[#071530]/95 to-[#040e21]/95 border border-sky-300/25 p-5 sm:p-7 shadow-2xl flex flex-col lg:flex-row lg:items-center justify-between gap-5">
        <div className="space-y-2 max-w-2xl">
          <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-rose-300">
            <Radio className="w-4 h-4 animate-pulse" />
            <span>HóÉlő · Valós idejű ünnepi videóközvetítések</span>
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
            Élő adások a HóTikTok közösségében
          </h1>
          <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
            Indíts valós idejű élő videóközvetítést, beszélgess a nézőkkel, gyűjts HóCoin ajándékokat,
            és közvetíts biztonságos, kiskorú-védett közösségi térben!
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => setSubTab('discover')}
            className={`min-h-[42px] px-4 rounded-xl text-xs sm:text-sm font-bold flex items-center gap-1.5 border transition-colors ${
              subTab === 'discover'
                ? 'bg-sky-400/20 border-sky-300 text-white'
                : 'border-sky-300/20 text-slate-300 hover:text-white'
            }`}
          >
            <Radio className="w-4 h-4 text-rose-400" />
            <span>Felfedezés ({filteredLiveStreams.length})</span>
          </button>

          <button
            type="button"
            onClick={() => {
              if (!currentUserProfile) onRequireAuth();
              else setSubTab('stats');
            }}
            className={`min-h-[42px] px-4 rounded-xl text-xs sm:text-sm font-bold flex items-center gap-1.5 border transition-colors ${
              subTab === 'stats'
                ? 'bg-sky-400/20 border-sky-300 text-white'
                : 'border-sky-300/20 text-slate-300 hover:text-white'
            }`}
          >
            <BarChart3 className="w-4 h-4 text-sky-300" />
            <span>Saját statisztikák</span>
          </button>

          <button
            type="button"
            onClick={handleOpenStudio}
            className="min-h-[44px] px-5 rounded-xl bg-gradient-to-r from-rose-500 to-sky-400 hover:from-rose-400 hover:to-sky-300 text-white font-display font-extrabold text-sm flex items-center gap-2 shadow-lg shadow-sky-500/20"
          >
            <Video className="w-4 h-4" />
            <span>Élő adás indítása</span>
          </button>
        </div>
      </div>

      {/* Minor Safety / Global Disabled Notice */}
      {!hoeloSetting.isLiveEnabled && (
        <div className="rounded-2xl bg-amber-500/15 border border-amber-300/35 px-4 py-3 text-xs sm:text-sm text-amber-100 flex items-center gap-2.5">
          <ShieldAlert className="w-5 h-5 text-amber-300 shrink-0" />
          <span>{hoeloSetting.disabledMessage || 'A HóÉlő jelenleg karbantartás alatt áll.'}</span>
        </div>
      )}

      {subTab === 'discover' ? (
        <div className="space-y-6">
          {/* Search & Category Filters */}
          <div className="flex flex-col md:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Keresés élő adás címe, közvetítő vagy @felhasználónév alapján..."
                className="w-full min-h-[44px] pl-10 pr-4 rounded-xl bg-[#071530]/90 border border-sky-300/20 text-sm text-white focus:outline-none focus:border-sky-400"
              />
            </div>

            <div className="flex items-center gap-2 overflow-x-auto pb-1">
              <button
                type="button"
                onClick={() => setCategoryFilter('all')}
                className={`min-h-[40px] px-3.5 rounded-xl text-xs font-bold whitespace-nowrap border ${
                  categoryFilter === 'all'
                    ? 'bg-sky-400 text-slate-950 border-sky-300'
                    : 'bg-[#071530]/80 border-sky-300/20 text-slate-300'
                }`}
              >
                Minden kategória
              </button>
              {categories
                .filter((c) => c.isActive)
                .map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setCategoryFilter(cat.name)}
                    className={`min-h-[40px] px-3.5 rounded-xl text-xs font-bold whitespace-nowrap border ${
                      categoryFilter === cat.name
                        ? 'bg-sky-400 text-slate-950 border-sky-300'
                        : 'bg-[#071530]/80 border-sky-300/20 text-slate-300'
                    }`}
                  >
                    {cat.name}
                  </button>
                ))}
            </div>
          </div>

          {/* Featured Spotlight */}
          {featuredStreams.length > 0 && (
            <div className="space-y-3">
              <div className="flex items-center gap-2 text-amber-200 font-display font-bold text-sm">
                <Sparkles className="w-4 h-4" />
                <h2>Kiemelt élő közvetítések</h2>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {featuredStreams.map((stream) => (
                  <button
                    key={stream.id}
                    type="button"
                    onClick={() => onOpenRoom(stream)}
                    className="group text-left rounded-3xl overflow-hidden bg-[#081734]/95 border border-amber-300/40 hover:border-amber-200 transition-all shadow-xl flex flex-col sm:flex-row"
                  >
                    <div className="relative sm:w-52 h-44 sm:h-auto shrink-0">
                      <img
                        src={stream.coverUrl}
                        alt={stream.title}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                      <span className="absolute top-3 left-3 px-2 py-0.5 rounded-md bg-rose-500 text-white text-[10px] font-extrabold flex items-center gap-1">
                        <Radio className="w-3 h-3" /> ÉLŐ
                      </span>
                      <span className="absolute top-3 right-3 px-2 py-0.5 rounded-md bg-amber-300 text-slate-950 text-[10px] font-extrabold">
                        Kiemelt
                      </span>
                    </div>
                    <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                      <div className="space-y-1.5">
                        <p className="text-[11px] font-semibold text-sky-300">{stream.category}</p>
                        <h3 className="font-display font-bold text-base text-white line-clamp-2">
                          {stream.title}
                        </h3>
                        <p className="text-xs text-slate-300">
                          {stream.hostDisplayName} (@{stream.hostUsername})
                        </p>
                      </div>
                      <div className="flex items-center justify-between text-xs text-slate-300 font-mono tabular-nums">
                        <span className="flex items-center gap-1">
                          <Eye className="w-3.5 h-3.5 text-sky-300" />
                          {stream.viewersCount} néző
                        </span>
                        <span className="text-amber-300 font-sans font-bold">
                          Csatlakozás →
                        </span>
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Active Live Streams Grid */}
          {filteredLiveStreams.length === 0 ? (
            <div className="rounded-3xl bg-[#071530]/80 border border-sky-300/20 p-10 text-center space-y-4">
              <Radio className="w-10 h-10 text-sky-300 mx-auto opacity-80" />
              <div className="space-y-1">
                <h3 className="font-display text-lg font-bold text-white">
                  Jelenleg nincs találat aktív élő adásra
                </h3>
                <p className="text-xs sm:text-sm text-slate-300 max-w-md mx-auto">
                  Légy te az első ma a HóÉlőn, és indíts valós idejű téli élő közvetítést!
                </p>
              </div>
              <button
                type="button"
                onClick={handleOpenStudio}
                className="min-h-[44px] px-5 rounded-xl bg-sky-400 hover:bg-sky-300 text-slate-950 font-bold text-sm inline-flex items-center gap-2"
              >
                <Video className="w-4 h-4" />
                <span>Első élő adás indítása</span>
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredLiveStreams.map((stream) => (
                <button
                  key={stream.id}
                  type="button"
                  onClick={() => onOpenRoom(stream)}
                  className="group text-left rounded-2xl overflow-hidden bg-[#071530]/90 border border-sky-300/20 hover:border-sky-300/50 transition-all shadow-lg flex flex-col"
                >
                  <div className="relative aspect-video overflow-hidden bg-[#040e21]">
                    <img
                      src={stream.coverUrl}
                      alt={stream.title}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                    <div className="absolute top-3 left-3 flex items-center gap-1.5">
                      <span className="px-2 py-0.5 rounded-md bg-rose-500 text-white text-[10px] font-extrabold flex items-center gap-1">
                        <Radio className="w-3 h-3" /> ÉLŐ
                      </span>
                      <span className="px-2 py-0.5 rounded-md bg-[#040e21]/85 text-white text-[10px] font-mono tabular-nums font-bold flex items-center gap-1">
                        <Eye className="w-3 h-3 text-sky-300" />
                        {stream.viewersCount}
                      </span>
                    </div>
                    {stream.familySafe && (
                      <span className="absolute bottom-2.5 right-2.5 px-2 py-0.5 rounded-md bg-emerald-950/85 border border-emerald-400/40 text-emerald-200 text-[10px] font-bold flex items-center gap-1">
                        <ShieldCheck className="w-3 h-3" /> Családbarát
                      </span>
                    )}
                  </div>
                  <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                    <div className="flex items-start gap-2.5">
                      <img
                        src={stream.hostAvatar || stream.coverUrl}
                        alt={stream.hostDisplayName}
                        className="w-9 h-9 rounded-full object-cover border border-sky-300/30 shrink-0"
                      />
                      <div className="min-w-0">
                        <h3 className="font-display font-bold text-sm text-white line-clamp-2">
                          {stream.title}
                        </h3>
                        <p className="text-xs text-slate-400 truncate mt-0.5">
                          {stream.hostDisplayName} · {stream.category}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-slate-400 font-mono tabular-nums pt-2 border-t border-sky-300/10">
                      <span className="flex items-center gap-1">
                        <Heart className="w-3.5 h-3.5 text-rose-300" /> {stream.likesCount}
                      </span>
                      <span className="flex items-center gap-1">
                        <MessageCircle className="w-3.5 h-3.5 text-sky-300" /> {stream.commentsCount}
                      </span>
                      <span className="flex items-center gap-1 text-amber-200">
                        <Coins className="w-3.5 h-3.5 text-amber-300" /> {stream.giftsCoinTotal}
                      </span>
                    </div>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      ) : (
        /* Personal Broadcast Stats */
        <div className="space-y-6">
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            {[
              { label: 'Összes élő adásom', value: personalStats.count, icon: <Radio className="w-4 h-4 text-rose-300" /> },
              { label: 'Csúcs nézőszám', value: personalStats.peakViewers, icon: <Eye className="w-4 h-4 text-sky-300" /> },
              { label: 'Kapott lájkok', value: personalStats.likes, icon: <Heart className="w-4 h-4 text-rose-300" /> },
              { label: 'Élő kommentek', value: personalStats.comments, icon: <MessageCircle className="w-4 h-4 text-sky-300" /> },
              { label: 'Ajándék HóCoin', value: personalStats.giftsCoins, icon: <Coins className="w-4 h-4 text-amber-300" /> },
              { label: 'Megosztások', value: personalStats.shares, icon: <Share2 className="w-4 h-4 text-emerald-300" /> },
            ].map((kpi) => (
              <div
                key={kpi.label}
                className="rounded-2xl bg-[#071530]/90 border border-sky-300/20 p-4 space-y-1.5"
              >
                <div className="flex items-center justify-between text-slate-400 text-xs">
                  <span>{kpi.label}</span>
                  {kpi.icon}
                </div>
                <p className="font-mono tabular-nums text-2xl font-extrabold text-white">
                  {kpi.value.toLocaleString('hu-HU')}
                </p>
              </div>
            ))}
          </div>

          <div className="rounded-2xl bg-[#071530]/90 border border-sky-300/20 p-5 space-y-3">
            <h3 className="font-display font-bold text-lg text-white">Korábbi és aktív élő közvetítéseim</h3>
            {ownStreamHistory.length === 0 ? (
              <p className="text-sm text-slate-400 py-6 text-center">
                Még nem indítottál saját élő adást. Kattints felül az „Élő adás indítása” gombra!
              </p>
            ) : (
              <div className="divide-y divide-sky-300/10">
                {ownStreamHistory.map((item) => (
                  <div
                    key={item.id}
                    className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <img
                        src={item.coverUrl}
                        alt={item.title}
                        className="w-14 h-10 rounded-lg object-cover border border-sky-300/20 shrink-0"
                      />
                      <div className="min-w-0">
                        <p className="font-semibold text-sm text-white truncate">{item.title}</p>
                        <p className="text-xs text-slate-400">
                          {item.category} ·{' '}
                          <span
                            className={
                              item.status === 'live'
                                ? 'text-rose-300 font-bold'
                                : item.status === 'stopped_by_admin'
                                ? 'text-amber-300'
                                : 'text-slate-400'
                            }
                          >
                            {item.status === 'live'
                              ? 'Jelenleg élő'
                              : item.status === 'stopped_by_admin'
                              ? 'Admin leállította'
                              : 'Befejezett'}
                          </span>
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-4 text-xs font-mono tabular-nums text-slate-300">
                      <span>Csúcs: {item.peakViewersCount}</span>
                      <span>Lájk: {item.likesCount}</span>
                      <span className="text-amber-300">{item.giftsCoinTotal} HóCoin</span>
                      {item.status === 'live' && (
                        <button
                          type="button"
                          onClick={() => onOpenRoom(item)}
                          className="px-3 py-1.5 rounded-lg bg-sky-400 text-slate-950 font-sans font-bold"
                        >
                          Visszalépés
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Go-Live Studio Setup Modal */}
      {studioOpen && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="w-full max-w-2xl rounded-3xl bg-[#071630] border border-sky-300/30 p-5 sm:p-6 shadow-2xl space-y-5 my-6">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Radio className="w-5 h-5 text-rose-400" />
                <h2 className="font-display text-xl font-extrabold text-white">
                  HóÉlő stúdió — Új közvetítés indítása
                </h2>
              </div>
              <button
                type="button"
                onClick={handleCloseStudio}
                className="min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center text-slate-300 hover:bg-sky-400/10"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleStartLive} className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Explicit Camera & Mic Permission Stage */}
                <div className="space-y-2.5">
                  <div className="relative rounded-2xl overflow-hidden bg-[#040e21] border border-sky-300/20 aspect-video md:aspect-[4/5] flex items-center justify-center">
                    {previewStream ? (
                      <video
                        ref={previewVideoRef}
                        muted
                        autoPlay
                        playsInline
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="p-5 text-center space-y-3">
                        <Camera className="w-9 h-9 text-sky-300 mx-auto" />
                        <p className="text-xs text-slate-300 leading-relaxed">
                          A kamera és mikrofon kizárólag a te jóváhagyásoddal kapcsolódik be.
                        </p>
                        <button
                          type="button"
                          disabled={permissionLoading}
                          onClick={() => void handleRequestCameraMic()}
                          className="min-h-[42px] px-4 rounded-xl bg-sky-400 hover:bg-sky-300 text-slate-950 font-bold text-xs inline-flex items-center gap-1.5"
                        >
                          <Video className="w-4 h-4" />
                          <span>
                            {permissionLoading
                              ? 'Engedélykérés...'
                              : 'Kamera és mikrofon engedélyezése'}
                          </span>
                        </button>
                      </div>
                    )}
                  </div>
                  {previewStream && (
                    <p className="text-[11px] text-emerald-300 font-semibold flex items-center gap-1">
                      <ShieldCheck className="w-3.5 h-3.5" />
                      Élő kamera- és mikrofonjel készen áll!
                    </p>
                  )}
                </div>

                {/* Metadata & Minor Safety */}
                <div className="space-y-3.5">
                  <div>
                    <label className="block text-xs font-semibold text-sky-200 mb-1">
                      Élő adás címe *
                    </label>
                    <input
                      type="text"
                      required
                      minLength={2}
                      maxLength={100}
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      placeholder="pl. Esti bejglisütés és beszélgetés élőben!"
                      className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#040e21] border border-sky-300/20 text-sm text-white focus:outline-none focus:border-sky-400"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-sky-200 mb-1">
                      Kategória
                    </label>
                    <select
                      value={category}
                      onChange={(e) => setCategory(e.target.value)}
                      className="w-full min-h-[42px] px-3 rounded-xl bg-[#040e21] border border-sky-300/20 text-sm text-white"
                    >
                      {categories
                        .filter((c) => c.isActive)
                        .map((cat) => (
                          <option key={cat.id} value={cat.name}>
                            {cat.name}
                          </option>
                        ))}
                    </select>
                  </div>

                  {/* Cover Image Selection */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-semibold text-sky-200 flex items-center gap-1">
                        <ImageIcon className="w-3.5 h-3.5" />
                        <span>Borítókép választása</span>
                      </label>
                      <label className="cursor-pointer px-2.5 py-1 rounded-lg bg-sky-400/15 border border-sky-300/30 text-[11px] font-bold text-sky-200 hover:bg-sky-400/25 flex items-center gap-1">
                        <Upload className="w-3 h-3" />
                        <span>{uploadingCover ? 'Feltöltés...' : 'Saját kép'}</span>
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          className="hidden"
                          onChange={(e) => void handleUploadCover(e)}
                        />
                      </label>
                    </div>
                    <div className="grid grid-cols-4 gap-2">
                      {PRESET_COVERS.map((preset) => (
                        <button
                          key={preset.label}
                          type="button"
                          onClick={() => setCoverUrl(preset.url)}
                          className={`rounded-xl overflow-hidden border-2 aspect-video ${
                            coverUrl === preset.url ? 'border-sky-300' : 'border-transparent opacity-75'
                          }`}
                        >
                          <img src={preset.url} alt={preset.label} className="w-full h-full object-cover" />
                        </button>
                      ))}
                    </div>
                  </div>

                  <label className="flex items-start gap-2.5 p-2.5 rounded-xl bg-[#040e21] border border-sky-300/15 cursor-pointer text-xs text-slate-200">
                    <input
                      type="checkbox"
                      checked={familySafe}
                      onChange={(e) => setFamilySafe(e.target.checked)}
                      className="mt-0.5 accent-sky-400"
                    />
                    <span>Családbarát és kiskorú-biztos tartalom (ajánlott)</span>
                  </label>

                  <label className="flex items-start gap-2.5 p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-400/30 cursor-pointer text-xs text-emerald-100">
                    <input
                      type="checkbox"
                      required
                      checked={ageConfirmed18Plus}
                      onChange={(e) => setAgeConfirmed18Plus(e.target.checked)}
                      className="mt-0.5 accent-emerald-400"
                    />
                    <span>
                      <strong>Kiskorú-védelmi nyilatkozat:</strong> Igazolom, hogy elmúltam 18 éves, és
                      az élő közvetítésben nem osztok meg kiskorúakra káros tartalmat vagy személyes adatot.
                    </span>
                  </label>
                </div>
              </div>

              {permissionError && (
                <p className="text-xs text-rose-200 bg-rose-500/15 border border-rose-400/30 rounded-xl px-3.5 py-2.5">
                  {permissionError}
                </p>
              )}

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-sky-300/15">
                <button
                  type="button"
                  onClick={handleCloseStudio}
                  className="min-h-[42px] px-4 rounded-xl border border-sky-300/20 text-sm text-slate-300"
                >
                  Mégsem
                </button>
                <button
                  type="submit"
                  disabled={startingStream || !previewStream}
                  className="min-h-[44px] px-6 rounded-xl bg-gradient-to-r from-rose-500 to-sky-400 disabled:opacity-45 text-white font-display font-extrabold text-sm flex items-center gap-2"
                >
                  <Radio className="w-4 h-4" />
                  <span>{startingStream ? 'Indítás...' : 'Élő adás elindítása'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
