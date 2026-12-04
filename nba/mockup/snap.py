# Captures an NBA day from ESPN into data.json for the mockup.
# Usage: python3 -I snap.py data.json <captured-iso> [YYYYMMDD]   (date defaults to ESPN's current day)
# Today's games get full detail (play-by-play, box score, odds, injuries); the day before and after get
# scoreboard cards only. Also captures conference standings and all 30 team schedules (for My Team).
import json, sys, datetime, urllib.request, concurrent.futures as cf
B = "https://site.api.espn.com/apis/site/v2/sports/basketball/nba"
def get(u):
    with urllib.request.urlopen(u, timeout=30) as r: return json.load(r)

def rec(c, t):
    for r in c.get("records", []):
        if r.get("type") == t or r.get("name") == t: return r.get("summary")

def card(e):
    c = e["competitions"][0]; st = e["status"]
    teams = {}
    for x in c["competitors"]:
        t = x["team"]
        teams[x["homeAway"]] = dict(id=t["id"], abbr=t.get("abbreviation"), loc=t.get("location"), name=t.get("name"),
            short=t.get("shortDisplayName"), color=t.get("color") or "555555", alt=t.get("alternateColor") or "999999",
            score=x.get("score"), winner=x.get("winner"), rec=rec(x, "total"), lines=[l.get("displayValue") for l in x.get("linescores", [])])
    sit = c.get("situation") or {}
    lp = sit.get("lastPlay") or {}
    lead = []
    for L in c.get("leaders", []) + [l for x in c["competitors"] for l in x.get("leaders", [])]:
        if L.get("leaders"):
            a = L["leaders"][0]
            lead.append(dict(k=L.get("abbreviation") or L.get("shortDisplayName"), who=a["athlete"].get("shortName"), v=a.get("displayValue"), team=(a.get("team") or {}).get("id")))
    v = c.get("venue") or {}
    notes = [n.get("headline") for n in c.get("notes", []) if n.get("headline")]
    return dict(id=e["id"], date=e["date"], name=e.get("shortName"),
        status=dict(name=st["type"]["name"], state=st["type"]["state"], short=st["type"].get("shortDetail"), period=st.get("period"), clock=st.get("displayClock")),
        tv=[n for b in c.get("broadcasts", []) for n in b.get("names", [])] or [(b.get("media") or {}).get("shortName") for b in c.get("geoBroadcasts", []) if (b.get("media") or {}).get("shortName")], venue=v.get("fullName"),
        city=", ".join(filter(None, [(v.get("address") or {}).get("city"), (v.get("address") or {}).get("state")])),
        note=notes[0] if notes else None, home=teams["home"], away=teams["away"],
        last=dict(text=lp.get("text"), wp=(lp.get("probability") or {}).get("homeWinPercentage")) if st["type"]["state"] == "in" else None,
        leaders=lead)

def summary(g):
    try: d = get(B + "/summary?event=" + g["id"])
    except Exception: return g["id"], None
    h = d["header"]["competitions"][0]
    live = {}
    for x in h["competitors"]:
        f = x.get("fouls") or {}
        live[x["homeAway"]] = dict(toLeft=x.get("timeoutsRemaining"), toUsed=x.get("timeoutsUsed"), fouls=f.get("teamFoulsCurrent"),
            toGive=f.get("foulsToGive"), bonus=f.get("bonusState"), poss=x.get("possession"))
    wp = {w["playId"]: w.get("homeWinPercentage") for w in d.get("winprobability", [])}
    # compact play: [period, clock, typeId, typeText, text, teamId, away, home, scoring, wallclock, homeWP]
    plays = [[(p.get("period") or {}).get("number"), (p.get("clock") or {}).get("displayValue"), (p.get("type") or {}).get("id"),
              (p.get("type") or {}).get("text"), p.get("text"), (p.get("team") or {}).get("id"), p.get("awayScore"), p.get("homeScore"),
              1 if p.get("scoringPlay") else 0, p.get("wallclock"), wp.get(p.get("id"))] for p in d.get("plays", [])]
    box = []
    for tp in d["boxscore"].get("players", []):
        s = tp["statistics"][0]
        box.append(dict(team=tp["team"]["id"], labels=s.get("labels"), athletes=[dict(n=a["athlete"].get("shortName"), pos=(a["athlete"].get("position") or {}).get("abbreviation"),
            jersey=a["athlete"].get("jersey"), st=a.get("starter"), dnp=a.get("didNotPlay"), why=a.get("reason"), ej=a.get("ejected"), s=a.get("stats")) for a in s.get("athletes", [])],
            totals=s.get("totals")))
    odds = None
    for pc in d.get("pickcenter", []) or []:
        odds = dict(prov=(pc.get("provider") or {}).get("name"), details=pc.get("details"), ou=pc.get("overUnder"),
                    mlAway=(pc.get("awayTeamOdds") or {}).get("moneyLine"), mlHome=(pc.get("homeTeamOdds") or {}).get("moneyLine")); break
    inj = []
    for t in d.get("injuries", []):
        for i in t.get("injuries", []):
            inj.append(dict(team=t["team"]["id"], n=(i.get("athlete") or {}).get("shortName"), st=i.get("status"),
                            what=((i.get("details") or {}).get("type")) or (i.get("type") or {}).get("description")))
    return g["id"], dict(live=live, plays=plays, box=box, odds=odds, inj=inj)

