import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import type { Server } from 'node:http';
import { tmpdir } from 'node:os';
import path from 'node:path';

const directory = await mkdtemp(path.join(tmpdir(), 'lingying-admin-ops-'));
process.env.DATA_DIR = directory;
process.env.NODE_ENV = 'test';
process.env.SEED_DEMO = 'false';
process.env.PAYMENTS_MODE = 'disabled';
process.env.STRIPE_TEST_MODE = 'false';
process.env.PLATFORM_OWNER_USER_ID = '';
process.env.PLATFORM_ADMIN_EMAIL_SHA256 = '';
process.env.PLATFORM_ADDITIONAL_ADMIN_EMAIL_SHA256 = '';

const { config } = await import('../server/config');
const { createApp, errorHandler } = await import('../server/app');
const { db, one, run } = await import('../server/db');
const { csvCell } = await import('../server/admin-ops');

interface Actor { id: string; name: string; email: string; cookie: string }
let server: Server;
let base: string;

function account(name: string, role: 'viewer' | 'publisher' | 'admin' = 'viewer', emailPrefix?: string): Actor {
  const id = randomUUID();
  const token = randomBytes(32).toString('hex');
  const email = `${emailPrefix || id}@admin-ops.test`;
  run(
    'INSERT INTO users (id,email,name,password_hash,role,publisher_active) VALUES (?,?,?,?,?,?)',
    id,
    email,
    name,
    'unused-local-hash',
    role,
    role === 'viewer' ? 0 : 1,
  );
  run(
    'INSERT INTO sessions (token_hash,user_id,expires_at) VALUES (?,?,?)',
    createHash('sha256').update(token).digest('hex'),
    id,
    Date.now() + 3_600_000,
  );
  return { id, name, email, cookie: `drama_session=${token}` };
}

function publishedSeries(owner: Actor, title = 'Ops Series') {
  const id = randomUUID();
  const episodeId = randomUUID();
  run(
    "INSERT INTO series (id,creator_id,title,description,language,genres,status,cover_key,free_episodes) VALUES (?,?,?,?,?,?,'published','public:/images/midnight.jpg',1)",
    id,
    owner.id,
    title,
    'A published series for reporting and watch-progress tests.',
    'en',
    '["drama"]',
  );
  run(
    'INSERT INTO episodes (id,series_id,title,number,duration,bytes,storage_key) VALUES (?,?,?,?,?,?,?)',
    episodeId,
    id,
    'Episode 1',
    1,
    120,
    40,
    'demo/ops-fixture.mp4',
  );
  return { id, episodeId, title };
}

