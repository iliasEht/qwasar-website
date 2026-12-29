/**
 * Austauschbare Inhalte. Alles, was hier `null` ist, wurde vom Auftraggeber noch nicht
 * bereitgestellt. Es werden bewusst KEINE Angaben erfunden – die Webseite zeigt dann
 * einen ehrlichen Hinweis statt eines erfundenen Links oder Textes.
 */
export const site = {
  /** Kontaktangaben als HTML. */
  contact: null as string | null,
  /** Impressum als HTML (rechtlich geprüfter Text des Betreibers). */
  impressum: null as string | null,
  /** Datenschutzerklärung als HTML (rechtlich geprüfter Text des Betreibers). */
  datenschutz: null as string | null,
  /**
   * Adresse, an die das Wartelistenformular sendet (siehe docs/WAITLIST.md). Leer = Formular ist
   * sichtbar, nimmt aber ausdrücklich noch keine Eintragungen an. Es wird nie ein Erfolg vorgetäuscht.
   */
  waitlistEndpoint: (import.meta.env.VITE_WAITLIST_ENDPOINT as string | undefined) || '',
};
