import { afterNextRender, DestroyRef, Directive, ElementRef, inject, input } from '@angular/core';

/** Ce qui marque l'élément actif d'un groupe : onglet, bouton radio ou lien de la page courante. */
const ACTIVE = ':scope > [aria-selected="true"], :scope > [aria-checked="true"], :scope > [aria-current="page"]';

/**
 * Un indicateur qui glisse d'un élément à l'autre d'un groupe (onglets, boutons segmentés) au lieu de
 * sauter. `line` : un soulignement ; `pill` : une pastille derrière l'élément actif.
 *
 * L'indicateur suit tout seul : il observe les attributs aria-selected / aria-checked / aria-current
 * des enfants directs et la taille du groupe (changement de langue, de police, rotation).
 * Ses styles sont globaux (styles.css, `.slide-*`), car il est créé hors du gabarit des composants.
 */
@Directive({
  selector: '[bSlide]',
  host: { class: 'slide-host' },
})
export class Slide {
  /** `bSlide` seul vaut une pastille. */
  readonly bSlide = input<'line' | 'pill' | ''>('pill');

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  constructor() {
    const destroyRef = inject(DestroyRef);
    afterNextRender(() => {
      const kind = this.bSlide() === 'line' ? 'line' : 'pill';
      const indicator = document.createElement('span');
      indicator.className = `slide-indicator slide-${kind} slide-still`;
      indicator.setAttribute('aria-hidden', 'true');
      this.host.prepend(indicator);

      let frame = 0;
      let placed = false;
      const place = () => {
        frame = 0;
        const active = this.host.querySelector<HTMLElement>(ACTIVE);
        if (!active || active.offsetWidth === 0) {
          indicator.classList.add('slide-none');
          return;
        }
        indicator.classList.remove('slide-none');
        if (kind === 'line') {
          // Rien que des transformations : l'animation reste fluide même si la page calcule le nouvel onglet
          indicator.style.transform = `translateX(${active.offsetLeft}px) scaleX(${active.offsetWidth / 100})`;
        } else {
          indicator.style.width = `${active.offsetWidth}px`;
          indicator.style.height = `${active.offsetHeight}px`;
          indicator.style.transform = `translate(${active.offsetLeft}px, ${active.offsetTop}px)`;
        }
        // La première position ne s'anime pas : l'indicateur est déjà en place à l'ouverture de la page
        if (!placed) {
          placed = true;
          requestAnimationFrame(() => requestAnimationFrame(() => indicator.classList.remove('slide-still')));
        }
      };
      const schedule = () => {
        if (!frame) frame = requestAnimationFrame(place);
      };

      const mutations = new MutationObserver((records) => {
        for (const r of records) {
          for (const node of Array.from(r.addedNodes)) if (node instanceof HTMLElement && node !== indicator) sizes.observe(node);
        }
        if (records.some((r) => r.type === 'childList' || (r.target !== indicator && r.target !== this.host))) schedule();
      });
      mutations.observe(this.host, {
        subtree: true,
        childList: true,
        attributes: true,
        attributeFilter: ['aria-selected', 'aria-checked', 'aria-current'],
      });
      const sizes = new ResizeObserver(schedule);
      sizes.observe(this.host);
      for (const child of Array.from(this.host.children)) if (child !== indicator) sizes.observe(child);
      place();

      destroyRef.onDestroy(() => {
        mutations.disconnect();
        sizes.disconnect();
        if (frame) cancelAnimationFrame(frame);
      });
    });
  }
}
