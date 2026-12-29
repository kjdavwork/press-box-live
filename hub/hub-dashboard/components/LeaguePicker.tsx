import React from 'react';
import { SPORTS } from '../utils/links';
import { SOCCER_LEAGUES, setSoccerLeague, setSport } from '../utils/leagues';

/** V9: which leagues the front page shows. Each change applies at once; the page behind updates as boxes are ticked. */
export const LeaguePicker: React.FC<{
  dialog: React.RefObject<HTMLDialogElement | null>;
  hidden: string[];
  onChange: (hidden: string[]) => void;
}> = ({ dialog, hidden, onChange }) => {
  const soccerOn = SOCCER_LEAGUES.filter(l => !hidden.includes('soccer') && !hidden.includes(l.slug));
  const someSoccer = soccerOn.length > 0 && soccerOn.length < SOCCER_LEAGUES.length;
  return (
    // A click on the dialog itself, not its contents, is on the backdrop.
    <dialog ref={dialog} className="picker" aria-labelledby="picker-title" onClick={e => { if (e.target === e.currentTarget) e.currentTarget.close(); }}>
      <div className="picker-in">
        <div className="picker-h">
          <h2 id="picker-title">Leagues</h2>
          {hidden.length > 0 && <button type="button" onClick={() => onChange([])}>Show all</button>}
          <button type="button" className="done" onClick={() => dialog.current?.close()}>Done</button>
        </div>
        <p>Uncheck a league to hide it from this page. Your own teams’ games still show in My Teams.</p>
        <ul>
          {SPORTS.map(s => (
            <li key={s.key} className={`s-${s.key}`}>
              <label>
                <input
                  type="checkbox"
                  checked={!hidden.includes(s.key) && !(s.key === 'soccer' && someSoccer)}
                  ref={el => { if (el) el.indeterminate = s.key === 'soccer' && someSoccer; }}
                  onChange={e => onChange(setSport(hidden, s.key, e.target.checked))}
                />
                {s.sport}
              </label>
              {s.key === 'soccer' && (
                <ul aria-label="Soccer leagues">
                  {SOCCER_LEAGUES.map(l => (
                    <li key={l.slug}>
                      <label>
                        <input type="checkbox" checked={soccerOn.includes(l)} onChange={e => onChange(setSoccerLeague(hidden, l.slug, e.target.checked))} />
                        {l.name}
                      </label>
                    </li>
                  ))}
                </ul>
              )}
            </li>
          ))}
        </ul>
      </div>
    </dialog>
  );
};
