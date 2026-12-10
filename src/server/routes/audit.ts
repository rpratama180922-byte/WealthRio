import { Router } from 'express';
import { z } from 'zod';
import { requireAuth, type AuthRequest } from '../../middleware/auth.ts';
import {
  controlAuditRun,
  getAuditHistoryWithDiff,
  getAuditRunDetail,
  renderAuditCsvReport,
  renderAuditHtmlReport,
  startAuditRun,
  updateFindingRemediation,
} from '../audit/auditCoordinator.ts';
import { detectStackAndRepo } from '../audit/repoIntelligence.ts';
import { AUDIT_MODULE_CATALOG, type AuditModuleKey } from '../audit/types.ts';

export const auditRouter = Router();

auditRouter.get('/discovery', requireAuth, async (_req: AuthRequest, res) => {
  try {
    const discovery = await detectStackAndRepo(process.cwd());
    res.json({
      modules: AUDIT_MODULE_CATALOG,
      ...discovery,
    });
  } catch (err) {
    console.error('GET /api/audit/discovery error:', err);
    res.status(500).json({ error: 'DISCOVERY_ERROR', message: 'Gagal memindai struktur repository.' });
  }
});

auditRouter.get('/runs', requireAuth, async (req: AuthRequest, res) => {
  try {
    const runs = await getAuditHistoryWithDiff(req.dbUser!.id);
    res.json({ runs });
  } catch (err) {
    console.error('GET /api/audit/runs error:', err);
    res.status(500).json({ error: 'HISTORY_ERROR', message: 'Gagal memuat riwayat audit.' });
  }
});

const startRunSchema = z.object({
  environment: z.enum(['LOCAL_DEV', 'AI_STUDIO_PREVIEW', 'STAGING', 'PRODUCTION_READ_ONLY']).optional().default('LOCAL_DEV'),
  selectedModules: z.array(z.string()).optional(),
});

auditRouter.post('/runs', requireAuth, async (req: AuthRequest, res) => {
  const parsed = startRunSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    return res.status(400).json({ error: 'VALIDATION_ERROR', message: 'Parameter eksekusi audit tidak valid.' });
  }
  try {
    const rawWs = req.headers['x-workspace-user'];
    const wsHeader = (Array.isArray(rawWs) ? rawWs[0] : rawWs)?.trim() || 'uwsae_default';
    const result = await startAuditRun({
      userId: req.dbUser!.id,
      environment: parsed.data.environment,
      selectedModules: parsed.data.selectedModules as AuditModuleKey[] | undefined,
      workspaceUserIdHeader: wsHeader,
    });
    res.status(202).json(result);
  } catch (err) {
    console.error('POST /api/audit/runs error:', err);
    res.status(500).json({ error: 'START_AUDIT_ERROR', message: 'Gagal memulai eksekusi audit.' });
  }
});

const controlSchema = z.object({
  action: z.enum(['PAUSE', 'RESUME', 'STOP', 'RERUN_FAILED']),
});

auditRouter.post('/runs/:id/control', requireAuth, async (req: AuthRequest, res) => {
  const parsed = controlSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    return res.status(400).json({ error: 'VALIDATION_ERROR', message: 'Aksi kontrol audit tidak valid.' });
  }
  try {
    const rawWs = req.headers['x-workspace-user'];
    const wsHeader = (Array.isArray(rawWs) ? rawWs[0] : rawWs)?.trim() || 'uwsae_default';
    const out = await controlAuditRun(
      String(req.params.id),
      req.dbUser!.id,
      parsed.data.action,
      wsHeader
    );
    if (!out.ok && out.status === 'NOT_FOUND') {
      return res.status(404).json({ error: 'NOT_FOUND', message: out.message });
    }
    res.json(out);
  } catch (err) {
    console.error('POST /api/audit/runs/:id/control error:', err);
    res.status(500).json({ error: 'CONTROL_ERROR', message: 'Gagal mengontrol eksekusi audit.' });
  }
});

auditRouter.get('/runs/:id', requireAuth, async (req: AuthRequest, res) => {
  try {
    const detail = await getAuditRunDetail(String(req.params.id), req.dbUser!.id);
    if (!detail) {
      return res.status(404).json({ error: 'NOT_FOUND', message: 'Detail sesi audit tidak ditemukan.' });
    }
    res.json(detail);
  } catch (err) {
    console.error('GET /api/audit/runs/:id error:', err);
    res.status(500).json({ error: 'AUDIT_DETAIL_ERROR', message: 'Gagal memuat detail hasil audit.' });
  }
});

const patchFindingSchema = z.object({
  remediationStatus: z.enum(['OPEN', 'RESOLVED', 'ACCEPTED_RISK']),
});

auditRouter.patch('/findings/:id', requireAuth, async (req: AuthRequest, res) => {
  const parsed = patchFindingSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    return res.status(400).json({ error: 'VALIDATION_ERROR', message: 'Status remediasi tidak valid.' });
  }
  try {
    const updated = await updateFindingRemediation(
      String(req.params.id),
      req.dbUser!.id,
      parsed.data.remediationStatus
    );
    if (!updated) {
      return res.status(404).json({ error: 'NOT_FOUND', message: 'Temuan audit tidak ditemukan.' });
    }
    res.json({ finding: updated });
  } catch (err) {
    console.error('PATCH /api/audit/findings/:id error:', err);
    res.status(500).json({ error: 'UPDATE_FINDING_ERROR', message: 'Gagal memperbarui status temuan.' });
  }
});

auditRouter.get('/runs/:id/export', requireAuth, async (req: AuthRequest, res) => {
  try {
    const detail = await getAuditRunDetail(String(req.params.id), req.dbUser!.id);
    if (!detail) {
      return res.status(404).json({ error: 'NOT_FOUND', message: 'Sesi audit tidak ditemukan.' });
    }
    const format = String(req.query.format || 'json').toLowerCase();
    const dateTag = new Date().toISOString().slice(0, 10);

    if (format === 'html') {
      const html = renderAuditHtmlReport(detail);
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="UWSAE_Audit_Report_${dateTag}.html"`);
      return res.send(html);
    }
    if (format === 'csv') {
      const csv = renderAuditCsvReport(detail);
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="UWSAE_Audit_Findings_${dateTag}.csv"`);
      return res.send(csv);
    }

    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="UWSAE_Audit_Report_${dateTag}.json"`);
    return res.send(JSON.stringify(detail, null, 2));
  } catch (err) {
    console.error('GET /api/audit/runs/:id/export error:', err);
    res.status(500).json({ error: 'EXPORT_ERROR', message: 'Gagal mengekspor laporan audit.' });
  }
});
