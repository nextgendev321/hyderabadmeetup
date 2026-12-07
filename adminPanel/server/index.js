/** Local / long-running server: `npm start` or `npm run dev:api`. On Vercel, ../api/index.js is used instead. */
import { config } from './config.js';
import { app, whenReady } from './app.js';

await whenReady(); // connect and convert the content document before taking requests
const server = app.listen(config.port, () => {
  console.log(`[api] http://localhost:${config.port}  (landing origins allowed: ${config.corsOrigins.join(', ')})`);
  if (config.jwtSecretIsEphemeral) console.log('[api] JWT_SECRET not set — admin sessions reset when the server restarts.');
});
server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.error(
      `[api] Port ${config.port} is already in use — the admin API is probably already running in another terminal.\n` +
        `      Stop that one first, or set PORT=<another port> in adminPanel/.env.`,
    );
  } else {
    console.error('[api] Server error:', err);
  }
  process.exit(1);
});
