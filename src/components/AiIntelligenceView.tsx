import React, { useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  Loader2,
  Sparkles,
  Square,
} from 'lucide-react';
import { findCategoryLabel, findGovernorateLabel } from '../data/egyptLocations.ts';
import { TIER_LABELS, WEBSITE_STATUS_LABELS } from '../i18n/translations.ts';
import { apiPost } from '../services/apiClient.ts';
import { recordAuditLog, saveLeadAiAnalysis } from '../services/firestoreService.ts';
import { AnimatedNumber } from './MotionPrimitives.tsx';
import type { BusinessLead, Language, LeadAiAnalysis } from '../types/mersad.ts';

interface AiIntelligenceViewProps {
  uid: string;
  lang: Language;
  leads: BusinessLead[];
  onSelectLead: (lead: BusinessLead) => void;
  onLeadsMutated: () => Promise<void>;
}

export const AiIntelligenceView: React.FC<AiIntelligenceViewProps> = ({
  uid,
  lang,
  leads,
  onSelectLead,
  onLeadsMutated,
}) => {
  const isAr = lang === 'ar';
  const [filterMode, setFilterMode] = useState<'pending' | 'analyzed' | 'all'>('pending');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [runningLeadId, setRunningLeadId] = useState<string | null>(null);
  const [batchRunning, setBatchRunning] = useState(false);
  const [batchProgress, setBatchProgress] = useState<{ done: number; total: number } | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const stopBatchRef = useRef(false);

  const activeLeads = useMemo(
    () => leads.filter((l) => l.leadStatus !== 'Archived'),
    [leads]
  );

  const stats = useMemo(() => {
    const analyzed = activeLeads.filter((l) => l.aiAnalysis !== null).length;
    const pending = activeLeads.length - analyzed;
    const highPotentialAnalyzed = activeLeads.filter(
      (l) => l.aiAnalysis !== null && l.opportunityTier === 'High potential'
    ).length;
    return { analyzed, pending, highPotentialAnalyzed };
  }, [activeLeads]);

  const visibleLeads = useMemo(() => {
    if (filterMode === 'pending') return activeLeads.filter((l) => !l.aiAnalysis);
    if (filterMode === 'analyzed') return activeLeads.filter((l) => Boolean(l.aiAnalysis));
    return activeLeads;
  }, [activeLeads, filterMode]);

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const toggleSelectAllVisible = () => {
    if (visibleLeads.length === 0) return;
    const allVisibleSelected = visibleLeads.every((l) => selectedIds.includes(l.id));
    if (allVisibleSelected) {
      const visibleSet = new Set(visibleLeads.map((l) => l.id));
      setSelectedIds((prev) => prev.filter((id) => !visibleSet.has(id)));
    } else {
      setSelectedIds((prev) =>
        Array.from(new Set([...prev, ...visibleLeads.map((l) => l.id)]))
      );
    }
  };

  const runSingleAnalysis = async (lead: BusinessLead) => {
    setRunningLeadId(lead.id);
    setErrorMsg(null);
    try {
      const res = await apiPost<{ analysis: LeadAiAnalysis }>('/api/ai/analyze', {
        lead,
        lang,
      });
      await saveLeadAiAnalysis(uid, lead.id, res.analysis);
      await recordAuditLog(
        uid,
        'ai_analyze_lead',
        'business',
        lead.id,
        `Ran Gemini lead analysis for ${lead.name}`
      );
      await onLeadsMutated();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'AI analysis failed');
    } finally {
      setRunningLeadId(null);
    }
  };

  const runBatchAnalysis = async (targetLeads: BusinessLead[]) => {
    if (targetLeads.length === 0) return;
    stopBatchRef.current = false;
    setBatchRunning(true);
    setErrorMsg(null);
    setBatchProgress({ done: 0, total: targetLeads.length });

    let done = 0;
    try {
      for (const lead of targetLeads) {
        if (stopBatchRef.current) break;
        setRunningLeadId(lead.id);
        const res = await apiPost<{ analysis: LeadAiAnalysis }>('/api/ai/analyze', {
          lead,
          lang,
        });
        await saveLeadAiAnalysis(uid, lead.id, res.analysis);
        done += 1;
        setBatchProgress({ done, total: targetLeads.length });
        await new Promise((r) => setTimeout(r, 250));
      }
      await recordAuditLog(
        uid,
        'ai_batch_analysis',
        'business',
        targetLeads[0].id,
        `Completed Gemini batch analysis for ${done}/${targetLeads.length} leads`
      );
      setSelectedIds([]);
      await onLeadsMutated();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Batch AI analysis interrupted');
      await onLeadsMutated();
    } finally {
      setRunningLeadId(null);
      setBatchRunning(false);
    }
  };

  const pendingQueue = activeLeads.filter((l) => !l.aiAnalysis);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[var(--text-primary)]">
            {isAr ? 'الذكاء التحليلي (Gemini)' : 'AI Intelligence'}
          </h1>
          <p className="text-sm text-[var(--text-secondary)] mt-1">
            {isAr
              ? 'تحليل منظم للفرص التجارية عبر 8 معايير.'
              : 'Structured 8-point Gemini lead evaluation.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {batchRunning ? (
            <button
              type="button"
              onClick={() => {
                stopBatchRef.current = true;
              }}
              className="h-10 inline-flex items-center gap-2 px-5 rounded-lg bg-rose-500/15 border border-rose-500/30 text-xs font-bold text-[var(--status-danger)]"
            >
              <Square className="w-3.5 h-3.5" />
              <span>{isAr ? 'إيقاف' : 'Stop'}</span>
            </button>
          ) : (
            <>
              {selectedIds.length > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    runBatchAnalysis(activeLeads.filter((l) => selectedIds.includes(l.id)))
                  }
                  className="h-10 inline-flex items-center gap-2 px-5 rounded-lg mersad-btn-primary text-xs font-bold"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>
                    {isAr
                      ? `تحليل (${selectedIds.length})`
                      : `Analyze (${selectedIds.length})`}
                  </span>
                </button>
              )}
              <button
                type="button"
                disabled={pendingQueue.length === 0}
                onClick={() => runBatchAnalysis(pendingQueue.slice(0, 5))}
                className="h-10 inline-flex items-center gap-2 px-5 rounded-lg mersad-btn-volt text-xs font-bold disabled:opacity-40"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>
                  {isAr
                    ? `تحليل أفضل ${Math.min(5, pendingQueue.length)}`
                    : `Analyze Top ${Math.min(5, pendingQueue.length)}`}
                </span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Summary KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
          className="mersad-card rounded-xl p-5"
        >
          <p className="text-xs font-medium text-[var(--text-secondary)]">
            {isAr ? 'بانتظار التحليل الذكي' : 'Pending AI Analysis'}
          </p>
          <p className="text-3xl font-bold font-mono tabular-nums text-[var(--status-warning)] mt-2">
            <AnimatedNumber value={stats.pending} />
          </p>
        </motion.div>
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.2, delay: 0.05, ease: [0.16, 1, 0.3, 1] }}
          className="mersad-card rounded-xl p-5"
        >
          <p className="text-xs font-medium text-[var(--text-secondary)]">
            {isAr ? 'تم تحليلها بالكامل' : 'Analyzed by Gemini'}
          </p>
          <p className="text-3xl font-bold font-mono tabular-nums text-[var(--accent-text)] mt-2">
            <AnimatedNumber value={stats.analyzed} />
          </p>
        </motion.div>
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.2, delay: 0.1, ease: [0.16, 1, 0.3, 1] }}
          className="mersad-card rounded-xl p-5"
        >
          <p className="text-xs font-medium text-[var(--text-secondary)]">
            {isAr ? 'فرص عالية محللة' : 'High Potential Analyzed'}
          </p>
          <p className="text-3xl font-bold font-mono tabular-nums text-[var(--status-success)] mt-2">
            <AnimatedNumber value={stats.highPotentialAnalyzed} />
          </p>
        </motion.div>
      </div>

      {batchProgress && batchRunning && (
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          className="mersad-card rounded-xl p-5 space-y-2.5 border-[var(--border-strong)]"
        >
          <div className="flex items-center justify-between text-xs text-[var(--text-primary)]">
            <span className="inline-flex items-center gap-2 font-medium">
              <Loader2 className="w-4 h-4 animate-spin text-[var(--accent-text)]" />
              {isAr ? 'جارٍ تنفيذ التحليل الذكي للدفعة...' : 'Running Gemini batch analysis...'}
            </span>
            <span className="font-mono font-bold tabular-nums">
              {batchProgress.done} / {batchProgress.total}
            </span>
          </div>
          <div className="w-full h-2 bg-[var(--bg-elevated)] rounded-full overflow-hidden">
            <div
              className="h-full bg-[var(--volt)] mersad-progress-flow transition-all duration-300"
              style={{
                width: `${Math.round(
                  (batchProgress.done / Math.max(1, batchProgress.total)) * 100
                )}%`,
              }}
            />
          </div>
        </motion.div>
      )}

      {errorMsg && (
        <div className="bg-rose-500/10 border border-rose-500/30 rounded-2xl p-4 flex items-center gap-2 text-xs text-[var(--status-danger)]">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Filter Tabs + Select All */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 p-1 rounded-lg bg-[var(--bg-secondary)] border border-[var(--border-hairline)] text-xs">
          {(
            [
              {
                id: 'pending',
                labelAr: `بانتظار التحليل (${stats.pending})`,
                labelEn: `Pending (${stats.pending})`,
              },
              {
                id: 'analyzed',
                labelAr: `المحللة (${stats.analyzed})`,
                labelEn: `Analyzed (${stats.analyzed})`,
              },
              {
                id: 'all',
                labelAr: `الكل (${activeLeads.length})`,
                labelEn: `All (${activeLeads.length})`,
              },
            ] as const
          ).map((tab) => {
            const active = filterMode === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilterMode(tab.id)}
                className={`relative h-8 px-4 rounded-md font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  active
                    ? 'text-[var(--volt-ink)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="mersad-ai-tab"
                    transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                    className="absolute inset-0 rounded-md bg-[var(--volt)]"
                  />
                )}
                <span className="relative z-10">{isAr ? tab.labelAr : tab.labelEn}</span>
              </button>
            );
          })}
        </div>

        {visibleLeads.length > 0 && (
          <button
            type="button"
            onClick={toggleSelectAllVisible}
            className="h-8 px-4 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-hairline)] text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--border-strong)] transition-colors"
          >
            {visibleLeads.every((l) => selectedIds.includes(l.id))
              ? isAr
                ? 'إلغاء تحديد الكل'
                : 'Deselect All'
              : isAr
                ? 'تحديد الكل'
                : 'Select All Visible'}
          </button>
        )}
      </div>

      {/* Unified Queue List */}
      <div className="mersad-card rounded-xl overflow-hidden">
        {visibleLeads.length === 0 ? (
          <div className="p-12 text-center text-sm text-[var(--text-secondary)]">
            {isAr ? 'لا توجد شركات في هذه القائمة حاليًا.' : 'No leads in this queue view.'}
          </div>
        ) : (
          <div className="divide-y divide-[var(--border-hairline)]">
            {visibleLeads.map((lead, idx) => {
              const isThisRunning = runningLeadId === lead.id;
              return (
                <motion.div
                  key={lead.id}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.18, delay: Math.min(idx * 0.025, 0.25) }}
                  className="p-5 space-y-3 hover:bg-[var(--bg-elevated)]/30 transition-colors"
                >
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="flex items-start gap-3 min-w-0 flex-1">
                      <input
                        type="checkbox"
                        checked={selectedIds.includes(lead.id)}
                        onChange={() => toggleSelect(lead.id)}
                        className="mt-1 rounded border-[var(--border-hairline)]"
                      />
                      <div className="min-w-0">
                        <button
                          type="button"
                          onClick={() => onSelectLead(lead)}
                          className="font-display text-base font-bold text-[var(--text-primary)] hover:text-[var(--accent-text)] inline-flex items-center gap-1.5 text-start transition-colors"
                        >
                          <span className="truncate">{lead.name}</span>
                          <ExternalLink className="w-3.5 h-3.5 shrink-0 opacity-60" />
                        </button>
                        <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                          {findCategoryLabel(lead.category, lang)} ·{' '}
                          {findGovernorateLabel(lead.governorate, lang)} ·{' '}
                          {WEBSITE_STATUS_LABELS[lead.websiteStatus][lang]} ·{' '}
                          <span className="font-mono font-bold text-[var(--accent-text)]">
                            {lead.opportunityScore}/100 ({TIER_LABELS[lead.opportunityTier][lang]})
                          </span>
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={batchRunning || isThisRunning}
                      onClick={() => runSingleAnalysis(lead)}
                      className="h-9 inline-flex items-center gap-1.5 px-4 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-hairline)] text-xs font-bold text-[var(--accent-text)] hover:border-[var(--border-strong)] disabled:opacity-50 shrink-0 transition-colors"
                    >
                      {isThisRunning ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : lead.aiAnalysis ? (
                        <CheckCircle2 className="w-3.5 h-3.5 text-[var(--status-success)]" />
                      ) : (
                        <Sparkles className="w-3.5 h-3.5" />
                      )}
                      <span>
                        {isThisRunning
                          ? isAr
                            ? 'جارٍ التحليل...'
                            : 'Analyzing...'
                          : lead.aiAnalysis
                            ? isAr
                              ? 'إعادة التحليل'
                              : 'Re-analyze'
                            : isAr
                              ? 'تحليل الآن'
                              : 'Analyze'}
                      </span>
                    </button>
                  </div>

                  {lead.aiAnalysis && (
                    <div className="bg-[var(--bg-subtle)] rounded-xl p-4 grid grid-cols-1 md:grid-cols-2 gap-4 text-xs ms-6 border border-[var(--border-hairline)]">
                      <div>
                        <p className="text-[var(--accent-text)] font-bold mb-1">
                          {isAr ? 'ملخص النشاط والفرصة' : 'Summary & Opportunity'}
                        </p>
                        <p className="text-[var(--text-primary)] leading-relaxed">
                          {lead.aiAnalysis.opportunityExplanation}
                        </p>
                      </div>
                      <div>
                        <p className="text-[var(--status-success)] font-bold mb-1">
                          {isAr ? 'الخدمات المقترحة' : 'Recommended Services'}
                        </p>
                        <p className="text-[var(--text-secondary)]">
                          {lead.aiAnalysis.recommendedServices.join(' · ')}
                        </p>
                        <p className="text-[var(--text-secondary)] font-mono mt-2">
                          {isAr ? 'الثقة:' : 'Confidence:'}{' '}
                          {isAr
                            ? lead.aiAnalysis.confidenceLevel === 'high'
                              ? 'عالية'
                              : lead.aiAnalysis.confidenceLevel === 'medium'
                                ? 'متوسطة'
                                : lead.aiAnalysis.confidenceLevel === 'low'
                                  ? 'منخفضة'
                                  : lead.aiAnalysis.confidenceLevel
                            : lead.aiAnalysis.confidenceLevel}
                        </p>
                      </div>
                    </div>
                  )}
                </motion.div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
