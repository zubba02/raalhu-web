#!/usr/bin/env python3
"""Rebuild data/index.js (the atoll list) from the folders in data/.

Several PCs publish atolls to this repository, so the list is always made
from what is actually there rather than written by one pipeline.
    python3 tools/build_index.py
"""
import datetime as dt
import json
import re
from pathlib import Path

DATA = Path(__file__).resolve().parent.parent / "data"
DATE = re.compile(r"^\d{8}$")


def read_js(p):
    s = p.read_text()
    return json.loads(s[s.index("]=") + 2:].strip().rstrip(";"))


def main():
    meta = DATA / "_meta"
    order = json.loads((meta / "order.json").read_text()) if (meta / "order.json").exists() else []
    names = json.loads((meta / "names.json").read_text()) if (meta / "names.json").exists() else {}
    atolls = {}
    for d in sorted(p for p in DATA.iterdir() if p.is_dir()):
        if d.name.startswith("_") or d.name == "storm" or not (d / "grid.js").exists():
            continue
        dates = sorted(x.name for x in d.iterdir() if x.is_dir() and DATE.match(x.name) and (x / "meta.js").exists())
        if not dates:
            continue
        try:
            nm = read_js(d / "grid.js").get("name", d.name)
        except Exception:  # noqa: BLE001
            nm = d.name
        atolls[d.name] = {"name": names.get(d.name, nm), "dates": dates}
    keys = [k for k in order if k in atolls] + sorted(k for k in atolls if k not in order)
    idx = {"updated": dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"), "atolls": {k: atolls[k] for k in keys}}
    (DATA / "index.js").write_text('(window.RAALHU_DATA=window.RAALHU_DATA||{})["index"]=' + json.dumps(idx, separators=(",", ":")) + ";\n")
    print(f"index.js: {len(keys)} atolls")


if __name__ == "__main__":
    main()
