import React, { useMemo } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { BarChart3, Download, FileJson } from 'lucide-react';
import { findCategoryLabel, findGovernorateLabel } from '../data/egyptLocations.ts';
import { TIER_LABELS, WEBSITE_STATUS_LABELS } from '../i18n/translations.ts';
import { exportLeadsToCsv, exportLeadsToJson } from '../services/firestoreService.ts';
import { AnimatedNumber } from './MotionPrimitives.tsx';
import type { BusinessLead, DiscoveryJob, Language } from '../types/mersad.ts';

interface ReportsViewProps {
  lang: Language;
  leads: BusinessLead[];
  jobs: DiscoveryJob[];
}

const CHART_COLORS = ['#059669', '#0284C7', '#D97706', '#64748B'];

export const ReportsView: React.FC<ReportsViewProps> = ({ lang, leads, jobs }) => {
  const isAr = lang === 'ar';

  const analytics = useMemo(() => {
    const active = leads.filter((l) => l.leadStatus !== 'Archived');
    const total = active.length;
    const withoutWebsiteCount = active.filter(
      (l) => l.websiteStatus === 'no_website' || l.websiteStatus === 'social_only'
    ).length;
    const verifiedCount = active.filter((l) => l.verificationStatus === 'verified').length;

    const avgScore =
      total > 0
        ? Math.round(active.reduce((sum, l) => sum + l.opportunityScore, 0) / total)
        : 0;

    const catCounts: Record<string, number> = {};
    const govCounts: Record<string, number> = {};
    const websiteCounts: Record<string, number> = {
      no_website: 0,
      social_only: 0,
      verified_website: 0,
      needs_check: 0,
    };
    const tierCounts: Record<string, number> = {
      'High potential': 0,
      'Medium potential': 0,
      'Low potential': 0,
      'Needs verification': 0,
    };

    for (const l of active) {
      const c = findCategoryLabel(l.category, lang);
      catCounts[c] = (catCounts[c] || 0) + 1;
      const g = findGovernorateLabel(l.governorate, lang);
      govCounts[g] = (govCounts[g] || 0) + 1;
      websiteCounts[l.websiteStatus] = (websiteCounts[l.websiteStatus] || 0) + 1;
      tierCounts[l.opportunityTier] = (tierCounts[l.opportunityTier] || 0) + 1;
    }

    const topCategories = Object.entries(catCounts)
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 7);

    const topGovernorates = Object.entries(govCounts)
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 7);

    const websiteShare = (
      ['no_website', 'social_only', 'verified_website', 'needs_check'] as const
    )
      .map((key) => ({
        name: WEBSITE_STATUS_LABELS[key][lang],
        value: websiteCounts[key],
      }))
      .filter((d) => d.value > 0);

    const tierBreakdown = (
      ['High potential', 'Medium potential', 'Low potential', 'Needs verification'] as const
    ).map((key) => ({
      name: TIER_LABELS[key][lang],
      count: tierCounts[key],
    }));

    return {
      total,
      withoutWebsitePct: total > 0 ? Math.round((withoutWebsiteCount / total) * 100) : 0,
      verifiedPct: total > 0 ? Math.round((verifiedCount / total) * 100) : 0,
      avgScore,
      topCategories,
      topGovernorates,
      websiteShare,
      tierBreakdown,
    };
  }, [leads, lang]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[var(--text-primary)]">
            {isAr ? 'التقارير' : 'Reports'}
          </h1>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={leads.length === 0}
            onClick={() => exportLeadsToJson(leads, 'mersad-intelligence-report.json')}
            className="h-10 inline-flex items-center gap-2 px-4 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-hairline)] text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--border-strong)] disabled:opacity-40 cursor-pointer"
          >
            <FileJson className="w-3.5 h-3.5" />
            <span>JSON</span>
          </button>
          <button
            type="button"
            disabled={leads.length === 0}
            onClick={() => exportLeadsToCsv(leads, 'mersad-intelligence-report.csv')}
            className="h-10 inline-flex items-center gap-2 px-5 rounded-lg mersad-btn-volt text-xs font-bold disabled:opacity-40 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{isAr ? 'تصدير CSV' : 'Export CSV'}</span>
          </button>
        </div>
      </div>

      {analytics.total === 0 ? (
        <div className="mersad-card rounded-xl p-12 text-center space-y-2">
          <BarChart3 className="w-8 h-8 text-[var(--text-secondary)] mx-auto" />
          <p className="text-sm text-[var(--text-secondary)]">
            {isAr ? 'لا توجد بيانات كافية بعد.' : 'Not enough lead data yet.'}
          </p>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="mersad-card rounded-xl p-5">
              <p className="text-xs font-medium text-[var(--text-secondary)]">
                {isAr ? 'متوسط التقييم' : 'Avg Score'}
              </p>
              <p className="text-3xl font-bold font-mono tabular-nums text-[var(--accent-text)] mt-2">
                <AnimatedNumber value={analytics.avgScore} suffix="/100" />
              </p>
            </div>
            <div className="mersad-card rounded-xl p-5">
              <p className="text-xs font-medium text-[var(--text-secondary)]">
                {isAr ? 'بدون موقع' : 'No Website'}
              </p>
              <p className="text-3xl font-bold font-mono tabular-nums text-[var(--status-success)] mt-2">
                <AnimatedNumber value={analytics.withoutWebsitePct} suffix="%" />
              </p>
            </div>
            <div className="mersad-card rounded-xl p-5">
              <p className="text-xs font-medium text-[var(--text-secondary)]">
                {isAr ? 'نسبة التوثيق' : 'Verified Rate'}
              </p>
              <p className="text-3xl font-bold font-mono tabular-nums text-[var(--text-primary)] mt-2">
                <AnimatedNumber value={analytics.verifiedPct} suffix="%" />
              </p>
            </div>
            <div className="mersad-card rounded-xl p-5">
              <p className="text-xs font-medium text-[var(--text-secondary)]">
                {isAr ? 'عمليات البحث' : 'Runs'}
              </p>
              <p className="text-3xl font-bold font-mono tabular-nums text-[var(--text-primary)] mt-2">
                <AnimatedNumber value={jobs.length} />
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="mersad-card rounded-xl p-6">
              <h2 className="font-display text-base font-bold text-[var(--text-primary)] mb-4">
                {isAr ? 'أعلى القطاعات التجارية' : 'Top Business Categories'}
              </h2>
              <div className="h-64 w-full" dir="ltr">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={analytics.topCategories}
                    layout="vertical"
                    margin={{ top: 4, right: 20, left: 8, bottom: 4 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" horizontal={false} />
                    <XAxis type="number" stroke="var(--chart-axis)" fontSize={11} tickLine={false} allowDecimals={false} />
                    <YAxis type="category" dataKey="name" width={126} stroke="var(--chart-axis)" fontSize={11} tickLine={false} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: 'var(--chart-tooltip-bg)',
                        border: '1px solid var(--border-hairline)',
                        borderRadius: '10px',
                        color: 'var(--chart-tooltip-text)',
                        fontSize: '12px',
                      }}
                    />
                    <Bar dataKey="count" fill="#059669" radius={[0, 6, 6, 0]} barSize={18} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="mersad-card rounded-xl p-6">
              <h2 className="font-display text-base font-bold text-[var(--text-primary)] mb-4">
                {isAr ? 'أعلى المحافظات اكتشافًا' : 'Top Governorates'}
              </h2>
              <div className="h-64 w-full" dir="ltr">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={analytics.topGovernorates}
                    layout="vertical"
                    margin={{ top: 4, right: 20, left: 8, bottom: 4 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" horizontal={false} />
                    <XAxis type="number" stroke="var(--chart-axis)" fontSize={11} tickLine={false} allowDecimals={false} />
                    <YAxis type="category" dataKey="name" width={108} stroke="var(--chart-axis)" fontSize={11} tickLine={false} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: 'var(--chart-tooltip-bg)',
                        border: '1px solid var(--border-hairline)',
                        borderRadius: '10px',
                        color: 'var(--chart-tooltip-text)',
                        fontSize: '12px',
                      }}
                    />
                    <Bar dataKey="count" fill="#0284C7" radius={[0, 6, 6, 0]} barSize={18} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Website Share Donut + Clean Interactive Legend */}
            <div className="mersad-card rounded-xl p-6">
              <h2 className="font-display text-base font-bold text-[var(--text-primary)] mb-4">
                {isAr ? 'توزيع حالة المواقع الإلكترونية' : 'Website Presence Breakdown'}
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
                <div className="h-56 w-full" dir="ltr">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={analytics.websiteShare}
                        dataKey="value"
                        nameKey="name"
                        cx="50%"
                        cy="50%"
                        innerRadius={52}
                        outerRadius={82}
                        paddingAngle={3}
                      >
                        {analytics.websiteShare.map((entry, idx) => (
                          <Cell key={entry.name} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip
                        contentStyle={{
                          backgroundColor: 'var(--chart-tooltip-bg)',
                          border: '1px solid var(--border-hairline)',
                          borderRadius: '10px',
                          color: 'var(--chart-tooltip-text)',
                          fontSize: '12px',
                        }}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                </div>

                <div className="space-y-2.5 text-xs">
                  {analytics.websiteShare.map((entry, idx) => {
                    const pct = Math.round((entry.value / analytics.total) * 100);
                    return (
                      <div key={entry.name} className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: CHART_COLORS[idx % CHART_COLORS.length] }}
                          />
                          <span className="text-[var(--text-primary)] truncate">{entry.name}</span>
                        </div>
                        <span className="font-mono font-semibold tabular-nums text-[var(--text-secondary)] shrink-0">
                          {entry.value} ({pct}%)
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="mersad-card rounded-xl p-6">
              <h2 className="font-display text-base font-bold text-[var(--text-primary)] mb-4">
                {isAr ? 'توزيع مستويات الفرص' : 'Opportunity Tier Breakdown'}
              </h2>
              <div className="h-56 w-full" dir="ltr">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={analytics.tierBreakdown} layout="vertical" margin={{ top: 4, right: 20, left: 8, bottom: 4 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" horizontal={false} />
                    <XAxis type="number" stroke="var(--chart-axis)" fontSize={11} tickLine={false} allowDecimals={false} />
                    <YAxis type="category" dataKey="name" width={116} stroke="var(--chart-axis)" fontSize={11} tickLine={false} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: 'var(--chart-tooltip-bg)',
                        border: '1px solid var(--border-hairline)',
                        borderRadius: '10px',
                        color: 'var(--chart-tooltip-text)',
                        fontSize: '12px',
                      }}
                    />
                    <Bar dataKey="count" fill="#D97706" radius={[0, 6, 6, 0]} barSize={18} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
};
