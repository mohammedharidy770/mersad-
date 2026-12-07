import { describe, expect, it } from 'vitest';
import { EGYPT_GOVERNORATES } from '../data/egyptLocations.ts';
import {
  buildDedupeKey,
  classifyWebsiteStatus,
  computeOpportunityScore,
  normalizeBusinessName,
} from './scoring.ts';

describe('MERSAD Egypt Locations & Scoring Engine', () => {
  it('covers all 27 Egyptian governorates with valid coordinates', () => {
    expect(EGYPT_GOVERNORATES).toHaveLength(27);
    const ids = new Set(EGYPT_GOVERNORATES.map((g) => g.id));
    expect(ids.size).toBe(27);
    for (const gov of EGYPT_GOVERNORATES) {
      expect(gov.lat).toBeGreaterThan(22);
      expect(gov.lat).toBeLessThan(32);
      expect(gov.lng).toBeGreaterThan(25);
      expect(gov.lng).toBeLessThan(36);
      expect(gov.cities.length).toBeGreaterThan(0);
    }
  });

  it('normalizes Arabic business names consistently for duplicate detection', () => {
    expect(normalizeBusinessName('عيادة الأمل للأسنان')).toBe('عياده الامل للاسنان');
    expect(normalizeBusinessName('  عيادة   الأمل   للأسنان! ')).toBe('عياده الامل للاسنان');
  });

  it('prefers placeId in dedupe keys and falls back to normalized name + location', () => {
    expect(
      buildDedupeKey({
        placeId: 'ChIJ123456',
        name: 'Test Clinic',
        governorate: 'Cairo',
        city: 'Nasr City',
      })
    ).toBe('place:ChIJ123456');

    const k1 = buildDedupeKey({
      name: 'عيادة النور',
      governorate: 'القاهرة',
      city: 'مدينة نصر',
    });
    const k2 = buildDedupeKey({
      name: 'عياده النور',
      governorate: 'القاهره',
      city: 'مدينه نصر',
    });
    expect(k1).toBe(k2);
  });

  it('classifies website status honestly without assuming missing unverified data means no website', () => {
    expect(
      classifyWebsiteStatus({
        websiteUrl: 'https://www.facebook.com/dentalclinic',
        verificationStatus: 'verified',
      })
    ).toBe('social_only');

    expect(
      classifyWebsiteStatus({
        websiteUrl: '',
        verificationStatus: 'unverified',
      })
    ).toBe('needs_check');

    expect(
      classifyWebsiteStatus({
        websiteUrl: '',
        verificationStatus: 'verified',
      })
    ).toBe('no_website');
  });

  it('computes high potential score for verified business without website and respects manual override', () => {
    const result = computeOpportunityScore({
      category: 'dental_clinics',
      websiteUrl: '',
      websiteStatus: 'no_website',
      socialProfiles: [],
      phone: '+201001234567',
      email: '',
      address: '15 Abbas El Akkad, Nasr City',
      lat: 30.0561,
      lng: 31.3301,
      rating: 4.6,
      userRatingCount: 120,
      verificationStatus: 'verified',
    });

    expect(result.score).toBeGreaterThanOrEqual(75);
    expect(result.tier).toBe('High potential');
    expect(result.breakdown.reasons.length).toBeGreaterThan(3);

    const overridden = computeOpportunityScore({
      category: 'dental_clinics',
      websiteUrl: '',
      websiteStatus: 'no_website',
      socialProfiles: [],
      phone: '',
      email: '',
      address: '',
      lat: null,
      lng: null,
      rating: null,
      userRatingCount: null,
      verificationStatus: 'unverified',
      manualOverrideScore: 82,
      overrideNote: 'Confirmed high-priority lead manually',
    });
    expect(overridden.score).toBe(82);
    expect(overridden.tier).toBe('High potential');
    expect(overridden.breakdown.manualOverride).toBe(true);
  });
});
