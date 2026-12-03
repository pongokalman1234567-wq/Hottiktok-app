import { useState } from 'react';
import { Film, PauseCircle, Sparkles, UploadCloud, X } from 'lucide-react';
import { ASSET_IMAGES } from '../data/defaults';
import { createVideoPost, uploadMediaFile } from '../services/hotiktokService';
import { CategoryItem, ChallengeItem, PublicProfile, RankItem } from '../types';

interface UploadModalProps {
  isOpen: boolean;
  profile: PublicProfile | null;
  categories: CategoryItem[];
  challenges: ChallengeItem[];
  ranks: RankItem[];
  preselectedChallengeId?: string;
  uploadPaused?: boolean;
  pauseNotice?: string;
  isOwner?: boolean;
  onClose: () => void;
  onPublished: (videoId: string) => void;
}

const SCENE_OPTIONS = [
  { id: 'szaloncukor', label: 'Karácsonyfa & Macska', img: ASSET_IMAGES.szaloncukor },
  { id: 'beigli', label: 'Ünnepi Bejgli Konyha', img: ASSET_IMAGES.beigli },
  { id: 'szanko', label: 'Havas Szánkópálya', img: ASSET_IMAGES.szanko },
  { id: 'forraltbor', label: 'Adventi Vásár', img: ASSET_IMAGES.forraltbor },
];

