import React, { useMemo } from 'react';
import { motion } from 'motion/react';
import { Clock, RotateCcw } from 'lucide-react';
import { findCategoryLabel, findGovernorateLabel } from '../data/egyptLocations.ts';
import { AnimatedNumber } from './MotionPrimitives.tsx';
import type { DiscoveryJob, Language } from '../types/mersad.ts';

const JOB_STATUS_LABELS: Record<string, { ar: string; en: string }> = {
  completed: { ar: 'مكتمل', en: 'completed' },
  running: { ar: 'قيد التشغيل', en: 'running' },
  paused: { ar: 'متوقف مؤقتًا', en: 'paused' },
  cancelled: { ar: 'ملغى', en: 'cancelled' },
  failed: { ar: 'فشل', en: 'failed' },
};

interface DiscoveryHistoryViewProps {
  lang: Language;
  jobs: DiscoveryJob[];
  onRepeatSearch: (job: DiscoveryJob) => void;
}

export const DiscoveryHistoryView: React.FC<DiscoveryHistoryViewProps> = ({
  lang,
  jobs,
  onRepeatSearch,
}) => {
  const isAr = lang === 'ar';

  const summary = useMemo(() => {
    let totalNew = 0;
    let totalDup = 0;
    for (const j of jobs) {
      totalNew += j.newAdded || 0;
      totalDup += j.duplicatesSkipped || 0;
    }
    return { runs: jobs.length, totalNew, totalDup };
  }, [jobs]);

  const formatTimestamp = (ts: unknown) => {
    const seconds = (ts as { seconds?: number } | undefined)?.seconds;
    if (!seconds) return isAr ? 'الآن' : 'Just now';
    return new Date(seconds * 1000).toLocaleString(isAr ? 'ar-EG' : 'en-US', {
      dateStyle: 'medium',
      timeStyle: 'short',
    });
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-[var(--text-primary)]">
          {isAr ? 'سجل الاكتشاف' : 'Discovery History'}
        </h1>
      </div>

      {jobs.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="mersad-card rounded-xl p-4 flex items-center justify-between">
            <span className="text-xs text-[var(--text-secondary)]">
              {isAr ? 'عمليات البحث' : 'Total Runs'}
            </span>
            <span className="font-mono text-2xl font-bold tabular-nums text-[var(--text-primary)]">
              <AnimatedNumber value={summary.runs} />
            </span>
          </div>
          <div className="mersad-card rounded-xl p-4 flex items-center justify-between">
            <span className="text-xs text-[var(--text-secondary)]">
              {isAr ? 'عملاء جدد' : 'New Added'}
            </span>
            <span className="font-mono text-2xl font-bold tabular-nums text-[var(--status-success)]">
              +<AnimatedNumber value={summary.totalNew} />
            </span>
          </div>
          <div className="mersad-card rounded-xl p-4 flex items-center justify-between">
            <span className="text-xs text-[var(--text-secondary)]">
              {isAr ? 'تكرارات مستبعدة' : 'Duplicates Skipped'}
            </span>
            <span className="font-mono text-2xl font-bold tabular-nums text-[var(--accent-text)]">
              <AnimatedNumber value={summary.totalDup} />
            </span>
          </div>
        </div>
      )}

      <div className="mersad-card rounded-xl overflow-hidden">
        {jobs.length === 0 ? (
          <div className="p-12 text-center space-y-2">
            <Clock className="w-7 h-7 text-[var(--text-secondary)] mx-auto" />
            <p className="text-sm text-[var(--text-secondary)]">
              {isAr ? 'لا توجد عمليات مسجلة بعد.' : 'No discovery runs yet.'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-start">
              <thead className="bg-[var(--bg-subtle)] border-b border-[var(--border-hairline)] text-xs text-[var(--text-secondary)]">
                <tr>
                  <th className="py-3.5 px-4 text-start font-semibold">{isAr ? 'التاريخ' : 'Date'}</th>
                  <th className="py-3.5 px-4 text-start font-semibold">
                    {isAr ? 'النطاق' : 'Scope'}
                  </th>
                  <th className="py-3.5 px-4 text-start font-semibold">
                    {isAr ? 'التصنيفات' : 'Categories'}
                  </th>
                  <th className="py-3.5 px-4 text-start font-semibold">{isAr ? 'المزود' : 'Provider'}</th>
                  <th className="py-3.5 px-4 text-start font-semibold">{isAr ? 'الحالة' : 'Status'}</th>
                  <th className="py-3.5 px-4 text-end font-semibold">{isAr ? 'النتائج' : 'Results'}</th>
                  <th className="py-3.5 px-4 text-end font-semibold" />
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-hairline)]">
                {jobs.map((job, idx) => {
                  const statusColor =
                    job.status === 'completed'
                      ? 'text-[var(--status-success)]'
                      : job.status === 'failed'
                        ? 'text-[var(--status-danger)]'
                        : 'text-[var(--status-warning)]';

                  return (
                    <motion.tr
                      key={job.id}
                      initial={{ opacity: 0, y: 5 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.18, delay: Math.min(idx * 0.025, 0.25) }}
                      className="hover:bg-[var(--bg-elevated)]/45 transition-colors"
                    >
                      <td className="py-3.5 px-4 text-xs text-[var(--text-secondary)] whitespace-nowrap font-mono">
                        {formatTimestamp(job.createdAt)}
                      </td>
                      <td className="py-3.5 px-4 text-xs text-[var(--text-primary)] max-w-[220px]">
                        <p className="truncate font-semibold">
                          {job.governorates.map((g) => findGovernorateLabel(g, lang)).join('، ')}
                        </p>
                        {job.cities.length > 0 && (
                          <p className="text-[var(--text-secondary)] truncate mt-0.5">
                            {job.cities.join('، ')}
                          </p>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-xs text-[var(--text-primary)] max-w-[200px]">
                        <p className="truncate">
                          {job.categories.map((c) => findCategoryLabel(c, lang)).join('، ')}
                        </p>
                        {job.keywords && (
                          <p className="text-[var(--text-secondary)] truncate mt-0.5">
                            {job.keywords}
                          </p>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-xs text-[var(--text-secondary)] whitespace-nowrap">
                        {job.provider === 'google_places'
                          ? 'Google Places'
                          : 'Gemini Search'}
                      </td>
                      <td className={`py-3.5 px-4 text-xs font-semibold whitespace-nowrap ${statusColor}`}>
                        {JOB_STATUS_LABELS[job.status]?.[lang] || job.status}
                        <span className="text-[var(--text-secondary)] font-mono font-normal block">
                          {job.batchesCompleted}/{job.totalBatches}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-xs text-end font-mono tabular-nums whitespace-nowrap">
                        <span className="text-[var(--status-success)] font-bold block">
                          +{job.newAdded} {isAr ? 'جديد' : 'new'}
                        </span>
                        <span className="text-[var(--text-secondary)]">
                          {job.duplicatesSkipped} {isAr ? 'مكرر' : 'dup'}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-end whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => onRepeatSearch(job)}
                          className="h-8 inline-flex items-center gap-1.5 px-3.5 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-hairline)] text-xs font-semibold text-[var(--accent-text)] hover:bg-[var(--volt)] hover:text-[var(--volt-ink)] hover:border-transparent transition-all cursor-pointer"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>{isAr ? 'إعادة' : 'Repeat'}</span>
                        </button>
                      </td>
                    </motion.tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
