/**
 * Vercel Function: serves /api/* in production (see vercel.json rewrite).
 *
 * Only stateless endpoints run here (health, IA, TikTok link inspection).
 * Real data lives in Supabase (Postgres) and is written by the browser under
 * RLS + guard triggers. The legacy SQLite endpoints (local demo catalog, legacy
 * auth/admin) need a persistent disk and are NOT available on Vercel.
 *
 * Relative imports use `.js` on purpose (Vercel compiles TS per file).
 */
import express from 'express';
import { publicApiRouter } from '../src/server/publicApi.js';
import { securityHeaders } from '../src/server/security.js';

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);
app.use(securityHeaders);
app.use(express.json({ limit: '4mb' })); // prints do Mansory Intelligence (limite da Vercel: 4,5 MB)

// The demo catalog stored in SQLite is not available on serverless:
// answer with an empty catalog so the UI keeps working in demo mode.
app.get(['/api/tiktok-shop/stores', '/tiktok-shop/stores'], (_req, res) => {
  res.json({ stores: [], products: [], source: 'unavailable-on-serverless' });
});

// Vercel may hand us the original path (/api/...) or the rewritten one.
app.use('/api', publicApiRouter);
app.use(publicApiRouter);

app.use((_req, res) => {
  res.status(404).json({
    error: 'Recurso indisponível neste ambiente. Os dados da plataforma são salvos no Supabase.',
  });
});

export default app;
