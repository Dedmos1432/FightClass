import { expect, test, type Page } from '@playwright/test';
import { opponentAt } from '../src/combat/Opponents';
import { COMBAT } from '../src/config/combat';
import { GAME } from '../src/config/game';
import { BENCH } from '../src/config/training';
import { SaveService } from '../src/services/SaveService';
import { StorageService } from '../src/services/StorageService';
import { settleCareerRound } from './helpers/career';
import { skipTutorial } from './helpers/tutorial';
import { walkTo } from './helpers/walkTo';

const published = 'https://dedmos1432.github.io/FightClass/';
const counter = 114793165;
type MetricaCall = [number, 'reachGoal', string, Record<string, string | number>];

test.beforeEach(async ({ page, request, baseURL }) => {
  // Use the real production origin and assets from the local build, with Metrica isolated.
  await page.route(`${published}**`, async route => {
    const url = new URL(route.request().url());
    const response = await request.get(new URL(url.pathname, baseURL!).href);
    await route.fulfill({ response });
  });
  await page.route('https://mc.yandex.ru/**', async route => {
    expect(route.request().url()).toBe(`https://mc.yandex.ru/metrika/tag.js?id=${counter}`);
    await route.fulfill({ contentType: 'application/javascript', body: `
      window.metricaCalls = Array.from(window.ym.a || [], args => Array.from(args));
      window.ym = (...args) => window.metricaCalls.push(args);
    ` });
  });
});

const calls = (page: Page) => page.evaluate(() => (window as Window & { metricaCalls?: unknown[] }).metricaCalls ?? []);
const goals = async (page: Page, goal?: string) => (await calls(page) as MetricaCall[])
  .filter(call => call[1] === 'reachGoal' && (!goal || call[2] === goal));
const goalCall = (name: string, params: Record<string, unknown>) => [counter, 'reachGoal', name, params];

async function startEndless(page: Page): Promise<void> {
  await walkTo(page, 1468);
  await page.keyboard.press('e');
  await expect(page.locator('#ui')).toHaveAttribute('data-screen', 'dojo');
  await walkTo(page, COMBAT.centerX);
  await page.keyboard.press('e');
  await expect(page.locator('#ui')).toHaveAttribute('data-screen', 'fight');
}

test('Метрика получает запуск, время жима и стиль один раз за серию', async ({ page }) => {
  await page.goto(published);
  await expect(page.locator('#ui')).toHaveAttribute('data-screen', 'menu');
  await expect.poll(() => calls(page)).toEqual([[counter, 'init', expect.objectContaining({
    url: published, webvisor: false, clickmap: false, ecommerce: false,
  })]]);
  await page.locator('#start-game').click();
  await skipTutorial(page);
  await expect.poll(() => goals(page)).toEqual([
    goalCall('game_started', { entry_mode: 'new' }),
    goalCall('combat_tutorial_skipped', { step: 'movement' }),
  ]);

  await walkTo(page, 457);
  await page.keyboard.press('e');
  await expect(page.locator('#ui')).toHaveAttribute('data-screen', 'gym');
  await walkTo(page, BENCH.x);
  await page.keyboard.press('e');
  await page.locator('#bench-tutorial-start').click();
  await expect(page.locator('#bench-workout')).toHaveAttribute('data-phase', 'pressing');
  await page.keyboard.press('e');
  await page.keyboard.press('Escape');
  await expect.poll(() => goals(page, 'training_time_recorded')).toEqual([
    goalCall('training_time_recorded', { activity: 'bench', active_ms: expect.any(Number) }),
  ]);
  const [bench] = await goals(page, 'training_time_recorded');
  expect(bench[3].active_ms).toBeGreaterThan(0);
  await page.getByRole('button', { name: /Вернуться к тренировкам/ }).click();
  await page.keyboard.press('Escape');
  await expect(page.locator('#ui')).toHaveAttribute('data-screen', 'lobby');

  await page.locator('#choose-style').click();
  await page.locator('label.style-option').filter({ has: page.locator('input[value="mma"]') }).click();
  await page.locator('#styles-done').click();
  await startEndless(page);
  await expect(page.locator('#combat-focus')).toHaveAttribute('data-phase', 'fighting');
  const firstFight = goalCall('fight_started', { mode: 'endless', style_id: 'mma', style_source: 'chosen' });
  await expect.poll(() => goals(page, 'fight_started')).toEqual([firstFight]);
  await expect.poll(async () => Number(await page.locator('#combat-focus').getAttribute('data-round-ms'))).toBeGreaterThan(100);
  await page.keyboard.press('Escape');
  await expect.poll(async () => (await goals(page, 'training_time_recorded')).map(call => call[3].activity)).toEqual(['bench', 'endless']);
  await page.locator('#pause-exit').click();
  await startEndless(page);
  await expect(page.locator('#combat-focus')).toHaveAttribute('data-phase', 'fighting');
  expect(await goals(page, 'fight_started')).toEqual([firstFight]);
  expect(await goals(page, 'endless_run_finished')).toEqual([]);
});

