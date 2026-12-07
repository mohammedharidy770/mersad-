import { Type } from '@google/genai';
import type {
  AssistantActionPlan,
  BusinessLead,
  Language,
  LeadAiAnalysis,
} from '../../src/types/mersad.ts';
import { getGeminiClient } from './geminiClient.ts';

export async function analyzeLeadWithGemini(
  lead: BusinessLead,
  lang: Language
): Promise<LeadAiAnalysis> {
  const ai = getGeminiClient();

  const languageDirective =
    lang === 'ar'
      ? 'Write all text values in clear, professional Arabic suitable for an Egyptian digital agency consultant.'
      : 'Write all text values in clear, professional English suitable for a digital agency consultant.';

  const prompt = `Analyze the following Egyptian business lead record for web development and website design opportunity intelligence.

RECORD DATA:
- Name: ${lead.name}
- Category: ${lead.category}
- Location: ${[lead.district, lead.city, lead.governorate, 'Egypt'].filter(Boolean).join(', ')}
- Address: ${lead.address || 'Not provided'}
- Phone: ${lead.phone || 'Not provided'}
- Email: ${lead.email || 'Not provided'}
- Website URL: ${lead.websiteUrl || 'Not identified'}
- Website Status: ${lead.websiteStatus}
- Social Profiles: ${lead.socialProfiles.length ? lead.socialProfiles.join(', ') : 'None recorded'}
- Source Provider: ${lead.sourceProvider}
- Source URL: ${lead.sourceUrl || 'Not provided'}
- Rating: ${lead.rating !== null ? `${lead.rating}/5 (${lead.userRatingCount ?? 0} reviews)` : 'Not available'}
- Verification Status: ${lead.verificationStatus}
- Current Explainable Score: ${lead.opportunityScore}/100 (${lead.opportunityTier})

STRICT EPISTEMIC RULES:
1. NEVER treat missing fields (such as an empty websiteUrl) as proof that the business definitely has no website; treat missing fields as "not identified in available sources / needs verification" unless verified.
2. Strictly separate:
   - verifiedFacts: facts directly present in the record above.
   - aiObservations: analytical inferences drawn from the record and Egyptian market context.
   - unverifiedAssumptions: hypotheses that require manual verification before outreach.
3. Answer all 8 intelligence questions in the structured JSON output.
4. ${languageDirective}`;

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: prompt,
    config: {
      systemInstruction:
        'You are MERSAD Lead Intelligence Engine. Provide structured, honest, factual analysis of Egyptian business opportunities without fabricating missing facts.',
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          businessSummary: {
            type: Type.STRING,
            description: '1. What does this business do?',
          },
          websiteStatusAssessment: {
            type: Type.STRING,
            description: '2. Does it have an identifiable website based on current evidence?',
          },
          digitalPresenceAdequacy: {
            type: Type.STRING,
            description: '3. Is its existing digital presence adequate?',
          },
          recommendedServices: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: '4. What specific web development/design services might be relevant?',
          },
          opportunityExplanation: {
            type: Type.STRING,
            description: '5. What business opportunity may exist?',
          },
          whyWebsiteNeeded: {
            type: Type.STRING,
            description: '6. Why might this business need a website or upgrade?',
          },
          missingInformation: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: '7. What critical information is missing or needs manual check?',
          },
          confidenceLevel: {
            type: Type.STRING,
            enum: ['high', 'medium', 'low'],
            description: '8. How confident is this analysis based on available evidence?',
          },
          verifiedFacts: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
          aiObservations: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
          unverifiedAssumptions: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
        },
        required: [
          'businessSummary',
          'websiteStatusAssessment',
          'digitalPresenceAdequacy',
          'recommendedServices',
          'opportunityExplanation',
          'whyWebsiteNeeded',
          'missingInformation',
          'confidenceLevel',
          'verifiedFacts',
          'aiObservations',
          'unverifiedAssumptions',
        ],
      },
    },
  });

  const raw = (response.text || '{}').trim();
  const parsed = JSON.parse(raw) as Omit<LeadAiAnalysis, 'analyzedAt'>;

  return {
    businessSummary: String(parsed.businessSummary || '').slice(0, 1450),
    websiteStatusAssessment: String(parsed.websiteStatusAssessment || '').slice(0, 950),
    digitalPresenceAdequacy: String(parsed.digitalPresenceAdequacy || '').slice(0, 950),
    recommendedServices: Array.isArray(parsed.recommendedServices)
      ? parsed.recommendedServices.slice(0, 12).map((s) => String(s).slice(0, 130))
      : [],
    opportunityExplanation: String(parsed.opportunityExplanation || '').slice(0, 1450),
    whyWebsiteNeeded: String(parsed.whyWebsiteNeeded || '').slice(0, 1450),
    missingInformation: Array.isArray(parsed.missingInformation)
      ? parsed.missingInformation.slice(0, 12).map((s) => String(s).slice(0, 130))
      : [],
    confidenceLevel:
      parsed.confidenceLevel === 'high' ||
      parsed.confidenceLevel === 'medium' ||
      parsed.confidenceLevel === 'low'
        ? parsed.confidenceLevel
        : 'medium',
    verifiedFacts: Array.isArray(parsed.verifiedFacts)
      ? parsed.verifiedFacts.slice(0, 15).map((s) => String(s).slice(0, 130))
      : [],
    aiObservations: Array.isArray(parsed.aiObservations)
      ? parsed.aiObservations.slice(0, 15).map((s) => String(s).slice(0, 130))
      : [],
    unverifiedAssumptions: Array.isArray(parsed.unverifiedAssumptions)
      ? parsed.unverifiedAssumptions.slice(0, 15).map((s) => String(s).slice(0, 130))
      : [],
    analyzedAt: new Date().toISOString(),
  };
}

