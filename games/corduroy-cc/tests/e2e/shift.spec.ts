import { expect, test, type Page } from '@playwright/test';

const summary = (page: Page) => page.evaluate(() => (window as any).__corduroy.summary());
const shot = (page: Page, name: string) => page.screenshot({ path: `test-results/shots/${name}.png` });
const skip = (page: Page, seconds: number, bot: string | null = null) => page.evaluate(([s, b]) => {
  const c = (window as any).__corduroy;
  if (b) c.bot(b);
  return c.forward(s);
}, [seconds, bot] as const);
async function open(page: Page, query: string) {
  await page.goto(`/?${query}`);
  await page.waitForFunction(() => (window as any).__corduroy?.summary()?.mode === 'intro');
}

let errors: string[];
test.beforeEach(({ page }) => {
  errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
});
test.afterEach(() => expect(errors).toEqual([]));

test('pick a grade, drive a stripe, work the tools, pause and restart', async ({ page }) => {
  await open(page, 'seed=1');
  await shot(page, '01-green-intro');
  await page.keyboard.press('Digit2');
  await expect.poll(async () => (await summary(page)).grade).toBe('blue');
  await page.keyboard.press('Digit1');
  await expect.poll(async () => (await summary(page)).grade).toBe('green');

  await page.keyboard.press('Enter');
  const y0 = (await summary(page)).y;
  await page.keyboard.down('KeyW');
  await page.waitForFunction((y) => (window as any).__corduroy.summary().y < y - 30, y0);
  let s = await summary(page);
  expect(s.score.unset).toBeGreaterThan(0.5);
  await page.keyboard.down('KeyD');
  await page.waitForFunction((h) => (window as any).__corduroy.summary().heading > h + 1, s.heading);
  await page.keyboard.up('KeyD');
  await page.keyboard.up('KeyW');

  await page.keyboard.press('Space');
  await page.keyboard.press('ShiftLeft');
  await expect.poll(async () => { const r = await summary(page); return [r.bladeDown, r.tillerDown]; }).toEqual([false, false]);
  await page.keyboard.press('Tab');
  s = await summary(page);
  expect(s.mode).toBe('map');
  await page.waitForTimeout(400);
  expect((await summary(page)).time).toBe(s.time);
  await page.keyboard.press('KeyR');
  await expect.poll(async () => { const r = await summary(page); return r.mode === 'drive' && r.seed === s.seed && r.time < 2; }).toBe(true);
});

test('a black slope through snow and wind, to the results', async ({ page }) => {
  await open(page, 'seed=3&grade=black&weather=cloud,snow,wind');
  await shot(page, '02-black-intro');
  await page.keyboard.press('Enter');
  await skip(page, 85, 'plan');
  await page.waitForTimeout(400);
  await shot(page, '03-black-early');
  await skip(page, 75);
  await page.waitForTimeout(900);
  await shot(page, '04-snowing');
  await page.keyboard.press('Tab');
  await page.waitForTimeout(300);
  await shot(page, '05-map');
  await page.keyboard.press('Tab');
  await skip(page, 100);
  await page.waitForTimeout(900);
  await shot(page, '06-wind');
  await skip(page, 60);
  await expect.poll(async () => (await summary(page)).mode).toBe('inspect');
  await page.waitForTimeout(1500);
  await shot(page, '07-first-chair');
  await page.keyboard.press('Enter');
  await expect.poll(async () => (await summary(page)).mode).toBe('results');
  await page.waitForTimeout(300);
  await shot(page, '08-results');
  await page.keyboard.press('KeyN');
  await expect.poll(async () => { const r = await summary(page); return r.mode === 'intro' && r.grade === 'black' && r.time === 0; }).toBe(true);
});

test('ice after a freeze, then fog; finishing early lets corduroy set', async ({ page }) => {
  await open(page, 'seed=2&grade=blue&weather=thaw,freeze,fog');
  await page.keyboard.press('Enter');
  await skip(page, 135, 'rows');
  await page.waitForTimeout(400);
  await shot(page, '09-ice');
  await skip(page, 85);
  await page.waitForTimeout(3500);
  await shot(page, '10-fog');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  await expect.poll(async () => (await summary(page)).mode).toBe('inspect');
  expect((await summary(page)).score.unset).toBeLessThan(1);
});
