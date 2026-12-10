import fs from 'node:fs';
import path from 'node:path';
import type {
  AuditExecutionContext,
  AuditFindingRecord,
  AuditModuleOutput,
  AuditSeverity,
  AuditTestCaseRecord,
} from './types.ts';
import {
  aggregateStatusFromTests,
  computeRiskScore,
  httpProbe,
  redactSecrets,
  runCommandSafe,
} from './utils.ts';

interface StaticPatternRule {
  id: string;
  severity: AuditSeverity;
  cvss: number;
  likelihood: number;
  impact: number;
  title: string;
  description: string;
  rootCause: string;
  regex: RegExp;
  fileExts: Set<string>;
  quickFix: string;
  standardFix: string;
  structuralFix: string;
}

const OWASP_STATIC_RULES: StaticPatternRule[] = [
  {
    id: 'SEC-HARDCODED-SECRET',
    severity: 'CRITICAL',
    cvss: 9.1,
    likelihood: 4,
    impact: 5,
    title: 'Potensi API Key / Credential Hardcoded di Source Code',
    description: 'Pola token/kunci rahasia literal terdeteksi di dalam kode sumber.',
    rootCause: 'Kredensial ditulis langsung di source file alih-alih dimuat melalui `process.env`.',
    regex: /(?:AIza[0-9A-Za-z\-_]{24,}|sk-[A-Za-z0-9]{24,}|-----BEGIN (?:RSA |EC )?PRIVATE KEY-----)/g,
    fileExts: new Set(['.ts', '.tsx', '.js', '.jsx', '.py']),
    quickFix: 'Cabut kunci, rotasi segera di provider, dan pindahkan ke environment variable server.',
    standardFix: 'Gunakan Secret Manager / Cloud Run environment secrets.',
    structuralFix: 'Terapkan pre-commit secret scanning otomatis.',
  },
  {
    id: 'SEC-XSS-SINK',
    severity: 'HIGH',
    cvss: 7.4,
    likelihood: 3,
    impact: 4,
    title: 'Potensi DOM XSS Sink (`dangerouslySetInnerHTML` / `innerHTML`)',
    description: 'Penggunaan injeksi HTML mentah berisiko XSS apabila menerima input tidak tersanitasi.',
    rootCause: 'Rendering HTML string langsung alih-alih menggunakan binding React JSX yang aman.',
    regex: /(?:\bdangerouslySetInnerHTML\b|\.innerHTML\s*=|\bdocument\.write\s*\()/g,
    fileExts: new Set(['.ts', '.tsx', '.js', '.jsx']),
    quickFix: 'Ganti dengan komponen JSX terstruktur atau sanitasi ketat.',
    standardFix: 'Terapkan kebijakan zero-raw-HTML dan Content-Security-Policy.',
    structuralFix: 'Audit seluruh komponen markdown/HTML renderer dengan sanitizer terverifikasi.',
  },
  {
    id: 'SEC-CMD-INJECTION',
    severity: 'HIGH',
    cvss: 8.1,
    likelihood: 2,
    impact: 5,
    title: 'Eksekusi Subprocess Berisiko Command Injection (`shell: true` / `exec(`)',
    description: 'Pemanggilan shell command secara langsung berisiko injeksi argumen apabila menerima input user.',
    rootCause: 'Menggunakan shell interpreter (`shell: true` atau `os.system`) daripada `execFile` / `subprocess.run(..., shell=False)`.',
    regex: /(?:shell\s*:\s*true|subprocess\.(?:Popen|run|call)\([^)]*shell\s*=\s*True|\bos\.system\s*\()/g,
    fileExts: new Set(['.ts', '.tsx', '.js', '.py']),
    quickFix: 'Ubah menjadi `execFile` dengan `shell: false` dan array argumen tervalidasi.',
    standardFix: 'Gunakan allowlist argumen dan sanitasi path.',
    structuralFix: 'Isolasi eksekusi subprocess dalam runner terpusat dengan timeout dan pembatasan privilege.',
  },
  {
    id: 'SEC-EVAL-DYNAMIC',
    severity: 'HIGH',
    cvss: 7.5,
    likelihood: 2,
    impact: 4,
    title: 'Penggunaan Eksekusi Dinamis `eval()` / `new Function()`',
    description: 'Evaluasi kode dinamis membuka celah eksekusi kode arbitrer dan menghambat optimasi CSP.',
    rootCause: 'Evaluasi ekspresi string dinamis tanpa parser sandbox.',
    regex: /(?:\beval\s*\(|new\s+Function\s*\()/g,
    fileExts: new Set(['.ts', '.tsx', '.js', '.py']),
    quickFix: 'Ganti dengan parser DSL/AST deterministik tanpa `eval`.',
    standardFix: 'Blokir `unsafe-eval` pada Content-Security-Policy.',
    structuralFix: 'Gunakan evaluator berbasis whitelist operator.',
  },
];

function collectCodeFiles(root: string): string[] {
  const out: string[] = [];
  const targets = ['server.ts', 'src', 'python', 'backend_quant'];
  function walk(abs: string) {
    let stat: fs.Stats;
    try {
      stat = fs.statSync(abs);
    } catch {
      return;
    }
    if (stat.isFile()) {
      out.push(abs);
      return;
    }
    if (!stat.isDirectory()) return;
    for (const ent of fs.readdirSync(abs, { withFileTypes: true })) {
      if (['node_modules', '.git', 'dist', '.data', '__pycache__'].includes(ent.name)) continue;
      walk(path.join(abs, ent.name));
    }
  }
  for (const t of targets) {
    const abs = path.join(root, t);
    if (fs.existsSync(abs)) walk(abs);
  }
  return out;
}

export async function runSecurityAudit(ctx: AuditExecutionContext): Promise<AuditModuleOutput> {
  const started = performance.now();
  const testCases: AuditTestCaseRecord[] = [];
  const findings: AuditFindingRecord[] = [];

  ctx.onLog('INFO', 'security', 'Menjalankan static OWASP Top 10 scan, dependency CVE audit, dan live HTTP security probe...');

  // 1. Static OWASP code scan
  const files = collectCodeFiles(ctx.workspaceRoot);
  const staticMatches: Array<{ rule: StaticPatternRule; file: string; line: number; snippet: string }> = [];

  for (const abs of files) {
    const rel = path.relative(ctx.workspaceRoot, abs).replace(/\\/g, '/');
    // Skip audit engine self-patterns & unit tests
    if (rel.startsWith('src/server/audit/') || rel.endsWith('.test.ts') || path.basename(rel).startsWith('test_')) {
      continue;
    }
    const ext = path.extname(rel).toLowerCase();
    let content = '';
    try {
      content = fs.readFileSync(abs, 'utf8');
    } catch {
      continue;
    }
    const lines = content.split('\n');
    let inPyDocstring = false;
    let inJsBlockComment = false;
    for (let i = 0; i < lines.length; i++) {
      const rawLine = lines[i];
      const trimmed = rawLine.trim();

      if (ext === '.py') {
        const tripleQuotes = (trimmed.match(/"""|'''/g) ?? []).length;
        if (inPyDocstring) {
          if (tripleQuotes % 2 === 1) inPyDocstring = false;
          continue;
        }
        if (tripleQuotes > 0) {
          if (tripleQuotes % 2 === 1) inPyDocstring = true;
          continue;
        }
      } else {
        if (inJsBlockComment) {
          if (trimmed.includes('*/')) inJsBlockComment = false;
          continue;
        }
        if (trimmed.startsWith('/*')) {
          if (!trimmed.includes('*/')) inJsBlockComment = true;
          continue;
        }
      }

      const isSingleComment = ext === '.py' ? trimmed.startsWith('#') : trimmed.startsWith('//') || trimmed.startsWith('*');
      // For executable-pattern rules, ignore prose inside quoted string literals so documentation text does not trigger false positives
      const codeOnlyLine = rawLine
        .replace(/'(?:\\.|[^'\\])*'/g, "''")
        .replace(/"(?:\\.|[^"\\])*"/g, '""')
        .replace(/`(?:\\.|[^`\\])*`/g, '``');

      for (const rule of OWASP_STATIC_RULES) {
        if (!rule.fileExts.has(ext)) continue;
        if (isSingleComment && rule.id !== 'SEC-HARDCODED-SECRET') continue;
        const targetLine = rule.id === 'SEC-HARDCODED-SECRET' ? rawLine : codeOnlyLine;
        rule.regex.lastIndex = 0;
        if (rule.regex.test(targetLine)) {
          staticMatches.push({
            rule,
            file: rel,
            line: i + 1,
            snippet: redactSecrets(trimmed.slice(0, 140)),
          });
        }
      }
    }
  }

  testCases.push({
    moduleKey: 'security',
    testCode: 'SEC-STATIC-01',
    scenario: 'Static OWASP scan (hardcoded secrets, XSS sinks, command injection, eval)',
    testInput: `${files.length} source files (excluding tests/audit rules)`,
    expectedResult: '0 CRITICAL/HIGH static security pattern hits',
    actualResult: `${staticMatches.length} pola terdeteksi`,
    status: staticMatches.some((m) => m.rule.severity === 'CRITICAL')
      ? 'FAIL'
      : staticMatches.length > 0
        ? 'WARNING'
        : 'PASS',
    evidenceText:
      staticMatches.length === 0
        ? 'Tidak ada pola secret literal, raw DOM XSS, shell=True, atau eval() ditemukan.'
        : staticMatches.map((m) => `[${m.rule.severity}] ${m.file}:${m.line} — ${m.snippet}`).join('\n'),
    durationMs: 45,
  });

  for (const hit of staticMatches.slice(0, 10)) {
    findings.push({
      moduleKey: 'security',
      findingCode: `${hit.rule.id}-${hit.line}`,
      severity: hit.rule.severity,
      title: hit.rule.title,
      description: hit.rule.description,
      rootCause: hit.rule.rootCause,
      affectedFile: hit.file,
      lineNumber: hit.line,
      cvssScore: hit.rule.cvss,
      likelihood: hit.rule.likelihood,
      impact: hit.rule.impact,
      riskScore: computeRiskScore(hit.rule.likelihood, hit.rule.impact),
      recommendationQuick: hit.rule.quickFix,
      recommendationStandard: hit.rule.standardFix,
      recommendationStructural: hit.rule.structuralFix,
      evidenceText: `${hit.file}:${hit.line} -> ${hit.snippet}`,
    });
  }

  // 2. Route authentication check (inspect Express routers for unprotected mutating endpoints)
  const routeFiles = files.filter((f) => f.includes('src/server/routes/'));
  const unprotectedMutations: string[] = [];
  for (const rf of routeFiles) {
    const rel = path.relative(ctx.workspaceRoot, rf).replace(/\\/g, '/');
    const txt = fs.readFileSync(rf, 'utf8');
    const usesRouterLevelAuth = /router\.use\(\s*requireAuth\s*\)/.test(txt);
    if (usesRouterLevelAuth) continue;
    const mutRegex = /router\.(post|put|patch|delete)\(\s*['"`]([^'"`]+)['"`]\s*,([\s\S]{0,120})/g;
    let m: RegExpExecArray | null;
    while ((m = mutRegex.exec(txt)) !== null) {
      const handlerPrefix = m[3];
      if (!handlerPrefix.includes('requireAuth')) {
        unprotectedMutations.push(`${rel} [${m[1].toUpperCase()} ${m[2]}]`);
      }
    }
  }

  testCases.push({
    moduleKey: 'security',
    testCode: 'SEC-AUTHZ-01',
    scenario: 'Audit proteksi `requireAuth` pada seluruh endpoint mutasi (POST/PUT/PATCH/DELETE)',
    testInput: `${routeFiles.length} router Express`,
    expectedResult: 'Seluruh mutating endpoints dilindungi middleware auth',
    actualResult:
      unprotectedMutations.length === 0
        ? 'Semua endpoint mutasi memakai requireAuth'
        : `${unprotectedMutations.length} endpoint mutasi tanpa requireAuth eksplisit`,
    status: unprotectedMutations.length === 0 ? 'PASS' : 'WARNING',
    evidenceText: unprotectedMutations.join(', ') || '100% route mutasi terlindungi.',
    durationMs: 15,
  });

  if (unprotectedMutations.length > 0) {
    findings.push({
      moduleKey: 'security',
      findingCode: 'SEC-UNPROTECTED-MUTATION',
      severity: 'MEDIUM',
      title: `${unprotectedMutations.length} endpoint mutasi tanpa middleware requireAuth lokal`,
      description: 'Terdapat route mutasi yang belum mencantumkan middleware `requireAuth` pada deklarasi route.',
      rootCause: 'Auth tidak dipasang di level router ataupun per handler mutasi.',
      affectedFile: unprotectedMutations[0]?.split(' ')[0] ?? null,
      cvssScore: 6.1,
      likelihood: 3,
      impact: 3,
      riskScore: computeRiskScore(3, 3),
      recommendationQuick: 'Tambahkan `requireAuth` pada route mutasi sensitif.',
      recommendationStandard: 'Verifikasi kepemilikan resource via `req.dbUser.id`.',
      recommendationStructural: 'Terapkan auth default-deny pada router mutasi.',
      evidenceText: unprotectedMutations.join('\n'),
    });
  }

  // 3. Live Dependency Vulnerability Scan via `bun audit --json`
  const auditRes = await runCommandSafe('bun', ['audit', '--json'], {
    cwd: ctx.workspaceRoot,
    timeoutMs: 20_000,
  });

  let cveSummary: { totalAdvisories: number; highOrCrit: number; packages: Array<{ pkg: string; severity: string; title: string; cvss: number; url: string }> } = {
    totalAdvisories: 0,
    highOrCrit: 0,
    packages: [],
  };

  const combinedAuditOut = `${auditRes.stdout}\n${auditRes.stderr}`;
  const jsonStart = combinedAuditOut.indexOf('{');
  const jsonEnd = combinedAuditOut.lastIndexOf('}');
  let cveScanRan = false;
  if (jsonStart >= 0 && jsonEnd > jsonStart) {
    try {
      const parsed = JSON.parse(combinedAuditOut.slice(jsonStart, jsonEnd + 1)) as Record<
        string,
        Array<{ id: number; url: string; title: string; severity: string; cvss?: { score?: number }; vulnerable_versions?: string }>
      >;
      cveScanRan = true;
      for (const [pkgName, advisories] of Object.entries(parsed)) {
        if (!Array.isArray(advisories)) continue;
        for (const adv of advisories) {
          const sev = String(adv.severity || 'low').toLowerCase();
          cveSummary.totalAdvisories++;
          if (sev === 'high' || sev === 'critical') cveSummary.highOrCrit++;
          cveSummary.packages.push({
            pkg: pkgName,
            severity: sev.toUpperCase(),
            title: adv.title,
            cvss: Number(adv.cvss?.score ?? 5.0),
            url: adv.url,
          });
        }
      }
    } catch {
      cveScanRan = false;
    }
  }

  testCases.push({
    moduleKey: 'security',
    testCode: 'SEC-DEPS-01',
    scenario: 'Dependency CVE Vulnerability Scan (`bun audit --json`)',
    testInput: 'bun.lock dependency tree',
    expectedResult: '0 CRITICAL/HIGH known dependency CVEs',
    actualResult: !cveScanRan
      ? 'bun audit gagal dijalankan / output tidak tersedia'
      : `${cveSummary.totalAdvisories} advisories (${cveSummary.highOrCrit} High/Critical)`,
    status: !cveScanRan ? 'BLOCKED' : cveSummary.highOrCrit > 0 ? 'FAIL' : cveSummary.totalAdvisories > 0 ? 'WARNING' : 'PASS',
    evidenceText: cveSummary.packages
      .slice(0, 6)
      .map((p) => `${p.pkg} [${p.severity} CVSS ${p.cvss}]: ${p.title}`)
      .join('\n'),
    durationMs: auditRes.durationMs,
  });

  if (cveScanRan && cveSummary.packages.length > 0) {
    // Group by package to keep findings clean and actionable
    const byPkg = new Map<string, typeof cveSummary.packages>();
    for (const p of cveSummary.packages) {
      const arr = byPkg.get(p.pkg) ?? [];
      arr.push(p);
      byPkg.set(p.pkg, arr);
    }
    for (const [pkg, list] of byPkg.entries()) {
      const top = [...list].sort((a, b) => b.cvss - a.cvss)[0];
      const mappedSev: AuditSeverity =
        top.severity === 'CRITICAL' ? 'CRITICAL' : top.severity === 'HIGH' ? 'HIGH' : top.severity === 'MODERATE' ? 'MEDIUM' : 'LOW';
      const likelihood = mappedSev === 'HIGH' || mappedSev === 'CRITICAL' ? 4 : 2;
      const impact = mappedSev === 'CRITICAL' ? 5 : mappedSev === 'HIGH' ? 4 : 3;
      findings.push({
        moduleKey: 'security',
        findingCode: `SEC-CVE-${pkg.toUpperCase().replace(/[^A-Z0-9]/g, '_')}`,
        severity: mappedSev,
        title: `Kerentanan Dependensi pada \`${pkg}\` (${list.length} advisory)`,
        description: list.map((l) => `${l.title} (CVSS ${l.cvss})`).join('; '),
        rootCause: `Versi paket \`${pkg}\` di lockfile berada pada rentang rentan.`,
        affectedFile: 'package.json / bun.lock',
        cvssScore: top.cvss,
        likelihood,
        impact,
        riskScore: computeRiskScore(likelihood, impact),
        recommendationQuick: `Evaluasi upgrade/mitigasi paket \`${pkg}\` (mis. \`bun update ${pkg}\` jika tersedia versi aman).`,
        recommendationStandard: 'Jalankan `bun audit` berkala pada CI/CD dan batasi eksposur parser pada input tak tepercaya.',
        recommendationStructural: 'Migrasi dari paket yang tidak terawat atau memiliki CVE terbuka tanpa patch.',
        evidenceText: list.map((l) => `${l.severity}: ${l.title} (${l.url})`).join('\n'),
      });
    }
  }

  // 4. Live HTTP Security Probes against running server
  const [unauthMutProbe, corsProbe, headersProbe] = await Promise.all([
    httpProbe(`${ctx.localBaseUrl}/api/portfolios`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Unauthorized Probe' }),
    }),
    httpProbe(`${ctx.localBaseUrl}/api/ping`, {
      method: 'OPTIONS',
      headers: {
        Origin: 'https://untrusted-evil-origin.example.com',
        'Access-Control-Request-Method': 'POST',
      },
    }),
    httpProbe(`${ctx.localBaseUrl}/api/health`),
  ]);

  // 4a Unauthenticated POST probe
  const authEnforced = unauthMutProbe.status === 401 || unauthMutProbe.status === 403;
  testCases.push({
    moduleKey: 'security',
    testCode: 'SEC-HTTP-AUTH',
    scenario: 'Probe endpoint mutasi tanpa token / workspace header (`POST /api/portfolios`)',
    testInput: 'POST /api/portfolios without auth headers',
    expectedResult: 'HTTP 401 atau 403 (ditolak server)',
    actualResult: `HTTP ${unauthMutProbe.status}${unauthMutProbe.error ? ` (${unauthMutProbe.error})` : ''}`,
    status: unauthMutProbe.status === 0 ? 'BLOCKED' : authEnforced ? 'PASS' : 'FAIL',
    durationMs: unauthMutProbe.durationMs,
  });

  if (unauthMutProbe.status > 0 && !authEnforced) {
    findings.push({
      moduleKey: 'security',
      findingCode: 'SEC-BROKEN-AUTH-GATE',
      severity: 'CRITICAL',
      title: 'Endpoint mutasi menerima permintaan tanpa autentikasi',
      description: `POST /api/portfolios mengembalikan HTTP ${unauthMutProbe.status} tanpa kredensial.`,
      rootCause: 'Middleware auth gagal memblokir request anonim.',
      affectedFile: 'src/middleware/auth.ts',
      cvssScore: 9.0,
      likelihood: 5,
      impact: 5,
      riskScore: computeRiskScore(5, 5),
      recommendationQuick: 'Pastikan `requireAuth` menolak request tanpa identitas dengan status 401.',
      recommendationStandard: 'Aktifkan Firebase Bearer auth verification untuk deployment publik.',
      recommendationStructural: 'Terapkan auth guard global pada seluruh route `/api/*` kecuali healthcheck.',
      evidenceText: unauthMutProbe.bodyText.slice(0, 300),
    });
  }

  // 4b CORS untrusted origin probe
  const evilOriginReflected = corsProbe.headers['access-control-allow-origin'] === 'https://untrusted-evil-origin.example.com' ||
    corsProbe.headers['access-control-allow-origin'] === '*';
  testCases.push({
    moduleKey: 'security',
    testCode: 'SEC-HTTP-CORS',
    scenario: 'Uji kebijakan CORS terhadap origin eksternal tak tepercaya',
    testInput: 'OPTIONS /api/ping Origin: https://untrusted-evil-origin.example.com',
    expectedResult: 'HTTP 403 atau tidak merefleksikan Access-Control-Allow-Origin',
    actualResult: `HTTP ${corsProbe.status}, ACAO: ${corsProbe.headers['access-control-allow-origin'] ?? '(none)'}`,
    status: corsProbe.status === 0 ? 'BLOCKED' : !evilOriginReflected ? 'PASS' : 'FAIL',
    durationMs: corsProbe.durationMs,
  });

  // 4c Security headers probe
  const hasNosniff = headersProbe.headers['x-content-type-options'] === 'nosniff';
  const hasCsp = Boolean(headersProbe.headers['content-security-policy']);
  const hasHsts = Boolean(headersProbe.headers['strict-transport-security']);
  const missingHeaders = [
    !hasNosniff ? 'X-Content-Type-Options: nosniff' : null,
    !hasCsp ? 'Content-Security-Policy' : null,
    !hasHsts ? 'Strict-Transport-Security' : null,
  ].filter(Boolean) as string[];

  testCases.push({
    moduleKey: 'security',
    testCode: 'SEC-HTTP-HEADERS',
    scenario: 'Pemeriksaan HTTP Security Headers pada respons `/api/health`',
    testInput: 'GET /api/health',
    expectedResult: 'X-Content-Type-Options, CSP, dan HSTS terpasang',
    actualResult: missingHeaders.length === 0 ? 'Semua header keamanan hadir' : `Header belum terpasang: ${missingHeaders.join(', ')}`,
    status: headersProbe.status === 0 ? 'BLOCKED' : missingHeaders.length === 0 ? 'PASS' : 'WARNING',
    durationMs: headersProbe.durationMs,
  });

  if (headersProbe.status > 0 && missingHeaders.length > 0) {
    findings.push({
      moduleKey: 'security',
      findingCode: 'SEC-MISSING-HEADERS',
      severity: 'MEDIUM',
      title: `Header keamanan HTTP belum lengkap (${missingHeaders.length} absen)`,
      description: `Server belum mengirim header proteksi standar: ${missingHeaders.join(', ')}.`,
      rootCause: 'Middleware Express belum menyertakan header hardening (`X-Content-Type-Options`, `X-Frame-Options`, `CSP`).',
      affectedFile: 'server.ts',
      cvssScore: 5.3,
      likelihood: 3,
      impact: 3,
      riskScore: computeRiskScore(3, 3),
      recommendationQuick: 'Tambahkan `X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`, dan `Referrer-Policy` di middleware Express.',
      recommendationStandard: 'Konfigurasikan `Content-Security-Policy` dan HSTS di reverse proxy / Cloud Run ingress.',
      recommendationStructural: 'Gunakan baseline HTTP security headers standar di semua microservice.',
      evidenceText: `Missing: ${missingHeaders.join(', ')}`,
    });
  }

  // Score calculation respecting severity honestly
  let score = 100;
  for (const f of findings) {
    if (f.severity === 'CRITICAL') score -= 35;
    else if (f.severity === 'HIGH') score -= 18;
    else if (f.severity === 'MEDIUM') score -= 8;
    else if (f.severity === 'LOW') score -= 3;
  }
  score = Math.max(5, score);

  const durationMs = Math.max(1, Math.round(performance.now() - started));
  ctx.onLog('INFO', 'security', `Security audit selesai: ${findings.length} temuan, skor ${score}/100.`);

  return {
    moduleKey: 'security',
    moduleName: 'Security & OWASP Top 10',
    scoreDimension: 'security',
    status: findings.some((f) => f.severity === 'CRITICAL' || f.severity === 'HIGH')
      ? 'FAIL'
      : aggregateStatusFromTests(testCases.map((t) => t.status)),
    score,
    coveragePct: cveScanRan ? 95 : 80,
    testCases,
    findings,
    evidence: {
      staticFilesScanned: files.length,
      staticMatchesCount: staticMatches.length,
      unprotectedMutationsCount: unprotectedMutations.length,
      cveScanRan,
      cveSummary,
      httpSecurityHeaders: headersProbe.headers,
      missingHeaders,
      authEnforced,
      corsProtected: !evilOriginReflected,
    },
    durationMs,
  };
}
