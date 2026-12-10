import React, { useCallback, useEffect, useState } from 'react';
import {
  ShieldCheck,
  Lock,
  Sparkles,
  Wifi,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  Save,
} from 'lucide-react';
import { Panel, SectionHeader, StatusTextBadge } from '../ui/TerminalPrimitives.tsx';
import { useSecurity, type PinStatusState } from '../../context/SecurityContext.tsx';
import { useTerminal } from '../../context/TerminalContext.tsx';
import { fetchJson } from '../../lib/apiClient.ts';
import { formatIDR } from '../../lib/finance.ts';

interface AiProviderPreset {
  id: string;
  label: string;
  description: string;
  requiresApiKey: boolean;
  defaultBaseUrl: string;
  defaultModel: string;
  isOfflineReady: boolean;
}

interface AiConfigResponse {
  active: boolean;
  configured: boolean;
  provider: string;
  providerLabel: string;
  model: string;
  baseUrl: string;
  hasApiKey: boolean;
  requiresApiKey: boolean;
  isOfflineReady: boolean;
  availableProviders: AiProviderPreset[];
}

interface NetworkDiagResponse {
  checkedAt: string;
  totalLatencyMs: number;
  internetReachable: boolean;
  modeLabel: string;
  checks: {
    yahooIdx: { healthy: boolean; latencyMs: number; message: string };
    fxUsdIdr: { healthy: boolean; latencyMs: number; source: string; rate: number | null; message: string };
    aiEngine: { healthy: boolean; provider: string; providerLabel: string; model: string; message: string };
    websocketClients: number;
  };
}

