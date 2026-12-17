import http from 'http';
import path from 'path';
import fs from 'fs';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import { config, ensureDirectories } from './config';
import { closeDb, getDb } from './db';
import { apiRateLimiter } from './middleware/rateLimit';
import { errorHandler } from './middleware/errorHandler';
import {
  getActiveProcessCount,
  setProcessListeners,
  shutdownAllProcesses,
  startProcessResourcePoller,
} from './services/processManager';
import { startMetricsCollector, stopMetricsCollector } from './services/monitoring';
import { startHealthChecker, stopHealthChecker } from './services/healthChecker';
import {
  broadcastConsoleLog,
  broadcastProjectStatus,
  broadcastSystemMetrics,
  initWebSocketServer,
} from './services/wsServer';

import healthRouter from './routes/health';
import authRouter from './routes/auth';
import projectsRouter from './routes/projects';
import filesRouter from './routes/files';
import monitoringRouter from './routes/monitoring';
import consoleRouter from './routes/console';
import settingsRouter from './routes/settings';
import eggsRouter from './routes/eggs';
import pterodactylRouter from './routes/pterodactyl';
import { startTaskScheduler, stopTaskScheduler } from './services/scheduler';

ensureDirectories();
getDb();

const app = express();
app.set('trust proxy', 1);

app.use(
  helmet({
    contentSecurityPolicy: false,
    crossOriginEmbedderPolicy: false,
  })
);

app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin || config.corsOrigins.length === 0 || config.corsOrigins.includes(origin)) {
        callback(null, true);
      } else {
        callback(new Error('CORS origin not allowed'));
      }
    },
    credentials: true,
  })
);

app.use(cookieParser());
app.use(express.json({ limit: '5mb' }));
app.use(express.urlencoded({ extended: true, limit: '5mb' }));

// Health check bypasses rate limiter for Railway readiness probes
app.use('/api/health', healthRouter);

// API Routes
app.use('/api', apiRateLimiter);
app.use('/api/auth', authRouter);
app.use('/api/projects', projectsRouter);
app.use('/api/files', filesRouter);
app.use('/api/monitoring', monitoringRouter);
app.use('/api/console', consoleRouter);
app.use('/api/settings', settingsRouter);
app.use('/api/eggs', eggsRouter);
app.use('/api/projects', pterodactylRouter);

// Serve built frontend in production
if (fs.existsSync(config.frontendDistDir)) {
  app.use(express.static(config.frontendDistDir));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api') || req.path.startsWith('/ws')) {
      next();
      return;
    }
    res.sendFile(path.join(config.frontendDistDir, 'index.html'));
  });
}

app.use(errorHandler);

const server = http.createServer(app);
initWebSocketServer(server);

setProcessListeners(broadcastConsoleLog, broadcastProjectStatus);
startMetricsCollector(getActiveProcessCount, broadcastSystemMetrics);
startProcessResourcePoller();
startHealthChecker();
startTaskScheduler();

server.listen(config.port, config.host, () => {
  console.log('');
  console.log('  F-IaNpanel Backend Ready');
  console.log(`  Listening  : http://${config.host}:${config.port}`);
  if (config.publicUrl) {
    console.log(`  Public URL : ${config.publicUrl}`);
  }
  console.log(`  Environment: ${config.nodeEnv}`);
  console.log(`  Database   : ${config.sqlitePath}`);
  console.log('');
});

let shuttingDown = false;
async function gracefulShutdown(signal: string): Promise<void> {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`\n[F-IaNpanel] Received ${signal}. Shutting down gracefully...`);
  stopMetricsCollector();
  stopHealthChecker();
  stopTaskScheduler();
  await shutdownAllProcesses();
  server.close(() => {
    closeDb();
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10000);
}

process.on('SIGTERM', () => void gracefulShutdown('SIGTERM'));
process.on('SIGINT', () => void gracefulShutdown('SIGINT'));
