import { useState } from 'react';
import { Flag, X } from 'lucide-react';
import { submitModerationReport } from '../services/hotiktokService';
import { PublicProfile } from '../types';

interface ReportModalProps {
  target: {
    targetType: 'video' | 'comment' | 'user' | 'live_stream' | 'live_comment';
    targetId: string;
    videoId?: string;
    streamId?: string;
    label: string;
  } | null;
  reporter: PublicProfile | null;
  onClose: () => void;
  onSubmitted: () => void;
}

const PRESET_REASONS = [
  'Kéretlen reklám vagy spam',
  'Sértő vagy zaklató tartalom',
  'Kiskorúakra veszélyes vagy nem megfelelő tartalom',
  'Nem karácsonyi / félrevezető tartalom',
  'Szerzői jogi probléma',
];

export function ReportModal({ target, reporter, onClose, onSubmitted }: ReportModalProps) {
  const [selectedReason, setSelectedReason] = useState(PRESET_REASONS[0]);
  const [customNote, setCustomNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  if (!target || !reporter) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError('');
    try {
      const fullReason = customNote.trim()
        ? `${selectedReason}: ${customNote.trim()}`
        : selectedReason;
      await submitModerationReport({
        targetType: target.targetType,
        targetId: target.targetId,
        videoId: target.videoId,
        streamId: target.streamId,
        reporter,
        reason: fullReason,
      });
      onSubmitted();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Nem sikerült elküldeni a jelentést.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-2xl bg-[#071630] border border-sky-300/25 p-6 shadow-2xl space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-amber-300 font-display font-bold">
            <Flag className="w-4 h-4" />
            <h3>Tartalom jelentése</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Bezárás"
            className="min-h-[40px] min-w-[40px] rounded-lg flex items-center justify-center text-slate-300 hover:bg-sky-400/10"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <p className="text-xs text-slate-300">
          Jelentett elem: <span className="text-white font-medium">{target.label}</span>
        </p>

        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="space-y-2">
            {PRESET_REASONS.map((r) => (
              <label
                key={r}
                className="flex items-center gap-2.5 p-2.5 rounded-xl bg-[#040e21] border border-sky-300/15 cursor-pointer text-sm text-slate-200"
              >
                <input
                  type="radio"
                  name="reportReason"
                  checked={selectedReason === r}
                  onChange={() => setSelectedReason(r)}
                  className="accent-sky-400"
                />
                <span>{r}</span>
              </label>
            ))}
          </div>

          <textarea
            rows={2}
            maxLength={200}
            value={customNote}
            onChange={(e) => setCustomNote(e.target.value)}
            placeholder="További részletek a moderátoroknak (opcionális)..."
            className="w-full p-3 rounded-xl bg-[#040e21] border border-sky-300/20 text-sm text-white focus:outline-none focus:border-sky-400"
          />

          {error && <p className="text-xs text-rose-300">{error}</p>}

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[42px] px-4 rounded-xl border border-sky-300/20 text-sm text-slate-300"
            >
              Mégsem
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="min-h-[42px] px-5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-sm"
            >
              {submitting ? 'Küldés...' : 'Jelentés beküldése'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
