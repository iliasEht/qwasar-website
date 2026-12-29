import type { SceneState, Viewport } from '../core/state';
import { clamp, damp, invLerp } from '../core/math';
import { storyState, CHAPTERS, STORY_END, STILLS } from '../directors/story';
import { CONSTELLATIONS, constellationPercent } from '../content/constellations';
import { glyph } from '../ui/glyphs';
import { openDialog } from '../ui/dialog';
import type { Host, View, Via } from './types';

/** Bildschirmhöhe in Pixeln je Sekunde Erzählzeit: Die Geschichte folgt ausschließlich dem Scrollen des Besuchers. */
const PPS = 80;
interface Beat { el: HTMLElement; at: number; until: number; on: boolean; o: string; live: boolean }

/** „Meine Geschichte“: filmische Fassung (Scrollen steuert die Zeit) oder ruhige Lesefassung (reduzierte Bewegung, ohne 3D). */
export class StoryView implements View {
  readonly name = 'story';
  readonly el = document.getElementById('story')!;
  private track = this.el.querySelector<HTMLElement>('.story-track')!;
  private beats: Beat[] = [];
  private stars = this.el.querySelector<HTMLElement>('.constellations')!;
  private starItems: HTMLElement[] = [];
  private readBtn = this.el.querySelector<HTMLButtonElement>('.read-more')!;
  private t = 0;
  private chapter = -1;
  private cine = false;
  private active = false;
  private portrait = false;

  constructor(private host: Host) {
    this.el.querySelectorAll<HTMLElement>('.chapter').forEach((sec) => {
      const base = CHAPTERS[Number(sec.dataset.chapter)].t;
      sec.querySelectorAll<HTMLElement>('[data-at]').forEach((el) => {
        this.beats.push({ el, at: base + Number(el.dataset.at), until: base + Number(el.dataset.until), on: false, o: '', live: false });
      });
    });
    this.stars.innerHTML = CONSTELLATIONS.map((c) => `<li>${glyph(c.id)}<span>${c.label}</span>${c.goal ? `<span class="goal">${c.goal}</span>` : ''}</li>`).join('');
    this.starItems = [...this.stars.querySelectorAll<HTMLElement>('li')];
    this.starItems.forEach((li, i) => { if (CONSTELLATIONS[i].goal) li.style.setProperty('--glyph', 'var(--gold)'); });

    // Zeitstrahl: Meilensteine nacheinander ansehen.
    const note = this.el.querySelector<HTMLElement>('.ms-note')!;
    const marks = [...this.el.querySelectorAll<HTMLButtonElement>('.ms')];
    marks.forEach((b) => b.addEventListener('click', () => {
      marks.forEach((m) => m.setAttribute('aria-pressed', String(m === b)));
      note.textContent = b.dataset.note ?? '';
    }));

    // Tastatur und Vorleseprogramme: Alle Textblöcke bleiben im Dokument lesbar. Erhält ein Element in einem
    // gerade nicht gezeigten Block den Fokus, fährt die Geschichte an diese Stelle.
    this.el.addEventListener('focusin', (e) => {
      if (!this.cine) return;
      const b = this.beats.find((x) => x.el.contains(e.target as Node));
      if (b && Number(b.el.style.opacity || 0) < 0.6) { const t = Math.min(b.at + 1.2, b.until - 1); window.scrollTo(0, t * PPS); this.t = t; }
    });

    // Lesefassung des aktuellen Kapitels.
    const reader = document.getElementById('reader') as HTMLDialogElement;
    this.readBtn.addEventListener('click', () => {
      const src = document.getElementById(`lesen-${this.chapter}`);
      if (!src) return;
      document.getElementById('reader-title')!.textContent = src.dataset.title ?? '';
      document.getElementById('reader-body')!.innerHTML = src.innerHTML;
      openDialog(reader);
    });
    this.el.querySelector('[data-story-start]')!.addEventListener('click', () => {
      if (this.cine) window.scrollTo({ top: 5.6 * PPS, behavior: 'smooth' });
      else document.getElementById('kapitel-1')!.scrollIntoView({ behavior: this.host.reduced ? 'auto' : 'smooth' });
    });
  }

  private layout(force = false) {
    // Solange die Grafik lädt, gilt bereits die filmische Fassung – so springt das Layout nicht um.
    const cine = !this.host.glFailed && !this.host.reduced;
    if (cine !== this.cine || force) {
      // Beim Wechsel der Darstellung bleibt der Besucher im selben Kapitel.
      const keep = Math.max(0, this.chapter);
      this.cine = cine;
      document.body.classList.toggle('story-cine', cine && this.active);
      if (!cine) { this.beats.forEach((b) => { b.on = false; b.o = ''; b.live = false; b.el.classList.remove('is-on', 'is-live'); b.el.style.opacity = ''; }); this.stars.classList.remove('is-on'); this.stars.style.opacity = ''; this.starItems.forEach((li) => { li.classList.add('is-drawn'); li.style.left = li.style.top = ''; }); }
      else this.starItems.forEach((li) => li.classList.remove('is-drawn'));
      if (this.active && !force) this.jump(keep, false);
    }
    this.track.style.height = cine ? `${Math.round(STORY_END * PPS + window.innerHeight)}px` : '';
    this.portrait = window.innerWidth / window.innerHeight < 0.85;
    if (cine) constellationPercent(this.portrait).forEach(([l, t], i) => { this.starItems[i].style.left = `${l}%`; this.starItems[i].style.top = `${t}%`; });
  }

