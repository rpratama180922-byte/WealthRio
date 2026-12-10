import React from 'react';
import type { AtlasSectionId, ImplementationStatus, SystemAtlasSnapshot } from '../../../lib/systemAtlasTypes.ts';
import { StatusTextBadge } from '../../../components/ui/TerminalPrimitives.tsx';

export interface AtlasNavSection {
  id: AtlasSectionId;
  num: string;
  label: string;
  shortLabel: string;
  subtitle: string;
}

export const ATLAS_SECTIONS: AtlasNavSection[] = [
  { id: 'overview', num: '00', label: '00. System Overview', shortLabel: '00. Overview', subtitle: 'Metrik live terrekonsiliasi, distribusi status jujur, rantai arsitektur, dan peringatan sistem.' },
  { id: 'directory', num: '01', label: '01. Master Module Directory', shortLabel: '01. Directory', subtitle: 'Inventori lengkap seluruh modul Core Product, Phase 3 Institutional, dan Platform Engine.' },
  { id: 'explorer', num: '02', label: '02. Module & Submodule Explorer', shortLabel: '02. Explorer', subtitle: 'Inspektor hierarki modul -> submodul dengan 27 atribut teknis, jejak file, dan anotasi operator.' },
  { id: 'architecture', num: '03', label: '03. System Architecture', shortLabel: '03. Architecture', subtitle: 'Peta arsitektur 10 lapisan interaktif dengan 11 sudut pandang dan inspeksi relasi bertipe.' },
  { id: 'workflows', num: '04', label: '04. Workflow Intelligence', shortLabel: '04. Workflows', subtitle: '10 alur kerja end-to-end WF-001 s.d. WF-010 dengan Flowchart/Swimlane Mermaid & step inspector.' },
  { id: 'dependencies', num: '05', label: '05. Module Dependency Graph', shortLabel: '05. Dependencies', subtitle: 'Graf dependensi modul, deteksi circular/orphan, serta Change Impact Analysis.' },
  { id: 'apis', num: '06', label: '06. API & Integration Registry', shortLabel: '06. APIs & Integ', subtitle: 'Inventori seluruh endpoint Express, audit auth/Zod/rate-limit, & integrasi eksternal.' },
  { id: 'database', num: '07', label: '07. Database & Entity Explorer', shortLabel: '07. Database & ERD', subtitle: '97 tabel Drizzle PostgreSQL, ERD interaktif berdasar FK, & perbandingan parity MockDb.' },
  { id: 'models', num: '08', label: '08. Calculation & Model Registry', shortLabel: '08. Models', subtitle: 'Model kuantitatif, valuasi, dan AI beserta formula, asumsi, unit, & status validasi terpisah.' },
  { id: 'data-flow', num: '09', label: '09. Data Flow & Event Bus', shortLabel: '09. Data Flow', subtitle: 'Alur ingesti hingga kanonik, DomainEventBus, WebSocket alert, & status pemulihan background job.' },
  { id: 'security', num: '10', label: '10. Security & Access Governance', shortLabel: '10. Security', subtitle: 'Kebijakan Firebase JWT vs REQUIRE_STRICT_AUTH, isolasi workspace, matriks peran, & temuan.' },
  { id: 'tracker', num: '11', label: '11. Implementation & Feature Tracker', shortLabel: '11. Tracker', subtitle: 'Pelacakan status kejujuran VERIFIED, PARTIALLY_VERIFIED, IMPLEMENTED, DEGRADED, & PLANNED.' },
  { id: 'verification', num: '12', label: '12. Testing & Verification Center', shortLabel: '12. Verification', subtitle: 'Inventori test TypeScript & Python terukur serta cakupan verifikasi alur kritis.' },
  { id: 'infrastructure', num: '13', label: '13. Deployment & Infrastructure', shortLabel: '13. Infra & Deploy', subtitle: 'Pemisahan Dev/Staging/Prod, kunci .env.example (tanpa nilai rahasia), & kesiapan rilis.' },
  { id: 'documentation', num: '14', label: '14. Technical Documentation', shortLabel: '14. Docs & Export', subtitle: 'Pustaka dokumentasi docs/*.md terindeks & ekspor System Atlas (Markdown / JSON).' },
];

export function statusToTone(
  status: ImplementationStatus
): 'positive' | 'negative' | 'warning' | 'info' | 'neutral' {
  switch (status) {
    case 'VERIFIED':
      return 'positive';
    case 'PARTIALLY_VERIFIED':
      return 'info';
    case 'DEGRADED':
      return 'warning';
    case 'BLOCKED':
    case 'DEPRECATED':
      return 'negative';
    default:
      return 'neutral';
  }
}

