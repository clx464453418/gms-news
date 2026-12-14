import { chromium } from 'file:///D:/caches/pw-verify/node_modules/playwright-core/index.mjs';
import { pathToFileURL } from 'node:url';

const base = 'C:/Users/admin/WorkBuddy/spaces/2026_11_26_12-58-06/gms-news/';
const errors = [];
const browser = await chromium.launch({ channel: 'msedge', headless: true });
const page = await browser.newPage({ viewport: { width: 1365, height: 900 } });
page.on('pageerror', e => errors.push('PAGEERROR: ' + e.message));
page.on('console', m => { if (m.type() === 'error') errors.push('CONSOLE: ' + m.text()); });
page.on('response', r => { if (r.status() >= 400) errors.push(r.status() + ': ' + r.url()); });

await page.goto(pathToFileURL(base + 'sunny.html').href, { waitUntil: 'load' });
await page.waitForTimeout(1200);

const info = await page.evaluate(() => ({
  h1: document.querySelector('h1')?.innerText.replace(/\n/g, ' '),
  nextDate: document.querySelector('.sunny-card-date')?.innerText,
  localTime: document.querySelector('.sunny-card-local')?.innerText,
  countdown: [...document.querySelectorAll('.sunny-cd-num')].map(x => x.textContent),
  nextPerks: document.querySelectorAll('.sunny-perks li').length,
  upcomingRows: document.querySelectorAll('#upcomingRows .sunny-row').length,
  pastRows: document.querySelectorAll('#pastRows .sunny-row').length,
  pastHidden: document.getElementById('pastRows').hidden,
  notes: document.querySelectorAll('#notesList li').length,
  faq: document.querySelectorAll('#faqList details').length,
  navLabels: [...document.querySelectorAll('.main-nav .nav-link')].map(x => x.innerText.trim()),
  navIcons: [...document.querySelectorAll('.main-nav .nav-link')].map(x => getComputedStyle(x, '::before').content),
  source: document.getElementById('sourceLink')?.href,
}));
console.log('=== SUNNY PAGE ===');
console.log(JSON.stringify(info, null, 2));

// 倒计时是否真的在跳
const before = await page.evaluate(() => document.querySelector('.sunny-cd-num[data-u="s"]')?.textContent);
await page.waitForTimeout(1300);
const after = await page.evaluate(() => document.querySelector('.sunny-cd-num[data-u="s"]')?.textContent);
console.log('countdown ticks:', before, '->', after, before !== after ? 'OK' : 'STATIC!');

// 展开往期
await page.click('#pastToggle');
const pastVisible = await page.evaluate(() => !document.getElementById('pastRows').hidden);
console.log('past toggle opens:', pastVisible);
// FAQ 展开
await page.click('#faqList details summary');
console.log('faq opens:', await page.evaluate(() => document.querySelector('#faqList details').open));

await page.screenshot({ path: base + 'scripts/_verify_sunny.png', fullPage: false });

// 检查其他页导航含 sunny 入口
for (const f of ['index.html', 'article.html', 'hexa.html']) {
  await page.goto(pathToFileURL(base + f).href, { waitUntil: 'load' });
  const hasSunny = await page.evaluate(() => !!document.querySelector('a[href="sunny.html"]'));
  console.log(f, 'sunny nav link:', hasSunny);
}

console.log('=== ERRORS ===');
console.log(errors.length ? errors.join('\n') : '(none)');
await browser.close();