test('Метрика фиксирует поражение в матче, повтор после перезагрузки и итог бесконечной серии', async ({ page }) => {
  const saves = new SaveService(new StorageService(null));
  saves.startNew();
  saves.skipTutorial();
  saves.beginCareer('kim');
  settleCareerRound(saves, 'enemy');
  const career = saves.activeCareer!;
  const endless = saves.beginEndless()!;
  const enemy = opponentAt(2, endless.id);
  const session = {
    ...saves.current,
    activeCareer: { ...career, hp: 20, elapsedMs: 89_950, playerX: COMBAT.minX, enemyX: COMBAT.maxX },
    activeRun: { ...endless, wins: 2, hp: 20, enemyHP: enemy.maxHP, enemyStamina: enemy.stamina,
      elapsedMs: 89_850, playerX: COMBAT.minX, enemyX: COMBAT.maxX },
  };
  await page.addInitScript(({ key, value }) => {
    if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(value));
  }, { key: GAME.storage.session, value: session });

  await page.goto(published);
  await page.locator('#continue-game').click();
  await expect.poll(() => goals(page, 'game_started')).toEqual([goalCall('game_started', { entry_mode: 'continue' })]);
  await page.keyboard.press('e');
  await page.locator('#career-resume').click();
  await expect(page.getByRole('heading', { name: 'Поражение', exact: true })).toBeVisible();
  expect(await goals(page, 'fight_lost')).toEqual([goalCall('fight_lost', { mode: 'career', opponent_id: 'kim' })]);
  expect(await goals(page, 'fight_started')).toEqual([]);

  await page.reload();
  await page.locator('#continue-game').click();
  await expect(page.locator('#world-focus')).toHaveAttribute('data-player-x', /\d+/);
  await page.keyboard.press('e');
  await page.locator('#career-start').click();
  await expect(page.locator('#combat-focus')).toHaveAttribute('data-phase', 'fighting');
  expect(await goals(page, 'fight_started')).toEqual([
    goalCall('fight_started', { mode: 'career', opponent_id: 'kim', style_id: 'boxing', style_source: 'default' }),
  ]);
  expect(await goals(page, 'fight_retried')).toEqual([
    goalCall('fight_retried', { mode: 'career', opponent_id: 'kim', seconds_since_loss: expect.any(Number) }),
  ]);
  expect(await goals(page, 'career_first_match_started')).toEqual([]);
  await page.keyboard.press('Escape');
  await page.locator('#pause-exit').click();

  await startEndless(page);
  await expect(page.locator('#result-return')).toBeVisible();
  expect(await goals(page, 'endless_run_finished')).toEqual([goalCall('endless_run_finished', { wins: 2, end_reason: 'timeout' })]);
  expect(await goals(page, 'endless_first_record')).toEqual([goalCall('endless_first_record', { wins: 2 })]);
  expect(await goals(page, 'fight_lost')).toEqual([goalCall('fight_lost', { mode: 'endless' })]);
  const [segment] = await goals(page, 'training_time_recorded');
  expect(segment[3].activity).toBe('endless');
  expect(segment[3].active_ms).toBeGreaterThan(0);
  expect(segment[3].active_ms).toBeLessThanOrEqual(151);
});
