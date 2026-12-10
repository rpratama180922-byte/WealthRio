import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BookmarkPlus,
  Calculator,
  CheckCircle2,
  Compass,
  FileCode2,
  Layers,
  Search,
  ShieldAlert,
} from 'lucide-react';
import { useTerminal } from '../context/TerminalContext.tsx';
import { PageHeader, Panel, SectionHeader, SegmentedControl } from '../components/ui/TerminalPrimitives.tsx';
import {
  CAPSTONE_STAGES,
  IDX_GLOSSARY_TERMS,
  LEARNING_MODULES,
  LEARNING_TRACKS,
  PRACTICE_EXERCISES,
  THEORY_CURRICULUM_TOPICS,
  type LearningTrackId,
  type ProvenanceStatus,
} from '../data/learningCurriculum.ts';
import {
  SYSTEM_WORKFLOW_TEXTBOOK,
  type TextbookChapter,
} from '../data/systemWorkflowTextbook.ts';
import { SystemTextbookReader } from '../components/learning/SystemTextbookReader.tsx';

type LearningTab = 'textbook' | 'modules' | 'theory' | 'exercises' | 'capstone';

interface LearningProgressState {
  completedTextbookChapterIds: string[];
  completedModuleIds: string[];
  quizPassedIds: string[];
  solvedExerciseIds: string[];
  completedCapstoneTaskKeys: string[];
}

const EMPTY_PROGRESS: LearningProgressState = {
  completedTextbookChapterIds: [],
  completedModuleIds: [],
  quizPassedIds: [],
  solvedExerciseIds: [],
  completedCapstoneTaskKeys: [],
};

const PROVENANCE_LABEL: Record<ProvenanceStatus, string> = {
  LIVE: 'Data Pasar & Akun Live',
  MODEL_BASED: 'Model Deterministik / Empiris',
  SIMULATED: 'Simulasi Stokastik',
  REFERENCE_BENCHMARK: 'Kurva / Jadwal Acuan',
  EXPERIMENTAL_RESEARCH: 'Riset Eksperimental',
};

const PROVENANCE_TONE: Record<ProvenanceStatus, string> = {
  LIVE: 'text-[#065F46] dark:text-[#1FD195]',
  MODEL_BASED: 'text-[var(--wt-blue)]',
  SIMULATED: 'text-[#0891B2] dark:text-[#22D3EE]',
  REFERENCE_BENCHMARK: 'text-[#92400E] dark:text-[#E5A93B]',
  EXPERIMENTAL_RESEARCH: 'text-[#B91C1C] dark:text-[#F05A66]',
};

