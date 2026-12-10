import { execFile, spawn } from 'node:child_process';
import path from 'node:path';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);

export interface PythonHealthStatus {
  available: boolean;
  configuredBin: string;
  executable: string;
  version: string | null;
  latencyMs: number;
  modulesAvailable: boolean;
  physicsReady: boolean;
  checkedModules: string[];
  missingModules: string[];
  error: string | null;
}

let cachedHealth: { status: PythonHealthStatus; checkedAt: number } | null = null;
let cachedResolvedBin: { configuredValue: string; resolvedBin: string; version: string | null } | null = null;

export function getConfiguredPythonBin(): string {
  const configured = process.env.PYTHON_BIN?.trim();
  if (configured) return configured;
  return process.platform === 'win32' ? 'python' : 'python3';
}

export function getPythonDir(): string {
  return process.env.WEALTHRIO_PYTHON_DIR
    ? path.resolve(process.env.WEALTHRIO_PYTHON_DIR)
    : path.resolve(process.cwd(), 'python');
}

async function resolveWorkingPythonBin(forceRefresh = false): Promise<{
  executable: string;
  version: string | null;
  error: string | null;
}> {
  const configuredValue = process.env.PYTHON_BIN?.trim() ?? '';
  if (!forceRefresh && cachedResolvedBin && cachedResolvedBin.configuredValue === configuredValue) {
    return {
      executable: cachedResolvedBin.resolvedBin,
      version: cachedResolvedBin.version,
      error: null,
    };
  }

  const platformDefault = process.platform === 'win32' ? 'python' : 'python3';
  const candidates = Array.from(
    new Set([configuredValue, platformDefault, 'python3', 'python'].filter(Boolean))
  );

  let lastError: string | null = null;
  for (const candidate of candidates) {
    try {
      const { stdout, stderr } = await execFileAsync(candidate, ['--version'], {
        timeout: 3000,
        cwd: process.cwd(),
      });
      const version = (stdout || stderr || '').trim() || 'Python 3';
      if (configuredValue && candidate !== configuredValue) {
        console.warn(
          `[pythonQuantRunner] PYTHON_BIN="${configuredValue}" tidak dapat dijalankan; fallback otomatis ke "${candidate}" (${version}).`
        );
      }
      cachedResolvedBin = { configuredValue, resolvedBin: candidate, version };
      return { executable: candidate, version, error: null };
    } catch (err) {
      lastError = err instanceof Error ? err.message : String(err);
    }
  }

  return {
    executable: configuredValue || platformDefault,
    version: null,
    error: lastError || 'Python runtime not found',
  };
}

export async function checkPythonQuantHealth(forceRefresh = false): Promise<PythonHealthStatus> {
  const startedAt = performance.now();
  const now = Date.now();
  if (!forceRefresh && cachedHealth && now - cachedHealth.checkedAt < 30_000) {
    return cachedHealth.status;
  }

  const configuredBin = getConfiguredPythonBin();
  const checkedModules = [
    'quant_cli',
    'engine_v2',
    'analytics_v2',
    'indicators',
    'data_pipeline',
    'dsl_evaluator',
    'quant_intelligence',
    'smart_money_lab',
    'physics_surge_engine',
    'backtester',
  ];

  const resolved = await resolveWorkingPythonBin(forceRefresh);
  const executable = resolved.executable;
  const version = resolved.version;

  if (!version) {
    const status: PythonHealthStatus = {
      available: false,
      configuredBin,
      executable,
      version: null,
      latencyMs: Math.max(1, Math.round(performance.now() - startedAt)),
      modulesAvailable: false,
      physicsReady: false,
      checkedModules,
      missingModules: checkedModules,
      error: resolved.error || 'Python runtime unavailable',
    };
    cachedHealth = { status, checkedAt: now };
    return status;
  }

  const pythonDir = getPythonDir();
  const probeScript = [
    'import importlib, json, sys',
    `sys.path.insert(0, ${JSON.stringify(pythonDir)})`,
    `mods = ${JSON.stringify(checkedModules)}`,
    'missing = []',
    'for m in mods:',
    '  try:',
    '    importlib.import_module(m)',
    '  except Exception as e:',
    '    missing.append(f"{m}: {e}")',
    'print(json.dumps({"missing": missing}))',
  ].join('\n');

  try {
    const { stdout } = await execFileAsync(executable, ['-c', probeScript], {
      timeout: 5000,
      cwd: process.cwd(),
      env: { ...process.env, PYTHONPATH: pythonDir },
    });
    const parsed = JSON.parse(stdout.trim() || '{}') as { missing?: string[] };
    const missing = Array.isArray(parsed.missing) ? parsed.missing : [];
    const physicsMissing = missing.some((m) => m.startsWith('physics_surge_engine'));
    const status: PythonHealthStatus = {
      available: true,
      configuredBin,
      executable,
      version,
      latencyMs: Math.max(1, Math.round(performance.now() - startedAt)),
      modulesAvailable: missing.length === 0,
      physicsReady: !physicsMissing,
      checkedModules,
      missingModules: missing,
      error: missing.length > 0 ? `Module import issues: ${missing.join('; ')}` : null,
    };
    cachedHealth = { status, checkedAt: now };
    return status;
  } catch (err) {
    const status: PythonHealthStatus = {
      available: true,
      configuredBin,
      executable,
      version,
      latencyMs: Math.max(1, Math.round(performance.now() - startedAt)),
      modulesAvailable: false,
      physicsReady: false,
      checkedModules,
      missingModules: checkedModules,
      error: err instanceof Error ? err.message : String(err),
    };
    cachedHealth = { status, checkedAt: now };
    return status;
  }
}

