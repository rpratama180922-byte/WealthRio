import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { fetchJson } from '../lib/apiClient.ts';

export interface PinStatusState {
  pinConfigured: boolean;
  pinEnabled: boolean;
  pinLength: number;
  hint: string;
  autoLockMinutes: number;
  onboardingCompleted: boolean;
  updatedAt: string | null;
}

interface SecurityContextValue {
  status: PinStatusState | null;
  loading: boolean;
  isLocked: boolean;
  needsInitialSetup: boolean;
  refreshPinStatus: () => Promise<PinStatusState | null>;
  completeInitialSetup: (nextStatus: PinStatusState) => void;
  unlockSession: () => void;
  lockApp: () => void;
}

const SecurityContext = createContext<SecurityContextValue | null>(null);

export function SecurityProvider({ children }: { children: React.ReactNode }) {
  const [status, setStatus] = useState<PinStatusState | null>(null);
  const [loading, setLoading] = useState(true);
  const [unlocked, setUnlocked] = useState(false);
  const lastActivityRef = useRef<number>(Date.now());

  const refreshPinStatus = useCallback(async (): Promise<PinStatusState | null> => {
    try {
      const data = await fetchJson<PinStatusState>('/api/security/pin-status');
      setStatus(data);
      if (data.pinConfigured && !data.pinEnabled) {
        setUnlocked(true);
      }
      return data;
    } catch {
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshPinStatus();
  }, [refreshPinStatus]);

  const completeInitialSetup = useCallback((nextStatus: PinStatusState) => {
    setStatus(nextStatus);
    setUnlocked(true);
    lastActivityRef.current = Date.now();
  }, []);

  const unlockSession = useCallback(() => {
    setUnlocked(true);
    lastActivityRef.current = Date.now();
  }, []);

  const lockApp = useCallback(() => {
    if (status?.pinConfigured) {
      setUnlocked(false);
    }
  }, [status?.pinConfigured]);

  // Auto-lock timer when idle exceeds configured autoLockMinutes
  useEffect(() => {
    const mins = status?.autoLockMinutes ?? 0;
    if (!status?.pinConfigured || !status.pinEnabled || !unlocked || mins <= 0) return;

    const touch = () => {
      lastActivityRef.current = Date.now();
    };
    window.addEventListener('pointerdown', touch, { passive: true });
    window.addEventListener('keydown', touch, { passive: true });

    const interval = window.setInterval(() => {
      if (Date.now() - lastActivityRef.current >= mins * 60_000) {
        setUnlocked(false);
      }
    }, 15_000);

    return () => {
      window.removeEventListener('pointerdown', touch);
      window.removeEventListener('keydown', touch);
      window.clearInterval(interval);
    };
  }, [status?.autoLockMinutes, status?.pinConfigured, status?.pinEnabled, unlocked]);

  const needsInitialSetup = Boolean(!loading && status && !status.pinConfigured);
  const isLocked = Boolean(!loading && status && status.pinConfigured && status.pinEnabled && !unlocked);

  const value = useMemo<SecurityContextValue>(
    () => ({
      status,
      loading,
      isLocked,
      needsInitialSetup,
      refreshPinStatus,
      completeInitialSetup,
      unlockSession,
      lockApp,
    }),
    [status, loading, isLocked, needsInitialSetup, refreshPinStatus, completeInitialSetup, unlockSession, lockApp]
  );

  return <SecurityContext.Provider value={value}>{children}</SecurityContext.Provider>;
}

export function useSecurity(): SecurityContextValue {
  const ctx = useContext(SecurityContext);
  if (!ctx) {
    throw new Error('useSecurity harus digunakan di dalam SecurityProvider.');
  }
  return ctx;
}