export function LearningHubPage() {
  const { workspaceUser, createNote, notify } = useTerminal();
  const storageKey = `wt_learning_progress_v1:${workspaceUser.id}`;

  const [tab, setTab] = useState<LearningTab>('textbook');
  const [selectedTrack, setSelectedTrack] = useState<'ALL' | LearningTrackId>('ALL');
  const [moduleQuery, setModuleQuery] = useState('');
  const [activeModuleId, setActiveModuleId] = useState<string>(LEARNING_MODULES[0].id);

  // Module Quiz state
  const [quizChoice, setQuizChoice] = useState<number | null>(null);
  const [quizSubmitted, setQuizSubmitted] = useState(false);

  // Theory & Glossary filters
  const [theoryQuery, setTheoryQuery] = useState('');
  const [glossaryCategory, setGlossaryCategory] = useState<'ALL' | 'IDX_MARKET' | 'VALUATION' | 'QUANT_RISK' | 'SYSTEM'>('ALL');
  const [glossaryQuery, setGlossaryQuery] = useState('');

  // Exercise interactive answers
  const [exerciseSelections, setExerciseSelections] = useState<Record<string, number>>({});
  const [exerciseRevealed, setExerciseRevealed] = useState<Record<string, boolean>>({});
  const [savingNote, setSavingNote] = useState(false);

  // Progress persisted per workspace user
  const [progress, setProgress] = useState<LearningProgressState>(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      if (!raw) return EMPTY_PROGRESS;
      const parsed = JSON.parse(raw) as Partial<LearningProgressState>;
      return {
        completedTextbookChapterIds: Array.isArray(parsed.completedTextbookChapterIds)
          ? parsed.completedTextbookChapterIds
          : [],
        completedModuleIds: Array.isArray(parsed.completedModuleIds) ? parsed.completedModuleIds : [],
        quizPassedIds: Array.isArray(parsed.quizPassedIds) ? parsed.quizPassedIds : [],
        solvedExerciseIds: Array.isArray(parsed.solvedExerciseIds) ? parsed.solvedExerciseIds : [],
        completedCapstoneTaskKeys: Array.isArray(parsed.completedCapstoneTaskKeys) ? parsed.completedCapstoneTaskKeys : [],
      };
    } catch {
      return EMPTY_PROGRESS;
    }
  });

  useEffect(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      if (!raw) {
        setProgress(EMPTY_PROGRESS);
        return;
      }
      const parsed = JSON.parse(raw) as Partial<LearningProgressState>;
      setProgress({
        completedTextbookChapterIds: Array.isArray(parsed.completedTextbookChapterIds)
          ? parsed.completedTextbookChapterIds
          : [],
        completedModuleIds: Array.isArray(parsed.completedModuleIds) ? parsed.completedModuleIds : [],
        quizPassedIds: Array.isArray(parsed.quizPassedIds) ? parsed.quizPassedIds : [],
        solvedExerciseIds: Array.isArray(parsed.solvedExerciseIds) ? parsed.solvedExerciseIds : [],
        completedCapstoneTaskKeys: Array.isArray(parsed.completedCapstoneTaskKeys) ? parsed.completedCapstoneTaskKeys : [],
      });
    } catch {
      setProgress(EMPTY_PROGRESS);
    }
  }, [storageKey]);

  const persistProgress = (updater: (prev: LearningProgressState) => LearningProgressState) => {
    setProgress((prev) => {
      const next = updater(prev);
      try {
        localStorage.setItem(storageKey, JSON.stringify(next));
      } catch {
        // ignore storage quota errors
      }
      return next;
    });
  };

  const filteredModules = useMemo(() => {
    const q = moduleQuery.trim().toLowerCase();
    return LEARNING_MODULES.filter((m) => {
      if (selectedTrack !== 'ALL' && m.track !== selectedTrack) return false;
      if (!q) return true;
      return (
        m.title.toLowerCase().includes(q) ||
        m.subtitle.toLowerCase().includes(q) ||
        m.theory.toLowerCase().includes(q) ||
        m.formula.toLowerCase().includes(q)
      );
    });
  }, [selectedTrack, moduleQuery]);

  const activeModule = useMemo(
    () => filteredModules.find((m) => m.id === activeModuleId) ?? filteredModules[0] ?? LEARNING_MODULES[0],
    [filteredModules, activeModuleId]
  );

  useEffect(() => {
    setQuizChoice(null);
    setQuizSubmitted(false);
  }, [activeModule.id]);

  const totalCapstoneTasks = useMemo(
    () => CAPSTONE_STAGES.reduce((acc, st) => acc + st.tasks.length, 0),
    []
  );

  const completionPct = useMemo(() => {
    const totalItems =
      SYSTEM_WORKFLOW_TEXTBOOK.length + LEARNING_MODULES.length + PRACTICE_EXERCISES.length;
    const done =
      progress.completedTextbookChapterIds.length +
      progress.completedModuleIds.length +
      progress.solvedExerciseIds.length;
    return totalItems > 0 ? Math.round((done / totalItems) * 100) : 0;
  }, [progress]);

  const filteredTheory = useMemo(() => {
    const q = theoryQuery.trim().toLowerCase();
    if (!q) return THEORY_CURRICULUM_TOPICS;
    return THEORY_CURRICULUM_TOPICS.filter(
      (t) =>
        t.topic.toLowerCase().includes(q) ||
        t.theorySummary.toLowerCase().includes(q) ||
        t.verifiedModule.toLowerCase().includes(q)
    );
  }, [theoryQuery]);

  const filteredGlossary = useMemo(() => {
    const q = glossaryQuery.trim().toLowerCase();
    return IDX_GLOSSARY_TERMS.filter((g) => {
      if (glossaryCategory !== 'ALL' && g.category !== glossaryCategory) return false;
      if (!q) return true;
      return (
        g.term.toLowerCase().includes(q) ||
        g.indonesian.toLowerCase().includes(q) ||
        g.definition.toLowerCase().includes(q)
      );
    });
  }, [glossaryCategory, glossaryQuery]);

  const handleToggleModuleComplete = (id: string) => {
    persistProgress((prev) => {
      const exists = prev.completedModuleIds.includes(id);
      return {
        ...prev,
        completedModuleIds: exists
          ? prev.completedModuleIds.filter((x) => x !== id)
          : [...prev.completedModuleIds, id],
      };
    });
  };

  const handleSubmitModuleQuiz = (e: React.FormEvent) => {
    e.preventDefault();
    if (quizChoice === null) return;
    setQuizSubmitted(true);
    if (quizChoice === activeModule.quiz.correctIndex) {
      persistProgress((prev) => ({
        ...prev,
        quizPassedIds: prev.quizPassedIds.includes(activeModule.id)
          ? prev.quizPassedIds
          : [...prev.quizPassedIds, activeModule.id],
        completedModuleIds: prev.completedModuleIds.includes(activeModule.id)
          ? prev.completedModuleIds
          : [...prev.completedModuleIds, activeModule.id],
      }));
      notify('success', `Jawaban benar! Modul ${activeModule.code} ditandai selesai.`);
    }
  };

  const handleSaveStudyNote = async () => {
    setSavingNote(true);
    try {
      const md = [
        `### Ringkasan Belajar ${activeModule.code}: ${activeModule.title}`,
        '',
        `- **Teori**: ${activeModule.theory}`,
        `- **Formula**: \`${activeModule.formula}\``,
        `- **Contoh BEI**: ${activeModule.idxExampleTitle}`,
        ...activeModule.idxExampleSteps.map((s, i) => `  ${i + 1}. ${s}`),
        `- **Interpretasi**: ${activeModule.interpretation}`,
        `- **Batasan Penting**: ${activeModule.limitations}`,
      ].join('\n');
      await createNote({
        title: `Catatan Belajar ${activeModule.code} ${activeModule.title}`,
        category: 'Pembelajaran',
        content: md,
        tags: ['pembelajaran', activeModule.track.toLowerCase()],
      });
      notify('success', 'Ringkasan modul tersimpan ke Jurnal Investasi.');
    } catch {
      notify('error', 'Gagal menyimpan catatan ke Jurnal.');
    } finally {
      setSavingNote(false);
    }
  };

  const handleToggleChapterComplete = (chapterId: string) => {
    persistProgress((prev) => {
      const exists = prev.completedTextbookChapterIds.includes(chapterId);
      return {
        ...prev,
        completedTextbookChapterIds: exists
          ? prev.completedTextbookChapterIds.filter((x) => x !== chapterId)
          : [...prev.completedTextbookChapterIds, chapterId],
      };
    });
  };

  const handleSaveChapterNote = async (chapter: TextbookChapter) => {
    setSavingNote(true);
    try {
      const md = [
        `### Ringkasan ${chapter.title}`,
        '',
        `> ${chapter.leadQuote}`,
        '',
        ...chapter.sections.map((s) => `- **${s.heading}**: ${s.paragraphs[0] ?? ''}`),
        '',
        `- **Intisari**: ${chapter.keyTakeaway}`,
      ].join('\n');
      await createNote({
        title: `Catatan Buku Ajar ${chapter.title}`,
        category: 'Pembelajaran',
        content: md,
        tags: ['pembelajaran', 'buku-ajar', 'workflow'],
      });
      notify('success', `Ringkasan Bab ${chapter.chapterNumber} tersimpan ke Jurnal Investasi.`);
    } catch {
      notify('error', 'Gagal menyimpan catatan buku ajar ke Jurnal.');
    } finally {
      setSavingNote(false);
    }
  };

  const isModuleCompleted = progress.completedModuleIds.includes(activeModule.id);
  const trackLabel = LEARNING_TRACKS.find((t) => t.id === activeModule.track)?.label ?? activeModule.track;

  return (
    <div className="space-y-4" data-testid="learning-hub-page">
      <PageHeader
        title="Pusat Pembelajaran, Buku Ajar Sistem dan Kurikulum Wealth Management"
        subtitle="Buku ajar komprehensif ribuan kata yang membedah seluruh modul dan submodul aplikasi dalam bahasa Indonesia sederhana yang mengalir. Created by Rio Pratama."
        meta={[
          `Workspace: ${workspaceUser.name}`,
          `${progress.completedTextbookChapterIds.length}/${SYSTEM_WORKFLOW_TEXTBOOK.length} Bab Buku Ajar`,
          `${progress.completedModuleIds.length}/${LEARNING_MODULES.length} Modul`,
          `Progres ${completionPct}%`,
        ]}
        actions={
          <SegmentedControl
            value={tab}
            onChange={setTab}
            ariaLabel="Bagian Modul Pembelajaran"
            options={[
              { value: 'textbook', label: `Buku Ajar (${SYSTEM_WORKFLOW_TEXTBOOK.length} Bab)` },
              { value: 'modules', label: `Kurikulum Modul (${LEARNING_MODULES.length})` },
              { value: 'theory', label: `Peta Teori (${THEORY_CURRICULUM_TOPICS.length})` },
              { value: 'exercises', label: `Latihan (${PRACTICE_EXERCISES.length})` },
              { value: 'capstone', label: 'Capstone dan Glosarium' },
            ]}
          />
        }
      />

      {/* BENTO OVERVIEW GRID */}
      <div className="wt-bento-grid" data-testid="learning-bento-hero">
        {/* Bento Tile 1: Curriculum Progress & Track Navigator (6 cols) */}
        <Panel variant="bento" className="md:col-span-6 xl:col-span-6 p-4 flex flex-col justify-between gap-3">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <div className="text-[11px] font-medium text-[#475569] dark:text-[#8C95AA]">
                Jalur Pembelajaran Terstruktur Kurikulum A hingga H · Created by Rio Pratama
              </div>
              <h2 className="font-heading text-base sm:text-lg font-semibold text-[#0F172A] dark:text-[#F1F5F9] mt-0.5 text-balance">
                Dari Akuntansi Ledger BEI hingga Ekonofisika, Phase 3 dan Tata Kelola Data
              </h2>
            </div>
            <div className="text-right font-mono tabular-nums">
              <div className="text-xl font-bold text-[var(--wt-blue)]">{completionPct}%</div>
              <div className="text-[10.5px] text-[#475569] dark:text-[#8C95AA]">Ketuntasan</div>
            </div>
          </div>

          <div className="w-full h-2 rounded-full bg-[#E2E7F0] dark:bg-[#232A3B] overflow-hidden">
            <div
              className="h-full bg-[#0070F2] dark:bg-[#4DB1FF] transition-all duration-300"
              style={{ width: `${completionPct}%` }}
            />
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 pt-1 font-mono tabular-nums text-xs">
            <div className="p-2.5 rounded-lg border border-[#E2E7F0]/80 dark:border-[#232A3B]/90 bg-[#F5F7FA]/60 dark:bg-[#0B0D13]/50">
              <div className="text-[10px] text-[#475569] dark:text-[#8C95AA] font-sans">Bab Buku Ajar</div>
              <div className="font-semibold text-sm text-[var(--wt-blue)] mt-0.5">
                {progress.completedTextbookChapterIds.length} / {SYSTEM_WORKFLOW_TEXTBOOK.length}
              </div>
            </div>
            <div className="p-2.5 rounded-lg border border-[#E2E7F0]/80 dark:border-[#232A3B]/90 bg-[#F5F7FA]/60 dark:bg-[#0B0D13]/50">
              <div className="text-[10px] text-[#475569] dark:text-[#8C95AA] font-sans">Modul Selesai</div>
              <div className="font-semibold text-sm text-[#0F172A] dark:text-[#F1F5F9] mt-0.5">
                {progress.completedModuleIds.length} / {LEARNING_MODULES.length}
              </div>
            </div>
            <div className="p-2.5 rounded-lg border border-[#E2E7F0]/80 dark:border-[#232A3B]/90 bg-[#F5F7FA]/60 dark:bg-[#0B0D13]/50">
              <div className="text-[10px] text-[#475569] dark:text-[#8C95AA] font-sans">Kuis Lulus</div>
              <div className="font-semibold text-sm text-[#065F46] dark:text-[#1FD195] mt-0.5">
                {progress.quizPassedIds.length} / {LEARNING_MODULES.length}
              </div>
            </div>
            <div className="p-2.5 rounded-lg border border-[#E2E7F0]/80 dark:border-[#232A3B]/90 bg-[#F5F7FA]/60 dark:bg-[#0B0D13]/50">
              <div className="text-[10px] text-[#475569] dark:text-[#8C95AA] font-sans">Latihan Tuntas</div>
              <div className="font-semibold text-sm text-[#0F172A] dark:text-[#F1F5F9] mt-0.5">
                {progress.solvedExerciseIds.length} / {PRACTICE_EXERCISES.length}
              </div>
            </div>
            <div className="p-2.5 rounded-lg border border-[#E2E7F0]/80 dark:border-[#232A3B]/90 bg-[#F5F7FA]/60 dark:bg-[#0B0D13]/50 col-span-2 sm:col-span-1">
              <div className="text-[10px] text-[#475569] dark:text-[#8C95AA] font-sans">Capstone Tugas</div>
              <div className="font-semibold text-sm text-[#0F172A] dark:text-[#F1F5F9] mt-0.5">
                {progress.completedCapstoneTaskKeys.length} / {totalCapstoneTasks}
              </div>
            </div>
          </div>
        </Panel>

        {/* Bento Tile 2: Direct Lab Sandbox Launchers (3 cols) */}
        <Panel variant="bento" className="md:col-span-3 xl:col-span-3 p-4 flex flex-col justify-between gap-2.5">
          <div className="flex items-center justify-between">
            <h3 className="font-heading text-xs font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
              Akses Cepat Lab Praktik
            </h3>
            <Compass className="w-4 h-4 text-[var(--wt-blue)]" />
          </div>
          <div className="grid grid-cols-2 gap-1.5 text-[11px]">
            {[
              { to: '/research-workbench/overview', label: 'Research Workbench' },
              { to: '/valuation', label: 'Lab Valuasi DCF' },
              { to: '/quant-lab/physics-surge', label: 'Physics Surge' },
              { to: '/quant-lab/backtesting', label: 'Quant Lab' },
              { to: '/decision-hub', label: 'Decision Phase 3' },
              { to: '/data-intelligence/overview', label: 'Data Intelligence' },
            ].map((item) => (
              <Link
                key={item.to}
                to={item.to}
                className="px-2.5 py-2 rounded-lg border border-[#E2E7F0]/80 dark:border-[#232A3B] hover:border-[#0070F2]/50 dark:hover:border-[#4DB1FF]/50 hover:bg-[#0070F2]/5 dark:hover:bg-[#4DB1FF]/10 flex items-center justify-between gap-1 text-[#0F172A] dark:text-[#F1F5F9] transition-colors"
              >
                <span className="truncate font-medium">{item.label}</span>
                <ArrowRight className="w-3 h-3 shrink-0 text-[var(--wt-blue)]" />
              </Link>
            ))}
          </div>
        </Panel>

        {/* Bento Tile 3: Verified Provenance & Honest Limitations Card (3 cols) */}
        <Panel variant="bento" className="md:col-span-3 xl:col-span-3 p-4 flex flex-col justify-between gap-2">
          <div className="flex items-center justify-between">
            <h3 className="font-heading text-xs font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
              Transparansi Data &amp; Batasan Model
            </h3>
            <ShieldAlert className="w-4 h-4 text-[#92400E] dark:text-[#E5A93B]" />
          </div>
          <div className="space-y-1.5 text-[11px] text-[#475569] dark:text-[#8C95AA] leading-snug">
            <div>
              <strong className="text-[#065F46] dark:text-[#1FD195]">LIVE:</strong>{' '}
              Harga BEI, laporan tahunan &amp; uji ekonometrika riil.
            </div>
            <div>
              <strong className="text-[#0891B2] dark:text-[#22D3EE]">SIMULATED / REF:</strong>{' '}
              Jalur SDE, Opsi BSM/CRR &amp; Kurva SBN Benchmark.
            </div>
            <div>
              <strong className="text-[#92400E] dark:text-[#E5A93B]">Audit Backtest:</strong>{' '}
              Strategi rasio fundamental memakai snapshot terbaru DB (waspadai look-ahead).
            </div>
          </div>
        </Panel>
      </div>

      {/* TAB 0: COMPREHENSIVE WORKFLOW & SYSTEM LOGIC TEXTBOOK (8 CHAPTERS, ~4.400 WORDS) */}
      {tab === 'textbook' && (
        <SystemTextbookReader
          completedChapterIds={progress.completedTextbookChapterIds}
          onToggleChapterComplete={handleToggleChapterComplete}
          onSaveChapterNote={handleSaveChapterNote}
          savingNote={savingNote}
        />
      )}

      {/* TAB 1: 12 VERIFIED FEATURE LEARNING MODULES */}
      {tab === 'modules' && (
        <div className="space-y-3.5">
          {/* Track Filter & Search Bar */}
          <Panel className="p-3 flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Filter Jalur Pembelajaran">
              <button
                type="button"
                onClick={() => setSelectedTrack('ALL')}
                className={`h-7 px-2.5 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                  selectedTrack === 'ALL'
                    ? 'bg-[var(--wt-blue-fill)] text-white'
                    : 'border border-[#E2E7F0] dark:border-[#232A3B] text-[#475569] dark:text-[#8C95AA] hover:text-[#0F172A] dark:hover:text-[#F1F5F9]'
                }`}
              >
                Semua Jalur ({LEARNING_MODULES.length})
              </button>
              {LEARNING_TRACKS.map((tr) => (
                <button
                  key={tr.id}
                  type="button"
                  onClick={() => setSelectedTrack(tr.id)}
                  className={`h-7 px-2.5 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                    selectedTrack === tr.id
                      ? 'bg-[var(--wt-blue-fill)] text-white'
                      : 'border border-[#E2E7F0] dark:border-[#232A3B] text-[#475569] dark:text-[#8C95AA] hover:text-[#0F172A] dark:hover:text-[#F1F5F9]'
                  }`}
                >
                  {tr.label}
                </button>
              ))}
            </div>

            <div className="relative w-full sm:w-64">
              <Search className="w-3.5 h-3.5 text-[#64748B] dark:text-[#8C95AA] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={moduleQuery}
                onChange={(e) => setModuleQuery(e.target.value)}
                placeholder="Cari modul, rumus, atau teori..."
                aria-label="Cari modul pembelajaran"
                className="wt-input w-full pl-8"
              />
            </div>
          </Panel>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
            {/* Left Module Selector Column */}
            <div className="lg:col-span-4 space-y-2">
              {filteredModules.map((mod) => {
                const isActive = mod.id === activeModule.id;
                const isDone = progress.completedModuleIds.includes(mod.id);
                return (
                  <button
                    key={mod.id}
                    type="button"
                    onClick={() => setActiveModuleId(mod.id)}
                    className={`w-full text-left p-3 rounded-xl border transition-all duration-150 ${
                      isActive
                        ? 'wt-glass-strong border-[var(--wt-blue)]'
                        : 'wt-bento-tile hover:border-[#0070F2]/40 dark:hover:border-[#4DB1FF]/40'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-[10.5px] text-[#475569] dark:text-[#8C95AA]">
                      <span className="font-mono tabular-nums font-semibold">
                        Modul {mod.code} · {PROVENANCE_LABEL[mod.provenance]}
                      </span>
                      {isDone && (
                        <span className="inline-flex items-center gap-1 text-[#065F46] dark:text-[#1FD195] font-medium shrink-0">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Selesai</span>
                        </span>
                      )}
                    </div>
                    <div className="font-heading text-xs sm:text-[13px] font-semibold text-[#0F172A] dark:text-[#F1F5F9] mt-1 leading-snug">
                      {mod.title}
                    </div>
                    <div className="text-[11px] text-[#475569] dark:text-[#8C95AA] mt-0.5 line-clamp-2">
                      {mod.subtitle}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Right Interactive A–H Study Deck */}
            <div className="lg:col-span-8 space-y-3.5">
              <Panel className="overflow-hidden">
                <SectionHeader
                  title={`${activeModule.code}. ${activeModule.title}`}
                  meta={[
                    trackLabel,
                    PROVENANCE_LABEL[activeModule.provenance],
                    `Rute: ${activeModule.route}`,
                  ]}
                  actions={
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleToggleModuleComplete(activeModule.id)}
                        className="wt-btn-secondary"
                      >
                        <CheckCircle2 className={`w-3.5 h-3.5 ${isModuleCompleted ? 'text-[#065F46] dark:text-[#1FD195]' : ''}`} />
                        <span>{isModuleCompleted ? 'Sudah Selesai' : 'Tandai Selesai'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleSaveStudyNote}
                        disabled={savingNote}
                        className="wt-btn-secondary"
                      >
                        <BookmarkPlus className="w-3.5 h-3.5" />
                        <span>{savingNote ? 'Menyimpan...' : 'Simpan ke Jurnal'}</span>
                      </button>
                      <Link to={activeModule.route} className="wt-btn-primary">
                        <span>{activeModule.routeLabel}</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </Link>
                    </div>
                  }
                />

                <div className="p-4 space-y-4 text-xs">
                  {/* Bento Inner Grid: A. Overview & B. Theory */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div className="p-3.5 rounded-xl border border-[#E2E7F0]/80 dark:border-[#232A3B] bg-[#F5F7FA]/55 dark:bg-[#0B0D13]/45 space-y-1.5">
                      <div className="text-[11px] font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                        A. Ringkasan Fitur &amp; Nilai Bisnis
                      </div>
                      <p className="text-[#475569] dark:text-[#8C95AA] leading-relaxed">
                        {activeModule.overview}
                      </p>
                    </div>
                    <div className="p-3.5 rounded-xl border border-[#E2E7F0]/80 dark:border-[#232A3B] bg-[#F5F7FA]/55 dark:bg-[#0B0D13]/45 space-y-1.5">
                      <div className="text-[11px] font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                        B. Landasan Teori Keuangan
                      </div>
                      <p className="text-[#475569] dark:text-[#8C95AA] leading-relaxed">
                        {activeModule.theory}
                      </p>
                      <div className={`text-[11px] font-medium pt-0.5 ${PROVENANCE_TONE[activeModule.provenance]}`}>
                        Klasifikasi Data: {PROVENANCE_LABEL[activeModule.provenance]}
                      </div>
                    </div>
                  </div>

                  {/* C. Mathematical Methodology */}
                  <div className="p-3.5 rounded-xl border border-[#E2E7F0]/80 dark:border-[#232A3B] bg-[#F5F7FA]/75 dark:bg-[#0B0D13]/65 space-y-2">
                    <div className="flex items-center gap-1.5 font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                      <Calculator className="w-3.5 h-3.5 text-[var(--wt-blue)]" />
                      <span>C. Metodologi Matematis &amp; Variabel</span>
                    </div>
                    <div className="p-2.5 rounded-lg bg-white/80 dark:bg-[#141824]/90 border border-[#E2E7F0]/70 dark:border-[#232A3B] font-mono text-[11px] text-[#0F172A] dark:text-[#F1F5F9] overflow-x-auto">
                      {activeModule.formula}
                    </div>
                    <p className="text-[11px] text-[#475569] dark:text-[#8C95AA]">
                      <strong className="text-[#0F172A] dark:text-[#F1F5F9]">Definisi Variabel:</strong>{' '}
                      {activeModule.variables}
                    </p>
                  </div>

                  {/* D. Technical Source Mapping & E. Practical IDX Example */}
                  <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
                    <div className="md:col-span-5 p-3.5 rounded-xl border border-[#E2E7F0]/80 dark:border-[#232A3B] space-y-2">
                      <div className="flex items-center gap-1.5 font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                        <FileCode2 className="w-3.5 h-3.5 text-[var(--wt-blue)]" />
                        <span>D. Implementasi Teknis Kode</span>
                      </div>
                      <div className="space-y-1.5 text-[11px] text-[#475569] dark:text-[#8C95AA]">
                        <div>
                          <div className="font-medium text-[#0F172A] dark:text-[#F1F5F9]">Sumber Kode:</div>
                          <ul className="font-mono text-[10.5px] space-y-0.5 mt-0.5">
                            {activeModule.sourceFiles.map((f) => (
                              <li key={f} className="break-all">• {f}</li>
                            ))}
                          </ul>
                        </div>
                        <div>
                          <div className="font-medium text-[#0F172A] dark:text-[#F1F5F9]">API &amp; Tabel DB:</div>
                          <div className="font-mono text-[10.5px] mt-0.5">
                            {activeModule.apiEndpoints.join(' · ')}
                          </div>
                          <div className="font-mono text-[10.5px] text-[#64748B] dark:text-[#6B7489] mt-0.5">
                            Tabel: {activeModule.dbTables.join(', ')}
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="md:col-span-7 p-3.5 rounded-xl border border-[#E2E7F0]/80 dark:border-[#232A3B] space-y-2">
                      <div className="flex items-center gap-1.5 font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                        <Layers className="w-3.5 h-3.5 text-[#065F46] dark:text-[#1FD195]" />
                        <span>E. {activeModule.idxExampleTitle}</span>
                      </div>
                      <ol className="space-y-1.5 text-[11.5px] text-[#475569] dark:text-[#8C95AA] list-decimal pl-4 leading-relaxed">
                        {activeModule.idxExampleSteps.map((step, i) => (
                          <li key={i}>{step}</li>
                        ))}
                      </ol>
                    </div>
                  </div>

                  {/* F. Interpretation & G. Limitations */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div className="p-3.5 rounded-xl border border-[#E2E7F0]/80 dark:border-[#232A3B] space-y-1">
                      <div className="font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                        F. Cara Analis Menafsirkan Hasil
                      </div>
                      <p className="text-[#475569] dark:text-[#8C95AA] leading-relaxed">
                        {activeModule.interpretation}
                      </p>
                    </div>
                    <div className="p-3.5 rounded-xl border border-[#D97706]/35 dark:border-[#E5A93B]/35 bg-[#D97706]/5 dark:bg-[#E5A93B]/5 space-y-1">
                      <div className="font-semibold text-[#92400E] dark:text-[#E5A93B]">
                        G. Batasan Model &amp; Risiko Bias
                      </div>
                      <p className="text-[#0F172A] dark:text-[#F1F5F9] leading-relaxed">
                        {activeModule.limitations}
                      </p>
                    </div>
                  </div>

                  {/* H. Interactive Knowledge Check */}
                  <form
                    onSubmit={handleSubmitModuleQuiz}
                    className="p-3.5 rounded-xl border border-[#E2E7F0]/80 dark:border-[#232A3B] bg-[#F5F7FA]/65 dark:bg-[#0B0D13]/55 space-y-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                        H. Uji Pemahaman Modul {activeModule.code}
                      </span>
                      {progress.quizPassedIds.includes(activeModule.id) && (
                        <span className="text-[11px] font-medium text-[#065F46] dark:text-[#1FD195]">
                          Sudah Lulus
                        </span>
                      )}
                    </div>
                    <p className="text-[#0F172A] dark:text-[#F1F5F9] font-medium">{activeModule.quiz.prompt}</p>
                    <div className="space-y-1.5">
                      {activeModule.quiz.options.map((opt, idx) => {
                        const chosen = quizChoice === idx;
                        const showState = quizSubmitted;
                        const isRight = idx === activeModule.quiz.correctIndex;
                        return (
                          <label
                            key={idx}
                            className={`flex items-start gap-2.5 p-2.5 rounded-lg border cursor-pointer transition-colors ${
                              showState && isRight
                                ? 'border-[#0D946C] dark:border-[#1FD195] bg-[#0D946C]/10'
                                : showState && chosen && !isRight
                                  ? 'border-[#D63C49] dark:border-[#F05A66] bg-[#D63C49]/10'
                                  : chosen
                                    ? 'border-[var(--wt-blue)] bg-[#0070F2]/8'
                                    : 'border-[#E2E7F0] dark:border-[#232A3B] hover:border-[#CBD5E1] dark:hover:border-[#323C54]'
                            }`}
                          >
                            <input
                              type="radio"
                              name={`quiz-${activeModule.id}`}
                              checked={chosen}
                              onChange={() => {
                                setQuizChoice(idx);
                                setQuizSubmitted(false);
                              }}
                              className="mt-0.5 accent-[var(--wt-blue-fill)]"
                            />
                            <span className="text-[#0F172A] dark:text-[#F1F5F9] leading-snug">{opt}</span>
                          </label>
                        );
                      })}
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <button type="submit" disabled={quizChoice === null} className="wt-btn-primary">
                        Periksa Jawaban
                      </button>
                      {quizSubmitted && (
                        <div className="text-[11px] text-[#475569] dark:text-[#8C95AA] flex-1">
                          <strong
                            className={
                              quizChoice === activeModule.quiz.correctIndex
                                ? 'text-[#065F46] dark:text-[#1FD195]'
                                : 'text-[#B91C1C] dark:text-[#F05A66]'
                            }
                          >
                            {quizChoice === activeModule.quiz.correctIndex ? 'Benar: ' : 'Belum Tepat: '}
                          </strong>
                          {activeModule.quiz.explanation}
                        </div>
                      )}
                    </div>
                  </form>
                </div>
              </Panel>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: FINANCIAL THEORY CURRICULUM BENTO GRID */}
      {tab === 'theory' && (
        <div className="space-y-3.5">
          <Panel className="p-3 flex flex-wrap items-center justify-between gap-2.5">
            <div className="text-xs text-[#475569] dark:text-[#8C95AA]">
              Kurikulum {THEORY_CURRICULUM_TOPICS.length} disiplin ilmu yang terhubung langsung ke fitur terverifikasi di Wealth Management.
            </div>
            <div className="relative w-full sm:w-72">
              <Search className="w-3.5 h-3.5 text-[#64748B] dark:text-[#8C95AA] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={theoryQuery}
                onChange={(e) => setTheoryQuery(e.target.value)}
                placeholder="Cari topik teori (CAPM, GARCH, IPS...)"
                aria-label="Cari topik teori keuangan"
                className="wt-input w-full pl-8"
              />
            </div>
          </Panel>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
            {filteredTheory.map((t) => (
              <Panel key={t.number} variant="bento" className="p-3.5 flex flex-col justify-between gap-2.5">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-[10.5px] font-mono text-[#475569] dark:text-[#8C95AA]">
                    <span>Topik {String(t.number).padStart(2, '0')}</span>
                    <span className={PROVENANCE_TONE[t.provenance]}>{t.provenance}</span>
                  </div>
                  <h3 className="font-heading text-xs sm:text-[13px] font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                    {t.topic}
                  </h3>
                  <p className="text-[11px] text-[#475569] dark:text-[#8C95AA] leading-relaxed">
                    {t.theorySummary}
                  </p>
                </div>

                <div className="pt-2 border-t border-[#E2E7F0]/75 dark:border-[#232A3B]/80 space-y-1.5">
                  <div className="text-[10.5px] text-[#475569] dark:text-[#8C95AA] leading-snug">
                    {t.note}
                  </div>
                  <Link
                    to={t.route}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--wt-blue)] hover:underline"
                  >
                    <span>{t.verifiedModule}</span>
                    <ArrowRight className="w-3 h-3" />
                  </Link>
                </div>
              </Panel>
            ))}
          </div>
        </div>
      )}

      {/* TAB 3: LEVEL 1–5 INTERACTIVE PRACTICE EXERCISES */}
      {tab === 'exercises' && (
        <div className="space-y-3.5">
          {PRACTICE_EXERCISES.map((ex) => {
            const selected = exerciseSelections[ex.id] ?? null;
            const revealed = exerciseRevealed[ex.id] ?? false;
            const isSolved = progress.solvedExerciseIds.includes(ex.id);
            return (
              <Panel key={ex.id} variant="bento" className="p-4 space-y-3 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="space-y-0.5">
                    <div className="text-[10.5px] font-mono text-[#475569] dark:text-[#8C95AA]">
                      {ex.levelTitle} {isSolved ? '· Tuntas' : ''}
                    </div>
                    <h3 className="font-heading text-sm font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                      {ex.title}
                    </h3>
                  </div>
                  <Link to={ex.relatedRoute} className="wt-btn-secondary">
                    <span>Uji di Terminal</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>

                <p className="text-[#0F172A] dark:text-[#F1F5F9] leading-relaxed">{ex.prompt}</p>

                <div className="grid grid-cols-1 gap-1.5">
                  {ex.options.map((opt, idx) => {
                    const isPicked = selected === idx;
                    const isCorrect = idx === ex.correctIndex;
                    return (
                      <label
                        key={idx}
                        className={`flex items-start gap-2.5 p-2.5 rounded-lg border cursor-pointer transition-colors ${
                          revealed && isCorrect
                            ? 'border-[#0D946C] dark:border-[#1FD195] bg-[#0D946C]/10'
                            : revealed && isPicked && !isCorrect
                              ? 'border-[#D63C49] dark:border-[#F05A66] bg-[#D63C49]/10'
                              : isPicked
                                ? 'border-[var(--wt-blue)] bg-[#0070F2]/8'
                                : 'border-[#E2E7F0] dark:border-[#232A3B]'
                        }`}
                      >
                        <input
                          type="radio"
                          name={ex.id}
                          checked={isPicked}
                          onChange={() => {
                            setExerciseSelections((p) => ({ ...p, [ex.id]: idx }));
                            setExerciseRevealed((p) => ({ ...p, [ex.id]: false }));
                          }}
                          className="mt-0.5 accent-[var(--wt-blue-fill)]"
                        />
                        <span className="leading-snug">{opt}</span>
                      </label>
                    );
                  })}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={selected === null}
                    onClick={() => {
                      setExerciseRevealed((p) => ({ ...p, [ex.id]: true }));
                      if (selected === ex.correctIndex) {
                        persistProgress((prev) => ({
                          ...prev,
                          solvedExerciseIds: prev.solvedExerciseIds.includes(ex.id)
                            ? prev.solvedExerciseIds
                            : [...prev.solvedExerciseIds, ex.id],
                        }));
                        notify('success', `Latihan Level ${ex.level} diselesaikan!`);
                      }
                    }}
                    className="wt-btn-primary"
                  >
                    Verifikasi &amp; Lihat Pembahasan
                  </button>
                </div>

                {revealed && (
                  <div className="p-3 rounded-lg bg-[#F5F7FA]/80 dark:bg-[#0B0D13]/70 border border-[#E2E7F0]/80 dark:border-[#232A3B] text-[11.5px] text-[#475569] dark:text-[#8C95AA] leading-relaxed">
                    <strong className="text-[#0F172A] dark:text-[#F1F5F9]">Pembahasan Langkah Demi Langkah:</strong>{' '}
                    {ex.workedSolution}
                  </div>
                )}
              </Panel>
            );
          })}
        </div>
      )}

      {/* TAB 4: LEVEL 5 CAPSTONE TRACKER & BILINGUAL IDX GLOSSARY */}
      {tab === 'capstone' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* Capstone 5-Stage Checklist (7 cols) */}
          <Panel className="lg:col-span-7 overflow-hidden">
            <SectionHeader
              title="Proyek Akhir Level 5 Mandat Ekuitas BEI Rp1 Miliar"
              meta={[
                `${progress.completedCapstoneTaskKeys.length}/${totalCapstoneTasks} langkah selesai`,
                `Workspace ${workspaceUser.name}`,
              ]}
            />
            <div className="p-4 space-y-3 text-xs">
              {CAPSTONE_STAGES.map((stage) => (
                <div
                  key={stage.id}
                  className="p-3.5 rounded-xl border border-[#E2E7F0]/80 dark:border-[#232A3B] bg-[#F5F7FA]/55 dark:bg-[#0B0D13]/45 space-y-2"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="font-heading font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                        Tahap {stage.stageNumber}. {stage.title}
                      </div>
                      <div className="text-[11px] text-[#475569] dark:text-[#8C95AA]">{stage.objective}</div>
                    </div>
                    <Link to={stage.route} className="wt-btn-secondary !h-7 !px-2.5 text-[11px]">
                      <span>{stage.routeLabel}</span>
                      <ArrowRight className="w-3 h-3" />
                    </Link>
                  </div>
                  <div className="space-y-1.5 pt-1">
                    {stage.tasks.map((taskText, idx) => {
                      const taskKey = `${stage.id}:${idx}`;
                      const checked = progress.completedCapstoneTaskKeys.includes(taskKey);
                      return (
                        <label key={taskKey} className="flex items-start gap-2 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() =>
                              persistProgress((prev) => ({
                                ...prev,
                                completedCapstoneTaskKeys: checked
                                  ? prev.completedCapstoneTaskKeys.filter((x) => x !== taskKey)
                                  : [...prev.completedCapstoneTaskKeys, taskKey],
                              }))
                            }
                            className="mt-0.5 accent-[var(--wt-blue-fill)]"
                          />
                          <span
                            className={
                              checked
                                ? 'line-through text-[#64748B] dark:text-[#6B7489]'
                                : 'text-[#0F172A] dark:text-[#F1F5F9]'
                            }
                          >
                            {taskText}
                          </span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </Panel>

          {/* Bilingual Glossary Explorer (5 cols) */}
          <Panel className="lg:col-span-5 overflow-hidden">
            <SectionHeader
              title="Glosarium Dwibahasa & Istilah BEI"
              meta={[`${filteredGlossary.length} istilah terindeks`]}
            />
            <div className="p-3.5 space-y-3 text-xs">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-[#64748B] dark:text-[#8C95AA] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={glossaryQuery}
                  onChange={(e) => setGlossaryQuery(e.target.value)}
                  placeholder="Cari istilah (DPK, Euler, HMETD, GARCH...)"
                  aria-label="Cari glosarium"
                  className="wt-input w-full pl-8"
                />
              </div>

              <div className="flex flex-wrap gap-1">
                {(
                  [
                    ['ALL', 'Semua'],
                    ['IDX_MARKET', 'BEI'],
                    ['VALUATION', 'Valuasi'],
                    ['QUANT_RISK', 'Kuant & Risiko'],
                    ['SYSTEM', 'Sistem'],
                  ] as const
                ).map(([k, lbl]) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setGlossaryCategory(k)}
                    className={`h-6 px-2 rounded-md text-[10.5px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                      glossaryCategory === k
                        ? 'bg-[var(--wt-blue-fill)] text-white'
                        : 'border border-[#E2E7F0] dark:border-[#232A3B] text-[#475569] dark:text-[#8C95AA]'
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>

              <div className="divide-y divide-[#E2E7F0]/75 dark:divide-[#232A3B]/75 max-h-[640px] overflow-y-auto pr-1">
                {filteredGlossary.map((g) => (
                  <div key={g.term} className="py-2.5 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                        {g.term}
                      </span>
                      <Link
                        to={g.route}
                        className="text-[10.5px] font-medium text-[var(--wt-blue)] hover:underline shrink-0"
                      >
                        Buka →
                      </Link>
                    </div>
                    <div className="text-[11px] font-medium text-[#475569] dark:text-[#8C95AA]">
                      {g.indonesian}
                    </div>
                    <p className="text-[11px] text-[#475569] dark:text-[#8C95AA] leading-relaxed">
                      {g.definition}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </Panel>
        </div>
      )}
    </div>
  );
}
