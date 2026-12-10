import { createContext, lazy, Suspense, useContext, useEffect, useRef, useState } from 'react';
import CardSwap, { Card } from './react-bits/CardSwap';
import './environments.css';

const Heatwave = lazy(() => import('./react-bits/Heatwave'));
const HoloMosaic = lazy(() => import('./react-bits/HoloMosaic'));
const motionPreference = '(prefers-reduced-motion: reduce)';
const SceneContext = createContext('');

export function useReducedMotion() {
  const [reduced, setReduced] = useState(() => matchMedia(motionPreference).matches);
  useEffect(() => {
    const query = matchMedia(motionPreference);
    const change = event => setReduced(event.matches);
    query.addEventListener('change', change);
    return () => query.removeEventListener('change', change);
  }, []);
  return reduced;
}

export function Scenes({ children, paused = false }) {
  const root = useRef(null);
  const reduced = useReducedMotion();
  const [active, setActive] = useState('');
  useEffect(() => {
    if (reduced || paused || navigator.connection?.saveData) return;
    const scenes = new Map();
    function choose() {
      let best = ['', 0];
      for (const [name, area] of scenes) if (area > best[1]) best = [name, area];
      setActive(document.hidden ? '' : best[0]);
    }
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        scenes.set(entry.target.dataset.scene, entry.isIntersecting ? entry.intersectionRect.height : 0);
      }
      choose();
    }, { threshold: [0, 0.15, 0.35, 0.6, 0.9, 1] });
    for (const scene of root.current.querySelectorAll('[data-scene]')) observer.observe(scene);
    document.addEventListener('visibilitychange', choose);
    return () => {
      observer.disconnect();
      document.removeEventListener('visibilitychange', choose);
      setActive('');
    };
  }, [paused, reduced]);
  return <SceneContext.Provider value={reduced || paused ? '' : active}><div ref={root}>{children}</div></SceneContext.Provider>;
}

const heatColors = ['#7A3CFF', '#9B6BFF', '#B6FF4D', '#FFCB12', '#9B6BFF'];
export function Scene({ kind }) {
  const active = useContext(SceneContext) === kind;
  const compact = matchMedia('(max-width: 650px)').matches;
  return <div className={'scene scene-' + kind} data-scene={kind} aria-hidden="true">
    {active && <Suspense fallback={null}>{kind === 'heat' ?
      <Heatwave colors={heatColors} source="bottom" backgroundColor="transparent" spacing={1.05}
        spread={1.18} stretch={1.45} sharpness={1.55} heat={1.24} speed={0.65} grain={0.31}
        fill={0.1} fade={0.2} mouseInteraction clickWave intro={false} dpr={compact ? 0.75 : 1} /> :
      <HoloMosaic color="#0B0B12" metalColor="#e8ebf1" spectrum="cool" tileSize={0.9}
        gap={0.08} scatter={0.3} tilt={0.35} saturation={0.42} intensity={0.8} ripple={0.4}
        glitter={0.35} sheen={0.55} grain={0.08} speed={0.3} opacity={0.72}
        fade={0.24} mouseInteraction flipOnClick dpr={compact ? 0.7 : 0.9} intro={false} />}</Suspense>}
  </div>;
}

export function Cover({ item }) {
  if (item.image) {
    return <div className="cover cover-site" style={{ '--cover-accent': item.accent }}>
      <div className="cover-mast"><strong>{item.title}</strong><span>{item.category}</span></div>
      <img src={item.image} srcSet={item.imageSmall ? `${item.imageSmall} 720w, ${item.image} 1280w` : undefined}
        sizes="(max-width: 680px) 90vw, (max-width: 1000px) 540px, 720px"
        alt="Homepage screenshot" loading="lazy" decoding="async" draggable={false} />
    </div>;
  }
  return <div className={'cover cover-' + item.art} style={{ '--cover-accent': item.accent }}>
    <div className="cover-art" aria-hidden="true"><i /><i /><i /><i /></div>
    <div className="cover-mast"><span>{item.title}</span><span aria-hidden="true">≋</span></div>
    <div className="cover-name"><span>{item.category}</span><strong>{item.title}</strong></div>
  </div>;
}

