export type DesktopUpdateStatus =
  | 'idle'
  | 'checking'
  | 'available'
  | 'downloading'
  | 'downloaded'
  | 'installing'
  | 'up-to-date'
  | 'error'
  | 'unsupported';

export interface DesktopUpdateProgress {
  percent: number;
  transferred: number;
  total: number;
  bytesPerSecond: number;
}

export interface DesktopUpdateState {
  appName: string;
  currentVersion: string;
  latestVersion: string;
  buildNumber: string;
  releaseDate: string | null;
  releaseName: string | null;
  changelog: string;
  status: DesktopUpdateStatus;
  progress: DesktopUpdateProgress;
  message: string;
  error: string | null;
  lastCheckedAt: string | null;
  canCancel: boolean;
  isPackaged: boolean;
  repositoryUrl: string;
  releaseUrl?: string;
  downloadUrl?: string | null;
  channel?: string;
  configSource?: string;
}

export interface DesktopBackendStatus {
  mode: 'external-dev' | 'embedded';
  state: 'starting' | 'ready' | 'degraded' | 'stopped' | 'error';
  url: string | null;
  port: number | null;
  pid: number | null;
  lastError: string | null;
  restartCount: number;
}

export interface DesktopAppInfo {
  appName: string;
  version: string;
  buildNumber: string;
  releaseDate: string | null;
  commitSha: string;
  platform: string;
  arch: string;
  electronVersion: string;
  nodeVersion: string;
  chromeVersion: string;
  isPackaged: boolean;
  repositoryUrl: string;
  dataDir: string;
  backendStatus: DesktopBackendStatus | null;
}

export interface DesktopMenuActionEvent {
  action: 'check-for-updates' | 'view-changelog' | 'about';
}

export interface DesktopActionResult {
  ok: boolean;
  state?: DesktopUpdateState;
  message?: string;
  error?: string;
}

export interface DesktopAPI {
  readonly isDesktop: boolean;
  readonly platform: string;
  getAppVersion: () => Promise<string>;
  getAppInfo: () => Promise<DesktopAppInfo>;
  checkForUpdates: () => Promise<DesktopUpdateState>;
  downloadUpdate: () => Promise<DesktopActionResult>;
  cancelDownload: () => Promise<DesktopActionResult>;
  installUpdate: () => Promise<DesktopActionResult>;
  getUpdateState: () => Promise<DesktopUpdateState>;
  getBackendStatus: () => Promise<DesktopBackendStatus | null>;
  restartBackend: () => Promise<{ ok: boolean; error?: string | null; state?: DesktopBackendStatus }>;
  openExternal: (url: string) => Promise<{ ok: boolean; error?: string }>;
  openNewWindow: () => Promise<{ ok: boolean; error?: string }>;
  onUpdateStatus: (callback: (state: DesktopUpdateState) => void) => () => void;
  onMenuAction: (callback: (event: DesktopMenuActionEvent) => void) => () => void;
  onBackendStatus: (callback: (status: DesktopBackendStatus) => void) => () => void;
}

declare global {
  interface Window {
    desktopAPI?: DesktopAPI;
  }
}
