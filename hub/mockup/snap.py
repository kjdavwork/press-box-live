# Captures one day across every sport from ESPN into data.json (+ team logos into assets.json) for the
# all-sports front page mockup. Usage: python3 -I snap.py [YYYYMMDD]   (default 20261024, a Saturday with
# college football, NBA, NHL, the World Series, eight soccer leagues and a PGA Tour round; no NFL).
#
# Per game: start time, final status, both teams (abbreviation, name, logo, color, rank), the score by period
# and the final score, so the mockup can estimate the score at any moment of the day. For golf: the event's
# leaderboard by round. For a sport with no games that day: its next day with games.
import base64, io, json, sys, pathlib, urllib.request, concurrent.futures as cf
here = pathlib.Path(__file__).parent
B = "https://site.api.espn.com/apis/site/v2/sports"
DAY = sys.argv[1] if len(sys.argv) > 1 else "20261024"

# The apps in this repo and the ESPN feeds behind them.
SPORTS = [
    dict(key="nfl", app="Gridiron Live", sport="NFL", path="football/nfl", periods=4, minutes=195),
    dict(key="ncaaf", app="NCAAF Live", sport="College Football", path="football/college-football", extra="&groups=80&limit=300", periods=4, minutes=210),
    dict(key="nba", app="Hardwood Live", sport="NBA", path="basketball/nba", periods=4, minutes=140),
    dict(key="nhl", app="NHL Live", sport="NHL", path="hockey/nhl", periods=3, minutes=150),
    dict(key="mlb", app="Diamond Live", sport="MLB", path="baseball/mlb", periods=9, minutes=170),
    dict(key="soccer", app="Pitch Live", sport="Soccer", leagues=[("usa.1", "MLS"), ("eng.1", "Premier League"), ("esp.1", "LaLiga"), ("ger.1", "Bundesliga"),
         ("ita.1", "Serie A"), ("fra.1", "Ligue 1"), ("mex.1", "Liga MX"), ("usa.nwsl", "NWSL")], periods=2, minutes=110),
    dict(key="golf", app="Fairway Live", sport="Golf", path="golf/pga"),
]

def get(u):
    with urllib.request.urlopen(u, timeout=40) as r: return json.load(r)

def team(x):
    t = x.get("team") or {}
    rank = (x.get("curatedRank") or {}).get("current")
    return dict(id=str(t.get("id")), abbr=t.get("abbreviation"), name=t.get("shortDisplayName") or t.get("name") or t.get("displayName"),
                full=t.get("displayName"), logo=t.get("logo"), color=t.get("color"), rank=rank if rank and rank <= 25 else None,
                score=int(float(x.get("score") or 0)) if x.get("score") not in (None, "") else None,
                periods=[int(float(l.get("value") or 0)) for l in x.get("linescores", [])], winner=bool(x.get("winner")))

def games(path, extra="", league=None, day=DAY):
    d = get(f"{B}/{path}/scoreboard?dates={day}{extra}")
    out = []
    for e in d.get("events", []):
        c = e["competitions"][0]
        h = next(x for x in c["competitors"] if x.get("homeAway") == "home")
        a = next(x for x in c["competitors"] if x.get("homeAway") == "away")
        st = c["status"]["type"]
        # Soccer: goals with their minute (the score by period isn't there).
        goals = []
        for dt_ in c.get("details", []) or []:
            if dt_.get("scoringPlay") and not dt_.get("shootout"):
                mins = str((dt_.get("clock") or {}).get("displayValue") or "0").replace("'", "")
                base = sum(int(p) for p in mins.split("+") if p.strip().isdigit())
                goals.append([base, str((dt_.get("team") or {}).get("id"))])
        out.append(dict(id=e["id"], start=e["date"], status=st["name"], state=st["state"], detail=st.get("shortDetail"), goals=goals,
                        period=c["status"].get("period"), league=league, note=(c.get("notes") or [{}])[0].get("headline") if c.get("notes") else None,
                        away=team(a), home=team(h)))
    return out

def next_day(sp):
    # First day after DAY with games, up to two weeks out.
    import datetime as dt
    d0 = dt.date(int(DAY[:4]), int(DAY[4:6]), int(DAY[6:]))
    for i in range(1, 15):
        day = (d0 + dt.timedelta(days=i)).strftime("%Y%m%d")
        g = games(sp["path"], sp.get("extra", ""), day=day)
        if g: return dict(day=day, count=len(g), first=min(x["start"] for x in g))
    return None

