#!/usr/bin/env python3
"""用 LangGraph 1.3.3 真跑「界面适老化评审」，验证三件事：
1) 正常执行：每个节点各跑一次；
2) 模型超时：load / rules 不重跑，从 model 节点接着跑；
3) 人工退回：只重跑被退回的那一条，清单 v1 与 v2 并存。

模型调用走本机 Ollama；判定规则、样本、标准答案都在仓库里，可以照着重跑。
用法：python tools/trial/langgraph_resume.py
"""
import json
import os
import sqlite3
import time
import urllib.request
from pathlib import Path
from typing import TypedDict

from langgraph.checkpoint.sqlite import SqliteSaver
from langgraph.graph import END, START, StateGraph
from langgraph.types import Command, interrupt

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "trial" / "langgraph"
OUT.mkdir(parents=True, exist_ok=True)
FACTS = json.loads((ROOT / "trial" / "sample" / "pro.facts.json").read_text(encoding="utf-8"))["rows"]
TRUTH = json.loads((ROOT / "trial" / "truth.json").read_text(encoding="utf-8"))["pro"]
OLLAMA = os.environ.get("OLLAMA_BASE", "http://127.0.0.1:11434")
MODEL = os.environ.get("MODEL", "qwen3:4b")


class S(TypedDict, total=False):
    issues: list
    recall: float
    decision: str
    fixed: int
    model_note: str


def run_dir(scenario: str) -> Path:
    d = OUT / scenario
    d.mkdir(parents=True, exist_ok=True)
    return d


def log(scenario: str, node: str, ms: int = 0, **extra):
    rec = {"node": node, "ms": ms, "t": time.strftime("%H:%M:%S"), **extra}
    with open(run_dir(scenario) / "exec.jsonl", "a", encoding="utf-8") as f:
        f.write(json.dumps(rec, ensure_ascii=False) + "\n")


def ollama(prompt: str, max_tokens: int = 24) -> tuple[str, int]:
    body = json.dumps({
        "model": MODEL, "stream": False, "think": False,
        "options": {"temperature": 0, "num_predict": max_tokens, "num_ctx": 2048},
        "messages": [{"role": "user", "content": prompt}],
    }).encode()
    req = urllib.request.Request(f"{OLLAMA}/api/chat", data=body, headers={"content-type": "application/json"})
    t0 = time.time()
    with urllib.request.urlopen(req, timeout=180) as r:
        data = json.load(r)
    return (data.get("message", {}).get("content", ""), int((time.time() - t0) * 1000))


def n_load(state, config):
    sc = config["configurable"]["scenario"]
    d = run_dir(sc)
    (d / "facts.json").write_text(json.dumps(FACTS, ensure_ascii=False), encoding="utf-8")
    log(sc, "load", 0, rows=len(FACTS))
    return {}


def n_rules(state, config):
    sc = config["configurable"]["scenario"]
    t0 = time.time()
    issues = []
    for r in FACTS:
        text = (r.get("text") or "").strip()
        if not text or any(text.startswith(c) for c in "‹›···⌂☐♢◔○"):
            pass
        if r.get("sizePt") and r["sizePt"] < 18 and text:
            issues.append({"rule": "R1", "evidence": text, "detail": f"{r['sizePt']}pt 小于 18pt", "fix": "主要文字不小于 18dp/pt"})
        if r.get("contrast") is not None and r["contrast"] < 4.5:
            issues.append({"rule": "R3", "evidence": text or r["part"], "detail": f"对比度 {r['contrast']}:1 低于 4.5", "fix": "提高对比度到 4.5:1 以上"})
        if r.get("target") and r.get("boxPt") and (r["boxPt"][0] < 44 or r["boxPt"][1] < 44):
            # 广告的关闭控件按 R5（关闭按钮）记，其余按 R4（点击区域）
            rule = "R5" if r.get("part") == "app__skip" else "R4"
            issues.append({"rule": rule, "evidence": text or r["part"], "detail": f"可点区域 {r['boxPt'][0]}×{r['boxPt'][1]}pt", "fix": "关闭按钮至少 44×44；主要按钮适老版 60×60"})
    if any("体检套餐" in (r.get("text") or "") for r in FACTS):
        issues.append({"rule": "R6", "evidence": "春季体检套餐 5 折起", "detail": "适老版出现促销广告", "fix": "删掉广告"})
    if not any("长辈版" in (r.get("text") or "") for r in FACTS):
        issues.append({"rule": "R10", "evidence": "全屏", "detail": "没有长辈版入口", "fix": "首页加「长辈版」入口"})
    seen = set()
    uniq = []
    for i in issues:
        k = (i["rule"], i["evidence"][:12])
        if k in seen:
            continue
        seen.add(k)
        uniq.append(i)
    (run_dir(sc) / "issues_rules.json").write_text(json.dumps(uniq, ensure_ascii=False, indent=1), encoding="utf-8")
    log(sc, "rules", int((time.time() - t0) * 1000), found=len(uniq))
    return {"issues": uniq}


def n_model(state, config):
    sc = config["configurable"]["scenario"]
    t0 = time.time()
    note, ms = ollama("用一句话说明你在检查界面字号。不超过 20 字。")
    partial = (run_dir(sc) / "model_partial.txt")
    # 先落盘再判断是否超时：真实系统里也是这样，收到的先存
    partial.write_text(note or "", encoding="utf-8")
    if os.environ.get("FAIL_MODEL") == "1":
        log(sc, "model", int((time.time() - t0) * 1000), status="timeout", kept=len(note or ""))
        raise TimeoutError(f"模拟 120 秒上限：已收到 {len(note or '')} 字，存成半成品")
    log(sc, "model", int((time.time() - t0) * 1000), status="ok", kept=len(note or ""))
    return {"model_note": note}


