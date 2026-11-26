/* HEXA 六转技能规划器 —— 纯前端，进度存 localStorage */
(function () {
  'use strict';
  var DATA = window.HEXA_DATA;
  if (!DATA) { document.body.innerHTML = '<p style="padding:40px;color:#c33">HEXA 数据未加载，请确认 data/hexa.js 存在。</p>'; return; }
  var classes = DATA.classes;
  var tiers = DATA.costTiers;
  var STORE_KEY = 'gms_hexa_plan_v1';

  var state = {
    classId: null,
    levels: {},          // nodeId -> {cur, target}
    route: null,         // [{nodeId, target}] 升级路线步骤
    dailyFrag: 50,
    ownedFrag: 0,
    jobFilter: 'all',
    keyword: ''
  };

  function $(s, root) { return (root || document).querySelector(s); }
  function $$(s, root) { return Array.prototype.slice.call((root || document).querySelectorAll(s)); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

  function currentClass() { return classes.find(function (c) { return c.id === state.classId; }); }

  /* ---------- 存档 ---------- */
  function save() {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify({
        classId: state.classId, levels: state.levels, route: state.route,
        dailyFrag: state.dailyFrag, ownedFrag: state.ownedFrag
      }));
    } catch (e) { /* 隐私模式下忽略 */ }
  }
  function load() {
    try {
      var raw = localStorage.getItem(STORE_KEY);
      if (!raw) return;
      var d = JSON.parse(raw);
      if (d.classId) state.classId = d.classId;
      if (d.levels) state.levels = d.levels;
      if (Array.isArray(d.route)) state.route = d.route;
      if (typeof d.dailyFrag === 'number') state.dailyFrag = d.dailyFrag;
      if (typeof d.ownedFrag === 'number') state.ownedFrag = d.ownedFrag;
    } catch (e) { /* 坏数据忽略 */ }
  }

  /* ---------- 成本计算 ---------- */
  // 累计成本：起始->L 级。分段：1-10, 11-20, 21-30
  // 注意：Origin 起始就是 1 级（免费赠送），所以它的 1->10 段按 9 级计
  function cumulative(type, level) {
    var t = tiers[type] || tiers.mastery;
    var fr = t.fragments, er = t.erda;
    var result = { fragments: 0, erda: 0 };
    var base = type === 'origin' ? 1 : 0;
    var lv = Math.max(base, Math.min(30, level));
    var eff = lv - base; // 实际升级级数
    var sizes = type === 'origin' ? [9, 10, 10] : [10, 10, 10]; // Origin 从1级起，第一段只有9级
    var remain = eff;
    for (var i = 0; i < 3; i++) {
      var take = Math.min(remain, sizes[i]);
      if (take <= 0) break;
      result.fragments += fr[i] * take / sizes[i];
      result.erda += er[i] * take / sizes[i];
      remain -= take;
    }
    return result;
  }
  function rangeCost(type, from, to) {
    if (to <= from) return { fragments: 0, erda: 0 };
    var a = cumulative(type, from), b = cumulative(type, to);
    return { fragments: Math.max(0, Math.round(b.fragments - a.fragments)), erda: Math.max(0, Math.round(b.erda - a.erda)) };
  }

  /* ---------- 职业选择 ---------- */
  function buildTabs() {
    var jobs = [{ id: 'all', name: '全部' }].concat(
      ['战士', '法师', '弓箭手', '飞侠', '海盗', '飞侠/海盗'].map(function (j) { return { id: j, name: j }; })
    );
    $('#jobTabs').innerHTML = jobs.map(function (j) {
      var count = j.id === 'all' ? classes.length : classes.filter(function (c) { return c.job === j.id; }).length;
      return '<button class="hexa-tab' + (state.jobFilter === j.id ? ' active' : '') + '" data-job="' + esc(j.id) + '">' +
        esc(j.name) + '<span>' + count + '</span></button>';
    }).join('');
    $('#jobTabs').onclick = function (e) {
      var b = e.target.closest('[data-job]');
      if (!b) return;
      state.jobFilter = b.getAttribute('data-job');
      buildTabs(); renderClassGrid();
    };
  }

  function renderClassGrid() {
    var list = classes.filter(function (c) {
      if (state.jobFilter !== 'all' && c.job !== state.jobFilter) return false;
      if (state.keyword) {
        var k = state.keyword.toLowerCase();
        if (c.name.indexOf(state.keyword) < 0 && c.nameEn.toLowerCase().indexOf(k) < 0 && c.id.indexOf(k) < 0) return false;
      }
      return true;
    });
    $('#classGrid').innerHTML = list.length ? list.map(function (c) {
      var types = {};
      c.nodes.forEach(function (n) { types[n.type] = (types[n.type] || 0) + 1; });
      var clsIcon = c.image
        ? '<img loading="lazy" src="' + esc(c.image) + '" alt="' + esc(c.name) + '" />'
        : esc(c.name.slice(0, 1));
      return '<button class="hexa-class-card' + (state.classId === c.id ? ' selected' : '') + '" data-id="' + esc(c.id) + '">' +
        '<span class="hexa-class-icon">' + clsIcon + '</span>' +
        '<span class="hexa-class-info"><strong>' + esc(c.name) + '</strong><small>' + esc(c.nameEn) + ' · ' + esc(c.family) + '</small></span>' +
        '<span class="hexa-class-meta">' + esc(c.job) + '<br>' + (types.origin || 0) + '/' + (types.mastery || 0) + '/' + (types.boost || 0) + '</span>' +
        '</button>';
    }).join('') : '<div class="hexa-empty">没有匹配的职业，换个关键词试试～</div>';
    $('#classGrid').onclick = function (e) {
      var card = e.target.closest('[data-id]');
      if (!card) return;
      state.classId = card.getAttribute('data-id');
      save(); showPlan();
    };
  }

  /* ---------- 节点规划 ---------- */
  var TYPE_INFO = {
    origin: { name: 'Origin 起源技能', desc: '六转核心主动技能，优先级最高' },
    ascent: { name: 'Ascent 登天技能', desc: '第二主动技能' },
    mastery: { name: 'Mastery 精通核心', desc: '强化四转技能' },
    boost: { name: 'Boost 强化核心', desc: '强化五转职业技能' },
    common: { name: 'Common 通用核心', desc: '全职业共享技能（Sol Janus 等）' }
  };
  var TYPE_ORDER = ['origin', 'ascent', 'mastery', 'boost', 'common'];

  function getLevels(node) {
    var lv = state.levels[node.id];
    if (!lv) {
      lv = { cur: node.type === 'origin' ? 1 : 0, target: node.type === 'origin' ? 10 : 0 };
      state.levels[node.id] = lv;
    }
    return lv;
  }

  function showPlan() {
    var c = currentClass();
    if (!c) return;
    $('#classPanel').hidden = true;
    $('#planPanel').hidden = false;
    $('#currentClass').textContent = c.name + ' · ' + c.nameEn;
    $('#dailyFrag').value = state.dailyFrag;
    $('#ownedFrag').value = state.ownedFrag;

    var byType = {};
    c.nodes.forEach(function (n) { (byType[n.type] = byType[n.type] || []).push(n); });
    $('#nodeGroups').innerHTML = TYPE_ORDER.filter(function (t) { return byType[t]; }).map(function (t) {
      var info = TYPE_INFO[t];
      var rows = byType[t].map(function (n) {
        var lv = getLevels(n);
        var cost = rangeCost(n.type, lv.cur, lv.target);
        var icon = n.image
          ? '<img class="hexa-node-icon" loading="lazy" src="' + esc(n.image) + '" alt="' + esc(n.label) + '" />'
          : '<span class="hexa-node-icon hexa-icon-none">◈</span>';
        var subs = (n.skills || []).length > 1
          ? '<div class="hexa-subskills">' + n.skills.map(function (s) {
              return '<span class="hexa-subskill" title="' + esc(s.labelEn || s.label) + '">' +
                (s.image ? '<img loading="lazy" src="' + esc(s.image) + '" alt="" />' : '') +
                esc(s.label) + '</span>';
            }).join('') + '</div>'
          : '';
        return '<div class="hexa-node-row" data-node="' + esc(n.id) + '">' +
          '<div class="hexa-node-name">' + icon +
            '<div class="hexa-node-title">' + esc(n.label) + '<small>' + esc(n.labelEn || '') + '</small>' + subs + '</div>' +
          '</div>' +
          '<label>当前 <input type="number" class="hexa-input cur" min="0" max="30" value="' + lv.cur + '" /></label>' +
          '<span class="hexa-arrow">→</span>' +
          '<label>目标 <input type="number" class="hexa-input target" min="0" max="30" value="' + lv.target + '" /></label>' +
          '<div class="hexa-node-cost"><span title="索尔碎片">◈ ' + cost.fragments + '</span><span title="大核">✦ ' + cost.erda + '</span></div>' +
          '</div>';
      }).join('');
      return '<div class="hexa-node-group"><div class="hexa-group-head"><h3>' + esc(info.name) + '</h3><span>' + esc(info.desc) + '</span></div>' + rows + '</div>';
    }).join('');
    updateSummary();
    renderRoute();
  }

  function onNodeInput(e) {
    var row = e.target.closest('[data-node]');
    if (!row || !e.target.classList.contains('hexa-input')) return;
    var id = row.getAttribute('data-node');
    var lv = state.levels[id];
    if (!lv) return;
    var v = Math.max(0, Math.min(30, parseInt(e.target.value, 10) || 0));
    if (e.target.classList.contains('cur')) lv.cur = v; else lv.target = v;
    e.target.value = v;
    // 更新本行成本
    var node = currentClass().nodes.find(function (n) { return n.id === id; });
    var cost = rangeCost(node.type, lv.cur, lv.target);
    var costEl = $('.hexa-node-cost', row);
    costEl.innerHTML = '<span title="索尔碎片">◈ ' + cost.fragments + '</span><span title="大核">✦ ' + cost.erda + '</span>';
    updateSummary(); save();
  }

  function updateSummary() {
    var totalFrag = 0, totalErda = 0, upgrades = 0;
    var c = currentClass();
    if (!c) return;
    c.nodes.forEach(function (n) {
      var lv = state.levels[n.id];
      if (!lv || lv.target <= lv.cur) return;
      var cost = rangeCost(n.type, lv.cur, lv.target);
      totalFrag += cost.fragments; totalErda += cost.erda; upgrades++;
    });
    $('#sumFrag').textContent = totalFrag.toLocaleString('zh-CN');
    $('#sumErda').textContent = totalErda.toLocaleString('zh-CN');
    $('#summaryCount').textContent = upgrades + ' 个节点待提升';

    var need = Math.max(0, totalFrag - state.ownedFrag);
    var daily = Math.max(0, state.dailyFrag);
    if (need === 0) {
      $('#sumDays').textContent = upgrades ? '0' : '—';
      $('#sumDate').textContent = need === 0 && upgrades ? '碎片已足够' : '请先设置目标等级';
    } else if (daily === 0) {
      $('#sumDays').textContent = '—';
      $('#sumDate').textContent = '请填写每日碎片获取量';
    } else {
      var days = Math.ceil(need / daily);
      $('#sumDays').textContent = days + ' 天';
      var d = new Date(); d.setDate(d.getDate() + days);
      $('#sumDate').textContent = '按当前速度约 ' + (d.getMonth() + 1) + '月' + d.getDate() + '日完成';
    }
  }

  /* ---------- 推荐路线（真实数据，按加点顺序） ---------- */
  var ROUTES = window.HEXA_ROUTES || {};
  var routeSel = -1;
  var showDone = false;

  function buildDefaultRoute(c) {
    var rec = ROUTES[c.id];
    if (!rec || !rec.checkpoints) return [];
    return rec.checkpoints.map(function (cp) {
      return { nodeId: cp.nodeId, target: cp.targetLevel, phase: cp.phase || 1 };
    });
  }
  function routeNode(c, step) {
    return c.nodes.find(function (n) { return n.id === step.nodeId; });
  }
  function stepDone(c, step) {
    var n = routeNode(c, step);
    return !n || step.target <= getLevels(n).cur;
  }
  function cumCostTo(c, index) {
    var frag = 0, erda = 0;
    for (var i = 0; i <= index && i < state.route.length; i++) {
      var step = state.route[i], n = routeNode(c, step);
      if (!n || stepDone(c, step)) continue;
      var cost = rangeCost(n.type, Math.min(getLevels(n).cur, step.target), step.target);
      frag += cost.fragments; erda += cost.erda;
    }
    return { fragments: frag, erda: erda };
  }
  function renderRoute() {
    var panel = $('#routePanel');
    if (!panel || panel.hidden || !state.route) return;
    var c = currentClass();
    if (!c) return;
    var rec = ROUTES[c.id];
    $('#routeRev').textContent = rec && rec.revision ? '数据版本 ' + rec.revision : '';
    var grid = $('#routeGrid');
    var shown = 0, doneCount = 0;
    grid.innerHTML = state.route.map(function (step, i) {
      var n = routeNode(c, step);
      if (!n) return '';
      var done = stepDone(c, step);
      if (done) { doneCount++; if (!showDone) return ''; }
      shown++;
      var cls = 'rec-cell' + (routeSel === i ? ' selected' : '') + (done ? ' done' : '');
      return '<li><button class="' + cls + '" data-i="' + i + '" title="' + esc(n.label) + ' → ' + step.target + '级">' +
        (n.image ? '<img loading="lazy" src="' + esc(n.image) + '" alt="' + esc(n.label) + '" />' : '<span class="rec-ph">◈</span>') +
        '<span class="rec-lv">' + step.target + '</span>' +
        '<span class="rec-no">' + (i + 1) + '</span>' +
        '</button></li>';
    }).join('');
    if (!grid.innerHTML) grid.innerHTML = '<li class="hexa-route-empty">推荐路线已全部完成，或暂无数据。</li>';
    var total = cumCostTo(c, state.route.length - 1);
    $('#routeSum').innerHTML =
      '<span>路线 <b>' + state.route.length + '</b> 步 · 已完成 <b>' + doneCount + '</b> · 待升 <b>' + shown + '</b></span>' +
      '<span>剩余碎片 <b>◈ ' + total.fragments.toLocaleString('zh-CN') + '</b> · 大核 <b>✦ ' + total.erda.toLocaleString('zh-CN') + '</b></span>';
    renderRouteDetail(c);
  }

  function renderRouteDetail(c) {
    var box = $('#routeDetail');
    var i = routeSel;
    if (i < 0 || i >= state.route.length) {
      box.innerHTML = '<div class="rec-detail-empty">点任意技能格子，查看这一步需要的碎片、大核与累计消耗。</div>';
      return;
    }
    var step = state.route[i], n = routeNode(c, step);
    if (!n) { box.innerHTML = '<div class="rec-detail-empty">未找到该技能数据。</div>'; return; }
    var cur = getLevels(n).cur, to = Math.max(0, Math.min(30, step.target));
    var done = stepDone(c, step);
    var cost = done ? { fragments: 0, erda: 0 } : rangeCost(n.type, Math.min(cur, to), to);
    var cum = cumCostTo(c, i);
    box.innerHTML = '<div class="rec-detail-head">' +
      (n.image ? '<img src="' + esc(n.image) + '" alt="" />' : '') +
      '<div><strong>' + esc(n.label) + '</strong><small>第 ' + (i + 1) + ' / ' + state.route.length + ' 步 · ' +
        esc(TYPE_INFO[n.type] ? TYPE_INFO[n.type].name : n.type) + (step.phase ? ' · 阶段 ' + step.phase : '') + '</small></div></div>' +
      '<div class="rec-detail-grid">' +
        '<div><span>当前等级</span><b>' + cur + '</b></div>' +
        '<div><span>目标等级</span><input type="number" class="hexa-input route-target" min="0" max="30" value="' + to + '" /></div>' +
        '<div><span>本步碎片</span><b>◈ ' + cost.fragments.toLocaleString('zh-CN') + '</b></div>' +
        '<div><span>本步大核</span><b>✦ ' + cost.erda.toLocaleString('zh-CN') + '</b></div>' +
        '<div><span>累计碎片</span><b>◈ ' + cum.fragments.toLocaleString('zh-CN') + '</b></div>' +
        '<div><span>累计大核</span><b>✦ ' + cum.erda.toLocaleString('zh-CN') + '</b></div></div>' +
      (done ? '<p class="rec-detail-done">该步骤已达等级，不需额外材料。</p>' : '') +
      '<div class="rec-detail-move"><button class="route-up">↑ 上移</button><button class="route-down">↓ 下移</button><button class="route-del">× 移除</button></div>';
  }
  function swapStep(a, b) {
    var t = state.route[a]; state.route[a] = state.route[b]; state.route[b] = t;
  }
  function generateRoute() {
    var c = currentClass();
    if (!c) return;
    state.route = buildDefaultRoute(c);
    routeSel = -1; showDone = false;
    $('#routeShowDone').checked = false;
    $('#routePanel').hidden = false;
    renderRoute(); save();
    $('#routePanel').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  function bindRoute() {
    $('#routeGrid').addEventListener('click', function (e) {
      var cell = e.target.closest('.rec-cell');
      if (!cell) return;
      routeSel = parseInt(cell.getAttribute('data-i'), 10);
      renderRoute();
    });
    $('#routeDetail').addEventListener('change', function (e) {
      if (!e.target.classList.contains('route-target')) return;
      var i = routeSel;
      if (i < 0 || !state.route[i]) return;
      state.route[i].target = Math.max(0, Math.min(30, parseInt(e.target.value, 10) || 0));
      renderRoute(); save();
    });
    $('#routeDetail').addEventListener('click', function (e) {
      var btn = e.target.closest('button');
      if (!btn || routeSel < 0) return;
      var i = routeSel;
      if (btn.classList.contains('route-up') && i > 0) { swapStep(i, i - 1); routeSel = i - 1; }
      else if (btn.classList.contains('route-down') && i < state.route.length - 1) { swapStep(i, i + 1); routeSel = i + 1; }
      else if (btn.classList.contains('route-del')) { state.route.splice(i, 1); routeSel = -1; }
      else return;
      renderRoute(); save();
    });
    $('#routeShowDone').addEventListener('change', function (e) { showDone = e.target.checked; renderRoute(); });
    $('#genRoute').addEventListener('click', generateRoute);
    $('#routeRegen').addEventListener('click', generateRoute);
    $('#routeApply').addEventListener('click', function () {
      var c = currentClass();
      if (!c) return;
      state.route.forEach(function (step) {
        var n = routeNode(c, step);
        if (n) getLevels(n).target = Math.max(getLevels(n).target, step.target);
      });
      showPlan(); save();
    });
  }

  /* ---------- 事件绑定 ---------- */
  function bind() {
    $('#classSearch').addEventListener('input', function (e) { state.keyword = e.target.value.trim(); renderClassGrid(); });
    $('#changeClass').addEventListener('click', function () {
      $('#planPanel').hidden = true; $('#classPanel').hidden = false; renderClassGrid();
    });
    $('#nodeGroups').addEventListener('input', onNodeInput);
    $('#dailyFrag').addEventListener('input', function (e) { state.dailyFrag = Math.max(0, parseInt(e.target.value, 10) || 0); updateSummary(); save(); });
    $('#ownedFrag').addEventListener('input', function (e) { state.ownedFrag = Math.max(0, parseInt(e.target.value, 10) || 0); updateSummary(); save(); });
    $('#bulkTarget').addEventListener('change', function (e) {
      var v = parseInt(e.target.value, 10);
      if (!v) return;
      var c = currentClass();
      c.nodes.forEach(function (n) { state.levels[n.id].target = v; });
      e.target.value = '';
      showPlan(); save();
    });
    $('#resetLevels').addEventListener('click', function () {
      state.levels = {}; showPlan(); save();
    });
    $('#loadPreset').addEventListener('click', function () {
      var c = currentClass();
      c.nodes.forEach(function (n) {
        var lv = getLevels(n);
        // 通用推荐：起源 30、登天 30、精通 30、强化 30；通用核心先 0
        lv.target = n.type === 'common' ? 0 : 30;
      });
      showPlan(); save();
    });
    bindRoute();
  }

  /* ---------- 启动 ---------- */
  load();
  $('#statClasses').textContent = classes.length;
  $('#statNodes').textContent = classes.reduce(function (s, c) { return s + c.nodes.length; }, 0);
  buildTabs();
  renderClassGrid();
  bind();
  if (state.classId && classes.some(function (c) { return c.id === state.classId; })) {
    if (state.route && state.route.length) $('#routePanel').hidden = false;
    showPlan();
  }
})();
