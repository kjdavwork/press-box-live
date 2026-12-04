import json, sys, urllib.request, concurrent.futures as cf
B="https://site.api.espn.com/apis/site/v2/sports/football/college-football"
def get(u):
    with urllib.request.urlopen(u, timeout=30) as r: return json.load(r)
sb=get(B+"/scoreboard?week=10&seasontype=2&groups=80&limit=300")
CONF={"151":"American","1":"ACC","4":"Big 12","5":"Big Ten","12":"C-USA","18":"Independents","15":"MAC","17":"Mountain West","9":"Pac-12","8":"SEC","37":"Sun Belt"}
def rec(c,t):
    for r in c.get("records",[]):
        if r.get("type")==t: return r.get("summary")
games=[]
for e in sb["events"]:
    c=e["competitions"][0]; st=e["status"]
    teams={}
    for x in c["competitors"]:
        t=x["team"]; r=(x.get("curatedRank") or {}).get("current",99)
        teams[x["homeAway"]]=dict(id=t["id"],abbr=t.get("abbreviation"),loc=t.get("location"),short=t.get("shortDisplayName"),name=t.get("name"),
            color=t.get("color") or "555555",alt=t.get("alternateColor") or "999999",rank=r if r and r<26 else None,
            conf=t.get("conferenceId"),score=x.get("score"),winner=x.get("winner"),
            rec=rec(x,"total"),conf_rec=rec(x,"vsconf"),lines=[l.get("displayValue") for l in x.get("linescores",[])])
    sit=c.get("situation") or {}
    lead=[]
    for L in c.get("leaders",[]):
        if L.get("leaders"):
            a=L["leaders"][0]; lead.append(dict(k=L.get("shortDisplayName") or L.get("abbreviation"),who=a["athlete"].get("shortName"),v=a.get("displayValue"),team=(a.get("team") or {}).get("id")))
    bc=[n for b in c.get("broadcasts",[]) for n in b.get("names",[])]
    v=c.get("venue") or {}
    games.append(dict(id=e["id"],date=e["date"],name=e.get("shortName"),status=dict(name=st["type"]["name"],state=st["type"]["state"],short=st["type"].get("shortDetail"),detail=st["type"].get("detail"),period=st.get("period"),clock=st.get("displayClock")),
        confGame=c.get("conferenceCompetition"),neutral=c.get("neutralSite"),venue=v.get("fullName"),city=", ".join(filter(None,[(v.get("address") or {}).get("city"),(v.get("address") or {}).get("state")])),
        tv=bc,note=(c.get("notes") or [{}])[0].get("headline") if c.get("notes") else None,
        home=teams["home"],away=teams["away"],
        sit=dict(dd=sit.get("downDistanceText") or sit.get("shortDownDistanceText"),poss=sit.get("possession"),rz=sit.get("isRedZone"),last=(sit.get("lastPlay") or {}).get("text"),
                 wp=((sit.get("lastPlay") or {}).get("probability") or {}).get("homeWinPercentage")) if st["type"]["state"]=="in" else None,
        leaders=lead))
def summ(g):
    try: d=get(B+"/summary?event="+g["id"])
    except Exception as ex: return g["id"],[],None
    sp=[dict(team=(p.get("team") or {}).get("id"),type=(p.get("type") or {}).get("abbreviation") or (p.get("type") or {}).get("text"),text=p.get("text"),q=(p.get("period") or {}).get("number"),clock=(p.get("clock") or {}).get("displayValue"),a=p.get("awayScore"),h=p.get("homeScore")) for p in d.get("scoringPlays",[])]
    odds=None
    for pc in d.get("pickcenter",[]) or []:
        odds=dict(prov=(pc.get("provider") or {}).get("name"),details=pc.get("details"),ou=pc.get("overUnder")); break
    return g["id"],sp,odds
with cf.ThreadPoolExecutor(8) as ex:
    res={i:(sp,o) for i,sp,o in ex.map(summ,games)}
for g in games: g["plays"],g["odds"]=res[g["id"]]
rk=get(B+"/rankings")
polls={}
for r in rk["rankings"]:
    if r["name"] in ("Playoff Committee Rankings","AP Top 25"):
        polls[r["name"]]=[dict(rank=x["current"],prev=x.get("previous"),id=x["team"]["id"],abbr=x["team"].get("abbreviation"),loc=x["team"].get("location") or x["team"].get("nickname"),rec=x.get("recordSummary")) for x in r["ranks"]]
out=dict(captured=sys.argv[2],week=10,season=sb["leagues"][0]["season"]["year"],conf=CONF,games=games,polls=polls)
json.dump(out,open(sys.argv[1],"w"))
print(len(games),"games",sum(len(g["plays"]) for g in games),"plays",list(polls))
