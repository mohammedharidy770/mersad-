import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowUpLeft,
  ArrowUpRight,
  BarChart3,
  Bot,
  Compass,
  Database,
  Download,
  FileJson,
  History,
  Languages,
  LayoutDashboard,
  Map as MapIcon,
  Moon,
  Search,
  Settings,
  Sparkles,
  Sun,
  X,
} from 'lucide-react';
import { findCategoryLabel, findGovernorateLabel } from '../data/egyptLocations.ts';
import { WEBSITE_STATUS_LABELS } from '../i18n/translations.ts';
import { exportLeadsToCsv, exportLeadsToJson } from '../services/firestoreService.ts';
import type { AppView, BusinessLead, Language } from '../types/mersad.ts';

interface CommandPaletteModalProps {
  open: boolean;
  lang: Language;
  theme: 'dark' | 'light';
  leads: BusinessLead[];
  onClose: () => void;
  onNavigate: (view: AppView) => void;
  onSelectLead: (lead: BusinessLead) => void;
  onToggleTheme: () => void;
  onToggleLang: () => void;
  onOpenAssistant: () => void;
  onQuickDiscoveryCairoDental: () => void;
}

interface PaletteEntry {
  id: string;
  group: 'action' | 'view' | 'lead';
  title: string;
  subtitle: string;
  meta?: string;
  icon: React.ReactNode;
  run: () => void;
}

