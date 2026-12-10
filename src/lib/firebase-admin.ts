import fs from 'node:fs';
import path from 'node:path';
import { initializeApp, getApps } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';

function loadFirebaseProjectId(): string | undefined {
  const candidates = [
    process.env.WEALTHRIO_RESOURCES_DIR
      ? path.resolve(process.env.WEALTHRIO_RESOURCES_DIR, 'firebase-applet-config.json')
      : null,
    path.resolve(process.cwd(), 'firebase-applet-config.json'),
  ].filter(Boolean) as string[];

  for (const cfgPath of candidates) {
    try {
      if (fs.existsSync(cfgPath)) {
        const parsed = JSON.parse(fs.readFileSync(cfgPath, 'utf8')) as { projectId?: string };
        if (parsed.projectId) return parsed.projectId;
      }
    } catch {
      // try next candidate
    }
  }
  return process.env.FIREBASE_PROJECT_ID?.trim() || undefined;
}

const projectId = loadFirebaseProjectId();

if (!getApps().length) {
  initializeApp(projectId ? { projectId } : {});
}

export const adminAuth = getAuth();