async function request(route: string, expected: number, options: { actor?: Actor; body?: unknown; method?: string } = {}) {
  const { actor, body, method = 'GET' } = options;
  const response = await fetch(base + route, {
    method,
    headers: {
      Origin: base,
      ...(actor ? { Cookie: actor.cookie } : {}),
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const raw = await response.text();
  assert.equal(response.status, expected, `${method} ${route}: ${raw}`);
  const isJson = response.headers.get('content-type')?.includes('application/json');
  return { response, raw, data: isJson && raw ? JSON.parse(raw) : undefined };
}

before(async () => {
  const app = createApp();
  app.use(errorHandler);
  server = app.listen(0, '127.0.0.1');
  await new Promise<void>(resolve => server.once('listening', resolve));
  base = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
  config.appUrl = base;
  config.publicUrl = base;
});

after(async () => {
  if (server) await new Promise<void>(resolve => server.close(() => resolve()));
  db.close();
  await rm(directory, { recursive: true, force: true });
});

test('viewer progress is returned on series detail for signed-in users and omitted for guests', async () => {
  const creator = account('Creator Progress', 'publisher');
  const viewer = account('Viewer Progress', 'viewer');
  const drama = publishedSeries(creator, 'Resume Test Drama');

  await request(`/api/episodes/${drama.episodeId}/progress`, 200, {
    actor: viewer,
    method: 'POST',
    body: { seconds: 42.5 },
  });

  const viewerDetail = await request(`/api/series/${drama.id}`, 200, { actor: viewer });
  assert.equal(viewerDetail.data.episodes[0].progress_seconds, 42.5);
  assert.equal(typeof viewerDetail.data.episodes[0].progress_updated_at, 'string');

  const guestDetail = await request(`/api/series/${drama.id}`, 200);
  assert.equal(guestDetail.data.episodes[0].progress_seconds, undefined);
});

test('viewers can report series and comments, and admins can resolve or remove reported comments', async () => {
  const admin = account('Moderation Admin', 'admin');
  const creator = account('Series Creator', 'publisher');
  const author = account('Comment Author', 'viewer');
  const reporter1 = account('Reporter One', 'viewer');
  const reporter2 = account('Reporter Two', 'viewer');
  const drama = publishedSeries(creator, 'Reported Drama');

  // Unauthenticated report rejected
  await request(`/api/series/${drama.id}/report`, 401, {
    method: 'POST',
    body: { reason_code: 'spam' },
  });

  // Series report created, duplicate blocked with 409
  const seriesReport = await request(`/api/series/${drama.id}/report`, 201, {
    actor: reporter1,
    method: 'POST',
    body: { reason_code: 'copyright', details: 'Duplicate re-upload.' },
  });
  assert.equal(seriesReport.data.status, 'open');

  await request(`/api/series/${drama.id}/report`, 409, {
    actor: reporter1,
    method: 'POST',
    body: { reason_code: 'spam' },
  });

  // Post a comment, reject self-report, allow two viewers to report it
  const commentRes = await request(`/api/series/${drama.id}/comments`, 201, {
    actor: author,
    method: 'POST',
    body: { body: 'Buy cheap spam links here!' },
  });
  const commentId = commentRes.data.comment.id as number;

  await request(`/api/series/${drama.id}/comments/${commentId}/report`, 400, {
    actor: author,
    method: 'POST',
    body: { reason_code: 'spam' },
  });

  const report1 = await request(`/api/series/${drama.id}/comments/${commentId}/report`, 201, {
    actor: reporter1,
    method: 'POST',
    body: { reason_code: 'spam', details: 'Obvious spam.' },
  });
  const report2 = await request(`/api/series/${drama.id}/comments/${commentId}/report`, 201, {
    actor: reporter2,
    method: 'POST',
    body: { reason_code: 'spam' },
  });

  // Non-admin cannot access admin reports
  await request('/api/admin/reports', 403, { actor: reporter1 });

  // Admin overview reports open_reports count
  const overview = await request('/api/admin', 200, { actor: admin });
  assert.equal(overview.data.stats.open_reports, 3);

  // Admin resolves report1 and removes the comment; report2 cascades to resolved and audit row is logged
  const resolved = await request(`/api/admin/reports/${report1.data.id}/resolve`, 200, {
    actor: admin,
    method: 'POST',
    body: { action: 'resolve', note: 'Confirmed spam comment.', remove_comment: true },
  });
  assert.equal(resolved.data.comment_removed, true);
  assert.equal(one('SELECT id FROM series_comments WHERE id=?', commentId), undefined);

  const audit = one<{ body_snapshot: string; reason: string }>('SELECT body_snapshot,reason FROM comment_moderation_events WHERE comment_id=?', commentId);
  assert.equal(audit?.body_snapshot, 'Buy cheap spam links here!');
  assert.equal(audit?.reason, 'Confirmed spam comment.');

  const report2Row = one<{ status: string }>('SELECT status FROM content_reports WHERE id=?', report2.data.id);
  assert.equal(report2Row?.status, 'resolved');

  // Admin dismisses the series report
  await request(`/api/admin/reports/${seriesReport.data.id}/resolve`, 200, {
    actor: admin,
    method: 'POST',
    body: { action: 'dismiss', note: 'Rights verified.' },
  });
  const afterOpen = await request('/api/admin/reports?status=open', 200, { actor: admin });
  assert.equal(afterOpen.data.open_count, 0);
  assert.equal(afterOpen.data.reports.length, 0);
});

test('admin can search and delete comments directly', async () => {
  const admin = account('Comment Mod Admin', 'admin');
  const creator = account('Direct Creator', 'publisher');
  const author = account('Direct Author', 'viewer');
  const drama = publishedSeries(creator, 'Direct Mod Drama');
  const created = await request(`/api/series/${drama.id}/comments`, 201, {
    actor: author,
    method: 'POST',
    body: { body: 'UniqueSearchToken999 abusive text' },
  });
  const commentId = created.data.comment.id as number;

  const found = await request('/api/admin/comments?q=UniqueSearchToken999', 200, { actor: admin });
  assert.equal(found.data.total, 1);
  assert.equal(found.data.comments[0].id, commentId);

  await request(`/api/admin/comments/${commentId}`, 200, {
    actor: admin,
    method: 'DELETE',
    body: { reason: 'Harassment policy violation' },
  });
  const afterDelete = await request('/api/admin/comments?q=UniqueSearchToken999', 200, { actor: admin });
  assert.equal(afterDelete.data.total, 0);
});

test('admin users search, role filter, pagination, and CSV export with formula safety', async () => {
  const admin = account('Ops Export Admin', 'admin', 'ops-export-admin');
  const formulaUser = account('=HYPERLINK("http://evil")', 'viewer', 'formula-user');
  account('Searchable Creator Alpha', 'publisher', 'searchable-alpha');

  const searchRes = await request('/api/admin/users?q=searchable-alpha&role=publisher', 200, { actor: admin });
  assert.equal(searchRes.data.total, 1);
  assert.equal(searchRes.data.users[0].name, 'Searchable Creator Alpha');
  assert.equal(searchRes.data.users[0].storage_unlimited, false);

  const adminOnly = await request('/api/admin/users?role=admin&limit=1&page=1', 200, { actor: admin });
  assert.equal(adminOnly.data.users.length, 1);
  assert.equal(adminOnly.data.users[0].storage_unlimited, true);
  assert.ok(adminOnly.data.total >= 1);

  // CSV formula neutralization unit check and HTTP export check
  assert.equal(csvCell('=SUM(A1:A2)'), "'=SUM(A1:A2)");
  assert.equal(csvCell('+cmd'), "'+cmd");

  const usersCsv = await request('/api/admin/export/users', 200, { actor: admin });
  assert.match(usersCsv.response.headers.get('content-type') || '', /text\/csv/i);
  assert.ok(usersCsv.raw.includes(`"'=HYPERLINK(""http://evil"")"`), 'formula name must be neutralized in CSV');
  assert.ok(usersCsv.raw.includes(formulaUser.email));

  // Invalid date range rejected
  await request('/api/admin/export/sales?from=2026-12-31&to=2026-01-01', 400, { actor: admin });

  // Valid sales / storage / withdrawals exports return headers
  const salesCsv = await request('/api/admin/export/sales?from=2026-01-01&to=2026-12-31', 200, { actor: admin });
  assert.ok(salesCsv.raw.startsWith('id,buyer_email,series_title,episode_number,gross_usd,creator_usd,platform_usd,created_at\r\n'));
});
