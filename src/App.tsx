import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { APIProvider } from '@vis.gl/react-google-maps';
import type { User } from 'firebase/auth';
import { onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth';
import { AnimatePresence, motion, MotionConfig } from 'motion/react';
import {
  AlertTriangle,
  ArrowUpLeft,
  ArrowUpRight,
  BarChart3,
  Bot,
  Compass,
  Database,
  History,
  Languages,
  LayoutDashboard,
  Loader2,
  LogOut,
  Map as MapIcon,
  Menu,
  Moon,
  Search,
  Settings,
  Sparkles,
  Sun,
  X,
} from 'lucide-react';
import { AiIntelligenceView } from './components/AiIntelligenceView.tsx';
import { CommandPaletteModal } from './components/CommandPaletteModal.tsx';
import { DiscoveryEngine } from './components/DiscoveryEngine.tsx';
import { DiscoveryHistoryView } from './components/DiscoveryHistoryView.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { GeographicMapView } from './components/GeographicMapView.tsx';
import { LeadDetailModal } from './components/LeadDetailModal.tsx';
import { type LeadsFilterState, LeadsWorkspace } from './components/LeadsWorkspace.tsx';
import { MersadAssistantDrawer } from './components/MersadAssistantDrawer.tsx';
import { AmbientKineticBackdrop, RadarSweepEmblem } from './components/MotionPrimitives.tsx';
import { OverviewDashboard } from './components/OverviewDashboard.tsx';
import { ReportsView } from './components/ReportsView.tsx';
import { SettingsIntegrationsView } from './components/SettingsIntegrationsView.tsx';
import { COPY } from './i18n/translations.ts';
import { auth, googleAuthProvider } from './lib/firebase.ts';
import { apiGet } from './services/apiClient.ts';
import {
  ensureUserProfile,
  fetchAuditLogs,
  fetchDiscoveryJobs,
  fetchUserLeads,
  updateUserPreferences,
} from './services/firestoreService.ts';
import type {
  AppView,
  AssistantActionPlan,
  AuditLog,
  BusinessLead,
  DiscoveryJob,
  IntegrationStatusItem,
  Language,
  UserProfile,
} from './types/mersad.ts';

const AUTH_SHOWCASE_IMAGE = '/src/assets/images/mersad_auth_showcase_1796671927782.jpg';

const DEFAULT_FILTERS: LeadsFilterState = {
  search: '',
  governorate: 'all',
  category: 'all',
  websiteStatus: 'all',
  verificationStatus: 'all',
  leadStatus: 'all',
  minScore: 0,
  favoritesOnly: false,
  sortBy: 'score_desc',
};

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authImgFailed, setAuthImgFailed] = useState(false);

  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [lang, setLang] = useState<Language>('ar');
  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    if (typeof window !== 'undefined') {
      const saved = window.localStorage.getItem('mersad_theme');
      if (saved === 'light' || saved === 'dark') return saved;
    }
    return 'dark';
  });
  const [activeView, setActiveView] = useState<AppView>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [assistantOpen, setAssistantOpen] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const [quotaExceeded, setQuotaExceeded] = useState(false);

  const [leads, setLeads] = useState<BusinessLead[]>([]);
  const [jobs, setJobs] = useState<DiscoveryJob[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [integrations, setIntegrations] = useState<IntegrationStatusItem[]>([]);
  const [loadingData, setLoadingData] = useState(false);

  const [selectedLeadId, setSelectedLeadId] = useState<string | null>(null);
  const [leadFilters, setLeadFilters] = useState<LeadsFilterState>(DEFAULT_FILTERS);
  const [discoveryPreset, setDiscoveryPreset] = useState<{
    governorate?: string;
    city?: string;
    category?: string;
    websiteFilter?: 'all' | 'no_website' | 'has_website';
    keywords?: string;
  } | null>(null);

  const mapsApiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '';
  const isAr = lang === 'ar';
  const copy = COPY[lang];
  const ArrowIcon = isAr ? ArrowUpLeft : ArrowUpRight;

  useEffect(() => {
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
    document.documentElement.lang = lang;
  }, [lang]);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      window.localStorage.setItem('mersad_theme', theme);
    } catch {
      // Ignore storage errors in restricted iframes
    }
  }, [theme]);

  useEffect(() => {
    const onQuotaExceeded = () => setQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuotaExceeded);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuotaExceeded);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const refreshIntegrations = useCallback(async () => {
    try {
      const res = await apiGet<{ integrations: IntegrationStatusItem[] }>(
        '/api/integrations/status'
      );
      setIntegrations(res.integrations || []);
    } catch (err) {
      console.error('Failed to fetch integrations status:', err);
    }
  }, []);

  const loadWorkspaceData = useCallback(
    async (uid: string) => {
      setLoadingData(true);
      try {
        const [loadedLeads, loadedJobs, loadedLogs] = await Promise.all([
          fetchUserLeads(uid),
          fetchDiscoveryJobs(uid),
          fetchAuditLogs(uid),
        ]);
        setLeads(loadedLeads);
        setJobs(loadedJobs);
        setAuditLogs(loadedLogs);
        await refreshIntegrations();
      } catch (err) {
        console.error('Failed to load workspace data:', err);
      } finally {
        setLoadingData(false);
      }
    },
    [refreshIntegrations]
  );

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser);
      if (firebaseUser) {
        try {
          const userProf = await ensureUserProfile(firebaseUser, 'ar');
          setProfile(userProf);
          setLang(userProf.preferredLang || 'ar');
          await loadWorkspaceData(firebaseUser.uid);
        } catch (err) {
          setAuthError(
            err instanceof Error ? err.message : 'Failed to initialize user workspace.'
          );
        }
      } else {
        setProfile(null);
        setLeads([]);
        setJobs([]);
        setAuditLogs([]);
        setIntegrations([]);
        setSelectedLeadId(null);
      }
      setAuthReady(true);
    });
    return () => unsub();
  }, [loadWorkspaceData]);

  const handleSignIn = async () => {
    setSigningIn(true);
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleAuthProvider);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Google Sign-In failed');
    } finally {
      setSigningIn(false);
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
  };

  const handleChangeLang = async (nextLang: Language) => {
    setLang(nextLang);
    if (user) {
      await updateUserPreferences(user.uid, { preferredLang: nextLang }).catch(() => undefined);
    }
  };

  const handleUpdateCustomCategories = async (categories: string[]) => {
    if (!user) return;
    await updateUserPreferences(user.uid, { customCategories: categories });
    setProfile((prev) => (prev ? { ...prev, customCategories: categories } : null));
  };

  const handleAddCustomCategory = async (cat: string) => {
    if (!profile) return;
    const next = Array.from(new Set([...profile.customCategories, cat])).slice(0, 25);
    await handleUpdateCustomCategories(next);
  };

  const existingDedupeKeys = useMemo(
    () => new Set(leads.map((l) => l.dedupeKey)),
    [leads]
  );

  const activeLeadsCount = useMemo(
    () => leads.filter((l) => l.leadStatus !== 'Archived').length,
    [leads]
  );

  const selectedLead = useMemo(
    () => leads.find((l) => l.id === selectedLeadId) || null,
    [leads, selectedLeadId]
  );

  const handleApplyAssistantFilter = (filters: AssistantActionPlan['filters']) => {
    setLeadFilters({
      ...DEFAULT_FILTERS,
      governorate: filters.governorate || 'all',
      category: filters.category || 'all',
      websiteStatus: filters.websiteStatus || 'all',
      verificationStatus: filters.verificationStatus || 'all',
      leadStatus: filters.leadStatus || 'all',
      minScore: typeof filters.minScore === 'number' ? filters.minScore : 0,
      search: filters.keywords || filters.city || '',
    });
    setSelectedLeadId(null);
    setActiveView('leads');
  };

  const handleQuickFilterLeads = (preset: Partial<LeadsFilterState>) => {
    setLeadFilters({
      ...DEFAULT_FILTERS,
      ...preset,
    });
    setSelectedLeadId(null);
    setActiveView('leads');
  };

  const handleStartDiscoveryPreset = (filters: AssistantActionPlan['filters']) => {
    setDiscoveryPreset({
      governorate: filters.governorate,
      city: filters.city,
      category: filters.category,
      websiteFilter:
        filters.websiteStatus === 'no_website' || filters.websiteStatus === 'social_only'
          ? 'no_website'
          : filters.websiteStatus === 'verified_website'
            ? 'has_website'
            : 'all',
      keywords: filters.keywords,
    });
    setSelectedLeadId(null);
    setActiveView('discover');
  };

  const handleRepeatJob = (job: DiscoveryJob) => {
    setDiscoveryPreset({
      governorate: job.governorates[0],
      city: job.cities[0],
      category: job.categories[0],
      websiteFilter: job.websiteFilter,
      keywords: job.keywords,
    });
    setSelectedLeadId(null);
    setActiveView('discover');
  };

  const navItems: Array<{
    id: AppView;
    label: string;
    shortLabel: string;
    icon: React.ReactNode;
    count?: number;
  }> = [
    {
      id: 'overview',
      label: copy.nav.overview,
      shortLabel: isAr ? 'القيادة' : 'Overview',
      icon: <LayoutDashboard className="w-4 h-4" />,
    },
    {
      id: 'discover',
      label: copy.nav.discover,
      shortLabel: isAr ? 'الاكتشاف' : 'Discover',
      icon: <Compass className="w-4 h-4" />,
    },
    {
      id: 'leads',
      label: copy.nav.leads,
      shortLabel: isAr ? 'العملاء' : 'Leads',
      icon: <Database className="w-4 h-4" />,
      count: activeLeadsCount,
    },
    {
      id: 'intelligence',
      label: copy.nav.intelligence,
      shortLabel: isAr ? 'التحليل' : 'AI Queue',
      icon: <Sparkles className="w-4 h-4" />,
    },
    {
      id: 'map',
      label: copy.nav.map,
      shortLabel: isAr ? 'الخريطة' : 'Map',
      icon: <MapIcon className="w-4 h-4" />,
    },
    {
      id: 'history',
      label: copy.nav.history,
      shortLabel: isAr ? 'السجل' : 'History',
      icon: <History className="w-4 h-4" />,
    },
    {
      id: 'reports',
      label: copy.nav.reports,
      shortLabel: isAr ? 'التقارير' : 'Reports',
      icon: <BarChart3 className="w-4 h-4" />,
    },
    {
      id: 'settings',
      label: copy.nav.settings,
      shortLabel: isAr ? 'الإعدادات' : 'Settings',
      icon: <Settings className="w-4 h-4" />,
    },
  ];

  const activeNavLabel = selectedLead
    ? selectedLead.name
    : navItems.find((i) => i.id === activeView)?.label || copy.nav.overview;

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)] flex items-center justify-center">
        <Loader2 className="w-7 h-7 animate-spin text-[var(--accent-text)]" />
      </div>
    );
  }

  if (!user) {
    return (
      <ErrorBoundary>
        <MotionConfig reducedMotion="user">
          <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)] flex flex-col justify-between px-5 sm:px-10 py-6 relative overflow-hidden">
            <AmbientKineticBackdrop />

            {/* Minimalist Editorial Header */}
            <header className="relative z-10 max-w-6xl w-full mx-auto flex items-center justify-between gap-4 h-12">
              <div className="flex items-center gap-3 shrink-0">
                <div className="w-9 h-9 rounded-xl bg-[var(--volt)] text-[var(--volt-ink)] flex items-center justify-center">
                  <RadarSweepEmblem size={20} />
                </div>
                <span className="font-display text-xl font-extrabold tracking-tight whitespace-nowrap">
                  {copy.brand}
                </span>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <motion.button
                  whileHover={{ scale: 1.05 }}
                  whileTap={{ scale: 0.94 }}
                  type="button"
                  onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
                  title={isAr ? 'تبديل المظهر' : 'Toggle theme'}
                  className="h-10 w-10 rounded-full mersad-card flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
                >
                  {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
                </motion.button>
                <motion.button
                  whileHover={{ scale: 1.03 }}
                  whileTap={{ scale: 0.95 }}
                  type="button"
                  onClick={() => setLang(lang === 'ar' ? 'en' : 'ar')}
                  className="h-10 inline-flex items-center gap-1.5 px-4 rounded-full mersad-card text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--border-strong)] transition-colors whitespace-nowrap cursor-pointer"
                >
                  <Languages className="w-3.5 h-3.5 text-[var(--accent-text)]" />
                  <span>{lang === 'ar' ? 'English' : 'العربية'}</span>
                </motion.button>
              </div>
            </header>

            {/* Editorial Asymmetric Poster Split */}
            <main className="relative z-10 max-w-6xl w-full mx-auto my-auto py-8">
            <motion.div
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
              className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch"
            >
              {/* Start Column: Bold Architectural Typography + Numbered Capabilities */}
              <div className="lg:col-span-7 flex flex-col justify-between gap-8 py-2">
                <div className="space-y-4">
                  <p className="text-xs font-semibold text-[var(--accent-text)] font-mono">
                    {isAr ? 'مصر · 27 محافظة' : 'EGYPT · 27 GOVERNORATES'}
                  </p>
                  <h1 className="font-display text-3xl sm:text-4xl lg:text-[44px] font-extrabold leading-[1.15] text-[var(--text-primary)]">
                    {copy.auth.title}
                  </h1>
                  <p className="text-sm sm:text-base text-[var(--text-secondary)] leading-relaxed max-w-xl">
                    {copy.auth.subtitle}
                  </p>
                </div>

                {/* Editorial 3-Row Numbered Index */}
                <div className="divide-y divide-[var(--border-hairline)] border-y border-[var(--border-hairline)]">
                  <div className="py-3 flex items-baseline gap-4">
                    <span className="font-mono text-xs font-semibold text-[var(--accent-text)] shrink-0">
                      01.
                    </span>
                    <p className="text-sm font-medium text-[var(--text-primary)]">
                      {isAr
                        ? 'اكتشاف ذكي مع منع التكرار وكشف غياب المواقع.'
                        : 'Batch discovery with deduplication & website gap detection.'}
                    </p>
                  </div>
                  <div className="py-3 flex items-baseline gap-4">
                    <span className="font-mono text-xs font-semibold text-[var(--accent-text)] shrink-0">
                      02.
                    </span>
                    <p className="text-sm font-medium text-[var(--text-primary)]">
                      {isAr
                        ? 'تقييم 0–100 شفاف وتحليل Gemini منظم.'
                        : 'Explainable 0–100 scoring & structured Gemini briefs.'}
                    </p>
                  </div>
                  <div className="py-3 flex items-baseline gap-4">
                    <span className="font-mono text-xs font-semibold text-[var(--accent-text)] shrink-0">
                      03.
                    </span>
                    <p className="text-sm font-medium text-[var(--text-primary)]">
                      {isAr
                        ? 'خريطة تفاعلية وتصدير CSV / JSON فوري.'
                        : 'Interactive Egypt map & instant CSV / JSON exports.'}
                    </p>
                  </div>
                </div>

                <div className="space-y-3 max-w-md">
                  {authError && (
                    <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-xs text-[var(--status-danger)]">
                      {authError}
                    </div>
                  )}

                  <button
                    type="button"
                    disabled={signingIn}
                    onClick={handleSignIn}
                    className="w-full h-12 px-7 rounded-full mersad-btn-volt font-bold text-sm disabled:opacity-50 flex items-center justify-center gap-2.5 cursor-pointer"
                  >
                    {signingIn ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <ArrowIcon className="w-4 h-4" />
                    )}
                    <span>{signingIn ? copy.auth.signingIn : copy.auth.signInBtn}</span>
                  </button>

                  <p className="text-xs text-[var(--text-secondary)]">
                    {copy.auth.scopeNote}
                  </p>
                </div>
              </div>

              {/* End Column: Architectural Cairo Frame */}
              <div className="lg:col-span-5 relative rounded-2xl overflow-hidden border border-[var(--border-hairline)] min-h-[300px] lg:min-h-[460px]">
                {!authImgFailed ? (
                  <img
                    src={AUTH_SHOWCASE_IMAGE}
                    alt={
                      isAr
                        ? 'أفق القاهرة التجاري وإضاءة الأعمال في مصر'
                        : 'Cairo commercial towers along the Nile at twilight'
                    }
                    referrerPolicy="no-referrer"
                    onError={() => setAuthImgFailed(true)}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full bg-[#101216] flex items-center justify-center p-8">
                    <RadarSweepEmblem size={64} className="text-[var(--volt)]/80" />
                  </div>
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-[#08090B]/92 via-[#08090B]/30 to-transparent flex flex-col justify-end p-7">
                  <p className="text-xs font-mono text-emerald-400">
                    27 {isAr ? 'محافظة' : 'GOVERNORATES'}
                  </p>
                  <p className="font-display text-lg font-bold text-white mt-1 leading-snug">
                    {isAr
                      ? 'القاهرة، الإسكندرية، الدلتا، الصعيد والبحر الأحمر.'
                      : 'Cairo, Alexandria, Delta, Upper Egypt & Red Sea.'}
                  </p>
                </div>
              </div>
            </motion.div>
          </main>

          <footer className="relative z-10 max-w-6xl w-full mx-auto flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-secondary)] pt-4 border-t border-[var(--border-hairline)]">
            <span>{isAr ? 'مِرْصَاد — ذكاء الأعمال' : 'MERSAD · Lead Intelligence'}</span>
            <span className="font-mono">{isAr ? 'مصر · 27 محافظة' : 'EGYPT · 27 GOVS'}</span>
          </footer>
        </div>
        </MotionConfig>
      </ErrorBoundary>
    );
  }

  const workspaceBody = (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)] flex relative">
      <AmbientKineticBackdrop />

      {/* Grounded Desktop Sidebar Rail (Start Edge) */}
      <aside className="hidden lg:flex lg:flex-col lg:w-[232px] lg:shrink-0 lg:sticky lg:top-0 lg:h-screen bg-[var(--bg-secondary)] border-e border-[var(--border-hairline)] z-30">
        <div className="h-14 px-5 border-b border-[var(--border-hairline)] flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => {
              setSelectedLeadId(null);
              setActiveView('overview');
            }}
            className="flex items-center gap-2.5 cursor-pointer"
          >
            <div className="w-8 h-8 rounded-lg bg-[var(--volt)] text-[var(--volt-ink)] flex items-center justify-center shrink-0">
              <RadarSweepEmblem size={17} />
            </div>
            <span className="font-display text-base font-extrabold tracking-tight text-[var(--text-primary)] whitespace-nowrap">
              {copy.brand}
            </span>
          </button>
        </div>

        <nav
          aria-label="Workspace Navigation"
          className="flex-1 overflow-y-auto p-3 space-y-1"
        >
          {navItems.map((item) => {
            const active = activeView === item.id && !selectedLead;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setSelectedLeadId(null);
                  setActiveView(item.id);
                }}
                className={`relative w-full h-10 px-3 rounded-lg flex items-center justify-between text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  active
                    ? 'bg-[var(--accent-soft)] text-[var(--accent-text)] font-bold'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)]/60'
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  {item.icon}
                  <span className="truncate">{item.label}</span>
                </span>
                {typeof item.count === 'number' && item.count > 0 && (
                  <span className="font-mono text-[11px] tabular-nums opacity-80">
                    {item.count}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-[var(--border-hairline)] space-y-2 text-xs">
          <div className="px-2 py-1 truncate">
            <p className="font-semibold text-[var(--text-primary)] truncate">
              {profile?.displayName || user.displayName || 'Operator'}
            </p>
            <p className="text-[11px] text-[var(--text-secondary)] truncate">{user.email}</p>
          </div>
          <button
            type="button"
            onClick={handleSignOut}
            className="w-full h-9 rounded-lg bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--status-danger)] flex items-center justify-center gap-2 font-medium transition-colors cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>{copy.topbar.signOut}</span>
          </button>
        </div>
      </aside>

      {/* Main Content Shell */}
      <div className="flex-1 min-w-0 flex flex-col relative z-10">
        {/* Sticky Google Maps Demo-Key Quota Banner */}
        {quotaExceeded && (
          <div className="sticky top-0 z-50 bg-amber-500/15 border-b border-amber-500/35 px-4 py-2 flex items-center justify-between gap-4 text-xs text-[var(--status-warning)] backdrop-blur-md">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>
                {isAr
                  ? 'تم بلوغ حد الحصة المجانية لمفتاح Google Maps التجريبي.'
                  : 'Google Maps demo-key quota limit reached.'}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setQuotaExceeded(false)}
              className="hover:opacity-75 shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Clean Single-Row Top Bar */}
        <header className="h-14 bg-[var(--bg-secondary)]/90 backdrop-blur-md border-b border-[var(--border-hairline)] px-4 sm:px-6 flex items-center justify-between gap-4 sticky top-0 z-20">
          <div className="flex items-center gap-3 min-w-0 shrink-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden h-9 w-9 flex items-center justify-center rounded-lg bg-[var(--bg-elevated)] text-[var(--text-primary)]"
            >
              <Menu className="w-4 h-4" />
            </button>

            <span className="lg:hidden font-display text-base font-extrabold tracking-tight text-[var(--text-primary)] whitespace-nowrap">
              {copy.brand}
            </span>
            <span className="hidden lg:inline text-sm font-bold text-[var(--text-primary)] truncate max-w-[240px]">
              {activeNavLabel}
            </span>
          </div>

          {/* Search Bar */}
          <div className="relative max-w-md w-full hidden md:block">
            <Search className="w-4 h-4 text-[var(--text-secondary)] absolute top-2.5 start-3.5 pointer-events-none" />
            <input
              type="text"
              value={leadFilters.search}
              onChange={(e) => {
                setLeadFilters({ ...leadFilters, search: e.target.value });
                if (activeView !== 'leads') {
                  setSelectedLeadId(null);
                  setActiveView('leads');
                }
              }}
              placeholder={copy.topbar.searchPlaceholder}
              className="w-full h-9 ps-10 pe-14 rounded-lg mersad-input text-xs placeholder-[var(--text-secondary)]/65"
            />
            <button
              type="button"
              onClick={() => setCommandOpen(true)}
              title={isAr ? 'لوحة الأوامر (Ctrl+K)' : 'Command Palette (Ctrl+K)'}
              className="absolute top-1.5 end-2 h-6 px-2 rounded bg-[var(--bg-elevated)] border border-[var(--border-hairline)] font-mono text-[10px] font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
            >
              ⌘K
            </button>
          </div>

          {/* Utility Cluster */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
              title={
                theme === 'dark'
                  ? isAr
                    ? 'الوضع النهاري'
                    : 'Light Mode'
                  : isAr
                    ? 'الوضع الليلي'
                    : 'Dark Mode'
              }
              className="h-9 w-9 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-hairline)] flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={() => handleChangeLang(lang === 'ar' ? 'en' : 'ar')}
              className="h-9 inline-flex items-center gap-1.5 px-3 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border-hairline)] text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--border-strong)] transition-colors whitespace-nowrap cursor-pointer"
            >
              <Languages className="w-3.5 h-3.5 text-[var(--accent-text)]" />
              <span>{lang === 'ar' ? 'EN' : 'AR'}</span>
            </button>

            <button
              type="button"
              onClick={() => setAssistantOpen(true)}
              className="h-9 inline-flex items-center gap-1.5 px-3.5 rounded-lg mersad-btn-volt text-xs font-bold whitespace-nowrap cursor-pointer"
            >
              <Bot className="w-3.5 h-3.5" />
              <span>{copy.topbar.assistantBtn}</span>
            </button>
          </div>
        </header>

        {/* Mobile Navigation Drawer */}
        <AnimatePresence>
          {mobileMenuOpen && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-50 lg:hidden bg-black/60 backdrop-blur-xs flex"
            >
              <motion.aside
                initial={{ x: isAr ? 280 : -280 }}
                animate={{ x: 0 }}
                exit={{ x: isAr ? 280 : -280 }}
                transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                className="w-72 bg-[var(--bg-secondary)] border-e border-[var(--border-hairline)] h-full flex flex-col justify-between p-4"
              >
                <div className="space-y-4">
                  <div className="flex items-center justify-between pb-3 border-b border-[var(--border-hairline)]">
                    <div className="flex items-center gap-2.5">
                      <div className="w-8 h-8 rounded-lg bg-[var(--volt)] text-[var(--volt-ink)] flex items-center justify-center">
                        <RadarSweepEmblem size={16} />
                      </div>
                      <span className="font-display font-bold text-[var(--text-primary)]">
                        {copy.brand}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setMobileMenuOpen(false)}
                      className="p-1.5 rounded-lg text-[var(--text-secondary)]"
                    >
                      <X className="w-5 h-5" />
                    </button>
                  </div>

                  <nav className="space-y-1">
                    {navItems.map((item) => {
                      const active = activeView === item.id && !selectedLead;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => {
                            setSelectedLeadId(null);
                            setActiveView(item.id);
                            setMobileMenuOpen(false);
                          }}
                          className={`w-full h-10 flex items-center justify-between px-3.5 rounded-lg text-sm font-medium ${
                            active
                              ? 'bg-[var(--accent-soft)] text-[var(--accent-text)] font-bold'
                              : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                          }`}
                        >
                          <span className="flex items-center gap-2.5">
                            {item.icon}
                            <span>{item.label}</span>
                          </span>
                          {typeof item.count === 'number' && (
                            <span className="font-mono text-xs tabular-nums">{item.count}</span>
                          )}
                        </button>
                      );
                    })}
                  </nav>
                </div>

                <div className="pt-4 border-t border-[var(--border-hairline)] space-y-2.5 text-xs">
                  <div className="truncate px-1">
                    <p className="font-semibold text-[var(--text-primary)] truncate">
                      {profile?.displayName || user.displayName || 'Operator'}
                    </p>
                    <p className="text-[11px] text-[var(--text-secondary)] truncate">{user.email}</p>
                  </div>
                  <button
                    type="button"
                    onClick={handleSignOut}
                    className="w-full h-9 rounded-lg bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--status-danger)] flex items-center justify-center gap-2"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>{copy.topbar.signOut}</span>
                  </button>
                </div>
              </motion.aside>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Grounded Main Workspace Canvas */}
        <main className="flex-1 w-full max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 py-6">
          <AnimatePresence mode="wait">
            <motion.div
              key={selectedLead ? `lead-${selectedLead.id}` : activeView}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
            >
              {selectedLead ? (
                <LeadDetailModal
                  uid={user.uid}
                  lang={lang}
                  lead={selectedLead}
                  onClose={() => setSelectedLeadId(null)}
                  onLeadUpdated={() => loadWorkspaceData(user.uid)}
                />
              ) : activeView === 'overview' ? (
                <OverviewDashboard
                  leads={leads}
                  jobs={jobs}
                  integrations={integrations}
                  lang={lang}
                  loading={loadingData}
                  onNavigate={(view) => setActiveView(view)}
                  onSelectLead={(lead) => setSelectedLeadId(lead.id)}
                  onQuickFilterLeads={handleQuickFilterLeads}
                />
              ) : activeView === 'discover' ? (
                <DiscoveryEngine
                  uid={user.uid}
                  lang={lang}
                  customCategories={profile?.customCategories || []}
                  existingDedupeKeys={existingDedupeKeys}
                  integrations={integrations}
                  initialSearchPreset={discoveryPreset}
                  onAddCustomCategory={handleAddCustomCategory}
                  onLeadsDiscovered={(added, job) => {
                    setLeads((prev) => [...added, ...prev]);
                    setJobs((prev) => [job, ...prev]);
                  }}
                  onSelectLead={(lead) => setSelectedLeadId(lead.id)}
                  onViewLeads={() => setActiveView('leads')}
                />
              ) : activeView === 'leads' ? (
                <LeadsWorkspace
                  uid={user.uid}
                  lang={lang}
                  leads={leads}
                  customCategories={profile?.customCategories || []}
                  filters={leadFilters}
                  onChangeFilters={setLeadFilters}
                  onSelectLead={(lead) => setSelectedLeadId(lead.id)}
                  onLeadsMutated={() => loadWorkspaceData(user.uid)}
                />
              ) : activeView === 'intelligence' ? (
                <AiIntelligenceView
                  uid={user.uid}
                  lang={lang}
                  leads={leads}
                  onSelectLead={(lead) => setSelectedLeadId(lead.id)}
                  onLeadsMutated={() => loadWorkspaceData(user.uid)}
                />
              ) : activeView === 'map' ? (
                <GeographicMapView
                  lang={lang}
                  leads={leads}
                  customCategories={profile?.customCategories || []}
                  onSelectLead={(lead) => setSelectedLeadId(lead.id)}
                />
              ) : activeView === 'history' ? (
                <DiscoveryHistoryView
                  lang={lang}
                  jobs={jobs}
                  onRepeatSearch={handleRepeatJob}
                />
              ) : activeView === 'reports' ? (
                <ReportsView lang={lang} leads={leads} jobs={jobs} />
              ) : (
                <SettingsIntegrationsView
                  lang={lang}
                  integrations={integrations}
                  customCategories={profile?.customCategories || []}
                  auditLogs={auditLogs}
                  onChangeLang={handleChangeLang}
                  onRefreshIntegrations={refreshIntegrations}
                  onUpdateCustomCategories={handleUpdateCustomCategories}
                />
              )}
            </motion.div>
          </AnimatePresence>
        </main>
      </div>

      {/* Internal Bilingual AI Assistant Drawer */}
      <MersadAssistantDrawer
        open={assistantOpen}
        lang={lang}
        leads={leads}
        onClose={() => setAssistantOpen(false)}
        onApplyLeadFilter={handleApplyAssistantFilter}
        onStartDiscoveryPreset={handleStartDiscoveryPreset}
        onNavigateIntelligence={() => {
          setSelectedLeadId(null);
          setActiveView('intelligence');
        }}
      />

      {/* Global Spotlight Command Palette */}
      <CommandPaletteModal
        open={commandOpen}
        lang={lang}
        theme={theme}
        leads={leads}
        onClose={() => setCommandOpen(false)}
        onNavigate={(view) => {
          setSelectedLeadId(null);
          setActiveView(view);
        }}
        onSelectLead={(lead) => setSelectedLeadId(lead.id)}
        onToggleTheme={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
        onToggleLang={() => void handleChangeLang(lang === 'ar' ? 'en' : 'ar')}
        onOpenAssistant={() => setAssistantOpen(true)}
        onQuickDiscoveryCairoDental={() => {
          setDiscoveryPreset({
            governorate: 'cairo',
            category: 'dental_clinics',
            websiteFilter: 'no_website',
          });
          setSelectedLeadId(null);
          setActiveView('discover');
        }}
      />
    </div>
  );

  return (
    <ErrorBoundary>
      <MotionConfig reducedMotion="user">
        {mapsApiKey ? (
          <APIProvider
            apiKey={mapsApiKey}
            language={lang}
            region="EG"
            libraries={['marker']}
          >
            {workspaceBody}
          </APIProvider>
        ) : (
          workspaceBody
        )}
      </MotionConfig>
    </ErrorBoundary>
  );
}
