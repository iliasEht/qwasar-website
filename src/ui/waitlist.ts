import { site } from '../config/site';

const MAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/**
 * Warteliste. Grundsatz: Ein Erfolg wird nur gemeldet, wenn der Server die Speicherung bestätigt hat.
 * Ohne eingerichtete Empfangsadresse (docs/WAITLIST.md) ist das Formular sichtbar, aber gesperrt.
 */
export function mountWaitlist() {
  const form = document.getElementById('waitlist') as HTMLFormElement;
  const email = form.querySelector<HTMLInputElement>('input[type="email"]')!;
  const consent = form.querySelector<HTMLInputElement>('input[type="checkbox"]')!;
  const btn = form.querySelector<HTMLButtonElement>('button[type="submit"]')!;
  const msg = document.getElementById('wl-msg')!;
  const say = (state: '' | 'error' | 'success' | 'info', text: string) => { msg.dataset.state = state; msg.textContent = text; };

  if (site.waitlistEndpoint) form.dataset.endpoint = site.waitlistEndpoint;
  const sync = () => {
    const ready = !!form.dataset.endpoint;
    email.disabled = consent.disabled = btn.disabled = !ready;
    if (!ready) say('info', 'Die Warteliste ist noch nicht freigeschaltet. Sobald sie eingerichtet ist, kannst du dich hier eintragen.');
    else if (msg.dataset.state === 'info') say('', '');
  };
  sync();
  new MutationObserver(sync).observe(form, { attributes: true, attributeFilter: ['data-endpoint'] });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const endpoint = form.dataset.endpoint;
    if (!endpoint || form.classList.contains('is-busy')) return;
    const value = email.value.trim();
    email.removeAttribute('aria-invalid');
    if (!MAIL.test(value)) { email.setAttribute('aria-invalid', 'true'); say('error', 'Bitte gib eine gültige E-Mail-Adresse ein, zum Beispiel name@beispiel.de.'); email.focus(); return; }
    if (!consent.checked) { say('error', 'Bitte bestätige, dass wir dich zum Start per E-Mail benachrichtigen dürfen.'); consent.focus(); return; }
    form.classList.add('is-busy'); btn.disabled = true;
    say('', 'Deine Adresse wird eingetragen …');
    try {
      const res = await fetch(endpoint, {
        method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ email: value, consent: true, source: 'website' }),
      });
      if (!res.ok) throw new Error(String(res.status));
      form.classList.add('is-done');
      say('success', 'Du stehst auf der Warteliste. Wir melden uns, sobald Qwasar startet.');
    } catch {
      say('error', 'Die Eintragung hat nicht geklappt, deine Adresse wurde nicht gespeichert. Bitte versuche es später noch einmal.');
    } finally {
      form.classList.remove('is-busy'); btn.disabled = false;
    }
  });
}
