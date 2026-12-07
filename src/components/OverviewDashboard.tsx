import React, { useMemo } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { motion } from 'motion/react';
import {
  AlertCircle,
  ArrowUpLeft,
  ArrowUpRight,
  CheckCircle2,
  Compass,
  Globe,
  Layers,
  MapPin,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import { findCategoryLabel, findGovernorateLabel } from '../data/egyptLocations.ts';
import { STATUS_LABELS, TIER_LABELS, WEBSITE_STATUS_LABELS } from '../i18n/translations.ts';
import { AnimatedNumber } from './MotionPrimitives.tsx';
import type { LeadsFilterState } from './LeadsWorkspace.tsx';
import type {
  AppView,
  BusinessLead,
  DiscoveryJob,
  IntegrationStatusItem,
  Language,
} from '../types/mersad.ts';

const JOB_STATUS_LABELS: Record<string, { ar: string; en: string }> = {
  completed: { ar: 'مكتمل', en: 'completed' },
  running: { ar: 'قيد التشغيل', en: 'running' },
  paused: { ar: 'متوقف مؤقتًا', en: 'paused' },
  cancelled: { ar: 'ملغى', en: 'cancelled' },
  failed: { ar: 'فشل', en: 'failed' },
};

interface OverviewDashboardProps {
  leads: BusinessLead[];
  jobs: DiscoveryJob[];
  integrations: IntegrationStatusItem[];
  lang: Language;
  loading: boolean;
  onNavigate: (view: AppView) => void;
  onSelectLead: (lead: BusinessLead) => void;
  onQuickFilterLeads?: (preset: Partial<LeadsFilterState>) => void;
}

export const OverviewDashboard: React.FC<OverviewDashboardProps> = ({
  leads,
  jobs,
  integrations,
  lang,
  loading,
  onNavigate,
  onSelectLead,
  onQuickFilterLeads,
}) => {
  const isAr = lang === 'ar';

  const metrics = useMemo(() => {
    const activeLeads = leads.filter((l) => l.leadStatus !== 'Archived');
    const total = activeLeads.length;
    const newLeads = activeLeads.filter((l) => l.leadStatus === 'New').length;
    const qualified = activeLeads.filter(
      (l) =>
        l.leadStatus === 'Qualified' ||
        l.leadStatus === 'Interested' ||
        l.leadStatus === 'Converted'
    ).length;
    const awaitingReview = activeLeads.filter(
      (l) => l.leadStatus === 'New' || l.leadStatus === 'Under Review'
    ).length;
    const highPotential = activeLeads.filter((l) => l.opportunityTier === 'High potential').length;
    const withVerifiedWebsite = activeLeads.filter(
      (l) => l.websiteStatus === 'verified_website'
    ).length;
    const withoutIdentifiedWebsite = activeLeads.filter(
      (l) => l.websiteStatus === 'no_website' || l.websiteStatus === 'social_only'
    ).length;
    const aiAnalyzedCount = activeLeads.filter((l) => Boolean(l.aiAnalysis)).length;
    const verifiedCount = activeLeads.filter((l) => l.verificationStatus === 'verified').length;
    const noWebsitePct = total > 0 ? Math.round((withoutIdentifiedWebsite / total) * 100) : 0;
    const aiAnalyzedPct = total > 0 ? Math.round((aiAnalyzedCount / total) * 100) : 0;
    const verifiedPct = total > 0 ? Math.round((verifiedCount / total) * 100) : 0;

    const govCounts: Record<string, number> = {};
    const catCounts: Record<string, number> = {};
    const dayCounts: Record<string, number> = {};
    const uniqueGovs = new Set<string>();

    for (const lead of activeLeads) {
      const govLabel = findGovernorateLabel(lead.governorate, lang);
      govCounts[govLabel] = (govCounts[govLabel] || 0) + 1;
      uniqueGovs.add(govLabel);

      const catLabel = findCategoryLabel(lead.category, lang);
      catCounts[catLabel] = (catCounts[catLabel] || 0) + 1;

      const sec = (lead.createdAt as { seconds?: number } | undefined)?.seconds;
      const dateStr = sec
        ? new Date(sec * 1000).toISOString().slice(0, 10)
        : new Date().toISOString().slice(0, 10);
      dayCounts[dateStr] = (dayCounts[dateStr] || 0) + 1;
    }

    const byGovernorate = Object.entries(govCounts)
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 7);

    const byCategory = Object.entries(catCounts)
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 7);

    const activityTimeline = Object.entries(dayCounts)
      .map(([date, count]) => ({ date, count }))
      .sort((a, b) => a.date.localeCompare(b.date))
      .slice(-14);

    return {
      total,
      newLeads,
      qualified,
      awaitingReview,
      highPotential,
      withVerifiedWebsite,
      withoutIdentifiedWebsite,
      aiAnalyzedCount,
      verifiedCount,
      noWebsitePct,
      aiAnalyzedPct,
      verifiedPct,
      coveredGovsCount: uniqueGovs.size,
      byGovernorate,
      byCategory,
      activityTimeline,
    };
  }, [leads, lang]);

  const recentLeads = useMemo(() => {
    return [...leads]
      .sort((a, b) => {
        const ta = (a.createdAt as { seconds?: number } | undefined)?.seconds || 0;
        const tb = (b.createdAt as { seconds?: number } | undefined)?.seconds || 0;
        return tb - ta;
      })
      .slice(0, 6);
  }, [leads]);

  const ArrowIcon = isAr ? ArrowUpLeft : ArrowUpRight;

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="h-16 mersad-card rounded-xl opacity-60" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-32 mersad-card rounded-xl opacity-60" />
          ))}
        </div>
      </div>
    );
  }

  const coveragePct = Math.round((metrics.coveredGovsCount / 27) * 100);
  const circumference = 2 * Math.PI * 26;
  const strokeDashoffset = circumference - (coveragePct / 100) * circumference;

  return (
    <div className="space-y-6">
      {/* Executive Overview Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-[var(--border-hairline)]">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5">
            <span className="font-mono text-[11px] uppercase tracking-wider text-[var(--accent-text)] font-semibold">
              {isAr ? 'مركز القيادة · السوق المصري' : 'COMMAND OVERVIEW · EGYPT'}
            </span>
            <button
              type="button"
              onClick={() => onQuickFilterLeads?.({})}
              className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-[var(--accent-soft)] text-[var(--accent-text)] font-mono text-xs font-bold tabular-nums hover:opacity-85 transition-opacity cursor-pointer"
            >
              <AnimatedNumber value={metrics.total} />
              <span className="font-sans font-semibold">
                {isAr ? 'شركة نشطة' : 'active'}
              </span>
            </button>
          </div>
          <h1 className="font-display text-2xl sm:text-[26px] font-extrabold text-[var(--text-primary)] leading-tight">
            {isAr ? 'اكتشف فرص الويب غير المستغلة' : 'Untapped Web Opportunities'}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => onNavigate('leads')}
            className="h-10 inline-flex items-center gap-1.5 px-4 rounded-lg bg-[var(--bg-surface)] hover:bg-[var(--bg-elevated)] border border-[var(--border-hairline)] text-[var(--text-primary)] text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer"
          >
            <span>{isAr ? 'العملاء' : 'All Leads'}</span>
            <ArrowIcon className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onNavigate('discover')}
            className="h-10 inline-flex items-center gap-2 px-5 rounded-lg mersad-btn-volt text-xs font-bold whitespace-nowrap cursor-pointer"
          >
            <Compass className="w-4 h-4" />
            <span>{isAr ? 'اكتشاف جديد' : 'New Discovery'}</span>
          </button>
        </div>
      </div>

      {/* 4-Column Executive KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 items-stretch">
        {/* Tile 1: Prime Website Gap */}
        <BentoTile
          index={0}
          icon={<Globe className="w-4 h-4 text-[var(--status-success)]" />}
          kicker={isAr ? 'أولوية قصوى' : 'TOP GAP'}
          title={isAr ? 'بدون موقع إلكتروني' : 'No Website'}
          value={metrics.withoutIdentifiedWebsite}
          sub={isAr ? 'جاهزة لبناء موقع' : 'New site ready'}
          accent="success"
          onClick={() => onQuickFilterLeads?.({ websiteStatus: 'no_website' })}
        />

        {/* Tile 2: High Potential 75+ */}
        <BentoTile
          index={1}
          icon={<Sparkles className="w-4 h-4 text-[var(--accent-text)]" />}
          kicker={isAr ? '75–100 نقطة' : 'TIER 75–100'}
          title={isAr ? 'فرص عالية' : 'High Potential'}
          value={metrics.highPotential}
          sub={isAr ? 'أعلى جاهزية' : 'Top readiness'}
          accent="volt"
          onClick={() => onQuickFilterLeads?.({ minScore: 75 })}
        />

        {/* Tile 3: Pipeline Actionable State */}
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.24, delay: 0.1, ease: [0.16, 1, 0.3, 1] }}
          className="mersad-card rounded-xl p-5 flex flex-col justify-between gap-4"
        >
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="font-mono text-[10px] tracking-wider uppercase text-[var(--text-secondary)]">
                {isAr ? 'مسار التأهيل' : 'PIPELINE FLOW'}
              </p>
              <p className="text-sm font-bold text-[var(--text-primary)] mt-0.5">
                {isAr ? 'العملاء المؤهلون والجدد' : 'Qualified & Triage'}
              </p>
            </div>
            <CheckCircle2 className="w-4 h-4 text-[var(--accent-text)] shrink-0" />
          </div>

          <div className="grid grid-cols-3 gap-2 pt-2 border-t border-[var(--border-hairline)]">
            <button
              type="button"
              onClick={() => onQuickFilterLeads?.({ leadStatus: 'Qualified' })}
              className="text-start group cursor-pointer"
            >
              <span className="font-mono text-xl font-bold tabular-nums text-[var(--text-primary)] group-hover:text-[var(--accent-text)] block">
                <AnimatedNumber value={metrics.qualified} />
              </span>
              <span className="text-[11px] text-[var(--text-secondary)]">
                {isAr ? 'مؤهلون' : 'Qualified'}
              </span>
            </button>
            <button
              type="button"
              onClick={() => onQuickFilterLeads?.({ leadStatus: 'New' })}
              className="text-start group cursor-pointer"
            >
              <span className="font-mono text-xl font-bold tabular-nums text-[var(--text-primary)] group-hover:text-[var(--accent-text)] block">
                <AnimatedNumber value={metrics.newLeads} />
              </span>
              <span className="text-[11px] text-[var(--text-secondary)]">
                {isAr ? 'جدد' : 'New'}
              </span>
            </button>
            <button
              type="button"
              onClick={() => onQuickFilterLeads?.({ leadStatus: 'Under Review' })}
              className="text-start group cursor-pointer"
            >
              <span className="font-mono text-xl font-bold tabular-nums text-[var(--status-warning)] block">
                <AnimatedNumber value={metrics.awaitingReview} />
              </span>
              <span className="text-[11px] text-[var(--text-secondary)]">
                {isAr ? 'مراجعة' : 'Review'}
              </span>
            </button>
          </div>
        </motion.div>

        {/* Tile 4: Live 27 Governorate Coverage Dial */}
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.24, delay: 0.14, ease: [0.16, 1, 0.3, 1] }}
          className="mersad-card rounded-xl p-5 flex items-center justify-between gap-4"
        >
          <div className="space-y-2 min-w-0">
            <p className="font-mono text-[10px] tracking-wider uppercase text-[var(--text-secondary)]">
              {isAr ? 'الانتشار الجغرافي' : 'EGYPT FOOTPRINT'}
            </p>
            <p className="font-mono text-2xl font-bold tabular-nums text-[var(--text-primary)]">
              <AnimatedNumber value={metrics.coveredGovsCount} />
              <span className="text-sm font-normal text-[var(--text-secondary)]"> / 27</span>
            </p>
            <button
              type="button"
              onClick={() => onQuickFilterLeads?.({ websiteStatus: 'verified_website' })}
              className="text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors text-start cursor-pointer"
            >
              {isAr
                ? `${metrics.withVerifiedWebsite} موقع موثق للتطوير`
                : `${metrics.withVerifiedWebsite} verified sites`}
            </button>
          </div>

          <div className="relative w-[68px] h-[68px] flex items-center justify-center shrink-0">
            <svg className="w-[68px] h-[68px] -rotate-90" viewBox="0 0 64 64">
              <circle
                cx="32"
                cy="32"
                r="26"
                fill="none"
                stroke="var(--border-hairline)"
                strokeWidth="5"
              />
              <motion.circle
                cx="32"
                cy="32"
                r="26"
                fill="none"
                stroke="var(--accent-text)"
                strokeWidth="5"
                strokeLinecap="round"
                strokeDasharray={circumference}
                initial={{ strokeDashoffset: circumference }}
                animate={{ strokeDashoffset }}
                transition={{ duration: 0.85, ease: [0.16, 1, 0.3, 1] }}
              />
            </svg>
            <span className="absolute font-mono text-xs font-bold tabular-nums text-[var(--text-primary)]">
              <AnimatedNumber value={coveragePct} suffix="%" />
            </span>
          </div>
        </motion.div>
      </div>

      {/* Empty State vs Live Analytics */}
      {leads.length === 0 ? (
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="mersad-card rounded-xl p-10 text-center space-y-4"
        >
          <div className="w-12 h-12 rounded-xl bg-[var(--accent-soft)] flex items-center justify-center mx-auto text-[var(--accent-text)]">
            <Compass className="w-6 h-6" />
          </div>
          <div className="max-w-md mx-auto space-y-1.5">
            <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">
              {isAr ? 'ابدأ أول عملية اكتشاف' : 'Start Your First Discovery'}
            </h2>
            <p className="text-sm text-[var(--text-secondary)]">
              {isAr
                ? 'اختر محافظة ونشاطًا تجاريًا لتظهر التحليلات الحية هنا.'
                : 'Run a discovery batch or add a lead to populate live metrics.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => onNavigate('discover')}
              className="h-10 px-6 rounded-lg mersad-btn-volt text-xs font-bold cursor-pointer"
            >
              {isAr ? 'بدء الاكتشاف' : 'Launch Discovery'}
            </button>
            <button
              type="button"
              onClick={() => onNavigate('leads')}
              className="h-10 px-5 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-hairline)] text-[var(--text-primary)] text-xs font-semibold hover:border-[var(--border-strong)] transition-colors cursor-pointer"
            >
              {isAr ? 'إضافة عميل' : 'Add Lead'}
            </button>
          </div>
        </motion.div>
      ) : (
        <>
          {/* Live Readiness Telemetry Strip */}
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.28, delay: 0.12, ease: [0.16, 1, 0.3, 1] }}
            className="mersad-card rounded-xl p-5 grid grid-cols-1 md:grid-cols-3 gap-5"
          >
            <button
              type="button"
              onClick={() => onQuickFilterLeads?.({ websiteStatus: 'no_website' })}
              className="text-start space-y-2 group cursor-pointer"
            >
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-[var(--text-primary)] group-hover:text-[var(--accent-text)] transition-colors">
                  {isAr ? 'فرص بدون موقع ظاهر' : 'No Website Share'}
                </span>
                <span className="font-mono font-bold tabular-nums text-[var(--status-success)]">
                  <AnimatedNumber value={metrics.noWebsitePct} suffix="%" /> ({metrics.withoutIdentifiedWebsite}/{metrics.total})
                </span>
              </div>
              <div className="w-full h-2 rounded-full bg-[var(--bg-elevated)] overflow-hidden">
                <motion.div
                  initial={{ scaleX: 0 }}
                  animate={{ scaleX: 1 }}
                  transition={{ duration: 0.75, ease: [0.16, 1, 0.3, 1] }}
                  className="h-full rounded-full bg-[var(--status-success)]"
                  style={{
                    width: `${metrics.noWebsitePct}%`,
                    transformOrigin: isAr ? 'right center' : 'left center',
                  }}
                />
              </div>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('intelligence')}
              className="text-start space-y-2 group cursor-pointer"
            >
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-[var(--text-primary)] group-hover:text-[var(--accent-text)] transition-colors">
                  {isAr ? 'تغطية تحليل Gemini' : 'Gemini AI Coverage'}
                </span>
                <span className="font-mono font-bold tabular-nums text-[var(--accent-text)]">
                  <AnimatedNumber value={metrics.aiAnalyzedPct} suffix="%" /> ({metrics.aiAnalyzedCount}/{metrics.total})
                </span>
              </div>
              <div className="w-full h-2 rounded-full bg-[var(--bg-elevated)] overflow-hidden">
                <motion.div
                  initial={{ scaleX: 0 }}
                  animate={{ scaleX: 1 }}
                  transition={{ duration: 0.75, delay: 0.08, ease: [0.16, 1, 0.3, 1] }}
                  className="h-full rounded-full bg-[var(--accent-primary)]"
                  style={{
                    width: `${metrics.aiAnalyzedPct}%`,
                    transformOrigin: isAr ? 'right center' : 'left center',
                  }}
                />
              </div>
            </button>

            <button
              type="button"
              onClick={() => onQuickFilterLeads?.({ verificationStatus: 'verified' })}
              className="text-start space-y-2 group cursor-pointer"
            >
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-[var(--text-primary)] group-hover:text-[var(--accent-text)] transition-colors">
                  {isAr ? 'نسبة السجلات الموثقة' : 'Verified Records Rate'}
                </span>
                <span className="font-mono font-bold tabular-nums text-[var(--text-primary)]">
                  <AnimatedNumber value={metrics.verifiedPct} suffix="%" /> ({metrics.verifiedCount}/{metrics.total})
                </span>
              </div>
              <div className="w-full h-2 rounded-full bg-[var(--bg-elevated)] overflow-hidden">
                <motion.div
                  initial={{ scaleX: 0 }}
                  animate={{ scaleX: 1 }}
                  transition={{ duration: 0.75, delay: 0.16, ease: [0.16, 1, 0.3, 1] }}
                  className="h-full rounded-full bg-[var(--text-primary)]"
                  style={{
                    width: `${metrics.verifiedPct}%`,
                    transformOrigin: isAr ? 'right center' : 'left center',
                  }}
                />
              </div>
            </button>
          </motion.div>

          {/* Horizontal Analytics Bars */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="mersad-card rounded-xl p-6">
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-2">
                  <MapPin className="w-4 h-4 text-[var(--accent-text)]" />
                  <h2 className="font-display text-base font-bold text-[var(--text-primary)]">
                    {isAr ? 'توزيع العملاء حسب المحافظة' : 'Leads by Governorate'}
                  </h2>
                </div>
                <span className="text-xs text-[var(--text-secondary)] font-mono tabular-nums">
                  {metrics.byGovernorate.length} {isAr ? 'محافظات' : 'govs'}
                </span>
              </div>
              <div className="h-64 w-full" dir="ltr">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={metrics.byGovernorate}
                    layout="vertical"
                    margin={{ top: 4, right: 20, left: 8, bottom: 4 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" horizontal={false} />
                    <XAxis
                      type="number"
                      stroke="var(--chart-axis)"
                      fontSize={11}
                      tickLine={false}
                      allowDecimals={false}
                    />
                    <YAxis
                      type="category"
                      dataKey="name"
                      width={108}
                      stroke="var(--chart-axis)"
                      fontSize={11}
                      tickLine={false}
                    />
                    <Tooltip
                      cursor={{ fill: 'var(--accent-soft)' }}
                      contentStyle={{
                        backgroundColor: 'var(--chart-tooltip-bg)',
                        border: '1px solid var(--border-hairline)',
                        borderRadius: '10px',
                        color: 'var(--chart-tooltip-text)',
                        fontSize: '12px',
                      }}
                    />
                    <Bar
                      dataKey="count"
                      fill="var(--accent-text)"
                      radius={[0, 6, 6, 0]}
                      barSize={18}
                      animationDuration={400}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="mersad-card rounded-xl p-6">
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-2">
                  <Layers className="w-4 h-4 text-[var(--status-success)]" />
                  <h2 className="font-display text-base font-bold text-[var(--text-primary)]">
                    {isAr ? 'العملاء حسب النشاط التجاري' : 'Leads by Category'}
                  </h2>
                </div>
                <span className="text-xs text-[var(--text-secondary)] font-mono tabular-nums">
                  {metrics.byCategory.length} {isAr ? 'تصنيفات' : 'categories'}
                </span>
              </div>
              <div className="h-64 w-full" dir="ltr">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={metrics.byCategory}
                    layout="vertical"
                    margin={{ top: 4, right: 20, left: 8, bottom: 4 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" horizontal={false} />
                    <XAxis
                      type="number"
                      stroke="var(--chart-axis)"
                      fontSize={11}
                      tickLine={false}
                      allowDecimals={false}
                    />
                    <YAxis
                      type="category"
                      dataKey="name"
                      width={126}
                      stroke="var(--chart-axis)"
                      fontSize={11}
                      tickLine={false}
                    />
                    <Tooltip
                      cursor={{ fill: 'rgba(16, 185, 129, 0.08)' }}
                      contentStyle={{
                        backgroundColor: 'var(--chart-tooltip-bg)',
                        border: '1px solid var(--border-hairline)',
                        borderRadius: '10px',
                        color: 'var(--chart-tooltip-text)',
                        fontSize: '12px',
                      }}
                    />
                    <Bar
                      dataKey="count"
                      fill="#10B981"
                      radius={[0, 6, 6, 0]}
                      barSize={18}
                      animationDuration={400}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Discovery Pulse + Recent Leads */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="mersad-card rounded-xl p-6 lg:col-span-5">
              <div className="flex items-center justify-between mb-4">
                <h2 className="font-display text-base font-bold text-[var(--text-primary)]">
                  {isAr ? 'نشاط الاكتشاف الزمني' : 'Discovery Pulse'}
                </h2>
                <TrendingUp className="w-4 h-4 text-[var(--accent-text)]" />
              </div>
              <div className="h-60 w-full" dir="ltr">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={metrics.activityTimeline}>
                    <defs>
                      <linearGradient id="mersadVoltArea" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#10B981" stopOpacity={0.35} />
                        <stop offset="95%" stopColor="#10B981" stopOpacity={0.02} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" />
                    <XAxis dataKey="date" stroke="var(--chart-axis)" fontSize={10} tickLine={false} />
                    <YAxis
                      stroke="var(--chart-axis)"
                      fontSize={11}
                      tickLine={false}
                      allowDecimals={false}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: 'var(--chart-tooltip-bg)',
                        border: '1px solid var(--border-hairline)',
                        borderRadius: '10px',
                        color: 'var(--chart-tooltip-text)',
                        fontSize: '12px',
                      }}
                    />
                    <Area
                      type="monotone"
                      dataKey="count"
                      stroke="#10B981"
                      strokeWidth={2}
                      fill="url(#mersadVoltArea)"
                      animationDuration={400}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="mersad-card rounded-xl p-6 lg:col-span-7">
              <div className="flex items-center justify-between mb-3">
                <h2 className="font-display text-base font-bold text-[var(--text-primary)]">
                  {isAr ? 'أحدث الشركات المكتشفة' : 'Recent Discoveries'}
                </h2>
                <button
                  type="button"
                  onClick={() => onNavigate('leads')}
                  className="text-xs font-semibold text-[var(--accent-text)] hover:underline inline-flex items-center gap-1 cursor-pointer"
                >
                  <span>{isAr ? 'عرض الكل' : 'View All'}</span>
                  <ArrowIcon className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="divide-y divide-[var(--border-hairline)]">
                {recentLeads.map((lead, idx) => (
                  <motion.button
                    key={lead.id}
                    type="button"
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.2, delay: idx * 0.04, ease: [0.16, 1, 0.3, 1] }}
                    whileHover={{ x: isAr ? -4 : 4 }}
                    onClick={() => onSelectLead(lead)}
                    className="w-full py-3 px-2.5 flex items-center justify-between gap-4 text-start hover:bg-[var(--bg-elevated)]/60 rounded-xl transition-colors cursor-pointer"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[var(--text-primary)] truncate">
                        {lead.name}
                      </p>
                      <p className="text-xs text-[var(--text-secondary)] mt-0.5 truncate">
                        {findCategoryLabel(lead.category, lang)} ·{' '}
                        {findGovernorateLabel(lead.governorate, lang)} ·{' '}
                        {WEBSITE_STATUS_LABELS[lead.websiteStatus][lang]}
                      </p>
                    </div>
                    <div className="flex items-center gap-4 shrink-0">
                      <span className="hidden sm:inline text-xs text-[var(--text-secondary)]">
                        {STATUS_LABELS[lead.leadStatus][lang]}
                      </span>
                      <span
                        className={`font-mono text-sm font-bold tabular-nums ${
                          lead.opportunityScore >= 75
                            ? 'text-[var(--accent-text)]'
                            : 'text-[var(--text-primary)]'
                        }`}
                      >
                        {lead.opportunityScore}/100
                      </span>
                    </div>
                  </motion.button>
                ))}
              </div>
            </div>
          </div>
        </>
      )}

      {/* Search Runs & Provider Health */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="mersad-card rounded-xl p-6">
          <div className="flex items-center justify-between mb-3">
            <h2 className="font-display text-base font-bold text-[var(--text-primary)]">
              {isAr ? 'أداء عمليات البحث الأخيرة' : 'Recent Search Performance'}
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('history')}
              className="text-xs font-semibold text-[var(--accent-text)] hover:underline cursor-pointer"
            >
              {isAr ? 'السجل الكامل' : 'Full History'}
            </button>
          </div>
          {jobs.length === 0 ? (
            <p className="text-sm text-[var(--text-secondary)] py-2">
              {isAr
                ? 'لم يتم تنفيذ أي عمليات بحث حتى الآن.'
                : 'No discovery searches executed yet.'}
            </p>
          ) : (
            <div className="divide-y divide-[var(--border-hairline)]">
              {jobs.slice(0, 4).map((job) => (
                <div key={job.id} className="py-2.5 flex items-center justify-between gap-3 text-sm">
                  <div className="min-w-0">
                    <p className="text-[var(--text-primary)] font-medium truncate">
                      {job.governorates.map((g) => findGovernorateLabel(g, lang)).join('، ')} ·{' '}
                      {job.categories.map((c) => findCategoryLabel(c, lang)).join('، ')}
                    </p>
                    <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                      {job.provider === 'google_places'
                        ? 'Google Places (New)'
                        : 'Gemini Web Discovery'}{' '}
                      · {JOB_STATUS_LABELS[job.status]?.[lang] || job.status}
                    </p>
                  </div>
                  <div className="font-mono text-xs tabular-nums text-[var(--text-secondary)] shrink-0">
                    +{job.newAdded} {isAr ? 'جديد' : 'new'} / {job.duplicatesSkipped}{' '}
                    {isAr ? 'مكرر' : 'dup'}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="mersad-card rounded-xl p-6">
          <div className="flex items-center justify-between mb-3">
            <h2 className="font-display text-base font-bold text-[var(--text-primary)]">
              {isAr ? 'حالة مزودي البيانات والتكاملات' : 'Provider & Integration Status'}
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('settings')}
              className="text-xs font-semibold text-[var(--accent-text)] hover:underline cursor-pointer"
            >
              {isAr ? 'إدارة التكاملات' : 'Manage'}
            </button>
          </div>
          <div className="divide-y divide-[var(--border-hairline)]">
            {integrations.slice(0, 5).map((item) => (
              <div key={item.id} className="py-2.5 flex items-center justify-between gap-3 text-sm">
                <span className="text-[var(--text-primary)] truncate">
                  {isAr ? item.nameAr : item.nameEn}
                </span>
                <span
                  className={`text-xs font-medium inline-flex items-center gap-1.5 shrink-0 ${
                    item.connected
                      ? 'text-[var(--status-success)]'
                      : 'text-[var(--status-warning)]'
                  }`}
                >
                  {item.connected ? (
                    <Globe className="w-3.5 h-3.5" />
                  ) : (
                    <AlertCircle className="w-3.5 h-3.5" />
                  )}
                  {isAr ? item.statusLabelAr : item.statusLabelEn}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Scoring Reference Footer */}
      <div className="bg-[var(--bg-secondary)] border border-[var(--border-hairline)] rounded-xl px-5 py-3 flex flex-wrap items-center justify-between gap-3 text-xs text-[var(--text-secondary)]">
        <span className="font-mono">
          {isAr ? 'معيار التقييم (0–100)' : 'SCORING SCALE (0–100)'}
        </span>
        <div className="flex flex-wrap items-center gap-4 font-mono tabular-nums">
          <span className="text-[var(--status-success)]">
            {TIER_LABELS['High potential'][lang]} (75–100)
          </span>
          <span className="text-[var(--accent-text)]">
            {TIER_LABELS['Medium potential'][lang]} (50–74)
          </span>
          <span className="text-[var(--text-secondary)]">
            {TIER_LABELS['Low potential'][lang]} (0–49)
          </span>
        </div>
      </div>
    </div>
  );
};

interface BentoTileProps {
  index: number;
  icon: React.ReactNode;
  kicker: string;
  title: string;
  value: number;
  sub: string;
  accent?: 'volt' | 'success';
  onClick?: () => void;
}

const BentoTile: React.FC<BentoTileProps> = ({
  index,
  icon,
  kicker,
  title,
  value,
  sub,
  accent = 'volt',
  onClick,
}) => {
  return (
    <motion.button
      type="button"
      onClick={onClick}
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      whileHover={{ y: -2 }}
      whileTap={{ scale: 0.99 }}
      transition={{ duration: 0.2, delay: index * 0.04, ease: [0.16, 1, 0.3, 1] }}
      className="mersad-card rounded-xl p-5 flex flex-col justify-between gap-3 text-start hover:border-[var(--border-strong)] transition-colors cursor-pointer"
    >
      <div className="flex items-start justify-between gap-3 w-full">
        <div>
          <p className="font-mono text-[10px] tracking-wider uppercase text-[var(--text-secondary)]">
            {kicker}
          </p>
          <p className="text-sm font-bold text-[var(--text-primary)] mt-0.5">{title}</p>
        </div>
        <span className="w-8 h-8 rounded-lg bg-[var(--bg-elevated)] flex items-center justify-center shrink-0">
          {icon}
        </span>
      </div>

      <div>
        <p
          className={`font-mono text-3xl font-bold tabular-nums ${
            accent === 'success' ? 'text-[var(--status-success)]' : 'text-[var(--accent-text)]'
          }`}
        >
          <AnimatedNumber value={value} />
        </p>
        <p className="text-xs text-[var(--text-secondary)] mt-1 truncate">{sub}</p>
      </div>
    </motion.button>
  );
};
