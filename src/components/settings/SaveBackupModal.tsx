import React from 'react';
import { X } from 'lucide-react';
import { GoogleDriveBackupPanel } from './GoogleDriveBackupPanel.tsx';

export function SaveBackupModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label="Simpan Data dan Backup Google Drive"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-3xl max-h-[90vh] overflow-y-auto rounded-xl border border-[var(--wt-border-strong)] bg-[var(--wt-bg)] shadow-2xl p-3 sm:p-4 space-y-3">
        <div className="flex items-center justify-between px-1">
          <div>
            <h2 className="font-heading text-sm sm:text-base font-semibold text-[var(--wt-text)]">
              Simpan Data &amp; Google Drive Backup
            </h2>
            <p className="text-[11px] text-[var(--wt-muted)]">
              Simpan seluruh isi aplikasi ke penyimpanan lokal maupun Google Drive pribadi Anda.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup dialog simpan dan backup"
            className="wt-btn-secondary !h-8 !w-8 !px-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <GoogleDriveBackupPanel compact />
      </div>
    </div>
  );
}
