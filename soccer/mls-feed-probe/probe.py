#!/usr/bin/env python3
"""Capture one live MLS match from mlssoccer.com's stats feed next to ESPN's.

Answers, for the 2026-10-10 matchday: does stats-api.mlssoccer.com update
while a match is in play, how fast compared with ESPN, and what does it carry
live (team stats, player stats, xG, commentary) that ESPN doesn't.

Usage: probe.py [MLS_MATCH_ID ESPN_EVENT_ID]
Defaults to Toronto v Montréal, the day's first kickoff (17:00Z).

Writes into ./capture-<match id>/ :
  log.jsonl       one line per poll, both feeds side by side
  snap-*.json     full responses at every status or score change, and every
                  five minutes otherwise
Stops when both feeds call the match finished, or after MAX_MINUTES.
Standard library only.
"""
import json
import os
import sys
import time
import urllib.request
from datetime import datetime, timezone
from zoneinfo import ZoneInfo

MLS_BASE = 'https://stats-api.mlssoccer.com'
ESPN_BASE = 'https://site.api.espn.com/apis/site/v2/sports/soccer/usa.1'
POLL_SECONDS = 30
SNAPSHOT_EVERY_SECONDS = 300
MAX_MINUTES = 170
# The app's deployed origin, sent so the response shows what a browser there
# would be allowed to read. Set PROBE_ORIGIN to your Pitch Live address.
ORIGIN = os.environ.get('PROBE_ORIGIN', 'http://localhost:3011')

match_id = sys.argv[1] if len(sys.argv) > 2 else 'MLS-MAT-0009MR'
espn_id = sys.argv[2] if len(sys.argv) > 2 else '761845'

out_dir = os.path.join(os.path.dirname(os.path.abspath(__file__)), f'capture-{match_id}')
os.makedirs(out_dir, exist_ok=True)

SOURCES = {
    'mls_match': f'{MLS_BASE}/matches/{match_id}',
    'mls_key_events': f'{MLS_BASE}/matches/{match_id}/key_events?per_page=500',
    'mls_commentary': f'{MLS_BASE}/matches/{match_id}/commentary?per_page=500',
    'mls_club_stats': f'{MLS_BASE}/statistics/clubs/matches/{match_id}',
    'mls_player_stats': f'{MLS_BASE}/statistics/players/matches/{match_id}?per_page=100',
    'espn_summary': f'{ESPN_BASE}/summary?event={espn_id}',
    # What the app's cards are built from. ESPN buckets MLS by US Eastern day.
    'espn_scoreboard': f"{ESPN_BASE}/scoreboard?dates={datetime.now(ZoneInfo('America/New_York')).strftime('%Y%m%d')}",
}


def fetch(url):
    """Returns (parsed body or None, info dict) — never raises."""
    started = time.time()
    info = {}
    try:
        req = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0', 'Origin': ORIGIN})
        with urllib.request.urlopen(req, timeout=20) as res:
            body = res.read()
            info = {
                'http': res.status,
                'cors': res.headers.get('access-control-allow-origin'),
                'cache': res.headers.get('cache-control'),
                'bytes': len(body),
            }
            data = json.loads(body)
    except Exception as error:  # HTTP errors, timeouts, bad JSON alike
        info['error'] = f'{type(error).__name__}: {error}'[:200]
        info['http'] = getattr(error, 'code', None)
        data = None
    info['ms'] = round((time.time() - started) * 1000)
    return data, info


