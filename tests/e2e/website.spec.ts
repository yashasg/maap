import { expect, type Page, test } from '@playwright/test';
import { colord, extend } from 'colord';
import a11y from 'colord/plugins/a11y';
import mix from 'colord/plugins/mix';
import { addWebsite, deleteWebsite, loginPage } from './helpers';

extend([a11y, mix]);

function websiteCard(page: Page, name: string) {
  return page.getByTestId('website-card').filter({ hasText: name });
}

// Opens the website's settings page from its card and returns the website ID from the URL.
async function openSettings(page: Page, name: string) {
  await websiteCard(page, name).getByTestId('link-button-edit').click();
  await expect(page).toHaveURL(/\/websites\/[^/]+\/settings$/);

  return new URL(page.url()).pathname.split('/')[2];
}

test.describe('Website tests', () => {
  for (const colorScheme of ['light', 'dark'] as const) {
    test.describe(`${colorScheme} touch workspace`, () => {
      test.use({ colorScheme, hasTouch: true, viewport: { width: 390, height: 844 } });

      test('keeps the empty folder name distinguishable after Tab', async ({ page, request }) => {
        await loginPage(page, request);
        await page.goto('/websites');
        await page.getByRole('button', { name: 'New folder' }).tap();
        const input = page.getByLabel('Folder name');
        await expect(input).toBeFocused();
        const field = await input.boundingBox();
        const cancel = await page.getByRole('button', { name: 'Cancel' }).boundingBox();
        expect(field.height).toBeGreaterThanOrEqual(44);
        expect(cancel.y - field.y - field.height).toBeGreaterThanOrEqual(12);
        await page.keyboard.press('Tab');
        await expect(input).not.toBeFocused();
        await expect(page.locator('html')).toHaveAttribute('data-theme', colorScheme);
        const colors = await input.evaluate(el => ({
          border: getComputedStyle(el).borderColor,
          fill: getComputedStyle(el).backgroundColor,
          dialog: getComputedStyle(el.closest('[role="dialog"]')).backgroundColor,
        }));
        const border = colord(colors.border);
        const painted = colord(colors.fill).mix(border.alpha(1), border.alpha(), 'rgb');
        expect(painted.contrast(colors.fill)).toBeGreaterThanOrEqual(3);
        expect(painted.contrast(colors.dialog)).toBeGreaterThanOrEqual(3);
      });
    });
  }

  test('keeps mobile selection reachable and recovers failed moves without repeating successes', async ({
    page,
  }) => {
    const sites = Array.from({ length: 8 }, (_, i) => ({
      id: `aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa${i}`,
      name: `Docs ${i}`,
      domain: 'app.ios',
    }));
    const moved = new Set<string>();
    const attempts: string[] = [];
    await page.route('**/api/**', route => {
      const request = route.request();
      const path = new URL(request.url()).pathname;
      if (path === '/api/auth/verify') {
        return route.fulfill({ json: { id: 'reader', username: 'reader', role: 'user' } });
      }
      if (path === '/api/workspace-folders') {
        if (request.method() === 'PUT') {
          const { websiteId, folderId } = request.postDataJSON();
          const firstAttempt = !attempts.includes(websiteId);
          attempts.push(websiteId);
          if (websiteId === sites[0].id && firstAttempt) {
            return route.fulfill({ status: 500, json: { error: { message: 'Unavailable' } } });
          }
          if (folderId) moved.add(websiteId);
          else moved.delete(websiteId);
        }
        return route.fulfill({
          json: {
            folders: [{ id: 'beta', name: 'Beta' }],
            assignments: [...moved].map(websiteId => ({ websiteId, folderId: 'beta' })),
          },
        });
      }
      const data = path.endsWith('/websites') ? sites : [];
      return route.fulfill({ json: { data, count: data.length } });
    });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/websites');
    const search = page.getByRole('searchbox', { name: 'Search apps' });
    await search.pressSequentially('Docs');
    await expect(page).toHaveURL(/search=Docs/);
    await expect(search).toHaveValue('Docs');
    await expect(page.getByText('8 of 8 apps and websites')).toBeVisible();

    async function checkReverseTab(bulk: boolean) {
      const last = bulk
        ? page.getByRole('checkbox', { name: 'Select Docs 7' })
        : page.getByRole('combobox', { name: 'Move Docs 7 to folder' });
      await last.scrollIntoViewIfNeeded();
      await last.focus();
      const stickyBottom = bulk
        ? await page
            .getByRole('group', { name: 'Move selected apps' })
            .evaluate(el => el.parentElement.getBoundingClientRect().bottom)
        : await page.getByRole('banner').evaluate(el => el.getBoundingClientRect().bottom);
      for (let i = 0; i < 14; i++) {
        await page.keyboard.press('Shift+Tab');
        const top = await page
          .locator('article :focus')
          .evaluate(el => el.getBoundingClientRect().top);
        expect(top).toBeGreaterThanOrEqual(stickyBottom);
      }
    }

    await checkReverseTab(false);
    await page.getByRole('button', { name: 'Select apps', exact: true }).click();
    await page.getByRole('button', { name: 'Select all visible' }).click();
    await checkReverseTab(true);
    const move = page.getByRole('button', { name: 'Move', exact: true });
    await expect(move).toBeInViewport({ ratio: 1 });
    await page.getByRole('combobox', { name: 'Folder', exact: true }).selectOption('beta');
    await move.click();
    await expect(page.getByText('Moved 7 items to Beta.')).toBeInViewport();
    await expect(page.getByRole('button', { name: 'Retry failed' })).toBeInViewport();
    await page.getByRole('button', { name: 'Retry failed' }).click();
    await expect(page.getByText('Moved 1 item to Beta.')).toBeVisible();
    expect(attempts).toHaveLength(9);
    expect(moved.size).toBe(8);
    await page.getByRole('button', { name: 'Undo' }).click();
    await expect(page.getByText('Restored 1 item to its previous folder.')).toBeVisible();
    expect(moved.has(sites[0].id)).toBe(false);
  });

  test('apps use the workspace width and long domains leave room for app names', async ({
    page,
  }) => {
    const site = {
      id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
      name: 'NorthwindDocumentationForDevelopers',
      domain: 'documentation.northwind-developers.example.com',
    };
    await page.route('**/api/**', route => {
      const path = new URL(route.request().url()).pathname;
      if (path === '/api/auth/verify') {
        return route.fulfill({ json: { id: 'reader', username: 'reader', role: 'user' } });
      }
      const data = path.endsWith('/websites') ? [site] : [];
      return route.fulfill({ json: { data, count: data.length } });
    });
    await page.goto('/websites');
    const apps = page.getByRole('region', { name: 'Apps' });
    const name = apps.getByRole('link', { name: site.name, exact: true });
    await expect(name).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    for (const width of [1440, 960, 390, 320]) {
      await page.setViewportSize({ width, height: 844 });
      if (width === 320) {
        await page.evaluate(() => {
          document.documentElement.dir = 'rtl';
        });
      }
      expect(await apps.evaluate(el => el.clientWidth)).toBe(
        await page.locator('main header').evaluate(el => el.clientWidth),
      );
      for (const text of [name, apps.getByText(site.domain, { exact: true })]) {
        expect(await text.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
      }
      expect(await page.locator('main').evaluate(el => el.scrollWidth)).toBeLessThanOrEqual(width);
      if (width === 390) {
        await expect(page.getByRole('heading', { level: 1, name: 'reader' })).toBeAttached();
        expect(
          await websiteCard(page, site.name).evaluate(el => el.getBoundingClientRect().top),
        ).toBeLessThan(400);
        const targets = page
          .locator(
            'header button, main button, main summary, select, article a[data-test], button[data-slot], input[type=search]',
          )
          .filter({ visible: true });
        expect(
          await targets.evaluateAll(els =>
            els.every(el => {
              const { width, height } = el.getBoundingClientRect();
              return width >= 44 && height >= 44;
            }),
          ),
        ).toBe(true);
      }
    }
  });

  test('keeps the selected date and app search readable at double text size', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 844 });
    await page.route('**/api/**', route => {
      const path = new URL(route.request().url()).pathname;
      const json = path.endsWith('/auth/verify')
        ? { id: 'reader', username: 'reader', role: 'user' }
        : { data: [], count: 0 };
      return route.fulfill({ json });
    });
    await page.goto('/websites?locale=de-DE&date=24hour');
    await page.addStyleTag({ content: 'html { font-size: 175% }' });
    const select = page.getByRole('combobox', { name: 'Datum auswählen' });
    const search = page.getByRole('searchbox', { name: 'Apps suchen' });
    await expect(select).toHaveValue('24hour');
    await page.evaluate(() => document.fonts.ready);
    for (const control of [select, search]) {
      const space = await control.evaluate((el: HTMLSelectElement | HTMLInputElement) => {
        const ctx = document.createElement('canvas').getContext('2d');
        ctx.font = getComputedStyle(el).font;
        const text = el instanceof HTMLSelectElement ? el.selectedOptions[0].text : el.placeholder;
        return el.clientWidth - ctx.measureText(text).width;
      });
      expect(space).toBeGreaterThanOrEqual(32);
    }
    await page.getByRole('button', { name: 'Mehr Zeiträume' }).click();
    await expect(select).toHaveValue('24hour');
    await expect(page.getByRole('button', { name: 'Weniger Zeiträume' })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
  });

  test('adds a website', async ({ page, request }) => {
    const auth = await loginPage(page, request);

    await page.goto('/websites');
    await page.getByRole('button', { name: /Create new app or website/i }).click();

    const dialog = page.getByRole('dialog');
    await expect(dialog.getByText(/Create new app or website/i)).toBeVisible();
    await dialog.getByTestId('input-name').locator('input').fill('Add test');
    await dialog.getByTestId('input-domain').locator('input').fill('addtest.com');
    await dialog.getByTestId('button-submit').click();

    const card = websiteCard(page, 'Add test');
    await expect(card).toContainText('addtest.com');

    const websiteId = await openSettings(page, 'Add test');

    await deleteWebsite(request, auth, websiteId);
    await page.goto('/websites');
    await expect(page.getByText(/Add test/i)).toHaveCount(0);
  });

  test('edits a website', async ({ page, request }) => {
    const auth = await loginPage(page, request);

    await addWebsite(request, auth, 'Update test', 'updatetest.com');
    await page.goto('/websites');

    const websiteId = await openSettings(page, 'Update test');
    await page.getByTestId('input-name').locator('input').fill('Updated website');
    await page.getByTestId('input-domain').locator('input').fill('updatedwebsite.com');
    await page.getByTestId('button-submit').click();
    await expect(page.getByText(/Saved/i).first()).toBeVisible();

    await page.reload();
    await expect(page.getByTestId('input-name').locator('input')).toHaveValue('Updated website');
    await expect(page.getByTestId('input-domain').locator('input')).toHaveValue(
      'updatedwebsite.com',
    );
    await expect(page.locator('textarea')).toContainText('/script.js');

    await deleteWebsite(request, auth, websiteId);
    await page.goto('/websites');
    await expect(page.getByText(/Updated website/i)).toHaveCount(0);
  });

  test('creates a folder and moves a website in and out', async ({ page, request }) => {
    const auth = await loginPage(page, request);
    const folderName = `Release apps ${Date.now()}`;

    await addWebsite(request, auth, 'Folder test', 'foldertest.com');
    await page.goto('/websites');
    await page.getByRole('button', { name: 'New folder' }).click();

    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Folder name').fill(folderName);
    await dialog.getByRole('button', { name: 'Create folder' }).click();

    const card = websiteCard(page, 'Folder test');
    await card.getByRole('combobox', { name: /Move Folder test to folder/i }).selectOption({
      label: folderName,
    });

    const folder = page.locator('details').filter({ hasText: folderName });
    await expect(
      folder.locator('[data-test="website-card"]').filter({ hasText: 'Folder test' }),
    ).toBeVisible();
    await folder.locator('summary').click();
    await expect(
      folder.locator('[data-test="website-card"]').filter({ hasText: 'Folder test' }),
    ).not.toBeVisible();
    await folder.locator('summary').click();
    await folder
      .getByRole('combobox', { name: /Move Folder test to folder/i })
      .selectOption({ label: 'Unfiled' });

    const websiteId = await openSettings(page, 'Folder test');
    await deleteWebsite(request, auth, websiteId);
  });

  test('deletes a website', async ({ page, request }) => {
    const auth = await loginPage(page, request);

    await addWebsite(request, auth, 'Delete test', 'deletetest.com');
    await page.goto('/websites');

    await openSettings(page, 'Delete test');
    await expect(page.getByText(/All website data will be deleted./i)).toBeVisible();
    await page.getByTestId('button-delete').click();

    const dialog = page.getByRole('dialog');
    await expect(dialog.getByText(/Type DELETE in the box below to confirm./i)).toBeVisible();
    await dialog.locator('input[name="confirm"]').fill('DELETE');
    await dialog.getByRole('button', { name: /Delete/i }).click();

    await expect(page).toHaveURL(/\/websites$/);
    await expect(page.getByText(/Delete test/i)).toHaveCount(0);
  });
});
