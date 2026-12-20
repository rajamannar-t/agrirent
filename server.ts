import express from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { createServer as createViteServer } from 'vite';
import { AP_LOCATION_HUBS, DISTRICT_OPTIONS } from './src/shared/locations';
import { ENV } from './src/server/config/env';
import { errorHandler, securityHeaders } from './src/server/middleware/errorHandler';
import { AGRISYNC_OPENAPI_SPEC } from './src/server/openapi';
import { loadStore } from './src/server/store';
import { authRoutes } from './src/server/routes/authRoutes';
import { machineRoutes } from './src/server/routes/machineRoutes';
import { bookingRoutes } from './src/server/routes/bookingRoutes';
import { transportRoutes, vehicleRoutes } from './src/server/routes/transportRoutes';
import { adminRoutes, reviewRoutes } from './src/server/routes/adminRoutes';

async function bootstrap() {
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use(securityHeaders);
  app.use(express.json({ limit: '1mb' }));

  // Ensure persistence store is initialized
  loadStore();

  // System health & public metadata
  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      routingProvider: ENV.ORS_API_KEY ? 'openrouteservice' : 'road_estimate',
      timestamp: new Date().toISOString(),
    });
  });

  app.get('/api/locations', (_req, res) => {
    res.json({
      districts: DISTRICT_OPTIONS,
      hubs: AP_LOCATION_HUBS,
      routingProvider: ENV.ORS_API_KEY ? 'openrouteservice' : 'road_estimate',
    });
  });

  app.get('/api/docs/openapi', (_req, res) => {
    res.json(AGRISYNC_OPENAPI_SPEC);
  });

  // Domain route modules
  app.use('/api/auth', authRoutes);
  app.use('/api/machines', machineRoutes);
  app.use('/api/bookings', bookingRoutes);
  app.use('/api/vehicles', vehicleRoutes);
  app.use('/api/transport', transportRoutes);
  app.use('/api/reviews', reviewRoutes);
  app.use('/api/admin', adminRoutes);

  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API route not found.' });
  });

  app.use(errorHandler);

  // Serve built assets in production or mount Vite middleware in development
  const isProd = ENV.IS_PROD && fs.existsSync(path.resolve('dist/index.html'));
  if (isProd) {
    const distDir = path.resolve('dist');
    app.use(express.static(distDir));
    app.use('/src/assets', express.static(path.resolve('src/assets')));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(ENV.PORT, '0.0.0.0', () => {
    console.log(`AgriSync server listening on http://localhost:${ENV.PORT}`);
  });
}

bootstrap().catch((err) => {
  console.error('Failed to start AgriSync server:', err);
  process.exit(1);
});
