/* 解封进度计算器数据
   来源：玩枫谷（maplestory.wanniwa.cn/calculator/liberation）公开计算器，2026-11-30 整理为中文
   说明：点数/难度数据为非官方整理，战力门槛与规则以游戏内实际显示为准。
   自动生成说明：本文件为手工整理，改动后无需重跑抓取脚本。 */
window.LIBERATION_DATA = {
  source: 'https://maplestory.wanniwa.cn/calculator/liberation',
  disclaimer: '点数与难度数据整理自公开玩家工具站，非官方数据；实际所需痕迹、券与战力门槛以游戏内为准。',
  modes: {
    genesis: {
      key: 'genesis',
      name: '创世解封',
      short: '创世',
      desc: '创世武器解封：8 个阶段共需 6,500 点黑暗痕迹。创世通行证可让痕迹 ×3。',
      unit: '痕迹',
      total: 6500,
      passMultiplier: 3,
      tasks: [
        { name: '狮王 Von Leon', need: 500 },
        { name: '闹钟 Arkarium', need: 500 },
        { name: '希纳斯 Magnus', need: 500 },
        { name: '露西德 Lotus', need: 1000 },
        { name: '黛米安 Damien', need: 1000 },
        { name: '威尔 Will', need: 1000 },
        { name: '露西德 Lucid', need: 1000 },
        { name: '觉醒希拉 Verus Hilla', need: 1000 }
      ],
      weekly: [
        { id: 'lotus', name: '露西德', en: 'Lotus', def: 'Hard', diffs: [{ n: 'Normal', t: 10 }, { n: 'Hard', t: 50 }] },
        { id: 'damien', name: '黛米安', en: 'Damien', def: 'Hard', diffs: [{ n: 'Normal', t: 10 }, { n: 'Hard', t: 50 }] },
        { id: 'lucid', name: '露西德', en: 'Lucid', def: 'Hard', diffs: [{ n: 'Easy', t: 15 }, { n: 'Normal', t: 20 }, { n: 'Hard', t: 65 }] },
        { id: 'will', name: '威尔', en: 'Will', def: 'Hard', diffs: [{ n: 'Easy', t: 15 }, { n: 'Normal', t: 25 }, { n: 'Hard', t: 75 }] },
        { id: 'gloom', name: '至暗魔晶', en: 'Gloom', def: 'Chaos', diffs: [{ n: 'Normal', t: 20 }, { n: 'Chaos', t: 65 }] },
        { id: 'hilla', name: '觉醒希拉', en: 'Verus Hilla', def: 'Hard', diffs: [{ n: 'Normal', t: 45 }, { n: 'Hard', t: 90 }] },
        { id: 'darknell', name: '敦凯尔', en: 'Darknell', def: 'Hard', diffs: [{ n: 'Normal', t: 25 }, { n: 'Hard', t: 75 }] }
      ],
      monthly: [
        { id: 'blackmage', name: '黑魔法师', en: 'Black Mage', def: 'Hard', diffs: [{ n: 'Hard', t: 600 }, { n: 'Extreme', t: 600 }] }
      ]
    },
    destiny: {
      key: 'destiny',
      name: '命运解封',
      short: '命运',
      desc: '命运武器解封：3 个阶段共需 7,500 点黑暗痕迹。',
      unit: '痕迹',
      total: 7500,
      passMultiplier: 1,
      tasks: [
        { name: '赛伦 Seren', need: 2000 },
        { name: '卡洛斯 Kalos', need: 2500 },
        { name: '卡琳 Kaling', need: 3000 }
      ],
      weekly: [
        { id: 'seren', name: '赛伦', en: 'Seren', def: 'Hard', diffs: [{ n: 'Hard', t: 6 }, { n: 'Extreme', t: 80 }] },
        { id: 'kalos', name: '卡洛斯', en: 'Kalos', def: 'Chaos', diffs: [{ n: 'Normal', t: 10 }, { n: 'Chaos', t: 70 }, { n: 'Extreme', t: 400 }] },
        { id: 'kaling', name: '卡琳', en: 'Kaling', def: 'Hard', diffs: [{ n: 'Normal', t: 20 }, { n: 'Hard', t: 160 }, { n: 'Extreme', t: 1200 }] },
        { id: 'limbo', name: '林波', en: 'Limbo', def: 'Hard', diffs: [{ n: 'Normal', t: 120 }, { n: 'Hard', t: 360 }] },
        { id: 'baldrix', name: '人马', en: 'Baldrix', def: 'Hard', diffs: [{ n: 'Normal', t: 150 }, { n: 'Hard', t: 450 }] },
        { id: 'adversary', name: '最初的对手', en: 'Adversary', def: 'Hard', diffs: [{ n: 'Normal', t: 15 }, { n: 'Hard', t: 120 }, { n: 'Extreme', t: 500 }] },
        { id: 'malefic', name: '凶星', en: 'Malefic Star', def: 'Hard', diffs: [{ n: 'Normal', t: 20 }, { n: 'Hard', t: 380 }] },
        { id: 'jupiter', name: '朱庇特', en: 'Jupiter', def: 'Hard', diffs: [{ n: 'Normal', t: 160 }, { n: 'Hard', t: 500 }] }
      ],
      monthly: []
    },
    astra: {
      key: 'astra',
      name: '命运副手',
      short: '副手',
      desc: '副手三阶段：共需 2,000 点痕迹 + 10,000 个埃里恩碎片。极限难度会额外给券。',
      unit: '痕迹',
      totalTraces: 2000,
      totalFragments: 10000,
      passMultiplier: 1,
      tasks: [
        { name: '第一阶段 · 初始觉醒', traces: 600, fragments: 3000 },
        { name: '第二阶段 · 埃里恩的真实本质', traces: 600, fragments: 3000 },
        { name: '第三阶段 · 最终强化', traces: 800, fragments: 4000 }
      ],
      weekly: [
        { id: 'seren', name: '赛伦', en: 'Seren', def: 'Hard', diffs: [{ n: 'Normal', t: 6 }, { n: 'Hard', t: 15 }, { n: 'Extreme', t: 180, v: 6, vf: 5 }] },
        { id: 'kalos', name: '卡洛斯', en: 'Kalos', def: 'Chaos', diffs: [{ n: 'Easy', t: 6 }, { n: 'Normal', t: 30 }, { n: 'Chaos', t: 100 }, { n: 'Extreme', t: 500, v: 6, vf: 30 }] },
        { id: 'adversary', name: '最初的对手', en: 'Adversary', def: 'Hard', diffs: [{ n: 'Easy', t: 10 }, { n: 'Normal', t: 40 }, { n: 'Hard', t: 180, v: 3, vf: 10 }, { n: 'Extreme', t: 540, v: 3, vf: 80 }] },
        { id: 'malefic', name: '凶星', en: 'Malefic Star', def: 'Hard', diffs: [{ n: 'Normal', t: 60 }, { n: 'Hard', t: 240, v: 3, vf: 30 }] },
        { id: 'kaling', name: '卡琳', en: 'Kaling', def: 'Hard', diffs: [{ n: 'Easy', t: 20 }, { n: 'Normal', t: 80 }, { n: 'Hard', t: 240, v: 6, vf: 10 }, { n: 'Extreme', t: 1440, v: 6, vf: 80 }] },
        { id: 'limbo', name: '林波', en: 'Limbo', def: 'Hard', diffs: [{ n: 'Normal', t: 80 }, { n: 'Hard', t: 240, v: 3, vf: 20 }] },
        { id: 'baldrix', name: '人马', en: 'Baldrix', def: 'Hard', diffs: [{ n: 'Normal', t: 80 }, { n: 'Hard', t: 240, v: 3, vf: 40 }] },
        { id: 'jupiter', name: '朱庇特', en: 'Jupiter', def: 'Hard', diffs: [{ n: 'Normal', t: 210, v: 3, vf: 15 }, { n: 'Hard', t: 630, v: 3, vf: 120 }] }
      ],
      daily: [
        { id: 'cernium', name: '塞尼的高度研究', f: 1 },
        { id: 'hotel', name: '阿尔克斯酒店清扫', f: 3 },
        { id: 'odium', name: '奥迪姆区域探索', f: 6 },
        { id: 'shangri', name: '香格里拉净化', f: 10 },
        { id: 'arteria', name: '击败阿特里亚残党', f: 15 },
        { id: 'carcion', name: '卡尔西翁复原支援', f: 25 },
        { id: 'tallahart', name: '塔拉哈特古代神调查', f: 45 },
        { id: 'geardrak', name: '收集吉尔达拉克残骸', f: 65 }
      ]
    }
  }
};
