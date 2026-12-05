import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { login } from '../controllers/authController.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { HttpError } from '../utils/HttpError.js';

export function createAuthRoutes() {
  const router = Router();
  const loginLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 20,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    skipSuccessfulRequests: true,
    handler: (_req, _res, next) => next(new HttpError(429, 'Too many login attempts. Try again later.')),
  });

  router.post('/login', (_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  }, loginLimiter, asyncHandler(login));
  return router;
}
