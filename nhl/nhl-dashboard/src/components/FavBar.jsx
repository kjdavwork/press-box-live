import { useState } from 'react';

// v1.15.0: up to 5 favorite teams, as in the other apps (Gridiron Live V37's
// pattern; copied, not shared). The first is the main team (★). A row of logos
// switches My Team between them; + Add a team adds one; Edit shows ☆ (make
// main) and ✕ (remove). NHL Live is built around a team, so the last one can't
// be removed (only replaced: add another, then remove it).

export const MAX_FAVS = 5;
const CODE = /^[A-Z]{3}$/;

/** The stored list: a JSON list (["TBL","EDM"]); the old single code reads as a one-team list; none = TBL. */
export const readFavTeams = (raw) => {
  const s = raw?.trim();
  if (!s) return ['TBL'];
  if (!s.startsWith('[')) return CODE.test(s) ? [s] : ['TBL'];
  try {
    const v = JSON.parse(s);
    const list = Array.isArray(v) ? [...new Set(v.map(String).filter(x => CODE.test(x)))].slice(0, MAX_FAVS) : [];
    return list.length ? list : ['TBL'];
  } catch { return ['TBL']; }
};

/** options: [{ id, name, abbr, group, logo }] */
export function FavBar({ options, favIds, viewId, onView, onSetFavs }) {
  const [editing, setEditing] = useState(false);
  const byId = new Map(options.map(o => [o.id, o]));
  const groups = [...new Set(options.map(o => o.group))];
  const add = (id) => {
    if (!id || favIds.includes(id) || favIds.length >= MAX_FAVS) return;
    onSetFavs([...favIds, id]);
    onView(id);
  };
  const remove = (id) => { if (favIds.length > 1) onSetFavs(favIds.filter(x => x !== id)); };
  const makeMain = (id) => onSetFavs([id, ...favIds.filter(x => x !== id)]);
  return (
    <div className="favbar">
      <span className="fb-label">{`My teams · ${favIds.length} of ${MAX_FAVS}`}</span>
      {favIds.map((id, i) => {
        const o = byId.get(id);
        if (!o) return null;
        return (
          <span key={id} className={`fb-chip${id === viewId ? ' on' : ''}`}>
            <button className="fb-team" onClick={() => onView(id)} aria-pressed={id === viewId} title={i === 0 ? `${o.name} (main team)` : o.name}>
              {o.logo}{o.abbr}{i === 0 && <span className="fb-star" aria-label="main team">★</span>}
            </button>
            {editing && i > 0 && <button className="fb-x" onClick={() => makeMain(id)} title={`Make ${o.name} the main team`} aria-label={`Make ${o.name} the main team`}>☆</button>}
            {editing && favIds.length > 1 && <button className="fb-x" onClick={() => remove(id)} title={`Remove ${o.name}`} aria-label={`Remove ${o.name}`}>✕</button>}
          </span>
        );
      })}
      {favIds.length < MAX_FAVS && (
        <select className="fb-add" value="" onChange={e => add(e.target.value)} aria-label="Add a team">
          <option value="">+ Add a team</option>
          {groups.map(g => (
            <optgroup key={g} label={g}>
              {options.filter(o => o.group === g && !favIds.includes(o.id)).map(o => <option key={o.id} value={o.id}>{o.name}</option>)}
            </optgroup>
          ))}
        </select>
      )}
      <button className="fb-edit" onClick={() => setEditing(e => !e)} aria-pressed={editing}>{editing ? 'Done' : 'Edit'}</button>
      {editing && <span className="fb-hint">☆ makes a team the main one (★, shown first). ✕ removes it; one team always stays.</span>}
    </div>
  );
}

/** The side panel's switch: small logos of the favorites, shown with two or more. */
export function FavMini({ options, favIds, viewId, onView }) {
  if (favIds.length < 2) return null;
  const byId = new Map(options.map(o => [o.id, o]));
  return (
    <div className="fb-mini">
      {favIds.map(id => { const o = byId.get(id); return o && (
        <button key={id} onClick={() => onView(id)} aria-pressed={id === viewId} title={o.name} aria-label={o.name}>{o.logo ?? o.abbr}</button>
      ); })}
    </div>
  );
}
