import { useEffect, useRef, useState } from 'react';
import {
  Bookmark,
  Flag,
  Heart,
  MessageCircle,
  Pause,
  Play,
  Share2,
  UserCheck,
  UserPlus,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { ASSET_IMAGES } from '../data/defaults';
import { VideoItem } from '../types';

interface VideoPlayerCardProps {
  video: VideoItem;
  isActive: boolean;
  isLiked: boolean;
  isFavorited: boolean;
  isFollowingAuthor: boolean;
  isOwnVideo: boolean;
  onToggleLike: () => void;
  onToggleFavorite: () => void;
  onOpenComments: () => void;
  onShare: () => void;
  onToggleFollow: () => void;
  onOpenProfile: (uid: string) => void;
  onOpenReport: () => void;
}

const PRESET_BACKDROPS: Record<string, string> = {
  szaloncukor: ASSET_IMAGES.szaloncukor,
  beigli: ASSET_IMAGES.beigli,
  szanko: ASSET_IMAGES.szanko,
  forraltbor: ASSET_IMAGES.forraltbor,
};

function playFestiveChime(step: number) {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const notes = [523.25, 659.25, 783.99, 659.25, 880, 783.99];
    const freq = notes[step % notes.length];
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, ctx.currentTime);
    gain.gain.setValueAtTime(0.035, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.45);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.46);
    setTimeout(() => void ctx.close(), 520);
  } catch {
    // Ignore audio context block
  }
}

