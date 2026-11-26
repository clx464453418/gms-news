/* ============ 枫叶情报站 · 前端交互 ============ */
(function () {
  'use strict';

  var DATA = window.GMS_NEWS || { articles: [], categories: {}, updatedAt: '', source: '#' };
  var articles = DATA.articles || [];
  var categories = DATA.categories || {};
  var PAGE_SIZE = 12;
  var state = { category: 'all', page: 1, keyword: '' };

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

  /* ---------- 导航 ---------- */
  function buildNav() {
    var nav = $('#mainNav');
    if (!nav) return;
    var keys = ['all'].concat(Object.keys(categories));
    var labels = { all: '首页' };
    keys.forEach(function (k) {
      labels[k] = k === 'all' ? '首页' : (categories[k] || k);
    });
    nav.innerHTML = keys.map(function (k) {
      return '<a href="#" class="nav-link' + (k === 'all' ? ' active' : '') + '" data-cat="' + k + '">' + esc(labels[k]) + '</a>';
    }).join('') + '<a href="hexa.html" class="nav-link nav-hexa">HEXA 规划器</a>';

    nav.addEventListener('click', function (e) {
      var link = e.target.closest('[data-cat]');
      if (!link) return;
      e.preventDefault();
      var cat = link.getAttribute('data-cat');
      if (cat === 'all') {
        state.category = 'all'; state.page = 1; state.keyword = '';
        $('#newsSection').scrollIntoView({ behavior: 'smooth' });
      } else {
        state.category = cat; state.page = 1; state.keyword = '';
        $('#newsSection').scrollIntoView({ behavior: 'smooth' });
      }
      syncActive();
      renderList();
    });
  }

  function syncActive() {
    document.querySelectorAll('.nav-link').forEach(function (el) {
      el.classList.toggle('active', el.getAttribute('data-cat') === state.category);
    });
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
    picks = picks.slice().sort(function (a, b) {
      return (b.body.length > 0 ? 1 : 0) - (a.body.length > 0 ? 1 : 0) || b.body.length - a.body.length;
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
      return '<button class="chip' + (k === 'all' ? ' active' : '') + '" data-cat="' + k + '">' + esc(label) + '</button>';
    }).join('');
    wrap.addEventListener('click', function (e) {
      var chip = e.target.closest('[data-cat]');
      if (!chip) return;
      state.category = chip.getAttribute('data-cat');
      state.page = 1;
      syncActive();
      renderList();
    });
  }

  /* ---------- 列表 + 分页 ---------- */
  function filtered() {
    var list = articles;
    if (state.category !== 'all') {
      list = list.filter(function (a) { return a.category === state.category; });
    }
    if (state.keyword) {
      var kw = state.keyword.toLowerCase();
      list = list.filter(function (a) {
        return (a.title + ' ' + a.titleEn + ' ' + a.summary).toLowerCase().indexOf(kw) !== -1;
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

    if (!pageItems.length) {
      listEl.innerHTML = '<div class="empty-state">没有找到匹配的资讯，换个关键词试试～</div>';
    } else {
      listEl.innerHTML = pageItems.map(function (a) {
        var thumb = a.image
          ? '<span class="news-thumb" style="background-image:url(' + esc(a.image) + ')"></span>'
          : '<span class="news-thumb"></span>';
        return '<div class="news-item">' +
          '<div class="news-title">' + thumb +
          '<div class="news-title-text">' +
          '<a href="article.html?id=' + esc(a.id) + '">' + esc(a.title) + '</a>' +
          (a.summary ? '<span class="news-summary">' + esc(a.summary) + '</span>' : '') +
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
      $('#newsSection').scrollIntoView({ behavior: 'smooth' });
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

  /* ---------- 初始化 ---------- */
  function initHome() {
    var count = $('#heroCount');
    var upd = $('#heroUpdated');
    if (count) count.textContent = articles.length + ' 条资讯';
    if (upd) upd.textContent = '更新于 ' + updatedText(DATA.updatedAt);
    buildNav();
    buildChips();
    buildFeatured();
    renderList();
    initSearch();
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

    var body = a.body;
    var blocks = a.bodyBlocks || [];
    var bodyHtml;
    if (blocks.length) {
      // 图文混排：按官网原始顺序渲染，图片直接出现在对应商品介绍之后
      var parts = [];
      var inList = false;
      blocks.forEach(function (b) {
        if (b.type === 'li') {
          if (!inList) { parts.push('<ul>'); inList = true; }
          parts.push('<li>' + esc(b.text || '') + '</li>');
          return;
        }
        if (inList) { parts.push('</ul>'); inList = false; }
        if (b.type === 'h') {
          var lv = Math.min(Math.max(b.level || 2, 2), 4);
          parts.push('<h' + lv + '>' + esc(b.text || '') + '</h' + lv + '>');
        } else if (b.type === 'img') {
          var label = b.label || b.alt || '资讯配图';
          parts.push('<figure class="inline-figure">' +
            '<img loading="lazy" src="' + esc(b.src) + '" alt="' + esc(label) + '" title="' + esc(label) + '" />' +
            '<figcaption>' + esc(label) + '</figcaption></figure>');
        } else if (b.text) {
          parts.push('<p>' + esc(b.text) + '</p>');
        }
      });
      if (inList) parts.push('</ul>');
      bodyHtml = '<div class="article-body article-body-rich">' + parts.join('') + '</div>';
    } else if (body) {
      // 兼容旧数据：轻量 markdown：## / ### 标题、- 列表
      var lines = body.split('\n').map(function (line) {
        var h = line.match(/^(#{2,4})\s+(.+)$/);
        if (h) {
          var lv = h[1].length;
          return '<h' + lv + '>' + esc(h[2]) + '</h' + lv + '>';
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
    var galleryHtml = '';
    var imgs = [];
    var grp = a.gallery || [];
    if (grp.length) {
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
    } else if ((a.images || []).length) {
      // 兼容旧数据（无 gallery 字段）
      imgs = a.images;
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
