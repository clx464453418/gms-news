# 枫叶情报站 · GMS 国际服中文资讯站

一个把 **Nexon 冒险岛国际服（GMS）官网英文资讯** 自动抓取并翻译成中文的静态资讯门户，附带 **HEXA 六转技能规划器**。纯前端 + Python 脚本，无需后端、无需数据库、零托管费用。

## 页面导航
- `index.html` — 资讯首页
- `article.html?id=文章ID` — 资讯详情（图文混排正文 + 商品图集）
- `hexa.html` — **HEXA 六转技能规划器**（54 职业、等级设定、材料计算、本地存档）

---

## 一、运行方式

### 1）直接看（最简单）
双击 `index.html` 即可在浏览器打开。数据以 `data/news.js` 形式内嵌，规避 `file://` 下的 CORS 限制。

### 2）本地服务器（推荐，和线上环境一致）
```bash
cd gms-news
D:\python\python.exe -m http.server 8765 --bind 127.0.0.1
```
浏览器打开 <http://127.0.0.1:8765/index.html>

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

### Step 3 — 生成前端数据
输出两个文件：
- `data/news.json`：结构化数据，便于程序处理
- `data/news.js`：`window.GMS_NEWS = {...}`，供 `<script>` 直接加载

### Step 4 — 前端门户
参考 NGA 的信息架构（分区导航 + 卡片 + 列表 + 热门），做成现代门户风格：
- 顶部导航 + 分类 chips（综合/更新/商城/活动/社区/维护）
- Hero 区 + 焦点资讯卡片（优先展示有完整正文的重点文章）
- 资讯列表 + 分页 + 实时搜索
- 文章详情页（**图文混排中文正文** + 文末商品总览图集 + 原文链接 + 相关推荐）
  - **图片直接插在对应商品介绍之后**：按官网原始顺序渲染「介绍文字 → 图 + 商品名」（如「你将获得以下物品之一」后紧跟 6 张猫咪商品图，每张标中文名+期限）。这是核心呈现方式
  - 正文块（`bodyBlocks`）由脚本解析官网 HTML 得到，文字和商品名都由 DeepSeek 翻译成中文（带缓存）
  - 文末另有按官网分组的「商品图集」总览（男式发型/女性发型…），每组默认 12 款可展开，作为快速一览
  - 点击任意图片（正文内联或图集）可放大，说明文字显示中文商品名，支持左右翻页 / 方向键 / ESC 关闭
  - 图片为官网外链，需联网加载
- 响应式布局，手机可用

---

## 三、目录结构
```
gms-news/
├── index.html              # 首页
├── article.html            # 文章详情页
├── assets/
│   ├── css/style.css       # 全部样式（浅色主题）
│   ├── js/app.js           # 前端交互逻辑
│   └── favicon.svg
├── data/
│   ├── news.js             # 前端数据（script 加载）← 自动生成
│   ├── news.json           # 程序数据 ← 自动生成
│   └── translation_cache.json  # 翻译缓存 ← 自动生成
└── scripts/
    ├── fetch_news.py       # 抓取 + 翻译脚本（核心）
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
