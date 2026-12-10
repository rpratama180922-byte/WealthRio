import { Router } from 'express';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import { z } from 'zod';
import { optionalAuth, type AuthRequest } from '../../middleware/auth.ts';
import { buildSystemAtlasSnapshot } from '../services/systemAtlasDiscovery.ts';
import {
  FALLBACK_GEMINI_MODEL,
  resolveGeminiPrimaryModel,
  resolveGeminiThinkingLevel,
} from '../services/geminiModel.ts';
import {
  AI_PROVIDER_PRESETS,
  loadAiConfig,
  type AiProviderId,
} from '../services/aiProviderService.ts';
import { getConfiguredGeminiApiKey } from './quant.ts';

export const architectureRouter = Router();

export type ArchitectureFocusArea =
  | 'FULL_SYSTEM'
  | 'PORTFOLIO_RISK'
  | 'RESEARCH_WORKBENCH'
  | 'QUANT_PHYSICS'
  | 'PHASE3_DECISION'
  | 'DATA_BACKUP_SECURITY';

interface FocusCatalogItem {
  id: ArchitectureFocusArea;
  title: string;
  subtitle: string;
  relatedRoute: string;
  relatedRouteLabel: string;
}

const FOCUS_CATALOG: FocusCatalogItem[] = [
  {
    id: 'FULL_SYSTEM',
    title: 'Ekosistem Menyeluruh Wealth Management',
    subtitle: 'Alur terpadu dari React Frontend, Express API Gateway, Python Quant Engine, Drizzle ORM, Cloud Firestore hingga Google Drive Backup',
    relatedRoute: '/system-atlas',
    relatedRouteLabel: 'Buka System Atlas',
  },
  {
    id: 'PORTFOLIO_RISK',
    title: 'Portofolio, Buku Besar, Simulasi dan Risiko',
    subtitle: 'Siklus transaksi BEI, rekonsiliasi Average Cost dan FIFO, valuasi XIRR dan TWR, simulasi Monte Carlo serta optimasi bobot efisien',
    relatedRoute: '/portfolio',
    relatedRouteLabel: 'Buka Portofolio',
  },
  {
    id: 'RESEARCH_WORKBENCH',
    title: 'Research Workbench 20 Submodul dan Valuasi',
    subtitle: 'Pipeline riset fundamental emiten BEI dari screener, three-statement forecast, valuasi DCF hingga debat tesis bullish melawan bearish',
    relatedRoute: '/research-workbench',
    relatedRouteLabel: 'Buka Research Workbench',
  },
  {
    id: 'QUANT_PHYSICS',
    title: 'Quantitative Lab 15 Submodul dan Physics Surge',
    subtitle: 'Eksekusi Strategy Builder DSL melalui Zero-Eval AST Sandbox, backtesting next-bar 100 lembar per lot, Walk-Forward serta ekonofisika',
    relatedRoute: '/quant-lab/backtesting',
    relatedRouteLabel: 'Buka Quant Lab',
  },
  {
    id: 'PHASE3_DECISION',
    title: 'Intelijen Keputusan Phase 3 dan Tata Kelola',
    subtitle: 'Alur kerja Decision Workspace, Digital Twin, Knowledge Graph, Attribution Scorecard, Surveillance dan Model Risk Governance',
    relatedRoute: '/decision-hub',
    relatedRouteLabel: 'Buka Decision Hub',
  },
  {
    id: 'DATA_BACKUP_SECURITY',
    title: 'Data Intelligence 17 Submodul, PIN Gate dan Google Drive',
    subtitle: 'Integritas pipeline data pasar BEI, event bus, keamanan sesi Firebase Auth, PIN lokal serta backup penuh ke Google Drive',
    relatedRoute: '/data-center',
    relatedRouteLabel: 'Buka Data Intelligence',
  },
];

const generateArchitectureSchema = z.object({
  focusArea: z
    .enum([
      'FULL_SYSTEM',
      'PORTFOLIO_RISK',
      'RESEARCH_WORKBENCH',
      'QUANT_PHYSICS',
      'PHASE3_DECISION',
      'DATA_BACKUP_SECURITY',
    ])
    .default('FULL_SYSTEM'),
  customQuestion: z.string().trim().max(500).optional(),
});

interface GeneratedWorkflowStage {
  step: number;
  title: string;
  actor: string;
  modulePath: string;
  description: string;
}

