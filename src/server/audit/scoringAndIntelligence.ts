import {
  AUDIT_MODULE_CATALOG,
  SCORE_DIMENSION_WEIGHTS,
  type AuditComprehensiveReport,
  type AuditFindingRecord,
  type AuditModuleKey,
  type AuditModuleOutput,
  type AuditRunScoringSummary,
  type AuditScoreDimensionKey,
  type AuditSeverity,
  type AuditTestStatus,
  type DetectedStackProfile,
  type DimensionBreakdownItem,
  type IndonesianAuditIntelligence,
} from './types.ts';
import { aggregateStatusFromTests } from './utils.ts';

export function classifyAuditScore(score: number | null): string {
  if (score === null) return 'NOT TESTED';
  if (score >= 95) return 'Excellent';
  if (score >= 85) return 'Very Good';
  if (score >= 75) return 'Good';
  if (score >= 60) return 'Needs Improvement';
  if (score >= 40) return 'Poor';
  return 'Critical Condition';
}

export function computeRunScoring(
  moduleOutputs: AuditModuleOutput[],
  _selectedModules?: AuditModuleKey[],
  resolvedFindingCodes?: Set<string>
): AuditRunScoringSummary {
  const byDim = new Map<AuditScoreDimensionKey, AuditModuleOutput[]>();
  for (const dim of Object.keys(SCORE_DIMENSION_WEIGHTS) as AuditScoreDimensionKey[]) {
    byDim.set(dim, []);
  }
  for (const mod of moduleOutputs) {
    const arr = byDim.get(mod.scoreDimension) ?? [];
    arr.push(mod);
    byDim.set(mod.scoreDimension, arr);
  }

  const dimensions: DimensionBreakdownItem[] = [];
  let weightedSum = 0;
  let executedWeightSum = 0;
  let weightedCoverage = 0;

  for (const [dim, meta] of Object.entries(SCORE_DIMENSION_WEIGHTS) as Array<
    [AuditScoreDimensionKey, { label: string; weightPct: number }]
  >) {
    const mods = byDim.get(dim) ?? [];
    const expectedMods = AUDIT_MODULE_CATALOG.filter((m) => m.scoreDimension === dim).map((m) => m.key);
    if (mods.length === 0) {
      dimensions.push({
        dimension: dim,
        label: meta.label,
        weightPct: meta.weightPct,
        score: null,
        status: 'NOT_TESTED',
        coveragePct: 0,
        weightedContribution: 0,
        moduleKeys: expectedMods,
      });
      continue;
    }

    const scoredMods = mods.filter((m) => typeof m.score === 'number' && m.score !== null);
    const dimScore =
      scoredMods.length > 0
        ? Math.round((scoredMods.reduce((s, m) => s + Number(m.score), 0) / scoredMods.length) * 10) / 10
        : null;
    const dimCov = Math.round((mods.reduce((s, m) => s + m.coveragePct, 0) / expectedMods.length) * 10) / 10;
    const dimStatus = aggregateStatusFromTests(mods.map((m) => m.status));
    const contrib = dimScore !== null ? Math.round(((dimScore * meta.weightPct) / 100) * 100) / 100 : 0;

    if (dimScore !== null) {
      weightedSum += dimScore * meta.weightPct;
      executedWeightSum += meta.weightPct;
    }
    weightedCoverage += (dimCov * meta.weightPct) / 100;

    dimensions.push({
      dimension: dim,
      label: meta.label,
      weightPct: meta.weightPct,
      score: dimScore,
      status: dimStatus,
      coveragePct: dimCov,
      weightedContribution: contrib,
      moduleKeys: expectedMods,
    });
  }

  const overallScore =
    executedWeightSum > 0 ? Math.round((weightedSum / executedWeightSum) * 10) / 10 : null;
  const coveragePct = Math.round(weightedCoverage * 10) / 10;

  const counts = {
    pass: 0,
    fail: 0,
    warning: 0,
    blocked: 0,
    notTested: 0,
    notApplicable: 0,
  };
  const findingsBySeverity: Record<AuditSeverity, number> = {
    CRITICAL: 0,
    HIGH: 0,
    MEDIUM: 0,
    LOW: 0,
    INFO: 0,
  };

  let activeCriticalCount = 0;
  let activeHighCount = 0;

  for (const mod of moduleOutputs) {
    for (const tc of mod.testCases) {
      if (tc.status === 'PASS') counts.pass++;
      else if (tc.status === 'FAIL') counts.fail++;
      else if (tc.status === 'WARNING') counts.warning++;
      else if (tc.status === 'BLOCKED') counts.blocked++;
      else if (tc.status === 'NOT_TESTED') counts.notTested++;
      else if (tc.status === 'NOT_APPLICABLE') counts.notApplicable++;
    }
    for (const f of mod.findings) {
      findingsBySeverity[f.severity]++;
      const isResolved =
        f.remediationStatus === 'RESOLVED' ||
        (resolvedFindingCodes ? resolvedFindingCodes.has(f.findingCode) : false);
      if (!isResolved) {
        if (f.severity === 'CRITICAL') activeCriticalCount++;
        if (f.severity === 'HIGH') activeHighCount++;
      }
    }
  }

  // Count untested modules explicitly so executive overview never hides them
  const executedKeys = new Set(moduleOutputs.map((m) => m.moduleKey));
  for (const cat of AUDIT_MODULE_CATALOG) {
    if (!executedKeys.has(cat.key)) counts.notTested++;
  }

  // Critical Risk Gate: prevents high average from masking critical failure or low security/functional scores
  const secDim = dimensions.find((d) => d.dimension === 'security');
  const funcDim = dimensions.find((d) => d.dimension === 'functional');
  let criticalGateTriggered = false;
  let criticalGateReason: string | null = null;

  if (activeCriticalCount > 0) {
    criticalGateTriggered = true;
    criticalGateReason = `${activeCriticalCount} temuan CRITICAL masih terbuka — status Production-Ready diblokir meskipun rata-rata skor tinggi.`;
  } else if (secDim?.score !== null && secDim !== undefined && secDim.score < 50) {
    criticalGateTriggered = true;
    criticalGateReason = `Skor Keamanan (${secDim.score}/100) berada di bawah ambang aman minimum (50).`;
  } else if (funcDim?.score !== null && funcDim !== undefined && funcDim.score < 50) {
    criticalGateTriggered = true;
    criticalGateReason = `Skor Fungsional (${funcDim.score}/100) berada di bawah ambang aman minimum (50).`;
  }

  const totalTests = counts.pass + counts.fail + counts.warning + counts.blocked + counts.notTested;
  const executedTests = counts.pass + counts.fail + counts.warning;
  const confidencePct =
    totalTests > 0 ? Math.round(((executedTests / totalTests) * 0.65 + (coveragePct / 100) * 0.35) * 1000) / 10 : 0;

  let readinessLabel: AuditRunScoringSummary['readinessLabel'] = 'NOT READY';
  let productionReady = false;
  if (criticalGateTriggered) {
    readinessLabel = 'NOT READY';
    productionReady = false;
  } else if (coveragePct < 55 || overallScore === null) {
    readinessLabel = 'INCOMPLETE AUDIT';
    productionReady = false;
  } else if (overallScore < 70 || activeHighCount >= 4) {
    readinessLabel = 'NOT READY';
    productionReady = false;
  } else if (overallScore >= 85 && activeHighCount === 0 && counts.fail === 0) {
    readinessLabel = 'PRODUCTION-READY';
    productionReady = true;
  } else {
    readinessLabel = 'CONDITIONAL';
    productionReady = false;
  }

  return {
    overallScore,
    coveragePct,
    confidencePct,
    productionReady,
    readinessLabel,
    criticalGateTriggered,
    criticalGateReason,
    counts,
    findingsBySeverity,
    dimensions,
  };
}

