import { expect, test, type Page } from '@playwright/test';

const initialMapView = { latitude: 51.9647, longitude: 6.2902 };
const issueLocation = {
  latitude: 51.9716118,
  longitude: 6.7202696,
  description: 'TEST ONLY - Winterswijk centrum, Markt (51.9716118, 6.7202696)',
};
const testZoom = 8;

function project(latitude: number, longitude: number, zoom: number) {
  const scale = 256 * 2 ** zoom;
  const sinLatitude = Math.sin((latitude * Math.PI) / 180);

  return {
    x: ((longitude + 180) / 360) * scale,
    y: (0.5 - Math.log((1 + sinLatitude) / (1 - sinLatitude)) / (4 * Math.PI)) * scale,
  };
}

function issueMapPoint(width: number, height: number) {
  const center = project(initialMapView.latitude, initialMapView.longitude, testZoom);
  const location = project(issueLocation.latitude, issueLocation.longitude, testZoom);

  return {
    x: width / 2 + location.x - center.x,
    y: height / 2 + location.y - center.y,
  };
}

function issueCard(page: Page, title: string) {
  return page.locator('#issue-list .card').filter({
    has: page.getByText(title, { exact: true }),
  });
}

async function prepareIssueMap(page: Page) {
  const map = page.locator('#map');
  await map.scrollIntoViewIfNeeded();
  const zoomOut = page.getByRole('button', { name: 'Zoom out' });
  for (let zoom = 15; zoom > testZoom; zoom -= 1) {
    await zoomOut.click();
    const mapPane = map.locator('.leaflet-map-pane');
    await expect(mapPane).toHaveClass(/leaflet-zoom-anim/);
    await expect(mapPane).not.toHaveClass(/leaflet-zoom-anim/);

    const expectedZoom = zoom - 1;
    await expect
      .poll(
        async () => {
          const tileSources = await map.locator('img.leaflet-tile').evaluateAll(images =>
            images.map(image => image.getAttribute('src') ?? ''),
          );
          return tileSources.some(source => source.includes(`/EPSG:3857/${expectedZoom}/`));
        },
        { timeout: 10_000 },
      )
      .toBe(true);
  }

  const mapBounds = await map.boundingBox();
  if (!mapBounds) throw new Error('The issue map is not visible.');
  return issueMapPoint(mapBounds.width, mapBounds.height);
}

async function openIssuePopup(page: Page, title: string) {
  const point = await prepareIssueMap(page);
  await page.locator('#map').click({ position: point });

  const popup = page.locator('#map .leaflet-popup-content');
  await expect(popup).toContainText(title);
  return popup;
}

async function signIn(page: Page, email: string, password: string) {
  await page.goto('/');
  await page.getByRole('link', { name: /Inloggen/ }).click();
  await page.getByLabel('E-mailadres').fill(email);
  await page.getByLabel('Wachtwoord').fill(password);
  await page.getByRole('button', { name: 'Inloggen', exact: true }).click();
  await expect(page.getByRole('link', { name: /Uitloggen/ })).toBeVisible();
}

async function removeIssueIfPresent(page: Page, titles: string[]) {
  await page.reload();

  for (const title of titles) {
    const card = issueCard(page, title).first();
    if ((await card.count()) === 0) continue;

    const deleteLink = card.getByRole('link', { name: 'VERWIJDER', exact: true });
    if ((await deleteLink.count()) === 0) {
      throw new Error('The temporary test issue was found but its delete action was unavailable.');
    }

    page.once('dialog', dialog => dialog.accept());
    await deleteLink.click();
    await expect(card).toHaveCount(0);
    return;
  }
}

const runId = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
const initialTitle = `PW E2E TEST ONLY - Temporary report ${runId}`;
const editedTitle = `${initialTitle} - EDITED`;
const initialDescription =
  'Temporary Playwright test report only. This is not a real cycling issue and will be deleted.';
const editedDescription =
  'EDITED TEST ONLY - Playwright lifecycle verification. This is not a real cycling issue.';
const testTitles = [initialTitle, editedTitle];

