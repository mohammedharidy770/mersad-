import { DEFAULT_BUSINESS_CATEGORIES } from '../data/egyptLocations.ts';
import type {
  OpportunityTier,
  ScoreBreakdown,
  VerificationStatus,
  WebsiteStatus,
} from '../types/mersad.ts';

const SOCIAL_DOMAINS = [
  'facebook.com',
  'fb.com',
  'instagram.com',
  'tiktok.com',
  'linkedin.com',
  'youtube.com',
  'twitter.com',
  'x.com',
  'wa.me',
  'linktr.ee',
];

export function normalizeBusinessName(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670]/g, '') // Strip Arabic diacritics
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function buildDedupeKey(input: {
  placeId?: string;
  name: string;
  governorate: string;
  city?: string;
}): string {
  if (input.placeId && input.placeId.trim().length > 3) {
    return `place:${input.placeId.trim()}`;
  }
  const normName = normalizeBusinessName(input.name);
  const normGov = normalizeBusinessName(input.governorate);
  const normCity = normalizeBusinessName(input.city || '');
  return `name:${normName}|gov:${normGov}|city:${normCity}`.slice(0, 230);
}

export function isSocialProfileUrl(url: string): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url.startsWith('http') ? url : `https://${url}`);
    const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
    return SOCIAL_DOMAINS.some((d) => host === d || host.endsWith(`.${d}`));
  } catch {
    return false;
  }
}

export function classifyWebsiteStatus(input: {
  websiteUrl: string;
  socialProfiles?: string[];
  verificationStatus: VerificationStatus;
}): WebsiteStatus {
  const url = (input.websiteUrl || '').trim();
  if (url) {
    if (isSocialProfileUrl(url)) {
      return 'social_only';
    }
    return input.verificationStatus === 'unverified' ? 'needs_check' : 'verified_website';
  }
  if (input.socialProfiles && input.socialProfiles.length > 0) {
    return 'social_only';
  }
  // Never treat missing information as absolute proof of no website if unverified
  return input.verificationStatus === 'unverified' ? 'needs_check' : 'no_website';
}

export interface ScoringInput {
  category: string;
  websiteUrl: string;
  websiteStatus: WebsiteStatus;
  socialProfiles: string[];
  phone: string;
  email: string;
  address: string;
  lat: number | null;
  lng: number | null;
  rating: number | null;
  userRatingCount: number | null;
  verificationStatus: VerificationStatus;
  manualOverrideScore?: number;
  overrideNote?: string;
}