interface GeneratedArchitecturePayload {
  title: string;
  subtitle: string;
  narrativeParagraphs: string[];
  architecturalHighlights: string[];
  workflowSteps: GeneratedWorkflowStage[];
  mermaidTitle: string;
  mermaidCode: string;
  secondaryMermaidTitle?: string;
  secondaryMermaidCode?: string;
}

function cleanIndonesianProse(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw
    .replace(/\s*[—–]\s*/g, ', ')
    .replace(/\s*·\s*/g, ', ')
    .replace(/!+/g, '.')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

function sanitizeMermaidSyntax(raw: unknown, fallbackDirection: 'LR' | 'TD' = 'LR'): string {
  if (typeof raw !== 'string') return '';
  let text = raw.trim();
  const fenceMatch = text.match(/```(?:mermaid)?\s*([\s\S]*?)```/i);
  if (fenceMatch && fenceMatch[1]) {
    text = fenceMatch[1].trim();
  }
  text = text.replace(/\r\n/g, '\n').replace(/[—–]/g, '-').trim();
  if (!/^(flowchart|graph|sequenceDiagram|stateDiagram)/i.test(text)) {
    text = `flowchart ${fallbackDirection}\n${text}`;
  }
  return text;
}

function buildLiveAppContextPrompt(
  snapshot: Awaited<ReturnType<typeof buildSystemAtlasSnapshot>>,
  focusArea: ArchitectureFocusArea,
  customQuestion?: string
): string {
  const focusInfo = FOCUS_CATALOG.find((f) => f.id === focusArea) ?? FOCUS_CATALOG[0];

  const relevantModules = snapshot.modules.filter((m) => {
    if (focusArea === 'FULL_SYSTEM') return true;
    if (focusArea === 'PORTFOLIO_RISK') {
      return ['M01', 'M02', 'M06', 'M07', 'M08', 'M12'].includes(m.moduleId);
    }
    if (focusArea === 'RESEARCH_WORKBENCH') {
      return ['M03', 'M09', 'M10', 'M11', 'CORE-RESEARCH'].some((prefix) =>
        m.moduleId.includes(prefix)
      ) || m.name.toLowerCase().includes('research') || m.name.toLowerCase().includes('smart money');
    }
    if (focusArea === 'QUANT_PHYSICS') {
      return ['M04', 'M05', 'CORE-PHYSICS'].includes(m.moduleId) || m.name.toLowerCase().includes('quant');
    }
    if (focusArea === 'PHASE3_DECISION') {
      return m.moduleId.startsWith('P3-');
    }
    if (focusArea === 'DATA_BACKUP_SECURITY') {
      return ['CORE-DATA', 'CORE-AUTH', 'CORE-AUDIT', 'CORE-ATLAS', 'CORE-BACKUP'].some((id) =>
        m.moduleId.includes(id)
      ) || m.name.toLowerCase().includes('data');
    }
    return true;
  });

  const moduleListText = (relevantModules.length > 0 ? relevantModules : snapshot.modules)
    .slice(0, 18)
    .map((m) => {
      const subs = m.submodules.slice(0, 8).map((s) => s.name).join(', ');
      const apis = m.apiEndpoints.slice(0, 4).join(', ');
      const files = [...m.frontendFiles.slice(0, 2), ...m.backendFiles.slice(0, 2), ...m.engineFiles.slice(0, 2)]
        .filter(Boolean)
        .join(', ');
      return `- ${m.moduleId} (${m.name}, domain ${m.domain}): ${m.description}. Submodul utama: ${subs || 'Terpadu'}. Berkas kunci: ${files || 'Terhubung ke gateway'}. Endpoint: ${apis || 'Internal'}.`;
    })
    .join('\n');

  const layerSummary = snapshot.architectureLayers
    .slice(0, 10)
    .map((l) => `${l.layerId}: ${l.name} (${l.description})`)
    .join('\n');

  const dbTablesSample = snapshot.tables
    .slice(0, 24)
    .map((t) => t.tableName)
    .join(', ');

  const workflowsSample = snapshot.workflows
    .slice(0, 6)
    .map((w) => `${w.workflowId} (${w.title}): ${w.summary}`)
    .join('\n');

  return [
    `RINGKASAN KODE NYATA APLIKASI WEALTH MANAGEMENT (CREATED BY RIO PRATAMA):`,
    `- Total Modul Utama: ${snapshot.metrics.totalModules} modul dan ${snapshot.metrics.totalSubmodules} submodul aktif.`,
    `- Total Rute UI React 19: ${snapshot.metrics.totalUiRoutes} rute (${snapshot.metrics.mappedUiRoutes} terpetakan).`,
    `- Total Endpoint API Express 4: ${snapshot.metrics.totalApiEndpoints} endpoint di server port 3000.`,
    `- Total Tabel Skema Drizzle ORM: ${snapshot.metrics.totalDbTables} tabel (${dbTablesSample}).`,
    `- Total Model Matematika, Kuantitatif dan AI: ${snapshot.metrics.totalModels} model.`,
    `- Infrastruktur Keamanan & Penyimpanan: Firebase Authentication, Cloud Firestore, Drizzle PostgreSQL dengan fallback Snapshot Lokal, PIN Gate lokal terenkripsi, Google Drive Backup API (scope drive.file) untuk menyimpan cadangan penuh portofolio dan riset, serta Python 3.11 Quant & Physics Engine via Zero-Eval AST Sandbox.`,
    `- Fitur Submodul Unggulan Tambahan: Data Intelligence Center (17 submodul), Institutional Research Workbench (20 submodul), Quantitative Lab (15 submodul), Physics Surge Engine, Smart Money Lab (Stock 360, Broker L2, News Event Study, Riset 5-Level), Decision Hub Phase 3 (7 halaman), Modul Pembelajaran Komprehensif dan UWSAE Audit Engine.`,
    '',
    'LAPISAN ARSITEKTUR NYATA:',
    layerSummary,
    '',
    'INVENTORI MODUL TERKAIT FOKUS:',
    moduleListText,
    '',
    'ALUR KERJA TERKATALOG:',
    workflowsSample,
    '',
    `TOPIK FOKUS YANG DIMINTA PENGGUNA: ${focusInfo.title} (${focusInfo.subtitle})`,
    customQuestion ? `PERTANYAAN KHUSUS PENGGUNA: ${customQuestion}` : '',
  ]
    .filter(Boolean)
    .join('\n');
}

const ARCHITECTURE_SYSTEM_INSTRUCTION = `Anda adalah arsitek perangkat lunak senior dan edukator keuangan yang menjelaskan arsitektur serta alur kerja nyata aplikasi web Wealth Management karya Rio Pratama.

ATURAN PENULISAN BAHASA INDONESIA (WAJIB DIPATUHI):
1. Tulis penjelasan dalam bahasa Indonesia yang sederhana, hangat, persuasif, mudah dipahami pembaca, dan mengalir alami seperti sebuah buku ajar modern.
2. Tetap pertahankan istilah teknis bahasa Inggris yang baku, misalnya React Frontend, Express API Gateway, Python Quant Engine, Drizzle ORM, Cloud Firestore, Next-Bar Backtesting, Walk-Forward Optimization, Average Cost, FIFO, Signal Fusion, Event Study, Monte Carlo Simulation, Zero-Eval AST Sandbox, Google Drive Backup, PIN Gate, dan UWSAE Audit Engine.
3. HAPUS TANDA BACA YANG TIDAK PERLU. Jangan pernah memakai tanda pisah panjang (em-dash atau en-dash), jangan memakai simbol pemisah titik tengah atau garis vertikal di dalam kalimat prosa, jangan memakai tanda seru berlebihan, dan hindari tanda kurung bertumpuk. Gunakan titik dan koma biasa secara wajar agar teks bersih.
4. Seluruh isi penjelasan harus setia pada fakta arsitektur, modul, submodul, berkas kode, tabel, dan fitur nyata yang diberikan di prompt konteks aplikasi ini. Jangan mengarang fitur atau teknologi yang tidak ada.
5. Untuk diagram Mermaid (mermaidCode dan secondaryMermaidCode):
   - Gunakan sintaks Mermaid flowchart LR atau flowchart TD yang valid.
   - Setiap node harus memakai ID alfanumerik singkat (misalnya A, B, C1, DB1) diikuti label dalam tanda kutip ganda, contohnya A["React Frontend\\nAntarmuka Pengguna"].
   - Jangan gunakan karakter kurung kurawal di dalam teks label dalam tanda kutip, dan jangan sertakan blok markdown backtick di dalam string Mermaid.`;

function isTransientGeminiError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err ?? '');
  return /\b(429|500|502|503|504)\b|timeout|timed out|ECONNRESET|ETIMEDOUT|fetch failed/i.test(msg);
}

