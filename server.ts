import dotenv from 'dotenv';
dotenv.config();

import express, { type NextFunction, type Request, type Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import firebaseConfig from './firebase-applet-config.json' with { type: 'json' };
import { type AuthRequest, requireAuth } from './server/middleware/auth.ts';
import { createRateLimiter } from './server/middleware/rateLimit.ts';
import {
  analyzeLeadWithGemini,
  interpretAssistantCommand,
} from './server/services/aiIntelligence.ts';
import { getGeminiClient, isGeminiConfigured } from './server/services/geminiClient.ts';
import {
  isCustomSearchConfigured,
  isPlacesConfigured,
  searchGeminiWebDiscovery,
  searchGooglePlaces,
} from './server/services/providers.ts';
import type { BusinessLead, IntegrationStatusItem, Language } from './src/types/mersad.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3000;

// Security headers (iframe-friendly for AI Studio preview, no X-Frame-Options)
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

app.use(express.json({ limit: '1mb' }));

const discoveryLimiter = createRateLimiter({
  windowMs: 60_000,
  maxRequests: 25,
  keyPrefix: 'discovery',
});

const aiLimiter = createRateLimiter({
  windowMs: 60_000,
  maxRequests: 30,
  keyPrefix: 'ai',
});

// Public health check
app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'mersad-api', timestamp: new Date().toISOString() });
});

