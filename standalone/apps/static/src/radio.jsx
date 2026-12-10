import { createContext, useContext, useRef, useState } from 'react';
import content from './content.json';
import testSignal from './test-signal.wav?url';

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

export function RadioShell({ children }) {
  const audio = useRef(null);
  const [prefs, setPrefs] = useState(preferences);
  const [status, setStatus] = useState('idle');
  const stream = approvedStream();
  const busy = status === 'playing' || status === 'loading';
  const label = stream ? 'live radio' : 'demo signal';
  const error = 'Playback unavailable. Check the connection and try again.';

  function update(next) {
    if (!audio.current) return;
    audio.current.volume = next.volume;
    audio.current.muted = next.muted;
    setPrefs(next);
    try { localStorage.setItem('neon-arc-radio', JSON.stringify(next)); } catch {}
  }

  async function toggle() {
    const player = audio.current;
    if (!player) return;
    if (busy) {
      player.pause();
      setStatus('paused');
      return;
    }
    if (!player.hasAttribute('src') || player.error) player.src = stream || testSignal;
    player.volume = prefs.volume;
    player.muted = prefs.muted;
    setStatus('loading');
    try {
      await player.play();
    } catch (failure) {
      if (failure.name !== 'AbortError') setStatus('error');
    }
  }

  function stop() {
    const player = audio.current;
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
  return <RadioContext.Provider value={{ toggle, stop, busy, label, status, statusText }}>
    {children}
    <aside className="radio-dock" aria-label="Portfolio Radio player">
      <audio ref={audio} id="portfolio-audio" preload="none" loop={!stream}
        onPlaying={() => setStatus('playing')}
        onWaiting={() => setStatus('loading')}
        onPause={event => { if (event.currentTarget.hasAttribute('src') && !event.currentTarget.error) setStatus('paused'); }}
        onError={() => setStatus('error')} />
      <button type="button" className="radio-play" onClick={toggle} aria-label={busy ? 'Pause ' + label : 'Play ' + label}>{busy ? 'Ⅱ' : '▶'}</button>
      <div className="radio-identity">
        <strong>{content.radio.name} <span aria-hidden="true">//</span></strong>
        <span className="radio-status" role="status">{statusText}</span>
      </div>
      <div className={'radio-wave' + (status === 'playing' ? ' is-playing' : '')} aria-hidden="true">
        {wave.map((height, i) => <i key={i} style={{ '--bar': height + 'px', '--index': i }} />)}
      </div>
      <div className="radio-controls">
        <button type="button" aria-label={prefs.muted ? 'Unmute radio' : 'Mute radio'} onClick={() => update({ ...prefs, muted: !prefs.muted })}>{prefs.muted ? 'Muted' : 'Mute'}</button>
        <input aria-label="Radio volume" type="range" min="0" max="1" step="0.01" value={prefs.volume} onChange={event => update({ ...prefs, volume: Number(event.target.value) })} />
        <button type="button" disabled={status === 'idle'} onClick={stop}>Stop</button>
      </div>
    </aside>
  </RadioContext.Provider>;
}