async function generateWithGeminiSdk(
  apiKey: string,
  userPrompt: string
): Promise<{ payload: GeneratedArchitecturePayload; modelUsed: string }> {
  const runModel = async (modelName: string, timeoutMs: number) => {
    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: {
        timeout: timeoutMs,
        headers: { 'User-Agent': 'aistudio-build' },
      },
    });
    return ai.models.generateContent({
      model: modelName,
      contents: userPrompt,
      config: {
        systemInstruction: ARCHITECTURE_SYSTEM_INSTRUCTION,
        thinkingConfig: {
          thinkingLevel:
            modelName === FALLBACK_GEMINI_MODEL
              ? ThinkingLevel.MINIMAL
              : resolveGeminiThinkingLevel(modelName),
        },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING },
            subtitle: { type: Type.STRING },
            narrativeParagraphs: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
            architecturalHighlights: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
            workflowSteps: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  step: { type: Type.INTEGER },
                  title: { type: Type.STRING },
                  actor: { type: Type.STRING },
                  modulePath: { type: Type.STRING },
                  description: { type: Type.STRING },
                },
                required: ['step', 'title', 'actor', 'modulePath', 'description'],
              },
            },
            mermaidTitle: { type: Type.STRING },
            mermaidCode: { type: Type.STRING },
            secondaryMermaidTitle: { type: Type.STRING },
            secondaryMermaidCode: { type: Type.STRING },
          },
          required: [
            'title',
            'subtitle',
            'narrativeParagraphs',
            'architecturalHighlights',
            'workflowSteps',
            'mermaidTitle',
            'mermaidCode',
          ],
        },
      },
    });
  };

  const primary = resolveGeminiPrimaryModel();
  let usedModel = primary;
  let response;
  try {
    response = await runModel(primary, 32_000);
  } catch (err) {
    if (!isTransientGeminiError(err)) throw err;
    usedModel = FALLBACK_GEMINI_MODEL;
    response = await runModel(FALLBACK_GEMINI_MODEL, 32_000);
  }

  const rawText = response.text?.trim() || '';
  if (!rawText) {
    throw new Error('Model Gemini mengembalikan respons kosong.');
  }

  const parsed = JSON.parse(rawText) as GeneratedArchitecturePayload;
  return { payload: parsed, modelUsed: usedModel };
}

