import React, { useEffect, useRef } from 'react';
import { useTerminal } from '../../context/TerminalContext.tsx';
import { useDesktopUpdater } from '../../hooks/useDesktopUpdater.tsx';
import { UpdateCenterModal } from './UpdateCenterModal.tsx';

/**
 * Connects Electron Main Process events (auto-update notifications and backend availability alerts)
 * to WealthRio's toast system and renders the Update Center modal.
 */
export function DesktopBridge() {
  const { notify } = useTerminal();
  const { isDesktop, updateState, backendStatus } = useDesktopUpdater();
  const lastNotifiedUpdateStatusRef = useRef<string>('idle');
  const lastNotifiedBackendStateRef = useRef<string>('starting');

  useEffect(() => {
    if (!isDesktop) return;
    const statusKey = `${updateState.status}:${updateState.latestVersion}`;
    if (statusKey === lastNotifiedUpdateStatusRef.current) return;
    lastNotifiedUpdateStatusRef.current = statusKey;

    if (updateState.status === 'available') {
      notify(
        'info',
        `Pembaruan WealthRio v${updateState.latestVersion} tersedia. Buka Help -> Check for Updates atau Update Center untuk mengunduh.`
      );
    } else if (updateState.status === 'downloaded') {
      notify(
        'success',
        `WealthRio v${updateState.latestVersion} selesai diunduh. Buka Update Center lalu klik Restart & Install.`
      );
    }
  }, [isDesktop, updateState.status, updateState.latestVersion, notify]);

  useEffect(() => {
    if (!isDesktop || !backendStatus) return;
    if (backendStatus.state === lastNotifiedBackendStateRef.current) return;
    lastNotifiedBackendStateRef.current = backendStatus.state;

    if (backendStatus.state === 'error') {
      notify(
        'error',
        backendStatus.lastError ||
          'Server backend lokal tidak tersedia. Buka Update Center → About untuk me-restart backend.'
      );
    }
  }, [isDesktop, backendStatus, notify]);

  return <UpdateCenterModal />;
}
