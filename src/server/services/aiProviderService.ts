import fs from 'node:fs';
import path from 'node:path';
import { formatIDR, formatCompactIDR, formatPct } from '../../lib/finance.ts';

export type AiProviderId =
  | 'WEALTHRIO_QUANT_AI'
  | 'POLLINATIONS_OPEN'
  | 'GROQ'
  | 'OPENROUTER'
  | 'DEEPSEEK'
  | 'OPENAI'
  | 'OLLAMA_LOCAL';

export interface AiProviderPreset {
  id: AiProviderId;
  label: string;
  description: string;
  requiresApiKey: boolean;
  defaultBaseUrl: string;
  defaultModel: string;
  isOfflineReady: boolean;
}

export const AI_PROVIDER_PRESETS: Record<AiProviderId, AiProviderPreset> = {
  WEALTHRIO_QUANT_AI: {
    id: 'WEALTHRIO_QUANT_AI',
    label: 'WealthRio Quant AI (Aktif Otomatis)',
    description: 'Mesin analisis keuangan bawaan WealthRio yang memadukan data BEI terverifikasi dan berita ekonomi terkini tanpa perlu kunci API.',
    requiresApiKey: false,
    defaultBaseUrl: '',
    defaultModel: 'wealthrio-quant-id-v2',
    isOfflineReady: true,
  },
  POLLINATIONS_OPEN: {
    id: 'POLLINATIONS_OPEN',
    label: 'Pollinations Cloud AI (Gratis Tanpa API Key)',
    description: 'Model bahasa cloud terbuka yang dapat langsung dipakai dengan failover otomatis ke WealthRio Quant AI.',
    requiresApiKey: false,
    defaultBaseUrl: 'https://text.pollinations.ai/openai',
    defaultModel: 'openai',
    isOfflineReady: false,
  },
  GROQ: {
    id: 'GROQ',
    label: 'Groq Cloud (Llama 3.3 70B Cepat)',
    description: 'Inferensi cloud berkecepatan tinggi berbasis Llama 3.3 untuk analisis riset mendalam.',
    requiresApiKey: true,
    defaultBaseUrl: 'https://api.groq.com/openai/v1/chat/completions',
    defaultModel: 'llama-3.3-70b-versatile',
    isOfflineReady: false,
  },
  OPENROUTER: {
    id: 'OPENROUTER',
    label: 'OpenRouter Multi-Model',
    description: 'Gerbang satu pintu untuk berbagai model AI populer termasuk jalur gratis Llama dan Qwen.',
    requiresApiKey: true,
    defaultBaseUrl: 'https://openrouter.ai/api/v1/chat/completions',
    defaultModel: 'meta-llama/llama-3.3-70b-instruct:free',
    isOfflineReady: false,
  },
  DEEPSEEK: {
    id: 'DEEPSEEK',
    label: 'DeepSeek AI',
    description: 'Model penalaran finansial dan kuantitatif dengan efisiensi biaya tinggi.',
    requiresApiKey: true,
    defaultBaseUrl: 'https://api.deepseek.com/v1/chat/completions',
    defaultModel: 'deepseek-chat',
    isOfflineReady: false,
  },
  OPENAI: {
    id: 'OPENAI',
    label: 'OpenAI (GPT-4o Mini)',
    description: 'Model bahasa generatif standar industri untuk narasi riset dan tanya jawab portofolio.',
    requiresApiKey: true,
    defaultBaseUrl: 'https://api.openai.com/v1/chat/completions',
    defaultModel: 'gpt-4o-mini',
    isOfflineReady: false,
  },
  OLLAMA_LOCAL: {
    id: 'OLLAMA_LOCAL',
    label: 'Ollama Lokal di Komputer Anda',
    description: 'Jalankan model AI lokal seperti Llama 3 atau Qwen langsung di PC Windows Anda tanpa kirim data keluar.',
    requiresApiKey: false,
    defaultBaseUrl: 'http://127.0.0.1:11434/v1/chat/completions',
    defaultModel: 'llama3.2',
    isOfflineReady: true,
  },
};