export function computeOpportunityScore(input: ScoringInput): {
  score: number;
  tier: OpportunityTier;
  breakdown: ScoreBreakdown;
} {
  const reasons: string[] = [];

  // 1. Website availability (0 - 25 points)
  let websiteAvailability = 0;
  if (input.websiteStatus === 'no_website') {
    websiteAvailability = 25;
    reasons.push('لا يوجد موقع إلكتروني ظاهر للنشاط رغم توفر بيانات موثقة — فرصة مباشرة لإنشاء موقع (+25)');
  } else if (input.websiteStatus === 'social_only') {
    websiteAvailability = 22;
    reasons.push('يعتمد النشاط على صفحات التواصل الاجتماعي فقط بدون موقع رسمي مستقل (+22)');
  } else if (input.websiteStatus === 'needs_check') {
    websiteAvailability = 16;
    reasons.push('حالة الموقع الإلكتروني تحتاج إلى تحقق إضافي (+16)');
  } else {
    websiteAvailability = 8;
    reasons.push('يمتلك موقعًا إلكترونيًا حاليًا؛ الفرصة تتركز في التطوير وتحسين التجربة (+8)');
  }

  // 2. Website quality / signal (0 - 15 points)
  let websiteQuality = 0;
  if (!input.websiteUrl) {
    websiteQuality = 14;
    reasons.push('غياب واجهة ويب حديثة يرفع أولوية بناء حضور رقمي متكامل (+14)');
  } else if (!input.websiteUrl.toLowerCase().startsWith('https://')) {
    websiteQuality = 12;
    reasons.push('الموقع الحالي لا يعتمد HTTPS قياسيًا مما يشير لحاجة تحديث تقني (+12)');
  } else if (isSocialProfileUrl(input.websiteUrl)) {
    websiteQuality = 13;
    reasons.push('الرابط المسجل يحيل لمنصة تواصل اجتماعي بدل نطاق خاص (+13)');
  } else {
    websiteQuality = 6;
    reasons.push('نطاق ويب HTTPS قائم ويمكن مراجعته لتحسين الأداء والتحويل (+6)');
  }

  // 3. Digital presence & customer activity (0 - 15 points)
  let digitalPresence = 4;
  const reviews = input.userRatingCount ?? 0;
  const rating = input.rating ?? 0;
  if (reviews >= 50 && rating >= 4.0) {
    digitalPresence = 15;
    reasons.push(`نشاط عملاء قوي (${reviews} تقييم، متوسط ${rating}) يدل على قدرة استثمارية (+15)`);
  } else if (reviews >= 15 || input.socialProfiles.length > 0) {
    digitalPresence = 11;
    reasons.push('يوجد تفاعل رقمي أو حضور اجتماعي قابل للتحويل إلى زيارات موقع (+11)');
  } else if (reviews > 0) {
    digitalPresence = 7;
    reasons.push('حضور رقمي محدود مع تقييمات أولية (+7)');
  } else {
    reasons.push('بيانات التفاعل الرقمي محدودة في المصدر (+4)');
  }

  // 4. Business category relevance (0 - 15 points)
  const matchedCategory = DEFAULT_BUSINESS_CATEGORIES.find(
    (c) =>
      c.id === input.category ||
      c.nameAr === input.category ||
      c.nameEn.toLowerCase() === input.category.toLowerCase()
  );
  const businessRelevance = matchedCategory ? matchedCategory.relevancePoints : 10;
  reasons.push(`ملاءمة القطاع التجاري (${matchedCategory ? matchedCategory.nameAr : input.category}) لخدمات تصميم وتطوير المواقع (+${businessRelevance})`);

  // 5. Web development service suitability (0 - 10 points)
  let webDevSuitability = 6;
  if (input.phone && input.address) {
    webDevSuitability = 10;
    reasons.push('توفر مقر فعلي وهاتف تواصل يدعم جاهزية العمل لطلب موقع وحجوزات (+10)');
  } else if (input.phone || input.address) {
    webDevSuitability = 8;
    reasons.push('بيانات التشغيل المحلية متوفرة جزئيًا (+8)');
  }

  // 6. Data completeness (0 - 10 points)
  let dataCompleteness = 0;
  if (input.phone) dataCompleteness += 3;
  if (input.address) dataCompleteness += 3;
  if (input.lat !== null && input.lng !== null) dataCompleteness += 2;
  if (input.email || input.socialProfiles.length > 0) dataCompleteness += 2;
  reasons.push(`اكتمال البيانات التعريفية والجغرافية للنشاط (+${dataCompleteness}/10)`);

  // 7. Verification confidence (0 - 10 points)
  let verificationConfidence = 4;
  if (input.verificationStatus === 'verified') {
    verificationConfidence = 10;
    reasons.push('بيانات موثقة من مصدر رسمي مباشر (+10)');
  } else if (input.verificationStatus === 'partially_verified') {
    verificationConfidence = 7;
    reasons.push('بيانات موثقة جزئيًا وتحتاج مراجعة إضافية (+7)');
  } else {
    reasons.push('البيانات غير موثقة بالكامل بعد (+4)');
  }

  const computedSum = Math.min(
    100,
    Math.max(
      0,
      websiteAvailability +
        websiteQuality +
        digitalPresence +
        businessRelevance +
        webDevSuitability +
        dataCompleteness +
        verificationConfidence
    )
  );

  const manualOverride = typeof input.manualOverrideScore === 'number';
  const finalScore = manualOverride
    ? Math.min(100, Math.max(0, Math.round(input.manualOverrideScore!)))
    : computedSum;

  let tier: OpportunityTier;
  if (input.verificationStatus === 'unverified' && !manualOverride) {
    tier = 'Needs verification';
  } else if (finalScore >= 75) {
    tier = 'High potential';
  } else if (finalScore >= 50) {
    tier = 'Medium potential';
  } else {
    tier = 'Low potential';
  }

  return {
    score: finalScore,
    tier,
    breakdown: {
      websiteAvailability,
      websiteQuality,
      digitalPresence,
      businessRelevance,
      webDevSuitability,
      dataCompleteness,
      verificationConfidence,
      reasons: reasons.slice(0, 12),
      manualOverride,
      overrideNote: input.overrideNote || '',
    },
  };
}
