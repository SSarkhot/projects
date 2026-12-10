import { useEffect, useRef, useState } from 'react';
import { useRadio } from './radio';
import content from './content.json';

export function RadioDemo() {
  const radio = useRadio();
  return <div className="radio-demo">
    <p>{radio.statusText}</p>
    <button type="button" className="cta" onClick={radio.toggle}>{radio.busy ? 'Pause' : 'Play ' + radio.label}</button>
  </div>;
}

const units = [
  ['Days', 365, '#FFCB12'], ['Hours', 24, '#9B6BFF'], ['Minutes', 60, '#B6FF4D'], ['Seconds', 60, '#F3F4F8'],
];
function savedTarget() {
  try {
    const time = Number(localStorage.getItem('neon-countdown-target'));
    if (time > 0) return time;
  } catch {}
  return Date.parse(content.countdownTarget);
}

export function CountdownDemo() {
  const [target, setTarget] = useState(savedTarget);
  const [now, setNow] = useState(Date.now);
  const [color, setColor] = useState('');
  const [size, setSize] = useState(112);
  const remaining = Math.max(0, Math.ceil((target - now) / 1000));
  const expired = remaining === 0;
  useEffect(() => {
    if (expired) return;
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [target, expired]);
  const values = [Math.floor(remaining / 86400), Math.floor(remaining / 3600) % 24, Math.floor(remaining / 60) % 60, remaining % 60];
  const displayDate = new Intl.DateTimeFormat('en-ZA', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Africa/Johannesburg' }).format(target);
  function changeTarget(event) {
    event.preventDefault();
    const input = new FormData(event.currentTarget).get('target');
    const next = Date.parse(input + ':00+02:00');
    if (!Number.isFinite(next)) return;
    setTarget(next);
    setNow(Date.now());
    try { localStorage.setItem('neon-countdown-target', String(next)); } catch {}
  }
  return <div className="countdown-demo">
    <p>Demo target <time dateTime={new Date(target).toISOString()}>{displayDate} SAST</time></p>
    {expired ? <p role="status">Countdown complete.</p> :
      <div className="countdown-rings" style={{ '--ring-size': size + 'px' }}>{units.map(([label, max, tint], i) =>
        <div key={label} className="countdown-ring" style={{ '--ring-progress': Math.min(100, values[i] / max * 100) + '%', '--ring-tint': color || tint }}>
          <span><strong>{String(values[i]).padStart(2, '0')}</strong><small>{label}</small></span>
        </div>)}</div>}
    <details>
      <summary>Configure demo</summary>
      <form onSubmit={changeTarget}>
        <label>Target date and time (SAST)<input type="datetime-local" name="target" required defaultValue={new Date(target + 7200000).toISOString().slice(0, 16)} /></label>
        <label>Ring color <input type="color" value={color || '#ffcb12'} onChange={event => setColor(event.target.value)} /></label>
        <label>Ring size <input type="range" min="58" max="128" value={size} onChange={event => setSize(Number(event.target.value))} /></label>
        <button type="submit" className="outline-button">Set demo target</button>
      </form>
    </details>
    <small>Countdown Timer · Immedia. Browser demonstration.</small>
  </div>;
}

const adSizes = [
  ['Large leaderboard', 970, 90], ['Leaderboard', 728, 90], ['Medium rectangle', 300, 250],
  ['Skyscraper', 160, 600], ['Large skyscraper', 300, 600], ['Mobile banner', 320, 50],
];
const creatives = [
  { title: 'Frequency Lab', offer: 'Find your frequency', color: '#B6FF4D' },
  { title: 'Night Frame', offer: 'Enter after dark', color: '#9B6BFF' },
  { title: 'Gold Signal', offer: 'Tune in to the next idea', color: '#FFCB12' },
];
const campaignStart = Date.parse('2027-01-10T00:00:00+02:00');
const campaignEnd = Date.parse('2027-01-25T00:00:00+02:00');
const previewTimes = { before: campaignStart - 1, active: campaignStart, after: campaignEnd };
const shown = new Set();
const sessionMetrics = { impressions: 0, clicks: 0 };

function AdSlot({ size, creative, onImpression, onClick, active }) {
  const ref = useRef(null);
  const [name, width, height] = size;
  useEffect(() => {
    if (!active || !window.IntersectionObserver) return;
    const id = name + ':' + creative.title;
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.intersectionRatio >= 0.5) && !shown.has(id)) {
        shown.add(id);
        onImpression();
      }
    }, { threshold: 0.5 });
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, [active, creative, name, onImpression]);
  return <article className="ad-example">
    <h2>{name} <small>{width} × {height}</small></h2>
    <button ref={ref} className="ad-creative" style={{ '--ad-width': width + 'px', '--ad-ratio': width + ' / ' + height, '--ad-accent': creative.color }}
      type="button" onClick={onClick} disabled={!active} aria-label={active ? creative.title + ' demo advert, ' + name : undefined}>
      {active ? <><small>Fictional campaign</small><strong>{creative.title}</strong><span>{creative.offer} ↗</span></> : <span>Outside campaign schedule</span>}
    </button>
  </article>;
}

export function AdGallery() {
  const [index, setIndex] = useState(0);
  const [rotating, setRotating] = useState(false);
  const [schedule, setSchedule] = useState('active');
  const [metrics, setMetrics] = useState(() => ({ ...sessionMetrics }));
  const active = previewTimes[schedule] >= campaignStart && previewTimes[schedule] < campaignEnd;
  const advance = () => setIndex(previous => (previous + 1) % creatives.length);
  useEffect(() => {
    if (!active || !rotating) return;
    const timer = setInterval(() => {
      if (!document.hidden) setIndex(previous => (previous + 1) % creatives.length);
    }, 6500);
    return () => clearInterval(timer);
  }, [active, rotating]);
  const count = key => {
    sessionMetrics[key] += 1;
    setMetrics({ ...sessionMetrics });
  };
  return <>
    <div className="ad-controls">
      <button type="button" className="outline-button" onClick={advance} disabled={!active}>Next creative</button>
      <label><input type="checkbox" checked={rotating} onChange={event => setRotating(event.target.checked)} /> Auto rotate</label>
      <label>Preview schedule <select value={schedule} onChange={event => setSchedule(event.target.value)}>
        <option value="active">10–24 Jan 2027 (active)</option><option value="before">Before campaign</option><option value="after">After campaign</option>
      </select></label>
      <span role="status">Demo session · {metrics.impressions} impressions · {metrics.clicks} clicks</span>
    </div>
    <div className="ad-gallery">{adSizes.map((size, i) => <AdSlot key={size[0]} size={size}
      creative={creatives[(index + i) % creatives.length]} active={active}
      onClick={() => count('clicks')} onImpression={() => count('impressions')} />)}</div>
  </>;
}
