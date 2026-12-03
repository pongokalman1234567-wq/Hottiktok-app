import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  CheckCircle2,
  Compass,
  Copy,
  Download,
  ExternalLink,
  MoreVertical,
  PlusSquare,
  Share,
  ShieldCheck,
  Smartphone,
  Snowflake,
  Timer,
  Wrench,
} from 'lucide-react';
import { DEFAULT_SYSTEM_CONTROL } from '../data/defaults';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { SystemControlState } from '../types';

export const HOTIKTOK_APP_VERSION = '1.0.0';

interface DownloadPageProps {
  systemControl?: SystemControlState;
  countdownParts?: { valid: boolean; expired: boolean; formatted: string };
  onBackToApp: () => void;
  onNotifyToast: (msg: string) => void;
}

export function DownloadPage({
  systemControl = DEFAULT_SYSTEM_CONTROL,
  countdownParts,
  onBackToApp,
  onNotifyToast,
}: DownloadPageProps) {
  const { isInstallable, isInstalled, isIOS, isAndroid, isSafari, install } = usePWAInstall();
  const [iconImgError, setIconImgError] = useState(false);
  const [androidManualOpen, setAndroidManualOpen] = useState(false);
  const [iosGuideHighlight, setIosGuideHighlight] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);

  const androidCardRef = useRef<HTMLElement | null>(null);
  const iphoneCardRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const prevTitle = document.title;
    document.title = 'HóTikTok letöltése — Hivatalos mobilalkalmazás';
    return () => {
      document.title = prevTitle;
    };
  }, []);

  const originUrl = typeof window !== 'undefined' ? window.location.origin : '';
  const isPrivateDevPreview = /^https?:\/\/ais-dev-/i.test(originUrl);
  const shareableDownloadUrl = originUrl ? `${originUrl}/letoltes` : '/letoltes';

  const handleCopyDownloadLink = async () => {
    try {
      await navigator.clipboard.writeText(shareableDownloadUrl);
      setCopiedUrl(true);
      onNotifyToast('A HóTikTok letöltési webcíme vágólapra másolva!');
      window.setTimeout(() => setCopiedUrl(false), 2500);
    } catch {
      onNotifyToast('Másold ki a fenti webcímet a böngészőből.');
    }
  };

  const handleShareDownloadLink = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: 'HóTikTok letöltése — Ingyenes mobilalkalmazás',
          text: 'Telepítsd a HóTikTok alkalmazást ingyenesen Androidra vagy iPhone-ra!',
          url: shareableDownloadUrl,
        });
        return;
      } catch {
        // user dismissed share sheet
      }
    }
    await handleCopyDownloadLink();
  };

  const triggerDownloadAction = async () => {
    if (isInstalled) {
      onNotifyToast('A HóTikTok már telepítve van alkalmazásként!');
      return;
    }

    if (isInstallable) {
      const ok = await install();
      if (ok) {
        onNotifyToast('Sikeres telepítés! A HóTikTok ikon hamarosan megjelenik a kezdőképernyődön.');
      } else {
        setAndroidManualOpen(true);
      }
      return;
    }

    if (isIOS) {
      setIosGuideHighlight(true);
      iphoneCardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      onNotifyToast('iPhone-on kövesd a Safari → Megosztás → Hozzáadás a Főképernyőhöz lépéseket!');
      return;
    }

    setAndroidManualOpen(true);
    androidCardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    onNotifyToast('Kövesd a lent megjelenő Android telepítési lépéseket a Chrome menüből!');
  };

  const showMaintenanceNotice =
    systemControl.maintenanceEnabled ||
    systemControl.statusCode !== 'operational' ||
    (systemControl.incidentActive && Boolean(systemControl.incidentTitle));

  return (
    <div className="min-h-screen bg-[radial-gradient(ellipse_at_top,_#103166_0%,_#06132b_48%,_#040c1a_100%)] text-slate-100">
      {/* Compact Sticky Top Bar */}
      <header className="sticky top-0 z-30 h-14 sm:h-16 bg-[#040e21]/90 backdrop-blur-xl border-b border-sky-300/15">
        <div className="max-w-6xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={onBackToApp}
            className="flex items-center gap-2 font-display text-lg font-extrabold tracking-tight text-white whitespace-nowrap shrink-0"
          >
            <Snowflake className="w-5 h-5 text-sky-300" />
            <span>HóTikTok</span>
          </button>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => void handleShareDownloadLink()}
              className="min-h-[40px] px-3.5 rounded-xl border border-sky-300/25 bg-[#081734]/80 hover:bg-sky-400/15 text-xs font-semibold text-sky-200 flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
            >
              <Share className="w-4 h-4" />
              <span className="hidden sm:inline">Link megosztása</span>
            </button>
            <button
              type="button"
              onClick={onBackToApp}
              className="min-h-[40px] px-4 rounded-xl bg-sky-400 hover:bg-sky-300 text-slate-950 font-bold text-xs sm:text-sm flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>HóTikTok megnyitása</span>
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-8 sm:py-12 pb-24 space-y-8">
        {/* Maintenance / Website Status Notice (Always accessible on /letoltes even during maintenance) */}
        {showMaintenanceNotice ? (
          <section
            aria-label="Karbantartási és rendszerállapot-tájékoztató"
            className={`rounded-3xl border p-5 sm:p-6 space-y-4 ${
              systemControl.maintenanceEnabled || systemControl.statusCode === 'partial_outage'
                ? 'border-amber-300/40 bg-[#0b1b3a]/95'
                : 'border-sky-300/30 bg-[#081734]/90'
            }`}
          >
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
              <div className="flex items-start gap-3.5">
                <div className="w-11 h-11 rounded-2xl bg-amber-400/15 border border-amber-300/35 text-amber-300 flex items-center justify-center shrink-0">
                  {systemControl.maintenanceEnabled || systemControl.statusCode === 'maintenance' ? (
                    <Wrench className="w-5 h-5" />
                  ) : (
                    <AlertTriangle className="w-5 h-5" />
                  )}
                </div>
                <div className="space-y-1.5">
                  <p className="text-xs font-bold text-amber-300">
                    Rendszerállapot: {systemControl.statusLabel}
                  </p>
                  <h2 className="font-display text-lg sm:text-xl font-extrabold text-white">
                    {systemControl.maintenanceEnabled
                      ? systemControl.maintenanceTitle || 'Karbantartás folyamatban'
                      : systemControl.incidentTitle || systemControl.statusLabel}
                  </h2>
                  <p className="text-sm text-slate-200 leading-relaxed">
                    {systemControl.maintenanceEnabled
                      ? systemControl.maintenanceMessage ||
                        'A HóTikTok jelenleg tervezett karbantartás alatt áll. Hamarosan visszatérünk!'
                      : systemControl.incidentMessage || systemControl.statusDescription}
                  </p>
                  <p className="text-xs text-sky-200/90 pt-0.5">
                    A letöltési oldal karbantartás alatt is elérhető: az alkalmazást most is telepítheted a telefonodra, a karbantartás befejeztével pedig azonnal használhatod.
                  </p>
                </div>
              </div>

              {systemControl.countdownEnabled && countdownParts?.valid && (
                <div className="rounded-2xl border border-sky-300/25 bg-[#040e21]/90 px-4 py-3 text-left sm:text-right shrink-0 space-y-0.5">
                  <p className="text-[11px] text-sky-300 font-semibold flex items-center sm:justify-end gap-1.5">
                    <Timer className="w-3.5 h-3.5" />
                    <span>{systemControl.countdownTitle || 'Várható újraindulás'}</span>
                  </p>
                  <p className="font-mono tabular-nums text-lg sm:text-xl font-extrabold text-white">
                    {countdownParts.expired ? 'Hamarosan indulunk!' : countdownParts.formatted}
                  </p>
                </div>
              )}
            </div>
          </section>
        ) : (
          <div className="rounded-2xl border border-sky-300/20 bg-[#081734]/80 px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-300">
            <span className="flex items-center gap-2 font-medium text-emerald-300">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>Weboldal állapota: {systemControl.statusLabel || 'Minden rendszer működik'}</span>
            </span>
            <span className="font-mono tabular-nums text-sky-300 font-semibold">
              Legújabb verzió: v{HOTIKTOK_APP_VERSION}
            </span>
          </div>
        )}

        {/* Hero Card: Logo, App Icon, Intro & Primary "Alkalmazás letöltése" CTA */}
        <section className="rounded-3xl border border-sky-300/20 bg-[#081734]/90 p-6 sm:p-10 shadow-2xl">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-4 flex flex-col items-center text-center space-y-4">
              <div className="relative w-36 h-36 sm:w-44 sm:h-44 rounded-[2rem] overflow-hidden border-2 border-sky-300/40 bg-[#031024] shadow-[0_20px_60px_rgba(56,189,248,0.28)]">
                {!iconImgError ? (
                  <img
                    src="/pwa-512x512.png"
                    alt="HóTikTok alkalmazás ikonja"
                    referrerPolicy="no-referrer"
                    onError={() => setIconImgError(true)}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-[#0f3469] to-[#031024]">
                    <Snowflake className="w-16 h-16 text-sky-200" />
                  </div>
                )}
              </div>
              <div className="text-xs text-slate-300">
                <span className="font-bold text-white">HóTikTok</span>
                <span aria-hidden="true"> · </span>
                <span className="font-mono tabular-nums text-sky-300">
                  Legújabb verzió: v{HOTIKTOK_APP_VERSION}
                </span>
              </div>
            </div>

            <div className="lg:col-span-8 space-y-5">
              <div className="space-y-2.5">
                <p className="text-xs font-semibold tracking-wide text-sky-300">
                  Hivatalos, ingyenes mobilalkalmazás Androidra és iPhone-ra
                </p>
                <h1
                  style={{ textWrap: 'balance' }}
                  className="font-display text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight text-white leading-tight"
                >
                  HóTikTok letöltése
                </h1>
                <p className="text-sm sm:text-base text-slate-300 leading-relaxed max-w-2xl">
                  A HóTikTok a magyar karácsonyi és téli közösségi videómegosztó alkalmazás: nézz és tölts fel rövid videókat, indíts valós idejű HóÉlő közvetítéseket, beszélgess barátaiddal, teljesíts ünnepi kihívásokat és gyűjts HóCoint — mindezt önálló mobilalkalmazásként, App Store és Google Play díjak nélkül.
                </p>
              </div>

              {isInstalled && (
                <div className="rounded-2xl border border-emerald-400/35 bg-emerald-500/10 p-4 flex items-center gap-3 text-sm text-emerald-200 font-semibold">
                  <CheckCircle2 className="w-5 h-5 text-emerald-300 shrink-0" />
                  <span>
                    A HóTikTok jelenleg önálló telepített alkalmazásként fut ezen az eszközön!
                  </span>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => void triggerDownloadAction()}
                  className="min-h-[48px] px-7 rounded-xl bg-sky-400 hover:bg-sky-300 text-slate-950 font-extrabold text-sm sm:text-base flex items-center justify-center gap-2 shadow-lg transition-colors"
                >
                  <Download className="w-4 h-4 shrink-0" />
                  <span>Alkalmazás letöltése</span>
                </button>

                <button
                  type="button"
                  onClick={onBackToApp}
                  className="min-h-[48px] px-5 rounded-xl border border-sky-300/30 bg-[#040e21]/80 hover:bg-sky-400/15 text-sky-100 font-bold text-sm flex items-center justify-center gap-2 transition-colors"
                >
                  <ExternalLink className="w-4 h-4 text-sky-300 shrink-0" />
                  <span>Megnyitás a böngészőben</span>
                </button>
              </div>

              {/* Shareable Download Link Bar */}
              <div
                className={`rounded-2xl border p-3.5 sm:p-4 space-y-2.5 ${
                  isPrivateDevPreview
                    ? 'border-amber-300/40 bg-[#0b1936]/95'
                    : 'border-sky-300/20 bg-[#040e21]/90'
                }`}
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p
                      className={`text-xs mb-0.5 font-semibold ${
                        isPrivateDevPreview ? 'text-amber-300' : 'text-slate-400'
                      }`}
                    >
                      {isPrivateDevPreview
                        ? 'Privát fejlesztői előnézeti cím (másnál 403-as hibát ad!)'
                        : 'Egyetlen megosztható HóTikTok letöltési link'}
                    </p>
                    <p className="font-mono text-xs sm:text-sm text-sky-200 truncate">
                      {shareableDownloadUrl}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => void handleCopyDownloadLink()}
                      className="min-h-[42px] px-4 rounded-xl border border-sky-300/25 bg-[#081734] hover:bg-sky-400/15 text-xs font-bold text-sky-100 flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
                    >
                      {copiedUrl ? <Check className="w-4 h-4 text-emerald-300" /> : <Copy className="w-4 h-4 text-sky-300" />}
                      <span>{copiedUrl ? 'Másolva!' : 'Link másolása'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleShareDownloadLink()}
                      className="min-h-[42px] px-3.5 rounded-xl border border-sky-300/25 bg-[#081734] hover:bg-sky-400/15 text-xs font-bold text-sky-100 flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
                    >
                      <Share className="w-4 h-4 text-sky-300" />
                      <span>Megosztás</span>
                    </button>
                  </div>
                </div>
                {isPrivateDevPreview && (
                  <p className="text-xs text-amber-100/90 leading-relaxed">
                    Mások csak a publikálás után kapott nyilvános címen tudják megnyitni: kattints felül a{' '}
                    <strong>Deploy app</strong> (Cloud Run · nyilvános hozzáférés) vagy a{' '}
                    <strong>Share App</strong> gombra, majd az új nyilvános cím végére írd oda a{' '}
                    <span className="font-mono text-sky-200">/letoltes</span> részt.
                  </p>
                )}
              </div>
            </div>
          </div>
        </section>

        {/* Platform Install Guides: Android + iPhone (2 balanced columns) */}
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
          {/* Android Card */}
          <article
            id="android-install-guide"
            ref={androidCardRef}
            className="rounded-3xl border border-sky-300/20 bg-[#081734]/90 p-6 sm:p-8 flex flex-col justify-between space-y-6"
          >
            <div className="space-y-4">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-xs font-semibold text-emerald-300">
                    Chrome · Edge · Samsung Internet
                  </p>
                  <h2 className="font-display text-2xl font-extrabold text-white mt-0.5">
                    Android telepítési lehetőség
                  </h2>
                </div>
                <div className="w-11 h-11 rounded-2xl bg-emerald-400/15 border border-emerald-300/30 flex items-center justify-center text-emerald-300 shrink-0">
                  <Smartphone className="w-5 h-5" />
                </div>
              </div>

              <p className="text-sm text-slate-300 leading-relaxed">
                Android készüléken a HóTikTok valódi PWA mobilalkalmazásként települ a kezdőképernyőre és az alkalmazáslistába, saját kék-ezüst hópelyhes ikonnal és önálló ablakkal.
              </p>

              <ol className="space-y-3 text-sm text-slate-200">
                <li className="flex items-start gap-3">
                  <span className="w-6 h-6 rounded-lg bg-sky-400/15 border border-sky-300/25 text-sky-200 font-mono text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                    1
                  </span>
                  <span>
                    Nyisd meg ezt a megosztható linket Android telefonodon a <strong>Google Chrome</strong> böngészőben.
                  </span>
                </li>
                <li className="flex items-start gap-3">
                  <span className="w-6 h-6 rounded-lg bg-sky-400/15 border border-sky-300/25 text-sky-200 font-mono text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                    2
                  </span>
                  <span>
                    Koppints az <strong>„Alkalmazás letöltése”</strong> vagy a lenti <strong>„Telepítés Androidra”</strong> gombra — támogatott böngészőben azonnal elindul a telepítés.
                  </span>
                </li>
                <li className="flex items-start gap-3">
                  <span className="w-6 h-6 rounded-lg bg-sky-400/15 border border-sky-300/25 text-sky-200 font-mono text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                    3
                  </span>
                  <span className="flex items-center gap-1 flex-wrap">
                    Ha a böngésző nem jeleníti meg automatikusan az ablakot, koppints a jobb felső{' '}
                    <MoreVertical className="w-4 h-4 text-sky-300 inline" /> menüre →{' '}
                    <strong>„Alkalmazás telepítése”</strong> vagy{' '}
                    <strong>„Hozzáadás a kezdőképernyőhöz”</strong>.
                  </span>
                </li>
              </ol>

              {androidManualOpen && !isInstallable && !isInstalled && (
                <div className="rounded-2xl border border-sky-300/30 bg-[#040e21] p-4 text-xs text-sky-100 leading-relaxed space-y-1.5">
                  <p className="font-bold text-sky-300">
                    Kézi telepítés ({isAndroid ? 'Android eszköz érzékelve' : 'Asztali vagy beágyazott nézet'}):
                  </p>
                  <p>
                    Ha beágyazott előnézetből vagy alkalmazáson belüli böngészőből (pl. Messenger) nyitottad meg az oldalt, másold ki a linket és nyisd meg közvetlenül Google Chrome-ban, majd válaszd a menüből az <strong>Alkalmazás telepítése</strong> opciót.
                  </p>
                </div>
              )}
            </div>

            <div className="pt-2">
              <button
                type="button"
                onClick={() => void triggerDownloadAction()}
                className="w-full min-h-[48px] px-5 rounded-xl bg-sky-400 hover:bg-sky-300 text-slate-950 font-extrabold text-sm flex items-center justify-center gap-2 transition-colors"
              >
                <Download className="w-4 h-4" />
                <span>
                  {isInstalled
                    ? 'Telepítve Androidra'
                    : isInstallable
                    ? 'Telepítés Androidra (PWA)'
                    : 'Telepítés Androidra'}
                </span>
              </button>
            </div>
          </article>

          {/* iPhone / iOS Safari Card */}
          <article
            id="iphone-safari-guide"
            ref={iphoneCardRef}
            className={`rounded-3xl border bg-[#081734]/90 p-6 sm:p-8 flex flex-col justify-between space-y-6 transition-colors ${
              iosGuideHighlight ? 'border-sky-300/70' : 'border-sky-300/20'
            }`}
          >
            <div className="space-y-4">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-xs font-semibold text-sky-300">
                    Apple Safari · iPhone és iPad
                  </p>
                  <h2 className="font-display text-2xl font-extrabold text-white mt-0.5">
                    iPhone telepítési útmutató
                  </h2>
                </div>
                <div className="w-11 h-11 rounded-2xl bg-sky-400/15 border border-sky-300/30 flex items-center justify-center text-sky-300 shrink-0">
                  <Compass className="w-5 h-5" />
                </div>
              </div>

              <p className="text-sm text-slate-300 leading-relaxed">
                iPhone készüléken az Apple Safari böngésző segítségével adhatod hozzá a HóTikTokot a Főképernyőhöz — így önálló ikonnal, teljes képernyős alkalmazásablakban indul el.
              </p>

              <ol className="space-y-3 text-sm text-slate-200">
                <li className="flex items-start gap-3">
                  <span className="w-6 h-6 rounded-lg bg-sky-400/15 border border-sky-300/25 text-sky-200 font-mono text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                    1
                  </span>
                  <span>
                    Nyisd meg a linket az <strong>Apple Safari</strong> böngészőben iPhone-odon.
                    {isIOS && !isSafari && (
                      <span className="block text-xs text-amber-200 mt-0.5">
                        Úgy látjuk, jelenleg nem Safariban vagy — másold ki a linket és nyisd meg Safariban!
                      </span>
                    )}
                  </span>
                </li>
                <li className="flex items-start gap-3">
                  <span className="w-6 h-6 rounded-lg bg-sky-400/15 border border-sky-300/25 text-sky-200 font-mono text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                    2
                  </span>
                  <span className="flex items-center gap-1.5 flex-wrap">
                    Koppints a Safari alsó eszközsávján a{' '}
                    <Share className="w-4 h-4 text-sky-300 inline" />{' '}
                    <strong>Megosztás</strong> gombra.
                  </span>
                </li>
                <li className="flex items-start gap-3">
                  <span className="w-6 h-6 rounded-lg bg-sky-400/15 border border-sky-300/25 text-sky-200 font-mono text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                    3
                  </span>
                  <span className="flex items-center gap-1.5 flex-wrap">
                    Görgess lejjebb, és válaszd a{' '}
                    <PlusSquare className="w-4 h-4 text-sky-300 inline" />{' '}
                    <strong>Hozzáadás a Főképernyőhöz</strong> menüpontot.
                  </span>
                </li>
                <li className="flex items-start gap-3">
                  <span className="w-6 h-6 rounded-lg bg-sky-400/15 border border-sky-300/25 text-sky-200 font-mono text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                    4
                  </span>
                  <span>
                    Koppints a jobb felső <strong>„Hozzáadás”</strong> gombra, és indítsd el a HóTikTokot közvetlenül a Főképernyőről!
                  </span>
                </li>
              </ol>
            </div>

            <div className="pt-2 flex flex-col sm:flex-row gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setIosGuideHighlight(true);
                  onNotifyToast('Safari → Megosztás → Hozzáadás a Főképernyőhöz');
                }}
                className="flex-1 min-h-[48px] px-5 rounded-xl border border-sky-300/35 bg-sky-400/15 hover:bg-sky-400/25 text-sky-100 font-bold text-sm flex items-center justify-center gap-2 transition-colors"
              >
                <Share className="w-4 h-4 text-sky-300" />
                <span>Safari → Megosztás → Főképernyő</span>
              </button>
              <button
                type="button"
                onClick={() => void handleCopyDownloadLink()}
                className="min-h-[48px] px-4 rounded-xl border border-sky-300/25 bg-[#040e21] hover:bg-sky-400/10 text-xs font-semibold text-slate-200 flex items-center justify-center gap-1.5 transition-colors"
              >
                <Copy className="w-4 h-4 text-sky-300" />
                <span>Link Safarihoz</span>
              </button>
            </div>
          </article>
        </section>

        {/* Download Information & Latest Version */}
        <section className="rounded-3xl border border-sky-300/20 bg-[#081734]/90 p-6 sm:p-8 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-sky-300/15 pb-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-sky-400/15 border border-sky-300/30 flex items-center justify-center text-sky-300 shrink-0">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <div>
                <h2 className="font-display text-xl font-extrabold text-white">
                  Letöltési információk és legújabb verzió
                </h2>
                <p className="text-xs text-slate-400">
                  Műszaki adatok · Ingyenes PWA telepítés
                </p>
              </div>
            </div>
            <span className="font-mono tabular-nums text-sm font-bold text-sky-300">
              Legújabb verzió: v{HOTIKTOK_APP_VERSION}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div className="rounded-2xl bg-[#040e21]/90 border border-sky-300/15 p-4 space-y-1">
              <p className="text-xs text-slate-400">Alkalmazás neve</p>
              <p className="text-sm font-bold text-white">HóTikTok</p>
            </div>
            <div className="rounded-2xl bg-[#040e21]/90 border border-sky-300/15 p-4 space-y-1">
              <p className="text-xs text-slate-400">Legújabb verzió</p>
              <p className="font-mono tabular-nums text-sm font-bold text-sky-300">
                v{HOTIKTOK_APP_VERSION} (Automatikus frissítés)
              </p>
            </div>
            <div className="rounded-2xl bg-[#040e21]/90 border border-sky-300/15 p-4 space-y-1">
              <p className="text-xs text-slate-400">Támogatott platformok</p>
              <p className="text-sm font-bold text-white">Android, iPhone (iOS), Asztali böngésző</p>
            </div>
            <div className="rounded-2xl bg-[#040e21]/90 border border-sky-300/15 p-4 space-y-1">
              <p className="text-xs text-slate-400">Megjelenítési mód</p>
              <p className="text-sm font-bold text-white">Önálló alkalmazásablak (Standalone)</p>
            </div>
            <div className="rounded-2xl bg-[#040e21]/90 border border-sky-300/15 p-4 space-y-1">
              <p className="text-xs text-slate-400">Használati díj</p>
              <p className="text-sm font-bold text-emerald-300">100% Ingyenes (App Store díj nélkül)</p>
            </div>
            <div className="rounded-2xl bg-[#040e21]/90 border border-sky-300/15 p-4 space-y-1">
              <p className="text-xs text-slate-400">Megosztható letöltési link</p>
              <p className="font-mono text-xs text-sky-200 truncate">{shareableDownloadUrl}</p>
            </div>
          </div>
        </section>
      </main>

      <footer className="py-5 text-center text-xs text-slate-400 border-t border-sky-300/10">
        HóTikTok · Boldog karácsonyt! · Készítette: Krisztofer
      </footer>
    </div>
  );
}

