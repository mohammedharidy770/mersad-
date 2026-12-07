import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { OperationType, db, handleFirestoreError } from '../lib/firebase.ts';
import {
  buildDedupeKey,
  classifyWebsiteStatus,
  computeOpportunityScore,
  normalizeBusinessName,
} from '../shared/scoring.ts';
import type {
  AuditLog,
  BusinessLead,
  DiscoveredBusinessCandidate,
  DiscoveryJob,
  DiscoveryJobStatus,
  Language,
  LeadAiAnalysis,
  LeadNote,
  LeadStatus,
  LeadStatusHistory,
  UserProfile,
  VerificationStatus,
} from '../types/mersad.ts';

function generateSafeId(prefix: string): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 16)
      : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
  return `${prefix}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
}

function clampStr(val: string | undefined | null, maxLen: number): string {
  return (val || '').trim().slice(0, maxLen);
}

function clampStrList(arr: string[] | undefined | null, maxItems: number, maxLen = 135): string[] {
  if (!Array.isArray(arr)) return [];
  return arr
    .map((s) => String(s || '').trim().slice(0, maxLen))
    .filter(Boolean)
    .slice(0, maxItems);
}

export async function ensureUserProfile(user: User, preferredLang: Language = 'ar'): Promise<UserProfile> {
  const userPath = `users/${user.uid}`;
  const privatePath = `users/${user.uid}/private/info`;
  try {
    const userRef = doc(db, 'users', user.uid);
    const snap = await getDoc(userRef);

    const privateRef = doc(db, 'users', user.uid, 'private', 'info');
    const privateSnap = await getDoc(privateRef);
    const safeEmail = clampStr(user.email || 'operator@mersad.app', 175);

    if (!privateSnap.exists()) {
      await setDoc(privateRef, {
        uid: user.uid,
        email: safeEmail,
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(privateRef, {
        email: safeEmail,
        updatedAt: serverTimestamp(),
      });
    }

    if (!snap.exists()) {
      const profilePayload = {
        uid: user.uid,
        displayName: clampStr(user.displayName || user.email?.split('@')[0] || 'MERSAD Operator', 115),
        preferredLang,
        customCategories: [] as string[],
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      await setDoc(userRef, profilePayload);
      return {
        uid: user.uid,
        displayName: profilePayload.displayName,
        preferredLang: profilePayload.preferredLang,
        customCategories: [],
      };
    }

    const data = snap.data() as UserProfile;
    return {
      uid: data.uid,
      displayName: data.displayName,
      preferredLang: data.preferredLang || preferredLang,
      customCategories: Array.isArray(data.customCategories) ? data.customCategories : [],
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `${userPath} | ${privatePath}`);
  }
}

export async function updateUserPreferences(
  uid: string,
  updates: { preferredLang?: Language; customCategories?: string[]; displayName?: string }
): Promise<void> {
  const path = `users/${uid}`;
  try {
    const ref = doc(db, 'users', uid);
    const snap = await getDoc(ref);
    if (!snap.exists()) return;
    const current = snap.data() as UserProfile;
    await updateDoc(ref, {
      displayName: clampStr(updates.displayName ?? current.displayName, 115),
      preferredLang: updates.preferredLang ?? current.preferredLang,
      customCategories: clampStrList(updates.customCategories ?? current.customCategories, 25),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fetchUserLeads(uid: string): Promise<BusinessLead[]> {
  const path = 'businesses';
  try {
    const q = query(collection(db, path), where('ownerId', '==', uid), limit(250));
    const snap = await getDocs(q);
    const items = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<BusinessLead, 'id'>) }));
    return items.sort((a, b) => b.opportunityScore - a.opportunityScore);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchDiscoveryJobs(uid: string): Promise<DiscoveryJob[]> {
  const path = 'discoveryJobs';
  try {
    const q = query(collection(db, path), where('ownerId', '==', uid), limit(60));
    const snap = await getDocs(q);
    const items = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<DiscoveryJob, 'id'>) }));
    return items.sort((a, b) => {
      const ta = (a.createdAt as { seconds?: number } | undefined)?.seconds || 0;
      const tb = (b.createdAt as { seconds?: number } | undefined)?.seconds || 0;
      return tb - ta;
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchAuditLogs(uid: string): Promise<AuditLog[]> {
  const path = 'auditLogs';
  try {
    const q = query(collection(db, path), where('ownerId', '==', uid), limit(80));
    const snap = await getDocs(q);
    const items = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AuditLog, 'id'>) }));
    return items.sort((a, b) => {
      const ta = (a.createdAt as { seconds?: number } | undefined)?.seconds || 0;
      const tb = (b.createdAt as { seconds?: number } | undefined)?.seconds || 0;
      return tb - ta;
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function recordAuditLog(
  uid: string,
  action: string,
  targetType: string,
  targetId: string,
  summary: string
): Promise<void> {
  const id = generateSafeId('log');
  const path = `auditLogs/${id}`;
  try {
    await setDoc(doc(db, 'auditLogs', id), {
      ownerId: uid,
      action: clampStr(action, 75),
      targetType: clampStr(targetType, 55),
      targetId: clampStr(targetId, 120),
      summary: clampStr(summary, 290),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function createDiscoveryJob(
  uid: string,
  input: {
    governorates: string[];
    cities: string[];
    district: string;
    categories: string[];
    keywords: string;
    websiteFilter: 'all' | 'no_website' | 'has_website';
    provider: 'google_places' | 'gemini_web_discovery';
    totalBatches: number;
  }
): Promise<string> {
  const id = generateSafeId('job');
  const path = `discoveryJobs/${id}`;
  try {
    await setDoc(doc(db, 'discoveryJobs', id), {
      ownerId: uid,
      governorates: clampStrList(input.governorates, 27),
      cities: clampStrList(input.cities, 40),
      district: clampStr(input.district, 95),
      categories: clampStrList(input.categories, 20),
      keywords: clampStr(input.keywords, 195),
      websiteFilter: input.websiteFilter,
      provider: input.provider,
      status: 'running',
      totalDiscovered: 0,
      duplicatesSkipped: 0,
      newAdded: 0,
      batchesCompleted: 0,
      totalBatches: Math.max(1, input.totalBatches),
      errorMessage: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateDiscoveryJob(
  jobId: string,
  updates: {
    status: DiscoveryJobStatus;
    totalDiscovered: number;
    duplicatesSkipped: number;
    newAdded: number;
    batchesCompleted: number;
    totalBatches: number;
    errorMessage: string;
  }
): Promise<void> {
  const path = `discoveryJobs/${jobId}`;
  try {
    await updateDoc(doc(db, 'discoveryJobs', jobId), {
      status: updates.status,
      totalDiscovered: Math.max(0, updates.totalDiscovered),
      duplicatesSkipped: Math.max(0, updates.duplicatesSkipped),
      newAdded: Math.max(0, updates.newAdded),
      batchesCompleted: Math.max(0, updates.batchesCompleted),
      totalBatches: Math.max(1, updates.totalBatches),
      errorMessage: clampStr(updates.errorMessage, 490),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function saveDiscoveredLeadsBatch(
  uid: string,
  jobId: string,
  candidates: DiscoveredBusinessCandidate[],
  existingDedupeKeys: Set<string>
): Promise<{ addedLeads: BusinessLead[]; duplicatesSkipped: number }> {
  const addedLeads: BusinessLead[] = [];
  let duplicatesSkipped = 0;

  for (const candidate of candidates) {
    const dedupeKey = buildDedupeKey({
      placeId: candidate.placeId,
      name: candidate.name,
      governorate: candidate.governorate,
      city: candidate.city,
    });

    if (existingDedupeKeys.has(dedupeKey)) {
      duplicatesSkipped += 1;
      continue;
    }

    existingDedupeKeys.add(dedupeKey);
    const id = generateSafeId('lead');
    const websiteUrl = clampStr(candidate.websiteUrl, 490);
    const socialProfiles = clampStrList(candidate.socialProfiles, 10, 135);
    const websiteStatus = classifyWebsiteStatus({
      websiteUrl,
      socialProfiles,
      verificationStatus: candidate.verificationStatus,
    });

    const scoring = computeOpportunityScore({
      category: candidate.category,
      websiteUrl,
      websiteStatus,
      socialProfiles,
      phone: clampStr(candidate.phone, 55),
      email: clampStr(candidate.email, 155),
      address: clampStr(candidate.address, 340),
      lat: candidate.lat,
      lng: candidate.lng,
      rating: candidate.rating,
      userRatingCount: candidate.userRatingCount,
      verificationStatus: candidate.verificationStatus,
    });

    const leadDoc = {
      ownerId: uid,
      dedupeKey: clampStr(dedupeKey, 235),
      name: clampStr(candidate.name, 195),
      nameNormalized: clampStr(normalizeBusinessName(candidate.name), 195) || 'business',
      category: clampStr(candidate.category, 95),
      governorate: clampStr(candidate.governorate, 55),
      city: clampStr(candidate.city, 95),
      district: clampStr(candidate.district, 95),
      address: clampStr(candidate.address, 340),
      lat: candidate.lat,
      lng: candidate.lng,
      phone: clampStr(candidate.phone, 55),
      email: clampStr(candidate.email, 155),
      websiteUrl,
      websiteStatus,
      socialProfiles,
      sourceProvider: candidate.sourceProvider,
      sourceUrl: clampStr(candidate.sourceUrl, 590),
      placeId: clampStr(candidate.placeId, 195),
      rating: candidate.rating,
      userRatingCount: candidate.userRatingCount,
      verificationStatus: candidate.verificationStatus,
      leadStatus: 'New' as LeadStatus,
      opportunityScore: scoring.score,
      opportunityTier: scoring.tier,
      scoreBreakdown: {
        ...scoring.breakdown,
        reasons: clampStrList(scoring.breakdown.reasons, 15, 135),
      },
      aiAnalysis: null,
      tags: [] as string[],
      isFavorite: false,
      discoveryJobId: clampStr(jobId, 120),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    try {
      await setDoc(doc(db, 'businesses', id), leadDoc);
      addedLeads.push({ id, ...leadDoc });
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `businesses/${id}`);
    }
  }

  return { addedLeads, duplicatesSkipped };
}

export async function createManualLead(
  uid: string,
  input: {
    name: string;
    category: string;
    governorate: string;
    city: string;
    district: string;
    address: string;
    phone: string;
    email: string;
    websiteUrl: string;
    sourceUrl: string;
    verificationStatus: VerificationStatus;
  }
): Promise<BusinessLead> {
  const id = generateSafeId('lead');
  const websiteUrl = clampStr(input.websiteUrl, 490);
  const websiteStatus = classifyWebsiteStatus({
    websiteUrl,
    socialProfiles: [],
    verificationStatus: input.verificationStatus,
  });
  const scoring = computeOpportunityScore({
    category: input.category,
    websiteUrl,
    websiteStatus,
    socialProfiles: [],
    phone: clampStr(input.phone, 55),
    email: clampStr(input.email, 155),
    address: clampStr(input.address, 340),
    lat: null,
    lng: null,
    rating: null,
    userRatingCount: null,
    verificationStatus: input.verificationStatus,
  });

  const leadDoc = {
    ownerId: uid,
    dedupeKey: clampStr(
      buildDedupeKey({ name: input.name, governorate: input.governorate, city: input.city }),
      235
    ),
    name: clampStr(input.name, 195),
    nameNormalized: clampStr(normalizeBusinessName(input.name), 195) || 'business',
    category: clampStr(input.category, 95),
    governorate: clampStr(input.governorate, 55),
    city: clampStr(input.city, 95),
    district: clampStr(input.district, 95),
    address: clampStr(input.address, 340),
    lat: null,
    lng: null,
    phone: clampStr(input.phone, 55),
    email: clampStr(input.email, 155),
    websiteUrl,
    websiteStatus,
    socialProfiles: [] as string[],
    sourceProvider: 'manual_entry' as const,
    sourceUrl: clampStr(input.sourceUrl, 590),
    placeId: '',
    rating: null,
    userRatingCount: null,
    verificationStatus: input.verificationStatus,
    leadStatus: 'New' as LeadStatus,
    opportunityScore: scoring.score,
    opportunityTier: scoring.tier,
    scoreBreakdown: {
      ...scoring.breakdown,
      reasons: clampStrList(scoring.breakdown.reasons, 15, 135),
    },
    aiAnalysis: null,
    tags: [] as string[],
    isFavorite: false,
    discoveryJobId: 'manual',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'businesses', id), leadDoc);
    await recordAuditLog(uid, 'create_manual_lead', 'business', id, `Created manual lead: ${leadDoc.name}`);
    return { id, ...leadDoc };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `businesses/${id}`);
  }
}

export async function updateLeadStatusAndVerification(
  uid: string,
  lead: BusinessLead,
  updates: { leadStatus: LeadStatus; verificationStatus: VerificationStatus; reason: string }
): Promise<void> {
  const path = `businesses/${lead.id}`;
  try {
    await updateDoc(doc(db, 'businesses', lead.id), {
      leadStatus: updates.leadStatus,
      verificationStatus: updates.verificationStatus,
      updatedAt: serverTimestamp(),
    });

    if (updates.leadStatus !== lead.leadStatus) {
      const hid = generateSafeId('hist');
      await setDoc(doc(db, 'businesses', lead.id, 'statusHistory', hid), {
        ownerId: uid,
        businessId: lead.id,
        changeType: 'status',
        previousValue: lead.leadStatus,
        newValue: updates.leadStatus,
        reason: clampStr(updates.reason || 'Manual status update', 490),
        createdAt: serverTimestamp(),
      });
    }
    if (updates.verificationStatus !== lead.verificationStatus) {
      const hid = generateSafeId('hist');
      await setDoc(doc(db, 'businesses', lead.id, 'statusHistory', hid), {
        ownerId: uid,
        businessId: lead.id,
        changeType: 'verification',
        previousValue: lead.verificationStatus,
        newValue: updates.verificationStatus,
        reason: clampStr(updates.reason || 'Verification status update', 490),
        createdAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateLeadFavoriteAndTags(
  leadId: string,
  isFavorite: boolean,
  tags: string[]
): Promise<void> {
  const path = `businesses/${leadId}`;
  try {
    await updateDoc(doc(db, 'businesses', leadId), {
      isFavorite,
      tags: clampStrList(tags, 15, 60),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateLeadManualScore(
  uid: string,
  lead: BusinessLead,
  newScore: number,
  overrideNote: string
): Promise<{ score: number; tier: BusinessLead['opportunityTier']; scoreBreakdown: BusinessLead['scoreBreakdown'] }> {
  const path = `businesses/${lead.id}`;
  const computed = computeOpportunityScore({
    category: lead.category,
    websiteUrl: lead.websiteUrl,
    websiteStatus: lead.websiteStatus,
    socialProfiles: lead.socialProfiles,
    phone: lead.phone,
    email: lead.email,
    address: lead.address,
    lat: lead.lat,
    lng: lead.lng,
    rating: lead.rating,
    userRatingCount: lead.userRatingCount,
    verificationStatus: lead.verificationStatus,
    manualOverrideScore: newScore,
    overrideNote: clampStr(overrideNote, 490),
  });
  const sanitizedBreakdown = {
    ...computed.breakdown,
    reasons: clampStrList(computed.breakdown.reasons, 15, 135),
  };

  try {
    await updateDoc(doc(db, 'businesses', lead.id), {
      opportunityScore: computed.score,
      opportunityTier: computed.tier,
      scoreBreakdown: sanitizedBreakdown,
      updatedAt: serverTimestamp(),
    });

    const hid = generateSafeId('hist');
    await setDoc(doc(db, 'businesses', lead.id, 'statusHistory', hid), {
      ownerId: uid,
      businessId: lead.id,
      changeType: 'score',
      previousValue: String(lead.opportunityScore),
      newValue: String(computed.score),
      reason: clampStr(overrideNote || 'Manual score adjustment', 490),
      createdAt: serverTimestamp(),
    });

    return { score: computed.score, tier: computed.tier, scoreBreakdown: sanitizedBreakdown };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function saveLeadAiAnalysis(
  uid: string,
  leadId: string,
  analysis: LeadAiAnalysis
): Promise<LeadAiAnalysis> {
  const path = `businesses/${leadId}`;
  const sanitized: LeadAiAnalysis = {
    businessSummary: clampStr(analysis.businessSummary, 1450),
    websiteStatusAssessment: clampStr(analysis.websiteStatusAssessment, 950),
    digitalPresenceAdequacy: clampStr(analysis.digitalPresenceAdequacy, 950),
    recommendedServices: clampStrList(analysis.recommendedServices, 12, 130),
    opportunityExplanation: clampStr(analysis.opportunityExplanation, 1450),
    whyWebsiteNeeded: clampStr(analysis.whyWebsiteNeeded, 1450),
    missingInformation: clampStrList(analysis.missingInformation, 12, 130),
    confidenceLevel: analysis.confidenceLevel,
    verifiedFacts: clampStrList(analysis.verifiedFacts, 15, 130),
    aiObservations: clampStrList(analysis.aiObservations, 15, 130),
    unverifiedAssumptions: clampStrList(analysis.unverifiedAssumptions, 15, 130),
    analyzedAt: clampStr(analysis.analyzedAt, 55),
  };

  try {
    await updateDoc(doc(db, 'businesses', leadId), {
      aiAnalysis: sanitized,
      updatedAt: serverTimestamp(),
    });

    const hid = generateSafeId('hist');
    await setDoc(doc(db, 'businesses', leadId, 'statusHistory', hid), {
      ownerId: uid,
      businessId: leadId,
      changeType: 'analysis',
      previousValue: 'none',
      newValue: sanitized.confidenceLevel,
      reason: 'Gemini Lead Intelligence analysis completed',
      createdAt: serverTimestamp(),
    });

    return sanitized;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateLeadDetails(
  uid: string,
  lead: BusinessLead,
  edits: {
    name: string;
    category: string;
    governorate: string;
    city: string;
    district: string;
    address: string;
    phone: string;
    email: string;
    websiteUrl: string;
    verificationStatus: VerificationStatus;
  }
): Promise<Partial<BusinessLead>> {
  const path = `businesses/${lead.id}`;
  const websiteUrl = clampStr(edits.websiteUrl, 490);
  const websiteStatus = classifyWebsiteStatus({
    websiteUrl,
    socialProfiles: lead.socialProfiles,
    verificationStatus: edits.verificationStatus,
  });
  const scoring = computeOpportunityScore({
    category: edits.category,
    websiteUrl,
    websiteStatus,
    socialProfiles: lead.socialProfiles,
    phone: clampStr(edits.phone, 55),
    email: clampStr(edits.email, 155),
    address: clampStr(edits.address, 340),
    lat: lead.lat,
    lng: lead.lng,
    rating: lead.rating,
    userRatingCount: lead.userRatingCount,
    verificationStatus: edits.verificationStatus,
    manualOverrideScore: lead.scoreBreakdown.manualOverride ? lead.opportunityScore : undefined,
    overrideNote: lead.scoreBreakdown.overrideNote,
  });

  const payload = {
    name: clampStr(edits.name, 195),
    nameNormalized: clampStr(normalizeBusinessName(edits.name), 195) || 'business',
    dedupeKey: clampStr(
      buildDedupeKey({
        placeId: lead.placeId,
        name: edits.name,
        governorate: edits.governorate,
        city: edits.city,
      }),
      235
    ),
    category: clampStr(edits.category, 95),
    governorate: clampStr(edits.governorate, 55),
    city: clampStr(edits.city, 95),
    district: clampStr(edits.district, 95),
    address: clampStr(edits.address, 340),
    lat: lead.lat,
    lng: lead.lng,
    phone: clampStr(edits.phone, 55),
    email: clampStr(edits.email, 155),
    websiteUrl,
    websiteStatus,
    socialProfiles: lead.socialProfiles,
    verificationStatus: edits.verificationStatus,
    opportunityScore: scoring.score,
    opportunityTier: scoring.tier,
    scoreBreakdown: {
      ...scoring.breakdown,
      reasons: clampStrList(scoring.breakdown.reasons, 15, 135),
    },
    updatedAt: serverTimestamp(),
  };

  try {
    await updateDoc(doc(db, 'businesses', lead.id), payload);
    const hid = generateSafeId('hist');
    await setDoc(doc(db, 'businesses', lead.id, 'statusHistory', hid), {
      ownerId: uid,
      businessId: lead.id,
      changeType: 'edit',
      previousValue: lead.name,
      newValue: payload.name,
      reason: 'Business record updated manually',
      createdAt: serverTimestamp(),
    });
    return payload;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteLeadRecord(uid: string, leadId: string, leadName: string): Promise<void> {
  const path = `businesses/${leadId}`;
  try {
    await deleteDoc(doc(db, 'businesses', leadId));
    await recordAuditLog(uid, 'delete_lead', 'business', leadId, `Deleted lead: ${leadName}`);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fetchLeadNotes(uid: string, businessId: string): Promise<LeadNote[]> {
  const path = `businesses/${businessId}/notes`;
  try {
    const q = query(
      collection(db, 'businesses', businessId, 'notes'),
      where('ownerId', '==', uid),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<LeadNote, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function addLeadNote(
  uid: string,
  businessId: string,
  content: string
): Promise<LeadNote> {
  const id = generateSafeId('note');
  const path = `businesses/${businessId}/notes/${id}`;
  const clean = clampStr(content, 1950);
  try {
    await setDoc(doc(db, 'businesses', businessId, 'notes', id), {
      ownerId: uid,
      businessId,
      content: clean,
      createdAt: serverTimestamp(),
    });
    return { id, ownerId: uid, businessId, content: clean };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteLeadNote(businessId: string, noteId: string): Promise<void> {
  const path = `businesses/${businessId}/notes/${noteId}`;
  try {
    await deleteDoc(doc(db, 'businesses', businessId, 'notes', noteId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fetchLeadHistory(
  uid: string,
  businessId: string
): Promise<LeadStatusHistory[]> {
  const path = `businesses/${businessId}/statusHistory`;
  try {
    const q = query(
      collection(db, 'businesses', businessId, 'statusHistory'),
      where('ownerId', '==', uid),
      limit(60)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<LeadStatusHistory, 'id'>),
    }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export function exportLeadsToCsv(leads: BusinessLead[], filename = 'mersad-leads.csv'): void {
  const headers = [
    'ID',
    'Name',
    'Category',
    'Governorate',
    'City',
    'District',
    'Address',
    'Phone',
    'Email',
    'Website URL',
    'Website Status',
    'Verification Status',
    'Lead Status',
    'Opportunity Score',
    'Opportunity Tier',
    'Source Provider',
    'Source URL',
    'Latitude',
    'Longitude',
  ];

  const escape = (val: unknown) => {
    const s = String(val ?? '').replace(/"/g, '""');
    return `"${s}"`;
  };

  const rows = leads.map((l) =>
    [
      l.id,
      l.name,
      l.category,
      l.governorate,
      l.city,
      l.district,
      l.address,
      l.phone,
      l.email,
      l.websiteUrl,
      l.websiteStatus,
      l.verificationStatus,
      l.leadStatus,
      l.opportunityScore,
      l.opportunityTier,
      l.sourceProvider,
      l.sourceUrl,
      l.lat ?? '',
      l.lng ?? '',
    ]
      .map(escape)
      .join(',')
  );

  const csvContent = '\uFEFF' + [headers.map(escape).join(','), ...rows].join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function exportLeadsToJson(leads: BusinessLead[], filename = 'mersad-leads.json'): void {
  const payload = {
    schema: 'mersad.lead-export.v1',
    exportedAt: new Date().toISOString(),
    count: leads.length,
    leads: leads.map((l) => ({
      id: l.id,
      name: l.name,
      category: l.category,
      governorate: l.governorate,
      city: l.city,
      district: l.district,
      address: l.address,
      phone: l.phone,
      email: l.email,
      websiteUrl: l.websiteUrl,
      websiteStatus: l.websiteStatus,
      socialProfiles: l.socialProfiles,
      verificationStatus: l.verificationStatus,
      leadStatus: l.leadStatus,
      opportunityScore: l.opportunityScore,
      opportunityTier: l.opportunityTier,
      scoreBreakdown: l.scoreBreakdown,
      aiAnalysis: l.aiAnalysis,
      tags: l.tags,
      sourceProvider: l.sourceProvider,
      sourceUrl: l.sourceUrl,
      coordinates: l.lat !== null && l.lng !== null ? { lat: l.lat, lng: l.lng } : null,
    })),
  };

  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: 'application/json;charset=utf-8;',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
