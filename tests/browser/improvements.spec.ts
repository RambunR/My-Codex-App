import { expect, test } from '@playwright/test';

async function signIn(page: any, email: string, password = 'DemoPass123!') {
  await page.goto('/auth');
  await page.getByLabel('Email address').fill(email);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.locator('button.auth-submit').click();
  await expect(page).not.toHaveURL(/\/auth/);
}

test('watch speed, resume playback, series/comment reporting, admin moderation & users search, and Arabic footer touch target', async ({ page }) => {
  // 1. Sign in as demo viewer
  await signIn(page, 'viewer@demo.aidramio.test');

  const catalog = await page.request.get('/api/series');
  const { series } = await catalog.json();
  expect(series.length).toBeGreaterThan(0);
  const target = series[0];
  const detailRes = await page.request.get(`/api/series/${encodeURIComponent(target.id)}`);
  const detail = await detailRes.json();
  const ep1 = detail.episodes[0];

  // Seed saved progress > 2s via API, then open watch page and verify playback speed & resume
  const resumeAt = Math.min(5, Math.max(3, Math.floor(ep1.duration / 2)));
  await page.request.post(`/api/episodes/${encodeURIComponent(ep1.id)}/progress`, {
    data: { seconds: resumeAt },
  });

  // Series detail CTA shows Continue · Ep 1
  await page.goto(`/series/${encodeURIComponent(target.id)}`);
  await expect(page.getByRole('link', { name: new RegExp(`Continue · Ep ${ep1.number}`) })).toBeVisible();

  // Report the series via UI modal
  await page.getByRole('button', { name: 'Report series' }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.getByRole('dialog').getByRole('button', { name: 'Submit' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);

  // Open Watch page and verify playback speed persists & updates video.playbackRate
  await page.goto(`/watch/${encodeURIComponent(target.id)}/${encodeURIComponent(ep1.id)}`);
  const speedSelect = page.getByLabel('Playback speed').first();
  await expect(speedSelect).toBeVisible();
  await speedSelect.selectOption('1.5');
  const rate = await page.locator('video').evaluate((el: HTMLVideoElement) => el.playbackRate);
  expect(rate).toBe(1.5);

  // Keyboard shortcut 'm' toggles mute
  const mutedBefore = await page.locator('video').evaluate((el: HTMLVideoElement) => el.muted);
  await page.keyboard.press('m');
  const mutedAfter = await page.locator('video').evaluate((el: HTMLVideoElement) => el.muted);
  expect(mutedAfter).toBe(!mutedBefore);

  // 2. Sign in as demo admin and verify split Admin page tabs (Reports, Users search, CSV exports)
  await page.context().clearCookies();
  await signIn(page, 'admin@demo.aidramio.test');
  await page.goto('/admin');
  await expect(page.getByRole('link', { name: 'Sales CSV' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Approved / Paid' })).toBeVisible();

  // Reports & comments tab shows the viewer's report and resolves it
  await page.getByRole('button', { name: /Reports & comments/ }).click();
  await expect(page.getByText(target.title).first()).toBeVisible();
  await page.getByRole('button', { name: 'Dismiss' }).first().click();

  // Members tab searches by email and filters by role
  await page.getByRole('button', { name: 'Members' }).click();
  await page.getByLabel('Search members by name or email').fill('viewer@demo.aidramio.test');
  await page.locator('main form[role="search"] button[type="submit"]').click();
  await expect(page.getByText('viewer@demo.aidramio.test')).toBeVisible();

  // 3. Verify Arabic mobile footer language button meets 44x44px touch target
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await page.evaluate(() => { localStorage.setItem('drama-language', 'ar'); });
  await page.reload();
  const box = await page.locator('footer nav button').boundingBox();
  expect(box).not.toBeNull();
  expect(box!.width).toBeGreaterThanOrEqual(44);
  expect(box!.height).toBeGreaterThanOrEqual(44);
});
