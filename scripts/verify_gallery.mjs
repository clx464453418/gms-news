import { chromium } from 'file:///D:/caches/pw-verify/node_modules/playwright-core/index.mjs';

const BASE = 'http://127.0.0.1:8765';
const errors = [];
const browser = await chromium.launch({ channel: 'msedge', headless: true });
const page = await browser.newPage({ viewport: { width: 1365, height: 900 } });
page.on('pageerror', e => errors.push('PAGEERROR: ' + e.message));
page.on('console', m => { if (m.type() === 'error') errors.push('CONSOLE: ' + m.text()); });
page.on('response', r => { if (r.status() === 404) errors.push('404: ' + r.url()); });

// 找一篇有图片的商城文章
await page.goto(BASE + '/data/news.json', { waitUntil: 'networkidle' });
const data = await page.evaluate(() => JSON.parse(document.body.innerText));
const withImgs = data.articles.filter(a => a.images && a.images.length >= 12);
const target = withImgs[0];
console.log('测试文章 →', target.title, '| 图片数:', target.images.length);

await page.goto(BASE + '/article.html?id=' + target.id, { waitUntil: 'domcontentloaded' });
await page.locator('.gallery-section').scrollIntoViewIfNeeded();
await page.waitForTimeout(3500);

const galleryExists = await page.locator('.gallery-section').count();
const totalCells = await page.locator('.gallery-cell').count();
const visibleCells = await page.locator('.gallery-cell:not(.hidden)').count();
const toggleText = await page.locator('#galleryToggle').textContent().catch(() => null);
console.log('图集初始 →', JSON.stringify({ galleryExists, totalCells, visibleCells, toggleText }));

// 检查图片是否真的加载成功（抽查前3张）
const imgStatus = await page.evaluate(() => {
  const imgs = [...document.querySelectorAll('.gallery-cell img')].slice(0, 3);
  return imgs.map(i => ({ loaded: i.complete && i.naturalWidth > 0, w: i.naturalWidth, src: i.src.split('/').pop().slice(0, 40) }));
});
console.log('图片加载抽查 →', JSON.stringify(imgStatus));

// 展开
if (await page.locator('#galleryToggle').count()) {
  await page.locator('#galleryToggle').click();
  const afterExpand = await page.locator('.gallery-cell:not(.hidden)').count();
  console.log('展开后可见 →', afterExpand);
}

// 点击放大
await page.locator('.gallery-cell').first().click();
await page.waitForTimeout(200);
const lbCount = await page.locator('.lightbox').count();
const lbImgLoaded = await page.evaluate(() => {
  const i = document.querySelector('.lb-img');
  return i ? (i.complete && i.naturalWidth > 0) : false;
});
console.log('灯箱 →', JSON.stringify({ lbCount, lbImgLoaded }));

// 下一张 + 关闭
if (lbCount) {
  await page.locator('.lb-next').click();
  const caption = await page.locator('.lb-caption').textContent();
  await page.locator('.lb-close').click();
  const lbAfter = await page.locator('.lightbox').count();
  console.log('灯箱交互 →', JSON.stringify({ caption: caption.trim().slice(0, 60), lbAfterClose: lbAfter }));
}

await page.screenshot({ path: 'scripts/_verify_gallery.png', fullPage: false });
console.log('页面错误 →', errors.length ? JSON.stringify(errors.slice(0, 8)) : '无');
await browser.close();
if (errors.length) process.exit(1);
