import React, { useMemo, useState } from 'react';
import { BookOpen, GraduationCap, Search, BookmarkPlus, Calculator } from 'lucide-react';
import { useTerminal } from '../context/TerminalContext.tsx';
import { PageHeader, Panel, SectionHeader } from '../components/ui/TerminalPrimitives.tsx';
import { formatIDR } from '../lib/finance.ts';
import {
  ACADEMIC_MODEL_LIBRARY,
  computeBondAnalytics,
  computeTaylorRulePolicyRate,
  priceBlackScholesWithGreeks,
  type AcademicCategory,
  type AcademicFormulaEntry,
} from '../lib/fixedIncomeAndDerivatives.ts';
import { calculateTwoStageDDM } from '../lib/quantModels.ts';

const CATEGORY_LABELS: Record<'ALL' | AcademicCategory, string> = {
  ALL: 'Semua Kategori',
  VALUASI_EKUITAS: 'Valuasi Ekuitas',
  ASSET_PRICING: 'Asset Pricing',
  RISIKO_PORTOFOLIO: 'Risiko & Portofolio',
  EKONOMETRIKA: 'Ekonometrika',
  STOKASTIK_DERIVATIF: 'Stokastik & Derivatif',
  OBLIGASI_MAKRO: 'Obligasi & Makro',
  EKSPERIMENTAL: 'Riset Eksperimental',
};