export function SecurityAiNetworkPanels() {
  const { status: pinStatus, refreshPinStatus, lockApp } = useSecurity();
  const { notify, syncLiveMarket, syncingLive } = useTerminal();

  // PIN Security Form State
  const [currentPin, setCurrentPin] = useState('');
  const [newPin, setNewPin] = useState('');
  const [confirmNewPin, setConfirmNewPin] = useState('');
  const [pinHint, setPinHint] = useState(pinStatus?.hint ?? '');
  const [autoLockMin, setAutoLockMin] = useState(pinStatus?.autoLockMinutes ?? 0);
  const [pinEnabled, setPinEnabled] = useState(pinStatus?.pinEnabled ?? true);
  const [savingPin, setSavingPin] = useState(false);

  // AI Engine Config State
  const [aiConfig, setAiConfig] = useState<AiConfigResponse | null>(null);
  const [selectedProvider, setSelectedProvider] = useState('WEALTHRIO_QUANT_AI');
  const [aiModel, setAiModel] = useState('');
  const [aiBaseUrl, setAiBaseUrl] = useState('');
  const [aiApiKey, setAiApiKey] = useState('');
  const [savingAi, setSavingAi] = useState(false);
  const [testingAi, setTestingAi] = useState(false);
  const [aiTestResult, setAiTestResult] = useState<{ ok: boolean; message: string; latencyMs: number } | null>(null);

  // Network Diagnostics State
  const [netDiag, setNetDiag] = useState<NetworkDiagResponse | null>(null);
  const [checkingNet, setCheckingNet] = useState(false);

  useEffect(() => {
    if (pinStatus) {
      setPinHint(pinStatus.hint || '');
      setAutoLockMin(pinStatus.autoLockMinutes ?? 0);
      setPinEnabled(pinStatus.pinEnabled);
    }
  }, [pinStatus]);

  const loadAiConfig = useCallback(async () => {
    try {
      const cfg = await fetchJson<AiConfigResponse>('/api/ai/config');
      setAiConfig(cfg);
      setSelectedProvider(cfg.provider);
      setAiModel(cfg.model);
      setAiBaseUrl(cfg.baseUrl);
    } catch {
      // ignore transient error
    }
  }, []);

  const runNetworkCheck = useCallback(async () => {
    setCheckingNet(true);
    try {
      const diag = await fetchJson<NetworkDiagResponse>('/api/health/network');
      setNetDiag(diag);
    } catch {
      notify('error', 'Gagal menjalankan pemeriksaan jaringan.');
    } finally {
      setCheckingNet(false);
    }
  }, [notify]);

  useEffect(() => {
    void loadAiConfig();
    void runNetworkCheck();
  }, [loadAiConfig, runNetworkCheck]);

  const activePreset = aiConfig?.availableProviders.find((p) => p.id === selectedProvider) ?? null;

  const handleProviderChange = (nextId: string) => {
    setSelectedProvider(nextId);
    const preset = aiConfig?.availableProviders.find((p) => p.id === nextId);
    if (preset) {
      setAiModel(preset.defaultModel);
      setAiBaseUrl(preset.defaultBaseUrl);
    }
    setAiTestResult(null);
  };

  const handleSaveAi = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingAi(true);
    setAiTestResult(null);
    try {
      const updated = await fetchJson<AiConfigResponse>('/api/ai/config', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          provider: selectedProvider,
          model: aiModel.trim() || undefined,
          baseUrl: aiBaseUrl.trim() || undefined,
          ...(aiApiKey.trim() ? { apiKey: aiApiKey.trim() } : {}),
        }),
      });
      setAiConfig(updated);
      setAiApiKey('');
      notify('success', `Mesin AI diperbarui ke ${updated.providerLabel} dan siap dipakai.`);
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Gagal menyimpan konfigurasi AI.');
    } finally {
      setSavingAi(false);
    }
  };

  const handleTestAi = async () => {
    setTestingAi(true);
    try {
      const res = await fetchJson<{ ok: boolean; message: string; latencyMs: number }>('/api/ai/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{}',
      });
      setAiTestResult(res);
    } catch (err) {
      setAiTestResult({
        ok: false,
        latencyMs: 0,
        message: err instanceof Error ? err.message : 'Gagal menguji koneksi AI.',
      });
    } finally {
      setTestingAi(false);
    }
  };

  const handleSavePinSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPin && newPin !== confirmNewPin) {
      notify('error', 'Konfirmasi PIN baru belum cocok.');
      return;
    }
    setSavingPin(true);
    try {
      if (!pinStatus?.pinConfigured) {
        const res = await fetchJson<{ ok: boolean; status: PinStatusState; message: string }>('/api/security/pin-setup', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            pin: newPin,
            confirmPin: confirmNewPin,
            hint: pinHint.trim(),
            autoLockMinutes: autoLockMin,
          }),
        });
        notify('success', res.message);
      } else {
        const res = await fetchJson<{ ok: boolean; status: PinStatusState; message: string }>('/api/security/pin-settings', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            currentPin,
            pinEnabled,
            ...(newPin ? { newPin, confirmNewPin } : {}),
            hint: pinHint.trim(),
            autoLockMinutes: autoLockMin,
          }),
        });
        notify('success', res.message);
      }
      setCurrentPin('');
      setNewPin('');
      setConfirmNewPin('');
      await refreshPinStatus();
    } catch (err) {
      notify('error', err instanceof Error ? err.message : 'Gagal menyimpan pengaturan PIN.');
    } finally {
      setSavingPin(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Panel A: PIN Security Management */}
        <Panel testId="settings-pin-security-panel">
          <SectionHeader
            title="Keamanan PIN Masuk Aplikasi"
            meta={[
              pinStatus?.pinConfigured ? (pinStatus.pinEnabled ? 'PIN Aktif' : 'PIN Nonaktif') : 'Belum Diatur',
              pinStatus?.autoLockMinutes ? `Auto-Lock ${pinStatus.autoLockMinutes} Menit` : 'Kunci Saat Aplikasi Dibuka',
            ]}
            actions={
              pinStatus?.pinConfigured ? (
                <button
                  type="button"
                  onClick={lockApp}
                  data-testid="settings-lock-now-btn"
                  className="wt-btn-secondary !h-7 !px-2.5 text-[11px]"
                >
                  <Lock className="w-3 h-3" />
                  <span>Kunci Sekarang</span>
                </button>
              ) : null
            }
          />
          <form onSubmit={handleSavePinSettings} className="wt-panel-pad space-y-3 text-xs">
            <p className="text-[11.5px] text-[var(--wt-muted)] leading-relaxed">
              Setiap kali aplikasi dibuka, Wealth Management meminta PIN keamanan yang sudah Anda atur. PIN disimpan dalam bentuk hash terenkripsi di perangkat Anda.
            </p>

            {pinStatus?.pinConfigured && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label htmlFor="pin-current" className="block text-[11px] font-medium text-[var(--wt-text)] mb-1">
                    PIN Saat Ini (Wajib untuk Ubah Pengaturan)
                  </label>
                  <input
                    id="pin-current"
                    type="password"
                    inputMode="numeric"
                    maxLength={6}
                    required
                    value={currentPin}
                    onChange={(e) => setCurrentPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="Masukkan PIN lama"
                    className="wt-input w-full tabular-nums tracking-[0.2em] placeholder:tracking-normal"
                  />
                </div>
                <div className="flex items-end">
                  <label className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg border border-[var(--wt-border)] bg-[var(--wt-elevated)] cursor-pointer">
                    <span className="text-[var(--wt-text)] font-medium">Wajibkan PIN Saat Masuk</span>
                    <input
                      type="checkbox"
                      checked={pinEnabled}
                      onChange={(e) => setPinEnabled(e.target.checked)}
                      className="w-4 h-4 accent-[var(--wt-blue-fill)]"
                    />
                  </label>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label htmlFor="pin-new" className="block text-[11px] font-medium text-[var(--wt-muted)] mb-1">
                  {pinStatus?.pinConfigured ? 'PIN Baru (Opsional jika ganti)' : 'Buat PIN Baru (4 sampai 6 digit)'}
                </label>
                <input
                  id="pin-new"
                  type="password"
                  inputMode="numeric"
                  maxLength={6}
                  required={!pinStatus?.pinConfigured}
                  value={newPin}
                  onChange={(e) => setNewPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="4 sampai 6 digit angka"
                  className="wt-input w-full tabular-nums tracking-[0.2em] placeholder:tracking-normal"
                />
              </div>
              <div>
                <label htmlFor="pin-confirm" className="block text-[11px] font-medium text-[var(--wt-muted)] mb-1">
                  Konfirmasi PIN Baru
                </label>
                <input
                  id="pin-confirm"
                  type="password"
                  inputMode="numeric"
                  maxLength={6}
                  required={!pinStatus?.pinConfigured || Boolean(newPin)}
                  value={confirmNewPin}
                  onChange={(e) => setConfirmNewPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="Ulangi PIN baru"
                  className="wt-input w-full tabular-nums tracking-[0.2em] placeholder:tracking-normal"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label htmlFor="pin-hint-setting" className="block text-[11px] font-medium text-[var(--wt-muted)] mb-1">
                  Petunjuk PIN
                </label>
                <input
                  id="pin-hint-setting"
                  type="text"
                  maxLength={80}
                  value={pinHint}
                  onChange={(e) => setPinHint(e.target.value)}
                  placeholder="Pengingat singkat Anda"
                  className="wt-input w-full"
                />
              </div>
              <div>
                <label htmlFor="pin-autolock-setting" className="block text-[11px] font-medium text-[var(--wt-muted)] mb-1">
                  Kunci Otomatis Saat Diam
                </label>
                <select
                  id="pin-autolock-setting"
                  value={autoLockMin}
                  onChange={(e) => setAutoLockMin(Number(e.target.value))}
                  className="wt-select w-full"
                >
                  <option value={0}>Hanya Saat Aplikasi Dibuka</option>
                  <option value={5}>Otomatis 5 Menit</option>
                  <option value={15}>Otomatis 15 Menit</option>
                  <option value={30}>Otomatis 30 Menit</option>
                </select>
              </div>
            </div>

            <div className="pt-2 border-t border-[var(--wt-border)] flex justify-end">
              <button type="submit" disabled={savingPin} className="wt-btn-primary">
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>{savingPin ? 'Menyimpan...' : 'Simpan Pengaturan PIN'}</span>
              </button>
            </div>
          </form>
        </Panel>

        {/* Panel B: Active AI Engine Settings (Non-Gemini Replacement) */}
        <Panel testId="settings-ai-engine-panel">
          <SectionHeader
            title="Mesin AI Aktif Pengganti Gemini"
            meta={[aiConfig?.providerLabel ?? 'WealthRio Quant AI']}
            actions={<StatusTextBadge label="AI Aktif" tone="positive" />}
          />
          <form onSubmit={handleSaveAi} className="wt-panel-pad space-y-3 text-xs">
            <p className="text-[11.5px] text-[var(--wt-muted)] leading-relaxed">
              Pilih mesin AI sesuai kebutuhan Anda. WealthRio Quant AI aktif otomatis tanpa kunci API, dan semua penyedia cloud seperti Pollinations, Groq, DeepSeek, OpenRouter, serta Ollama lokal memiliki failover otomatis agar fitur analisis selalu menyala.
            </p>

            <div>
              <label htmlFor="ai-provider-select" className="block text-[11px] font-medium text-[var(--wt-text)] mb-1">
                Penyedia AI Utama
              </label>
              <select
                id="ai-provider-select"
                data-testid="settings-ai-provider-select"
                value={selectedProvider}
                onChange={(e) => handleProviderChange(e.target.value)}
                className="wt-select w-full"
              >
                {(aiConfig?.availableProviders ?? []).map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label}
                  </option>
                ))}
              </select>
              {activePreset && (
                <p className="text-[11px] text-[var(--wt-muted)] mt-1">{activePreset.description}</p>
              )}
            </div>

            {selectedProvider !== 'WEALTHRIO_QUANT_AI' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label htmlFor="ai-model-input" className="block text-[11px] font-medium text-[var(--wt-muted)] mb-1">
                    Nama Model
                  </label>
                  <input
                    id="ai-model-input"
                    type="text"
                    value={aiModel}
                    onChange={(e) => setAiModel(e.target.value)}
                    placeholder="Contoh llama-3.3-70b-versatile"
                    className="wt-input w-full font-mono text-xs"
                  />
                </div>
                <div>
                  <label htmlFor="ai-baseurl-input" className="block text-[11px] font-medium text-[var(--wt-muted)] mb-1">
                    Endpoint API
                  </label>
                  <input
                    id="ai-baseurl-input"
                    type="text"
                    value={aiBaseUrl}
                    onChange={(e) => setAiBaseUrl(e.target.value)}
                    placeholder="https://..."
                    className="wt-input w-full font-mono text-xs"
                  />
                </div>
                {activePreset?.requiresApiKey && (
                  <div className="sm:col-span-2">
                    <label htmlFor="ai-apikey-input" className="block text-[11px] font-medium text-[var(--wt-muted)] mb-1">
                      Kunci API {aiConfig?.hasApiKey && aiConfig.provider === selectedProvider ? '(Sudah tersimpan, isi jika ingin mengganti)' : '(Disimpan aman secara lokal)'}
                    </label>
                    <input
                      id="ai-apikey-input"
                      type="password"
                      value={aiApiKey}
                      onChange={(e) => setAiApiKey(e.target.value)}
                      placeholder="Masukkan API Key penyedia AI pilihan Anda"
                      className="wt-input w-full font-mono text-xs"
                    />
                  </div>
                )}
              </div>
            )}

            {aiTestResult && (
              <div
                className={`px-3 py-2 rounded-lg border text-[11.5px] flex items-start gap-2 ${
                  aiTestResult.ok
                    ? 'border-[var(--wt-positive)]/35 bg-[var(--wt-positive)]/10 text-[var(--wt-positive)]'
                    : 'border-[var(--wt-warning)]/40 bg-[var(--wt-warning)]/10 text-[var(--wt-warning)]'
                }`}
              >
                {aiTestResult.ok ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                ) : (
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                )}
                <span>
                  {aiTestResult.message} ({aiTestResult.latencyMs} ms)
                </span>
              </div>
            )}

            <div className="pt-2 border-t border-[var(--wt-border)] flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={handleTestAi}
                disabled={testingAi}
                data-testid="settings-ai-test-btn"
                className="wt-btn-secondary"
              >
                <Sparkles className={`w-3.5 h-3.5 ${testingAi ? 'animate-spin' : ''}`} />
                <span>{testingAi ? 'Menguji AI...' : 'Tes Koneksi AI'}</span>
              </button>
              <button type="submit" disabled={savingAi} className="wt-btn-primary">
                <Save className="w-3.5 h-3.5" />
                <span>{savingAi ? 'Menyimpan...' : 'Simpan Mesin AI'}</span>
              </button>
            </div>
          </form>
        </Panel>
      </div>

      {/* Panel C: Network Health & Multi-Source Sync Diagnostics */}
      <Panel testId="settings-network-diag-panel">
        <SectionHeader
          title="Diagnostik Jaringan dan Sinkronisasi Data Pasar"
          meta={[netDiag ? netDiag.modeLabel : 'Memeriksa koneksi...']}
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => void runNetworkCheck()}
                disabled={checkingNet}
                className="wt-btn-secondary !h-7 !px-2.5 text-[11px]"
              >
                <Wifi className={`w-3 h-3 ${checkingNet ? 'animate-pulse' : ''}`} />
                <span>{checkingNet ? 'Memeriksa...' : 'Tes Jaringan'}</span>
              </button>
              <button
                type="button"
                onClick={() => void syncLiveMarket()}
                disabled={syncingLive}
                className="wt-btn-primary !h-7 !px-2.5 text-[11px]"
              >
                <RefreshCw className={`w-3 h-3 ${syncingLive ? 'animate-spin' : ''}`} />
                <span>{syncingLive ? 'Menyinkronkan...' : 'Sync Pasar BEI'}</span>
              </button>
            </div>
          }
        />
        <div className="wt-panel-pad grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <div className="p-3 rounded-xl border border-[var(--wt-border)] bg-[var(--wt-elevated)]/50 space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-[var(--wt-text)]">Feed Harga Saham BEI</span>
              <StatusTextBadge
                label={netDiag?.checks.yahooIdx.healthy ? 'Terhubung' : 'Mode Lokal'}
                tone={netDiag?.checks.yahooIdx.healthy ? 'positive' : 'warning'}
              />
            </div>
            <p className="text-[11px] text-[var(--wt-muted)]">
              {netDiag?.checks.yahooIdx.message ?? 'Memeriksa jalur Yahoo Finance IDX...'}
            </p>
            {netDiag && (
              <div className="text-[10.5px] tabular-nums text-[var(--wt-muted)]">
                Latensi {netDiag.checks.yahooIdx.latencyMs} ms
              </div>
            )}
          </div>

          <div className="p-3 rounded-xl border border-[var(--wt-border)] bg-[var(--wt-elevated)]/50 space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-[var(--wt-text)]">Feed Kurs USD/IDR (3 Jalur)</span>
              <StatusTextBadge
                label={netDiag?.checks.fxUsdIdr.healthy ? 'Terhubung' : 'Cache Lokal'}
                tone={netDiag?.checks.fxUsdIdr.healthy ? 'positive' : 'warning'}
              />
            </div>
            <p className="text-[11px] text-[var(--wt-muted)]">
              {netDiag?.checks.fxUsdIdr.rate
                ? `Kurs terbaru ${formatIDR(netDiag.checks.fxUsdIdr.rate)} (${netDiag.checks.fxUsdIdr.source})`
                : netDiag?.checks.fxUsdIdr.message ?? 'Memeriksa Yahoo, Frankfurter ECB, dan Open ER...'}
            </p>
            {netDiag && (
              <div className="text-[10.5px] tabular-nums text-[var(--wt-muted)]">
                Latensi {netDiag.checks.fxUsdIdr.latencyMs} ms
              </div>
            )}
          </div>

          <div className="p-3 rounded-xl border border-[var(--wt-border)] bg-[var(--wt-elevated)]/50 space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-[var(--wt-text)]">Mesin AI WealthRio</span>
              <StatusTextBadge label="Aktif" tone="positive" />
            </div>
            <p className="text-[11px] text-[var(--wt-muted)]">
              {netDiag?.checks.aiEngine.message ?? 'WealthRio Quant AI siap menganalisis portofolio Anda.'}
            </p>
            <div className="text-[10.5px] text-[var(--wt-muted)]">
              Model {netDiag?.checks.aiEngine.model ?? 'wealthrio-quant-id-v2'}
            </div>
          </div>
        </div>
      </Panel>
    </div>
  );
}
