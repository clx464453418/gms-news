# 枫叶情报站 · GMS 国际服中文资讯站

一个把 **Nexon 冒险岛国际服（GMS）官网英文资讯** 自动抓取并翻译成中文的静态资讯门户，附带 **幸运周日日程**、**HEXA 六转技能规划器** 与 **解封进度计算器**。纯前端 + Python 脚本，无需后端、无需数据库、零托管费用。

## 页面导航
- `index.html` — 资讯首页
- `article.html?id=文章ID` — 资讯详情（图文混排正文 + 商品图集）
- `sunny.html` — **幸运周日日程**（实时倒计时、福利中文整理、往期归档、日历提醒）
- `hexa.html` — **HEXA 六转技能规划器**（54 职业、等级设定、材料计算、本地存档）
- `guide.html` — **GMSR 中文攻略集**（分类浏览 / 搜索，整理自社区问答，非官方内容）
- `liberation.html` — **解封进度计算器**（创世 / 命运 / 命运副手，从首页「玩家工具」卡进入，不占顶部导航 5 项）

---

## 一、运行方式

### 1）直接看（最简单）
双击 `index.html` 即可在浏览器打开。数据以 `data/news.js` 形式内嵌，规避 `file://` 下的 CORS 限制。

### 2）本地服务器（推荐，和线上环境一致）
```bash
cd gms-news
D:\python\python.exe scripts\serve.py
```
- 本机访问：<http://localhost:8000/>
- 局域网设备（手机/其他电脑）访问：<http://192.168.1.6:8000/>（需同一网络，首次可能需在 Windows 防火墙弹窗点「允许访问」）

### 2.5）开机自启（已配置，免手动）
启动文件夹里的 `gms-news.vbs` 会在每次开机时**隐藏窗口**依次执行：
1. `scripts/boot_update.py` — 全量更新资讯（等待完成，日志在 `logs/boot.log`）
2. `scripts/serve.py` — 启动本地服务常驻后台

开机后直接打开 <http://localhost:8000/> 即可，无需手动操作。首次若被防火墙拦截，允许 Python 通过专用网络即可。
- 想取消自启：删除 `%APPDATA%\Microsoft\Windows\Start Menu\Programs\Startup\gms-news.vbs`
- 想改端口：设置用户环境变量 `GMS_PORT`（默认 8000）

### 3）更新资讯（重新抓取 + 翻译）
```bash
# 全量正文（推荐，当前数据即由此生成）
D:\python\python.exe scripts/fetch_news.py --all-body --limit 30

# 只翻重点正文（省钱模式，默认 8 篇）
D:\python\python.exe scripts/fetch_news.py --limit 30 --body-limit 8
```
- `--limit`：抓最新多少条（默认 30）
- `--all-body`：全量翻译正文，覆盖所有条目（忽略 `--body-limit`）
- `--body-limit`：翻译多少篇正文（默认 8，**只在非全量模式下生效，直接影响花费**）
- `--no-translate`：只抓不翻

翻译结果缓存在 `data/translation_cache.json`，重复运行**不重复扣费**（全量模式下只有新文章会产生费用）。

### 4）自动更新（不依赖固定开机时间）
已创建定时任务「GMS 中文资讯站自动更新（每3小时）」，**每 3 小时**运行一次 `--all-body --limit 30`：只要电脑在该时段开机且 WorkBuddy 在运行，就会自动补跑，更新数据文件并汇报结果。错过某个时段（电脑关机）也没关系，下一个时段会正常跑。翻译带缓存，重复运行不会重复扣费。
在 WorkBuddy 的定时任务管理中可查看/暂停/修改。

**手动补跑**：双击项目目录下的 `update.cmd` 即可立刻更新（不需要打开 WorkBuddy，也不需要记命令）。电脑开机晚了就用它补一次。

> 说明：真正的"开机即触发"需要 Windows 系统级计划任务，本机安全策略禁用了 `schtasks.exe`，所以改用"每 3 小时周期任务 + 双击脚本补跑"的组合方案。

---

## 二、架构解析（一步步）

