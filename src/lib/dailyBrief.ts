export interface DailyBriefSource {
  title: string;
  url: string;
  domain: string;
}

export interface GroundedSourceInsight extends DailyBriefSource {
  snippets: string[];
}

export interface MacroNewsHeadline {
  title: string;
  url: string;
  sourceName: string;
  publishedAt: string | null;
  snippet?: string;
}

export interface DailyBriefMarketContext {
  latestDate: string | null;
  ihsg: { close: number; changePct: number } | null;
  lq45: { close: number; changePct: number } | null;
  usdIdr: { rate: number; date: string } | null;
  topGainers: Array<{ symbol: string; name: string; changePct: number; sector: string }>;
  topLosers: Array<{ symbol: string; name: string; changePct: number; sector: string }>;
  liveNews?: MacroNewsHeadline[];
  focusHorizon?: string;
}

export type MarketTone = 'Optimis Terukur' | 'Netral Waspada' | 'Defensif Selektif';

export interface ParsedDailyBrief {
  headline: string;
  summary: string;
  macroPoints: string[];
  actionTakeaways: string[];
  tone: MarketTone;
  toneReason: string;
  rawMarkdown: string;
}

export interface DailyBriefPayload extends ParsedDailyBrief {
  generatedAt: string;
  model: string;
  marketDate: string | null;
  ihsgClose: number | null;
  ihsgChangePct: number | null;
  usdIdrRate: number | null;
  sources: DailyBriefSource[];
  searchQueries: string[];
  cached: boolean;
  notice?: string;
}

export function extractDomain(rawUrl: string): string {
  try {
    const u = new URL(rawUrl);
    return u.hostname.replace(/^www\./i, '');
  } catch {
    return '';
  }
}

function decodeXmlEntities(str: string): string {
  return str
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/&nbsp;/gi, ' ')
    .trim();
}

function cleanRssSnippet(rawDesc: string, title: string): string {
  const decoded = decodeXmlEntities(rawDesc)
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!decoded) return '';
  const normTitle = title.replace(/\s+-\s+[^-]+$/, '').trim().toLowerCase();
  if (decoded.toLowerCase() === normTitle || decoded.length < 18) return '';
  return decoded.slice(0, 320);
}

