# Captures soccer data from ESPN into data.json and team crests into logos.json, for the restyle mockup.
# Usage (from soccer/): python3 -I mockup/snap.py
# The same ESPN endpoints the app reads through its nginx: scoreboard per league and day, summary per match,
# apis/v2 standings, teams/<id>/schedule (results) and ?fixture=true (fixtures). Crests from a.espncdn.com.
import json, pathlib, datetime, urllib.request, base64, concurrent.futures as cf
here = pathlib.Path(__file__).parent
B = "https://site.api.espn.com/apis/site/v2/sports/soccer"
V2 = "https://site.api.espn.com/apis/v2/sports/soccer"
LEAGUES = [("usa.1", "MLS"), ("eng.1", "Premier League"), ("esp.1", "LaLiga"), ("ger.1", "Bundesliga"),
           ("ita.1", "Serie A"), ("fra.1", "Ligue 1"), ("mex.1", "Liga MX"), ("usa.nwsl", "NWSL")]
DAYS = [(datetime.date(2026, 11, 24) + datetime.timedelta(days=i)).strftime("%Y%m%d") for i in range(9)]  # Tue 11/24 .. Wed 12/02
DETAIL_LEAGUE, DETAIL_DAYS = "eng.1", {"20261128", "20261129", "20261201", "20261202"}

def get(u):
    req = urllib.request.Request(u, headers={"User-Agent": "Mozilla/5.0"})
    with urllib.request.urlopen(req, timeout=30) as r: return json.load(r)
def raw(u):
    req = urllib.request.Request(u, headers={"User-Agent": "Mozilla/5.0"})
    with urllib.request.urlopen(req, timeout=30) as r: return r.read()

def card(e, slug):
    c = e["competitions"][0]; st = e["status"]
    side = {}
    for x in c["competitors"]:
        t = x["team"]
        side[x["homeAway"]] = dict(id=t["id"], abbr=t.get("abbreviation"), name=t.get("displayName"), short=t.get("shortDisplayName"),
                                   color=t.get("color") or "555555", score=x.get("score"), so=x.get("shootoutScore"),
                                   form=x.get("form"), rec=next((r.get("summary") for r in x.get("records", []) if r.get("type") == "total"), None))
    det = [dict(goal=bool(d.get("scoringPlay")), og=bool(d.get("ownGoal")), pen=bool(d.get("penaltyKick")), so=bool(d.get("shootout")),
                red=bool(d.get("redCard")), yellow=bool(d.get("yellowCard")), clock=(d.get("clock") or {}).get("displayValue"),
                team=(d.get("team") or {}).get("id"), who=[(a.get("shortName") or a.get("displayName")) for a in d.get("athletesInvolved", [])])
           for d in c.get("details", [])]
    v = c.get("venue") or {}
    return dict(id=e["id"], slug=slug, date=e["date"], status=dict(name=st["type"]["name"], state=st["type"]["state"], completed=st["type"].get("completed"),
                desc=st["type"].get("description"), short=st["type"].get("shortDetail"), clock=st.get("displayClock"), period=st.get("period")),
                venue=v.get("fullName"), city=(v.get("address") or {}).get("city"), tv=[n for b in c.get("broadcasts", []) for n in b.get("names", [])],
                home=side.get("home"), away=side.get("away"), details=det)

def season_label(s):
    try:
        a = datetime.datetime.fromisoformat(s["startDate"].replace("Z", "+00:00")); b = datetime.datetime.fromisoformat(s["endDate"].replace("Z", "+00:00")) - datetime.timedelta(days=1)
        return f"{a.year}–{str(b.year)[-2:]}" if b.year > a.year else str(a.year)
    except Exception: return str((s or {}).get("year", ""))

def board(args):
    slug, d = args
    try: j = get(f"{B}/{slug}/scoreboard?dates={d}")
    except Exception: return slug, d, [], None
    return slug, d, [card(e, slug) for e in j.get("events", []) if e.get("competitions")], ((j.get("leagues") or [{}])[0]).get("season")

with cf.ThreadPoolExecutor(8) as ex:
    boards = list(ex.map(board, [(s, d) for s, _ in LEAGUES for d in DAYS]))
