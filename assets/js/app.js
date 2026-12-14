/* ============ 枫叶情报站 · 前端交互 ============ */
(function () {
  'use strict';

  var DATA = window.GMS_NEWS || { articles: [], categories: {}, updatedAt: '', source: '#' };
  var articles = DATA.articles || [];
  var categories = DATA.categories || {};
  var PAGE_SIZE = 12;
  var READ_KEY = 'gms_read_ids';
  var state = { category: 'all', page: 1, keyword: '', month: '' };

  var $ = function (sel) { return document.querySelector(sel); };

  /* ---------- 工具 ---------- */
  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function tagClass(cat) { return 'tag tag-' + (cat || 'general'); }
  function formatDate(d) {
    if (!d) return '';
    var p = d.split('-');
    return p.length === 3 ? p[0] + '.' + p[1] + '.' + p[2] : d;
  }
  function updatedText(iso) {
    if (!iso) return '';
    var d = new Date(iso);
    if (isNaN(d.getTime())) return iso;
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0') +
      ' ' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
  }

  /* ---------- 已读标记（localStorage） ---------- */
  function getReadIds() {
    try {
      var raw = localStorage.getItem(READ_KEY);
      var arr = raw ? JSON.parse(raw) : [];
      return Array.isArray(arr) ? arr : [];
    } catch (err) { return []; }
  }
  function isRead(id) { return getReadIds().indexOf(String(id)) !== -1; }
  function markRead(id) {
    try {
      var arr = getReadIds();
      var sid = String(id);
      if (arr.indexOf(sid) === -1) { arr.push(sid); localStorage.setItem(READ_KEY, JSON.stringify(arr)); }
    } catch (err) { /* 隐私模式 / 存储不可用，忽略即可 */ }
  }

  /* ---------- 搜索命中片段 + 高亮 ---------- */
  // 在纯文本里找关键词，返回带 ... 的上下文片段；输入已 esc 过的文本更安全
  function makeSnippet(text, kw, maxLen) {
    var s = String(text == null ? '' : text).replace(/\s+/g, ' ').trim();
    var at = s.toLowerCase().indexOf(kw.toLowerCase());
    if (at < 0) return esc(s.slice(0, maxLen)) + (s.length > maxLen ? '…' : '');
    var half = Math.floor(maxLen / 2);
    var start = Math.max(0, at - half);
    var end = Math.min(s.length, at + kw.length + half);
    var pre = start > 0 ? '…' : '';
    var post = end < s.length ? '…' : '';
    return pre + highlight(esc(s.slice(start, at)), kw) +
      highlight(esc(s.slice(at, at + kw.length)), kw) +
      highlight(esc(s.slice(at + kw.length, end)), kw) + post;
  }
  // 对已转义的文本做大小写不敏感高亮（kw 用原文，避免 & 等被二次转义）
  function highlight(escapedText, kw) {
    if (!kw) return escapedText;
    var re = new RegExp(kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
    return escapedText.replace(re, function (m) { return '<mark>' + m + '</mark>'; });
  }

  /* ---------- 导航（与其他页面统一为 5 项；分类只在列表 chips 出现） ---------- */
  function buildNav() {
    var nav = $('#mainNav');
    if (!nav) return;
    nav.innerHTML =
      '<a href="index.html" class="nav-link active">首页</a>' +
      '<a href="index.html#newsSection" class="nav-link">资讯</a>' +
      '<a href="sunny.html" class="nav-link nav-sunny">幸运周日</a>' +
      '<a href="hexa.html" class="nav-link nav-hexa">HEXA 规划器</a>' +
      '<a href="guide.html" class="nav-link nav-guide">攻略集</a>';
  }

  // 分类筛选状态只体现在列表 chips 上，不再干扰顶部导航高亮
  function syncActive() {
    document.querySelectorAll('.chip').forEach(function (el) {
      el.classList.toggle('active', el.getAttribute('data-cat') === state.category);
    });
  }

  /* ---------- 焦点卡片 ---------- */
  function buildFeatured() {
    var grid = $('#featuredGrid');
    if (!grid) return;
    var picks = articles.filter(function (a) {
      return a.category === 'update' || a.category === 'general' || a.category === 'events';
    });
    // 优先展示已翻译正文、内容最充实的文章，避免焦点位被一句话公告占满
    var bodyLen = function (a) { return (a.bodyBlocks && a.bodyBlocks.length) || (a.body || '').length || 0; };
    picks = picks.slice().sort(function (a, b) {
      return (bodyLen(b) > 0 ? 1 : 0) - (bodyLen(a) > 0 ? 1 : 0) || bodyLen(b) - bodyLen(a);
    }).slice(0, 3);
    if (!picks.length) picks = articles.slice(0, 3);
    grid.innerHTML = picks.map(function (a) {
      var style = a.image ? ' style="background-image:url(' + esc(a.image) + ')"' : '';
      return '<a class="feature-card" href="article.html?id=' + esc(a.id) + '">' +
        '<div class="feature-thumb"' + style + '><span class="feature-cat">' + esc(a.categoryZh) + '</span></div>' +
        '<div class="feature-body">' +
        '<h3>' + esc(a.title) + '</h3>' +
        '<p>' + esc(a.summary || a.titleEn || '') + '</p>' +
        '<span class="feature-date">🕒 ' + esc(formatDate(a.date)) + '</span>' +
        '</div></a>';
    }).join('');
  }

  /* ---------- 分类筛选条 ---------- */
  function buildChips() {
    var wrap = $('#filterChips');
    if (!wrap) return;
    var keys = ['all'].concat(Object.keys(categories));
    wrap.innerHTML = keys.map(function (k) {
      var label = k === 'all' ? '全部' : categories[k];
      return '<button class="chip' + (k === state.category ? ' active' : '') + '" data-cat="' + k + '">' + esc(label) + '</button>';
    }).join('');
    wrap.addEventListener('click', function (e) {
      var chip = e.target.closest('[data-cat]');
      if (!chip) return;
      state.category = chip.getAttribute('data-cat');
      state.page = 1;
      // 把分类写进 URL，方便分享 / 从内页直达某个分类
      try {
        var u = new URL(window.location.href);
        if (state.category === 'all') u.searchParams.delete('cat');
        else u.searchParams.set('cat', state.category);
        history.replaceState(null, '', u.pathname + u.search + u.hash);
      } catch (err) { /* file:// 下 URL 操作可能受限，忽略即可 */ }
      syncActive();
      renderList();
    });
  }

  /* ---------- 列表 + 分页 ---------- */
  // 供搜索用的纯文本正文（去标签、压缩空白），只构建一次
  var plainBodyCache = {};
  function plainBody(a) {
    if (plainBodyCache[a.id] != null) return plainBodyCache[a.id];
    var parts = [];
    var bs = a.bodyBlocks || [];
    bs.forEach(function (b) { if (b.text) parts.push(b.text); });
    var text = parts.length ? parts.join(' ') : (a.body || '');
    plainBodyCache[a.id] = String(text).replace(/\s+/g, ' ').trim();
    return plainBodyCache[a.id];
  }

  function filtered() {
    var list = articles;
    if (state.category !== 'all') {
      list = list.filter(function (a) { return a.category === state.category; });
    }
    if (state.month) {
      list = list.filter(function (a) { return String(a.date || '').slice(0, 7) === state.month; });
    }
    if (state.keyword) {
      var kw = state.keyword.toLowerCase();
      list = list.filter(function (a) {
        var hay = (a.title + ' ' + (a.titleEn || '') + ' ' + (a.summary || '') + ' ' + plainBody(a)).toLowerCase();
        return hay.indexOf(kw) !== -1;
      });
    }
    return list;
  }

  function renderList() {
    var listEl = $('#newsList');
    if (!listEl) return;
    var list = filtered();
    var totalPages = Math.max(1, Math.ceil(list.length / PAGE_SIZE));
    if (state.page > totalPages) state.page = totalPages;
    var startIdx = (state.page - 1) * PAGE_SIZE;
    var pageItems = list.slice(startIdx, startIdx + PAGE_SIZE);

    // 结果计数（含筛选状态），让用户知道搜到了多少、正文命中多少
    var countEl = $('#resultCount');
    if (countEl) {
      var bits = [list.length + ' 条'];
      if (state.keyword) bits.push('关键词「' + esc(state.keyword) + '」');
      if (state.month) bits.push('归档 ' + esc(state.month));
      if (state.category !== 'all') bits.push(esc(categories[state.category] || state.category));
      countEl.innerHTML = bits.join(' · ');
    }

    if (!pageItems.length) {
      listEl.innerHTML = '<div class="empty-state">没有找到匹配的资讯，换个关键词或月份试试～</div>';
    } else {
      listEl.innerHTML = pageItems.map(function (a) {
        var thumb = a.image
          ? '<span class="news-thumb" style="background-image:url(' + esc(a.image) + ')"></span>'
          : '<span class="news-thumb"></span>';
        var readCls = isRead(a.id) ? ' news-item-read' : '';
        var readBadge = isRead(a.id) ? '<span class="read-badge" title="已读">✓</span>' : '';
        // 有关键词时：标题命中则高亮标题，否则展示正文命中片段；无关键词则用摘要
        var sub;
        var kw = state.keyword;
        var titleHit = kw && a.title.toLowerCase().indexOf(kw.toLowerCase()) !== -1;
        if (kw && !titleHit) {
          sub = '<span class="news-summary">' + makeSnippet(plainBody(a), kw, 90) + '</span>';
        } else {
          var safeSummary = a.summary ? highlight(esc(a.summary), kw) : '';
          if (!safeSummary && kw) safeSummary = highlight(esc(a.titleEn || ''), kw);
          sub = safeSummary ? '<span class="news-summary">' + safeSummary + '</span>' : '';
        }
        var titleHtml = kw ? highlight(esc(a.title), kw) : esc(a.title);
        return '<div class="news-item' + readCls + '">' +
          '<div class="news-title">' + thumb +
          '<div class="news-title-text">' +
          '<a href="article.html?id=' + esc(a.id) + '">' + titleHtml + '</a>' + readBadge + sub +
          '</div></div>' +
          '<span class="' + tagClass(a.category) + '">' + esc(a.categoryZh) + '</span>' +
          '<span class="news-date">' + esc(formatDate(a.date)) + '</span>' +
          '</div>';
      }).join('');
    }

    var pag = $('#pagination');
    if (!pag) return;
    if (totalPages <= 1) { pag.innerHTML = ''; return; }
    var html = '<button class="page-btn" data-page="' + (state.page - 1) + '"' + (state.page === 1 ? ' disabled' : '') + '>‹</button>';
    for (var i = 1; i <= totalPages; i++) {
      html += '<button class="page-btn' + (i === state.page ? ' active' : '') + '" data-page="' + i + '">' + i + '</button>';
    }
    html += '<button class="page-btn" data-page="' + (state.page + 1) + '"' + (state.page === totalPages ? ' disabled' : '') + '>›</button>';
    pag.innerHTML = html;
    pag.onclick = function (e) {
      var btn = e.target.closest('[data-page]');
      if (!btn || btn.disabled) return;
      state.page = parseInt(btn.getAttribute('data-page'), 10);
      renderList();
      var sec = $('#newsSection');
      if (sec) sec.scrollIntoView({ behavior: 'smooth', block: 'start' });
    };
  }

  /* ---------- 搜索 ---------- */
  function initSearch() {
    var toggle = $('#searchToggle');
    var bar = $('#searchBar');
    var input = $('#searchInput');
    var close = $('#searchClose');
    if (!toggle || !bar || !input) return;
    toggle.addEventListener('click', function () {
      bar.hidden = !bar.hidden;
      if (!bar.hidden) input.focus();
    });
    close.addEventListener('click', function () {
      bar.hidden = true;
      input.value = '';
      state.keyword = '';
      state.page = 1;
      renderList();
    });
    input.addEventListener('input', function () {
      state.keyword = input.value.trim();
      state.page = 1;
      renderList();
    });
  }

  /* ---------- 月份归档下拉 ---------- */
  function buildMonthFilter() {
    var sel = $('#monthFilter');
    if (!sel) return;
    var months = {};
    articles.forEach(function (a) { if (a.date) months[String(a.date).slice(0, 7)] = true; });
    var keys = Object.keys(months).sort().reverse();
    sel.innerHTML = '<option value="">全部月份</option>' + keys.map(function (m) {
      var p = m.split('-');
      return '<option value="' + m + '">' + p[0] + ' 年 ' + Number(p[1]) + ' 月</option>';
    }).join('');
    sel.addEventListener('change', function () {
      state.month = sel.value;
      state.page = 1;
      renderList();
    });
  }

  /* ---------- 初始化 ---------- */
  function initHome() {
    var count = $('#heroCount');
    var upd = $('#heroUpdated');
    if (count) count.textContent = articles.length + ' 条资讯';
    if (upd) upd.textContent = '更新于 ' + updatedText(DATA.updatedAt);
    // 支持 index.html?cat=update 直达分类
    try {
      var qs = new URLSearchParams(window.location.search);
      var cat = qs.get('cat');
      if (cat && Object.prototype.hasOwnProperty.call(categories, cat)) state.category = cat;
      var mon = qs.get('month');
      if (mon && /^\d{4}-\d{2}$/.test(mon)) state.month = mon;
    } catch (err) { /* 忽略 */ }
    buildNav();
    buildChips();
    buildMonthFilter();
    var monthSel = $('#monthFilter');
    if (monthSel) monthSel.value = state.month;
    buildFeatured();
    renderList();
    initSearch();
    initReadReset();
  }

  /* ---------- 清除已读记录 ---------- */
  function initReadReset() {
    var btn = $('#readReset');
    if (!btn) return;
    btn.addEventListener('click', function () {
      try { localStorage.removeItem(READ_KEY); } catch (err) { /* 忽略 */ }
      renderList();
      btn.textContent = '已清除 ✓';
      var t = setTimeout(function () { btn.textContent = '清除已读'; clearTimeout(t); }, 1600);
    });
  }

  /* ---------- 图集交互 ---------- */
  function initGallery(imgs) {
    var section = document.querySelector('.gallery-section');
    if (!section) return;
    var toggle = $('#galleryToggle');
    if (toggle) {
      toggle.addEventListener('click', function () {
        var expanded = !section.classList.contains('expanded');
        section.classList.toggle('expanded', expanded);
        section.querySelectorAll('.gallery-cell').forEach(function (c) { c.classList.remove('hidden'); });
        section.querySelectorAll('.gallery-group-toggle').forEach(function (b) {
          b.textContent = expanded ? '已全部展开 ▲' : b.textContent.replace('已全部展开 ▲', '').trim() || b.textContent;
        });
        toggle.textContent = expanded ? '收起全部 ▲' : '展开全部 ' + imgs.length + ' 张 ▾';
      });
    }
    // 单组展开
    section.querySelectorAll('.gallery-group-toggle').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var group = btn.closest('.gallery-group');
        var cells = group.querySelectorAll('.gallery-cell.hidden');
        cells.forEach(function (c) { c.classList.remove('hidden'); });
        btn.textContent = '已展开该组全部 ▲';
      });
    });
    // 点击放大
    section.addEventListener('click', function (e) {
      var cell = e.target.closest('.gallery-cell');
      if (!cell) return;
      var idx = parseInt(cell.getAttribute('data-idx'), 10);
      openLightbox(imgs, idx);
    });
    // 收起时恢复前 12 张（按组计数）
    if (toggle) {
      toggle.addEventListener('click', function () {
        if (section.classList.contains('expanded')) return;
        section.querySelectorAll('.gallery-group').forEach(function (g) {
          g.querySelectorAll('.gallery-cell').forEach(function (c, j) {
            if (j >= 12) c.classList.add('hidden');
          });
        });
        section.querySelectorAll('.gallery-group-toggle').forEach(function (b) {
          b.textContent = '展开该组全部 ▾';
        });
      });
    }
  }

  function openLightbox(imgs, idx) {
    var box = document.createElement('div');
    box.className = 'lightbox';
    box.innerHTML = '<button class="lb-close" aria-label="关闭">✕</button>' +
      '<button class="lb-nav lb-prev" aria-label="上一张">‹</button>' +
      '<img class="lb-img" src="' + esc(imgs[idx].src) + '" alt="' + esc(imgs[idx].label || imgs[idx].alt || '') + '" />' +
      '<button class="lb-nav lb-next" aria-label="下一张">›</button>' +
      '<div class="lb-caption">' + esc(imgs[idx].label || imgs[idx].alt || '资讯配图') + ' <span>' + (idx + 1) + ' / ' + imgs.length + '</span></div>';
    document.body.appendChild(box);
    var cur = idx;
    function show(i) {
      cur = (i + imgs.length) % imgs.length;
      box.querySelector('.lb-img').src = imgs[cur].src;
      box.querySelector('.lb-img').alt = imgs[cur].label || imgs[cur].alt || '';
      box.querySelector('.lb-caption').innerHTML = esc(imgs[cur].label || imgs[cur].alt || '资讯配图') + ' <span>' + (cur + 1) + ' / ' + imgs.length + '</span>';
    }
    box.querySelector('.lb-close').onclick = function () { document.body.removeChild(box); };
    box.querySelector('.lb-prev').onclick = function () { show(cur - 1); };
    box.querySelector('.lb-next').onclick = function () { show(cur + 1); };
    box.onclick = function (e) { if (e.target === box) document.body.removeChild(box); };
    document.addEventListener('keydown', function onKey(e) {
      if (!document.body.contains(box)) { document.removeEventListener('keydown', onKey); return; }
      if (e.key === 'Escape') document.body.removeChild(box);
      else if (e.key === 'ArrowLeft') show(cur - 1);
      else if (e.key === 'ArrowRight') show(cur + 1);
    });
  }

  /* ---------- 文章页 ---------- */
  function initArticle() {
    var params = new URLSearchParams(location.search);
    var id = params.get('id');
    var a = articles.find(function (x) { return String(x.id) === String(id); });
    var main = $('#articleMain');
    if (!main) return;
    if (!a) {
      main.innerHTML = '<div class="empty-state">文章不存在或已被移除。<a href="index.html" style="color:var(--accent)">返回首页</a></div>';
      return;
    }
    document.title = a.title + ' · 枫叶情报站';
    markRead(a.id); // 打开正文即标记已读

    var body = a.body;
    var blocks = a.bodyBlocks || [];
    var bodyHtml;
    var tocItems = [];
    if (blocks.length) {
      // 图文混排：按官网原始顺序渲染，图片直接出现在对应商品介绍之后
      var parts = [];
      var inList = false;
      blocks.forEach(function (b, bi) {
        if (b.type === 'li') {
          if (!inList) { parts.push('<ul>'); inList = true; }
          parts.push('<li>' + esc(b.text || '') + '</li>');
          return;
        }
        if (inList) { parts.push('</ul>'); inList = false; }
        if (b.type === 'h') {
          var lv = Math.min(Math.max(b.level || 2, 2), 4);
          var secId = 'sec-' + bi;
          parts.push('<h' + lv + ' id="' + secId + '">' + esc(b.text || '') + '</h' + lv + '>');
          if ((b.text || '').trim()) tocItems.push({ id: secId, text: b.text.trim(), level: lv, srcLevel: b.level || 2 });
        } else if (b.type === 'img') {
          var label = b.label || b.alt || '资讯配图';
          var figCls = b.wide ? 'inline-figure inline-figure-wide' : 'inline-figure';
          // 图片按真实像素自适应：官网大量商品图原图仅几十像素，
          // 若沿用通栏样式会被放大近十倍又糊又占屏。加载后按 naturalWidth 降级为小卡片。
          parts.push('<figure class="' + figCls + '">' +
            '<img loading="lazy" src="' + esc(b.src) + '" alt="' + esc(label) + '" title="' + esc(label) + '" ' +
            'onload="if(this.naturalWidth<=200){this.parentNode.classList.add(\'figure-compact\')}" />' +
            '<figcaption>' + esc(label) + '</figcaption></figure>');
        } else if (b.text) {
          parts.push('<p>' + esc(b.text) + '</p>');
        }
      });
      if (inList) parts.push('</ul>');
      bodyHtml = '<div class="article-body article-body-rich">' + parts.join('') + '</div>';
    } else if (body) {
      // 兼容旧数据：轻量 markdown：## / ### 标题、- 列表
      var tocIdx = 0;
      var lines = body.split('\n').map(function (line) {
        var h = line.match(/^(#{2,4})\s+(.+)$/);
        if (h) {
          var lv = h[1].length;
          var secId = 'sec-' + (tocIdx++);
          tocItems.push({ id: secId, text: h[2].trim(), level: lv });
          return '<h' + lv + ' id="' + secId + '">' + esc(h[2]) + '</h' + lv + '>';
        }
        if (/^\s*-\s+/.test(line)) {
          return '<li>' + esc(line.replace(/^\s*-\s+/, '')) + '</li>';
        }
        return line ? '<p>' + esc(line) + '</p>' : '';
      }).join('');
      bodyHtml = '<div class="article-body">' + lines + '</div>';
    } else {
      bodyHtml = '<div class="article-notice">这篇文章的正文尚未翻译。下方提供官网原文链接，脚本后续运行会自动补齐中文正文。</div>' +
        '<div class="article-body">' + esc(a.summary || a.titleEn || '') + '</div>';
    }
    // 图集：按官网原始分组展示，每张图带对应商品名（中文）
    // 若正文已内联大量图片（图文混排型文章），不再在底部重复罗列同一批图
    var galleryHtml = '';
    var imgs = [];
    var grp = a.gallery || [];
    var inlineSrcs = {};
    blocks.forEach(function (b) { if (b.type === 'img' && b.src) inlineSrcs[b.src] = true; });
    var inlineCount = Object.keys(inlineSrcs).length;
    var richMixed = inlineCount >= 8; // 正文已充分图文混排
    grp = grp.filter(function (im) { return !inlineSrcs[im.src]; }); // 图集只留正文没有的图
    if (grp.length && !richMixed) {
      // 按分组聚合，保持原始出现顺序
      var groups = [];
      var groupMap = {};
      grp.forEach(function (im) {
        var key = im.group || '其他配图';
        if (!groupMap[key]) { groupMap[key] = { name: key, items: [] }; groups.push(groupMap[key]); }
        groupMap[key].items.push(im);
        imgs.push(im);
      });
      var SHOW = 12;
      var totalHidden = 0;
      var groupHtml = groups.map(function (g) {
        var extra = g.items.length > SHOW ? g.items.length - SHOW : 0;
        totalHidden += extra;
        var cells = g.items.map(function (im, j) {
          var label = im.label || im.alt || '资讯配图';
          var hidden = j >= SHOW ? ' hidden' : '';
          return '<figure class="gallery-cell' + hidden + '" data-idx="' + imgs.indexOf(im) + '">' +
            '<img loading="lazy" src="' + esc(im.src) + '" alt="' + esc(label) + '" title="' + esc(label) + '" />' +
            '<figcaption>' + esc(label) + '</figcaption></figure>';
        }).join('');
        return '<div class="gallery-group">' +
          '<h3 class="gallery-group-title">' + esc(g.name) +
          ' <span>' + g.items.length + ' 款</span></h3>' +
          '<div class="gallery-grid">' + cells + '</div>' +
          (extra ? '<button class="gallery-group-toggle" data-group="' + esc(g.name) + '">展开该组全部 ' + g.items.length + ' 款 ▾</button>' : '') +
          '</div>';
      }).join('');
      galleryHtml = '<section class="gallery-section">' +
        '<div class="gallery-head"><h2>商品图集 <span class="gallery-count">' + grp.length + ' 张 · ' + groups.length + ' 组</span></h2>' +
        (totalHidden ? '<button class="gallery-toggle" id="galleryToggle">展开全部 ' + grp.length + ' 张 ▾</button>' : '') +
        '</div>' + groupHtml + '</section>';
    } else if (!richMixed && (a.images || []).length) {
      // 兼容旧数据（无 gallery 字段）
      imgs = (a.images || []).filter(function (im) { return !inlineSrcs[im.src]; });
      var cells2 = imgs.map(function (im, idx) {
        var label = im.alt ? esc(im.alt) : '资讯配图 ' + (idx + 1);
        return '<figure class="gallery-cell' + (idx >= 12 ? ' hidden' : '') + '" data-idx="' + idx + '">' +
          '<img loading="lazy" src="' + esc(im.src) + '" alt="' + label + '" title="' + label + '" />' +
          '<figcaption>' + label + '</figcaption></figure>';
      }).join('');
      galleryHtml = '<section class="gallery-section"><div class="gallery-head"><h2>资讯图集</h2>' +
        '</div><div class="gallery-grid" id="galleryGrid">' + cells2 + '</div></section>';
    }

    var crumb = $('#breadcrumb');
    if (crumb) crumb.innerHTML = '<a href="index.html">首页</a> › <a href="index.html">' + esc(a.categoryZh) + '</a> › 正文';
    main.innerHTML =
      '<article class="article-main">' +
      '<span class="article-cat ' + tagClass(a.category) + '">' + esc(a.categoryZh) + '</span>' +
      '<h1>' + esc(a.title) + '</h1>' +
      '<div class="article-original">原文标题：' + esc(a.titleEn) + '</div>' +
      '<div class="article-meta"><span>🕒 ' + esc(formatDate(a.date)) + '</span><span>·</span><span>来源：Nexon GMS 官网</span></div>' +
      bodyHtml + galleryHtml +
      '<a class="article-source-btn" href="' + esc(a.url) + '" target="_blank" rel="noopener">查看官网英文原文 ↗</a>' +
      '</article>';

    // 左侧章节目录：按「日期组 → 商品 → 小项」三级折叠，默认只显示组名
    var toc = $('#articleToc');
    if (toc) {
      if (tocItems.length) {
        var dateRe = /\d{1,2}\s*月\s*\d{1,2}\s*日/;
        // 原始层级：渲染用 lv 被夹到 2~4，分组必须看 srcLevel（官网 h1=1 / h3=3）
        var isMajor = function (it) { return (it.srcLevel || it.level) <= 2; };
        var anchorIdx = [];
        tocItems.forEach(function (it, i) { if (dateRe.test(it.text)) anchorIdx.push(i); });
        // 两个以上日期标题才按日期分组；否则退回按大标题分组
        var groupStarts = anchorIdx.length >= 2
          ? [0].concat(anchorIdx.filter(function (i) { return i !== 0; }))
          : tocItems.map(function (it, i) { return isMajor(it) ? i : -1; }).filter(function (i) { return i >= 0; });
        if (!groupStarts.length) groupStarts = [0];

        var tree = [], curGroup = null, curSub = null;
        tocItems.forEach(function (it, i) {
          if (groupStarts.indexOf(i) >= 0 || !curGroup) {
            curGroup = { id: it.id, text: it.text, kids: [], depth: 1 };
            tree.push(curGroup);
            curSub = null;
          } else if (isMajor(it)) {
            curSub = { id: it.id, text: it.text, kids: [], depth: 2 };
            curGroup.kids.push(curSub);
          } else if (curSub) {
            curSub.kids.push({ id: it.id, text: it.text, kids: [], depth: 3 });
          } else {
            curGroup.kids.push({ id: it.id, text: it.text, kids: [], depth: 3 });
          }
        });

        var MAX_GROUP = 12;
        var extraStart = tree.length > MAX_GROUP ? MAX_GROUP : -1;
        function directChild(node, cls) {
          for (var i = 0; i < node.children.length; i++) {
            if (node.children[i].classList.contains(cls)) return node.children[i];
          }
          return null;
        }
        function renderNode(n, gi) {
          var hasKids = n.kids.length > 0;
          var extra = extraStart >= 0 && gi >= extraStart && n.depth === 1;
          return '<div class="toc-node toc-depth' + n.depth + '" data-id="' + n.id + '"' + (extra ? ' data-extra="1" hidden' : '') + '>' +
            '<div class="toc-row">' +
              (hasKids ? '<button class="toc-caret" type="button" aria-label="展开或收起">▸</button>' : '<span class="toc-caret toc-caret-empty"></span>') +
              '<a href="#' + n.id + '" class="toc-link toc-lv' + n.depth + '" data-id="' + n.id + '">' + esc(n.text) + '</a>' +
            '</div>' +
            (hasKids ? '<div class="toc-children" hidden>' + n.kids.map(function (k) { return renderNode(k, gi); }).join('') + '</div>' : '') +
            '</div>';
        }
        var hasChildren = tree.some(function (n) { return n.kids.length; });
        toc.innerHTML =
          '<div class="toc-title">本页目录' + (hasChildren ? '<button class="toc-toggle-all" type="button">展开全部</button>' : '') + '</div>' +
          '<nav class="toc-list">' + tree.map(function (n, gi) { return renderNode(n, gi); }).join('') + '</nav>' +
          (extraStart >= 0 ? '<button class="toc-more" type="button">显示剩余 ' + (tree.length - extraStart) + ' 组 ▾</button>' : '');

        var tocLinks = Array.prototype.slice.call(toc.querySelectorAll('.toc-link'));
        var allOpen = false;
        function setOpen(node, open) {
          if (!node) return;
          var kids = directChild(node, 'toc-children');
          if (!kids) return;
          kids.hidden = !open;
          node.classList.toggle('expanded', open);
          var caret = directChild(node, 'toc-row');
          caret = caret ? directChild(caret, 'toc-caret') : null;
          if (caret && caret.tagName === 'BUTTON') caret.textContent = open ? '▾' : '▸';
        }
        function revealNode(link) {
          var node = link.closest('.toc-node');
          if (!node) return;
          if (node.hasAttribute('hidden')) {
            toc.querySelectorAll('.toc-node[hidden]').forEach(function (n) { n.removeAttribute('hidden'); });
            var moreBtn = toc.querySelector('.toc-more');
            if (moreBtn) moreBtn.remove();
          }
          if (!allOpen) {
            toc.querySelectorAll('.toc-depth1.expanded').forEach(function (n) {
              if (n !== node && !n.dataset.manual) setOpen(n, false);
            });
          }
          var p = node;
          while (p) {
            if (directChild(p, 'toc-children')) setOpen(p, true);
            p = p.parentElement ? p.parentElement.closest('.toc-node') : null;
          }
        }
        toc.querySelectorAll('.toc-caret').forEach(function (btn) {
          btn.addEventListener('click', function (e) {
            e.preventDefault();
            e.stopPropagation();
            var node = btn.closest('.toc-node');
            var kids = directChild(node, 'toc-children');
            if (!kids) return;
            var open = kids.hidden;
            setOpen(node, open);
            if (open) node.dataset.manual = '1';
          });
        });
        var toggleAll = toc.querySelector('.toc-toggle-all');
        if (toggleAll) toggleAll.addEventListener('click', function () {
          allOpen = !allOpen;
          toc.querySelectorAll('.toc-node').forEach(function (n) {
            var kids = directChild(n, 'toc-children');
            if (kids) setOpen(n, allOpen);
            if (allOpen) n.removeAttribute('hidden');
          });
          var moreBtn = toc.querySelector('.toc-more');
          if (moreBtn) moreBtn.remove();
          toggleAll.textContent = allOpen ? '收起全部' : '展开全部';
        });
        var moreBtn = toc.querySelector('.toc-more');
        if (moreBtn) moreBtn.addEventListener('click', function () {
          toc.querySelectorAll('.toc-node[hidden]').forEach(function (n) { n.removeAttribute('hidden'); });
          moreBtn.remove();
        });

        // 判定线放在视口偏下：标题一进入主体阅读区就高亮；+44 容差后约在 65% 处，
        // 既能跟上视觉，又不会因相邻标题过密（部分仅 65px）一次跳过两节
        var line = function () { return Math.max(300, Math.round(window.innerHeight * 0.63)); };
        var lockedId = null; // 点击后锁定目标，防止平滑滚动途中被其他标题抢走高亮
        var unlockTimer = null;
        var scrollStopTimer = null;
        function applyActive(id) {
          tocLinks.forEach(function (x) { x.classList.toggle('active', x.dataset.id === id); });
          var al = toc.querySelector('.toc-link.active');
          if (al) {
            revealNode(al); // 自动展开当前所在组，让高亮项可见
            var lr = al.getBoundingClientRect(), tr = toc.getBoundingClientRect();
            if (lr.top < tr.top) toc.scrollTop -= (tr.top - lr.top + 6);
            else if (lr.bottom > tr.bottom) toc.scrollTop += (lr.bottom - tr.bottom + 6);
          }
        }
        tocLinks.forEach(function (link) {
          link.addEventListener('click', function (e) {
            e.preventDefault();
            var target = document.getElementById(link.dataset.id);
            if (!target) return;
            lockedId = link.dataset.id;
            applyActive(lockedId); // 点击瞬间立刻高亮，不等滚动
            // 平滑滚动时长不定（长文可超 1s），改为「滚动停止后再解锁」：
            // 每次 scroll 重置定时器，连续 120ms 无滚动才认为停下
            if (scrollStopTimer) clearTimeout(scrollStopTimer);
            if (unlockTimer) clearTimeout(unlockTimer);
            var armStopWatch = function () {
              if (scrollStopTimer) clearTimeout(scrollStopTimer);
              scrollStopTimer = setTimeout(function () {
                lockedId = null;
                window.removeEventListener('scroll', armStopWatch);
              }, 120);
            };
            window.addEventListener('scroll', armStopWatch);
            // 兜底：极端情况滚动事件不触发时 3s 后强制解锁
            unlockTimer = setTimeout(function () {
              lockedId = null;
              if (scrollStopTimer) clearTimeout(scrollStopTimer);
              window.removeEventListener('scroll', armStopWatch);
            }, 3000);
            target.scrollIntoView({ behavior: 'smooth', block: 'start' });
            history.replaceState(null, '', '#' + link.dataset.id);
          });
        });
        // 滚动高亮：取"已越过判定线的最后一个标题"，判定线在视口 1/3 处，与视觉焦点一致
        var ticking = false;
        var onScroll = function () {
          if (ticking) return;
          ticking = true;
          requestAnimationFrame(function () {
            if (lockedId) { ticking = false; return; } // 点击锁定期间不覆盖高亮
            var edge = line() + 44; // 容差：标题刚好在线下方一点也算当前节，避免高亮停在上一节
            var active = null;
            tocItems.forEach(function (it) {
              var el = document.getElementById(it.id);
              if (el && el.getBoundingClientRect().top <= edge) active = it.id;
            });
            if (!active && tocItems.length) active = tocItems[0].id;
            applyActive(active);
            ticking = false;
          });
        };
        window.addEventListener('scroll', onScroll, { passive: true });
        onScroll();
      } else {
        toc.style.display = 'none';
      }
    }

    if (imgs.length) initGallery(imgs);
    // 正文内联图片：点击放大（用整篇图卡作为翻页集）
    if (blocks.length) {
      var bodyEl = main.querySelector('.article-body-rich');
      if (bodyEl) {
        bodyEl.addEventListener('click', function (e) {
          var fig = e.target.closest('.inline-figure');
          if (!fig) return;
          var img = fig.querySelector('img');
          var src = img ? img.getAttribute('src') : '';
          var idx = imgs.findIndex(function (x) { return x.src === src; });
          if (idx < 0) { idx = 0; if (!imgs.length) return; }
          openLightbox(imgs, idx);
        });
      }
    }

    // 侧边：同类推荐
    var side = $('#articleSide');
    if (side) {
      var related = articles.filter(function (x) { return x.category === a.category && x.id !== a.id; }).slice(0, 6);
      if (!related.length) related = articles.filter(function (x) { return x.id !== a.id; }).slice(0, 6);
      side.innerHTML = '<div class="side-card"><h3>相关资讯</h3>' + related.map(function (x) {
        return '<a class="side-link" href="article.html?id=' + esc(x.id) + '">' + esc(x.title) +
          '<span>' + esc(x.categoryZh) + ' · ' + esc(formatDate(x.date)) + '</span></a>';
      }).join('') + '</div>' +
        '<div class="side-card"><h3>关于翻译</h3><p style="font-size:13px;color:var(--text-2);margin:0">' +
        '本站资讯由脚本抓取 Nexon 官网并自动翻译，术语按中文玩家习惯统一。如有出入请以官网原文为准。</p></div>';
    }
  }

  /* ---------- 入口 ---------- */
  if ($('#newsList')) initHome();
  if ($('#articleMain')) initArticle();
})();
