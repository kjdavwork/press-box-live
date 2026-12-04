# Downloads small player headshots and country flags from ESPN into assets.json as base64 PNGs.
# Artifacts can't load external images, so the mockup embeds them; the real app uses ESPN's URLs.
# Usage: python3 -I fetch_assets.py   (reads players from data.json)
import json, base64, pathlib, urllib.request, concurrent.futures as cf
here = pathlib.Path(__file__).parent
d = json.load(open(here / "data.json"))
C = "https://a.espncdn.com/combiner/i?img="
def get(u, min_bytes=0):
    try:
        with urllib.request.urlopen(u, timeout=30) as r:
            b = r.read()
            if r.status == 200 and b[:8] == b"\x89PNG\r\n\x1a\n" and len(b) > min_bytes: return base64.b64encode(b).decode()
    except Exception: pass
    return None
# Tiny headshot files are ESPN's blank placeholder; flags are legitimately small (Japan's is 467 bytes).
def head(p): return p["id"], get(f"{C}/i/headshots/golf/players/full/{p['id']}.png&w=88&h=64&scale=crop&cquality=40", min_bytes=600)
def flag(code): return code, get(f"{C}/i/teamlogos/countries/500/{code}.png&w=36&h=36")
def webp(b64):
    # ESPN's 88x64 PNGs are ~10KB each; WebP keeps the transparency at about a third of the size.
    try:
        import io
        from PIL import Image
        buf = io.BytesIO()
        Image.open(io.BytesIO(base64.b64decode(b64))).save(buf, "WEBP", quality=72, method=6)
        return "webp", base64.b64encode(buf.getvalue()).decode()
    except Exception:
        return "png", b64
with cf.ThreadPoolExecutor(8) as ex:
    heads = {k: v for k, v in ex.map(head, d["players"]) if v}
    flags = {k: v for k, v in ex.map(flag, sorted({p["flag"] for p in d["players"] if p["flag"]})) if v}
heads = {k: "data:image/%s;base64,%s" % webp(v) for k, v in heads.items()}
flags = {k: "data:image/png;base64," + v for k, v in flags.items()}
json.dump(dict(heads=heads, flags=flags), open(here / "assets.json", "w"))
print(len(heads), "of", len(d["players"]), "headshots,", len(flags), "flags,",
      round(sum(len(v) for v in heads.values()) / 1024), "KB of headshots")
