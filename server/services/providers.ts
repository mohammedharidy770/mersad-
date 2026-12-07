import {
  DEFAULT_BUSINESS_CATEGORIES,
  EGYPT_GOVERNORATES,
} from '../../src/data/egyptLocations.ts';
import type { DiscoveredBusinessCandidate, Language } from '../../src/types/mersad.ts';
import { getGeminiClient, isGeminiConfigured } from './geminiClient.ts';

export interface DiscoverySearchRequest {
  governorate: string;
  city: string;
  district?: string;
  category: string;
  keywords?: string;
  websiteFilter: 'all' | 'no_website' | 'has_website';
  maxResults: number;
  provider: 'google_places' | 'gemini_web_discovery';
  lang: Language;
  pageToken?: string;
}

export interface DiscoverySearchResponse {
  candidates: DiscoveredBusinessCandidate[];
  nextPageToken?: string;
  provider: 'google_places' | 'gemini_web_discovery';
  sourceNote: string;
  quotaExceeded?: boolean;
}

function getPlacesApiKey(): string {
  return (
    process.env.VITE_GOOGLE_MAPS_API_KEY?.trim() ||
    process.env.GOOGLE_MAPS_API_KEY?.trim() ||
    ''
  );
}

export function isPlacesConfigured(): boolean {
  return Boolean(getPlacesApiKey());
}

export function isCustomSearchConfigured(): boolean {
  return Boolean(
    process.env.GOOGLE_CUSTOM_SEARCH_API_KEY?.trim() &&
      process.env.GOOGLE_CUSTOM_SEARCH_CX?.trim()
  );
}

function resolveGovNames(govInput: string) {
  const found = EGYPT_GOVERNORATES.find(
    (g) => g.id === govInput || g.nameAr === govInput || g.nameEn.toLowerCase() === govInput.toLowerCase()
  );
  return {
    nameAr: found?.nameAr || govInput,
    nameEn: found?.nameEn || govInput,
  };
}

function resolveCategoryTerms(catInput: string) {
  const found = DEFAULT_BUSINESS_CATEGORIES.find(
    (c) => c.id === catInput || c.nameAr === catInput || c.nameEn.toLowerCase() === catInput.toLowerCase()
  );
  return {
    nameAr: found?.nameAr || catInput,
    nameEn: found?.nameEn || catInput,
    searchTermEn: found?.searchTermEn || catInput,
    searchTermAr: found?.searchTermAr || catInput,
  };
}

interface PlacesNewApiItem {
  id?: string;
  displayName?: { text?: string; languageCode?: string };
  formattedAddress?: string;
  shortFormattedAddress?: string;
  location?: { latitude?: number; longitude?: number };
  nationalPhoneNumber?: string;
  internationalPhoneNumber?: string;
  websiteUri?: string;
  googleMapsUri?: string;
  primaryTypeDisplayName?: { text?: string };
  rating?: number;
  userRatingCount?: number;
  businessStatus?: string;
}

