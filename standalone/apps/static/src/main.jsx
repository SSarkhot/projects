import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { HashRouter, Link, NavLink, Route, Routes, useLocation, useNavigationType } from 'react-router';
import { VinylRoom } from '../../../packages/ui/vinyl/VinylRoom';
import CardSwap, { Card } from '../../../packages/ui/react-bits/CardSwap';
import { RadioShell, vinylPlayer } from './radio';
import { Home, Projects, ProjectDetail, Plugins, PluginDetail, Radio, Advertising, Playground, About, Contact, Missing } from './views';
import '../../../packages/ui/exhibition.css';

const menu = [
  ['/projects', 'Work'], ['/plugins', 'Plugins'], ['/radio', 'Radio'], ['/vinyl-room', 'Vinyl Room'],
  ['/advertising', 'Advertising'], ['/playground', 'Lab'], ['/about', 'About'], ['/contact', 'Contact'],
];
const scrollPositions = new Map();

function Shell() {
  const location = useLocation();
  const navigation = useNavigationType();
  const [menuOpen, setMenuOpen] = useState(false);
  useEffect(() => {
    setMenuOpen(false);
    const routeName = menu.find(([path]) => location.pathname.startsWith(path))?.[1];
    document.title = routeName ? routeName + ' · Neon Arc' : 'Neon Arc · Shane Sarkhot';
    const main = document.getElementById('main-content');
    const section = document.getElementById(location.hash.slice(1));
    main.focus({ preventScroll: true });
    window.scrollTo(0, navigation === 'POP' ? scrollPositions.get(location.key) || 0 : 0);
    if (section) section.scrollIntoView();
    const remember = () => {
      scrollPositions.set(location.key, window.scrollY);
      if (scrollPositions.size > 100) scrollPositions.delete(scrollPositions.keys().next().value);
    };
    window.addEventListener('scroll', remember, { passive: true });
    return () => window.removeEventListener('scroll', remember);
  }, [location, navigation]);

  return <RadioShell>
    <button className="skip-link" onClick={() => document.getElementById('main-content').focus()}>Skip to content</button>
    <header className="site-header">
      <Link to="/" className="identity" onClick={() => setMenuOpen(false)}>Shane Sarkhot <span aria-hidden="true">/</span> <b>Neon Arc</b></Link>
      <button type="button" className="menu-toggle" aria-controls="site-navigation" aria-expanded={menuOpen}
        onClick={() => setMenuOpen(!menuOpen)}>{menuOpen ? 'Close' : 'Menu'}</button>
      <nav id="site-navigation" className={menuOpen ? 'navigation open' : 'navigation'} aria-label="Main navigation"
        onKeyDown={event => { if (event.key === 'Escape') { setMenuOpen(false); document.querySelector('.menu-toggle').focus(); } }}>
        {menu.map(([url, name]) => <NavLink key={url} to={url} onClick={() => setMenuOpen(false)}>{name}{name === 'Contact' && ' ↗'}</NavLink>)}
      </nav>
    </header>
    <main id="main-content" tabIndex={-1}>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/projects" element={<Projects />} />
        <Route path="/projects/:id" element={<ProjectDetail />} />
        <Route path="/plugins" element={<Plugins />} />
        <Route path="/plugins/:id" element={<PluginDetail />} />
        <Route path="/radio" element={<Radio />} />
        <Route path="/vinyl-room" element={<VinylRoom player={vinylPlayer} CardSwap={CardSwap} Card={Card} />} />
        <Route path="/advertising" element={<Advertising />} />
        <Route path="/playground" element={<Playground />} />
        <Route path="/about" element={<About />} />
        <Route path="/contact" element={<Contact />} />
        <Route path="*" element={<Missing />} />
      </Routes>
    </main>
    <footer className="site-footer"><span>Neon Arc / Shane Sarkhot</span><Link to="/contact">Contact ↗</Link></footer>
  </RadioShell>;
}

createRoot(document.getElementById('root')).render(<HashRouter><Shell /></HashRouter>);
