import { lazy, Suspense, useState } from 'react';
import { Link, useParams } from 'react-router';
import { CartridgeLab, Cover, RecordCollection, Scene, Scenes, useReducedMotion } from '../../../packages/ui/environments';
import { AdGallery, CountdownDemo, RadioDemo } from './demos';
import content from './content.json';
import { projects } from './projects';

const GlitchText = lazy(() => import('../../../packages/ui/react-bits/GlitchText'));
const PixelTransition = lazy(() => import('../../../packages/ui/react-bits/PixelTransition'));
const practice = ['WordPress', 'PHP', 'JavaScript', 'React', 'HTML / CSS', 'APIs', 'Broadcasting', 'Advertising', 'Performance', 'Security'];

function Page({ title, label, intro, children }) {
  return <section className="page frame">
    {label && <p className="eyebrow">{label}</p>}
    <h1>{title}</h1>
    {intro && <p className="page-intro">{intro}</p>}
    {children}
  </section>;
}

function Demo({ plugin }) {
  return plugin.demo === 'radio' ? <RadioDemo /> : <CountdownDemo />;
}

function Lab({ compact }) {
  return <CartridgeLab plugins={content.plugins} compact={compact} renderDemo={plugin => <Demo key={plugin.id} plugin={plugin} />}
    renderLink={plugin => <Link className="text-link" to={'/plugins/' + plugin.id}>Plugin details ↗</Link>} />;
}

function ProjectSiteLink({ project, className = 'text-link' }) {
  return <a className={className} href={project.url} target="_blank" rel="noopener noreferrer"
    aria-label={`Visit ${project.title} website (opens in a new tab)`}>Visit site <span aria-hidden="true">↗</span></a>;
}

export function Home() {
  return <Scenes>
    <section className="hero" aria-labelledby="hero-title">
      <Scene kind="heat" />
      <div className="hero-content frame">
        <p className="eyebrow">Interactive exhibition</p>
        <h1 id="hero-title" aria-label="Built to be different.">Built to be<br /><strong>different</strong></h1>
        <p className="hero-copy">Web development. Digital experiences. Creative technology.</p>
        <Link className="cta" to="/#selected-work">Explore work <span aria-hidden="true">↗</span></Link>
      </div>
    </section>
    <RecordCollection projects={projects} renderLink={project => <ProjectSiteLink project={project} />} />
    <Lab compact />
    <div className="frame">
      <section className="waypoint">
        <div><p className="section-label"><em>03</em> / Broadcasting</p><h2>Broadcast studio</h2><p>Listen to the local demo signal and carry it through the exhibition.</p></div>
        <div><RadioDemo /><Link className="text-link" to="/radio">Visit the studio ↗</Link></div>
      </section>
      <section className="waypoint">
        <div><p className="section-label"><em>04</em> / Commercial</p><h2>Commercial gallery</h2><p>Explore standard placements, creative rotation, scheduling, and demo measurement.</p></div>
        <Link className="cta" to="/advertising">Explore ad formats ↗</Link>
      </section>
      <section className="waypoint">
        <div><h2>Shane Sarkhot</h2><p>Web developer and digital experience creator.</p><Practice /></div>
        <div className="waypoint-links"><Link className="text-link" to="/about">About ↗</Link><Link className="text-link" to="/contact">Contact ↗</Link></div>
      </section>
    </div>
  </Scenes>;
}

export function Projects() {
  const [category, setCategory] = useState('all');
  const categories = [...new Set(projects.map(item => item.category))];
  return <Page title="Selected work" label="The collection" intro="A selection of websites I’ve worked on.">
    <label className="filter-control">Filter by category <select value={category} onChange={event => setCategory(event.target.value)}>
      <option value="all">All categories</option>{categories.map(item => <option key={item}>{item}</option>)}
    </select></label>
    <div className="project-list">{projects.filter(item => category === 'all' || item.category === category).map(item =>
      <article key={item.id}>
        <Link to={'/projects/' + item.id} className="project-link" aria-label={`${item.title} project details`}><Cover item={item} /></Link>
        <p>{item.summary}</p>
        <ProjectSiteLink project={item} />
      </article>)}</div>
  </Page>;
}