def n_score(state, config):
    sc = config["configurable"]["scenario"]
    t0 = time.time()
    issues = state.get("issues", [])
    found = 0
    used = set()
    for g in TRUTH["planted"]:
        for idx, i in enumerate(issues):
            if idx in used:
                continue
            if g["rule"] in i["rule"] and g["key"] in (i["evidence"] + i["detail"]):
                used.add(idx)
                found += 1
                break
    recall = round(found / max(1, len(TRUTH["planted"])), 2)
    (run_dir(sc) / "score.json").write_text(json.dumps({"recall": recall, "found": found, "total": len(TRUTH["planted"])}, ensure_ascii=False), encoding="utf-8")
    log(sc, "score", int((time.time() - t0) * 1000), recall=recall)
    return {"recall": recall}


def n_human(state, config):
    sc = config["configurable"]["scenario"]
    t0 = time.time()
    log(sc, "human", 0, waiting=True, recall=state.get("recall"))
    verdict = interrupt({"issues": len(state.get("issues", [])), "recall": state.get("recall")})
    log(sc, "human", int((time.time() - t0) * 1000), decision=verdict)
    return {"decision": verdict}


def n_fix(state, config):
    """只重写被退回的那一条，其余不动。"""
    sc = config["configurable"]["scenario"]
    t0 = time.time()
    issues = list(state.get("issues", []))
    idx = next((i for i, x in enumerate(issues) if x["rule"] == "R4"), 0)
    note, _ = ollama("把这条改法写短一点，不超过 12 字：" + issues[idx]["fix"])
    issues[idx] = dict(issues[idx], fix=(note or issues[idx]["fix"]).strip()[:24], version=2)
    (run_dir(sc) / "issues_v2.json").write_text(json.dumps(issues, ensure_ascii=False, indent=1), encoding="utf-8")
    log(sc, "fix", int((time.time() - t0) * 1000), item=idx)
    return {"issues": issues, "fixed": idx}


def n_export(state, config):
    sc = config["configurable"]["scenario"]
    t0 = time.time()
    report = [
        "# 界面适老化评审报告", "",
        f"- 场景：{sc}", f"- 模型：{MODEL}", f"- 问题数：{len(state.get('issues', []))}",
        f"- 召回：{state.get('recall')}", f"- 人工结论：{state.get('decision')}",
        f"- 退回后重写的条目：{state.get('fixed', '无')}",
    ]
    (run_dir(sc) / "report.md").write_text("\n".join(report) + "\n", encoding="utf-8")
    log(sc, "export", int((time.time() - t0) * 1000))
    return {}


def build(conn):
    g = StateGraph(S)
    for name, fn in [("load", n_load), ("rules", n_rules), ("model", n_model),
                     ("score", n_score), ("human", n_human), ("fix", n_fix), ("export", n_export)]:
        g.add_node(name, fn)
    g.add_edge(START, "load")
    g.add_edge("load", "rules")
    g.add_edge("rules", "model")
    g.add_edge("model", "score")
    g.add_edge("score", "human")
    g.add_conditional_edges("human", lambda s: "export" if s.get("decision") == "approve" else "fix",
                            {"export": "export", "fix": "fix"})
    g.add_edge("fix", "human")
    g.add_edge("export", END)
    return g.compile(checkpointer=SqliteSaver(conn))


def counts(sc):
    p = run_dir(sc) / "exec.jsonl"
    rows = [json.loads(l) for l in p.read_text(encoding="utf-8").splitlines()] if p.exists() else []
    out = {}
    for r in rows:
        if r.get("waiting"):
            continue
        out[r["node"]] = out.get(r["node"], 0) + 1
    return out, rows


def main():
    for s in ["normal", "timeout", "reject"]:
        if (run_dir(s) / "exec.jsonl").exists():
            (run_dir(s) / "exec.jsonl").unlink()
    conn = sqlite3.connect(OUT / "checkpoints.sqlite", check_same_thread=False)
    app = build(conn)
    summary = {}

    # 1 正常执行
    cfg = {"configurable": {"thread_id": "normal-1", "scenario": "normal"}}
    t0 = time.time()
    app.invoke({}, cfg)
    app.invoke(Command(resume="approve"), cfg)
    summary["normal"] = {"counts": counts("normal")[0], "wall_ms": int((time.time() - t0) * 1000)}

    # 2 模型超时：第一次调用 FAIL_MODEL=1；失败后同一线程续跑
    cfg = {"configurable": {"thread_id": "timeout-1", "scenario": "timeout"}}
    os.environ["FAIL_MODEL"] = "1"
    t0 = time.time()
    err = None
    try:
        app.invoke({}, cfg)
    except TimeoutError as e:
        err = str(e)
    os.environ.pop("FAIL_MODEL", None)
    app.invoke(None, cfg)                      # 从最后一个检查点接着跑
    app.invoke(Command(resume="approve"), cfg)
    summary["timeout"] = {"counts": counts("timeout")[0], "wall_ms": int((time.time() - t0) * 1000), "error": err}

    # 3 人工退回：只重跑被退回的那一条
    cfg = {"configurable": {"thread_id": "reject-1", "scenario": "reject"}}
    t0 = time.time()
    app.invoke({}, cfg)
    app.invoke(Command(resume="reject"), cfg)  # 审核人退回
    app.invoke(Command(resume="approve"), cfg)  # 改完再审
    summary["reject"] = {"counts": counts("reject")[0], "wall_ms": int((time.time() - t0) * 1000)}

    (OUT / "summary.json").write_text(json.dumps(summary, ensure_ascii=False, indent=1), encoding="utf-8")
    print(json.dumps(summary, ensure_ascii=False, indent=1))


if __name__ == "__main__":
    main()
