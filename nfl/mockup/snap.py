# Captures an NFL week from ESPN into data.json and team logos into logos.json, for the restyle mockup.
# Usage (from nfl/): python3 -I mockup/snap.py [YYYYMMDD-YYYYMMDD]   (default: ESPN's current week)
# Every game gets its card data plus the summary pieces the app shows (scoring plays, box score, the
# sportsbook line); also the standings (by division) and all 32 team schedules (for My Team).
import json, sys, base64, pathlib, datetime, urllib.request, concurrent.futures as cf
here = pathlib.Path(__file__).parent
B = "https://site.api.espn.com/apis/site/v2/sports/football/nfl"
def get(u):
    with urllib.request.urlopen(u, timeout=30) as r: return json.load(r)

def card(e):
    c = e["competitions"][0]; st = e["status"]; sit = c.get("situation") or {}
    teams = {}
    for x in c["competitors"]:
        t = x["team"]
        teams[x["homeAway"]] = dict(id=t["id"], abbr=t.get("abbreviation"), name=t.get("displayName"), short=t.get("shortDisplayName"),
            nick=t.get("name"), color=t.get("color") or "555555", alt=t.get("alternateColor") or "999999",
            score=int(x.get("score") or 0), winner=x.get("winner"),
            rec=next((r.get("summary") for r in x.get("records", []) if r.get("type") == "total"), None))
    lp = sit.get("lastPlay") or {}
    return dict(id=e["id"], date=e["date"], week=(e.get("week") or {}).get("number"),
        status=dict(name=st["type"]["name"], state=st["type"]["state"], short=st["type"].get("shortDetail"), period=st.get("period"), clock=st.get("displayClock")),
        tv=[n for b in c.get("broadcasts", []) for n in b.get("names", [])], venue=(c.get("venue") or {}).get("fullName"),
        home=teams["home"], away=teams["away"],
        sit=dict(down=sit.get("down"), dist=sit.get("distance"), yl=sit.get("possessionText") or sit.get("downDistanceText"),
                 dd=sit.get("shortDownDistanceText"), poss=sit.get("possession"), last=lp.get("text"),
                 toHome=sit.get("homeTimeouts"), toAway=sit.get("awayTimeouts")) if st["type"]["state"] == "in" else None)

def summary(g):
    try: d = get(B + "/summary?event=" + g["id"])
    except Exception: return g["id"], None
    sp = [dict(team=(p.get("team") or {}).get("id"), type=(p.get("scoringType") or {}).get("displayName") or (p.get("type") or {}).get("text"),
               text=p.get("text"), q=(p.get("period") or {}).get("number"), clock=(p.get("clock") or {}).get("displayValue"),
               a=p.get("awayScore"), h=p.get("homeScore")) for p in d.get("scoringPlays", [])]
    box = {}
    for tp in (d.get("boxscore") or {}).get("players", []):
        cats = {}
        for s in tp.get("statistics", []):
            cats[s["name"]] = dict(labels=s.get("labels"), rows=[[a["athlete"].get("displayName"), (a["athlete"].get("position") or {}).get("abbreviation")] + a.get("stats", []) for a in s.get("athletes", [])])
        box[tp["team"]["id"]] = cats
    odds = None
    for pc in d.get("pickcenter", []) or []:
        odds = dict(prov=(pc.get("provider") or {}).get("name"), details=pc.get("details"), spread=pc.get("spread"), ou=pc.get("overUnder"),
                    mlAway=(pc.get("awayTeamOdds") or {}).get("moneyLine"), mlHome=(pc.get("homeTeamOdds") or {}).get("moneyLine"),
                    favHome=(pc.get("homeTeamOdds") or {}).get("favorite")); break
    return g["id"], dict(scoring=sp, box=box, odds=odds)

rng = sys.argv[1] if len(sys.argv) > 1 else None
sb = get(B + "/scoreboard" + (f"?dates={rng}" if rng else ""))
games = sorted((card(e) for e in sb["events"]), key=lambda g: g["date"])
with cf.ThreadPoolExecutor(8) as ex:
    det = dict(ex.map(summary, games))
