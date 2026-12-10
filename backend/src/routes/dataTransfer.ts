import { Router } from 'express';
import multer from 'multer';
import { extname } from 'node:path';
import { requireAuth } from '../middleware/auth.js';
import { CustomFood } from '../models/CustomFood.js';
import { Challenge, GutScore, Prediction, Report, UserInsight } from '../models/Intelligence.js';
import { CravingLog, HydrationLog, Meal, MoodLog, SleepLog, StoolLog, Symptom } from '../models/Tracking.js';
import { User } from '../models/User.js';
import { IMPORT_KINDS, MAX_IMPORT_BYTES, parseImport, readCsvText, templateCsv, type ImportKind } from '../services/csvImport.js';
import { scheduleGutScoreRefresh } from '../services/gutScore.js';
import { ApiError, asyncHandler, ok } from '../utils/http.js';
import { publicUser } from './auth.js';

const ALLOWED_TYPES = ['text/csv', 'application/csv', 'text/plain', 'application/vnd.ms-excel'];

// Files are kept in memory only long enough to be read. Nothing uploaded is written to disk.
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_IMPORT_BYTES, files: 1, fields: 5, parts: 6 },
  fileFilter: (_req, file, cb) => {
    if (extname(file.originalname).toLowerCase() !== '.csv') return cb(new ApiError(400, 'VALIDATION_ERROR', 'Only .csv files can be imported'));
    if (!ALLOWED_TYPES.includes(file.mimetype)) return cb(new ApiError(400, 'VALIDATION_ERROR', 'The file does not look like a CSV file'));
    cb(null, true);
  },
}).single('file');

const isKind = (k: unknown): k is ImportKind => typeof k === 'string' && Object.hasOwn(IMPORT_KINDS, k);

export function dataTransferRoutes() {
  const r = Router();
  r.use(requireAuth);

  r.get('/import/kinds', (_req, res) => {
    ok(res, 'Import formats loaded', Object.entries(IMPORT_KINDS).map(([kind, s]) => ({ kind, label: s.label, header: s.header })));
  });

  r.get('/import/template/:kind', (req, res) => {
    const { kind } = req.params;
    if (!isKind(kind)) throw new ApiError(404, 'NOT_FOUND', 'Unknown import type');
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="gutgenome-${kind}-template.csv"`);
    res.send(templateCsv(kind));
  });

  r.post('/import/:kind', (req, res, next) => {
    upload(req, res, (err: unknown) => {
      if (!err) return next();
      if (err instanceof multer.MulterError) {
        const message = err.code === 'LIMIT_FILE_SIZE' ? `The file is larger than ${MAX_IMPORT_BYTES / 1024} KB` : err.code === 'LIMIT_UNEXPECTED_FILE' ? 'Send one file in a field called "file"' : 'The upload could not be read';
        return next(new ApiError(err.code === 'LIMIT_FILE_SIZE' ? 413 : 400, 'VALIDATION_ERROR', message));
      }
      next(err);
    });
  }, asyncHandler(async (req, res) => {
    const { kind } = req.params;
    if (!isKind(kind)) throw new ApiError(404, 'NOT_FOUND', 'Unknown import type');
    if (!req.file) throw new ApiError(400, 'VALIDATION_ERROR', 'Choose a CSV file to import');
    const read = readCsvText(req.file.buffer);
    if ('error' in read) throw new ApiError(400, 'VALIDATION_ERROR', read.error!);
    const { errors, docs } = parseImport(kind, read.text!);
    if (errors.length) {
      throw new ApiError(400, 'VALIDATION_ERROR', `${errors.length} row${errors.length === 1 ? '' : 's'} need fixing. Nothing was imported.`, errors.slice(0, 25));
    }
    const model = IMPORT_KINDS[kind].model as any;
    await model.insertMany(docs.map((d) => ({ ...d, userId: req.userId })));
    await scheduleGutScoreRefresh(req.userId!);
    ok(res, `${docs.length} ${IMPORT_KINDS[kind].label.toLowerCase()} record${docs.length === 1 ? '' : 's'} imported`, { imported: docs.length }, 201);
  }));

  // Everything the user has stored, in one JSON file they can keep or take elsewhere.
  r.get('/export/all', asyncHandler(async (req, res) => {
    const userId = req.userId;
    const strip = ({ userId: _u, __v, ...rest }: any) => rest;
    const [user, ...lists] = await Promise.all([
      User.findById(userId).lean(),
      ...[Meal, Symptom, HydrationLog, SleepLog, MoodLog, StoolLog, CravingLog, CustomFood, GutScore, Prediction, UserInsight, Challenge].map((m: any) => m.find({ userId }).lean()),
      Report.find({ userId }).select('-fileData').lean(),
    ]);
    if (!user) throw new ApiError(404, 'NOT_FOUND', 'Account not found');
    const names = ['meals', 'symptoms', 'water', 'sleep', 'mood', 'stool', 'cravings', 'savedFoods', 'gutScores', 'predictions', 'insights', 'challenges', 'reports'];
    const body = {
      exportedAt: new Date().toISOString(),
      format: 'gutgenome-export-1',
      account: publicUser(user),
      ...Object.fromEntries(names.map((n, i) => [n, (lists[i] as any[]).map(strip)])),
    };
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="gutgenome-export-${new Date().toISOString().slice(0, 10)}.json"`);
    res.send(JSON.stringify(body, null, 2));
  }));

  return r;
}
