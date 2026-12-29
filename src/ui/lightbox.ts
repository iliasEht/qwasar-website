import { SCREENS, screen, srcOf, srcsetOf, type ScreenName } from '../config/appScreens';
import { openDialog } from './dialog';

/** Vergrößerte Ansicht eines App-Bildes in voller Auflösung; Antippen wechselt zwischen eingepasst und Originalgröße. */
export function mountLightbox(current: () => ScreenName) {
  const dlg = document.getElementById('lightbox') as HTMLDialogElement;
  const img = document.getElementById('lightbox-img') as HTMLImageElement;
  let opener: HTMLElement | null = null, backY = 0;
  // Schließen: Fokus zurück auf das auslösende Element, die Seite steht an derselben Stelle wie zuvor.
  dlg.addEventListener('close', () => {
    dlg.classList.remove('is-zoomed');
    if (Math.abs(window.scrollY - backY) > 1) window.scrollTo({ top: backY, behavior: 'instant' });
    opener?.focus({ preventScroll: true }); opener = null;
  });
  const show = (name: ScreenName) => {
    const m = screen(name);
    backY = window.scrollY;
    dlg.classList.remove('is-zoomed');
    img.srcset = srcsetOf(name); img.sizes = '(max-width: 700px) 190vw, 1206px'; img.src = srcOf(name, 1206);
    img.width = m.width; img.height = m.height; img.alt = SCREENS[name].alt;
    dlg.setAttribute('aria-label', `Vergrößerte App-Ansicht: ${SCREENS[name].label}`);
    openDialog(dlg);
    dlg.querySelector<HTMLElement>('.lightbox-scroll')!.scrollTo(0, 0);
  };
  document.addEventListener('click', (e) => {
    const el = (e.target as Element).closest<HTMLElement>('[data-zoom], [data-zoom-current]');
    if (!el) return;
    opener = el;
    if (el.hasAttribute('data-zoom-current')) return show(current());
    // In der Ernährungsszene wird die Ansicht gezeigt, die gerade zu sehen ist.
    const full = el.dataset.zoomFull as ScreenName | undefined;
    show(full && document.body.classList.contains('nutri-full') ? full : (el.dataset.zoom as ScreenName));
  });
  img.addEventListener('click', () => dlg.classList.toggle('is-zoomed'));
}
