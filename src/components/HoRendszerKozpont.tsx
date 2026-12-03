import { useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  ChevronRight,
  Clock,
  Film,
  Megaphone,
  MessageSquareOff,
  MessagesSquare,
  PauseCircle,
  Power,
  Save,
  ShieldAlert,
  ShieldCheck,
  Snowflake,
  Timer,
  Wrench,
} from 'lucide-react';
import { HoKozlemenyManager } from './HoKozlemenyManager';
import { ADMIN_EMAIL, auth } from '../lib/firebase';
import {
  ownerSaveSystemControl,
  verifyOwnerServerAccess,
} from '../services/hotiktokService';
import {
  IncidentSeverity,
  PublicProfile,
  SystemControlState,
  WebsiteSystemStatusCode,
} from '../types';

type SystemModuleId =
  | 'leallitas'
  | 'allapot'
  | 'visszaszamlalo'
  | 'kozlemeny'
  | 'szunet'
  | 'hibajelzo';

interface HoRendszerKozpontProps {
  currentUserProfile: PublicProfile | null;
  systemControl: SystemControlState;
  onNotifyToast: (msg: string) => void;
}

const STATUS_PRESETS: Array<{
  code: WebsiteSystemStatusCode;
  label: string;
  desc: string;
}> = [
  {
    code: 'operational',
    label: 'Minden rendszer működik.',
    desc: 'A HóTikTok videófolyam, üzenetküldés és közösségi funkciók zavartalanul üzemelnek.',
  },
  {
    code: 'maintenance',
    label: 'Karbantartás folyamatban.',
    desc: 'Ütemezett téli rendszerfrissítést végzünk. Egyes részek átmenetileg lassabbak vagy szünetelnek.',
  },
  {
    code: 'partial_outage',
    label: 'Részleges szolgáltatáskiesés.',
    desc: 'Átmeneti fennakadást észleltünk egy szolgáltatásban, a hiba elhárítása már folyamatban van.',
  },
];

function toLocalDateTimeInput(isoStr: string): string {
  if (!isoStr) return '';
  const d = new Date(isoStr);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
}