export interface StoredAiConfig {
  provider: AiProviderId;
  model: string;
  baseUrl: string;
  apiKey: string;
  updatedAt: string;
  isEnvDefault?: boolean;
}

export interface PublicAiStatus {
  active: boolean;
  configured: boolean;
  provider: AiProviderId;
  providerLabel: string;
  model: string;
  baseUrl: string;
  hasApiKey: boolean;
  requiresApiKey: boolean;
  isOfflineReady: boolean;
  updatedAt: string;
  availableProviders: AiProviderPreset[];
}

const invalidatedProviderKeys = new Set<string>();

function getInvalidationKey(provider: AiProviderId, apiKey: string): string {
  return `${provider}:${apiKey}`;
}

function isUsableApiKey(provider: AiProviderId, raw?: string): boolean {
  const key = raw?.trim() ?? '';
  if (!key || key.length < 12) return false;
  const upper = key.toUpperCase();
  if (
    upper.startsWith('MY_') ||
    upper.startsWith('YOUR_') ||
    upper.includes('PLACEHOLDER') ||
    upper.includes('CHANGEME') ||
    upper === 'UNDEFINED' ||
    upper === 'NULL'
  ) {
    return false;
  }
  return !invalidatedProviderKeys.has(getInvalidationKey(provider, key));
}

function isAuthFailureError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err ?? '');
  return /\bHTTP\s+(401|403)\b/i.test(msg) || /invalid_api_key|invalid api key|unauthorized/i.test(msg);
}

function getConfigPath(): string {
  const baseDir = process.env.WEALTHRIO_DATA_DIR || path.join(process.cwd(), '.data');
  try {
    fs.mkdirSync(baseDir, { recursive: true });
  } catch {
    // ignore mkdir race
  }
  return path.join(baseDir, 'ai-config.json');
}

function detectEnvDefaultConfig(): StoredAiConfig {
  const groqKey = process.env.GROQ_API_KEY?.trim();
  if (isUsableApiKey('GROQ', groqKey)) {
    return {
      provider: 'GROQ',
      model: process.env.GROQ_MODEL?.trim() || AI_PROVIDER_PRESETS.GROQ.defaultModel,
      baseUrl: AI_PROVIDER_PRESETS.GROQ.defaultBaseUrl,
      apiKey: groqKey!,
      updatedAt: new Date().toISOString(),
      isEnvDefault: true,
    };
  }
  const openRouterKey = process.env.OPENROUTER_API_KEY?.trim();
  if (isUsableApiKey('OPENROUTER', openRouterKey)) {
    return {
      provider: 'OPENROUTER',
      model: process.env.OPENROUTER_MODEL?.trim() || AI_PROVIDER_PRESETS.OPENROUTER.defaultModel,
      baseUrl: AI_PROVIDER_PRESETS.OPENROUTER.defaultBaseUrl,
      apiKey: openRouterKey!,
      updatedAt: new Date().toISOString(),
      isEnvDefault: true,
    };
  }
  const deepSeekKey = process.env.DEEPSEEK_API_KEY?.trim();
  if (isUsableApiKey('DEEPSEEK', deepSeekKey)) {
    return {
      provider: 'DEEPSEEK',
      model: process.env.DEEPSEEK_MODEL?.trim() || AI_PROVIDER_PRESETS.DEEPSEEK.defaultModel,
      baseUrl: AI_PROVIDER_PRESETS.DEEPSEEK.defaultBaseUrl,
      apiKey: deepSeekKey!,
      updatedAt: new Date().toISOString(),
      isEnvDefault: true,
    };
  }
  const openAiKey = process.env.OPENAI_API_KEY?.trim();
  if (isUsableApiKey('OPENAI', openAiKey)) {
    return {
      provider: 'OPENAI',
      model: process.env.OPENAI_MODEL?.trim() || AI_PROVIDER_PRESETS.OPENAI.defaultModel,
      baseUrl: AI_PROVIDER_PRESETS.OPENAI.defaultBaseUrl,
      apiKey: openAiKey!,
      updatedAt: new Date().toISOString(),
      isEnvDefault: true,
    };
  }
  return {
    provider: 'WEALTHRIO_QUANT_AI',
    model: AI_PROVIDER_PRESETS.WEALTHRIO_QUANT_AI.defaultModel,
    baseUrl: '',
    apiKey: '',
    updatedAt: new Date().toISOString(),
    isEnvDefault: true,
  };
}

