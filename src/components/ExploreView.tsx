import { useMemo, useState } from 'react';
import { Flame, Heart, Play, Search, Sparkles, Users } from 'lucide-react';
import { ASSET_IMAGES } from '../data/defaults';
import { CategoryItem, PublicProfile, VideoItem } from '../types';

interface ExploreViewProps {
  videos: VideoItem[];
  categories: CategoryItem[];
  creators: PublicProfile[];
  onPlayVideo: (videoId: string) => void;
  onOpenProfile: (uid: string) => void;
}

export function ExploreView({
  videos,
  categories,
  creators,
  onPlayVideo,
  onOpenProfile,
}: ExploreViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('Összes');
  const [sortMode, setSortMode] = useState<'popular' | 'featured' | 'newest'>('popular');

  const activeCategories = categories.filter((c) => c.isActive);

  const filteredVideos = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = videos.filter((v) => {
      if (v.status !== 'active') return false;
      if (selectedCategory !== 'Összes' && v.category !== selectedCategory) return false;
      if (!q) return true;
      return (
        v.title.toLowerCase().includes(q) ||
        v.authorDisplayName.toLowerCase().includes(q) ||
        v.authorUsername.toLowerCase().includes(q) ||
        v.category.toLowerCase().includes(q) ||
        (v.tags || []).some((t) => t.toLowerCase().includes(q))
      );
    });

    if (sortMode === 'featured') {
      return [...list].sort((a, b) => Number(b.isFeatured) - Number(a.isFeatured) || b.likesCount - a.likesCount);
    }
    if (sortMode === 'popular') {
      return [...list].sort((a, b) => b.likesCount + b.viewsCount * 0.01 - (a.likesCount + a.viewsCount * 0.01));
    }
    return list;
  }, [videos, searchQuery, selectedCategory, sortMode]);

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 pb-24 sm:pb-10 space-y-8">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
            Felfedezés & Népszerű magyar videók
          </h2>
          <p className="text-sm text-slate-300 mt-1">
            Keress téli poénokra, állatos videókra, ünnepi receptekre vagy kedvenc alkotóidra.
          </p>
        </div>

        <div className="relative w-full md:w-80">
          <Search className="w-4 h-4 text-sky-300 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Keresés videóra, #tagre, alkotóra..."
            className="w-full min-h-[44px] pl-10 pr-4 rounded-xl bg-[#091834] border border-sky-300/20 text-sm text-white placeholder:text-slate-400 focus:outline-none focus:border-sky-400"
          />
        </div>
      </div>

      {/* Category and Sort Controls */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-sky-300/15 pb-4">
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
          <button
            type="button"
            onClick={() => setSelectedCategory('Összes')}
            className={`min-h-[38px] px-3.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
              selectedCategory === 'Összes'
                ? 'bg-sky-400 text-slate-950'
                : 'bg-[#091834] text-slate-300 hover:text-white border border-sky-300/15'
            }`}
          >
            Összes kategória
          </button>
          {activeCategories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setSelectedCategory(cat.name)}
              className={`min-h-[38px] px-3.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                selectedCategory === cat.name
                  ? 'bg-sky-400 text-slate-950'
                  : 'bg-[#091834] text-slate-300 hover:text-white border border-sky-300/15'
              }`}
            >
              {cat.name}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1 p-1 rounded-xl bg-[#091834] border border-sky-300/15 self-start shrink-0">
          <button
            type="button"
            onClick={() => setSortMode('popular')}
            className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap ${
              sortMode === 'popular' ? 'bg-sky-400 text-slate-950' : 'text-slate-300 hover:text-white'
            }`}
          >
            <Flame className="w-3.5 h-3.5" />
            <span>Népszerű</span>
          </button>
          <button
            type="button"
            onClick={() => setSortMode('featured')}
            className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap ${
              sortMode === 'featured' ? 'bg-sky-400 text-slate-950' : 'text-slate-300 hover:text-white'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Kiemelt</span>
          </button>
          <button
            type="button"
            onClick={() => setSortMode('newest')}
            className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold whitespace-nowrap ${
              sortMode === 'newest' ? 'bg-sky-400 text-slate-950' : 'text-slate-300 hover:text-white'
            }`}
          >
            Legújabb
          </button>
        </div>
      </div>

      {/* Video Grid */}
      {filteredVideos.length === 0 ? (
        <div className="rounded-2xl border border-sky-300/15 bg-[#081734]/80 p-10 text-center">
          <p className="text-base font-semibold text-white">Nincs találat a keresésre</p>
          <p className="text-sm text-slate-400 mt-1">
            Próbálj más kulcsszót vagy válassz másik magyar kategóriát.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {filteredVideos.map((video) => (
            <div
              key={video.id}
              className="group rounded-2xl overflow-hidden border border-sky-300/15 bg-[#081734]/90 flex flex-col hover:border-sky-300/40 transition-colors"
            >
              <button
                type="button"
                onClick={() => onPlayVideo(video.id)}
                className="relative aspect-[9/14] w-full overflow-hidden text-left bg-[#040e21]"
              >
                <img
                  src={video.posterUrl || ASSET_IMAGES.szaloncukor}
                  alt={video.title}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#040c1a]/95 via-transparent to-[#040c1a]/30" />
                <div className="absolute top-3 right-3 w-9 h-9 rounded-full bg-slate-950/60 backdrop-blur-md border border-sky-200/25 flex items-center justify-center text-white">
                  <Play className="w-4 h-4 ml-0.5" />
                </div>
                <div className="absolute bottom-3 left-3 right-3 space-y-1">
                  <div className="flex items-center gap-1.5 text-[11px] text-sky-200 font-medium">
                    <span>{video.category}</span>
                    {video.isFeatured && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-sky-300">Kiemelt</span>
                      </>
                    )}
                  </div>
                  <h3 className="text-sm font-semibold text-white line-clamp-2 leading-snug">
                    {video.title}
                  </h3>
                </div>
              </button>

              <div className="px-3.5 py-3 flex items-center justify-between gap-2 border-t border-sky-300/10 text-xs">
                <button
                  type="button"
                  onClick={() => onOpenProfile(video.authorId)}
                  className="font-medium text-slate-200 hover:text-sky-300 truncate"
                >
                  @{video.authorUsername}
                </button>
                <span className="flex items-center gap-1 text-slate-300 tabular-nums shrink-0">
                  <Heart className="w-3.5 h-3.5 text-rose-400" />
                  {video.likesCount.toLocaleString('hu-HU')}
                </span>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Featured Hungarian Creators */}
      <section className="space-y-4 pt-4 border-t border-sky-300/15">
        <div className="flex items-center gap-2">
          <Users className="w-5 h-5 text-sky-300" />
          <h3 className="font-display text-xl font-bold text-white">Népszerű magyar alkotók</h3>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {creators
            .filter((c) => !c.isBanned)
            .slice(0, 8)
            .map((creator) => (
              <button
                key={creator.uid}
                type="button"
                onClick={() => onOpenProfile(creator.uid)}
                className="p-4 rounded-2xl border border-sky-300/15 bg-[#081734]/80 hover:border-sky-300/40 text-left flex items-center gap-3.5 transition-colors"
              >
                <img
                  src={creator.avatarUrl || ASSET_IMAGES.santaWelcome}
                  alt={creator.displayName}
                  referrerPolicy="no-referrer"
                  className="w-12 h-12 rounded-full object-cover border border-sky-300/40 shrink-0"
                />
                <div className="min-w-0">
                  <p className="font-semibold text-sm text-white truncate">{creator.displayName}</p>
                  <p className="text-xs text-slate-400 truncate">@{creator.username}</p>
                  <p className="text-[11px] text-sky-300 mt-0.5 tabular-nums">
                    {creator.rankName} · {creator.followersCount.toLocaleString('hu-HU')} követő
                  </p>
                </div>
              </button>
            ))}
        </div>
      </section>
    </div>
  );
}
