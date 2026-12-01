import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  input,
  model,
  viewChild,
} from '@angular/core';
import { BackService } from '../core/back.service';
import { I18nService } from '../i18n/i18n.service';
import { Icon } from './icon';

/** Feuille qui monte du bas de l'écran (élément <dialog> natif : focus et touche retour gérés). */
@Component({
  selector: 'b-sheet',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon],
  template: `
    <dialog #dialog (close)="open.set(false)" (click)="onBackdrop($event)" [attr.aria-label]="title()">
      <div class="panel">
        <span class="grip" aria-hidden="true"></span>
        <header>
          <h2>{{ title() }}</h2>
          <button type="button" class="close" (click)="open.set(false)" [attr.aria-label]="i18n.t('sheet.close')">
            <b-icon name="close" [size]="22" />
          </button>
        </header>
        <ng-content />
      </div>
    </dialog>
  `,
  styles: `
    dialog {
      position: fixed;
      inset: auto 0 0 0;
      margin: 0 auto;
      width: 100%;
      max-width: 560px;
      max-height: 88dvh;
      padding: 0;
      border: 0;
      border-radius: 20px 20px 0 0;
      background: var(--surface);
      color: var(--ink);
      overflow: auto;
      overscroll-behavior: contain;
    }
    dialog[open] {
      animation: rise 0.22s cubic-bezier(0.2, 0.7, 0.3, 1);
    }
    dialog::backdrop {
      background: var(--scrim);
    }
    /* Marge du bas généreuse : la dernière action reste au-dessus d'une barre de navigation à boutons */
    .panel {
      padding: 8px 20px calc(max(env(safe-area-inset-bottom), 48px) + 16px);
    }
    .grip {
      display: block;
      width: 36px;
      height: 4px;
      margin: 0 auto;
      border-radius: 2px;
      background: var(--line-strong);
    }
    header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      padding: 12px 0 10px;
    }
    h2 {
      margin: 0;
      font-family: var(--display);
      font-variation-settings: 'SOFT' 100;
      font-size: 23px;
      font-weight: 600;
    }
    .close {
      width: 44px;
      height: 44px;
      margin-right: -12px;
      display: grid;
      place-items: center;
      color: var(--ink-2);
    }
    @keyframes rise {
      from { transform: translateY(40px); opacity: 0.4; }
    }
    @media (prefers-reduced-motion: reduce) {
      dialog[open] { animation: none; }
    }
  `,
})
export class Sheet {
  protected readonly i18n = inject(I18nService);
  readonly title = input.required<string>();
  readonly open = model(false);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  constructor() {
    const back = inject(BackService);
    let release: (() => void) | null = null;
    effect(() => {
      const el = this.dialog().nativeElement;
      if (this.open() && !el.open) {
        el.showModal();
        // Le bouton retour d'Android ferme la feuille
        release = back.open(() => this.open.set(false));
      } else if (!this.open() && el.open) {
        el.close();
      }
      if (!this.open()) {
        release?.();
        release = null;
      }
    });
    inject(DestroyRef).onDestroy(() => release?.());
  }

  protected onBackdrop(e: MouseEvent): void {
    // Un clic sur le fond (hors du panneau) ferme la feuille
    if (e.target === this.dialog().nativeElement) this.open.set(false);
  }
}