def golf():
    sb = get(f"{B}/golf/pga/scoreboard?dates={DAY}")
    ev = sb["events"][0]
    lb = get(f"{B}/golf/leaderboard?league=pga&event={ev['id']}")["events"][0]
    comp = lb["competitions"][0]
    # Hole-by-hole strokes come from the scoreboard by the event's start day; pars from the course card.
    sbe = next(e for e in get(f"{B}/golf/pga/scoreboard?dates={str(lb.get('date'))[:10].replace('-', '')}")["events"] if e["id"] == ev["id"])
    holes = {}
    for x in sbe["competitions"][0]["competitors"]:
        holes[x["id"]] = {r["period"]: [[h["period"], int(h["value"])] for h in r.get("linescores", []) if h.get("value")] for r in x.get("linescores", []) if r.get("period") in (1, 2, 3, 4)}
    course = next((c for c in lb.get("courses", []) if c.get("host")), (lb.get("courses") or [{}])[0])
    pars = {h["number"]: h["shotsToPar"] for h in course.get("holes", [])}
    players = []
    for x in comp["competitors"]:
        a = x.get("athlete") or {}
        rounds = [l.get("displayValue") for l in x.get("linescores", []) if l.get("period") in (1, 2, 3, 4)]
        tees = [l.get("teeTime") for l in x.get("linescores", []) if l.get("period") in (1, 2, 3, 4)]
        players.append(dict(id=x["id"], name=a.get("displayName"), short=a.get("shortName") or a.get("displayName"),
                            country=(a.get("flag") or {}).get("alt"), rounds=rounds, tees=tees, status=((x.get("status") or {}).get("type") or {}).get("shortDetail"),
                            holes=holes.get(x["id"], {})))
    return dict(id=ev["id"], name=ev["name"], start=ev.get("date"), end=ev.get("endDate"), pars=pars, players=players)

data = dict(day=DAY, sports=[])
for sp in SPORTS:
    entry = {k: v for k, v in sp.items() if k not in ("path", "extra", "leagues")}
    if sp["key"] == "golf":
        entry["golf"] = golf()
    elif sp.get("leagues"):
        with cf.ThreadPoolExecutor(8) as ex:
            entry["games"] = [g for lst in ex.map(lambda l: games(f"soccer/{l[0]}", league=l[1]), sp["leagues"]) for g in lst]
    else:
        entry["games"] = games(sp["path"], sp.get("extra", ""))
        if not entry["games"]: entry["next"] = next_day(sp)
    data["sports"].append(entry)
    print(sp["sport"], "|", len(entry.get("games", [])) if "games" in entry else entry["golf"]["name"], "| next:", entry.get("next"))

json.dump(data, open(here / "data.json", "w"), separators=(",", ":"))
print("data.json", round((here / "data.json").stat().st_size / 1024), "KB")

# Team logos as small WebP data URIs (Artifacts can't load external images).
C = "https://a.espncdn.com/combiner/i?img="
def fetch(u):
    try:
        with urllib.request.urlopen(u, timeout=30) as r:
            b = r.read()
            return b if r.status == 200 and b[:8] == b"\x89PNG\r\n\x1a\n" else None
    except Exception: return None
def webp(b):
    try:
        from PIL import Image
        buf = io.BytesIO(); Image.open(io.BytesIO(b)).save(buf, "WEBP", quality=80, method=6)
        return "data:image/webp;base64," + base64.b64encode(buf.getvalue()).decode()
    except Exception:
        return "data:image/png;base64," + base64.b64encode(b).decode()
logos = {}
for s in data["sports"]:
    for g in s.get("games", []):
        for side in (g["away"], g["home"]):
            if side["logo"]: logos[side["logo"]] = None
def one(u):
    path = u.split("espncdn.com", 1)[-1]
    b = fetch(f"{C}{path}&w=64&h=64")
    return u, webp(b) if b else None
with cf.ThreadPoolExecutor(12) as ex:
    logos = {u: v for u, v in ex.map(one, list(logos)) if v}
json.dump(dict(logos=logos), open(here / "assets.json", "w"), separators=(",", ":"))
print(len(logos), "logos,", round((here / "assets.json").stat().st_size / 1024), "KB")