export function ProjectDetail() {
  const { id } = useParams();
  const project = projects.find(item => item.id === id) || content.exhibits.find(item => item.id === id);
  if (!project) return <Missing />;
  if (project.url) {
    return <Page title={project.title} label={project.category} intro={project.summary}>
      <div className="case-layout"><Cover item={project} /><ProjectSiteLink project={project} className="cta case-visit" /></div>
      <p><Link className="text-link" to="/projects">← All work</Link></p>
    </Page>;
  }
  const demoLinks = { 'neon-arc': ['/playground', 'Visit the experimental lab'], 'portfolio-radio': ['/radio', 'Visit the broadcast studio'], 'commercial-gallery': ['/advertising', 'Open the ad gallery'] };
  const [destination, action] = demoLinks[id];
  return <Page title={project.title} label={project.category} intro={project.summary}>
    <div className="case-layout"><Cover item={project} /><div><h2>What you can try</h2>
      <ul className="feature-list">{project.features.map(feature => <li key={feature}>{feature}</li>)}</ul>
      <Link className="cta" to={destination}>{action} ↗</Link></div></div>
    <p><Link className="text-link" to="/projects">← All work</Link></p>
  </Page>;
}

export function Plugins() {
  return <Scenes><Lab /><section className="page frame plugin-index" aria-label="Plugin details">
    <div className="plugin-grid">{content.plugins.map(item => <article key={item.id}>
      <h2><Link to={'/plugins/' + item.id}>{item.title}</Link></h2><p>{item.summary}</p><small>{item.author} · {item.version}</small>
    </article>)}</div>
  </section></Scenes>;
}

export function PluginDetail() {
  const { id } = useParams();
  const plugin = content.plugins.find(item => item.id === id);
  return plugin ? <Page title={plugin.title} label="Plugin laboratory" intro={plugin.summary}>
    <p>{plugin.author} · {plugin.version}</p>
    <div className="demo-panel"><Demo plugin={plugin} /></div>
    <p><Link className="text-link" to="/plugins">← All plugins</Link></p>
  </Page> : <Missing />;
}

export function Radio() {
  return <Page title="Broadcast studio" label="Portfolio Radio"
    intro={content.radio.streamUrl ? 'Listen to Portfolio Radio from any page in the exhibition.' : 'The live stream is awaiting configuration. Try the original local test signal while exploring the exhibition.'}>
    <div className="demo-panel station-panel"><h2>Portfolio Radio</h2><RadioDemo /></div>
  </Page>;
}

export function Advertising() {
  return <Page title="Commercial gallery" label="Advertising" intro="Preview six standard display placements. Campaigns are fictional and the counters track this browser session only.">
    <AdGallery />
  </Page>;
}

function Experiment({ name, paused, children }) {
  const [opened, setOpened] = useState(false);
  return <details className="experiment" onToggle={event => setOpened(event.currentTarget.open)}><summary>{name}</summary>
    {opened && (paused ? <p>Motion paused.</p> : <Suspense fallback={<p>Loading experiment…</p>}>{children}</Suspense>)}
  </details>;
}

export function Playground() {
  const [paused, setPaused] = useState(false);
  const reduced = useReducedMotion();
  const blocked = paused || reduced;
  return <Page title="Experimental lab" label="Playground" intro="Open a motion study to try it.">
    <label className="filter-control"><input type="checkbox" checked={blocked} disabled={reduced} onChange={event => setPaused(event.target.checked)} /> Pause motion{reduced && ' · set by your device'}</label>
    <Experiment name="Glitch Text" paused={blocked}><GlitchText mode="rgb" offset={4} intensity={0.35} flicker={false}
      shadowColors={['#9B6BFF', '#B6FF4D']} className="glitch-preview">Neon Arc</GlitchText></Experiment>
    <Experiment name="Pixel Transition" paused={blocked}><PixelTransition trigger="click" pattern="ripple" pixelShape="rounded"
      gridSize={24} pixelColor="#9B6BFF" aspectRatio="3 / 1" firstContent={<span className="pixel-preview">Switch arc colors</span>}
      secondContent={<span className="pixel-preview pixel-alt">Restore arc colors</span>} /></Experiment>
  </Page>;
}

function Practice() {
  return <ul className="practice">{practice.map(skill => <li key={skill}>{skill}</li>)}</ul>;
}

export function About() {
  return <Page title="Shane Sarkhot" label="About" intro="Web developer and digital experience creator. Neon Arc brings together creative frontend development, plugin design, digital broadcasting, and advertising demonstrations.">
    <h2>Areas of practice</h2><Practice /><p><Link className="text-link" to="/contact">Get in touch ↗</Link></p>
  </Page>;
}

export function Contact() {
  const approvedEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(content.contactEmail) ? content.contactEmail : '';
  return <Page title="Contact" intro={approvedEmail ? 'Get in touch about web development or digital experiences.' : 'Contact details will be available when the portfolio is launched.'}>
    {approvedEmail && <a className="cta" href={'mailto:' + approvedEmail}>Email Shane ↗</a>}
  </Page>;
}

export function Missing() {
  return <Page title="This exhibit is missing"><Link className="text-link" to="/">Back to the exhibition</Link></Page>;
}