test.describe.serial('issue lifecycle', () => {
  const email = process.env.LOGIN_ACCEPT_EMAIL;
  const password = process.env.LOGIN_ACCEPT_PASSWORD;
  let cleanupNeeded = false;

  test.setTimeout(90_000);

  test.beforeEach(async ({ page }) => {
    if (process.env.RUN_LIVE_ISSUE_TESTS !== 'true') {
      test.skip(true, 'Set RUN_LIVE_ISSUE_TESTS=true to allow a temporary live issue to be created and deleted.');
      return;
    }
    if (!email || !password) {
      test.skip(true, 'Set LOGIN_ACCEPT_EMAIL and LOGIN_ACCEPT_PASSWORD to run the issue lifecycle tests.');
      return;
    }
    await signIn(page, email, password);
  });

  test.afterAll(async ({ browser }) => {
    if (!cleanupNeeded) return;
    if (!email || !password) {
      throw new Error('Cannot clean up the temporary issue because login credentials are not configured.');
    }

    const page = await browser.newPage();
    try {
      await signIn(page, email, password);
      await removeIssueIfPresent(page, testTitles);
    } finally {
      await page.close();
    }
  });

  test('Create an issue without an image', async ({ page }) => {
    const point = await prepareIssueMap(page);
    await page.locator('#map').dblclick({ position: point });
    await expect(page.getByRole('heading', { name: 'Melding details' })).toBeVisible();
    await page.getByLabel('Wat is het probleem?').fill(initialTitle);
    await page.getByLabel('Exacte locatie').fill(issueLocation.description);
    await page.getByLabel('Uitgebreide omschrijving').fill(initialDescription);
    await expect(page.locator('#modalThumbs img')).toHaveCount(0);

    cleanupNeeded = true;
    await page.getByRole('button', { name: 'Opslaan', exact: true }).click();
    await expect(issueCard(page, initialTitle)).toBeVisible();
  });

  test('Find the issue marker and verify its saved contents', async ({ page }) => {
    const popup = await openIssuePopup(page, initialTitle);
    await expect(popup).toContainText(issueLocation.description);
    await popup.getByRole('button', { name: /Bekijk \/ Bewerk/ }).click();

    await expect(page.getByLabel('Wat is het probleem?')).toHaveValue(initialTitle);
    await expect(page.getByLabel('Exacte locatie')).toHaveValue(issueLocation.description);
    await expect(page.getByLabel('Uitgebreide omschrijving')).toHaveValue(initialDescription);
    await expect(page.locator('#modalThumbs img')).toHaveCount(0);
  });

  test('Edit the issue and save the changes', async ({ page }) => {
    const popup = await openIssuePopup(page, initialTitle);
    await popup.getByRole('button', { name: /Bekijk \/ Bewerk/ }).click();

    await page.getByLabel('Wat is het probleem?').fill(editedTitle);
    await page.getByLabel('Uitgebreide omschrijving').fill(editedDescription);
    await page.getByRole('button', { name: 'Opslaan', exact: true }).click();
    await expect(issueCard(page, editedTitle)).toBeVisible();
  });

  test('Reopen the map marker and verify the edit', async ({ page }) => {
    const popup = await openIssuePopup(page, editedTitle);
    await expect(popup).toContainText(issueLocation.description);
    await popup.getByRole('button', { name: /Bekijk \/ Bewerk/ }).click();

    await expect(page.getByLabel('Wat is het probleem?')).toHaveValue(editedTitle);
    await expect(page.getByLabel('Exacte locatie')).toHaveValue(issueLocation.description);
    await expect(page.getByLabel('Uitgebreide omschrijving')).toHaveValue(editedDescription);
    await page.getByRole('button', { name: 'Annuleren', exact: true }).click();
  });

  test('Delete the temporary issue', async ({ page }) => {
    const card = issueCard(page, editedTitle);
    await expect(card).toBeVisible();

    let confirmationMessage = '';
    page.once('dialog', async dialog => {
      confirmationMessage = dialog.message();
      await dialog.accept();
    });
    await card.getByRole('link', { name: 'VERWIJDER', exact: true }).click();
    expect(confirmationMessage).toMatch(/Weet je zeker/i);
    await expect(card).toHaveCount(0);
    cleanupNeeded = false;
  });
});
