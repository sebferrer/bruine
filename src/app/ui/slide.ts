import { afterNextRender, DestroyRef, Directive, ElementRef, inject, input } from '@angular/core';

/** What marks the active item of a group: tab, radio button or link to the current page. */
const ACTIVE = ':scope > [aria-selected="true"], :scope > [aria-checked="true"], :scope > [aria-current="page"]';

/**
 * An indicator that slides from one item of a group to another (tabs, segmented buttons) instead of jumping.
 * `line`: an underline; `pill`: a pill behind the active item.
 *
 * The indicator follows by itself: it watches the aria-selected / aria-checked / aria-current attributes of
 * the direct children and the size of the group (change of language, font, rotation).
 * Its styles are global (styles.css, `.slide-*`), because it is created outside the component templates.
 */
@Directive({
  selector: '[bSlide]',
  host: { class: 'slide-host' },
})
export class Slide {
  /** `bSlide` alone means a pill. */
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
          // Transforms only: the animation stays smooth even while the page computes the new tab
          indicator.style.transform = `translateX(${active.offsetLeft}px) scaleX(${active.offsetWidth / 100})`;
        } else {
          indicator.style.width = `${active.offsetWidth}px`;
          indicator.style.height = `${active.offsetHeight}px`;
          indicator.style.transform = `translate(${active.offsetLeft}px, ${active.offsetTop}px)`;
        }
        // The first position is not animated: the indicator is already in place when the page opens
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
