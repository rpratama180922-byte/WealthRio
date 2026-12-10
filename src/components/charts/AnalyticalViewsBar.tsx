import React, { useEffect, useState } from 'react';
import { Bookmark, BookmarkPlus, RotateCcw, Trash2 } from 'lucide-react';
import {
  deleteAnalyticalView,
  loadSavedAnalyticalViews,
  saveAnalyticalView,
  type AnalyticalViewScope,
  type SavedAnalyticalView,
} from '../../lib/chartEngine.ts';

export interface AnalyticalViewsBarProps {
  scope: AnalyticalViewScope;
  currentFilters: SavedAnalyticalView['filters'];
  activeFilterLabels: string[];
  onApplyView: (filters: SavedAnalyticalView['filters']) => void;
  onResetFilters: () => void;
}

export function AnalyticalViewsBar({
  scope,
  currentFilters,
  activeFilterLabels,
  onApplyView,
  onResetFilters,
}: AnalyticalViewsBarProps) {
  const [views, setViews] = useState<SavedAnalyticalView[]>([]);
  const [saving, setSaving] = useState(false);
  const [viewName, setViewName] = useState('');

  useEffect(() => {
    setViews(loadSavedAnalyticalViews(scope));
  }, [scope]);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!viewName.trim()) return;
    const next = saveAnalyticalView({
      scope,
      name: viewName.trim(),
      filters: currentFilters,
    });
    setViews(next);
    setViewName('');
    setSaving(false);
  };

  const handleDelete = (id: string) => {
    setViews(deleteAnalyticalView(id, scope));
  };

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-lg border border-[var(--wt-border)] bg-[var(--wt-surface)] text-[11px]">
      <div className="flex flex-wrap items-center gap-1.5 min-w-0">
        <span className="font-mono uppercase tracking-[0.06em] text-[10px] font-semibold text-[var(--wt-muted)]">
          Filter Analitik:
        </span>
        {activeFilterLabels.length === 0 ? (
          <span className="text-[var(--wt-muted)]">Semua Segmen BEI</span>
        ) : (
          activeFilterLabels.map((lbl) => (
            <span
              key={lbl}
              className="px-2 py-0.5 rounded border border-[var(--wt-blue)]/40 bg-[var(--wt-blue)]/10 font-mono text-[10.5px] text-[var(--wt-blue-hover)] dark:text-[var(--wt-blue)] font-medium"
            >
              {lbl}
            </span>
          ))
        )}
        {activeFilterLabels.length > 0 && (
          <button
            type="button"
            onClick={onResetFilters}
            className="h-6 px-2 rounded border border-[var(--wt-border)] text-[10.5px] text-[var(--wt-muted)] hover:text-[var(--wt-text)] inline-flex items-center gap-1 whitespace-nowrap shrink-0"
          >
            <RotateCcw className="w-3 h-3" />
            <span>Reset</span>
          </button>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        {views.map((v) => (
          <div
            key={v.id}
            className="inline-flex items-center rounded border border-[var(--wt-border)] bg-[var(--wt-bg)] overflow-hidden"
          >
            <button
              type="button"
              onClick={() => onApplyView(v.filters)}
              className="h-6 px-2 text-[10.5px] font-medium text-[var(--wt-text)] hover:text-[var(--wt-blue)] inline-flex items-center gap-1 whitespace-nowrap"
              title={`Muat view tersimpan: ${v.name}`}
            >
              <Bookmark className="w-3 h-3 text-[var(--wt-blue)]" />
              <span>{v.name}</span>
            </button>
            <button
              type="button"
              onClick={() => handleDelete(v.id)}
              aria-label={`Hapus view ${v.name}`}
              className="h-6 px-1.5 text-[var(--wt-muted)] hover:text-[var(--wt-negative)] border-l border-[var(--wt-border)]"
            >
              <Trash2 className="w-2.5 h-2.5" />
            </button>
          </div>
        ))}

        {saving ? (
          <form onSubmit={handleSave} className="inline-flex items-center gap-1">
            <input
              type="text"
              value={viewName}
              onChange={(e) => setViewName(e.target.value)}
              placeholder="Nama view..."
              maxLength={32}
              autoFocus
              className="wt-input !h-6 !px-2 w-32 text-[11px]"
            />
            <button type="submit" className="wt-btn-primary !h-6 !px-2 text-[10.5px] whitespace-nowrap shrink-0">
              Simpan
            </button>
            <button
              type="button"
              onClick={() => setSaving(false)}
              className="wt-btn-secondary !h-6 !px-2 text-[10.5px] whitespace-nowrap shrink-0"
            >
              Batal
            </button>
          </form>
        ) : (
          <button
            type="button"
            onClick={() => setSaving(true)}
            className="h-6 px-2 rounded border border-[var(--wt-border)] text-[10.5px] text-[var(--wt-muted)] hover:text-[var(--wt-blue)] inline-flex items-center gap-1 whitespace-nowrap shrink-0"
          >
            <BookmarkPlus className="w-3 h-3" />
            <span>Simpan View</span>
          </button>
        )}
      </div>
    </div>
  );
}