  private jump(i: number, cut = true) {
    if (cut) this.host.cut();
    if (this.cine) {
      const t = i === 0 ? 0 : CHAPTERS[i].t + 1.6;
      window.scrollTo(0, t * PPS); this.t = t;
    } else document.getElementById(CHAPTERS[i].id)?.scrollIntoView();
  }

  enter(_via: Via, hash: string) {
    this.active = true; this.chapter = -1; this.readY = -1; this.drawn = -1;
    this.layout(true);
    const i = CHAPTERS.findIndex((c) => '#' + c.id === hash);
    if (i > 0) this.jump(i, false); else { window.scrollTo(0, 0); this.t = 0; }
  }
  leave() {
    this.active = false;
    document.body.classList.remove('story-cine', 'at-prolog');
    delete document.body.dataset.kap;
    const r = document.getElementById('reader') as HTMLDialogElement;
    if (r.open) r.close();
  }
  goHash(hash: string) {
    const i = CHAPTERS.findIndex((c) => '#' + c.id === hash);
    if (i >= 0) this.jump(i);
  }
  resize() { if (this.active) this.layout(); }
  /** Die Erzählzeit läuft dem Scrollen weich nach; solange sie nachläuft, wird jedes Bild gezeichnet. */
  get busy() { return this.cine && Math.abs(clamp(window.scrollY / PPS, 0, STORY_END) - this.t) > 0.004; }
  private readY = -1; private drawn = -1;

  private setChapter(i: number) {
    if (i === this.chapter) return;
    this.chapter = i;
    document.querySelectorAll<HTMLElement>('[data-chapter]').forEach((a) => {
      if (a.tagName !== 'A') return;
      const cur = Number(a.dataset.chapter) === i;
      a.classList.toggle('is-current', cur);
      if (cur) a.setAttribute('aria-current', 'step'); else a.removeAttribute('aria-current');
    });
    this.readBtn.hidden = i < 1;
    document.body.dataset.kap = String(Math.max(0, i));
    document.body.classList.toggle('at-prolog', i === 0);
    const hash = i > 0 ? '#' + CHAPTERS[i].id : '';
    if (location.hash !== hash) history.replaceState(null, '', location.pathname + hash);
  }

  frame(dt: number, vp: Viewport): SceneState {
    if (!this.cine) {
      // Lesefassung: Das Kapitel in der Bildmitte bestimmt ein ruhiges Standbild im Hintergrund.
      let i = Math.max(0, this.chapter);
      // Positionen nur lesen, wenn sich die Scrollposition geändert hat.
      const y = Math.round(window.scrollY);
      if (y !== this.readY || this.chapter < 0) {
        this.readY = y; i = 0;
        const mid = window.innerHeight * 0.4;
        CHAPTERS.forEach((c, n) => { const r = document.getElementById(c.id)!.getBoundingClientRect(); if (r.top < mid) i = n; });
      }
      if (i !== this.chapter && this.chapter >= 0) this.host.cut();
      this.setChapter(i);
      this.t = STILLS[i];
      return storyState(this.t, vp);
    }
    const target = clamp(window.scrollY / PPS, 0, STORY_END);
    this.t = Math.abs(target - this.t) > 12 ? target : damp(this.t, target, 7, dt);
    const t = this.t;
    let ch = 0;
    CHAPTERS.forEach((c, n) => { if (t >= c.t - 0.2) ch = n; });
    this.setChapter(ch);

    for (const b of this.beats) {
      const o = Math.min(invLerp(b.at, b.at + 0.6, t), 1 - invLerp(b.until - 0.5, b.until, t));
      const on = o > 0.002;
      if (on !== b.on) { b.on = on; b.el.classList.toggle('is-on', on); if (!on) { b.el.style.opacity = b.o = '0'; b.live = false; b.el.classList.remove('is-live'); } }
      if (on) {
        // Nur schreiben, was sich geändert hat.
        const os = o.toFixed(2), live = o > 0.6;
        if (os !== b.o) { b.o = os; b.el.style.opacity = os; }
        if (live !== b.live) { b.live = live; b.el.classList.toggle('is-live', live); }
        if (b.el === this.stars) {
          // Die Sternbilder erscheinen nacheinander, so wie der Stern sich in der Szene teilt.
          const k = (t - b.at) / 9, count = Math.max(0, Math.min(this.starItems.length, Math.floor(k * this.starItems.length + 0.6)));
          if (count !== this.drawn) { this.drawn = count; this.starItems.forEach((li, i) => li.classList.toggle('is-drawn', i < count)); }
        }
      }
    }
    return storyState(t, vp);
  }
}
