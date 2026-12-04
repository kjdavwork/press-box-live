# Captures NHL data for the restyle mockup into data.json (+ team logos into logos.json).
# Usage (from nhl/): python3 -I mockup/snap.py [YYYY-MM-DD] [REPLAY_GAME_ID]
#   date defaults to today (local); the day before is captured too. The replay game defaults to the
#   finished game of the day before with the most penalties, TV timeouts and goalie pulls.
# Same sources the app reads through its api/ server: api-web.nhle.com (score, play-by-play, boxscore,
# standings, club stats, club schedules) and ESPN's NHL scoreboard (live clock line, gamecast ids).
import json, sys, pathlib, datetime, urllib.request, concurrent.futures as cf
here = pathlib.Path(__file__).parent
NHL = "https://api-web.nhle.com/v1"
ESPN = "https://site.api.espn.com/apis/site/v2/sports/hockey/nhl/scoreboard"
def get(u):
    req = urllib.request.Request(u, headers={"User-Agent": "Mozilla/5.0"})
    with urllib.request.urlopen(req, timeout=30) as r: return json.load(r)
def raw(u):
    req = urllib.request.Request(u, headers={"User-Agent": "Mozilla/5.0"})
    with urllib.request.urlopen(req, timeout=30) as r: return r.read()

day = sys.argv[1] if len(sys.argv) > 1 else datetime.date.today().isoformat()
prev = (datetime.date.fromisoformat(day) - datetime.timedelta(days=1)).isoformat()
days = {d: get(f"{NHL}/score/{d}").get("games", []) for d in (prev, day)}

def card(g):
    t = lambda x: dict(id=x["id"], abbrev=x["abbrev"], name=(x.get("name") or {}).get("default"), score=x.get("score"), sog=x.get("sog"))
    return dict(id=g["id"], date=g["gameDate"], start=g["startTimeUTC"], state=g["gameState"], gameType=g.get("gameType"),
                period=g.get("periodDescriptor"), clock=g.get("clock"), away=t(g["awayTeam"]), home=t(g["homeTeam"]),
                tv=[b.get("network") for b in g.get("tvBroadcasts", []) if b.get("countryCode") == "US"][:3])

def detail(gid):
    p = get(f"{NHL}/gamecenter/{gid}/play-by-play")
    b = get(f"{NHL}/gamecenter/{gid}/boxscore")
    names = {r["playerId"]: dict(f=r["firstName"]["default"], l=r["lastName"]["default"], n=r.get("sweaterNumber")) for r in p.get("rosterSpots", [])}
    keep = ("eventOwnerTeamId", "reason", "secondaryReason", "descKey", "typeCode", "duration", "committedByPlayerId", "scoringPlayerId", "assist1PlayerId",
            "assist2PlayerId", "scoringPlayerTotal", "assist1PlayerTotal", "assist2PlayerTotal", "highlightClipSharingUrl", "awayScore", "homeScore", "awaySOG", "homeSOG")
    plays = [dict(c=x.get("typeCode"), k=x.get("typeDescKey"), p=(x.get("periodDescriptor") or {}).get("number"), pt=(x.get("periodDescriptor") or {}).get("periodType"),
                  t=x.get("timeInPeriod"), r=x.get("timeRemaining"), s=x.get("situationCode"),
                  d={k: v for k, v in (x.get("details") or {}).items() if k in keep}) for x in p.get("plays", [])]
    def agg(side):
        s = dict(hits=0, blocks=0, pim=0, ppg=0)
        t = (b.get("playerByGameStats") or {}).get(side) or {}
        for pl in t.get("forwards", []) + t.get("defense", []):
            s["hits"] += pl.get("hits") or 0; s["blocks"] += pl.get("blockedShots") or 0; s["pim"] += pl.get("pim") or 0; s["ppg"] += pl.get("powerPlayGoals") or 0
        for pl in t.get("goalies", []): s["pim"] += pl.get("pim") or 0
        return s
    return gid, dict(plays=plays, names=names, situation=p.get("situation"), clock=p.get("clock"), period=p.get("periodDescriptor"), state=p.get("gameState"),
                     stats=dict(away=agg("awayTeam"), home=agg("homeTeam")), sog=dict(away=p["awayTeam"].get("sog"), home=p["homeTeam"].get("sog")))

games = {d: [card(g) for g in gs] for d, gs in days.items()}
played = [g for gs in games.values() for g in gs if g["state"] not in ("FUT", "PRE")]
with cf.ThreadPoolExecutor(6) as ex:
    details = dict(ex.map(detail, [g["id"] for g in played]))