export function AcademicResearchLabPage() {
  const { stocks, createNote, notify } = useTerminal();
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<'ALL' | AcademicCategory>('ALL');
  const [selectedId, setSelectedId] = useState<string>(ACADEMIC_MODEL_LIBRARY[0].id);
  const [prefillSymbol, setPrefillSymbol] = useState<string>('');
  const [savingNote, setSavingNote] = useState(false);

  // Interactive Sandbox parameters
  const [capmRf, setCapmRf] = useState(6.2);
  const [capmRm, setCapmRm] = useState(11.5);
  const [capmBeta, setCapmBeta] = useState(1.1);

  const [ddmDps, setDdmDps] = useState(250);
  const [ddmG1, setDdmG1] = useState(10);
  const [ddmYrs, setDdmYrs] = useState(5);
  const [ddmG2, setDdmG2] = useState(4.5);
  const [ddmKe, setDdmKe] = useState(11.0);
  const [ddmPrice, setDdmPrice] = useState(9500);

  const [bondFace, setBondFace] = useState(100_000_000);
  const [bondCpn, setBondCpn] = useState(6.75);
  const [bondTenor, setBondTenor] = useState(10);
  const [bondYtm, setBondYtm] = useState(6.8);

  const [optS, setOptS] = useState(9500);
  const [optK, setOptK] = useState(9600);
  const [optT, setOptT] = useState(0.5);
  const [optVol, setOptVol] = useState(24);

  const [kellyMean, setKellyMean] = useState(12);
  const [kellyVol, setKellyVol] = useState(20);
  const [kellyRf, setKellyRf] = useState(6);

  const [trRealR, setTrRealR] = useState(2.0);
  const [trInf, setTrInf] = useState(2.6);
  const [trTargetInf, setTrTargetInf] = useState(2.5);
  const [trGap, setTrGap] = useState(0.2);
  const [trBiRate, setTrBiRate] = useState(6.0);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return ACADEMIC_MODEL_LIBRARY.filter((item) => {
      if (category !== 'ALL' && item.category !== category) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.plainExplanation.toLowerCase().includes(q) ||
        item.formulaDisplay.toLowerCase().includes(q) ||
        item.citation.toLowerCase().includes(q)
      );
    });
  }, [search, category]);

  const activeEntry: AcademicFormulaEntry = useMemo(
    () => filtered.find((e) => e.id === selectedId) ?? filtered[0] ?? ACADEMIC_MODEL_LIBRARY[0],
    [filtered, selectedId]
  );

  const handlePrefillStock = (sym: string) => {
    setPrefillSymbol(sym);
    const st = stocks.find((s) => s.symbol === sym);
    if (!st) return;
    if (st.beta1y !== null) setCapmBeta(Number(st.beta1y.toFixed(2)));
    setOptS(st.close);
    setOptK(Math.round(st.close * 1.03));
    setDdmPrice(st.close);
    if (st.ratios?.dividendYieldPct && st.ratios.dividendYieldPct > 0) {
      setDdmDps(Math.max(1, Math.round((st.close * st.ratios.dividendYieldPct) / 100)));
    }
  };

  // Compute live sandbox summary depending on preset
  const sandboxOutput = useMemo(() => {
    switch (activeEntry.calculatorPreset) {
      case 'CAPM': {
        const er = capmRf + capmBeta * (capmRm - capmRf);
        return {
          headline: `Expected Return CAPM = ${er.toFixed(2)}% p.a.`,
          detail: `ERP = ${(capmRm - capmRf).toFixed(2)}% × β(${capmBeta}) + Rf(${capmRf}%)`,
        };
      }
      case 'GORDON_DDM': {
        const res = calculateTwoStageDDM({
          dps0: ddmDps,
          highGrowthRatePct: ddmG1,
          highGrowthYears: ddmYrs,
          stableGrowthRatePct: ddmG2,
          costOfEquityPct: ddmKe,
          currentPrice: ddmPrice,
        });
        return {
          headline:
            res.status === 'VALID' && res.fairValuePerShare !== null
              ? `Nilai Wajar DDM = ${formatIDR(res.fairValuePerShare)} (${res.upsidePct !== null ? `${res.upsidePct >= 0 ? '+' : ''}${res.upsidePct}%` : '—'})`
              : res.reason || 'Input tidak valid',
          detail:
            res.status === 'VALID'
              ? `PV Fase 1: ${formatIDR(res.pvStage1)} + PV Terminal: ${formatIDR(res.pvTerminal)}`
              : 'Pastikan Ke > Stable Growth g2',
        };
      }
      case 'BOND': {
        const b = computeBondAnalytics({
          faceValue: bondFace,
          couponRatePct: bondCpn,
          yearsToMaturity: bondTenor,
          frequency: 2,
          yieldToMaturityPct: bondYtm,
        });
        return {
          headline: `Harga Wajar = ${formatIDR(b.dirtyPrice)} (${b.cleanPricePctOfPar}% Par)`,
          detail: `Mod Duration: ${b.modifiedDurationYears} thn · Convexity: ${b.convexity} · DV01: ${formatIDR(b.dv01FullFace)}`,
        };
      }
      case 'BLACK_SCHOLES': {
        const bs = priceBlackScholesWithGreeks({
          type: 'CALL',
          spot: optS,
          strike: optK,
          timeYears: optT,
          riskFreeRatePct: 6.0,
          dividendYieldPct: 2.5,
          volatilityPct: optVol,
        });
        return {
          headline: `Call = ${bs.callPrice.toLocaleString('id-ID')} | Put = ${bs.putPrice.toLocaleString('id-ID')}`,
          detail: `Δ Call=${bs.delta} · Γ=${bs.gamma} · Θ=${bs.thetaPerDay}/hr · ν=${bs.vegaPer1PctIv}`,
        };
      }
      case 'TAYLOR_RULE': {
        const tr = computeTaylorRulePolicyRate({
          neutralRealRatePct: trRealR,
          currentInflationPct: trInf,
          targetInflationPct: trTargetInf,
          outputGapPct: trGap,
          actualPolicyRatePct: trBiRate,
        });
        return {
          headline: `Suku Bunga Taylor Rule = ${tr.impliedTaylorRatePct}% (${tr.stanceLabel})`,
          detail: `Selisih BI Rate (${trBiRate}%) vs Taylor Rule: ${tr.stanceDeltaPct >= 0 ? '+' : ''}${tr.stanceDeltaPct}%`,
        };
      }
      case 'KELLY_VAR':
      default: {
        const v = Math.max(1e-4, Math.pow(kellyVol / 100, 2));
        const fStar = ((kellyMean - kellyRf) / 100) / v;
        const halfKelly = (fStar * 0.5 * 100).toFixed(1);
        const var95Daily = (1.64485 * (kellyVol / Math.sqrt(252))).toFixed(2);
        return {
          headline: `Half-Kelly Optimal = ${halfKelly}% | VaR 95% 1-Hari ≈ -${var95Daily}%`,
          detail: `Full Kelly = ${(fStar * 100).toFixed(1)}% · Sharpe = ${((kellyMean - kellyRf) / Math.max(0.1, kellyVol)).toFixed(2)}`,
        };
      }
    }
  }, [
    activeEntry.calculatorPreset,
    capmRf,
    capmRm,
    capmBeta,
    ddmDps,
    ddmG1,
    ddmYrs,
    ddmG2,
    ddmKe,
    ddmPrice,
    bondFace,
    bondCpn,
    bondTenor,
    bondYtm,
    optS,
    optK,
    optT,
    optVol,
    kellyMean,
    kellyVol,
    kellyRf,
    trRealR,
    trInf,
    trTargetInf,
    trGap,
    trBiRate,
  ]);

  const handleSaveToJournal = async () => {
    setSavingNote(true);
    try {
      await createNote({
        symbol: prefillSymbol || null,
        title: `[Lab Akademik] ${activeEntry.title}`,
        category: 'RESEARCH',
        content: `Formula: ${activeEntry.formulaDisplay}\n\nHasil Kalkulator Interaktif: ${sandboxOutput.headline}\n(${sandboxOutput.detail})\n\nReferensi: ${activeEntry.citation}`,
        tags: ['akademik', activeEntry.category.toLowerCase()],
      });
    } catch {
      notify('error', 'Gagal menyimpan catatan ke Jurnal Riset.');
    } finally {
      setSavingNote(false);
    }
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Lab Riset Akademik & Ensiklopedia Model Kuantitatif"
        subtitle="Referensi lengkap formula keuangan institusional (Domain 01–27): notasi, unit, asumsi, keterbatasan, literatur ilmiah, kalkulator interaktif terkalibrasi emiten BEI, dan integrasi Jurnal Investasi."
        meta={[`${ACADEMIC_MODEL_LIBRARY.length} Modul Terstruktur`, 'Mod 23']}
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Left Navigation Index */}
        <Panel className="lg:col-span-4 p-3 space-y-3 h-fit">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[#64748B] dark:text-[#8C95AA] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <label htmlFor="academy-search" className="sr-only">
              Cari formula atau model akademik
            </label>
            <input
              id="academy-search"
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari CAPM, DDM, GARCH, Hursts..."
              className="wt-input w-full !h-8 pl-8 text-xs"
            />
          </div>

          <div>
            <label htmlFor="academy-cat" className="sr-only">
              Filter kategori akademik
            </label>
            <select
              id="academy-cat"
              value={category}
              onChange={(e) => setCategory(e.target.value as 'ALL' | AcademicCategory)}
              className="wt-select w-full !h-8 text-xs"
            >
              {(Object.keys(CATEGORY_LABELS) as Array<'ALL' | AcademicCategory>).map((k) => (
                <option key={k} value={k}>
                  {CATEGORY_LABELS[k]}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1 max-h-[540px] overflow-y-auto pr-1">
            {filtered.map((item) => {
              const active = item.id === activeEntry.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSelectedId(item.id)}
                  className={`w-full text-left p-2.5 rounded-lg border transition-colors text-xs ${
                    active
                      ? 'bg-[#4F5FEF]/10 dark:bg-[#6C7CFF]/15 border-[#4F5FEF]/40 dark:border-[#6C7CFF]/45'
                      : 'bg-transparent border-transparent hover:bg-[#F1F4F9] dark:hover:bg-[#1B2030]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-[10px] font-mono text-[#475569] dark:text-[#8C95AA]">
                    <span>MOD {String(item.domainNumber).padStart(2, '0')}</span>
                    <span>{item.provenanceTag}</span>
                  </div>
                  <div className="font-medium text-[#0F172A] dark:text-[#F1F5F9] mt-0.5 leading-snug">
                    {item.title}
                  </div>
                </button>
              );
            })}
          </div>
        </Panel>

        {/* Right Detail & Interactive Calculator */}
        <div className="lg:col-span-8 space-y-4">
          <Panel>
            <SectionHeader
              title={activeEntry.title}
              meta={[
                CATEGORY_LABELS[activeEntry.category],
                `Tag: ${activeEntry.provenanceTag}`,
              ]}
              actions={
                <button
                  type="button"
                  disabled={savingNote}
                  onClick={handleSaveToJournal}
                  className="wt-btn-primary !h-7 text-[11px]"
                >
                  <BookmarkPlus className="w-3.5 h-3.5" />
                  <span>{savingNote ? 'Menyimpan...' : 'Simpan ke Jurnal Riset'}</span>
                </button>
              }
            />

            <div className="p-4 space-y-4 text-xs">
              <div className="p-3 rounded-xl bg-[#F1F4F9] dark:bg-[#0B0D13] border border-[#E2E7F0] dark:border-[#232A3B] font-mono text-[12px] text-[#3744D6] dark:text-[#8D9BFF] break-words">
                {activeEntry.formulaDisplay}
              </div>

              <div className="space-y-1.5">
                <div className="font-heading font-semibold text-[#0F172A] dark:text-[#F1F5F9] flex items-center gap-1.5">
                  <GraduationCap className="w-4 h-4 text-[#3744D6] dark:text-[#8D9BFF]" />
                  <span>Penjelasan Intuitif</span>
                </div>
                <p className="text-[#0F172A] dark:text-[#F1F5F9] leading-relaxed">
                  {activeEntry.plainExplanation}
                </p>
              </div>

              <div className="overflow-x-auto">
                <div className="font-semibold text-[#0F172A] dark:text-[#F1F5F9] mb-1.5">
                  Legenda Variabel &amp; Satuan
                </div>
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-[#E2E7F0] dark:border-[#232A3B] text-[#475569] dark:text-[#8C95AA] text-left">
                      <th className="py-1.5 pr-3">Simbol</th>
                      <th className="py-1.5 pr-3">Definisi</th>
                      <th className="py-1.5 text-right">Satuan</th>
                    </tr>
                  </thead>
                  <tbody>
                    {activeEntry.variablesLegend.map((v) => (
                      <tr key={v.symbol} className="border-b last:border-b-0 border-[#E2E7F0]/60 dark:border-[#232A3B]/60">
                        <td className="py-1.5 pr-3 font-mono font-semibold text-[#3744D6] dark:text-[#8D9BFF]">{v.symbol}</td>
                        <td className="py-1.5 pr-3">{v.meaning}</td>
                        <td className="py-1.5 text-right font-mono text-[#475569] dark:text-[#8C95AA]">{v.unit}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="p-3 rounded-lg bg-[#F5F7FA] dark:bg-[#0B0D13] border border-[#E2E7F0] dark:border-[#232A3B]">
                <div className="font-semibold text-[#0F172A] dark:text-[#F1F5F9] mb-1">Contoh Numerik</div>
                <p className="text-[#475569] dark:text-[#8C95AA] leading-relaxed">{activeEntry.workedExample}</p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="p-3 rounded-lg border border-[#E2E7F0] dark:border-[#232A3B]">
                  <div className="font-semibold text-[#065F46] dark:text-[#1FD195] mb-1">Asumsi Utama</div>
                  <ul className="list-disc pl-4 space-y-1 text-[#475569] dark:text-[#8C95AA]">
                    {activeEntry.assumptions.map((a, i) => (
                      <li key={i}>{a}</li>
                    ))}
                  </ul>
                </div>
                <div className="p-3 rounded-lg border border-[#E2E7F0] dark:border-[#232A3B]">
                  <div className="font-semibold text-[#92400E] dark:text-[#E5A93B] mb-1">Keterbatasan &amp; Risiko Model</div>
                  <ul className="list-disc pl-4 space-y-1 text-[#475569] dark:text-[#8C95AA]">
                    {activeEntry.limitations.map((l, i) => (
                      <li key={i}>{l}</li>
                    ))}
                  </ul>
                </div>
              </div>

              <div className="flex items-center gap-2 text-[11px] text-[#475569] dark:text-[#8C95AA] pt-1 border-t border-[#E2E7F0] dark:border-[#232A3B]">
                <BookOpen className="w-3.5 h-3.5 shrink-0" />
                <span>Sitasi: {activeEntry.citation}</span>
              </div>
            </div>
          </Panel>

          {/* Interactive Formula Calculator */}
          <Panel>
            <SectionHeader
              title="Kalkulator Formula Interaktif (Terhubung Katalog BEI)"
              actions={
                <div className="flex items-center gap-2">
                  <Calculator className="w-3.5 h-3.5 text-[#3744D6] dark:text-[#8D9BFF]" />
                  <select
                    aria-label="Isi parameter kalkulator dari emiten BEI"
                    value={prefillSymbol}
                    onChange={(e) => handlePrefillStock(e.target.value)}
                    className="wt-select !h-7 text-[11px]"
                  >
                    <option value="">Isi Parameter dari Emiten BEI...</option>
                    {stocks.slice(0, 25).map((s) => (
                      <option key={s.symbol} value={s.symbol}>
                        {s.symbol} ({formatIDR(s.close)})
                      </option>
                    ))}
                  </select>
                </div>
              }
            />
            <div className="p-4 space-y-3 text-xs">
              {activeEntry.calculatorPreset === 'CAPM' && (
                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label htmlFor="acad-rf" className="block text-[10.5px] text-[#475569] dark:text-[#8C95AA] mb-1">Risk-Free Rf (%)</label>
                    <input id="acad-rf" type="number" step={0.1} value={capmRf} onChange={(e) => setCapmRf(Number(e.target.value))} className="wt-input w-full !h-8 font-mono" />
                  </div>
                  <div>
                    <label htmlFor="acad-rm" className="block text-[10.5px] text-[#475569] dark:text-[#8C95AA] mb-1">Expected Market Rm (%)</label>
                    <input id="acad-rm" type="number" step={0.1} value={capmRm} onChange={(e) => setCapmRm(Number(e.target.value))} className="wt-input w-full !h-8 font-mono" />
                  </div>
                  <div>
                    <label htmlFor="acad-beta" className="block text-[10.5px] text-[#475569] dark:text-[#8C95AA] mb-1">Beta (β)</label>
                    <input id="acad-beta" type="number" step={0.05} value={capmBeta} onChange={(e) => setCapmBeta(Number(e.target.value))} className="wt-input w-full !h-8 font-mono" />
                  </div>
                </div>
              )}

              {activeEntry.calculatorPreset === 'GORDON_DDM' && (
                <div className="grid grid-cols-2 sm:grid-cols-6 gap-2.5">
                  <div>
                    <label htmlFor="acad-dps" className="block text-[10.5px] text-[#475569] dark:text-[#8C95AA] mb-1">DPS D0</label>
                    <input id="acad-dps" type="number" value={ddmDps} onChange={(e) => setDdmDps(Number(e.target.value))} className="wt-input w-full !h-8 font-mono" />
                  </div>
                  <div>
                    <label htmlFor="acad-g1" className="block text-[10.5px] text-[#475569] dark:text-[#8C95AA] mb-1">g1 (%)</label>
                    <input id="acad-g1" type="number" step={0.5} value={ddmG1} onChange={(e) => setDdmG1(Number(e.target.value))} className="wt-input w-full !h-8 font-mono" />
                  </div>
                  <div>
                    <label htmlFor="acad-yrs" className="block text-[10.5px] text-[#475569] dark:text-[#8C95AA] mb-1">Tahun n</label>
                    <input id="acad-yrs" type="number" min={1} max={15} value={ddmYrs} onChange={(e) => setDdmYrs(Number(e.target.value))} className="wt-input w-full !h-8 font-mono" />
                  </div>
                  <div>
                    <label htmlFor="acad-g2" className="block text-[10.5px] text-[#475569] dark:text-[#8C95AA] mb-1">g2 (%)</label>
                    <input id="acad-g2" type="number" step={0.5} value={ddmG2} onChange={(e) => setDdmG2(Number(e.target.value))} className="wt-input w-full !h-8 font-mono" />
                  </div>
                  <div>
                    <label htmlFor="acad-ke" className="block text-[10.5px] text-[#475569] dark:text-[#8C95AA] mb-1">Ke (%)</label>
                    <input id="acad-ke" type="number" step={0.5} value={ddmKe} onChange={(e) => setDdmKe(Number(e.target.value))} className="wt-input w-full !h-8 font-mono" />
                  </div>
                  <div>
                    <label htmlFor="acad-pr" className="block text-[10.5px] text-[#475569] dark:text-[#8C95AA] mb-1">Harga Pasar</label>
                    <input id="acad-pr" type="number" value={ddmPrice} onChange={(e) => setDdmPrice(Number(e.target.value))} className="wt-input w-full !h-8 font-mono" />
                  </div>
                </div>
              )}

              {activeEntry.calculatorPreset === 'BOND' && (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  <div>
                    <label htmlFor="acad-bf" className="block text-[10.5px] text-[#475569] dark:text-[#8C95AA] mb-1">Nominal</label>
                    <input id="acad-bf" type="number" step={1000000} value={bondFace} onChange={(e) => setBondFace(Number(e.target.value) || 1000)} className="wt-input w-full !h-8 font-mono" />
                  </div>
                  <div>
                    <label htmlFor="acad-bc" className="block text-[10.5px] text-[#475569] dark:text-[#8C95AA] mb-1">Kupon (%)</label>
                    <input id="acad-bc" type="number" step={0.1} value={bondCpn} onChange={(e) => setBondCpn(Number(e.target.value))} className="wt-input w-full !h-8 font-mono" />
                  </div>
                  <div>
                    <label htmlFor="acad-bt" className="block text-[10.5px] text-[#475569] dark:text-[#8C95AA] mb-1">Tenor (Thn)</label>
                    <input id="acad-bt" type="number" step={0.5} value={bondTenor} onChange={(e) => setBondTenor(Number(e.target.value) || 1)} className="wt-input w-full !h-8 font-mono" />
                  </div>
                  <div>
                    <label htmlFor="acad-by" className="block text-[10.5px] text-[#475569] dark:text-[#8C95AA] mb-1">YTM (%)</label>
                    <input id="acad-by" type="number" step={0.1} value={bondYtm} onChange={(e) => setBondYtm(Number(e.target.value))} className="wt-input w-full !h-8 font-mono" />
                  </div>
                </div>
              )}

              {activeEntry.calculatorPreset === 'BLACK_SCHOLES' && (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  <div>
                    <label htmlFor="acad-os" className="block text-[10.5px] text-[#475569] dark:text-[#8C95AA] mb-1">Spot S</label>
                    <input id="acad-os" type="number" value={optS} onChange={(e) => setOptS(Number(e.target.value) || 1)} className="wt-input w-full !h-8 font-mono" />
                  </div>
                  <div>
                    <label htmlFor="acad-ok" className="block text-[10.5px] text-[#475569] dark:text-[#8C95AA] mb-1">Strike K</label>
                    <input id="acad-ok" type="number" value={optK} onChange={(e) => setOptK(Number(e.target.value) || 1)} className="wt-input w-full !h-8 font-mono" />
                  </div>
                  <div>
                    <label htmlFor="acad-ot" className="block text-[10.5px] text-[#475569] dark:text-[#8C95AA] mb-1">Tenor T (Thn)</label>
                    <input id="acad-ot" type="number" step={0.1} value={optT} onChange={(e) => setOptT(Number(e.target.value) || 0.1)} className="wt-input w-full !h-8 font-mono" />
                  </div>
                  <div>
                    <label htmlFor="acad-ov" className="block text-[10.5px] text-[#475569] dark:text-[#8C95AA] mb-1">Volatilitas σ (%)</label>
                    <input id="acad-ov" type="number" step={1} value={optVol} onChange={(e) => setOptVol(Number(e.target.value) || 10)} className="wt-input w-full !h-8 font-mono" />
                  </div>
                </div>
              )}

              {activeEntry.calculatorPreset === 'TAYLOR_RULE' && (
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                  <div>
                    <label htmlFor="acad-trr" className="block text-[10.5px] text-[#475569] dark:text-[#8C95AA] mb-1">Real r* (%)</label>
                    <input id="acad-trr" type="number" step={0.1} value={trRealR} onChange={(e) => setTrRealR(Number(e.target.value))} className="wt-input w-full !h-8 font-mono" />
                  </div>
                  <div>
                    <label htmlFor="acad-tri" className="block text-[10.5px] text-[#475569] dark:text-[#8C95AA] mb-1">Inflasi π (%)</label>
                    <input id="acad-tri" type="number" step={0.1} value={trInf} onChange={(e) => setTrInf(Number(e.target.value))} className="wt-input w-full !h-8 font-mono" />
                  </div>
                  <div>
                    <label htmlFor="acad-trt" className="block text-[10.5px] text-[#475569] dark:text-[#8C95AA] mb-1">Target π* (%)</label>
                    <input id="acad-trt" type="number" step={0.1} value={trTargetInf} onChange={(e) => setTrTargetInf(Number(e.target.value))} className="wt-input w-full !h-8 font-mono" />
                  </div>
                  <div>
                    <label htmlFor="acad-trg" className="block text-[10.5px] text-[#475569] dark:text-[#8C95AA] mb-1">Output Gap (%)</label>
                    <input id="acad-trg" type="number" step={0.1} value={trGap} onChange={(e) => setTrGap(Number(e.target.value))} className="wt-input w-full !h-8 font-mono" />
                  </div>
                  <div>
                    <label htmlFor="acad-trb" className="block text-[10.5px] text-[#475569] dark:text-[#8C95AA] mb-1">BI Rate (%)</label>
                    <input id="acad-trb" type="number" step={0.25} value={trBiRate} onChange={(e) => setTrBiRate(Number(e.target.value))} className="wt-input w-full !h-8 font-mono" />
                  </div>
                </div>
              )}

              {activeEntry.calculatorPreset === 'KELLY_VAR' && (
                <div className="grid grid-cols-3 gap-2.5">
                  <div>
                    <label htmlFor="acad-km" className="block text-[10.5px] text-[#475569] dark:text-[#8C95AA] mb-1">Exp Return μ (%)</label>
                    <input id="acad-km" type="number" step={0.5} value={kellyMean} onChange={(e) => setKellyMean(Number(e.target.value))} className="wt-input w-full !h-8 font-mono" />
                  </div>
                  <div>
                    <label htmlFor="acad-kv" className="block text-[10.5px] text-[#475569] dark:text-[#8C95AA] mb-1">Volatilitas σ (%)</label>
                    <input id="acad-kv" type="number" step={0.5} value={kellyVol} onChange={(e) => setKellyVol(Number(e.target.value) || 5)} className="wt-input w-full !h-8 font-mono" />
                  </div>
                  <div>
                    <label htmlFor="acad-kr" className="block text-[10.5px] text-[#475569] dark:text-[#8C95AA] mb-1">Risk-Free Rf (%)</label>
                    <input id="acad-kr" type="number" step={0.25} value={kellyRf} onChange={(e) => setKellyRf(Number(e.target.value))} className="wt-input w-full !h-8 font-mono" />
                  </div>
                </div>
              )}

              <div className="p-3 rounded-xl bg-[#4F5FEF]/8 dark:bg-[#6C7CFF]/12 border border-[#4F5FEF]/30 dark:border-[#6C7CFF]/35">
                <div className="font-mono font-semibold text-sm text-[#0F172A] dark:text-[#F1F5F9]">
                  {sandboxOutput.headline}
                </div>
                <div className="font-mono text-[11px] text-[#475569] dark:text-[#8C95AA] mt-0.5">
                  {sandboxOutput.detail}
                </div>
              </div>
            </div>
          </Panel>
        </div>
      </div>
    </div>
  );
}
