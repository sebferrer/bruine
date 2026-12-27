import { ChangeDetectionStrategy, Component, inject, input, OnDestroy, signal } from '@angular/core';
import { PLAY_STORE_URL } from '../core/links';
import { I18nService } from '../i18n/i18n.service';
import { Icon } from './icon';

/**
 * "Get the app": leads to the Google Play listing. As long as the app is not published (empty
 * PLAY_STORE_URL), the button says that it is coming soon.
 */
@Component({
  selector: 'b-get-app',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon],
  template: `
    @if (url) {
      <a class="btn" [class.solid]="solid()" [class.compact]="compact()" [href]="url" target="_blank" rel="noopener">
        <b-icon name="phone" [size]="compact() ? 18 : 20" />
        {{ i18n.t('home.getApp') }}
      </a>
    } @else {
      <button type="button" class="btn" [class.solid]="solid()" [class.compact]="compact()" (click)="announce()">
        <b-icon name="phone" [size]="compact() ? 18 : 20" />
        {{ i18n.t('home.getApp') }}
      </button>
    }
    <div class="toast-zone" role="status">
      @if (soon()) {
        <div class="toast">{{ i18n.t('home.soon') }}</div>
      }
    </div>
  `,
  styles: `
    :host {
      display: inline-flex;
    }
    .btn {
      flex: 1 1 auto;
    }
    .btn.compact {
      min-height: 40px;
      padding: 0 14px;
      border-radius: 12px;
      font-size: 14px;
    }
    .toast {
      position: fixed;
      left: 16px;
      right: 16px;
      bottom: calc(max(env(safe-area-inset-bottom), 16px) + 16px);
      z-index: 30;
      max-width: 420px;
      margin: 0 auto;
      padding: 14px 18px;
      border-radius: 14px;
      background: var(--primary);
      color: var(--on-primary);
      font-size: 15px;
      font-weight: 600;
      text-align: center;
      animation: rise 0.25s cubic-bezier(0.3, 0.7, 0.2, 1);
    }
    @keyframes rise {
      from {
        opacity: 0;
        transform: translateY(12px);
      }
    }
    @media (prefers-reduced-motion: reduce) {
      .toast {
        animation: none;
      }
    }
  `,
})
export class GetApp implements OnDestroy {
  protected readonly i18n = inject(I18nService);
  /** Primary (solid) or secondary button. */
  readonly solid = input(false);
  /** Short version, for a navigation bar. */
  readonly compact = input(false);

  protected readonly url = PLAY_STORE_URL;
  protected readonly soon = signal(false);
  private timer: ReturnType<typeof setTimeout> | null = null;

  protected announce(): void {
    this.soon.set(true);
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => this.soon.set(false), 3500);
  }

  ngOnDestroy(): void {
    if (this.timer) clearTimeout(this.timer);
  }
}
