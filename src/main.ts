import './styles/main.css';
import { App } from './app/app';
import type { ViewName } from './views/types';
import { mountGlyphs } from './ui/glyphs';
import { mountDialogs } from './ui/dialog';
import { mountLightbox } from './ui/lightbox';
import { mountFaq } from './ui/faq';
import { mountWaitlist } from './ui/waitlist';

if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
let navHold = 0;
document.documentElement.classList.add('js');
mountGlyphs(document);
mountDialogs();
mountFaq();
mountWaitlist();

const app = new App();
mountLightbox(() => app.currentScreen());

// Interne Navigation ohne Neuladen der Seite.
document.addEventListener('click', (e) => {
  if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  const a = (e.target as Element).closest<HTMLAnchorElement>('a[href]');
  if (!a || a.target === '_blank' || a.origin !== location.origin || a.hasAttribute('data-enter')) return;
  const go = a.dataset.go as ViewName | undefined, portal = a.dataset.portal as ViewName | undefined;
  const url = new URL(a.href);
  const byPath: ViewName = url.pathname.replace(/\/+$/, '').endsWith('/geschichte') ? 'story' : url.pathname.replace(/\/+$/, '').endsWith('/qwasar') ? 'qwasar' : 'gateway';
  e.preventDefault();
  // Nach einem Sprung über die Navigation bleibt sie sichtbar, bis der Besucher selbst weiterscrollt.
  navHold = performance.now() + 1600;
  document.getElementById('menu')!.classList.remove('is-open');
  toggle.setAttribute('aria-expanded', 'false');
  if (portal) app.go(portal, { via: 'portal' });
  else if (go) app.go(go, { via: go === 'gateway' ? 'nav' : 'portal' });
  else app.go(byPath, { via: 'nav', hash: url.hash });
});

// Navigation: zieht sich beim Herunterscrollen zurück, erscheint beim Hochscrollen und bei Tastaturfokus.
const nav = document.getElementById('nav')!, subnav = document.getElementById('menu')!;
const toggle = nav.querySelector<HTMLButtonElement>('.menu-toggle')!;
let lastY = 0;
window.addEventListener('scroll', () => {
  const y = window.scrollY;
  if (performance.now() < navHold) { lastY = y; nav.classList.remove('is-hidden'); return; }
  if (Math.abs(y - lastY) < 8) return;
  const hide = y > lastY && y > 140 && !subnav.classList.contains('is-open') && !document.body.classList.contains('in-flight');
  nav.classList.toggle('is-hidden', hide);
  lastY = y;
}, { passive: true });
window.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse' && e.clientY < 70) nav.classList.remove('is-hidden'); }, { passive: true });
toggle.addEventListener('click', () => {
  const open = !subnav.classList.contains('is-open');
  subnav.classList.toggle('is-open', open);
  toggle.setAttribute('aria-expanded', String(open));
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && subnav.classList.contains('is-open')) { subnav.classList.remove('is-open'); toggle.setAttribute('aria-expanded', 'false'); toggle.focus(); }
});

// Die 3D-Szene wird erst nach dem ersten Seitenaufbau geladen.
const start = () => void app.initGraphics();
if (document.readyState === 'complete') start(); else window.addEventListener('load', start, { once: true });
