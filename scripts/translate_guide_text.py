# -*- coding: utf-8 -*-
"""把攻略图里抄出的英文原句批量翻译成中文（DeepSeek，带冒险岛术语约束）。

输入 scripts/_en_all.json  ->  输出 scripts/_translations.json
只翻唯一句，按批并发，结果按英文原句 key 存。技能名/缩写不臆造译名。
"""
import json
import os
import re
import sys
import time
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path

import openai

BASE = Path(__file__).resolve().parent
SRC = BASE / "_en_all.json"
OUT = BASE / "_translations.json"
MODEL = os.environ.get("DEEPSEEK_MODEL", "deepseek-chat")

SYS = """你是冒险岛国际服(GMS/GMSR)中文攻略翻译专家。玩家自制攻略图里的英文文字需要翻成中文，供中文玩家对照阅读。请把每一条英文翻译成中文。

严格规则：
1. 模块大标题、小标题、说明性句子 -> 翻成通顺中文，简洁准确。例：SKILL PRIORITY=技能优先级；Bossing=打BOSS；Evolving Green Soul Ring is BiS=进化绿魂戒指是最佳(BiS)。
2. 技能名、职业名、道具名 -> 保留英文原文，格式为「英文（中文译名）」，中文译名用冒险岛中文社区通用说法；没有把握的中文译名就不要写，只保留英文原文，绝不编造。例：Trinity=Trinity（三一斩）；Soul Seeker=Soul Seeker；Origin=Origin（起源技能）。
3. 玩家缩写与术语（AB / DT / BB / ROR / Gene / i-frame / Proc / BiS / MAIN/MIN 等）-> 能确定的写成「缩写（中文含义）」，不确定的保留原文，不要猜。例：i-frame=无敌帧；BiS=最佳装备；Proc=触发。
4. 游戏界面按钮/状态词（Save / Empty / Full / Mini / Toggle / MAX / Prep / Off CD）-> 正常翻中文。
5. 纯数字、单个字母、"[unclear]"、discord 地址 -> 原样返回，不翻译。
6. 输出必须是 JSON 数组，元素数量与输入完全一致，顺序一一对应，每个元素就是该条英文的中文翻译字符串。不要编号、不要解释、不要 markdown 代码块。"""

client = openai.OpenAI(
    api_key=os.environ["DEEPSEEK_API_KEY"],
    base_url="https://api.deepseek.com/v1",
)


def translate_batch(items, idx):
    payload = json.dumps(items, ensure_ascii=False)
    prompt = "下面是 %d 条英文，逐条翻译成中文，返回 JSON 数组：\n%s" % (len(items), payload)
    for attempt in range(3):
        try:
            resp = client.chat.completions.create(
                model=MODEL,
                messages=[{"role": "system", "content": SYS},
                          {"role": "user", "content": prompt}],
                temperature=0.2,
                max_tokens=4000,
                extra_body={"thinking": {"type": "disabled"}},
            )
            txt = resp.choices[0].message.content or ""
            m = re.search(r"\[.*\]", txt, re.S)
            if not m:
                raise ValueError("no json array in response")
            arr = json.loads(m.group(0))
            if not isinstance(arr, list) or len(arr) != len(items):
                raise ValueError("length mismatch %d vs %d" % (len(arr), len(items)))
            return idx, dict(zip(items, [str(x) for x in arr])), None
        except Exception as e:
            err = "%s: %s" % (type(e).__name__, str(e)[:120])
            if attempt == 2:
                return idx, {}, err
            time.sleep(1.5 * (attempt + 1))
    return idx, {}, "unreachable"


def main():
    data = json.loads(SRC.read_text(encoding="utf-8"))
    uniq = set()
    for lines in data.values():
        for s in lines:
            s = str(s).strip()
            if not s or s == "[unclear]":
                continue
            # 跳过纯数字/极短无意义/链接
            if re.fullmatch(r"[\d\s\-\.]+", s):
                continue
            if re.match(r"^https?://", s):
                continue
            uniq.add(s)
    items = sorted(uniq)
    print("unique to translate:", len(items), flush=True)

    BATCH = 60
    batches = [items[i:i + BATCH] for i in range(0, len(items), BATCH)]
    result = {}
    errors = []
    with ThreadPoolExecutor(max_workers=4) as ex:
        futs = [ex.submit(translate_batch, b, i) for i, b in enumerate(batches)]
        done = 0
        for f in as_completed(futs):
            idx, part, err = f.result()
            done += 1
            if err:
                errors.append((idx, err))
            else:
                result.update(part)
            if done % 5 == 0 or done == len(futs):
                print("batches %d/%d, translated %d sentences" % (done, len(futs), len(result)), flush=True)

    # 无需翻译的直通
    for s in items:
        if s not in result:
            result[s] = s

    OUT.write_text(json.dumps(result, ensure_ascii=False, indent=1), encoding="utf-8")
    print("WROTE", OUT, len(result), "entries", flush=True)
    if errors:
        print("ERROR batches:", errors, flush=True)


if __name__ == "__main__":
    main()
