# Captures team match-play events (Presidents Cup, Ryder Cup) from ESPN for the cup mockup.
# Usage: python3 -I cup_snap.py   (writes cup_data.json and cup_assets.json next to this file)
# ESPN's golf leaderboard for a match-play event: competitions[0] is the overall cup score ("USA beats INTL 17-13");
# competitions[1..] are sessions, each a list of matches. Each match has two sides (`roster` for pairs, `athlete` for
# singles) and, per side, one value per hole played: 1 = won the hole, 0 with draw = halved, 0 without = lost.
# Images are embedded as data URIs (Artifacts can't load external images); the real app uses ESPN's URLs.
import base64, io, json, pathlib, urllib.request, concurrent.futures as cf
here = pathlib.Path(__file__).parent
G = "https://site.api.espn.com/apis/site/v2/sports/golf"
EVENTS = ["401734110", "401824815"]  # 2025 Ryder Cup (Bethpage Black), 2026 Presidents Cup (Medinah No. 3)

def get(u):
    with urllib.request.urlopen(u, timeout=30) as r: return json.load(r)

def code(href):
    return href.rsplit("/", 1)[-1].removesuffix(".png") if href else None

def player(a):
    return dict(id=a["id"], name=a.get("displayName"), last=a.get("lastName") or a.get("displayName"),
                flag=code((a.get("flag") or {}).get("href")), country=(a.get("flag") or {}).get("alt"))

def side(x):
    players = [player(r["athlete"]) for r in x["roster"]] if "roster" in x else [player(x["athlete"])]
    holes = [(1 if l.get("value") else 0, bool(l.get("draw"))) for l in (x.get("linescores") or [{}])[0].get("linescores", [])]
    sc = x.get("score") or {}
    return dict(team=x["team"]["abbreviation"], players=players, holes=holes, result=sc.get("displayValue") or "",
                winner=bool(sc.get("winner")), draw=bool(sc.get("draw")), tee=(x.get("status") or {}).get("teeTime"))

def snap(eid):
    e = get(f"{G}/leaderboard?league=pga&event={eid}")["events"][0]
    cs = e["competitions"]
    sessions, teams = [], {}
    for sess in cs[1:]:
        matches = []
        for m in sess:
            a, b = (side(x) for x in m["competitors"])
            for x in m["competitors"]:
                t = x["team"]
                teams.setdefault(t["abbreviation"], dict(abbr=t["abbreviation"], name=t.get("displayName"),
                                                         logo=next((l["href"] for l in t.get("logos", []) if "dark" not in l.get("rel", [])), None)))
            # Always store sides in the event's team order (ESPN's home/away flips by match).
            matches.append(dict(id=m["id"], tee=a["tee"] or m.get("date"), sides=[a, b]))
        sessions.append(dict(name=sess[0]["description"], format=sess[0]["type"]["text"], start=sess[0].get("date"), matches=matches))
    order = list(teams)
    for s in sessions:
        for m in s["matches"]:
            m["sides"].sort(key=lambda sd: order.index(sd["team"]))
            # Per hole, from the first team's side: "a" won, "b" won, "=" halved.
            ha, hb = m["sides"][0]["holes"], m["sides"][1]["holes"]
            m["holes"] = "".join("a" if x[0] else "b" if y[0] else "=" for x, y in zip(ha, hb))
            m["result"] = next((sd["result"] for sd in m["sides"] if sd["result"]), "")
            m["winner"] = next((sd["team"] for sd in m["sides"] if sd["winner"]), None)
            m["halved"] = all(sd["draw"] for sd in m["sides"])
            for sd in m["sides"]:
                for k in ("holes", "result", "winner", "draw", "tee"): sd.pop(k, None)
    c = next((c for c in e.get("courses", []) if c.get("host")), (e.get("courses") or [{}])[0])
    addr = c.get("address") or {}
    return dict(id=e["id"], name=e["name"], start=e.get("date"), end=e.get("endDate"), overall=cs[0][0].get("score"),
                teams=[teams[k] for k in order], sessions=sessions,
                course=dict(name=c.get("name"), city=addr.get("city"), state=addr.get("state"), par=c.get("shotsToPar"),
                            yards=c.get("totalYards"), holes=[dict(n=h["number"], par=h["shotsToPar"], yds=h.get("totalYards")) for h in c.get("holes", [])]))

events = [snap(e) for e in EVENTS]
json.dump(dict(events=events), open(here / "cup_data.json", "w"))
for ev in events:
    n = sum(len(s["matches"]) for s in ev["sessions"])
    print(ev["name"], "|", ev["overall"], "|", len(ev["sessions"]), "sessions,", n, "matches |", ev["course"]["name"])

# Images: headshots (WebP when Pillow is available), player flags, team logos.
C = "https://a.espncdn.com/combiner/i?img="
def fetch(u, min_bytes=0):
    try:
        with urllib.request.urlopen(u, timeout=30) as r:
            b = r.read()
            if r.status == 200 and b[:8] == b"\x89PNG\r\n\x1a\n" and len(b) > min_bytes: return b
    except Exception: pass
    return None
def webp(b):
    try:
        from PIL import Image
        buf = io.BytesIO(); Image.open(io.BytesIO(b)).save(buf, "WEBP", quality=72, method=6)
        return "data:image/webp;base64," + base64.b64encode(buf.getvalue()).decode()
    except Exception:
        return "data:image/png;base64," + base64.b64encode(b).decode()
png = lambda b: "data:image/png;base64," + base64.b64encode(b).decode()
pids = sorted({p["id"] for ev in events for s in ev["sessions"] for m in s["matches"] for sd in m["sides"] for p in sd["players"]})
flags = sorted({p["flag"] for ev in events for s in ev["sessions"] for m in s["matches"] for sd in m["sides"] for p in sd["players"] if p["flag"]})
logos = {t["abbr"]: t["logo"] for ev in events for t in ev["teams"] if t["logo"]}
with cf.ThreadPoolExecutor(8) as ex:
    heads = {k: webp(v) for k, v in zip(pids, ex.map(lambda i: fetch(f"{C}/i/headshots/golf/players/full/{i}.png&w=88&h=64&scale=crop&cquality=40", 600), pids)) if v}
    fl = {k: png(v) for k, v in zip(flags, ex.map(lambda c: fetch(f"{C}/i/teamlogos/countries/500/{c}.png&w=36&h=36"), flags)) if v}
    lg = {k: png(v) for k, v in zip(logos, ex.map(lambda u: fetch(u.split("&w=")[0] + "&w=96&h=96"), logos.values())) if v}
json.dump(dict(heads=heads, flags=fl, logos=lg), open(here / "cup_assets.json", "w"))
print(len(heads), "of", len(pids), "headshots,", len(fl), "flags,", len(lg), "team logos")
