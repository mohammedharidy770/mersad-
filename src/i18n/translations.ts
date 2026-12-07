import type {
  LeadStatus,
  OpportunityTier,
  VerificationStatus,
  WebsiteStatus,
} from '../types/mersad.ts';

export const STATUS_LABELS: Record<LeadStatus, { ar: string; en: string }> = {
  New: { ar: 'جديد', en: 'New' },
  'Under Review': { ar: 'قيد المراجعة', en: 'Under Review' },
  Qualified: { ar: 'مؤهل', en: 'Qualified' },
  'Not Suitable': { ar: 'غير مناسب', en: 'Not Suitable' },
  'Contacted Manually': { ar: 'تم التواصل يدويًا', en: 'Contacted Manually' },
  Interested: { ar: 'مهتم', en: 'Interested' },
  Converted: { ar: 'تم التحويل', en: 'Converted' },
  Archived: { ar: 'مؤرشف', en: 'Archived' },
};

export const WEBSITE_STATUS_LABELS: Record<WebsiteStatus, { ar: string; en: string }> = {
  verified_website: { ar: 'موقع موثق', en: 'Has Website' },
  no_website: { ar: 'بدون موقع', en: 'No Website' },
  social_only: { ar: 'سوشيال فقط', en: 'Social Only' },
  needs_check: { ar: 'يحتاج فحص', en: 'Needs Check' },
};

export const VERIFICATION_LABELS: Record<VerificationStatus, { ar: string; en: string }> = {
  verified: { ar: 'موثق', en: 'Verified' },
  partially_verified: { ar: 'جزئي', en: 'Partial' },
  unverified: { ar: 'غير موثق', en: 'Unverified' },
};

export const TIER_LABELS: Record<OpportunityTier, { ar: string; en: string }> = {
  'High potential': { ar: 'عالية', en: 'High' },
  'Medium potential': { ar: 'متوسطة', en: 'Medium' },
  'Low potential': { ar: 'منخفضة', en: 'Low' },
  'Needs verification': { ar: 'فحص', en: 'Verify' },
};

export const COPY = {
  ar: {
    brand: 'مِرْصَاد',
    brandSub: 'MERSAD',
    nav: {
      overview: 'نظرة عامة',
      discover: 'الاكتشاف',
      leads: 'العملاء',
      intelligence: 'الذكاء',
      map: 'الخريطة',
      history: 'السجل',
      reports: 'التقارير',
      settings: 'الإعدادات',
    },
    topbar: {
      searchPlaceholder: 'ابحث بالاسم، المدينة، أو الهاتف...',
      signOut: 'خروج',
      assistantBtn: 'مساعد مِرْصَاد',
      addLeadBtn: 'إضافة عميل',
    },
    auth: {
      title: 'مِرْصَاد — رادار فرص الأعمال في مصر',
      subtitle: 'اكتشف الشركات التي تحتاج موقعًا إلكترونيًا عبر 27 محافظة بتحليل Gemini.',
      signInBtn: 'الدخول بحساب Google',
      signingIn: 'جارٍ التحقق...',
      scopeNote: 'للاكتشاف والتأهيل فقط — بدون إرسال رسائل آلي.',
    },
  },
  en: {
    brand: 'MERSAD',
    brandSub: 'مِرْصَاد',
    nav: {
      overview: 'Overview',
      discover: 'Discover',
      leads: 'Leads',
      intelligence: 'AI Intel',
      map: 'Map',
      history: 'History',
      reports: 'Reports',
      settings: 'Settings',
    },
    topbar: {
      searchPlaceholder: 'Search name, city, or phone...',
      signOut: 'Sign Out',
      assistantBtn: 'MERSAD AI',
      addLeadBtn: 'Add Lead',
    },
    auth: {
      title: 'MERSAD — Egypt Lead Radar',
      subtitle: 'Spot Egyptian businesses missing a website across 27 governorates with Gemini intel.',
      signInBtn: 'Sign in with Google',
      signingIn: 'Signing in...',
      scopeNote: 'Discovery & qualification only — zero automated outreach.',
    },
  },
} as const;
