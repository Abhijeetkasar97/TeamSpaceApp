import http from 'http';
import { createApp } from './app.js';
import { connectDatabase } from './config/db.js';
import { env } from './config/env.js';
import { initSocketServer } from './sockets/index.js';

const startServer = async () => {
  await connectDatabase();

  const app = createApp();
  const httpServer = http.createServer(app);
  initSocketServer(httpServer);

  httpServer.listen(env.port, () => {
    console.log(`[API] TeamSpace server running on http://localhost:${env.port}`);
    console.log(`[DOCS] Swagger UI available at http://localhost:${env.port}/api/docs`);
  });
};

startServer().catch((err) => {
  console.error('[FATAL] Failed to start server:', err);
  process.exit(1);
});
