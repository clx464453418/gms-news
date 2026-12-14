// Sunny Sunday（幸运周日）数据
// 数据来源：https://mapleisland.app/sunny-sunday （Nexon 官方补丁说明整理）
// 抓取整理日期：2026-11-27。中文翻译保留英文对照，术语按 GMS 中文社区习惯。
window.SUNNY_DATA = {
  source: "https://mapleisland.app/sunny-sunday",
  fetchedAt: "2026-11-27",
  windowLabel: "00:00–23:59 UTC",

  // 特权字典：key -> {中/英/图标/脚注key}
  perks: {
    "ability-reset":   { zh: "能力值重置 5 折", en: "50% off Ability Resets", icon: "🎛️" },
    "treasure-exp":    { zh: "寻宝猎人经验 3 倍", en: "3x Treasure Hunter EXP", icon: "📈" },
    "spell-trace":     { zh: "咒文痕迹 5 折", en: "50% off Spell Traces", icon: "📜" },
    "star-1plus1":     { zh: "星之力 1+1（10★ 及以下）", en: "1+1 Star Force up to 10★", icon: "⭐", note: "star-1plus1" },
    "monster-park":    { zh: "怪物公园经验 +250%", en: "+250% Monster Park EXP", icon: "🏞️", note: "monster-park" },
    "hexa-stat":       { zh: "HEXA 主属性成功率 +20%（Lv.5+）", en: "+20% HEXA Main Stat success at Lv. 5+", icon: "💠", note: "hexa-stat" },
    "soul-5x":         { zh: "璀璨灵魂概率 5 倍", en: "5x Magnificent Soul chance", icon: "👻" },
    "collection":      { zh: "怪物收藏登记概率 +100%", en: "+100% Monster Collection register chance", icon: "📚" },
    "monsterbloom":    { zh: "神秘怪物花礼物 3 倍", en: "3x Mysterious Monsterbloom gift", icon: "🌸", note: "monsterbloom" },
    "elite":           { zh: "精英怪物出现率提升", en: "More Elite monsters", icon: "👹", note: "elite" },
    "star-30":         { zh: "星之力强化 7 折", en: "30% off Star Force", icon: "⭐", note: "star-30" },
    "destruction-30":  { zh: "21★ 及以下破坏率 -30%", en: "30% less destruction at 21★ or below", icon: "🛡️" },
    "sol-erda":        { zh: "狩猎获得索尔艾尔达 2 倍", en: "2x Sol Erda from hunting", icon: "🟢", note: "sol-erda" },
    "rune-cd-short":   { zh: "符文冷却时间缩短", en: "Shorter Rune cooldown", icon: "⏱️" },
    "rune-cd-15to10":  { zh: "符文冷却 15→10 分钟", en: "Rune cooldown 15 → 10 min", icon: "⏱️" },
    "rune-exp":        { zh: "符文经验 +100%", en: "+100% Rune EXP", icon: "🔮" },
    "combo-exp":       { zh: "连击杀经验 +300%", en: "+300% Combo Kill EXP", icon: "⚔️" },
  },

  // 脚注
  notes: {
    "star-1plus1":  "最高可升至 12 星；不适用于 superior（史诗）装备。",
    "monster-park": "不适用于「极限怪物公园」任务。",
    "hexa-stat":    "与现有强化成功率相乘计算。",
    "monsterbloom": "每个账号限领一次，截至 2026年11月29日 23:59 UTC，通过活动列表「Special Sunny Sunday Gifts for All」领取；Challenger World 不可领取。",
    "elite":        "由黑暗符文召唤、或精英 Boss 出现时召唤的精英怪物不受影响。",
    "star-30":      "用于保护（safeguard）的金币不享受 7 折优惠。",
    "sol-erda":     "通过其他途径获得的索尔艾尔达不翻倍。",
  },

  // 各期数据：date 为 UTC 周日，status = next / upcoming / past
  periods: [
    { date: "2026-11-29", status: "next", perks: [
      "ability-reset", "treasure-exp", "spell-trace", "star-1plus1", "monster-park",
      "hexa-stat", "soul-5x", "collection", "monsterbloom", "elite",
    ]},
    { date: "2026-12-06", status: "upcoming", perks: [
      "star-30", "destruction-30", "sol-erda", "monster-park",
    ]},
    { date: "2026-12-13", status: "upcoming", perks: [
      "treasure-exp", "rune-cd-short", "rune-exp", "combo-exp", "monster-park", "sol-erda",
    ]},
    { date: "2026-11-22", status: "past", perks: ["star-30", "destruction-30", "ability-reset"] },
    { date: "2026-11-15", status: "past", perks: ["treasure-exp", "rune-cd-short", "rune-exp", "combo-exp", "monster-park", "sol-erda"] },
    { date: "2026-11-08", status: "past", perks: ["star-30", "destruction-30", "combo-exp"] },
    { date: "2026-11-01", status: "past", perks: ["soul-5x", "sol-erda", "treasure-exp"] },
    { date: "2026-10-25", status: "past", perks: ["star-30", "destruction-30", "ability-reset"] },
    { date: "2026-10-18", status: "past", perks: ["monster-park", "hexa-stat"] },
    { date: "2026-10-11", status: "past", perks: ["star-30", "destruction-30", "star-1plus1", "spell-trace"] },
    { date: "2026-10-04", status: "past", perks: ["treasure-exp", "combo-exp", "monster-park"] },
    { date: "2026-09-27", status: "past", perks: ["star-30", "destruction-30", "rune-cd-15to10", "rune-exp", "elite"] },
    { date: "2026-09-20", status: "past", perks: ["ability-reset", "monster-park"] },
    { date: "2026-09-13", status: "past", perks: ["star-30", "destruction-30", "rune-cd-15to10", "rune-exp", "combo-exp"] },
  ],

  faq: [
    { q: "什么是幸运周日（Sunny Sunday）？", a: "GMS 的一项周日活动，当天会开放各种加成福利，例如星之力强化打折、降低破坏率、经验加成等。Nexon 会在每期补丁说明中公布具体日期和福利。" },
    { q: "幸运周日什么时候开始？", a: "UTC 周日 00:00 开始，到次日 00:00（UTC 重置）结束。换算成北京时间是周六 08:00 到周日 07:59。" },
    { q: "换算成美服时间（PT / ET）是几点？", a: "夏令时期间为周六 17:00 PT（20:00 ET）；冬令时为周六 16:00 PT（19:00 ET）。上方「下期」卡片会显示你的本地时间。" },
    { q: "下一次星之力打折是哪天？", a: "目前已公布的是 12 月 6 日的星之力强化 7 折。" },
    { q: "日程表覆盖到什么时候？", a: "目前已公布至 2026 年 12 月 13 日，Nexon 一公布新日期就会补上。" },
    { q: "星之力计算器会自动应用活动加成吗？", a: "会的。在星之力幸运周日当天，计算器的活动加成会自动开启。（本站规划器暂未接入，仅展示日程）" },
  ],
};
