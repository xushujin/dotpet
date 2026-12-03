import { test, expect, type Page } from '@playwright/test';

const state = (page: Page) =>
  page.evaluate(() => JSON.parse(localStorage.getItem('dotpet.save.v1')!));

test('care, wishes, sleep, and reload preserve the pet', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/');
  await expect(page.getByRole('heading', { name: '海边的小屋' })).toBeVisible();
  await page.locator('[data-action="feed"]').click();
  await expect(page.locator('#shell-count')).toHaveText('21');
  await page.keyboard.press('2');
  await page.keyboard.press('3');
  await expect(page.locator('#wishes-count')).toHaveText('3 / 3');
  await expect(page.locator('#shell-count')).toHaveText('37');
  await page.keyboard.press('4');
  await expect(page.locator('[data-action="feed"]')).toBeDisabled();
  await expect(page.locator('[data-action="sleep"]')).toContainText('叫醒');
  await page.reload();
  await expect(page.locator('#mood-label')).toHaveText('做着好梦');
  await page.locator('[data-action="sleep"]').click();
  await expect(page.locator('[data-action="pet"]')).toBeEnabled();
  await expect(page.locator('[data-action="feed"] .action-detail')).toContainText('秒');
  expect((await state(page)).xp).toBe(25);
  await page.getByRole('link', { name: '成长日记', exact: true }).click();
  await expect(page.locator('.journal-entry')).toHaveCount(4);
  expect(errors).toEqual([]);
});

test('rename safely, change palette, and sync other windows', async ({ page, context }) => {
  await page.goto('/');
  await page.getByRole('button', { name: '修改宠物名字' }).click();
  await page.getByLabel('小螃蟹的名字').fill('<b>蟹蟹</b>');
  await page.getByRole('button', { name: '就叫这个名字' }).click();
  await expect(page.locator('#pet-title')).toHaveText('<b>蟹蟹</b>');
  await expect(page.locator('#pet-title b')).toHaveCount(0);
  const other = await context.newPage();
  await other.goto('/?window=pet');
  await expect(other.locator('[data-pet-name]')).toHaveText('<b>蟹蟹</b>');
  await page.getByRole('link', { name: '宠物图鉴' }).click();
  await page.locator('[data-palette="blue"]').click();
  await expect(page.locator('[data-palette="blue"]')).toHaveAttribute('aria-pressed', 'true');
  expect((await state(other)).palette).toBe('blue');
  await other.locator('#widget-canvas').click();
  await page.goto('/');
  await expect(page.locator('#affection-number')).toHaveText('2');
  await expect(page.locator('#palette-name')).toHaveText('蓝莓小蟹');
});

test('focus survives reload, rewards once, and cancellation gives no reward', async ({ page }) => {
  await page.clock.install();
  await page.goto('/');
  await page.locator('.focus-button').click();
  await page.getByRole('button', { name: '15 分钟', exact: true }).click();
  await page.locator('#focus-start').click();
  await expect.poll(async () => (await state(page)).focus.endAt).not.toBeNull();
  const endAt = (await state(page)).focus.endAt;
  await page.reload();
  await expect(page.locator('#focus-button-label')).toHaveText(/^(15:00|14:\d{2})$/);
  expect((await state(page)).focus.endAt).toBe(endAt);
  await page.clock.fastForward(15 * 60_000 + 1_000);
  await expect(page.locator('#shell-count')).toHaveText('32');
  expect((await state(page)).totals.focus).toBe(15);
  await page.clock.fastForward(10_000);
  await expect(page.locator('#shell-count')).toHaveText('32');
  await page.locator('.focus-button').click();
  await page.locator('#focus-start').click();
  await page.locator('#focus-cancel').click();
  await expect.poll(async () => (await state(page)).focus.endAt).toBeNull();
  expect((await state(page)).shells).toBe(32);
});

