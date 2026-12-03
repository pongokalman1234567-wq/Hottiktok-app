import { useEffect, useMemo, useState } from 'react';
import { collection, onSnapshot, orderBy, query } from 'firebase/firestore';
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  Clock,
  Edit3,
  FileText,
  Image as ImageIcon,
  Megaphone,
  Plus,
  Save,
  Send,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  Wrench,
  X,
} from 'lucide-react';
import { ADMIN_EMAIL, auth, db } from '../lib/firebase';
import {
  getHoKozlemenyTypeLabel,
  HO_KOZLEMENY_TYPES,
  ownerDeleteHoKozlemeny,
  ownerPublishScheduledHoKozlemeny,
  ownerSaveHoKozlemeny,
  uploadMediaFile,
  verifyOwnerServerAccess,
} from '../services/hotiktokService';
import {
  HoKozlemeny,
  HoKozlemenyStatus,
  HoKozlemenyType,
  PublicProfile,
} from '../types';

interface HoKozlemenyManagerProps {
  currentUserProfile: PublicProfile | null;
  onNotifyToast: (msg: string) => void;
}

function toMs(ts: unknown): number {
  if (!ts) return 0;
  if (typeof ts === 'number') return ts;
  if (typeof ts === 'object' && ts !== null) {
    const t = ts as { seconds?: number; toMillis?: () => number };
    if (typeof t.toMillis === 'function') return t.toMillis();
    if (typeof t.seconds === 'number') return t.seconds * 1000;
  }
  return 0;
}

