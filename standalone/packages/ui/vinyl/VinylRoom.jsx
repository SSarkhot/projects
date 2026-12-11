import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import './vinyl.css';

const viewKey = 'neon-arc-vinyl-view';
const durationText = (seconds, round = Math.floor) =>
  '0:' + String(round(Math.min(seconds || 0, 30))).padStart(2, '0');

export function useVinyl(player) {
  return useSyncExternalStore(player.subscribe, player.getSnapshot);
}

function artwork(track, className = '') {
  return <span className={'vinyl-art ' + className} style={{ '--vinyl-accent': track?.accentColor }}>
    {track?.artUrl ? <img src={track.artUrl} alt="" loading="lazy" decoding="async" draggable={false} /> : <span aria-hidden="true" />}
  </span>;
}

function action(player, state, track) {
  const busy = state.playingId === track?.id && ['playing', 'loading'].includes(state.status);
  return {
    label: busy ? 'Pause ' + (track?.title || 'preview') : state.playingId === track?.id && state.status === 'ended'
      ? 'Replay ' + (track?.title || 'preview') : 'Play ' + (track?.title || 'preview'),
    onClick: () => busy ? player.pause() : player.play(track.id),
    busy,
  };
}

function TrackPlay({ player, state, track }) {
  const control = action(player, state, track);
  return <button type="button" className="vinyl-button vinyl-primary" disabled={!track?.source} onClick={control.onClick}>
    <span aria-hidden="true">{control.busy ? 'Ⅱ' : '▶'}</span> {control.label}
  </button>;
}

function Rack({ player, state, CardSwap, Card }) {
  const deck = useRef(null);
  const currentId = useRef(state.tracks[0]?.id);
  const tracks = state.tracks;
  const [compact, setCompact] = useState(() => matchMedia('(max-width: 750px)').matches);
  useEffect(() => {
    const query = matchMedia('(max-width: 750px)');
    const resize = event => setCompact(event.matches);
    query.addEventListener('change', resize);
    return () => query.removeEventListener('change', resize);
  }, []);
  useEffect(() => {
    const index = tracks.findIndex(track => track.id === state.selectedId);
    if (index >= 0 && currentId.current !== state.selectedId) deck.current?.select(index);
  }, [state.selectedId, tracks]);

  function select(index) {
    const track = tracks[index];
    if (!track) return;
    currentId.current = track.id;
    player.select(track.id);
  }

  return <div className="vinyl-rack">
    <div className="vinyl-stage">
      <CardSwap ref={deck} width={335} height={325}
        cardDistance={compact ? 49 : 108} verticalDistance={compact ? 26 : 34}
        depth={70} visibleCards={compact ? 2 : 3} autoplay={false} draggable
        hoverSpread={0.13} dim={0.34} onChange={select} onCardClick={index => deck.current?.select(index)}>
        {tracks.map(track => <Card key={track.id} className="vinyl-card" style={{ '--vinyl-accent': track.accentColor }}>
          <div className="vinyl-record" aria-hidden="true" data-spinning={state.playingId === track.id && state.status === 'playing'}>
            {artwork(track, 'vinyl-label')}
          </div>
          <div className="vinyl-sleeve">
            {artwork(track, 'vinyl-cover')}
            <div><strong>{track.title}</strong><span>{track.artist}</span></div>
          </div>
        </Card>)}
      </CardSwap>
    </div>
    <div className="vinyl-browse" aria-label="Browse sleeves">
      <button type="button" className="vinyl-button" aria-label="Previous sleeve" onClick={() => deck.current?.prev()}>←</button>
      <span aria-live="polite">{tracks.findIndex(track => track.id === state.selectedId) + 1} / {tracks.length}</span>
      <button type="button" className="vinyl-button" aria-label="Next sleeve" onClick={() => deck.current?.next()}>→</button>
    </div>
  </div>;
}

function Playlist({ player, state }) {
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState('collection');
  const visible = useMemo(() => {
    const term = query.toLowerCase().trim();
    const entries = state.tracks.filter(track => [track.title, track.artist, track.album]
      .some(value => value?.toLowerCase().includes(term)));
    return sort === 'collection' ? entries : entries.sort((a, b) => a[sort].localeCompare(b[sort]));
  }, [state.tracks, query, sort]);
  return <div className="vinyl-playlist">
    <div className="vinyl-filters">
      <label>Search tracks <input type="search" value={query} onChange={event => setQuery(event.target.value)} /></label>
      <label>Sort by <select value={sort} onChange={event => setSort(event.target.value)}>
        <option value="collection">Collection order</option><option value="title">Title</option><option value="artist">Artist</option>
      </select></label>
    </div>
    {visible.length === 0 ? <p role="status">No tracks match your search.</p> : <table className="vinyl-table">
      <caption className="vinyl-visually-hidden">Vinyl Room playlist</caption>
      <thead><tr><th scope="col">#</th><th scope="col">Track</th><th scope="col" className="vinyl-album">Album</th><th scope="col">Preview</th></tr></thead>
      <tbody>{visible.map((track, index) => {
        const playing = state.playingId === track.id && state.status === 'playing';
        return <tr key={track.id} data-selected={state.selectedId === track.id}>
          <td>{index + 1}</td>
          <td><button type="button" className="vinyl-row-track" aria-pressed={state.selectedId === track.id} onClick={() => player.select(track.id)}>
            {artwork(track)}<span><strong>{track.title}</strong><small>{track.artist}{playing ? ' · Playing' : ''}</small></span>
          </button></td>
          <td className="vinyl-album">{track.album || '—'}</td>
          <td>{durationText(track.durationSeconds, Math.round)}<span className="vinyl-row-rights">{track.source ? '' : 'Unavailable'}</span></td>
        </tr>;
      })}</tbody>
    </table>}
  </div>;
}