### Step 1 — 找到数据源
官网 `nexon.com/maplestory/news` 是纯 JS 渲染，网页抓取工具拿不到正文。通过反编译前端 bundle 找到真实数据接口：

| 用途 | 接口 |
|---|---|
| 资讯列表 | `https://g.nexonstatic.com/maplestory/cms/v1/news` |
| 历史归档 | `https://g.nexonstatic.com/maplestory/cms/v1/archived` |
| 文章正文 | `https://g.nexonstatic.com/maplestory/cms/v1/news/{id}` |

列表返回 481 条，归档 3085 条，字段含 `id / name / category / liveDate / imageThumbnail / summary`。

### Step 2 — 翻译
`scripts/fetch_news.py` 做三件事：
1. 抓列表 + 正文 HTML
2. 用正则/HTMLParser 清洗正文，只留纯文本
3. 调 DeepSeek API 翻译（禁用 thinking 省钱），术语表统一职业/系统译名（如 Quanah→夸纳、Mapler→岛民、V Matrix→V矩阵）

正文翻译按段落分块，避免长文本被截断；缓存命中直接复用。

> **Windows 控制台兼容**：脚本开头会把 stdout/stderr 强制切到 UTF-8。VBS 开机自启用的是 GBK 控制台，不这么做的话结尾 `print("✅ 完成…")` 会抛 `UnicodeEncodeError`、退出码变 1（数据其实已写完）。手动跑或改脚本时别删这段。

### Step 3 — 生成前端数据
输出两个文件：
- `data/news.json`：结构化数据，便于程序处理
- `data/news.js`：`window.GMS_NEWS = {...}`，供 `<script>` 直接加载

### Step 4 — 前端门户
参考 NGA 的信息架构（分区导航 + 卡片 + 列表 + 热门），做成现代门户风格：
- 顶部导航统一 5 项（首页 / 资讯 / 幸运周日 / HEXA 规划器 / 攻略集），分类只在资讯列表的 chips 出现，避免重复与拥挤；解封计算器等新工具从首页「玩家工具」卡进入，不增加导航项；支持 `index.html?cat=update` 深链直达某分类
- Hero 区 + 焦点资讯卡片（优先展示有完整正文的重点文章）
- 资讯列表 + 分页 + **全文实时搜索**（标题 / 英文标题 / 摘要 / 中文正文都参与匹配；命中正文时列表展示上下文片段 + 高亮，搜「宝石」这类只在正文出现的词也能找到）
  - 搜索框在顶栏 🔍 展开；结果计数条实时显示条数、关键词、分类与归档月份
  - 月份归档下拉按 `date` 前 7 位筛选；`index.html?month=2026-11` 可深链直达某月
  - **已读标记**：打开正文即写入 `localStorage.gms_read_ids`，列表标题变灰 + ✓ 角标；「清除已读」按钮一键重置（隐私模式下降级为不保存，不报错）
  - 分页 / 深链滚动到 `#newsSection` 时用 `scroll-margin-top:84px` 避开 sticky 顶栏，标题不被遮挡
