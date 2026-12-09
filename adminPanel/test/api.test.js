/**
 * End-to-end tests for the admin API, against a real MongoDB but a separate, throwaway database.
 *
 *   npm test          (uses MONGO_URI/DB_URI from adminPanel/.env, database "hyderabadmeet_test", dropped afterwards)
 *
 * Covers sign-in, CSRF guard, the public content endpoint (incl. CORS), saving profiles and the home page's
 * "Profiles in focus", validation (age 18+, locations, ids, limits), version conflicts, photos, uploads,
 * history/restore, and converting an older saved document.
 */
process.env.DB_NAME = 'hyderabadmeet_test';
process.env.ADMIN_USERNAME = 'tester';
process.env.ADMIN_PASSWORD = 'test-password-123';
process.env.ADMIN_USERNAME_2 = 'Second';
process.env.ADMIN_PASSWORD_2 = 'second-password-456';
process.env.CORS_ORIGINS = 'https://site.example/'; // trailing slash on purpose
delete process.env.BLOB_READ_WRITE_TOKEN; // uploads go to the local disk in tests
delete process.env.VERCEL;

const { test, before, after } = await import('node:test');
const assert = (await import('node:assert/strict')).default;
const fs = await import('node:fs');
const path = await import('node:path');
const mongoose = (await import('mongoose')).default;
const sharp = (await import('sharp')).default;
const { config } = await import('../server/config.js');
const { app, whenReady } = await import('../server/app.js');

if (!config.dbName.endsWith('_test')) throw new Error(`refusing to run against database "${config.dbName}"`);

let server;
let base;
let cookie = '';
const uploaded = [];

async function call(method, url, { body, headers = {}, auth = true, csrf = true, raw } = {}) {
  const h = { ...headers };
  if (auth && cookie) h.Cookie = cookie;
  if (csrf) h['X-Requested-With'] = 'hm-admin';
  if (body !== undefined && !raw) h['Content-Type'] = 'application/json';
  const res = await fetch(base + url, { method, headers: h, body: raw ?? (body === undefined ? undefined : JSON.stringify(body)) });
  const text = await res.text();
  let json;
  try {
    json = JSON.parse(text);
  } catch {
    json = text;
  }
  return { status: res.status, body: json, headers: res.headers };
}

const profile = (over = {}) => ({
  slug: 'test-person',
  title: 'Test Person',
  category: 'Featured Profile',
  date: '24 Year',
  area: 'jubilee-hills',
  entry: '',
  tag: '',
  image: 'https://images.unsplash.com/photo-1?w=600',
  imageAlt: '',
  style: 'a calm evening',
  details: [],
  ...over,
});

async function content() {
  return (await call('GET', '/api/admin/content')).body;
}
async function saveProfiles(profiles, focus, version) {
  return call('PUT', '/api/admin/profiles', { body: { profiles, focus, version } });
}

before(async () => {
  await mongoose.connect(config.dbUri, { dbName: config.dbName });
  await mongoose.connection.db.dropDatabase();
  await mongoose.disconnect();
  await whenReady();
  server = app.listen(0);
  await new Promise((r) => server.once('listening', r));
  base = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  server?.close();
  await mongoose.connection.db.dropDatabase();
  await mongoose.disconnect();
  for (const f of uploaded) fs.rmSync(path.join(config.uploadsDir, f), { force: true });
});

test('health and public content work without signing in', async () => {
  assert.deepEqual((await call('GET', '/api/health', { auth: false })).body.ok, true);
  const r = await call('GET', '/api/content', { auth: false });
  assert.equal(r.status, 200);
  assert.ok(Array.isArray(r.body.profiles) && r.body.profiles.length > 0, 'fresh database starts with the code profiles');
  assert.deepEqual(r.body.focus.slugs, []);
  assert.equal(r.body.focus.heading.eyebrow, 'THE EDIT');
});

test('CORS allows the configured site (even written with a trailing slash) and nobody else', async () => {
  const ok = await call('GET', '/api/content', { auth: false, headers: { Origin: 'https://site.example' } });
  assert.equal(ok.headers.get('access-control-allow-origin'), 'https://site.example');
  const other = await call('GET', '/api/content', { auth: false, headers: { Origin: 'https://evil.example' } });
  assert.equal(other.headers.get('access-control-allow-origin'), null);
});