def interest(gid):
    pl = details[gid]["plays"]
    pens = sum(1 for x in pl if x["c"] == 509)
    tv = sum(1 for x in pl if x["c"] == 516 and "tv-timeout" in (x["d"].get("reason"), x["d"].get("secondaryReason")))
    pulled = sum(1 for x in pl if x["s"] and (x["s"][0] == "0" or x["s"][3] == "0"))
    ot = max((x["p"] or 0) for x in pl) > 3
    return pens + tv + (6 if pulled else 0) + (4 if ot else 0)
finals = [g["id"] for g in games[prev] if g["state"] in ("OFF", "FINAL")]
replay = int(sys.argv[2]) if len(sys.argv) > 2 else max(finals, key=interest)

espn = {}
for d in (prev, day):
    for e in get(f"{ESPN}?dates={d.replace('-', '')}").get("events", []):
        c = e["competitions"][0]
        espn[e["id"]] = dict(abbrs=[x["team"]["abbreviation"] for x in c["competitors"]], status=dict(name=e["status"]["type"]["name"], period=e["status"].get("period"), clock=e["status"].get("displayClock")))

st = get(f"{NHL}/standings/now")["standings"]
standings = [dict(abbrev=t["teamAbbrev"]["default"], name=t["teamName"]["default"], place=t["placeName"]["default"], common=t["teamCommonName"]["default"],
                  div=t["divisionName"], divAbbrev=t["divisionAbbrev"], conf=t["conferenceName"], seq=t["divisionSequence"],
                  gp=t["gamesPlayed"], w=t["wins"], l=t["losses"], otl=t["otLosses"], pts=t["points"], gf=t["goalFor"], ga=t["goalAgainst"],
                  home=f"{t['homeWins']}-{t['homeLosses']}-{t['homeOtLosses']}", road=f"{t['roadWins']}-{t['roadLosses']}-{t['roadOtLosses']}",
                  l10=f"{t['l10Wins']}-{t['l10Losses']}-{t['l10OtLosses']}", strk=f"{t.get('streakCode', '')}{t.get('streakCount', '')}") for t in st]
abbrs = [t["abbrev"] for t in standings]

def sched(a):
    try: d = get(f"{NHL}/club-schedule-season/{a}/now")
    except Exception: return a, []
    return a, [dict(id=g["id"], date=g["gameDate"], start=g["startTimeUTC"], state=g["gameState"], type=g.get("gameType"),
                    away=g["awayTeam"]["abbrev"], home=g["homeTeam"]["abbrev"], placeAway=(g["awayTeam"].get("placeName") or {}).get("default"),
                    placeHome=(g["homeTeam"].get("placeName") or {}).get("default"), as_=g["awayTeam"].get("score"), hs=g["homeTeam"].get("score")) for g in d.get("games", [])]
def stats(a):
    try: d = get(f"{NHL}/club-stats/{a}/now")
    except Exception: return a, []
    top = sorted(d.get("skaters", []), key=lambda p: -p["points"])[:3]
    return a, [dict(name=f"{p['firstName']['default']} {p['lastName']['default']}", g=p["goals"], a=p["assists"], pts=p["points"]) for p in top]
with cf.ThreadPoolExecutor(8) as ex:
    schedules = dict(ex.map(sched, abbrs))
    scorers = dict(ex.map(stats, abbrs))

def logo(a):
    out = {}
    for v in ("light", "dark"):
        try:
            b = raw(f"https://assets.nhle.com/logos/nhl/svg/{a}_{v}.svg")
            if b.lstrip().startswith(b"<"): out[v] = __import__("base64").b64encode(b).decode()
        except Exception: pass
    return a, out
with cf.ThreadPoolExecutor(8) as ex:
    logos = {a: v for a, v in ex.map(logo, abbrs) if v.get("light")}

now = datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
json.dump(dict(captured=now, today=day, prev=prev, games=games, details=details, replay=replay, espn=espn, standings=standings,
               schedules=schedules, scorers=scorers), open(here / "data.json", "w"), separators=(",", ":"))
json.dump(logos, open(here / "logos.json", "w"))
rg = next(g for g in games[prev] if g["id"] == replay)
print({d: [(g["away"]["abbrev"], g["home"]["abbrev"], g["state"]) for g in gs] for d, gs in games.items()})
print("replay:", replay, rg["away"]["abbrev"], "@", rg["home"]["abbrev"], "interest", interest(replay), "|", len(logos), "logos")
