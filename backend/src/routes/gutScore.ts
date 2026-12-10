import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { GutScore } from '../models/Intelligence.js';
import { SCORING_VERSION, WEIGHTS, calculateGutScore } from '../services/gutScore.js';
import { asyncHandler, ok } from '../utils/http.js';

export function gutScoreRoutes() {
  const r = Router();
  r.use(requireAuth);

  r.post('/calculate', asyncHandler(async (req, res) => {
    ok(res, 'Gut score calculated', await calculateGutScore(req.userId!), 201);
  }));

  r.get('/latest', asyncHandler(async (req, res) => {
    const latest = await GutScore.findOne({ userId: req.userId }).sort({ calculationDate: -1 }).lean();
    ok(res, latest ? 'Latest gut score loaded' : 'No gut score yet', { latest, scoringVersion: SCORING_VERSION, weights: WEIGHTS });
  }));

  r.get('/history', asyncHandler(async (req, res) => {
    const limit = Math.min(Number(req.query.limit) || 60, 365);
    const items = await GutScore.find({ userId: req.userId }).sort({ calculationDate: -1 }).limit(limit).lean();
    ok(res, 'Gut score history loaded', items.reverse());
  }));

  return r;
}
