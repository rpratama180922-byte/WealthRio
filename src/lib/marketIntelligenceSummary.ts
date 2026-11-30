import {
  extractGroundingSources,
  type DailyBriefSource,
  type MacroNewsHeadline,
} from './dailyBrief.ts';

export type MarketSentimentLabel = 'Optimis Konstruktif' | 'Netral Selektif' | 'Waspada Defensif';
export type InstrumentImpactDirection = 'Positif' | 'Netral' | 'Tekanan';
export type StrategyFocusMode = 'ALL' | 'OPPORTUNITY' | 'RISK';

export interface PortfolioHoldingInput {
  symbol: string;
  name: string;
  sectorName: string;
  weightPct: number;
  dailyChangePct: number;
  unrealizedPnlPct: number;
  marketValue: number;
}

export interface MarketIntelligenceSummaryContext {
  latestDate: string | null;
  ihsg: { close: number; changePct: number } | null;
  lq45: { close: number; changePct: number } | null;
  usdIdr: { rate: number; date: string } | null;
  portfolioId: string;
  portfolioName: string;
  totalValueIdr: number;
  cashPct: number;
  holdings: PortfolioHoldingInput[];
  liveIdxNews?: MacroNewsHeadline[];
  focusMode?: StrategyFocusMode;
}

export interface IdxNewsHighlight {
  title: string;
  sectorTag: string;
  sentiment: 'Positif' | 'Netral' | 'Negatif';
  takeaway: string;
}

export interface PortfolioInstrumentImpact {
  symbol: string;
  name: string;
  sectorName: string;
  weightPct: number;
  impactDirection: InstrumentImpactDirection;
  strategyAction: string;
  catalystSummary: string;
}

export interface StrategyRecommendationItem {
  horizon: string;
  title: string;
  detail: string;
}

export interface ParsedMarketIntelligenceSummary {
  headline: string;
  sentimentLabel: MarketSentimentLabel;
  sentimentReason: string;
  dailySummary: string;
  idxNewsHighlights: IdxNewsHighlight[];
  portfolioImpacts: PortfolioInstrumentImpact[];
  strategyRecommendations: StrategyRecommendationItem[];
  rawMarkdown: string;
}

export interface MarketIntelligenceSummaryPayload extends ParsedMarketIntelligenceSummary {
  generatedAt: string;
  model: string;
  marketDate: string | null;
  portfolioId: string;
  portfolioName: string;
  holdingsCount: number;
  ihsgClose: number | null;
  ihsgChangePct: number | null;
  usdIdrRate: number | null;
  sources: DailyBriefSource[];
  searchQueries: string[];
  groundingActive: boolean;
  cached: boolean;
}

function cleanLine(line: string): string {
  return line
    .replace(/^\s*[-*•]\s+/, '')
    .replace(/^\s*\d+[.)]\s+/, '')
    .replace(/\*\*/g, '')
    .trim();
}

export function normalizeSentimentLabel(text: string): MarketSentimentLabel {
  const lower = text.toLowerCase();
  if (lower.includes('optimis') || lower.includes('konstruktif') || lower.includes('bullish')) {
    return 'Optimis Konstruktif';
  }
  if (
    lower.includes('waspada') ||
    lower.includes('defensif') ||
    lower.includes('tekanan') ||
    lower.includes('risk-off')
  ) {
    return 'Waspada Defensif';
  }
  return 'Netral Selektif';
}

function normalizeIdxNewsSentiment(text: string): 'Positif' | 'Netral' | 'Negatif' {
  const lower = text.toLowerCase();
  if (lower.includes('positif') || lower.includes('menguat') || lower.includes('surplus') || lower.includes('naik')) {
    return 'Positif';
  }
  if (lower.includes('negatif') || lower.includes('tekanan') || lower.includes('melemah') || lower.includes('koreksi')) {
    return 'Negatif';
  }
  return 'Netral';
}

function normalizeImpactDirection(text: string): InstrumentImpactDirection {
  const lower = text.toLowerCase();
  if (lower.includes('positif') || lower.includes('diuntungkan') || lower.includes('katalis baik') || lower.includes('tailwind')) {
    return 'Positif';
  }
  if (lower.includes('tekanan') || lower.includes('negatif') || lower.includes('headwind') || lower.includes('risiko turun')) {
    return 'Tekanan';
  }
  return 'Netral';
}

