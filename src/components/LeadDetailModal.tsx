import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AdvancedMarker,
  Map as GoogleMap,
  Pin,
} from '@vis.gl/react-google-maps';
import { AnimatedNumber } from './MotionPrimitives.tsx';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Copy,
  Edit3,
  ExternalLink,
  Globe,
  Loader2,
  Mail,
  MapPin,
  Navigation,
  Phone,
  Plus,
  Sparkles,
  Star,
  Trash2,
} from 'lucide-react';
import {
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
import { apiPost } from '../services/apiClient.ts';
import {
  addLeadNote,
  deleteLeadNote,
  deleteLeadRecord,
  fetchLeadHistory,
  fetchLeadNotes,
  saveLeadAiAnalysis,
  updateLeadDetails,
  updateLeadFavoriteAndTags,
  updateLeadManualScore,
  updateLeadStatusAndVerification,
} from '../services/firestoreService.ts';
import type {
  BusinessLead,
  Language,
  LeadAiAnalysis,
  LeadNote,
  LeadStatus,
  LeadStatusHistory,
  VerificationStatus,
} from '../types/mersad.ts';

interface LeadDetailModalProps {
  uid: string;
  lang: Language;
  lead: BusinessLead;
  onClose: () => void;
  onLeadUpdated: () => Promise<void>;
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

export const LeadDetailModal: React.FC<LeadDetailModalProps> = ({
  uid,
  lang,
  lead,
  onClose,
  onLeadUpdated,
}) => {
  const isAr = lang === 'ar';
  const BackIcon = isAr ? ArrowRight : ArrowLeft;
  const mapsKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY;

  const [notes, setNotes] = useState<LeadNote[]>([]);
  const [history, setHistory] = useState<LeadStatusHistory[]>([]);
  const [noteInput, setNoteInput] = useState('');
  const [tagInput, setTagInput] = useState('');
  const [analyzing, setAnalyzing] = useState(false);
  const [analysisError, setAnalysisError] = useState<string | null>(null);

  const [manualScore, setManualScore] = useState(lead.opportunityScore);
  const [overrideNote, setOverrideNote] = useState(lead.scoreBreakdown.overrideNote || '');
  const [savingScore, setSavingScore] = useState(false);
  const [copiedField, setCopiedField] = useState<string | null>(null);

  const [editing, setEditing] = useState(false);
  const [editForm, setEditForm] = useState({
    name: lead.name,
    category: lead.category,
    governorate: lead.governorate,
    city: lead.city,
    district: lead.district,
    address: lead.address,
    phone: lead.phone,
    email: lead.email,
    websiteUrl: lead.websiteUrl,
    verificationStatus: lead.verificationStatus,
  });

  useEffect(() => {
    setManualScore(lead.opportunityScore);
    setOverrideNote(lead.scoreBreakdown.overrideNote || '');
    setEditForm({
      name: lead.name,
      category: lead.category,
      governorate: lead.governorate,
      city: lead.city,
      district: lead.district,
      address: lead.address,
      phone: lead.phone,
      email: lead.email,
      websiteUrl: lead.websiteUrl,
      verificationStatus: lead.verificationStatus,
    });
    void (async () => {
      try {
        const [n, h] = await Promise.all([
          fetchLeadNotes(uid, lead.id),
          fetchLeadHistory(uid, lead.id),
        ]);
        setNotes(n);
        setHistory(h);
      } catch (err) {
        console.error('Failed to load lead notes/history:', err);
      }
    })();
  }, [uid, lead]);

  const handleStatusChange = async (newStatus: LeadStatus) => {
    await updateLeadStatusAndVerification(uid, lead, {
      leadStatus: newStatus,
      verificationStatus: lead.verificationStatus,
      reason: `Changed status to ${newStatus}`,
    });
    await onLeadUpdated();
  };

  const handleVerificationChange = async (newVer: VerificationStatus) => {
    await updateLeadStatusAndVerification(uid, lead, {
      leadStatus: lead.leadStatus,
      verificationStatus: newVer,
      reason: `Changed verification to ${newVer}`,
    });
    await onLeadUpdated();
  };

  const handleRunAnalysis = async () => {
    setAnalyzing(true);
    setAnalysisError(null);
    try {
      const res = await apiPost<{ analysis: LeadAiAnalysis }>('/api/ai/analyze', {
        lead,
        lang,
      });
      await saveLeadAiAnalysis(uid, lead.id, res.analysis);
      await onLeadUpdated();
    } catch (err) {
      setAnalysisError(err instanceof Error ? err.message : 'AI analysis failed');
    } finally {
      setAnalyzing(false);
    }
  };

  const handleSaveScoreOverride = async () => {
    setSavingScore(true);
    try {
      await updateLeadManualScore(uid, lead, manualScore, overrideNote);
      await onLeadUpdated();
    } finally {
      setSavingScore(false);
    }
  };

  const handleAddTag = async () => {
    const clean = tagInput.trim();
    if (!clean) return;
    const nextTags = Array.from(new Set([...lead.tags, clean])).slice(0, 15);
    await updateLeadFavoriteAndTags(lead.id, lead.isFavorite, nextTags);
    setTagInput('');
    await onLeadUpdated();
  };

  const handleRemoveTag = async (tag: string) => {
    const nextTags = lead.tags.filter((t) => t !== tag);
    await updateLeadFavoriteAndTags(lead.id, lead.isFavorite, nextTags);
    await onLeadUpdated();
  };

  const handleAddNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteInput.trim()) return;
    const created = await addLeadNote(uid, lead.id, noteInput.trim());
    setNotes((prev) => [created, ...prev]);
    setNoteInput('');
  };

  const handleDeleteNote = async (noteId: string) => {
    await deleteLeadNote(lead.id, noteId);
    setNotes((prev) => prev.filter((n) => n.id !== noteId));
  };

  const handleSaveEdits = async (e: React.FormEvent) => {
    e.preventDefault();
    await updateLeadDetails(uid, lead, editForm);
    setEditing(false);
    await onLeadUpdated();
  };

  const handleDeleteLead = async () => {
    await deleteLeadRecord(uid, lead.id, lead.name);
    await onLeadUpdated();
    onClose();
  };

  const handleCopyText = async (field: string, value: string) => {
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(field);
      setTimeout(() => {
        setCopiedField((curr) => (curr === field ? null : curr));
      }, 1800);
    } catch {
      // Clipboard blocked in restricted browser context
    }
  };

  const handleCopyProjectBrief = () => {
    const locationParts = [
      findGovernorateLabel(lead.governorate, lang),
      lead.city,
      lead.district,
    ].filter(Boolean);
    const lines = [
      `${isAr ? 'النشاط' : 'Business'}: ${lead.name}`,
      `${isAr ? 'التصنيف' : 'Category'}: ${findCategoryLabel(lead.category, lang)}`,
      `${isAr ? 'الموقع' : 'Location'}: ${locationParts.join(' · ')}`,
      lead.address ? `${isAr ? 'العنوان' : 'Address'}: ${lead.address}` : '',
      lead.phone ? `${isAr ? 'الهاتف' : 'Phone'}: ${lead.phone}` : '',
      lead.email ? `${isAr ? 'البريد' : 'Email'}: ${lead.email}` : '',
      `${isAr ? 'الموقع الإلكتروني' : 'Website'}: ${
        lead.websiteUrl || WEBSITE_STATUS_LABELS[lead.websiteStatus][lang]
      }`,
      typeof lead.rating === 'number' && lead.rating > 0
        ? `${isAr ? 'تقييم جوجل' : 'Google Rating'}: ${lead.rating.toFixed(1)} (${
            lead.userRatingCount ?? 0
          })`
        : '',
      `${isAr ? 'درجة الفرصة' : 'Opportunity Score'}: ${lead.opportunityScore}/100 (${
        TIER_LABELS[lead.opportunityTier][lang]
      })`,
    ].filter(Boolean);

    if (lead.aiAnalysis) {
      lines.push(
        '',
        `${isAr ? 'الفرصة المقترحة' : 'Opportunity Summary'}: ${lead.aiAnalysis.opportunityExplanation}`,
        `${isAr ? 'الخدمات المقترحة' : 'Recommended Services'}: ${lead.aiAnalysis.recommendedServices.join(', ')}`
      );
    }

    void handleCopyText('brief', lines.join('\n'));
  };

  const gaugeRadius = 30;
  const gaugeCirc = 2 * Math.PI * gaugeRadius;
  const gaugeOffset = gaugeCirc - (lead.opportunityScore / 100) * gaugeCirc;
  const gaugeColor =
    lead.opportunityScore >= 75
      ? 'var(--status-success)'
      : lead.opportunityScore >= 50
        ? 'var(--accent-primary)'
        : 'var(--status-warning)';

  return (
    <div className="space-y-6">
      {/* Top Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <button
          type="button"
          onClick={onClose}
          className="h-9 inline-flex items-center gap-2 text-sm font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
        >
          <BackIcon className="w-4 h-4" />
          <span>{isAr ? 'العودة إلى القائمة' : 'Back to Leads'}</span>
        </button>

        <div className="flex flex-wrap items-center gap-2">
          {lead.phone && (
            <a
              href={`tel:${lead.phone.replace(/\s+/g, '')}`}
              className="h-9 inline-flex items-center gap-1.5 px-4 rounded-lg mersad-card text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--border-strong)] transition-colors"
            >
              <Phone className="w-3.5 h-3.5 text-[var(--status-success)]" />
              <span>{isAr ? 'اتصال' : 'Call'}</span>
            </a>
          )}

          {(lead.lat !== null && lead.lng !== null) || lead.address ? (
            <a
              href={
                lead.lat !== null && lead.lng !== null
                  ? `https://www.google.com/maps/search/?api=1&query=${lead.lat},${lead.lng}`
                  : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                      `${lead.name} ${lead.address || lead.city}`
                    )}`
              }
              target="_blank"
              rel="noopener noreferrer"
              className="h-9 inline-flex items-center gap-1.5 px-4 rounded-lg mersad-card text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--border-strong)] transition-colors"
            >
              <Navigation className="w-3.5 h-3.5 text-[var(--accent-text)]" />
              <span>{isAr ? 'خرائط جوجل' : 'Google Maps'}</span>
            </a>
          ) : null}

          <button
            type="button"
            onClick={handleCopyProjectBrief}
            className="h-9 inline-flex items-center gap-1.5 px-4 rounded-lg mersad-card text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--border-strong)] transition-colors cursor-pointer"
          >
            {copiedField === 'brief' ? (
              <Check className="w-3.5 h-3.5 text-[var(--status-success)]" />
            ) : (
              <Copy className="w-3.5 h-3.5 text-[var(--accent-text)]" />
            )}
            <span>
              {copiedField === 'brief'
                ? isAr
                  ? 'تم النسخ'
                  : 'Copied'
                : isAr
                  ? 'نسخ الملخص'
                  : 'Copy Brief'}
            </span>
          </button>

          <button
            type="button"
            onClick={() =>
              updateLeadFavoriteAndTags(lead.id, !lead.isFavorite, lead.tags).then(
                onLeadUpdated
              )
            }
            className="h-9 inline-flex items-center gap-1.5 px-4 rounded-lg mersad-card text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--border-strong)] transition-colors cursor-pointer"
          >
            <Star
              className={`w-3.5 h-3.5 ${
                lead.isFavorite ? 'fill-amber-400 text-amber-400' : 'text-[var(--text-secondary)]'
              }`}
            />
            <span>{isAr ? 'مفضلة' : 'Favorite'}</span>
          </button>

          <button
            type="button"
            onClick={() => setEditing(!editing)}
            className="h-9 inline-flex items-center gap-1.5 px-4 rounded-lg mersad-card text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--border-strong)] transition-colors cursor-pointer"
          >
            <Edit3 className="w-3.5 h-3.5" />
            <span>{isAr ? 'تعديل البيانات' : 'Edit Record'}</span>
          </button>

          <button
            type="button"
            onClick={handleDeleteLead}
            className="h-9 inline-flex items-center gap-1.5 px-4 rounded-lg bg-rose-500/15 border border-rose-500/30 text-xs font-semibold text-[var(--status-danger)] hover:bg-rose-500/25 transition-colors cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>{isAr ? 'حذف' : 'Delete'}</span>
          </button>
        </div>
      </div>

      {/* Hero Profile Header Card */}
      <div className="mersad-card rounded-xl p-6 sm:p-7 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="space-y-2 min-w-0 flex-1">
          <p className="text-xs font-bold text-[var(--accent-text)]">
            {findCategoryLabel(lead.category, lang)} · {findGovernorateLabel(lead.governorate, lang)}
            {lead.city ? ` · ${lead.city}` : ''}
            {lead.district ? ` · ${lead.district}` : ''}
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[var(--text-primary)] leading-snug">
            {lead.name}
          </h1>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-[var(--text-secondary)] pt-1">
            {lead.address && (
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-[var(--accent-text)] shrink-0" />
                {lead.address}
              </span>
            )}
            {lead.phone && (
              <button
                type="button"
                onClick={() => handleCopyText('phone', lead.phone)}
                title={isAr ? 'نسخ رقم الهاتف' : 'Copy phone'}
                className="inline-flex items-center gap-1.5 font-mono tabular-nums hover:text-[var(--text-primary)] transition-colors cursor-pointer"
              >
                <Phone className="w-3.5 h-3.5 text-[var(--accent-text)] shrink-0" />
                <span>{lead.phone}</span>
                {copiedField === 'phone' ? (
                  <Check className="w-3 h-3 text-[var(--status-success)]" />
                ) : (
                  <Copy className="w-3 h-3 opacity-50" />
                )}
              </button>
            )}
            {lead.email && (
              <button
                type="button"
                onClick={() => handleCopyText('email', lead.email)}
                title={isAr ? 'نسخ البريد' : 'Copy email'}
                className="inline-flex items-center gap-1.5 font-mono hover:text-[var(--text-primary)] transition-colors cursor-pointer"
              >
                <Mail className="w-3.5 h-3.5 text-[var(--accent-text)] shrink-0" />
                <span>{lead.email}</span>
                {copiedField === 'email' ? (
                  <Check className="w-3 h-3 text-[var(--status-success)]" />
                ) : (
                  <Copy className="w-3 h-3 opacity-50" />
                )}
              </button>
            )}
            {typeof lead.rating === 'number' && lead.rating > 0 && (
              <span className="inline-flex items-center gap-1 font-mono tabular-nums text-[var(--text-primary)] font-semibold">
                <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400 shrink-0" />
                <span>{lead.rating.toFixed(1)}</span>
                {typeof lead.userRatingCount === 'number' && lead.userRatingCount > 0 && (
                  <span className="text-[var(--text-secondary)] font-normal">
                    ({lead.userRatingCount.toLocaleString()})
                  </span>
                )}
              </span>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs pt-2">
            {lead.websiteUrl ? (
              <div className="inline-flex items-center gap-2">
                <a
                  href={lead.websiteUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 font-semibold text-[var(--accent-text)] hover:underline"
                >
                  <Globe className="w-3.5 h-3.5" />
                  <span className="truncate max-w-xs">{lead.websiteUrl}</span>
                  <ExternalLink className="w-3 h-3 shrink-0" />
                </a>
                <button
                  type="button"
                  onClick={() => handleCopyText('website', lead.websiteUrl)}
                  title={isAr ? 'نسخ الرابط' : 'Copy URL'}
                  className="text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  {copiedField === 'website' ? (
                    <Check className="w-3 h-3 text-[var(--status-success)]" />
                  ) : (
                    <Copy className="w-3 h-3" />
                  )}
                </button>
              </div>
            ) : (
              <span className="font-semibold text-[var(--status-success)]">
                {WEBSITE_STATUS_LABELS[lead.websiteStatus][lang]}
              </span>
            )}
            {lead.sourceUrl && (
              <a
                href={lead.sourceUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                <span>{isAr ? 'رابط المصدر' : 'Source Link'}</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            )}
            {lead.socialProfiles &&
              lead.socialProfiles.map((url, idx) => (
                <a
                  key={`${url}-${idx}`}
                  href={url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-[var(--text-secondary)] hover:text-[var(--accent-text)] transition-colors"
                >
                  <span>
                    {isAr ? `حساب تواصل ${idx + 1}` : `Social ${idx + 1}`}
                  </span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              ))}
          </div>
        </div>

        {/* Status & Radial Opportunity Score */}
        <div className="flex flex-col sm:flex-row lg:flex-col items-start sm:items-center lg:items-end justify-between gap-4 shrink-0 border-t lg:border-t-0 pt-4 lg:pt-0 border-[var(--border-hairline)]">
          <div className="flex items-center gap-4">
            <div className="lg:text-end">
              <span className="text-xs text-[var(--text-secondary)] block">
                {isAr ? 'درجة الفرصة التجارية' : 'Opportunity Score'}
              </span>
              <span className="text-xs font-bold text-[var(--status-success)] block mt-0.5">
                {TIER_LABELS[lead.opportunityTier][lang]}
              </span>
            </div>
            <div className="relative w-[72px] h-[72px] flex items-center justify-center shrink-0">
              <svg className="w-[72px] h-[72px] -rotate-90" viewBox="0 0 72 72">
                <circle
                  cx="36"
                  cy="36"
                  r={gaugeRadius}
                  fill="none"
                  stroke="var(--border-hairline)"
                  strokeWidth="6"
                />
                <motion.circle
                  cx="36"
                  cy="36"
                  r={gaugeRadius}
                  fill="none"
                  stroke={gaugeColor}
                  strokeWidth="6"
                  strokeLinecap="round"
                  strokeDasharray={gaugeCirc}
                  initial={{ strokeDashoffset: gaugeCirc }}
                  animate={{ strokeDashoffset: gaugeOffset }}
                  transition={{ duration: 0.85, ease: [0.16, 1, 0.3, 1] }}
                />
              </svg>
              <span className="absolute font-mono text-lg font-bold tabular-nums text-[var(--text-primary)]">
                <AnimatedNumber value={lead.opportunityScore} durationMs={700} />
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={lead.leadStatus}
              onChange={(e) => handleStatusChange(e.target.value as LeadStatus)}
              className="h-9 px-3.5 rounded-lg mersad-input text-xs font-medium"
            >
              {ALL_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {STATUS_LABELS[s][lang]}
                </option>
              ))}
            </select>
            <select
              value={lead.verificationStatus}
              onChange={(e) =>
                handleVerificationChange(e.target.value as VerificationStatus)
              }
              className="h-9 px-3.5 rounded-lg mersad-input text-xs font-medium"
            >
              <option value="verified">{VERIFICATION_LABELS.verified[lang]}</option>
              <option value="partially_verified">
                {VERIFICATION_LABELS.partially_verified[lang]}
              </option>
              <option value="unverified">{VERIFICATION_LABELS.unverified[lang]}</option>
            </select>
          </div>
        </div>
      </div>

      {/* Inline Edit Record Form */}
      <AnimatePresence>
        {editing && (
          <motion.form
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            onSubmit={handleSaveEdits}
            className="mersad-card rounded-xl p-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-xs"
          >
          <div>
            <label className="text-[var(--text-secondary)] block mb-1.5 font-medium">
              {isAr ? 'الاسم' : 'Name'}
            </label>
            <input
              type="text"
              required
              value={editForm.name}
              onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
              className="w-full h-10 px-3.5 rounded-lg mersad-input"
            />
          </div>
          <div>
            <label className="text-[var(--text-secondary)] block mb-1.5 font-medium">
              {isAr ? 'الهاتف' : 'Phone'}
            </label>
            <input
              type="text"
              value={editForm.phone}
              onChange={(e) => setEditForm({ ...editForm, phone: e.target.value })}
              className="w-full h-10 px-3.5 rounded-lg mersad-input"
            />
          </div>
          <div>
            <label className="text-[var(--text-secondary)] block mb-1.5 font-medium">
              {isAr ? 'البريد العام' : 'Email'}
            </label>
            <input
              type="text"
              value={editForm.email}
              onChange={(e) => setEditForm({ ...editForm, email: e.target.value })}
              className="w-full h-10 px-3.5 rounded-lg mersad-input"
            />
          </div>
          <div>
            <label className="text-[var(--text-secondary)] block mb-1.5 font-medium">
              {isAr ? 'المحافظة' : 'Governorate'}
            </label>
            <select
              value={editForm.governorate}
              onChange={(e) => setEditForm({ ...editForm, governorate: e.target.value })}
              className="w-full h-10 px-3.5 rounded-lg mersad-input"
            >
              {EGYPT_GOVERNORATES.map((g) => (
                <option key={g.id} value={g.id}>
                  {isAr ? g.nameAr : g.nameEn}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="text-[var(--text-secondary)] block mb-1.5 font-medium">
              {isAr ? 'المدينة / المركز' : 'City'}
            </label>
            <input
              type="text"
              value={editForm.city}
              onChange={(e) => setEditForm({ ...editForm, city: e.target.value })}
              className="w-full h-10 px-3.5 rounded-lg mersad-input"
            />
          </div>
          <div>
            <label className="text-[var(--text-secondary)] block mb-1.5 font-medium">
              {isAr ? 'الحي / المنطقة' : 'District'}
            </label>
            <input
              type="text"
              value={editForm.district}
              onChange={(e) => setEditForm({ ...editForm, district: e.target.value })}
              className="w-full h-10 px-3.5 rounded-lg mersad-input"
            />
          </div>
          <div>
            <label className="text-[var(--text-secondary)] block mb-1.5 font-medium">
              {isAr ? 'الموقع الإلكتروني' : 'Website'}
            </label>
            <input
              type="text"
              value={editForm.websiteUrl}
              onChange={(e) => setEditForm({ ...editForm, websiteUrl: e.target.value })}
              className="w-full h-10 px-3.5 rounded-lg mersad-input"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="text-[var(--text-secondary)] block mb-1.5 font-medium">
              {isAr ? 'العنوان' : 'Address'}
            </label>
            <input
              type="text"
              value={editForm.address}
              onChange={(e) => setEditForm({ ...editForm, address: e.target.value })}
              className="w-full h-10 px-3.5 rounded-lg mersad-input"
            />
          </div>
          <div className="sm:col-span-2 lg:col-span-3 flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setEditing(false)}
              className="h-9 px-4 rounded-lg bg-[var(--bg-elevated)] text-[var(--text-secondary)] font-medium"
            >
              {isAr ? 'إلغاء' : 'Cancel'}
            </button>
            <button
              type="submit"
              className="h-9 inline-flex items-center gap-1.5 px-5 rounded-lg mersad-btn-volt font-bold"
            >
              <Check className="w-3.5 h-3.5" />
              <span>{isAr ? 'حفظ التعديلات' : 'Save Changes'}</span>
            </button>
          </div>
        </motion.form>
        )}
      </AnimatePresence>

      {/* Main Content 2-Column Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-8 space-y-6">
          {/* AI Analysis Panel */}
          <div className="mersad-card rounded-xl p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-base font-bold text-[var(--text-primary)]">
                  {isAr ? 'تحليل Gemini الذكي' : 'Gemini AI Intelligence'}
                </h2>
                <p className="text-xs text-[var(--text-secondary)] mt-0.5">
                  {isAr ? 'تقييم منظم لـ 8 محاور.' : 'Structured 8-point evaluation.'}
                </p>
              </div>
              <button
                type="button"
                disabled={analyzing}
                onClick={handleRunAnalysis}
                className="h-10 inline-flex items-center gap-2 px-5 rounded-lg mersad-btn-volt text-xs font-bold disabled:opacity-50"
              >
                {analyzing ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Sparkles className="w-3.5 h-3.5" />
                )}
                <span>
                  {lead.aiAnalysis
                    ? isAr
                      ? 'تحديث'
                      : 'Re-run'
                    : isAr
                      ? 'تحليل الفرصة'
                      : 'Analyze'}
                </span>
              </button>
            </div>

            {analysisError && (
              <div className="p-3.5 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-xs text-[var(--status-danger)]">
                {analysisError}
              </div>
            )}

            {!lead.aiAnalysis ? (
              <p className="text-sm text-[var(--text-secondary)] py-2">
                {isAr
                  ? 'اضغط "تحليل الفرصة" لتوليد تقييم Gemini.'
                  : 'Click Analyze to generate the Gemini report.'}
              </p>
            ) : (
              <div className="space-y-5 text-sm">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <AnalysisBlock
                    title={isAr ? '1. طبيعة النشاط' : '1. Business Overview'}
                    body={lead.aiAnalysis.businessSummary}
                  />
                  <AnalysisBlock
                    title={isAr ? '2. تقييم الموقع الإلكتروني' : '2. Website Assessment'}
                    body={lead.aiAnalysis.websiteStatusAssessment}
                  />
                  <AnalysisBlock
                    title={isAr ? '3. كفاية الحضور الرقمي' : '3. Digital Presence Adequacy'}
                    body={lead.aiAnalysis.digitalPresenceAdequacy}
                  />
                  <AnalysisBlock
                    title={isAr ? '5. الفرصة التجارية' : '5. Business Opportunity'}
                    body={lead.aiAnalysis.opportunityExplanation}
                  />
                </div>

                <AnalysisBlock
                  title={isAr ? '6. لماذا قد يحتاج هذا النشاط إلى موقع؟' : '6. Why a Website Is Needed'}
                  body={lead.aiAnalysis.whyWebsiteNeeded}
                />

                <div className="grid grid-cols-1 md:grid-cols-2 gap-5 pt-4 border-t border-[var(--border-hairline)]">
                  <div>
                    <p className="text-xs font-bold text-[var(--text-secondary)] mb-2">
                      {isAr ? '4. الخدمات المقترحة' : '4. Relevant Web Services'}
                    </p>
                    <ul className="space-y-1.5 text-xs text-[var(--text-primary)] list-disc list-inside">
                      {lead.aiAnalysis.recommendedServices.map((item, i) => (
                        <li key={i}>{item}</li>
                      ))}
                    </ul>
                  </div>
                  <div>
                    <p className="text-xs font-bold text-[var(--text-secondary)] mb-2">
                      {isAr ? '7. معلومات مفقودة / تحتاج تحققًا' : '7. Missing Information'}
                    </p>
                    <ul className="space-y-1.5 text-xs text-[var(--status-warning)] list-disc list-inside">
                      {lead.aiAnalysis.missingInformation.map((item, i) => (
                        <li key={i}>{item}</li>
                      ))}
                    </ul>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-4 border-t border-[var(--border-hairline)] text-xs">
                  <div className="bg-[var(--bg-subtle)] rounded-xl p-4 space-y-1.5">
                    <p className="font-bold text-[var(--status-success)]">
                      {isAr ? 'حقائق موثقة' : 'Verified Facts'}
                    </p>
                    {lead.aiAnalysis.verifiedFacts.map((f, i) => (
                      <p key={i} className="text-[var(--text-secondary)] leading-relaxed">
                        · {f}
                      </p>
                    ))}
                  </div>
                  <div className="bg-[var(--bg-subtle)] rounded-xl p-4 space-y-1.5">
                    <p className="font-bold text-[var(--accent-text)]">
                      {isAr ? 'ملاحظات تحليلية' : 'AI Observations'}
                    </p>
                    {lead.aiAnalysis.aiObservations.map((f, i) => (
                      <p key={i} className="text-[var(--text-secondary)] leading-relaxed">
                        · {f}
                      </p>
                    ))}
                  </div>
                  <div className="bg-[var(--bg-subtle)] rounded-xl p-4 space-y-1.5">
                    <p className="font-bold text-[var(--status-warning)]">
                      {isAr ? 'افتراضات غير مؤكدة' : 'Unverified Assumptions'}
                    </p>
                    {lead.aiAnalysis.unverifiedAssumptions.map((f, i) => (
                      <p key={i} className="text-[var(--text-secondary)] leading-relaxed">
                        · {f}
                      </p>
                    ))}
                  </div>
                </div>

                <p className="text-xs text-[var(--text-secondary)] font-mono">
                  {isAr ? '8. مستوى الثقة في التحليل:' : '8. Analysis Confidence:'}{' '}
                  <span className="text-[var(--text-primary)] font-semibold">
                    {isAr
                      ? lead.aiAnalysis.confidenceLevel === 'high'
                        ? 'عالية'
                        : lead.aiAnalysis.confidenceLevel === 'medium'
                          ? 'متوسطة'
                          : lead.aiAnalysis.confidenceLevel === 'low'
                            ? 'منخفضة'
                            : lead.aiAnalysis.confidenceLevel
                      : lead.aiAnalysis.confidenceLevel}
                  </span>
                </p>
              </div>
            )}
          </div>

          {/* Transparent Opportunity Score Breakdown */}
          <div className="mersad-card rounded-xl p-6 space-y-5">
            <h2 className="font-display text-base font-bold text-[var(--text-primary)]">
              {isAr ? 'تفصيل معايير درجة الفرصة (0–100)' : 'Explainable Opportunity Score Breakdown'}
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <ScoreItem
                label={isAr ? 'توفر الموقع' : 'Website Availability'}
                val={lead.scoreBreakdown.websiteAvailability}
                max={25}
                isAr={isAr}
              />
              <ScoreItem
                label={isAr ? 'جودة الموقع' : 'Website Quality'}
                val={lead.scoreBreakdown.websiteQuality}
                max={15}
                isAr={isAr}
              />
              <ScoreItem
                label={isAr ? 'الحضور الرقمي' : 'Digital Presence'}
                val={lead.scoreBreakdown.digitalPresence}
                max={15}
                isAr={isAr}
              />
              <ScoreItem
                label={isAr ? 'ملاءمة القطاع' : 'Category Relevance'}
                val={lead.scoreBreakdown.businessRelevance}
                max={15}
                isAr={isAr}
              />
              <ScoreItem
                label={isAr ? 'جاهزية التطوير' : 'Dev Suitability'}
                val={lead.scoreBreakdown.webDevSuitability}
                max={10}
                isAr={isAr}
              />
              <ScoreItem
                label={isAr ? 'اكتمال البيانات' : 'Data Completeness'}
                val={lead.scoreBreakdown.dataCompleteness}
                max={10}
                isAr={isAr}
              />
              <ScoreItem
                label={isAr ? 'ثقة التحقق' : 'Verification Confidence'}
                val={lead.scoreBreakdown.verificationConfidence}
                max={10}
                isAr={isAr}
              />
            </div>

            <div className="space-y-1 text-xs text-[var(--text-secondary)] pt-3 border-t border-[var(--border-hairline)]">
              {lead.scoreBreakdown.reasons.map((r, i) => (
                <p key={i}>· {r}</p>
              ))}
            </div>

            <div className="pt-4 border-t border-[var(--border-hairline)] flex flex-wrap items-end gap-3 text-xs">
              <div>
                <label className="text-[var(--text-secondary)] block mb-1.5 font-medium">
                  {isAr ? 'تعديل يدوي للدرجة (0-100)' : 'Manual Score Override (0–100)'}
                </label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={manualScore}
                  onChange={(e) => setManualScore(Number(e.target.value))}
                  className="w-28 h-10 px-3.5 rounded-lg mersad-input font-mono"
                />
              </div>
              <div className="flex-1 min-w-[200px]">
                <label className="text-[var(--text-secondary)] block mb-1.5 font-medium">
                  {isAr ? 'سبب التعديل (يُسجل في سجل التدقيق)' : 'Audit Reason'}
                </label>
                <input
                  type="text"
                  value={overrideNote}
                  onChange={(e) => setOverrideNote(e.target.value)}
                  placeholder={
                    isAr
                      ? 'مثال: تم التحقق من احتياج العميل عبر الهاتف...'
                      : 'Reason for override...'
                  }
                  className="w-full h-10 px-3.5 rounded-lg mersad-input"
                />
              </div>
              <button
                type="button"
                disabled={savingScore}
                onClick={handleSaveScoreOverride}
                className="h-10 px-4 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-hairline)] text-[var(--accent-text)] font-bold hover:border-[var(--border-strong)] transition-colors"
              >
                {isAr ? 'حفظ التقييم اليدوي' : 'Apply Override'}
              </button>
            </div>
          </div>
        </div>

        {/* Right Rail */}
        <div className="lg:col-span-4 space-y-5">
          {/* Map Preview */}
          <div className="mersad-card rounded-xl p-5 space-y-3">
            <h3 className="font-display text-sm font-bold text-[var(--text-primary)]">
              {isAr ? 'الموقع الجغرافي' : 'Geographic Location'}
            </h3>
            {lead.lat !== null && lead.lng !== null && mapsKey ? (
              <div className="h-52 w-full rounded-xl overflow-hidden border border-[var(--border-hairline)]">
                <GoogleMap
                  defaultCenter={{ lat: lead.lat, lng: lead.lng }}
                  defaultZoom={15}
                  mapId="DEMO_MAP_ID"
                  internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
                  disableDefaultUI
                  style={{ width: '100%', height: '100%' }}
                >
                  <AdvancedMarker position={{ lat: lead.lat, lng: lead.lng }}>
                    <Pin background="#059669" borderColor="#FFFFFF" glyphColor="#FFFFFF" />
                  </AdvancedMarker>
                </GoogleMap>
              </div>
            ) : (
              <p className="text-xs text-[var(--text-secondary)] py-3">
                {isAr ? 'بدون إحداثيات موثقة.' : 'No verified coordinates.'}
              </p>
            )}
            {lead.lat !== null && lead.lng !== null && (
              <button
                type="button"
                onClick={() =>
                  handleCopyText('coords', `${lead.lat!.toFixed(5)}, ${lead.lng!.toFixed(5)}`)
                }
                className="inline-flex items-center gap-1.5 text-[11px] font-mono text-[var(--text-secondary)] hover:text-[var(--text-primary)] tabular-nums cursor-pointer"
              >
                <span>
                  {lead.lat.toFixed(5)}, {lead.lng.toFixed(5)}
                </span>
                {copiedField === 'coords' ? (
                  <Check className="w-3 h-3 text-[var(--status-success)]" />
                ) : (
                  <Copy className="w-3 h-3 opacity-60" />
                )}
              </button>
            )}
          </div>

          {/* Custom Tags */}
          <div className="mersad-card rounded-xl p-5 space-y-3">
            <h3 className="font-display text-sm font-bold text-[var(--text-primary)]">
              {isAr ? 'الوسوم المخصصة' : 'Custom Tags'}
            </h3>
            <div className="flex flex-wrap gap-1.5 text-xs">
              {lead.tags.length === 0 ? (
                <span className="text-[var(--text-secondary)]">
                  {isAr ? 'بدون وسوم' : 'No tags yet'}
                </span>
              ) : (
                lead.tags.map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => handleRemoveTag(tag)}
                    className="h-7 px-2.5 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-hairline)] text-[var(--text-primary)] hover:text-[var(--status-danger)] transition-colors cursor-pointer"
                  >
                    {tag} ×
                  </button>
                ))
              )}
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                value={tagInput}
                onChange={(e) => setTagInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    void handleAddTag();
                  }
                }}
                placeholder={isAr ? 'وسم جديد...' : 'New tag...'}
                className="flex-1 h-9 px-3.5 rounded-lg mersad-input text-xs"
              />
              <button
                type="button"
                onClick={handleAddTag}
                className="h-9 px-3.5 rounded-lg bg-[var(--bg-elevated)] text-xs text-[var(--accent-text)] hover:bg-[var(--accent-soft)] transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Private Notes */}
          <div className="mersad-card rounded-xl p-5 space-y-3">
            <h3 className="font-display text-sm font-bold text-[var(--text-primary)]">
              {isAr ? 'الملاحظات الخاصة' : 'Private Notes'}
            </h3>
            <form onSubmit={handleAddNote} className="space-y-2.5">
              <textarea
                rows={2}
                value={noteInput}
                onChange={(e) => setNoteInput(e.target.value)}
                placeholder={isAr ? 'أضف ملاحظة داخلية...' : 'Add an internal note...'}
                className="w-full px-3.5 py-2.5 rounded-lg mersad-input text-xs"
              />
              <button
                type="submit"
                className="w-full h-9 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-hairline)] text-xs text-[var(--accent-text)] font-bold hover:border-[var(--border-strong)] transition-colors"
              >
                {isAr ? 'حفظ الملاحظة' : 'Save Note'}
              </button>
            </form>
            <div className="divide-y divide-[var(--border-hairline)] max-h-48 overflow-y-auto">
              {notes.map((n) => (
                <div key={n.id} className="py-2 flex items-start justify-between gap-2 text-xs">
                  <p className="text-[var(--text-primary)] whitespace-pre-wrap">{n.content}</p>
                  <button
                    type="button"
                    onClick={() => handleDeleteNote(n.id)}
                    className="text-[var(--text-secondary)] hover:text-[var(--status-danger)] shrink-0"
                  >
                    ×
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* Status & Audit History */}
          <div className="mersad-card rounded-xl p-5 space-y-3">
            <h3 className="font-display text-sm font-bold text-[var(--text-primary)]">
              {isAr ? 'سجل التغييرات والتحقق' : 'Status & Verification History'}
            </h3>
            {history.length === 0 ? (
              <p className="text-xs text-[var(--text-secondary)]">
                {isAr ? 'لا توجد تغييرات مسجلة بعد.' : 'No history events recorded yet.'}
              </p>
            ) : (
              <div className="divide-y divide-[var(--border-hairline)] max-h-52 overflow-y-auto text-xs">
                {history.map((h) => (
                  <div key={h.id} className="py-2 space-y-0.5">
                    <p className="text-[var(--text-primary)] font-medium">
                      {isAr
                        ? h.changeType === 'status'
                          ? 'الحالة'
                          : h.changeType === 'verification'
                            ? 'التحقق'
                            : h.changeType === 'score'
                              ? 'التقييم'
                              : h.changeType === 'analysis'
                                ? 'التحليل'
                                : h.changeType === 'edit'
                                  ? 'التعديل'
                                  : h.changeType
                        : h.changeType}
                      : {h.previousValue} → {h.newValue}
                    </p>
                    <p className="text-[var(--text-secondary)]">{h.reason}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

const AnalysisBlock: React.FC<{ title: string; body: string }> = ({ title, body }) => (
  <div className="bg-[var(--bg-subtle)] rounded-xl p-4 space-y-1.5 border border-[var(--border-hairline)]">
    <p className="text-xs font-bold text-[var(--accent-text)]">{title}</p>
    <p className="text-xs text-[var(--text-primary)] leading-relaxed">{body}</p>
  </div>
);

const ScoreItem: React.FC<{ label: string; val: number; max: number; isAr: boolean }> = ({
  label,
  val,
  max,
  isAr,
}) => {
  const pct = Math.min(100, Math.round((val / Math.max(1, max)) * 100));
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[var(--text-secondary)] truncate">{label}</p>
        <p className="font-mono text-xs font-bold text-[var(--text-primary)] tabular-nums shrink-0">
          {val} / {max}
        </p>
      </div>
      <div className="w-full h-2 rounded-full bg-[var(--bg-elevated)] overflow-hidden">
        <motion.div
          initial={{ scaleX: 0 }}
          animate={{ scaleX: 1 }}
          transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
          className="h-full rounded-full bg-[var(--accent-primary)]"
          style={{ width: `${pct}%`, transformOrigin: isAr ? 'right center' : 'left center' }}
        />
      </div>
    </div>
  );
};