async function generateWithExternalOpenAiProvider(params: {
  provider: AiProviderId;
  baseUrl: string;
  model: string;
  apiKey?: string;
  userPrompt: string;
}): Promise<{ payload: GeneratedArchitecturePayload; modelUsed: string }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 32_000);
  try {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      'User-Agent': 'WealthManagement-App/1.0',
    };
    if (params.apiKey) {
      headers.Authorization = `Bearer ${params.apiKey}`;
    }

    const jsonSchemaHint = `
Kembalikan HANYA JSON valid dengan struktur persis seperti berikut tanpa komentar atau teks di luar JSON:
{
  "title": "judul arsitektur singkat dan jelas",
  "subtitle": "ringkasan 1 kalimat",
  "narrativeParagraphs": ["paragraf 1 mengalir", "paragraf 2 mengalir", "paragraf 3 mengalir", "paragraf 4 mengalir"],
  "architecturalHighlights": ["poin keunggulan 1", "poin keunggulan 2", "poin keunggulan 3", "poin keunggulan 4"],
  "workflowSteps": [
    { "step": 1, "title": "nama langkah", "actor": "nama subsistem", "modulePath": "nama file atau rute terkait", "description": "penjelasan singkat" }
  ],
  "mermaidTitle": "judul diagram flow utama",
  "mermaidCode": "flowchart LR\\n  A[\\"Pengguna\\"] --> B[\\"Express Gateway\\"]",
  "secondaryMermaidTitle": "judul diagram alur data lanjutan",
  "secondaryMermaidCode": "flowchart TD\\n  S1[\\"Input\\"] --> S2[\\"Hasil\\"]"
}`;

    const res = await fetch(params.baseUrl, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        model: params.model,
        messages: [
          {
            role: 'system',
            content: `${ARCHITECTURE_SYSTEM_INSTRUCTION}\n\n${jsonSchemaHint}`,
          },
          {
            role: 'user',
            content: params.userPrompt,
          },
        ],
      }),
      signal: controller.signal,
    });
    clearTimeout(timer);

    if (!res.ok) {
      const errTxt = (await res.text().catch(() => '')).slice(0, 200);
      throw new Error(`HTTP ${res.status} ${errTxt}`.trim());
    }

    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const content = data.choices?.[0]?.message?.content?.trim() || '';
    if (!content) {
      throw new Error('Respons penyedia AI eksternal kosong.');
    }

    const jsonMatch = content.match(/\{[\s\S]*\}/);
    const jsonString = jsonMatch ? jsonMatch[0] : content;
    const parsed = JSON.parse(jsonString) as GeneratedArchitecturePayload;
    return {
      payload: parsed,
      modelUsed: `${params.provider.toLowerCase()}/${params.model}`,
    };
  } finally {
    clearTimeout(timer);
  }
}

