import { useEffect, useState } from 'react';
import { collection, onSnapshot, orderBy, query } from 'firebase/firestore';
import { Flag, PauseCircle, Send, Trash2, X } from 'lucide-react';
import { db } from '../lib/firebase';
import { addVideoComment, deleteVideoComment } from '../services/hotiktokService';
import { PublicProfile, RankItem, VideoComment, VideoItem } from '../types';

interface CommentsDrawerProps {
  video: VideoItem | null;
  currentUserProfile: PublicProfile | null;
  isAdmin: boolean;
  isOwner?: boolean;
  commentsPaused?: boolean;
  pauseNotice?: string;
  ranks: RankItem[];
  onClose: () => void;
  onRequireAuth: () => void;
  onReportComment: (commentId: string) => void;
}

export function CommentsDrawer({
  video,
  currentUserProfile,
  isAdmin,
  isOwner = false,
  commentsPaused = false,
  pauseNotice = '',
  ranks,
  onClose,
  onRequireAuth,
  onReportComment,
}: CommentsDrawerProps) {
  const [comments, setComments] = useState<VideoComment[]>([]);
  const [newText, setNewText] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (!video) return;
    if (video.isDemoOnly) {
      setComments([
        {
          id: 'demo-c1',
          authorId: 'creator-krisztofer',
          authorUsername: 'krisztofer.official',
          authorDisplayName: 'Krisztofer',
          authorRank: 'Mikulás Jobbkeze',
          text: 'Ez hatalmas lett! Boldog karácsonyt mindenkinek!',
          isHidden: false,
        },
        {
          id: 'demo-c2',
          authorId: 'creator-havasi',
          authorUsername: 'matra.szanko',
          authorDisplayName: 'Havasi Péter',
          authorRank: 'Szánkó Mester',
          text: 'Nálunk pontosan ugyanez történik minden decemberben!',
          isHidden: false,
        },
      ]);
      return;
    }

    const q = query(
      collection(db, 'videos', video.id, 'comments'),
      orderBy('createdAt', 'desc')
    );

    const unsub = onSnapshot(
      q,
      (snap) => {
        const list: VideoComment[] = [];
        snap.forEach((docSnap) => {
          const d = docSnap.data();
          if (!d.isHidden || isAdmin || d.authorId === currentUserProfile?.uid) {
            list.push({
              id: docSnap.id,
              authorId: d.authorId,
              authorUsername: d.authorUsername,
              authorDisplayName: d.authorDisplayName,
              authorAvatar: d.authorAvatar,
              authorRank: d.authorRank,
              text: d.text,
              isHidden: Boolean(d.isHidden),
              createdAt: d.createdAt,
            });
          }
        });
        setComments(list);
      },
      (err) => {
        console.warn('Kommentek betöltési hiba:', err);
      }
    );

    return () => unsub();
  }, [video, isAdmin, currentUserProfile?.uid]);

  if (!video) return null;

  const blockedByPause = commentsPaused && !isOwner;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (blockedByPause) {
      setErrorMsg(pauseNotice || 'A kommentelés jelenleg szünetel.');
      return;
    }
    if (!currentUserProfile) {
      onRequireAuth();
      return;
    }
    if (currentUserProfile.isBanned) {
      setErrorMsg('Fiókod fel van függesztve, ezért nem tudsz hozzászólni.');
      return;
    }
    const trimmed = newText.trim();
    if (!trimmed) return;

    setSubmitting(true);
    setErrorMsg('');
    try {
      if (video.isDemoOnly) {
        setComments((prev) => [
          {
            id: `local_${Date.now()}`,
            authorId: currentUserProfile.uid,
            authorUsername: currentUserProfile.username,
            authorDisplayName: currentUserProfile.displayName,
            authorRank: currentUserProfile.rankName,
            text: trimmed,
            isHidden: false,
          },
          ...prev,
        ]);
      } else {
        await addVideoComment(video, currentUserProfile, ranks, trimmed);
      }
      setNewText('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Nem sikerült elküldeni a hozzászólást.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:justify-end bg-black/60 backdrop-blur-sm">
      <div className="w-full sm:w-[420px] h-[76vh] sm:h-full bg-[#07152e] border-t sm:border-l border-sky-300/20 rounded-t-3xl sm:rounded-none flex flex-col shadow-2xl">
        <div className="px-5 py-4 border-b border-sky-300/15 flex items-center justify-between">
          <div>
            <h3 className="font-display font-bold text-base text-white">
              Hozzászólások ({comments.length})
            </h3>
            <p className="text-xs text-slate-400 truncate max-w-[290px]">{video.title}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Kommentek bezárása"
            className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center text-slate-300 hover:bg-sky-400/10 hover:text-white transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {comments.length === 0 ? (
            <div className="py-12 text-center text-sm text-slate-400">
              Még nincs hozzászólás. Légy te az első, aki ír a videó alá!
            </div>
          ) : (
            comments.map((c) => (
              <div
                key={c.id}
                className="pb-3 border-b border-sky-300/10 flex items-start justify-between gap-3"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-2 text-xs">
                    <span className="font-semibold text-sky-200 truncate">
                      {c.authorDisplayName}
                    </span>
                    <span className="text-slate-500">@{c.authorUsername}</span>
                    {c.authorRank && (
                      <>
                        <span aria-hidden="true" className="text-slate-600">·</span>
                        <span className="text-sky-400">{c.authorRank}</span>
                      </>
                    )}
                  </div>
                  <p className="text-sm text-slate-100 break-words leading-relaxed">
                    {c.text}
                  </p>
                  {c.isHidden && (
                    <span className="text-[11px] text-amber-300">Moderátor által elrejtve</span>
                  )}
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  {(isAdmin || currentUserProfile?.uid === c.authorId) && !video.isDemoOnly && (
                    <button
                      type="button"
                      onClick={() => void deleteVideoComment(video, c.id)}
                      aria-label="Komment törlése"
                      className="min-h-[36px] min-w-[36px] rounded-lg flex items-center justify-center text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 transition-colors"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                  {currentUserProfile && currentUserProfile.uid !== c.authorId && (
                    <button
                      type="button"
                      onClick={() => onReportComment(c.id)}
                      aria-label="Komment jelentése"
                      className="min-h-[36px] min-w-[36px] rounded-lg flex items-center justify-center text-slate-400 hover:text-amber-300 hover:bg-amber-500/10 transition-colors"
                    >
                      <Flag className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>

        <form onSubmit={handleSubmit} className="p-4 border-t border-sky-300/15 bg-[#051024]">
          {errorMsg && <p className="text-xs text-rose-400 mb-2">{errorMsg}</p>}
          {blockedByPause ? (
            <div className="p-3 rounded-xl bg-amber-500/15 border border-amber-300/35 flex items-center gap-2.5 text-xs text-amber-100">
              <PauseCircle className="w-4 h-4 text-amber-300 shrink-0" />
              <span>
                {pauseNotice || 'A kommentelés jelenleg szünetel karbantartás miatt.'}
              </span>
            </div>
          ) : currentUserProfile ? (
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={newText}
                onChange={(e) => setNewText(e.target.value)}
                maxLength={400}
                placeholder="Írj egy kedves karácsonyi kommentet..."
                className="flex-1 min-h-[44px] px-4 rounded-xl bg-[#0b1c3c] border border-sky-300/20 text-sm text-white placeholder:text-slate-400 focus:outline-none focus:border-sky-400"
              />
              <button
                type="submit"
                disabled={submitting || !newText.trim()}
                className="min-h-[44px] px-4 rounded-xl bg-sky-400 hover:bg-sky-300 disabled:opacity-50 text-slate-950 font-semibold text-sm flex items-center gap-1.5 transition-colors"
              >
                <Send className="w-4 h-4" />
                <span>Küldés</span>
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={onRequireAuth}
              className="w-full min-h-[44px] rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-semibold text-sm transition-colors"
            >
              Jelentkezz be a hozzászóláshoz
            </button>
          )}
        </form>
      </div>
    </div>
  );
}
