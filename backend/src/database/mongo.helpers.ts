import { Types } from 'mongoose';

export function isValidObjectId(id?: string | null): boolean {
  return Boolean(id && Types.ObjectId.isValid(id));
}

export function toObjectId(id: string): Types.ObjectId {
  return new Types.ObjectId(id);
}

export function strId(val: any): string {
  if (!val) return '';
  if (typeof val === 'string') return val;
  if (val instanceof Types.ObjectId) return val.toHexString();
  if (typeof val === 'object') {
    if (val.id) return String(val.id);
    if (val._id) return strId(val._id);
  }
  return String(val);
}

/**
 * Recursively converts Mongoose lean objects / ObjectIds into clean JSON objects
 * with string `id` (replacing `_id`) and stringified foreign key ObjectIds.
 */
export function normalizeDoc<T = any>(input: any): T {
  if (input === null || input === undefined) return input;
  if (input instanceof Date) return input as unknown as T;
  if (input instanceof Types.ObjectId) return input.toHexString() as unknown as T;
  if (Array.isArray(input)) return input.map((item) => normalizeDoc(item)) as unknown as T;
  if (typeof input !== 'object') return input;

  const src = typeof input.toObject === 'function' ? input.toObject() : input;
  const out: Record<string, any> = {};

  if (src._id !== undefined) {
    out.id = strId(src._id);
  }

  for (const [k, v] of Object.entries(src)) {
    if (k === '_id' || k === '__v') continue;
    out[k] = normalizeDoc(v);
  }

  return out as T;
}
