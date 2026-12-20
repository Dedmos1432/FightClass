import { expect, test, type Page } from '@playwright/test';
import { GAME } from '../src/config/game';
import { SaveService } from '../src/services/SaveService';
import { StorageService } from '../src/services/StorageService';
import { settleCareerRound } from './helpers/career';
import { walkTo } from './helpers/walkTo';
import type { Wardrobe } from '../src/config/playerSkins';

interface AdCallbacks {
  onOpen?(): void;
  onRewarded?(): void;
  onClose?(shown?: boolean): void;
  onError?(error: object): void;
}
interface AdProbe {
  rewardCalls: number;
  fullCalls: number;
  reward: AdCallbacks;
  full: AdCallbacks;
}

async function mockAdvertising(page: Page): Promise<void> {
  await page.route('**/sdk.js', route => route.fulfill({
    contentType: 'application/javascript',
    body: `window.__ads={rewardCalls:0,fullCalls:0,reward:{},full:{}};
      window.YaGames={init:async()=>({
        environment:{i18n:{lang:'ru'}},
        features:{LoadingAPI:{ready(){}},GameplayAPI:{start(){},stop(){}}},
        on(){},off(){},getPlayer:async()=>({getData:async()=>({}),setData:async()=>{}}),
        adv:{
          showRewardedVideo({callbacks}){window.__ads.rewardCalls++;window.__ads.reward=callbacks;},
          showFullscreenAdv({callbacks}){window.__ads.fullCalls++;window.__ads.full=callbacks;}
        }
      })};`,
  }));
}

async function seed(page: Page, mode?: 'career' | 'endless'): Promise<void> {
  const saves = new SaveService(new StorageService(null));
  saves.startNew();
  saves.skipTutorial();
  if (mode === 'career') {
    saves.beginCareer('kim');
    settleCareerRound(saves, 'player');
    settleCareerRound(saves, 'player');
  } else if (mode === 'endless') {
    const run = saves.beginEndless()!;
    saves.checkpointEndless(run.id, { ...run, hp: 0 });
    saves.updateLobby({ x: 1468 });
  }
  await page.addInitScript(({ key, value }) => {
    if (!localStorage.getItem(key)) localStorage.setItem(key, JSON.stringify(value));
  }, { key: GAME.storage.session, value: saves.current });
}

const saved = (page: Page) => page.evaluate(key => JSON.parse(localStorage.getItem(key)!) as {
  stats: { maxHP: number; stamina: number; damage: number };
  rewardedTraining?: { claims: number };
  wardrobe?: Wardrobe;
}, GAME.storage.session);

async function lobby(page: Page): Promise<void> {
  await page.goto('/');
  await page.locator('#continue-game').click();
  await expect(page.locator('#ui')).toHaveAttribute('data-screen', 'lobby');
}

async function rewardCallbacks(page: Page, result: 'reward' | 'closed' | 'error'): Promise<void> {
  await page.evaluate(result => {
    const callbacks = (window as unknown as { __ads: AdProbe }).__ads.reward;
    callbacks.onOpen?.();
    if (result === 'reward') {
      callbacks.onRewarded?.();
      callbacks.onRewarded?.();
    }
    if (result === 'error') callbacks.onError?.({ message: 'No advertisement available' });
    callbacks.onClose?.(result !== 'error');
  }, result);
}

test('видео даёт одну сохранённую награду, перезагрузка сохраняет трёхминутный перерыв', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await mockAdvertising(page); await seed(page); await lobby(page);
  const before = await saved(page);
  await page.locator('#training-ad').click();
  await expect(page.locator('.reward-training-dialog')).toBeVisible();
  const hp = Number((await page.locator('#reward-hp').textContent())!.replace(/[^\d]/g, ''));
  const stamina = Number((await page.locator('#reward-stamina').textContent())!.replace(/[^\d]/g, ''));
  const damage = Number((await page.locator('#reward-damage').textContent())!.replace(/[^\d]/g, ''));
  await page.locator('#reward-watch').click();
  await expect(page.locator('#ui')).toHaveAttribute('inert', '');
  await page.keyboard.press('Escape');
  await expect(page.locator('.reward-training-dialog')).toBeVisible();
  await rewardCallbacks(page, 'reward');
  await expect(page.locator('#ui')).not.toHaveAttribute('inert', '');
  const after = await saved(page);
  expect(after.stats).toMatchObject({ maxHP: before.stats.maxHP + hp, stamina: before.stats.stamina + stamina, damage: before.stats.damage + damage });
  expect(after.rewardedTraining?.claims).toBe(1);
  await page.reload(); await page.locator('#continue-game').click();
  expect((await saved(page)).stats).toEqual(after.stats);
  await expect(page.locator('#training-ad')).toBeVisible();
  if (await page.locator('#training-ad').isEnabled()) {
    await page.locator('#training-ad').click();
    await expect(page.locator('#reward-watch')).toBeDisabled();
  }
  expect(await page.evaluate(() => (window as unknown as { __ads: AdProbe }).__ads.rewardCalls)).toBe(0);
  expect(errors).toEqual([]);
});