export function generateModuleIntelligence(mod: AuditModuleOutput): IndonesianAuditIntelligence {
  const pass = mod.testCases.filter((t) => t.status === 'PASS').length;
  const fail = mod.testCases.filter((t) => t.status === 'FAIL').length;
  const warn = mod.testCases.filter((t) => t.status === 'WARNING').length;
  const blocked = mod.testCases.filter((t) => t.status === 'BLOCKED').length;
  const notTested = mod.testCases.filter((t) => t.status === 'NOT_TESTED').length;
  const total = mod.testCases.length;

  const sortedFindings = [...mod.findings].sort((a, b) => b.riskScore - a.riskScore);
  const topFinding = sortedFindings[0] ?? null;
  const affectedSummary = [...new Set(mod.findings.map((f) => f.affectedFile).filter(Boolean))].slice(0, 4).join(', ');

  const failedTests = mod.testCases.filter((t) => t.status === 'FAIL');
  const warningTests = mod.testCases.filter((t) => t.status === 'WARNING');
  const failedTestSummary = failedTests
    .map((t) => `${t.testCode} (${t.actualResult})`)
    .slice(0, 3)
    .join('; ');
  const warningTestSummary = warningTests
    .map((t) => `${t.testCode} (${t.actualResult})`)
    .slice(0, 3)
    .join('; ');

  const descriptive =
    `Dimensi "${mod.moduleName}" mengeksekusi ${total} skenario pengujian nyata dalam ${mod.durationMs} ms ` +
    `dengan cakupan terukur ${mod.coveragePct}% dan skor ${mod.score !== null ? `${mod.score}/100` : 'N/A (Blocked)'}. ` +
    `Rincian hasil: ${pass} PASS, ${fail} FAIL, ${warn} WARNING, ${blocked} BLOCKED, dan ${notTested} NOT TESTED. ` +
    (affectedSummary
      ? `Komponen/file terkait temuan: ${affectedSummary}.`
      : fail > 0
        ? `Skenario gagal terdeteksi pada: ${failedTestSummary}.`
        : warn > 0
          ? `Peringatan terdeteksi pada: ${warningTestSummary}.`
          : 'Seluruh komponen yang diuji berjalan tanpa temuan kritis.');

  const diagnostic = topFinding
    ? `Temuan prioritas tertinggi adalah "${topFinding.title}" (Risk Score ${topFinding.riskScore}/25, Severity ${topFinding.severity}). ` +
      `Akar penyebab teknis: ${topFinding.rootCause} ` +
      (sortedFindings.length > 1
        ? `Selain itu terdapat ${sortedFindings.length - 1} temuan tambahan pada dimensi ini yang saling memengaruhi reliabilitas lapisan ${mod.scoreDimension}.`
        : 'Temuan ini bersifat terisolasi pada modul yang teridentifikasi.')
    : fail > 0
      ? `Terdeteksi ${fail} skenario uji FAIL (${failedTestSummary}) yang menurunkan skor modul menjadi ${mod.score ?? 'N/A'}/100. ` +
        `Detail kegagalan pertama: ${failedTests[0]?.errorDetails || failedTests[0]?.actualResult || 'Ketidaksesuaian output aktual terhadap ekspektasi uji.'}`
      : warn > 0
        ? `Terdapat ${warn} skenario berstatus WARNING (${warningTestSummary}) yang memerlukan peninjauan konfigurasi atau boundary sebelum promosi penuh.`
        : blocked > 0
          ? `Terdapat ${blocked} pemeriksaan berstatus BLOCKED karena dependensi eksternal/binary tidak terpasang di lingkungan saat ini; seluruh pemeriksaan yang dapat dieksekusi berjalan tanpa kegagalan.`
          : `Tidak ditemukan kegagalan atau anomali utama pada pemeriksaan dimensi ${mod.moduleName}.`;

  const impactByDim: Record<AuditScoreDimensionKey, string> = {
    functional: 'Kegagalan fungsi atau kontrak API langsung mengganggu workflow pengguna, akurasi kalkulasi finansial, dan konsistensi data portofolio.',
    security: 'Celah keamanan, dependensi rentan (CVE), atau header yang kurang lengkap meningkatkan risiko kebocoran data, penyalahgunaan akses, dan paparan eksploitasi di lingkungan publik.',
    performance: 'Latensi tinggi pada beban konkuren atau chunk bundle yang gemuk memperlambat Time-to-Interactive di Chrome/mobile dan meningkatkan beban CPU/memori server Cloud Run.',
    code_quality: 'Siklus dependensi, broken imports, atau kompleksitas file tinggi menghambat kecepatan rilis tim dan memicu regresi saat perubahan kode dilakukan.',
    reliability: 'Penanganan error atau payload rusak yang tidak konsisten berpotensi menyebabkan crash UI (blank screen) atau status HTTP 500 yang membingungkan pengguna.',
    accessibility: 'Pelanggaran WCAG AA menyulitkan pengguna keyboard/screen reader serta menurunkan kelayakan standar kepatuhan enterprise.',
    compatibility: 'Horizontal overflow atau error runtime di resolusi mobile/desktop merusak keterbacaan tabel dan grafik finansial pada Google Chrome maupun perangkat seluler.',
    deployment: 'Konfigurasi build, environment variable, atau URL localhost yang bocor menyebabkan fitur gagal total saat dipindahkan dari local dev ke production Cloud Run.',
  };

  const impact =
    impactByDim[mod.scoreDimension] +
    (topFinding
      ? ` Secara langsung, "${topFinding.title}" memberi risiko skor ${topFinding.riskScore}/25 terhadap kesiapan production.`
      : fail > 0
        ? ` Kegagalan pada ${failedTests.map((t) => t.testCode).join(', ')} menghambat verifikasi penuh kesiapan production pada dimensi ${mod.scoreDimension}.`
        : '');

  const prescriptive = topFinding
    ? `Prioritaskan penanganan "${topFinding.title}" pada ${topFinding.affectedFile || mod.moduleName}. ` +
      `Langkah kerja disarankan: (1) ${topFinding.recommendationQuick}, (2) ${topFinding.recommendationStandard}, lalu verifikasi ulang modul "${mod.moduleKey}" hingga status berubah menjadi PASS.`
    : fail > 0
      ? `Segera perbaiki penyebab kegagalan pada ${failedTests.map((t) => t.testCode).join(', ')} (${failedTests[0]?.expectedResult ?? 'sesuaikan dengan ekspektasi uji'}), lalu jalankan ulang modul "${mod.moduleKey}" sampai seluruh skenario bernilai PASS.`
      : warn > 0
        ? `Tindak lanjuti peringatan pada ${warningTests.map((t) => t.testCode).join(', ')} agar seluruh metrik dimensi "${mod.moduleName}" mencapai status PASS penuh.`
        : `Pertahankan kondisi hijau pada "${mod.moduleName}" dengan menjalankan ulang modul ini setiap kali terjadi perubahan kode atau pembaruan paket.`;

  const strategicOptions = topFinding
    ? {
        quickFix: `${topFinding.recommendationQuick} (Estimasi: cepat, risiko regresi rendah, langsung menurunkan risiko operasional).`,
        standardFix: `${topFinding.recommendationStandard} (Estimasi: sedang, menutup akar penyebab sekaligus menambah guard uji otomatis).`,
        structuralRefactor: `${topFinding.recommendationStructural} (Estimasi: terencana, menata ulang batas tanggung jawab antarmodul).`,
        longTermArchitecture: `Integrasikan gate otomatis dimensi "${mod.scoreDimension}" ke pipeline CI/CD sehingga setiap PR tervalidasi sebelum deployment Cloud Run.`,
      }
    : fail > 0
      ? {
          quickFix: `Perbaiki skenario gagal (${failedTests.map((t) => t.testCode).join(', ')}) dan verifikasi respons aktual terhadap kontrak ekspektasi.`,
          standardFix: `Tambahkan assertion unit/integration test otomatis untuk mencegah regresi pada ${mod.moduleName}.`,
          structuralRefactor: `Standarisasi skema kontrak dan handler error antarmodul pada dimensi ${mod.scoreDimension}.`,
          longTermArchitecture: `Wajibkan gate dimensi "${mod.scoreDimension}" lulus 100% di pipeline CI/CD sebelum rilis production.`,
        }
      : {
          quickFix: 'Tidak ada tindakan darurat diperlukan; pertahankan pemantauan health check rutin.',
          standardFix: 'Tambahkan skenario edge-case tambahan jika cakupan masih di bawah 100%.',
          structuralRefactor: 'Lakukan review berkala terhadap dependensi modul dan batas ukuran berkas.',
          longTermArchitecture: `Pertahankan pengujian regresi otomatis UWSAE untuk dimensi ${mod.scoreDimension} pada setiap rilis production.`,
        };

  return {
    descriptive,
    diagnostic,
    impact,
    prescriptive,
    strategicOptions,
  };
}

