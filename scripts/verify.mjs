import { chromium } from 'file:///D:/caches/pw-verify/node_modules/playwright-core/index.mjs';

const BASE = 'http://127.0.0.1:8765';
const errors = [];
const browser = await chromium.launch({ channel: 'msedge', headless: true });
const page = await browser.newPage({ viewport: { width: 1365, height: 900 } });
page.on('pageerror', e => errors.push('PAGEERROR: ' + e.message));
page.on('console', m => { if (m.type() === 'error') errors.push('CONSOLE: ' + m.text()); });
page.on('response', r => { if (r.status() === 404) errors.push('404: ' + r.url()); });

// 首页
await page.goto(BASE + '/index.html', { waitUntil: 'networkidle' });
const heroCount = await page.locator('#heroCount').textContent();
const featured = await page.locator('.feature-card').count();
const items = await page.locator('.news-item').count();
const chips = await page.locator('.chip').count();
const firstTitle = await page.locator('.news-item .news-title a').first().textContent();
console.log('首页 →', JSON.stringify({ heroCount, featured, items, chips, firstTitle }));
await page.screenshot({ path: 'scripts/_verify_home.png', fullPage: true });

// 分类筛选：点击「版本更新」
const updateChip = page.locator('.chip[data-cat="update"]');
if (await updateChip.count()) {
  await updateChip.click();
  const filtered = await page.locator('.news-item').count();
  const tags = await page.locator('.news-item .tag').allTextContents();
  console.log('筛选「版本更新」→', JSON.stringify({ filtered, tags: [...new Set(tags)] }));
}

// 搜索
await page.locator('.chip[data-cat="all"]').click();
await page.locator('#searchToggle').click();
await page.locator('#searchInput').fill('夸纳');
const searchItems = await page.locator('.news-item').count();
console.log('搜索「夸纳」→', JSON.stringify({ searchItems }));
await page.locator('#searchInput').fill('');

// 文章页：取第一条有正文的
await page.goto(BASE + '/index.html', { waitUntil: 'networkidle' });
const articleHref = await page.locator('.feature-card').first().getAttribute('href');
await page.goto(BASE + '/' + articleHref, { waitUntil: 'networkidle' });
const artTitle = await page.locator('.article-main h1').textContent();
const artBodyLen = (await page.locator('.article-body').textContent() || '').length;
const sourceBtn = await page.locator('.article-source-btn').count();
const sideLinks = await page.locator('.side-link').count();
console.log('文章页 →', JSON.stringify({ artTitle, artBodyLen, sourceBtn, sideLinks }));
await page.screenshot({ path: 'scripts/_verify_article.png', fullPage: true });

console.log('页面错误 →', errors.length ? JSON.stringify(errors) : '无');
await browser.close();
if (errors.length) process.exit(1);
