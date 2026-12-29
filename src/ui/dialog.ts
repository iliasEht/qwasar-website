import { site } from '../config/site';

const PENDING: Record<string, [title: string, body: string]> = {
  contact: ['Kontakt', 'Die Kontaktangaben werden vor der Veröffentlichung der Website ergänzt.'],
  impressum: ['Impressum', 'Das Impressum wird vor der Veröffentlichung der Website ergänzt.'],
  datenschutz: ['Datenschutzerklärung', 'Die Datenschutzerklärung wird vor der Veröffentlichung der Website ergänzt. Diese Website verwendet kein Tracking und keine Cookies. Im Browser wird nur lokal gespeichert, welche Dimension du zuletzt besucht hast und ob du das Intro schon gesehen hast.'],
};

export function openDialog(dlg: HTMLDialogElement) {
  if (typeof dlg.showModal === 'function') dlg.showModal(); else dlg.setAttribute('open', '');
}

/** Kontakt, Impressum, Datenschutz – ohne erfundene Angaben – und die Fußzeile beider Dimensionen. */
export function mountDialogs() {
  const tpl = document.getElementById('footer-tpl') as HTMLTemplateElement;
  document.querySelectorAll('[data-footer]').forEach((f) => f.append(tpl.content.cloneNode(true)));

  const dlg = document.getElementById('notice') as HTMLDialogElement;
  const title = document.getElementById('notice-title')!, body = document.getElementById('notice-body')!;
  document.addEventListener('click', (e) => {
    const el = (e.target as Element).closest<HTMLElement>('[data-info]');
    if (!el) return;
    const key = el.dataset.info as 'contact' | 'impressum' | 'datenschutz';
    title.textContent = PENDING[key][0];
    body.innerHTML = site[key] ?? `<p>${PENDING[key][1]}</p>`;
    openDialog(dlg);
  });
  // Klick neben den Dialog schließt ihn.
  document.querySelectorAll<HTMLDialogElement>('dialog').forEach((d) => d.addEventListener('click', (e) => { if (e.target === d) d.close(); }));
}