export function parseRssNewsItems(xml: string, limit = 8): MacroNewsHeadline[] {
  if (!xml || typeof xml !== 'string') return [];
  const items: MacroNewsHeadline[] = [];
  const seenTitles = new Set<string>();
  const itemMatches = xml.matchAll(/<item>([\s\S]*?)<\/item>/gi);

  for (const match of itemMatches) {
    const block = match[1];
    const titleRaw = block.match(/<title>([\s\S]*?)<\/title>/i)?.[1] ?? '';
    const linkRaw = block.match(/<link>([\s\S]*?)<\/link>/i)?.[1] ?? '';
    const pubDateRaw = block.match(/<pubDate>([\s\S]*?)<\/pubDate>/i)?.[1] ?? '';
    const sourceRaw = block.match(/<source[^>]*>([\s\S]*?)<\/source>/i)?.[1] ?? '';
    const descRaw = block.match(/<description>([\s\S]*?)<\/description>/i)?.[1] ?? '';

    const title = decodeXmlEntities(titleRaw);
    const url = decodeXmlEntities(linkRaw);
    const sourceName = decodeXmlEntities(sourceRaw) || extractDomain(url) || 'Berita Ekonomi';
    const publishedAt = pubDateRaw ? decodeXmlEntities(pubDateRaw) : null;
    const snippet = cleanRssSnippet(descRaw, title);

    if (!title || !/^https?:\/\//i.test(url)) continue;
    const normKey = title.toLowerCase();
    if (seenTitles.has(normKey)) continue;
    seenTitles.add(normKey);

    items.push({ title, url, sourceName, publishedAt, ...(snippet ? { snippet } : {}) });
    if (items.length >= limit) break;
  }

  return items;
}

export function extractGroundingSources(
  groundingMetadata: unknown,
  fallbackNews: MacroNewsHeadline[] = []
): {
  sources: DailyBriefSource[];
  searchQueries: string[];
  sourceInsights: GroundedSourceInsight[];
} {
  const seenUrls = new Set<string>();
  const sources: DailyBriefSource[] = [];
  const chunkIndexToSource = new Map<number, GroundedSourceInsight>();

  if (groundingMetadata && typeof groundingMetadata === 'object') {
    const meta = groundingMetadata as {
      groundingChunks?: Array<{ web?: { uri?: string; title?: string } }>;
      groundingSupports?: Array<{
        segment?: { text?: string };
        groundingChunkIndices?: number[];
      }>;
      webSearchQueries?: unknown;
    };

    const chunks = meta.groundingChunks ?? [];
    chunks.forEach((chunk, idx) => {
      const uri = chunk?.web?.uri?.trim();
      if (!uri || !/^https?:\/\//i.test(uri)) return;
      const domain = extractDomain(uri);
      const title = (chunk?.web?.title?.trim() || domain || 'Sumber Berita Ekonomi').slice(0, 140);

      if (!seenUrls.has(uri) && sources.length < 8) {
        seenUrls.add(uri);
        const entry: GroundedSourceInsight = { title, url: uri, domain, snippets: [] };
        sources.push({ title, url: uri, domain });
        chunkIndexToSource.set(idx, entry);
      } else {
        const existing = [...chunkIndexToSource.values()].find((s) => s.url === uri);
        if (existing) chunkIndexToSource.set(idx, existing);
      }
    });

    for (const sup of meta.groundingSupports ?? []) {
      const segText = sup?.segment?.text?.replace(/\s+/g, ' ').trim();
      if (!segText || segText.length < 16) continue;
      for (const idx of sup.groundingChunkIndices ?? []) {
        const target = chunkIndexToSource.get(idx);
        if (target && target.snippets.length < 3 && !target.snippets.includes(segText)) {
          target.snippets.push(segText.slice(0, 260));
        }
      }
    }

    const searchQueries = Array.isArray(meta.webSearchQueries)
      ? meta.webSearchQueries
          .filter((q): q is string => typeof q === 'string' && q.trim().length > 0)
          .slice(0, 6)
      : [];

    if (sources.length > 0) {
      const uniqueInsights: GroundedSourceInsight[] = [];
      const seenInsightUrls = new Set<string>();
      for (const entry of chunkIndexToSource.values()) {
        if (!seenInsightUrls.has(entry.url)) {
          seenInsightUrls.add(entry.url);
          uniqueInsights.push(entry);
        }
      }
      return { sources, searchQueries, sourceInsights: uniqueInsights };
    }

    for (const item of fallbackNews) {
      if (seenUrls.has(item.url)) continue;
      seenUrls.add(item.url);
      sources.push({
        title: item.title.slice(0, 140),
        url: item.url,
        domain: item.sourceName || extractDomain(item.url),
      });
      if (sources.length >= 6) break;
    }

    return {
      sources,
      searchQueries,
      sourceInsights: sources.map((s) => {
        const fb = fallbackNews.find((f) => f.url === s.url);
        return { ...s, snippets: fb?.snippet ? [fb.snippet] : [] };
      }),
    };
  }

  for (const item of fallbackNews) {
    if (seenUrls.has(item.url)) continue;
    seenUrls.add(item.url);
    sources.push({
      title: item.title.slice(0, 140),
      url: item.url,
      domain: item.sourceName || extractDomain(item.url),
    });
    if (sources.length >= 6) break;
  }

  return {
    sources,
    searchQueries: [],
    sourceInsights: sources.map((s) => {
      const fb = fallbackNews.find((f) => f.url === s.url);
      return { ...s, snippets: fb?.snippet ? [fb.snippet] : [] };
    }),
  };
}

function cleanBulletLine(line: string): string {
  return line
    .replace(/^\s*[-*•]\s+/, '')
    .replace(/^\s*\d+[.)]\s+/, '')
    .replace(/\*\*/g, '')
    .trim();
}

export function normalizeMarketTone(text: string): MarketTone {
  const lower = text.toLowerCase();
  if (lower.includes('optimis') || lower.includes('konstruktif') || lower.includes('bullish')) {
    return 'Optimis Terukur';
  }
  if (lower.includes('defensif') || lower.includes('hati-hati') || lower.includes('risk-off') || lower.includes('tekanan')) {
    return 'Defensif Selektif';
  }
  return 'Netral Waspada';
}

export function parseDailyBriefMarkdown(rawText: string): ParsedDailyBrief {
  const trimmed = (rawText || '').trim();
  const sections = new Map<string, string[]>();
  let currentKey = 'intro';

  for (const rawLine of trimmed.split(/\r?\n/)) {
    const headingMatch = rawLine.match(/^\s*#{1,4}\s+(.+)$/);
    if (headingMatch) {
      const heading = headingMatch[1].toLowerCase().trim();
      if (heading.includes('judul')) currentKey = 'headline';
      else if (heading.includes('ringkasan')) currentKey = 'summary';
      else if (heading.includes('poin makro') || heading.includes('makro')) currentKey = 'macro';
      else if (heading.includes('peluang') || heading.includes('langkah')) currentKey = 'action';
      else if (heading.includes('nada') || heading.includes('sentimen')) currentKey = 'tone';
      else currentKey = heading;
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
      .map(cleanBulletLine)
      .filter((l) => l.length > 4);

  const headline =
    getParagraph('headline') ||
    trimmed
      .split(/\r?\n/)
      .map((l) => cleanBulletLine(l.replace(/^#+\s*/, '')))
      .find((l) => l.length > 10) ||
    'Ringkasan Makro & Peluang Pasar Modal Indonesia Hari Ini';

  let summary = getParagraph('summary');
  if (!summary) {
    const introLines = (sections.get('intro') ?? [])
      .map((l) => l.replace(/\*\*/g, '').trim())
      .filter(Boolean);
    summary = introLines.slice(0, 3).join(' ');
  }
  if (!summary) {
    summary = trimmed.replace(/#+\s*/g, '').replace(/\*\*/g, '').slice(0, 420);
  }

  const macroPoints = getBullets('macro').slice(0, 5);
  const actionTakeaways = getBullets('action').slice(0, 4);
  const toneRaw = getParagraph('tone');
  const tone = normalizeMarketTone(toneRaw || `${headline} ${summary}`);
  const toneReason = toneRaw
    .replace(/^(Optimis Terukur|Netral Waspada|Defensif Selektif)\s*[:—–-]?\s*/i, '')
    .trim();

  return {
    headline,
    summary,
    macroPoints,
    actionTakeaways,
    tone,
    toneReason,
    rawMarkdown: trimmed,
  };
}

export function buildDailyBriefPrompt(ctx: DailyBriefMarketContext, todayIso: string): {
  systemInstruction: string;
  prompt: string;
} {
  const systemInstruction = `Anda adalah Penasihat Strategi Makro & Pasar Modal Indonesia di WealthTerminal yang menyapa investor dengan BAHASA PERSUASIF SEDERHANA.

GAYA BAHASA WAJIB:
- Gunakan Bahasa Indonesia yang hangat, lugas, jernih, optimis namun tetap realistis, serta mudah dipahami oleh investor pemula maupun berpengalaman.
- Hindari jargon rumit tanpa penjelasan. Jika menyebut istilah seperti BI-Rate, The Fed, inflasi, atau arus dana asing, jelaskan langsung dalam 1 anak kalimat apa artinya bagi kantong dan saham investor.
- Gunakan kalimat aktif yang mengajak investor tetap tenang, disiplin, dan cermat membaca peluang (persuasif sederhana, tidak menggurui, tidak menjanjikan profit pasti).
- Rujuk berita makro ekonomi Indonesia & global TERKINI per tanggal ${todayIso} dari berita terverifikasi yang disediakan dan/atau Google Search (kebijakan Bank Indonesia, nilai tukar Rupiah, The Fed, fiskal/APBN, inflasi, komoditas, arus dana asing).
- Jangan pernah mengarang angka baru. Selalu gunakan data BEI dan berita terverifikasi yang disertakan.

FORMAT OUTPUT WAJIB (gunakan persis 5 heading Markdown berikut):
## Judul Utama
(1 kalimat singkat yang kuat, jelas, dan menarik perhatian)

## Ringkasan Cepat Pasar
(2-3 kalimat mengalir dalam bahasa sederhana tentang gambaran besar ekonomi & pasar saham Indonesia hari ini serta kenapa hal ini penting diperhatikan investor)

## Poin Makro Penting
- (3 hingga 4 poin singkat; masing-masing memuat isu makro terkini + dampak langsungnya ke sektor/saham BEI)

## Peluang & Langkah Bijak Investor
- (2 hingga 3 langkah praktis yang persuasif namun bertanggung jawab: misal sektor yang patut dipantau, pentingnya menabung bertahap/disiplin kas, atau diversifikasi)

## Nada Pasar
(Tulis tepat satu label: "Optimis Terukur", "Netral Waspada", atau "Defensif Selektif" diikuti tanda titik dua dan 1 kalimat alasan sederhana)`;

  const ihsgLine = ctx.ihsg
    ? `IHSG (^JKSE): ${ctx.ihsg.close.toLocaleString('id-ID', { maximumFractionDigits: 2 })} (${ctx.ihsg.changePct >= 0 ? '+' : ''}${ctx.ihsg.changePct.toFixed(2)}%)`
    : 'IHSG: data belum tersedia';
  const lq45Line = ctx.lq45
    ? `LQ45: ${ctx.lq45.close.toLocaleString('id-ID', { maximumFractionDigits: 2 })} (${ctx.lq45.changePct >= 0 ? '+' : ''}${ctx.lq45.changePct.toFixed(2)}%)`
    : 'LQ45: —';
  const fxLine = ctx.usdIdr
    ? `Kurs USD/IDR: Rp ${ctx.usdIdr.rate.toLocaleString('id-ID', { maximumFractionDigits: 0 })} (per ${ctx.usdIdr.date})`
    : 'Kurs USD/IDR: —';

  const gainersStr = ctx.topGainers.length
    ? ctx.topGainers.map((g) => `${g.symbol} (${g.sector}, +${g.changePct.toFixed(2)}%)`).join(', ')
    : '—';
  const losersStr = ctx.topLosers.length
    ? ctx.topLosers.map((l) => `${l.symbol} (${l.sector}, ${l.changePct.toFixed(2)}%)`).join(', ')
    : '—';

  const liveNewsBlock =
    ctx.liveNews && ctx.liveNews.length > 0
      ? `\nBerita Makro Ekonomi & Pasar Modal Indonesia Terkini (${todayIso}):\n${ctx.liveNews
          .map((n, i) => `${i + 1}. ${n.title} (${n.sourceName}${n.publishedAt ? `, ${n.publishedAt}` : ''})`)
          .join('\n')}`
      : '';

  const prompt = `Susun 'Daily Intelligence Brief' pasar modal Indonesia per tanggal ${todayIso} dengan bahasa persuasif sederhana.

Data BEI terverifikasi di terminal (tanggal data terakhir: ${ctx.latestDate ?? todayIso}):
- ${ihsgLine}
- ${lq45Line}
- ${fxLine}
- Penguat utama BEI: ${gainersStr}
- Penekan utama BEI: ${losersStr}${liveNewsBlock}
${ctx.focusHorizon ? `\n- Fokus tambahan pengguna: ${ctx.focusHorizon}` : ''}

Rangkum inti berita makro terkini di atas dan hubungkan dengan pergerakan IHSG, Rupiah, serta sektor unggulan BEI dalam bahasa persuasif sederhana sesuai 5 format bagian di atas.`;

  return { systemInstruction, prompt };
}

export function buildResilientDailyBrief(
  ctx: DailyBriefMarketContext,
  liveNews: MacroNewsHeadline[],
  notice?: string
): DailyBriefPayload {
  const ihsgClose = ctx.ihsg?.close ?? null;
  const ihsgChangePct = ctx.ihsg?.changePct ?? null;
  const usdIdrRate = ctx.usdIdr?.rate ?? null;

  const tone: MarketTone =
    ihsgChangePct !== null && ihsgChangePct >= 0.35
      ? 'Optimis Terukur'
      : ihsgChangePct !== null && ihsgChangePct <= -0.65
        ? 'Defensif Selektif'
        : 'Netral Waspada';

  const fmtPctId = (val: number) =>
    `${val >= 0 ? '+' : '-'}${Math.abs(val).toLocaleString('id-ID', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}%`;

  const fmtRpId = (val: number) =>
    `Rp ${Math.abs(val).toLocaleString('id-ID', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;

  const ihsgStr =
    ihsgClose !== null
      ? `IHSG berada di level ${ihsgClose.toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} dengan perubahan ${fmtPctId(ihsgChangePct ?? 0)}`
      : 'pergerakan IHSG sedang berada dalam fase konsolidasi';
  const fxStr =
    usdIdrRate !== null
      ? `kurs USD/IDR di kisaran ${fmtRpId(usdIdrRate)}`
      : 'nilai tukar Rupiah yang terus dicermati pelaku pasar';

  const leadGainer = ctx.topGainers[0];
  const leadLoser = ctx.topLosers[0];

  const headline =
    tone === 'Optimis Terukur'
      ? `IHSG menguat terukur dan membuka peluang akumulasi bertahap pada sektor ${leadGainer?.sector ?? 'unggulan'}`
      : tone === 'Defensif Selektif'
        ? 'Pasar bergerak selektif sehingga disiplin kas RDN dan kualitas fundamental menjadi kunci utama'
        : 'IHSG berkonsolidasi terkendali dan memberi ruang bagi investor untuk memilih saham bernilai wajar';

  const topHeadlineClean = liveNews[0]?.title.replace(/\s+-\s+[^-]+$/, '').trim();
  const focusClause = ctx.focusHorizon
    ? ` Fokus perhatian hari ini juga diarahkan pada ${ctx.focusHorizon.toLowerCase()}.`
    : '';

  const summary = `Pada sesi BEI ${ctx.latestDate ?? 'terbaru'}, ${ihsgStr} disertai ${fxStr}.${
    topHeadlineClean
      ? ` Sorotan media ekonomi saat ini turut menyoroti ${topHeadlineClean} dari ${liveNews[0].sourceName}.`
      : ''
  } Kondisi seperti ini paling efektif dihadapi dengan langkah tenang, menjaga cadangan kas RDN tetap sehat, dan memprioritaskan emiten berfundamental kuat dengan likuiditas tinggi.${focusClause}`;

  const macroPoints: string[] = [];
  if (liveNews.length > 0) {
    for (const item of liveNews.slice(0, 3)) {
      const cleanTitle = item.title.replace(/\s+-\s+[^-]+$/, '').trim();
      macroPoints.push(
        `Laporan ${item.sourceName} mengangkat ${cleanTitle} yang ikut membentuk arah sentimen likuiditas serta rotasi dana pada sektor terkait di BEI.`
      );
    }
  } else {
    macroPoints.push(
      `Stabilitas nilai tukar dan kebijakan moneter tetap menjadi perhatian utama karena ${fxStr} berpengaruh langsung terhadap minat beli investor asing pada saham blue-chip.`
    );
  }

  if (leadGainer) {
    macroPoints.push(
      `Di papan bursa, ${leadGainer.symbol} dari sektor ${leadGainer.sector} memimpin penguatan sebesar ${fmtPctId(leadGainer.changePct)}${
        leadLoser
          ? ` sementara ${leadLoser.symbol} di sektor ${leadLoser.sector} mengalami tekanan sebesar ${fmtPctId(leadLoser.changePct)}.`
          : '.'
      }`
    );
  }

  const actionTakeaways: string[] = [
    `Terapkan strategi Dollar-Cost Averaging secara bertahap pada emiten likuid di sektor ${leadGainer?.sector ?? 'perbankan dan konsumer'} agar harga rata rata beli tetap optimal.`,
    'Pertahankan penyangga kas RDN di kisaran 15 sampai 25 persen sehingga Anda selalu siap memanfaatkan koreksi sehat tanpa mengganggu posisi inti.',
    `Pantau terus perubahan ${fxStr} serta arah suku bunga acuan agar bobot saham yang sensitif terhadap makro tetap selaras dengan profil risiko Anda.`,
  ];

  const toneReason =
    tone === 'Optimis Terukur'
      ? `Penguatan IHSG sebesar ${fmtPctId(ihsgChangePct ?? 0)} didukung minat beli pada saham berkapitalisasi besar dan sentimen domestik yang terjaga.`
      : tone === 'Defensif Selektif'
        ? `Tekanan jangka pendek pada IHSG sebesar ${fmtPctId(ihsgChangePct ?? 0)} mendorong perlunya seleksi emiten yang lebih ketat dan pengendalian drawdown.`
        : 'Pergerakan indeks yang cenderung tenang memberi kesempatan bagi investor untuk mengevaluasi valuasi dan menyusun rencana masuk secara terukur.';

  const sources: DailyBriefSource[] = liveNews.slice(0, 6).map((item) => ({
    title: item.title.slice(0, 140),
    url: item.url,
    domain: item.sourceName || extractDomain(item.url) || 'news.google.com',
  }));

  return {
    headline,
    summary,
    macroPoints: macroPoints.slice(0, 4),
    actionTakeaways,
    tone,
    toneReason,
    rawMarkdown: `## Judul Utama\n${headline}\n\n## Ringkasan Cepat Pasar\n${summary}`,
    generatedAt: new Date().toISOString(),
    model: 'wealthrio-quant-id-v2',
    marketDate: ctx.latestDate,
    ihsgClose,
    ihsgChangePct,
    usdIdrRate,
    sources,
    searchQueries: ['ekonomi indonesia IHSG Bank Indonesia Rupiah'],
    cached: false,
    ...(notice ? { notice } : {}),
  };
}

