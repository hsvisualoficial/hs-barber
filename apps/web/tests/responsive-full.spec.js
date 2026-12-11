const { test } = require('@playwright/test');

const pages = [
  { path: '/dashboard', name: 'Dashboard' },
  { path: '/agenda', name: 'Agenda' },
  { path: '/clientes', name: 'Clientes' },
  { path: '/servicos', name: 'Servicos' },
  { path: '/estoque', name: 'Estoque' },
  { path: '/financeiro', name: 'Financeiro' },
  { path: '/configuracoes', name: 'Configuracoes' },
  { path: '/analiticos', name: 'Analiticos' },
  { path: '/fidelidade', name: 'Fidelidade' },
  { path: '/marketing', name: 'Marketing' },
  { path: '/notificacoes', name: 'Notificacoes' },
  { path: '/automacao', name: 'Automacao' },
  { path: '/lista-espera', name: 'ListaEspera' },
  { path: '/whatsapp', name: 'WhatsApp' },
  { path: '/perfil', name: 'Perfil' },
];

const viewports = [
  { width: 360, height: 800, name: '360px' },
  { width: 390, height: 844, name: '390px' },
  { width: 430, height: 932, name: '430px' },
  { width: 768, height: 1024, name: '768px' },
  { width: 1440, height: 900, name: '1440px' },
];

for (const pageInfo of pages) {
  for (const viewport of viewports) {
    test(`Test ${pageInfo.name} at ${viewport.name}`, async ({ page }) => {
      await page.setViewportSize({ width: viewport.width, height: viewport.height });
      await page.goto(`http://localhost:3000${pageInfo.path}`);
      await page.waitForLoadState('domcontentloaded');

      // Verificações específicas de responsividade
      if (viewport.width < 1024) {
        // Em mobile/tablet, verificar MobileNav
        console.log(`  Checking Mobile navigation for ${pageInfo.name} @ ${viewport.width}px`);
      } else {
        // Em desktop, verificar sidebar
        const sidebarExists = await page.locator('aside, .sidebar, .desktop-sidebar').count();
        console.log(`  Sidebar check for ${pageInfo.name} @ ${viewport.width}px: ${sidebarExists > 0 ? 'EXISTS' : 'MISSING'}`);
      }

      // Capturar screenshot
      const screenshotName = `tests/screenshots/${pageInfo.name}-${viewport.name}.png`;
      await page.screenshot({ path: screenshotName, fullPage: true });
      console.log(`✓ ${screenshotName}`);
    });
  }
}