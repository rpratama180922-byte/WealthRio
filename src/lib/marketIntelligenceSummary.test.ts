import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildMarketIntelligenceSummaryPrompt,
  buildMultiSourceDigest,
  buildResilientMultiSourceSummary,
  extractGroundingSources,
  parseMarketIntelligenceMarkdown,
  type PortfolioHoldingInput,
} from './marketIntelligenceSummary.ts';

const SAMPLE_HOLDINGS: PortfolioHoldingInput[] = [
  {
    symbol: 'BBCA',
    name: 'Bank Central Asia Tbk',
    sectorName: 'Keuangan',
    weightPct: 42.5,
    dailyChangePct: 1.45,
    unrealizedPnlPct: 12.8,
    marketValue: 42_500_000,
  },
  {
    symbol: 'TLKM',
    name: 'Telkom Indonesia Tbk',
    sectorName: 'Infrastruktur',
    weightPct: 24.0,
    dailyChangePct: -0.65,
    unrealizedPnlPct: -2.1,
    marketValue: 24_000_000,
  },
];

describe('Market Intelligence Summary Library', () => {
  it('builds a grounded IDX + portfolio prompt including held symbols and focus stance', () => {
    const { systemInstruction, prompt } = buildMarketIntelligenceSummaryPrompt(
      {
        latestDate: '2026-11-28',
        ihsg: { close: 7425.5, changePct: 0.62 },
        lq45: { close: 928.4, changePct: 0.74 },
        usdIdr: { rate: 15820, date: '2026-11-28' },
        portfolioId: 'p1',
        portfolioName: 'Core Dividend & Growth',
        totalValueIdr: 100_000_000,
        cashPct: 33.5,
        holdings: SAMPLE_HOLDINGS,
        focusMode: 'OPPORTUNITY',
      },
      '2026-11-30'
    );

    assert.ok(systemInstruction.includes('Search Grounding'));
    assert.ok(prompt.includes('BBCA'));
    assert.ok(prompt.includes('TLKM'));
    assert.ok(prompt.includes('Core Dividend & Growth'));
    assert.ok(systemInstruction.includes('peluang akumulasi'));
  });

  it('parses structured 6-section markdown into sentiment, IDX news, portfolio impacts, and strategy recommendations', () => {
    const sampleMd = `## Judul Utama
Arus Dana Asing Kembali Mengalir, Perbankan Besar Pimpin Penguatan IHSG

## Sentimen Pasar IDX
Optimis Konstruktif: Stabilitas kurs Rupiah dan meredanya imbal hasil global membuka ruang penguatan selektif pada saham unggulan BEI.

## Ringkasan Harian Persuasif
Pergerakan IHSG hari ini menunjukkan daya tahan yang meyakinkan karena investor asing mulai mencatat net buy pada sektor keuangan utama. Bagi Anda sebagai pemilik portofolio, ini adalah momentum tepat untuk tetap tenang memegang aset inti sambil menyiapkan eksekusi terukur.

## Berita Terkini IDX
- [Keuangan | Positif] Kredit Perbankan Tumbuh Solid di Atas 10%: Menopang margin bunga bersih bank berkapitalisasi besar BEI.
- [Infrastruktur | Netral] Persaingan Tarif Data Telko Terjaga: Trafik data korporasi dan seluler tetap stabil meski margin butuh efisiensi.

## Dampak Terhadap Saham Portofolio
- BBCA | Positif | Pertahankan (Hold): Arus masuk dana asing ke bank blue-chip menjaga valuasi BBCA tetap solid dengan bobot portofolio 42.5%.
- TLKM | Netral | Akumulasi Bertahap: Valuasi relatif diskon membuka peluang cicil perlahan saat volatilitas mereda.

## Rekomendasi Strategi Portofolio
- [Alokasi Kas] Jaga Penyangga Kas RDN di Kisaran 20%–30%: Pastikan selalu ada dry powder untuk memanfaatkan koreksi teknikal sehat.
- [Menengah] Disiplin Rebalancing Bobot Konsentrasi: Jika porsi BBCA melampaui 45%, alihkan sebagian dividen ke saham infrastruktur atau konsumen.`;

    const parsed = parseMarketIntelligenceMarkdown(sampleMd, SAMPLE_HOLDINGS);

    assert.equal(parsed.sentimentLabel, 'Optimis Konstruktif');
    assert.ok(parsed.headline.includes('Arus Dana Asing'));
    assert.ok(parsed.dailySummary.includes('daya tahan yang meyakinkan'));
    assert.equal(parsed.idxNewsHighlights.length, 2);
    assert.equal(parsed.idxNewsHighlights[0].sectorTag, 'Keuangan');
    assert.equal(parsed.idxNewsHighlights[0].sentiment, 'Positif');

    assert.equal(parsed.portfolioImpacts.length, 2);
    assert.equal(parsed.portfolioImpacts[0].symbol, 'BBCA');
    assert.equal(parsed.portfolioImpacts[0].weightPct, 42.5);
    assert.equal(parsed.portfolioImpacts[0].impactDirection, 'Positif');
    assert.equal(parsed.portfolioImpacts[0].strategyAction, 'Pertahankan (Hold)');
    assert.equal(parsed.portfolioImpacts[1].symbol, 'TLKM');
    assert.equal(parsed.portfolioImpacts[1].strategyAction, 'Akumulasi Bertahap');

    assert.equal(parsed.strategyRecommendations.length, 2);
    assert.equal(parsed.strategyRecommendations[0].horizon, 'Alokasi Kas');
  });

  it('parses [Source | Sector | Sentiment] and builds multi-source digest from Search Grounding chunks & supports', () => {
    const md = `## Judul Utama
Lintas Sumber Soroti Net Buy Asing di BEI

## Sentimen Pasar IDX
Optimis Konstruktif: Arus dana asing dan stabilitas makro menopang penguatan indeks.

## Ringkasan Harian Persuasif
Laporan dari berbagai media mengonfirmasi minat beli investor asing kembali meningkat.

## Berita Terkini IDX
- [CNBC Indonesia | Perbankan | Positif] BI Fokus Dorong Kredit Produktif: Pertumbuhan kredit dan proyek padat karya menjaga optimisme saham bank besar.
- [Kontan | Indeks | Positif] IHSG Menguat Disertai Net Buy Asing: Rebalancing MSCI memicu aliran modal masuk ke saham big caps BEI.

## Dampak Terhadap Saham Portofolio
- BBCA | Positif | Pertahankan (Hold): Menjadi tujuan utama arus masuk dana asing.

## Rekomendasi Strategi Portofolio
- [Jangka Pendek] Pertahankan Inti Perbankan: Ikuti momentum penguatan secara terukur.`;

    const parsed = parseMarketIntelligenceMarkdown(md, SAMPLE_HOLDINGS);
    assert.equal(parsed.idxNewsHighlights[0].sourceName, 'CNBC Indonesia');
    assert.equal(parsed.idxNewsHighlights[0].sectorTag, 'Perbankan');
    assert.equal(parsed.idxNewsHighlights[0].sentiment, 'Positif');

    const { sourceInsights } = extractGroundingSources({
      groundingChunks: [
        { web: { uri: 'https://www.cnbcindonesia.com/market/berita-bi', title: 'BI Fokus Dorong Kredit Produktif' } },
        { web: { uri: 'https://www.bisnis.com/market/ihsg-menguat', title: 'Bisnis: IHSG Tembus Resistance Baru' } },
      ],
      groundingSupports: [
        {
          segment: { text: 'Bisnis Indonesia melaporkan sektor energi dan perbankan mencatat kenaikan volume transaksi 18%.' },
          groundingChunkIndices: [1],
        },
      ],
      webSearchQueries: ['IHSG berita hari ini'],
    });

    const { enrichedHighlights, sourceDigest } = buildMultiSourceDigest(
      parsed.idxNewsHighlights,
      sourceInsights,
      [],
      true
    );

    assert.equal(enrichedHighlights[0].sourceUrl, 'https://www.cnbcindonesia.com/market/berita-bi');
    assert.ok(sourceDigest.length >= 3);
    assert.ok(sourceDigest.some((d) => d.domain === 'bisnis.com' && d.contentSummary.includes('18%')));
  });

  it('builds resilient multi-source summary from verified RSS feeds when AI provider is rate-limited', () => {
    const payload = buildResilientMultiSourceSummary(
      {
        latestDate: '2026-12-01',
        ihsg: { close: 5476.18, changePct: 1.52 },
        lq45: { close: 572.14, changePct: 1.72 },
        usdIdr: { rate: 18365, date: '2026-12-01' },
        portfolioId: 'p1',
        portfolioName: 'Core BEI',
        totalValueIdr: 100_000_000,
        cashPct: 28.5,
        holdings: SAMPLE_HOLDINGS,
      },
      [
        {
          title: 'BI Siapkan 11 Proyek Padat Karya',
          url: 'https://www.cnbcindonesia.com/market/123',
          sourceName: 'CNBC Indonesia',
          publishedAt: 'Tue, 01 Dec 2026 19:27:05 +0700',
          snippet: 'BI menyiapkan proyek untuk mendorong sektor padat karya dan daya beli domestik.',
        },
        {
          title: 'IHSG Ditutup Menguat Disertai Net Buy Asing',
          url: 'https://www.antaranews.com/berita/456',
          sourceName: 'ANTARA Ekonomi',
          publishedAt: 'Tue, 01 Dec 2026 21:00:00 +0700',
          snippet: 'Katalis domestik menopang penguatan saham perbankan dan telekomunikasi.',
        },
      ],
      'Kuota Gemini sementara tercapai.'
    );

    assert.equal(payload.sourceDigest.length, 2);
    assert.equal(payload.sourceDigest[0].sourceName, 'CNBC Indonesia');
    assert.equal(payload.sourceDigest[1].sourceName, 'ANTARA Ekonomi');
    assert.equal(payload.portfolioImpacts.length, 2);
    assert.ok(payload.notice?.includes('Kuota Gemini'));
  });
});
