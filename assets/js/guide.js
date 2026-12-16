/* GMSR 攻略集：分类 / 搜索 / 渲染 */
(function () {
  'use strict';
  var data = window.GUIDE_DATA;
  var pics = window.GUIDE_IMAGES || {};
  var classData = window.CLASS_PROFILES || { items: [] };
  var classItems = classData.items || [];
  var guideData = window.CLASS_GUIDES || { items: {}, terms: {} };
  var transData = window.GUIDE_TRANS || {};
  var main = document.getElementById('guideMain');
  var catsEl = document.getElementById('guideCats');
  var indexEl = document.getElementById('guideIndex');
  var searchEl = document.getElementById('guideSearch');
  if (!data || !main || !catsEl) {
    if (main) main.innerHTML = '<div class="guide-empty">攻略数据尚未就绪，请稍后刷新。</div>';
    return;
  }
  var items = data.items || [];
  var cats = data.categories || [];
  var catMap = {};
  cats.forEach(function (c) { catMap[c.key] = c; });
  // 按角色成长顺序排列：基础与练级 → 养成系统 → 进阶副本 → 周常活动 → 限时世界。
  // Q 区是限时赛季内容，放在长期攻略之后，避免新玩家误以为它是入坑起点。
  var THEMES = [
    { key: 'boss-path', name: 'BOSS 路线、周常收益与解封痕迹', ids: ['boss-progression', 'boss-crystal-income', 'boss-liberation-traces'] },
    { key: 'gear', name: '装备与角色养成', ids: ['equipment-preset', 'star-core-restoration', 'traits-priority', 'hyper-stats-275', 'whisper-crystal'] },
    { key: 'grind', name: '刷怪与练级效率', ids: ['grind-270'] },
    { key: 'familiar', name: '怪怪卡系统', ids: ['familiar-slots', 'familiar-sets', 'familiar-points'] },
    { key: 'drop', name: '掉率与刷钱', ids: ['drop-rate', 'drop-cap-60', 'five-meso-three-drop', 'opening-bottle'] },
    { key: 'genesis', name: '进阶 BOSS、创世武器与副本', ids: ['epic-dungeons', 'genesis-pass', 'genesis-unlock', 'cw-genesis-speed'] },
    { key: 'sunny', name: '每周活动与灵魂', ids: ['sunny-sunday', 'magnificent-soul'] },
    { key: 'quanah', name: '限时赛季 · Q 区（Quanah）', ids: ['quanah', 'quanah-roadmap', 'quanah-1500', 'gem-socket-starforce'] }
  ];
  var activeCat = 'all';
  var query = '';

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }
  function countOf(key) {
    return key === 'all' ? items.length : items.filter(function (it) { return it.category === key; }).length;
  }
  function renderCats() {
    var all = '<button class="guide-cat' + (activeCat === 'all' ? ' active' : '') + '" data-cat="all">全部攻略 <span>' + items.length + '</span></button>';
    cats.forEach(function (c) {
      var n = countOf(c.key);
      if (!n) return;
      all += '<button class="guide-cat' + (activeCat === c.key ? ' active' : '') + '" data-cat="' + esc(c.key) + '">' + esc(c.name) + ' <span>' + n + '</span></button>';
    });
    if (classItems.length) {
      all += '<div class="guide-cat-divider">速查</div>' +
        '<button class="guide-cat guide-cat-class' + (activeCat === 'classes' ? ' active' : '') + '" data-cat="classes">职业资料 <span>' + classItems.length + '</span></button>';
    }
    catsEl.innerHTML = all;
    catsEl.querySelectorAll('.guide-cat').forEach(function (btn) {
      btn.addEventListener('click', function () {
        activeCat = btn.dataset.cat;
        renderCats();
        render();
        // 滚到攻略内容区开头，而不是整个网页顶部（左侧菜单是 sticky，跳到 banner 会很突兀）
        var content = document.getElementById('guideMain');
        if (content) content.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    });
  }
  function matches(it) {
    if (activeCat === 'classes') return false; // 职业视图单独渲染
    if (activeCat !== 'all' && it.category !== activeCat) return false;
    if (!query) return true;
    var hay = [it.title, it.summary, (it.tags || []).join(' ')].join(' ').toLowerCase();
    return hay.indexOf(query) !== -1;
  }
  function renderIndex(list) {
    if (!indexEl) return;
    indexEl.innerHTML = list.length
      ? '<div class="guide-side-title" style="border:0;padding:0 6px 8px">本页条目</div>' +
        list.map(function (it) {
          var domId = it.domId || ('g-' + it.id);
          return '<a href="#' + esc(domId) + '" data-goto="' + esc(domId) + '">' + esc(it.title) + '</a>';
        }).join('')
      : '';
    indexEl.querySelectorAll('a[data-goto]').forEach(function (a) {
      a.addEventListener('click', function (e) {
        e.preventDefault();
        var el = document.getElementById(a.dataset.goto);
        if (!el) return;
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        history.replaceState(null, '', '#' + a.dataset.goto);
      });
    });
  }
  // 配图：宽图/高图按原图比例展示，小图标不拉伸，统一带官网溯源图注
  var widePics = {
    quanah: 1, 'sunny-sunday': 1, 'epic-dungeons': 1,
    'hyper-stats-275': 1, 'cw-genesis-speed': 1
  };
  var tallPics = { 'equipment-preset': 1, 'star-core-restoration': 1, 'genesis-pass': 1 };
  function pictureHtml(it) {
    var pic = pics[it.id];
    if (!pic) return '';
    if (Array.isArray(pic)) {
      return '<div class="guide-pic-grid">' + pic.map(function (p) {
        return '<figure class="guide-pic boss-pic"><img src="' + esc(p.src) + '" alt="' + esc(p.caption) + '" loading="lazy" />' +
          '<figcaption>' + esc(p.caption) + ' <span>· 图源：' + esc(p.source || 'MapleStory Wiki') + '</span></figcaption></figure>';
      }).join('') + '</div>';
    }
    var kind = widePics[it.id] ? ' wide' : (tallPics[it.id] ? ' tall' : ' icon');
    return '<figure class="guide-pic' + kind + '">' +
      '<img src="' + esc(pic.src) + '" alt="' + esc(pic.caption) + '" title="' + esc(pic.caption) + '" loading="lazy" />' +
      '<figcaption>' + esc(pic.caption) + ' <span>· 图源：' + esc(pic.source || 'Nexon GMS 官网') + '</span></figcaption>' +
      '</figure>';
  }
  // 图内英文术语对照（仅列出图中确实高频出现的词，帮助读图）
  function termsHtml() {
    var terms = guideData.terms || {};
    var keys = Object.keys(terms);
    if (!keys.length) return '';
    return '<details class="class-terms">' +
      '<summary>图内英文术语对照（' + keys.length + ' 条）· 点击展开</summary>' +
      '<div class="class-terms-grid">' + keys.map(function (k) {
        return '<span><b>' + esc(k) + '</b> = ' + esc(terms[k]) + '</span>';
      }).join('') + '</div></details>';
  }

  // 图内英文逐句对照：按图片文件名取对照条目
  function shotTransHtml(src) {
    var file = (src || '').split('/').pop();
    var pairs = transData[file] || [];
    if (!pairs.length) return '';
    var rows = pairs.map(function (p) {
      return '<div class="tr-row"><span class="tr-en">' + esc(p[0]) + '</span>' +
        '<span class="tr-arrow">→</span><span class="tr-zh">' + esc(p[1]) + '</span></div>';
    }).join('');
    return '<details class="cg-trans">' +
      '<summary>📖 图中英文对照（' + pairs.length + ' 条）</summary>' +
      '<div class="cg-trans-body">' + rows + '</div>' +
      '</details>';
  }

  // 单张攻略图：宽幅图全宽自适应 + 中文标题 + 读图解读 + 英文逐句对照
  function guideShotHtml(shot) {
    return '<figure class="cg-shot">' +
      '<img class="cg-shot-img" src="' + esc(shot.src) + '" alt="' + esc(shot.title) + '" loading="lazy" ' +
        'onclick="window.__zoomShot(this)" onerror="this.style.display=\'none\';this.nextElementSibling.style.display=\'block\'" />' +
      '<span class="cg-shot-fallback" style="display:none">图片加载失败</span>' +
      '<figcaption><b>' + esc(shot.title) + '</b>' +
        (shot.desc ? '<span>' + esc(shot.desc) + '</span>' : '') + '</figcaption>' +
      shotTransHtml(shot.src) +
      '</figure>';
  }

  // 职业资料视图：紧凑资料卡 + 全宽攻略图画廊（分区，无外链）
  function renderClasses() {
    var q = query;
    var list = classItems.filter(function (c) {
      if (!q) return true;
      var shots = guideData.items[c.id] || [];
      var transText = shots.map(function (s) {
        var file = (s.src || '').split('/').pop();
        return (transData[file] || []).map(function (p) { return p[0] + ' ' + p[1]; }).join(' ');
      }).join(' ');
      return [c.name, c.role, c.blurb, c.legion, c.linkName, c.linkEffect, transText,
        shots.map(function (s) { return s.title + ' ' + s.desc; }).join(' ')].join(' ').toLowerCase().indexOf(q) !== -1;
    });
    var withPics = Object.keys(guideData.items).length;
    var head = '<h2 class="guide-cat-head">职业资料与攻略图</h2>' +
      '<p class="guide-cat-desc">共 ' + classItems.length + ' 个职业，其中 ' + withPics + ' 个收录了职业攻略图。' +
      '攻略图为社区玩家制作的英文原图，本站保留原图并附中文术语对照与读图说明；非官方内容，数值以游戏内为准。</p>' +
      termsHtml();
    if (!list.length) {
      main.innerHTML = head + '<div class="guide-empty">没有找到匹配的职业，换个关键词试试。</div>';
      renderIndex([]);
      return;
    }
    // 第一区：紧凑资料卡（纯文字 + 图标）
    var cards = list.map(function (c) {
      var icon = c.linkIcon ? '<img src="assets/img/class-icons/' + esc(c.linkIcon) + '" alt="' + esc(c.linkName) + '" loading="lazy" />' : '';
      return '<article class="class-card" id="c-' + esc(c.id) + '">' +
        '<div class="class-card-top">' + icon +
          '<div><h3>' + esc(c.name) + '</h3><span class="class-role">' + esc(c.role) + '</span></div>' +
        '</div>' +
        '<p class="class-blurb">' + esc(c.blurb) + '</p>' +
        '<div class="class-row"><span>军团效果</span><b>' + esc(c.legion) + (c.legionValue ? ' <i>' + esc(c.legionValue) + '</i>' : '') + '</b></div>' +
        '<div class="class-row"><span>链接技能</span><b>' + esc(c.linkName) + '</b></div>' +
        '<div class="class-effect">' + esc(c.linkEffect || '') + '</div>' +
        '</article>';
    }).join('');
    // 第二区：全宽攻略图画廊（按职业分组，宽幅图按比例铺满内容区）
    var picClasses = list.filter(function (c) { return (guideData.items[c.id] || []).length; });
    var gallery = '';
    if (picClasses.length) {
      gallery = '<section class="cg-section">' +
        '<h3 class="cg-section-title">📷 职业攻略图 <span>' + picClasses.length + ' 个职业 · ' +
          picClasses.reduce(function (n, c) { return n + guideData.items[c.id].length; }, 0) + ' 张（点击放大）</span></h3>' +
        picClasses.map(function (c) {
          var shots = guideData.items[c.id];
          var icon = c.linkIcon ? '<img src="assets/img/class-icons/' + esc(c.linkIcon) + '" alt="" loading="lazy" />' : '';
          return '<article class="cg-group" id="cg-' + esc(c.id) + '">' +
            '<h4 class="cg-group-head">' + icon + esc(c.name) + '<span>' + shots.length + ' 张</span></h4>' +
            shots.map(guideShotHtml).join('') + '</article>';
        }).join('') + '</section>';
    }
    main.innerHTML = head +
      '<h3 class="class-subtitle">职业速查</h3><div class="class-grid">' + cards + '</div>' + gallery;
    renderIndex(list.map(function (c) { return { id: c.id, domId: 'c-' + c.id, title: c.name }; }));
  }

  // 单张攻略卡片 HTML（num 为全局序号）
  function guideCardHtml(it, num) {
    var secs = (it.sections || []).map(function (s) {
      var lines = (s.lines || []).map(function (l) { return '<li>' + esc(l) + '</li>'; }).join('');
      return '<div class="guide-sec"><h3>' + esc(s.h) + '</h3><ul>' + lines + '</ul></div>';
    }).join('');
    var tags = (it.tags || []).map(function (t) { return '<span class="guide-tag">' + esc(t) + '</span>'; }).join('');
    return '<article class="guide-card" id="g-' + esc(it.id) + '">' +
      '<h2><span class="guide-num">' + num + '</span>' + esc(it.title) + '</h2>' +
      (it.summary ? '<div class="guide-summary">' + esc(it.summary) + '</div>' : '') +
      pictureHtml(it) +
      secs +
      (tags ? '<div class="guide-tags">' + tags + '</div>' : '') +
      (it.sourceNote ? '<div class="guide-note">说明：' + esc(it.sourceNote) + '</div>' : '') +
      '</article>';
  }
  // 按主题排序：同主题相邻，归入主题的在前（按 THEMES 顺序），未归类放最后
  function sortByTheme(list) {
    var rank = {};
    THEMES.forEach(function (t, ti) {
      t.ids.forEach(function (id, ii) { rank[id] = ti * 100 + ii; });
    });
    return list.slice().sort(function (a, b) {
      var ra = rank[a.id] == null ? 9999 : rank[a.id];
      var rb = rank[b.id] == null ? 9999 : rank[b.id];
      return ra - rb;
    });
  }
  function render() {
    if (activeCat === 'classes') { renderClasses(); return; }
    var list = sortByTheme(items.filter(matches));
    var head = '';
    if (activeCat !== 'all' && catMap[activeCat]) {
      head = '<h2 class="guide-cat-head">' + esc(catMap[activeCat].name) + '</h2>' +
        '<p class="guide-cat-desc">' + esc(catMap[activeCat].desc || '') + '</p>';
    }
    if (!list.length) {
      main.innerHTML = head + '<div class="guide-empty">没有找到匹配的攻略，换个关键词试试。</div>';
      renderIndex([]);
      return;
    }
    var html = head;
    if (activeCat === 'all' && !query) {
      // 全部视图：按主题分组，每组一个小标题，同主题攻略连续排列
      var num = 0;
      var used = {};
      html += '<p class="guide-all-intro">共 ' + list.length + ' 篇攻略，按主题聚合排列——同一玩法的入门与进阶攻略挨在一起。</p>';
      THEMES.forEach(function (t) {
        var group = list.filter(function (it) { return t.ids.indexOf(it.id) !== -1; });
        if (!group.length) return;
        html += '<h2 class="guide-theme-head">' + esc(t.name) + '<span>' + group.length + ' 篇</span></h2>';
        group.forEach(function (it) { used[it.id] = 1; html += guideCardHtml(it, ++num); });
      });
      // 未归入主题的兜底（防止新增攻略遗漏配置而消失）
      list.forEach(function (it) { if (!used[it.id]) html += guideCardHtml(it, ++num); });
    } else {
      // 分类视图 / 搜索结果：按主题顺序连续排列，不插主题标题
      html += list.map(function (it, idx) { return guideCardHtml(it, idx + 1); }).join('');
    }
    main.innerHTML = html;
    renderIndex(list);
  }

  var cnt = document.getElementById('statGuideCount');
  var cc = document.getElementById('statGuideCats');
  var dt = document.getElementById('statGuideDate');
  if (cnt) cnt.textContent = items.length;
  if (cc) cc.textContent = cats.length;
  if (dt) dt.textContent = '更新于 ' + (data.updatedAt || '—');

  if (searchEl) {
    searchEl.addEventListener('input', function () {
      query = searchEl.value.trim().toLowerCase();
      render();
    });
  }

  // 攻略图点击放大灯箱
  var zoomBox = document.createElement('div');
  zoomBox.className = 'shot-zoom';
  zoomBox.innerHTML = '<div class="shot-zoom-inner"><button class="shot-zoom-close" aria-label="关闭">✕</button>' +
    '<img src="" alt="攻略图放大" /><p class="shot-zoom-cap"></p></div>';
  zoomBox.style.display = 'none';
  document.body.appendChild(zoomBox);
  var zoomImg = zoomBox.querySelector('img');
  var zoomCap = zoomBox.querySelector('.shot-zoom-cap');
  function closeZoom() { zoomBox.style.display = 'none'; zoomImg.src = ''; }
  zoomBox.addEventListener('click', function (e) {
    if (e.target === zoomBox || e.target.classList.contains('shot-zoom-close')) closeZoom();
  });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeZoom(); });
  window.__zoomShot = function (el) {
    zoomImg.src = el.src;
    zoomCap.textContent = el.alt || '';
    zoomBox.style.display = 'flex';
  };

  // 支持 guide.html?cat=boss / ?q=露西德 深链直达某分类或关键词
  try {
    var params = new URLSearchParams(window.location.search);
    var deepCat = params.get('cat');
    if (deepCat && (deepCat === 'classes' || Object.prototype.hasOwnProperty.call(catMap, deepCat))) activeCat = deepCat;
    var deepQ = params.get('q');
    if (deepQ) {
      query = deepQ.trim().toLowerCase();
      if (searchEl) searchEl.value = deepQ;
    }
  } catch (err) { /* 忽略非法查询串 */ }

  renderCats();
  render();
})();
