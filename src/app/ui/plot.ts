import { afterNextRender, DestroyRef, ElementRef, inject, Signal } from '@angular/core';

/**
 * Boucle de dessin commune aux tracés sur canvas : 30 images par seconde au plus, rien quand l'onglet
 * est caché. `draw` reçoit le contexte déjà mis à l'échelle de l'écran (unités en pixels CSS).
 */
export function canvasLoop(
  canvas: Signal<ElementRef<HTMLCanvasElement>>,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number, styles: CSSStyleDeclaration) => void,
  options: { continuous?: boolean } = {},
): { redraw: () => void } {
  let raf = 0;
  let frame = 0;
  let dirty = true;
  const render = () => {
    const el = canvas().nativeElement;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = el.clientWidth;
    const h = el.clientHeight;
    if (w === 0 || h === 0) return;
    if (el.width !== Math.round(w * dpr) || el.height !== Math.round(h * dpr)) {
      el.width = Math.round(w * dpr);
      el.height = Math.round(h * dpr);
    }
    const ctx = el.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    draw(ctx, w, h, getComputedStyle(el));
  };
  const loop = () => {
    raf = requestAnimationFrame(loop);
    if (document.hidden) return;
    if (options.continuous ? frame++ % 2 === 0 : dirty) {
      dirty = false;
      render();
    }
  };
  afterNextRender(() => loop());
  inject(DestroyRef).onDestroy(() => cancelAnimationFrame(raf));
  return { redraw: () => (dirty = true) };
}

export function cssVar(styles: CSSStyleDeclaration, name: string, fallback: string): string {
  return styles.getPropertyValue(name).trim() || fallback;
}