- 文章详情页（**图文混排中文正文** + 文末商品总览图集 + 原文链接 + 相关推荐）
  - **图片直接插在对应介绍之后**：按官网原始顺序渲染「介绍文字 → 图 + 商品名」（如「你将获得以下物品之一」后紧跟 6 张猫咪商品图，每张标中文名+期限）。这是核心呈现方式
  - 正文块（`bodyBlocks`）由脚本解析官网 HTML 得到，文字和商品名都由 DeepSeek 翻译成中文（带缓存）
  - 解析器覆盖 `<p>`/`<div>`/`<span>`/`<td>` 等所有含图标签，patch notes 的界面截图、角色立绘也会内联到对应段落；≤40px 的技能图标作装饰过滤，不刷屏
  - 内容配图通栏展示（`wide`），图注弱化；商品图用小卡片 + 中文名。正文已充分内联图（≥8 张）的文章，底部不再罗列重复图集
  - 官网部分商品图图注（`labelEn`）缺失，早期只能从 alt 清洗出英文、与紧随的中文商品名段落重复；`scripts/fix_image_labels.py` 后处理按「img 英文名 ↔ 下一 p 的 textEn/text」配对，回填中文图注、`wide=false` 并移除重复段落（已修 51 处）。**该后处理已接进 `fetch_news.py` 写盘后自动调用**（开机更新也会执行）；脚本幂等，重复运行不会二次修改
  - 商城类文章文末另有按官网分组的「商品图集」总览（男式发型/女性发型…），每组默认 12 款可展开
  - 点击任意图片（正文内联或图集）可放大，说明文字显示中文商品名，支持左右翻页 / 方向键 / ESC 关闭
  - 图片为官网外链，需联网加载
  - **左侧折叠目录**（≥1500px 宽屏）：长文几十个标题不再平铺，自动按「日期组 → 商品 → 小项」三级收起，默认只显示 9~10 个组名；点 ▸ 展开单个组，点「展开全部」看完整清单，超过 12 组时其余折叠为「显示剩余 N 组」。滚动时自动展开当前所在组并高亮，点击标题瞬间高亮并平滑跳转（滚动停止后再解锁）。正文标题设 `scroll-margin-top:84px`，跳转后不会被固定顶栏遮挡
- 响应式布局，手机可用

**攻略集配图**：23 篇攻略各配 1 张 Nexon GMS 官网原图（Quanah 宣传图、Genesis Pass 界面、怪怪卡券、次元跃动/Registry 技能图标、挑战者世界宣传图、灵魂窗口界面、垂钓者公司副本图等），已下载到 `assets/img/guide/`，每条图注标注来源与溯源文章 ID。宽图（1100px 宣传图）铺满卡片、界面截图按原比例展示、几十像素的道具图标做 60px 小卡片不拉伸。配图清单在 `data/guide_images.js`；重建流程：`scripts/build_guide_image_index.py`（抓 481 篇正文图片索引，约 1.7 万张）→ `scripts/match_guide_images.py`（按主题匹配候选）→ `scripts/download_guide_images.py`（按映射表下载并生成清单）。索引文件不入库，避免 4MB 中间产物。

**职业资料与攻略图**：攻略集侧栏「职业资料」收录 54 个职业的定位、军团效果、链接技能及效果，带链接技能图标；其中 44 个职业另收录社区职业攻略图（概览 / HEXA优先级 / 技能顺序 / 爆发 / 下水道），共 98 张，**全部本地化到 `assets/img/class-guides/`，不做外链跳转**。攻略图是玩家制作的英文 cheat sheet，保留英文原图不改动，**每张图下方有可折叠的「图中英文对照」面板，逐句翻译图内所有英文**（77 张图 / 1621 条；技能名保留英文+中文注释、缩写不臆造；搜中文译文可命中对应职业）。每张图另配中文标题与读图说明，点击图片可放大。翻译数据在 `data/guide_translations.js`，重建流程：人工/视觉抄录图内英文到 `scripts/_en_all.json` → `scripts/translate_guide_text.py`（DeepSeek 批量翻译，术语约束）→ `scripts/build_guide_translations.py` 生成前端数据。**排版分区**：上半是紧凑两列职业速查卡（纯文字+图标），下半是全宽单列攻略图画廊（按职业分组，宽幅 cheat sheet 按比例铺满内容区约 816px，不塞进窄卡）。清单在 `data/class_guides.js`，重建：`scripts/fetch_class_guides.py`（自动扫描 54 职业、按魔数判格式下载、生成数据）。

职业基础数据来自社区资料站 maplerhouse.com 的游戏数据部分（**未搬运其原创文章**），清单在 `data/class_profiles.js`，重建：`scripts/fetch_class_profiles.py` + `scripts/download_class_icons.py`。攻略图非官方内容，数值以游戏内为准。

---

