function PlayoffBracket({ bracketData, onSeriesClick, selectedSeriesKey }) {
  if (!bracketData || !bracketData.series) {
    return (
      <div className="playoff-bracket-empty">
        <p>Playoff bracket not available yet.</p>
        <p>Check back closer to playoff time!</p>
      </div>
    );
  }

  const { series, bracketTitle } = bracketData;
  
  // Group series by round
  const seriesByRound = series.reduce((acc, s) => {
    const round = s.playoffRound || 1;
    if (!acc[round]) acc[round] = [];
    acc[round].push(s);
    return acc;
  }, {});

  return (
    <div className="playoff-bracket-container">
      <div className="bracket-header">
        <h2 className="bracket-title">
          {bracketTitle?.default || "NHL Playoff Bracket"}
        </h2>
        {onSeriesClick && (
          <p className="bracket-hint">Click a series for details</p>
        )}
      </div>

      <div className="bracket-rounds">
        {[1, 2, 3, 4].map(roundNum => {
          const roundSeries = seriesByRound[roundNum] || [];
          if (roundSeries.length === 0) return null;

          const roundName = roundNum === 1 ? "First Round" :
                           roundNum === 2 ? "Second Round" :
                           roundNum === 3 ? "Conference Finals" :
                           "Stanley Cup Finals";

          return (
            <div key={roundNum} className="bracket-round">
              <h3 className="round-title">{roundName}</h3>
              <div className="round-series">
                {roundSeries.map((s, idx) => {
                  const seriesKey = `${s.topSeedTeam?.abbrev}-${s.bottomSeedTeam?.abbrev}`;
                  const isSelected = selectedSeriesKey === seriesKey;
                  return (
                    <div
                      key={idx}
                      className={`bracket-series ${onSeriesClick ? 'bracket-series-clickable' : ''} ${isSelected ? 'bracket-series-selected' : ''}`}
                      onClick={() => onSeriesClick && onSeriesClick(s, seriesKey)}
                    >
                      <div className="series-matchup">
                        {/* Top Seed */}
                        <div className={`team-line ${s.topSeedWins >= 4 ? 'series-winner' : ''}`}>
                          <div className="team-info">
                            <img 
                              src={s.topSeedTeam?.logo} 
                              alt={s.topSeedTeam?.abbrev}
                              className="bracket-team-logo"
                            />
                            <span className="team-abbrev">{s.topSeedTeam?.abbrev}</span>
                          </div>
                          <span className="team-wins">{s.topSeedWins}</span>
                        </div>

                        {/* Bottom Seed */}
                        <div className={`team-line ${s.bottomSeedWins >= 4 ? 'series-winner' : ''}`}>
                          <div className="team-info">
                            <img 
                              src={s.bottomSeedTeam?.logo} 
                              alt={s.bottomSeedTeam?.abbrev}
                              className="bracket-team-logo"
                            />
                            <span className="team-abbrev">{s.bottomSeedTeam?.abbrev}</span>
                          </div>
                          <span className="team-wins">{s.bottomSeedWins}</span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default PlayoffBracket;