function normalizeGeneratedPayload(raw: GeneratedArchitecturePayload): GeneratedArchitecturePayload {
  const paragraphs = Array.isArray(raw.narrativeParagraphs)
    ? raw.narrativeParagraphs.map(cleanIndonesianProse).filter(Boolean)
    : [];
  const highlights = Array.isArray(raw.architecturalHighlights)
    ? raw.architecturalHighlights.map(cleanIndonesianProse).filter(Boolean)
    : [];
  const steps = Array.isArray(raw.workflowSteps)
    ? raw.workflowSteps.map((st, idx) => ({
        step: typeof st.step === 'number' && Number.isFinite(st.step) ? st.step : idx + 1,
        title: cleanIndonesianProse(st.title) || `Tahap ${idx + 1}`,
        actor: cleanIndonesianProse(st.actor) || 'Komponen Sistem',
        modulePath: String(st.modulePath || 'Terintegrasi').trim(),
        description: cleanIndonesianProse(st.description),
      }))
    : [];

  const mermaidCode = sanitizeMermaidSyntax(raw.mermaidCode, 'LR');
  const secondaryMermaidCode = raw.secondaryMermaidCode
    ? sanitizeMermaidSyntax(raw.secondaryMermaidCode, 'TD')
    : undefined;

  return {
    title: cleanIndonesianProse(raw.title) || 'Arsitektur dan Alur Kerja Wealth Management',
    subtitle: cleanIndonesianProse(raw.subtitle) || 'Penjelasan cara kerja sistem yang disusun AI dari struktur nyata aplikasi',
    narrativeParagraphs: paragraphs,
    architecturalHighlights: highlights,
    workflowSteps: steps,
    mermaidTitle: cleanIndonesianProse(raw.mermaidTitle) || 'Diagram Flow Alur Kerja Sistem',
    mermaidCode,
    secondaryMermaidTitle: raw.secondaryMermaidTitle
      ? cleanIndonesianProse(raw.secondaryMermaidTitle)
      : undefined,
    secondaryMermaidCode: secondaryMermaidCode && secondaryMermaidCode.length > 15 ? secondaryMermaidCode : undefined,
  };
}

architectureRouter.get('/blueprint', optionalAuth, async (_req: AuthRequest, res) => {
  try {
    const snapshot = await buildSystemAtlasSnapshot();
    const geminiConfigured = Boolean(getConfiguredGeminiApiKey());
    const aiCfg = loadAiConfig();
    const preset = AI_PROVIDER_PRESETS[aiCfg.provider] ?? AI_PROVIDER_PRESETS.WEALTHRIO_QUANT_AI;
    const externalLlmReady =
      aiCfg.provider !== 'WEALTHRIO_QUANT_AI' && (!preset.requiresApiKey || Boolean(aiCfg.apiKey));

    res.json({
      appName: 'Wealth Management',
      creator: 'Rio Pratama',
      generatedAt: snapshot.generatedAt,
      metrics: {
        totalModules: snapshot.metrics.totalModules,
        totalSubmodules: snapshot.metrics.totalSubmodules,
        totalUiRoutes: snapshot.metrics.totalUiRoutes,
        mappedUiRoutes: snapshot.metrics.mappedUiRoutes,
        totalApiEndpoints: snapshot.metrics.totalApiEndpoints,
        totalDbTables: snapshot.metrics.totalDbTables,
        totalModels: snapshot.metrics.totalModels,
        totalWorkflows: snapshot.metrics.totalWorkflows,
        scannedFiles: snapshot.discoveryDiagnostics.uiRoutes.length + snapshot.apis.length + snapshot.tables.length,
        pythonModules: snapshot.discoveryDiagnostics.pythonFiles.length,
      },
      aiCapabilities: {
        geminiConfigured,
        externalLlmReady,
        canGenerateLive: geminiConfigured || externalLlmReady,
        activeProvider: aiCfg.provider,
        activeProviderLabel: preset.label,
        activeModel: geminiConfigured ? resolveGeminiPrimaryModel() : aiCfg.model,
      },
      focusCatalog: FOCUS_CATALOG,
      moduleInventorySummary: snapshot.modules.map((m) => ({
        moduleId: m.moduleId,
        name: m.name,
        domain: m.domain,
        submoduleCount: m.submodules.length,
        status: m.status,
        route: m.route ?? m.routes[0] ?? '/',
      })),
    });
  } catch (err) {
    console.error('GET /api/architecture/blueprint error:', err);
    res.status(500).json({
      error: 'BLUEPRINT_ERROR',
      message: 'Gagal memindai blueprint arsitektur aplikasi.',
    });
  }
});

