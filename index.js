import { once } from 'node:events';
import { createServer } from 'node:http';
import cors from 'cors';
import dotenv from 'dotenv';
import express from 'express';
import helmet from 'helmet';
import { connectDB, disconnectDB } from './src/config/db.js';
import { seedSuperAdmin } from './src/config/seedSuperAdmin.js';
import { handleError } from './src/middlewares/errorMiddleware.js';
import { createAuthRoutes } from './src/routes/authRoutes.js';
import employeeRoutes from './src/routes/employeeRoutes.js';
import { HttpError } from './src/utils/HttpError.js';

dotenv.config({ quiet: true });

function createApp({ jwtSecret, corsOrigins, trustProxy }) {
  const app = express();
  app.locals.jwtSecret = jwtSecret;
  app.disable('x-powered-by');
  app.set('trust proxy', trustProxy);

  app.use(helmet());
  app.use(cors({ origin: corsOrigins, methods: ['GET', 'POST', 'PUT', 'DELETE'], allowedHeaders: ['Authorization', 'Content-Type'] }));
  app.use(express.json({ limit: '16kb' }));

  app.use('/api/auth', createAuthRoutes());
  app.use('/api/employees', employeeRoutes);

  app.use((_req, _res, next) => next(new HttpError(404, 'Route not found.')));
  app.use(handleError);

  return app;
}

function startupConfig() {
  const port = Number(process.env.PORT || 3000);
  const mongoUri = process.env.MONGO_URI?.trim();
  const jwtSecret = process.env.JWT_SECRET;
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new HttpError(500, 'PORT must be an integer from 1 to 65535.');
  }
  if (!mongoUri) throw new HttpError(500, 'MONGO_URI is required.');
  if (!jwtSecret?.trim() || Buffer.byteLength(jwtSecret, 'utf8') < 32) {
    throw new HttpError(500, 'Set JWT_SECRET to a random secret of at least 32 bytes.');
  }

  const corsOrigins = (process.env.CORS_ORIGINS ?? 'https://talkismlive.netlify.app')
    .split(',').map((value) => value.trim()).filter(Boolean);
  const trustedProxies = (process.env.TRUST_PROXY ?? '').split(',').map((value) => value.trim()).filter(Boolean);
  return { port, mongoUri, jwtSecret, corsOrigins, trustProxy: trustedProxies.length ? trustedProxies : false };
}

async function start() {
  const config = startupConfig();
  const server = createServer(createApp(config));

  await connectDB(config.mongoUri);
  await seedSuperAdmin(process.env.SUPERADMIN_EMAIL, process.env.SUPERADMIN_PASSWORD);
  server.listen(config.port);
  await once(server, 'listening');
  console.log(`ERP API listening on port ${config.port}`);

  let stopping = false;
  async function shutdown() {
    if (stopping) return;
    stopping = true;
    const deadline = setTimeout(() => process.exit(1), 10000);
    deadline.unref();
    try {
      await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
      await disconnectDB();
    } catch {
      console.error('ERP API shutdown failed.');
      process.exitCode = 1;
    } finally {
      clearTimeout(deadline);
    }
  }

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

try {
  await start();
} catch (error) {
  if (error instanceof HttpError) {
    console.error(error.message);
  } else {
    console.error('ERP API failed to start.', { name: error.name, code: error.code });
  }
  process.exitCode = 1;
  await disconnectDB();
}
