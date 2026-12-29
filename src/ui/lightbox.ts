import { SCREENS, screen, srcOf, srcsetOf, type ScreenName } from '../config/appScreens';
import { openDialog } from './dialog';

/** Vergrößerte Ansicht eines App-Bildes in voller Auflösung; Antippen wechselt zwischen eingepasst und Originalgröße. */
export function mountLightbox(current: () => ScreenName) {
  const dlg = document.getElementById('lightbox') as HTMLDialogElement;
  const img = document.getElementById('lightbox-img') as HTMLImageElement;
  const show = (name: ScreenName) => {
    const m = screen(name);
    dlg.classList.remove('is-zoomed');
    img.srcset = srcsetOf(name); img.sizes = '(max-width: 700px) 190vw, 1206px'; img.src = srcOf(name, 1206);
    img.width = m.width; img.height = m.height; img.alt = SCREENS[name].alt;
    dlg.setAttribute('aria-label', `Vergrößerte App-Ansicht: ${SCREENS[name].label}`);
    openDialog(dlg);
  };
  document.addEventListener('click', (e) => {
    const el = (e.target as Element).closest<HTMLElement>('[data-zoom], [data-zoom-current]');
    if (!el) return;
    if (el.hasAttribute('data-zoom-current')) return show(current());
    // In der Ernährungsszene wird die Ansicht gezeigt, die gerade zu sehen ist.
    const full = el.dataset.zoomFull as ScreenName | undefined;
    show(full && document.body.classList.contains('nutri-full') ? full : (el.dataset.zoom as ScreenName));
  });
  img.addEventListener('click', () => dlg.classList.toggle('is-zoomed'));
}
