(function () {
  "use strict";
  var D = window.SUNNY_DATA;
  if (!D) { console.error("SUNNY_DATA 未加载"); return; }

  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  // 周日 00:00 UTC -> Date
  function utcDate(y, m, d) { return new Date(Date.UTC(y, m - 1, d)); }

  // 把本地 Date 转成"周几 H:MM GMT+8"（按浏览器本地时区）
  function fmtLocal(date) {
    var days = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"];
    var h = date.getHours(), m = date.getMinutes();
    var off = -date.getTimezoneOffset();
    var sign = off >= 0 ? "+" : "−";
    var oh = Math.floor(Math.abs(off) / 60), om = Math.abs(off) % 60;
    var tz = "GMT" + sign + oh + (om ? ":" + String(om).padStart(2, "0") : "");
    return days[date.getDay()] + " " + h + ":" + String(m).padStart(2, "0") + " " + tz;
  }

  // 日期显示：英文月份 + 数字日 + 中文星期
  var MONTHS = ["January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December"];
  var MONTHS_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  var WD = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"];
  function parts(dateStr) {
    var p = dateStr.split("-").map(Number);
    var dt = utcDate(p[0], p[1], p[2]);
    return { y: p[0], m: p[1], d: p[2], dt: dt, month: MONTHS[p[1] - 1], mshort: MONTHS_SHORT[p[1] - 1], wd: WD[dt.getUTCDay()] };
  }

  // 按当前时间动态划分：next / upcoming / past
  function partition() {
    var now = Date.now();
    var withDate = D.periods.map(function (x) {
      var p = parts(x.date);
      return { date: x.date, perks: x.perks, dt: p.dt.getTime() };
    });
    var future = withDate.filter(function (x) { return x.dt + 86400000 > now; })
      .sort(function (a, b) { return a.dt - b.dt; });
    var past = withDate.filter(function (x) { return x.dt + 86400000 <= now; })
      .sort(function (a, b) { return b.dt - a.dt; });
    return { next: future[0] || withDate[withDate.length - 1], upcoming: future.slice(1), past: past };
  }

  function perkHtml(key, withIcon) {
    var pk = D.perks[key];
    if (!pk) return "";
    var star = pk.note ? '<sup class="sunny-perk-note" title="' + esc(D.notes[pk.note] || "") + '">*</sup>' : "";
    var icon = withIcon ? '<span class="sunny-perk-icon">' + pk.icon + "</span>" : "";
    return "<li>" + icon + "<span>" + esc(pk.zh) + star + "</span></li>";
  }

  function rowHtml(item) {
    var p = parts(item.date);
    return '<div class="sunny-row">' +
      '<div class="sunny-row-date">' +
        '<span class="sunny-row-month">' + esc(p.mshort) + "</span>" +
        '<span class="sunny-row-day">' + p.d + "</span>" +
        '<span class="sunny-row-week">' + esc(p.wd) + "</span>" +
      "</div>" +
      '<ul class="sunny-row-perks">' + item.perks.map(function (k) { return perkHtml(k, false); }).join("") + "</ul>" +
    "</div>";
  }

  // ===== 下期卡片 =====
  var group = partition();
  var next = group.next;
  var np = parts(next.date);
  var localStart = fmtLocal(np.dt);
  var localEnd = fmtLocal(new Date(np.dt.getTime() + 86400000 - 60000));
  var card = document.getElementById("nextCard");
  card.innerHTML =
    '<div class="sunny-card-top">' +
      '<span class="sunny-sun">☀️</span>' +
      '<span class="sunny-tag">下期幸运周日</span>' +
    "</div>" +
    '<h2 class="sunny-card-date">' + esc(np.month) + " " + np.d + "</h2>" +
    '<p class="sunny-card-local">' + esc(localStart) + " – " + esc(localEnd) + "</p>" +
    '<div class="sunny-countdown" id="countdown">' +
      '<div class="sunny-cd-box"><div class="sunny-cd-num" data-u="d">–</div><div class="sunny-cd-label">天</div></div>' +
      '<div class="sunny-cd-box"><div class="sunny-cd-num" data-u="h">–</div><div class="sunny-cd-label">时</div></div>' +
      '<div class="sunny-cd-box"><div class="sunny-cd-num" data-u="m">–</div><div class="sunny-cd-label">分</div></div>' +
      '<div class="sunny-cd-box"><div class="sunny-cd-num" data-u="s">–</div><div class="sunny-cd-label">秒</div></div>' +
    "</div>" +
    '<ul class="sunny-perks">' + next.perks.map(function (k) { return perkHtml(k, true); }).join("") + "</ul>" +
    '<div class="sunny-card-actions">' +
      '<a class="primary" href="hexa.html">HEXA 规划器 →</a>' +
      '<a class="ghost" href="#upcomingSection">查看后续 →</a>' +
    "</div>";

  // 倒计时：活动未开始 -> 距离开始；活动当天(UTC周日) -> 距离结束
  var cd = document.getElementById("countdown");
  var startMs = np.dt.getTime(), endMs = startMs + 86400000;
  function tick() {
    var now = Date.now();
    var target, live;
    if (now < startMs) { target = startMs; live = false; }
    else if (now < endMs) { target = endMs; live = true; }
    else { cd.innerHTML = '<div class="sunny-cd-box sunny-cd-live"><div class="sunny-cd-num">进行中</div></div>'; return; }

    var diff = Math.max(0, target - now);
    var d = Math.floor(diff / 86400000);
    var h = Math.floor(diff % 86400000 / 3600000);
    var m = Math.floor(diff % 3600000 / 60000);
    var s = Math.floor(diff % 60000 / 1000);
    var vals = { d: d, h: h, m: m, s: s };
    ["d", "h", "m", "s"].forEach(function (u) {
      var el = cd.querySelector('[data-u="' + u + '"]');
      if (el) el.textContent = String(vals[u]).padStart(2, "0");
    });
    cd.classList.toggle("sunny-cd-live", live);
  }
  tick();
  setInterval(tick, 1000);

  // ===== 未来预告 =====
  document.getElementById("upcomingRows").innerHTML =
    group.upcoming.length ? group.upcoming.map(rowHtml).join("") : '<p style="color:var(--text-3);font-size:14px">暂无更多已公布的日期。</p>';

  // ===== 往期 =====
  document.getElementById("pastCount").textContent = "(" + group.past.length + ")";
  document.getElementById("pastRows").innerHTML = group.past.map(rowHtml).join("");
  var pastToggle = document.getElementById("pastToggle");
  var pastRows = document.getElementById("pastRows");
  pastToggle.addEventListener("click", function () {
    var open = pastRows.hidden;
    pastRows.hidden = !open;
    pastToggle.textContent = open ? "收起 ▴" : "展开查看 ▾";
    pastToggle.setAttribute("aria-expanded", String(open));
  });

  // ===== 脚注 =====
  document.getElementById("notesList").innerHTML = Object.keys(D.notes).map(function (k) {
    return "<li>" + esc(D.notes[k]) + "</li>";
  }).join("");

  // ===== FAQ =====
  document.getElementById("faqList").innerHTML = D.faq.map(function (f) {
    return "<details><summary>" + esc(f.q) + "</summary><p>" + esc(f.a) + "</p></details>";
  }).join("");

  // ===== 来源 / 分享 / 提醒 =====
  document.getElementById("sourceLink").href = D.source;
  document.getElementById("shareBtn").addEventListener("click", function () {
    var url = location.href;
    if (navigator.share) {
      navigator.share({ title: document.title, url: url }).catch(function () {});
    } else if (navigator.clipboard) {
      navigator.clipboard.writeText(url).then(function () { alert("链接已复制：" + url); });
    } else {
      prompt("复制这个链接分享：", url);
    }
  });
  // 用日历文件实现「提醒我」：在开始前 1 天生成 .ics
  document.getElementById("notifyBtn").addEventListener("click", function () {
    function pad(n) { return String(n).padStart(2, "0"); }
    function icsDate(ms) {
      var dt = new Date(ms);
      return dt.getUTCFullYear() + pad(dt.getUTCMonth() + 1) + pad(dt.getUTCDate()) +
        "T" + pad(dt.getUTCHours()) + pad(dt.getUTCMinutes()) + "00Z";
    }
    var title = "GMS 幸运周日 · " + np.month + " " + np.d;
    var desc = next.perks.map(function (k) { return D.perks[k] ? "- " + D.perks[k].zh : ""; }).join("\n");
    var ics = "BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//GMS News//Sunny Sunday//ZH\r\n" +
      "BEGIN:VEVENT\r\nDTSTART:" + icsDate(startMs) + "\r\nDTEND:" + icsDate(endMs) + "\r\n" +
      "SUMMARY:" + title + "\r\nDESCRIPTION:" + desc.replace(/\n/g, "\\n") + "\r\n" +
      "BEGIN:VALARM\r\nTRIGGER:-P1D\r\nACTION:DISPLAY\r\nDESCRIPTION:明天是幸运周日\r\nEND:VALARM\r\n" +
      "END:VEVENT\r\nEND:VCALENDAR\r\n";
    var blob = new Blob([ics], { type: "text/calendar;charset=utf-8" });
    var a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "sunny-sunday-" + next.date + ".ics";
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
    alert("日历文件已下载，导入后会在前一天提醒你。");
  });
})();