## 三、目录结构
```
gms-news/
├── index.html              # 首页
├── article.html            # 文章详情页
├── sunny.html              # 幸运周日日程页
├── hexa.html               # HEXA 六转规划器
├── guide.html              # GMSR 中文攻略集
├── assets/
│   ├── css/style.css       # 主站样式（浅色主题）
│   ├── css/sunny.css       # 幸运周日页样式
│   ├── css/guide.css       # 攻略集页样式
│   ├── js/app.js           # 主站交互逻辑
│   ├── js/sunny.js         # 幸运周日页交互（倒计时/渲染）
│   ├── js/guide.js         # 攻略集交互（分类/搜索/渲染）
│   └── favicon.svg
├── data/
│   ├── news.js             # 前端数据（script 加载）← 自动生成
│   ├── news.json           # 程序数据 ← 自动生成
│   ├── sunny.js            # 幸运周日数据（中英对照，手工整理）
│   ├── hexa.js             # HEXA 职业/技能数据 ← 自动生成
│   ├── guide.js            # GMSR 攻略数据（整理自社区问答）
│   └── translation_cache.json  # 翻译缓存 ← 自动生成
└── scripts/
    ├── fetch_news.py       # 抓取 + 翻译脚本（核心）
    ├── build_hexa.py       # HEXA 数据生成脚本
    └── verify.mjs          # 浏览器端验证脚本
```

---

## 四、已知限制
1. **非官方站点**：资讯版权归 Nexon，本站仅供中文玩家快速浏览，请以官网原文为准。
2. **正文翻译数量**：当前数据已用 `--all-body` 全量翻译 30 篇正文；若用默认模式手动更新则只翻 8 篇，其余仅标题+摘要。定时任务已固定用全量模式。
3. **翻译质量**：机翻 + 术语表约束，个别新词可能需要人工校对；可修改脚本里的 `GLOSSARY` 术语表来统一译名。
4. **图片外链**：焦点卡/列表缩略图直接引用官网 `g.nexonstatic.com`，需要联网才能显示。
5. **API 变动风险**：官网前端接口若改版，脚本需要重新定位接口（参考 README Step 1 的方法）。

---

## 五、环境要求
- Python 3.13（实测 `D:\python\python.exe`）
- `openai` SDK 3.24.0
- 环境变量 `DEEPSEEK_API_KEY`（脚本绝不打印明文）
- Node.js（仅 `verify.mjs` 验证脚本需要，实际运行网站不需要）

---

## 四、HEXA 六转技能规划器

访问 `hexa.html`（首页导航「HEXA 规划器」入口）。

**功能**
- 54 个职业按战士/法师/弓箭手/飞侠/海盗分类，支持中文/英文搜索
- 每个职业 12-15 个技能节点（全站 692 个），按 Origin / Ascent / Mastery / Boost / Common 分组，中文技能名 + **技能图标**
  - 每个节点左侧显示技能图标；多技能节点还会列出子技能图标与中文名（如「HEXA 光束之刃」「撕裂之刃」）
  - 899 张图标已下载到 `assets/hexa-icons/`，离线可用，不依赖第三方站
- 逐节点设定「当前等级 → 目标等级」，实时计算所需索尔艾尔达（大核）与碎片（小核）
- **HEXA 推荐路线**（核心功能）：点「HEXA 推荐路线」打开职业专属加点顺序网格——每个技能图标右上角的数字就是该步推荐目标等级，从左到右、从上到下依次加点
  - 54 个职业共 9512 步（英雄 189 步、数据版本 2026-09-09），来自参考站公开接口
  - 点任意格子查看该步当前等级、目标等级、本步/累计材料消耗；可改目标、上下移动、移除步骤
  - 按等级表里的当前等级自动跳过已完成步骤；「应用到等级表」把路线最终等级写回规划表
  - 通用核心（索尔·双生子、HEXA 闪电护盾等职业专属核心）已补齐图标与中文名
- 批量设目标（10/20/30）、一键全 30 级
- 填每日碎片获取量和库存，估算完成天数与日期
- 进度自动存浏览器 localStorage，换职业/关页面不丢