export async function execPythonJsonScript(options: {
  scriptRelativePath: string;
  stdinPayload: unknown;
  timeoutMs?: number;
  label?: string;
}): Promise<Record<string, unknown>> {
  const { executable } = await resolveWorkingPythonBin();
  const pythonDir = getPythonDir();
  const normalizedRel = options.scriptRelativePath.replace(/\\/g, '/');
  const resolvedScript = normalizedRel.startsWith('python/')
    ? path.resolve(pythonDir, normalizedRel.slice('python/'.length))
    : path.resolve(process.cwd(), options.scriptRelativePath);
  const timeoutMs = options.timeoutMs ?? 45_000;
  const label = options.label ?? path.basename(options.scriptRelativePath);

  return new Promise((resolve, reject) => {
    const existingPyPath = process.env.PYTHONPATH ? `${pythonDir}${path.delimiter}${process.env.PYTHONPATH}` : pythonDir;
    const proc = spawn(executable, [resolvedScript], {
      cwd: path.dirname(pythonDir),
      stdio: ['pipe', 'pipe', 'pipe'],
      shell: false,
      env: {
        ...process.env,
        PYTHONPATH: existingPyPath,
        PYTHONUNBUFFERED: '1',
      },
    });

    let stdout = '';
    let stderr = '';
    let settled = false;

    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      proc.kill('SIGKILL');
      reject(
        new Error(
          `Eksekusi Python Quant (${label}) melebihi batas waktu ${Math.round(timeoutMs / 1000)} detik.`
        )
      );
    }, timeoutMs);

    proc.stdout.on('data', (chunk) => {
      stdout += chunk.toString();
    });

    proc.stderr.on('data', (chunk) => {
      stderr += chunk.toString();
    });

    proc.on('error', (err) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      reject(
        new Error(
          `Gagal menjalankan Python runtime (${executable}) untuk ${label}: ${err.message}`
        )
      );
    });

    proc.on('close', (code) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (code !== 0) {
        const cleanErr = stderr.trim() || `Python ${label} exited with code ${code}`;
        reject(new Error(cleanErr));
        return;
      }
      try {
        const parsed = JSON.parse(stdout) as Record<string, unknown>;
        resolve(parsed);
      } catch (e) {
        reject(
          new Error(
            `Output Python ${label} bukan JSON valid: ${e instanceof Error ? e.message : String(e)}`
          )
        );
      }
    });

    proc.stdin.on('error', (err) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      reject(new Error(`Gagal menulis input ke Python ${label}: ${err.message}`));
    });

    proc.stdin.write(JSON.stringify(options.stdinPayload));
    proc.stdin.end();
  });
}
