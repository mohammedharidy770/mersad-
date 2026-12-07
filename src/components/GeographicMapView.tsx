import React, { useEffect, useMemo, useState } from 'react';
import {
  AdvancedMarker,
  InfoWindow,
  Map as GoogleMap,
  Pin,
  useAdvancedMarkerRef,
  useMap,
} from '@vis.gl/react-google-maps';
import { AlertTriangle, Crosshair, ExternalLink, MapPin } from 'lucide-react';
import {
  DEFAULT_BUSINESS_CATEGORIES,
  EGYPT_GOVERNORATES,
  findCategoryLabel,
  findGovernorateLabel,
} from '../data/egyptLocations.ts';
import { TIER_LABELS, WEBSITE_STATUS_LABELS } from '../i18n/translations.ts';
import type { BusinessLead, Language, WebsiteStatus } from '../types/mersad.ts';

interface GeographicMapViewProps {
  lang: Language;
  leads: BusinessLead[];
  customCategories: string[];
  onSelectLead: (lead: BusinessLead) => void;
}

const EGYPT_CENTER = { lat: 26.8206, lng: 30.8025 };

const MAP_REGION_PRESETS = [
  { id: 'all', labelAr: 'كل مصر', labelEn: 'All Egypt', center: { lat: 26.8206, lng: 30.8025 }, zoom: 6 },
  { id: 'greater_cairo', labelAr: 'القاهرة الكبرى', labelEn: 'Greater Cairo', center: { lat: 30.0444, lng: 31.2357 }, zoom: 11 },
  { id: 'delta_alex', labelAr: 'الإسكندرية والدلتا', labelEn: 'Alex & Delta', center: { lat: 31.02, lng: 30.6 }, zoom: 9 },
  { id: 'canal_sinai', labelAr: 'القناة وسيناء', labelEn: 'Canal & Sinai', center: { lat: 30.35, lng: 32.85 }, zoom: 8 },
  { id: 'upper_egypt', labelAr: 'الصعيد', labelEn: 'Upper Egypt', center: { lat: 26.55, lng: 31.7 }, zoom: 7 },
];

const MapViewportController: React.FC<{
  targetCenter: { lat: number; lng: number };
  targetZoom: number;
}> = ({ targetCenter, targetZoom }) => {
  const map = useMap();

  useEffect(() => {
    if (!map) return;
    map.panTo(targetCenter);
    map.setZoom(targetZoom);
  }, [map, targetCenter, targetZoom]);

  return null;
};

interface LeadMarkerProps {
  lead: BusinessLead;
  lang: Language;
  isSelected: boolean;
  onSelectMarker: () => void;
  onCloseMarker: () => void;
  onOpenDetail: () => void;
}

const LeadMapMarker: React.FC<LeadMarkerProps> = ({
  lead,
  lang,
  isSelected,
  onSelectMarker,
  onCloseMarker,
  onOpenDetail,
}) => {
  const [markerRef, marker] = useAdvancedMarkerRef();
  const isAr = lang === 'ar';

  if (lead.lat === null || lead.lng === null) return null;

  const pinColor =
    lead.opportunityScore >= 75
      ? '#059669'
      : lead.opportunityScore >= 50
        ? '#0284C7'
        : '#D97706';

  return (
    <>
      <AdvancedMarker
        ref={markerRef}
        position={{ lat: lead.lat, lng: lead.lng }}
        onClick={onSelectMarker}
        title={lead.name}
      >
        <Pin background={pinColor} borderColor="#FFFFFF" glyphColor="#FFFFFF" />
      </AdvancedMarker>
      {isSelected && marker && (
        <InfoWindow anchor={marker} onCloseClick={onCloseMarker} maxWidth={280}>
          <div className="text-[#101214] p-1 space-y-1.5" dir={isAr ? 'rtl' : 'ltr'}>
            <p className="font-bold text-sm leading-snug">{lead.name}</p>
            <p className="text-xs text-slate-600">
              {findCategoryLabel(lead.category, lang)} ·{' '}
              {findGovernorateLabel(lead.governorate, lang)}
            </p>
            <p className="text-xs text-slate-700">
              {WEBSITE_STATUS_LABELS[lead.websiteStatus][lang]} ·{' '}
              <span className="font-mono font-bold">
                {lead.opportunityScore}/100 ({TIER_LABELS[lead.opportunityTier][lang]})
              </span>
            </p>
            {lead.address && <p className="text-[11px] text-slate-500">{lead.address}</p>}
            <button
              type="button"
              onClick={onOpenDetail}
              className="mt-1 inline-flex items-center gap-1 text-xs font-bold text-emerald-800 hover:underline"
            >
              <span>{isAr ? 'فتح ملف العميل' : 'Open Lead Profile'}</span>
              <ExternalLink className="w-3 h-3" />
            </button>
          </div>
        </InfoWindow>
      )}
    </>
  );
};