export function parseMarketIntelligenceMarkdown(
  rawText: string,
  holdings: PortfolioHoldingInput[]
): ParsedMarketIntelligenceSummary {
  const trimmed = (rawText || '').trim();
  const sections = new Map<string, string[]>();
  let currentKey = 'intro';

  for (const rawLine of trimmed.split(/\r?\n/)) {
    const headingMatch = rawLine.match(/^\s*#{1,4}\s+(.+)$/);
    if (headingMatch) {
      const h = headingMatch[1].toLowerCase().trim();
      if (h.includes('judul')) currentKey = 'headline';
      else if (h.includes('sentimen')) currentKey = 'sentiment';
      else if (h.includes('ringkasan')) currentKey = 'summary';
      else if (h.includes('rekomendasi') || h.includes('strategi')) currentKey = 'strategy';
      else if (h.includes('dampak') || h.includes('instrumen') || h.includes('portofolio')) currentKey = 'impact';
      else if (h.includes('berita') || h.includes('idx')) currentKey = 'news';
      else currentKey = h;
      continue;
    }
    const arr = sections.get(currentKey) ?? [];
    arr.push(rawLine);
    sections.set(currentKey, arr);
  }

  const getParagraph = (key: string): string =>
    (sections.get(key) ?? [])
      .map((l) => l.replace(/\*\*/g, '').trim())
      .filter(Boolean)
      .join(' ')
      .trim();

  const getBullets = (key: string): string[] =>
    (sections.get(key) ?? [])
      .map((l) => l.trim())
      .filter((l) => Boolean(l))
      .map(cleanLine)
      .filter((l) => l.length > 4);

  const headline =
    getParagraph('headline') ||
    trimmed
      .split(/\r?\n/)
      .map((l) => cleanLine(l.replace(/^#+\s*/, '')))
      .find((l) => l.length > 10) ||
    'Market Intelligence Summary BEI & Dampak Portofolio Hari Ini';

  const sentimentRaw = getParagraph('sentiment');
  const sentimentLabel = normalizeSentimentLabel(sentimentRaw || headline);
  const sentimentReason = sentimentRaw
    .replace(/^(Optimis Konstruktif|Netral Selektif|Waspada Defensif)\s*[:—–-]?\s*/i, '')
    .trim();

  let dailySummary = getParagraph('summary');
  if (!dailySummary) {
    const introLines = (sections.get('intro') ?? [])
      .map((l) => l.replace(/\*\*/g, '').trim())
      .filter(Boolean);
    dailySummary = introLines.slice(0, 3).join(' ');
  }
  if (!dailySummary) {
    dailySummary = trimmed.replace(/#+\s*/g, '').replace(/\*\*/g, '').slice(0, 480);
  }

  // Parse IDX News Highlights: "[Sektor | Positif] Judul: Ringkasan"
  const idxNewsHighlights: IdxNewsHighlight[] = getBullets('news')
    .slice(0, 5)
    .map((line) => {
      const bracketMatch = line.match(/^\[([^\]]+)\]\s*(.+)$/);
      let sectorTag = 'Pasar BEI';
      let sentiment: 'Positif' | 'Netral' | 'Negatif' = normalizeIdxNewsSentiment(line);
      let body = line;

      if (bracketMatch) {
        const metaParts = bracketMatch[1].split('|').map((s) => s.trim());
        if (metaParts[0]) sectorTag = metaParts[0];
        if (metaParts[1]) sentiment = normalizeIdxNewsSentiment(metaParts[1]);
        body = bracketMatch[2].trim();
      }

      const colonIdx = body.indexOf(':');
      if (colonIdx > 4 && colonIdx < 120) {
        return {
          sectorTag,
          sentiment,
          title: body.slice(0, colonIdx).trim(),
          takeaway: body.slice(colonIdx + 1).trim(),
        };
      }
      return {
        sectorTag,
        sentiment,
        title: body.slice(0, 96).trim(),
        takeaway: body,
      };
    });

  // Parse Portfolio Impacts: "TICKER | Positif | Akumulasi Bertahap: Penjelasan..."
  const holdingMap = new Map(holdings.map((h) => [h.symbol.toUpperCase(), h]));
  const parsedImpacts: PortfolioInstrumentImpact[] = [];
  const seenSymbols = new Set<string>();

  for (const line of getBullets('impact')) {
    const pipeMatch = line.match(/^([A-Z0-9^]{2,10})\s*\|\s*([^|:]+)\s*\|\s*([^:]+):\s*(.+)$/);
    if (pipeMatch) {
      const sym = pipeMatch[1].toUpperCase().trim();
      const matchedHolding = holdingMap.get(sym);
      seenSymbols.add(sym);
      parsedImpacts.push({
        symbol: sym,
        name: matchedHolding?.name ?? sym,
        sectorName: matchedHolding?.sectorName ?? 'BEI',
        weightPct: matchedHolding?.weightPct ?? 0,
        impactDirection: normalizeImpactDirection(pipeMatch[2]),
        strategyAction: pipeMatch[3].trim(),
        catalystSummary: pipeMatch[4].trim(),
      });
      continue;
    }

    // Fallback loose match by holding symbol prefix "BBCA: ..."
    const colonMatch = line.match(/^([A-Z]{4})\b\s*[:—–-]\s*(.+)$/);
    if (colonMatch) {
      const sym = colonMatch[1].toUpperCase();
      const matchedHolding = holdingMap.get(sym);
      seenSymbols.add(sym);
      parsedImpacts.push({
        symbol: sym,
        name: matchedHolding?.name ?? sym,
        sectorName: matchedHolding?.sectorName ?? 'BEI',
        weightPct: matchedHolding?.weightPct ?? 0,
        impactDirection: normalizeImpactDirection(line),
        strategyAction: 'Pantau Ketat',
        catalystSummary: colonMatch[2].trim(),
      });
    }
  }

  // Parse Strategy Recommendations: "[Horizon] Judul: Penjelasan"
  const strategyRecommendations: StrategyRecommendationItem[] = getBullets('strategy')
    .slice(0, 5)
    .map((line) => {
      const bracketMatch = line.match(/^\[([^\]]+)\]\s*(.+)$/);
      let horizon = 'Taktis Portofolio';
      let body = line;
      if (bracketMatch) {
        horizon = bracketMatch[1].trim();
        body = bracketMatch[2].trim();
      }
      const colonIdx = body.indexOf(':');
      if (colonIdx > 4 && colonIdx < 110) {
        return {
          horizon,
          title: body.slice(0, colonIdx).trim(),
          detail: body.slice(colonIdx + 1).trim(),
        };
      }
      return {
        horizon,
        title: 'Langkah Strategis',
        detail: body,
      };
    });

  return {
    headline,
    sentimentLabel,
    sentimentReason,
    dailySummary,
    idxNewsHighlights,
    portfolioImpacts: parsedImpacts,
    strategyRecommendations,
    rawMarkdown: trimmed,
  };
}

export function buildMarketIntelligenceSummaryPrompt(
  ctx: MarketIntelligenceSummaryContext,
  todayWib: string
): {
  systemInstruction: string;
  prompt: string;
} {
  const focusNote =
    ctx.focusMode === 'OPPORTUNITY'
      ? 'Prioritaskan pencarian peluang akumulasi, rotasi sektor unggulan, dan momentum positif IDX.'
      : ctx.focusMode === 'RISK'
        ? 'Prioritaskan identifikasi risiko makro, arus keluar asing, tekanan nilai tukar, dan langkah proteksi portofolio.'
        : 'Seimbangkan antara membaca peluang pertumbuhan dan menjaga mitigasi risiko portofolio secara disiplin.';

  const systemInstruction = `Anda adalah Chief Market Strategist & Portfolio Advisor pasar modal Indonesia (BEI / IDX) di WealthTerminal.
Tugas Anda menyusun 'Market Intelligence Summary' per tanggal ${todayWib} menggunakan hasil pencarian Google Search Grounding terkini tentang berita IDX/BEI, IHSG, kebijakan Bank Indonesia, Rupiah, dan berita emiten terkait.

ATURAN BAHASA & KUALITAS:
- Gunakan Bahasa Indonesia yang persuasif, hangat, jernih, meyakinkan, dan mudah dipahami (campuran istilah teknis pasar modal standar yang langsung dijelaskan secara intuitif).
- Kalibrasikan narasi agar membantu investor mengambil keputusan rasional (tidak menjanjikan keuntungan pasti, selalu selaraskan dengan manajemen risiko dan bobot portofolio).
- Selalu gunakan data harga/bobot aktual yang diberikan dan berita terbaru dari Google Search Grounding. Jangan mengarang angka harga atau rasio yang tidak ada.
- ${focusNote}

FORMAT OUTPUT WAJIB (gunakan persis 6 heading Markdown berikut agar mudah dibaca sistem):
## Judul Utama
(1 kalimat kuat dan persuasif yang merangkum kondisi IDX & posisi portofolio hari ini)

## Sentimen Pasar IDX
(Tulis tepat salah satu label berikut diikuti titik dua dan 1 kalimat penjelasan: "Optimis Konstruktif: ...", "Netral Selektif: ...", atau "Waspada Defensif: ...")

## Ringkasan Harian Persuasif
(2-3 paragraf singkat atau 4-5 kalimat mengalir yang menyatukan berita terkini BEI/IDX, pergerakan IHSG/Rupiah, dan sentimen investor asing/domestik dalam bahasa persuasif yang menenangkan dan mengarahkan keputusan bijak)

## Berita Terkini IDX
- [Nama Sektor | Positif/Netral/Negatif] Judul Singkat Berita Terkini: Ringkasan inti berita dan artinya bagi pergerakan saham di BEI.
(Sajikan 3 sampai 4 poin berita terbaru dari IDX/ekonomi Indonesia hasil Google Search)

## Dampak Terhadap Saham Portofolio
- KODE_SAHAM | Positif/Netral/Tekanan | Akumulasi Bertahap/Pertahankan (Hold)/Trim Parsial/Pantau Ketat: Penjelasan konkret bagaimana berita IDX & sentimen hari ini memengaruhi emiten ini di portofolio Anda.
(Wajib bahas seluruh saham utama dalam daftar portofolio pengguna, maksimal 8 emiten. Jika portofolio belum memiliki saham, analisis 3 saham unggulan LQ45/IDX30 sebagai kandidat entry dari kas RDN.)

## Rekomendasi Strategi Portofolio
- [Jangka Pendek / Menengah / Alokasi Kas] Judul Strategi Konkret: Alasan berbasis sentimen IDX saat ini dan langkah eksekusi praktis yang bisa langsung dilakukan investor.`;

  const ihsgLine = ctx.ihsg
    ? `IHSG (^JKSE): ${ctx.ihsg.close.toLocaleString('id-ID', { maximumFractionDigits: 2 })} (${ctx.ihsg.changePct >= 0 ? '+' : ''}${ctx.ihsg.changePct.toFixed(2)}%)`
    : 'IHSG: data belum tersedia';
  const lq45Line = ctx.lq45
    ? `LQ45: ${ctx.lq45.close.toLocaleString('id-ID', { maximumFractionDigits: 2 })} (${ctx.lq45.changePct >= 0 ? '+' : ''}${ctx.lq45.changePct.toFixed(2)}%)`
    : 'LQ45: —';
  const fxLine = ctx.usdIdr
    ? `Kurs USD/IDR: Rp ${ctx.usdIdr.rate.toLocaleString('id-ID', { maximumFractionDigits: 0 })} (per ${ctx.usdIdr.date})`
    : 'Kurs USD/IDR: —';

  const holdingsBlock =
    ctx.holdings.length > 0
      ? ctx.holdings
          .slice(0, 8)
          .map(
            (h) =>
              `- ${h.symbol} (${h.name}, Sektor ${h.sectorName}): bobot ${h.weightPct.toFixed(1)}%, perubahan harian ${h.dailyChangePct >= 0 ? '+' : ''}${h.dailyChangePct.toFixed(2)}%, unrealized P/L ${h.unrealizedPnlPct >= 0 ? '+' : ''}${h.unrealizedPnlPct.toFixed(2)}%`
          )
          .join('\n')
      : '- Portofolio saat ini berada di posisi 100% Kas RDN (belum memegang saham individual).';

  const newsBlock =
    ctx.liveIdxNews && ctx.liveIdxNews.length > 0
      ? `\nTajuk Berita BEI / IDX Terkini dari Feed:\n${ctx.liveIdxNews
          .slice(0, 6)
          .map((n, i) => `${i + 1}. ${n.title} (${n.sourceName})`)
          .join('\n')}`
      : '';

  const prompt = `Gunakan Google Search untuk mencari berita terkini Bursa Efek Indonesia (IDX/BEI), sentimen pasar saham Indonesia hari ini (${todayWib}), arus dana asing, kebijakan BI/Rupiah, serta berita korporasi terbaru terkait emiten portofolio berikut.

Data Pasar BEI Terakhir (${ctx.latestDate ?? todayWib}):
- ${ihsgLine}
- ${lq45Line}
- ${fxLine}

Profil Portofolio Aktif "${ctx.portfolioName}" (Total Nilai: Rp ${Math.round(ctx.totalValueIdr).toLocaleString('id-ID')}, Kas RDN: ${ctx.cashPct.toFixed(1)}%):
${holdingsBlock}${newsBlock}

Susun 'Market Intelligence Summary' lengkap sesuai persis 6 heading di atas dengan bahasa persuasif dan analisis dampak spesifik pada tiap saham portofolio saya.`;

  return { systemInstruction, prompt };
}

export { extractGroundingSources };
