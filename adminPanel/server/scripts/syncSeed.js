/**
 * Regenerates server/seed/defaultContent.json from the landing page's bundled defaults.
 * The seed is only used to create the database document on first run and for "Reset to defaults".
 */
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { ROOT } from '../config.js';

const source = path.resolve(ROOT, '..', 'landingPage', 'src', 'content', 'defaultContent.js');
const target = path.join(ROOT, 'server', 'seed', 'defaultContent.json');

const { defaultContent } = await import(pathToFileURL(source).href);
fs.mkdirSync(path.dirname(target), { recursive: true });
fs.writeFileSync(target, JSON.stringify(defaultContent, null, 2) + '\n');
console.log(`Wrote ${path.relative(ROOT, target)} (${defaultContent.events.length} events, ${defaultContent.areas.length} locations)`);
process.exit(0);
