import React, { useState } from 'react';

// Up to 5 favorite teams (2026-12, the same in each app as Gridiron Live V37;
// copied, not shared). The first is the main team (★): My Team opens on it.
// A row of logos switches the page between them; + Add a team adds one;
// Edit shows ☆ (make main) and ✕ (remove). Pitch Live's copy: one list across
// all leagues, so chips also come from `known` (favorites in other leagues).

export const MAX_FAVS = 5;

export interface FavOption { id: string; name: string; abbr: string; group: string; logo?: React.ReactNode }

/** The stored list: a JSON list (["12","5"]); an old single id reads as a one-team list. */
export const readFavList = (raw: string | null | undefined): string[] => {
  const s = raw?.trim();
  if (!s) return [];
  if (!s.startsWith('[')) return [s];
  try {
    const v = JSON.parse(s);
    return Array.isArray(v) ? [...new Set(v.map(String).filter(Boolean))].slice(0, MAX_FAVS) : [];
  } catch { return []; }
};

export const FavBar: React.FC<{ options: FavOption[]; known?: FavOption[]; addLabel?: string; favIds: string[]; viewId: string | null; onView: (id: string) => void; onSetFavs: (ids: string[]) => void }> =
  ({ options, known = [], addLabel = '+ Add a team', favIds, viewId, onView, onSetFavs }) => {
  const [editing, setEditing] = useState(false);
  const byId = new Map([...known, ...options].map(o => [o.id, o] as [string, FavOption]));
  const groups = [...new Set(options.map(o => o.group))];
  const add = (id: string) => {
    if (!id || favIds.includes(id) || favIds.length >= MAX_FAVS) return;
    onSetFavs([...favIds, id]);
    onView(id);
  };
  const remove = (id: string) => { const next = favIds.filter(x => x !== id); onSetFavs(next); if (!next.length) setEditing(false); };
  const makeMain = (id: string) => onSetFavs([id, ...favIds.filter(x => x !== id)]);
  return (
    <div className="favbar">
      <span className="fb-label">{favIds.length ? `My teams · ${favIds.length} of ${MAX_FAVS}` : 'Your teams'}</span>
      {favIds.map((id, i) => {
        const o = byId.get(id);
        if (!o) return null;
        return (
          <span key={id} className={`fb-chip${id === viewId ? ' on' : ''}`}>
            <button className="fb-team" onClick={() => onView(id)} aria-pressed={id === viewId} title={i === 0 ? `${o.name} (main team)` : o.name}>
              {o.logo}{o.abbr}{i === 0 && <span className="fb-star" aria-label="main team">★</span>}
            </button>
            {editing && i > 0 && <button className="fb-x" onClick={() => makeMain(id)} title={`Make ${o.name} the main team`} aria-label={`Make ${o.name} the main team`}>☆</button>}
            {editing && <button className="fb-x" onClick={() => remove(id)} title={`Remove ${o.name}`} aria-label={`Remove ${o.name}`}>✕</button>}
          </span>
        );
      })}
      {favIds.length < MAX_FAVS && (
        <select className="fb-add" value="" onChange={e => add(e.target.value)} aria-label="Add a team">
          <option value="">{addLabel}</option>
          {groups.map(g => (
            <optgroup key={g} label={g}>
              {options.filter(o => o.group === g && !favIds.includes(o.id)).map(o => <option key={o.id} value={o.id}>{o.name}</option>)}
            </optgroup>
          ))}
        </select>
      )}
      {favIds.length > 0 && <button className="fb-edit" onClick={() => setEditing(e => !e)} aria-pressed={editing}>{editing ? 'Done' : 'Edit'}</button>}
      {editing && <span className="fb-hint">☆ makes a team the main one (★, shown first). ✕ removes it.</span>}
    </div>
  );
};

/** The side panel's switch: small logos of the favorites, shown with two or more. */
export const FavMini: React.FC<{ options: FavOption[]; known?: FavOption[]; favIds: string[]; viewId: string | null; onView: (id: string) => void }> =
  ({ options, known = [], favIds, viewId, onView }) => {
  if (favIds.length < 2) return null;
  const byId = new Map([...known, ...options].map(o => [o.id, o] as [string, FavOption]));
  return (
    <div className="fb-mini">
      {favIds.map(id => { const o = byId.get(id); return o && (
        <button key={id} onClick={() => onView(id)} aria-pressed={id === viewId} title={o.name} aria-label={o.name}>{o.logo ?? o.abbr}</button>
      ); })}
    </div>
  );
};