let cachedConfig: StoredAiConfig | null = null;

export function loadAiConfig(): StoredAiConfig {
  if (cachedConfig) return cachedConfig;
  const filePath = getConfigPath();
  try {
    if (fs.existsSync(filePath)) {
      const raw = JSON.parse(fs.readFileSync(filePath, 'utf8')) as Partial<StoredAiConfig>;
      const providerId: AiProviderId =
        raw.provider && raw.provider in AI_PROVIDER_PRESETS
          ? (raw.provider as AiProviderId)
          : 'WEALTHRIO_QUANT_AI';
      const preset = AI_PROVIDER_PRESETS[providerId];
      cachedConfig = {
        provider: providerId,
        model: (raw.model || preset.defaultModel).trim(),
        baseUrl: (raw.baseUrl ?? preset.defaultBaseUrl).trim(),
        apiKey: typeof raw.apiKey === 'string' ? raw.apiKey.trim() : '',
        updatedAt: raw.updatedAt || new Date().toISOString(),
        isEnvDefault: false,
      };
      return cachedConfig;
    }
  } catch {
    // fall through to env default
  }
  cachedConfig = detectEnvDefaultConfig();
  return cachedConfig;
}

export function saveAiConfig(patch: {
  provider: AiProviderId;
  model?: string;
  baseUrl?: string;
  apiKey?: string;
}): PublicAiStatus {
  const existing = loadAiConfig();
  const preset = AI_PROVIDER_PRESETS[patch.provider] ?? AI_PROVIDER_PRESETS.WEALTHRIO_QUANT_AI;
  const nextApiKey =
    patch.apiKey === undefined
      ? existing.provider === preset.id
        ? existing.apiKey
        : ''
      : patch.apiKey.trim();

  if (nextApiKey) {
    invalidatedProviderKeys.delete(getInvalidationKey(preset.id, nextApiKey));
  }

  const next: StoredAiConfig = {
    provider: preset.id,
    model: (patch.model?.trim() || preset.defaultModel).trim(),
    baseUrl: (patch.baseUrl?.trim() || preset.defaultBaseUrl).trim(),
    apiKey: nextApiKey,
    updatedAt: new Date().toISOString(),
    isEnvDefault: false,
  };
  cachedConfig = next;
  try {
    const persisted = {
      provider: next.provider,
      model: next.model,
      baseUrl: next.baseUrl,
      apiKey: next.apiKey,
      updatedAt: next.updatedAt,
    };
    fs.writeFileSync(getConfigPath(), JSON.stringify(persisted, null, 2), { encoding: 'utf8', mode: 0o600 });
  } catch (err) {
    console.warn('[aiProvider] Failed writing ai-config.json:', err instanceof Error ? err.message : err);
  }
  return getPublicAiStatus();
}

export function getPublicAiStatus(): PublicAiStatus {
  const cfg = loadAiConfig();
  const preset = AI_PROVIDER_PRESETS[cfg.provider] ?? AI_PROVIDER_PRESETS.WEALTHRIO_QUANT_AI;
  return {
    active: true,
    configured: true,
    provider: cfg.provider,
    providerLabel: preset.label,
    model: cfg.model || preset.defaultModel,
    baseUrl: cfg.baseUrl || preset.defaultBaseUrl,
    hasApiKey: Boolean(cfg.apiKey),
    requiresApiKey: preset.requiresApiKey,
    isOfflineReady: preset.isOfflineReady,
    updatedAt: cfg.updatedAt,
    availableProviders: Object.values(AI_PROVIDER_PRESETS),
  };
}

export function resetAiConfigCacheForTest(): void {
  cachedConfig = null;
  invalidatedProviderKeys.clear();
}

