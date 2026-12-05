import { HttpError } from './HttpError.js';

export function readFields(body, allowedFields) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new HttpError(400, 'Expected a JSON object.');
  }

  const entries = Object.entries(body);
  if (entries.length === 0) {
    throw new HttpError(400, 'Provide at least one field.');
  }

  for (const [field, value] of entries) {
    if (!allowedFields.includes(field)) {
      throw new HttpError(400, 'Request contains a field that cannot be set here.');
    }
    if (typeof value !== 'string') {
      throw new HttpError(400, `${field} must be a string.`);
    }
  }

  return Object.fromEntries(entries);
}
