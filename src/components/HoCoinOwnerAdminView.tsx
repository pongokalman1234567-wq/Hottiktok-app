import { useEffect, useMemo, useState } from 'react';
import { collection, doc, onSnapshot, orderBy, query } from 'firebase/firestore';
import {
  ArrowLeft,
  Coins,
  Edit3,
  FileText,
  Gift,
  History,
  LifeBuoy,
  Lock,
  Mail,
  Megaphone,
  Package,
  Plus,
  Power,
  RotateCcw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Snowflake,
  Sparkles,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { AdminMessagesCenter } from './AdminMessagesCenter';
import { HoKozlemenyManager } from './HoKozlemenyManager';
import { HoRendszerKozpont } from './HoRendszerKozpont';
import { HoTamogatasAdminPanel } from './HoTamogatasAdminPanel';
import { DEFAULT_SYSTEM_CONTROL } from '../data/defaults';
import { ADMIN_EMAIL, auth, db } from '../lib/firebase';
import {
  ownerAdjustUserCoins,
  ownerDeleteHoCoinPackage,
  ownerGiftCoinsToAllUsers,
  ownerRefundTransaction,
  ownerSaveHoCoinPackage,
  ownerSeedInitialHoCoinData,
  ownerToggleHoCoinSystem,
  verifyOwnerServerAccess,
} from '../services/hotiktokService';
import {
  HoCoinAuditLog,
  HoCoinPackage,
  HoCoinSetting,
  HoCoinTransaction,
  HoCoinWallet,
  PublicProfile,
  SystemControlState,
} from '../types';

interface HoCoinOwnerAdminViewProps {
  currentUserProfile?: PublicProfile | null;
  supportUnreadCount?: number;
  ownerMessagesUnreadCount?: number;
  systemControl?: SystemControlState;
  profiles: PublicProfile[];
  onBackToStore: () => void;
  onNotifyToast: (msg: string) => void;
}

type OwnerTab =
  | 'overview'
  | 'horendszerkozpont'
  | 'packages'
  | 'wallets'
  | 'gifts'
  | 'transactions'
  | 'audit'
  | 'hokozlemeny'
  | 'hotamogatas'
  | 'messages';

function formatTs(ts: unknown): string {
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
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function HoCoinOwnerAdminView({
  currentUserProfile = null,
  supportUnreadCount = 0,
  ownerMessagesUnreadCount = 0,
  systemControl = DEFAULT_SYSTEM_CONTROL,
  profiles,
  onBackToStore,
  onNotifyToast,
}: HoCoinOwnerAdminViewProps) {
  const [verifying, setVerifying] = useState(true);
  const [serverVerified, setServerVerified] = useState(false);
  const [verifyError, setVerifyError] = useState('');

  const [tab, setTab] = useState<OwnerTab>('overview');
  const [settings, setSettings] = useState<HoCoinSetting>({
    isEnabled: true,
    disabledMessage: 'A HóCoin rendszer jelenleg karbantartás miatt átmenetileg szünetel.',
  });
  const [packages, setPackages] = useState<HoCoinPackage[]>([]);
  const [wallets, setWallets] = useState<HoCoinWallet[]>([]);
  const [transactions, setTransactions] = useState<HoCoinTransaction[]>([]);
  const [auditLogs, setAuditLogs] = useState<HoCoinAuditLog[]>([]);

  // System Toggle Form
  const [disabledMsgInput, setDisabledMsgInput] = useState('');
  const [togglingSystem, setTogglingSystem] = useState(false);

  // Package Form (Create / Edit)
  const [editingPkgId, setEditingPkgId] = useState<string | null>(null);
  const [pkgName, setPkgName] = useState('');
  const [pkgDesc, setPkgDesc] = useState('');
  const [pkgCoins, setPkgCoins] = useState(500);
  const [pkgBonus, setPkgBonus] = useState(50);
  const [pkgPrice, setPkgPrice] = useState(1990);
  const [pkgBadge, setPkgBadge] = useState('');
  const [pkgOrder, setPkgOrder] = useState(1);
  const [pkgActive, setPkgActive] = useState(true);
  const [savingPkg, setSavingPkg] = useState(false);
  const [confirmDeletePkgId, setConfirmDeletePkgId] = useState<string | null>(null);

  // User Wallets & Adjustment Modal
  const [walletSearch, setWalletSearch] = useState('');
  const [adjustTarget, setAdjustTarget] = useState<PublicProfile | null>(null);
  const [adjustMode, setAdjustMode] = useState<'add' | 'deduct' | 'gift'>('add');
  const [adjustAmount, setAdjustAmount] = useState(100);
  const [adjustNote, setAdjustNote] = useState('');
  const [adjusting, setAdjusting] = useState(false);

  // Gift Broadcast / Single
  const [giftTargetMode, setGiftTargetMode] = useState<'single' | 'all'>('all');
  const [giftSingleUid, setGiftSingleUid] = useState('');
  const [giftAmount, setGiftAmount] = useState(100);
  const [giftNote, setGiftNote] = useState('Boldog karácsonyt! Tulajdonosi HóCoin ajándék.');
  const [sendingGift, setSendingGift] = useState(false);

  // Transactions & Refunds
  const [txTypeFilter, setTxTypeFilter] = useState<'all' | HoCoinTransaction['type']>('all');
  const [txSearch, setTxSearch] = useState('');
  const [refundTargetTx, setRefundTargetTx] = useState<HoCoinTransaction | null>(null);
  const [refundReason, setRefundReason] = useState('Tulajdonosi visszatérítés jóváhagyva');
  const [refunding, setRefunding] = useState(false);

  // Mandatory Server-Side Owner Verification before attaching ANY admin listeners
  useEffect(() => {
    let cancelled = false;
    async function checkServer() {
      setVerifying(true);
      const user = auth.currentUser;
      if (!user || !user.emailVerified || user.email?.toLowerCase() !== ADMIN_EMAIL) {
        if (!cancelled) {
          setServerVerified(false);
          setVerifyError('Kizárólag a weboldal hitelesített tulajdonosa léphet be ide.');
          setVerifying(false);
        }
        return;
      }

      const res = await verifyOwnerServerAccess();
      if (!cancelled) {
        setServerVerified(res.isOwner);
        setVerifyError(res.error || '');
        setVerifying(false);
        if (res.isOwner && user.email) {
          void ownerSeedInitialHoCoinData(user.uid, user.email);
        }
      }
    }
    void checkServer();
    return () => {
      cancelled = true;
    };
  }, []);

  // Owner-Only Firestore Subscriptions (only active when serverVerified === true)
  useEffect(() => {
    if (!serverVerified) return;

    const unsubSettings = onSnapshot(doc(db, 'hocoinSettings', 'global'), (snap) => {
      if (snap.exists()) {
        const data = snap.data() as HoCoinSetting;
        setSettings(data);
        setDisabledMsgInput(
          data.disabledMessage ||
            'A HóCoin rendszer karbantartás miatt átmenetileg szünetel.'
        );
      }
    });

    const unsubPackages = onSnapshot(
      query(collection(db, 'hocoinPackages'), orderBy('order', 'asc')),
      (snap) => {
        setPackages(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<HoCoinPackage, 'id'>),
          }))
        );
      }
    );

    const unsubWallets = onSnapshot(collection(db, 'hocoinWallets'), (snap) => {
      setWallets(snap.docs.map((d) => d.data() as HoCoinWallet));
    });

    const unsubTransactions = onSnapshot(
      query(collection(db, 'hocoinTransactions'), orderBy('createdAt', 'desc')),
      (snap) => {
        setTransactions(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<HoCoinTransaction, 'id'>),
          }))
        );
      }
    );

    const unsubAudit = onSnapshot(
      query(collection(db, 'hocoinAuditLogs'), orderBy('createdAt', 'desc')),
      (snap) => {
        setAuditLogs(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<HoCoinAuditLog, 'id'>),
          }))
        );
      }
    );

    return () => {
      unsubSettings();
      unsubPackages();
      unsubWallets();
      unsubTransactions();
      unsubAudit();
    };
  }, [serverVerified]);

  const walletsMap = useMemo(() => {
    const map = new Map<string, HoCoinWallet>();
    for (const w of wallets) map.set(w.userId, w);
    return map;
  }, [wallets]);

  const combinedUsers = useMemo(() => {
    const map = new Map<string, PublicProfile>();
    for (const p of profiles) {
      map.set(p.uid, p);
    }
    for (const w of wallets) {
      if (!map.has(w.userId)) {
        map.set(w.userId, {
          uid: w.userId,
          username: w.username || 'felhasznalo',
          displayName: w.displayName || 'Felhasználó',
          isPrivate: false,
          points: 0,
          rankName: 'Hópehely Újonc',
          followersCount: 0,
          followingCount: 0,
          likesCount: 0,
          isBanned: false,
        });
      }
    }
    const q = walletSearch.trim().toLowerCase();
    return Array.from(map.values())
      .filter((u) => {
        if (!q) return true;
        return (
          u.displayName.toLowerCase().includes(q) ||
          u.username.toLowerCase().includes(q) ||
          u.uid.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => (walletsMap.get(b.uid)?.balance ?? 0) - (walletsMap.get(a.uid)?.balance ?? 0));
  }, [profiles, wallets, walletsMap, walletSearch]);

  const filteredTransactions = useMemo(() => {
    const q = txSearch.trim().toLowerCase();
    return transactions.filter((tx) => {
      if (txTypeFilter !== 'all' && tx.type !== txTypeFilter) return false;
      if (!q) return true;
      return (
        (tx.userDisplayName || '').toLowerCase().includes(q) ||
        tx.userId.toLowerCase().includes(q) ||
        (tx.packageName || '').toLowerCase().includes(q) ||
        (tx.note || '').toLowerCase().includes(q)
      );
    });
  }, [transactions, txTypeFilter, txSearch]);

  const totalCirculatingCoins = wallets.reduce((acc, w) => acc + (w.balance || 0), 0);
  const completedPurchasesRevenue = transactions
    .filter((t) => t.type === 'purchase' && t.status === 'completed')
    .reduce((acc, t) => acc + (t.amountHuf || 0), 0);

  if (verifying) {
    return (
      <div className="max-w-lg mx-auto px-4 py-20 text-center">
        <div className="rounded-3xl border border-sky-200/25 bg-[#081734]/95 p-8 space-y-3 shadow-2xl">
          <ShieldCheck className="w-9 h-9 text-sky-300 mx-auto animate-pulse" />
          <h2 className="font-display text-lg font-bold text-white">
            Szerveroldali tulajdonos-hitelesítés...
          </h2>
          <p className="text-xs text-slate-400">
            Jogosultság ellenőrzése folyamatban.
          </p>
        </div>
      </div>
    );
  }

  if (!serverVerified) {
    return (
      <div className="max-w-lg mx-auto px-4 py-16 text-center">
        <div className="rounded-3xl border border-rose-400/35 bg-[#081734]/95 p-8 space-y-4 shadow-2xl">
          <ShieldAlert className="w-10 h-10 text-rose-400 mx-auto" />
          <h2 className="font-display text-xl font-extrabold text-white">
            Hozzáférés megtagadva
          </h2>
          <p className="text-sm text-slate-300">
            {verifyError || 'A HóCoin adminisztrációs központot kizárólag a weboldal tulajdonosa érheti el.'}
          </p>
          <button
            type="button"
            onClick={onBackToStore}
            className="min-h-[44px] px-5 rounded-xl bg-sky-400 text-slate-950 font-bold text-xs"
          >
            Vissza a HóCoin Áruházba
          </button>
        </div>
      </div>
    );
  }

  const ownerUid = auth.currentUser?.uid || '';
  const ownerEmail = auth.currentUser?.email || ADMIN_EMAIL;

  const resetPackageForm = () => {
    setEditingPkgId(null);
    setPkgName('');
    setPkgDesc('');
    setPkgCoins(500);
    setPkgBonus(50);
    setPkgPrice(1990);
    setPkgBadge('');
    setPkgOrder(packages.length + 1);
    setPkgActive(true);
  };

  const startEditPackage = (pkg: HoCoinPackage) => {
    setEditingPkgId(pkg.id);
    setPkgName(pkg.name);
    setPkgDesc(pkg.description || '');
    setPkgCoins(pkg.coinsAmount);
    setPkgBonus(pkg.bonusCoins);
    setPkgPrice(pkg.priceHuf);
    setPkgBadge(pkg.badgeText || '');
    setPkgOrder(pkg.order);
    setPkgActive(pkg.isActive);
    setTab('packages');
  };

  const handleSavePackage = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingPkg(true);
    try {
      await ownerSaveHoCoinPackage({
        ownerUid,
        ownerEmail,
        pkg: {
          ...(editingPkgId ? { id: editingPkgId } : {}),
          name: pkgName,
          description: pkgDesc,
          coinsAmount: pkgCoins,
          bonusCoins: pkgBonus,
          priceHuf: pkgPrice,
          badgeText: pkgBadge,
          order: pkgOrder,
          isActive: pkgActive,
        },
      });
      onNotifyToast(editingPkgId ? 'Coin-csomag frissítve és naplózva!' : 'Új Coin-csomag létrehozva és naplózva!');
      resetPackageForm();
    } catch (err) {
      onNotifyToast(err instanceof Error ? err.message : 'Csomag mentése sikertelen.');
    } finally {
      setSavingPkg(false);
    }
  };

  const handleToggleSystem = async (nextEnabled: boolean) => {
    setTogglingSystem(true);
    try {
      await ownerToggleHoCoinSystem({
        ownerUid,
        ownerEmail,
        isEnabled: nextEnabled,
        disabledMessage: disabledMsgInput,
      });
      onNotifyToast(
        nextEnabled ? 'HóCoin rendszer bekapcsolva!' : 'HóCoin rendszer ideiglenesen kikapcsolva!'
      );
    } catch (err) {
      onNotifyToast(err instanceof Error ? err.message : 'Állapotváltás sikertelen.');
    } finally {
      setTogglingSystem(false);
    }
  };

  const handleConfirmAdjust = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjustTarget) return;
    setAdjusting(true);
    try {
      await ownerAdjustUserCoins({
        ownerUid,
        ownerEmail,
        targetProfile: adjustTarget,
        existingWallet: walletsMap.get(adjustTarget.uid),
        mode: adjustMode,
        amount: adjustAmount,
        note: adjustNote,
      });
      onNotifyToast(`Sikeres HóCoin művelet (${adjustTarget.displayName})! Módosítás naplózva.`);
      setAdjustTarget(null);
      setAdjustNote('');
    } catch (err) {
      onNotifyToast(err instanceof Error ? err.message : 'HóCoin módosítás sikertelen.');
    } finally {
      setAdjusting(false);
    }
  };

  const handleSendGift = async (e: React.FormEvent) => {
    e.preventDefault();
    setSendingGift(true);
    try {
      if (giftTargetMode === 'all') {
        const count = await ownerGiftCoinsToAllUsers({
          ownerUid,
          ownerEmail,
          targets: profiles,
          walletsMap,
          amount: giftAmount,
          note: giftNote,
        });
        onNotifyToast(`Ingyenes ajándék elküldve ${count} aktív felhasználónak!`);
      } else {
        const target = combinedUsers.find((u) => u.uid === giftSingleUid);
        if (!target) {
          onNotifyToast('Válassz ki egy felhasználót!');
          setSendingGift(false);
          return;
        }
        await ownerAdjustUserCoins({
          ownerUid,
          ownerEmail,
          targetProfile: target,
          existingWallet: walletsMap.get(target.uid),
          mode: 'gift',
          amount: giftAmount,
          note: giftNote,
        });
        onNotifyToast(`Ajándék elküldve: ${target.displayName} (+${giftAmount} HóCoin)!`);
      }
    } catch (err) {
      onNotifyToast(err instanceof Error ? err.message : 'Ajándék küldése sikertelen.');
    } finally {
      setSendingGift(false);
    }
  };

  const handleConfirmRefund = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!refundTargetTx) return;
    setRefunding(true);
    try {
      await ownerRefundTransaction({
        ownerUid,
        ownerEmail,
        tx: refundTargetTx,
        existingWallet: walletsMap.get(refundTargetTx.userId),
        reason: refundReason,
      });
      onNotifyToast('Visszatérítés végrehajtva és naplózva!');
      setRefundTargetTx(null);
    } catch (err) {
      onNotifyToast(err instanceof Error ? err.message : 'Visszatérítés sikertelen.');
    } finally {
      setRefunding(false);
    }
  };

  const navTabs: Array<{ id: OwnerTab; label: string; icon: React.ReactNode; badge?: number }> = [
    { id: 'overview', label: 'Rendszer & Állapot', icon: <Power className="w-4 h-4" /> },
    { id: 'horendszerkozpont', label: '❄️ HóRendszerközpont', icon: <Snowflake className="w-4 h-4" /> },
    { id: 'packages', label: `Csomagok (${packages.length})`, icon: <Package className="w-4 h-4" /> },
    { id: 'wallets', label: `Egyenlegek (${combinedUsers.length})`, icon: <Users className="w-4 h-4" /> },
    { id: 'gifts', label: 'Ajándékosztás', icon: <Gift className="w-4 h-4" /> },
    { id: 'transactions', label: `Tranzakciók (${transactions.length})`, icon: <History className="w-4 h-4" /> },
    { id: 'audit', label: `Napló (${auditLogs.length})`, icon: <FileText className="w-4 h-4" /> },
    { id: 'messages', label: 'Üzenetek', icon: <Mail className="w-4 h-4" />, badge: ownerMessagesUnreadCount },
    { id: 'hokozlemeny', label: 'HóKözlemény létrehozása', icon: <Megaphone className="w-4 h-4" /> },
    {
      id: 'hotamogatas',
      label: supportUnreadCount > 0 ? `HóTámogatás (${supportUnreadCount})` : 'HóTámogatás',
      icon: <LifeBuoy className="w-4 h-4" />,
    },
  ];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-5 pb-24 sm:pb-10 space-y-5">
      {/* Owner Header */}
      <div className="rounded-3xl border border-amber-300/35 bg-gradient-to-r from-[#0e2754]/95 via-[#091c3e]/95 to-[#162238]/95 p-5 sm:p-6 shadow-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 text-xs font-bold text-amber-300">
            <Lock className="w-4 h-4" />
            <span>Rejtett Tulajdonosi HóCoin Központ · Szerveroldalon hitelesítve</span>
          </div>
          <h1 className="font-display text-2xl font-extrabold text-white">
            HóCoin Mesterirányítópult
          </h1>
          <p className="text-xs text-slate-300">
            Kizárólagos tulajdonos: <strong className="text-amber-200">{ownerEmail}</strong>
          </p>
        </div>

        <div className="flex items-center gap-2.5 flex-wrap">
          <button
            type="button"
            onClick={() => setTab('horendszerkozpont')}
            className={`min-h-[42px] px-4 rounded-xl border text-xs font-bold flex items-center gap-2 transition-colors ${
              tab === 'horendszerkozpont'
                ? 'bg-sky-300 text-slate-950 border-sky-200'
                : 'border-sky-300/40 bg-sky-400/15 hover:bg-sky-400/25 text-sky-100'
            }`}
          >
            <Snowflake className="w-4 h-4" />
            <span>❄️ HóRendszerközpont</span>
          </button>

          <button
            type="button"
            onClick={() => setTab('messages')}
            aria-label="Adminisztrátori Üzenetek"
            className={`min-h-[42px] px-4 rounded-xl border text-xs font-bold flex items-center gap-2 transition-colors ${
              tab === 'messages'
                ? 'bg-sky-400 text-slate-950 border-sky-300'
                : 'border-sky-200/25 bg-[#040e21]/85 hover:bg-sky-400/15 text-white'
            }`}
          >
            <Mail className="w-4 h-4" />
            <span>Üzenetek</span>
            {ownerMessagesUnreadCount > 0 && (
              <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-rose-500 text-white text-[11px] font-mono font-extrabold tabular-nums flex items-center justify-center">
                {ownerMessagesUnreadCount > 99 ? '99+' : ownerMessagesUnreadCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={onBackToStore}
            className="min-h-[42px] px-4 rounded-xl border border-sky-200/25 bg-[#040e21]/80 hover:bg-sky-400/10 text-xs font-bold text-sky-100 flex items-center gap-2"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Vissza az Áruházba</span>
          </button>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
        {navTabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`min-h-[42px] px-4 rounded-xl text-xs font-bold flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors ${
              tab === t.id
                ? 'bg-gradient-to-r from-amber-300 to-amber-200 text-slate-950 shadow'
                : 'bg-[#081734]/90 border border-sky-200/15 text-slate-300 hover:text-white'
            }`}
          >
            {t.icon}
            <span>{t.label}</span>
            {typeof t.badge === 'number' && t.badge > 0 && (
              <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-rose-500 text-white text-[10px] font-mono font-extrabold tabular-nums flex items-center justify-center">
                {t.badge > 99 ? '99+' : t.badge}
              </span>
            )}
          </button>
        ))}
      </div>

      {/* TAB 1: OVERVIEW & SYSTEM TOGGLE */}
      {tab === 'overview' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-2xl border border-sky-200/20 bg-[#081734]/90 p-5">
              <p className="text-xs text-slate-400">Forgalomban lévő HóCoin</p>
              <p className="font-display text-2xl font-extrabold font-mono tabular-nums text-amber-300 mt-1">
                {totalCirculatingCoins.toLocaleString('hu-HU')}
              </p>
            </div>
            <div className="rounded-2xl border border-sky-200/20 bg-[#081734]/90 p-5">
              <p className="text-xs text-slate-400">Teljesített vásárlások</p>
              <p className="font-display text-2xl font-extrabold font-mono tabular-nums text-emerald-300 mt-1">
                {completedPurchasesRevenue.toLocaleString('hu-HU')} Ft
              </p>
            </div>
            <div className="rounded-2xl border border-sky-200/20 bg-[#081734]/90 p-5">
              <p className="text-xs text-slate-400">Aktív csomagok</p>
              <p className="font-display text-2xl font-extrabold font-mono tabular-nums text-sky-300 mt-1">
                {packages.filter((p) => p.isActive).length} / {packages.length}
              </p>
            </div>
            <div className="rounded-2xl border border-sky-200/20 bg-[#081734]/90 p-5">
              <p className="text-xs text-slate-400">Rendszer állapota</p>
              <p
                className={`font-display text-xl font-extrabold mt-1 ${
                  settings.isEnabled ? 'text-emerald-300' : 'text-rose-300'
                }`}
              >
                {settings.isEnabled ? 'AKTÍV (Üzemel)' : 'KIKAPCSOLVA'}
              </p>
            </div>
          </div>

          <div className="rounded-2xl border border-sky-200/25 bg-[#081734]/95 p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="font-display text-lg font-extrabold text-white">
                  HóCoin rendszer ideiglenes kikapcsolása / bekapcsolása
                </h2>
                <p className="text-xs text-slate-300 mt-0.5">
                  Ha kikapcsolod, a felhasználók nem tudnak új Coin-csomagot vásárolni (a szerveroldali Firestore szabályok is tiltják).
                </p>
              </div>
              <button
                type="button"
                disabled={togglingSystem}
                onClick={() => void handleToggleSystem(!settings.isEnabled)}
                className={`min-h-[44px] px-5 rounded-xl font-extrabold text-xs flex items-center gap-2 shrink-0 ${
                  settings.isEnabled
                    ? 'bg-rose-500 hover:bg-rose-400 text-white'
                    : 'bg-emerald-400 hover:bg-emerald-300 text-slate-950'
                }`}
              >
                <Power className="w-4 h-4" />
                <span>
                  {settings.isEnabled ? 'Rendszer kikapcsolása' : 'Rendszer bekapcsolása'}
                </span>
              </button>
            </div>

            <div>
              <label className="block text-xs font-semibold text-sky-200 mb-1.5">
                Karbantartási / szüneteltetési üzenet a felhasználóknak
              </label>
              <div className="flex flex-col sm:flex-row gap-2.5">
                <input
                  type="text"
                  maxLength={300}
                  value={disabledMsgInput}
                  onChange={(e) => setDisabledMsgInput(e.target.value)}
                  className="flex-1 min-h-[42px] px-4 rounded-xl bg-[#040e21] border border-sky-200/25 text-sm text-white"
                />
                <button
                  type="button"
                  disabled={togglingSystem}
                  onClick={() => void handleToggleSystem(settings.isEnabled)}
                  className="min-h-[42px] px-4 rounded-xl border border-sky-200/25 text-xs font-bold text-sky-100 hover:bg-sky-400/10"
                >
                  Üzenet mentése
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: COIN PACKAGES MANAGEMENT */}
      {tab === 'packages' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Create / Edit Package Form */}
          <form
            onSubmit={(e) => void handleSavePackage(e)}
            className="lg:col-span-5 rounded-2xl border border-sky-200/25 bg-[#081734]/95 p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-extrabold text-white">
                {editingPkgId ? 'Coin-csomag szerkesztése' : 'Új Coin-csomag létrehozása'}
              </h2>
              {editingPkgId && (
                <button
                  type="button"
                  onClick={resetPackageForm}
                  className="text-xs text-sky-300 hover:underline"
                >
                  Új csomaghoz
                </button>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-sky-200 mb-1">Csomag neve *</label>
              <input
                type="text"
                required
                minLength={2}
                maxLength={60}
                value={pkgName}
                onChange={(e) => setPkgName(e.target.value)}
                placeholder="pl. Arany Csillag Csomag"
                className="w-full min-h-[40px] px-3.5 rounded-xl bg-[#040e21] border border-sky-200/25 text-sm text-white"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-sky-200 mb-1">Leírás</label>
              <textarea
                rows={2}
                maxLength={240}
                value={pkgDesc}
                onChange={(e) => setPkgDesc(e.target.value)}
                placeholder="Rövid ünnepi leírás..."
                className="w-full p-3 rounded-xl bg-[#040e21] border border-sky-200/25 text-xs text-white resize-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-sky-200 mb-1">HóCoin mennyiség *</label>
                <input
                  type="number"
                  required
                  min={1}
                  max={1000000}
                  value={pkgCoins}
                  onChange={(e) => setPkgCoins(Number(e.target.value))}
                  className="w-full min-h-[40px] px-3 rounded-xl bg-[#040e21] border border-sky-200/25 text-sm text-white font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-sky-200 mb-1">Bónusz HóCoin</label>
                <input
                  type="number"
                  min={0}
                  max={1000000}
                  value={pkgBonus}
                  onChange={(e) => setPkgBonus(Number(e.target.value))}
                  className="w-full min-h-[40px] px-3 rounded-xl bg-[#040e21] border border-sky-200/25 text-sm text-white font-mono"
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-sky-200 mb-1">Ár (Ft) *</label>
                <input
                  type="number"
                  required
                  min={0}
                  max={10000000}
                  value={pkgPrice}
                  onChange={(e) => setPkgPrice(Number(e.target.value))}
                  className="w-full min-h-[40px] px-3 rounded-xl bg-[#040e21] border border-sky-200/25 text-sm text-white font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-sky-200 mb-1">Címke</label>
                <input
                  type="text"
                  maxLength={30}
                  value={pkgBadge}
                  onChange={(e) => setPkgBadge(e.target.value)}
                  placeholder="pl. Akció"
                  className="w-full min-h-[40px] px-3 rounded-xl bg-[#040e21] border border-sky-200/25 text-xs text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-sky-200 mb-1">Sorrend</label>
                <input
                  type="number"
                  min={0}
                  max={1000}
                  value={pkgOrder}
                  onChange={(e) => setPkgOrder(Number(e.target.value))}
                  className="w-full min-h-[40px] px-3 rounded-xl bg-[#040e21] border border-sky-200/25 text-sm text-white font-mono"
                />
              </div>
            </div>

            <label className="flex items-center gap-2.5 text-xs text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={pkgActive}
                onChange={(e) => setPkgActive(e.target.checked)}
                className="w-4 h-4 accent-amber-400"
              />
              <span>Aktív (látható a HóCoin Áruházban)</span>
            </label>

            <button
              type="submit"
              disabled={savingPkg}
              className="w-full min-h-[44px] rounded-xl bg-gradient-to-r from-amber-300 to-amber-200 text-slate-950 font-extrabold text-xs flex items-center justify-center gap-2"
            >
              <Plus className="w-4 h-4" />
              <span>
                {savingPkg
                  ? 'Mentés...'
                  : editingPkgId
                  ? 'Módosítások mentése'
                  : 'Coin-csomag létrehozása'}
              </span>
            </button>
          </form>

          {/* Existing Packages List */}
          <div className="lg:col-span-7 space-y-3">
            {packages.map((pkg) => (
              <div
                key={pkg.id}
                className="rounded-2xl border border-sky-200/20 bg-[#081734]/90 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="font-display text-base font-bold text-white">{pkg.name}</h3>
                    {pkg.badgeText && (
                      <span className="px-2 py-0.5 rounded bg-sky-400/15 text-sky-200 text-[11px] font-semibold">
                        {pkg.badgeText}
                      </span>
                    )}
                    <span
                      className={`px-2 py-0.5 rounded text-[11px] font-bold ${
                        pkg.isActive
                          ? 'bg-emerald-500/15 text-emerald-300'
                          : 'bg-slate-600/30 text-slate-400'
                      }`}
                    >
                      {pkg.isActive ? 'Aktív' : 'Rejtett'}
                    </span>
                  </div>
                  <p className="text-xs text-amber-300 font-mono font-bold">
                    {pkg.coinsAmount.toLocaleString('hu-HU')} + {pkg.bonusCoins.toLocaleString('hu-HU')}{' '}
                    bónusz HóCoin · {pkg.priceHuf.toLocaleString('hu-HU')} Ft
                  </p>
                  {pkg.description && <p className="text-xs text-slate-400">{pkg.description}</p>}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => startEditPackage(pkg)}
                    className="min-h-[38px] px-3 rounded-xl border border-sky-200/25 text-xs font-semibold text-sky-100 hover:bg-sky-400/10 flex items-center gap-1.5"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                    <span>Szerkesztés</span>
                  </button>

                  {confirmDeletePkgId !== pkg.id ? (
                    <button
                      type="button"
                      onClick={() => setConfirmDeletePkgId(pkg.id)}
                      className="min-h-[38px] px-3 rounded-xl border border-rose-400/30 text-xs font-semibold text-rose-300 hover:bg-rose-500/15 flex items-center gap-1"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={async () => {
                        await ownerDeleteHoCoinPackage({ ownerUid, ownerEmail, pkg });
                        setConfirmDeletePkgId(null);
                        onNotifyToast('Coin-csomag törölve.');
                      }}
                      className="min-h-[38px] px-3 rounded-xl bg-rose-500 text-white text-xs font-bold"
                    >
                      Törlés!
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 3: ALL USER BALANCES & COIN ADD/DEDUCT */}
      {tab === 'wallets' && (
        <div className="rounded-2xl border border-sky-200/25 bg-[#081734]/95 p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-lg font-extrabold text-white">
                Minden felhasználó Coin-egyenlege ({combinedUsers.length})
              </h2>
              <p className="text-xs text-slate-400">
                Adj hozzá vagy vonj le HóCoint bármely felhasználótól — minden módosítás naplózásra kerül.
              </p>
            </div>
            <div className="relative w-full sm:w-72">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={walletSearch}
                onChange={(e) => setWalletSearch(e.target.value)}
                placeholder="Felhasználó keresése..."
                className="w-full min-h-[40px] pl-9 pr-3 rounded-xl bg-[#040e21] border border-sky-200/20 text-xs text-white"
              />
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-sky-200/15 text-xs text-slate-400">
                  <th className="py-2.5 pr-4">Felhasználó</th>
                  <th className="py-2.5 pr-4">Jelenlegi egyenleg</th>
                  <th className="py-2.5 pr-4">Vásárolt</th>
                  <th className="py-2.5 pr-4">Ajándék</th>
                  <th className="py-2.5 text-right">Kezelés</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-sky-200/10">
                {combinedUsers.map((u) => {
                  const w = walletsMap.get(u.uid);
                  return (
                    <tr key={u.uid} className="hover:bg-sky-400/[0.04]">
                      <td className="py-3 pr-4">
                        <p className="font-bold text-white">{u.displayName}</p>
                        <p className="text-xs text-slate-400">@{u.username}</p>
                      </td>
                      <td className="py-3 pr-4 font-mono font-extrabold tabular-nums text-amber-300">
                        {(w?.balance ?? 0).toLocaleString('hu-HU')} HóCoin
                      </td>
                      <td className="py-3 pr-4 font-mono text-xs tabular-nums text-slate-300">
                        {(w?.totalPurchased ?? 0).toLocaleString('hu-HU')}
                      </td>
                      <td className="py-3 pr-4 font-mono text-xs tabular-nums text-emerald-300">
                        {(w?.totalGifted ?? 0).toLocaleString('hu-HU')}
                      </td>
                      <td className="py-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setAdjustTarget(u);
                              setAdjustMode('add');
                              setAdjustAmount(100);
                              setAdjustNote('');
                            }}
                            className="px-2.5 py-1.5 rounded-lg bg-emerald-500/15 border border-emerald-400/30 text-emerald-200 text-xs font-semibold"
                          >
                            + Hozzáadás
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setAdjustTarget(u);
                              setAdjustMode('deduct');
                              setAdjustAmount(50);
                              setAdjustNote('');
                            }}
                            className="px-2.5 py-1.5 rounded-lg bg-rose-500/15 border border-rose-400/30 text-rose-200 text-xs font-semibold"
                          >
                            - Levonás
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setAdjustTarget(u);
                              setAdjustMode('gift');
                              setAdjustAmount(100);
                              setAdjustNote('Ünnepi HóCoin ajándék!');
                            }}
                            className="px-2.5 py-1.5 rounded-lg bg-amber-400/15 border border-amber-300/35 text-amber-200 text-xs font-semibold"
                          >
                            Ajándék
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 4: FREE COIN GIFT DISTRIBUTION */}
      {tab === 'gifts' && (
        <form
          onSubmit={(e) => void handleSendGift(e)}
          className="max-w-2xl rounded-2xl border border-amber-300/30 bg-[#081734]/95 p-6 space-y-5"
        >
          <div className="flex items-center gap-2.5">
            <Sparkles className="w-5 h-5 text-amber-300" />
            <div>
              <h2 className="font-display text-lg font-extrabold text-white">
                Ingyenes HóCoin ajándékok kiosztása
              </h2>
              <p className="text-xs text-slate-300">
                Ajándékozz ingyenes HóCoinokat egy kiválasztott felhasználónak vagy az egész közösségnek egyszerre!
              </p>
            </div>
          </div>

          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setGiftTargetMode('all')}
              className={`flex-1 min-h-[42px] rounded-xl text-xs font-bold border ${
                giftTargetMode === 'all'
                  ? 'bg-amber-300 text-slate-950 border-amber-300'
                  : 'bg-[#040e21] border-sky-200/20 text-slate-200'
              }`}
            >
              Minden aktív felhasználónak ({profiles.filter((p) => !p.isBanned).length} fő)
            </button>
            <button
              type="button"
              onClick={() => setGiftTargetMode('single')}
              className={`flex-1 min-h-[42px] rounded-xl text-xs font-bold border ${
                giftTargetMode === 'single'
                  ? 'bg-amber-300 text-slate-950 border-amber-300'
                  : 'bg-[#040e21] border-sky-200/20 text-slate-200'
              }`}
            >
              Egy felhasználónak
            </button>
          </div>

          {giftTargetMode === 'single' && (
            <div>
              <label className="block text-xs font-semibold text-sky-200 mb-1">
                Címzett kiválasztása
              </label>
              <select
                value={giftSingleUid}
                onChange={(e) => setGiftSingleUid(e.target.value)}
                required
                className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#040e21] border border-sky-200/25 text-sm text-white"
              >
                <option value="">-- Válassz felhasználót --</option>
                {combinedUsers.map((u) => (
                  <option key={u.uid} value={u.uid}>
                    {u.displayName} (@{u.username}) — {(walletsMap.get(u.uid)?.balance ?? 0)} HóCoin
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-sky-200 mb-1">
              Ajándék mennyiség (HóCoin / fő)
            </label>
            <input
              type="number"
              required
              min={1}
              max={100000}
              value={giftAmount}
              onChange={(e) => setGiftAmount(Number(e.target.value))}
              className="w-full min-h-[42px] px-4 rounded-xl bg-[#040e21] border border-sky-200/25 text-sm text-white font-mono"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-sky-200 mb-1">
              Ünnepi ajándéküzenet
            </label>
            <input
              type="text"
              maxLength={300}
              value={giftNote}
              onChange={(e) => setGiftNote(e.target.value)}
              className="w-full min-h-[42px] px-4 rounded-xl bg-[#040e21] border border-sky-200/25 text-sm text-white"
            />
          </div>

          <button
            type="submit"
            disabled={sendingGift}
            className="w-full min-h-[46px] rounded-xl bg-gradient-to-r from-amber-300 to-amber-200 text-slate-950 font-extrabold text-sm flex items-center justify-center gap-2"
          >
            <Gift className="w-4 h-4" />
            <span>{sendingGift ? 'Kiosztás...' : 'Ajándék HóCoinok elküldése'}</span>
          </button>
        </form>
      )}

      {/* TAB 5: ALL TRANSACTIONS & REFUNDS */}
      {tab === 'transactions' && (
        <div className="rounded-2xl border border-sky-200/25 bg-[#081734]/95 p-5 space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <h2 className="font-display text-lg font-extrabold text-white">
              Összes HóCoin tranzakció és visszatérítés ({filteredTransactions.length})
            </h2>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={txTypeFilter}
                onChange={(e) => setTxTypeFilter(e.target.value as 'all' | HoCoinTransaction['type'])}
                className="min-h-[38px] px-3 rounded-xl bg-[#040e21] border border-sky-200/20 text-xs text-white"
              >
                <option value="all">Minden típus</option>
                <option value="purchase">Vásárlások</option>
                <option value="gift">Ajándékok</option>
                <option value="admin_add">Jóváírások</option>
                <option value="admin_deduct">Levonások</option>
                <option value="refund">Visszatérítések</option>
              </select>

              <input
                type="search"
                value={txSearch}
                onChange={(e) => setTxSearch(e.target.value)}
                placeholder="Keresés..."
                className="min-h-[38px] px-3 rounded-xl bg-[#040e21] border border-sky-200/20 text-xs text-white"
              />
            </div>
          </div>

          <div className="divide-y divide-sky-200/10">
            {filteredTransactions.length === 0 ? (
              <p className="py-8 text-center text-sm text-slate-400">Nincs találat.</p>
            ) : (
              filteredTransactions.map((tx) => (
                <div
                  key={tx.id}
                  className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-bold text-white">
                        {tx.userDisplayName || tx.userId}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-sky-300/15 text-sky-200 text-[10px] font-bold">
                        {tx.type}
                      </span>
                      {tx.status === 'refunded' && (
                        <span className="px-2 py-0.5 rounded bg-rose-500/20 text-rose-200 text-[10px] font-bold">
                          Visszatérítve
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-300">
                      {tx.packageName ? `${tx.packageName} · ` : ''}
                      {tx.note || 'HóCoin tranzakció'}
                    </p>
                    <p className="text-[11px] text-slate-500">{formatTs(tx.createdAt)}</p>
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    <div className="text-right">
                      <p
                        className={`font-mono font-extrabold text-sm tabular-nums ${
                          tx.coinsDelta >= 0 ? 'text-emerald-300' : 'text-rose-300'
                        }`}
                      >
                        {tx.coinsDelta >= 0 ? `+${tx.coinsDelta}` : tx.coinsDelta} HóCoin
                      </p>
                      {tx.amountHuf > 0 && (
                        <p className="text-xs text-slate-400 tabular-nums">
                          {tx.amountHuf.toLocaleString('hu-HU')} Ft
                        </p>
                      )}
                    </div>

                    {tx.type === 'purchase' && tx.status === 'completed' && (
                      <button
                        type="button"
                        onClick={() => {
                          setRefundTargetTx(tx);
                          setRefundReason('Tulajdonosi visszatérítés jóváhagyva');
                        }}
                        className="min-h-[36px] px-3 rounded-xl border border-rose-400/35 bg-rose-500/10 hover:bg-rose-500/20 text-rose-200 text-xs font-bold flex items-center gap-1.5"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Visszatérítés</span>
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* TAB 6: IMMUTABLE AUDIT LOG */}
      {tab === 'audit' && (
        <div className="rounded-2xl border border-sky-200/25 bg-[#081734]/95 p-5 space-y-4">
          <div>
            <h2 className="font-display text-lg font-extrabold text-white">
              Visszakövethető HóCoin Audit Napló ({auditLogs.length})
            </h2>
            <p className="text-xs text-slate-400">
              Minden tulajdonosi Coin-módosítás, csomagszerkesztés, ajándékosztás, visszatérítés és rendszerkapcsolás megváltoztathatatlanul naplózva van.
            </p>
          </div>

          <div className="divide-y divide-sky-200/10">
            {auditLogs.length === 0 ? (
              <p className="py-8 text-center text-sm text-slate-400">Még nincs naplóbejegyzés.</p>
            ) : (
              auditLogs.map((log) => (
                <div
                  key={log.id}
                  className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                >
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="px-2 py-0.5 rounded bg-amber-400/15 text-amber-200 text-[10px] font-mono font-bold">
                        {log.action}
                      </span>
                      {log.targetName && (
                        <span className="text-xs font-bold text-white">{log.targetName}</span>
                      )}
                    </div>
                    <p className="text-xs text-slate-200">{log.details}</p>
                    <p className="text-[11px] text-slate-500">
                      Tulajdonos: {log.actorEmail} · {formatTs(log.createdAt)}
                    </p>
                  </div>
                  {log.coinsDelta !== 0 && (
                    <span
                      className={`font-mono font-bold text-xs tabular-nums shrink-0 ${
                        log.coinsDelta > 0 ? 'text-emerald-300' : 'text-rose-300'
                      }`}
                    >
                      {log.coinsDelta > 0 ? `+${log.coinsDelta}` : log.coinsDelta} HóCoin
                    </span>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* TAB 7: OWNER-ONLY HÓKÖZLEMÉNY EDITOR */}
      {tab === 'hokozlemeny' && (
        <HoKozlemenyManager
          currentUserProfile={currentUserProfile}
          onNotifyToast={onNotifyToast}
        />
      )}

      {/* TAB 8: OWNER-ONLY HÓTÁMOGATÁS HELPDESK */}
      {tab === 'hotamogatas' && (
        <HoTamogatasAdminPanel
          currentUserProfile={currentUserProfile}
          onNotifyToast={onNotifyToast}
        />
      )}

      {/* TAB 9: OWNER-ONLY ADMIN ÜZENETKÖZPONT */}
      {tab === 'messages' && (
        <AdminMessagesCenter
          currentUserProfile={currentUserProfile}
          profiles={profiles}
          onNotifyToast={onNotifyToast}
        />
      )}

      {/* TAB 10: OWNER-ONLY ❄️ HÓRENDSZERKÖZPONT */}
      {tab === 'horendszerkozpont' && (
        <div className="rounded-3xl border border-sky-300/25 bg-[#081734]/90 p-5 sm:p-6">
          <HoRendszerKozpont
            currentUserProfile={currentUserProfile}
            systemControl={systemControl}
            onNotifyToast={onNotifyToast}
          />
        </div>
      )}

      {/* Adjust User Coins Modal */}
      {adjustTarget && (
        <div className="fixed inset-0 z-[75] bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-4">
          <form
            onSubmit={(e) => void handleConfirmAdjust(e)}
            className="w-full max-w-md rounded-3xl border border-sky-200/30 bg-[#081734] p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-extrabold text-white">
                {adjustMode === 'add'
                  ? 'HóCoin hozzáadása'
                  : adjustMode === 'deduct'
                  ? 'HóCoin levonása'
                  : 'Ingyenes HóCoin ajándék'}
              </h3>
              <button
                type="button"
                onClick={() => setAdjustTarget(null)}
                className="p-1 text-slate-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-3 rounded-xl bg-[#040e21] border border-sky-200/15 text-xs">
              <p className="font-bold text-white">{adjustTarget.displayName} (@{adjustTarget.username})</p>
              <p className="text-amber-300 font-mono mt-0.5">
                Jelenlegi egyenleg: {(walletsMap.get(adjustTarget.uid)?.balance ?? 0).toLocaleString('hu-HU')} HóCoin
              </p>
            </div>

            <div>
              <label className="block text-xs font-semibold text-sky-200 mb-1">Mennyiség</label>
              <input
                type="number"
                required
                min={1}
                max={10000000}
                value={adjustAmount}
                onChange={(e) => setAdjustAmount(Number(e.target.value))}
                className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#040e21] border border-sky-200/25 text-sm text-white font-mono"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-sky-200 mb-1">
                Indoklás (naplózva lesz)
              </label>
              <input
                type="text"
                maxLength={300}
                value={adjustNote}
                onChange={(e) => setAdjustNote(e.target.value)}
                placeholder="pl. Verseny nyeremény vagy korrekció"
                className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#040e21] border border-sky-200/25 text-sm text-white"
              />
            </div>

            <div className="flex gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setAdjustTarget(null)}
                className="flex-1 min-h-[42px] rounded-xl border border-sky-200/20 text-xs font-bold text-slate-300"
              >
                Mégse
              </button>
              <button
                type="submit"
                disabled={adjusting}
                className="flex-1 min-h-[42px] rounded-xl bg-amber-300 text-slate-950 font-extrabold text-xs"
              >
                {adjusting ? 'Mentés...' : 'Végrehajtás'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Refund Confirmation Modal */}
      {refundTargetTx && (
        <div className="fixed inset-0 z-[75] bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-4">
          <form
            onSubmit={(e) => void handleConfirmRefund(e)}
            className="w-full max-w-md rounded-3xl border border-rose-400/35 bg-[#081734] p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-extrabold text-white">
                Vásárlás visszatérítése
              </h3>
              <button
                type="button"
                onClick={() => setRefundTargetTx(null)}
                className="p-1 text-slate-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-3 rounded-xl bg-[#040e21] border border-rose-400/20 text-xs space-y-1">
              <p className="font-bold text-white">
                {refundTargetTx.userDisplayName || refundTargetTx.userId}
              </p>
              <p className="text-slate-300">
                Csomag: {refundTargetTx.packageName || 'HóCoin csomag'} ·{' '}
                {refundTargetTx.amountHuf.toLocaleString('hu-HU')} Ft
              </p>
              <p className="text-rose-300 font-mono font-bold">
                Levonandó jóváírás: -{refundTargetTx.coinsDelta.toLocaleString('hu-HU')} HóCoin
              </p>
            </div>

            <div>
              <label className="block text-xs font-semibold text-sky-200 mb-1">
                Visszatérítés indoka
              </label>
              <input
                type="text"
                required
                maxLength={300}
                value={refundReason}
                onChange={(e) => setRefundReason(e.target.value)}
                className="w-full min-h-[42px] px-3.5 rounded-xl bg-[#040e21] border border-sky-200/25 text-sm text-white"
              />
            </div>

            <div className="flex gap-2.5">
              <button
                type="button"
                onClick={() => setRefundTargetTx(null)}
                className="flex-1 min-h-[42px] rounded-xl border border-sky-200/20 text-xs font-bold text-slate-300"
              >
                Mégse
              </button>
              <button
                type="submit"
                disabled={refunding}
                className="flex-1 min-h-[42px] rounded-xl bg-rose-500 text-white font-extrabold text-xs"
              >
                {refunding ? 'Visszatérítés...' : 'Visszatérítés jóváhagyása'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
