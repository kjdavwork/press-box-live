# Captures one MLB day from ESPN into data.json (+ team logos and player headshots into assets.json) for the
# Diamond Live mockup. Usage: python3 -I snap.py [YYYYMMDD]   (default 20260920, a full Sunday slate)
#
# Per game: teams, probables, decisions, odds, venue, every play (pitch by pitch, with real wallclock times,
# runners, count, outs, pitch type/speed/location, hit location), win probability by play, and the final box score.
# Also: division membership (standings ?level=3) and all 30 teams' regular-season results, so the mockup can work
# out the standings and My Team as of any moment in the replay. Images are data URIs (Artifacts can't load
# external images); the real app uses ESPN's URLs.
import base64, io, json, sys, pathlib, urllib.request, concurrent.futures as cf
here = pathlib.Path(__file__).parent
B = "https://site.api.espn.com/apis/site/v2/sports/baseball/mlb"
DAY = sys.argv[1] if len(sys.argv) > 1 else "20260920"

def get(u):
    with urllib.request.urlopen(u, timeout=40) as r: return json.load(r)

sb = get(f"{B}/scoreboard?dates={DAY}&limit=100")
st = get("https://site.api.espn.com/apis/v2/sports/baseball/mlb/standings?level=3")

teams, divisions = {}, []
for lg in st["children"]:
    for dv in lg.get("children", []):
        ids = [e["team"]["id"] for e in dv["standings"]["entries"]]
        divisions.append(dict(name=dv["name"].replace("American League", "AL").replace("National League", "NL"), league=lg["abbreviation"] if "abbreviation" in lg else lg["name"][:1] + "L", teams=ids))
        for e in dv["standings"]["entries"]:
            t = e["team"]
            teams[t["id"]] = dict(id=t["id"], abbr=t["abbreviation"], name=t["displayName"], short=t.get("shortDisplayName") or t["name"],
                                  location=t.get("location"), division=divisions[-1]["name"], league=divisions[-1]["league"])

for e in sb["events"]:
    for x in e["competitions"][0]["competitors"]:
        t = x["team"]
        teams[t["id"]].update(color=t.get("color"), alt=t.get("alternateColor"), logo=t.get("logo"), logoDark=t.get("logoDark"))

def sched(tid):
    out = []
    for e in get(f"{B}/teams/{tid}/schedule?season=2026&seasontype=2").get("events", []):
        c = e["competitions"][0]
        me = next(x for x in c["competitors"] if x["team"]["id"] == tid)
        op = next(x for x in c["competitors"] if x["team"]["id"] != tid)
        fin = c["status"]["type"]["name"] == "STATUS_FINAL"
        sc = lambda x: int(float((x.get("score") or {}).get("value") or 0))
        out.append(dict(id=e["id"], date=e["date"], opp=op["team"]["id"], home=me.get("homeAway") == "home",
                        final=fin, rf=sc(me) if fin else None, ra=sc(op) if fin else None))
    return tid, out
with cf.ThreadPoolExecutor(8) as ex:
    schedules = dict(ex.map(sched, list(teams)))
# Team colors/logos for teams not playing today come from their own team record.
for tid, t in teams.items():
    if "logo" not in t:
        tt = get(f"{B}/teams/{tid}")["team"]
        logos = tt.get("logos") or []
        t.update(color=tt.get("color"), alt=tt.get("alternateColor"),
                 logo=next((l["href"] for l in logos if "dark" not in l.get("rel", [])), None),
                 logoDark=next((l["href"] for l in logos if "dark" in l.get("rel", [])), None))

def ath(a): return dict(name=a.get("displayName"), short=a.get("shortName"), pos=(a.get("position") or {}).get("abbreviation") if isinstance(a.get("position"), dict) else a.get("position"), jersey=a.get("jersey"))

