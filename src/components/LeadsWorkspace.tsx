import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Archive,
  Check,
  ChevronLeft,
  ChevronRight,
  Columns3,
  Copy,
  Download,
  ExternalLink,
  FileJson,
  GitMerge,
  Phone,
  Plus,
  RotateCcw,
  Search,
  Star,
  Table2,
  Trash2,
  X,
} from 'lucide-react';
import {
  DEFAULT_BUSINESS_CATEGORIES,
  EGYPT_GOVERNORATES,
  findCategoryLabel,
  findGovernorateLabel,
} from '../data/egyptLocations.ts';
import {
  STATUS_LABELS,
  TIER_LABELS,
  VERIFICATION_LABELS,
  WEBSITE_STATUS_LABELS,
} from '../i18n/translations.ts';
import {
  createManualLead,
  deleteLeadRecord,
  exportLeadsToCsv,
  exportLeadsToJson,
  recordAuditLog,
  updateLeadDetails,
  updateLeadFavoriteAndTags,
  updateLeadStatusAndVerification,
} from '../services/firestoreService.ts';
import type {
  BusinessLead,
  Language,
  LeadStatus,
  VerificationStatus,
  WebsiteStatus,
} from '../types/mersad.ts';

export interface LeadsFilterState {
  search: string;
  governorate: string;
  category: string;
  websiteStatus: WebsiteStatus | 'all';
  verificationStatus: VerificationStatus | 'all';
  leadStatus: LeadStatus | 'all';
  minScore: number;
  favoritesOnly: boolean;
  sortBy: 'score_desc' | 'score_asc' | 'name' | 'recent';
}

interface LeadsWorkspaceProps {
  uid: string;
  lang: Language;
  leads: BusinessLead[];
  customCategories: string[];
  filters: LeadsFilterState;
  onChangeFilters: (next: LeadsFilterState) => void;
  onSelectLead: (lead: BusinessLead) => void;
  onLeadsMutated: () => Promise<void>;
}

const ALL_STATUSES: LeadStatus[] = [
  'New',
  'Under Review',
  'Qualified',
  'Not Suitable',
  'Contacted Manually',
  'Interested',
  'Converted',
  'Archived',
];

const PIPELINE_STAGES: LeadStatus[] = [
  'New',
  'Under Review',
  'Qualified',
  'Contacted Manually',
  'Interested',
  'Converted',
];

const SignalBars: React.FC<{ score: number }> = ({ score }) => {
  const activeBars = Math.max(1, Math.round((score / 100) * 5));
  const activeColor =
    score >= 75
      ? 'bg-[var(--status-success)]'
      : score >= 50
        ? 'bg-[var(--accent-text)]'
        : 'bg-[var(--status-warning)]';

  return (
    <div className="inline-flex items-end gap-0.5 h-3.5" aria-hidden="true">
      {[1, 2, 3, 4, 5].map((bar) => (
        <span
          key={bar}
          style={{ height: `${bar * 20}%` }}
          className={`w-1 rounded-xs ${bar <= activeBars ? activeColor : 'bg-[var(--bg-elevated)]'}`}
        />
      ))}
    </div>
  );
};