test('admin routes need a session; wrong passwords are refused', async () => {
  assert.equal((await call('GET', '/api/admin/content', { auth: false })).status, 401);
  assert.equal((await call('POST', '/api/admin/login', { body: { username: 'tester', password: 'nope' }, auth: false })).status, 401);
  assert.equal((await call('POST', '/api/admin/login', { body: { username: { $ne: 1 }, password: [] }, auth: false })).status, 401);
  const r = await call('POST', '/api/admin/login', { body: { username: 'tester', password: 'test-password-123' }, auth: false });
  assert.equal(r.status, 200);
  cookie = r.headers.get('set-cookie').split(';')[0];
  assert.match(r.headers.get('set-cookie'), /HttpOnly/i);
  assert.match(r.headers.get('set-cookie'), /SameSite=Strict/i);
  assert.equal((await call('GET', '/api/admin/me')).body.user, 'tester');
});

test('writes without the CSRF header are blocked', async () => {
  const c = await content();
  const r = await call('PUT', '/api/admin/profiles', { body: { profiles: c.data.profiles, focus: c.data.focus, version: c.version }, csrf: false });
  assert.equal(r.status, 403);
});

test('saving profiles: edit, add, choose for the home page — and the public content shows it', async () => {
  const c = await content();
  const list = c.data.profiles.map((p, i) => (i === 0 ? { ...p, title: 'Renamed Profile', style: 'an edited description' } : p));
  list.splice(1, 0, profile());
  const focus = { heading: { ...c.data.focus.heading, eyebrow: 'MY PICKS' }, slugs: ['test-person', list[0].slug] };
  const r = await saveProfiles(list, focus, c.version);
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.version, c.version + 1);

  const pub = (await call('GET', '/api/content', { auth: false })).body;
  assert.equal(pub.profiles[0].title, 'Renamed Profile');
  assert.equal(pub.profiles[1].slug, 'test-person');
  assert.deepEqual(pub.focus.slugs, ['test-person', list[0].slug]);
  assert.equal(pub.focus.heading.eyebrow, 'MY PICKS');
});

test('validation: ages under 18, bad locations, duplicate ids, unsafe images, too many in focus', async () => {
  const c = await content();
  const { profiles, focus } = c.data;
  const cases = [
    ['age under 18', [profile({ slug: 'young', date: '17 Year' }), ...profiles], focus],
    ['age without a number', [profile({ slug: 'noage', date: 'Year' }), ...profiles], focus],
    ['unknown location', [profile({ slug: 'nowhere', area: 'atlantis' }), ...profiles], focus],
    ['duplicate id', [profile({ slug: profiles[0].slug }), ...profiles], focus],
    ['javascript: image', [profile({ slug: 'js', image: 'javascript:alert(1)' }), ...profiles], focus],
    ['7 in focus', profiles, { ...focus, slugs: profiles.slice(0, 7).map((p) => p.slug) }],
    ['focus lists a missing profile', profiles, { ...focus, slugs: ['does-not-exist'] }],
    ['focus lists one twice', profiles, { ...focus, slugs: [profiles[0].slug, profiles[0].slug] }],
    ['empty title in heading', profiles, { ...focus, heading: { ...focus.heading, title: '' } }],
    ['7 paragraphs', [profile({ slug: 'long', details: Array(7).fill('x') }), ...profiles], focus],
  ];
  for (const [name, list, f] of cases) {
    const r = await saveProfiles(list, f, c.version);
    assert.equal(r.status, 400, `${name} should be refused: ${JSON.stringify(r.body)}`);
    assert.ok(r.body.details?.length, `${name} should explain why`);
  }
  assert.equal((await content()).version, c.version, 'nothing was saved');
});

test('an out-of-date version (second tab) is refused with 409', async () => {
  const c = await content();
  const r = await saveProfiles(c.data.profiles, c.data.focus, c.version - 1);
  assert.equal(r.status, 409);
});

test('removing every profile empties the site (no fallback to the code list)', async () => {
  const c = await content();
  const r = await saveProfiles([], { ...c.data.focus, slugs: [] }, c.version);
  assert.equal(r.status, 200);
  assert.deepEqual((await call('GET', '/api/content', { auth: false })).body.profiles, []);
});

