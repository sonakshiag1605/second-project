import 'dotenv/config';
import express from 'express';
import path from 'path';
import fs from 'fs';
import { createServer as createViteServer } from 'vite';
import { initSchema, seedIfEmpty, db } from './server/db';
import { apiRouter } from './server/routes';

const PORT = 3000;

async function startServer() {
  initSchema();
  seedIfEmpty();

  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '5mb' }));

  // Serve public assets (real downloaded event photos & uploaded images)
  app.use('/images', express.static(path.resolve(process.cwd(), 'public/images')));
  app.use('/uploads', express.static(path.resolve(process.cwd(), 'public/uploads')));

  // Mount API routes
  app.use('/api', apiRouter);

  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });

    // Dynamic OG meta tags for public event share URLs (/e/:slug)
    app.get('/e/:slug', async (req, res, next) => {
      try {
        const htmlPath = path.resolve(process.cwd(), 'index.html');
        let html = fs.readFileSync(htmlPath, 'utf-8');
        const ev = db
          .prepare(`SELECT title, description, cover_image FROM events WHERE slug = ? AND status = 'approved'`)
          .get(req.params.slug) as { title: string; description: string; cover_image: string } | undefined;

        if (ev) {
          const safeTitle = `${ev.title} — Event Hive (GLA University)`.replace(/"/g, '&quot;');
          const safeDesc = ev.description.slice(0, 150).replace(/"/g, '&quot;');
          html = html
            .replace(/<title>.*?<\/title>/, `<title>${safeTitle}</title>`)
            .replace(/property="og:title" content=".*?"/, `property="og:title" content="${safeTitle}"`)
            .replace(/property="og:description" content=".*?"/, `property="og:description" content="${safeDesc}"`)
            .replace(
              /<meta name="twitter:card"/,
              `<meta property="og:image" content="${ev.cover_image}" />\n    <meta name="twitter:card"`
            );
        }
        const transformed = await vite.transformIndexHtml(req.originalUrl, html);
        res.status(200).set({ 'Content-Type': 'text/html' }).end(transformed);
      } catch (e) {
        next(e);
      }
    });

    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Event Hive server running at http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Event Hive server:', err);
  process.exit(1);
});
