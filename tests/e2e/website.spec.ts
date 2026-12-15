import { expect, type Page, test } from '@playwright/test';
import { addWebsite, deleteWebsite, loginPage } from './helpers';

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
            'main button, main summary, select, article a[data-test], button[data-slot], input[type=search]',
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
