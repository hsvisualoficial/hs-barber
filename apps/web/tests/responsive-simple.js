const puppeteer = require('puppeteer');

async function testResponsive(url, widths, name) {
  const browser = await puppeteer.launch({ headless: true });
  const page = await browser.newPage();

  console.log(`\n=== Testando ${name} ===`);

  for (const width of widths) {
    await page.setViewport({ width, height: 800 });
    await page.goto(url, { waitUntil: 'networkidle2' });

    const title = await page.title();
    console.log(`\n${name} @ ${width}px: "${title}"`);

    // Verificar se MobileNav está visível em mobile
    const isMobileNavVisible = await page.evaluate(() => {
      const mobileNav = document.querySelector('[data-testid="mobile-nav"], .mobile-nav');
      if (!mobileNav) return 'MobileNav component not found';
      const style = window.getComputedStyle(mobileNav);
      return style.display !== 'none' ? 'VISIBLE' : 'HIDDEN';
    });
    console.log(`  MobileNav: ${isMobileNavVisible}`);

    // Verificar sidebar desktop
    const sidebarDesktop = await page.evaluate(() => {
      const sidebar = document.querySelector('aside, .sidebar, .desktop-sidebar');
      if (!sidebar) return 'Nenhum sidebar encontrado';
      const style = window.getComputedStyle(sidebar);
      return `display: ${style.display}, width: ${style.width}`;
    });
    console.log(`  Desktop Sidebar: ${sidebarDesktop}`);

    // Contar cards
    const cardCount = await page.evaluate(() => {
      const cards = document.querySelectorAll('.card, [class*="card"]');
      return cards.length;
    });
    console.log(`  Cards encontrados: ${cardCount}`);
  }

  await browser.close();
  console.log(`\n✓ Teste ${name} concluído`);
}

async function main() {
  const baseUrl = 'http://localhost:3000';
  const widths = [360, 390, 430, 768, 1024, 1440];

  console.log('Iniciando testes responsive com Puppeteer...\n');
  console.log('Certifique-se de que o servidor está rodando em http://localhost:3000');

  try {
    await testResponsive(baseUrl, widths, 'Dashboard HS Barber');
  } catch (error) {
    console.error('Erro nos testes:', error.message);
    console.error('\nInstruções: Execute "npm run dev" em outra aba antes de rodar os testes.');
  }
}

main();