export function buildComprehensiveReport(params: {
  targetName: string;
  environment: string;
  stack: DetectedStackProfile;
  scoring: AuditRunScoringSummary;
  modules: AuditModuleOutput[];
  findings: AuditFindingRecord[];
  retestNote?: string;
}): AuditComprehensiveReport {
  const { targetName, environment, stack, scoring, modules, findings, retestNote } = params;
  const modMap = new Map(modules.map((m) => [m.moduleKey, m]));

  const pickStatus = (key: AuditModuleKey): AuditTestStatus => modMap.get(key)?.status ?? 'NOT_TESTED';
  const pickSummary = (key: AuditModuleKey, fallback: string): string => {
    const m = modMap.get(key);
    if (!m) return fallback;
    return m.intelligence?.descriptive || fallback;
  };

  const sortedFindings = [...findings].sort((a, b) => b.riskScore - a.riskScore);
  const topRisks = sortedFindings.slice(0, 8);

  const sections: AuditComprehensiveReport['sections'] = [
    {
      sectionNumber: 1,
      title: 'Executive Summary',
      status: scoring.productionReady ? 'PASS' : scoring.criticalGateTriggered ? 'FAIL' : 'WARNING',
      summary: `Audit independen terhadap ${targetName} (${environment}) menghasilkan skor terboboti ${scoring.overallScore ?? 'N/A'}/100 (${classifyAuditScore(scoring.overallScore)}), Audit Coverage ${scoring.coveragePct}%, Confidence ${scoring.confidencePct}%, dan status kelayakan: ${scoring.readinessLabel}.`,
      bullets: [
        `Pengujian tereksekusi: ${scoring.counts.pass} PASS, ${scoring.counts.fail} FAIL, ${scoring.counts.warning} WARNING, ${scoring.counts.blocked} BLOCKED, ${scoring.counts.notTested} NOT TESTED.`,
        `Temuan berdasarkan keparahan: ${scoring.findingsBySeverity.CRITICAL} Critical, ${scoring.findingsBySeverity.HIGH} High, ${scoring.findingsBySeverity.MEDIUM} Medium, ${scoring.findingsBySeverity.LOW} Low.`,
        scoring.criticalGateTriggered && scoring.criticalGateReason
          ? `CRITICAL GATE AKTIF: ${scoring.criticalGateReason}`
          : 'Critical Risk Gate tidak terpicu.',
      ],
      metrics: {
        overallScore: scoring.overallScore,
        coveragePct: scoring.coveragePct,
        confidencePct: scoring.confidencePct,
        readinessLabel: scoring.readinessLabel,
      },
    },
    {
      sectionNumber: 2,
      title: 'Audit Scope & Methodology',
      status: 'PASS',
      summary: 'Metodologi UWSAE menggabungkan inspeksi statis berbasis AST/compiler, uji fungsional & kontrak API/DB, pemindaian OWASP Top 10 & CVE (`bun audit`), benchmark beban HTTP konkuren, serta validasi headless Chromium (`Playwright` + `axe-core`).',
      bullets: [
        'Prinsip Zero Fabricated Results: alat eksternal yang tidak tersedia (mis. Lighthouse CLI, k6, Firefox/WebKit, Ruff/Bandit) dicatat jujur sebagai BLOCKED atau menggunakan fallback scanner yang dijelaskan eksplisit.',
        'Pembobotan Skor: Functional 25%, Security 20%, Performance 15%, Code Quality 10%, Reliability 10%, Accessibility 8%, Compatibility 7%, Deployment 5%.',
      ],
    },
    {
      sectionNumber: 3,
      title: 'Technology Stack Assessment',
      status: 'PASS',
      summary: `Terdeteksi ${stack.scannedFilesCount} berkas pada proyek ${stack.projectName} dengan arsitektur multi-runtime Node.js/TypeScript + Python Quant Engine.`,
      bullets: [
        `Bahasa utama: ${stack.languages.map((l) => `${l.name} (${l.fileCount} files, ${l.linesCount} lines)`).join('; ')}.`,
        `Framework & Library: ${stack.frameworks.join(', ')}.`,
        `Basis data: ${stack.databases.join(', ')}.`,
        `Surface area: ${stack.uiRoutesCount} UI routes, ${stack.apiRoutesCount} API endpoints, ${stack.pythonModulesCount} modul Python.`,
      ],
    },
    {
      sectionNumber: 4,
      title: 'Repository Architecture Analysis',
      status: pickStatus('repo_architecture'),
      summary: pickSummary('repo_architecture', 'Modul Repository Discovery belum dieksekusi pada sesi ini.'),
      bullets: (modMap.get('repo_architecture')?.testCases ?? []).map(
        (t) => `[${t.status}] ${t.testCode}: ${t.actualResult}`
      ),
    },
    {
      sectionNumber: 5,
      title: 'Functional Testing Results',
      status: pickStatus('functional'),
      summary: pickSummary('functional', 'Modul Functional Testing belum dieksekusi pada sesi ini.'),
      bullets: (modMap.get('functional')?.testCases ?? []).map(
        (t) => `[${t.status}] ${t.testCode} (${t.durationMs}ms): ${t.actualResult}`
      ),
    },
    {
      sectionNumber: 6,
      title: 'Code Quality Assessment',
      status: pickStatus('code_quality'),
      summary: pickSummary('code_quality', 'Modul Code Quality belum dieksekusi pada sesi ini.'),
      bullets: (modMap.get('code_quality')?.testCases ?? []).map(
        (t) => `[${t.status}] ${t.testCode}: ${t.actualResult}`
      ),
    },
    {
      sectionNumber: 7,
      title: 'Performance Assessment',
      status: pickStatus('performance'),
      summary: pickSummary('performance', 'Modul Performance belum dieksekusi pada sesi ini.'),
      bullets: (modMap.get('performance')?.testCases ?? []).map(
        (t) => `[${t.status}] ${t.testCode}: ${t.actualResult}`
      ),
    },
    {
      sectionNumber: 8,
      title: 'Security Assessment',
      status: pickStatus('security'),
      summary: pickSummary('security', 'Modul Security Audit belum dieksekusi pada sesi ini.'),
      bullets: (modMap.get('security')?.testCases ?? []).map(
        (t) => `[${t.status}] ${t.testCode}: ${t.actualResult}`
      ),
    },
    {
      sectionNumber: 9,
      title: 'Accessibility Assessment',
      status: pickStatus('accessibility'),
      summary: pickSummary('accessibility', 'Modul Accessibility WCAG belum dieksekusi pada sesi ini.'),
      bullets: (modMap.get('accessibility')?.testCases ?? []).map(
        (t) => `[${t.status}] ${t.testCode}: ${t.actualResult}`
      ),
    },
    {
      sectionNumber: 10,
      title: 'Compatibility Assessment',
      status: pickStatus('compatibility'),
      summary: pickSummary('compatibility', 'Modul Compatibility Matrix belum dieksekusi pada sesi ini.'),
      bullets: (modMap.get('compatibility')?.testCases ?? []).map(
        (t) => `[${t.status}] ${t.testCode}: ${t.actualResult}`
      ),
    },
    {
      sectionNumber: 11,
      title: 'API & Database Integration Assessment',
      status: pickStatus('api_database'),
      summary: pickSummary('api_database', 'Modul API & Database Integration belum dieksekusi pada sesi ini.'),
      bullets: (modMap.get('api_database')?.testCases ?? []).map(
        (t) => `[${t.status}] ${t.testCode}: ${t.actualResult}`
      ),
    },
    {
      sectionNumber: 12,
      title: 'Reliability Assessment',
      status: pickStatus('reliability'),
      summary: pickSummary('reliability', 'Modul Reliability belum dieksekusi pada sesi ini.'),
      bullets: (modMap.get('reliability')?.testCases ?? []).map(
        (t) => `[${t.status}] ${t.testCode}: ${t.actualResult}`
      ),
    },
    {
      sectionNumber: 13,
      title: 'Deployment Readiness',
      status: pickStatus('deployment'),
      summary: pickSummary('deployment', 'Modul Deployment Readiness belum dieksekusi pada sesi ini.'),
      bullets: (modMap.get('deployment')?.testCases ?? []).map(
        (t) => `[${t.status}] ${t.testCode}: ${t.actualResult}`
      ),
    },
    {
      sectionNumber: 14,
      title: 'Root Cause Analysis',
      status: sortedFindings.length === 0 ? 'PASS' : 'WARNING',
      summary: `Analisis akar penyebab (Root Cause) dari ${sortedFindings.length} temuan aktif/tercatat di seluruh dimensi.`,
      bullets:
        sortedFindings.length === 0
          ? ['Tidak ada temuan kegagalan yang memerlukan perbaikan akar penyebab.']
          : sortedFindings.slice(0, 12).map(
              (f) => `[${f.severity}] ${f.findingCode} (${f.affectedFile || f.moduleKey}): ${f.rootCause}`
            ),
    },
    {
      sectionNumber: 15,
      title: 'Risk Assessment Matrix',
      status: scoring.findingsBySeverity.CRITICAL > 0 ? 'FAIL' : scoring.findingsBySeverity.HIGH > 0 ? 'WARNING' : 'PASS',
      summary: 'Penilaian risiko menggunakan formula Risk Score = Likelihood (1–5) × Impact (1–5): 20–25 Critical, 15–19 High, 8–14 Medium, 1–7 Low.',
      bullets:
        topRisks.length === 0
          ? ['Seluruh temuan berada di bawah ambang risiko signifikan.']
          : topRisks.map(
              (f) => `Risk ${f.riskScore}/25 (L=${f.likelihood} × I=${f.impact}) [${f.severity}] — ${f.title}`
            ),
    },
    {
      sectionNumber: 16,
      title: 'Prioritized Remediation Roadmap',
      status: sortedFindings.length === 0 ? 'PASS' : 'WARNING',
      summary: 'Urutan perbaikan direkomendasikan mulai dari temuan Risk Score tertinggi (Critical -> High -> Medium -> Low).',
      bullets:
        topRisks.length === 0
          ? ['Tidak ada item remediasi mendesak saat ini.']
          : topRisks.map(
              (f, idx) =>
                `${idx + 1}. [${f.severity}] ${f.title} -> Quick: ${f.recommendationQuick} | Standard: ${f.recommendationStandard}`
            ),
    },
    {
      sectionNumber: 17,
      title: 'Retest Results',
      status: retestNote ? 'PASS' : 'NOT_TESTED',
      summary: retestNote || 'Sesi ini adalah audit awal atau penuh; gunakan tombol "Rerun Failed Tests" untuk membandingkan hasil sebelum/sesudah perbaikan.',
      bullets: scoring.dimensions.map(
        (d) => `${d.label}: ${d.score !== null ? `${d.score}/100` : 'NOT TESTED'} (${d.status})`
      ),
    },
    {
      sectionNumber: 18,
      title: 'Final Technical Assessment',
      status: scoring.productionReady ? 'PASS' : scoring.criticalGateTriggered ? 'FAIL' : 'WARNING',
      summary: scoring.productionReady
        ? `Aplikasi ${targetName} memenuhi syarat Production-Ready (Skor ${scoring.overallScore}/100, Coverage ${scoring.coveragePct}%, tanpa temuan High/Critical terbuka).`
        : `Aplikasi ${targetName} berstatus ${scoring.readinessLabel} (Skor ${scoring.overallScore ?? 'N/A'}/100, Coverage ${scoring.coveragePct}%). Selesaikan seluruh temuan Critical/High dan item NOT_TESTED/BLOCKED sebelum promosi ke production penuh.`,
      bullets: [
        `Total Dimensi Diuji: ${scoring.dimensions.filter((d) => d.score !== null).length}/8`,
        `Critical Gate Triggered: ${scoring.criticalGateTriggered ? 'YA' : 'TIDAK'}`,
        `Production Ready Verdict: ${scoring.productionReady ? 'YA' : 'BELUM'}`,
      ],
    },
  ];

  return {
    generatedAt: new Date().toISOString(),
    targetName,
    environment,
    sections,
  };
}