def game(e):
    c = e["competitions"][0]
    s = get(f"{B}/summary?event={e['id']}")
    athletes = {}
    box = {}
    for bt in s["boxscore"].get("players", []):
        tid = bt["team"]["id"]; box[tid] = {}
        for g in bt["statistics"]:
            rows = []
            for a in g.get("athletes", []):
                athletes[a["athlete"]["id"]] = ath(a["athlete"]) | {"pos": (a.get("position") or {}).get("abbreviation")}
                rows.append(dict(id=a["athlete"]["id"], starter=a.get("starter"), order=a.get("batOrder"), sub=bool(a.get("substitution")), stats=a.get("stats", []), note=(a.get("notes") or [{}])[0].get("text") if a.get("notes") else None))
            box[tid][g.get("type")] = dict(labels=g.get("labels"), rows=rows, totals=g.get("totals"))
    side = {}
    for x in c["competitors"]:
        pr = (x.get("probables") or [{}])[0]
        pa = pr.get("athlete") or {}
        if pa.get("id"): athletes.setdefault(pa["id"], ath(pa))
        side[x["homeAway"]] = dict(id=x["team"]["id"], record=next((r["summary"] for r in x.get("records", []) if r.get("type") == "total"), None),
                                   probable=dict(id=pa.get("id"), stats={k["abbreviation"]: k["displayValue"] for k in pr.get("statistics", [])}) if pa.get("id") else None)
    dec = {}
    for fa in c["status"].get("featuredAthletes", []) or []:
        a = fa["athlete"]; athletes.setdefault(a["id"], ath(a))
        dec[fa["name"]] = dict(id=a["id"], stats={k["abbreviation"]: k["displayValue"] for k in fa.get("statistics", [])})
    plays = []
    for p in s.get("plays", []):
        pc, rc = p.get("pitchCount") or {}, p.get("resultCount") or {}
        part = {x["type"]: x["athlete"]["id"] for x in p.get("participants", [])}
        q = dict(t=p.get("wallclock"), h=(p.get("period") or {}).get("type", "")[:1], i=(p.get("period") or {}).get("number"),
                 k=(p.get("type") or {}).get("type"), x=p.get("text"), o=p.get("outs"), b=rc.get("balls"), s=rc.get("strikes"),
                 a=p.get("awayScore"), hs=p.get("homeScore"), sc=p.get("scoringPlay") or None, sv=p.get("scoreValue") or None,
                 pi=part.get("pitcher"), ba=part.get("batter"), r1=part.get("onFirst"), r2=part.get("onSecond"), r3=part.get("onThird"),
                 st=p.get("summaryType"), ab=p.get("atBatId"), id=p.get("id"))
        if p.get("pitchType"): q.update(pt=p["pitchType"].get("abbreviation"), ptn=p["pitchType"].get("text"), mph=p.get("pitchVelocity"))
        if p.get("pitchCoordinate"): q.update(px=p["pitchCoordinate"]["x"], py=p["pitchCoordinate"]["y"])
        if p.get("hitCoordinate"): q.update(hx=p["hitCoordinate"]["x"], hy=p["hitCoordinate"]["y"], tr=p.get("trajectory"))
        plays.append({k: v for k, v in q.items() if v is not None})
    wp = {w["playId"]: w["homeWinPercentage"] for w in s.get("winprobability", [])}
    pk = (s.get("pickcenter") or [{}])[0]
    ml = lambda side_: ((pk.get(side_ + "TeamOdds") or {}).get("moneyLine"))
    gi = s.get("gameInfo") or {}
    venue = gi.get("venue") or {}
    return dict(id=e["id"], start=e["date"], away=side["away"], home=side["home"], decisions=dec,
                venue=venue.get("fullName"), city=", ".join(filter(None, [(venue.get("address") or {}).get("city"), (venue.get("address") or {}).get("state")])),
                attendance=gi.get("attendance"), weather=(gi.get("weather") or {}).get("displayValue") if isinstance(gi.get("weather"), dict) else None,
                tv=[b.get("media", {}).get("shortName") for b in c.get("broadcasts", []) for _ in [0]] if False else [n for b in c.get("broadcasts", []) for n in b.get("names", [])],
                odds=dict(provider=(pk.get("provider") or {}).get("name"), details=pk.get("details"), ou=pk.get("overUnder"), awayML=ml("away"), homeML=ml("home")) if pk else None,
                plays=plays, wp=wp, box=box, athletes=athletes)

with cf.ThreadPoolExecutor(5) as ex:
    games = list(ex.map(game, sb["events"]))
games.sort(key=lambda g: g["start"])
data = dict(day=DAY, teams=teams, divisions=divisions, schedules=schedules, games=games)
json.dump(data, open(here / "data.json", "w"), separators=(",", ":"))
print(len(games), "games |", sum(len(g["plays"]) for g in games), "plays |", len(teams), "teams |",
      round((here / "data.json").stat().st_size / 1024), "KB")

# Images: team logos (light and dark) as PNG, headshots as small WebP.
C = "https://a.espncdn.com/combiner/i?img="
def fetch(u, min_bytes=0):
    try:
        with urllib.request.urlopen(u, timeout=30) as r:
            b = r.read()
            return b if r.status == 200 and b[:8] == b"\x89PNG\r\n\x1a\n" and len(b) > min_bytes else None
    except Exception: return None
def webp(b, q=60):
    try:
        from PIL import Image
        buf = io.BytesIO(); Image.open(io.BytesIO(b)).save(buf, "WEBP", quality=q, method=6)
        return "data:image/webp;base64," + base64.b64encode(buf.getvalue()).decode()
    except Exception:
        return "data:image/png;base64," + base64.b64encode(b).decode()
def logo(t):
    out = {}
    for key in ("logo", "logoDark"):
        u = t.get(key)
        if not u: continue
        path = u.split("espncdn.com", 1)[-1]
        b = fetch(f"{C}{path}&w=96&h=96")
        if b: out[key] = webp(b, 80)
    return t["id"], out
pids = sorted({pid for g in games for pid in g["athletes"]})
with cf.ThreadPoolExecutor(10) as ex:
    logos = dict(ex.map(logo, teams.values()))
    heads = {k: webp(v) for k, v in zip(pids, ex.map(lambda i: fetch(f"{C}/i/headshots/mlb/players/full/{i}.png&w=72&h=54&scale=crop&cquality=40", 900), pids)) if v}
json.dump(dict(logos=logos, heads=heads), open(here / "assets.json", "w"), separators=(",", ":"))
print(len(logos), "teams' logos,", len(heads), "of", len(pids), "headshots,", round((here / "assets.json").stat().st_size / 1024), "KB")
