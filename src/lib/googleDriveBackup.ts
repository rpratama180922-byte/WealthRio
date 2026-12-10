export interface DriveBackupFileItem {
  id: string;
  name: string;
  size: number;
  modifiedTime: string;
  createdTime?: string;
  webViewLink?: string;
  appProperties?: Record<string, string>;
}

const DRIVE_FOLDER_NAME = 'WealthRio Backups';
const DRIVE_API_BASE = 'https://www.googleapis.com/drive/v3/files';
const DRIVE_UPLOAD_BASE = 'https://www.googleapis.com/upload/drive/v3/files';

export class DriveAuthExpiredError extends Error {
  constructor(message = 'Sesi akses Google Drive telah kedaluwarsa. Silakan hubungkan kembali akun Google Anda.') {
    super(message);
    this.name = 'DriveAuthExpiredError';
  }
}

async function driveFetch(url: string, accessToken: string, init: RequestInit = {}): Promise<Response> {
  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${accessToken}`);
  const res = await fetch(url, { ...init, headers });
  if (res.status === 401 || res.status === 403) {
    throw new DriveAuthExpiredError();
  }
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    let parsedMsg = `Google Drive API error (HTTP ${res.status})`;
    try {
      const parsed = JSON.parse(errText) as { error?: { message?: string } };
      if (parsed?.error?.message) parsedMsg = parsed.error.message;
    } catch {
      if (errText) parsedMsg = errText.slice(0, 200);
    }
    throw new Error(parsedMsg);
  }
  return res;
}

export async function ensureWealthRioBackupFolder(accessToken: string): Promise<string> {
  const query = encodeURIComponent(
    `name='${DRIVE_FOLDER_NAME}' and mimeType='application/vnd.google-apps.folder' and trashed=false`
  );
  const res = await driveFetch(`${DRIVE_API_BASE}?q=${query}&fields=files(id,name)&pageSize=5`, accessToken);
  const data = (await res.json()) as { files?: Array<{ id: string; name: string }> };
  if (data.files && data.files.length > 0) {
    return data.files[0].id;
  }

  const createRes = await driveFetch(DRIVE_API_BASE, accessToken, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: DRIVE_FOLDER_NAME,
      mimeType: 'application/vnd.google-apps.folder',
      description: 'Folder cadangan otomatis seluruh data aplikasi WealthRio Terminal.',
    }),
  });
  const created = (await createRes.json()) as { id: string };
  return created.id;
}

export async function listDriveBackupFiles(accessToken: string): Promise<DriveBackupFileItem[]> {
  const folderId = await ensureWealthRioBackupFolder(accessToken);
  const query = encodeURIComponent(
    `'${folderId}' in parents and trashed=false and mimeType='application/json'`
  );
  const fields = encodeURIComponent(
    'files(id,name,size,modifiedTime,createdTime,webViewLink,appProperties)'
  );
  const res = await driveFetch(
    `${DRIVE_API_BASE}?q=${query}&orderBy=modifiedTime desc&pageSize=30&fields=${fields}`,
    accessToken
  );
  const data = (await res.json()) as {
    files?: Array<{
      id: string;
      name: string;
      size?: string;
      modifiedTime?: string;
      createdTime?: string;
      webViewLink?: string;
      appProperties?: Record<string, string>;
    }>;
  };
  return (data.files ?? []).map((f) => ({
    id: f.id,
    name: f.name,
    size: Number(f.size ?? 0),
    modifiedTime: f.modifiedTime ?? new Date().toISOString(),
    createdTime: f.createdTime,
    webViewLink: f.webViewLink,
    appProperties: f.appProperties,
  }));
}

export async function uploadNewDriveBackup(
  accessToken: string,
  fileName: string,
  backupPayload: unknown,
  metaSummary?: { totalRecords?: number; checksumSha256?: string }
): Promise<DriveBackupFileItem> {
  const folderId = await ensureWealthRioBackupFolder(accessToken);
  const metadata = {
    name: fileName,
    parents: [folderId],
    mimeType: 'application/json',
    description: 'WealthRio Full Application Backup (Portfolios, Ledger, Research, Quant, & Preferences)',
    appProperties: {
      app: 'wealthrio',
      schemaVersion: 'wealthrio-full-backup-v2',
      totalRecords: String(metaSummary?.totalRecords ?? 0),
      checksum: String(metaSummary?.checksumSha256 ?? '').slice(0, 24),
    },
  };

  const boundary = `wealthrio_boundary_${Date.now().toString(36)}`;
  const jsonContent = JSON.stringify(backupPayload, null, 2);
  const multipartBody = [
    `--${boundary}`,
    'Content-Type: application/json; charset=UTF-8',
    '',
    JSON.stringify(metadata),
    `--${boundary}`,
    'Content-Type: application/json; charset=UTF-8',
    '',
    jsonContent,
    `--${boundary}--`,
  ].join('\r\n');

  const res = await driveFetch(
    `${DRIVE_UPLOAD_BASE}?uploadType=multipart&fields=id,name,size,modifiedTime,createdTime,webViewLink,appProperties`,
    accessToken,
    {
      method: 'POST',
      headers: {
        'Content-Type': `multipart/related; boundary=${boundary}`,
      },
      body: multipartBody,
    }
  );
  const created = (await res.json()) as {
    id: string;
    name: string;
    size?: string;
    modifiedTime?: string;
    createdTime?: string;
    webViewLink?: string;
    appProperties?: Record<string, string>;
  };
  return {
    id: created.id,
    name: created.name,
    size: Number(created.size ?? jsonContent.length),
    modifiedTime: created.modifiedTime ?? new Date().toISOString(),
    createdTime: created.createdTime,
    webViewLink: created.webViewLink,
    appProperties: created.appProperties,
  };
}

export async function overwriteDriveBackup(
  accessToken: string,
  fileId: string,
  backupPayload: unknown
): Promise<DriveBackupFileItem> {
  const jsonContent = JSON.stringify(backupPayload, null, 2);
  const res = await driveFetch(
    `${DRIVE_UPLOAD_BASE}/${encodeURIComponent(fileId)}?uploadType=media&fields=id,name,size,modifiedTime,createdTime,webViewLink,appProperties`,
    accessToken,
    {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json; charset=UTF-8',
      },
      body: jsonContent,
    }
  );
  const updated = (await res.json()) as {
    id: string;
    name: string;
    size?: string;
    modifiedTime?: string;
    createdTime?: string;
    webViewLink?: string;
    appProperties?: Record<string, string>;
  };
  return {
    id: updated.id,
    name: updated.name,
    size: Number(updated.size ?? jsonContent.length),
    modifiedTime: updated.modifiedTime ?? new Date().toISOString(),
    createdTime: updated.createdTime,
    webViewLink: updated.webViewLink,
    appProperties: updated.appProperties,
  };
}

export async function downloadDriveBackup(accessToken: string, fileId: string): Promise<Record<string, unknown>> {
  const res = await driveFetch(`${DRIVE_API_BASE}/${encodeURIComponent(fileId)}?alt=media`, accessToken);
  const text = await res.text();
  const parsed = JSON.parse(text) as unknown;
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Format file cadangan Google Drive tidak valid.');
  }
  return parsed as Record<string, unknown>;
}

export async function deleteDriveBackup(accessToken: string, fileId: string): Promise<void> {
  await driveFetch(`${DRIVE_API_BASE}/${encodeURIComponent(fileId)}`, accessToken, {
    method: 'DELETE',
  });
}

const CLIENT_STORAGE_KEYS_EXACT = [
  'wt_theme',
  'wt_theme_v1',
  'wt_workspace_users_v1',
  'wt_active_workspace_user_v1',
  'wt_python_runtime_mode',
  'wt_thesis_history_v1',
  'wt_saved_analytical_views_v1',
  'wt_liq_monthly_need',
  'wt_liq_obligations',
  'wt_inflation_assumption_pct',
];

const CLIENT_STORAGE_PREFIXES = [
  'wt_',
];

export function collectClientAppState(): Record<string, string> {
  if (typeof window === 'undefined' || !window.localStorage) return {};
  const snapshot: Record<string, string> = {};
  try {
    for (let i = 0; i < window.localStorage.length; i++) {
      const key = window.localStorage.key(i);
      if (!key) continue;
      if (
        CLIENT_STORAGE_KEYS_EXACT.includes(key) ||
        CLIENT_STORAGE_PREFIXES.some((prefix) => key.startsWith(prefix))
      ) {
        const val = window.localStorage.getItem(key);
        if (val !== null) {
          snapshot[key] = val;
        }
      }
    }
  } catch {
    // ignore storage access issues
  }
  return snapshot;
}

export function restoreClientAppState(clientState: Record<string, unknown> | undefined): number {
  if (typeof window === 'undefined' || !window.localStorage || !clientState) return 0;
  let restored = 0;
  try {
    for (const [key, value] of Object.entries(clientState)) {
      const isAllowed =
        CLIENT_STORAGE_KEYS_EXACT.includes(key) ||
        CLIENT_STORAGE_PREFIXES.some((prefix) => key.startsWith(prefix));
      if (isAllowed && typeof value === 'string') {
        window.localStorage.setItem(key, value);
        restored++;
      }
    }
  } catch {
    // ignore storage errors
  }
  return restored;
}
