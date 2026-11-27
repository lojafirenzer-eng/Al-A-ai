import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { initDatabase } from './src/server/db.ts';
import { apiRouter } from './src/server/routes.ts';
import { securityHeaders } from './src/server/security.ts';

async function startServer() {
  initDatabase();

  const app = express();
  const PORT = Number(process.env.PORT) || 3000;
  const isProdEnv = process.env.NODE_ENV === 'production';

  if (isProdEnv && (!process.env.SESSION_SECRET || process.env.SESSION_SECRET.length < 16)) {
    console.warn(
      '[security] SESSION_SECRET ausente/curto: tokens da API legada mudam a cada reinício. Configure-o (>= 32 caracteres).'
    );
  }

  app.disable('x-powered-by');
  // Behind Vercel/Cloud Run proxies: needed for correct req.ip in rate limiting.
  app.set('trust proxy', 1);
  app.use(securityHeaders);
  app.use(express.json({ limit: '4mb' }));

  app.use('/api', apiRouter);

  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true, allowedHosts: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build not found');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`AI Creator Rewards server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