matches, seasons = {}, {}
for slug, d, ms, season in boards:
    for m in ms: matches[m["id"]] = m
    if season and slug not in seasons: seasons[slug] = season_label(season)

def table(slug):
    j = get(f"{V2}/{slug}/standings")
    groups = j.get("children") or [j]
    out = []
    for g in groups:
        rows = []
        for en in (g.get("standings") or {}).get("entries", []):
            t = en.get("team", {}); st = {s.get("name") or s.get("type"): s.get("displayValue") for s in en.get("stats", [])}
            note = en.get("note")
            rows.append(dict(id=t.get("id"), name=t.get("displayName"), short=t.get("shortDisplayName"), abbr=t.get("abbreviation"),
                             logo=(t.get("logos") or [{}])[0].get("href"), rank=st.get("rank"), p=st.get("gamesPlayed"), w=st.get("wins"), d=st.get("ties"),
                             l=st.get("losses"), gf=st.get("pointsFor"), ga=st.get("pointsAgainst"), gd=st.get("pointDifferential"), pts=st.get("points"),
                             note=dict(text=note.get("description"), color=note.get("color")) if note else None))
        rows.sort(key=lambda r: int(r["rank"] or 99))
        out.append(dict(name=g.get("name") if len(groups) > 1 else "", rows=rows))
    return slug, out
with cf.ThreadPoolExecutor(8) as ex:
    tables = dict(ex.map(table, [s for s, _ in LEAGUES]))

teams = {}
for slug, gs in tables.items():
    for g in gs:
        for r in g["rows"]: teams.setdefault(r["id"], dict(id=r["id"], name=r["name"], short=r["short"], abbr=r["abbr"], logo=r["logo"], leagues=[]))["leagues"].append(slug)
for m in matches.values():
    for k in ("home", "away"):
        t = m[k]; tt = teams.setdefault(t["id"], dict(id=t["id"], name=t["name"], short=t["short"], abbr=t["abbr"], logo=None, leagues=[m["slug"]]))
        tt["color"] = t["color"]

def sched(args):
    slug, tid = args
    ev = []
    for q in ("", "?fixture=true"):
        try: ev += get(f"{B}/{slug}/teams/{tid}/schedule{q}").get("events", [])
        except Exception: pass
    out = {}
    for e in ev:
        c = (e.get("competitions") or [{}])[0]; cs = c.get("competitors", [])
        me = next((x for x in cs if str(x.get("team", {}).get("id")) == tid), None); op = next((x for x in cs if str(x.get("team", {}).get("id")) != tid), None)
        if not me or not op: continue
        state = (c.get("status") or {}).get("type", {}).get("state", "pre")
        sc = lambda x: (x.get("score") or {}).get("displayValue") if isinstance(x.get("score"), dict) else x.get("score")
        out[e["id"]] = dict(id=e["id"], date=e["date"], home=me.get("homeAway") == "home", op=str(op["team"]["id"]), opName=op["team"].get("displayName"),
                            state=state, gf=None if state == "pre" else sc(me), ga=None if state == "pre" else sc(op))
    return f"{slug}|{tid}", sorted(out.values(), key=lambda x: x["date"])
pairs = [(slug, r["id"]) for slug, gs in tables.items() for g in gs for r in g["rows"]]
with cf.ThreadPoolExecutor(8) as ex:
    schedules = dict(ex.map(sched, pairs))