test('settings, export/import, and browser desktop preview work', async ({ page }) => {
  await page.goto('/#settings');
  await page.getByRole('checkbox', { name: '减少动态效果' }).check();
  await page.reload();
  await expect(page.getByRole('checkbox', { name: '减少动态效果' })).toBeChecked();
  const exported = await state(page);
  const downloading = page.waitForEvent('download');
  await page.getByRole('button', { name: '导出存档' }).click();
  const download = await downloading;
  expect(download.suggestedFilename()).toMatch(/^dotpet-.*\.json$/);
  exported.name = '海盐';
  await page.locator('#import-file').setInputFiles({
    name: 'dotpet.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(exported)),
  });
  await expect(page.getByRole('dialog')).toContainText('海盐');
  await page.getByRole('button', { name: '恢复存档', exact: true }).click();
  await expect(page.locator('.setting-copy').last()).toContainText('海盐');
  await page.locator('#import-file').setInputFiles({
    name: 'broken.json',
    mimeType: 'application/json',
    buffer: Buffer.from('{broken'),
  });
  await expect(page.locator('#toast')).toContainText('无法读取');
  expect((await state(page)).name).toBe('海盐');
  await page.getByRole('link', { name: '我的小屋', exact: true }).click();
  await page.getByRole('button', { name: '放到桌面' }).click();
  await expect(page.getByRole('dialog')).toContainText('浏览器预览');
  await page.locator('#modal [data-action="pet"]').click();
  await expect.poll(async () => (await state(page)).totals.pet).toBe(1);
});

test('small screens have usable navigation and no horizontal overflow', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  for (const section of ['home', 'collection', 'journal', 'settings']) {
    await page.locator(`a[data-page="${section}"]`).click();
    await expect(page.locator('h1')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      390,
    );
  }
  await page.locator('a[data-page="home"]').click();
  await page.locator('[data-action="pet"]').click();
  await expect(page.locator('#affection-number')).toHaveText('2');
});

test('repeated petting stays friendly and the reward cooldown expires visibly', async ({
  page,
}) => {
  await page.clock.install();
  await page.goto('/');
  await page.locator('[data-action="pet"]').click();
  await expect(page.locator('[data-action="pet"] .cooldown-label')).toHaveText('5s');
  await page.locator('[data-action="pet"]').click();
  await expect(page.locator('#pet-bubble')).toContainText('再靠近');
  expect((await state(page)).xp).toBe(5);
  await page.clock.fastForward(5_100);
  await expect(page.locator('[data-action="pet"] .cooldown-label')).toBeHidden();
  await page.locator('[data-action="pet"]').click();
  await expect(page.locator('#xp-text')).toHaveText('10 / 40 XP');
});

test('a damaged current save restores its backup and preserves the damaged data', async ({
  page,
}) => {
  await page.goto('/');
  await page.locator('[data-action="pet"]').click();
  await page.locator('[data-action="play"]').click();
  await expect(page.locator('#xp-text')).toHaveText('17 / 40 XP');
  const backup = await page.evaluate(() => localStorage.getItem('dotpet.backup.v1'));
  await page.evaluate(() => localStorage.setItem('dotpet.save.v1', '{damaged'));
  await page.reload();
  await expect(page.locator('#storage-notice')).toContainText('自动备份恢复');
  expect((await state(page)).xp).toBe(JSON.parse(backup!).xp);
  expect(await page.evaluate(() => localStorage.getItem('dotpet.damaged.v1'))).toBe('{damaged');
});

test('failed storage writes retain all care in memory for export', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => {
    Storage.prototype.setItem = () => {
      throw new DOMException('full', 'QuotaExceededError');
    };
  });
  await page.locator('[data-action="pet"]').click();
  await page.locator('[data-action="play"]').click();
  await expect(page.locator('#xp-text')).toHaveText('17 / 40 XP');
  await expect(page.locator('#storage-notice')).toContainText('无法写入');
  const downloading = page.waitForEvent('download');
  await page.goto('#settings');
  await page.getByRole('button', { name: '导出存档' }).click();
  const stream = await (await downloading).createReadStream();
  const chunks = [];
  for await (const chunk of stream!) chunks.push(chunk);
  expect(JSON.parse(Buffer.concat(chunks).toString()).xp).toBe(17);
});

