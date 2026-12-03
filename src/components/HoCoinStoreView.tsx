import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  CheckCircle2,
  Coins,
  Gift,
  History,
  Lock,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  X,
} from 'lucide-react';
import { purchaseHoCoinPackage } from '../services/hotiktokService';
import {
  HoCoinPackage,
  HoCoinSetting,
  HoCoinTransaction,
  HoCoinWallet,
  PublicProfile,
} from '../types';

interface HoCoinStoreViewProps {
  currentUserProfile: PublicProfile | null;
  wallet: HoCoinWallet | null;
  packages: HoCoinPackage[];
  transactions: HoCoinTransaction[];
  settings: HoCoinSetting;
  isServerVerifiedOwner: boolean;
  onOpenOwnerCenter: () => void;
  onOpenAuth: () => void;
  onNotifyToast: (msg: string) => void;
}

function formatDateHu(ts: unknown): string {
  if (!ts) return 'Most';
  let ms = 0;
  if (typeof ts === 'number') ms = ts;
  else if (typeof ts === 'object' && ts !== null) {
    const t = ts as { seconds?: number; toMillis?: () => number };
    if (typeof t.toMillis === 'function') ms = t.toMillis();
    else if (typeof t.seconds === 'number') ms = t.seconds * 1000;
  }
  if (!ms) return 'Most';
  return new Date(ms).toLocaleString('hu-HU', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function getTxLabel(type: HoCoinTransaction['type']): string {
  if (type === 'purchase') return 'Csomagvásárlás';
  if (type === 'gift') return 'Ajándék HóCoin';
  if (type === 'admin_add') return 'Jóváírás';
  if (type === 'admin_deduct') return 'Levonás';
  return 'Visszatérítés';
}

export function HoCoinStoreView({
  currentUserProfile,
  wallet,
  packages,
  transactions,
  settings,
  isServerVerifiedOwner,
  onOpenOwnerCenter,
  onOpenAuth,
  onNotifyToast,
}: HoCoinStoreViewProps) {
  const [confirmPkg, setConfirmPkg] = useState<HoCoinPackage | null>(null);
  const [buying, setBuying] = useState(false);

  const activePackages = useMemo(() => {
    return [...packages]
      .filter((p) => p.isActive)
      .sort((a, b) => a.order - b.order);
  }, [packages]);

  const sortedTransactions = useMemo(() => {
    return [...transactions].sort((a, b) => {
      const aSec = (a.createdAt as { seconds?: number } | undefined)?.seconds || 0;
      const bSec = (b.createdAt as { seconds?: number } | undefined)?.seconds || 0;
      return bSec - aSec;
    });
  }, [transactions]);

  const balance = wallet?.balance ?? 0;

  const handleConfirmPurchase = async () => {
    if (!currentUserProfile || !confirmPkg) return;
    if (!settings.isEnabled) {
      onNotifyToast(settings.disabledMessage || 'A HóCoin rendszer jelenleg szünetel.');
      setConfirmPkg(null);
      return;
    }
    setBuying(true);
    try {
      await purchaseHoCoinPackage({
        profile: currentUserProfile,
        pkg: confirmPkg,
        currentWallet: wallet,
      });
      const total = confirmPkg.coinsAmount + confirmPkg.bonusCoins;
      onNotifyToast(`Sikeres vásárlás! +${total.toLocaleString('hu-HU')} HóCoin jóváírva.`);
      setConfirmPkg(null);
    } catch (err) {
      onNotifyToast(err instanceof Error ? err.message : 'A vásárlás sikertelen volt.');
    } finally {
      setBuying(false);
    }
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-5 pb-24 sm:pb-10 space-y-6">
      {/* Header Banner */}
      <div className="rounded-3xl border border-sky-200/25 bg-gradient-to-br from-[#0c2654]/95 via-[#081a3d]/95 to-[#051126]/95 p-6 sm:p-8 shadow-2xl">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 text-xs font-bold text-amber-300 uppercase tracking-wider">
              <Coins className="w-4 h-4" />
              <span>HóTikTok Ünnepi Valuta</span>
            </div>
            <h1 className="font-display text-2xl sm:text-4xl font-extrabold text-transparent bg-clip-text bg-gradient-to-r from-white via-sky-100 to-amber-200">
              HóCoin Áruház és Egyenleg
            </h1>
            <p className="text-xs sm:text-sm text-slate-300 max-w-2xl">
              Kövesd nyomon a saját HóCoin egyenlegedet, szerezz ünnepi Coin-csomagokat, és tekintsd meg a saját vásárlási előzményeidet!
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 shrink-0">
            {currentUserProfile ? (
              <div className="rounded-2xl border border-amber-300/35 bg-[#040e21]/90 px-5 py-3.5 min-w-[210px]">
                <p className="text-[11px] font-semibold text-sky-200/80">Saját HóCoin egyenleged</p>
                <div className="flex items-baseline gap-2 mt-0.5">
                  <span className="font-display text-3xl font-extrabold font-mono tabular-nums text-amber-300">
                    {balance.toLocaleString('hu-HU')}
                  </span>
                  <span className="text-xs font-bold text-amber-200/85">HóCoin</span>
                </div>
                <p className="text-[11px] text-slate-400 mt-1 tabular-nums">
                  Vásárolt: {(wallet?.totalPurchased ?? 0).toLocaleString('hu-HU')} · Ajándék:{' '}
                  {(wallet?.totalGifted ?? 0).toLocaleString('hu-HU')}
                </p>
              </div>
            ) : (
              <button
                type="button"
                onClick={onOpenAuth}
                className="min-h-[48px] px-6 rounded-xl bg-gradient-to-r from-sky-300 to-slate-200 text-slate-950 font-bold text-sm shadow-lg"
              >
                Jelentkezz be a HóCoin fiókhoz
              </button>
            )}

            {/* Rendered strictly ONLY when verified server-side as website owner */}
            {isServerVerifiedOwner && (
              <button
                type="button"
                onClick={onOpenOwnerCenter}
                className="min-h-[48px] px-4 rounded-2xl border border-amber-300/45 bg-amber-400/15 hover:bg-amber-400/25 text-amber-200 font-bold text-xs flex items-center justify-center gap-2 transition-colors"
              >
                <ShieldCheck className="w-4 h-4 text-amber-300" />
                <span>Tulajdonosi HóCoin Központ</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* System Temporarily Disabled Banner */}
      {!settings.isEnabled && (
        <div className="rounded-2xl border border-amber-300/40 bg-amber-500/15 p-5 flex items-start gap-3.5">
          <AlertTriangle className="w-5 h-5 text-amber-300 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <h2 className="font-display text-base font-bold text-amber-100">
              A HóCoin rendszer átmenetileg szünetel
            </h2>
            <p className="text-xs sm:text-sm text-amber-200/90">
              {settings.disabledMessage ||
                'A tulajdonos ideiglenesen szüneteltette az új Coin-vásárlásokat. Saját egyenlegedet és korábbi előzményeidet továbbra is láthatod.'}
            </p>
          </div>
        </div>
      )}

      {/* Store Packages Grid */}
      <section className="space-y-4">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-display text-lg sm:text-xl font-extrabold text-white flex items-center gap-2">
            <ShoppingBag className="w-5 h-5 text-sky-300" />
            <span>HóCoin Csomagok</span>
          </h2>
          <span className="text-xs text-slate-400">{activePackages.length} elérhető csomag</span>
        </div>

        {activePackages.length === 0 ? (
          <div className="rounded-2xl border border-sky-200/20 bg-[#081734]/85 p-10 text-center space-y-2">
            <Coins className="w-8 h-8 text-sky-300/70 mx-auto" />
            <p className="text-sm font-semibold text-white">
              Jelenleg nincs aktív Coin-csomag az áruházban
            </p>
            <p className="text-xs text-slate-400">Nézz vissza hamarosan az új téli csomagokért!</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {activePackages.map((pkg) => {
              const totalCoins = pkg.coinsAmount + pkg.bonusCoins;
              return (
                <div
                  key={pkg.id}
                  className="rounded-2xl border border-sky-200/20 bg-gradient-to-b from-[#0b234d]/95 to-[#071530]/95 p-5 flex flex-col justify-between gap-4 shadow-xl hover:border-sky-300/50 transition-all"
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="w-11 h-11 rounded-xl bg-amber-400/15 border border-amber-300/35 flex items-center justify-center shrink-0">
                        <Coins className="w-6 h-6 text-amber-300" />
                      </div>
                      {pkg.badgeText && (
                        <span className="px-2.5 py-1 rounded-lg bg-sky-300/20 border border-sky-200/30 text-[11px] font-bold text-sky-100">
                          {pkg.badgeText}
                        </span>
                      )}
                    </div>

                    <div>
                      <h3 className="font-display text-base font-extrabold text-white">
                        {pkg.name}
                      </h3>
                      {pkg.description && (
                        <p className="text-xs text-slate-300 mt-1 leading-relaxed">
                          {pkg.description}
                        </p>
                      )}
                    </div>

                    <div className="rounded-xl bg-[#040e21]/85 border border-sky-200/15 p-3 space-y-1">
                      <p className="font-display text-2xl font-extrabold font-mono tabular-nums text-amber-300">
                        {totalCoins.toLocaleString('hu-HU')} <span className="text-xs text-amber-200">HóCoin</span>
                      </p>
                      {pkg.bonusCoins > 0 && (
                        <p className="text-[11px] text-emerald-300 font-semibold flex items-center gap-1">
                          <Sparkles className="w-3.5 h-3.5" />
                          <span>
                            {pkg.coinsAmount.toLocaleString('hu-HU')} +{' '}
                            {pkg.bonusCoins.toLocaleString('hu-HU')} bónusz
                          </span>
                        </p>
                      )}
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={!settings.isEnabled}
                    onClick={() => {
                      if (!currentUserProfile) {
                        onOpenAuth();
                        return;
                      }
                      setConfirmPkg(pkg);
                    }}
                    className="w-full min-h-[44px] rounded-xl bg-gradient-to-r from-sky-300 to-slate-200 hover:from-sky-200 hover:to-white text-slate-950 font-extrabold text-sm disabled:opacity-40 disabled:cursor-not-allowed transition-all"
                  >
                    {!settings.isEnabled
                      ? 'Szünetel'
                      : `${pkg.priceHuf.toLocaleString('hu-HU')} Ft · Vásárlás`}
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Own Purchase & Coin History */}
      <section className="space-y-4">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-display text-lg sm:text-xl font-extrabold text-white flex items-center gap-2">
            <History className="w-5 h-5 text-sky-300" />
            <span>Saját vásárlási és HóCoin előzményeid</span>
          </h2>
          {currentUserProfile && (
            <span className="text-xs text-slate-400 flex items-center gap-1">
              <Lock className="w-3.5 h-3.5 text-sky-300" />
              <span>Csak te láthatod</span>
            </span>
          )}
        </div>

        {!currentUserProfile ? (
          <div className="rounded-2xl border border-sky-200/15 bg-[#081734]/85 p-8 text-center text-sm text-slate-300">
            Jelentkezz be a saját vásárlási előzményeid megtekintéséhez.
          </div>
        ) : sortedTransactions.length === 0 ? (
          <div className="rounded-2xl border border-sky-200/15 bg-[#081734]/85 p-8 text-center text-sm text-slate-400">
            Még nincs rögzített HóCoin tranzakciód.
          </div>
        ) : (
          <div className="rounded-2xl border border-sky-200/20 bg-[#081734]/90 divide-y divide-sky-200/10 overflow-hidden">
            {sortedTransactions.map((tx) => {
              const isPositive = tx.coinsDelta >= 0;
              return (
                <div
                  key={tx.id}
                  className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="flex items-start gap-3">
                    <div
                      className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 ${
                        tx.type === 'gift'
                          ? 'bg-amber-400/15 border-amber-300/35 text-amber-300'
                          : isPositive
                          ? 'bg-emerald-500/15 border-emerald-400/30 text-emerald-300'
                          : 'bg-rose-500/15 border-rose-400/30 text-rose-300'
                      }`}
                    >
                      {tx.type === 'gift' ? (
                        <Gift className="w-4 h-4" />
                      ) : isPositive ? (
                        <ArrowDownLeft className="w-4 h-4" />
                      ) : (
                        <ArrowUpRight className="w-4 h-4" />
                      )}
                    </div>
                    <div>
                      <p className="text-sm font-bold text-white flex items-center gap-2">
                        <span>{getTxLabel(tx.type)}</span>
                        {tx.status === 'refunded' && (
                          <span className="px-2 py-0.5 rounded bg-rose-500/20 border border-rose-400/35 text-[10px] font-bold text-rose-200">
                            Visszatérítve
                          </span>
                        )}
                      </p>
                      <p className="text-xs text-slate-300">
                        {tx.note || tx.packageName || 'HóCoin művelet'}
                      </p>
                      <p className="text-[11px] text-slate-400 mt-0.5">
                        {formatDateHu(tx.createdAt)}
                      </p>
                    </div>
                  </div>

                  <div className="text-left sm:text-right shrink-0">
                    <p
                      className={`font-display text-base font-extrabold font-mono tabular-nums ${
                        isPositive ? 'text-emerald-300' : 'text-rose-300'
                      }`}
                    >
                      {isPositive ? `+${tx.coinsDelta.toLocaleString('hu-HU')}` : tx.coinsDelta.toLocaleString('hu-HU')}{' '}
                      HóCoin
                    </p>
                    {tx.amountHuf > 0 && (
                      <p className="text-xs text-slate-400 tabular-nums">
                        {tx.amountHuf.toLocaleString('hu-HU')} Ft
                      </p>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Purchase Confirmation Modal */}
      {confirmPkg && (
        <div className="fixed inset-0 z-[70] bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-3xl border border-sky-200/30 bg-gradient-to-b from-[#0b234d] to-[#06132b] p-6 space-y-5 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-xl font-extrabold text-white">
                Vásárlás megerősítése
              </h3>
              <button
                type="button"
                onClick={() => setConfirmPkg(null)}
                className="p-1.5 rounded-lg text-slate-300 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="rounded-2xl bg-[#040e21]/90 border border-sky-200/20 p-4 space-y-2">
              <p className="text-sm font-bold text-white">{confirmPkg.name}</p>
              <div className="flex items-center justify-between text-xs text-slate-300">
                <span>Alap HóCoin:</span>
                <span className="font-mono font-bold text-white">
                  {confirmPkg.coinsAmount.toLocaleString('hu-HU')}
                </span>
              </div>
              <div className="flex items-center justify-between text-xs text-emerald-300">
                <span>Ünnepi bónusz:</span>
                <span className="font-mono font-bold">
                  +{confirmPkg.bonusCoins.toLocaleString('hu-HU')}
                </span>
              </div>
              <div className="pt-2 border-t border-sky-200/15 flex items-center justify-between text-sm font-extrabold">
                <span className="text-sky-200">Összes jóváírás:</span>
                <span className="font-mono text-amber-300">
                  +{(confirmPkg.coinsAmount + confirmPkg.bonusCoins).toLocaleString('hu-HU')} HóCoin
                </span>
              </div>
              <div className="flex items-center justify-between text-xs text-slate-300">
                <span>Csomag ára:</span>
                <span className="font-mono font-bold text-white">
                  {confirmPkg.priceHuf.toLocaleString('hu-HU')} Ft
                </span>
              </div>
            </div>

            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => setConfirmPkg(null)}
                className="flex-1 min-h-[44px] rounded-xl border border-sky-200/25 text-xs font-bold text-slate-200 hover:text-white"
              >
                Mégse
              </button>
              <button
                type="button"
                disabled={buying}
                onClick={() => void handleConfirmPurchase()}
                className="flex-1 min-h-[44px] rounded-xl bg-gradient-to-r from-sky-300 to-slate-200 text-slate-950 font-extrabold text-xs flex items-center justify-center gap-1.5 disabled:opacity-50"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>{buying ? 'Feldolgozás...' : 'Vásárlás jóváhagyása'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
