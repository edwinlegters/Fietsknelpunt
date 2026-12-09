import { expect, test } from '@playwright/test';

async function openLoginForm(page: import('@playwright/test').Page) {
  await page.goto('/');
  await page.getByRole('link', { name: /Inloggen/ }).click();
  await expect(page.getByRole('heading', { name: 'Inloggen', exact: true })).toBeVisible();
}

test('login form can be opened', async ({ page }) => {
  await openLoginForm(page);

  await expect(page.getByLabel('E-mailadres')).toBeVisible();
  await expect(page.getByLabel('Wachtwoord')).toBeVisible();
});

test('rejects the supplied invalid credentials', async ({ page }) => {
  const email = process.env.LOGIN_REJECT_EMAIL;
  const password = process.env.LOGIN_REJECT_PASSWORD;

  if (!email || !password) {
    test.skip(true, 'Set LOGIN_REJECT_EMAIL and LOGIN_REJECT_PASSWORD to run this test.');
    return;
  }

  await openLoginForm(page);
  const loginHeading = page.getByRole('heading', { name: 'Inloggen', exact: true });
  await page.getByLabel('E-mailadres').fill(email);
  await page.getByLabel('Wachtwoord').fill(password);
  await page.getByRole('button', { name: 'Inloggen', exact: true }).click();

  await expect(loginHeading).toBeVisible();
  await expect(page.getByLabel('Wachtwoord')).toBeVisible();
});

test('accepts the supplied valid credentials', async ({ page }) => {
  const email = process.env.LOGIN_ACCEPT_EMAIL;
  const password = process.env.LOGIN_ACCEPT_PASSWORD;

  if (!email || !password) {
    test.skip(true, 'Set LOGIN_ACCEPT_EMAIL and LOGIN_ACCEPT_PASSWORD to run this test.');
    return;
  }

  await openLoginForm(page);
  const loginHeading = page.getByRole('heading', { name: 'Inloggen', exact: true });
  await page.getByLabel('E-mailadres').fill(email);
  await page.getByLabel('Wachtwoord').fill(password);
  await page.getByRole('button', { name: 'Inloggen', exact: true }).click();

  await expect(loginHeading).toBeHidden();
  await expect(page.getByText('Welkom! Je bent succesvol ingelogd.')).toBeVisible();
});