export async function searchGooglePlaces(
  req: DiscoverySearchRequest
): Promise<DiscoverySearchResponse> {
  const apiKey = getPlacesApiKey();
  if (!apiKey) {
    throw new Error('Google Places API key is not configured.');
  }

  const gov = resolveGovNames(req.governorate);
  const cat = resolveCategoryTerms(req.category);
  const cityPart = req.city ? `${req.city}, ` : '';
  const districtPart = req.district ? `${req.district}, ` : '';
  const keywordPart = req.keywords?.trim() ? `${req.keywords.trim()} ` : '';

  const textQuery =
    req.lang === 'ar'
      ? `${cat.searchTermAr} ${keywordPart}في ${districtPart}${cityPart}${gov.nameAr} مصر`.trim()
      : `${cat.searchTermEn} ${keywordPart}in ${districtPart}${cityPart}${gov.nameEn}, Egypt`.trim();

  const endpoint = 'https://places.googleapis.com/v1/places:searchText';
  const fieldMask = [
    'places.id',
    'places.displayName',
    'places.formattedAddress',
    'places.shortFormattedAddress',
    'places.location',
    'places.nationalPhoneNumber',
    'places.internationalPhoneNumber',
    'places.websiteUri',
    'places.googleMapsUri',
    'places.primaryTypeDisplayName',
    'places.rating',
    'places.userRatingCount',
    'places.businessStatus',
    'nextPageToken',
  ].join(',');

  const desiredTotal = Math.min(40, Math.max(1, req.maxResults || 20));
  const collected: PlacesNewApiItem[] = [];
  let currentToken: string | undefined = req.pageToken;
  let pagesFetched = 0;

  while (collected.length < desiredTotal && pagesFetched < 2) {
    const pageSize = Math.min(20, desiredTotal - collected.length);
    const body: Record<string, unknown> = {
      textQuery,
      languageCode: req.lang === 'ar' ? 'ar' : 'en',
      regionCode: 'EG',
      pageSize,
    };
    if (currentToken) {
      body.pageToken = currentToken;
    }

    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Goog-Api-Key': apiKey,
        'X-Goog-FieldMask': fieldMask,
        'X-Goog-Maps-Solution-ID': 'gmp_mcp_codeassist_v1_aistudio',
      },
      body: JSON.stringify(body),
    });

    if (!response.ok) {
      const errText = await response.text();
      if (response.status === 429) {
        const err = new Error('Google Places API quota reached (429 RESOURCE_EXHAUSTED).');
        (err as Error & { statusCode?: number; quotaExceeded?: boolean }).statusCode = 429;
        (err as Error & { statusCode?: number; quotaExceeded?: boolean }).quotaExceeded = true;
        throw err;
      }
      if (response.status === 403 || response.status === 400) {
        const err = new Error(`Google Places API error (${response.status}): ${errText.slice(0, 200)}`);
        (err as Error & { statusCode?: number }).statusCode = response.status;
        throw err;
      }
      throw new Error(`Google Places API returned HTTP ${response.status}`);
    }

    const data = (await response.json()) as {
      places?: PlacesNewApiItem[];
      nextPageToken?: string;
    };

    const batch = Array.isArray(data.places) ? data.places : [];
    collected.push(...batch);
    currentToken = data.nextPageToken;
    pagesFetched += 1;

    if (!currentToken || batch.length === 0) {
      break;
    }
  }

  let candidates: DiscoveredBusinessCandidate[] = collected
    .filter((p) => p.displayName?.text && p.businessStatus !== 'CLOSED_PERMANENTLY')
    .map((p) => {
      const websiteUrl = (p.websiteUri || '').trim();
      const socialProfiles: string[] = [];
      if (
        websiteUrl &&
        /facebook\.com|instagram\.com|tiktok\.com|linkedin\.com|wa\.me/i.test(websiteUrl)
      ) {
        socialProfiles.push(websiteUrl);
      }

      return {
        name: p.displayName!.text!.trim(),
        category: req.category,
        governorate: gov.nameAr,
        city: req.city || gov.nameAr,
        district: req.district || '',
        address: (p.formattedAddress || p.shortFormattedAddress || '').trim(),
        lat: typeof p.location?.latitude === 'number' ? p.location.latitude : null,
        lng: typeof p.location?.longitude === 'number' ? p.location.longitude : null,
        phone: (p.internationalPhoneNumber || p.nationalPhoneNumber || '').trim(),
        email: '',
        websiteUrl,
        socialProfiles,
        sourceProvider: 'google_places',
        sourceUrl: (p.googleMapsUri || '').trim(),
        placeId: (p.id || '').trim(),
        rating: typeof p.rating === 'number' ? p.rating : null,
        userRatingCount: typeof p.userRatingCount === 'number' ? p.userRatingCount : null,
        verificationStatus: 'verified',
      };
    });

  if (req.websiteFilter === 'no_website') {
    candidates = candidates.filter(
      (c) => !c.websiteUrl || c.socialProfiles.length > 0
    );
  } else if (req.websiteFilter === 'has_website') {
    candidates = candidates.filter(
      (c) => Boolean(c.websiteUrl) && c.socialProfiles.length === 0
    );
  }

  return {
    candidates,
    nextPageToken: currentToken,
    provider: 'google_places',
    sourceNote: `Places API (New) · ${textQuery}`,
  };
}

