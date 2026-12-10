import { Router } from 'express';
import { z } from 'zod';
import { db } from '../../db/index.ts';
import { auditLogs } from '../../db/schema.ts';
import { requireAuth, type AuthRequest } from '../../middleware/auth.ts';
import {
  buildSystemAtlasSnapshot,
  computeChangeImpact,
  renderSystemAtlasMarkdown,
} from '../services/systemAtlasDiscovery.ts';

export const systemAtlasRouter = Router();

systemAtlasRouter.get('/snapshot', requireAuth, async (_req: AuthRequest, res) => {
  try {
    const snapshot = await buildSystemAtlasSnapshot();
    res.json(snapshot);
  } catch (err) {
    console.error('GET /api/system-atlas/snapshot error:', err);
    res.status(500).json({ error: 'ATLAS_SNAPSHOT_ERROR', message: 'Gagal memuat snapshot System Atlas.' });
  }
});

systemAtlasRouter.post('/sync', requireAuth, async (_req: AuthRequest, res) => {
  try {
    const snapshot = await buildSystemAtlasSnapshot({ forceRefresh: true });
    res.json({ syncedAt: snapshot.generatedAt, durationMs: snapshot.reconciliationDurationMs, snapshot });
  } catch (err) {
    console.error('POST /api/system-atlas/sync error:', err);
    res.status(500).json({ error: 'ATLAS_SYNC_ERROR', message: 'Gagal menyinkronkan ulang System Atlas.' });
  }
});

systemAtlasRouter.get('/overview', requireAuth, async (_req: AuthRequest, res) => {
  try {
    const snapshot = await buildSystemAtlasSnapshot();
    res.json({
      generatedAt: snapshot.generatedAt,
      runtimeEnvironment: snapshot.runtimeEnvironment,
      metrics: snapshot.metrics,
      alerts: snapshot.alerts,
    });
  } catch (err) {
    console.error('GET /api/system-atlas/overview error:', err);
    res.status(500).json({ error: 'ATLAS_OVERVIEW_ERROR', message: 'Gagal memuat ringkasan System Atlas.' });
  }
});

systemAtlasRouter.get('/modules', requireAuth, async (_req: AuthRequest, res) => {
  try {
    const snapshot = await buildSystemAtlasSnapshot();
    res.json({ modules: snapshot.modules });
  } catch (err) {
    console.error('GET /api/system-atlas/modules error:', err);
    res.status(500).json({ error: 'ATLAS_MODULES_ERROR', message: 'Gagal memuat daftar modul System Atlas.' });
  }
});

systemAtlasRouter.get('/modules/:moduleId', requireAuth, async (req: AuthRequest, res) => {
  try {
    const snapshot = await buildSystemAtlasSnapshot();
    const moduleId = String(req.params.moduleId || '').trim();
    const mod = snapshot.modules.find((m) => m.moduleId === moduleId);
    if (!mod) {
      return res.status(404).json({ error: 'NOT_FOUND', message: `Modul ${moduleId} tidak ditemukan di katalog.` });
    }
    const impact = computeChangeImpact(moduleId, snapshot);
    return res.json({ module: mod, impact });
  } catch (err) {
    console.error('GET /api/system-atlas/modules/:moduleId error:', err);
    return res.status(500).json({ error: 'ATLAS_MODULE_DETAIL_ERROR', message: 'Gagal memuat detail modul System Atlas.' });
  }
});

systemAtlasRouter.get('/dependencies/impact/:componentId', requireAuth, async (req: AuthRequest, res) => {
  try {
    const snapshot = await buildSystemAtlasSnapshot();
    const componentId = decodeURIComponent(String(req.params.componentId || '').trim());
    if (!componentId) {
      return res.status(400).json({ error: 'VALIDATION_ERROR', message: 'ID komponen diperlukan.' });
    }
    const impact = computeChangeImpact(componentId, snapshot);
    return res.json(impact);
  } catch (err) {
    console.error('GET /api/system-atlas/dependencies/impact/:componentId error:', err);
    return res.status(500).json({ error: 'ATLAS_IMPACT_ERROR', message: 'Gagal menghitung analisis dampak perubahan.' });
  }
});

const annotationSchema = z.object({
  entityId: z.string().trim().min(2).max(120),
  action: z.enum(['REVIEW_NOTE', 'RISK_FLAG', 'VERIFICATION_NOTE']).default('REVIEW_NOTE'),
  note: z.string().trim().min(3).max(1200),
});

systemAtlasRouter.post('/annotations', requireAuth, async (req: AuthRequest, res) => {
  const parsed = annotationSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    return res.status(400).json({ error: 'VALIDATION_ERROR', message: 'Isi catatan anotasi minimal 3 karakter dan maksimal 1200 karakter.' });
  }
  try {
    const actor = req.dbUser?.displayName || req.dbUser?.email || 'Operator';
    const userId = req.dbUser?.id ?? null;
    const isUuid = typeof userId === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(userId);
    const [inserted] = await db
      .insert(auditLogs)
      .values({
        userId: isUuid ? userId : null,
        action: `ATLAS_${parsed.data.action}`,
        entityType: 'SYSTEM_ATLAS',
        entityId: parsed.data.entityId,
        metadata: {
          note: parsed.data.note,
          actor,
        },
      })
      .returning();

    const refreshed = await buildSystemAtlasSnapshot({ forceRefresh: true });
    return res.status(201).json({
      annotation: {
        id: String(inserted?.id ?? Date.now()),
        entityId: parsed.data.entityId,
        action: `ATLAS_${parsed.data.action}`,
        note: parsed.data.note,
        actor,
        createdAt: new Date().toISOString(),
      },
      annotations: refreshed.annotations,
    });
  } catch (err) {
    console.error('POST /api/system-atlas/annotations error:', err);
    return res.status(500).json({ error: 'ATLAS_ANNOTATION_ERROR', message: 'Gagal menyimpan anotasi operator.' });
  }
});

systemAtlasRouter.get('/export', requireAuth, async (req: AuthRequest, res) => {
  try {
    const snapshot = await buildSystemAtlasSnapshot();
    const format = String(req.query.format || 'json').toLowerCase();
    const dateTag = new Date().toISOString().slice(0, 10);

    if (format === 'md' || format === 'markdown') {
      const md = renderSystemAtlasMarkdown(snapshot);
      res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="WealthRio_System_Atlas_${dateTag}.md"`);
      return res.send(md);
    }

    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="WealthRio_System_Atlas_${dateTag}.json"`);
    return res.send(JSON.stringify(snapshot, null, 2));
  } catch (err) {
    console.error('GET /api/system-atlas/export error:', err);
    return res.status(500).json({ error: 'ATLAS_EXPORT_ERROR', message: 'Gagal mengekspor System Atlas.' });
  }
});