export function VideoPlayerCard({
  video,
  isActive,
  isLiked,
  isFavorited,
  isFollowingAuthor,
  isOwnVideo,
  onToggleLike,
  onToggleFavorite,
  onOpenComments,
  onShare,
  onToggleFollow,
  onOpenProfile,
  onOpenReport,
}: VideoPlayerCardProps) {
  const isRealVideoFile =
    video.videoUrl.startsWith('/uploads/') ||
    video.videoUrl.startsWith('http://') ||
    video.videoUrl.startsWith('https://') ||
    video.videoUrl.startsWith('blob:');

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(isActive);
  const [isMuted, setIsMuted] = useState(true);
  const [progress, setProgress] = useState(0);
  const [elapsedSec, setElapsedSec] = useState(0);

  const duration = Math.max(8, video.durationSec || 16);
  const captions = video.captionLines && video.captionLines.length > 0
    ? video.captionLines
    : [video.title];

  useEffect(() => {
    setIsPlaying(isActive);
  }, [isActive]);

  useEffect(() => {
    const el = videoRef.current;
    if (!isRealVideoFile || !el) return;
    el.muted = isMuted;
    if (isPlaying && isActive) {
      void el.play().catch(() => {});
    } else {
      el.pause();
    }
  }, [isRealVideoFile, isPlaying, isActive, isMuted]);

  useEffect(() => {
    if (isRealVideoFile || !isPlaying || !isActive) return;
    let tick = 0;
    const interval = window.setInterval(() => {
      tick += 1;
      setElapsedSec((prev) => {
        const next = prev + 0.2;
        const wrapped = next >= duration ? 0 : next;
        setProgress((wrapped / duration) * 100);
        return wrapped;
      });
      if (!isMuted && tick % 8 === 0) {
        playFestiveChime(Math.floor(tick / 8));
      }
    }, 200);
    return () => window.clearInterval(interval);
  }, [isRealVideoFile, isPlaying, isActive, duration, isMuted]);

  const activeCaptionIndex = Math.min(
    captions.length - 1,
    Math.floor((progress / 100) * captions.length)
  );
  const backdropSrc =
    video.posterUrl ||
    PRESET_BACKDROPS[video.scenePreset || ''] ||
    ASSET_IMAGES.szaloncukor;

  const handleTogglePlay = () => {
    setIsPlaying((p) => !p);
  };

  const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = Number(e.target.value);
    setProgress(val);
    if (isRealVideoFile && videoRef.current && videoRef.current.duration) {
      videoRef.current.currentTime = (val / 100) * videoRef.current.duration;
    } else {
      setElapsedSec((val / 100) * duration);
    }
  };

  return (
    <article className="relative w-full h-full flex items-center justify-center">
      <div className="relative w-full max-w-[430px] h-full max-h-[820px] rounded-2xl overflow-hidden border border-sky-300/20 bg-[#07142b] shadow-[0_24px_80px_rgba(2,10,28,0.85)]">
        {/* Media surface */}
        <div
          onClick={handleTogglePlay}
          className="relative w-full h-full cursor-pointer select-none overflow-hidden"
        >
          {isRealVideoFile ? (
            <video
              ref={videoRef}
              src={video.videoUrl}
              poster={backdropSrc}
              loop
              playsInline
              muted={isMuted}
              onTimeUpdate={() => {
                const el = videoRef.current;
                if (el && el.duration) {
                  setProgress((el.currentTime / el.duration) * 100);
                  setElapsedSec(el.currentTime);
                }
              }}
              className="w-full h-full object-cover"
            />
          ) : (
            <div className="relative w-full h-full bg-[#061126]">
              <img
                src={backdropSrc}
                alt={video.title}
                referrerPolicy="no-referrer"
                className={`w-full h-full object-cover transition-transform duration-700 ${
                  isPlaying ? 'scale-105' : 'scale-100'
                }`}
              />
              {/* Animated frosted caption theater for curated & template videos */}
              <div className="absolute inset-0 bg-gradient-to-b from-[#030a18]/55 via-transparent to-[#030916]/90" />
              <div className="absolute inset-x-5 top-1/2 -translate-y-1/2 pointer-events-none flex flex-col items-center text-center">
                <div className="px-4 py-3 rounded-2xl bg-[#040c1a]/75 backdrop-blur-md border border-sky-200/25 shadow-xl max-w-[330px]">
                  <p className="text-base sm:text-lg font-display font-bold text-white leading-snug tracking-tight">
                    {captions[activeCaptionIndex]}
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* Scrim for guaranteed legibility */}
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#030a17]/95 via-[#030a17]/25 to-[#030a17]/55" />

          {/* Top subtle controls inside player */}
          <div
            onClick={(e) => e.stopPropagation()}
            className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2 z-10"
          >
            <div className="flex items-center gap-2 text-xs font-medium text-sky-100/90 drop-shadow">
              {video.isFeatured && (
                <>
                  <span className="text-sky-300 font-semibold">Kiemelt magyar videó</span>
                  <span aria-hidden="true" className="text-slate-400">·</span>
                </>
              )}
              <span className="truncate max-w-[160px]">{video.category}</span>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setIsMuted((m) => !m)}
                aria-label={isMuted ? 'Hang bekapcsolása' : 'Némítás'}
                className="min-h-[40px] min-w-[40px] rounded-full bg-slate-950/55 hover:bg-slate-900/80 backdrop-blur-md border border-sky-200/20 flex items-center justify-center text-sky-100 transition-colors"
              >
                {isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
              </button>
              <button
                type="button"
                onClick={handleTogglePlay}
                aria-label={isPlaying ? 'Szünet' : 'Lejátszás'}
                className="min-h-[40px] min-w-[40px] rounded-full bg-slate-950/55 hover:bg-slate-900/80 backdrop-blur-md border border-sky-200/20 flex items-center justify-center text-sky-100 transition-colors"
              >
                {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}
              </button>
            </div>
          </div>

          {/* Center pause indicator */}
          {!isPlaying && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <div className="w-16 h-16 rounded-full bg-[#040c1a]/75 backdrop-blur-md border border-sky-300/35 flex items-center justify-center text-white shadow-2xl">
                <Play className="w-7 h-7 ml-1" />
              </div>
            </div>
          )}
        </div>

        {/* Right vertical TikTok action rail */}
        <div
          onClick={(e) => e.stopPropagation()}
          className="absolute right-2.5 bottom-20 z-20 flex flex-col items-center gap-3.5"
        >
          <button
            type="button"
            onClick={() => onOpenProfile(video.authorId)}
            aria-label={`${video.authorDisplayName} profilja`}
            className="relative group focus:outline-none"
          >
            <div className="w-11 h-11 rounded-full overflow-hidden border-2 border-sky-300/80 bg-[#0b1933] shadow-lg">
              {video.authorAvatar ? (
                <img
                  src={video.authorAvatar}
                  alt={video.authorDisplayName}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center text-sm font-bold text-sky-200">
                  {video.authorDisplayName.slice(0, 1).toUpperCase()}
                </div>
              )}
            </div>
          </button>

          {!isOwnVideo && (
            <button
              type="button"
              onClick={onToggleFollow}
              aria-label={isFollowingAuthor ? 'Követés leállítása' : 'Alkotó követése'}
              className={`min-h-[44px] min-w-[44px] rounded-full flex flex-col items-center justify-center border transition-all ${
                isFollowingAuthor
                  ? 'bg-sky-400/20 border-sky-300/60 text-sky-200'
                  : 'bg-sky-500 border-sky-300 text-slate-950 hover:bg-sky-400'
              }`}
              title={isFollowingAuthor ? 'Követve' : 'Követés'}
            >
              {isFollowingAuthor ? <UserCheck className="w-4 h-4" /> : <UserPlus className="w-4 h-4" />}
            </button>
          )}

          <button
            type="button"
            onClick={onToggleLike}
            className="min-h-[44px] min-w-[44px] flex flex-col items-center gap-1 text-white group"
          >
            <span
              className={`w-11 h-11 rounded-full flex items-center justify-center backdrop-blur-md border transition-transform active:scale-90 ${
                isLiked
                  ? 'bg-rose-500/25 border-rose-400/60 text-rose-400'
                  : 'bg-slate-950/55 border-sky-200/20 text-slate-100 group-hover:bg-slate-900/75'
              }`}
            >
              <Heart className={`w-5 h-5 ${isLiked ? 'fill-rose-400' : ''}`} />
            </span>
            <span className="text-[11px] font-semibold tabular-nums text-slate-100">
              {video.likesCount.toLocaleString('hu-HU')}
            </span>
          </button>

          <button
            type="button"
            onClick={onOpenComments}
            className="min-h-[44px] min-w-[44px] flex flex-col items-center gap-1 text-white group"
          >
            <span className="w-11 h-11 rounded-full flex items-center justify-center bg-slate-950/55 border border-sky-200/20 backdrop-blur-md text-slate-100 group-hover:bg-slate-900/75 transition-transform active:scale-90">
              <MessageCircle className="w-5 h-5" />
            </span>
            <span className="text-[11px] font-semibold tabular-nums text-slate-100">
              {video.commentsCount.toLocaleString('hu-HU')}
            </span>
          </button>

          <button
            type="button"
            onClick={onToggleFavorite}
            className="min-h-[44px] min-w-[44px] flex flex-col items-center gap-1 text-white group"
          >
            <span
              className={`w-11 h-11 rounded-full flex items-center justify-center backdrop-blur-md border transition-transform active:scale-90 ${
                isFavorited
                  ? 'bg-sky-400/25 border-sky-300/60 text-sky-300'
                  : 'bg-slate-950/55 border-sky-200/20 text-slate-100 group-hover:bg-slate-900/75'
              }`}
            >
              <Bookmark className={`w-5 h-5 ${isFavorited ? 'fill-sky-300' : ''}`} />
            </span>
            <span className="text-[11px] font-semibold tabular-nums text-slate-100">
              {video.favoritesCount.toLocaleString('hu-HU')}
            </span>
          </button>

          <button
            type="button"
            onClick={onShare}
            className="min-h-[44px] min-w-[44px] flex flex-col items-center gap-1 text-white group"
          >
            <span className="w-11 h-11 rounded-full flex items-center justify-center bg-slate-950/55 border border-sky-200/20 backdrop-blur-md text-slate-100 group-hover:bg-slate-900/75 transition-transform active:scale-90">
              <Share2 className="w-5 h-5" />
            </span>
            <span className="text-[11px] font-semibold tabular-nums text-slate-100">
              {video.sharesCount.toLocaleString('hu-HU')}
            </span>
          </button>

          <button
            type="button"
            onClick={onOpenReport}
            aria-label="Videó jelentése"
            title="Videó jelentése"
            className="min-h-[40px] min-w-[40px] rounded-full flex items-center justify-center bg-slate-950/55 border border-sky-200/15 backdrop-blur-md text-slate-300 hover:text-amber-300 transition-colors"
          >
            <Flag className="w-4 h-4" />
          </button>
        </div>

        {/* Bottom metadata & scrubbing bar */}
        <div
          onClick={(e) => e.stopPropagation()}
          className="absolute bottom-0 left-0 right-0 z-10 px-4 pb-3 pt-6 pointer-events-auto"
        >
          <div className="pr-14 space-y-1.5">
            <div className="flex items-center gap-2 text-sm">
              <button
                type="button"
                onClick={() => onOpenProfile(video.authorId)}
                className="font-display font-bold text-white hover:text-sky-300 transition-colors truncate"
              >
                @{video.authorUsername}
              </button>
              <span aria-hidden="true" className="text-slate-400">·</span>
              <span className="text-xs text-sky-200/90 truncate">{video.authorDisplayName}</span>
            </div>

            <h3 className="text-sm font-medium text-slate-100 leading-snug line-clamp-2">
              {video.title}
            </h3>

            {video.tags && video.tags.length > 0 && (
              <p className="text-xs text-sky-300/90 truncate">
                {video.tags.slice(0, 4).map((t) => `#${t.replace(/^#/, '')}`).join(' · ')}
              </p>
            )}
          </div>

          {/* Scrub bar */}
          <div className="mt-3 flex items-center gap-2">
            <input
              type="range"
              min={0}
              max={100}
              value={progress}
              onChange={handleSeek}
              aria-label="Videó idővonal"
              className="w-full h-1 accent-sky-400 bg-slate-700/70 rounded-lg cursor-pointer"
            />
            <span className="text-[11px] font-mono tabular-nums text-slate-300 shrink-0">
              {Math.floor(elapsedSec)}mp / {duration}mp
            </span>
          </div>
        </div>
      </div>
    </article>
  );
}