test('закрытие видео и ошибка оставляют характеристики прежними и освобождают ввод', async ({ page }) => {
  await mockAdvertising(page); await seed(page); await lobby(page);
  const before = (await saved(page)).stats;
  for (const result of ['closed', 'error'] as const) {
    await page.locator('#training-ad').click();
    await page.locator('#reward-watch').click();
    await rewardCallbacks(page, result);
    await expect(page.locator('#ui')).not.toHaveAttribute('inert', '');
    expect((await saved(page)).stats).toEqual(before);
    if (await page.locator('.reward-training-dialog').isVisible()) await page.keyboard.press('Escape');
  }
  expect(await page.evaluate(() => (window as unknown as { __ads: AdProbe }).__ads.rewardCalls)).toBe(2);
});

test('без SDK лобби работает и рекламная кнопка скрыта', async ({ page }) => {
  await page.route('**/sdk.js', route => route.abort());
  await seed(page); await lobby(page);
  await expect(page.locator('#training-ad')).toBeHidden();
  await page.locator('#choose-skin').click();
  await expect(page.locator('[data-skin-action="skin-new-year"]')).toBeDisabled();
  await expect(page.locator('.wardrobe-feedback')).toContainText('доступны в Яндекс Играх');
  await page.getByRole('button', { name: 'Закрыть выбор скина' }).click();
  await page.locator('#lobby-settings').click();
  await expect(page.getByRole('dialog', { name: 'Настройки' })).toBeVisible();
});

test('скины: независимые просмотры, завершение, сохранение и применение в игре', async ({ page }) => {
  test.setTimeout(150_000);
  const errors: string[] = [], textures: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('response', response => {
    if (response.ok() && /\/assets\/skin-.*\.webp$/.test(response.url())) textures.push(response.url());
  });
  await mockAdvertising(page); await seed(page); await lobby(page);
  const stats = (await saved(page)).stats;
  expect(textures).toEqual([]);
  const card = (skin: string) => page.locator(`[data-skin-id="${skin}"]`);
  const click = async (skin: string) => { await card(skin).getByRole('button').click(); };
  const open = async () => { await page.getByRole('button', { name: 'Сменить скин' }).click(); };
  const world = page.locator('#world-focus');
  const funny = 'skin-funny', holiday = 'skin-new-year';

  await open();
  await expect(card(holiday)).toContainText('0 / 1');
  await expect(card(funny)).toContainText('0 / 3');
  await click(funny); await rewardCallbacks(page, 'closed');
  await expect(card(funny)).toContainText('0 / 3');
  await click(funny); await rewardCallbacks(page, 'error');
  await expect(card(funny)).toContainText('0 / 3');
  await click(holiday); await rewardCallbacks(page, 'reward');
  await expect(card(holiday)).toContainText('Открыт');
  await expect(card(funny)).toContainText('0 / 3');
  await click(holiday);
  await expect(world).toHaveAttribute('data-animation', /^skin-new-year-idle/);

  await open();
  await click(funny); await rewardCallbacks(page, 'reward');
  await expect(card(funny)).toContainText('1 / 3');
  expect((await saved(page)).wardrobe?.watched).toEqual({ [holiday]: 1, [funny]: 1 });
  await page.reload();
  await page.locator('#continue-game').click();
  await expect(world).toHaveAttribute('data-animation', /^skin-new-year-idle/);
  await open();
  await expect(card(funny)).toContainText('1 / 3');
  await click(funny); await rewardCallbacks(page, 'reward');
  await expect(card(funny)).toContainText('2 / 3');
  await click(funny); await rewardCallbacks(page, 'reward');
  await expect(card(funny)).toContainText('Открыт');
  await click(funny);
  await expect(world).toHaveAttribute('data-animation', /^skin-funny-idle/);
  expect((await saved(page)).wardrobe?.equipped).toBe(funny);
  expect((await saved(page)).stats).toEqual(stats);
  expect((await saved(page)).rewardedTraining).toBeUndefined();

  await walkTo(page, 457); await page.keyboard.press('e');
  await expect(page.locator('#ui')).toHaveAttribute('data-screen', 'gym');
  await expect(world).toHaveAttribute('data-animation', /^skin-funny-idle/);
  await walkTo(page, 1180); await page.keyboard.press('e');
  await page.locator('#bench-tutorial-start').click();
  await expect(page.locator('#bench-workout')).toHaveAttribute('data-phase', 'pressing');
  expect(textures.some(url => url.includes('skin-funny-gym-atlas'))).toBe(true);
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: /Вернуться к тренировкам/ }).click();
  await page.keyboard.press('Escape');
  await expect(page.locator('#ui')).toHaveAttribute('data-screen', 'lobby');

  await walkTo(page, 960); await page.keyboard.press('e');
  await page.locator('#career-start').click();
  await expect(page.locator('#combat-focus')).toHaveAttribute('data-phase', 'fighting');
  expect(textures.some(url => /skin-funny-0-.*\.webp$/.test(url))).toBe(true);
  await page.keyboard.press('q');
  await expect(page.locator('#combat-focus')).toHaveAttribute('data-player-action', 'attack');
  expect(errors).toEqual([]);
});