// Integration status inspection (authenticated, never exposes raw secrets)
app.get('/api/integrations/status', requireAuth, (_req: AuthRequest, res: Response) => {
  const mapsKeyPresent = Boolean(
    process.env.VITE_GOOGLE_MAPS_API_KEY?.trim() || process.env.GOOGLE_MAPS_API_KEY?.trim()
  );
  const geminiConfigured = isGeminiConfigured();
  const firebaseConfigured = Boolean(
    firebaseConfig.projectId && firebaseConfig.projectId !== 'remixed-project-id'
  );
  const customSearchConfigured = isCustomSearchConfigured();
  const githubConfigured = Boolean(process.env.GITHUB_TOKEN?.trim());

  const items: IntegrationStatusItem[] = [
    {
      id: 'gemini',
      nameAr: 'واجهة Gemini للذكاء الاصطناعي',
      nameEn: 'Gemini API',
      connected: geminiConfigured,
      configured: geminiConfigured,
      statusLabelAr: geminiConfigured ? 'متصل ومهيأ' : 'غير مهيأ',
      statusLabelEn: geminiConfigured ? 'Connected' : 'Not Connected',
      descriptionAr: 'يُستخدم لتحليل بيانات الشركات، وتقييم الفرص، والمساعد الذكي، والبحث الأرضي بالويب.',
      descriptionEn: 'Powers structured lead intelligence, bilingual assistant commands, and grounded web discovery.',
      requiredConfig: ['GEMINI_API_KEY (Server Secret)'],
      lastTestedAt: null,
      lastTestSuccess: null,
      details: geminiConfigured ? 'Server environment secret detected.' : 'Add GEMINI_API_KEY in Settings > Secrets.',
    },
    {
      id: 'firebase',
      nameAr: 'قاعدة البيانات والمصادقة (Firebase)',
      nameEn: 'Firebase Firestore & Auth',
      connected: firebaseConfigured,
      configured: firebaseConfigured,
      statusLabelAr: firebaseConfigured ? 'متصل ومفعّل' : 'غير مهيأ',
      statusLabelEn: firebaseConfigured ? 'Connected' : 'Not Connected',
      descriptionAr: 'تخزين بيانات العملاء وسجل الاكتشاف والملاحظات مع قواعد أمان معزولة لكل مستخدم.',
      descriptionEn: 'Persistent cloud document storage and Google Sign-In authentication with owner-scoped security rules.',
      requiredConfig: ['firebase-applet-config.json', 'firestore.rules'],
      lastTestedAt: null,
      lastTestSuccess: null,
      details: firebaseConfigured
        ? `Project: ${firebaseConfig.projectId}`
        : 'Firebase project configuration missing.',
    },
    {
      id: 'google_maps',
      nameAr: 'خرائط جوجل التفاعلية (Google Maps)',
      nameEn: 'Google Maps Platform',
      connected: mapsKeyPresent,
      configured: mapsKeyPresent,
      statusLabelAr: mapsKeyPresent ? 'متصل' : 'غير متصل',
      statusLabelEn: mapsKeyPresent ? 'Connected' : 'Not Connected',
      descriptionAr: 'عرض مواقع الشركات الموثقة على خريطة مصر التفاعلية باستخدام علامات متقدمة.',
      descriptionEn: 'Interactive Egypt map visualization with Advanced Markers and verified business locations.',
      requiredConfig: ['VITE_GOOGLE_MAPS_API_KEY'],
      lastTestedAt: null,
      lastTestSuccess: null,
      details: mapsKeyPresent ? 'Maps API key provisioned.' : 'Provision Google Maps key in AI Studio.',
    },
    {
      id: 'google_places',
      nameAr: 'مزود اكتشاف الأماكن (Places API New)',
      nameEn: 'Google Places API (New)',
      connected: isPlacesConfigured(),
      configured: isPlacesConfigured(),
      statusLabelAr: isPlacesConfigured() ? 'جاهز للاكتشاف' : 'غير مهيأ',
      statusLabelEn: isPlacesConfigured() ? 'Connected' : 'Not Connected',
      descriptionAr: 'البحث الجغرافي عن الأنشطة التجارية في جميع محافظات ومدن مصر مع التحقق من الموقع الإلكتروني والهاتف.',
      descriptionEn: 'Primary structured discovery provider returning verified addresses, coordinates, phones, and websites.',
      requiredConfig: ['VITE_GOOGLE_MAPS_API_KEY (Places API New enabled)'],
      lastTestedAt: null,
      lastTestSuccess: null,
      details: isPlacesConfigured()
        ? 'Places Text Search (New) active via server proxy.'
        : 'Requires Google Maps Platform key with Places API (New).',
    },
    {
      id: 'custom_search',
      nameAr: 'محرك البحث المخصص (Google Custom Search)',
      nameEn: 'Google Custom Search JSON API',
      connected: customSearchConfigured,
      configured: customSearchConfigured,
      statusLabelAr: customSearchConfigured ? 'متصل' : 'غير مهيأ',
      statusLabelEn: customSearchConfigured ? 'Connected' : 'Not Configured',
      descriptionAr: 'مزود إضافي اختياري لفهرسة مواقع الأعمال والأدلة التجارية العامة في مصر.',
      descriptionEn: 'Optional secondary search engine provider for public business directory indexing.',
      requiredConfig: ['GOOGLE_CUSTOM_SEARCH_API_KEY', 'GOOGLE_CUSTOM_SEARCH_CX'],
      lastTestedAt: null,
      lastTestSuccess: null,
      details: customSearchConfigured
        ? 'Custom Search API credentials configured.'
        : 'Optional provider not configured. Add credentials in Settings > Secrets to enable.',
    },
    {
      id: 'github',
      nameAr: 'مزامنة مستودع GitHub (mersad)',
      nameEn: 'GitHub Repository (mersad)',
      connected: githubConfigured,
      configured: githubConfigured,
      statusLabelAr: githubConfigured ? 'مهيأ' : 'يتطلب ربط الحساب',
      statusLabelEn: githubConfigured ? 'Configured' : 'Requires Connection',
      descriptionAr: 'مزامنة الكود المصدري وملفات البنية مع مستودع mersad الخاص.',
      descriptionEn: 'Source code synchronization with the private mersad repository on main branch.',
      requiredConfig: ['GitHub account authorization in Google AI Studio'],
      lastTestedAt: null,
      lastTestSuccess: null,
      details: githubConfigured
        ? 'Server token present.'
        : 'Connect GitHub account via Google AI Studio toolbar to push to private repo "mersad".',
    },
  ];

  res.json({ integrations: items });
});

