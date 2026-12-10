import mongoose from 'mongoose';
import { ApiError } from './http.js';

export function parseObjectId(value: unknown, label = 'id'): mongoose.Types.ObjectId {
  if (typeof value !== 'string' || !mongoose.isValidObjectId(value) || value.length !== 24) {
    throw new ApiError(400, 'INVALID_ID', `Invalid ${label}`);
  }
  return new mongoose.Types.ObjectId(value);
}