def summary(mid):
    try: j = get(f"{B}/{DETAIL_LEAGUE}/summary?event={mid}")
    except Exception: return mid, None
    ke = [dict(type=(k.get("type") or {}).get("type"), text=(k.get("type") or {}).get("text"), clock=(k.get("clock") or {}).get("displayValue"),
               wall=k.get("wallclock"), period=(k.get("period") or {}).get("number"), team=(k.get("team") or {}).get("id"), goal=bool(k.get("scoringPlay")),
               who=[(p.get("athlete") or {}).get("displayName") for p in k.get("participants", [])]) for k in j.get("keyEvents", [])]
    stats = {}
    for t in (j.get("boxscore") or {}).get("teams", []):
        stats[t["team"]["id"]] = {s["name"]: s.get("displayValue") for s in t.get("statistics", [])}
    rosters = {}
    for r in j.get("rosters", []):
        rosters[r["team"]["id"]] = dict(formation=r.get("formation"), players=[dict(j=p.get("jersey"), n=(p.get("athlete") or {}).get("displayName"),
            pos=(p.get("position") or {}).get("abbreviation"), st=p.get("starter"), sin=p.get("subbedIn"), sout=p.get("subbedOut")) for p in r.get("roster", [])])
    com = [dict(clock=(c.get("time") or {}).get("displayValue"), text=c.get("text"), wall=(c.get("play") or {}).get("wallclock")) for c in j.get("commentary", [])]
    pc = (j.get("pickcenter") or [None])[0]
    odds = dict(prov=(pc.get("provider") or {}).get("name"), home=(pc.get("homeTeamOdds") or {}).get("moneyLine"), away=(pc.get("awayTeamOdds") or {}).get("moneyLine"),
                draw=(pc.get("drawOdds") or {}).get("moneyLine"), ou=pc.get("overUnder")) if pc else None
    form = {}
    for f in j.get("lastFiveGames", []):
        form[f["team"]["id"]] = [dict(id=e.get("id"), date=e.get("gameDate"), res=e.get("gameResult"), score=e.get("score"), at=e.get("atVs"),
                                      op=(e.get("opponent") or {}).get("displayName")) for e in f.get("events", [])]
    h2h = next((s for s in j.get("seasonseries", []) if s.get("type") == "head-to-head"), None)
    meet = []
    for e in (h2h or {}).get("events", []):
        cs = e.get("competitors", []); h = next((c for c in cs if c.get("homeAway") == "home"), None); a = next((c for c in cs if c.get("homeAway") == "away"), None)
        if h and a and e.get("id") != mid and (e.get("statusType") or {}).get("completed"):
            meet.append(dict(id=e["id"], date=e.get("date"), h=h["team"].get("abbreviation"), a=a["team"].get("abbreviation"), hs=h.get("score"), as_=a.get("score")))
    return mid, dict(keyEvents=ke, stats=stats, rosters=rosters, commentary=com, odds=odds, form=form, meetings=meet,
                     attendance=(j.get("gameInfo") or {}).get("attendance"))
detail_ids = [m["id"] for m in matches.values() if m["slug"] == DETAIL_LEAGUE and m["date"][:10].replace("-", "") in DETAIL_DAYS
              or (m["slug"] == DETAIL_LEAGUE and datetime.datetime.fromisoformat(m["date"].replace("Z", "+00:00")).astimezone(datetime.timezone(datetime.timedelta(hours=-5))).strftime("%Y%m%d") in DETAIL_DAYS)]
with cf.ThreadPoolExecutor(6) as ex:
    details = {k: v for k, v in ex.map(summary, sorted(set(detail_ids))) if v}

def crest(t):
    out = {}
    if not t.get("logo"): return t["id"], out
    path = t["logo"].split("a.espncdn.com")[-1]
    for v, p in (("light", path), ("dark", path.replace("/soccer/500/", "/soccer/500-dark/"))):
        try:
            b = raw(f"https://a.espncdn.com/combiner/i?img={p}&h=80&w=80")
            if b[:4] == b"\x89PNG": out[v] = base64.b64encode(b).decode()
        except Exception: pass
    if out.get("dark") == out.get("light"): out.pop("dark", None)
    return t["id"], out
with cf.ThreadPoolExecutor(8) as ex:
    logos = {k: v for k, v in ex.map(crest, teams.values()) if v.get("light")}

now = datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
json.dump(dict(captured=now, leagues=[dict(slug=s, name=n, season=seasons.get(s, "")) for s, n in LEAGUES], matches=sorted(matches.values(), key=lambda m: m["date"]),
               tables=tables, teams=teams, schedules=schedules, details=details), open(here / "data.json", "w"), separators=(",", ":"))
json.dump(logos, open(here / "logos.json", "w"))
print(len(matches), "matches,", len(details), "details,", len(teams), "teams,", len(schedules), "schedules,", len(logos), "crests,",
      sum(1 for v in logos.values() if v.get("dark")), "dark crests")
print({s: seasons.get(s) for s, _ in LEAGUES})