function startingView() {
  try { return localStorage.getItem(viewKey) === 'playlist' ? 'playlist' : 'rack'; }
  catch { return 'rack'; }
}

export function VinylRoom({ player, CardSwap, Card }) {
  const state = useVinyl(player);
  const [mode, setMode] = useState(startingView);
  const selected = state.tracks.find(track => track.id === state.selectedId);
  const playing = state.tracks.find(track => track.id === state.playingId);
  const available = state.tracks.some(track => track.source);

  function changeView(view) {
    setMode(view);
    try { localStorage.setItem(viewKey, view); } catch { /* Optional preference. */ }
  }

  return <section className="vinyl-room" aria-labelledby="vinyl-room-title" style={{ '--vinyl-accent': selected?.accentColor }}>
    <header className="vinyl-heading">
      <div><p className="vinyl-kicker">Neon Arc / Record collection</p>
        <h1 id="vinyl-room-title">The Vinyl Room</h1>
        <p>Browse the sleeves or switch to the playlist. Hit play to hear a short excerpt.</p>
      </div>
      <div className="vinyl-view" role="group" aria-label="Collection view">
        <button type="button" aria-pressed={mode === 'rack'} onClick={() => changeView('rack')}><span aria-hidden="true">◉</span> Vinyl Rack</button>
        <button type="button" aria-pressed={mode === 'playlist'} onClick={() => changeView('playlist')}><span aria-hidden="true">☷</span> Playlist</button>
      </div>
    </header>
    {!available && <p className="vinyl-notice">The track list is available to browse. Audio previews and original artwork are unavailable here.</p>}
    <div className="vinyl-layout">
      <aside className="vinyl-selection" aria-label="Selected record">
        {artwork(selected, 'vinyl-selection-art')}
        {selected && <>
          <p className="vinyl-kicker">Selected record</p>
          <h2>{selected.title}</h2><p className="vinyl-artist">{selected.artist}{selected.album && ' · ' + selected.album}</p>
          <p className="vinyl-length">{Math.round(selected.durationSeconds)}-second preview</p>
          <TrackPlay player={player} state={state} track={selected} />
          {!selected.source && <p className="vinyl-caption">Preview unavailable</p>}
          {playing?.id === selected.id && state.status === 'error' && <p role="status" className="vinyl-caption">Playback unavailable. Try again.</p>}
          {selected.artUrl && <p className="vinyl-caption">{selected.album ? selected.album + ' cover supplied with this preview.' : 'Cover art supplied with this preview.'}</p>}
        </>}
        {playing && playing.id !== selected?.id && (
          <p className="vinyl-caption">Player · {playing.title} — {playing.artist}{state.status === 'playing' ? ' (playing)' : ''}</p>
        )}
      </aside>
      {state.tracks.length && mode === 'rack'
        ? <Rack player={player} state={state} CardSwap={CardSwap} Card={Card} />
        : <Playlist player={player} state={state} />}
    </div>
  </section>;
}

export function VinylDock({ player, onRadio }) {
  const state = useVinyl(player);
  const track = state.tracks.find(item => item.id === state.playingId);
  if (state.mode !== 'preview' || !track) return null;
  const control = action(player, state, track);
  const duration = Math.min(state.duration, 30);
  const status = { playing: 'Playing', loading: 'Buffering…', paused: 'Paused', ended: 'Preview ended', error: 'Playback unavailable' };
  const other = state.tracks.find(item => item.id === state.selectedId);
  return <section className="vinyl-transport" aria-label="Vinyl Room player">
    <div className="vinyl-now">{artwork(track)}
      <div><strong>{track.title}</strong><span>{track.artist}</span>
        <span role="status">{status[state.status]}{other?.id !== track.id && other ? ' · Selected: ' + other.title : ''}</span>
      </div>
    </div>
    <div className="vinyl-transport-main">
      <div className="vinyl-dock-buttons">
        <button type="button" className="vinyl-button" aria-label="Select previous track" onClick={() => player.browse(-1)}>←</button>
        <button type="button" className="vinyl-button vinyl-primary" aria-label={control.label} onClick={control.onClick}>{control.busy ? 'Ⅱ' : '▶'}</button>
        <button type="button" className="vinyl-button" aria-label="Select next track" onClick={() => player.browse(1)}>→</button>
        {other?.source && other.id !== track.id && <button type="button" className="vinyl-button" onClick={() => player.play(other.id)}>Play {other.title}</button>}
      </div>
      <div className="vinyl-seek">
        <span>{durationText(state.time, state.status === 'ended' ? Math.round : Math.floor)}</span>
        <input type="range" min={0} max={duration || 30} step="0.01" value={Math.min(state.time, duration)}
          aria-label="Seek preview" aria-valuetext={durationText(state.time) + ' of ' + durationText(duration, Math.round)}
          disabled={!duration || state.status === 'loading' || state.status === 'error'}
          onChange={event => player.seek(Number(event.target.value))} />
        <span>{durationText(duration, Math.round)}</span>
      </div>
    </div>
    <div className="vinyl-dock-buttons vinyl-level">
      <button type="button" className="vinyl-button" aria-label={state.muted ? 'Unmute preview' : 'Mute preview'} onClick={player.mute}>{state.muted ? 'Muted' : 'Mute'}</button>
      <input type="range" min={0} max={1} step="0.01" value={state.volume} aria-label="Preview volume" onChange={event => player.volume(Number(event.target.value))} />
      {onRadio && <button type="button" className="vinyl-button" onClick={onRadio}>Radio</button>}
    </div>
  </section>;
}
