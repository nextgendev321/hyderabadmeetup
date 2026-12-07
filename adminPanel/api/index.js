/**
 * Vercel serverless function: every /api/* (and /uploads/*) request is routed here by ../vercel.json.
 * The admin panel's web pages are static files built into dist/ by `npm run build`.
 */
import { app } from '../server/app.js';

export default app;
