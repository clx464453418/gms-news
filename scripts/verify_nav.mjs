import { chromium } from 'file:///D:/caches/pw-verify/node_modules/playwright-core/index.mjs';
import { pathToFileURL } from 'node:url';

const base = 'C:/Users/admin/WorkBuddy/spaces/2026_11_26_12-58-06/gms-news/';
const errors = [];
const browser = await chromium.launch({ channel: 'msedge', headless: true });
const page = await browser.newPage({ viewport: { width: 1365, height: 900 } });
page.on('pageerror', e => errors.push('PAGEERROR: ' + e.message));
page.on('console', m => { if (m.type() === 'error') errors.push('CONSOLE: ' + m.text()); });
page.on('response', r => { if (r.status() >= 400) errors.push(r.status() + ': ' + r.url()); });

for (const f of ['index.html', 'article.html', 'hexa.html']) {
  await page.goto(pathToFileURL(base + f).href, { waitUntil: 'load' });
  const info = await page.evaluate(() => {
    const links = [...document.querySelectorAll('.main-nav .nav-link')];
    return {
      count: links.length,
      labels: links.map(l => l.textContent.trim()),
      active: links.filter(l => l.classList.contains('active')).map(l => l.textContent.trim()),
      icons: links.map(l => getComputedStyle(l, '::before').content),
      padding: links.length ? getComputedStyle(links[0]).padding : '',
      official: !!document.querySelector('.header-actions .official-link'),
    };
  });
  console.log(f, JSON.stringify(info));
}

await page.goto(pathToFileURL(base + 'hexa.html').href, { waitUntil: 'load' });
await page.screenshot({ path: 'scripts/_verify_nav_hexa.png', clip: { x: 150, y: 0, width: 800, height: 110 } });

console.log('页面错误 →', errors.length ? JSON.stringify(errors) : '无');
await browser.close();
if (errors.length) process.exit(1);
