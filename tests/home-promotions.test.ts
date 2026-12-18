import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import type { Server } from 'node:http';
import {
  preferUnfinishedSeries,
  selectHeroPromotions,
  summarizeWatchHistory,
} from '../shared/home-promotions';
import type { HistorySeries, Series } from '../shared/config';

const directory = await mkdtemp(path.join(tmpdir(), 'lingying-home-promotions-'));
process.env.DATA_DIR = directory;
process.env.NODE_ENV = 'test';
process.env.SEED_DEMO = 'false';
process.env.PAYMENTS_MODE = 'disabled';
process.env.STRIPE_TEST_MODE = 'false';
process.env.PLATFORM_OWNER_USER_ID = '';
process.env.PLATFORM_ADMIN_EMAIL_SHA256 = '';

const { createApp, errorHandler } = await import('../server/app');
const { run, db } = await import('../server/db');

let server: Server;
let base: string;
interface Actor { id: string; cookie: string }
let owner: Actor;
let viewer: Actor;

function account(role: string): Actor {
  const id = randomUUID();
  const token = randomBytes(32).toString('hex');
  run(
    'INSERT INTO users (id,email,name,password_hash,role,publisher_active,wallet_micros,earnings_micros,used_bytes) VALUES (?,?,?,?,?,?,?,?,?)',
    id,
    `${id}@promo.test`,
    `Promo ${role}`,
    'unused-local-hash',
    role,
    role === 'publisher' ? 1 : 0,
    25_000_000,
    0,
    0,
  );
  run(
    'INSERT INTO sessions (token_hash,user_id,expires_at) VALUES (?,?,?)',
    createHash('sha256').update(token).digest('hex'),
    id,
    Date.now() + 3_600_000,
  );
  return { id, cookie: `drama_session=${token}` };
}

function createSeries(title: string, episodeCount = 2, featured = 1) {
  const id = randomUUID();
  run(
    'INSERT INTO series (id,creator_id,title,description,language,genres,creation_type,price_cents,free_episodes,cover_key,status,featured,views) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)',
    id,
    owner.id,
    title,
    'Short drama for Discover Home promotion test.',
    'en',
    JSON.stringify(['romance']),
    'human',
    25,
    episodeCount,
    'public:/images/midnight.jpg',
    'published',
    featured,
    10,
  );
  const episodes: string[] = [];
  for (let n = 1; n <= episodeCount; n++) {
    const epId = randomUUID();
    run(
      'INSERT INTO episodes (id,series_id,title,number,duration,bytes,storage_key) VALUES (?,?,?,?,?,?,?)',
      epId,
      id,
      `Episode ${n}`,
      n,
      60,
      1000,
      `episodes/${epId}.mp4`,
    );
    episodes.push(epId);
  }
  return { id, episodes };
}

