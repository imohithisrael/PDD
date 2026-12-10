import { Router, type RequestHandler } from 'express';
import mongoose, { Schema } from 'mongoose';
import { z } from 'zod';
import { validateBody } from '../middleware/validate.js';
import { asyncHandler, ok } from '../utils/http.js';
import { securityEvent } from '../utils/securityLog.js';

const ContactMessage = mongoose.model(
  'ContactMessage',
  new Schema({ name: { type: String, required: true, maxlength: 80 }, email: { type: String, required: true }, message: { type: String, required: true, maxlength: 2000 } }, { timestamps: true }),
);

const schema = z.object({
  name: z.string().trim().min(1).max(80),
  email: z.string().trim().toLowerCase().email().max(254),
  message: z
    .string()
    .trim()
    .min(10)
    .max(2000)
    .refine((m) => (m.match(/https?:\/\/|www\./gi) ?? []).length <= 2, { message: 'Please include no more than two links' }),
  // Hidden field that people never see. Simple bots fill in every field, so a value here means spam.
  website: z.string().max(200).optional(),
});

export function contactRoutes(limiter: RequestHandler) {
  const r = Router();
  r.post('/', limiter, validateBody(schema), asyncHandler(async (req, res) => {
    const { website, ...message } = req.body;
    if (website) {
      // Answer exactly as for a real message, so the bot learns nothing, but keep nothing.
      securityEvent('contact.spam_dropped', { ip: req.ip });
      return ok(res, 'Message sent', {}, 201);
    }
    await ContactMessage.create(message);
    ok(res, 'Message sent', {}, 201);
  }));
  return r;
}
