import { expect, test } from '@playwright/test';
import { colord, extend } from 'colord';
import a11y from 'colord/plugins/a11y';
import mix from 'colord/plugins/mix';
import { UPDATES_URL } from '../../src/lib/constants';
import { logout, umamiUser } from './helpers';

extend([a11y, mix]);

test.describe('Login tests', () => {
  test.beforeEach(async ({ page }) => {
    await page.route(`${UPDATES_URL}?v=*`, route => route.fulfill({ json: { latest: null } }));
    await page.goto('/login');
  });

  for (const colorScheme of ['light', 'dark'] as const) {
    test.describe(`${colorScheme} touch login`, () => {
      test.use({ colorScheme, hasTouch: true, viewport: { width: 320, height: 640 } });

      test('keeps idle fields distinguishable and the password toggle inside its field', async ({
        page,
      }) => {
        await page.getByLabel('Username', { exact: true }).blur();
        await expect(page.locator('html')).toHaveAttribute('data-theme', colorScheme);
        for (const label of ['Username', 'Password']) {
          const colors = await page.getByLabel(label, { exact: true }).evaluate(input => ({
            border: getComputedStyle(input).borderColor,
            fill: getComputedStyle(input).backgroundColor,
            canvas: getComputedStyle(document.documentElement).backgroundColor,
          }));
          const border = colord(colors.border);
          const painted = colord(colors.fill).mix(border.alpha(1), border.alpha(), 'rgb');
          expect(painted.contrast(colors.fill)).toBeGreaterThanOrEqual(3);
          expect(painted.contrast(colors.canvas)).toBeGreaterThanOrEqual(3);
        }

        const password = page.getByLabel('Password', { exact: true });
        const toggle = page.getByRole('button', { name: 'Show password' });
        const field = await password.boundingBox();
        const button = await toggle.boundingBox();
        if (!field || !button) throw new Error('Missing password field or toggle');
        expect(button.width).toBeGreaterThanOrEqual(44);
        expect(button.height).toBeGreaterThanOrEqual(44);
        expect(button.y).toBeGreaterThanOrEqual(field.y);
        expect(button.y + button.height).toBeLessThanOrEqual(field.y + field.height);
        const submit = await page.getByTestId('button-submit').boundingBox();
        expect(submit?.height).toBeGreaterThanOrEqual(44);
        await toggle.tap();
        await expect(password).toHaveAttribute('type', 'text');
      });
    });
  }

  test('logs user in with correct credentials and logs user out', async ({ page }) => {
    await page.getByRole('textbox', { name: 'Username' }).fill(umamiUser.username);
    await page.getByLabel('Password', { exact: true }).fill(umamiUser.password);
    await page.getByTestId('button-submit').click();

    await expect(page).toHaveURL(/\/websites$/);

    await logout(page);
  });

  test('shows validation for blank inputs or incorrect credentials', async ({ page }) => {
    const uncaught: Error[] = [];
    page.on('pageerror', error => uncaught.push(error));
    await page.getByTestId('button-submit').click();
    await expect(page.getByTestId('input-username').getByText(/Required/i)).toBeVisible();
    await expect(page.getByTestId('input-password').getByText(/Required/i)).toBeVisible();
    await expect(page.getByLabel('Username', { exact: true })).toHaveAccessibleDescription(
      /Required/i,
    );
    await expect(page.getByLabel('Password', { exact: true })).toHaveAccessibleDescription(
      /Required/i,
    );

    await page.getByTestId('input-username').locator('input').fill(umamiUser.username);
    await page.getByTestId('input-password').locator('input').fill('wrongpassword');
    await page.getByTestId('button-submit').click();

    await expect(page.getByText(/Incorrect username and\/or password./i)).toBeVisible();
    await page.getByTestId('input-password').locator('input').fill(umamiUser.password);
    await page.getByTestId('button-submit').click();
    await expect(page).toHaveURL(/\/websites$/);
    expect(uncaught.map(error => error.message)).toEqual([]);
  });
});