async function request(route: string, actor?: Actor, body?: unknown, method = body === undefined ? 'GET' : 'POST') {
  const response = await fetch(base + route, {
    method,
    headers: {
      ...(actor ? { Cookie: actor.cookie } : {}),
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: response.status, data: await response.json() };
}

before(async () => {
  owner = account('publisher');
  viewer = account('viewer');
  const app = createApp();
  app.use(errorHandler);
  server = app.listen(0, '127.0.0.1');
  await new Promise<void>(resolve => server.once('listening', resolve));
  base = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
});

after(async () => {
  await new Promise<void>(resolve => server.close(() => resolve()));
  db.close();
  await rm(directory, { recursive: true, force: true });
});

test('GET /api/history distinguishes finished vs in-progress series and deduplicates per series', async () => {
  const finishedSeries = createSeries('Finished Drama', 2, 1);
  const inProgressSeries = createSeries('Halfway Drama', 3, 1);
  const unwatchedSeries = createSeries('Fresh Drama', 2, 1);

  // User watches ep 1 & finishes ep 2 (final episode) of finishedSeries
  assert.equal((await request(`/api/episodes/${finishedSeries.episodes[0]}/progress`, viewer, { seconds: 60 })).status, 200);
  assert.equal((await request(`/api/episodes/${finishedSeries.episodes[1]}/progress`, viewer, { seconds: 59 })).status, 200);

  // User finishes ep 1 of inProgressSeries (still has ep 2 & 3 left)
  assert.equal((await request(`/api/episodes/${inProgressSeries.episodes[0]}/progress`, viewer, { seconds: 60 })).status, 200);

  const histRes = await request('/api/history', viewer);
  assert.equal(histRes.status, 200);
  const history: HistorySeries[] = histRes.data.history;
  assert.equal(history.length, 2);

  const finishedRow = history.find(h => h.id === finishedSeries.id)!;
  const inProgressRow = history.find(h => h.id === inProgressSeries.id)!;
  assert.ok(finishedRow);
  assert.ok(inProgressRow);
  assert.equal(finishedRow.series_completed, true);
  assert.equal(finishedRow.finished_episodes, 2);
  assert.equal(inProgressRow.series_completed, false);
  assert.equal(inProgressRow.finished_episodes, 1);

  // Verify promotion selection with real API series payload
  const allRes = await request('/api/series', viewer);
  const allSeries: Series[] = allRes.data.series;
  const highlights = allSeries.filter(s => s.featured === 1 && s.episode_count > 0);
  const { finishedIds, inProgressIds, inProgressHistory } = summarizeWatchHistory(history);

  assert.equal(finishedIds.has(finishedSeries.id), true);
  assert.equal(inProgressIds.has(inProgressSeries.id), true);
  assert.equal(inProgressIds.has(unwatchedSeries.id), false);
  assert.deepEqual(inProgressHistory.map(h => h.id), [inProgressSeries.id]);

  const promo = selectHeroPromotions(highlights, allSeries, finishedIds);
  assert.equal(promo.suggestions.some(s => s.id === finishedSeries.id), false, 'finished series should not be promoted');
  assert.equal(promo.suggestions.some(s => s.id === inProgressSeries.id), true, 'in-progress series can still be promoted with Continue watching');
  assert.equal(promo.suggestions.some(s => s.id === unwatchedSeries.id), true, 'unwatched series should be promoted');
});

test('selectHeroPromotions and preferUnfinishedSeries fall back gracefully when all featured or all series are finished', () => {
  const make = (id: string, featured: number): Series => ({
    id,
    title: id,
    description: 'desc',
    language: 'en',
    genres: ['romance'],
    cover: '/cover.jpg',
    creator_name: 'Studio',
    creation_type: 'human',
    price_cents: 25,
    free_episodes: 1,
    episode_count: 2,
    views: 5,
    saves: 0,
    status: 'published',
    featured,
    created_at: '2026-12-18T00:00:00Z',
    likes: 0,
    liked: false,
  });

  const f1 = make('f1', 1);
  const other = make('other', 0);

  // When all featured highlights are finished, promote unfinished series from catalog instead
  const fallbackToOther = selectHeroPromotions([f1], [f1, other], new Set(['f1']));
  assert.deepEqual(fallbackToOther.suggestions.map(s => s.id), ['other']);
  assert.equal(fallbackToOther.fallback?.id, 'other');

  // When literally every series is finished, fall back cleanly so Home is never blank
  const allFinished = selectHeroPromotions([f1], [f1, other], new Set(['f1', 'other']));
  assert.deepEqual(allFinished.suggestions.map(s => s.id), ['f1']);
  assert.equal(allFinished.fallback?.id, 'f1');

  // preferUnfinishedSeries drops finished items when alternatives exist, keeps list when all finished
  assert.deepEqual(preferUnfinishedSeries([f1, other], new Set(['f1'])).map(s => s.id), ['other']);
  assert.deepEqual(preferUnfinishedSeries([f1], new Set(['f1'])).map(s => s.id), ['f1']);
});