test.describe('мобильный гардероб', () => {
  test.use({ hasTouch: true, viewport: { width: 568, height: 320 } });

  test('обе карточки открытия помещаются на маленьком экране', async ({ page }) => {
    await mockAdvertising(page); await seed(page); await lobby(page);
    await page.locator('#choose-skin').tap();
    const dialog = page.getByRole('dialog', { name: 'Скины' });
    await expect(dialog.getByRole('button', { name: 'Смотреть рекламу · Новогодний' })).toBeInViewport();
    await expect(dialog.getByRole('button', { name: 'Смотреть рекламу · Чудак' })).toBeInViewport();
    await expect.poll(() => dialog.locator('img').evaluateAll(images =>
      images.every(img => img instanceof HTMLImageElement && img.complete && img.naturalWidth > 0))).toBe(true);
    expect(await dialog.evaluate(node => node.scrollHeight - node.clientHeight)).toBeLessThanOrEqual(1);
    await page.screenshot({ path: 'test-results/wardrobe-mobile.png' });
  });
});

for (const destination of ['lobby', 'retry'] as const) test(`карьерный результат: реклама завершает переход ${destination} после ошибки один раз`, async ({ page }) => {
  await page.clock.install();
  await mockAdvertising(page); await seed(page, 'career'); await lobby(page);
  await page.keyboard.press('e');
  await page.locator('#career-resume').click();
  await expect(page.locator('#career-result-lobby')).toBeVisible();
  await page.clock.fastForward(180_100);
  await page.locator(`#career-result-${destination}`).click();
  await expect.poll(() => page.evaluate(() => (window as unknown as { __ads: AdProbe }).__ads.fullCalls)).toBe(1);
  await expect(page.locator('#ui')).toHaveAttribute('data-screen', 'career-fight');
  await page.evaluate(() => {
    const callbacks = (window as unknown as { __ads: AdProbe }).__ads.full;
    callbacks.onError?.({ message: 'Advertising unavailable' });
    callbacks.onClose?.(false);
  });
  await expect(page.locator('#ui')).toHaveAttribute('data-screen', destination === 'lobby' ? 'lobby' : 'career-fight');
  await expect(page.locator('#career-result-lobby')).toHaveCount(0);
  await expect(page.locator('#ui')).not.toHaveAttribute('inert', '');
  expect((await saved(page)).rewardedTraining?.claims ?? 0).toBe(0);
});

test('завершённая бесконечная серия вызывает рекламу по кнопке выхода, отсутствие показа не мешает переходу', async ({ page }) => {
  await page.clock.install();
  await mockAdvertising(page); await seed(page, 'endless'); await lobby(page);
  await page.keyboard.press('e');
  await walkTo(page, 960); await page.keyboard.press('e');
  await expect(page.locator('#result-return')).toBeVisible();
  expect(await page.evaluate(() => (window as unknown as { __ads: AdProbe }).__ads.fullCalls)).toBe(0);
  await page.clock.fastForward(180_100);
  await page.locator('#result-return').click();
  await expect.poll(() => page.evaluate(() => (window as unknown as { __ads: AdProbe }).__ads.fullCalls)).toBe(1);
  await page.evaluate(() => (window as unknown as { __ads: AdProbe }).__ads.full.onClose?.(false));
  await expect(page.locator('#ui')).toHaveAttribute('data-screen', 'lobby');
});

test.describe('рекламная прокачка на телефоне', () => {
  test.use({ hasTouch: true, isMobile: true, screen: { width: 390, height: 844 }, viewport: { width: 844, height: 390 } });
  test('кнопка и окно с наградой помещаются в альбомный экран', async ({ page }) => {
    await mockAdvertising(page); await seed(page); await lobby(page);
    const button = page.locator('#training-ad');
    await expect(button).toBeVisible(); await button.tap();
    const dialog = page.locator('.reward-training-dialog');
    const watch = page.locator('#reward-watch');
    await expect(dialog).toBeVisible(); await expect(watch).toBeVisible();
    for (const viewport of [{ width: 844, height: 390 }, { width: 568, height: 320 }]) {
      await page.setViewportSize(viewport);
      const rect = (await dialog.boundingBox())!;
      expect(rect.x).toBeGreaterThanOrEqual(0); expect(rect.y).toBeGreaterThanOrEqual(0);
      expect(rect.x + rect.width).toBeLessThanOrEqual(viewport.width + 1);
      expect(rect.y + rect.height).toBeLessThanOrEqual(viewport.height + 1);
      expect(await dialog.evaluate(node => node.scrollHeight > node.clientHeight)).toBe(false);
    }
  });
});
