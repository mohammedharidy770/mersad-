import React, { useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  AlertTriangle,
  ArrowUpLeft,
  ArrowUpRight,
  CheckCircle2,
  Compass,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Square,
  Zap,
} from 'lucide-react';
import {
  DEFAULT_BUSINESS_CATEGORIES,
  EGYPT_GOVERNORATES,
  findCategoryLabel,
  findGovernorateLabel,
} from '../data/egyptLocations.ts';
import { apiPost } from '../services/apiClient.ts';
import { AnimatedNumber, RadarSweepEmblem } from './MotionPrimitives.tsx';
import {
  createDiscoveryJob,
  recordAuditLog,
  saveDiscoveredLeadsBatch,
  updateDiscoveryJob,
} from '../services/firestoreService.ts';
import type {
  BusinessLead,
  DiscoveredBusinessCandidate,
  DiscoveryJob,
  IntegrationStatusItem,
  Language,
} from '../types/mersad.ts';

interface DiscoveryEngineProps {
  uid: string;
  lang: Language;
  customCategories: string[];
  existingDedupeKeys: Set<string>;
  integrations: IntegrationStatusItem[];
  initialSearchPreset?: {
    governorate?: string;
    city?: string;
    category?: string;
    websiteFilter?: 'all' | 'no_website' | 'has_website';
    keywords?: string;
  } | null;
  onAddCustomCategory: (cat: string) => Promise<void>;
  onLeadsDiscovered: (added: BusinessLead[], job: DiscoveryJob) => void;
  onSelectLead: (lead: BusinessLead) => void;
  onViewLeads?: () => void;
}

const REGION_PRESETS = [
  { id: 'greater_cairo', labelAr: 'القاهرة الكبرى', labelEn: 'Greater Cairo', govs: ['cairo', 'giza', 'qalyubia'] },
  { id: 'delta', labelAr: 'الدلتا والإسكندرية', labelEn: 'Delta & Alex', govs: ['alexandria', 'dakahlia', 'gharbia', 'sharqia', 'monufia', 'beheira', 'kafr_el_sheikh', 'damietta'] },
  { id: 'canal_sinai', labelAr: 'القناة وسيناء', labelEn: 'Canal & Sinai', govs: ['port_said', 'ismailia', 'suez', 'north_sinai', 'south_sinai'] },
  { id: 'upper_egypt', labelAr: 'الصعيد', labelEn: 'Upper Egypt', govs: ['fayoum', 'beni_suef', 'minya', 'assiut', 'sohag', 'qena', 'luxor', 'aswan'] },
  { id: 'coastal_frontier', labelAr: 'البحر الأحمر والحدود', labelEn: 'Red Sea & Frontier', govs: ['red_sea', 'new_valley', 'matrouh'] },
];

const SMART_TEMPLATES = [
  {
    id: 'cairo_dental',
    labelAr: 'عيادات أسنان القاهرة',
    labelEn: 'Cairo Dental · No Site',
    govs: ['cairo'],
    cities: [] as string[],
    district: '',
    categories: ['dental_clinics'],
    websiteFilter: 'no_website' as const,
  },
  {
    id: 'alex_restaurants',
    labelAr: 'مطاعم الإسكندرية',
    labelEn: 'Alex Restaurants',
    govs: ['alexandria'],
    cities: [] as string[],
    district: '',
    categories: ['restaurants_cafes'],
    websiteFilter: 'no_website' as const,
  },
  {
    id: 'new_cairo_realestate',
    labelAr: 'عقارات التجمع',
    labelEn: 'New Cairo Real Estate',
    govs: ['cairo'],
    cities: [] as string[],
    district: 'التجمع الخامس',
    categories: ['real_estate'],
    websiteFilter: 'no_website' as const,
  },
  {
    id: 'giza_medical',
    labelAr: 'مراكز طبية الجيزة',
    labelEn: 'Giza Medical Centers',
    govs: ['giza'],
    cities: [] as string[],
    district: '',
    categories: ['medical_clinics'],
    websiteFilter: 'no_website' as const,
  },
];

