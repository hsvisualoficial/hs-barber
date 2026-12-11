const { test, expect } = require('@playwright/test');

const pages = [
  { path: '/dashboard', name: 'Dashboard' },
  { path: '/agenda', name: 'Agenda' },
  { path: '/clientes', name: 'Clientes' },
  { path: '/servicos', name: 'Servicos' },
];

for (const pageInfo of pages) {
  test(`Test ${pageInfo.name} at Mobile viewport`, async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 800 });
    await page.goto(`http://localhost:3000${pageInfo.path}`);
    await page.waitForLoadState('domcontentloaded');

    const screenshotName = `tests/screenshots/${pageInfo.name}-mobile-375.png`;
    await page.screenshot({ path: screenshotName, fullPage: true });
    console.log(`✓ Mobile screenshot: ${screenshotName}`);
  });

  test(`Test ${pageInfo.name} at Tablet viewport`, async ({ page }) => {
    await page.setViewportSize({ width: 768, height: 1024 });
    await page.goto(`http://localhost:3000${pageInfo.path}`);
    await page.waitForLoadState('domcontentloaded');

    const screenshotName = `tests/screenshots/${pageInfo.name}-tablet-768.png`;
    await page.screenshot({ path: screenshotName, fullPage: true });
    console.log(`✓ Tablet screenshot: ${screenshotName}`);
  });

  test(`Test ${pageInfo.name} at Desktop viewport`, async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(`http://localhost:3000${pageInfo.path}`);
    await page.waitForLoadState('domcontentloaded');

    const screenshotName = `tests/screenshots/${pageInfo.name}-desktop-1440.png`;
    await page.screenshot({ path: screenshotName, fullPage: true });
    console.log(`✓ Desktop screenshot: ${screenshotName}`);
  });
}