export function RecordCollection({ projects, renderLink }) {
  const deck = useRef(null);
  const [front, setFront] = useState(0);
  const reduced = useReducedMotion();
  const [compact, setCompact] = useState(() => matchMedia('(max-width: 680px)').matches);
  useEffect(() => {
    const query = matchMedia('(max-width: 680px)');
    const change = event => setCompact(event.matches);
    query.addEventListener('change', change);
    return () => query.removeEventListener('change', change);
  }, []);
  const current = projects[front] || projects[0];
  return <section className="collection frame" id="selected-work" aria-labelledby="record-heading">
    <div className="section-bar">
      <h2 id="record-heading"><em>01</em> / Selected work</h2>
      <span className="section-rule" aria-hidden="true" />
      <div className="record-controls" aria-label="Browse project sleeves">
        <span className="record-position" aria-live="polite"><b>{String(front + 1).padStart(2, '0')}</b> / {String(projects.length).padStart(2, '0')}<span className="screen-reader">{current.title}</span></span>
        <button type="button" aria-label="Previous project" onClick={() => deck.current?.prev()}>←</button>
        <button type="button" aria-label="Next project" onClick={() => deck.current?.next()}>→</button>
      </div>
    </div>
    <div className="record-stage" style={{ '--record-glow': current.accent }}>
      <CardSwap ref={deck} width={520} height={305} cardDistance={compact ? 60 : 195} verticalDistance={compact ? 24 : 15}
        depth={85} skewAmount={compact ? 4 : 0} fan={!compact} visibleCards={4} autoplay={false} draggable pauseOnHover
        hoverSpread={0.12} dim={0.43} cardRadius={9} intro={!reduced} onChange={setFront}>
        {projects.map(item => <Card key={item.id} className="record-sleeve" style={{ '--cover-accent': item.accent }}>
          <Cover item={item} />
        </Card>)}
      </CardSwap>
    </div>
    <div className="record-caption"><span>{current.summary}</span>{renderLink(current)}</div>
  </section>;
}

export function CartridgeLab({ plugins, renderDemo, renderLink, compact = false }) {
  const [selected, setSelected] = useState(null);
  const plugin = plugins.find(item => item.id === selected);
  return <section className="plugin-lab" aria-labelledby="lab-title">
    <Scene kind="mosaic" />
    <div className="frame lab-frame">
      <div className="section-bar">
        <p className="section-label"><em>{compact ? '02' : 'Laboratory'}</em>{compact && ' / Laboratory'}</p>
        <span className="section-rule" aria-hidden="true" />
      </div>
      <div className="lab-layout">
        <div>
          <h2 id="lab-title">Plug in<span>.</span></h2>
          <p>Connect a cartridge to try its interactive demo.</p>
          <div className="cartridges">
            {plugins.map(item => <button key={item.id} type="button" className="cartridge"
              style={{ '--cartridge-accent': item.accent }} aria-pressed={selected === item.id}
              aria-controls="cartridge-demo" onClick={() => setSelected(selected === item.id ? null : item.id)}>
              <span className="pins" aria-hidden="true" />
              <span className="cartridge-face"><strong>{item.title}</strong><small>{item.version}</small><i aria-hidden="true">///</i></span>
            </button>)}
          </div>
        </div>
        <div id="cartridge-demo" className="socket" data-connected={Boolean(plugin)}
          style={plugin ? { '--socket-light': plugin.accent } : undefined}>
          <p className="socket-status" role="status"><i aria-hidden="true" />{plugin ? plugin.title + ' connected' : 'Socket ready'}</p>
          {plugin ? <>
            <p>{plugin.summary}</p>
            {renderDemo(plugin)}
            <div className="socket-actions">{renderLink(plugin)} <button className="outline-button" type="button" onClick={() => {
              const control = document.querySelector('.cartridge[aria-pressed="true"]');
              setSelected(null);
              control?.focus();
            }}>Disconnect</button></div>
          </> : <div className="socket-slot" aria-hidden="true"><span /></div>}
        </div>
      </div>
    </div>
  </section>;
}