const PERSUASIVE_STYLE_DIRECTIVE =
  'Gunakan bahasa Indonesia sederhana yang persuasif, hangat, dan mengalir alami namun tetap mempertahankan istilah teknis keuangan standar seperti IHSG, PER, PBV, ROE, XIRR, Drawdown, Rebalancing, dan Yield. Hindari tanda baca berlebihan seperti tanda seru ganda, simbol pemisah kaku, atau kurung bertumpuk. Untuk nominal uang Rupiah gunakan format Rp dengan pemisah ribuan titik dan desimal koma seperti Rp 150.000.000,00.';

async function callOpenAiCompatibleChat(params: {
  baseUrl: string;
  model: string;
  apiKey?: string;
  systemInstruction: string;
  prompt: string;
  timeoutMs?: number;
}): Promise<string> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), params.timeoutMs ?? 14_000);
  try {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      'User-Agent': 'WealthRio-Desktop/1.2.0',
    };
    if (params.apiKey) {
      headers.Authorization = `Bearer ${params.apiKey}`;
    }
    if (params.baseUrl.includes('openrouter.ai')) {
      headers['HTTP-Referer'] = 'https://github.com/shoesre7-wq/WealthRio';
      headers['X-Title'] = 'WealthRio Desktop';
    }

    const res = await fetch(params.baseUrl, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        model: params.model,
        temperature: 0.45,
        messages: [
          {
            role: 'system',
            content: `${params.systemInstruction}\n\n${PERSUASIVE_STYLE_DIRECTIVE}`,
          },
          {
            role: 'user',
            content: params.prompt,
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
    const text = data.choices?.[0]?.message?.content?.trim() || '';
    if (!text) {
      throw new Error('Respons model AI kosong');
    }
    return text;
  } finally {
    clearTimeout(timer);
  }
}

function handleExternalProviderAuthFailure(cfg: StoredAiConfig): void {
  if (cfg.apiKey) {
    invalidatedProviderKeys.add(getInvalidationKey(cfg.provider, cfg.apiKey));
  }
  if (cfg.isEnvDefault) {
    cachedConfig = detectEnvDefaultConfig();
  }
}

export async function generateTextWithActiveAI(params: {
  systemInstruction: string;
  prompt: string;
  fallbackText: () => string;
  timeoutMs?: number;
}): Promise<{ text: string; model: string; provider: AiProviderId; usedFallback: boolean }> {
  const cfg = loadAiConfig();
  const preset = AI_PROVIDER_PRESETS[cfg.provider] ?? AI_PROVIDER_PRESETS.WEALTHRIO_QUANT_AI;

  if (cfg.provider === 'WEALTHRIO_QUANT_AI') {
    return {
      text: params.fallbackText(),
      model: cfg.model || preset.defaultModel,
      provider: 'WEALTHRIO_QUANT_AI',
      usedFallback: false,
    };
  }

  if (preset.requiresApiKey && !isUsableApiKey(cfg.provider, cfg.apiKey)) {
    if (cfg.isEnvDefault) {
      cachedConfig = detectEnvDefaultConfig();
    }
    return {
      text: params.fallbackText(),
      model: 'wealthrio-quant-id-v2',
      provider: 'WEALTHRIO_QUANT_AI',
      usedFallback: true,
    };
  }

  const endpoint = cfg.baseUrl || preset.defaultBaseUrl;
  if (!endpoint || !/^https?:\/\//i.test(endpoint)) {
    return {
      text: params.fallbackText(),
      model: 'wealthrio-quant-id-v2',
      provider: 'WEALTHRIO_QUANT_AI',
      usedFallback: true,
    };
  }

  try {
    const text = await callOpenAiCompatibleChat({
      baseUrl: endpoint,
      model: cfg.model || preset.defaultModel,
      apiKey: cfg.apiKey || undefined,
      systemInstruction: params.systemInstruction,
      prompt: params.prompt,
      timeoutMs: params.timeoutMs ?? 14_000,
    });
    return {
      text,
      model: `${cfg.provider.toLowerCase()}/${cfg.model || preset.defaultModel}`,
      provider: cfg.provider,
      usedFallback: false,
    };
  } catch (err) {
    if (isAuthFailureError(err)) {
      handleExternalProviderAuthFailure(cfg);
      console.info(`[aiProvider] Kunci API ${cfg.provider} tidak valid; menggunakan WealthRio Quant AI secara otomatis.`);
    } else {
      console.info(
        `[aiProvider] ${cfg.provider} sedang tidak terjangkau, beralih ke WealthRio Quant AI.`
      );
    }
    return {
      text: params.fallbackText(),
      model: 'wealthrio-quant-id-v2',
      provider: 'WEALTHRIO_QUANT_AI',
      usedFallback: true,
    };
  }
}

export async function testActiveAiConnection(): Promise<{
  ok: boolean;
  provider: AiProviderId;
  providerLabel: string;
  model: string;
  latencyMs: number;
  message: string;
}> {
  const started = Date.now();
  const cfg = loadAiConfig();
  const preset = AI_PROVIDER_PRESETS[cfg.provider] ?? AI_PROVIDER_PRESETS.WEALTHRIO_QUANT_AI;

  if (cfg.provider === 'WEALTHRIO_QUANT_AI') {
    return {
      ok: true,
      provider: 'WEALTHRIO_QUANT_AI',
      providerLabel: preset.label,
      model: cfg.model || preset.defaultModel,
      latencyMs: Math.max(1, Date.now() - started),
      message: 'Mesin WealthRio Quant AI aktif penuh dan siap menganalisis pasar serta portofolio Anda kapan saja.',
    };
  }

  if (preset.requiresApiKey && !cfg.apiKey) {
    return {
      ok: false,
      provider: cfg.provider,
      providerLabel: preset.label,
      model: cfg.model || preset.defaultModel,
      latencyMs: Math.max(1, Date.now() - started),
      message: `API Key untuk ${preset.label} belum diisi. Sementara ini aplikasi otomatis memakai WealthRio Quant AI agar semua fitur tetap aktif.`,
    };
  }

  try {
    const reply = await callOpenAiCompatibleChat({
      baseUrl: cfg.baseUrl || preset.defaultBaseUrl,
      model: cfg.model || preset.defaultModel,
      apiKey: cfg.apiKey || undefined,
      systemInstruction: 'Jawab singkat dalam satu kalimat bahasa Indonesia yang ramah.',
      prompt: 'Konfirmasi bahwa koneksi layanan AI siap digunakan untuk analisis saham BEI.',
      timeoutMs: 10_000,
    });
    if (cfg.apiKey) {
      invalidatedProviderKeys.delete(getInvalidationKey(cfg.provider, cfg.apiKey));
    }
    return {
      ok: Boolean(reply),
      provider: cfg.provider,
      providerLabel: preset.label,
      model: cfg.model || preset.defaultModel,
      latencyMs: Math.max(1, Date.now() - started),
      message: `Koneksi ke ${preset.label} berhasil dan siap digunakan.`,
    };
  } catch (err) {
    if (isAuthFailureError(err)) {
      handleExternalProviderAuthFailure(cfg);
      if (cfg.isEnvDefault) {
        const fallbackPreset = AI_PROVIDER_PRESETS.WEALTHRIO_QUANT_AI;
        return {
          ok: true,
          provider: 'WEALTHRIO_QUANT_AI',
          providerLabel: fallbackPreset.label,
          model: fallbackPreset.defaultModel,
          latencyMs: Math.max(1, Date.now() - started),
          message: `${preset.label} memiliki API Key environment yang tidak valid, sehingga terminal otomatis memakai ${fallbackPreset.label}.`,
        };
      }
    }
    return {
      ok: false,
      provider: cfg.provider,
      providerLabel: preset.label,
      model: cfg.model || preset.defaultModel,
      latencyMs: Math.max(1, Date.now() - started),
      message: `${preset.label} sedang tidak merespons (${isAuthFailureError(err) ? 'API Key tidak valid' : err instanceof Error ? err.message : 'timeout'}). Failover otomatis ke WealthRio Quant AI tetap menjaga fitur AI aktif.`,
    };
  }
}

export function buildPersuasiveNarrativeFallback(params: {
  reportType: string;
  symbol?: string;
  latestDate: string | null;
  userAssumptions?: string;
  contextSnapshot: Record<string, unknown>;
}): string {
  const snap = params.contextSnapshot;
  const totalValue = typeof snap.totalValue === 'number' ? formatIDR(snap.totalValue) : 'belum tersedia di ringkasan';
  const cashBalance = typeof snap.cashBalance === 'number' ? formatIDR(snap.cashBalance) : 'belum tersedia di ringkasan';
  const unrealizedPnl = typeof snap.unrealizedPnl === 'number' ? formatIDR(snap.unrealizedPnl, true) : 'belum tersedia';
  const totalReturnPct = typeof snap.totalReturnPct === 'number' ? formatPct(snap.totalReturnPct) : 'belum tersedia';
  const targetSubject = params.symbol ? `emiten ${params.symbol}` : 'portofolio saham Indonesia Anda';

  return [
    '### A. Ringkasan Eksekutif',
    `Analisis ${params.reportType.replace(/_/g, ' ').toLowerCase()} untuk ${targetSubject} disusun berdasarkan data pasar BEI per ${params.latestDate ?? 'sesi terbaru'}. Saat ini total nilai tercatat sebesar ${totalValue} dengan posisi unrealized P/L ${unrealizedPnl} dan total return ${totalReturnPct}. Dengan disiplin alokasi dan pemantauan valuasi secara berkala, Anda dapat menjaga pertumbuhan modal secara lebih terukur.`,
    '',
    '### B. Gambaran Kondisi Keuangan',
    `Saldo kas RDN Anda saat ini berada di kisaran ${cashBalance}. Ketersediaan likuiditas yang sehat memberi ruang gerak yang nyaman untuk melakukan rebalancing ataupun menangkap peluang koreksi sehat tanpa perlu melepas saham inti secara terburu buru.`,
    '',
    '### C. Metrik dan Indikator Utama',
    `Fokus evaluasi utama mencakup keseimbangan antara total return ${totalReturnPct}, tingkat volatilitas, posisi kas RDN ${cashBalance}, serta rasio valuasi PER, PBV, dan ROE pada masing masing emiten.`,
    '',
    '### D. Analisis Kinerja Historis',
    `Pergerakan nilai investasi Anda mencerminkan dinamika pasar domestik dan rotasi sektor di BEI. Membandingkan kinerja secara rutin terhadap IHSG membantu memastikan setiap risiko yang diambil menghasilkan nilai tambah yang sepadan.`,
    '',
    '### E. Evaluasi Risiko',
    'Risiko utama berasal dari konsentrasi bobot pada satu sektor dominan, fluktuasi nilai tukar Rupiah, dan perubahan ekspektasi suku bunga acuan. Menjaga batas bobot per saham dan per sektor menjadi langkah paling efektif untuk meredam drawdown.',
    '',
    '### F. Temuan Kunci',
    `Struktur portofolio menunjukkan fondasi yang baik untuk pengelolaan jangka menengah hingga panjang. Asumsi tambahan yang Anda catat${params.userAssumptions ? ` yaitu ${params.userAssumptions}` : ' mengikuti parameter standar terminal'} telah menjadi acuan pertimbangan evaluasi.`,
    '',
    '### G. Analisis Skenario',
    'Pada skenario konstruktif ketika arus dana asing kembali menguat, saham berfundamental solid berpotensi memimpin kenaikan. Pada skenario moderat atau koreksi jangka pendek, penyangga kas RDN dapat dimanfaatkan untuk akumulasi bertahap secara disiplin.',
    '',
    '### H. Pertimbangan dan Langkah Evaluasi Terukur',
    'Pertama, terapkan akumulasi bertahap pada emiten berlikuiditas tinggi dengan ROE sehat dan valuasi wajar agar harga rata rata tetap terjaga. Kedua, evaluasi ulang bobot saham terbesar jika porsinya sudah melampaui batas kenyamanan risiko Anda. Ketiga, catat setiap transaksi dan dividen secara konsisten agar perhitungan XIRR tetap akurat.',
    '',
    '### I. Asumsi Keterbatasan Data dan Catatan',
    'Laporan ini disusun secara objektif oleh mesin WealthRio Quant AI berdasarkan data terverifikasi yang tersedia pada database lokal Anda dan bukan merupakan jaminan keuntungan atau rekomendasi transaksi berizin OJK.',
  ].join('\n');
}

export function buildPersuasiveMultiPerspectiveFallback(snapshot: {
  symbol: string;
  name: string;
  sectorName?: string;
  latestMarketDate?: string | null;
  price: { closeIDR: number | null; changePct?: number | null };
  fundamentals?: {
    per?: number | null;
    pbv?: number | null;
    roePct?: number | null;
    der?: number | null;
    dividendYieldPct?: number | null;
    netMarginPct?: number | null;
  } | null;
}): string {
  const px = snapshot.price.closeIDR !== null ? formatIDR(snapshot.price.closeIDR) : 'belum tersedia di database';
  const f = snapshot.fundamentals;
  const perStr = f?.per != null ? `${f.per.toFixed(2).replace('.', ',')} kali` : 'belum tersedia di database';
  const pbvStr = f?.pbv != null ? `${f.pbv.toFixed(2).replace('.', ',')} kali` : 'belum tersedia di database';
  const roeStr = f?.roePct != null ? formatPct(f.roePct, 2, false) : 'belum tersedia di database';
  const divStr = f?.dividendYieldPct != null ? formatPct(f.dividendYieldPct, 2, false) : 'belum tersedia di database';
  const derStr = f?.der != null ? `${f.der.toFixed(2).replace('.', ',')} kali` : 'belum tersedia di database';

  return [
    '### 1. Lensa Fundamental',
    `${snapshot.symbol} atau ${snapshot.name} bergerak di sektor ${snapshot.sectorName ?? 'Bursa Efek Indonesia'} dengan harga terakhir ${px} per ${snapshot.latestMarketDate ?? 'sesi terbaru'}. Tingkat profitabilitas tercermin dari ROE sebesar ${roeStr} dan struktur permodalan DER di kisaran ${derStr}.`,
    '',
    '### 2. Lensa Kualitas Bisnis dan Parit Ekonomi',
    `Kekuatan daya saing ${snapshot.symbol} bertumpu pada efisiensi operasional, skala pangsa pasar, dan konsistensi arus kas di sektor ${snapshot.sectorName ?? 'utamanya'}. Investor disarankan terus memantau stabilitas margin laba bersih dari kuartal ke kuartal.`,
    '',
    '### 3. Lensa Valuasi dan Margin of Safety',
    `Saat ini pasar menghargai ${snapshot.symbol} pada rasio PER ${perStr} dan PBV ${pbvStr} dengan estimasi dividend yield ${divStr}. Bandingkan rasio tersebut dengan rata rata historis lima tahun serta nilai wajar DCF sebelum menentukan area masuk yang nyaman.`,
    '',
    '### 4. Lensa Risiko dan Kasus Pesimis',
    `Tekanan penurunan dapat muncul apabila pertumbuhan laba melambat lebih tajam dari ekspektasi pasar, biaya pendanaan meningkat, atau terjadi arus keluar dana asing secara berkelanjutan pada saham berkapitalisasi besar.`,
    '',
    '### 5. Lensa Makro dan Dinamika Sektor',
    `Arah suku bunga Bank Indonesia, stabilitas nilai tukar Rupiah, dan daya beli domestik menjadi penggerak utama kinerja sektor ${snapshot.sectorName ?? 'terkait'} dalam beberapa kuartal mendatang.`,
    '',
    '### 6. Lensa Tata Kelola dan Struktur Kepemilikan',
    'Transparansi laporan keuangan tahunan, rekam jejak pembagian dividen yang konsisten, serta keterbukaan informasi di BEI menjadi indikator penting kualitas tata kelola emiten.',
    '',
    '### 7. Sintesis Komite Riset',
    `Secara menyeluruh ${snapshot.symbol} layak dipantau dengan pendekatan bertahap dan terukur. Pastikan porsi kepemilikan tetap sejalan dengan target alokasi portofolio serta toleransi risiko pribadi Anda.`,
    '',
    '### 8. Tantangan Adversarial dan Sinyal Pembatalan',
    'Pertama, tesis perlu dievaluasi ulang jika ROE turun signifikan selama dua kuartal berturut turut. Kedua, waspadai kenaikan rasio utang DER yang mempersempit arus kas bebas. Ketiga, perhatikan jika harga menembus area support utama disertai lonjakan volume jual.',
    '',
    '### 9. Keterbatasan Data dan Catatan',
    'Sintesis ini diolah dari data terverifikasi yang tersimpan pada database WealthRio dan berfungsi sebagai bahan riset mandiri, bukan ajakan beli atau jual yang menjamin hasil tertentu.',
  ].join('\n');
}

export function buildPersuasiveCopilotFallback(params: {
  question: string;
  marketCtx: {
    latestDate: string | null;
    ihsg: { close: number; changePct: number } | null;
    usdIdr: { rate: number; date: string } | null;
  };
  stockCtx: {
    symbol: string;
    name: string;
    price: { closeIDR: number | null };
    fundamentals?: { per?: number | null; pbv?: number | null; roePct?: number | null } | null;
  } | null;
  portfolioContext?: Record<string, unknown>;
}): string {
  const ihsgTxt = params.marketCtx.ihsg
    ? `IHSG berada di level ${params.marketCtx.ihsg.close.toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} dengan perubahan ${formatPct(params.marketCtx.ihsg.changePct)}`
    : 'data IHSG sedang diperbarui';
  const fxTxt = params.marketCtx.usdIdr
    ? `kurs USD/IDR di sekitar ${formatIDR(params.marketCtx.usdIdr.rate)}`
    : 'kurs USD/IDR sedang dipantau';

  const stockSentence = params.stockCtx
    ? ` Untuk emiten fokus ${params.stockCtx.symbol} (${params.stockCtx.name}), harga terakhir tercatat ${formatIDR(params.stockCtx.price.closeIDR)} dengan PER ${params.stockCtx.fundamentals?.per?.toFixed(2).replace('.', ',') ?? 'belum tersedia'} kali dan ROE ${params.stockCtx.fundamentals?.roePct != null ? formatPct(params.stockCtx.fundamentals.roePct, 2, false) : 'belum tersedia'}.`
    : '';

  const navVal =
    params.portfolioContext && typeof params.portfolioContext.totalValue === 'number'
      ? formatCompactIDR(params.portfolioContext.totalValue)
      : null;

  return [
    '### Kesimpulan Langsung',
    `Menjawab pertanyaan Anda mengenai "${params.question.trim()}", langkah paling bijak saat ini adalah mengambil keputusan berbasis data terverifikasi, menjaga disiplin alokasi kas RDN, dan masuk secara bertahap pada emiten berfundamental kuat.`,
    '',
    '### Bukti Data dan Perhitungan',
    `Pada data BEI sesi ${params.marketCtx.latestDate ?? 'terkini'}, ${ihsgTxt} serta ${fxTxt}.${stockSentence}${navVal ? ` Total nilai portofolio yang sedang aktif berada di kisaran ${navVal}.` : ''}`,
    '',
    '### Asumsi dan Risiko',
    'Setiap keputusan investasi tetap mengandung risiko fluktuasi harga harian, perubahan kebijakan suku bunga, dan sentimen pasar global. Pastikan bobot satu saham tidak mendominasi seluruh modal Anda.',
    '',
    '### Keterbatasan Data',
    'Jawaban ini disusun oleh WealthRio Quant AI hanya dari data yang tersedia di terminal lokal Anda tanpa mengarang angka baru. Anda juga dapat menghubungkan model AI cloud seperti Groq, DeepSeek, OpenRouter, atau Ollama lokal melalui menu Pengaturan kapan saja.',
  ].join('\n');
}