export async function interpretAssistantCommand(input: {
  message: string;
  lang: Language;
  statsSummary: {
    totalLeads: number;
    newLeads: number;
    unverifiedLeads: number;
    discoveredThisWeek: number;
    withoutWebsite: number;
  };
}): Promise<AssistantActionPlan> {
  const ai = getGeminiClient();

  const prompt = `User command: "${input.message}"
Preferred reply language: ${input.lang === 'ar' ? 'Arabic' : 'English'}
Current actual workspace stats:
- Total leads in database: ${input.statsSummary.totalLeads}
- New leads: ${input.statsSummary.newLeads}
- Unverified leads: ${input.statsSummary.unverifiedLeads}
- Discovered this week: ${input.statsSummary.discoveredThisWeek}
- Without identified website: ${input.statsSummary.withoutWebsite}

Map the command to ONE structured intent:
- "search_leads": user wants to discover/search new businesses in Egypt (e.g. "ابحث عن عيادات أسنان في القاهرة بدون مواقع إلكترونية").
- "filter_leads": user wants to view/filter existing leads in the database (e.g. "اعرض أفضل العملاء المحتملين في سوهاج", "اعرض الشركات التي تحتاج إلى تحسين مواقعها", "اعرض العملاء الذين لم يتم التحقق من بياناتهم").
- "analyze_new_leads": user wants to run Gemini analysis on unanalyzed/new leads (requiresConfirmation: true).
- "get_stats": user is asking a quantitative question about current database counts (e.g. "كم عميلًا تم اكتشافه هذا الأسبوع؟"). Answer using ONLY the exact numbers in statsSummary above!
- "help": general guidance about MERSAD.

Use Egyptian governorate Arabic names when extracting governorate (e.g., القاهرة، الجيزة، الإسكندرية، سوهاج، أسيوط، الدقهلية، الشرقية، المنيا، أسوان، الأقصر، البحر الأحمر، دمياط، بورسعيد، الإسماعيلية، السويس، إلخ).
Use category IDs when matching known categories: medical_clinics, dental_clinics, educational_centers, training_centers, restaurants_cafes, hotels_tourism, real_estate, engineering_offices, law_firms, factories_manufacturers, retail_stores, furniture_businesses, automotive_services, beauty_centers, gyms_sports, local_businesses.`;

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: prompt,
    config: {
      systemInstruction:
        'You are the internal MERSAD bilingual Arabic/English Business Intelligence Assistant. Translate natural language queries into structured database filters or discovery searches. Never fabricate lead records or statistics.',
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          intent: {
            type: Type.STRING,
            enum: ['search_leads', 'filter_leads', 'analyze_new_leads', 'get_stats', 'help'],
          },
          explanation: { type: Type.STRING },
          requiresConfirmation: { type: Type.BOOLEAN },
          confirmationPrompt: { type: Type.STRING },
          filters: {
            type: Type.OBJECT,
            properties: {
              governorate: { type: Type.STRING },
              city: { type: Type.STRING },
              category: { type: Type.STRING },
              websiteStatus: {
                type: Type.STRING,
                enum: ['all', 'verified_website', 'no_website', 'social_only', 'needs_check'],
              },
              verificationStatus: {
                type: Type.STRING,
                enum: ['all', 'verified', 'partially_verified', 'unverified'],
              },
              minScore: { type: Type.NUMBER },
              leadStatus: {
                type: Type.STRING,
                enum: [
                  'all',
                  'New',
                  'Under Review',
                  'Qualified',
                  'Not Suitable',
                  'Contacted Manually',
                  'Interested',
                  'Converted',
                  'Archived',
                ],
              },
              timeframeDays: { type: Type.NUMBER },
              keywords: { type: Type.STRING },
            },
          },
        },
        required: ['intent', 'explanation', 'requiresConfirmation', 'filters'],
      },
    },
  });

  const parsed = JSON.parse((response.text || '{}').trim()) as AssistantActionPlan;
  return {
    intent: parsed.intent || 'help',
    explanation: parsed.explanation || '',
    requiresConfirmation: Boolean(parsed.requiresConfirmation),
    confirmationPrompt: parsed.confirmationPrompt,
    filters: parsed.filters || {},
  };
}
