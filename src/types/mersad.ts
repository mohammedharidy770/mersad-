export type Language = 'ar' | 'en';

export type WebsiteStatus =
  | 'verified_website'
  | 'no_website'
  | 'social_only'
  | 'needs_check';

export type SourceProvider =
  | 'google_places'
  | 'gemini_web_discovery'
  | 'manual_entry'
  | 'csv_import';

export type VerificationStatus =
  | 'verified'
  | 'partially_verified'
  | 'unverified';

export type LeadStatus =
  | 'New'
  | 'Under Review'
  | 'Qualified'
  | 'Not Suitable'
  | 'Contacted Manually'
  | 'Interested'
  | 'Converted'
  | 'Archived';

export type OpportunityTier =
  | 'High potential'
  | 'Medium potential'
  | 'Low potential'
  | 'Needs verification';

export type DiscoveryJobStatus =
  | 'queued'
  | 'running'
  | 'paused'
  | 'completed'
  | 'cancelled'
  | 'failed';

export interface ScoreBreakdown {
  websiteAvailability: number; // 0-25
  websiteQuality: number; // 0-15
  digitalPresence: number; // 0-15
  businessRelevance: number; // 0-15
  webDevSuitability: number; // 0-10
  dataCompleteness: number; // 0-10
  verificationConfidence: number; // 0-10
  reasons: string[];
  manualOverride: boolean;
  overrideNote: string;
}

export interface LeadAiAnalysis {
  businessSummary: string;
  websiteStatusAssessment: string;
  digitalPresenceAdequacy: string;
  recommendedServices: string[];
  opportunityExplanation: string;
  whyWebsiteNeeded: string;
  missingInformation: string[];
  confidenceLevel: 'high' | 'medium' | 'low';
  verifiedFacts: string[];
  aiObservations: string[];
  unverifiedAssumptions: string[];
  analyzedAt: string;
}

export interface BusinessLead {
  id: string;
  ownerId: string;
  dedupeKey: string;
  name: string;
  nameNormalized: string;
  category: string;
  governorate: string;
  city: string;
  district: string;
  address: string;
  lat: number | null;
  lng: number | null;
  phone: string;
  email: string;
  websiteUrl: string;
  websiteStatus: WebsiteStatus;
  socialProfiles: string[];
  sourceProvider: SourceProvider;
  sourceUrl: string;
  placeId: string;
  rating: number | null;
  userRatingCount: number | null;
  verificationStatus: VerificationStatus;
  leadStatus: LeadStatus;
  opportunityScore: number;
  opportunityTier: OpportunityTier;
  scoreBreakdown: ScoreBreakdown;
  aiAnalysis: LeadAiAnalysis | null;
  tags: string[];
  isFavorite: boolean;
  discoveryJobId: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface DiscoveredBusinessCandidate {
  name: string;
  category: string;
  governorate: string;
  city: string;
  district: string;
  address: string;
  lat: number | null;
  lng: number | null;
  phone: string;
  email: string;
  websiteUrl: string;
  socialProfiles: string[];
  sourceProvider: 'google_places' | 'gemini_web_discovery';
  sourceUrl: string;
  placeId: string;
  rating: number | null;
  userRatingCount: number | null;
  verificationStatus: VerificationStatus;
}

export interface LeadNote {
  id: string;
  ownerId: string;
  businessId: string;
  content: string;
  createdAt?: unknown;
}

export interface LeadStatusHistory {
  id: string;
  ownerId: string;
  businessId: string;
  changeType: 'status' | 'score' | 'verification' | 'edit' | 'analysis';
  previousValue: string;
  newValue: string;
  reason: string;
  createdAt?: unknown;
}

export interface DiscoveryJob {
  id: string;
  ownerId: string;
  governorates: string[];
  cities: string[];
  district: string;
  categories: string[];
  keywords: string;
  websiteFilter: 'all' | 'no_website' | 'has_website';
  provider: 'google_places' | 'gemini_web_discovery';
  status: DiscoveryJobStatus;
  totalDiscovered: number;
  duplicatesSkipped: number;
  newAdded: number;
  batchesCompleted: number;
  totalBatches: number;
  errorMessage: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AuditLog {
  id: string;
  ownerId: string;
  action: string;
  targetType: string;
  targetId: string;
  summary: string;
  createdAt?: unknown;
}

export interface UserProfile {
  uid: string;
  displayName: string;
  preferredLang: Language;
  customCategories: string[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface IntegrationStatusItem {
  id: 'gemini' | 'firebase' | 'google_maps' | 'google_places' | 'custom_search' | 'github';
  nameAr: string;
  nameEn: string;
  connected: boolean;
  configured: boolean;
  statusLabelAr: string;
  statusLabelEn: string;
  descriptionAr: string;
  descriptionEn: string;
  requiredConfig: string[];
  lastTestedAt: string | null;
  lastTestSuccess: boolean | null;
  details: string;
}

export interface AssistantActionPlan {
  intent:
    | 'search_leads'
    | 'filter_leads'
    | 'analyze_new_leads'
    | 'get_stats'
    | 'help';
  explanation: string;
  requiresConfirmation: boolean;
  confirmationPrompt?: string;
  filters: {
    governorate?: string;
    city?: string;
    category?: string;
    websiteStatus?: WebsiteStatus | 'all';
    verificationStatus?: VerificationStatus | 'all';
    minScore?: number;
    leadStatus?: LeadStatus | 'all';
    timeframeDays?: number;
    keywords?: string;
  };
}

export type AppView =
  | 'overview'
  | 'discover'
  | 'leads'
  | 'intelligence'
  | 'map'
  | 'history'
  | 'reports'
  | 'settings';