export function AtlasStatusBadge({ status }: { status: ImplementationStatus }) {
  return <StatusTextBadge label={status.replace(/_/g, ' ')} tone={statusToTone(status)} />;
}

export interface GlobalSearchHit {
  id: string;
  kind: 'Modul' | 'Submodul' | 'Workflow' | 'API' | 'Tabel DB' | 'Model' | 'Dokumen' | 'Alert';
  title: string;
  subtitle: string;
  targetSection: AtlasSectionId;
  targetId?: string;
}

export function searchSystemAtlas(snapshot: SystemAtlasSnapshot, rawQuery: string): GlobalSearchHit[] {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return [];
  const hits: GlobalSearchHit[] = [];

  for (const m of snapshot.modules) {
    if (
      m.moduleId.toLowerCase().includes(q) ||
      m.name.toLowerCase().includes(q) ||
      m.category.toLowerCase().includes(q) ||
      m.description.toLowerCase().includes(q)
    ) {
      hits.push({
        id: `mod-${m.moduleId}`,
        kind: 'Modul',
        title: `${m.moduleId} · ${m.name}`,
        subtitle: `${m.domain} · ${m.status}`,
        targetSection: 'explorer',
        targetId: m.moduleId,
      });
    }
    for (const s of m.submodules) {
      if (
        s.submoduleId.toLowerCase().includes(q) ||
        s.name.toLowerCase().includes(q) ||
        s.description.toLowerCase().includes(q)
      ) {
        hits.push({
          id: `sub-${s.submoduleId}`,
          kind: 'Submodul',
          title: `${s.submoduleId} · ${s.name}`,
          subtitle: `Induk ${m.moduleId} · ${s.status}`,
          targetSection: 'explorer',
          targetId: `${m.moduleId}::${s.submoduleId}`,
        });
      }
    }
  }

  for (const wf of snapshot.workflows) {
    if (
      wf.workflowId.toLowerCase().includes(q) ||
      wf.title.toLowerCase().includes(q) ||
      wf.summary.toLowerCase().includes(q)
    ) {
      hits.push({
        id: `wf-${wf.workflowId}`,
        kind: 'Workflow',
        title: `${wf.workflowId} · ${wf.title}`,
        subtitle: `${wf.steps.length} langkah · ${wf.category}`,
        targetSection: 'workflows',
        targetId: wf.workflowId,
      });
    }
  }

  for (const api of snapshot.apis) {
    if (api.fullPath.toLowerCase().includes(q) || api.sourceFile.toLowerCase().includes(q)) {
      hits.push({
        id: `api-${api.apiId}`,
        kind: 'API',
        title: api.apiId,
        subtitle: `${api.moduleId} · ${api.authMode} · ${api.sourceFile}`,
        targetSection: 'apis',
        targetId: api.apiId,
      });
    }
  }

  for (const tbl of snapshot.tables) {
    if (tbl.tableName.toLowerCase().includes(q) || (tbl.moduleOwnerId ?? '').toLowerCase().includes(q)) {
      hits.push({
        id: `tbl-${tbl.tableName}`,
        kind: 'Tabel DB',
        title: tbl.tableName,
        subtitle: `${tbl.columns.length} kolom · Owner ${tbl.moduleOwnerId ?? 'Unassigned'}`,
        targetSection: 'database',
        targetId: tbl.tableName,
      });
    }
  }

  for (const mdl of snapshot.models) {
    if (mdl.modelId.toLowerCase().includes(q) || mdl.name.toLowerCase().includes(q) || mdl.formula.toLowerCase().includes(q)) {
      hits.push({
        id: `mdl-${mdl.modelId}`,
        kind: 'Model',
        title: `${mdl.modelId} · ${mdl.name}`,
        subtitle: `${mdl.category} · ${mdl.verificationStatus}`,
        targetSection: 'models',
        targetId: mdl.modelId,
      });
    }
  }

  for (const doc of snapshot.docs) {
    if (doc.fileName.toLowerCase().includes(q) || doc.title.toLowerCase().includes(q)) {
      hits.push({
        id: `doc-${doc.docId}`,
        kind: 'Dokumen',
        title: doc.fileName,
        subtitle: `${doc.title} (${doc.lineCount} baris)`,
        targetSection: 'documentation',
        targetId: doc.docId,
      });
    }
  }

  return hits.slice(0, 28);
}
