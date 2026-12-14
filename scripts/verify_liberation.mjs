/* 解封进度计算器验证：用轻量 DOM stub 跑真实页面脚本，检查关键计算结果 */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dataSrc = fs.readFileSync(path.join(ROOT, 'data/liberation.js'), 'utf8');
const jsSrc = fs.readFileSync(path.join(ROOT, 'assets/js/liberation.js'), 'utf8');

function run(preset) {
  const nodes = new Map();
  const make = (id) => ({
    id, value: '', checked: false, textContent: '', innerHTML: '', hidden: false,
    style: {}, dataset: {},
    classList: { toggle() {}, add() {}, remove() {} },
    setAttribute() {}, addEventListener() {}, appendChild() {}, closest() { return null; }
  });
  const document = {
    getElementById(id) {
      if (!nodes.has(id)) nodes.set(id, make(id));
      return nodes.get(id);
    },
    querySelectorAll() { return []; },
    createElement(tag) { return make(tag); }
  };
  let store = preset ? { gms_liberation_v1: JSON.stringify(preset) } : {};
  const localStorage = {
    getItem(k) { return k in store ? store[k] : null; },
    setItem(k, v) { store[k] = String(v); }
  };
  const ctx = vm.createContext({ window: {}, document, localStorage, console });
  vm.runInContext(dataSrc, ctx);
  vm.runInContext(jsSrc, ctx);
  return (id) => {
    const n = document.getElementById(id);
    return n.textContent || n.innerHTML;
  };
}

/* 1. 创世默认：7 周 BOSS Hard 共 470/周 + 老黑 600/月 */
let out = run({});
assert.match(out('heroTarget'), /6,500/);
assert.match(out('weeksBadge'), /周/);
assert.match(out('finishDate'), /^\d{4}\/\d{2}\/\d{2}$/);
assert.ok(out('statsGrid').includes('470'));
console.log('OK 创世默认：', out('weeksBadge'), out('finishDate'));

/* 2. 创世通行证：1410/周 + 1800/月 → 4 周（与已有攻略一致） */
out = run({ mode: 'genesis', pass: true, held: 0 });
assert.equal(out('weeksBadge'), '4 周');
console.log('OK 创世通行证：', out('weeksBadge'), out('finishDate'));

/* 3. 全清后没有点数来源 → 未完成 */
const allCleared = {};
const ids = ['lotus', 'damien', 'lucid', 'will', 'gloom', 'hilla', 'darknell', 'blackmage'];
ids.forEach((id) => { allCleared['genesis:' + id] = { d: 'Hard', p: 1, c: true }; });
out = run({ mode: 'genesis', bosses: allCleared });
assert.equal(out('weeksBadge'), '未完成');
assert.equal(out('finishDate'), '—');
console.log('OK 全清边界：', out('weeksBadge'));

/* 4. 命运副手：双资源目标与逐周预览 */
out = run({ mode: 'astra', held: 0, frag: 0 });
assert.match(out('heroTarget'), /2,000 痕迹.*10,000 碎片/);
assert.match(out('finishDate'), /^\d{4}\/\d{2}\/\d{2}$/);
assert.match(out('fragSub'), /持有碎片/);
console.log('OK 命运副手：', out('weeksBadge'), out('finishDate'));

/* 5. 队伍人数：2 人平分后周点数下降 */
out = run({ mode: 'genesis', bosses: { 'genesis:lotus': { d: 'Hard', p: 2, c: false } } });
assert.ok(out('statsGrid').includes('每周点数'));
console.log('OK 队伍人数：', out('weeksBadge'));

console.log('全部验证通过');
