import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BookOpen,
  BookmarkPlus,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  FileCode2,
  ListOrdered,
  Search,
} from 'lucide-react';
import { Panel, SectionHeader, StatusTextBadge } from '../ui/TerminalPrimitives.tsx';
import {
  SYSTEM_WORKFLOW_TEXTBOOK,
  type TextbookChapter,
} from '../../data/systemWorkflowTextbook.ts';

interface SystemTextbookReaderProps {
  completedChapterIds: string[];
  onToggleChapterComplete: (chapterId: string) => void;
  onSaveChapterNote: (chapter: TextbookChapter) => Promise<void>;
  savingNote: boolean;
}

function countWordsInChapter(ch: TextbookChapter): number {
  const parts = [
    ch.title,
    ch.subtitle,
    ch.leadQuote,
    ch.keyTakeaway,
    ...ch.sections.flatMap((s) => [
      s.heading,
      ...s.paragraphs,
      s.calloutTitle ?? '',
      s.calloutBody ?? '',
      ...(s.workflowSteps ?? []).flatMap((w) => [w.step, w.detail]),
    ]),
  ];
  return parts
    .join(' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;
}

export function SystemTextbookReader({
  completedChapterIds,
  onToggleChapterComplete,
  onSaveChapterNote,
  savingNote,
}: SystemTextbookReaderProps) {
  const [query, setQuery] = useState('');
  const [activeChapterId, setActiveChapterId] = useState<string>(SYSTEM_WORKFLOW_TEXTBOOK[0].id);
  const [readAllMode, setReadAllMode] = useState<boolean>(false);

  const chapterWordCounts = useMemo(() => {
    const map = new Map<string, number>();
    let total = 0;
    for (const ch of SYSTEM_WORKFLOW_TEXTBOOK) {
      const c = countWordsInChapter(ch);
      map.set(ch.id, c);
      total += c;
    }
    return { map, total };
  }, []);

  const totalReadingMinutes = useMemo(
    () => SYSTEM_WORKFLOW_TEXTBOOK.reduce((acc, ch) => acc + ch.readingMinutes, 0),
    []
  );

  const filteredChapters = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return SYSTEM_WORKFLOW_TEXTBOOK;
    return SYSTEM_WORKFLOW_TEXTBOOK.filter((ch) => {
      if (
        ch.title.toLowerCase().includes(q) ||
        ch.subtitle.toLowerCase().includes(q) ||
        ch.leadQuote.toLowerCase().includes(q) ||
        ch.keyTakeaway.toLowerCase().includes(q) ||
        ch.keyTerms.some((t) => t.toLowerCase().includes(q))
      ) {
        return true;
      }
      return ch.sections.some(
        (s) =>
          s.heading.toLowerCase().includes(q) ||
          s.paragraphs.some((p) => p.toLowerCase().includes(q)) ||
          (s.calloutBody ?? '').toLowerCase().includes(q)
      );
    });
  }, [query]);

  const activeChapter = useMemo(
    () =>
      filteredChapters.find((c) => c.id === activeChapterId) ??
      filteredChapters[0] ??
      SYSTEM_WORKFLOW_TEXTBOOK[0],
    [filteredChapters, activeChapterId]
  );

  const activeIndex = useMemo(
    () => SYSTEM_WORKFLOW_TEXTBOOK.findIndex((c) => c.id === activeChapter.id),
    [activeChapter.id]
  );

  const chaptersToRender = readAllMode ? filteredChapters : [activeChapter];

  return (
    <div className="space-y-4" data-testid="system-textbook-reader">
      {/* Top Toolbar: Summary, Reading Mode Switch, Search */}
      <Panel className="p-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-0.5 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <BookOpen className="w-4 h-4 text-[var(--wt-blue)] shrink-0" />
            <h2 className="font-heading text-xs sm:text-sm font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
              Buku Ajar Komprehensif Wealth Management: Arsitektur, Workflow dan Logika Sistem
            </h2>
          </div>
          <p className="text-[11px] text-[#475569] dark:text-[#94A3B8] font-mono tabular-nums">
            {SYSTEM_WORKFLOW_TEXTBOOK.length} Bab Lengkap, ~{chapterWordCounts.total.toLocaleString('id-ID')} kata, ~
            {totalReadingMinutes} menit baca, {completedChapterIds.length}/{SYSTEM_WORKFLOW_TEXTBOOK.length} bab dituntaskan, Created by Rio Pratama
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full lg:w-auto">
          <div className="relative flex-1 sm:w-64">
            <Search className="w-3.5 h-3.5 text-[#64748B] dark:text-[#94A3B8] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Cari bab, alur kerja, atau istilah..."
              aria-label="Cari materi di dalam buku ajar sistem"
              className="wt-input w-full pl-8"
            />
          </div>

          <div
            role="group"
            aria-label="Mode Tampilan Buku Ajar"
            className="inline-flex items-center p-0.5 rounded-md bg-[var(--wt-bg)] border border-[var(--wt-border)] gap-0.5"
          >
            <button
              type="button"
              aria-pressed={!readAllMode}
              onClick={() => setReadAllMode(false)}
              className={`h-7 px-2.5 rounded text-[11px] font-medium transition-colors whitespace-nowrap ${
                !readAllMode
                  ? 'bg-[var(--wt-blue-fill)] text-white'
                  : 'text-[var(--wt-muted)] hover:text-[var(--wt-text)]'
              }`}
            >
              Fokus Per Bab
            </button>
            <button
              type="button"
              aria-pressed={readAllMode}
              onClick={() => setReadAllMode(true)}
              className={`h-7 px-2.5 rounded text-[11px] font-medium transition-colors whitespace-nowrap ${
                readAllMode
                  ? 'bg-[var(--wt-blue-fill)] text-white'
                  : 'text-[var(--wt-muted)] hover:text-[var(--wt-text)]'
              }`}
            >
              Baca Semua Bab
            </button>
          </div>
        </div>
      </Panel>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Table of Contents Sidebar */}
        <nav
          aria-label="Daftar Isi Buku Ajar Sistem"
          className="lg:col-span-4 space-y-2 lg:sticky lg:top-4"
        >
          <Panel className="overflow-hidden">
            <SectionHeader
              title="Daftar Isi Buku Ajar"
              meta={[`${filteredChapters.length} bab`]}
            />
            <div className="p-2.5 space-y-1.5 max-h-[68vh] overflow-y-auto">
              {filteredChapters.length === 0 ? (
                <div className="p-3 text-xs text-[var(--wt-muted)]">
                  Tidak ada bab atau istilah yang cocok dengan pencarian &ldquo;{query}&rdquo;.
                </div>
              ) : (
                filteredChapters.map((ch) => {
                  const isActive = !readAllMode && ch.id === activeChapter.id;
                  const isDone = completedChapterIds.includes(ch.id);
                  const words = chapterWordCounts.map.get(ch.id) ?? 0;
                  return (
                    <button
                      key={ch.id}
                      type="button"
                      data-testid={`textbook-toc-${ch.chapterNumber}`}
                      onClick={() => {
                        setActiveChapterId(ch.id);
                        if (readAllMode) {
                          const el = document.getElementById(ch.id);
                          if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
                        }
                      }}
                      className={`w-full text-left p-2.5 rounded-lg border transition-colors ${
                        isActive
                          ? 'bg-[var(--wt-blue-soft)] border-[var(--wt-blue)]'
                          : 'bg-[var(--wt-surface)] border-[var(--wt-border)] hover:bg-[var(--wt-elevated)]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 text-[10px] font-mono tabular-nums text-[var(--wt-muted)]">
                        <span>
                          BAB {String(ch.chapterNumber).padStart(2, '0')} ({words} kata, {ch.readingMinutes} mnt)
                        </span>
                        {isDone && (
                          <span className="inline-flex items-center gap-1 text-[#065F46] dark:text-[#22C55E] font-semibold">
                            <CheckCircle2 className="w-3 h-3" />
                            Tuntas
                          </span>
                        )}
                      </div>
                      <div className="text-[12px] font-semibold text-[#0F172A] dark:text-[#F1F5F9] mt-1 leading-snug">
                        {ch.title.replace(/^Bab \d+\s+/, '')}
                      </div>
                      <div className="text-[11px] text-[#475569] dark:text-[#94A3B8] mt-0.5 line-clamp-2 leading-snug">
                        {ch.subtitle}
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </Panel>

          <Panel className="p-3 space-y-2 text-[11px]">
            <div className="flex items-center gap-1.5 font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
              <ListOrdered className="w-3.5 h-3.5 text-[var(--wt-blue)]" />
              <span>Integrasi dengan Kurikulum Terapan</span>
            </div>
            <p className="text-[#475569] dark:text-[#94A3B8] leading-relaxed">
              Buku ajar ini menjelaskan gambaran utuh seluruh modul dan submodul di Wealth Management dari hulu ke hilir. Setelah membaca tiap bab, Anda dapat langsung menguji pemahaman di tab <strong>Kurikulum Modul</strong>, <strong>Peta Teori</strong>, <strong>Latihan</strong>, dan <strong>Capstone</strong>.
            </p>
            <Link
              to="/architecture-workflows"
              className="inline-flex items-center gap-1 font-medium text-[var(--wt-blue)] hover:underline"
            >
              <span>Buka Generator AI Arsitektur dan Diagram Flow</span>
              <ArrowRight className="w-3 h-3" />
            </Link>
          </Panel>
        </nav>

        {/* Main Long-Form Textbook Reading Canvas */}
        <div className="lg:col-span-8 space-y-5">
          {chaptersToRender.map((chapter) => {
            const isDone = completedChapterIds.includes(chapter.id);
            const words = chapterWordCounts.map.get(chapter.id) ?? 0;

            return (
              <Panel
                key={chapter.id}
                testId={`textbook-chapter-${chapter.chapterNumber}`}
                className="overflow-hidden"
              >
                <article id={chapter.id}>
                  <SectionHeader
                    title={chapter.title}
                    meta={[
                      `${words.toLocaleString('id-ID')} kata`,
                      `Estimasi ${chapter.readingMinutes} menit baca`,
                      isDone ? 'Status: Selesai Dibaca' : 'Status: Belum Ditandai',
                    ]}
                    actions={
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onToggleChapterComplete(chapter.id)}
                          className="wt-btn-secondary !h-7 !px-2.5 text-[11px]"
                        >
                          <CheckCircle2
                            className={`w-3.5 h-3.5 ${
                              isDone ? 'text-[#065F46] dark:text-[#22C55E]' : ''
                            }`}
                          />
                          <span>{isDone ? 'Sudah Dibaca' : 'Tandai Selesai'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void onSaveChapterNote(chapter)}
                          disabled={savingNote}
                          className="wt-btn-secondary !h-7 !px-2.5 text-[11px]"
                        >
                          <BookmarkPlus className="w-3.5 h-3.5" />
                          <span>Simpan Catatan</span>
                        </button>
                        <Link
                          to={chapter.relatedRoute}
                          className="wt-btn-primary !h-7 !px-2.5 text-[11px]"
                        >
                          <span>{chapter.relatedRouteLabel}</span>
                          <ArrowRight className="w-3 h-3" />
                        </Link>
                      </div>
                    }
                  />

                  <div className="p-4 sm:p-6 max-w-3xl space-y-6">
                    {/* Chapter Header & Lead Quote */}
                    <header className="space-y-3 pb-4 border-b border-[var(--wt-border)]">
                      <p className="text-[13px] sm:text-[14px] text-[#334155] dark:text-[#CBD5E1] leading-relaxed">
                        {chapter.subtitle}
                      </p>

                      <blockquote className="rounded-lg border border-[var(--wt-blue)]/25 bg-[var(--wt-blue-soft)] px-4 py-3 text-[12.5px] sm:text-[13px] italic text-[#0F172A] dark:text-[#F1F5F9] leading-relaxed">
                        &ldquo;{chapter.leadQuote}&rdquo;
                      </blockquote>

                      <div className="flex flex-wrap items-center gap-1.5 pt-1">
                        <span className="text-[10.5px] font-semibold uppercase tracking-wider text-[var(--wt-muted)] mr-1">
                          Istilah Kunci:
                        </span>
                        {chapter.keyTerms.map((term) => (
                          <StatusTextBadge key={term} label={term} tone="neutral" />
                        ))}
                      </div>
                    </header>

                    {/* Sections */}
                    <div className="space-y-6">
                      {chapter.sections.map((section) => (
                        <section key={section.id} className="space-y-3">
                          <h3 className="font-heading text-[14.5px] sm:text-[15.5px] font-semibold text-[#0F172A] dark:text-[#F1F5F9] tracking-tight">
                            {section.heading}
                          </h3>

                          <div className="space-y-3 text-[13px] sm:text-[13.5px] text-[#1E293B] dark:text-[#E2E8F0] leading-[1.78]">
                            {section.paragraphs.map((para, pIdx) => (
                              <p key={pIdx}>{para}</p>
                            ))}
                          </div>

                          {section.workflowSteps && section.workflowSteps.length > 0 && (
                            <div className="rounded-lg border border-[var(--wt-border)] bg-[var(--wt-bg)] p-3.5 space-y-2">
                              <div className="text-[11px] font-semibold uppercase tracking-wider text-[var(--wt-blue)]">
                                Alur Eksekusi Langkah Demi Langkah
                              </div>
                              <ol className="space-y-2 text-[12px] sm:text-[12.5px]">
                                {section.workflowSteps.map((ws) => (
                                  <li
                                    key={ws.step}
                                    className="p-2.5 rounded-md border border-[var(--wt-border)] bg-[var(--wt-surface)] space-y-0.5"
                                  >
                                    <div className="font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                                      {ws.step}
                                    </div>
                                    <div className="text-[#475569] dark:text-[#CBD5E1] leading-relaxed">
                                      {ws.detail}
                                    </div>
                                  </li>
                                ))}
                              </ol>
                            </div>
                          )}

                          {section.calloutTitle && section.calloutBody && (
                            <div className="rounded-lg border border-[#0D946C]/35 dark:border-[#22C55E]/35 bg-[#0D946C]/5 dark:bg-[#22C55E]/8 p-3.5 space-y-1">
                              <div className="text-[12px] font-semibold text-[#065F46] dark:text-[#22C55E]">
                                Catatan Arsitektur: {section.calloutTitle}
                              </div>
                              <p className="text-[12px] sm:text-[12.5px] text-[#0F172A] dark:text-[#E2E8F0] leading-relaxed">
                                {section.calloutBody}
                              </p>
                            </div>
                          )}

                          {section.technicalStack && section.technicalStack.length > 0 && (
                            <div className="flex flex-wrap items-center gap-1.5 pt-1">
                              <span className="inline-flex items-center gap-1 text-[10.5px] font-medium text-[var(--wt-muted)] mr-1">
                                <FileCode2 className="w-3 h-3" />
                                Berkas Implementasi:
                              </span>
                              {section.technicalStack.map((filePath) => (
                                <code
                                  key={filePath}
                                  className="text-[10.5px] font-mono px-1.5 py-0.5 rounded border border-[var(--wt-border)] bg-[var(--wt-bg)] text-[#0F172A] dark:text-[#E2E8F0]"
                                >
                                  {filePath}
                                </code>
                              ))}
                            </div>
                          )}
                        </section>
                      ))}
                    </div>

                    {/* Chapter Takeaway & Pagination Footer */}
                    <footer className="pt-4 border-t border-[var(--wt-border)] space-y-3">
                      <div className="rounded-lg border border-[var(--wt-border)] bg-[var(--wt-bg)] p-3.5 space-y-1">
                        <div className="flex items-center gap-1.5 text-[11.5px] font-semibold text-[var(--wt-blue)]">
                          <Clock className="w-3.5 h-3.5" />
                          <span>Intisari Bab {chapter.chapterNumber}</span>
                        </div>
                        <p className="text-[12.5px] text-[#0F172A] dark:text-[#F1F5F9] leading-relaxed">
                          {chapter.keyTakeaway}
                        </p>
                      </div>

                      {!readAllMode && (
                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                          <button
                            type="button"
                            disabled={activeIndex <= 0}
                            onClick={() => {
                              if (activeIndex > 0) {
                                setActiveChapterId(SYSTEM_WORKFLOW_TEXTBOOK[activeIndex - 1].id);
                                window.scrollTo({ top: 0, behavior: 'smooth' });
                              }
                            }}
                            className="wt-btn-secondary !h-8 !px-3 text-xs disabled:opacity-45"
                          >
                            <ChevronLeft className="w-3.5 h-3.5" />
                            <span>Bab Sebelumnya</span>
                          </button>

                          <div className="text-[11px] font-mono tabular-nums text-[var(--wt-muted)]">
                            Bab {chapter.chapterNumber} dari {SYSTEM_WORKFLOW_TEXTBOOK.length}
                          </div>

                          <button
                            type="button"
                            disabled={activeIndex >= SYSTEM_WORKFLOW_TEXTBOOK.length - 1}
                            onClick={() => {
                              if (activeIndex < SYSTEM_WORKFLOW_TEXTBOOK.length - 1) {
                                setActiveChapterId(SYSTEM_WORKFLOW_TEXTBOOK[activeIndex + 1].id);
                                window.scrollTo({ top: 0, behavior: 'smooth' });
                              }
                            }}
                            className="wt-btn-primary !h-8 !px-3 text-xs disabled:opacity-45"
                          >
                            <span>Bab Selanjutnya</span>
                            <ChevronRight className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </footer>
                  </div>
                </article>
              </Panel>
            );
          })}
        </div>
      </div>
    </div>
  );
}
