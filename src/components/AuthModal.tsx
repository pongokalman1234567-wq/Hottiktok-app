import { useState } from 'react';
import { signInWithPopup, signOut } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { CheckCircle2, Lock, ScrollText, Snowflake, Sparkles, X } from 'lucide-react';
import { ASSET_IMAGES } from '../data/defaults';
import { auth, db, googleProvider } from '../lib/firebase';
import { registerUserAccount } from '../services/hotiktokService';
import { SiteRules } from '../types';

interface AuthModalProps {
  isOpen: boolean;
  rules: SiteRules;
  needsRegistrationCompletion: boolean;
  pendingUserEmail?: string;
  pendingUserUid?: string;
  pendingDisplayName?: string;
  pendingPhotoUrl?: string;
  onClose: () => void;
  onRegistered: () => void;
}

export function AuthModal({
  isOpen,
  rules,
  needsRegistrationCompletion,
  pendingUserEmail,
  pendingUserUid,
  pendingDisplayName,
  pendingPhotoUrl,
  onClose,
  onRegistered,
}: AuthModalProps) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [acceptedRules, setAcceptedRules] = useState(false);
  const [showFullRules, setShowFullRules] = useState(false);
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState(pendingDisplayName || '');
  const [bio, setBio] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  if (!isOpen) return null;

  const isCompletionStep = needsRegistrationCompletion && Boolean(pendingUserUid);

  const handleGoogleSignIn = async (isRegisterTab: boolean) => {
    if (isRegisterTab && !acceptedRules) {
      setError('A regisztrációhoz kötelező elolvasni és elfogadni a szabályzatot!');
      return;
    }

    setLoading(true);
    setError('');
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      const userSnap = await getDoc(doc(db, 'users', cred.user.uid));

      if (userSnap.exists()) {
        onClose();
        return;
      }

      if (isRegisterTab && acceptedRules) {
        const defaultName = cred.user.displayName || 'Téli Alkotó';
        const fallbackUser =
          username.trim() ||
          (cred.user.email ? cred.user.email.split('@')[0] : `user_${cred.user.uid.slice(0, 6)}`);
        await registerUserAccount({
          uid: cred.user.uid,
          email: cred.user.email || '',
          username: fallbackUser,
          displayName: displayName.trim() || defaultName,
          bio,
          rulesVersion: rules.version,
          avatarUrl: cred.user.photoURL || undefined,
        });
        onRegistered();
        onClose();
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Sikertelen bejelentkezés.';
      if (msg.includes('popup-closed-by-user')) {
        setError('A Google bejelentkezési ablak be lett zárva.');
      } else {
        setError(msg);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleCompleteRegistration = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!acceptedRules) {
      setError('A szabályzat elfogadása nélkül nem lehetséges a regisztráció.');
      return;
    }
    if (!pendingUserUid) return;

    setLoading(true);
    setError('');
    try {
      const fallbackUser =
        username.trim() ||
        (pendingUserEmail ? pendingUserEmail.split('@')[0] : `user_${pendingUserUid.slice(0, 6)}`);
      await registerUserAccount({
        uid: pendingUserUid,
        email: pendingUserEmail || '',
        username: fallbackUser,
        displayName: displayName.trim() || pendingDisplayName || 'Karácsonyi Alkotó',
        bio,
        rulesVersion: rules.version,
        avatarUrl: pendingPhotoUrl,
      });
      onRegistered();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Hiba történt a regisztráció mentésekor.');
    } finally {
      setLoading(false);
    }
  };

  const handleCancelIncomplete = async () => {
    await signOut(auth);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-[#020814]/85 backdrop-blur-md overflow-y-auto">
      <div className="animate-santa-pop relative w-full max-w-2xl rounded-3xl overflow-hidden border border-sky-200/30 bg-[#081734] shadow-[0_30px_100px_rgba(56,189,248,0.22)] my-auto">
        {!isCompletionStep && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Bejelentkezési ablak bezárása"
            className="absolute top-3 right-3 z-20 min-h-[44px] min-w-[44px] rounded-full bg-slate-950/60 hover:bg-slate-900/90 text-slate-200 flex items-center justify-center border border-sky-200/25 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        )}

        {/* Animated Christmas Santa Welcome Banner */}
        <div className="relative h-56 sm:h-64 w-full overflow-hidden">
          <img
            src={ASSET_IMAGES.santaWelcome}
            alt="Mikulás a téli ablakban"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover animate-gentle-sway scale-105"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#081734] via-[#081734]/45 to-transparent" />
          <div className="absolute bottom-4 left-5 right-5">
            <div className="flex items-center gap-2 text-xs font-semibold text-sky-200 mb-1.5">
              <Snowflake className="w-4 h-4 text-sky-300" />
              <span>HóTikTok Ünnepi Belépés</span>
            </div>
            <p className="font-display text-lg sm:text-xl font-extrabold text-white leading-snug drop-shadow-[0_2px_10px_rgba(0,0,0,0.9)]">
              „HO HO HO HO! 🎅 Hamarosan karácsony, remélem, jó gyerek voltál! Szakad a hó! Boldog karácsonyt!”
            </p>
          </div>
        </div>

        <div className="p-6 sm:p-7 space-y-5">
          {!isCompletionStep ? (
            <>
              {/* Mode Switcher */}
              <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#040e21] border border-sky-300/15">
                <button
                  type="button"
                  onClick={() => {
                    setMode('login');
                    setError('');
                  }}
                  className={`min-h-[44px] rounded-lg text-sm font-semibold transition-colors ${
                    mode === 'login'
                      ? 'bg-sky-400 text-slate-950'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  Bejelentkezés
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode('register');
                    setError('');
                  }}
                  className={`min-h-[44px] rounded-lg text-sm font-semibold transition-colors ${
                    mode === 'register'
                      ? 'bg-sky-400 text-slate-950'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  Regisztráció
                </button>
              </div>

              {mode === 'login' ? (
                <div className="space-y-4">
                  <p className="text-sm text-slate-300 leading-relaxed">
                    Lépj be meglévő HóTikTok fiókodba, hogy lájkolhass, kommentelhess, videókat tölts fel és részt vegyél a karácsonyi kihívásokban!
                  </p>
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => void handleGoogleSignIn(false)}
                    className="w-full min-h-[48px] px-5 rounded-xl bg-gradient-to-r from-sky-400 to-blue-400 hover:from-sky-300 hover:to-blue-300 text-slate-950 font-bold text-sm flex items-center justify-center gap-2.5 shadow-lg transition-all disabled:opacity-60"
                  >
                    <Sparkles className="w-4 h-4" />
                    <span>{loading ? 'Bejelentkezés folyamatban...' : 'Bejelentkezés Google-fiókkal'}</span>
                  </button>
                  <p className="text-xs text-slate-400 text-center">
                    Ha ez az első látogatásod, a következő lépésben kérjük elolvasni és elfogadni a közösségi szabályzatot.
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-sky-200 mb-1">
                        Felhasználónév
                      </label>
                      <input
                        type="text"
                        value={username}
                        onChange={(e) => setUsername(e.target.value)}
                        placeholder="pl. hokiraly24"
                        className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#040e21] border border-sky-300/20 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-sky-400"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-sky-200 mb-1">
                        Megjelenített név
                      </label>
                      <input
                        type="text"
                        value={displayName}
                        onChange={(e) => setDisplayName(e.target.value)}
                        placeholder="pl. Szabó Bence"
                        className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#040e21] border border-sky-300/20 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-sky-400"
                      />
                    </div>
                  </div>

                  {/* Mandatory Rules Box */}
                  <div className="rounded-2xl border border-sky-300/20 bg-[#040e21] p-4 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-sm font-semibold text-sky-200">
                        <ScrollText className="w-4 h-4 text-sky-400" />
                        <span>{rules.title} (v{rules.version})</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => setShowFullRules((v) => !v)}
                        className="text-xs font-medium text-sky-300 hover:underline"
                      >
                        {showFullRules ? 'Összecsukás' : 'Teljes szabályzat'}
                      </button>
                    </div>

                    <div
                      className={`text-xs text-slate-300 leading-relaxed whitespace-pre-line overflow-y-auto pr-2 border-t border-sky-300/10 pt-2.5 ${
                        showFullRules ? 'max-h-52' : 'max-h-28'
                      }`}
                    >
                      {rules.content}
                    </div>

                    <label className="flex items-start gap-3 pt-2 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={acceptedRules}
                        onChange={(e) => {
                          setAcceptedRules(e.target.checked);
                          if (e.target.checked) setError('');
                        }}
                        className="mt-0.5 w-5 h-5 rounded accent-sky-400 cursor-pointer shrink-0"
                      />
                      <span className="text-xs sm:text-sm text-slate-100 leading-snug">
                        Elolvastam és elfogadom a <strong className="text-sky-300">HóTikTok közösségi szabályzatát</strong>. Tudomásul veszem, hogy az elfogadás ténye és időpontja mentésre kerül.
                      </span>
                    </label>
                  </div>

                  <button
                    type="button"
                    disabled={loading || !acceptedRules}
                    onClick={() => void handleGoogleSignIn(true)}
                    className="w-full min-h-[48px] px-5 rounded-xl bg-gradient-to-r from-sky-400 to-blue-400 hover:from-sky-300 hover:to-blue-300 disabled:bg-slate-700 disabled:from-slate-700 disabled:to-slate-700 disabled:text-slate-400 text-slate-950 font-bold text-sm flex items-center justify-center gap-2 transition-all"
                  >
                    {acceptedRules ? <CheckCircle2 className="w-4 h-4" /> : <Lock className="w-4 h-4" />}
                    <span>
                      {loading
                        ? 'Fiók létrehozása...'
                        : acceptedRules
                        ? 'Regisztráció Google-fiókkal'
                        : 'Fogadd el a szabályzatot a regisztrációhoz'}
                    </span>
                  </button>
                </div>
              )}
            </>
          ) : (
            <form onSubmit={handleCompleteRegistration} className="space-y-4">
              <div className="space-y-1">
                <h3 className="font-display text-lg font-bold text-white">
                  Regisztráció véglegesítése
                </h3>
                <p className="text-xs text-slate-300">
                  Bejelentkezve mint <span className="text-sky-300 font-medium">{pendingUserEmail}</span>. Kérjük, állítsd be a profilod adatait és fogadd el a szabályzatot a belépéshez!
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-sky-200 mb-1">
                    Felhasználónév *
                  </label>
                  <input
                    type="text"
                    required
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="pl. krisztofer_fan"
                    className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#040e21] border border-sky-300/20 text-sm text-white focus:outline-none focus:border-sky-400"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-sky-200 mb-1">
                    Megjelenített név *
                  </label>
                  <input
                    type="text"
                    required
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="Neved"
                    className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#040e21] border border-sky-300/20 text-sm text-white focus:outline-none focus:border-sky-400"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-sky-200 mb-1">
                  Bemutatkozás
                </label>
                <input
                  type="text"
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  maxLength={240}
                  placeholder="Írj pár szót magadról és a kedvenc téli szokásodról..."
                  className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#040e21] border border-sky-300/20 text-sm text-white focus:outline-none focus:border-sky-400"
                />
              </div>

              <div className="rounded-2xl border border-sky-300/20 bg-[#040e21] p-4 space-y-3">
                <div className="flex items-center gap-2 text-sm font-semibold text-sky-200">
                  <ScrollText className="w-4 h-4 text-sky-400" />
                  <span>{rules.title} (v{rules.version})</span>
                </div>
                <div className="text-xs text-slate-300 leading-relaxed whitespace-pre-line max-h-40 overflow-y-auto pr-2 border-t border-sky-300/10 pt-2.5">
                  {rules.content}
                </div>
                <label className="flex items-start gap-3 pt-1 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={acceptedRules}
                    onChange={(e) => {
                      setAcceptedRules(e.target.checked);
                      if (e.target.checked) setError('');
                    }}
                    className="mt-0.5 w-5 h-5 rounded accent-sky-400 cursor-pointer shrink-0"
                  />
                  <span className="text-xs sm:text-sm text-slate-100 leading-snug">
                    Elolvastam és elfogadom a szabályzatot. (Kötelező a regisztrációhoz!)
                  </span>
                </label>
              </div>

              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => void handleCancelIncomplete()}
                  className="min-h-[46px] px-4 rounded-xl border border-sky-300/25 text-slate-300 hover:text-white text-sm font-medium transition-colors"
                >
                  Mégsem
                </button>
                <button
                  type="submit"
                  disabled={loading || !acceptedRules}
                  className="flex-1 min-h-[46px] px-5 rounded-xl bg-sky-400 hover:bg-sky-300 disabled:bg-slate-700 disabled:text-slate-400 text-slate-950 font-bold text-sm transition-colors"
                >
                  {loading ? 'Mentés...' : 'Regisztráció véglegesítése (+25 pont)'}
                </button>
              </div>
            </form>
          )}

          {error && (
            <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-400/30 text-xs text-rose-200">
              {error}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
