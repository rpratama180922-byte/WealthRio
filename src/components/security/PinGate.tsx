import React, { useCallback, useEffect, useState } from 'react';
import {
  ShieldCheck,
  Lock,
  Delete,
  CheckCircle2,
  AlertCircle,
  Sparkles,
  Sun,
  Moon,
  ArrowRight,
  KeyRound,
} from 'lucide-react';
import { useSecurity, type PinStatusState } from '../../context/SecurityContext.tsx';
import { useTerminal } from '../../context/TerminalContext.tsx';
import { fetchJson } from '../../lib/apiClient.ts';

interface AiConfigPreview {
  provider: string;
  providerLabel: string;
  availableProviders?: Array<{
    id: string;
    label: string;
    description: string;
    requiresApiKey: boolean;
  }>;
}

export function PinGate({ children }: { children: React.ReactNode }) {
  const { status, loading, isLocked, needsInitialSetup, completeInitialSetup, unlockSession } = useSecurity();
  const { theme, toggleTheme } = useTerminal();

  // Initial Setup State
  const [setupPin, setSetupPin] = useState('');
  const [setupConfirmPin, setSetupConfirmPin] = useState('');
  const [setupHint, setSetupHint] = useState('');
  const [setupAutoLock, setSetupAutoLock] = useState(0);
  const [selectedAiProvider, setSelectedAiProvider] = useState('WEALTHRIO_QUANT_AI');
  const [aiPresets, setAiPresets] = useState<AiConfigPreview['availableProviders']>([]);
  const [setupSubmitting, setSetupSubmitting] = useState(false);
  const [setupError, setSetupError] = useState<string | null>(null);

  // Unlock Screen State
  const [enteredPin, setEnteredPin] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [verifyError, setVerifyError] = useState<string | null>(null);

  useEffect(() => {
    if (!needsInitialSetup) return;
    fetchJson<AiConfigPreview>('/api/ai/config')
      .then((cfg) => {
        if (cfg.provider) setSelectedAiProvider(cfg.provider);
        if (Array.isArray(cfg.availableProviders)) setAiPresets(cfg.availableProviders);
      })
      .catch(() => {});
  }, [needsInitialSetup]);

  const handleInitialSetupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSetupError(null);
    const cleanPin = setupPin.replace(/\D/g, '');
    const cleanConfirm = setupConfirmPin.replace(/\D/g, '');
    if (cleanPin.length < 4 || cleanPin.length > 6) {
      setSetupError('Buat PIN keamanan antara 4 sampai 6 digit angka.');
      return;
    }
    if (cleanPin !== cleanConfirm) {
      setSetupError('Konfirmasi PIN belum sama dengan PIN yang Anda buat.');
      return;
    }
    setSetupSubmitting(true);
    try {
      const res = await fetchJson<{ ok: boolean; status: PinStatusState }>('/api/security/pin-setup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          pin: cleanPin,
          confirmPin: cleanConfirm,
          hint: setupHint.trim(),
          autoLockMinutes: setupAutoLock,
        }),
      });
      if (selectedAiProvider && selectedAiProvider !== 'WEALTHRIO_QUANT_AI') {
        await fetchJson('/api/ai/config', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ provider: selectedAiProvider }),
        }).catch(() => {});
      }
      completeInitialSetup(res.status);
    } catch (err) {
      setSetupError(err instanceof Error ? err.message : 'Gagal menyimpan pengaturan PIN awal.');
    } finally {
      setSetupSubmitting(false);
    }
  };

  const submitPinVerify = useCallback(
    async (candidate: string) => {
      const clean = candidate.replace(/\D/g, '');
      if (clean.length < 4 || verifying) return;
      setVerifying(true);
      setVerifyError(null);
      try {
        const res = await fetchJson<{ ok: boolean }>('/api/security/pin-verify', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ pin: clean }),
        });
        if (res.ok) {
          setEnteredPin('');
          unlockSession();
        }
      } catch (err) {
        setVerifyError(err instanceof Error ? err.message : 'PIN belum sesuai. Silakan coba lagi.');
        setEnteredPin('');
      } finally {
        setVerifying(false);
      }
    },
    [verifying, unlockSession]
  );

  // Full physical keyboard support on the PIN Lock Screen
  useEffect(() => {
    if (!isLocked) return;
    const expectedLen = status?.pinLength || 6;
    const onKeyDown = (e: KeyboardEvent) => {
      if (verifying) return;
      if (/^\d$/.test(e.key)) {
        e.preventDefault();
        setVerifyError(null);
        setEnteredPin((prev) => {
          if (prev.length >= 6) return prev;
          const next = prev + e.key;
          if (next.length === expectedLen) {
            void submitPinVerify(next);
          }
          return next;
        });
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        setEnteredPin((prev) => prev.slice(0, -1));
      } else if (e.key === 'Enter' && enteredPin.length >= 4) {
        e.preventDefault();
        void submitPinVerify(enteredPin);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isLocked, status?.pinLength, verifying, enteredPin, submitPinVerify]);

  if (loading) {
    return (
      <div className="min-h-screen bg-[var(--wt-bg)] text-[var(--wt-text)] flex items-center justify-center p-6">
        <div className="flex flex-col items-center gap-3 text-center">
          <div className="w-11 h-11 rounded-xl bg-[var(--wt-blue-fill)] text-white font-heading font-bold text-sm flex items-center justify-center shadow-md">
            WM
          </div>
          <div className="text-sm font-medium text-[var(--wt-text)]">Menyiapkan ruang kerja Wealth Management</div>
          <div className="text-xs text-[var(--wt-muted)]">Created by Rio Pratama</div>
        </div>
      </div>
    );
  }

  // 1. INITIAL APP SETUP & PIN CONFIGURATION (First Launch)
  if (needsInitialSetup) {
    return (
      <div
        data-testid="pin-initial-setup-screen"
        className="min-h-screen bg-[var(--wt-bg)] text-[var(--wt-text)] flex items-center justify-center p-4 sm:p-6"
      >
        <div className="w-full max-w-3xl ui5-dynamic-header overflow-hidden shadow-xl">
          {/* Top Setup Header */}
          <div className="px-5 sm:px-7 py-5 border-b border-[var(--wt-border)] flex flex-wrap items-center justify-between gap-3 bg-[var(--wt-surface)]">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[var(--wt-blue-fill)] text-white font-heading font-bold text-sm flex items-center justify-center shadow-sm">
                WM
              </div>
              <div>
                <h1 className="font-heading text-base sm:text-lg font-bold text-[var(--wt-text)]">
                  Pengaturan Awal Wealth Management
                </h1>
                <p className="text-xs text-[var(--wt-muted)]">
                  Atur PIN keamanan untuk melindungi data portofolio Anda · Created by Rio Pratama
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={toggleTheme}
              className="wt-btn-secondary !h-8 text-xs"
              aria-label="Ubah tema tampilan"
            >
              {theme === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
              <span>{theme === 'dark' ? 'Morning Horizon' : 'Evening Horizon'}</span>
            </button>
          </div>

          <form onSubmit={handleInitialSetupSubmit} className="p-5 sm:p-7 space-y-5">
            {setupError && (
              <div
                role="alert"
                className="px-3.5 py-2.5 rounded-xl border border-[var(--wt-negative)]/40 bg-[var(--wt-negative)]/10 text-xs text-[var(--wt-negative)] flex items-center gap-2"
              >
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{setupError}</span>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {/* Left Column: PIN Security Setup */}
              <div className="space-y-3.5 p-4 rounded-xl border border-[var(--wt-border)] bg-[var(--wt-elevated)]/40">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-[var(--wt-blue)]" />
                  <h2 className="font-heading text-sm font-semibold text-[var(--wt-text)]">
                    Keamanan PIN Masuk Aplikasi
                  </h2>
                </div>
                <p className="text-xs text-[var(--wt-muted)] leading-relaxed">
                  PIN disimpan dalam bentuk hash terenkripsi di komputer Anda sehingga portofolio, transaksi, dan catatan riset tetap pribadi setiap kali aplikasi dibuka.
                </p>

                <div>
                  <label htmlFor="setup-pin-input" className="block text-[11.5px] font-medium text-[var(--wt-text)] mb-1">
                    Buat PIN Baru (4 sampai 6 digit angka)
                  </label>
                  <input
                    id="setup-pin-input"
                    data-testid="setup-pin-input"
                    type="password"
                    inputMode="numeric"
                    maxLength={6}
                    required
                    value={setupPin}
                    onChange={(e) => setSetupPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="Contoh 123456"
                    className="wt-input w-full tabular-nums tracking-[0.25em] font-semibold placeholder:tracking-normal placeholder:font-normal"
                  />
                </div>

                <div>
                  <label htmlFor="setup-pin-confirm" className="block text-[11.5px] font-medium text-[var(--wt-text)] mb-1">
                    Konfirmasi PIN Baru
                  </label>
                  <input
                    id="setup-pin-confirm"
                    data-testid="setup-pin-confirm"
                    type="password"
                    inputMode="numeric"
                    maxLength={6}
                    required
                    value={setupConfirmPin}
                    onChange={(e) => setSetupConfirmPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="Ulangi PIN yang sama"
                    className="wt-input w-full tabular-nums tracking-[0.25em] font-semibold placeholder:tracking-normal placeholder:font-normal"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label htmlFor="setup-pin-hint" className="block text-[11px] font-medium text-[var(--wt-muted)] mb-1">
                      Petunjuk PIN (Opsional)
                    </label>
                    <input
                      id="setup-pin-hint"
                      type="text"
                      maxLength={80}
                      value={setupHint}
                      onChange={(e) => setSetupHint(e.target.value)}
                      placeholder="Pengingat singkat Anda"
                      className="wt-input w-full text-xs"
                    />
                  </div>
                  <div>
                    <label htmlFor="setup-autolock" className="block text-[11px] font-medium text-[var(--wt-muted)] mb-1">
                      Kunci Otomatis
                    </label>
                    <select
                      id="setup-autolock"
                      value={setupAutoLock}
                      onChange={(e) => setSetupAutoLock(Number(e.target.value))}
                      className="wt-select w-full text-xs"
                    >
                      <option value={0}>Saat Aplikasi Dibuka</option>
                      <option value={5}>Otomatis 5 Menit Diam</option>
                      <option value={15}>Otomatis 15 Menit Diam</option>
                      <option value={30}>Otomatis 30 Menit Diam</option>
                    </select>
                  </div>
                </div>
              </div>

              {/* Right Column: AI Engine & Network Readiness */}
              <div className="space-y-3.5 p-4 rounded-xl border border-[var(--wt-border)] bg-[var(--wt-elevated)]/40 flex flex-col justify-between">
                <div className="space-y-3">
                  <div className="flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-[var(--wt-blue)]" />
                    <h2 className="font-heading text-sm font-semibold text-[var(--wt-text)]">
                      Mesin AI Aktif dan Siap Pakai
                    </h2>
                  </div>
                  <p className="text-xs text-[var(--wt-muted)] leading-relaxed">
                    Wealth Management tidak lagi bergantung pada satu vendor AI. Anda langsung mendapatkan mesin AI finansial bawaan yang aktif otomatis dan juga bisa menghubungkan Groq, DeepSeek, OpenRouter, atau Ollama lokal kapan saja di menu Pengaturan.
                  </p>

                  <div>
                    <label htmlFor="setup-ai-provider" className="block text-[11.5px] font-medium text-[var(--wt-text)] mb-1">
                      Pilih Mesin AI Awal
                    </label>
                    <select
                      id="setup-ai-provider"
                      value={selectedAiProvider}
                      onChange={(e) => setSelectedAiProvider(e.target.value)}
                      className="wt-select w-full text-xs"
                    >
                      {(aiPresets && aiPresets.length > 0
                        ? aiPresets.filter((p) => !p.requiresApiKey)
                        : [
                            { id: 'WEALTHRIO_QUANT_AI', label: 'WealthRio Quant AI (Aktif Otomatis)' },
                            { id: 'POLLINATIONS_OPEN', label: 'Pollinations Cloud AI (Gratis Tanpa API Key)' },
                            { id: 'OLLAMA_LOCAL', label: 'Ollama Lokal di Komputer Anda' },
                          ]
                      ).map((opt) => (
                        <option key={opt.id} value={opt.id}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="p-3 rounded-lg bg-[var(--wt-blue-soft)] border border-[var(--wt-blue)]/25 text-[11.5px] text-[var(--wt-text)] space-y-1">
                  <div className="font-semibold text-[var(--wt-blue)] flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Siap Digunakan Online maupun Offline</span>
                  </div>
                  <p className="text-[11px] text-[var(--wt-muted)] leading-relaxed">
                    Anda dapat mengubah PIN, mengganti mesin AI dengan kunci API pribadi, serta melakukan tes jaringan kapan saja melalui menu Pengaturan.
                  </p>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[var(--wt-border)]">
              <div className="text-[11.5px] text-[var(--wt-muted)] flex items-center gap-1.5">
                <KeyRound className="w-3.5 h-3.5 text-[var(--wt-blue)]" />
                <span>PIN dapat diubah kapan saja di halaman Pengaturan</span>
              </div>
              <button
                type="submit"
                disabled={setupSubmitting}
                data-testid="setup-pin-submit"
                className="wt-btn-primary !h-10 !px-5 text-xs font-semibold"
              >
                <span>{setupSubmitting ? 'Menyimpan Pengaturan...' : 'Simpan PIN dan Masuk Aplikasi'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </form>
        </div>
      </div>
    );
  }

  // 2. PIN LOCK SCREEN (Subsequent Launches or Manual Lock)
  if (isLocked) {
    const pinLength = status?.pinLength || 6;
    const handleKeypadDigit = (digit: string) => {
      if (verifying || enteredPin.length >= 6) return;
      setVerifyError(null);
      const next = enteredPin + digit;
      setEnteredPin(next);
      if (next.length === pinLength) {
        void submitPinVerify(next);
      }
    };

    return (
      <div
        data-testid="pin-lock-screen"
        className="min-h-screen bg-[var(--wt-bg)] text-[var(--wt-text)] flex items-center justify-center p-4"
      >
        <div className="w-full max-w-sm ui5-dynamic-header p-6 sm:p-7 space-y-5 shadow-xl text-center">
          <div className="flex flex-col items-center gap-2.5">
            <div className="w-12 h-12 rounded-2xl bg-[var(--wt-blue-fill)] text-white flex items-center justify-center shadow-md">
              <Lock className="w-5 h-5" />
            </div>
            <div>
              <h1 className="font-heading text-lg font-bold text-[var(--wt-text)]">
                Masukkan PIN Wealth Management
              </h1>
              <p className="text-xs text-[var(--wt-muted)] mt-0.5">
                Ketik atau tekan {pinLength} digit PIN keamanan Anda untuk membuka ruang kerja portofolio
              </p>
            </div>
          </div>

          {/* Masked PIN Dots */}
          <div
            className="flex items-center justify-center gap-3 py-2"
            aria-label={`PIN terisi ${enteredPin.length} dari ${pinLength} digit`}
          >
            {Array.from({ length: pinLength }).map((_, idx) => {
              const filled = idx < enteredPin.length;
              return (
                <span
                  key={idx}
                  className={`w-3.5 h-3.5 rounded-full border-2 transition-all duration-150 ${
                    filled
                      ? 'bg-[var(--wt-blue-fill)] border-[var(--wt-blue-fill)] scale-110'
                      : 'border-[var(--wt-border-strong)] bg-transparent'
                  }`}
                />
              );
            })}
          </div>

          {verifyError && (
            <div
              role="alert"
              data-testid="pin-verify-error"
              className="px-3 py-2 rounded-lg border border-[var(--wt-negative)]/40 bg-[var(--wt-negative)]/10 text-xs text-[var(--wt-negative)]"
            >
              {verifyError}
            </div>
          )}

          {status?.hint && (
            <div className="text-[11px] text-[var(--wt-muted)]">
              Petunjuk PIN: <span className="font-medium text-[var(--wt-text)]">{status.hint}</span>
            </div>
          )}

          {/* Numeric Keypad */}
          <div className="grid grid-cols-3 gap-2.5 pt-1">
            {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((digit) => (
              <button
                key={digit}
                type="button"
                disabled={verifying}
                data-testid={`pin-key-${digit}`}
                onClick={() => handleKeypadDigit(digit)}
                className="h-12 rounded-xl border border-[var(--wt-border)] bg-[var(--wt-surface)] hover:bg-[var(--wt-elevated)] hover:border-[var(--wt-blue)] font-heading text-base font-semibold tabular-nums text-[var(--wt-text)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--wt-blue)]/40"
              >
                {digit}
              </button>
            ))}
            <button
              type="button"
              disabled={verifying || enteredPin.length === 0}
              onClick={() => setEnteredPin((prev) => prev.slice(0, -1))}
              aria-label="Hapus satu digit"
              className="h-12 rounded-xl border border-[var(--wt-border)] bg-[var(--wt-elevated)]/60 hover:bg-[var(--wt-elevated)] flex items-center justify-center text-[var(--wt-muted)] hover:text-[var(--wt-text)] disabled:opacity-40 transition-colors"
            >
              <Delete className="w-4 h-4" />
            </button>
            <button
              type="button"
              disabled={verifying}
              data-testid="pin-key-0"
              onClick={() => handleKeypadDigit('0')}
              className="h-12 rounded-xl border border-[var(--wt-border)] bg-[var(--wt-surface)] hover:bg-[var(--wt-elevated)] hover:border-[var(--wt-blue)] font-heading text-base font-semibold tabular-nums text-[var(--wt-text)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--wt-blue)]/40"
            >
              0
            </button>
            <button
              type="button"
              disabled={verifying || enteredPin.length < 4}
              data-testid="pin-submit-btn"
              onClick={() => void submitPinVerify(enteredPin)}
              className="h-12 rounded-xl bg-[var(--wt-blue-fill)] hover:bg-[var(--wt-blue-hover)] text-white text-xs font-semibold disabled:opacity-40 transition-colors"
            >
              {verifying ? '...' : 'Masuk'}
            </button>
          </div>

          <div className="pt-2 border-t border-[var(--wt-border)] flex items-center justify-between text-[11px] text-[var(--wt-muted)]">
            <span>Created by Rio Pratama</span>
            <button
              type="button"
              onClick={toggleTheme}
              className="text-[var(--wt-blue)] hover:underline font-medium"
            >
              {theme === 'dark' ? 'Mode Terang' : 'Mode Gelap'}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
