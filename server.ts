import 'dotenv/config';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import cors from 'cors';
import { rateLimiter } from './src/middleware/auth.ts';
import { publicRouter } from './src/routes/public.ts';
import { authRouter } from './src/routes/auth.ts';
import { academicRouter } from './src/routes/academic.ts';
import { examsRouter } from './src/routes/examinations.ts';
import { resultsRouter } from './src/routes/results.ts';
import { analyticsRouter } from './src/routes/analytics.ts';
import { runtimeTelemetry, systemRouter } from './src/routes/system.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const app = express();
  const port = Number(process.env.PORT) || 3000;

  app.use(cors());
  app.use(express.json({ limit: '10mb' }));
  app.use(rateLimiter(300, 60_000));

  app.use((_req, res, next) => {
    runtimeTelemetry.totalRequests += 1;
    res.on('finish', () => {
      if (res.statusCode >= 500) {
        runtimeTelemetry.errorResponses += 1;
      }
    });
    next();
  });

  app.get('/health', (_req, res) => {
    res.json({ status: 'healthy', service: 'cloudcampus-api' });
  });

  app.use('/api/v1/public', publicRouter);
  app.use('/api/v1/auth', authRouter);
  app.use('/api/v1/academic', academicRouter);
  app.use('/api/v1/exams', examsRouter);
  app.use('/api/v1/results', resultsRouter);
  app.use('/api/v1/analytics', analyticsRouter);
  app.use('/api/v1/system', systemRouter);

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      root: path.resolve(__dirname, 'frontend'),
      configFile: path.resolve(__dirname, 'frontend/vite.config.ts'),
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'frontend/dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`CloudCampus server running at http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start CloudCampus server:', err);
  process.exit(1);
});