export function formatCountdownParts(targetIso: string, nowMs: number): {
  valid: boolean;
  expired: boolean;
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  formatted: string;
} {
  if (!targetIso) {
    return {
      valid: false,
      expired: false,
      days: 0,
      hours: 0,
      minutes: 0,
      seconds: 0,
      formatted: '00:00:00',
    };
  }
  const targetMs = new Date(targetIso).getTime();
  if (Number.isNaN(targetMs)) {
    return {
      valid: false,
      expired: false,
      days: 0,
      hours: 0,
      minutes: 0,
      seconds: 0,
      formatted: '00:00:00',
    };
  }
  const diffSec = Math.max(0, Math.floor((targetMs - nowMs) / 1000));
  const expired = targetMs <= nowMs;
  const days = Math.floor(diffSec / 86400);
  const hours = Math.floor((diffSec % 86400) / 3600);
  const minutes = Math.floor((diffSec % 3600) / 60);
  const seconds = diffSec % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  const formatted =
    days > 0
      ? `${days} nap ${pad(hours)}:${pad(minutes)}:${pad(seconds)}`
      : `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;
  return { valid: true, expired, days, hours, minutes, seconds, formatted };
}

export function HoRendszerKozpont({
  currentUserProfile,
  systemControl,
  onNotifyToast,
}: HoRendszerKozpontProps) {
  const [ownerAuthChecking, setOwnerAuthChecking] = useState(true);
  const [isServerOwner, setIsServerOwner] = useState(false);
  const [verifyRetryCount, setVerifyRetryCount] = useState(0);
  const [activeModule, setActiveModule] = useState<SystemModuleId | null>(null);
  const [saving, setSaving] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  // 1. HóLeállítás form state
  const [maintEnabled, setMaintEnabled] = useState(systemControl.maintenanceEnabled);
  const [maintTitle, setMaintTitle] = useState(systemControl.maintenanceTitle);
  const [maintMessage, setMaintMessage] = useState(systemControl.maintenanceMessage);

  // 2. HóÁllapotjelző form state
  const [statusCode, setStatusCode] = useState<WebsiteSystemStatusCode>(
    systemControl.statusCode
  );
  const [statusLabel, setStatusLabel] = useState(systemControl.statusLabel);
  const [statusDesc, setStatusDesc] = useState(systemControl.statusDescription || '');

  // 3. HóVisszaszámláló form state
  const [countdownEnabled, setCountdownEnabled] = useState(
    systemControl.countdownEnabled
  );
  const [countdownTitle, setCountdownTitle] = useState(systemControl.countdownTitle);
  const [countdownLocalInput, setCountdownLocalInput] = useState(() =>
    toLocalDateTimeInput(systemControl.countdownTargetIso)
  );

  // 5. HóSzünet form state
  const [videoUploadPaused, setVideoUploadPaused] = useState(
    systemControl.videoUploadPaused
  );
  const [messagingPaused, setMessagingPaused] = useState(
    systemControl.messagingPaused
  );
  const [commentsPaused, setCommentsPaused] = useState(systemControl.commentsPaused);
  const [pauseNotice, setPauseNotice] = useState(systemControl.pauseNotice);

  // 6. HóHibajelző form state
  const [incidentActive, setIncidentActive] = useState(systemControl.incidentActive);
  const [incidentSeverity, setIncidentSeverity] = useState<IncidentSeverity>(
    systemControl.incidentSeverity
  );
  const [incidentTitle, setIncidentTitle] = useState(systemControl.incidentTitle);
  const [incidentMessage, setIncidentMessage] = useState(systemControl.incidentMessage);

  // Sync local form fields when Firestore doc updates
  useEffect(() => {
    setMaintEnabled(systemControl.maintenanceEnabled);
    setMaintTitle(systemControl.maintenanceTitle);
    setMaintMessage(systemControl.maintenanceMessage);
    setStatusCode(systemControl.statusCode);
    setStatusLabel(systemControl.statusLabel);
    setStatusDesc(systemControl.statusDescription || '');
    setCountdownEnabled(systemControl.countdownEnabled);
    setCountdownTitle(systemControl.countdownTitle);
    setCountdownLocalInput(toLocalDateTimeInput(systemControl.countdownTargetIso));
    setVideoUploadPaused(systemControl.videoUploadPaused);
    setMessagingPaused(systemControl.messagingPaused);
    setCommentsPaused(systemControl.commentsPaused);
    setPauseNotice(systemControl.pauseNotice);
    setIncidentActive(systemControl.incidentActive);
    setIncidentSeverity(systemControl.incidentSeverity);
    setIncidentTitle(systemControl.incidentTitle);
    setIncidentMessage(systemControl.incidentMessage);
  }, [systemControl]);

  // Live 1s ticker for countdown preview
  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  // Mandatory server-side owner verification
  useEffect(() => {
    let active = true;
    setOwnerAuthChecking(true);

    const fbUser = auth.currentUser;
    if (
      !fbUser ||
      !fbUser.emailVerified ||
      fbUser.email?.toLowerCase() !== ADMIN_EMAIL
    ) {
      setIsServerOwner(false);
      setOwnerAuthChecking(false);
      return;
    }

    void verifyOwnerServerAccess().then((res) => {
      if (!active) return;
      setIsServerOwner(res.isOwner);
      setOwnerAuthChecking(false);
    });

    return () => {
      active = false;
    };
  }, [currentUserProfile?.uid, verifyRetryCount]);

  const ownerEmail = auth.currentUser?.email || ADMIN_EMAIL;

  const commitPatch = async (
    patch: Partial<SystemControlState>,
    successToast: string
  ) => {
    setSaving(true);
    try {
      await ownerSaveSystemControl({
        currentState: systemControl,
        patch,
        ownerEmail,
      });
      onNotifyToast(successToast);
    } catch (err) {
      onNotifyToast(
        err instanceof Error
          ? err.message
          : 'Nem sikerült elmenteni a rendszerbeállításokat.'
      );
    } finally {
      setSaving(false);
    }
  };

  if (ownerAuthChecking) {
    return (
      <div className="py-12 space-y-4">
        <div className="h-8 w-64 rounded-xl bg-sky-400/10" />
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div
              key={i}
              className="h-44 rounded-2xl border border-sky-300/15 bg-[#040e21]/70"
            />
          ))}
        </div>
      </div>
    );
  }

  if (!isServerOwner) {
    return (
      <div className="py-10 text-center space-y-4">
        <ShieldAlert className="w-10 h-10 text-rose-400 mx-auto" />
        <h3 className="font-display text-lg font-bold text-white">
          Hozzáférés megtagadva
        </h3>
        <p className="text-sm text-slate-300 max-w-md mx-auto">
          A ❄️ HóRendszerközpont kizárólag a HóTikTok hitelesített tulajdonosa számára érhető el.
        </p>
        {auth.currentUser?.email?.toLowerCase() === ADMIN_EMAIL && (
          <button
            type="button"
            onClick={() => setVerifyRetryCount((c) => c + 1)}
            className="min-h-[42px] px-5 rounded-xl bg-sky-400 hover:bg-sky-300 text-slate-950 font-bold text-xs sm:text-sm transition-colors"
          >
            Tulajdonosi hitelesítés újrapróbálása
          </button>
        )}
      </div>
    );
  }

  const pausedFeaturesCount = [
    systemControl.videoUploadPaused,
    systemControl.messagingPaused,
    systemControl.commentsPaused,
  ].filter(Boolean).length;

  const countdownPreviewIso = countdownLocalInput
    ? new Date(countdownLocalInput).toISOString()
    : '';
  const liveCountdown = formatCountdownParts(
    systemControl.countdownTargetIso,
    nowMs
  );
  const draftCountdown = formatCountdownParts(countdownPreviewIso, nowMs);

  const statusColorClass =
    systemControl.statusCode === 'maintenance'
      ? 'text-amber-300 border-amber-300/35 bg-amber-500/10'
      : systemControl.statusCode === 'partial_outage'
      ? 'text-rose-300 border-rose-400/35 bg-rose-500/10'
      : 'text-emerald-300 border-emerald-400/35 bg-emerald-500/10';

  const moduleList: Array<{
    id: SystemModuleId;
    title: string;
    subtitle: string;
    stateText: string;
    stateTone: 'normal' | 'warning' | 'danger' | 'info';
    icon: React.ReactNode;
  }> = [
    {
      id: 'leallitas',
      title: '1. HóLeállítás',
      subtitle: 'Teljes weboldal karbantartási módba kapcsolása és visszakapcsolása.',
      stateText: systemControl.maintenanceEnabled
        ? 'Karbantartási mód AKTÍV'
        : 'Weboldal elérhető (Normál üzem)',
      stateTone: systemControl.maintenanceEnabled ? 'danger' : 'normal',
      icon: <Power className="w-6 h-6" />,
    },
    {
      id: 'allapot',
      title: '2. HóÁllapotjelző',
      subtitle: 'A weboldal aktuális állapotának kezelése és megjelenítése minden felhasználónak.',
      stateText: systemControl.statusLabel,
      stateTone:
        systemControl.statusCode === 'partial_outage'
          ? 'danger'
          : systemControl.statusCode === 'maintenance'
          ? 'warning'
          : 'normal',
      icon: <Activity className="w-6 h-6" />,
    },
    {
      id: 'visszaszamlalo',
      title: '3. HóVisszaszámláló',
      subtitle: 'Újraindítás időpontjának és visszaszámlálójának beállítása.',
      stateText:
        systemControl.countdownEnabled && liveCountdown.valid
          ? `Aktív: ${liveCountdown.formatted}`
          : 'Visszaszámláló kikapcsolva',
      stateTone: systemControl.countdownEnabled ? 'info' : 'normal',
      icon: <Timer className="w-6 h-6" />,
    },
    {
      id: 'kozlemeny',
      title: '4. HóKözleményküldő',
      subtitle: 'Közlemények írása, időzítése, módosítása és publikálása.',
      stateText: 'Közvetlen közleményszerkesztő megnyitása',
      stateTone: 'info',
      icon: <Megaphone className="w-6 h-6" />,
    },
    {
      id: 'szunet',
      title: '5. HóSzünet',
      subtitle: 'Egyes funkciók, például videófeltöltés vagy üzenetküldés külön kikapcsolása.',
      stateText:
        pausedFeaturesCount > 0
          ? `${pausedFeaturesCount} funkció szüneteltetve`
          : 'Minden funkció aktív',
      stateTone: pausedFeaturesCount > 0 ? 'warning' : 'normal',
      icon: <PauseCircle className="w-6 h-6" />,
    },
    {
      id: 'hibajelzo',
      title: '6. HóHibajelző',
      subtitle: 'Hibák és szolgáltatáskiesések bejelentése a felhasználóknak.',
      stateText: systemControl.incidentActive
        ? `Aktív hibajelzés: ${systemControl.incidentTitle || 'Szolgáltatáskiesés'}`
        : 'Nincs aktív hibajelzés',
      stateTone: systemControl.incidentActive ? 'danger' : 'normal',
      icon: <AlertTriangle className="w-6 h-6" />,
    },
  ];

  return (
    <div className="space-y-6">
      {/* Top Bar / Breadcrumb */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-sky-300/15">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-sky-300">
            <Snowflake className="w-5 h-5 shrink-0" />
            <h3 className="font-display text-xl sm:text-2xl font-extrabold text-white tracking-tight">
              ❄️ HóRendszerközpont
            </h3>
          </div>
          <p className="text-xs sm:text-sm text-slate-300">
            Központi tulajdonosi vezérlőoldal a HóTikTok működésének, leállításának és állapotának irányításához.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <div
            className={`px-3 py-2 rounded-xl border text-xs font-semibold flex items-center gap-2 ${statusColorClass}`}
          >
            <ShieldCheck className="w-4 h-4 shrink-0" />
            <span>{systemControl.statusLabel}</span>
          </div>
          {activeModule && (
            <button
              type="button"
              onClick={() => setActiveModule(null)}
              className="min-h-[44px] px-4 rounded-xl bg-sky-400/15 hover:bg-sky-400/25 border border-sky-300/35 text-xs sm:text-sm font-bold text-sky-100 flex items-center gap-2 whitespace-nowrap transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Vissza a 6 kártyához</span>
            </button>
          )}
        </div>
      </div>

      {/* HUB VIEW: 6 LARGE DISTINCT CONTROL CARDS */}
      {!activeModule && (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {moduleList.map((mod) => {
            const toneClasses =
              mod.stateTone === 'danger'
                ? 'text-rose-300 border-rose-400/35 bg-rose-500/10'
                : mod.stateTone === 'warning'
                ? 'text-amber-300 border-amber-300/35 bg-amber-500/10'
                : mod.stateTone === 'info'
                ? 'text-sky-200 border-sky-300/30 bg-sky-400/10'
                : 'text-emerald-300 border-emerald-400/25 bg-emerald-500/10';

            return (
              <button
                key={mod.id}
                type="button"
                onClick={() => setActiveModule(mod.id)}
                className="group text-left rounded-2xl border border-sky-300/25 bg-gradient-to-br from-[#0b234d]/95 via-[#071836]/95 to-[#040e21]/95 hover:border-sky-300/70 hover:from-[#103066]/95 hover:to-[#06142d]/95 p-5 sm:p-6 flex flex-col justify-between gap-5 min-h-[210px] transition-all shadow-lg"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="w-12 h-12 rounded-xl border border-sky-300/30 bg-sky-400/15 text-sky-200 flex items-center justify-center shrink-0 group-hover:bg-sky-300 group-hover:text-slate-950 transition-colors">
                      {mod.icon}
                    </div>
                    <ChevronRight className="w-5 h-5 text-slate-400 group-hover:text-sky-200 group-hover:translate-x-0.5 transition-all shrink-0 mt-1" />
                  </div>

                  <div>
                    <h4 className="font-display text-lg font-extrabold text-white">
                      {mod.title}
                    </h4>
                    <p className="text-xs sm:text-sm text-slate-300 mt-1 leading-relaxed">
                      {mod.subtitle}
                    </p>
                  </div>
                </div>

                <div className="pt-3 border-t border-sky-300/15 flex items-center justify-between gap-2 min-w-0">
                  <span
                    className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold truncate min-w-0 font-mono tabular-nums ${toneClasses}`}
                  >
                    {mod.stateText}
                  </span>
                  <span className="text-xs font-bold text-sky-300 whitespace-nowrap shrink-0">
                    Megnyitás
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* SUB-VIEW 1: HÓLEÁLLÍTÁS */}
      {activeModule === 'leallitas' && (
        <div className="rounded-2xl border border-sky-300/25 bg-[#040e21]/90 p-5 sm:p-6 space-y-5 max-w-3xl">
          <div className="flex items-start gap-3">
            <div className="w-11 h-11 rounded-xl border border-sky-300/30 bg-sky-400/15 text-sky-200 flex items-center justify-center shrink-0">
              <Power className="w-5 h-5" />
            </div>
            <div>
              <h4 className="font-display text-lg font-extrabold text-white">
                HóLeállítás — Karbantartási mód vezérlése
              </h4>
              <p className="text-xs sm:text-sm text-slate-300 mt-0.5">
                Ha bekapcsolod a HóLeállítást, a látogatók és normál felhasználók egy jegeskék karbantartási képernyőt látnak. Tulajdonosként te továbbra is eléred a teljes oldalt és bármikor visszakapcsolhatod.
              </p>
            </div>
          </div>

          <div className="p-4 rounded-xl border border-sky-300/20 bg-[#081734]/90 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <p className="font-display text-sm font-bold text-white">
                Weboldal aktuális állapota
              </p>
              <p className="text-xs text-slate-300 mt-0.5">
                {maintEnabled
                  ? 'Karbantartási mód bekapcsolva — a felhasználók nem érik el a közösségi felületet.'
                  : 'Normál üzem — a weboldal minden látogató számára nyitva áll.'}
              </p>
            </div>
            <button
              type="button"
              disabled={saving}
              onClick={() => {
                const next = !maintEnabled;
                setMaintEnabled(next);
                void commitPatch(
                  {
                    maintenanceEnabled: next,
                    statusCode: next ? 'maintenance' : 'operational',
                    statusLabel: next
                      ? 'Karbantartás folyamatban.'
                      : 'Minden rendszer működik.',
                  },
                  next
                    ? 'HóLeállítás aktiválva! A weboldal karbantartási módba lépett.'
                    : 'HóLeállítás kikapcsolva! A weboldal újra elérhető.'
                );
              }}
              className={`min-h-[44px] px-5 rounded-xl font-extrabold text-xs sm:text-sm flex items-center justify-center gap-2 whitespace-nowrap shrink-0 transition-colors ${
                maintEnabled
                  ? 'bg-emerald-400 hover:bg-emerald-300 text-slate-950'
                  : 'bg-rose-500 hover:bg-rose-400 text-white'
              }`}
            >
              <Power className="w-4 h-4" />
              <span>
                {maintEnabled
                  ? 'Weboldal visszakapcsolása'
                  : 'Karbantartási mód bekapcsolása'}
              </span>
            </button>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void commitPatch(
                {
                  maintenanceEnabled: maintEnabled,
                  maintenanceTitle: maintTitle,
                  maintenanceMessage: maintMessage,
                  statusCode: maintEnabled ? 'maintenance' : systemControl.statusCode,
                  statusLabel: maintEnabled
                    ? 'Karbantartás folyamatban.'
                    : systemControl.statusLabel,
                },
                'HóLeállítás üzenete és beállításai elmentve!'
              );
            }}
            className="space-y-4"
          >
            <div>
              <label className="block text-xs font-semibold text-sky-200 mb-1.5">
                Karbantartási képernyő címe
              </label>
              <input
                type="text"
                maxLength={120}
                value={maintTitle}
                onChange={(e) => setMaintTitle(e.target.value)}
                placeholder="pl. HóLeállítás — Ünnepi rendszerkarbantartás"
                className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#081734] border border-sky-300/25 text-sm text-white focus:outline-none focus:border-sky-300"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-sky-200 mb-1.5">
                Látogatóknak megjelenő tájékoztató szöveg
              </label>
              <textarea
                rows={4}
                maxLength={600}
                value={maintMessage}
                onChange={(e) => setMaintMessage(e.target.value)}
                placeholder="Írd le, miért zajlik karbantartás és mikor érdemes visszanézni..."
                className="w-full p-3.5 rounded-xl bg-[#081734] border border-sky-300/25 text-sm text-white leading-relaxed focus:outline-none focus:border-sky-300"
              />
            </div>

            <div className="flex items-center justify-end gap-3">
              <button
                type="submit"
                disabled={saving}
                className="min-h-[44px] px-5 rounded-xl bg-sky-400 hover:bg-sky-300 disabled:opacity-50 text-slate-950 font-extrabold text-sm flex items-center gap-2"
              >
                <Save className="w-4 h-4" />
                <span>{saving ? 'Mentés...' : 'Beállítások mentése'}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* SUB-VIEW 2: HÓÁLLAPOTJELZŐ */}
      {activeModule === 'allapot' && (
        <div className="rounded-2xl border border-sky-300/25 bg-[#040e21]/90 p-5 sm:p-6 space-y-5 max-w-3xl">
          <div className="flex items-start gap-3">
            <div className="w-11 h-11 rounded-xl border border-sky-300/30 bg-sky-400/15 text-sky-200 flex items-center justify-center shrink-0">
              <Activity className="w-5 h-5" />
            </div>
            <div>
              <h4 className="font-display text-lg font-extrabold text-white">
                HóÁllapotjelző — Főoldali állapotjelzés kezelése
              </h4>
              <p className="text-xs sm:text-sm text-slate-300 mt-0.5">
                Válaszd ki vagy írd be a weboldal aktuális állapotát, amely valós időben megjelenik minden felhasználó számára a főoldalon.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {STATUS_PRESETS.map((preset) => {
              const selected =
                statusCode === preset.code && statusLabel === preset.label;
              return (
                <button
                  key={preset.code}
                  type="button"
                  onClick={() => {
                    setStatusCode(preset.code);
                    setStatusLabel(preset.label);
                    setStatusDesc(preset.desc);
                  }}
                  className={`p-4 rounded-xl border text-left space-y-1.5 transition-all ${
                    selected
                      ? 'border-sky-300 bg-sky-400/15 text-white'
                      : 'border-sky-300/20 bg-[#081734]/85 text-slate-300 hover:border-sky-300/45'
                  }`}
                >
                  <div className="flex items-center gap-2 text-xs font-bold">
                    {preset.code === 'operational' ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                    ) : preset.code === 'maintenance' ? (
                      <Wrench className="w-4 h-4 text-amber-300 shrink-0" />
                    ) : (
                      <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
                    )}
                    <span>{preset.label}</span>
                  </div>
                  <p className="text-[11px] text-slate-400 leading-relaxed">
                    {preset.desc}
                  </p>
                </button>
              );
            })}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void commitPatch(
                {
                  statusCode,
                  statusLabel: statusLabel.trim() || 'Minden rendszer működik.',
                  statusDescription: statusDesc.trim(),
                },
                'A weboldal állapota frissült a főoldalon!'
              );
            }}
            className="space-y-4"
          >
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-sky-200 mb-1.5">
                  Állapot típusa
                </label>
                <select
                  value={statusCode}
                  onChange={(e) =>
                    setStatusCode(e.target.value as WebsiteSystemStatusCode)
                  }
                  className="w-full min-h-[44px] px-3 rounded-xl bg-[#081734] border border-sky-300/25 text-sm text-white"
                >
                  <option value="operational">Működik (Zöld)</option>
                  <option value="maintenance">Karbantartás (Sárga)</option>
                  <option value="partial_outage">Részleges kiesés (Piros)</option>
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-sky-200 mb-1.5">
                  Főoldalon megjelenő állapotszöveg *
                </label>
                <input
                  type="text"
                  required
                  maxLength={100}
                  value={statusLabel}
                  onChange={(e) => setStatusLabel(e.target.value)}
                  placeholder="pl. Minden rendszer működik."
                  className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#081734] border border-sky-300/25 text-sm text-white focus:outline-none focus:border-sky-300"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-sky-200 mb-1.5">
                Részletesebb leírás (opcionális)
              </label>
              <textarea
                rows={2}
                maxLength={300}
                value={statusDesc}
                onChange={(e) => setStatusDesc(e.target.value)}
                placeholder="Rövid kiegészítő információ a felhasználóknak..."
                className="w-full p-3.5 rounded-xl bg-[#081734] border border-sky-300/25 text-sm text-white focus:outline-none focus:border-sky-300"
              />
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={saving}
                className="min-h-[44px] px-5 rounded-xl bg-sky-400 hover:bg-sky-300 disabled:opacity-50 text-slate-950 font-extrabold text-sm flex items-center gap-2"
              >
                <Save className="w-4 h-4" />
                <span>{saving ? 'Mentés...' : 'Állapot közzététele'}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* SUB-VIEW 3: HÓVISSZASZÁMLÁLÓ */}
      {activeModule === 'visszaszamlalo' && (
        <div className="rounded-2xl border border-sky-300/25 bg-[#040e21]/90 p-5 sm:p-6 space-y-5 max-w-3xl">
          <div className="flex items-start gap-3">
            <div className="w-11 h-11 rounded-xl border border-sky-300/30 bg-sky-400/15 text-sky-200 flex items-center justify-center shrink-0">
              <Timer className="w-5 h-5" />
            </div>
            <div>
              <h4 className="font-display text-lg font-extrabold text-white">
                HóVisszaszámláló — Újraindítási időzítő
              </h4>
              <p className="text-xs sm:text-sm text-slate-300 mt-0.5">
                Állíts be pontos dátumot és időpontot az újraindításhoz vagy ünnepi eseményhez. A visszaszámláló élőben jelenik meg a főoldalon és karbantartási módban is.
              </p>
            </div>
          </div>

          <div className="p-4 rounded-xl border border-sky-300/20 bg-[#081734]/90 flex items-center justify-between gap-4">
            <div>
              <p className="font-display text-sm font-bold text-white">
                Élő visszaszámláló előnézet
              </p>
              <p className="text-xs text-slate-400">
                {countdownTitle || 'Várható újraindulásig hátralévő idő'}
              </p>
            </div>
            <div className="text-right">
              <p className="font-mono tabular-nums text-xl sm:text-2xl font-extrabold text-sky-200">
                {draftCountdown.valid
                  ? draftCountdown.expired
                    ? '00:00:00 (Lejárt)'
                    : draftCountdown.formatted
                  : '--:--:--'}
              </p>
            </div>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (countdownEnabled && !countdownLocalInput) {
                onNotifyToast('Add meg a cél dátumot és időpontot a visszaszámlálóhoz!');
                return;
              }
              const targetIso = countdownLocalInput
                ? new Date(countdownLocalInput).toISOString()
                : '';
              void commitPatch(
                {
                  countdownEnabled,
                  countdownTitle:
                    countdownTitle.trim() || 'Várható újraindulásig hátralévő idő',
                  countdownTargetIso: targetIso,
                },
                countdownEnabled
                  ? 'HóVisszaszámláló elindítva és közzétéve!'
                  : 'HóVisszaszámláló beállításai mentve (kikapcsolva).'
              );
            }}
            className="space-y-4"
          >
            <label className="flex items-center gap-3 p-3.5 rounded-xl border border-sky-300/20 bg-[#081734]/75 cursor-pointer">
              <input
                type="checkbox"
                checked={countdownEnabled}
                onChange={(e) => setCountdownEnabled(e.target.checked)}
                className="w-5 h-5 rounded accent-sky-400"
              />
              <div>
                <span className="block text-sm font-bold text-white">
                  Visszaszámláló megjelenítése a felhasználóknak
                </span>
                <span className="block text-xs text-slate-400">
                  Bekapcsolva a főoldalon és a karbantartási képernyőn is látható lesz.
                </span>
              </div>
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-sky-200 mb-1.5">
                  Visszaszámláló felirata
                </label>
                <input
                  type="text"
                  maxLength={120}
                  value={countdownTitle}
                  onChange={(e) => setCountdownTitle(e.target.value)}
                  placeholder="pl. Várható újraindulásig hátralévő idő"
                  className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#081734] border border-sky-300/25 text-sm text-white focus:outline-none focus:border-sky-300"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-sky-200 mb-1.5">
                  Újraindítás dátuma és időpontja
                </label>
                <div className="relative">
                  <Clock className="w-4 h-4 text-sky-300 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="datetime-local"
                    value={countdownLocalInput}
                    onChange={(e) => setCountdownLocalInput(e.target.value)}
                    className="w-full min-h-[44px] pl-10 pr-3.5 rounded-xl bg-[#081734] border border-sky-300/25 text-sm text-white font-mono tabular-nums focus:outline-none focus:border-sky-300"
                  />
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div className="flex flex-wrap gap-2">
                {[15, 30, 60].map((mins) => (
                  <button
                    key={mins}
                    type="button"
                    onClick={() => {
                      const future = new Date(Date.now() + mins * 60 * 1000);
                      setCountdownLocalInput(toLocalDateTimeInput(future.toISOString()));
                      setCountdownEnabled(true);
                    }}
                    className="min-h-[38px] px-3 rounded-lg border border-sky-300/25 bg-[#081734] hover:bg-sky-400/15 text-xs font-semibold text-sky-200"
                  >
                    +{mins} perc mostantól
                  </button>
                ))}
              </div>

              <button
                type="submit"
                disabled={saving}
                className="min-h-[44px] px-5 rounded-xl bg-sky-400 hover:bg-sky-300 disabled:opacity-50 text-slate-950 font-extrabold text-sm flex items-center gap-2"
              >
                <Save className="w-4 h-4" />
                <span>{saving ? 'Mentés...' : 'Időzítő mentése'}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* SUB-VIEW 4: HÓKÖZLEMÉNYKÜLDŐ */}
      {activeModule === 'kozlemeny' && (
        <div className="rounded-2xl border border-sky-300/25 bg-[#040e21]/75 p-4 sm:p-6">
          <HoKozlemenyManager
            currentUserProfile={currentUserProfile}
            onNotifyToast={onNotifyToast}
          />
        </div>
      )}

      {/* SUB-VIEW 5: HÓSZÜNET */}
      {activeModule === 'szunet' && (
        <div className="rounded-2xl border border-sky-300/25 bg-[#040e21]/90 p-5 sm:p-6 space-y-5 max-w-3xl">
          <div className="flex items-start gap-3">
            <div className="w-11 h-11 rounded-xl border border-sky-300/30 bg-sky-400/15 text-sky-200 flex items-center justify-center shrink-0">
              <PauseCircle className="w-5 h-5" />
            </div>
            <div>
              <h4 className="font-display text-lg font-extrabold text-white">
                HóSzünet — Egyes funkciók külön szüneteltetése
              </h4>
              <p className="text-xs sm:text-sm text-slate-300 mt-0.5">
                Az egész weboldal leállítása nélkül külön-külön kikapcsolhatod a videófeltöltést, az üzenetküldést vagy a hozzászólásokat. A szabályok kliens- és adatbázis-oldalon is érvénybe lépnek.
              </p>
            </div>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void commitPatch(
                {
                  videoUploadPaused,
                  messagingPaused,
                  commentsPaused,
                  pauseNotice:
                    pauseNotice.trim() ||
                    'Ez a funkció jelenleg átmenetileg szünetel karbantartás miatt.',
                },
                'HóSzünet funkciókorlátozások mentve!'
              );
            }}
            className="space-y-4"
          >
            <div className="space-y-3">
              <label className="flex items-center justify-between gap-4 p-4 rounded-xl border border-sky-300/20 bg-[#081734]/85 cursor-pointer">
                <div className="flex items-center gap-3">
                  <Film className="w-5 h-5 text-sky-300 shrink-0" />
                  <div>
                    <p className="text-sm font-bold text-white">
                      Videófeltöltés szüneteltetése
                    </p>
                    <p className="text-xs text-slate-400">
                      Átmenetileg letiltja az új videók közzétételét a felhasználók számára.
                    </p>
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={videoUploadPaused}
                  onChange={(e) => setVideoUploadPaused(e.target.checked)}
                  className="w-5 h-5 rounded accent-amber-400 shrink-0"
                />
              </label>

              <label className="flex items-center justify-between gap-4 p-4 rounded-xl border border-sky-300/20 bg-[#081734]/85 cursor-pointer">
                <div className="flex items-center gap-3">
                  <MessagesSquare className="w-5 h-5 text-sky-300 shrink-0" />
                  <div>
                    <p className="text-sm font-bold text-white">
                      Üzenetküldés szüneteltetése
                    </p>
                    <p className="text-xs text-slate-400">
                      Szünetelteti az új üzenetek küldését a HóTikTok Messenger csoportjaiban.
                    </p>
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={messagingPaused}
                  onChange={(e) => setMessagingPaused(e.target.checked)}
                  className="w-5 h-5 rounded accent-amber-400 shrink-0"
                />
              </label>

              <label className="flex items-center justify-between gap-4 p-4 rounded-xl border border-sky-300/20 bg-[#081734]/85 cursor-pointer">
                <div className="flex items-center gap-3">
                  <MessageSquareOff className="w-5 h-5 text-sky-300 shrink-0" />
                  <div>
                    <p className="text-sm font-bold text-white">
                      Kommentelés szüneteltetése
                    </p>
                    <p className="text-xs text-slate-400">
                      Szünetelteti az új hozzászólások írását a videók alatt.
                    </p>
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={commentsPaused}
                  onChange={(e) => setCommentsPaused(e.target.checked)}
                  className="w-5 h-5 rounded accent-amber-400 shrink-0"
                />
              </label>
            </div>

            <div>
              <label className="block text-xs font-semibold text-sky-200 mb-1.5">
                Felhasználóknak megjelenő szüneteltetési indoklás
              </label>
              <input
                type="text"
                maxLength={300}
                value={pauseNotice}
                onChange={(e) => setPauseNotice(e.target.value)}
                placeholder="pl. Ez a funkció jelenleg átmenetileg szünetel karbantartás miatt."
                className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#081734] border border-sky-300/25 text-sm text-white focus:outline-none focus:border-sky-300"
              />
            </div>

            <div className="flex items-center justify-between gap-3 pt-1">
              <button
                type="button"
                disabled={saving}
                onClick={() => {
                  setVideoUploadPaused(false);
                  setMessagingPaused(false);
                  setCommentsPaused(false);
                  void commitPatch(
                    {
                      videoUploadPaused: false,
                      messagingPaused: false,
                      commentsPaused: false,
                    },
                    'Minden szüneteltetett funkció visszaállítva!'
                  );
                }}
                className="min-h-[44px] px-4 rounded-xl border border-sky-300/25 text-xs sm:text-sm font-semibold text-sky-200 hover:bg-sky-400/15"
              >
                Összes szünet feloldása
              </button>

              <button
                type="submit"
                disabled={saving}
                className="min-h-[44px] px-5 rounded-xl bg-sky-400 hover:bg-sky-300 disabled:opacity-50 text-slate-950 font-extrabold text-sm flex items-center gap-2"
              >
                <Save className="w-4 h-4" />
                <span>{saving ? 'Mentés...' : 'Korlátozások mentése'}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* SUB-VIEW 6: HÓHIBAJELZŐ */}
      {activeModule === 'hibajelzo' && (
        <div className="rounded-2xl border border-sky-300/25 bg-[#040e21]/90 p-5 sm:p-6 space-y-5 max-w-3xl">
          <div className="flex items-start gap-3">
            <div className="w-11 h-11 rounded-xl border border-sky-300/30 bg-sky-400/15 text-sky-200 flex items-center justify-center shrink-0">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div>
              <h4 className="font-display text-lg font-extrabold text-white">
                HóHibajelző — Hibák és szolgáltatáskiesések bejelentése
              </h4>
              <p className="text-xs sm:text-sm text-slate-300 mt-0.5">
                Tájékoztasd a közösséget az aktuális hibákról vagy szolgáltatáskiesésekről. Aktív állapotban jól látható figyelmeztető sáv jelenik meg a felhasználók számára.
              </p>
            </div>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (incidentActive && !incidentTitle.trim()) {
                onNotifyToast('Adj meg egy címet a hibajelzéshez!');
                return;
              }
              void commitPatch(
                {
                  incidentActive,
                  incidentSeverity,
                  incidentTitle: incidentTitle.trim(),
                  incidentMessage: incidentMessage.trim(),
                },
                incidentActive
                  ? 'HóHibajelző riasztás közzétéve a felhasználóknak!'
                  : 'HóHibajelző mentve és deaktiválva.'
              );
            }}
            className="space-y-4"
          >
            <label className="flex items-center gap-3 p-3.5 rounded-xl border border-sky-300/20 bg-[#081734]/75 cursor-pointer">
              <input
                type="checkbox"
                checked={incidentActive}
                onChange={(e) => setIncidentActive(e.target.checked)}
                className="w-5 h-5 rounded accent-rose-400"
              />
              <div>
                <span className="block text-sm font-bold text-white">
                  Hibajelző értesítés megjelenítése minden felhasználónak
                </span>
                <span className="block text-xs text-slate-400">
                  Bekapcsolva a főoldalon és az alkalmazás felső részén is látszani fog.
                </span>
              </div>
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-sky-200 mb-1.5">
                  Súlyosság
                </label>
                <select
                  value={incidentSeverity}
                  onChange={(e) =>
                    setIncidentSeverity(e.target.value as IncidentSeverity)
                  }
                  className="w-full min-h-[44px] px-3 rounded-xl bg-[#081734] border border-sky-300/25 text-sm text-white"
                >
                  <option value="info">Tájékoztató (Kék)</option>
                  <option value="warning">Figyelmeztetés (Sárga)</option>
                  <option value="critical">Kritikus kiesés (Piros)</option>
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-sky-200 mb-1.5">
                  Hiba vagy kiesés címe
                </label>
                <input
                  type="text"
                  maxLength={120}
                  value={incidentTitle}
                  onChange={(e) => setIncidentTitle(e.target.value)}
                  placeholder="pl. Átmeneti videófeltöltési lassulás"
                  className="w-full min-h-[44px] px-3.5 rounded-xl bg-[#081734] border border-sky-300/25 text-sm text-white focus:outline-none focus:border-sky-300"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-sky-200 mb-1.5">
                Részletes tájékoztatás
              </label>
              <textarea
                rows={3}
                maxLength={600}
                value={incidentMessage}
                onChange={(e) => setIncidentMessage(e.target.value)}
                placeholder="Írd le, mely funkciót érinti a hiba, és mi a várható megoldás..."
                className="w-full p-3.5 rounded-xl bg-[#081734] border border-sky-300/25 text-sm text-white leading-relaxed focus:outline-none focus:border-sky-300"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <button
                type="button"
                disabled={saving}
                onClick={() => {
                  setIncidentActive(false);
                  setIncidentTitle('');
                  setIncidentMessage('');
                  void commitPatch(
                    {
                      incidentActive: false,
                      incidentTitle: '',
                      incidentMessage: '',
                      statusCode: maintEnabled ? 'maintenance' : 'operational',
                      statusLabel: maintEnabled
                        ? 'Karbantartás folyamatban.'
                        : 'Minden rendszer működik.',
                    },
                    'Hibajelzés lezárva, minden rendszer normál üzemben!'
                  );
                }}
                className="min-h-[44px] px-4 rounded-xl border border-emerald-400/35 bg-emerald-500/10 hover:bg-emerald-500/20 text-xs sm:text-sm font-bold text-emerald-200"
              >
                Hiba elhárítva (Riasztás törlése)
              </button>

              <button
                type="submit"
                disabled={saving}
                className="min-h-[44px] px-5 rounded-xl bg-sky-400 hover:bg-sky-300 disabled:opacity-50 text-slate-950 font-extrabold text-sm flex items-center gap-2"
              >
                <Save className="w-4 h-4" />
                <span>{saving ? 'Mentés...' : 'Hibajelzés mentése'}</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
