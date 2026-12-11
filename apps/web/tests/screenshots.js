const puppeteer = require('puppeteer');
const fs = require('fs');
const path = require('path');

const VIEWPORTS = [
  { name: 'iPhone SE', width: 375, height: 812 },
  { name: 'iPhone 14', width: 390, height: 844 },
  { name: 'iPhone 14 Pro Max', width: 430, height: 932 },
  { name: 'Tablet Portrait', width: 768, height: 1024 },
  { name: 'Desktop', width: 1440, height: 900 },
];

const PAGES = [
  { path: '/dashboard', name: 'Dashboard' },
  { path: '/agenda', name: 'Agenda' },
  { path: '/clientes', name: 'Clientes' },
  { path: '/servicos', name: 'Servicos' },
];

async function takeScreenshots() {
  const browser = await puppeteer.launch({
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox']
  });

  const outputDir = path.join(__dirname, 'screenshots');
  if (!fs.existsSync(outputDir)) {
    fs.mkdirSync(outputDir, { recursive: true });
  }

  console.log('Capturando screenshots...\n');

  for (const page of PAGES) {
    const pageObj = await browser.newPage();

    for (const viewport of VIEWPORTS) {
      await pageObj.setViewport(viewport);
      await pageObj.goto(`http://localhost:3000${page.path}`, {
        waitUntil: 'networkidle2'
      });

      // Aguardar carregamento
      await new Promise(r => setTimeout(r, 500));

      const fileName = `${page.name}-${viewport.name}.png`;
      const filePath = path.join(outputDir, fileName);

      await pageObj.screenshot({
        path: filePath,
        fullPage: true
      });

      console.log(`✓ ${fileName}`);

      // Análise rápida
      const analysis = await pageObj.evaluate(() => {
        const mobileNav = document.querySelector('[data-testid="mobile-nav"], .mobile-nav');
        const sidebar = document.querySelector('aside, .sidebar, .desktop-sidebar');
        const grid = document.querySelector('.grid');
        const cards = document.querySelectorAll('.card, [class*="card"]');

        return {
          hasMobileNav: !!mobileNav,
          sidebarVisible: sidebar ? true : false,
          hasGrid: !!grid,
          cardCount: cards.length
        };
      });

      console.log(`  MobileNav: ${analysis.hasMobileNav ? 'SIM' : 'NÃO'}`);
      console.log(`  Sidebar: ${analysis.sidebarVisible ? 'VISÍVEL' : 'OCULTO'}`);
      console.log(`  Cards: ${analysis.cardCount}`);
    }

    await pageObj.close();
  }

  await browser.close();
  console.log('\n✓ Screenshots salvas em:', outputDir);
}

takeScreenshots().catch(console.error);