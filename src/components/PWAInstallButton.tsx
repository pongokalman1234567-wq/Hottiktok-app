import { useState } from 'react';
import { Download, PlusSquare, Share, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  onOpenDownloadPage: () => void;
  onNotifyToast?: (msg: string) => void;
  compact?: boolean;
}

export function PWAInstallButton({
  onOpenDownloadPage,
  onNotifyToast,
  compact = false,
}: PWAInstallButtonProps) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      const accepted = await install();
      if (accepted) {
        onNotifyToast?.('A HóTikTok alkalmazás telepítése elindult!');
      }
      return;
    }
    if (isIOS) {
      setShowIOSGuide(true);
      return;
    }
    onOpenDownloadPage();
  };

  return (
    <>
      <button
        type="button"
        onClick={() => void handleClick()}
        aria-label="HóTikTok alkalmazás telepítése vagy letöltési oldal"
        className={`min-h-[40px] rounded-xl border border-sky-300/35 bg-sky-400/15 hover:bg-sky-400/25 text-sky-100 font-bold text-xs flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
          compact ? 'px-2.5' : 'px-3'
        }`}
      >
        <Download className="w-4 h-4 text-sky-300 shrink-0" />
        <span className={compact ? 'hidden xl:inline' : ''}>
          {isInstallable ? 'Telepítés' : 'Alkalmazás'}
        </span>
      </button>

      {showIOSGuide && (
        <div
          className="fixed inset-0 z-[90] flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="ios-install-modal-title"
        >
          <div className="w-full max-w-md rounded-3xl border border-sky-300/30 bg-[#071630] p-6 shadow-2xl space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <img
                  src="/apple-touch-icon.png"
                  alt="HóTikTok alkalmazásikon"
                  className="w-12 h-12 rounded-2xl border border-sky-300/30 object-cover shrink-0"
                />
                <div>
                  <h3
                    id="ios-install-modal-title"
                    className="font-display text-lg font-extrabold text-white"
                  >
                    HóTikTok telepítése iPhone-ra
                  </h3>
                  <p className="text-xs text-sky-300">Safari · Ingyenes PWA alkalmazás</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                aria-label="Bezárás"
                className="min-w-[40px] min-h-[40px] rounded-xl border border-sky-300/20 text-slate-300 hover:text-white flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <ol className="space-y-3 text-sm text-slate-200">
              <li className="flex items-start gap-3 rounded-2xl bg-[#040e21] border border-sky-300/15 p-3">
                <span className="w-6 h-6 rounded-lg bg-sky-400/20 text-sky-200 font-mono text-xs font-bold flex items-center justify-center shrink-0">
                  1
                </span>
                <span>
                  Nyisd meg a HóTikTok oldalt az <strong>Apple Safari</strong> böngészőben.
                </span>
              </li>
              <li className="flex items-start gap-3 rounded-2xl bg-[#040e21] border border-sky-300/15 p-3">
                <span className="w-6 h-6 rounded-lg bg-sky-400/20 text-sky-200 font-mono text-xs font-bold flex items-center justify-center shrink-0">
                  2
                </span>
                <span className="flex items-center gap-1.5 flex-wrap">
                  Koppints a Safari eszközsávján a <Share className="w-4 h-4 text-sky-300 inline" />{' '}
                  <strong>Megosztás</strong> ikonra.
                </span>
              </li>
              <li className="flex items-start gap-3 rounded-2xl bg-[#040e21] border border-sky-300/15 p-3">
                <span className="w-6 h-6 rounded-lg bg-sky-400/20 text-sky-200 font-mono text-xs font-bold flex items-center justify-center shrink-0">
                  3
                </span>
                <span className="flex items-center gap-1.5 flex-wrap">
                  Görgess le, és válaszd a <PlusSquare className="w-4 h-4 text-sky-300 inline" />{' '}
                  <strong>Hozzáadás a Főképernyőhöz</strong> menüpontot.
                </span>
              </li>
            </ol>

            <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => {
                  setShowIOSGuide(false);
                  onOpenDownloadPage();
                }}
                className="flex-1 min-h-[44px] px-4 rounded-xl bg-sky-400 hover:bg-sky-300 text-slate-950 font-bold text-xs flex items-center justify-center gap-1.5"
              >
                <Smartphone className="w-4 h-4" />
                <span>Letöltési oldal megnyitása</span>
              </button>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="min-h-[44px] px-4 rounded-xl border border-sky-300/25 text-slate-200 hover:bg-sky-400/10 text-xs font-semibold"
              >
                Bezárás
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
