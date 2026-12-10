import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildMasterModuleCatalog } from './systemAtlasCatalog.ts';
import {
  ARCHITECTURE_EDGES,
  ARCHITECTURE_LAYERS,
  ARCHITECTURE_NODES,
  ARCHITECTURE_VIEWS,
  BACKGROUND_JOBS_CATALOG,
  DATA_FLOW_CATALOG,
  EVENT_BUS_CATALOG,
  SYSTEM_WORKFLOWS,
} from './systemAtlasWorkflowsAndArch.ts';

const WORKSPACE_ROOT = process.cwd();

test('Master Module Catalog covers 28 modules and enforces honest status truth', () => {
  const modules = buildMasterModuleCatalog();
  assert.equal(modules.length, 28);

  const ids = new Set(modules.map((m) => m.moduleId));
  assert.equal(ids.size, 28, 'Module IDs must be unique');

  // Verify Core M01..M12 and Phase 3 P3-M01..P3-M10 exist
  for (let i = 1; i <= 12; i++) {
    assert.ok(ids.has(`M${String(i).padStart(2, '0')}`), `Missing Core module M${i}`);
  }
  for (let i = 1; i <= 10; i++) {
    assert.ok(ids.has(`P3-M${String(i).padStart(2, '0')}`), `Missing Phase 3 module P3-M${i}`);
  }

  // Verify referenced files exist on disk (no fabricated paths!)
  for (const mod of modules) {
    assert.ok(mod.name.length > 3);
    assert.ok(mod.description.length > 10);
    assert.ok(mod.submodules.length >= 1, `${mod.moduleId} must have submodules`);

    for (const file of [...mod.frontendFiles, ...mod.backendFiles, ...mod.engineFiles, ...mod.aiServiceFiles]) {
      assert.ok(fs.existsSync(path.join(WORKSPACE_ROOT, file)), `Missing referenced source file: ${file} in ${mod.moduleId}`);
    }
    for (const docFile of mod.docReferences) {
      assert.ok(fs.existsSync(path.join(WORKSPACE_ROOT, docFile)), `Missing referenced doc: ${docFile}`);
    }
    for (const testFile of mod.testReferences) {
      assert.ok(fs.existsSync(path.join(WORKSPACE_ROOT, testFile)), `Missing referenced test: ${testFile}`);
    }
  }

  // Honest PLANNED & DEGRADED markers must remain accurately flagged
  const allSubs = modules.flatMap((m) => m.submodules);
  const subMap = new Map(allSubs.map((s) => [s.submoduleId, s]));
  for (const plannedId of ['M03.04', 'M05.15', 'M05.16', 'M06.19']) {
    assert.equal(subMap.get(plannedId)?.status, 'PLANNED', `${plannedId} must honestly be PLANNED`);
  }
  assert.equal(subMap.get('M01.03')?.status, 'VERIFIED', 'Segment & Geographic Revenue Analysis M01.03 is now VERIFIED');
  assert.equal(subMap.get('M01.13')?.status, 'DEGRADED', 'Financial Copilot M01.13 must be DEGRADED');
});

test('Architecture 10 layers, 11 views, and 10 end-to-end workflows (WF-001..WF-010) are structurally valid', () => {
  assert.equal(ARCHITECTURE_LAYERS.length, 10);
  assert.equal(ARCHITECTURE_VIEWS.length, 11);
  assert.ok(ARCHITECTURE_NODES.length >= 15);
  assert.ok(ARCHITECTURE_EDGES.length >= 18);

  const nodeIds = new Set(ARCHITECTURE_NODES.map((n) => n.nodeId));
  for (const edge of ARCHITECTURE_EDGES) {
    assert.ok(nodeIds.has(edge.sourceNodeId), `Unknown source node ${edge.sourceNodeId}`);
    assert.ok(nodeIds.has(edge.targetNodeId), `Unknown target node ${edge.targetNodeId}`);
  }

  assert.equal(SYSTEM_WORKFLOWS.length, 10);
  for (let i = 1; i <= 10; i++) {
    const wfId = `WF-${String(i).padStart(3, '0')}`;
    const wf = SYSTEM_WORKFLOWS.find((w) => w.workflowId === wfId);
    assert.ok(wf, `Missing workflow ${wfId}`);
    assert.ok(wf.steps.length >= 5, `${wfId} needs >= 5 detailed steps`);
    assert.ok(wf.flowchartMermaid.includes('flowchart'), `${wfId} flowchartMermaid invalid`);
    assert.ok(wf.swimlaneMermaid.includes('sequenceDiagram'), `${wfId} swimlaneMermaid invalid`);
  }

  assert.ok(DATA_FLOW_CATALOG.length >= 4);
  assert.ok(EVENT_BUS_CATALOG.length >= 3);
  assert.ok(BACKGROUND_JOBS_CATALOG.length >= 3);
});
