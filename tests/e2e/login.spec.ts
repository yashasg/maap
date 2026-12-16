import { expect, test } from '@playwright/test';
import { UPDATES_URL } from '../../src/lib/constants';
import { logout, umamiUser } from './helpers';

test.describe('Login tests', () => {
  test.beforeEach(async ({ page }) => {
    await page.route(`${UPDATES_URL}?v=*`, route => route.fulfill({ json: { latest: null } }));
    await page.goto('/login');
  });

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
