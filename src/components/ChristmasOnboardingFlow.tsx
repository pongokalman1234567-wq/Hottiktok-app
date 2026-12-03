import { useState } from 'react';
import { signInWithPopup, signOut, User } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Lock,
  LogIn,
  ScrollText,
  ShieldCheck,
  Smartphone,
  Snowflake,
  Sparkles,
  UserPlus,
} from 'lucide-react';
import { ASSET_IMAGES } from '../data/defaults';
import { auth, db, googleProvider } from '../lib/firebase';
import { registerUserAccount } from '../services/hotiktokService';
import { PublicProfile, SiteRules, UserPrivate } from '../types';
import { ChristmasLights, SnowfallCanvas } from './SnowfallCanvas';

export type OnboardingStep = 'welcome' | 'rules' | 'register' | 'login';

interface ChristmasOnboardingFlowProps {
  initialStep?: OnboardingStep;
  rules: SiteRules;
  firebaseUser: User | null;
  userPrivate: UserPrivate | null;
  ownProfile: PublicProfile | null;
  onEnterApp: () => void;
  onOpenDownload?: () => void;
  onToast: (msg: string) => void;
}

export function ChristmasOnboardingFlow({
  initialStep = 'welcome',
  rules,
  firebaseUser,
  userPrivate,
  ownProfile,
  onEnterApp,
  onOpenDownload,
  onToast,
}: ChristmasOnboardingFlowProps) {
  const [step, setStep] = useState<OnboardingStep>(initialStep);
  const [acceptedRules, setAcceptedRules] = useState(false);
  const [acceptedAtClient, setAcceptedAtClient] = useState<string | null>(null);

  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState(firebaseUser?.displayName || '');
  const [bio, setBio] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const stepOrder: Array<{ id: OnboardingStep; label: string }> = [
    { id: 'welcome', label: '01. Üdvözlőoldal' },
    { id: 'rules', label: '02. Szabályzat' },
    { id: 'register', label: '03. Regisztráció' },
    { id: 'login', label: '04. Bejelentkezés' },
  ];

  const handleProceedFromRules = () => {
    if (!acceptedRules) {
      setError('A továbblépéshez kötelező elolvasni és elfogadni a HóTikTok szabályzatát.');
      return;
    }
    setError('');
    setAcceptedAtClient(new Date().toLocaleString('hu-HU'));
    setStep('register');
  };

  const handleRegisterWithGoogle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!acceptedRules) {
      setError('A szabályzat elfogadása nélkül nem lehetséges a regisztráció.');
      setStep('rules');
      return;
    }

    setLoading(true);
    setError('');
    try {
      let activeUser = firebaseUser;
      if (!activeUser) {
        const cred = await signInWithPopup(auth, googleProvider);
        activeUser = cred.user;
      }

      const existingSnap = await getDoc(doc(db, 'users', activeUser.uid));
      if (existingSnap.exists()) {
        onToast('Ezzel a fiókkal már regisztráltál! Átirányítás a bejelentkezéshez.');
        setStep('login');
        return;
      }

      const fallbackUsername =
        username.trim() ||
        (activeUser.email ? activeUser.email.split('@')[0] : `user_${activeUser.uid.slice(0, 6)}`);

      await registerUserAccount({
        uid: activeUser.uid,
        email: activeUser.email || '',
        username: fallbackUsername,
        displayName: displayName.trim() || activeUser.displayName || 'Karácsonyi Alkotó',
        bio,
        rulesVersion: rules.version,
        avatarUrl: activeUser.photoURL || undefined,
      });

      onToast('Fiókod sikeresen elkészült! (+25 hópont)');
      setStep('login');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Sikertelen regisztráció.';
      if (msg.includes('popup-closed-by-user')) {
        setError('A Google-fiók ablak be lett zárva.');
      } else {
        setError(msg);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleLoginWithGoogle = async () => {
    setLoading(true);
    setError('');
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      const userSnap = await getDoc(doc(db, 'users', cred.user.uid));
      if (!userSnap.exists()) {
        setAcceptedRules(false);
        setDisplayName(cred.user.displayName || '');
        setError('Ez a fiók még nincs regisztrálva. Kérjük, először fogadd el a szabályzatot!');
        setStep('rules');
        return;
      }
      onToast('Sikeres bejelentkezés! Boldog karácsonyt!');
      onEnterApp();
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

  const formattedAcceptanceTime = (() => {
    if (userPrivate?.rulesAcceptedAt && typeof (userPrivate.rulesAcceptedAt as { toDate?: () => Date }).toDate === 'function') {
      return (userPrivate.rulesAcceptedAt as { toDate: () => Date }).toDate().toLocaleString('hu-HU');
    }
    return acceptedAtClient || 'Most rögzítve';
  })();

  return (
    <div className="min-h-screen bg-[radial-gradient(ellipse_at_top,_#12346b_0%,_#06142e_52%,_#030a18_100%)] text-slate-100 relative overflow-x-hidden flex flex-col">
      <SnowfallCanvas blizzard={step === 'register' || step === 'login'} />
      <ChristmasLights />

      {/* Top minimal header */}
      <header className="relative z-20 px-4 sm:px-8 pt-6 pb-3 flex items-center justify-between max-w-6xl w-full mx-auto">
        <div className="flex items-center gap-2.5 font-display text-xl font-extrabold tracking-tight text-white">
          <Snowflake className="w-5 h-5 text-sky-300" />
          <span>HóTikTok</span>
        </div>

        <nav aria-label="Belépési lépések" className="hidden md:flex items-center gap-3 text-xs font-medium">
          {stepOrder.map((item, idx) => (
            <div key={item.id} className="flex items-center gap-3">
              {idx > 0 && <span aria-hidden="true" className="text-slate-600">·</span>}
              <span
                className={
                  step === item.id
                    ? 'text-sky-300 font-semibold'
                    : 'text-slate-400'
                }
              >
                {item.label}
              </span>
            </div>
          ))}
        </nav>

        <span className="text-xs text-sky-200/90 whitespace-nowrap">
          Készítette: <strong className="text-white">Krisztofer</strong>
        </span>
      </header>

      {/* Main Centered Onboarding Stage */}
      <main className="relative z-20 flex-1 flex items-center justify-center px-4 sm:px-6 py-8">
        {/* STEP 1: ÜDVÖZLŐOLDAL */}
        {step === 'welcome' && (
          <section className="animate-santa-pop w-full max-w-4xl text-center space-y-8 py-6">
            <div className="mx-auto w-20 h-20 rounded-full bg-sky-400/15 border border-sky-300/35 flex items-center justify-center shadow-[0_0_50px_rgba(56,189,248,0.28)] animate-gentle-sway">
              <Snowflake className="w-10 h-10 text-sky-200" />
            </div>

            <div className="space-y-5">
              <p className="text-xs sm:text-sm font-semibold tracking-wide text-sky-300">
                Üdvözlünk a téli közösségben
              </p>

              <h1
                style={{ textWrap: 'balance' }}
                className="font-display text-2xl sm:text-4xl lg:text-[2.65rem] font-extrabold leading-tight tracking-tight text-transparent bg-clip-text bg-gradient-to-b from-white via-sky-100 to-sky-300 max-w-3xl mx-auto"
              >
                „Szia, üdvözöllek a HóTikTokon! Boldog karácsonyt! Remélem, jól fogod érezni magad nálunk! Nézz körül, fedezd fel a videókat, ismerj meg új embereket, és érezd jól magad a közösségünkben!”
              </h1>
            </div>

            <div className="flex flex-col items-center gap-4 pt-2">
              <button
                type="button"
                onClick={() => setStep('rules')}
                className="min-h-[54px] px-10 rounded-2xl bg-gradient-to-r from-sky-300 via-sky-400 to-blue-400 hover:from-sky-200 hover:to-blue-300 text-slate-950 font-display font-extrabold text-base sm:text-lg flex items-center gap-2.5 shadow-[0_14px_45px_rgba(56,189,248,0.35)] transition-all active:scale-[0.98]"
              >
                <span>Kezdés</span>
                <ArrowRight className="w-5 h-5" />
              </button>

              <button
                type="button"
                onClick={() => setStep('login')}
                className="text-xs sm:text-sm text-sky-200/80 hover:text-white underline underline-offset-4 transition-colors"
              >
                Már van regisztrált fiókom — ugrás a bejelentkezéshez
              </button>

              {onOpenDownload && (
                <button
                  type="button"
                  onClick={onOpenDownload}
                  className="min-h-[44px] px-5 rounded-xl border border-sky-300/30 bg-[#071630]/80 hover:bg-sky-400/15 text-sky-200 font-semibold text-xs sm:text-sm flex items-center gap-2 transition-colors"
                >
                  <Smartphone className="w-4 h-4 text-sky-300" />
                  <span>HóTikTok letöltése (Android és iPhone alkalmazás)</span>
                </button>
              )}
            </div>
          </section>
        )}

        {/* STEP 2: EGYEDI SZABÁLYZAT & ELFOGADÁS */}
        {step === 'rules' && (
          <section className="animate-santa-pop w-full max-w-3xl rounded-3xl border border-sky-300/25 bg-[#071630]/92 backdrop-blur-xl p-6 sm:p-8 shadow-[0_24px_90px_rgba(2,12,32,0.85)] space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-sky-300/15 pb-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-sky-400/15 border border-sky-300/30 flex items-center justify-center text-sky-300 shrink-0">
                  <ScrollText className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="font-display text-xl sm:text-2xl font-extrabold text-white">
                    {rules.title}
                  </h2>
                  <p className="text-xs text-slate-400">
                    Verzió: v{rules.version} · Kötelező elolvasás és elfogadás a regisztráció előtt
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setStep('welcome')}
                className="min-h-[38px] px-3 rounded-lg text-xs font-medium text-slate-300 hover:text-white flex items-center gap-1.5 self-start sm:self-auto"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Vissza</span>
              </button>
            </div>

            <div className="rounded-2xl bg-[#040d1f] border border-sky-300/15 p-5 max-h-[42vh] overflow-y-auto space-y-4 text-sm text-slate-200 leading-relaxed whitespace-pre-line">
              {rules.content}
            </div>

            <div className="rounded-2xl bg-[#091c3e] border border-sky-300/25 p-4 space-y-3">
              <label className="flex items-start gap-3.5 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={acceptedRules}
                  onChange={(e) => {
                    setAcceptedRules(e.target.checked);
                    if (e.target.checked) setError('');
                  }}
                  className="mt-0.5 w-5 h-5 rounded accent-sky-400 cursor-pointer shrink-0"
                />
                <span className="text-sm font-medium text-white leading-snug">
                  Elolvastam és elfogadom a HóTikTok szabályzatát
                </span>
              </label>
              <p className="text-xs text-slate-400 pl-8">
                Az elfogadás ténye, pontos időpontja és a szabályzat verziója (v{rules.version}) automatikusan mentésre kerül az adatbázisba.
              </p>
            </div>

            {error && (
              <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-400/35 text-xs text-rose-200">
                {error}
              </div>
            )}

            <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-1">
              <span className="text-xs text-slate-400">
                {acceptedRules
                  ? 'Szabályzat elfogadva — továbbléphetsz a regisztrációhoz.'
                  : 'Pipáld be a fenti négyzetet a továbblépéshez.'}
              </span>
              <button
                type="button"
                disabled={!acceptedRules}
                onClick={handleProceedFromRules}
                className="w-full sm:w-auto min-h-[48px] px-7 rounded-xl bg-sky-400 hover:bg-sky-300 disabled:bg-slate-700 disabled:text-slate-400 text-slate-950 font-bold text-sm flex items-center justify-center gap-2 transition-colors"
              >
                {acceptedRules ? <CheckCircle2 className="w-4 h-4" /> : <Lock className="w-4 h-4" />}
                <span>Tovább a regisztrációhoz</span>
              </button>
            </div>
          </section>
        )}

        {/* STEP 3: REGISZTRÁCIÓ */}
        {step === 'register' && (
          <section className="animate-santa-pop w-full max-w-2xl rounded-3xl overflow-hidden border border-sky-300/25 bg-[#071630]/92 backdrop-blur-xl shadow-[0_24px_90px_rgba(2,12,32,0.85)]">
            <div className="relative h-48 sm:h-56 w-full overflow-hidden">
              <img
                src={ASSET_IMAGES.santaWelcome}
                alt="Mikulás a téli ablakban"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover animate-gentle-sway scale-105"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#071630] via-[#071630]/45 to-transparent" />
              <div className="absolute bottom-4 left-6 right-6">
                <p className="font-display text-lg sm:text-xl font-extrabold text-white leading-snug drop-shadow-[0_2px_10px_rgba(0,0,0,0.9)]">
                  „HO HO HO HO! 🎅 Hamarosan karácsony, remélem, jó gyerek voltál! Szakad a hó! Boldog karácsonyt!”
                </p>
              </div>
            </div>

            <form onSubmit={handleRegisterWithGoogle} className="p-6 sm:p-7 space-y-5">
              {firebaseUser && userPrivate ? (
                <div className="space-y-4">
                  <div className="rounded-2xl bg-[#040e21] border border-emerald-400/30 p-4 space-y-1">
                    <p className="text-sm font-bold text-white">
                      Már rendelkezel regisztrált fiókkal!
                    </p>
                    <p className="text-xs text-slate-300">
                      Fiók: <strong className="text-sky-300">{ownProfile?.displayName || firebaseUser.displayName}</strong> · Szabályzat elfogadva (v{userPrivate.rulesVersion})
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setStep('login')}
                    className="w-full min-h-[48px] px-6 rounded-xl bg-gradient-to-r from-sky-400 to-blue-400 hover:from-sky-300 hover:to-blue-300 text-slate-950 font-bold text-sm flex items-center justify-center gap-2"
                  >
                    <span>Tovább a bejelentkezéshez</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              ) : (
                <>
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-xl font-bold text-white flex items-center gap-2">
                    <UserPlus className="w-5 h-5 text-sky-300" />
                    <span>HóTikTok Regisztráció</span>
                  </h2>
                  <p className="text-xs text-emerald-300 mt-0.5 flex items-center gap-1.5">
                    <ShieldCheck className="w-3.5 h-3.5" />
                    <span>Szabályzat elfogadva (v{rules.version}) · {acceptedAtClient || 'Most'}</span>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setStep('rules')}
                  className="text-xs text-slate-300 hover:text-white underline"
                >
                  Szabályzat megtekintése
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-medium text-sky-200 mb-1">
                    Felhasználónév *
                  </label>
                  <input
                    type="text"
                    required
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="pl. krisztofer_24"
                    className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#040e21] border border-sky-300/20 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-sky-400"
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
                    placeholder="pl. Kovács Anna"
                    className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#040e21] border border-sky-300/20 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-sky-400"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-sky-200 mb-1">
                  Bemutatkozás
                </label>
                <input
                  type="text"
                  maxLength={240}
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  placeholder="Írj pár kedves szót magadról a közösségnek..."
                  className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#040e21] border border-sky-300/20 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-sky-400"
                />
              </div>

              {error && (
                <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-400/35 text-xs text-rose-200">
                  {error}
                </div>
              )}

              <div className="space-y-3 pt-1">
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full min-h-[48px] px-6 rounded-xl bg-gradient-to-r from-sky-400 to-blue-400 hover:from-sky-300 hover:to-blue-300 text-slate-950 font-bold text-sm flex items-center justify-center gap-2 transition-all disabled:opacity-60"
                >
                  <Sparkles className="w-4 h-4" />
                  <span>
                    {loading
                      ? 'Fiók mentése folyamatban...'
                      : firebaseUser
                      ? 'Regisztráció véglegesítése (+25 pont)'
                      : 'Regisztráció Google-fiókkal (+25 pont)'}
                  </span>
                </button>

                <div className="flex items-center justify-between text-xs text-slate-400 pt-1">
                  <button
                    type="button"
                    onClick={() => setStep('rules')}
                    className="hover:text-white transition-colors"
                  >
                    ← Vissza a szabályzathoz
                  </button>
                  <button
                    type="button"
                    onClick={() => setStep('login')}
                    className="text-sky-300 hover:text-sky-200 transition-colors"
                  >
                    Már van fiókom → Bejelentkezés
                  </button>
                </div>
              </div>
                </>
              )}
            </form>
          </section>
        )}

        {/* STEP 4: BEJELENTKEZÉS -> HÓTIKTOK FŐOLDAL */}
        {step === 'login' && (
          <section className="animate-santa-pop w-full max-w-2xl rounded-3xl overflow-hidden border border-sky-300/25 bg-[#071630]/92 backdrop-blur-xl shadow-[0_24px_90px_rgba(2,12,32,0.85)]">
            <div className="relative h-52 sm:h-60 w-full overflow-hidden">
              <img
                src={ASSET_IMAGES.santaWelcome}
                alt="Mikulás üdvözlet"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover animate-gentle-sway scale-105"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#071630] via-[#071630]/45 to-transparent" />
              <div className="absolute bottom-4 left-6 right-6">
                <p className="font-display text-lg sm:text-xl font-extrabold text-white leading-snug drop-shadow-[0_2px_10px_rgba(0,0,0,0.9)]">
                  „HO HO HO HO! 🎅 Hamarosan karácsony, remélem, jó gyerek voltál! Szakad a hó! Boldog karácsonyt!”
                </p>
              </div>
            </div>

            <div className="p-6 sm:p-8 space-y-5">
              {firebaseUser && userPrivate ? (
                <div className="space-y-5">
                  <div className="rounded-2xl bg-[#040e21] border border-emerald-400/30 p-4 space-y-1.5">
                    <div className="flex items-center gap-2 text-emerald-300 text-xs font-semibold">
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Fiókod készen áll a belépésre</span>
                    </div>
                    <p className="text-base font-bold text-white">
                      {ownProfile?.displayName || firebaseUser.displayName || 'HóTikTok Felhasználó'}
                      {ownProfile?.username ? (
                        <span className="text-sm font-normal text-sky-300 ml-2">
                          @{ownProfile.username}
                        </span>
                      ) : null}
                    </p>
                    <p className="text-xs text-slate-400">
                      Szabályzat elfogadva: v{userPrivate.rulesVersion} · {formattedAcceptanceTime}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={onEnterApp}
                    className="w-full min-h-[52px] px-6 rounded-2xl bg-gradient-to-r from-sky-300 via-sky-400 to-blue-400 hover:from-sky-200 hover:to-blue-300 text-slate-950 font-display font-extrabold text-base flex items-center justify-center gap-2 shadow-xl transition-all"
                  >
                    <span>Belépés a HóTikTok főoldalra</span>
                    <ArrowRight className="w-5 h-5" />
                  </button>

                  <button
                    type="button"
                    onClick={async () => {
                      await signOut(auth);
                      setAcceptedRules(false);
                      setStep('welcome');
                    }}
                    className="w-full text-xs text-slate-400 hover:text-white transition-colors"
                  >
                    Másik fiókkal szeretnék belépni
                  </button>
                </div>
              ) : (
                <div className="space-y-4">
                  <div>
                    <h2 className="font-display text-xl font-bold text-white flex items-center gap-2">
                      <LogIn className="w-5 h-5 text-sky-300" />
                      <span>Bejelentkezés a HóTikTokba</span>
                    </h2>
                    <p className="text-sm text-slate-300 mt-1 leading-relaxed">
                      Jelentkezz be regisztrált fiókoddal a magyar karácsonyi videófolyamhoz, kihívásokhoz és közösségi funkciókhoz!
                    </p>
                  </div>

                  {error && (
                    <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-400/35 text-xs text-rose-200">
                      {error}
                    </div>
                  )}

                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => void handleLoginWithGoogle()}
                    className="w-full min-h-[48px] px-6 rounded-xl bg-gradient-to-r from-sky-400 to-blue-400 hover:from-sky-300 hover:to-blue-300 text-slate-950 font-bold text-sm flex items-center justify-center gap-2 transition-all disabled:opacity-60"
                  >
                    <LogIn className="w-4 h-4" />
                    <span>{loading ? 'Bejelentkezés...' : 'Bejelentkezés Google-fiókkal'}</span>
                  </button>

                  <div className="flex items-center justify-between text-xs text-slate-400 pt-1">
                    <button
                      type="button"
                      onClick={() => setStep('welcome')}
                      className="hover:text-white transition-colors"
                    >
                      ← Vissza az üdvözlőoldalra
                    </button>
                    <button
                      type="button"
                      onClick={() => setStep('rules')}
                      className="text-sky-300 hover:text-sky-200 transition-colors"
                    >
                      Új fiók létrehozása (Szabályzat)
                    </button>
                  </div>
                </div>
              )}
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
