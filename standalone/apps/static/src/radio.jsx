import { createContext, useContext, useEffect, useRef, useState } from 'react';
import content from './content.json';
import testSignal from './test-signal.wav?url';
import catalog from '../../../packages/ui/vinyl/catalog.json';
import { createVinylPlayback } from '../../../packages/ui/vinyl/playback';
import { useVinyl, VinylDock } from '../../../packages/ui/vinyl/VinylRoom';

const stream = approvedStream();
const playbackSource = stream || testSignal;
const label = stream ? 'live radio' : 'demo signal';

const RadioContext = createContext(null);
const wave = Array.from({ length: 54 }, (_, i) => Math.round(4 + 21 * Math.abs(Math.sin(i * 0.61) * Math.sin(i * 2.31))));

function preferences() {
  try {
    const saved = JSON.parse(localStorage.getItem('neon-arc-radio') || '{}');
    return {
      volume: Number.isFinite(saved.volume) ? Math.max(0, Math.min(1, saved.volume)) : 0.7,
      muted: saved.muted === true,
    };
  } catch {
    return { volume: 0.7, muted: false };
  }
}

function approvedStream() {
  try {
    const url = new URL(content.radio.streamUrl);
    return url.protocol === 'https:' && !url.username && !url.password ? url.href : '';
  } catch {
    return '';
  }
}

export const useRadio = () => useContext(RadioContext);
const publicTracks = __NEON_VINYL_PUBLIC_DEMO__ ? [...catalog, {
  id: 'neon-arc-demo', title: 'Original demo signal', artist: 'Neon Arc', album: null,
  durationSeconds: 24, accentColor: '#B6FF4D', source: testSignal,
  publicDistributionApproved: true, artworkPublicationApproved: false,
}] : catalog;
export const vinylPlayer = createVinylPlayback(publicTracks);
const ownsRadio = () => vinylPlayer.getSnapshot().mode === 'radio';

export function RadioShell({ children }) {
  const audio = useRef(null);
  const [prefs, setPrefs] = useState(preferences);
  const [status, setStatus] = useState('idle');
  const preview = useVinyl(vinylPlayer).mode === 'preview';
  const busy = !preview && (status === 'playing' || status === 'loading');
  const error = 'Playback unavailable. Check the connection and try again.';

  useEffect(() => {
    const player = audio.current;
    const saved = preferences();
    player.volume = saved.volume;
    player.muted = saved.muted;
    const detach = vinylPlayer.attach(player, { beforePreview: () => setStatus('idle') });
    const request = new AbortController();
    if (import.meta.env.DEV && __NEON_VINYL_PRIVATE__) {
      fetch(import.meta.env.BASE_URL + '__vinyl/library', { cache: 'no-store', signal: request.signal })
        .then(response => response.ok ? response.json() : [])
        .then(entries => { if (entries.length) vinylPlayer.setTracks(entries); })
        .catch(() => {});
    }
    return () => { request.abort(); detach(); };
  }, []);

  function persist(player) {
    const next = { volume: player.volume, muted: player.muted };
    setPrefs(next);
    try { localStorage.setItem('neon-arc-radio', JSON.stringify(next)); } catch {}
  }

  function updateVolume(value) {
    const player = audio.current;
    player.volume = value;
    persist(player);
  }

  async function toggle() {
    const player = audio.current;
    if (!player) return;
    const switched = vinylPlayer.release();
    if (!switched && busy) {
      player.pause();
      setStatus('paused');
      return;
    }
    if (!player.hasAttribute('src') || player.error) player.src = playbackSource;
    player.loop = !stream;
    setStatus('loading');
    try {
      await player.play();
    } catch (failure) {
      if (ownsRadio() && failure.name !== 'AbortError') setStatus('error');
    }
  }

  function stop() {
    const player = audio.current;
    vinylPlayer.release();
    player.pause();
    player.removeAttribute('src');
    player.load();
    setStatus('idle');
  }

  const statusText = {
    idle: stream ? 'Ready to listen' : 'Local demo signal',
    loading: 'Buffering…',
    playing: stream ? 'Live playback' : 'Demo signal playing',
    paused: 'Paused',
    error,
  }[status];
  return <RadioContext.Provider value={{ toggle, stop, busy, label, status, statusText, isLive: Boolean(stream) }}>
    {children}
    <aside className="radio-dock" aria-label={preview ? 'Persistent player' : 'Portfolio Radio player'}>
      <audio ref={audio} id="portfolio-audio" preload="none" controlsList="nodownload"
        onVolumeChange={event => persist(event.currentTarget)}
        onPlaying={() => { if (ownsRadio()) setStatus('playing'); }}
        onWaiting={() => { if (ownsRadio()) setStatus('loading'); }}
        onPause={event => { if (ownsRadio() && event.currentTarget.paused && event.currentTarget.hasAttribute('src') && !event.currentTarget.error) setStatus('paused'); }}
        onError={() => { if (ownsRadio()) setStatus('error'); }} />
      {preview ? <VinylDock player={vinylPlayer} onRadio={toggle} /> : <>
        <button type="button" className="radio-play" onClick={toggle} aria-label={busy ? 'Pause ' + label : 'Play ' + label}>{busy ? 'Ⅱ' : '▶'}</button>
        <div className="radio-identity">
          <strong>{content.radio.name} <span aria-hidden="true">//</span></strong>
          <span className="radio-status" role="status">{statusText}</span>
        </div>
        <div className={'radio-wave' + (status === 'playing' ? ' is-playing' : '')} aria-hidden="true">
          {wave.map((height, i) => <i key={i} style={{ '--bar': height + 'px', '--index': i }} />)}
        </div>
        <div className="radio-controls">
          <button type="button" aria-label={prefs.muted ? 'Unmute radio' : 'Mute radio'} onClick={() => { audio.current.muted = !prefs.muted; }}>{prefs.muted ? 'Muted' : 'Mute'}</button>
          <input aria-label="Radio volume" type="range" min="0" max="1" step="0.01" value={prefs.volume} onChange={event => { updateVolume(Number(event.target.value)); }} />
          <button type="button" disabled={status === 'idle'} onClick={stop}>Stop</button>
        </div>
      </>}
    </aside>
  </RadioContext.Provider>;
}
