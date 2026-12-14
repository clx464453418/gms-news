import { chromium } from 'file:///D:/caches/pw-verify/node_modules/playwright-core/index.mjs';
import { pathToFileURL } from 'node:url';

const base = 'C:/Users/admin/WorkBuddy/spaces/2026_11_26_12-58-06/gms-news/';
const errors = [];
const browser = await chromium.launch({ channel: 'msedge', headless: true });
const page = await browser.newPage({ viewport: { width: 1365, height: 900 } });
page.on('pageerror', e => errors.push('PAGEERROR: ' + e.message));
page.on('console', m => { if (m.type() === 'error') errors.push('CONSOLE: ' + m.text()); });
page.on('response', r => { if (r.status() >= 400 && !r.url().includes('favicon')) errors.push(r.status() + ': ' + r.url().slice(0, 120)); });

for (const id of ['47132', '47292', '47555']) {
  await page.goto(pathToFileURL(base + 'article.html').href + '?id=' + id, { waitUntil: 'load' });
  await page.waitForTimeout(600);
  const info = await page.evaluate(() => {
    const inline = [...document.querySelectorAll('.inline-figure')];
    const wide = [...document.querySelectorAll('.inline-figure-wide')];
    const gallery = document.querySelector('.gallery-section');
    return {
      title: document.querySelector('h1')?.innerText.slice(0, 40),
      inlineFigs: inline.length,
      wideFigs: wide.length,
      galleryVisible: !!gallery,
      firstInlineCaption: inline[0]?.querySelector('figcaption')?.innerText.slice(0, 50),
      // 检查蓝莓农场图是否在文字段落之间
      blueberryContext: (() => {
        const fig = [...document.querySelectorAll('.inline-figure')].find(f => (f.querySelector('img')?.alt || '').includes('Berry'));
        if (!fig) return null;
        const prev = fig.previousElementSibling?.tagName + ':' + (fig.previousElementSibling?.innerText || '').slice(0, 30);
        const next = fig.nextElementSibling?.tagName + ':' + (fig.nextElementSibling?.innerText || '').slice(0, 30);
        return { prev, next };
      })(),
    };
  });
  console.log('=== id', id, '===');
  console.log(JSON.stringify(info, null, 2));
}

// 检查内联图能否加载（滚到第一张宽图）
await page.goto(pathToFileURL(base + 'article.html').href + '?id=47132', { waitUntil: 'load' });
await page.waitForTimeout(500);
const imgCheck = await page.evaluate(async () => {
  const imgs = [...document.querySelectorAll('.inline-figure-wide img')].slice(0, 5);
  for (const im of imgs) { im.loading = 'eager'; im.scrollIntoView(); }
  await new Promise(r => setTimeout(r, 1200));
  return imgs.map(im => ({ src: im.src.split('/').pop().slice(0, 30), complete: im.complete, w: im.naturalWidth }));
});
console.log('=== first 5 wide images loaded ===');
console.log(JSON.stringify(imgCheck, null, 2));

await page.screenshot({ path: base + 'scripts/_verify_article_images.png' });
console.log('=== ERRORS ===');
console.log(errors.length ? errors.join('\n') : '(none)');
await browser.close();