**数据说明**
- 职业与技能节点结构参考 [MapleIsland HEXA](https://mapleisland.app/hexa)（非官方粉丝工具），由 `scripts/build_hexa.py` 生成 `data/hexa.js`
- 成本按公开 HEXA 规则分段估算：Origin 满级 4400 碎片/145 大核（1 级免费）、Ascent 4500/150、Mastery 2252/83、Boost 3383/123、Common 6268/208
- 中文技能名（含子技能）由 DeepSeek 翻译并缓存（`data/hexa_i18n_cache.json`）
- 图标从参考站下载到本地 `assets/hexa-icons/`（下载失败自动回退外链）
- **推荐路线**来自 `https://mapleisland.app/api/hexa/recommendations/{职业id}`（参考 MapleScouter 数据，由 MapleIsland 适配），由 `scripts/fetch_hexa_routes.py` 生成 `data/hexa_routes.js`；路线节点与技能表严格对应
- 均为参考数据，准确数值请以游戏内和 Nexon 官网为准

**更新数据**：
```
D:\python\python.exe scripts/build_hexa.py          # 技能/图标/译名（原始数据在 data/_hexa_*_raw.json）
D:\python\python.exe scripts/fetch_hexa_routes.py   # 推荐路线（--refresh 强制刷新）
```
两个脚本都可重复运行，翻译和下载带缓存。

---

## 五、幸运周日日程

访问 `sunny.html`（导航「☀ 幸运周日」入口）。

**复刻自** [MapleIsland Sunny Sunday](https://mapleisland.app/sunny-sunday)：该页面是 Next.js 服务端渲染，日程数据**静态编译进 HTML**（无活动数据 API），倒计时由前端每秒计算、目标固定为周日 `00:00 UTC` 并换算本地时区。本站沿用这套结构，改为中文 + 本站视觉，并补充了「提醒我」（下载 `.ics` 日历、提前 1 天提醒）功能。

**功能**
- 下期卡片：实时倒计时（未开始时倒数至开启；活动当天倒数至结束）、本地时区换算、10 项福利中文名 + 脚注
- 即将到来的周日、往期归档（点击展开）、福利说明脚注、常见问题折叠
- 按浏览器当前时间自动划分「下期 / 即将 / 往期」，数据过期后无需改代码

**数据说明**
- 数据文件 `data/sunny.js`（`window.SUNNY_DATA`）：`perks` 特权字典、`notes` 脚注、`periods` 各期日期与特权 key、`faq` 常见问题
- 中文名保留英文对照，术语按 GMS 中文社区习惯；数据整理自 Nexon 官方补丁说明，非官方，请以游戏内为准
- 新日期公布后：在 `periods` 数组加一项（`date` 用 `YYYY-MM-DD` 的 UTC 周日，`perks` 填字典 key 或新增 key），页面会自动把它归入「下期 / 即将」

**验证**：`node scripts/verify_sunny.mjs`

---

## 六、GMSR 中文攻略集

访问 `guide.html`（**首页「玩家工具」区攻略集卡片**，或顶部导航「📖 攻略集」入口）。

**内容来源**：整理自与「游戏攻略大师」的历史问答。草稿存于 `data/raw/guide_qa_draft.md`（32 组问答，本地不入库）；2026-11-28 又从会话记录补入草稿之后的 6 组新讨论（Q 区 6 页图文攻略、CW 创世通行证解封、1500 战力提升、宝石孔位、275 超级属性、卓越灵魂）。现收录 **23 篇**长期有效的机制/养成攻略，分 5 类：基础机制与活动（6）、怪怪卡系统（3）、掉率与刷钱（4）、装备与养成（6）、创世武器与副本（4）。

**筛选原则**：只收长期攻略（Q 区玩法与四阶段养成路线、275 超级属性加点、Genesis Pass 与 CW 解封、阳光周日灵魂 buff、装备预设与宝石孔位、怪怪卡三槽/卡组/代币、掉率计算、潜能继承、开瓶术语、创世武器解锁等）；排除时效性内容（黑五折扣清单、代充/KK 卡报价、某天限定活动的截止日期）与碎片化追问。玩家攻略原文标注「含 AI 生成内容」的，条目里都保留非官方声明与关键数值待核实提示。

**数据说明**：`data/guide.js`（`window.GUIDE_DATA`），每条含 `category / title / summary / sections / tags / sourceNote`。所有条目都标注"整理自社区问答、非官方、数值以游戏内为准"；草稿里 AI 标记不确定的地方保留限定语，未写成事实。新增攻略直接在 `items` 数组追加即可，分类筛选与搜索自动生效。

**排列方式**：`assets/js/guide.js` 里的 `THEMES` 把 23 篇按主题聚合（Q 区 / 阳光周日 / 刷怪 / 怪怪卡 / 掉率 / 装备 / 创世），全部视图下每个主题一个小标题、同主题攻略连续排列，左侧「本页条目」顺序同步；分类视图与搜索结果按同样顺序但不插主题标题。新增攻略若属已有主题，把 id 加进 `THEMES` 对应 `ids` 即可；未归类的自动排末尾，不会消失。

**验证**：`node scripts/_verify_guide.mjs`（临时脚本，验证分类/搜索/零报错）

---

## 七、解封进度计算器

访问 `liberation.html`（首页「玩家工具」区第 4 张卡进入；不占顶部导航 5 项）。

**参考来源**：[玩枫谷 · 解封进度计算器](https://maplestory.wanniwa.cn/calculator/liberation)。从公开页面与其脚本数据中提取点数表并译为中文，纯前端实现，设置只存本机 localStorage，不上传。

**功能**
- 三 tab：创世解封（8 阶段 6,500 痕迹，7 个周 BOSS + 月老黑，创世通行证 ×3）、命运解封（3 阶段 7,500 痕迹，8 个周 BOSS）、命运副手（2,000 痕迹 + 10,000 碎片，8 个周 BOSS 带券、8 项日常碎片任务）
- 每个 BOSS 可选难度、队伍人数（1–6 人平分）、本周是否已清；一键全清 / 全不清
- 输出预计解封日期、周数、进度条、每周点数、月 BOSS 点数、4 周合计、逐周日历预览（最多 12 周）
- 副手模式按痕迹与碎片两条线同时推算，取较晚达标的一天为完成日

**数据说明**
- `data/liberation.js`（`window.LIBERATION_DATA`）手工整理自公开玩家工具站，非官方数据；战力门槛与实际点数以游戏内为准
- 按「BOSS 痕迹 × 倍率 ÷ 队伍人数」四舍五入估算；周常按开始日期起每 7 天一个周期，每 4 周计一次月 BOSS，与游戏内周四重置可能有偏移，日期仅供规划
- 逻辑在 `assets/js/liberation.js`（IIFE + `'use strict'` + localStorage key `gms_liberation_v1`）；tab 切换滚到内容区开头，不回网页顶部

**验证**：`node scripts/verify_liberation.mjs`（DOM stub 跑真实脚本，覆盖创世默认 / 通行证 4 周 / 全清边界 / 副手双资源 / 队伍平分）

---

## 八、资讯检索与已读（2026-12-14）

`app.js` 的资讯列表能力，纯前端：

- **全文搜索**：`plainBody(a)` 把 `bodyBlocks` 的文字拼成纯文本并缓存，搜索覆盖标题 / 英文标题 / 摘要 / 正文；命中正文时列表显示上下文片段（`makeSnippet`，前后各 45 字）+ `<mark>` 高亮。所有回显经 `esc()` 转义，高亮只作用于已转义文本，防 XSS
- **月份归档**：`buildMonthFilter()` 从 `date` 前 7 位生成下拉，支持 `?month=YYYY-MM` 深链
- **已读标记**：`localStorage.gms_read_ids` 存已读文章 ID，文章页 `initArticle()` 打开即标记；列表变灰 + ✓，`清除已读` 按钮重置
- **Bug 修复**：焦点卡片 `body.length` 改 `bodyLen()` 兼容空值；`#newsSection`/`#guideMain` 加 `scroll-margin-top:84px` 修复分页/切换被顶栏遮挡

**验证**：`node scripts/verify_news_features.mjs`（DOM stub 加载真实 `news.js` + `app.js`，14 项断言覆盖分页 / 全文搜索 / 高亮 / 月份 / 已读读写 / XSS 转义）
