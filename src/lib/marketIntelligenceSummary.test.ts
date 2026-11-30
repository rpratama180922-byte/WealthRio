import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildMarketIntelligenceSummaryPrompt,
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
});