export async function searchGeminiWebDiscovery(
  req: DiscoverySearchRequest
): Promise<DiscoverySearchResponse> {
  if (!isGeminiConfigured()) {
    throw new Error('GEMINI_API_KEY is not configured.');
  }

  const ai = getGeminiClient();
  const gov = resolveGovNames(req.governorate);
  const cat = resolveCategoryTerms(req.category);
  const maxItems = Math.min(15, Math.max(3, req.maxResults || 10));

  const locationStr = [req.district, req.city, gov.nameAr, 'مصر']
    .filter(Boolean)
    .join('، ');

  const prompt = `Search the live web using Google Search for real, currently operating Egyptian businesses matching:
- Category: ${cat.nameAr} (${cat.nameEn})
- Location: ${locationStr} (${gov.nameEn}, Egypt)
- Custom keywords: ${req.keywords?.trim() || 'none'}
- Maximum items to return: ${maxItems}

CRITICAL ACCURACY RULES:
1. Return ONLY real businesses explicitly observed in the Google Search results.
2. NEVER invent businesses, phone numbers, websites, emails, or coordinates.
3. Every entry MUST include the actual public web URL (sourceUrl) from the search results where the business was found.
4. Do NOT output latitude or longitude coordinates (leave coordinates absent).
5. Output ONLY a valid JSON array (no markdown fences) where each element has:
{
  "name": string,
  "address": string,
  "city": string,
  "district": string,
  "phone": string (empty string if not found in search),
  "websiteUrl": string (official website URL if found, else empty string),
  "socialProfiles": string[] (Facebook/Instagram/LinkedIn URLs if found, else []),
  "sourceUrl": string (verifiable web page URL from search results)
}`;

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: prompt,
    config: {
      tools: [{ googleSearch: {} }],
      systemInstruction:
        'You are a factual Egyptian business data extractor. Only return verifiable public business listings discovered via Google Search grounding. Never fabricate any business or URL.',
    },
  });

  const groundingChunks =
    response.candidates?.[0]?.groundingMetadata?.groundingChunks || [];
  const groundedUris = groundingChunks
    .map((chunk) => chunk.web?.uri)
    .filter((u): u is string => typeof u === 'string' && u.startsWith('http'));

  const rawText = (response.text || '[]').trim();
  const jsonMatch = rawText.match(/\[[\s\S]*\]/);
  let parsed: Array<Record<string, unknown>> = [];
  if (jsonMatch) {
    try {
      const candidateArr = JSON.parse(jsonMatch[0]);
      if (Array.isArray(candidateArr)) {
        parsed = candidateArr;
      }
    } catch {
      parsed = [];
    }
  }

  let candidates: DiscoveredBusinessCandidate[] = parsed
    .filter((item) => typeof item.name === 'string' && item.name.trim().length > 1)
    .map((item, idx) => {
      const sourceUrlCandidate =
        typeof item.sourceUrl === 'string' && item.sourceUrl.startsWith('http')
          ? item.sourceUrl.trim()
          : groundedUris[idx] || groundedUris[0] || '';

      const websiteUrl =
        typeof item.websiteUrl === 'string' && item.websiteUrl.startsWith('http')
          ? item.websiteUrl.trim()
          : '';

      const socials = Array.isArray(item.socialProfiles)
        ? item.socialProfiles.filter(
            (s): s is string => typeof s === 'string' && s.startsWith('http')
          )
        : [];

      return {
        name: String(item.name).trim(),
        category: req.category,
        governorate: gov.nameAr,
        city: typeof item.city === 'string' && item.city.trim() ? item.city.trim() : req.city || gov.nameAr,
        district: typeof item.district === 'string' ? item.district.trim() : req.district || '',
        address: typeof item.address === 'string' ? item.address.trim() : '',
        lat: null, // Never invent coordinates when not returned by a geocoding/places source
        lng: null,
        phone: typeof item.phone === 'string' ? item.phone.trim() : '',
        email: '',
        websiteUrl,
        socialProfiles: socials.slice(0, 10),
        sourceProvider: 'gemini_web_discovery' as const,
        sourceUrl: sourceUrlCandidate,
        placeId: '',
        rating: null,
        userRatingCount: null,
        verificationStatus: sourceUrlCandidate
          ? ('partially_verified' as const)
          : ('unverified' as const),
      };
    })
    .filter((c) => Boolean(c.sourceUrl));

  if (req.websiteFilter === 'no_website') {
    candidates = candidates.filter((c) => !c.websiteUrl || c.socialProfiles.length > 0);
  } else if (req.websiteFilter === 'has_website') {
    candidates = candidates.filter((c) => Boolean(c.websiteUrl) && c.socialProfiles.length === 0);
  }

  return {
    candidates,
    provider: 'gemini_web_discovery',
    sourceNote: `Gemini Google Search Grounding · ${locationStr}`,
  };
}
