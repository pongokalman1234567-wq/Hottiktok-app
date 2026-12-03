import { Award, Snowflake, Sparkles, Trophy, UploadCloud } from 'lucide-react';
import { ChallengeItem, PublicProfile, RankItem } from '../types';

interface ChallengesViewProps {
  challenges: ChallengeItem[];
  ranks: RankItem[];
  currentUserProfile: PublicProfile | null;
  creators: PublicProfile[];
  onJoinChallenge: (challengeId: string) => void;
  onOpenProfile: (uid: string) => void;
}

export function ChallengesView({
  challenges,
  ranks,
  currentUserProfile,
  creators,
  onJoinChallenge,
  onOpenProfile,
}: ChallengesViewProps) {
  const sortedRanks = [...ranks].sort((a, b) => a.minPoints - b.minPoints);
  const leaderboard = [...creators]
    .filter((c) => !c.isBanned)
    .sort((a, b) => b.points - a.points)
    .slice(0, 6);

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 pb-24 sm:pb-10 space-y-10">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
            Karácsonyi kihívások és rangrendszer
          </h2>
          <p className="text-sm text-slate-300 mt-1">
            Gyűjts hópontokat videófeltöltéssel, kommentekkel és ünnepi kihívásokkal!
          </p>
        </div>

        {currentUserProfile && (
          <div className="px-4 py-3 rounded-2xl bg-[#091834] border border-sky-300/25 flex items-center gap-3">
            <Award className="w-5 h-5 text-sky-300 shrink-0" />
            <div className="text-xs">
              <p className="text-slate-300">
                Jelenlegi rangod: <strong className="text-white">{currentUserProfile.rankName}</strong>
              </p>
              <p className="text-sky-300 font-mono tabular-nums font-semibold">
                {currentUserProfile.points.toLocaleString('hu-HU')} hópont
              </p>
            </div>
          </div>
        )}
      </div>

      {/* Active Christmas Challenges */}
      <section className="space-y-4">
        <div className="flex items-center gap-2 text-sky-200">
          <Sparkles className="w-5 h-5 text-sky-400" />
          <h3 className="font-display text-xl font-bold text-white">Aktív karácsonyi kihívások</h3>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {challenges
            .filter((ch) => ch.isActive)
            .map((ch) => (
              <div
                key={ch.id}
                className="rounded-2xl border border-sky-300/20 bg-[#081734]/90 p-5 flex flex-col justify-between gap-4"
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between text-xs text-sky-300 font-medium">
                    <span>{ch.hashtag}</span>
                    <span className="font-mono tabular-nums">+{ch.rewardPoints} pont</span>
                  </div>
                  <h4 className="font-display text-lg font-bold text-white leading-snug">
                    {ch.title}
                  </h4>
                  <p className="text-sm text-slate-300 leading-relaxed">{ch.description}</p>
                </div>

                <div className="pt-3 border-t border-sky-300/10 flex items-center justify-between gap-3">
                  <span className="text-xs text-slate-400 tabular-nums">
                    {ch.participantsCount.toLocaleString('hu-HU')} résztvevő
                  </span>
                  <button
                    type="button"
                    onClick={() => onJoinChallenge(ch.id)}
                    className="min-h-[42px] px-4 rounded-xl bg-sky-400 hover:bg-sky-300 text-slate-950 font-semibold text-xs flex items-center gap-1.5 transition-colors"
                  >
                    <UploadCloud className="w-4 h-4" />
                    <span>Részt veszek</span>
                  </button>
                </div>
              </div>
            ))}
        </div>
      </section>

      {/* Rank System & Leaderboard */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="rounded-2xl border border-sky-300/20 bg-[#081734]/85 p-6 space-y-4">
          <div className="flex items-center gap-2">
            <Snowflake className="w-5 h-5 text-sky-300" />
            <h3 className="font-display text-lg font-bold text-white">HóTikTok rangszintek</h3>
          </div>
          <p className="text-xs text-slate-400">
            Regisztráció: +25 pt · Videófeltöltés: +30 pt · Hozzászólás: +5 pt · Kihívás: +100–200 pt
          </p>
          <div className="divide-y divide-sky-300/10">
            {sortedRanks.map((r) => {
              const reached = currentUserProfile ? currentUserProfile.points >= r.minPoints : false;
              return (
                <div key={r.id} className="py-3 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <span
                      className="w-3 h-3 rounded-full shrink-0"
                      style={{ backgroundColor: r.colorHex || '#38bdf8' }}
                    />
                    <span className="text-sm font-semibold text-white">{r.name}</span>
                  </div>
                  <div className="flex items-center gap-3 text-xs">
                    <span className="font-mono tabular-nums text-sky-200">
                      {r.minPoints.toLocaleString('hu-HU')} ponttól
                    </span>
                    {reached && <span className="text-emerald-300 font-medium">Elérve</span>}
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        <section className="rounded-2xl border border-sky-300/20 bg-[#081734]/85 p-6 space-y-4">
          <div className="flex items-center gap-2">
            <Trophy className="w-5 h-5 text-amber-300" />
            <h3 className="font-display text-lg font-bold text-white">Téli ranglista</h3>
          </div>
          <div className="divide-y divide-sky-300/10">
            {leaderboard.map((user, idx) => (
              <button
                key={user.uid}
                type="button"
                onClick={() => onOpenProfile(user.uid)}
                className="w-full py-3 flex items-center justify-between gap-3 text-left hover:bg-sky-400/5 px-2 rounded-lg transition-colors"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="font-mono tabular-nums text-xs text-slate-400 w-5">
                    0{idx + 1}.
                  </span>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-white truncate">{user.displayName}</p>
                    <p className="text-xs text-slate-400 truncate">
                      @{user.username} · {user.rankName}
                    </p>
                  </div>
                </div>
                <span className="font-mono tabular-nums text-xs font-semibold text-sky-300 shrink-0">
                  {user.points.toLocaleString('hu-HU')} pt
                </span>
              </button>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
