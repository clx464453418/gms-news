/* 解封进度计算器 · 纯前端，数据来自 data/liberation.js */
(function () {
  'use strict';

  var D = window.LIBERATION_DATA;
  if (!D) return;

  var KEY = 'gms_liberation_v1';
  var DAY = 86400000;

  function $(id) { return document.getElementById(id); }
  function pad(n) { return n < 10 ? '0' + n : '' + n; }
  function dayStr(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function parseDay(s) {
    var p = String(s || '').split('-');
    var y = Number(p[0]), m = Number(p[1]), d = Number(p[2]);
    if (!y || !m || !d) return new Date();
    return new Date(y, m - 1, d);
  }
  function fmtDate(d) { return d.getFullYear() + '/' + pad(d.getMonth() + 1) + '/' + pad(d.getDate()); }
  function fmtMD(d) { return (d.getMonth() + 1) + '月' + d.getDate() + '日'; }
  function num(v, dflt) {
    var n = Number(v);
    return isFinite(n) && n >= 0 ? n : (dflt || 0);
  }
  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function defaultState() {
    return {
      mode: 'genesis',
      start: dayStr(new Date()),
      held: 0,
      frag: 0,
      pass: false,
      task: 0,
      bosses: {},
      daily: {}
    };
  }

  function load() {
    var d = defaultState();
    try {
      var raw = localStorage.getItem(KEY);
      if (!raw) return d;
      var s = JSON.parse(raw);
      if (!s || typeof s !== 'object') return d;
      return {
        mode: D.modes[s.mode] ? s.mode : d.mode,
        start: /^\d{4}-\d{2}-\d{2}$/.test(s.start) ? s.start : d.start,
        held: num(s.held, 0),
        frag: num(s.frag, 0),
        pass: !!s.pass,
        task: num(s.task, 0),
        bosses: s.bosses && typeof s.bosses === 'object' ? s.bosses : {},
        daily: s.daily && typeof s.daily === 'object' ? s.daily : {}
      };
    } catch (e) { return d; }
  }

  var state = load();

  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* 隐私模式下忽略 */ }
  }
  function modeData() { return D.modes[state.mode]; }
  function bossKey(id) { return state.mode + ':' + id; }

  function getBossSetting(b) {
    var k = bossKey(b.id);
    var s = state.bosses[k];
    if (!s || typeof s !== 'object') s = state.bosses[k] = { d: b.def, p: 1, c: false };
    var valid = false;
    for (var i = 0; i < b.diffs.length; i++) if (b.diffs[i].n === s.d) valid = true;
    if (!valid) s.d = b.def;
    s.p = Math.max(1, Math.min(6, Math.round(num(s.p, 1))));
    return s;
  }
  function diffOf(b, name) {
    for (var i = 0; i < b.diffs.length; i++) if (b.diffs[i].n === name) return b.diffs[i];
    return b.diffs[0];
  }
  function bossGain(b) {
    var s = getBossSetting(b);
    if (s.c) return { traces: 0, vouchers: 0, frag: 0 };
    var df = diffOf(b, s.d);
    var mult = state.pass ? (modeData().passMultiplier || 1) : 1;
    var vouchers = df.v ? Math.round(df.v / s.p) : 0;
    return {
      traces: Math.round(df.t * mult / s.p),
      vouchers: vouchers,
      frag: vouchers * (df.vf || 0)
    };
  }
  function weeklyTotal() {
    var t = 0, f = 0, v = 0;
    modeData().weekly.forEach(function (b) {
      var g = bossGain(b);
      t += g.traces; f += g.frag; v += g.vouchers;
    });
    return { traces: t, frag: f, vouchers: v };
  }
  function monthlyTotal() {
    var t = 0;
    (modeData().monthly || []).forEach(function (b) { t += bossGain(b).traces; });
    return t;
  }
  function dailyFrag() {
    var t = 0, list = modeData().daily || [];
    list.forEach(function (x) { if (state.daily[x.id]) t += x.f; });
    return t;
  }

  /* 创世 / 命运：按周模拟，每 4 周加一次月 BOSS 点数 */
  function simulateSimple(total, weekly, monthly, held, start) {
    var cur = num(held, 0), week = 0, rows = [], base = parseDay(start);
    while (cur < total && week < 520) {
      week++;
      var gain = weekly + (week % 4 === 0 ? monthly : 0);
      cur += gain;
      rows.push({
        week: week,
        from: new Date(base.getTime() + (week - 1) * 7 * DAY),
        to: new Date(base.getTime() + (week * 7 - 1) * DAY),
        gain: gain, total: cur
      });
    }
    return {
      weeks: week,
      date: new Date(base.getTime() + (Math.max(1, week) * 7 - 1) * DAY),
      rows: rows,
      done: cur >= total
    };
  }

  /* 命运副手：按天模拟，痕迹按周发、碎片每天发 */
  function simulateAstra(heldT, heldF, weeklyT, weeklyF, dailyF, start) {
    var m = modeData();
    var t = num(heldT, 0), f = num(heldF, 0);
    var base = parseDay(start), day = 0;
    var finishT = null, finishF = null, rows = [];
    while ((t < m.totalTraces || f < m.totalFragments) && day < 3650) {
      day++;
      f += dailyF;
      if (day % 7 === 0) {
        t += weeklyT;
        f += weeklyF;
        var from = new Date(base.getTime() + (day - 7) * DAY);
        rows.push({
          week: day / 7, from: from, to: new Date(from.getTime() + 6 * DAY),
          gain: weeklyT, fragGain: weeklyF + dailyF * 7, total: t, fragTotal: f
        });
        if (t >= m.totalTraces && finishT === null) finishT = new Date(from.getTime() + 6 * DAY);
        if (f >= m.totalFragments && finishF === null) finishF = new Date(from.getTime() + 6 * DAY);
      }
    }
    var ft = finishT ? finishT.getTime() : 0;
    var ff = finishF ? finishF.getTime() : 0;
    return {
      date: new Date(Math.max(ft, ff)),
      weeks: Math.max(Math.ceil((finishT ? finishT.getTime() - base.getTime() : 0) / (7 * DAY)), Math.ceil((finishF ? finishF.getTime() - base.getTime() : 0) / (7 * DAY))),
      finishT: finishT, finishF: finishF,
      rows: rows,
      done: finishT !== null && finishF !== null
    };
  }

  function renderTabs() {
    var tabs = document.querySelectorAll('.lib-tab');
    for (var i = 0; i < tabs.length; i++) {
      var on = tabs[i].dataset.mode === state.mode;
      tabs[i].classList.toggle('active', on);
      tabs[i].setAttribute('aria-selected', on ? 'true' : 'false');
    }
  }

  function renderFields() {
    var m = modeData();
    $('startDate').value = state.start;
    $('heldPoints').value = state.held;
    $('heldFragments').value = state.frag;
    $('passOn').checked = state.pass;
    $('passField').hidden = !m.passMultiplier || m.passMultiplier === 1;
    $('dailyBox').hidden = !m.daily;
    $('bossHint').textContent = m.key === 'astra'
      ? '极限难度掉落的券可按对应价值折算为碎片；队伍人数会平分痕迹与券。'
      : '未标记「已清」的 BOSS 会计入每周点数；队伍人数会平分痕迹。';

    var taskSel = $('currentTask');
    taskSel.innerHTML = '';
    m.tasks.forEach(function (t, i) {
      var op = document.createElement('option');
      op.value = String(i);
      op.textContent = t.name + ' · ' + (t.need || t.traces || 0) + (m.key === 'astra' ? ' 痕迹' : ' 点');
      taskSel.appendChild(op);
    });
    taskSel.value = String(Math.min(state.task, m.tasks.length - 1));
  }

  function renderDaily() {
    var box = $('dailyList');
    var list = modeData().daily || [];
    box.innerHTML = list.map(function (x) {
      return '<label><input type="checkbox" data-daily="' + esc(x.id) + '"' +
        (state.daily[x.id] ? ' checked' : '') + ' />' + esc(x.name) + ' +' + x.f + '</label>';
    }).join('');
  }

  function bossRowHtml(b, monthly) {
    var s = getBossSetting(b);
    var g = bossGain(b);
    var opts = b.diffs.map(function (d) {
      return '<option value="' + esc(d.n) + '"' + (d.n === s.d ? ' selected' : '') + '>' + esc(d.n) + '</option>';
    }).join('');
    var party = '';
    for (var i = 1; i <= 6; i++) {
      party += '<option value="' + i + '"' + (i === s.p ? ' selected' : '') + '>' + i + '人</option>';
    }
    var extra = g.vouchers ? ' <small>券+' + g.vouchers + '</small>' : '';
    return '<div class="lib-boss' + (s.c ? ' cleared' : '') + '" data-id="' + esc(b.id) + '" data-monthly="' + (monthly ? '1' : '0') + '">' +
      '<div class="lib-boss-name">' + esc(b.name) + '<small>' + esc(b.en) + (monthly ? ' · 每月' : '') + '</small></div>' +
      '<select class="lib-boss-diff" aria-label="' + esc(b.name) + '难度">' + opts + '</select>' +
      '<select class="lib-boss-party" aria-label="' + esc(b.name) + '队伍人数">' + party + '</select>' +
      '<div class="lib-boss-gain">+' + g.traces + extra + '</div>' +
      '<label class="lib-clear"><input type="checkbox" class="lib-boss-clear"' + (s.c ? ' checked' : '') + ' />已清</label>' +
      '</div>';
  }

  function renderBosses() {
    var m = modeData();
    var html = m.weekly.map(function (b) { return bossRowHtml(b, false); }).join('');
    if (m.monthly && m.monthly.length) {
      html += '<div class="lib-boss-month-label">每月 BOSS</div>';
      html += m.monthly.map(function (b) { return bossRowHtml(b, true); }).join('');
    }
    $('bossList').innerHTML = html;
    var all = m.weekly.concat(m.monthly || []);
    var allCleared = all.length > 0;
    all.forEach(function (b) { if (!getBossSetting(b).c) allCleared = false; });
    $('toggleAllBtn').textContent = allCleared ? '全部标为未清' : '全部标为已清';
  }

  function statHtml(label, value, unit) {
    return '<div class="lib-stat"><span>' + esc(label) + '</span><strong>' + esc(value) + '</strong>' +
      (unit ? '<small>' + esc(unit) + '</small>' : '') + '</div>';
  }

  function renderResults() {
    var m = modeData();
    var wk = weeklyTotal(), mo = monthlyTotal(), df = dailyFrag();
    var finish, weeks, rows;

    if (m.key === 'astra') {
      finish = simulateAstra(state.held, state.frag, wk.traces, wk.frag, df, state.start);
      weeks = finish.weeks;
      rows = finish.rows;
    } else {
      finish = simulateSimple(m.total, wk.traces, mo, state.held, state.start);
      weeks = finish.weeks;
      rows = finish.rows;
    }

    $('heroMode').textContent = m.name;
    $('heroTarget').textContent = m.key === 'astra'
      ? '目标 ' + m.totalTraces.toLocaleString() + ' 痕迹 + ' + m.totalFragments.toLocaleString() + ' 碎片'
      : '目标 ' + m.total.toLocaleString() + ' ' + m.unit;

    $('finishDate').textContent = finish.done ? fmtDate(finish.date) : '—';
    $('finishSub').textContent = finish.done
      ? '从 ' + fmtDate(parseDay(state.start)) + ' 开始，按当前设置推算'
      : '当前设置无法完成，请检查 BOSS 是否都标记为已清';
    $('weeksBadge').textContent = finish.done ? (weeks + ' 周') : '未完成';

    var cur = num(state.held, 0);
    var pct = Math.min(100, Math.round(cur / (m.key === 'astra' ? m.totalTraces : m.total) * 100));
    $('progressPct').textContent = pct + '%';
    $('progressFill').style.width = pct + '%';
    var task = m.tasks[Math.min(state.task, m.tasks.length - 1)];
    $('progressLabel').textContent = '当前关卡：' + task.name;
    $('progressSub').textContent = '持有 ' + cur.toLocaleString() + ' / ' +
      (m.key === 'astra' ? m.totalTraces : m.total).toLocaleString() + ' ' + m.unit +
      '（本关需 ' + (task.need || task.traces || 0).toLocaleString() + '）';

    $('fragBarBox').hidden = m.key !== 'astra';
    $('fragSub').hidden = m.key !== 'astra';
    if (m.key === 'astra') {
      var fp = Math.min(100, Math.round(num(state.frag, 0) / m.totalFragments * 100));
      $('fragFill').style.width = fp + '%';
      $('fragSub').textContent = '持有碎片 ' + num(state.frag, 0).toLocaleString() + ' / ' + m.totalFragments.toLocaleString() +
        '（' + fp + '%）· 碎片达标约 ' + (finish.finishF ? weeks + ' 周' : '未完成');
    }

    var stats = m.key === 'astra'
      ? statHtml('每周痕迹', wk.traces) +
        statHtml('每周券', wk.vouchers, '张') +
        statHtml('每日碎片', df, '个') +
        statHtml('碎片周获取', (wk.frag + df * 7), '个')
      : statHtml('每周点数', wk.traces) +
        statHtml('月 BOSS', mo, '点') +
        statHtml('4 周合计', wk.traces * 4 + mo) +
        statHtml('预计周期', finish.done ? weeks : '—', '周');
    $('statsGrid').innerHTML = stats;

    $('calList').innerHTML = rows.length
      ? rows.slice(0, 12).map(function (r) {
        var gain = m.key === 'astra'
          ? '+' + r.gain + ' 痕迹 · +' + r.fragGain + ' 碎片'
          : '+' + r.gain + ' 点';
        var total = m.key === 'astra'
          ? '痕 ' + r.total.toLocaleString() + ' · 碎 ' + r.fragTotal.toLocaleString()
          : '累计 ' + r.total.toLocaleString();
        return '<div class="lib-cal-row"><span class="lib-cal-date">第 ' + r.week + ' 周 · ' +
          fmtMD(r.from) + '–' + fmtMD(r.to) + '</span><span class="lib-cal-gain">' + gain +
          '</span><span class="lib-cal-total">' + total + '</span></div>';
      }).join('')
      : '<div class="lib-cal-row">当前设置没有可计入的点数来源</div>';

    $('disclaimer').textContent = D.disclaimer;
  }

  function renderAll() {
    renderTabs();
    renderFields();
    renderDaily();
    renderBosses();
    renderResults();
  }

  /* ---------- 事件 ---------- */
  $('modeTabs').addEventListener('click', function (e) {
    var btn = e.target.closest('.lib-tab');
    if (!btn || btn.dataset.mode === state.mode) return;
    state.mode = btn.dataset.mode;
    state.task = 0;
    save();
    renderAll();
    /* 切换 tab 后滚到内容区开头，绝不回网页顶部 */
    var main = $('libMain');
    if (main && main.scrollIntoView) main.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });

  $('startDate').addEventListener('change', function () {
    if (/^\d{4}-\d{2}-\d{2}$/.test(this.value)) { state.start = this.value; save(); renderResults(); }
  });
  $('heldPoints').addEventListener('input', function () {
    state.held = num(this.value, 0); save(); renderResults();
  });
  $('heldFragments').addEventListener('input', function () {
    state.frag = num(this.value, 0); save(); renderResults();
  });
  $('currentTask').addEventListener('change', function () {
    state.task = num(this.value, 0); save(); renderResults();
  });
  $('passOn').addEventListener('change', function () {
    state.pass = this.checked; save(); renderBosses(); renderResults();
  });

  $('dailyList').addEventListener('change', function (e) {
    var el = e.target;
    if (!el.dataset || !el.dataset.daily) return;
    state.daily[el.dataset.daily] = el.checked;
    save(); renderResults();
  });

  $('bossList').addEventListener('change', function (e) {
    var el = e.target;
    var row = el.closest('.lib-boss');
    if (!row) return;
    var b = null;
    var list = modeData().weekly.concat(modeData().monthly || []);
    for (var i = 0; i < list.length; i++) if (list[i].id === row.dataset.id) b = list[i];
    if (!b) return;
    var s = getBossSetting(b);
    if (el.classList.contains('lib-boss-diff')) s.d = el.value;
    if (el.classList.contains('lib-boss-party')) s.p = num(el.value, 1);
    if (el.classList.contains('lib-boss-clear')) s.c = el.checked;
    save(); renderBosses(); renderResults();
  });

  $('toggleAllBtn').addEventListener('click', function () {
    var m = modeData();
    var all = m.weekly.concat(m.monthly || []);
    var allCleared = true;
    all.forEach(function (b) { if (!getBossSetting(b).c) allCleared = false; });
    all.forEach(function (b) { getBossSetting(b).c = !allCleared; });
    this.textContent = allCleared ? '全部标为已清' : '全部标为未清';
    save(); renderBosses(); renderResults();
  });

  $('resetBtn').addEventListener('click', function () {
    var keepMode = state.mode;
    state = defaultState();
    state.mode = keepMode;
    save(); renderAll();
    $('toggleAllBtn').textContent = '全部标为已清';
  });

  renderAll();
})();