export const GeographicMapView: React.FC<GeographicMapViewProps> = ({
  lang,
  leads,
  customCategories,
  onSelectLead,
}) => {
  const isAr = lang === 'ar';
  const mapsKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY;

  const [govFilter, setGovFilter] = useState<string>('all');
  const [catFilter, setCatFilter] = useState<string>('all');
  const [websiteFilter, setWebsiteFilter] = useState<WebsiteStatus | 'all'>('all');
  const [activeMarkerId, setActiveMarkerId] = useState<string | null>(null);
  const [sidebarTab, setSidebarTab] = useState<'mapped' | 'unmapped'>('mapped');
  const [activePresetId, setActivePresetId] = useState<string>('all');
  const [manualFocus, setManualFocus] = useState<{
    center: { lat: number; lng: number };
    zoom: number;
  } | null>(null);

  const filteredLeads = useMemo(() => {
    return leads.filter((lead) => {
      if (lead.leadStatus === 'Archived') return false;
      if (govFilter !== 'all') {
        const govAr = findGovernorateLabel(govFilter, 'ar');
        const govEn = findGovernorateLabel(govFilter, 'en');
        if (
          lead.governorate !== govFilter &&
          lead.governorate !== govAr &&
          lead.governorate !== govEn
        ) {
          return false;
        }
      }
      if (catFilter !== 'all' && lead.category !== catFilter) return false;
      if (websiteFilter !== 'all' && lead.websiteStatus !== websiteFilter) return false;
      return true;
    });
  }, [leads, govFilter, catFilter, websiteFilter]);

  const mappedLeads = useMemo(
    () =>
      filteredLeads
        .filter((l) => l.lat !== null && l.lng !== null)
        .sort((a, b) => b.opportunityScore - a.opportunityScore),
    [filteredLeads]
  );

  const unmappedLeads = useMemo(
    () => filteredLeads.filter((l) => l.lat === null || l.lng === null),
    [filteredLeads]
  );

  const viewport = useMemo(() => {
    if (manualFocus) return manualFocus;
    if (govFilter === 'all') {
      const preset = MAP_REGION_PRESETS.find((p) => p.id === activePresetId);
      return preset
        ? { center: preset.center, zoom: preset.zoom }
        : { center: EGYPT_CENTER, zoom: 6 };
    }
    const found = EGYPT_GOVERNORATES.find((g) => g.id === govFilter);
    if (!found) return { center: EGYPT_CENTER, zoom: 6 };
    return { center: { lat: found.lat, lng: found.lng }, zoom: 11 };
  }, [govFilter, manualFocus, activePresetId]);

  const handleFocusPin = (lead: BusinessLead) => {
    if (lead.lat === null || lead.lng === null) return;
    setManualFocus({ center: { lat: lead.lat, lng: lead.lng }, zoom: 15 });
    setActiveMarkerId(lead.id);
  };

  const densityByGovernorate = useMemo(() => {
    const counts: Record<string, { id?: string; label: string; count: number }> = {};
    for (const lead of filteredLeads) {
      const label = findGovernorateLabel(lead.governorate, lang);
      const matched = EGYPT_GOVERNORATES.find(
        (g) =>
          g.id === lead.governorate ||
          g.nameAr === lead.governorate ||
          g.nameEn === lead.governorate
      );
      if (!counts[label]) {
        counts[label] = { id: matched?.id, label, count: 0 };
      }
      counts[label].count += 1;
    }
    return Object.values(counts)
      .sort((a, b) => b.count - a.count)
      .slice(0, 7);
  }, [filteredLeads, lang]);

  const maxDensity = densityByGovernorate[0]?.count || 1;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[var(--text-primary)]">
            {isAr ? 'الخريطة الجغرافية' : 'Egypt Map'}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs font-mono tabular-nums">
          <span className="text-[var(--status-success)] font-bold">
            {mappedLeads.length} {isAr ? 'موقع على الخريطة' : 'mapped'}
          </span>
          <span className="text-[var(--text-secondary)]">·</span>
          <span className="text-[var(--status-warning)] font-bold">
            {unmappedLeads.length} {isAr ? 'بدون إحداثيات' : 'unmapped'}
          </span>
        </div>
      </div>

      {/* Filters & Region Presets */}
      <div className="mersad-card rounded-xl p-4 space-y-3 text-xs">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <select
            value={govFilter}
            onChange={(e) => {
              setGovFilter(e.target.value);
              setManualFocus(null);
              setActivePresetId('all');
              setActiveMarkerId(null);
            }}
            className="h-10 px-3.5 rounded-lg mersad-input"
          >
            <option value="all">{isAr ? 'جميع محافظات مصر (27)' : 'All 27 Governorates'}</option>
            {EGYPT_GOVERNORATES.map((g) => (
              <option key={g.id} value={g.id}>
                {isAr ? g.nameAr : g.nameEn}
              </option>
            ))}
          </select>

          <select
            value={catFilter}
            onChange={(e) => setCatFilter(e.target.value)}
            className="h-10 px-3.5 rounded-lg mersad-input"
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
            value={websiteFilter}
            onChange={(e) => setWebsiteFilter(e.target.value as WebsiteStatus | 'all')}
            className="h-10 px-3.5 rounded-lg mersad-input"
          >
            <option value="all">{isAr ? 'حالة الموقع: الكل' : 'Website Status: All'}</option>
            <option value="no_website">{WEBSITE_STATUS_LABELS.no_website[lang]}</option>
            <option value="social_only">{WEBSITE_STATUS_LABELS.social_only[lang]}</option>
            <option value="needs_check">{WEBSITE_STATUS_LABELS.needs_check[lang]}</option>
            <option value="verified_website">{WEBSITE_STATUS_LABELS.verified_website[lang]}</option>
          </select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[var(--border-hairline)]">
          <div className="flex flex-wrap items-center gap-1.5">
            {MAP_REGION_PRESETS.map((preset) => {
              const active = govFilter === 'all' && manualFocus === null && activePresetId === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => {
                    setGovFilter('all');
                    setManualFocus(null);
                    setActivePresetId(preset.id);
                    setActiveMarkerId(null);
                  }}
                  className={`h-7 px-3 rounded-lg text-xs transition-colors whitespace-nowrap cursor-pointer ${
                    active
                      ? 'bg-[var(--accent-primary)] text-[var(--accent-contrast)] font-bold'
                      : 'bg-[var(--bg-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-[var(--border-hairline)]'
                  }`}
                >
                  {isAr ? preset.labelAr : preset.labelEn}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-4 text-[11px] text-[var(--text-secondary)]">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[#059669] border border-white/80" />
              <span>{isAr ? 'فرصة عالية (75+)' : 'High (75+)'}</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[#0284C7] border border-white/80" />
              <span>{isAr ? 'متوسطة (50–74)' : 'Medium (50–74)'}</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[#D97706] border border-white/80" />
              <span>{isAr ? 'منخفضة (<50)' : 'Low (<50)'}</span>
            </span>
          </div>
        </div>
      </div>

      {/* Main Aligned Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <div className="lg:col-span-8 mersad-card rounded-xl overflow-hidden min-h-[520px] lg:h-[560px] relative">
          {!mapsKey ? (
            <div className="h-full min-h-[480px] flex flex-col items-center justify-center p-6 text-center space-y-3">
              <AlertTriangle className="w-8 h-8 text-[var(--status-warning)]" />
              <p className="text-sm font-semibold text-[var(--text-primary)]">
                {isAr
                  ? 'مفتاح خرائط جوجل (VITE_GOOGLE_MAPS_API_KEY) غير مهيأ.'
                  : 'Google Maps API key (VITE_GOOGLE_MAPS_API_KEY) is not configured.'}
              </p>
              <p className="text-xs text-[var(--text-secondary)] max-w-md">
                {isAr
                  ? 'راجع مركز التكاملات في الإعدادات لتفعيل عرض الخريطة.'
                  : 'Check Settings > Integrations to configure Google Maps Platform.'}
              </p>
            </div>
          ) : (
            <div className="h-[520px] lg:h-full w-full">
              <GoogleMap
                defaultCenter={EGYPT_CENTER}
                defaultZoom={6}
                mapId="DEMO_MAP_ID"
                internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
                gestureHandling="greedy"
                style={{ width: '100%', height: '100%' }}
              >
                <MapViewportController targetCenter={viewport.center} targetZoom={viewport.zoom} />
                {mappedLeads.map((lead) => (
                  <LeadMapMarker
                    key={lead.id}
                    lead={lead}
                    lang={lang}
                    isSelected={activeMarkerId === lead.id}
                    onSelectMarker={() => setActiveMarkerId(lead.id)}
                    onCloseMarker={() => setActiveMarkerId(null)}
                    onOpenDetail={() => onSelectLead(lead)}
                  />
                ))}
              </GoogleMap>
            </div>
          )}
        </div>

        {/* Right Sidebars */}
        <div className="lg:col-span-4 flex flex-col gap-5 lg:h-[560px]">
          <div className="mersad-card rounded-xl p-5 space-y-3 shrink-0">
            <h2 className="font-display text-sm font-bold text-[var(--text-primary)]">
              {isAr ? 'الكثافة حسب المحافظة' : 'Density by Governorate'}
            </h2>
            {densityByGovernorate.length === 0 ? (
              <p className="text-xs text-[var(--text-secondary)]">
                {isAr ? 'لا توجد بيانات مطابقة بعد.' : 'No matching records yet.'}
              </p>
            ) : (
              <div className="space-y-2.5 text-xs">
                {densityByGovernorate.map((row) => (
                  <button
                    key={row.label}
                    type="button"
                    onClick={() => {
                      if (row.id) {
                        setGovFilter(row.id);
                        setManualFocus(null);
                      }
                    }}
                    className="w-full text-start space-y-1 group cursor-pointer"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[var(--text-primary)] group-hover:text-[var(--accent-text)] truncate transition-colors">
                        {row.label}
                      </span>
                      <span className="font-mono font-bold tabular-nums text-[var(--accent-text)]">
                        {row.count}
                      </span>
                    </div>
                    <div className="w-full h-1.5 rounded-full bg-[var(--bg-elevated)] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[var(--accent-primary)] transition-all duration-300"
                        style={{ width: `${Math.round((row.count / maxDensity) * 100)}%` }}
                      />
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="mersad-card rounded-xl p-5 flex flex-col flex-1 min-h-0 space-y-3">
            <div className="flex items-center justify-between gap-2 shrink-0">
              <div className="inline-flex items-center p-1 rounded-lg bg-[var(--bg-subtle)] border border-[var(--border-hairline)] text-xs w-full">
                <button
                  type="button"
                  onClick={() => setSidebarTab('mapped')}
                  className={`flex-1 h-7 px-3 rounded-md font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    sidebarTab === 'mapped'
                      ? 'bg-[var(--accent-primary)] text-[var(--accent-contrast)] font-bold'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {isAr ? `مثبتة (${mappedLeads.length})` : `Mapped (${mappedLeads.length})`}
                </button>
                <button
                  type="button"
                  onClick={() => setSidebarTab('unmapped')}
                  className={`flex-1 h-7 px-3 rounded-md font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    sidebarTab === 'unmapped'
                      ? 'bg-[var(--accent-primary)] text-[var(--accent-contrast)] font-bold'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {isAr ? `بدون إحداثيات (${unmappedLeads.length})` : `Unmapped (${unmappedLeads.length})`}
                </button>
              </div>
            </div>

            {sidebarTab === 'mapped' ? (
              <>
                <div className="divide-y divide-[var(--border-hairline)] flex-1 overflow-y-auto min-h-0">
                  {mappedLeads.length === 0 ? (
                    <p className="text-xs text-[var(--text-secondary)] py-2">
                      {isAr ? 'لا توجد مواقع مثبتة ضمن هذا الفلتر.' : 'No mapped pins match this filter.'}
                    </p>
                  ) : (
                    mappedLeads.map((lead) => {
                      const focused = activeMarkerId === lead.id;
                      return (
                        <div
                          key={lead.id}
                          className={`py-2.5 px-2 flex items-center justify-between gap-2 rounded-lg transition-colors ${
                            focused ? 'bg-[var(--accent-soft)]' : 'hover:bg-[var(--bg-elevated)]/60'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => handleFocusPin(lead)}
                            className="min-w-0 flex-1 text-start cursor-pointer"
                          >
                            <p className="text-xs font-semibold text-[var(--text-primary)] truncate">
                              {lead.name}
                            </p>
                            <p className="text-[11px] text-[var(--text-secondary)] truncate inline-flex items-center gap-1">
                              <Crosshair className="w-3 h-3 text-[var(--accent-text)] shrink-0" />
                              {findGovernorateLabel(lead.governorate, lang)}
                              {lead.city ? ` · ${lead.city}` : ''}
                            </p>
                          </button>
                          <div className="flex items-center gap-2 shrink-0">
                            <span className="font-mono text-xs font-bold text-[var(--accent-text)] tabular-nums">
                              {lead.opportunityScore}
                            </span>
                            <button
                              type="button"
                              onClick={() => onSelectLead(lead)}
                              title={isAr ? 'فتح ملف العميل' : 'Open Profile'}
                              className="w-7 h-7 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-hairline)] flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                            >
                              <ExternalLink className="w-3 h-3" />
                            </button>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </>
            ) : (
              <>
                <div className="divide-y divide-[var(--border-hairline)] flex-1 overflow-y-auto min-h-0">
                  {unmappedLeads.length === 0 ? (
                    <p className="text-xs text-[var(--text-secondary)] py-2">
                      {isAr
                        ? 'جميع النتائج المطابقة تحتوي على إحداثيات.'
                        : 'All matching leads have coordinates.'}
                    </p>
                  ) : (
                    unmappedLeads.map((lead) => (
                      <button
                        key={lead.id}
                        type="button"
                        onClick={() => onSelectLead(lead)}
                        className="w-full py-2.5 px-2 flex items-center justify-between gap-2 text-start hover:bg-[var(--bg-elevated)]/60 rounded-xl transition-colors cursor-pointer"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-[var(--text-primary)] truncate">
                            {lead.name}
                          </p>
                          <p className="text-[11px] text-[var(--text-secondary)] truncate inline-flex items-center gap-1">
                            <MapPin className="w-3 h-3 text-[var(--status-warning)] shrink-0" />
                            {findGovernorateLabel(lead.governorate, lang)}
                            {lead.city ? ` · ${lead.city}` : ''}
                          </p>
                        </div>
                        <span className="font-mono text-xs font-bold text-[var(--accent-text)] shrink-0">
                          {lead.opportunityScore}
                        </span>
                      </button>
                    ))
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
