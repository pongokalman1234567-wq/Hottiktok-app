import { useEffect, useMemo, useState } from 'react';
import { collection, onSnapshot } from 'firebase/firestore';
import {
  BarChart3,
  CheckCircle,
  Coins,
  Eye,
  Flag,
  PowerOff,
  Radio,
  Search,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Users,
} from 'lucide-react';
import { DEFAULT_HOELO_SETTINGS } from '../data/defaults';
import { db } from '../lib/firebase';
import {
  adminSaveHoEloSettings,
  adminSaveLivePermission,
  adminStopLiveStream,
  adminToggleFeaturedLiveStream,
  adminUpdateReport,
} from '../services/hotiktokService';
import {
  HoEloSetting,
  LiveStreamItem,
  LiveStreamPermission,
  PublicProfile,
  ReportItem,
} from '../types';

interface HoEloAdminPanelProps {
  currentAdminEmail: string;
  profiles: PublicProfile[];
  reports: ReportItem[];
  onWatchLiveStream: (stream: LiveStreamItem) => void;
  onNotifyToast: (msg: string) => void;
}

export function HoEloAdminPanel({
  currentAdminEmail,
  profiles,
  reports,
  onWatchLiveStream,
  onNotifyToast,
}: HoEloAdminPanelProps) {
  const [section, setSection] = useState<'streams' | 'permissions' | 'reports' | 'stats'>('streams');
  const [allStreams, setAllStreams] = useState<LiveStreamItem[]>([]);
  const [permissionsMap, setPermissionsMap] = useState<Map<string, LiveStreamPermission>>(new Map());
  const [settings, setSettings] = useState<HoEloSetting>(DEFAULT_HOELO_SETTINGS);
  const [disabledMsgDraft, setDisabledMsgDraft] = useState(
    DEFAULT_HOELO_SETTINGS.disabledMessage || ''
  );
  const [stopReasonDraft, setStopReasonDraft] = useState(
    'Szabályzat- vagy kiskorú-védelmi okból az adminisztráció leállította az adást.'
  );
  const [userSearch, setUserSearch] = useState('');

  useEffect(() => {
    const unsubStreams = onSnapshot(
      collection(db, 'liveStreams'),
      (snap) => {
        const items = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<LiveStreamItem, 'id'>),
        }));
        items.sort((a, b) => {
          if (a.status === 'live' && b.status !== 'live') return -1;
          if (a.status !== 'live' && b.status === 'live') return 1;
          const aSec = (a.startedAt as { seconds?: number } | undefined)?.seconds || 0;
          const bSec = (b.startedAt as { seconds?: number } | undefined)?.seconds || 0;
          return bSec - aSec;
        });
        setAllStreams(items);
      },
      () => {}
    );

    const unsubPerms = onSnapshot(
      collection(db, 'livePermissions'),
      (snap) => {
        const next = new Map<string, LiveStreamPermission>();
        snap.docs.forEach((d) => {
          next.set(d.id, d.data() as LiveStreamPermission);
        });
        setPermissionsMap(next);
      },
      () => {}
    );

    const unsubSettings = onSnapshot(
      collection(db, 'liveSettings'),
      (snap) => {
        const globalDoc = snap.docs.find((d) => d.id === 'global');
        if (globalDoc) {
          const data = globalDoc.data() as HoEloSetting;
          setSettings(data);
          setDisabledMsgDraft(data.disabledMessage || DEFAULT_HOELO_SETTINGS.disabledMessage || '');
        }
      },
      () => {}
    );

    return () => {
      unsubStreams();
      unsubPerms();
      unsubSettings();
    };
  }, []);

  const activeStreams = useMemo(
    () => allStreams.filter((s) => s.status === 'live'),
    [allStreams]
  );

  const liveReports = useMemo(
    () =>
      reports.filter(
        (r) => r.targetType === 'live_stream' || r.targetType === 'live_comment'
      ),
    [reports]
  );

  const openLiveReportsCount = useMemo(
    () => liveReports.filter((r) => r.status === 'open').length,
    [liveReports]
  );

  const aggregateStats = useMemo(() => {
    return allStreams.reduce(
      (acc, s) => ({
        totalStreams: acc.totalStreams + 1,
        activeCount: acc.activeCount + (s.status === 'live' ? 1 : 0),
        currentViewers: acc.currentViewers + (s.status === 'live' ? s.viewersCount || 0 : 0),
        maxPeak: Math.max(acc.maxPeak, s.peakViewersCount || 0),
        totalLikes: acc.totalLikes + (s.likesCount || 0),
        totalGiftCoins: acc.totalGiftCoins + (s.giftsCoinTotal || 0),
      }),
      {
        totalStreams: 0,
        activeCount: 0,
        currentViewers: 0,
        maxPeak: 0,
        totalLikes: 0,
        totalGiftCoins: 0,
      }
    );
  }, [allStreams]);

  const filteredProfiles = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    return profiles
      .filter((p) => !p.isBanned)
      .filter((p) =>
        !q
          ? true
          : p.displayName.toLowerCase().includes(q) || p.username.toLowerCase().includes(q)
      );
  }, [profiles, userSearch]);

  return (
    <div className="space-y-5">
      {/* Header & Section Switcher */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-sky-300/15">
        <div>
          <h3 className="font-display text-xl font-extrabold text-white flex items-center gap-2">
            <Radio className="w-5 h-5 text-rose-400" />
            <span>HóÉlő Tulajdonosi Kezelőfelület</span>
          </h3>
          <p className="text-xs text-slate-400 mt-0.5">
            Aktív adások felügyelete, azonnali leállítás, kiemelés, kiskorú-védelmi jogosultságok és statisztikák.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {[
            { id: 'streams' as const, label: `Élő adások (${activeStreams.length})` },
            { id: 'permissions' as const, label: 'Jogosultságok & Kiskorú-védelem' },
            { id: 'reports' as const, label: `Jelentések (${openLiveReportsCount})` },
            { id: 'stats' as const, label: 'Statisztikák' },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setSection(item.id)}
              className={`min-h-[38px] px-3.5 rounded-xl text-xs font-bold border transition-colors ${
                section === item.id
                  ? 'bg-sky-400 text-slate-950 border-sky-300'
                  : 'bg-[#040e21] border-sky-300/20 text-slate-300 hover:text-white'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {/* 1. ACTIVE & RECENT STREAMS */}
      {section === 'streams' && (
        <div className="space-y-4">
          <div className="rounded-2xl bg-[#040e21] border border-sky-300/15 p-3.5 space-y-2">
            <label className="block text-xs font-semibold text-sky-200">
              Alapértelmezett indoklás adminisztrátori leállításhoz
            </label>
            <input
              type="text"
              maxLength={240}
              value={stopReasonDraft}
              onChange={(e) => setStopReasonDraft(e.target.value)}
              className="w-full min-h-[40px] px-3 rounded-xl bg-[#081734] border border-sky-300/20 text-xs text-white"
            />
          </div>

          {allStreams.length === 0 ? (
            <p className="text-sm text-slate-400 py-8 text-center">
              Még nem indult HóÉlő közvetítés az adatbázisban.
            </p>
          ) : (
            <div className="divide-y divide-sky-300/10">
              {allStreams.map((s) => (
                <div
                  key={s.id}
                  className="py-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <img
                      src={s.coverUrl}
                      alt={s.title}
                      className="w-16 h-11 rounded-xl object-cover border border-sky-300/20 shrink-0"
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-extrabold ${
                            s.status === 'live'
                              ? 'bg-rose-500 text-white'
                              : s.status === 'stopped_by_admin'
                              ? 'bg-amber-400/20 text-amber-200'
                              : 'bg-slate-700 text-slate-300'
                          }`}
                        >
                          {s.status === 'live'
                            ? 'ÉLŐ'
                            : s.status === 'stopped_by_admin'
                            ? 'ADMIN LEÁLLÍTOTTA'
                            : 'BEFEJEZVE'}
                        </span>
                        <p className="font-semibold text-sm text-white truncate">{s.title}</p>
                      </div>
                      <p className="text-xs text-slate-400 mt-0.5">
                        {s.hostDisplayName} (@{s.hostUsername}) · {s.category} ·{' '}
                        <span className="font-mono tabular-nums text-sky-200">
                          {s.viewersCount} néző (csúcs: {s.peakViewersCount}) · {s.giftsCoinTotal} HóCoin
                        </span>
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 flex-wrap shrink-0">
                    <button
                      type="button"
                      onClick={() => onWatchLiveStream(s)}
                      className="min-h-[36px] px-3 rounded-lg bg-[#040e21] border border-sky-300/25 text-sky-200 hover:text-white text-xs font-bold flex items-center gap-1.5"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>Megtekintés</span>
                    </button>

                    <button
                      type="button"
                      onClick={async () => {
                        await adminToggleFeaturedLiveStream(s.id, !s.isFeatured);
                        onNotifyToast(
                          !s.isFeatured
                            ? 'Élő adás kiemelve a HóÉlő élén!'
                            : 'Kiemelés eltávolítva.'
                        );
                      }}
                      className={`min-h-[36px] px-3 rounded-lg text-xs font-bold flex items-center gap-1.5 ${
                        s.isFeatured
                          ? 'bg-amber-300 text-slate-950'
                          : 'border border-sky-300/25 text-sky-200'
                      }`}
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>{s.isFeatured ? 'Kiemelt' : 'Kiemelés'}</span>
                    </button>

                    {s.status === 'live' && (
                      <button
                        type="button"
                        onClick={async () => {
                          await adminStopLiveStream({
                            streamId: s.id,
                            reason: stopReasonDraft,
                          });
                          onNotifyToast('Élő közvetítés azonnal leállítva!');
                        }}
                        className="min-h-[36px] px-3 rounded-lg bg-rose-500 hover:bg-rose-400 text-white text-xs font-bold flex items-center gap-1.5"
                      >
                        <PowerOff className="w-3.5 h-3.5" />
                        <span>Azonnali leállítás</span>
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 2. PERMISSIONS & MINOR SAFETY */}
      {section === 'permissions' && (
        <div className="space-y-5">
          {/* Global HóÉlő Switches */}
          <div className="rounded-2xl bg-[#040e21] border border-sky-300/20 p-4 space-y-3">
            <div className="flex items-center gap-2 text-sky-200 font-display font-bold text-sm">
              <Settings className="w-4 h-4" />
              <h4>Globális HóÉlő rendszerbeállítások</h4>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="flex items-center justify-between gap-3 p-3 rounded-xl bg-[#081734] border border-sky-300/15 cursor-pointer">
                <div>
                  <p className="text-xs font-bold text-white">HóÉlő közvetítések engedélyezve</p>
                  <p className="text-[11px] text-slate-400">
                    Kikapcsoláskor a felhasználók nem indíthatnak új élőt.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={settings.isLiveEnabled}
                  onChange={async (e) => {
                    await adminSaveHoEloSettings({
                      isLiveEnabled: e.target.checked,
                      requireAdminApprovalToStream: settings.requireAdminApprovalToStream,
                      disabledMessage: disabledMsgDraft,
                      ownerEmail: currentAdminEmail,
                    });
                    onNotifyToast(
                      e.target.checked ? 'HóÉlő közvetítések bekapcsolva!' : 'HóÉlő közvetítések szüneteltetve.'
                    );
                  }}
                  className="w-4 h-4 accent-sky-400"
                />
              </label>

              <label className="flex items-center justify-between gap-3 p-3 rounded-xl bg-[#081734] border border-sky-300/15 cursor-pointer">
                <div>
                  <p className="text-xs font-bold text-white">Előzetes tulajdonosi jóváhagyás</p>
                  <p className="text-[11px] text-slate-400">
                    Csak külön jóváhagyott felhasználók indíthatnak adást.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={settings.requireAdminApprovalToStream}
                  onChange={async (e) => {
                    await adminSaveHoEloSettings({
                      isLiveEnabled: settings.isLiveEnabled,
                      requireAdminApprovalToStream: e.target.checked,
                      disabledMessage: disabledMsgDraft,
                      ownerEmail: currentAdminEmail,
                    });
                    onNotifyToast('Jóváhagyási mód frissítve.');
                  }}
                  className="w-4 h-4 accent-sky-400"
                />
              </label>
            </div>

            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                maxLength={240}
                value={disabledMsgDraft}
                onChange={(e) => setDisabledMsgDraft(e.target.value)}
                placeholder="Üzenet a felhasználóknak szünet esetén..."
                className="flex-1 min-h-[40px] px-3 rounded-xl bg-[#081734] border border-sky-300/20 text-xs text-white"
              />
              <button
                type="button"
                onClick={async () => {
                  await adminSaveHoEloSettings({
                    isLiveEnabled: settings.isLiveEnabled,
                    requireAdminApprovalToStream: settings.requireAdminApprovalToStream,
                    disabledMessage: disabledMsgDraft,
                    ownerEmail: currentAdminEmail,
                  });
                  onNotifyToast('HóÉlő üzenet mentve.');
                }}
                className="min-h-[40px] px-4 rounded-xl bg-sky-400 text-slate-950 font-bold text-xs"
              >
                Üzenet mentése
              </button>
            </div>
          </div>

          {/* Per-User Streaming & Minor Protection Controls */}
          <div className="space-y-3">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
                placeholder="Felhasználó keresése jogosultság-kezeléshez..."
                className="w-full min-h-[40px] pl-9 pr-3 rounded-xl bg-[#040e21] border border-sky-300/20 text-xs text-white"
              />
            </div>

            <div className="divide-y divide-sky-300/10">
              {filteredProfiles.map((p) => {
                const perm = permissionsMap.get(p.uid);
                const canLive = perm ? perm.canGoLive : !settings.requireAdminApprovalToStream;
                const minorRestricted = Boolean(perm?.isMinorRestricted);

                return (
                  <div
                    key={p.uid}
                    className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <img
                        src={p.avatarUrl || '/images/santa_welcome.jpg'}
                        alt={p.displayName}
                        className="w-9 h-9 rounded-full object-cover border border-sky-300/30 shrink-0"
                      />
                      <div className="min-w-0">
                        <p className="font-semibold text-sm text-white truncate">
                          {p.displayName}{' '}
                          <span className="text-xs text-slate-400">@{p.username}</span>
                        </p>
                        <div className="flex flex-wrap items-center gap-1.5 mt-0.5 text-[11px]">
                          <span
                            className={`font-semibold ${
                              minorRestricted
                                ? 'text-rose-300'
                                : canLive
                                ? 'text-emerald-300'
                                : 'text-amber-300'
                            }`}
                          >
                            {minorRestricted
                              ? 'Kiskorú-védelmi korlátozás aktív'
                              : canLive
                              ? 'Élő adás engedélyezve'
                              : 'Élőzés megvonva / jóváhagyásra vár'}
                          </span>
                          {perm?.ageConfirmed18Plus && (
                            <span className="text-sky-300">· 18+ nyilatkozat kész</span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 flex-wrap shrink-0">
                      <button
                        type="button"
                        onClick={async () => {
                          const nextCan = !canLive;
                          await adminSaveLivePermission({
                            targetProfile: p,
                            canGoLive: nextCan,
                            isMinorRestricted: minorRestricted,
                            ageConfirmed18Plus: perm?.ageConfirmed18Plus ?? nextCan,
                            revokedReason: nextCan
                              ? ''
                              : 'Adminisztrátor visszavonta az élőzési jogosultságot.',
                            adminEmail: currentAdminEmail,
                          });
                          onNotifyToast(
                            nextCan
                              ? `${p.displayName} élőzési joga engedélyezve.`
                              : `${p.displayName} élőzési joga megvonva.`
                          );
                        }}
                        className={`min-h-[34px] px-3 rounded-lg text-xs font-bold flex items-center gap-1 ${
                          canLive && !minorRestricted
                            ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/30'
                            : 'bg-sky-400/20 text-sky-200 border border-sky-300/30'
                        }`}
                      >
                        <Users className="w-3.5 h-3.5" />
                        <span>{canLive && !minorRestricted ? 'Jog megvonása' : 'Élő engedélyezése'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={async () => {
                          const nextMinor = !minorRestricted;
                          await adminSaveLivePermission({
                            targetProfile: p,
                            canGoLive: nextMinor ? false : true,
                            isMinorRestricted: nextMinor,
                            ageConfirmed18Plus: nextMinor ? false : Boolean(perm?.ageConfirmed18Plus),
                            revokedReason: nextMinor
                              ? 'Kiskorú-védelmi korlátozás bekapcsolva.'
                              : '',
                            adminEmail: currentAdminEmail,
                          });
                          onNotifyToast(
                            nextMinor
                              ? `Kiskorú-védelmi korlátozás bekapcsolva: @${p.username}`
                              : `Kiskorú-védelmi korlátozás feloldva: @${p.username}`
                          );
                        }}
                        className={`min-h-[34px] px-3 rounded-lg text-xs font-bold flex items-center gap-1 ${
                          minorRestricted
                            ? 'bg-rose-500 text-white'
                            : 'bg-rose-500/15 border border-rose-400/30 text-rose-200'
                        }`}
                      >
                        {minorRestricted ? (
                          <ShieldCheck className="w-3.5 h-3.5" />
                        ) : (
                          <ShieldAlert className="w-3.5 h-3.5" />
                        )}
                        <span>
                          {minorRestricted ? 'Kiskorú tiltás feloldása' : 'Kiskorú-védelmi tiltás'}
                        </span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* 3. LIVE REPORTS */}
      {section === 'reports' && (
        <div className="space-y-3">
          {liveReports.length === 0 ? (
            <p className="text-sm text-slate-400 py-8 text-center">
              Nincs HóÉlővel kapcsolatos bejelentés.
            </p>
          ) : (
            <div className="divide-y divide-sky-300/10">
              {liveReports.map((rep) => (
                <div
                  key={rep.id}
                  className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 text-xs">
                      <Flag className="w-3.5 h-3.5 text-amber-300" />
                      <span className="font-bold text-sky-200 uppercase">{rep.targetType}</span>
                      <span className="text-slate-400">· Jelentette: @{rep.reporterUsername}</span>
                      <span
                        className={`font-bold ${
                          rep.status === 'open'
                            ? 'text-amber-300'
                            : rep.status === 'resolved'
                            ? 'text-emerald-300'
                            : 'text-slate-400'
                        }`}
                      >
                        · {rep.status === 'open' ? 'Nyitott' : rep.status === 'resolved' ? 'Megoldva' : 'Elutasítva'}
                      </span>
                    </div>
                    <p className="text-sm text-white">{rep.reason}</p>
                    <p className="text-xs text-slate-400">
                      Cél: {rep.targetId} {rep.streamId ? `(Adás: ${rep.streamId})` : ''}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 flex-wrap shrink-0">
                    {rep.streamId && (
                      <button
                        type="button"
                        onClick={async () => {
                          if (!rep.streamId) return;
                          await adminStopLiveStream({
                            streamId: rep.streamId,
                            reason: `Felhasználói jelentés alapján leállítva: ${rep.reason.slice(0, 120)}`,
                          });
                          await adminUpdateReport(rep.id, 'resolved', 'Élő adás leállítva.');
                          onNotifyToast('Adás leállítva és jelentés megoldva.');
                        }}
                        className="px-3 py-1.5 rounded-lg bg-rose-500/20 text-rose-200 text-xs font-bold"
                      >
                        Adás leállítása
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={async () => {
                        await adminUpdateReport(rep.id, 'resolved', 'HóÉlő moderáció elvégezve.');
                        onNotifyToast('Jelentés megoldva.');
                      }}
                      className="px-3 py-1.5 rounded-lg bg-emerald-500/20 text-emerald-200 text-xs font-bold flex items-center gap-1"
                    >
                      <CheckCircle className="w-3.5 h-3.5" />
                      <span>Megoldva</span>
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await adminUpdateReport(rep.id, 'dismissed', 'Elutasítva admin által.');
                        onNotifyToast('Jelentés elutasítva.');
                      }}
                      className="px-3 py-1.5 rounded-lg border border-sky-300/20 text-slate-300 text-xs"
                    >
                      Elutasítás
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 4. AGGREGATE STATS */}
      {section === 'stats' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            {[
              { label: 'Aktív adások', value: aggregateStats.activeCount, icon: <Radio className="w-4 h-4 text-rose-300" /> },
              { label: 'Nézők jelenleg', value: aggregateStats.currentViewers, icon: <Eye className="w-4 h-4 text-sky-300" /> },
              { label: 'Összes adás', value: aggregateStats.totalStreams, icon: <BarChart3 className="w-4 h-4 text-sky-300" /> },
              { label: 'Rekord csúcs néző', value: aggregateStats.maxPeak, icon: <Users className="w-4 h-4 text-emerald-300" /> },
              { label: 'Összes élő lájk', value: aggregateStats.totalLikes, icon: <Sparkles className="w-4 h-4 text-rose-300" /> },
              { label: 'Ajándék HóCoin', value: aggregateStats.totalGiftCoins, icon: <Coins className="w-4 h-4 text-amber-300" /> },
            ].map((kpi) => (
              <div
                key={kpi.label}
                className="rounded-2xl bg-[#040e21] border border-sky-300/20 p-4 space-y-1.5"
              >
                <div className="flex items-center justify-between text-slate-400 text-xs">
                  <span>{kpi.label}</span>
                  {kpi.icon}
                </div>
                <p className="font-mono tabular-nums text-2xl font-extrabold text-white">
                  {kpi.value.toLocaleString('hu-HU')}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
