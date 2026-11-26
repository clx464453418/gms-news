import { chromium } from 'file:///D:/caches/pw-verify/node_modules/playwright-core/index.mjs';
import { pathToFileURL } from 'node:url';

const url = pathToFileURL('C:/Users/admin/WorkBuddy/spaces/2026_11_26_12-58-06/gms-news/hexa.html').href;
const errors = [];
const browser = await chromium.launch({ channel: 'msedge', headless: true });
const page = await browser.newPage({ viewport: { width: 1365, height: 900 } });
page.on('pageerror', e => errors.push('PAGEERROR: ' + e.message));
page.on('console', m => { if (m.type() === 'error') errors.push('CONSOLE: ' + m.text()); });
page.on('response', r => { if (r.status() >= 400) errors.push(r.status() + ': ' + r.url()); });

await page.goto(url, { waitUntil: 'load' });
const cards = page.locator('#classGrid .hexa-class-card');
await cards.first().waitFor();
const total = await cards.count();
for (let i = 0; i < total; i += 8) {
  await cards.nth(i).scrollIntoViewIfNeeded();
}
await page.waitForTimeout(1200);
const stats = await page.evaluate(() => {
  const imgs = [...document.querySelectorAll('.hexa-class-icon img')];
  return {
    cards: document.querySelectorAll('.hexa-class-card').length,
    imgs: imgs.length,
    loaded: imgs.filter(i => i.complete && i.naturalWidth > 0).length,
    broken: imgs.filter(i => i.complete && i.naturalWidth === 0).map(i => i.getAttribute('src')),
  };
});
console.log('职业卡片图片 →', JSON.stringify(stats));

await page.locator('#classGrid').scrollIntoViewIfNeeded();
await page.screenshot({ path: 'scripts/_verify_class_icons.png', fullPage: false });

await cards.first().click();
const planVisible = await page.locator('#planPanel').isVisible();
const current = await page.locator('#currentClass').textContent();
console.log('点击首职业 →', JSON.stringify({ planVisible, current }));

console.log('页面错误 →', errors.length ? JSON.stringify(errors) : '无');
await browser.close();
if (errors.length || stats.broken.length || stats.imgs !== total) process.exit(1);
