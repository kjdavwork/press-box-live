# Downloads every team's ESPN logo (light + dark variants, 96px) into logos.json as base64 PNGs.
# Usage: python3 -I fetch_logos.py   (reads team ids from data.json)
import json, base64, pathlib, urllib.request, concurrent.futures as cf
here = pathlib.Path(__file__).parent
d = json.load(open(here / "data.json"))
ids = sorted({g[s]["id"] for g in d["games"] for s in ("home", "away")} | {r["id"] for p in d["polls"].values() for r in p})
def get(tid, variant):
    u = f"https://a.espncdn.com/combiner/i?img=/i/teamlogos/ncaa/{variant}/{tid}.png&h=96&w=96"
    try:
        with urllib.request.urlopen(u, timeout=30) as r:
            b = r.read()
            if r.status == 200 and b[:8] == b"\x89PNG\r\n\x1a\n": return base64.b64encode(b).decode()
    except Exception: pass
    return None
def one(tid): return tid, get(tid, "500"), get(tid, "500-dark")
out, miss = {}, []
with cf.ThreadPoolExecutor(8) as ex:
    for tid, lt, dk in ex.map(one, ids):
        if lt: out[tid] = {"light": lt, "dark": dk if dk and dk != lt else None}
        else: miss.append(tid)
json.dump(out, open(here / "logos.json", "w"))
print(len(out), "logos,", sum(1 for v in out.values() if v["dark"]), "with dark variant; missing:", miss)