test('history: every save is kept and can be restored', async () => {
  const h = (await call('GET', '/api/admin/history')).body;
  assert.ok(h.length >= 2);
  const beforeEmpty = h[0]; // the snapshot taken just before the list was emptied
  const r = await call('POST', `/api/admin/history/${beforeEmpty._id}/restore`);
  assert.equal(r.status, 200);
  assert.ok(r.body.data.profiles.length > 0);
  assert.equal(r.body.data.profiles[1].slug, 'test-person');
  assert.equal((await call('POST', '/api/admin/history/not-an-id/restore')).status, 404);
});

test('photos: safe URLs only, and reset', async () => {
  const c = await content();
  const bad = await call('PUT', '/api/admin/photos', { body: { photos: { 'home.hero': 'javascript:alert(1)' }, version: c.version } });
  assert.equal(bad.status, 400);
  const unknown = await call('PUT', '/api/admin/photos', { body: { photos: { 'home.nothing': 'https://x.example/a.jpg' }, version: c.version } });
  assert.equal(unknown.status, 400);
  const ok = await call('PUT', '/api/admin/photos', { body: { photos: { 'home.hero': 'https://x.example/a.jpg' }, version: c.version } });
  assert.equal(ok.status, 200);
  assert.equal((await call('GET', '/api/content', { auth: false })).body.photos['home.hero'], 'https://x.example/a.jpg');
  assert.deepEqual((await call('POST', '/api/admin/reset')).body.data.photos, {});
});

test('uploads: real images are re-encoded to WebP; other files are refused', async () => {
  const png = await sharp({ create: { width: 3000, height: 1500, channels: 3, background: '#a33' } }).png().toBuffer();
  const form = new FormData();
  form.append('image', new Blob([png], { type: 'image/png' }), 'photo.png');
  const r = await call('POST', '/api/admin/upload', { raw: form });
  assert.equal(r.status, 201, JSON.stringify(r.body));
  assert.match(r.body.url, /^\/uploads\/[\w-]+\.webp$/);
  assert.equal(r.body.width, 2400, 'large photos are scaled down');
  uploaded.push(path.basename(r.body.url));
  const img = await fetch(base + r.body.url);
  assert.equal(img.status, 200);
  assert.equal(img.headers.get('content-type'), 'image/webp');

  const fake = new FormData();
  fake.append('image', new Blob([Buffer.from('not an image')], { type: 'image/png' }), 'fake.png');
  assert.equal((await call('POST', '/api/admin/upload', { raw: fake })).status, 400);
  const txt = new FormData();
  txt.append('image', new Blob(['hello'], { type: 'text/plain' }), 'a.txt');
  assert.equal((await call('POST', '/api/admin/upload', { raw: txt })).status, 400);
});

test('an older saved document (profiles in code, focus with its own profiles) is converted on load', async () => {
  const col = mongoose.connection.db.collection('contents');
  const old = profile({ slug: 'old-focus', title: 'Old Focus' });
  await col.updateOne(
    { _id: 'site' },
    { $set: { data: { photos: {}, focus: { heading: { eyebrow: 'THE EDIT · 01—06', title: 'T', text: '', linkLabel: 'All' }, profiles: [old] } } } },
  );
  const c = await content();
  assert.equal(c.data.profiles[0].slug, 'old-focus');
  assert.deepEqual(c.data.focus.slugs, ['old-focus']);
  assert.equal(c.data.focus.heading.eyebrow, 'THE EDIT', 'the hand-typed count is removed');
  assert.ok(c.data.profiles.length > 1, 'the code profiles follow');
});

test('unknown API routes and bad JSON get clear errors', async () => {
  assert.equal((await call('GET', '/api/nope')).status, 404);
  const r = await call('PUT', '/api/admin/profiles', { raw: '{bad json', headers: { 'Content-Type': 'application/json' } });
  assert.equal(r.status, 400);
});

test('a second admin account can sign in (username not case-sensitive) and saves are credited to it', async () => {
  const r = await call('POST', '/api/admin/login', { body: { username: 'second', password: 'second-password-456' }, auth: false });
  assert.equal(r.status, 200);
  assert.equal(r.body.user, 'Second');
  const other = r.headers.get('set-cookie').split(';')[0];
  const c = (await call('GET', '/api/admin/content', { headers: { Cookie: other }, auth: false })).body;
  const s = await call('PUT', '/api/admin/profiles', { body: { profiles: c.data.profiles, focus: c.data.focus, version: c.version }, headers: { Cookie: other }, auth: false });
  assert.equal(s.status, 200);
  assert.equal((await call('GET', '/api/admin/history')).body[0].savedBy, 'Second');
  // One account's password doesn't open the other.
  assert.equal((await call('POST', '/api/admin/login', { body: { username: 'tester', password: 'second-password-456' }, auth: false })).status, 401);
});