export const CommandPaletteModal: React.FC<CommandPaletteModalProps> = ({
  open,
  lang,
  theme,
  leads,
  onClose,
  onNavigate,
  onSelectLead,
  onToggleTheme,
  onToggleLang,
  onOpenAssistant,
  onQuickDiscoveryCairoDental,
}) => {
  const isAr = lang === 'ar';
  const ArrowIcon = isAr ? ArrowUpLeft : ArrowUpRight;
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      setActiveIndex(0);
      setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [open]);

  const entries = useMemo<PaletteEntry[]>(() => {
    const q = query.trim().toLowerCase();

    const views: PaletteEntry[] = [
      {
        id: 'view-overview',
        group: 'view',
        title: isAr ? 'مركز القيادة — نظرة عامة' : 'Command Overview',
        subtitle: isAr ? 'لوحة المؤشرات والرسوم البيانية' : 'Live KPIs & telemetry mosaic',
        icon: <LayoutDashboard className="w-4 h-4" />,
        run: () => onNavigate('overview'),
      },
      {
        id: 'view-discover',
        group: 'view',
        title: isAr ? 'محرك اكتشاف العملاء' : 'Lead Discovery Engine',
        subtitle: isAr ? 'بحث دفعي عبر 27 محافظة مصرية' : 'Batch discovery across 27 governorates',
        icon: <Compass className="w-4 h-4" />,
        run: () => onNavigate('discover'),
      },
      {
        id: 'view-leads',
        group: 'view',
        title: isAr ? 'إدارة العملاء ولوحة المسار' : 'Leads & Pipeline Board',
        subtitle: isAr ? 'جدول الفرص ومسار التأهيل' : 'Filterable table & qualification kanban',
        icon: <Database className="w-4 h-4" />,
        run: () => onNavigate('leads'),
      },
      {
        id: 'view-intelligence',
        group: 'view',
        title: isAr ? 'مختبر الذكاء التحليلي (Gemini)' : 'AI Intelligence Queue',
        subtitle: isAr ? 'تقييم معمق من 8 نقاط' : 'Structured 8-point Gemini analysis',
        icon: <Sparkles className="w-4 h-4" />,
        run: () => onNavigate('intelligence'),
      },
      {
        id: 'view-map',
        group: 'view',
        title: isAr ? 'الخريطة الجغرافية لمصر' : 'Egypt Geographic Map',
        subtitle: isAr ? 'عرض المواقع الموثقة على الخريطة' : 'Verified coordinate clusters across Egypt',
        icon: <MapIcon className="w-4 h-4" />,
        run: () => onNavigate('map'),
      },
      {
        id: 'view-history',
        group: 'view',
        title: isAr ? 'سجل عمليات الاكتشاف' : 'Discovery History',
        subtitle: isAr ? 'مراجعة وتكرار الأبحاث السابقة' : 'Inspect & repeat past search runs',
        icon: <History className="w-4 h-4" />,
        run: () => onNavigate('history'),
      },
      {
        id: 'view-reports',
        group: 'view',
        title: isAr ? 'التقارير والتحليلات' : 'BI Reports & Analytics',
        subtitle: isAr ? 'توزيع القطاعات وحالة المواقع' : 'Category, governorate & website breakdowns',
        icon: <BarChart3 className="w-4 h-4" />,
        run: () => onNavigate('reports'),
      },
      {
        id: 'view-settings',
        group: 'view',
        title: isAr ? 'الإعدادات ومركز التكاملات' : 'Settings & Integrations',
        subtitle: isAr ? 'فحص المزودين والتصنيفات المخصصة' : 'Provider health & custom categories',
        icon: <Settings className="w-4 h-4" />,
        run: () => onNavigate('settings'),
      },
    ];

    const actions: PaletteEntry[] = [
      {
        id: 'act-assistant',
        group: 'action',
        title: isAr ? 'فتح مساعد مِرْصَاد الذكي' : 'Open MERSAD AI Assistant',
        subtitle: isAr ? 'أوامر نصية باللغتين العربية والإنجليزية' : 'Natural-language filters & discovery',
        icon: <Bot className="w-4 h-4 text-[var(--accent-text)]" />,
        run: () => onOpenAssistant(),
      },
      {
        id: 'act-cairo-dental',
        group: 'action',
        title: isAr
          ? 'بحث سريع: عيادات أسنان بالقاهرة بدون موقع'
          : 'Quick Search: Dental Clinics in Cairo (No Website)',
        subtitle: isAr ? 'تجهيز محرك الاكتشاف فورًا' : 'Pre-fill Discovery Engine scope',
        icon: <Compass className="w-4 h-4 text-[var(--status-success)]" />,
        run: () => onQuickDiscoveryCairoDental(),
      },
      {
        id: 'act-theme',
        group: 'action',
        title:
          theme === 'dark'
            ? isAr
              ? 'التبديل إلى الوضع النهاري (Light)'
              : 'Switch to Light Mode'
            : isAr
              ? 'التبديل إلى الوضع الليلي (Dark)'
              : 'Switch to Dark Mode',
        subtitle: isAr ? 'تغيير مظهر المنصة فورًا' : 'Toggle interface palette',
        icon: theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />,
        run: () => onToggleTheme(),
      },
      {
        id: 'act-lang',
        group: 'action',
        title: isAr ? 'Switch Interface to English (LTR)' : 'تبديل الواجهة إلى العربية (RTL)',
        subtitle: isAr ? 'تغيير لغة واتجاه العرض' : 'Switch interface language & direction',
        icon: <Languages className="w-4 h-4" />,
        run: () => onToggleLang(),
      },
      ...(leads.length > 0
        ? [
            {
              id: 'act-export-csv',
              group: 'action' as const,
              title: isAr ? 'تصدير جميع العملاء (CSV)' : 'Export All Leads (CSV)',
              subtitle: isAr
                ? `${leads.length} سجل جاهز للتنزيل`
                : `${leads.length} records ready for spreadsheet`,
              icon: <Download className="w-4 h-4" />,
              run: () => exportLeadsToCsv(leads),
            },
            {
              id: 'act-export-json',
              group: 'action' as const,
              title: isAr ? 'تصدير هيكل البيانات (JSON API)' : 'Export Structured Payload (JSON)',
              subtitle: isAr
                ? 'صيغة مهيكلة للربط مع الأنظمة الخارجية'
                : 'Structured schema for external integrations',
              icon: <FileJson className="w-4 h-4" />,
              run: () => exportLeadsToJson(leads),
            },
          ]
        : []),
    ];

    const matchingLeads: PaletteEntry[] = leads
      .filter((l) => l.leadStatus !== 'Archived')
      .filter((l) => {
        if (!q) return false;
        const govAr = findGovernorateLabel(l.governorate, 'ar').toLowerCase();
        const govEn = findGovernorateLabel(l.governorate, 'en').toLowerCase();
        const catAr = findCategoryLabel(l.category, 'ar').toLowerCase();
        const catEn = findCategoryLabel(l.category, 'en').toLowerCase();
        return (
          l.name.toLowerCase().includes(q) ||
          l.city.toLowerCase().includes(q) ||
          l.phone.toLowerCase().includes(q) ||
          govAr.includes(q) ||
          govEn.includes(q) ||
          catAr.includes(q) ||
          catEn.includes(q)
        );
      })
      .slice(0, 7)
      .map((lead) => ({
        id: `lead-${lead.id}`,
        group: 'lead',
        title: lead.name,
        subtitle: `${findCategoryLabel(lead.category, lang)} · ${findGovernorateLabel(lead.governorate, lang)} · ${WEBSITE_STATUS_LABELS[lead.websiteStatus][lang]}`,
        meta: `${lead.opportunityScore}/100`,
        icon: <Database className="w-4 h-4 text-[var(--accent-text)]" />,
        run: () => onSelectLead(lead),
      }));

    if (!q) {
      return [...actions, ...views];
    }

    const filteredActionsAndViews = [...actions, ...views].filter(
      (item) =>
        item.title.toLowerCase().includes(q) || item.subtitle.toLowerCase().includes(q)
    );

    return [...matchingLeads, ...filteredActionsAndViews];
  }, [
    query,
    leads,
    isAr,
    lang,
    theme,
    onNavigate,
    onOpenAssistant,
    onQuickDiscoveryCairoDental,
    onToggleTheme,
    onToggleLang,
    onSelectLead,
  ]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((prev) => (entries.length === 0 ? 0 : (prev + 1) % entries.length));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) =>
        entries.length === 0 ? 0 : (prev - 1 + entries.length) % entries.length
      );
    } else if (e.key === 'Enter' && entries[activeIndex]) {
      e.preventDefault();
      entries[activeIndex].run();
      onClose();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="fixed inset-0 z-50 bg-black/65 backdrop-blur-xs flex items-start justify-center pt-16 sm:pt-24 px-4"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.97, y: -8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: -8 }}
            transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            onKeyDown={handleKeyDown}
            className="w-full max-w-2xl mersad-card rounded-xl overflow-hidden shadow-2xl"
          >
            {/* Search Input Header */}
            <div className="px-5 py-4 border-b border-[var(--border-hairline)] flex items-center gap-3">
              <Search className="w-4 h-4 text-[var(--accent-text)] shrink-0" />
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={
                  isAr
                    ? 'اكتب اسم شركة، محافظة، قسم، أو أمر سريع...'
                    : 'Type a business name, governorate, view, or command...'
                }
                className="flex-1 bg-transparent text-sm text-[var(--text-primary)] placeholder-[var(--text-secondary)]/70 focus:outline-none"
              />
              <button
                type="button"
                onClick={onClose}
                className="h-7 w-7 rounded-lg bg-[var(--bg-elevated)] flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Results List */}
            <div className="max-h-[420px] overflow-y-auto p-2 space-y-1">
              {entries.length === 0 ? (
                <p className="py-10 text-center text-xs text-[var(--text-secondary)]">
                  {isAr ? 'لا توجد نتائج أو أوامر مطابقة.' : 'No matching leads or commands.'}
                </p>
              ) : (
                entries.map((entry, idx) => {
                  const selected = idx === activeIndex;
                  return (
                    <button
                      key={entry.id}
                      type="button"
                      onMouseEnter={() => setActiveIndex(idx)}
                      onClick={() => {
                        entry.run();
                        onClose();
                      }}
                      className={`w-full px-3.5 py-2.5 rounded-lg flex items-center justify-between gap-3 text-start transition-colors cursor-pointer ${
                        selected
                          ? 'bg-[var(--volt)] text-[var(--volt-ink)]'
                          : 'hover:bg-[var(--bg-elevated)]/60 text-[var(--text-primary)]'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                            selected
                              ? 'bg-[#08090B]/15 text-[var(--volt-ink)]'
                              : 'bg-[var(--bg-elevated)] text-[var(--text-secondary)]'
                          }`}
                        >
                          {entry.icon}
                        </span>
                        <div className="min-w-0">
                          <p className="text-xs sm:text-sm font-bold truncate">{entry.title}</p>
                          <p
                            className={`text-[11px] truncate ${
                              selected ? 'text-[var(--volt-ink)]/75' : 'text-[var(--text-secondary)]'
                            }`}
                          >
                            {entry.subtitle}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {entry.meta && (
                          <span
                            className={`font-mono text-xs font-bold tabular-nums ${
                              selected ? 'text-[var(--volt-ink)]' : 'text-[var(--accent-text)]'
                            }`}
                          >
                            {entry.meta}
                          </span>
                        )}
                        <ArrowIcon className="w-3.5 h-3.5 opacity-60" />
                      </div>
                    </button>
                  );
                })
              )}
            </div>

            {/* Footer Hints */}
            <div className="px-5 py-2.5 bg-[var(--bg-subtle)] border-t border-[var(--border-hairline)] flex items-center justify-between text-[11px] text-[var(--text-secondary)] font-mono">
              <span>{isAr ? '↑↓ للتنقل · Enter للفتح' : '↑↓ Navigate · Enter to execute'}</span>
              <span>ESC</span>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
