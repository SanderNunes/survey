// Captures the admin panel at desktop, tablet and mobile widths for before/after review.
// Needs Playwright (not a project dependency: `pnpm dlx playwright install chromium`) and a
// storage state the USER saves after signing in once:
//   pnpm dlx playwright codegen --save-storage=.admin-auth.json http://localhost:5173
// Usage: node scripts/admin-screenshots.mjs <label> [baseUrl]   e.g. "before" or "delivery1"
// Screenshots contain survey data: they go to ./admin-screenshots (gitignore it), never commit them.
const [label = 'shot', base = 'http://localhost:5173'] = process.argv.slice(2);
const sizes = { desktop: [1440, 900], tablet: [820, 1100], mobile: [390, 844] };
const pages = { prelaunch: '/home/admin', luanda: '/home/admin?ws=luanda', 'luanda-records': '/home/admin?ws=luanda&view=records' };

let chromium;
try { ({ chromium } = await import('playwright')); } catch { console.error('Install Playwright first (see header).'); process.exit(1); }
const browser = await chromium.launch();
for (const [name, [width, height]] of Object.entries(sizes)) {
  const ctx = await browser.newContext({ viewport: { width, height }, storageState: '.admin-auth.json' });
  const page = await ctx.newPage();
  for (const [pname, path] of Object.entries(pages)) {
    await page.goto(base + path, { waitUntil: 'networkidle' });
    await page.screenshot({ path: `admin-screenshots/${label}-${pname}-${name}.png`, fullPage: true });
  }
  await ctx.close();
}
await browser.close();