day = sys.argv[3] if len(sys.argv) > 3 else None
sb = get(B + "/scoreboard" + (f"?dates={day}" if day else ""))
day = day or sb["day"]["date"].replace("-", "")
d0 = datetime.date(int(day[:4]), int(day[4:6]), int(day[6:]))
games = [card(e) for e in sb["events"]]
with cf.ThreadPoolExecutor(8) as ex:
    det = dict(ex.map(summary, games))
for g in games: g["detail"] = det.get(g["id"])
days = {}
for off in (-1, 1):
    k = (d0 + datetime.timedelta(days=off)).strftime("%Y%m%d")
    days[k] = [card(e) for e in get(B + f"/scoreboard?dates={k}")["events"]]

st = get("https://site.api.espn.com/apis/v2/sports/basketball/nba/standings")
teams, conf = {}, {}
for ch in st["children"]:
    rows = []
    for en in ch["standings"]["entries"]:
        t = en["team"]; s = {x.get("type"): x.get("displayValue") for x in en["stats"]}
        rows.append(dict(id=t["id"], seed=int(float(s.get("playoffseed") or 99)), w=s.get("wins"), l=s.get("losses"), pct=s.get("winpercent"),
                         gb=s.get("gamesbehind"), l10=s.get("lasttengames"), strk=s.get("streak"), home=s.get("home"), road=s.get("road")))
        teams[t["id"]] = dict(id=t["id"], abbr=t.get("abbreviation"), loc=t.get("location"), name=t.get("name"), dname=t.get("displayName"),
                              logo=(t.get("logos") or [{}])[0].get("href"), conf=ch["abbreviation"] if ch.get("abbreviation") else ch["name"].split()[0])
    conf[ch["name"].split()[0]] = sorted(rows, key=lambda r: r["seed"])

def sched(tid):
    out = []
    for e in get(B + f"/teams/{tid}/schedule")["events"]:
        c = e["competitions"][0]
        me = next(x for x in c["competitors"] if x["team"]["id"] == tid)
        op = next(x for x in c["competitors"] if x["team"]["id"] != tid)
        sc = lambda x: (x.get("score") or {}).get("displayValue") if isinstance(x.get("score"), dict) else x.get("score")
        out.append(dict(id=e["id"], date=e["date"], ha=me.get("homeAway"), op=op["team"]["id"], state=c["status"]["type"]["state"],
                        my=sc(me), their=sc(op), won=me.get("winner"), tv=[b.get("media", {}).get("shortName") for b in c.get("broadcasts", []) if b.get("media")],
                        type=(c.get("type") or {}).get("abbreviation")))
    return tid, out
with cf.ThreadPoolExecutor(8) as ex:
    schedules = dict(ex.map(sched, list(teams)))

out = dict(captured=sys.argv[2], day=day, season=st.get("season", {}).get("displayName") or sb["leagues"][0]["season"].get("displayName"),
           games=games, days=days, teams=teams, standings=conf, schedules=schedules)
json.dump(out, open(sys.argv[1], "w"), separators=(",", ":"))
print(len(games), "games today,", sum(len(g["detail"]["plays"]) for g in games if g["detail"]), "plays;",
      {k: len(v) for k, v in days.items()}, "other days;", len(teams), "teams;", sum(len(v) for v in schedules.values()), "schedule rows")
