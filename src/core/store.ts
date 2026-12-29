/** Datensparsame lokale Ablage (kein Tracking, keine Cookies). Fällt still aus, wenn nicht verfügbar. */
const safe = (kind: 'localStorage' | 'sessionStorage') => {
  try { const s = window[kind]; s.setItem('qwasar:probe', '1'); s.removeItem('qwasar:probe'); return s; } catch { return null; }
};
const local = safe('localStorage'), session = safe('sessionStorage');
export const store = {
  get: (k: string) => local?.getItem('qwasar:' + k) ?? null,
  set: (k: string, v: string) => { try { local?.setItem('qwasar:' + k, v); } catch { /* voll oder gesperrt */ } },
  sessionGet: (k: string) => session?.getItem('qwasar:' + k) ?? null,
  sessionSet: (k: string, v: string) => { try { session?.setItem('qwasar:' + k, v); } catch { /* ignorieren */ } },
};