export function UploadModal({
  isOpen,
  profile,
  categories,
  challenges,
  ranks,
  preselectedChallengeId,
  uploadPaused = false,
  pauseNotice = '',
  isOwner = false,
  onClose,
  onPublished,
}: UploadModalProps) {
  const [uploadMode, setUploadMode] = useState<'file' | 'studio'>('file');
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [scenePreset, setScenePreset] = useState('szaloncukor');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState(categories[0]?.name || 'Karácsonyi poénok');
  const [tagsRaw, setTagsRaw] = useState('karácsony, hótiktak, magyar');
  const [captionsRaw, setCaptionsRaw] = useState(
    'Amikor kinyitod a szaloncukrot, de a papír üres...\nBoldog karácsonyt!'
  );
  const [selectedChallengeId, setSelectedChallengeId] = useState(preselectedChallengeId || '');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  if (!isOpen || !profile) return null;

  const activeCategories = categories.filter((c) => c.isActive);
  const activeChallenges = challenges.filter((c) => c.isActive);

  const blockedByPause = uploadPaused && !isOwner;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (blockedByPause) {
      setError(
        pauseNotice ||
          'A videófeltöltés jelenleg szünetel a HóRendszerközpont beállítása alapján.'
      );
      return;
    }
    if (profile.isBanned) {
      setError('Fiókod fel van függesztve, ezért nem tölthetsz fel videót.');
      return;
    }
    if (!title.trim()) {
      setError('Adj meg egy figyelemfelkeltő címet a videónak!');
      return;
    }
    if (uploadMode === 'file' && !videoFile) {
      setError('Válassz ki egy MP4, WebM vagy MOV videófájlt, vagy válts Téli Stúdió módra!');
      return;
    }

    setSubmitting(true);
    setError('');
    try {
      let finalVideoUrl = `preset:${scenePreset}`;
      let posterUrl =
        SCENE_OPTIONS.find((s) => s.id === scenePreset)?.img || ASSET_IMAGES.szaloncukor;

      if (uploadMode === 'file' && videoFile) {
        const uploaded = await uploadMediaFile(videoFile);
        finalVideoUrl = uploaded.url;
        posterUrl = ASSET_IMAGES.profileCover;
      }

      const tags = tagsRaw
        .split(/[,\s]+/)
        .map((t) => t.replace(/^#/, '').trim())
        .filter(Boolean)
        .slice(0, 8);

      const captionLines = captionsRaw
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean)
        .slice(0, 10);

      const challenge = activeChallenges.find((c) => c.id === selectedChallengeId) || null;

      const createdId = await createVideoPost({
        profile,
        ranks,
        title,
        description,
        category: category || activeCategories[0]?.name || 'Karácsonyi poénok',
        tags,
        videoUrl: finalVideoUrl,
        posterUrl,
        scenePreset: uploadMode === 'file' ? 'uploaded' : scenePreset,
        captionLines,
        durationSec: 16,
        challenge,
      });

      setVideoFile(null);
      setTitle('');
      setDescription('');
      onPublished(createdId);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Nem sikerült közzétenni a videót.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-md overflow-y-auto">
      <div className="w-full max-w-xl rounded-3xl bg-[#071630] border border-sky-300/25 shadow-2xl overflow-hidden my-auto">
        <div className="px-6 py-4 border-b border-sky-300/15 flex items-center justify-between">
          <div>
            <h2 className="font-display text-lg font-bold text-white">Új HóTikTok videó feltöltése</h2>
            <p className="text-xs text-sky-300">+30 hópont minden feltöltésért (kihívással még több!)</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Feltöltés bezárása"
            className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center text-slate-300 hover:bg-sky-400/10 hover:text-white"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4 max-h-[82vh] overflow-y-auto">
          {blockedByPause && (
            <div className="p-4 rounded-2xl bg-amber-500/15 border border-amber-300/40 flex items-start gap-3">
              <PauseCircle className="w-5 h-5 text-amber-300 shrink-0 mt-0.5" />
              <div className="text-xs text-amber-100 space-y-1">
                <p className="font-bold text-amber-200">
                  A videófeltöltés jelenleg szünetel (HóSzünet)
                </p>
                <p>
                  {pauseNotice ||
                    'Ez a funkció jelenleg átmenetileg ki van kapcsolva karbantartás miatt.'}
                </p>
              </div>
            </div>
          )}
          {/* Source switch */}
          <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#040e21] border border-sky-300/15">
            <button
              type="button"
              onClick={() => setUploadMode('file')}
              className={`min-h-[42px] rounded-lg text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 transition-colors ${
                uploadMode === 'file' ? 'bg-sky-400 text-slate-950' : 'text-slate-300 hover:text-white'
              }`}
            >
              <UploadCloud className="w-4 h-4" />
              <span>Valódi videófájl</span>
            </button>
            <button
              type="button"
              onClick={() => setUploadMode('studio')}
              className={`min-h-[42px] rounded-lg text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 transition-colors ${
                uploadMode === 'studio' ? 'bg-sky-400 text-slate-950' : 'text-slate-300 hover:text-white'
              }`}
            >
              <Sparkles className="w-4 h-4" />
              <span>Karácsonyi Stúdió</span>
            </button>
          </div>

          {uploadMode === 'file' ? (
            <label className="block rounded-2xl border border-dashed border-sky-300/35 bg-[#040e21] p-6 text-center cursor-pointer hover:border-sky-300 transition-colors">
              <Film className="w-8 h-8 text-sky-300 mx-auto mb-2" />
              <p className="text-sm font-semibold text-white">
                {videoFile ? videoFile.name : 'Kattints ide videó kiválasztásához'}
              </p>
              <p className="text-xs text-slate-400 mt-1">
                MP4, WebM vagy MOV formátum · max. 40 MB
              </p>
              <input
                type="file"
                accept="video/mp4,video/webm,video/quicktime"
                onChange={(e) => setVideoFile(e.target.files?.[0] || null)}
                className="hidden"
              />
            </label>
          ) : (
            <div className="space-y-3">
              <label className="block text-xs font-medium text-sky-200">
                Válassz ünnepi téli hátteret
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {SCENE_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setScenePreset(opt.id)}
                    className={`rounded-xl overflow-hidden border text-left transition-all ${
                      scenePreset === opt.id
                        ? 'border-sky-400 ring-2 ring-sky-400/40'
                        : 'border-sky-300/20 opacity-80 hover:opacity-100'
                    }`}
                  >
                    <img
                      src={opt.img}
                      alt={opt.label}
                      referrerPolicy="no-referrer"
                      className="w-full h-20 object-cover"
                    />
                    <span className="block px-2 py-1.5 text-[11px] font-medium text-slate-100 truncate bg-[#040e21]">
                      {opt.label}
                    </span>
                  </button>
                ))}
              </div>
              <div>
                <label className="block text-xs font-medium text-sky-200 mb-1">
                  Felirat sorok (soronként váltakoznak a videóban)
                </label>
                <textarea
                  rows={3}
                  value={captionsRaw}
                  onChange={(e) => setCaptionsRaw(e.target.value)}
                  className="w-full p-3 rounded-xl bg-[#040e21] border border-sky-300/20 text-sm text-white focus:outline-none focus:border-sky-400"
                />
              </div>
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-sky-200 mb-1">Videó címe *</label>
            <input
              type="text"
              required
              maxLength={120}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="pl. Amikor apa megpróbálja feltenni a csúcsdíszt..."
              className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#040e21] border border-sky-300/20 text-sm text-white focus:outline-none focus:border-sky-400"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-sky-200 mb-1">Leírás</label>
            <textarea
              rows={2}
              maxLength={500}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Meséld el röviden a történetet..."
              className="w-full p-3 rounded-xl bg-[#040e21] border border-sky-300/20 text-sm text-white focus:outline-none focus:border-sky-400"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-sky-200 mb-1">Magyar kategória</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full min-h-[44px] px-3 rounded-xl bg-[#040e21] border border-sky-300/20 text-sm text-white focus:outline-none focus:border-sky-400"
              >
                {activeCategories.map((c) => (
                  <option key={c.id} value={c.name}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-sky-200 mb-1">
                Karácsonyi kihívás (opcionális)
              </label>
              <select
                value={selectedChallengeId}
                onChange={(e) => setSelectedChallengeId(e.target.value)}
                className="w-full min-h-[44px] px-3 rounded-xl bg-[#040e21] border border-sky-300/20 text-sm text-white focus:outline-none focus:border-sky-400"
              >
                <option value="">Nincs kihívás kiválasztva</option>
                {activeChallenges.map((ch) => (
                  <option key={ch.id} value={ch.id}>
                    {ch.title} (+{ch.rewardPoints} pt)
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-sky-200 mb-1">
              Hashtagek (vesszővel elválasztva)
            </label>
            <input
              type="text"
              value={tagsRaw}
              onChange={(e) => setTagsRaw(e.target.value)}
              className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#040e21] border border-sky-300/20 text-sm text-white focus:outline-none focus:border-sky-400"
            />
          </div>

          {error && (
            <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-400/30 text-xs text-rose-200">
              {error}
            </div>
          )}

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] px-4 rounded-xl border border-sky-300/20 text-sm text-slate-300 hover:text-white"
            >
              Mégsem
            </button>
            <button
              type="submit"
              disabled={submitting || blockedByPause}
              className="min-h-[44px] px-6 rounded-xl bg-sky-400 hover:bg-sky-300 disabled:opacity-50 text-slate-950 font-bold text-sm transition-colors"
            >
              {submitting ? 'Feltöltés folyamatban...' : 'Videó közzététele'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