export const LeadsWorkspace: React.FC<LeadsWorkspaceProps> = ({
  uid,
  lang,
  leads,
  customCategories,
  filters,
  onChangeFilters,
  onSelectLead,
  onLeadsMutated,
}) => {
  const isAr = lang === 'ar';
  const AdvanceIcon = isAr ? ChevronLeft : ChevronRight;
  const [viewMode, setViewMode] = useState<'table' | 'pipeline'>('table');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [showAddModal, setShowAddModal] = useState(false);
  const [busyAction, setBusyAction] = useState(false);
  const [actionMsg, setActionMsg] = useState<string | null>(null);
  const [copiedPhoneId, setCopiedPhoneId] = useState<string | null>(null);

  const handleCopyPhone = async (lead: BusinessLead, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!lead.phone) return;
    try {
      await navigator.clipboard.writeText(lead.phone);
      setCopiedPhoneId(lead.id);
      setTimeout(() => setCopiedPhoneId((curr) => (curr === lead.id ? null : curr)), 1600);
    } catch {
      // Clipboard blocked
    }
  };

  const [manualForm, setManualForm] = useState({
    name: '',
    category: 'dental_clinics',
    governorate: 'cairo',
    city: '',
    district: '',
    address: '',
    phone: '',
    email: '',
    websiteUrl: '',
    sourceUrl: '',
    verificationStatus: 'partially_verified' as VerificationStatus,
  });

  const filteredLeads = useMemo(() => {
    const q = filters.search.trim().toLowerCase();
    const list = leads.filter((lead) => {
      if (filters.leadStatus === 'all' && lead.leadStatus === 'Archived') return false;
      if (filters.leadStatus !== 'all' && lead.leadStatus !== filters.leadStatus) return false;
      if (filters.governorate !== 'all') {
        const govAr = findGovernorateLabel(filters.governorate, 'ar');
        const govEn = findGovernorateLabel(filters.governorate, 'en');
        if (
          lead.governorate !== filters.governorate &&
          lead.governorate !== govAr &&
          lead.governorate !== govEn
        ) {
          return false;
        }
      }
      if (filters.category !== 'all' && lead.category !== filters.category) return false;
      if (filters.websiteStatus !== 'all' && lead.websiteStatus !== filters.websiteStatus) return false;
      if (filters.verificationStatus !== 'all' && lead.verificationStatus !== filters.verificationStatus) {
        return false;
      }
      if (lead.opportunityScore < filters.minScore) return false;
      if (filters.favoritesOnly && !lead.isFavorite) return false;
      if (q) {
        const haystack = [
          lead.name,
          lead.city,
          lead.district,
          lead.address,
          lead.phone,
          lead.websiteUrl,
          ...lead.tags,
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });

    list.sort((a, b) => {
      if (filters.sortBy === 'score_desc') return b.opportunityScore - a.opportunityScore;
      if (filters.sortBy === 'score_asc') return a.opportunityScore - b.opportunityScore;
      if (filters.sortBy === 'name') return a.name.localeCompare(b.name);
      const ta = (a.createdAt as { seconds?: number } | undefined)?.seconds || 0;
      const tb = (b.createdAt as { seconds?: number } | undefined)?.seconds || 0;
      return tb - ta;
    });

    return list;
  }, [leads, filters]);

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const toggleSelectAll = () => {
    if (selectedIds.length === filteredLeads.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(filteredLeads.map((l) => l.id));
    }
  };

  const handleToggleFavorite = async (lead: BusinessLead, e: React.MouseEvent) => {
    e.stopPropagation();
    await updateLeadFavoriteAndTags(lead.id, !lead.isFavorite, lead.tags);
    await onLeadsMutated();
  };

  const handleQuickStageChange = async (
    lead: BusinessLead,
    nextStatus: LeadStatus,
    e?: React.MouseEvent
  ) => {
    if (e) e.stopPropagation();
    setBusyAction(true);
    try {
      await updateLeadStatusAndVerification(uid, lead, {
        leadStatus: nextStatus,
        verificationStatus: lead.verificationStatus,
        reason: `Pipeline stage updated to ${nextStatus}`,
      });
      await onLeadsMutated();
    } finally {
      setBusyAction(false);
    }
  };

  const handleBulkStatus = async (status: LeadStatus) => {
    if (selectedIds.length === 0) return;
    setBusyAction(true);
    try {
      for (const id of selectedIds) {
        const lead = leads.find((l) => l.id === id);
        if (!lead) continue;
        await updateLeadStatusAndVerification(uid, lead, {
          leadStatus: status,
          verificationStatus: lead.verificationStatus,
          reason: `Bulk action: ${status}`,
        });
      }
      await recordAuditLog(
        uid,
        'bulk_status_update',
        'business',
        selectedIds[0],
        `Updated ${selectedIds.length} leads to ${status}`
      );
      setSelectedIds([]);
      await onLeadsMutated();
    } finally {
      setBusyAction(false);
    }
  };

  const handleMergeSelected = async () => {
    if (selectedIds.length < 2) return;
    setBusyAction(true);
    try {
      const selected = leads.filter((l) => selectedIds.includes(l.id));
      selected.sort((a, b) => b.opportunityScore - a.opportunityScore);
      const primary = selected[0];
      const duplicates = selected.slice(1);

      const mergedPhone = primary.phone || duplicates.find((d) => d.phone)?.phone || '';
      const mergedEmail = primary.email || duplicates.find((d) => d.email)?.email || '';
      const mergedWebsite =
        primary.websiteUrl || duplicates.find((d) => d.websiteUrl)?.websiteUrl || '';
      const mergedAddress = primary.address || duplicates.find((d) => d.address)?.address || '';
      const mergedTags = Array.from(new Set(selected.flatMap((s) => s.tags || []))).slice(0, 15);

      await updateLeadDetails(uid, primary, {
        name: primary.name,
        category: primary.category,
        governorate: primary.governorate,
        city: primary.city,
        district: primary.district,
        address: mergedAddress,
        phone: mergedPhone,
        email: mergedEmail,
        websiteUrl: mergedWebsite,
        verificationStatus: primary.verificationStatus,
      });
      await updateLeadFavoriteAndTags(
        primary.id,
        selected.some((s) => s.isFavorite),
        mergedTags
      );

      for (const dup of duplicates) {
        await deleteLeadRecord(uid, dup.id, dup.name);
      }

      await recordAuditLog(
        uid,
        'merge_duplicates',
        'business',
        primary.id,
        `Merged ${duplicates.length} duplicate records into ${primary.name}`
      );
      setSelectedIds([]);
      setActionMsg(
        isAr
          ? `تم دمج ${duplicates.length + 1} سجلات في "${primary.name}" بنجاح.`
          : `Merged ${duplicates.length + 1} records into "${primary.name}".`
      );
      await onLeadsMutated();
    } finally {
      setBusyAction(false);
    }
  };

  const handleBulkDelete = async () => {
    if (selectedIds.length === 0) return;
    setBusyAction(true);
    try {
      for (const id of selectedIds) {
        const lead = leads.find((l) => l.id === id);
        if (lead) {
          await deleteLeadRecord(uid, lead.id, lead.name);
        }
      }
      setSelectedIds([]);
      await onLeadsMutated();
    } finally {
      setBusyAction(false);
    }
  };

  const handleCreateManualLead = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualForm.name.trim()) return;
    setBusyAction(true);
    try {
      await createManualLead(uid, {
        ...manualForm,
        governorate: findGovernorateLabel(manualForm.governorate, 'ar'),
      });
      setShowAddModal(false);
      setManualForm({
        name: '',
        category: 'dental_clinics',
        governorate: 'cairo',
        city: '',
        district: '',
        address: '',
        phone: '',
        email: '',
        websiteUrl: '',
        sourceUrl: '',
        verificationStatus: 'partially_verified',
      });
      await onLeadsMutated();
    } finally {
      setBusyAction(false);
    }
  };

  const hasActiveFilters =
    filters.search !== '' ||
    filters.governorate !== 'all' ||
    filters.category !== 'all' ||
    filters.websiteStatus !== 'all' ||
    filters.leadStatus !== 'all' ||
    filters.minScore > 0 ||
    filters.favoritesOnly;

  const quickSegAll =
    filters.websiteStatus === 'all' &&
    filters.minScore === 0 &&
    !filters.favoritesOnly &&
    filters.leadStatus === 'all';
  const quickSegNoSite = filters.websiteStatus === 'no_website';
  const quickSegHigh = filters.minScore >= 75;
  const quickSegFav = filters.favoritesOnly;

  return (
    <div className="space-y-5">
      {/* Editorial Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-wider text-[var(--accent-text)]">
            {isAr ? 'دليل الفرص' : 'PROSPECT INDEX'}
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-[var(--text-primary)] mt-1">
            {isAr ? 'العملاء' : 'Leads'}
          </h1>
          <p className="text-sm text-[var(--text-secondary)] mt-1 font-mono tabular-nums">
            {filteredLeads.length} / {leads.length} {isAr ? 'سجل' : 'leads'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center p-1 rounded-lg bg-[var(--bg-secondary)] border border-[var(--border-hairline)] text-xs">
            <button
              type="button"
              onClick={() => setViewMode('table')}
              className={`relative h-8 inline-flex items-center gap-1.5 px-3.5 rounded-md font-semibold transition-colors cursor-pointer ${
                viewMode === 'table'
                  ? 'text-[var(--accent-contrast)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              {viewMode === 'table' && (
                <motion.span
                  layoutId="mersad-leads-viewmode"
                  transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                  className="absolute inset-0 rounded-md bg-[var(--accent-primary)]"
                />
              )}
              <Table2 className="w-3.5 h-3.5 relative z-10" />
              <span className="relative z-10">{isAr ? 'الجدول' : 'Table'}</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('pipeline')}
              className={`relative h-8 inline-flex items-center gap-1.5 px-3.5 rounded-md font-semibold transition-colors cursor-pointer ${
                viewMode === 'pipeline'
                  ? 'text-[var(--accent-contrast)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              {viewMode === 'pipeline' && (
                <motion.span
                  layoutId="mersad-leads-viewmode"
                  transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                  className="absolute inset-0 rounded-md bg-[var(--accent-primary)]"
                />
              )}
              <Columns3 className="w-3.5 h-3.5 relative z-10" />
              <span className="relative z-10">{isAr ? 'لوحة المسار' : 'Pipeline'}</span>
            </button>
          </div>
          <button
            type="button"
            onClick={() => exportLeadsToCsv(filteredLeads)}
            disabled={filteredLeads.length === 0}
            className="h-10 inline-flex items-center gap-2 px-4 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-hairline)] text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--border-strong)] disabled:opacity-40 transition-colors cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>CSV</span>
          </button>
          <button
            type="button"
            onClick={() => exportLeadsToJson(filteredLeads)}
            disabled={filteredLeads.length === 0}
            className="h-10 inline-flex items-center gap-2 px-4 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-hairline)] text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--border-strong)] disabled:opacity-40 transition-colors cursor-pointer"
          >
            <FileJson className="w-3.5 h-3.5" />
            <span>JSON</span>
          </button>
          <button
            type="button"
            onClick={() => setShowAddModal(true)}
            className="h-10 inline-flex items-center gap-2 px-5 rounded-lg mersad-btn-volt text-xs font-bold cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>{isAr ? 'إضافة عميل يدويًا' : 'Add Lead'}</span>
          </button>
        </div>
      </div>

      {/* Quick Segment Tabs + Reset */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex flex-wrap items-center gap-1 p-1 rounded-lg bg-[var(--bg-secondary)] border border-[var(--border-hairline)] text-xs">
          <button
            type="button"
            onClick={() =>
              onChangeFilters({
                ...filters,
                websiteStatus: 'all',
                minScore: 0,
                favoritesOnly: false,
                leadStatus: 'all',
              })
            }
            className={`h-8 px-4 rounded-md font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              quickSegAll
                ? 'bg-[var(--volt)] text-[var(--volt-ink)]'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            {isAr ? 'الكل' : 'All Active'}
          </button>
          <button
            type="button"
            onClick={() =>
              onChangeFilters({
                ...filters,
                websiteStatus: quickSegNoSite ? 'all' : 'no_website',
              })
            }
            className={`h-8 px-4 rounded-md font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              quickSegNoSite
                ? 'bg-[var(--status-success)] text-white'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            {isAr ? 'بدون موقع ظاهر' : 'No Website'}
          </button>
          <button
            type="button"
            onClick={() =>
              onChangeFilters({
                ...filters,
                minScore: quickSegHigh ? 0 : 75,
              })
            }
            className={`h-8 px-4 rounded-md font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              quickSegHigh
                ? 'bg-[var(--volt)] text-[var(--volt-ink)]'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            {isAr ? 'فرص عالية (75+)' : 'High Potential (75+)'}
          </button>
          <button
            type="button"
            onClick={() =>
              onChangeFilters({
                ...filters,
                favoritesOnly: !filters.favoritesOnly,
              })
            }
            className={`h-8 px-4 rounded-md font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              quickSegFav
                ? 'bg-[var(--status-warning)] text-[#08090B]'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            {isAr ? 'المفضلة' : 'Favorites'}
          </button>
        </div>

        {hasActiveFilters && (
          <button
            type="button"
            onClick={() =>
              onChangeFilters({
                search: '',
                governorate: 'all',
                category: 'all',
                websiteStatus: 'all',
                verificationStatus: 'all',
                leadStatus: 'all',
                minScore: 0,
                favoritesOnly: false,
                sortBy: filters.sortBy,
              })
            }
            className="h-8 inline-flex items-center gap-1.5 px-3 rounded-lg text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>{isAr ? 'مسح الفلاتر' : 'Reset Filters'}</span>
          </button>
        )}
      </div>

      {actionMsg && (
        <div className="bg-emerald-500/10 border border-emerald-500/30 rounded-xl px-4 py-2.5 flex items-center justify-between text-xs text-[var(--status-success)]">
          <span>{actionMsg}</span>
          <button type="button" onClick={() => setActionMsg(null)}>
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Balanced 3-Column Filter Grid */}
      <div className="mersad-card rounded-xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        <div className="relative">
          <Search className="w-4 h-4 text-[var(--text-secondary)] absolute top-3 start-3.5 pointer-events-none" />
          <input
            type="text"
            value={filters.search}
            onChange={(e) => onChangeFilters({ ...filters, search: e.target.value })}
            placeholder={
              isAr ? 'بحث بالاسم، المدينة، الهاتف، الوسوم...' : 'Search name, city, phone, tags...'
            }
            className="w-full h-10 ps-10 pe-3 rounded-lg mersad-input text-xs"
          />
        </div>

        <select
          value={filters.governorate}
          onChange={(e) => onChangeFilters({ ...filters, governorate: e.target.value })}
          className="h-10 px-3 rounded-lg mersad-input text-xs"
        >
          <option value="all">{isAr ? 'كل المحافظات' : 'All Governorates'}</option>
          {EGYPT_GOVERNORATES.map((g) => (
            <option key={g.id} value={g.id}>
              {isAr ? g.nameAr : g.nameEn}
            </option>
          ))}
        </select>

        <select
          value={filters.category}
          onChange={(e) => onChangeFilters({ ...filters, category: e.target.value })}
          className="h-10 px-3 rounded-lg mersad-input text-xs"
        >
          <option value="all">{isAr ? 'كل التصنيفات' : 'All Categories'}</option>
          {DEFAULT_BUSINESS_CATEGORIES.map((c) => (
            <option key={c.id} value={c.id}>
              {isAr ? c.nameAr : c.nameEn}
            </option>
          ))}
          {customCategories.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>

        <select
          value={filters.websiteStatus}
          onChange={(e) =>
            onChangeFilters({
              ...filters,
              websiteStatus: e.target.value as WebsiteStatus | 'all',
            })
          }
          className="h-10 px-3 rounded-lg mersad-input text-xs"
        >
          <option value="all">{isAr ? 'حالة الموقع: الكل' : 'Website: All'}</option>
          <option value="no_website">{WEBSITE_STATUS_LABELS.no_website[lang]}</option>
          <option value="social_only">{WEBSITE_STATUS_LABELS.social_only[lang]}</option>
          <option value="needs_check">{WEBSITE_STATUS_LABELS.needs_check[lang]}</option>
          <option value="verified_website">{WEBSITE_STATUS_LABELS.verified_website[lang]}</option>
        </select>

        <select
          value={filters.leadStatus}
          onChange={(e) =>
            onChangeFilters({
              ...filters,
              leadStatus: e.target.value as LeadStatus | 'all',
            })
          }
          className="h-10 px-3 rounded-lg mersad-input text-xs"
        >
          <option value="all">{isAr ? 'الحالة: النشطة' : 'Status: Active'}</option>
          {ALL_STATUSES.map((s) => (
            <option key={s} value={s}>
              {STATUS_LABELS[s][lang]}
            </option>
          ))}
        </select>

        <div className="flex items-center gap-2">
          <select
            value={filters.sortBy}
            onChange={(e) =>
              onChangeFilters({
                ...filters,
                sortBy: e.target.value as LeadsFilterState['sortBy'],
              })
            }
            className="flex-1 h-10 px-3 rounded-lg mersad-input text-xs"
          >
            <option value="score_desc">{isAr ? 'الترتيب: الأعلى تقييمًا' : 'Sort: Highest Score'}</option>
            <option value="score_asc">{isAr ? 'الترتيب: الأقل تقييمًا' : 'Sort: Lowest Score'}</option>
            <option value="recent">{isAr ? 'الترتيب: الأحدث' : 'Sort: Most Recent'}</option>
            <option value="name">{isAr ? 'الترتيب: الأبجدي' : 'Sort: Name'}</option>
          </select>

          <button
            type="button"
            onClick={() =>
              onChangeFilters({ ...filters, favoritesOnly: !filters.favoritesOnly })
            }
            title={isAr ? 'المفضلة فقط' : 'Favorites only'}
            className={`h-10 w-10 rounded-lg border flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
              filters.favoritesOnly
                ? 'bg-amber-500/20 border-amber-500/50 text-[var(--status-warning)]'
                : 'bg-[var(--bg-subtle)] border-[var(--border-hairline)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <Star className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Bulk Action Bar */}
      <AnimatePresence>
        {selectedIds.length > 0 && (
          <motion.div
            initial={{ opacity: 0, y: -8, scale: 0.99 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.99 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            className="bg-[var(--bg-elevated)] border border-[var(--border-strong)] rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3"
          >
          <span className="text-xs font-bold text-[var(--text-primary)] font-mono tabular-nums">
            {selectedIds.length} {isAr ? 'عنصر محدد' : 'selected'}
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={busyAction}
              onClick={() => handleBulkStatus('Qualified')}
              className="h-8 px-3.5 rounded-lg bg-emerald-500/15 text-[var(--status-success)] text-xs font-semibold hover:bg-emerald-500/25 cursor-pointer"
            >
              {isAr ? 'تأهيل المحدد' : 'Mark Qualified'}
            </button>
            <button
              type="button"
              disabled={busyAction}
              onClick={() => handleBulkStatus('Archived')}
              className="h-8 inline-flex items-center gap-1 px-3.5 rounded-lg bg-[var(--bg-surface)] text-[var(--text-secondary)] text-xs hover:text-[var(--text-primary)] cursor-pointer"
            >
              <Archive className="w-3.5 h-3.5" />
              <span>{isAr ? 'أرشفة' : 'Archive'}</span>
            </button>
            {selectedIds.length >= 2 && (
              <button
                type="button"
                disabled={busyAction}
                onClick={handleMergeSelected}
                className="h-8 inline-flex items-center gap-1 px-3.5 rounded-lg bg-[var(--accent-soft)] text-[var(--accent-text)] text-xs font-semibold cursor-pointer"
              >
                <GitMerge className="w-3.5 h-3.5" />
                <span>{isAr ? 'دمج المكرر' : 'Merge Duplicates'}</span>
              </button>
            )}
            <button
              type="button"
              disabled={busyAction}
              onClick={() =>
                exportLeadsToCsv(leads.filter((l) => selectedIds.includes(l.id)))
              }
              className="h-8 px-3.5 rounded-lg bg-[var(--bg-surface)] text-[var(--text-primary)] text-xs cursor-pointer"
            >
              {isAr ? 'تصدير المحدد' : 'Export Selected'}
            </button>
            <button
              type="button"
              disabled={busyAction}
              onClick={handleBulkDelete}
              className="h-8 inline-flex items-center gap-1 px-3.5 rounded-lg bg-rose-500/15 text-[var(--status-danger)] text-xs font-semibold cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>{isAr ? 'حذف' : 'Delete'}</span>
            </button>
          </div>
        </motion.div>
        )}
      </AnimatePresence>

      {/* Leads Data View */}
      <div className="mersad-card rounded-xl overflow-hidden">
        {filteredLeads.length === 0 ? (
          <div className="p-12 text-center space-y-3">
            <p className="text-sm text-[var(--text-secondary)]">
              {isAr
                ? 'لا توجد نتائج مطابقة للفلاتر الحالية.'
                : 'No leads match the active filters.'}
            </p>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={() =>
                  onChangeFilters({
                    search: '',
                    governorate: 'all',
                    category: 'all',
                    websiteStatus: 'all',
                    verificationStatus: 'all',
                    leadStatus: 'all',
                    minScore: 0,
                    favoritesOnly: false,
                    sortBy: filters.sortBy,
                  })
                }
                className="h-9 px-4 rounded-lg bg-[var(--bg-elevated)] text-xs font-semibold text-[var(--accent-text)] cursor-pointer"
              >
                {isAr ? 'عرض جميع العملاء' : 'Show All Leads'}
              </button>
            )}
          </div>
        ) : viewMode === 'pipeline' ? (
          <div className="p-4 sm:p-5 overflow-x-auto">
            <div className="grid grid-flow-col auto-cols-[270px] sm:auto-cols-[285px] gap-4 items-start">
              {PIPELINE_STAGES.map((stage, stageIndex) => {
                const stageLeads = filteredLeads.filter((l) => l.leadStatus === stage);
                const nextStage =
                  stageIndex < PIPELINE_STAGES.length - 1
                    ? PIPELINE_STAGES[stageIndex + 1]
                    : null;

                return (
                  <motion.div
                    key={stage}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.22, delay: stageIndex * 0.04, ease: [0.16, 1, 0.3, 1] }}
                    className="bg-[var(--bg-subtle)] border border-[var(--border-hairline)] rounded-xl p-3 flex flex-col gap-3 min-h-[340px] max-h-[620px]"
                  >
                    <div className="flex items-center justify-between px-1 pt-0.5">
                      <span className="font-display text-xs font-bold text-[var(--text-primary)]">
                        {STATUS_LABELS[stage][lang]}
                      </span>
                      <span className="font-mono text-xs font-bold tabular-nums text-[var(--accent-text)]">
                        {stageLeads.length}
                      </span>
                    </div>

                    <div className="space-y-2.5 overflow-y-auto flex-1 pe-0.5">
                      {stageLeads.length === 0 ? (
                        <p className="text-[11px] text-[var(--text-secondary)] text-center py-8">
                          {isAr ? 'لا توجد شركات في هذه المرحلة' : 'No leads in this stage'}
                        </p>
                      ) : (
                        stageLeads.map((lead, cardIdx) => (
                          <motion.div
                            key={lead.id}
                            layout
                            initial={{ opacity: 0, y: 8 }}
                            animate={{ opacity: 1, y: 0 }}
                            whileHover={{ y: -2 }}
                            whileTap={{ scale: 0.99 }}
                            transition={{ duration: 0.18, delay: Math.min(cardIdx * 0.025, 0.2), ease: [0.16, 1, 0.3, 1] }}
                            onClick={() => onSelectLead(lead)}
                            className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] hover:border-[var(--border-strong)] rounded-xl p-3.5 space-y-2.5 cursor-pointer transition-colors"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <p className="text-xs font-bold text-[var(--text-primary)] leading-snug line-clamp-2">
                                {lead.name}
                              </p>
                              <button
                                type="button"
                                onClick={(e) => handleToggleFavorite(lead, e)}
                                className="shrink-0"
                              >
                                <Star
                                  className={`w-3.5 h-3.5 ${
                                    lead.isFavorite
                                      ? 'fill-amber-400 text-amber-400'
                                      : 'text-[var(--text-secondary)]/45'
                                  }`}
                                />
                              </button>
                            </div>

                            <div className="flex items-center justify-between gap-2">
                              <p className="text-[11px] text-[var(--text-secondary)] truncate">
                                {findCategoryLabel(lead.category, lang)} ·{' '}
                                {findGovernorateLabel(lead.governorate, lang)}
                              </p>
                              <div className="flex items-center gap-1 shrink-0">
                                {lead.phone && (
                                  <button
                                    type="button"
                                    onClick={(e) => handleCopyPhone(lead, e)}
                                    title={lead.phone}
                                    className="w-6 h-6 rounded-md bg-[var(--bg-elevated)] flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--accent-text)] cursor-pointer"
                                  >
                                    {copiedPhoneId === lead.id ? (
                                      <Check className="w-3 h-3 text-[var(--status-success)]" />
                                    ) : (
                                      <Phone className="w-3 h-3" />
                                    )}
                                  </button>
                                )}
                                {lead.websiteUrl && (
                                  <a
                                    href={lead.websiteUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    onClick={(e) => e.stopPropagation()}
                                    title={lead.websiteUrl}
                                    className="w-6 h-6 rounded-md bg-[var(--bg-elevated)] flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--accent-text)]"
                                  >
                                    <ExternalLink className="w-3 h-3" />
                                  </a>
                                )}
                              </div>
                            </div>

                            <div className="flex items-center justify-between gap-2 pt-2 border-t border-[var(--border-hairline)]">
                              <div className="inline-flex items-center gap-2">
                                <SignalBars score={lead.opportunityScore} />
                                <span className="font-mono text-xs font-bold tabular-nums text-[var(--accent-text)]">
                                  {lead.opportunityScore}
                                </span>
                              </div>
                              {nextStage && (
                                <button
                                  type="button"
                                  disabled={busyAction}
                                  onClick={(e) => handleQuickStageChange(lead, nextStage, e)}
                                  title={`${isAr ? 'نقل إلى' : 'Move to'} ${STATUS_LABELS[nextStage][lang]}`}
                                  className="h-7 inline-flex items-center gap-1 px-2.5 rounded-md bg-[var(--bg-elevated)] text-[10px] font-semibold text-[var(--text-primary)] hover:bg-[var(--volt)] hover:text-[var(--volt-ink)] transition-colors cursor-pointer"
                                >
                                  <span className="truncate max-w-[90px]">
                                    {STATUS_LABELS[nextStage][lang]}
                                  </span>
                                  <AdvanceIcon className="w-3 h-3 shrink-0" />
                                </button>
                              )}
                            </div>
                          </motion.div>
                        ))
                      )}
                    </div>
                  </motion.div>
                );
              })}
            </div>
          </div>
        ) : (
          <>
            {/* Desktop Clean Editorial Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-sm text-start">
                <thead className="bg-[var(--bg-subtle)] border-b border-[var(--border-hairline)] text-xs text-[var(--text-secondary)]">
                  <tr>
                    <th className="py-3.5 px-4 w-10">
                      <input
                        type="checkbox"
                        checked={
                          filteredLeads.length > 0 &&
                          selectedIds.length === filteredLeads.length
                        }
                        onChange={toggleSelectAll}
                        className="rounded border-[var(--border-hairline)]"
                      />
                    </th>
                    <th className="py-3.5 px-2 w-8" />
                    <th className="py-3.5 px-4 text-start font-semibold">
                      {isAr ? 'النشاط التجاري' : 'Business'}
                    </th>
                    <th className="py-3.5 px-4 text-start font-semibold">
                      {isAr ? 'الموقع الجغرافي' : 'Location'}
                    </th>
                    <th className="py-3.5 px-4 text-start font-semibold">
                      {isAr ? 'حالة الموقع' : 'Website'}
                    </th>
                    <th className="py-3.5 px-4 text-start font-semibold">
                      {isAr ? 'التحقق' : 'Verification'}
                    </th>
                    <th className="py-3.5 px-4 text-start font-semibold">
                      {isAr ? 'الحالة' : 'Status'}
                    </th>
                    <th className="py-3.5 px-4 text-end font-semibold">
                      {isAr ? 'إشارة الفرصة' : 'Signal'}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-hairline)]">
                  {filteredLeads.map((lead, idx) => {
                    const checked = selectedIds.includes(lead.id);
                    const scoreColor =
                      lead.opportunityScore >= 75
                        ? 'text-[var(--status-success)]'
                        : lead.opportunityScore >= 50
                          ? 'text-[var(--accent-text)]'
                          : 'text-[var(--text-secondary)]';

                    return (
                      <motion.tr
                        key={lead.id}
                        initial={{ opacity: 0, y: 5 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.16, delay: Math.min(idx * 0.018, 0.25) }}
                        onClick={() => onSelectLead(lead)}
                        className="hover:bg-[var(--bg-elevated)]/55 cursor-pointer transition-colors"
                      >
                        <td className="py-3 px-4" onClick={(e) => e.stopPropagation()}>
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleSelect(lead.id)}
                            className="rounded border-[var(--border-hairline)]"
                          />
                        </td>
                        <td className="py-3 px-2" onClick={(e) => handleToggleFavorite(lead, e)}>
                          <Star
                            className={`w-4 h-4 transition-colors ${
                              lead.isFavorite
                                ? 'fill-amber-400 text-amber-400'
                                : 'text-[var(--text-secondary)]/45 hover:text-amber-400'
                            }`}
                          />
                        </td>
                        <td className="py-3 px-4 max-w-[280px]">
                          <p className="font-semibold text-[var(--text-primary)] truncate">
                            {lead.name}
                          </p>
                          <div className="flex items-center gap-2 text-xs text-[var(--text-secondary)] mt-0.5">
                            <span className="truncate">{findCategoryLabel(lead.category, lang)}</span>
                            {lead.phone && (
                              <button
                                type="button"
                                onClick={(e) => handleCopyPhone(lead, e)}
                                title={isAr ? 'نسخ الهاتف' : 'Copy phone'}
                                className="inline-flex items-center gap-1 font-mono hover:text-[var(--accent-text)] transition-colors shrink-0 cursor-pointer"
                              >
                                <span>· {lead.phone}</span>
                                {copiedPhoneId === lead.id ? (
                                  <Check className="w-3 h-3 text-[var(--status-success)]" />
                                ) : (
                                  <Copy className="w-2.5 h-2.5 opacity-60" />
                                )}
                              </button>
                            )}
                          </div>
                        </td>
                        <td className="py-3 px-4 text-xs text-[var(--text-secondary)] whitespace-nowrap">
                          {findGovernorateLabel(lead.governorate, lang)}
                          {lead.city ? ` · ${lead.city}` : ''}
                        </td>
                        <td className="py-3 px-4 text-xs font-medium whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <span
                              className={
                                lead.websiteStatus === 'no_website' ||
                                lead.websiteStatus === 'social_only'
                                  ? 'text-[var(--status-success)]'
                                  : lead.websiteStatus === 'needs_check'
                                    ? 'text-[var(--status-warning)]'
                                    : 'text-[var(--text-secondary)]'
                              }
                            >
                              {WEBSITE_STATUS_LABELS[lead.websiteStatus][lang]}
                            </span>
                            {lead.websiteUrl && (
                              <a
                                href={lead.websiteUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                onClick={(e) => e.stopPropagation()}
                                className="text-[var(--accent-text)] hover:opacity-80"
                              >
                                <ExternalLink className="w-3 h-3" />
                              </a>
                            )}
                          </div>
                        </td>
                        <td className="py-3 px-4 text-xs text-[var(--text-secondary)] whitespace-nowrap">
                          {VERIFICATION_LABELS[lead.verificationStatus][lang]}
                        </td>
                        <td className="py-3 px-4 text-xs text-[var(--text-primary)] whitespace-nowrap">
                          {STATUS_LABELS[lead.leadStatus][lang]}
                        </td>
                        <td className="py-3 px-4 text-end whitespace-nowrap">
                          <div className="inline-flex items-center gap-2.5 justify-end">
                            {lead.phone && (
                              <a
                                href={`tel:${lead.phone.replace(/\s+/g, '')}`}
                                onClick={(e) => e.stopPropagation()}
                                title={isAr ? 'اتصال مباشر' : 'Call'}
                                className="w-7 h-7 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-hairline)] flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--accent-text)] hover:border-[var(--border-strong)] transition-colors"
                              >
                                <Phone className="w-3 h-3" />
                              </a>
                            )}
                            <SignalBars score={lead.opportunityScore} />
                            <span
                              className={`font-mono text-sm font-bold tabular-nums w-7 text-end ${scoreColor}`}
                            >
                              {lead.opportunityScore}
                            </span>
                          </div>
                        </td>
                      </motion.tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile Card List */}
            <div className="md:hidden divide-y divide-[var(--border-hairline)]">
              {filteredLeads.map((lead) => (
                <div
                  key={lead.id}
                  onClick={() => onSelectLead(lead)}
                  className="p-4 space-y-2 hover:bg-[var(--bg-elevated)]/40 cursor-pointer"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-2.5 min-w-0">
                      <input
                        type="checkbox"
                        checked={selectedIds.includes(lead.id)}
                        onClick={(e) => e.stopPropagation()}
                        onChange={() => toggleSelect(lead.id)}
                        className="mt-1 rounded border-[var(--border-hairline)]"
                      />
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[var(--text-primary)] truncate">
                          {lead.name}
                        </p>
                        <p className="text-xs text-[var(--text-secondary)] mt-0.5 truncate">
                          {findCategoryLabel(lead.category, lang)} ·{' '}
                          {findGovernorateLabel(lead.governorate, lang)}
                        </p>
                      </div>
                    </div>
                    <div className="inline-flex items-center gap-2 shrink-0">
                      <SignalBars score={lead.opportunityScore} />
                      <span className="font-mono text-sm font-bold tabular-nums text-[var(--accent-text)]">
                        {lead.opportunityScore}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center justify-between text-xs text-[var(--text-secondary)] ps-6">
                    <span>
                      {WEBSITE_STATUS_LABELS[lead.websiteStatus][lang]} ·{' '}
                      {TIER_LABELS[lead.opportunityTier][lang]}
                    </span>
                    <button
                      type="button"
                      onClick={(e) => handleToggleFavorite(lead, e)}
                      className="p-1"
                    >
                      <Star
                        className={`w-4 h-4 ${
                          lead.isFavorite ? 'fill-amber-400 text-amber-400' : 'text-[var(--text-secondary)]/50'
                        }`}
                      />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </div>

      {/* Add Manual Lead Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-xs flex items-center justify-center p-4">
          <motion.form
            initial={{ opacity: 0, scale: 0.96, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            onSubmit={handleCreateManualLead}
            className="mersad-card rounded-xl max-w-lg w-full p-6 space-y-4 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-[var(--text-primary)]">
                {isAr ? 'إضافة نشاط تجاري يدويًا' : 'Add Business Lead Manually'}
              </h2>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="sm:col-span-2">
                <label className="text-[var(--text-secondary)] block mb-1">
                  {isAr ? 'اسم الشركة / المركز *' : 'Business Name *'}
                </label>
                <input
                  required
                  type="text"
                  value={manualForm.name}
                  onChange={(e) => setManualForm({ ...manualForm, name: e.target.value })}
                  className="w-full h-10 px-3 rounded-lg mersad-input"
                />
              </div>

              <div>
                <label className="text-[var(--text-secondary)] block mb-1">
                  {isAr ? 'التصنيف' : 'Category'}
                </label>
                <select
                  value={manualForm.category}
                  onChange={(e) => setManualForm({ ...manualForm, category: e.target.value })}
                  className="w-full h-10 px-3 rounded-lg mersad-input"
                >
                  {DEFAULT_BUSINESS_CATEGORIES.map((c) => (
                    <option key={c.id} value={c.id}>
                      {isAr ? c.nameAr : c.nameEn}
                    </option>
                  ))}
                  {customCategories.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-[var(--text-secondary)] block mb-1">
                  {isAr ? 'المحافظة' : 'Governorate'}
                </label>
                <select
                  value={manualForm.governorate}
                  onChange={(e) =>
                    setManualForm({ ...manualForm, governorate: e.target.value })
                  }
                  className="w-full h-10 px-3 rounded-lg mersad-input"
                >
                  {EGYPT_GOVERNORATES.map((g) => (
                    <option key={g.id} value={g.id}>
                      {isAr ? g.nameAr : g.nameEn}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-[var(--text-secondary)] block mb-1">
                  {isAr ? 'المدينة' : 'City'}
                </label>
                <input
                  type="text"
                  value={manualForm.city}
                  onChange={(e) => setManualForm({ ...manualForm, city: e.target.value })}
                  className="w-full h-10 px-3 rounded-lg mersad-input"
                />
              </div>

              <div>
                <label className="text-[var(--text-secondary)] block mb-1">
                  {isAr ? 'الهاتف' : 'Phone'}
                </label>
                <input
                  type="text"
                  value={manualForm.phone}
                  onChange={(e) => setManualForm({ ...manualForm, phone: e.target.value })}
                  className="w-full h-10 px-3 rounded-lg mersad-input"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="text-[var(--text-secondary)] block mb-1">
                  {isAr ? 'العنوان' : 'Address'}
                </label>
                <input
                  type="text"
                  value={manualForm.address}
                  onChange={(e) => setManualForm({ ...manualForm, address: e.target.value })}
                  className="w-full h-10 px-3 rounded-lg mersad-input"
                />
              </div>

              <div>
                <label className="text-[var(--text-secondary)] block mb-1">
                  {isAr ? 'الموقع الإلكتروني (إن وجد)' : 'Website URL (if any)'}
                </label>
                <input
                  type="text"
                  value={manualForm.websiteUrl}
                  onChange={(e) =>
                    setManualForm({ ...manualForm, websiteUrl: e.target.value })
                  }
                  placeholder="https://..."
                  className="w-full h-10 px-3 rounded-lg mersad-input"
                />
              </div>

              <div>
                <label className="text-[var(--text-secondary)] block mb-1">
                  {isAr ? 'رابط المصدر الموثق' : 'Source URL'}
                </label>
                <input
                  type="text"
                  value={manualForm.sourceUrl}
                  onChange={(e) =>
                    setManualForm({ ...manualForm, sourceUrl: e.target.value })
                  }
                  placeholder="https://..."
                  className="w-full h-10 px-3 rounded-lg mersad-input"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-[var(--border-hairline)]">
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="h-9 px-4 rounded-lg bg-[var(--bg-elevated)] text-xs text-[var(--text-secondary)]"
              >
                {isAr ? 'إلغاء' : 'Cancel'}
              </button>
              <button
                type="submit"
                disabled={busyAction}
                className="h-9 px-5 rounded-lg mersad-btn-volt text-xs font-bold cursor-pointer"
              >
                {isAr ? 'حفظ العميل' : 'Save Lead'}
              </button>
            </div>
          </motion.form>
        </div>
      )}
    </div>
  );
};
