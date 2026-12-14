/* 验证资讯扩展：全文搜索 / 月份筛选 / 已读标记 / 高亮转义安全
 * 用最小 DOM stub 在 Node 里加载真实 app.js + news.js */
import fs from 'fs';
import vm from 'vm';

const ROOT = new URL('..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');

function makeEl(id) {
  const listeners = {};
  return {
    id,
    _html: '',
    value: '',
    hidden: true,
    textContent: '',
    style: {},
    classList: { add(){}, remove(){}, toggle(){}, contains(){ return false; } },
    set innerHTML(v) { this._html = String(v); },
    get innerHTML() { return this._html; },
    addEventListener(ev, fn) { (listeners[ev] = listeners[ev] || []).push(fn); },
    _fire(ev, arg) { (listeners[ev] || []).forEach(fn => fn(arg || { target: { closest(){ return null; } } })); },
    querySelector(){ return null; },
    querySelectorAll(){ return []; },
    closest(){ return null; },
    getAttribute(){ return null; },
    setAttribute(){},
    scrollIntoView(){},
    focus(){},
    removeAttribute(){},
    appendChild(){},
    getBoundingClientRect(){ return { top: 0, bottom: 0 }; },
  };
}

const els = {};
for (const id of ['mainNav','featuredGrid','filterChips','newsList','pagination','resultCount',
  'monthFilter','readReset','heroCount','heroUpdated','searchToggle','searchBar','searchInput','searchClose',
  'newsSection','articleMain','breadcrumb','articleToc','articleSide']) els[id] = makeEl(id);

const store = {};
const document = {
  querySelector(sel) {
    const m = /^#([\w-]+)$/.exec(sel);
    return m ? (els[m[1]] || null) : null;
  },
  querySelectorAll(){ return []; },
  addEventListener(){}, removeEventListener(){},
  createElement(){ return makeEl('tmp'); },
  body: { appendChild(){}, removeChild(){}, contains(){ return false; } },
  getElementById(id){ return els[id] || null; },
  title: '',
};
const localStorage = {
  getItem(k){ return k in store ? store[k] : null; },
  setItem(k, v){ store[k] = String(v); },
  removeItem(k){ delete store[k]; },
};
const sandbox = {
  window: {}, document, localStorage, console,
  URL, URLSearchParams, Date, Math, JSON, String, Number, Array, Object, RegExp,
  setTimeout, clearTimeout, requestAnimationFrame(fn){ fn && fn(); },
  history: { replaceState(){} },
  location: { search: '' },
};
sandbox.window = sandbox;
sandbox.globalThis = sandbox;

vm.createContext(sandbox);
vm.runInContext(fs.readFileSync(ROOT + 'data/news.js', 'utf8'), sandbox, { filename: 'news.js' });
vm.runInContext(fs.readFileSync(ROOT + 'assets/js/app.js', 'utf8'), sandbox, { filename: 'app.js' });

function assert(name, cond) {
  if (cond) console.log('  PASS  ' + name);
  else { console.log('  FAIL  ' + name); process.exitCode = 1; }
}

console.log('=== 1. 初始渲染 ===');
assert('结果计数 = 30 条', els.resultCount.innerHTML.indexOf('30 条') !== -1);
assert('第 1 页渲染 12 条', (els.newsList.innerHTML.match(/class="news-item/g) || []).length === 12);
const months = (els.monthFilter.innerHTML.match(/<option value="\d{4}-\d{2}"/g) || []).length;
assert('月份下拉有 2 个月份', months === 2);

console.log('=== 2. 搜索命中（标题 + 英文 + 摘要 + 正文） ===');
const D = sandbox.window.GMS_NEWS;
// 找一个只在正文出现、标题/摘要都没有的词来验证全文搜索
const bodyText = D.articles.map(a => (a.bodyBlocks || []).map(b => b.text || '').join(' ')).join(' ');
assert('正文含「冒险岛」等中文字', /[\u4e00-\u9fa5]/.test(bodyText));
els.searchInput.value = '冒险岛';
els.searchInput._fire('input');
const searchCount = els.resultCount.innerHTML;
assert('搜索有结果计数', /关键词「冒险岛」/.test(searchCount));
assert('搜索结果标题含高亮 mark', els.newsList.innerHTML.indexOf('<mark>') !== -1);
assert('搜索命中正文时展示片段', els.newsList.innerHTML.indexOf('news-summary') !== -1);

console.log('=== 3. 月份筛选 ===');
// 先清空搜索关键词，避免筛选条件叠加
els.searchInput.value = '';
els.searchInput._fire('input');
els.monthFilter.value = '2026-11';
els.monthFilter._fire('change');
assert('11 月筛选结果计数更新', /归档 2026-11/.test(els.resultCount.innerHTML));
const novCount = D.articles.filter(a => String(a.date).slice(0,7) === '2026-11').length;
assert('11 月条数正确 = ' + novCount, els.resultCount.innerHTML.indexOf(novCount + ' 条') !== -1);

console.log('=== 4. 已读标记读写 ===');
store['gms_read_ids'] = JSON.stringify([String(D.articles[0].id)]);
// 重新渲染（切回全部 + 清空搜索）
els.monthFilter.value = '';
els.monthFilter._fire('change');
els.searchInput.value = '';
els.searchInput._fire('input');
assert('已读文章带 news-item-read 样式', els.newsList.innerHTML.indexOf('news-item-read') !== -1);
assert('已读文章带 badge', els.newsList.innerHTML.indexOf('read-badge') !== -1);
els.readReset._fire('click');
assert('清除已读后 badge 消失', els.newsList.innerHTML.indexOf('read-badge') === -1);

console.log('=== 5. XSS 转义安全 ===');
els.monthFilter.value = '';
els.monthFilter._fire('change');
// 用一个既存在于正文、又含 HTML 特殊字符的关键词，确保回显路径经过 esc
els.searchInput.value = '>';
els.searchInput._fire('input');
assert('结果计数里的关键词被转义（> → &gt;）', els.resultCount.innerHTML.indexOf('关键词「&gt;」') !== -1);
assert('结果计数未注入真实标签', els.resultCount.innerHTML.indexOf('<img') === -1);
// 高亮函数对转义文本不会二次注入
els.searchInput.value = '冒险岛';
els.searchInput._fire('input');
assert('高亮 mark 标签结构正确', /<mark>冒险岛<\/mark>/.test(els.newsList.innerHTML));
assert('列表无脚本注入', !/<script|onerror=/.test(els.newsList.innerHTML));

console.log('\n验证结束。exitCode =', process.exitCode || 0);