test('simultaneous care in two windows preserves both actions', async ({ page, context }) => {
  await page.goto('/');
  const other = await context.newPage();
  await other.goto('/?window=pet');
  await expect(other.locator('#widget-canvas')).toBeVisible();
  await Promise.all([
    page.evaluate(() =>
      (document.querySelector('[data-action="feed"]') as HTMLButtonElement).click(),
    ),
    other.evaluate(() =>
      (document.querySelector('[data-action="play"]') as HTMLButtonElement).click(),
    ),
  ]);
  await expect.poll(async () => (await state(page)).xp).toBe(20);
  expect((await state(page)).totals).toMatchObject({ feed: 1, play: 1 });
  expect((await state(page)).shells).toBe(24);
});

test('night ambience and a long name fit the cabin and the desktop widget', async ({
  page,
  context,
}) => {
  await page.clock.install({ time: new Date(2026, 11, 2, 22) });
  await page.goto('/');
  await expect(page.locator('.scene-wrap')).toHaveAttribute('data-phase', 'night');
  await expect(page.locator('#scene-weather')).toContainText('夜色');
  await page.getByRole('button', { name: '修改宠物名字' }).click();
  await page.getByLabel('小螃蟹的名字').fill('一只热爱工作的小小螃蟹蟹');
  await page.getByRole('button', { name: '就叫这个名字' }).click();
  const other = await context.newPage();
  await other.setViewportSize({ width: 280, height: 340 });
  await other.goto('/?window=pet');
  const before = await other.locator('#widget-canvas').boundingBox();
  await other.locator('#widget-canvas').click();
  await expect(other.locator('#pet-bubble')).toContainText('小钳子');
  const after = await other.locator('#widget-canvas').boundingBox();
  expect(after?.y).toBe(before?.y);
  expect(await other.evaluate(() => document.documentElement.scrollWidth)).toBe(280);
});

test('outfits persist, sync to the companion, and unlock through growth', async ({
  page,
  context,
}) => {
  await page.clock.install();
  await page.goto('/');
  await page.getByRole('button', { name: '小蟹衣橱' }).click();
  await expect(page.locator('#wardrobe-count')).toHaveText('2 / 4 已解锁');
  await expect(page.locator('[data-accessory="sprout"]')).toBeDisabled();
  const original = await state(page);
  await page.locator('[data-accessory="ribbon"]').click();
  await expect(page.locator('[data-accessory="ribbon"]')).toHaveAttribute('aria-pressed', 'true');
  expect((await state(page)).shells).toBe(original.shells);
  await page.getByRole('button', { name: '关闭弹窗' }).click();
  const other = await context.newPage();
  await other.goto('/?window=pet');
  await expect.poll(async () => (await state(other)).accessory).toBe('ribbon');
  await page.reload();
  await expect(page.locator('#outfit-name')).toHaveText('小红领结');
  // Reach the real level boundary by caring rather than editing the saved XP.
  for (let index = 0; index < 8; index++) {
    await page.locator('[data-action="pet"]').click();
    await expect.poll(async () => (await state(page)).xp).toBe((index + 1) * 5);
    await page.clock.fastForward(5_100);
  }
  await page.getByRole('button', { name: /小蟹衣橱/ }).click();
  await expect(page.locator('[data-accessory="sprout"]')).toBeEnabled();
  await page.locator('[data-accessory="sprout"]').click();
  await expect.poll(async () => (await state(other)).accessory).toBe('sprout');
  await expect(page.locator('#wardrobe-count')).toHaveText('3 / 4 已解锁');
});