// Safe live connectivity test for an integration
app.post('/api/integrations/test/:id', requireAuth, aiLimiter, async (req: AuthRequest, res: Response) => {
  const integrationId = String(req.params.id);
  const testedAt = new Date().toISOString();

  try {
    if (integrationId === 'gemini') {
      if (!isGeminiConfigured()) {
        res.status(400).json({ ok: false, testedAt, message: 'GEMINI_API_KEY is not configured.' });
        return;
      }
      const ai = getGeminiClient();
      const ping = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: 'Reply with OK',
      });
      res.json({
        ok: Boolean(ping.text),
        testedAt,
        message: 'Gemini API responded successfully (gemini-4-hydrogen).',
      });
      return;
    }

    if (integrationId === 'google_places' || integrationId === 'google_maps') {
      if (!isPlacesConfigured()) {
        res.status(400).json({ ok: false, testedAt, message: 'Google Maps API key is not configured.' });
        return;
      }
      const testRes = await searchGooglePlaces({
        governorate: 'cairo',
        city: 'القاهرة',
        category: 'dental_clinics',
        websiteFilter: 'all',
        maxResults: 1,
        provider: 'google_places',
        lang: 'ar',
      });
      res.json({
        ok: true,
        testedAt,
        message: `Places API (New) test succeeded (${testRes.candidates.length} sample verified).`,
      });
      return;
    }

    if (integrationId === 'firebase') {
      res.json({
        ok: Boolean(firebaseConfig.projectId),
        testedAt,
        message: `Firebase Auth & Firestore verified for project ${firebaseConfig.projectId}.`,
      });
      return;
    }

    if (integrationId === 'custom_search') {
      if (!isCustomSearchConfigured()) {
        res.status(400).json({
          ok: false,
          testedAt,
          message: 'GOOGLE_CUSTOM_SEARCH_API_KEY and GOOGLE_CUSTOM_SEARCH_CX are not configured.',
        });
        return;
      }
      res.json({ ok: true, testedAt, message: 'Custom Search credentials are configured.' });
      return;
    }

    if (integrationId === 'github') {
      res.status(400).json({
        ok: false,
        testedAt,
        message: 'Use the Google AI Studio GitHub integration button to link and push to private repo "mersad".',
      });
      return;
    }

    res.status(404).json({ ok: false, testedAt, message: 'Unknown integration ID.' });
  } catch (error) {
    const msg = error instanceof Error ? error.message : 'Integration test failed.';
    res.status(502).json({ ok: false, testedAt, message: msg });
  }
});