def summarise(data):
    """The handful of values worth comparing poll to poll."""
    s = {}

    info = (data.get('mls_match') or {}).get('match_information') or {}
    s['mls_status'] = info.get('match_status')
    s['mls_minute'] = info.get('minute_of_play')
    s['mls_score'] = info.get('result')
    for side in ('home', 'away'):
        team = (data.get('mls_match') or {}).get(side) or {}
        s[f'mls_lineup_{side}'] = len(team.get('initial_line_up') or team.get('players') or [])

    key_events = (data.get('mls_key_events') or {}).get('events') or []
    s['mls_key_events'] = len(key_events)
    s['mls_goal_events'] = sum(1 for e in key_events if e.get('sub_type') == 'goals')
    s['mls_commentary'] = len((data.get('mls_commentary') or {}).get('commentary') or [])

    club_list = (data.get('mls_club_stats') or {}).get('match_statistics_list') or []
    club = (club_list[0].get('match_statistics') if club_list else None) or {}
    s['mls_stats_status'] = club.get('data_status')
    s['mls_stats_minute'] = club.get('minute_of_play')
    for team in club.get('team_statistics') or []:
        role = team.get('team_role') or team.get('team_three_letter_code')
        s[f'mls_stats_{role}'] = {
            k: team.get(k) for k in ('xG', 'possession_ratio', 'shots_at_goal_sum', 'corner_kicks_sum', 'distance_covered')
        }

    players = ((data.get('mls_player_stats') or {}).get('match_statistics') or {}).get('player_statistics') or []
    s['mls_player_rows'] = len(players)
    s['mls_player_xg_total'] = round(sum(float(p.get('xG') or 0) for p in players), 3)
    s['mls_player_pass_total'] = sum(int(p.get('passes_sum') or 0) for p in players)

    espn = data.get('espn_summary') or {}
    competition = ((espn.get('header') or {}).get('competitions') or [{}])[0]
    status = competition.get('status') or {}
    s['espn_status'] = (status.get('type') or {}).get('name')
    s['espn_clock'] = status.get('displayClock')
    scores = {c.get('homeAway'): c.get('score') for c in competition.get('competitors') or []}
    s['espn_score'] = f"{scores.get('home')}:{scores.get('away')}"
    s['espn_key_events'] = len(espn.get('keyEvents') or [])
    s['espn_goal_events'] = sum(1 for e in espn.get('keyEvents') or [] if e.get('scoringPlay'))
    s['espn_commentary'] = len(espn.get('commentary') or [])

    board = next((e for e in (data.get('espn_scoreboard') or {}).get('events') or [] if e.get('id') == espn_id), {})
    board_competition = (board.get('competitions') or [{}])[0]
    s['espn_board_status'] = ((board.get('status') or {}).get('type') or {}).get('name')
    s['espn_board_clock'] = (board.get('status') or {}).get('displayClock')
    board_scores = {c.get('homeAway'): c.get('score') for c in board_competition.get('competitors') or []}
    s['espn_board_score'] = f"{board_scores.get('home')}:{board_scores.get('away')}"
    s['espn_board_details'] = len(board_competition.get('details') or [])
    return s


def main():
    deadline = time.time() + MAX_MINUTES * 60
    last_snapshot = 0.0
    last_state = None
    poll = 0
    log_path = os.path.join(out_dir, 'log.jsonl')

    while time.time() < deadline:
        poll += 1
        now = datetime.now(timezone.utc)
        data, meta = {}, {}
        for name, url in SOURCES.items():
            data[name], meta[name] = fetch(url)
        summary = summarise(data)

        with open(log_path, 'a') as log:
            log.write(json.dumps({'t': now.isoformat(timespec='seconds'), 'poll': poll, **summary, 'meta': meta}) + '\n')

        # Anything a viewer would notice changing, on either feed.
        state = (summary['mls_status'], summary['mls_score'], summary['espn_status'], summary['espn_score'],
                 summary['espn_board_status'], summary['espn_board_score'])
        if state != last_state or time.time() - last_snapshot >= SNAPSHOT_EVERY_SECONDS:
            stamp = now.strftime('%H%M%S')
            with open(os.path.join(out_dir, f'snap-{stamp}.json'), 'w') as snap:
                json.dump({'t': now.isoformat(timespec='seconds'), 'data': data}, snap)
            last_snapshot = time.time()
            last_state = state

        print(now.strftime('%H:%M:%S'), 'MLS', summary['mls_status'], summary['mls_minute'], summary['mls_score'],
              '| ESPN', summary['espn_status'], summary['espn_clock'], summary['espn_score'], flush=True)

        mls_done = summary['mls_status'] in ('finalWhistle', 'abandoned', 'cancelled', 'postponed')
        espn_done = (summary['espn_status'] or '').startswith(('STATUS_FULL_TIME', 'STATUS_FINAL'))
        if mls_done and espn_done:
            # One more round a few minutes on: does post-match data get revised?
            if poll > 1:
                time.sleep(240)
                for name, url in SOURCES.items():
                    data[name], meta[name] = fetch(url)
                with open(os.path.join(out_dir, 'snap-final.json'), 'w') as snap:
                    json.dump({'t': datetime.now(timezone.utc).isoformat(timespec='seconds'), 'data': data}, snap)
            break
        time.sleep(POLL_SECONDS)

    print('done:', poll, 'polls ->', out_dir)


if __name__ == '__main__':
    main()
