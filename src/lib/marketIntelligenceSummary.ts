import {
  extractDomain,
  extractGroundingSources,
  type DailyBriefSource,
  type GroundedSourceInsight,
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
  sourceName?: string;
  sourceUrl?: string;
  sourceDomain?: string;
}

export interface MultiSourceInsight {
  sourceName: string;
  domain: string;
  title: string;
  url: string | null;
  topicTag: string;
  sentiment: 'Positif' | 'Netral' | 'Negatif';
  contentSummary: string;
  fromSearchGrounding: boolean;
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
  sourceDigest: MultiSourceInsight[];
  searchQueries: string[];
  groundingActive: boolean;
  cached: boolean;
  notice?: string;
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
  if (
    lower.includes('positif') ||
    lower.includes('menguat') ||
    lower.includes('melejit') ||
    lower.includes('surplus') ||
    lower.includes('net buy') ||
    lower.includes('naik')
  ) {
    return 'Positif';
  }
  if (
    lower.includes('negatif') ||
    lower.includes('tekanan') ||
    lower.includes('melemah') ||
    lower.includes('koreksi') ||
    lower.includes('net sell')
  ) {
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

function isSentimentToken(token: string): boolean {
  const lower = token.toLowerCase().trim();
  return lower === 'positif' || lower === 'netral' || lower === 'negatif';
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
      else if (h.includes('berita') || h.includes('idx') || h.includes('sumber')) currentKey = 'news';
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

  // Parse IDX News Highlights:
  // Supports both "[Nama Sumber | Sektor | Positif] Judul: Ringkasan" AND "[Sektor | Positif] Judul: Ringkasan"
  const idxNewsHighlights: IdxNewsHighlight[] = getBullets('news')
    .slice(0, 6)
    .map((line) => {
      const bracketMatch = line.match(/^\[([^\]]+)\]\s*(.+)$/);
      let sourceName: string | undefined;
      let sectorTag = 'Pasar BEI';
      let sentiment: 'Positif' | 'Netral' | 'Negatif' = normalizeIdxNewsSentiment(line);
      let body = line;

      if (bracketMatch) {
        const metaParts = bracketMatch[1].split('|').map((s) => s.trim()).filter(Boolean);
        if (metaParts.length >= 3) {
          sourceName = metaParts[0];
          sectorTag = metaParts[1];
          sentiment = normalizeIdxNewsSentiment(metaParts[2]);
        } else if (metaParts.length === 2) {
          if (isSentimentToken(metaParts[1])) {
            sectorTag = metaParts[0];
            sentiment = normalizeIdxNewsSentiment(metaParts[1]);
          } else {
            sourceName = metaParts[0];
            sectorTag = metaParts[1];
          }
        } else if (metaParts.length === 1) {
          sectorTag = metaParts[0];
        }
        body = bracketMatch[2].trim();
      }

      const colonIdx = body.indexOf(':');
      if (colonIdx > 4 && colonIdx < 130) {
        return {
          ...(sourceName ? { sourceName } : {}),
          sectorTag,
          sentiment,
          title: body.slice(0, colonIdx).trim(),
          takeaway: body.slice(colonIdx + 1).trim(),
        };
      }
      return {
        ...(sourceName ? { sourceName } : {}),
        sectorTag,
        sentiment,
        title: body.slice(0, 96).trim(),
        takeaway: body,
      };
    });

  // Parse Portfolio Impacts: "TICKER | Positif | Akumulasi Bertahap: Penjelasan..."
  const holdingMap = new Map(holdings.map((h) => [h.symbol.toUpperCase(), h]));
  const parsedImpacts: PortfolioInstrumentImpact[] = [];

  for (const line of getBullets('impact')) {
    const pipeMatch = line.match(/^([A-Z0-9^]{2,10})\s*\|\s*([^|:]+)\s*\|\s*([^:]+):\s*(.+)$/);
    if (pipeMatch) {
      const sym = pipeMatch[1].toUpperCase().trim();
      const matchedHolding = holdingMap.get(sym);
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

    const colonMatch = line.match(/^([A-Z]{4})\b\s*[:—–-]\s*(.+)$/);
    if (colonMatch) {
      const sym = colonMatch[1].toUpperCase();
      const matchedHolding = holdingMap.get(sym);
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

function titleTokenOverlapScore(a: string, b: string): number {
  const stop = new Set(['yang', 'dan', 'di', 'ke', 'dari', 'untuk', 'pada', 'dengan', 'ini', 'itu', 'idx', 'ihsg']);
  const tokensA = new Set(
    a
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((t) => t.length >= 3 && !stop.has(t))
  );
  if (tokensA.size === 0) return 0;
  const tokensB = b
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length >= 3 && !stop.has(t));
  let hits = 0;
  for (const t of tokensB) {
    if (tokensA.has(t)) hits++;
  }
  return hits;
}

function matchBestSourceForHighlight(
  h: IdxNewsHighlight,
  sourceInsights: GroundedSourceInsight[],
  liveIdxNews: MacroNewsHeadline[],
  usedUrls: Set<string>
): { url: string | null; domain: string; sourceName: string } {
  const normSource = (h.sourceName ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');

  const candidates: Array<{ url: string; domain: string; sourceName: string; title: string }> = [
    ...sourceInsights.map((s) => ({ url: s.url, domain: s.domain, sourceName: s.domain, title: s.title })),
    ...liveIdxNews.map((n) => ({
      url: n.url,
      domain: extractDomain(n.url) || n.sourceName,
      sourceName: n.sourceName,
      title: n.title,
    })),
  ];

  let best: { url: string; domain: string; sourceName: string; score: number } | null = null;
  for (const c of candidates) {
    if (usedUrls.has(c.url)) continue;
    const overlap = titleTokenOverlapScore(h.title, c.title);
    const domClean = c.domain.toLowerCase().replace(/[^a-z0-9]/g, '');
    const srcClean = c.sourceName.toLowerCase().replace(/[^a-z0-9]/g, '');
    const sourceMatch = Boolean(
      normSource && (domClean.includes(normSource) || srcClean.includes(normSource) || normSource.includes(srcClean))
    );
    const score = overlap * 10 + (sourceMatch ? 3 : 0);
    if (score >= 10 || (sourceMatch && overlap >= 1)) {
      if (!best || score > best.score) {
        best = {
          url: c.url,
          domain: c.domain,
          sourceName: h.sourceName || c.sourceName,
          score,
        };
      }
    }
  }

  if (best) {
    return { url: best.url, domain: best.domain, sourceName: best.sourceName };
  }

  // Fallback to unused source matching domain/source name
  for (const c of candidates) {
    if (usedUrls.has(c.url)) continue;
    const domClean = c.domain.toLowerCase().replace(/[^a-z0-9]/g, '');
    const srcClean = c.sourceName.toLowerCase().replace(/[^a-z0-9]/g, '');
    if (normSource && (domClean.includes(normSource) || srcClean.includes(normSource))) {
      return { url: c.url, domain: c.domain, sourceName: h.sourceName || c.sourceName };
    }
  }

  return {
    url: null,
    domain: h.sourceName ? h.sourceName.toLowerCase().replace(/\s+/g, '') : 'idx.co.id',
    sourceName: h.sourceName || 'Search Grounding',
  };
}

export function buildMultiSourceDigest(
  highlights: IdxNewsHighlight[],
  sourceInsights: GroundedSourceInsight[],
  liveIdxNews: MacroNewsHeadline[],
  groundingActive: boolean
): {
  enrichedHighlights: IdxNewsHighlight[];
  sourceDigest: MultiSourceInsight[];
} {
  const usedUrls = new Set<string>();
  const digest: MultiSourceInsight[] = [];

  const enrichedHighlights = highlights.map((h) => {
    const matched = matchBestSourceForHighlight(h, sourceInsights, liveIdxNews, usedUrls);
    if (matched.url) usedUrls.add(matched.url);
    const enriched: IdxNewsHighlight = {
      ...h,
      sourceName: matched.sourceName,
      ...(matched.url ? { sourceUrl: matched.url } : {}),
      sourceDomain: matched.domain,
    };
    digest.push({
      sourceName: matched.sourceName,
      domain: matched.domain,
      title: h.title,
      url: matched.url,
      topicTag: h.sectorTag,
      sentiment: h.sentiment,
      contentSummary: h.takeaway,
      fromSearchGrounding: groundingActive,
    });
    return enriched;
  });

  // Add remaining grounded web sources that have groundingSupports excerpts
  for (const src of sourceInsights) {
    if (digest.length >= 7) break;
    if (usedUrls.has(src.url)) continue;
    usedUrls.add(src.url);
    const snippetText = src.snippets.join(' ').trim();
    if (!snippetText && digest.some((d) => d.domain === src.domain)) continue;

    digest.push({
      sourceName: src.domain || 'Web Source',
      domain: src.domain,
      title: src.title,
      url: src.url,
      topicTag: 'Search Grounding',
      sentiment: normalizeIdxNewsSentiment(`${src.title} ${snippetText}`),
      contentSummary:
        snippetText ||
        `Sumber terverifikasi Google Search Grounding yang merujuk berita "${src.title}".`,
      fromSearchGrounding: groundingActive,
    });
  }

  // Fill up from distinct liveIdxNews publishers if fewer than 4 sources are shown
  const seenDomains = new Set(digest.map((d) => d.sourceName.toLowerCase()));
  for (const item of liveIdxNews) {
    if (digest.length >= 6) break;
    if (usedUrls.has(item.url)) continue;
    const key = item.sourceName.toLowerCase();
    if (seenDomains.has(key) && digest.length >= 4) continue;
    seenDomains.add(key);
    usedUrls.add(item.url);
    digest.push({
      sourceName: item.sourceName,
      domain: extractDomain(item.url) || item.sourceName,
      title: item.title.replace(/\s+-\s+[^-]+$/, '').trim(),
      url: item.url,
      topicTag: 'Berita IDX',
      sentiment: normalizeIdxNewsSentiment(`${item.title} ${item.snippet ?? ''}`),
      contentSummary:
        item.snippet ||
        `Laporan terkini dari ${item.sourceName} mengenai dinamika pasar modal Indonesia (${item.title}).`,
      fromSearchGrounding: false,
    });
  }

  return { enrichedHighlights, sourceDigest: digest };
}

function inferSectorTagFromText(text: string): string {
  const l = text.toLowerCase();
  if (l.includes('bank') || l.includes('bi rate') || l.includes('suku bunga') || l.includes('rupiah') || l.includes('bbca') || l.includes('bmri') || l.includes('bbri')) {
    return 'Perbankan & Makro';
  }
  if (l.includes('komoditas') || l.includes('nikel') || l.includes('batubara') || l.includes('emas') || l.includes('energi') || l.includes('admr') || l.includes('antm')) {
    return 'Energi & Komoditas';
  }
  if (l.includes('telko') || l.includes('tlkm') || l.includes('data') || l.includes('digital')) {
    return 'Infrastruktur & Telko';
  }
  if (l.includes('asing') || l.includes('net buy') || l.includes('msci') || l.includes('ihsg') || l.includes('lq45')) {
    return 'Arus Dana & Indeks';
  }
  return 'Pasar BEI';
}

export function buildResilientMultiSourceSummary(
  ctx: MarketIntelligenceSummaryContext,
  liveIdxNews: MacroNewsHeadline[],
  notice?: string
): MarketIntelligenceSummaryPayload {
  const ihsgChg = ctx.ihsg?.changePct ?? 0;
  const sentimentLabel: MarketSentimentLabel =
    ihsgChg >= 0.45 ? 'Optimis Konstruktif' : ihsgChg <= -0.45 ? 'Waspada Defensif' : 'Netral Selektif';

  const sourceNames = [...new Set(liveIdxNews.map((n) => n.sourceName).filter(Boolean))].slice(0, 4);
  const sourcesText = sourceNames.length > 0 ? sourceNames.join(', ') : 'media pasar modal Indonesia';

  const fmtPctId = (val: number) =>
    `${val >= 0 ? '+' : '-'}${Math.abs(val).toLocaleString('id-ID', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}%`;

  const ihsgCloseStr = ctx.ihsg
    ? ctx.ihsg.close.toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
    : 'terbaru';
  const ihsgPctStr = ctx.ihsg ? fmtPctId(ihsgChg) : '0,00%';
  const fxStr = ctx.usdIdr
    ? `Rp ${ctx.usdIdr.rate.toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
    : 'level stabil';
  const cashPctStr = ctx.cashPct.toLocaleString('id-ID', { minimumFractionDigits: 1, maximumFractionDigits: 1 });

  const headline =
    ihsgChg >= 0.45
      ? `IHSG menguat ${ihsgPctStr} menuju ${ihsgCloseStr} dan mendukung momentum saham inti portofolio Anda`
      : ihsgChg <= -0.45
        ? `IHSG terkoreksi ${ihsgPctStr} ke ${ihsgCloseStr} saatnya menjaga disiplin kas RDN dan risiko portofolio`
        : `IHSG bergerak konsolidasi di level ${ihsgCloseStr} membuka peluang seleksi saham unggulan secara terukur`;

  const sentimentReason = `Kesimpulan ini memadukan data BEI sesi ${ctx.latestDate ?? 'terkini'} dengan IHSG ${ihsgPctStr}, kurs USD/IDR ${fxStr}, serta rangkuman berita dari ${sourcesText}.`;

  const topLeadNews = liveIdxNews
    .slice(0, 2)
    .map((n) => `${n.sourceName} memberitakan ${n.title.replace(/\s+-\s+[^-]+$/, '').trim()}`)
    .join(' dan ');

  const dailySummary = topLeadNews
    ? `Dinamika pasar BEI hari ini menunjukkan IHSG berada di level ${ihsgCloseStr} dengan perubahan ${ihsgPctStr} serta nilai tukar USD/IDR di sekitar ${fxStr}. Dari pantauan lintas media, ${topLeadNews}. Untuk portofolio ${ctx.portfolioName} yang saat ini memiliki porsi kas RDN sebesar ${cashPctStr} persen, strategi bertahap berbasis bobot akan membantu Anda menjaga imbal hasil sekaligus meredam volatilitas.`
    : `Pada sesi BEI ${ctx.latestDate ?? 'terkini'}, IHSG berada di level ${ihsgCloseStr} dengan perubahan ${ihsgPctStr} dan kurs USD/IDR di kisaran ${fxStr}. Posisi kas RDN sebesar ${cashPctStr} persen pada portofolio ${ctx.portfolioName} memberi fleksibilitas yang sangat baik untuk melakukan rebalancing maupun masuk bertahap pada emiten berfundamental kuat.`;

  const idxNewsHighlights: IdxNewsHighlight[] = liveIdxNews.slice(0, 5).map((n) => {
    const cleanTitle = n.title.replace(/\s+-\s+[^-]+$/, '').trim();
    const sent = normalizeIdxNewsSentiment(`${cleanTitle} ${n.snippet ?? ''}`);
    return {
      title: cleanTitle,
      sourceName: n.sourceName,
      sourceUrl: n.url,
      sourceDomain: extractDomain(n.url) || n.sourceName,
      sectorTag: inferSectorTagFromText(`${cleanTitle} ${n.snippet ?? ''}`),
      sentiment: sent,
      takeaway:
        n.snippet ||
        `Dilaporkan oleh ${n.sourceName} mengenai perkembangan terbaru emiten dan sentimen pasar modal Indonesia.`,
    };
  });

  const sourceDigest: MultiSourceInsight[] = idxNewsHighlights.map((h) => ({
    sourceName: h.sourceName || 'Media Finansial',
    domain: h.sourceDomain || 'idx.co.id',
    title: h.title,
    url: h.sourceUrl ?? null,
    topicTag: h.sectorTag,
    sentiment: h.sentiment,
    contentSummary: h.takeaway,
    fromSearchGrounding: false,
  }));

  const sources: DailyBriefSource[] = liveIdxNews.slice(0, 6).map((n) => ({
    title: `${n.sourceName} ${n.title.replace(/\s+-\s+[^-]+$/, '').trim()}`.slice(0, 140),
    url: n.url,
    domain: extractDomain(n.url) || n.sourceName,
  }));

  const portfolioImpacts: PortfolioInstrumentImpact[] = ctx.holdings.slice(0, 8).map((h) => {
    const dir: InstrumentImpactDirection =
      h.dailyChangePct >= 0.4 ? 'Positif' : h.dailyChangePct <= -0.8 ? 'Tekanan' : 'Netral';
    const action =
      h.weightPct > 35 && h.unrealizedPnlPct > 12
        ? 'Ambil Profit Bertahap'
        : dir === 'Positif'
          ? 'Pertahankan Posisi'
          : dir === 'Tekanan'
            ? 'Pantau Support Ketat'
            : 'Akumulasi Bertahap';
    const weightStr = h.weightPct.toLocaleString('id-ID', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
    return {
      symbol: h.symbol,
      name: h.name,
      sectorName: h.sectorName,
      weightPct: h.weightPct,
      impactDirection: dir,
      strategyAction: action,
      catalystSummary: `Posisi ini memegang bobot ${weightStr}% pada sektor ${h.sectorName} dengan perubahan harian ${fmtPctId(h.dailyChangePct)} dan unrealized P/L sebesar ${fmtPctId(h.unrealizedPnlPct)}.`,
    };
  });

  const strategyRecommendations: StrategyRecommendationItem[] = [
    {
      horizon: 'Alokasi Kas',
      title: `Kelola penyangga kas RDN ${cashPctStr} persen secara terukur`,
      detail:
        ctx.cashPct > 35
          ? 'Porsi kas RDN Anda cukup leluasa sehingga sangat ideal untuk masuk secara bertahap pada saham blue-chip saat terjadi koreksi sehat.'
          : ctx.cashPct < 15
            ? 'Porsi kas RDN berada di bawah 15 persen sehingga sebaiknya tahan pembelian agresif dan prioritaskan stabilitas posisi inti.'
            : 'Porsi kas Anda sudah berada di zona seimbang untuk mendukung rebalancing tanpa mengganggu kekuatan posisi inti.',
    },
    {
      horizon: 'Manajemen Konsentrasi',
      title: 'Tinjau bobot posisi terbesar dan keseimbangan sektor',
      detail:
        ctx.holdings.length > 0
          ? `Perhatikan perkembangan ${ctx.holdings[0].symbol} dengan bobot ${ctx.holdings[0].weightPct.toLocaleString('id-ID', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}% terhadap arah arus dana asing dan pergerakan kurs USD/IDR di ${fxStr}.`
          : 'Mulai bangun fondasi portofolio dari dua sampai tiga emiten LQ45 yang likuid dengan ROE sehat dan rekam jejak dividen konsisten.',
    },
  ];

  return {
    headline,
    sentimentLabel,
    sentimentReason,
    dailySummary,
    idxNewsHighlights,
    portfolioImpacts,
    strategyRecommendations,
    rawMarkdown: dailySummary,
    generatedAt: new Date().toISOString(),
    model: 'wealthrio-quant-id-v2',
    marketDate: ctx.latestDate,
    portfolioId: ctx.portfolioId,
    portfolioName: ctx.portfolioName,
    holdingsCount: ctx.holdings.length,
    ihsgClose: ctx.ihsg?.close ?? null,
    ihsgChangePct: ctx.ihsg?.changePct ?? null,
    usdIdrRate: ctx.usdIdr?.rate ?? null,
    sources,
    sourceDigest,
    searchQueries: ['IHSG IDX berita terbaru', ...ctx.holdings.slice(0, 3).map((h) => `${h.symbol} saham BEI berita`)],
    groundingActive: liveIdxNews.length > 0,
    cached: false,
    ...(notice ? { notice } : {}),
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
Tugas Anda menyusun 'Market Intelligence Summary' per tanggal ${todayWib} menggunakan Google Search Grounding lintas BERBAGAI SUMBER berita finansial kredibel (seperti CNBC Indonesia, Kontan, Bisnis Indonesia, Bloomberg Technoz, Investor.id, Antara, Reuters, serta keterbukaan informasi IDX/BEI).

ATURAN BAHASA & KUALITAS:
- Gunakan Bahasa Indonesia yang persuasif, hangat, jernih, meyakinkan, dan mudah dipahami (campuran istilah teknis pasar modal standar yang langsung dijelaskan secara intuitif).
- WAJIB merangkum isi berita nyata dari beberapa sumber berbeda lewat Google Search Grounding (cantumkan nama medianya dan inti fakta/angkanya), bukan hanya judul umum.
- Kalibrasikan narasi agar membantu investor mengambil keputusan rasional (tidak menjanjikan keuntungan pasti, selalu selaraskan dengan manajemen risiko dan bobot portofolio).
- Selalu gunakan data harga/bobot aktual yang diberikan dan berita terbaru dari Google Search Grounding. Jangan mengarang angka harga atau rasio yang tidak ada.
- ${focusNote}

FORMAT OUTPUT WAJIB (gunakan persis 6 heading Markdown berikut agar mudah dibaca sistem):
## Judul Utama
(1 kalimat kuat dan persuasif yang merangkum kondisi IDX & posisi portofolio hari ini)

## Sentimen Pasar IDX
(Tulis tepat salah satu label berikut diikuti titik dua dan 1 kalimat penjelasan: "Optimis Konstruktif: ...", "Netral Selektif: ...", atau "Waspada Defensif: ...")

## Ringkasan Harian Persuasif
(2-3 paragraf singkat atau 4-5 kalimat mengalir yang menyatukan laporan lintas media berita BEI/IDX, pergerakan IHSG/Rupiah, dan sentimen investor asing/domestik dalam bahasa persuasif yang menenangkan dan mengarahkan keputusan bijak)

## Berita Terkini IDX
- [Nama Sumber Media | Nama Sektor | Positif/Netral/Negatif] Judul Berita Terkini: Ringkasan lengkap isi berita dan angka/fakta kunci yang dilaporkan sumber tersebut serta artinya bagi pergerakan saham di BEI.
(Sajikan 4 sampai 5 poin dari sumber media yang BERBEDA hasil Google Search Grounding)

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
      ? `\nBerita BEI / IDX Terkini dari Berbagai Sumber Media:\n${ctx.liveIdxNews
          .slice(0, 8)
          .map(
            (n, i) =>
              `${i + 1}. [${n.sourceName}] ${n.title}${n.snippet ? ` — Ringkasan: ${n.snippet}` : ''}`
          )
          .join('\n')}`
      : '';

  const prompt = `Gunakan Google Search untuk mencari berita terkini Bursa Efek Indonesia (IDX/BEI) dari berbagai sumber media finansial terpercaya hari ini (${todayWib}), sentimen pasar saham Indonesia, arus dana asing, kebijakan BI/Rupiah, serta berita korporasi terbaru terkait emiten portofolio berikut.

Data Pasar BEI Terakhir (${ctx.latestDate ?? todayWib}):
- ${ihsgLine}
- ${lq45Line}
- ${fxLine}

Profil Portofolio Aktif "${ctx.portfolioName}" (Total Nilai: Rp ${Math.round(ctx.totalValueIdr).toLocaleString('id-ID')}, Kas RDN: ${ctx.cashPct.toFixed(1)}%):
${holdingsBlock}${newsBlock}

Susun 'Market Intelligence Summary' lengkap sesuai persis 6 heading di atas dengan sintesis isi berita dari berbagai sumber media dan analisis dampak spesifik pada tiap saham portofolio saya.`;

  return { systemInstruction, prompt };
}

export { extractGroundingSources };