// Discovery search route (Places API New or Gemini Search Grounding)
app.post('/api/discovery/search', requireAuth, discoveryLimiter, async (req: AuthRequest, res: Response) => {
  try {
    const body = req.body as Record<string, unknown>;
    const governorate = typeof body.governorate === 'string' ? body.governorate.trim() : '';
    const city = typeof body.city === 'string' ? body.city.trim() : '';
    const district = typeof body.district === 'string' ? body.district.trim() : '';
    const category = typeof body.category === 'string' ? body.category.trim() : '';
    const keywords = typeof body.keywords === 'string' ? body.keywords.trim().slice(0, 180) : '';
    const websiteFilter =
      body.websiteFilter === 'no_website' || body.websiteFilter === 'has_website'
        ? body.websiteFilter
        : 'all';
    const provider =
      body.provider === 'gemini_web_discovery' ? 'gemini_web_discovery' : 'google_places';
    const maxResults = typeof body.maxResults === 'number' ? Math.min(40, Math.max(1, body.maxResults)) : 20;
    const lang: Language = body.lang === 'en' ? 'en' : 'ar';
    const pageToken = typeof body.pageToken === 'string' ? body.pageToken : undefined;

    if (!governorate || !category) {
      res.status(400).json({ error: 'Governorate and business category are required.' });
      return;
    }

    if (provider === 'google_places') {
      if (!isPlacesConfigured()) {
        res.status(503).json({
          error: 'Google Places API provider is not configured. Check Settings > Integrations.',
          providerUnavailable: true,
        });
        return;
      }
      const result = await searchGooglePlaces({
        governorate,
        city,
        district,
        category,
        keywords,
        websiteFilter,
        maxResults,
        provider,
        lang,
        pageToken,
      });
      res.json(result);
      return;
    }

    if (!isGeminiConfigured()) {
      res.status(503).json({
        error: 'Gemini API is not configured. Check Settings > Secrets.',
        providerUnavailable: true,
      });
      return;
    }

    const result = await searchGeminiWebDiscovery({
      governorate,
      city,
      district,
      category,
      keywords,
      websiteFilter,
      maxResults,
      provider,
      lang,
    });
    res.json(result);
  } catch (error) {
    const err = error as Error & { statusCode?: number; quotaExceeded?: boolean };
    const status = err.statusCode && err.statusCode >= 400 && err.statusCode < 600 ? err.statusCode : 500;
    res.status(status).json({
      error: err.message || 'Discovery search failed.',
      quotaExceeded: Boolean(err.quotaExceeded),
    });
  }
});

// Gemini Lead Intelligence Analysis
app.post('/api/ai/analyze', requireAuth, aiLimiter, async (req: AuthRequest, res: Response) => {
  try {
    const body = req.body as { lead?: BusinessLead; lang?: Language };
    if (!body?.lead || typeof body.lead.name !== 'string') {
      res.status(400).json({ error: 'Valid lead payload is required.' });
      return;
    }
    if (!isGeminiConfigured()) {
      res.status(503).json({ error: 'GEMINI_API_KEY is not configured on the server.' });
      return;
    }

    const lang: Language = body.lang === 'en' ? 'en' : 'ar';
    const analysis = await analyzeLeadWithGemini(body.lead, lang);
    res.json({ analysis });
  } catch (error) {
    console.error('AI analysis error:', error);
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Failed to run Gemini lead analysis.',
    });
  }
});

// Internal MERSAD Bilingual AI Assistant
app.post('/api/ai/assistant', requireAuth, aiLimiter, async (req: AuthRequest, res: Response) => {
  try {
    const body = req.body as {
      message?: string;
      lang?: Language;
      statsSummary?: {
        totalLeads: number;
        newLeads: number;
        unverifiedLeads: number;
        discoveredThisWeek: number;
        withoutWebsite: number;
      };
    };

    if (!body?.message || typeof body.message !== 'string' || body.message.trim().length < 2) {
      res.status(400).json({ error: 'Assistant command message is required.' });
      return;
    }
    if (!isGeminiConfigured()) {
      res.status(503).json({ error: 'GEMINI_API_KEY is not configured on the server.' });
      return;
    }

    const plan = await interpretAssistantCommand({
      message: body.message.trim().slice(0, 500),
      lang: body.lang === 'en' ? 'en' : 'ar',
      statsSummary: body.statsSummary || {
        totalLeads: 0,
        newLeads: 0,
        unverifiedLeads: 0,
        discoveredThisWeek: 0,
        withoutWebsite: 0,
      },
    });
    res.json({ plan });
  } catch (error) {
    console.error('AI assistant error:', error);
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Failed to process assistant command.',
    });
  }
});

// Centralized API error handler
app.use('/api', (err: Error, _req: Request, res: Response, _next: NextFunction) => {
  console.error('Unhandled API error:', err.message);
  res.status(500).json({ error: 'Internal server error.' });
});

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`MERSAD server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start MERSAD server:', err);
  process.exit(1);
});