test('reduced motion draws on interaction but does not keep repainting the same frame', async ({
  page,
}) => {
  await page.clock.install();
  await page.addInitScript(() => {
    const clear = CanvasRenderingContext2D.prototype.clearRect;
    CanvasRenderingContext2D.prototype.clearRect = function (...args) {
      if (this.canvas.id === 'beach-canvas')
        this.canvas.dataset.draws = String(Number(this.canvas.dataset.draws ?? 0) + 1);
      return clear.apply(this, args);
    };
  });
  await page.goto('/#settings');
  await page.getByRole('checkbox', { name: '减少动态效果' }).check();
  await page.locator('[data-page="home"]').click();
  const draws = () => page.locator('#beach-canvas').getAttribute('data-draws');
  const initial = await draws();
  await page.clock.runFor(1500);
  expect(await draws()).toBe(initial);
  await page.locator('[data-action="pet"]').click();
  await expect.poll(draws).not.toBe(initial);
  const reacting = await draws();
  await page.clock.runFor(1000);
  expect(await draws()).toBe(reacting);
  await page.clock.runFor(3500);
  expect(Number(await draws())).toBe(Number(reacting) + 1);
});

for (const closeMethod of ['Escape', 'close button', 'save'] as const) {
  test(`a modal pauses the scene and ${closeMethod} resumes animation`, async ({ page }) => {
    await page.clock.install();
    await page.addInitScript(() => {
      const clear = CanvasRenderingContext2D.prototype.clearRect;
      CanvasRenderingContext2D.prototype.clearRect = function (...args) {
        if (this.canvas.id === 'beach-canvas')
          this.canvas.dataset.draws = String(Number(this.canvas.dataset.draws ?? 0) + 1);
        return clear.apply(this, args);
      };
    });
    await page.goto('/');
    const trigger = page.getByRole('button', { name: '修改宠物名字' });
    await trigger.click();
    await expect(page.getByRole('dialog')).toBeVisible();
    const draws = async () =>
      Number(await page.locator('#beach-canvas').getAttribute('data-draws'));
    const initial = await draws();
    await page.clock.runFor(1000);
    expect(await draws()).toBe(initial);
    if (closeMethod === 'Escape') await page.keyboard.press('Escape');
    else if (closeMethod === 'close button')
      await page.getByRole('button', { name: '关闭弹窗' }).click();
    else {
      await page.getByLabel('小螃蟹的名字').fill('海盐');
      await page.getByRole('button', { name: '就叫这个名字' }).click();
    }
    // Advancing mocked timers does not flush native dialog/observer events.
    await expect(page.getByRole('dialog')).toBeHidden();
    await expect(trigger).toBeFocused();
    await expect
      .poll(async () => {
        await page.clock.runFor(100);
        return draws();
      })
      .toBeGreaterThan(initial);
    const resumed = await draws();
    await page.clock.runFor(500);
    expect(await draws()).toBeGreaterThan(resumed);
  });
}

test('scrolling the pet out of view stops drawing and returning resumes it', async ({ page }) => {
  await page.addInitScript(() => {
    const clear = CanvasRenderingContext2D.prototype.clearRect;
    CanvasRenderingContext2D.prototype.clearRect = function (...args) {
      if (this.canvas.id === 'beach-canvas')
        this.canvas.dataset.draws = String(Number(this.canvas.dataset.draws ?? 0) + 1);
      return clear.apply(this, args);
    };
  });
  await page.setViewportSize({ width: 390, height: 500 });
  await page.goto('/');
  const draws = () => page.locator('#beach-canvas').getAttribute('data-draws');
  await page.locator('.memory-card').scrollIntoViewIfNeeded();
  await page.evaluate(
    () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
  );
  const stopped = await draws();
  await page.waitForTimeout(500);
  expect(await draws()).toBe(stopped);
  await page.locator('#beach-canvas').scrollIntoViewIfNeeded();
  await expect.poll(async () => Number(await draws())).toBeGreaterThan(Number(stopped));
});