for g in games: g["detail"] = det.get(g["id"])

st = get("https://site.api.espn.com/apis/v2/sports/football/nfl/standings?level=3")
divisions, teams = [], {}
for conf in st.get("children", []):
    cn = "AFC" if "American" in conf["name"] else "NFC"
    for dv in conf.get("children", []):
        rows = []
        for en in dv["standings"]["entries"]:
            t = en["team"]; s = {x.get("type") or x.get("name"): x for x in en["stats"]}
            v = lambda k: (s.get(k) or {}).get("displayValue") or ""
            ties = int(float((s.get("ties") or {}).get("value") or 0))
            rows.append(dict(id=t["id"], rec=f"{v('wins')}-{v('losses')}" + (f"-{ties}" if ties else ""), pct=float((s.get("winpercent") or {}).get("value") or 0),
                             strk=v("streak"), home=v("home"), road=v("road"), div=v("vsdiv") or v("divisionrecord"), diff=v("pointdifferential") or v("differential"),
                             pf=v("pointsfor"), pa=v("pointsagainst"), seed=int(float((s.get("playoffseed") or {}).get("value") or 0)) or None))
            teams[t["id"]] = dict(id=t["id"], abbr=t.get("abbreviation"), name=t.get("displayName"), short=t.get("shortDisplayName"),
                                  logo=(t.get("logos") or [{}])[0].get("href"), color=t.get("color") or "334155")
        rows.sort(key=lambda r: -r["pct"])
        divisions.append(dict(name=dv["name"].split("Football Conference ")[-1].replace("American ", "").replace("National ", ""), conf=cn, rows=rows))
for d_ in divisions:
    w = d_["name"].split()[-1]; d_["name"] = f"{d_['conf']} {w}"

def sched(tid):
    out, color, standing = [], None, None
    try: d = get(B + f"/teams/{tid}/schedule")
    except Exception: return tid, None
    color = (d.get("team") or {}).get("color"); standing = (d.get("team") or {}).get("standingSummary")
    for e in d.get("events", []):
        c = e["competitions"][0]
        me = next(x for x in c["competitors"] if x["team"]["id"] == tid)
        op = next(x for x in c["competitors"] if x["team"]["id"] != tid)
        sc = lambda x: (x.get("score") or {}).get("displayValue") if isinstance(x.get("score"), dict) else x.get("score")
        out.append(dict(id=e["id"], date=e["date"], week=(e.get("week") or {}).get("text"), home=me.get("homeAway") == "home", op=op["team"]["id"],
                        state=c["status"]["type"]["state"], pf=sc(me), pa=sc(op)))
    return tid, dict(color=color, standing=standing, events=out)
with cf.ThreadPoolExecutor(8) as ex:
    schedules = dict(ex.map(sched, list(teams)))

def logo(tid, variant):
    slug = teams[tid]["abbr"].lower()
    u = f"https://a.espncdn.com/combiner/i?img=/i/teamlogos/nfl/{variant}/{slug}.png&h=96&w=96"
    try:
        with urllib.request.urlopen(u, timeout=30) as r:
            b = r.read()
            if b[:8] == b"\x89PNG\r\n\x1a\n": return base64.b64encode(b).decode()
    except Exception: pass
    return None
with cf.ThreadPoolExecutor(8) as ex:
    lg = dict(zip(teams, ex.map(lambda t: (logo(t, "500"), logo(t, "500-dark")), teams)))
logos = {t: dict(light=l, dark=dk if dk and dk != l else None) for t, (l, dk) in lg.items() if l}

now = datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
json.dump(dict(captured=now, season=sb["season"]["year"], week=(sb.get("week") or {}).get("number"), games=games,
               divisions=divisions, teams=teams, schedules=schedules), open(here / "data.json", "w"), separators=(",", ":"))
json.dump(logos, open(here / "logos.json", "w"))
print(len(games), "games", {s: sum(1 for g in games if g["status"]["name"] == s) for s in {g["status"]["name"] for g in games}},
      len(divisions), "divisions,", len(teams), "teams,", len(logos), "logos")