test("changing an account's password signs that account out everywhere, and only that account", async () => {
  const r = await call('POST', '/api/admin/login', { body: { username: 'Second', password: 'second-password-456' }, auth: false });
  const other = r.headers.get('set-cookie').split(';')[0];
  const second = config.admins.find((a) => a.username === 'Second');
  second.password = 'a-brand-new-password-789'; // what a changed ADMIN_PASSWORD_2 + restart does
  assert.equal((await call('GET', '/api/admin/me', { headers: { Cookie: other }, auth: false })).status, 401, 'old session ended');
  assert.equal((await call('GET', '/api/admin/me')).status, 200, 'the first account stays signed in');
  assert.equal((await call('POST', '/api/admin/login', { body: { username: 'Second', password: 'second-password-456' }, auth: false })).status, 401);
  assert.equal((await call('POST', '/api/admin/login', { body: { username: 'Second', password: 'a-brand-new-password-789' }, auth: false })).status, 200);
});

test('an admin changes their own password: current one required, other devices signed out, settings can reset it', async () => {
  const login = (password) => call('POST', '/api/admin/login', { body: { username: 'Second', password }, auth: false });
  const cookieOf = (r) => r.headers.get('set-cookie').split(';')[0];
  const setting = 'a-brand-new-password-789'; // ADMIN_PASSWORD_2 as the previous test left it
  const here = cookieOf(await login(setting));
  const elsewhere = cookieOf(await login(setting));
  const change = (body, opts = {}) => call('POST', '/api/admin/password', { body, headers: { Cookie: here }, auth: false, ...opts });

  assert.equal((await change({ currentPassword: setting, newPassword: 'changed-by-admin-1' }, { csrf: false })).status, 403);
  const wrong = await change({ currentPassword: 'not-my-password', newPassword: 'changed-by-admin-1' });
  assert.equal(wrong.status, 400, 'a wrong current password is refused without signing out');
  assert.match(wrong.body.error, /current password is incorrect/);
  assert.equal((await change({ currentPassword: setting, newPassword: 'short' })).status, 400);
  assert.equal((await change({ currentPassword: setting, newPassword: setting })).status, 400);
  assert.equal((await change({ currentPassword: setting, newPassword: { $ne: 1 } })).status, 400);
  assert.equal((await call('POST', '/api/admin/password', { body: { currentPassword: setting, newPassword: 'x'.repeat(20) }, auth: false })).status, 401);

  const ok = await change({ currentPassword: setting, newPassword: 'changed-by-admin-1' });
  assert.equal(ok.status, 200, JSON.stringify(ok.body));
  const fresh = cookieOf(ok);
  assert.equal((await call('GET', '/api/admin/me', { headers: { Cookie: fresh }, auth: false })).status, 200, 'this browser stays signed in');
  assert.equal((await call('GET', '/api/admin/me', { headers: { Cookie: elsewhere }, auth: false })).status, 401, 'other devices are signed out');
  assert.equal((await call('GET', '/api/admin/me')).status, 200, 'other accounts are not affected');
  assert.equal((await login(setting)).status, 401, 'the old password no longer works');
  assert.equal((await login('changed-by-admin-1')).status, 200);
  const stored = await mongoose.connection.db.collection('admincredentials').findOne({ _id: 'second' });
  assert.ok(stored && !JSON.stringify(stored).includes('changed-by-admin-1'), 'stored hashed, never in plain text');

  // Forgotten password: changing the account's setting (and restarting) makes the setting the password again.
  config.admins.find((a) => a.username === 'Second').password = 'reset-by-settings-0';
  assert.equal((await call('GET', '/api/admin/me', { headers: { Cookie: fresh }, auth: false })).status, 401);
  assert.equal((await login('changed-by-admin-1')).status, 401);
  assert.equal((await login('reset-by-settings-0')).status, 200);
});

test('signing out ends the session', async () => {
  await call('POST', '/api/admin/logout');
  cookie = '';
  assert.equal((await call('GET', '/api/admin/me')).status, 401);
});