function formatDateHu(ts: unknown): string {
  const ms = toMs(ts);
  if (!ms) return 'Most';
  return new Date(ms).toLocaleString('hu-HU', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function toLocalDateTimeInputValue(ms: number): string {
  if (!ms) return '';
  const d = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
}

function getTypeStyle(type: HoKozlemenyType) {
  switch (type) {
    case 'unnepi_uzenet':
      return {
        badge: 'bg-sky-400/15 border-sky-300/35 text-sky-200',
        icon: <Sparkles className="w-4 h-4 text-sky-300" />,
      };
    case 'uj_funkcio':
      return {
        badge: 'bg-emerald-400/15 border-emerald-300/35 text-emerald-200',
        icon: <Plus className="w-4 h-4 text-emerald-300" />,
      };
    case 'karbantartas':
      return {
        badge: 'bg-amber-400/15 border-amber-300/35 text-amber-200',
        icon: <Wrench className="w-4 h-4 text-amber-300" />,
      };
    case 'esemeny':
      return {
        badge: 'bg-indigo-400/15 border-indigo-300/35 text-indigo-200',
        icon: <CalendarClock className="w-4 h-4 text-indigo-300" />,
      };
    case 'fontos_tajekoztatas':
      return {
        badge: 'bg-rose-400/15 border-rose-300/35 text-rose-200',
        icon: <AlertTriangle className="w-4 h-4 text-rose-300" />,
      };
  }
}

export function HoKozlemenyManager({
  currentUserProfile,
  onNotifyToast,
}: HoKozlemenyManagerProps) {
  const [verifying, setVerifying] = useState(true);
  const [serverVerified, setServerVerified] = useState(false);
  const [verifyError, setVerifyError] = useState('');

  const [announcements, setAnnouncements] = useState<HoKozlemeny[]>([]);
  const [statusFilter, setStatusFilter] = useState<'all' | HoKozlemenyStatus>('all');

  // Editor State
  const [editingItem, setEditingItem] = useState<HoKozlemeny | null>(null);
  const [type, setType] = useState<HoKozlemenyType>('unnepi_uzenet');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [scheduleEnabled, setScheduleEnabled] = useState(false);
  const [scheduledInput, setScheduledInput] = useState('');
  const [uploadingImage, setUploadingImage] = useState(false);
  const [submittingMode, setSubmittingMode] = useState<'draft' | 'schedule' | 'publish' | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [formError, setFormError] = useState('');

  // Mandatory Server-Side Owner Verification before rendering or subscribing
  useEffect(() => {
    let cancelled = false;
    async function checkOwner() {
      setVerifying(true);
      const user = auth.currentUser;
      if (!user || !user.emailVerified || user.email?.toLowerCase() !== ADMIN_EMAIL) {
        if (!cancelled) {
          setServerVerified(false);
          setVerifyError('A HóKözlemény szerkesztőt kizárólag a weboldal tulajdonosa használhatja.');
          setVerifying(false);
        }
        return;
      }
      const res = await verifyOwnerServerAccess();
      if (!cancelled) {
        setServerVerified(res.isOwner);
        setVerifyError(res.error || '');
        setVerifying(false);
      }
    }
    void checkOwner();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!serverVerified) return;

    const unsub = onSnapshot(
      query(collection(db, 'hokozlemenyek'), orderBy('updatedAt', 'desc')),
      (snap) => {
        setAnnouncements(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<HoKozlemeny, 'id'>),
          }))
        );
      },
      (err) => {
        onNotifyToast(err instanceof Error ? err.message : 'Közlemények betöltése sikertelen.');
      }
    );

    return () => unsub();
  }, [serverVerified]);

  const filteredAnnouncements = useMemo(() => {
    if (statusFilter === 'all') return announcements;
    return announcements.filter((a) => a.status === statusFilter);
  }, [announcements, statusFilter]);

  const resetEditor = () => {
    setEditingItem(null);
    setType('unnepi_uzenet');
    setTitle('');
    setBody('');
    setImageUrl('');
    setScheduleEnabled(false);
    setScheduledInput('');
    setFormError('');
  };

  const loadIntoEditor = (item: HoKozlemeny) => {
    setEditingItem(item);
    setType(item.type);
    setTitle(item.title);
    setBody(item.body);
    setImageUrl(item.imageUrl || '');
    const schedMs = toMs(item.scheduledAt);
    if (item.status === 'scheduled' && schedMs) {
      setScheduleEnabled(true);
      setScheduledInput(toLocalDateTimeInputValue(schedMs));
    } else {
      setScheduleEnabled(false);
      setScheduledInput('');
    }
    setFormError('');
  };

  const handleImageFileChange = async (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setFormError('Kérlek válassz JPG, PNG vagy WebP képfájlt!');
      return;
    }
    setUploadingImage(true);
    setFormError('');
    try {
      const uploaded = await uploadMediaFile(file);
      setImageUrl(uploaded.url);
      onNotifyToast('Kép sikeresen feltöltve a közleményhez!');
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'A kép feltöltése sikertelen.');
    } finally {
      setUploadingImage(false);
    }
  };

  const handleSubmit = async (mode: 'draft' | 'schedule' | 'publish') => {
    const user = auth.currentUser;
    if (!user || !serverVerified) return;

    setFormError('');
    let scheduledAtDate: Date | null = null;
    if (mode === 'schedule') {
      if (!scheduledInput) {
        setFormError('Válassz ki egy dátumot és időpontot az időzített közzétételhez!');
        return;
      }
      scheduledAtDate = new Date(scheduledInput);
      if (Number.isNaN(scheduledAtDate.getTime())) {
        setFormError('Érvénytelen időpont formátum.');
        return;
      }
    }

    setSubmittingMode(mode);
    try {
      const res = await ownerSaveHoKozlemeny({
        ownerUid: user.uid,
        ownerEmail: user.email || ADMIN_EMAIL,
        ownerName: currentUserProfile?.displayName || 'HóTikTok Tulajdonos',
        existing: editingItem,
        type,
        title,
        body,
        imageUrl,
        mode,
        scheduledAtDate,
      });

      if (res.status === 'published') {
        onNotifyToast(
          editingItem?.status === 'published'
            ? 'Közlemény frissítve és szinkronizálva az értesítésekkel!'
            : 'Közlemény közzétéve! Minden felhasználó értesítései között megjelent.'
        );
      } else if (res.status === 'scheduled') {
        onNotifyToast('Időzített HóKözlemény elmentve!');
      } else {
        onNotifyToast('Piszkozat elmentve!');
      }
      resetEditor();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Mentési hiba történt.');
    } finally {
      setSubmittingMode(null);
    }
  };

  if (verifying) {
    return (
      <div className="rounded-2xl border border-sky-200/20 bg-[#040e21]/90 p-10 text-center space-y-3">
        <ShieldCheck className="w-8 h-8 text-sky-300 mx-auto animate-pulse" />
        <p className="text-sm font-bold text-white">Tulajdonosi jogosultság ellenőrzése...</p>
      </div>
    );
  }

  if (!serverVerified) {
    return (
      <div className="rounded-2xl border border-rose-400/35 bg-[#040e21]/95 p-8 text-center space-y-3">
        <ShieldAlert className="w-9 h-9 text-rose-400 mx-auto" />
        <h3 className="font-display text-lg font-extrabold text-white">Hozzáférés megtagadva</h3>
        <p className="text-xs sm:text-sm text-slate-300 max-w-md mx-auto">
          {verifyError || 'A HóKözlemény létrehozása és kezelése kizárólag a weboldal tulajdonosa számára érhető el.'}
        </p>
      </div>
    );
  }

  const draftCount = announcements.filter((a) => a.status === 'draft').length;
  const scheduledCount = announcements.filter((a) => a.status === 'scheduled').length;
  const publishedCount = announcements.filter((a) => a.status === 'published').length;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="rounded-2xl border border-sky-200/25 bg-gradient-to-r from-[#0d2757]/90 via-[#081a3d]/90 to-[#06132b]/90 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 text-xs font-bold text-amber-300">
            <Megaphone className="w-4 h-4" />
            <span>HóKözlemény Rendszer · Kizárólagos tulajdonosi szerkesztő</span>
          </div>
          <h3 className="font-display text-xl sm:text-2xl font-extrabold text-white">
            {editingItem ? 'HóKözlemény szerkesztése' : 'HóKözlemény létrehozása'}
          </h3>
          <p className="text-xs text-slate-300">
            Ünnepi üzenetek, új funkciók, karbantartások, események és fontos tájékoztatások közzététele minden felhasználó értesítései közé.
          </p>
        </div>

        {editingItem && (
          <button
            type="button"
            onClick={resetEditor}
            className="min-h-[40px] px-4 rounded-xl border border-sky-200/25 text-xs font-bold text-sky-100 hover:bg-sky-400/10 flex items-center gap-1.5 self-start sm:self-auto"
          >
            <X className="w-4 h-4" />
            <span>Szerkesztés megszakítása</span>
          </button>
        )}
      </div>

      {/* Editor Card */}
      <div className="rounded-2xl border border-sky-200/25 bg-[#040e21]/90 p-5 sm:p-6 space-y-5">
        {/* 1. Type Selector */}
        <div className="space-y-2">
          <label className="block text-xs font-bold text-sky-200 uppercase tracking-wider">
            1. Közlemény típusa *
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
            {HO_KOZLEMENY_TYPES.map((t) => {
              const selected = type === t.value;
              const style = getTypeStyle(t.value);
              return (
                <button
                  key={t.value}
                  type="button"
                  onClick={() => setType(t.value)}
                  className={`p-3 rounded-xl border text-left transition-all flex flex-col gap-1.5 ${
                    selected
                      ? 'border-sky-300 bg-sky-400/15 ring-1 ring-sky-300/60 shadow-lg'
                      : 'border-sky-200/15 bg-[#081734]/80 hover:border-sky-200/35'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-1.5 text-xs font-extrabold text-white">
                      {style.icon}
                      <span>{t.label}</span>
                    </span>
                    {selected && <CheckCircle2 className="w-3.5 h-3.5 text-sky-300 shrink-0" />}
                  </div>
                  <p className="text-[11px] text-slate-400 leading-snug">{t.shortDesc}</p>
                </button>
              );
            })}
          </div>
        </div>

        {/* 2. Title & Body */}
        <div className="space-y-4">
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-xs font-bold text-sky-200">2. Közlemény címe *</label>
              <span className="text-[11px] text-slate-400 font-mono">{title.length}/120</span>
            </div>
            <input
              type="text"
              maxLength={120}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="pl. Megérkezett a HóTikTok Téli Frissítés!"
              className="w-full min-h-[44px] px-4 rounded-xl bg-[#081734] border border-sky-200/25 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-sky-300"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-xs font-bold text-sky-200">3. Közlemény szövege *</label>
              <span className="text-[11px] text-slate-400 font-mono">{body.length}/4000</span>
            </div>
            <textarea
              rows={5}
              maxLength={4000}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder="Írd meg részletesen a közlemény szövegét a HóTikTok közösség számára..."
              className="w-full p-4 rounded-xl bg-[#081734] border border-sky-200/25 text-sm text-white placeholder:text-slate-500 leading-relaxed focus:outline-none focus:border-sky-300"
            />
          </div>
        </div>

        {/* 3. Optional Image Upload or URL */}
        <div className="space-y-2.5">
          <label className="block text-xs font-bold text-sky-200">
            4. Kép csatolása (opcionális)
          </label>
          <div className="flex flex-col sm:flex-row gap-3">
            <label className="min-h-[44px] px-4 rounded-xl border border-sky-300/35 bg-sky-400/10 hover:bg-sky-400/20 text-xs font-bold text-sky-100 flex items-center justify-center gap-2 cursor-pointer shrink-0 transition-colors">
              <Upload className="w-4 h-4 text-sky-300" />
              <span>{uploadingImage ? 'Kép feltöltése...' : 'Kép feltöltése gépről / mobilról'}</span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                disabled={uploadingImage}
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  void handleImageFileChange(f);
                  e.target.value = '';
                }}
                className="hidden"
              />
            </label>

            <div className="relative flex-1">
              <ImageIcon className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="url"
                maxLength={500}
                value={imageUrl}
                onChange={(e) => setImageUrl(e.target.value)}
                placeholder="Vagy illessz be egy kép URL-t (https://...)"
                className="w-full min-h-[44px] pl-10 pr-10 rounded-xl bg-[#081734] border border-sky-200/25 text-xs sm:text-sm text-white placeholder:text-slate-500"
              />
              {imageUrl && (
                <button
                  type="button"
                  onClick={() => setImageUrl('')}
                  aria-label="Kép eltávolítása"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-slate-400 hover:text-white"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>

          {imageUrl && (
            <div className="rounded-xl overflow-hidden border border-sky-200/20 bg-[#081734] max-w-md">
              <img
                src={imageUrl}
                alt="Közlemény előnézeti kép"
                className="w-full max-h-48 object-cover"
              />
            </div>
          )}
        </div>

        {/* 4. Scheduled Publish Option */}
        <div className="rounded-xl border border-sky-200/15 bg-[#081734]/80 p-4 space-y-3">
          <label className="flex items-center gap-2.5 cursor-pointer text-xs font-bold text-white">
            <input
              type="checkbox"
              checked={scheduleEnabled}
              onChange={(e) => setScheduleEnabled(e.target.checked)}
              className="w-4 h-4 accent-sky-400"
            />
            <CalendarClock className="w-4 h-4 text-sky-300" />
            <span>Időzített közzététel beállítása</span>
          </label>

          {scheduleEnabled && (
            <div className="flex flex-col sm:flex-row sm:items-center gap-3 pt-1">
              <input
                type="datetime-local"
                value={scheduledInput}
                onChange={(e) => setScheduledInput(e.target.value)}
                className="min-h-[42px] px-3.5 rounded-xl bg-[#040e21] border border-sky-200/25 text-xs sm:text-sm text-white"
              />
              <p className="text-[11px] text-slate-300">
                A megadott időpont elérésekor a rendszer automatikusan közzéteszi a közleményt és értesíti a felhasználókat.
              </p>
            </div>
          )}
        </div>

        {formError && (
          <div className="rounded-xl border border-rose-400/35 bg-rose-500/15 px-4 py-3 text-xs text-rose-200">
            {formError}
          </div>
        )}

        {/* Action Buttons */}
        <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-sky-200/15">
          <button
            type="button"
            disabled={submittingMode !== null || uploadingImage}
            onClick={() => void handleSubmit('publish')}
            className="min-h-[46px] px-5 rounded-xl bg-gradient-to-r from-sky-300 via-sky-200 to-slate-100 hover:from-sky-200 hover:to-white text-slate-950 font-extrabold text-xs sm:text-sm flex items-center gap-2 shadow-lg disabled:opacity-50"
          >
            <Send className="w-4 h-4" />
            <span>
              {submittingMode === 'publish'
                ? 'Közzététel...'
                : editingItem?.status === 'published'
                ? 'Módosítások közzététele'
                : 'Közlemény közzététele'}
            </span>
          </button>

          <button
            type="button"
            disabled={submittingMode !== null || uploadingImage}
            onClick={() => void handleSubmit('draft')}
            className="min-h-[46px] px-4 rounded-xl border border-sky-200/25 bg-[#081734] hover:bg-sky-400/10 text-sky-100 font-bold text-xs sm:text-sm flex items-center gap-2 disabled:opacity-50"
          >
            <Save className="w-4 h-4 text-sky-300" />
            <span>{submittingMode === 'draft' ? 'Mentés...' : 'Piszkozat mentése'}</span>
          </button>

          {scheduleEnabled && (
            <button
              type="button"
              disabled={submittingMode !== null || uploadingImage}
              onClick={() => void handleSubmit('schedule')}
              className="min-h-[46px] px-4 rounded-xl border border-amber-300/40 bg-amber-400/15 hover:bg-amber-400/25 text-amber-200 font-bold text-xs sm:text-sm flex items-center gap-2 disabled:opacity-50"
            >
              <Clock className="w-4 h-4 text-amber-300" />
              <span>
                {submittingMode === 'schedule' ? 'Időzítés...' : 'Időzített közzététel mentése'}
              </span>
            </button>
          )}
        </div>
      </div>

      {/* Existing Announcements Management List */}
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h4 className="font-display text-lg font-extrabold text-white flex items-center gap-2">
            <FileText className="w-5 h-5 text-sky-300" />
            <span>Kezelt HóKözlemények ({announcements.length})</span>
          </h4>

          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            {[
              { id: 'all', label: `Összes (${announcements.length})` },
              { id: 'published', label: `Közzétéve (${publishedCount})` },
              { id: 'scheduled', label: `Időzített (${scheduledCount})` },
              { id: 'draft', label: `Piszkozatok (${draftCount})` },
            ].map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setStatusFilter(f.id as 'all' | HoKozlemenyStatus)}
                className={`min-h-[36px] px-3 rounded-lg text-xs font-bold whitespace-nowrap transition-colors ${
                  statusFilter === f.id
                    ? 'bg-sky-400 text-slate-950'
                    : 'bg-[#040e21] border border-sky-200/15 text-slate-300 hover:text-white'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        {filteredAnnouncements.length === 0 ? (
          <div className="rounded-2xl border border-sky-200/15 bg-[#040e21]/80 p-8 text-center text-sm text-slate-400">
            Még nincs megjeleníthető HóKözlemény ebben a kategóriában.
          </div>
        ) : (
          <div className="space-y-3">
            {filteredAnnouncements.map((item) => {
              const style = getTypeStyle(item.type);
              return (
                <div
                  key={item.id}
                  className="rounded-2xl border border-sky-200/20 bg-[#040e21]/90 p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                >
                  <div className="flex items-start gap-3.5 min-w-0">
                    {item.imageUrl ? (
                      <img
                        src={item.imageUrl}
                        alt={item.title}
                        className="w-16 h-16 rounded-xl object-cover border border-sky-200/20 shrink-0"
                      />
                    ) : (
                      <div className="w-12 h-12 rounded-xl bg-[#081734] border border-sky-200/20 flex items-center justify-center shrink-0">
                        {style.icon}
                      </div>
                    )}

                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span
                          className={`px-2 py-0.5 rounded-md border text-[11px] font-bold inline-flex items-center gap-1 ${style.badge}`}
                        >
                          {getHoKozlemenyTypeLabel(item.type)}
                        </span>

                        {item.status === 'published' && (
                          <span className="px-2 py-0.5 rounded-md bg-emerald-500/15 border border-emerald-400/30 text-[11px] font-bold text-emerald-300">
                            Közzétéve
                          </span>
                        )}
                        {item.status === 'scheduled' && (
                          <span className="px-2 py-0.5 rounded-md bg-amber-400/15 border border-amber-300/35 text-[11px] font-bold text-amber-200 flex items-center gap-1">
                            <Clock className="w-3 h-3" />
                            <span>Időzítve: {formatDateHu(item.scheduledAt)}</span>
                          </span>
                        )}
                        {item.status === 'draft' && (
                          <span className="px-2 py-0.5 rounded-md bg-slate-600/30 border border-slate-500/30 text-[11px] font-bold text-slate-300">
                            Piszkozat
                          </span>
                        )}
                      </div>

                      <h5 className="font-display text-base font-extrabold text-white truncate">
                        {item.title}
                      </h5>
                      <p className="text-xs text-slate-300 line-clamp-2 whitespace-pre-line">
                        {item.body}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {item.status === 'published'
                          ? `Közzétéve: ${formatDateHu(item.publishedAt || item.updatedAt)}`
                          : `Utoljára módosítva: ${formatDateHu(item.updatedAt)}`}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {item.status !== 'published' && (
                      <button
                        type="button"
                        onClick={async () => {
                          const user = auth.currentUser;
                          if (!user) return;
                          try {
                            if (item.status === 'scheduled') {
                              await ownerPublishScheduledHoKozlemeny(item, user.uid);
                            } else {
                              await ownerSaveHoKozlemeny({
                                ownerUid: user.uid,
                                ownerEmail: user.email || ADMIN_EMAIL,
                                ownerName:
                                  currentUserProfile?.displayName || 'HóTikTok Tulajdonos',
                                existing: item,
                                type: item.type,
                                title: item.title,
                                body: item.body,
                                imageUrl: item.imageUrl,
                                mode: 'publish',
                              });
                            }
                            onNotifyToast(
                              'Közlemény közzétéve és kiküldve az értesítések közé!'
                            );
                          } catch (err) {
                            onNotifyToast(
                              err instanceof Error ? err.message : 'Közzététel sikertelen.'
                            );
                          }
                        }}
                        className="min-h-[38px] px-3 rounded-xl bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-extrabold text-xs flex items-center gap-1.5"
                      >
                        <Send className="w-3.5 h-3.5" />
                        <span>Közzététel most</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => loadIntoEditor(item)}
                      className="min-h-[38px] px-3 rounded-xl border border-sky-200/25 text-xs font-bold text-sky-100 hover:bg-sky-400/10 flex items-center gap-1.5"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>Szerkesztés</span>
                    </button>

                    {confirmDeleteId !== item.id ? (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(item.id)}
                        className="min-h-[38px] px-3 rounded-xl border border-rose-400/30 text-xs font-bold text-rose-300 hover:bg-rose-500/15 flex items-center gap-1"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Törlés</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await ownerDeleteHoKozlemeny(item);
                            if (editingItem?.id === item.id) resetEditor();
                            setConfirmDeleteId(null);
                            onNotifyToast('HóKözlemény törölve.');
                          } catch (err) {
                            onNotifyToast(
                              err instanceof Error ? err.message : 'Törlés sikertelen.'
                            );
                          }
                        }}
                        className="min-h-[38px] px-3 rounded-xl bg-rose-500 text-white text-xs font-extrabold"
                      >
                        Biztosan törlöd?
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
