import { expect, test, type Page } from '@playwright/test';

const summary = (page: Page) => page.evaluate(() => (window as any).__corduroy.summary());
const shot = (page: Page, name: string) => page.screenshot({ path: `test-results/shots/${name}.png` });
const ready = (page: Page) => page.waitForFunction(() => (window as any).__corduroy?.summary()?.mode === 'intro');
const bot = (page: Page, kind: string, seconds: number) =>
  page.evaluate(([k, s]) => { const c = (window as any).__corduroy; c.bot(k); c.forward(s); }, [kind, seconds] as const);

let errors: string[];
test.beforeEach(({ page }) => {
  errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
});
test.afterEach(() => expect(errors).toEqual([]));

test('a new player starts in lesson 1 and moves on to lesson 2', async ({ page }) => {
  await page.goto('/');
  await ready(page);
  expect((await summary(page)).lesson).toBe(0);
  await shot(page, '20-lesson1-intro');
  await page.keyboard.press('Enter');
  await expect.poll(async () => (await summary(page)).coach).toContain('Hold W');
  await page.keyboard.down('KeyW');
  await page.waitForFunction(() => (window as any).__corduroy.summary().coach.includes('Keep going'));
  await page.keyboard.up('KeyW');
  await shot(page, '21-lesson1-guide');
  await bot(page, 'rows', 400);
  await expect.poll(async () => (await summary(page)).mode).toBe('inspect');
  await page.keyboard.press('Enter');
  await expect.poll(async () => (await summary(page)).mode).toBe('results');
  await page.keyboard.press('Enter');
  await expect.poll(async () => { const s = await summary(page); return [s.lesson, s.mode]; }).toEqual([1, 'intro']);
  await page.reload();
  await ready(page);
  expect((await summary(page)).lesson).toBe(1);
  await page.keyboard.press('Digit1');
  await expect.poll(async () => { const s = await summary(page); return [s.lesson, s.grade]; }).toEqual([-1, 'green']);
  await page.waitForTimeout(300);
  await shot(page, '22-night-intro');
});

test('lesson 3 shows the snow line and explains the lost points', async ({ page }) => {
  await page.goto('/?lesson=3');
  await ready(page);
  await page.keyboard.press('Enter');
  await bot(page, 'rows', 12);
  await page.waitForTimeout(600);
  await shot(page, '23-snowline');
  await bot(page, 'rows', 400);
  await expect.poll(async () => (await summary(page)).mode).toBe('inspect');
  await page.keyboard.press('Enter');
  await expect.poll(async () => (await summary(page)).mode).toBe('results');
  await page.waitForTimeout(300);
  await shot(page, '24-lost-points');
});
