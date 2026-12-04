# Captures one PGA Tour event from ESPN into data.json for the mockup.
# Usage: python3 -I snap.py data.json <captured-iso> [event-id]   (event defaults to ESPN's current one)
# Two ESPN responses are merged: the leaderboard (positions, tee times, cut, earnings, course card) and the
# scoreboard (each player's score on every hole, in the order played). Also captures the season schedule and
# the winners of the three events before this one (for the schedule panel).
import json, sys, urllib.request, concurrent.futures as cf
G = "https://site.api.espn.com/apis/site/v2/sports/golf"
def get(u):
    with urllib.request.urlopen(u, timeout=30) as r: return json.load(r)

out_path, captured = sys.argv[1], sys.argv[2]
event_id = sys.argv[3] if len(sys.argv) > 3 else get(G + "/pga/scoreboard")["events"][0]["id"]
lb = get(f"{G}/leaderboard?league=pga&event={event_id}")["events"][0]
sb = get(f"{G}/pga/scoreboard?event={event_id}")
sbe = sb["events"][0]

# Hole-by-hole from the scoreboard, keyed by player id: rounds 1-4, then playoff holes (ESPN's round 5).
holes = {}
for c in sbe["competitions"][0]["competitors"]:
    rounds, playoff = {}, []
    for r in c.get("linescores", []):
        hs = [[h["period"], int(h["value"])] for h in r.get("linescores", []) if h.get("value") is not None]
        if r.get("period") in (1, 2, 3, 4): rounds[r["period"]] = hs
        elif r.get("period") == 5: playoff = hs
    holes[c["id"]] = (rounds, playoff)

def flag_code(a):
    href = ((a.get("flag") or {}).get("href") or "")
    return href.rsplit("/", 1)[-1].removesuffix(".png") if href else None

players = []
comp = lb["competitions"][0]
for x in comp["competitors"]:
    a, st = x["athlete"], x.get("status") or {}
    rounds_h, playoff_h = holes.get(x["id"], ({}, []))
    rounds = []
    for r in x.get("linescores", []):
        n = r.get("period")
        if n not in (1, 2, 3, 4): continue
        hs = rounds_h.get(n, [])
        rounds.append(dict(n=n, toPar=r.get("displayValue"), strokes=r.get("value"), tee=r.get("teeTime"),
                           pos=r.get("currentPosition"), start=hs[0][0] if hs else 1, holes=hs))
    stat = {s["name"]: s.get("displayValue") for s in x.get("statistics", [])}
    players.append(dict(
        id=x["id"], name=a.get("displayName"), short=a.get("shortName"), last=a.get("lastName"),
        flag=flag_code(a), country=(a.get("flag") or {}).get("alt"), amateur=bool(a.get("amateur")),
        sort=x.get("sortOrder"), pos=((st.get("position") or {}).get("displayName")), toPar=(x.get("score") or {}).get("displayValue"),
        strokes=(x.get("score") or {}).get("value"), earnings=x.get("earnings"), pts=stat.get("cupPoints"), move=x.get("movement"),
        status=(st.get("type") or {}).get("shortDetail"), playoff=bool(st.get("playoff")), rounds=rounds, playoffHoles=playoff_h))
players.sort(key=lambda p: p["sort"] or 999)

course = next((c for c in lb.get("courses", []) if c.get("host")), (lb.get("courses") or [{}])[0])
t = lb.get("tournament") or {}
event = dict(
    id=lb["id"], name=lb["name"], start=lb.get("date"), end=lb.get("endDate"), purse=lb.get("displayPurse"),
    status=lb["status"]["type"]["name"], rounds=t.get("numberOfRounds", 4), major=bool(t.get("major")),
    cut=dict(round=t.get("cutRound"), score=t.get("cutScore"), count=t.get("cutCount")),
    defending=((lb.get("defendingChampion") or {}).get("athlete") or {}).get("displayName"),
    winner=(lb.get("winner") or {}).get("displayName"),
    tv=[(b.get("media") or {}).get("name") for b in comp.get("broadcasts", []) if (b.get("media") or {}).get("name")],
    course=dict(name=course.get("name"), city=(course.get("address") or {}).get("city"),
                state=(course.get("address") or {}).get("state"), country=(course.get("address") or {}).get("country"),
                par=course.get("shotsToPar"), yards=course.get("totalYards"),
                holes=[dict(n=h["number"], par=h["shotsToPar"], yds=h.get("totalYards")) for h in course.get("holes", [])]),
    leaders=[dict(stat=L.get("displayName"), abbr=L.get("abbreviation"), who=L["leaders"][0]["athlete"]["displayName"],
                  v=L["leaders"][0].get("displayValue")) for L in comp.get("leaders", []) if L.get("leaders")],
)

# Season schedule from the scoreboard's calendar; winners of the three events before this one.
cal = [dict(id=c["id"], name=c["label"], start=c["startDate"], end=c["endDate"]) for c in sb["leagues"][0].get("calendar", [])]
idx = next((i for i, c in enumerate(cal) if c["id"] == event_id), len(cal))
def past(c):
    try:
        e = get(f"{G}/leaderboard?league=pga&event={c['id']}")["events"][0]
        top = min(e["competitions"][0]["competitors"], key=lambda x: x.get("sortOrder") or 999)
        return dict(c, winner=(e.get("winner") or {}).get("displayName") or top["athlete"]["displayName"],
                    toPar=(top.get("score") or {}).get("displayValue"))
    except Exception as err:
        print("no winner for", c["name"], err); return dict(c)
with cf.ThreadPoolExecutor(4) as ex:
    recent = list(ex.map(past, cal[max(0, idx - 3):idx]))

json.dump(dict(captured=captured, event=event, players=players, schedule=cal, recent=recent), open(out_path, "w"))
print("event", event["name"], "|", len(players), "players |", sum(1 for p in players if p["playoff"]), "in playoff |",
      len(cal), "schedule entries |", "recent:", [(r["name"], r.get("winner")) for r in recent])