export const DiscoveryEngine: React.FC<DiscoveryEngineProps> = ({
  uid,
  lang,
  customCategories,
  existingDedupeKeys,
  integrations,
  initialSearchPreset,
  onAddCustomCategory,
  onLeadsDiscovered,
  onSelectLead,
  onViewLeads,
}) => {
  const isAr = lang === 'ar';
  const ArrowIcon = isAr ? ArrowUpLeft : ArrowUpRight;

  const [selectedGovIds, setSelectedGovIds] = useState<string[]>(
    initialSearchPreset?.governorate ? [initialSearchPreset.governorate] : ['cairo']
  );
  const [selectedCities, setSelectedCities] = useState<string[]>(
    initialSearchPreset?.city ? [initialSearchPreset.city] : []
  );
  const [district, setDistrict] = useState('');
  const [selectedCategories, setSelectedCategories] = useState<string[]>(
    initialSearchPreset?.category ? [initialSearchPreset.category] : ['dental_clinics']
  );
  const [newCustomCat, setNewCustomCat] = useState('');
  const [keywords, setKeywords] = useState(initialSearchPreset?.keywords || '');
  const [websiteFilter, setWebsiteFilter] = useState<'all' | 'no_website' | 'has_website'>(
    initialSearchPreset?.websiteFilter || 'no_website'
  );
  const [maxResultsPerBatch, setMaxResultsPerBatch] = useState(15);
  const [provider, setProvider] = useState<'google_places' | 'gemini_web_discovery'>(
    'google_places'
  );

  const [isRunning, setIsRunning] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const pauseRef = useRef(false);
  const cancelRef = useRef(false);

  const [progress, setProgress] = useState<{
    jobId: string;
    batchesCompleted: number;
    totalBatches: number;
    totalDiscovered: number;
    newAdded: number;
    duplicatesSkipped: number;
    currentStepLabel: string;
    statusText: string;
    error: string | null;
  } | null>(null);

  const [lastBatchLeads, setLastBatchLeads] = useState<BusinessLead[]>([]);

  const placesIntegration = integrations.find((i) => i.id === 'google_places');
  const geminiIntegration = integrations.find((i) => i.id === 'gemini');
  const customSearchIntegration = integrations.find((i) => i.id === 'custom_search');

  const availableCities = useMemo(() => {
    return EGYPT_GOVERNORATES.filter(
      (g) => selectedGovIds.includes(g.id) || selectedGovIds.includes(g.nameAr)
    ).flatMap((g) =>
      g.cities.map((c) => ({
        ...c,
        govName: isAr ? g.nameAr : g.nameEn,
      }))
    );
  }, [selectedGovIds, isAr]);

  const toggleGov = (govId: string) => {
    setSelectedGovIds((prev) =>
      prev.includes(govId) ? prev.filter((id) => id !== govId) : [...prev, govId]
    );
  };

  const toggleCity = (cityName: string) => {
    setSelectedCities((prev) =>
      prev.includes(cityName) ? prev.filter((c) => c !== cityName) : [...prev, cityName]
    );
  };

  const toggleCategory = (catId: string) => {
    setSelectedCategories((prev) =>
      prev.includes(catId) ? prev.filter((c) => c !== catId) : [...prev, catId]
    );
  };

  const handleAddCategory = async () => {
    const clean = newCustomCat.trim();
    if (!clean) return;
    await onAddCustomCategory(clean);
    setSelectedCategories((prev) => (prev.includes(clean) ? prev : [...prev, clean]));
    setNewCustomCat('');
  };

  const waitWhilePaused = async () => {
    while (pauseRef.current && !cancelRef.current) {
      await new Promise((r) => setTimeout(r, 250));
    }
  };

  const handleStartDiscovery = async () => {
    if (selectedGovIds.length === 0 || selectedCategories.length === 0) return;

    pauseRef.current = false;
    cancelRef.current = false;
    setIsPaused(false);
    setIsRunning(true);
    setLastBatchLeads([]);

    const citiesToRun = selectedCities.length > 0 ? selectedCities : [''];
    const tasks: Array<{ gov: string; city: string; category: string }> = [];
    for (const gov of selectedGovIds) {
      for (const city of citiesToRun) {
        for (const cat of selectedCategories) {
          tasks.push({ gov, city, category: cat });
        }
      }
    }

    const totalBatches = tasks.length;
    let jobId = '';
    let totalDiscovered = 0;
    let totalDuplicates = 0;
    let totalNew = 0;
    let batchesCompleted = 0;
    let finalError = '';

    try {
      jobId = await createDiscoveryJob(uid, {
        governorates: selectedGovIds,
        cities: selectedCities,
        district,
        categories: selectedCategories,
        keywords,
        websiteFilter,
        provider,
        totalBatches,
      });

      setProgress({
        jobId,
        batchesCompleted: 0,
        totalBatches,
        totalDiscovered: 0,
        newAdded: 0,
        duplicatesSkipped: 0,
        currentStepLabel: '',
        statusText: isAr ? 'جارٍ تهيئة دفعات البحث...' : 'Initializing discovery batches...',
        error: null,
      });

      const localDedupeSet = new Set(existingDedupeKeys);
      const accumulatedLeads: BusinessLead[] = [];

      for (const task of tasks) {
        await waitWhilePaused();
        if (cancelRef.current) {
          break;
        }

        const stepLabel = `${findGovernorateLabel(task.gov, lang)}${
          task.city ? ` · ${task.city}` : ''
        } · ${findCategoryLabel(task.category, lang)}`;

        setProgress((prev) =>
          prev
            ? {
                ...prev,
                currentStepLabel: stepLabel,
                statusText: isAr ? `جارٍ البحث: ${stepLabel}` : `Searching: ${stepLabel}`,
              }
            : null
        );

        let searchRes: { candidates: DiscoveredBusinessCandidate[]; sourceNote: string } | null = null;
        try {
          searchRes = await apiPost<{ candidates: DiscoveredBusinessCandidate[]; sourceNote: string }>(
            '/api/discovery/search',
            {
              governorate: task.gov,
              city: task.city,
              district,
              category: task.category,
              keywords,
              websiteFilter,
              maxResults: maxResultsPerBatch,
              provider,
              lang,
            }
          );
        } catch (err) {
          const msg = err instanceof Error ? err.message : 'Search batch error';
          finalError = msg;
          setProgress((prev) => (prev ? { ...prev, error: msg } : null));
          if (/429|403|400|not configured|quota/i.test(msg)) {
            break;
          }
          continue;
        }

        if (cancelRef.current) break;

        const candidates = searchRes?.candidates || [];
        totalDiscovered += candidates.length;

        const { addedLeads, duplicatesSkipped } = await saveDiscoveredLeadsBatch(
          uid,
          jobId,
          candidates,
          localDedupeSet
        );
        totalNew += addedLeads.length;
        totalDuplicates += duplicatesSkipped;
        batchesCompleted += 1;
        accumulatedLeads.push(...addedLeads);
        setLastBatchLeads([...accumulatedLeads]);

        await updateDiscoveryJob(jobId, {
          status: pauseRef.current ? 'paused' : 'running',
          totalDiscovered,
          duplicatesSkipped: totalDuplicates,
          newAdded: totalNew,
          batchesCompleted,
          totalBatches,
          errorMessage: finalError,
        });

        setProgress({
          jobId,
          batchesCompleted,
          totalBatches,
          totalDiscovered,
          newAdded: totalNew,
          duplicatesSkipped: totalDuplicates,
          currentStepLabel: stepLabel,
          statusText: isAr
            ? `اكتملت الدفعة ${batchesCompleted} من ${totalBatches}`
            : `Batch ${batchesCompleted} of ${totalBatches} complete`,
          error: finalError || null,
        });

        if (batchesCompleted < totalBatches && !cancelRef.current) {
          await new Promise((r) => setTimeout(r, 350));
        }
      }

      const finalStatus = cancelRef.current
        ? 'cancelled'
        : finalError && batchesCompleted === 0
          ? 'failed'
          : 'completed';

      await updateDiscoveryJob(jobId, {
        status: finalStatus,
        totalDiscovered,
        duplicatesSkipped: totalDuplicates,
        newAdded: totalNew,
        batchesCompleted,
        totalBatches,
        errorMessage: finalError,
      });

      await recordAuditLog(
        uid,
        'discovery_job',
        'discoveryJob',
        jobId,
        `Discovery ${finalStatus}: +${totalNew} new, ${totalDuplicates} duplicates across ${batchesCompleted}/${totalBatches} batches.`
      );

      onLeadsDiscovered(accumulatedLeads, {
        id: jobId,
        ownerId: uid,
        governorates: selectedGovIds,
        cities: selectedCities,
        district,
        categories: selectedCategories,
        keywords,
        websiteFilter,
        provider,
        status: finalStatus,
        totalDiscovered,
        duplicatesSkipped: totalDuplicates,
        newAdded: totalNew,
        batchesCompleted,
        totalBatches,
        errorMessage: finalError,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Discovery job failed';
      setProgress((prev) => (prev ? { ...prev, error: msg } : null));
      if (jobId) {
        await updateDiscoveryJob(jobId, {
          status: 'failed',
          totalDiscovered,
          duplicatesSkipped: totalDuplicates,
          newAdded: totalNew,
          batchesCompleted,
          totalBatches,
          errorMessage: msg,
        }).catch(() => undefined);
      }
    } finally {
      setIsRunning(false);
      setIsPaused(false);
    }
  };

  const handleTogglePause = () => {
    const next = !isPaused;
    pauseRef.current = next;
    setIsPaused(next);
  };

  const handleCancel = () => {
    cancelRef.current = true;
    pauseRef.current = false;
    setIsPaused(false);
  };

  const handleResetScope = () => {
    setSelectedGovIds(['cairo']);
    setSelectedCities([]);
    setDistrict('');
    setSelectedCategories(['dental_clinics']);
    setKeywords('');
    setWebsiteFilter('no_website');
    setMaxResultsPerBatch(15);
  };

  const applySmartTemplate = (tpl: (typeof SMART_TEMPLATES)[number]) => {
    setSelectedGovIds(tpl.govs);
    setSelectedCities(tpl.cities);
    setDistrict(isAr ? tpl.district : tpl.district === 'التجمع الخامس' ? 'New Cairo' : tpl.district);
    setSelectedCategories(tpl.categories);
    setWebsiteFilter(tpl.websiteFilter);
  };

  const estimatedBatches =
    selectedGovIds.length * (selectedCities.length || 1) * selectedCategories.length;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-wider text-[var(--accent-text)]">
            {isAr ? 'مصفوفة الاستهداف' : 'TARGETING MATRIX'}
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-[var(--text-primary)] mt-1">
            {isAr ? 'اكتشاف العملاء' : 'Lead Discovery'}
          </h1>
        </div>

        {/* 1-Click Smart Discovery Presets */}
        <div className="flex flex-wrap items-center gap-1.5">
          {SMART_TEMPLATES.map((tpl) => (
            <button
              key={tpl.id}
              type="button"
              onClick={() => applySmartTemplate(tpl)}
              className="h-8 inline-flex items-center gap-1.5 px-3 rounded-lg bg-[var(--bg-secondary)] border border-[var(--border-hairline)] hover:border-[var(--accent-text)] text-xs font-semibold text-[var(--text-primary)] transition-colors whitespace-nowrap cursor-pointer"
            >
              <Zap className="w-3 h-3 text-[var(--accent-text)] shrink-0" />
              <span>{isAr ? tpl.labelAr : tpl.labelEn}</span>
            </button>
          ))}
        </div>
      </div>

      {/* 12-Column Targeting Matrix */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Main Configuration Sheet */}
        <div className="lg:col-span-8 mersad-card rounded-xl divide-y divide-[var(--border-hairline)]">
          {/* 01. Provider */}
          <div className="p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-sm font-bold text-[var(--text-primary)]">
                {isAr ? '01. مصدر البيانات الفعلي' : '01. Live Discovery Provider'}
              </h2>
              <span className="text-xs text-[var(--text-secondary)]">
                {isAr ? 'البحث المخصص:' : 'Custom Search:'}{' '}
                <span
                  className={
                    customSearchIntegration?.connected
                      ? 'text-[var(--status-success)]'
                      : 'text-[var(--status-warning)]'
                  }
                >
                  {customSearchIntegration?.connected
                    ? isAr
                      ? 'متصل'
                      : 'Connected'
                    : isAr
                      ? 'غير مهيأ'
                      : 'Not Configured'}
                </span>
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setProvider('google_places')}
                className={`p-4 rounded-xl border text-start transition-all cursor-pointer ${
                  provider === 'google_places'
                    ? 'bg-[var(--accent-soft)] border-[var(--accent-text)] text-[var(--text-primary)]'
                    : 'bg-[var(--bg-subtle)] border-[var(--border-hairline)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-bold">Google Places API (New)</span>
                  <span
                    className={`text-xs font-semibold ${
                      placesIntegration?.connected
                        ? 'text-[var(--status-success)]'
                        : 'text-[var(--status-warning)]'
                    }`}
                  >
                    {placesIntegration?.connected
                      ? isAr
                        ? 'متصل'
                        : 'Connected'
                      : isAr
                        ? 'غير مهيأ'
                        : 'Unavailable'}
                  </span>
                </div>
                <p className="text-xs text-[var(--text-secondary)] mt-1">
                  {isAr ? 'العنوان، الهاتف، الإحداثيات والموقع.' : 'Verified address, phone, coords & URI.'}
                </p>
              </button>

              <button
                type="button"
                onClick={() => setProvider('gemini_web_discovery')}
                className={`p-4 rounded-xl border text-start transition-all cursor-pointer ${
                  provider === 'gemini_web_discovery'
                    ? 'bg-[var(--accent-soft)] border-[var(--accent-text)] text-[var(--text-primary)]'
                    : 'bg-[var(--bg-subtle)] border-[var(--border-hairline)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-bold">Gemini Web Grounding</span>
                  <span
                    className={`text-xs font-semibold ${
                      geminiIntegration?.connected
                        ? 'text-[var(--status-success)]'
                        : 'text-[var(--status-warning)]'
                    }`}
                  >
                    {geminiIntegration?.connected
                      ? isAr
                        ? 'متصل'
                        : 'Connected'
                      : isAr
                        ? 'غير مهيأ'
                        : 'Unavailable'}
                  </span>
                </div>
                <p className="text-xs text-[var(--text-secondary)] mt-1">
                  {isAr ? 'بحث ويب حي بروابط مصادر موثقة.' : 'Live Google Search with public URLs.'}
                </p>
              </button>
            </div>
          </div>

          {/* 02. Geographic Matrix */}
          <div className="p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-sm font-bold text-[var(--text-primary)]">
                {isAr
                  ? `02. المحافظات (${selectedGovIds.length}/27)`
                  : `02. Governorates (${selectedGovIds.length}/27)`}
              </h2>
              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                {REGION_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => setSelectedGovIds(preset.govs)}
                    className="h-7 px-2.5 rounded-lg bg-[var(--bg-elevated)] text-[var(--text-primary)] hover:text-[var(--accent-text)] transition-colors whitespace-nowrap cursor-pointer"
                  >
                    {isAr ? preset.labelAr : preset.labelEn}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setSelectedGovIds(EGYPT_GOVERNORATES.map((g) => g.id))}
                  className="h-7 px-2.5 text-[var(--accent-text)] font-bold hover:underline whitespace-nowrap cursor-pointer"
                >
                  {isAr ? 'الكل' : 'All'}
                </button>
                {selectedGovIds.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setSelectedGovIds([])}
                    className="h-7 px-2 text-[var(--text-secondary)] hover:text-[var(--status-danger)] whitespace-nowrap cursor-pointer"
                  >
                    {isAr ? 'مسح' : 'Clear'}
                  </button>
                )}
              </div>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {EGYPT_GOVERNORATES.map((gov) => {
                const active = selectedGovIds.includes(gov.id);
                return (
                  <button
                    key={gov.id}
                    type="button"
                    onClick={() => toggleGov(gov.id)}
                    className={`h-8 px-3 rounded-lg text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                      active
                        ? 'bg-[var(--volt)] text-[var(--volt-ink)] font-bold'
                        : 'bg-[var(--bg-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-[var(--border-hairline)]'
                    }`}
                  >
                    {isAr ? gov.nameAr : gov.nameEn}
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2">
              <div className="md:col-span-2 space-y-2">
                <label className="text-xs font-semibold text-[var(--text-secondary)] block">
                  {isAr ? 'المدن والمراكز (اختياري)' : 'Cities (Optional)'}
                </label>
                <div className="flex flex-wrap gap-1.5 max-h-32 overflow-y-auto p-3 rounded-xl bg-[var(--bg-subtle)] border border-[var(--border-hairline)]">
                  {availableCities.length === 0 ? (
                    <span className="text-xs text-[var(--text-secondary)] p-1">
                      {isAr ? 'اختر محافظة لعرض مدنها' : 'Select a governorate to view cities'}
                    </span>
                  ) : (
                    availableCities.map((city) => {
                      const val = isAr ? city.nameAr : city.nameEn;
                      const active = selectedCities.includes(val);
                      return (
                        <button
                          key={`${city.govName}-${city.id}`}
                          type="button"
                          onClick={() => toggleCity(val)}
                          className={`h-7 px-2.5 rounded-lg text-xs transition-colors whitespace-nowrap cursor-pointer ${
                            active
                              ? 'bg-[var(--accent-soft)] text-[var(--accent-text)] border border-[var(--accent-text)]/40 font-semibold'
                              : 'bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-[var(--border-hairline)]'
                          }`}
                        >
                          {val} · {city.govName}
                        </button>
                      );
                    })
                  )}
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-xs font-semibold text-[var(--text-secondary)] block">
                  {isAr ? 'الحي / المنطقة' : 'District / Neighborhood'}
                </label>
                <input
                  type="text"
                  value={district}
                  onChange={(e) => setDistrict(e.target.value)}
                  placeholder={isAr ? 'مثال: التجمع الخامس، سموحة...' : 'e.g., Maadi, Smouha...'}
                  className="w-full h-10 px-3.5 rounded-lg mersad-input text-sm placeholder-[var(--text-secondary)]/55"
                />
              </div>
            </div>
          </div>

          {/* 03. Business Categories */}
          <div className="p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-display text-sm font-bold text-[var(--text-primary)]">
                {isAr
                  ? `03. الأنشطة التجارية (${selectedCategories.length} محددة)`
                  : `03. Business Categories (${selectedCategories.length} selected)`}
              </h2>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={newCustomCat}
                  onChange={(e) => setNewCustomCat(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      void handleAddCategory();
                    }
                  }}
                  placeholder={isAr ? 'أضف نشاطًا مخصصًا...' : 'Add custom category...'}
                  className="h-9 px-3.5 rounded-lg mersad-input text-xs"
                />
                <button
                  type="button"
                  onClick={handleAddCategory}
                  className="h-9 inline-flex items-center gap-1 px-3.5 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-hairline)] text-xs font-semibold text-[var(--accent-text)] hover:border-[var(--border-strong)] cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{isAr ? 'إضافة' : 'Add'}</span>
                </button>
              </div>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {DEFAULT_BUSINESS_CATEGORIES.map((cat) => {
                const active = selectedCategories.includes(cat.id);
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => toggleCategory(cat.id)}
                    className={`h-8 px-3 rounded-lg text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                      active
                        ? 'bg-[var(--status-success)] text-white font-semibold'
                        : 'bg-[var(--bg-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-[var(--border-hairline)]'
                    }`}
                  >
                    {isAr ? cat.nameAr : cat.nameEn}
                  </button>
                );
              })}
              {customCategories.map((cat) => {
                const active = selectedCategories.includes(cat);
                return (
                  <button
                    key={`custom-${cat}`}
                    type="button"
                    onClick={() => toggleCategory(cat)}
                    className={`h-8 px-3 rounded-lg text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                      active
                        ? 'bg-[var(--status-success)] text-white font-semibold'
                        : 'bg-[var(--bg-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-[var(--border-hairline)]'
                    }`}
                  >
                    {cat}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 04. Precision Controls */}
          <div className="p-5 grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-[var(--text-secondary)] block">
                {isAr ? 'كلمات مفتاحية إضافية' : 'Custom Keywords'}
              </label>
              <input
                type="text"
                value={keywords}
                onChange={(e) => setKeywords(e.target.value)}
                placeholder={isAr ? 'مثال: زراعة أسنان، استثمار عقاري' : 'e.g., implant, luxury brokerage'}
                className="w-full h-10 px-3.5 rounded-lg mersad-input text-sm placeholder-[var(--text-secondary)]/55"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-[var(--text-secondary)] block">
                {isAr ? 'فلترة حالة الموقع' : 'Website Status Filter'}
              </label>
              <select
                value={websiteFilter}
                onChange={(e) =>
                  setWebsiteFilter(e.target.value as 'all' | 'no_website' | 'has_website')
                }
                className="w-full h-10 px-3.5 rounded-lg mersad-input text-sm"
              >
                <option value="no_website">
                  {isAr ? 'بدون موقع / تواصل فقط' : 'No Website / Social Only'}
                </option>
                <option value="all">{isAr ? 'الكل (مع وبدون موقع)' : 'All Businesses'}</option>
                <option value="has_website">{isAr ? 'تمتلك موقعًا إلكترونيًا' : 'Has Website'}</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-[var(--text-secondary)] block">
                {isAr ? 'النتائج لكل دفعة' : 'Max Results / Batch'}
              </label>
              <select
                value={maxResultsPerBatch}
                onChange={(e) => setMaxResultsPerBatch(Number(e.target.value))}
                className="w-full h-10 px-3.5 rounded-lg mersad-input text-sm font-mono"
              >
                <option value={5}>5</option>
                <option value={10}>10</option>
                <option value={15}>15</option>
                <option value={20}>20</option>
                <option value={40}>40</option>
              </select>
            </div>
          </div>
        </div>

        {/* Sticky Execution & Progress Rail */}
        <div className="lg:col-span-4 lg:sticky lg:top-20 space-y-4">
          <div className="mersad-card rounded-xl p-5 space-y-5">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-bold text-[var(--text-primary)]">
                {isAr ? 'ملخص نطاق التشغيل' : 'Execution Scope'}
              </h2>
              <span className="font-mono text-xs font-bold tabular-nums text-[var(--accent-text)]">
                <AnimatedNumber value={estimatedBatches} durationMs={350} /> {isAr ? 'دفعة' : 'batches'}
              </span>
            </div>

            <div className="grid grid-cols-3 gap-2 text-center bg-[var(--bg-subtle)] rounded-lg p-3.5 border border-[var(--border-hairline)]">
              <div>
                <p className="font-mono text-xl font-bold tabular-nums text-[var(--text-primary)]">
                  <AnimatedNumber value={selectedGovIds.length} durationMs={320} />
                </p>
                <p className="text-[11px] text-[var(--text-secondary)]">
                  {isAr ? 'محافظات' : 'Govs'}
                </p>
              </div>
              <div>
                <p className="font-mono text-xl font-bold tabular-nums text-[var(--text-primary)]">
                  <AnimatedNumber value={selectedCities.length || 1} durationMs={320} />
                </p>
                <p className="text-[11px] text-[var(--text-secondary)]">
                  {isAr ? 'مدن' : 'Cities'}
                </p>
              </div>
              <div>
                <p className="font-mono text-xl font-bold tabular-nums text-[var(--text-primary)]">
                  <AnimatedNumber value={selectedCategories.length} durationMs={320} />
                </p>
                <p className="text-[11px] text-[var(--text-secondary)]">
                  {isAr ? 'أنشطة' : 'Sectors'}
                </p>
              </div>
            </div>

            {isRunning ? (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleTogglePause}
                  className="flex-1 h-11 inline-flex items-center justify-center gap-2 px-4 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-hairline)] text-sm font-semibold text-[var(--status-warning)] cursor-pointer"
                >
                  {isPaused ? <Play className="w-4 h-4" /> : <Pause className="w-4 h-4" />}
                  <span>
                    {isPaused ? (isAr ? 'استئناف' : 'Resume') : isAr ? 'إيقاف مؤقت' : 'Pause'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={handleCancel}
                  className="h-11 inline-flex items-center justify-center gap-2 px-4 rounded-lg bg-rose-500/15 border border-rose-500/30 text-sm font-semibold text-[var(--status-danger)] cursor-pointer"
                >
                  <Square className="w-4 h-4" />
                  <span>{isAr ? 'إلغاء' : 'Cancel'}</span>
                </button>
              </div>
            ) : (
              <div className="space-y-2">
                <button
                  type="button"
                  disabled={selectedGovIds.length === 0 || selectedCategories.length === 0}
                  onClick={handleStartDiscovery}
                  className="w-full h-11 inline-flex items-center justify-center gap-2 px-6 rounded-lg mersad-btn-volt text-sm font-bold disabled:opacity-40 cursor-pointer"
                >
                  <Compass className="w-4 h-4" />
                  <span>{isAr ? 'تشغيل محرك الاكتشاف' : 'Run Discovery Search'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleResetScope}
                  className="w-full h-8 inline-flex items-center justify-center gap-1.5 text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>{isAr ? 'إعادة ضبط النطاق' : 'Reset Scope'}</span>
                </button>
              </div>
            )}
          </div>

          {progress && (
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className="mersad-card rounded-xl p-5 space-y-4"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  {isRunning ? (
                    <RadarSweepEmblem
                      size={18}
                      activeScanning
                      className="text-[var(--accent-text)] shrink-0"
                    />
                  ) : progress.error ? (
                    <AlertTriangle className="w-4 h-4 text-[var(--status-warning)] shrink-0" />
                  ) : (
                    <CheckCircle2 className="w-4 h-4 text-[var(--status-success)] shrink-0" />
                  )}
                  <span className="text-xs font-semibold text-[var(--text-primary)] truncate">
                    {progress.statusText}
                  </span>
                </div>
                <span className="font-mono text-xs tabular-nums text-[var(--text-secondary)] shrink-0">
                  {progress.batchesCompleted}/{progress.totalBatches}
                </span>
              </div>

              <div className="w-full h-2 bg-[var(--bg-elevated)] rounded-full overflow-hidden">
                <div
                  className={`h-full bg-[var(--volt)] transition-all duration-300 ${
                    isRunning ? 'mersad-progress-flow' : ''
                  }`}
                  style={{
                    width: `${Math.round(
                      (progress.batchesCompleted / Math.max(1, progress.totalBatches)) * 100
                    )}%`,
                  }}
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5 text-xs">
                <div className="bg-[var(--bg-subtle)] rounded-lg p-3">
                  <p className="text-[var(--text-secondary)]">
                    {isAr ? 'نتائج مصدرية' : 'Discovered'}
                  </p>
                  <p className="font-mono text-base font-bold text-[var(--text-primary)] mt-1 tabular-nums">
                    <AnimatedNumber value={progress.totalDiscovered} durationMs={400} />
                  </p>
                </div>
                <div className="bg-[var(--bg-subtle)] rounded-lg p-3">
                  <p className="text-[var(--text-secondary)]">
                    {isAr ? 'عملاء جدد' : 'New Added'}
                  </p>
                  <p className="font-mono text-base font-bold text-[var(--status-success)] mt-1 tabular-nums">
                    +<AnimatedNumber value={progress.newAdded} durationMs={400} />
                  </p>
                </div>
                <div className="bg-[var(--bg-subtle)] rounded-lg p-3 col-span-2 flex items-center justify-between">
                  <span className="text-[var(--text-secondary)]">
                    {isAr ? 'تكرارات مستبعدة' : 'Duplicates Skipped'}
                  </span>
                  <span className="font-mono text-sm font-bold text-[var(--status-warning)] tabular-nums">
                    <AnimatedNumber value={progress.duplicatesSkipped} durationMs={400} />
                  </span>
                </div>
              </div>

              {progress.error && (
                <div className="p-3 rounded-lg bg-rose-500/10 border border-rose-500/30 text-xs text-[var(--status-danger)]">
                  {progress.error}
                </div>
              )}
            </motion.div>
          )}
        </div>
      </div>

      {/* Newly Discovered Results */}
      {lastBatchLeads.length > 0 && (
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
          className="mersad-card rounded-xl p-6 space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-display text-base font-bold text-[var(--text-primary)]">
              {isAr
                ? `العملاء المكتشفون في هذه العملية (${lastBatchLeads.length})`
                : `Leads Added in This Run (${lastBatchLeads.length})`}
            </h2>
            {onViewLeads && (
              <button
                type="button"
                onClick={onViewLeads}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--accent-text)] hover:underline cursor-pointer"
              >
                <span>{isAr ? 'فتح مساحة عمل العملاء' : 'Open Leads Workspace'}</span>
                <ArrowIcon className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
          <div className="divide-y divide-[var(--border-hairline)]">
            {lastBatchLeads.map((lead, idx) => (
              <motion.button
                key={lead.id}
                type="button"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.2, delay: Math.min(idx * 0.03, 0.3), ease: [0.16, 1, 0.3, 1] }}
                whileHover={{ x: isAr ? -4 : 4 }}
                onClick={() => onSelectLead(lead)}
                className="w-full py-3 px-3 flex items-center justify-between gap-4 text-start hover:bg-[var(--bg-elevated)]/60 rounded-lg transition-colors cursor-pointer"
              >
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[var(--text-primary)] truncate">
                    {lead.name}
                  </p>
                  <p className="text-xs text-[var(--text-secondary)] mt-0.5 truncate">
                    {lead.address || lead.city} · {lead.phone || (isAr ? 'بدون هاتف' : 'No phone')} ·{' '}
                    {lead.websiteUrl || (isAr ? 'بدون موقع ظاهر' : 'No identified website')}
                  </p>
                </div>
                <span className="font-mono text-sm font-bold tabular-nums text-[var(--accent-text)] shrink-0">
                  {lead.opportunityScore}/100
                </span>
              </motion.button>
            ))}
          </div>
        </motion.div>
      )}
    </div>
  );
};
