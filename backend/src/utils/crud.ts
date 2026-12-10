import type { RequestHandler } from 'express';
import type { Model } from 'mongoose';
import { z, type ZodTypeAny } from 'zod';
import { ApiError, asyncHandler, ok } from './http.js';
import { parseObjectId } from './objectId.js';

export interface CrudOptions {
  model: Model<any>;
  label: string; // used in messages, e.g. "Meal"
  createSchema: ZodTypeAny;
  updateSchema: ZodTypeAny;
  dateField: string; // used for date filtering and default sort
  filterFields?: string[]; // equality filters allowed from the query string
  searchField?: string; // text search on this field (case-insensitive, escaped)
  // Runs before create/update. Use it for derived fields and cross-record checks.
  prepare?: (data: any, userId: string, existing?: any) => Promise<any> | any;
  afterWrite?: (userId: string) => Promise<void> | void;
  afterDelete?: (id: string, userId: string) => Promise<void> | void;
}

const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const listQuery = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  sort: z.enum(['asc', 'desc']).default('desc'),
  from: z.string().optional(),
  to: z.string().optional(),
  q: z.string().max(80).optional(),
});

function parseDate(v: string | undefined, label: string) {
  if (!v) return undefined;
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) throw new ApiError(400, 'VALIDATION_ERROR', `Invalid ${label} date`);
  return d;
}

// Every query below is scoped by userId. That is how users are kept from reading each other's records.
export function makeCrud(opts: CrudOptions) {
  const { model, label, dateField } = opts;

  const list: RequestHandler = asyncHandler(async (req, res) => {
    const q = listQuery.parse(req.query);
    const filter: Record<string, any> = { userId: req.userId };

    const from = parseDate(q.from, 'from');
    const to = parseDate(q.to, 'to');
    if (from || to) filter[dateField] = { ...(from && { $gte: from }), ...(to && { $lte: to }) };

    for (const field of opts.filterFields ?? []) {
      const v = req.query[field];
      if (typeof v === 'string' && v) filter[field] = /^\d+$/.test(v) ? Number(v) : v;
    }
    if (q.q && opts.searchField) filter[opts.searchField] = { $regex: escapeRegex(q.q), $options: 'i' };

    const [items, total] = await Promise.all([
      model
        .find(filter)
        .sort({ [dateField]: q.sort === 'asc' ? 1 : -1, _id: -1 })
        .skip((q.page - 1) * q.limit)
        .limit(q.limit)
        .lean(),
      model.countDocuments(filter),
    ]);
    ok(res, `${label} records loaded`, items, 200, {
      pagination: { page: q.page, limit: q.limit, total, pages: Math.max(1, Math.ceil(total / q.limit)) },
    });
  });

  const getOne: RequestHandler = asyncHandler(async (req, res) => {
    const doc = await model.findOne({ _id: parseObjectId(req.params.id), userId: req.userId }).lean();
    if (!doc) throw new ApiError(404, 'NOT_FOUND', `${label} not found`);
    ok(res, `${label} loaded`, doc);
  });

  const create: RequestHandler = asyncHandler(async (req, res) => {
    let data: any = opts.createSchema.parse(req.body);
    if (opts.prepare) data = await opts.prepare(data, req.userId!);
    const doc = await model.create({ ...data, userId: req.userId });
    await opts.afterWrite?.(req.userId!);
    ok(res, `${label} recorded`, doc, 201);
  });

  const update: RequestHandler = asyncHandler(async (req, res) => {
    const id = parseObjectId(req.params.id);
    const existing = await model.findOne({ _id: id, userId: req.userId });
    if (!existing) throw new ApiError(404, 'NOT_FOUND', `${label} not found`);
    let data: any = opts.updateSchema.parse(req.body);
    if (!Object.keys(data).length) throw new ApiError(400, 'VALIDATION_ERROR', 'Nothing to update');
    if (opts.prepare) data = await opts.prepare(data, req.userId!, existing.toObject());
    await model.updateOne({ _id: id, userId: req.userId }, { $set: data }, { runValidators: true });
    const doc = await model.findOne({ _id: id, userId: req.userId }).lean();
    await opts.afterWrite?.(req.userId!);
    ok(res, `${label} updated`, doc);
  });

  const remove: RequestHandler = asyncHandler(async (req, res) => {
    const result = await model.deleteOne({ _id: parseObjectId(req.params.id), userId: req.userId });
    if (!result.deletedCount) throw new ApiError(404, 'NOT_FOUND', `${label} not found`);
    await opts.afterDelete?.(req.params.id, req.userId!);
    await opts.afterWrite?.(req.userId!);
    ok(res, `${label} deleted`);
  });

  return { list, getOne, create, update, remove };
}

export type Crud = ReturnType<typeof makeCrud>;
