import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { Report } from '../models/Intelligence.js';
import { REPORT_TITLES, buildCsv, buildPdf, collectReportData, defaultRange } from '../services/reports.js';
import { DAY_MS } from '../utils/dates.js';
import { ApiError, asyncHandler, ok } from '../utils/http.js';
import { parseObjectId } from '../utils/objectId.js';
import { reportGenerate } from '../validators/index.js';

export function reportRoutes() {
  const r = Router();
  r.use(requireAuth);

  r.post('/generate', validateBody(reportGenerate), asyncHandler(async (req, res) => {
    const { reportType, format } = req.body;
    const def = defaultRange(reportType);
    const from = req.body.from ? new Date(req.body.from) : def.from;
    const to = req.body.to ? new Date(req.body.to) : def.to;
    if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime())) throw new ApiError(400, 'VALIDATION_ERROR', 'Invalid date range');
    if (from > to) throw new ApiError(400, 'VALIDATION_ERROR', 'The start date must be before the end date');
    if (to.getTime() - from.getTime() > 366 * DAY_MS) throw new ApiError(400, 'VALIDATION_ERROR', 'Reports can cover at most one year');
    const data = await collectReportData(req.userId!, reportType, from, to);
    const report = await Report.create({
      userId: req.userId, reportType, format, dateRange: { from, to }, generatedAt: new Date(),
      metadata: { title: REPORT_TITLES[reportType], ...data.summary },
    });
    ok(res, 'Report generated', report, 201);
  }));

  r.get('/', asyncHandler(async (req, res) => {
    ok(res, 'Reports loaded', await Report.find({ userId: req.userId }).sort({ generatedAt: -1 }).limit(50).lean());
  }));

  // Preview returns the numbers that will appear in the file, so the page can show them before download.
  r.get('/:id/preview', asyncHandler(async (req, res) => {
    const report = await Report.findOne({ _id: parseObjectId(req.params.id), userId: req.userId }).lean();
    if (!report) throw new ApiError(404, 'NOT_FOUND', 'Report not found');
    const d = await collectReportData(req.userId!, report.reportType, report.dateRange!.from, report.dateRange!.to);
    ok(res, 'Report preview', { report, summary: d.summary, daily: d.daily, symptomFreq: d.symptomFreq, topFoods: d.topFoods });
  }));

  r.get('/:id/download', asyncHandler(async (req, res) => {
    const report = await Report.findOne({ _id: parseObjectId(req.params.id), userId: req.userId }).lean();
    if (!report) throw new ApiError(404, 'NOT_FOUND', 'Report not found');
    const d = await collectReportData(req.userId!, report.reportType, report.dateRange!.from, report.dateRange!.to);
    const stamp = report.generatedAt.toISOString().slice(0, 10);
    const base = `gutgenome-${report.reportType}-${stamp}`;
    if (report.format === 'csv') {
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="${base}.csv"`);
      return res.send('﻿' + buildCsv(report.reportType, d)); // BOM so Excel opens it as UTF-8
    }
    const pdf = await buildPdf(report.reportType, d, report.generatedAt);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${base}.pdf"`);
    res.send(pdf);
  }));

  r.delete('/:id', asyncHandler(async (req, res) => {
    const result = await Report.deleteOne({ _id: parseObjectId(req.params.id), userId: req.userId });
    if (!result.deletedCount) throw new ApiError(404, 'NOT_FOUND', 'Report not found');
    ok(res, 'Report deleted');
  }));

  return r;
}
