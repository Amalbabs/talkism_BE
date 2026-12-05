import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import User from '../models/User.js';
import { HttpError } from '../utils/HttpError.js';

export async function authenticate(req, res, next) {
  const authorization = req.get('Authorization') ?? '';
  const token = /^Bearer ([^\s]+)$/i.exec(authorization)?.[1];
  res.set('Cache-Control', 'no-store');
  res.set('WWW-Authenticate', 'Bearer');
  if (!token) throw new HttpError(401, 'A bearer token is required.');

  let claims;
  try {
    claims = jwt.verify(token, req.app.locals.jwtSecret, { algorithms: ['HS256'] });
  } catch {
    throw new HttpError(401, 'Invalid or expired token.');
  }
  if (!claims || !mongoose.isObjectIdOrHexString(claims.id) || !Number.isFinite(claims.exp)) {
    throw new HttpError(401, 'Invalid token.');
  }

  // Current account state controls access after a password, role, or status change.
  const user = await User.findById(claims.id).select('+sessionVersion');
  if (!user || user.status !== 'active' || user.role !== claims.role
    || (user.sessionVersion ?? null) !== claims.version) {
    throw new HttpError(401, 'Session is no longer valid.');
  }

  res.removeHeader('WWW-Authenticate');
  req.user = user;
  return next();
}

export function authorize(...roles) {
  return (req, _res, next) => {
    // Account management requires the current SuperAdmin role.
    if (!roles.includes(req.user.role)) throw new HttpError(403, 'Access denied.');
    return next();
  };
}
