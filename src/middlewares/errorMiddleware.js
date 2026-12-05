import { HttpError } from '../utils/HttpError.js';

export function handleError(error, _req, res, next) {
  if (res.headersSent) return next(error);

  if (error instanceof HttpError) {
    return res.status(error.status).json({ error: error.message });
  }
  if (error.name === 'ValidationError') {
    return res.status(400).json({ error: 'Validation failed.', fields: Object.keys(error.errors) });
  }
  if (error.code === 11000) {
    return res.status(409).json({ error: 'Email or employee ID is already in use.' });
  }
  if (['VersionError', 'DocumentNotFoundError'].includes(error.name)) {
    return res.status(409).json({ error: 'The account changed during the request. Reload and try again.' });
  }
  if (error.type === 'entity.too.large') {
    return res.status(413).json({ error: 'Request body is too large.' });
  }
  if (error.status === 415) {
    return res.status(415).json({ error: 'Unsupported request encoding or charset.' });
  }
  if (error.status === 400 || error.name === 'CastError') {
    return res.status(400).json({ error: 'Invalid request.' });
  }

  console.error('Unhandled request error', { name: error.name, code: error.code });
  return res.status(500).json({ error: 'Internal server error.' });
}