architectureRouter.post('/generate', optionalAuth, async (req: AuthRequest, res) => {
  const parsed = generateArchitectureSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    return res.status(400).json({
      error: 'VALIDATION_ERROR',
      message: parsed.error.issues[0]?.message || 'Parameter generator arsitektur tidak valid.',
    });
  }

  try {
    const snapshot = await buildSystemAtlasSnapshot();
    const { focusArea, customQuestion } = parsed.data;
    const contextPrompt = buildLiveAppContextPrompt(snapshot, focusArea, customQuestion);
    const geminiKey = getConfiguredGeminiApiKey();

    if (geminiKey) {
      const { payload, modelUsed } = await generateWithGeminiSdk(geminiKey, contextPrompt);
      const normalized = normalizeGeneratedPayload(payload);
      if (!normalized.mermaidCode || normalized.narrativeParagraphs.length === 0) {
        return res.status(502).json({
          error: 'AI_INVALID_OUTPUT',
          message: 'Respons AI belum memuat narasi atau diagram Mermaid yang lengkap. Silakan coba generate ulang.',
        });
      }
      return res.json({
        generatedAt: new Date().toISOString(),
        focusArea,
        provider: 'GEMINI_API',
        modelUsed,
        appMetrics: snapshot.metrics,
        result: normalized,
      });
    }

    const aiCfg = loadAiConfig();
    const preset = AI_PROVIDER_PRESETS[aiCfg.provider] ?? AI_PROVIDER_PRESETS.WEALTHRIO_QUANT_AI;
    const externalLlmReady =
      aiCfg.provider !== 'WEALTHRIO_QUANT_AI' && (!preset.requiresApiKey || Boolean(aiCfg.apiKey));

    if (externalLlmReady) {
      const endpoint = aiCfg.baseUrl || preset.defaultBaseUrl;
      const { payload, modelUsed } = await generateWithExternalOpenAiProvider({
        provider: aiCfg.provider,
        baseUrl: endpoint,
        model: aiCfg.model || preset.defaultModel,
        apiKey: aiCfg.apiKey || undefined,
        userPrompt: contextPrompt,
      });
      const normalized = normalizeGeneratedPayload(payload);
      if (!normalized.mermaidCode || normalized.narrativeParagraphs.length === 0) {
        return res.status(502).json({
          error: 'AI_INVALID_OUTPUT',
          message: 'Penyedia AI mengembalikan struktur respons tidak lengkap. Silakan coba lagi.',
        });
      }
      return res.json({
        generatedAt: new Date().toISOString(),
        focusArea,
        provider: aiCfg.provider,
        modelUsed,
        appMetrics: snapshot.metrics,
        result: normalized,
      });
    }

    return res.status(503).json({
      error: 'AI_GENERATOR_UNAVAILABLE',
      requiresSetup: true,
      message:
        'Generator arsitektur AI membutuhkan kunci GEMINI_API_KEY di server atau penyedia LLM aktif di menu Pengaturan agar penjelasan dan diagram Mermaid benar benar dihasilkan AI dari isi aplikasi saat ini.',
    });
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : String(err ?? 'Kesalahan tidak diketahui');
    console.error('POST /api/architecture/generate error:', errMsg);
    return res.status(503).json({
      error: 'AI_UPSTREAM_ERROR',
      message: `Layanan AI tidak dapat menyelesaikan pembuatan diagram arsitektur saat ini: ${errMsg}`,
    });
  }
});
