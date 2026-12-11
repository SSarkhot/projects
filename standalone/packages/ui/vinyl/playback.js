const limit = 30;
const clamp = (value, max) => Math.max(0, Math.min(Number.isFinite(value) ? value : 0, max));

function sameOrigin(value) {
  if (!value) return '';
  try {
    const url = new URL(value, location.href);
    return url.origin === location.origin && ['http:', 'https:'].includes(url.protocol) ? url.href : '';
  } catch { return ''; }
}

function playable(tracks) {
  return tracks.map(track => {
    const valid = Number.isFinite(track.durationSeconds) && track.durationSeconds > 0 && track.durationSeconds <= limit;
    const source = valid ? sameOrigin(track.source) : '';
    return { ...track, source, artUrl: source ? sameOrigin(track.artUrl) : '' };
  });
}

export function createVinylPlayback(initialTracks = []) {
  const listeners = new Set();
  let tracks = playable(initialTracks);
  let audio;
  let beforePreview;
  let operation = 0;
  let cutOffTimer;
  let snapshot = {
    tracks, selectedId: tracks[0]?.id || '', playingId: '', mode: 'radio',
    status: 'idle', time: 0, duration: 0, volume: 1, muted: false,
  };
  const emit = (fields) => {
    if (Object.keys(fields).every(key => Object.is(fields[key], snapshot[key]))) return;
    snapshot = { ...snapshot, ...fields };
    listeners.forEach(listener => listener());
  };
  const trackById = id => tracks.find(track => track.id === id);
  const active = () => snapshot.mode === 'preview';
  const currentLimit = () => {
    const physical = Number.isFinite(audio?.duration) && audio.duration > 0 ? audio.duration : limit;
    return Math.min(limit, trackById(snapshot.playingId)?.durationSeconds || limit, physical);
  };

  function finish() {
    clearTimeout(cutOffTimer);
    emit({ status: 'ended', time: currentLimit() });
    audio.pause();
  }

  function updateTime() {
    if (!active()) return;
    clearTimeout(cutOffTimer);
    const end = currentLimit();
    if (audio.currentTime > end) audio.currentTime = end;
    if (audio.ended || audio.currentTime >= end) {
      if (snapshot.status !== 'ended') finish();
    } else {
      emit({ time: clamp(audio.currentTime, end) });
      if (snapshot.status === 'playing' && audio.playbackRate > 0) {
        cutOffTimer = setTimeout(updateTime, Math.max(20, (end - audio.currentTime) * 1000 / audio.playbackRate));
      }
    }
  }

  const handle = {
    volumechange: () => emit({ volume: audio.volume, muted: audio.muted }),
    playing: () => { if (active() && !audio.paused) { emit({ status: 'playing' }); updateTime(); } },
    waiting: () => { if (active() && !audio.paused && snapshot.status !== 'ended') emit({ status: 'loading' }); },
    pause: () => {
      if (!active()) return;
      clearTimeout(cutOffTimer);
      if (snapshot.status === 'playing') emit({ status: 'paused' });
    },
    loadedmetadata: () => { if (active()) { emit({ duration: currentLimit() }); updateTime(); } },
    durationchange: () => { if (active()) { emit({ duration: currentLimit() }); updateTime(); } },
    timeupdate: updateTime,
    seeking: updateTime,
    seeked: updateTime,
    ratechange: updateTime,
    ended: () => { if (active()) finish(); },
    error: () => { if (active() && audio.error) { clearTimeout(cutOffTimer); emit({ status: 'error' }); } },
  };

  function attach(element, options = {}) {
    if (!element || audio) return () => {};
    audio = element;
    beforePreview = options.beforePreview;
    for (const [name, handler] of Object.entries(handle)) audio.addEventListener(name, handler);
    handle.volumechange();
    return () => {
      clearTimeout(cutOffTimer);
      for (const [name, handler] of Object.entries(handle)) element.removeEventListener(name, handler);
      if (audio === element) audio = undefined;
    };
  }

  function setTracks(newTracks) {
    tracks = playable(newTracks);
    emit({ tracks, selectedId: trackById(snapshot.selectedId)?.id || tracks[0]?.id || '' });
  }

  function select(id) {
    if (trackById(id)) emit({ selectedId: id });
  }

  function browse(step) {
    if (!tracks.length) return;
    const index = tracks.findIndex(track => track.id === snapshot.selectedId);
    select(tracks[(index + step + tracks.length) % tracks.length].id);
  }

  async function play(id = snapshot.selectedId) {
    const track = trackById(id);
    if (!audio || !track?.source) return;
    const request = ++operation;
    const changed = !active() || snapshot.playingId !== id || audio.src !== track.source || snapshot.status === 'error';
    const replay = !changed && snapshot.status === 'ended';
    clearTimeout(cutOffTimer);
    if (changed) {
      const previousMode = snapshot.mode;
      emit({ mode: 'preview', playingId: id, status: 'loading', time: 0, duration: track.durationSeconds });
      if (previousMode === 'radio') beforePreview?.();
      audio.pause();
      audio.loop = false;
      audio.controls = false;
      audio.src = track.source;
    } else {
      if (replay) audio.currentTime = 0;
      emit({ status: 'loading' });
    }
    try { await audio.play(); }
    catch (error) {
      if (request === operation && active() && error.name !== 'AbortError') emit({ status: 'error' });
    }
  }

  function pause() {
    if (!audio || !active()) return;
    ++operation;
    clearTimeout(cutOffTimer);
    audio.pause();
    if (snapshot.status !== 'ended') emit({ status: 'paused' });
  }

  function release() {
    if (!audio || !active()) return false;
    ++operation;
    clearTimeout(cutOffTimer);
    emit({ mode: 'radio', status: 'idle', playingId: '', time: 0, duration: 0 });
    audio.pause();
    audio.removeAttribute('src');
    return true;
  }

  function seek(value) {
    if (!audio || !active() || audio.readyState === 0) return;
    const target = clamp(value, currentLimit());
    if (snapshot.status === 'ended' && target < currentLimit()) emit({ status: 'paused' });
    audio.currentTime = target;
    updateTime();
  }

  return {
    attach, setTracks, select, browse, play, pause, release, seek,
    volume(value) { if (audio) { audio.volume = clamp(value, 1); handle.volumechange(); } },
    mute() { if (audio) { audio.muted = !audio.muted; handle.volumechange(); } },
    getSnapshot: () => snapshot,
    subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener); },
  };
}
