import { ChangeDetectionStrategy, Component, input } from '@angular/core';

export type IconName =
  | 'play'
  | 'pause'
  | 'moon'
  | 'close'
  | 'back'
  | 'plus'
  | 'more'
  | 'mute'
  | 'sound'
  | 'listen'
  | 'atelier'
  | 'learn'
  | 'settings'
  | 'chevron'
  | 'edit'
  | 'check'
  | 'star'
  | 'starFilled'
  | 'minus'
  | 'up'
  | 'down'
  | 'phone'
  | 'undo'
  | 'share'
  | 'redo';

/** Quelques icônes dessinées à la main, rien de plus. */
@Component({
  selector: 'b-icon',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <svg viewBox="0 0 24 24" [attr.width]="size()" [attr.height]="size()" aria-hidden="true">
      @switch (name()) {
        @case ('play') {
          <path d="M8.2 5.6c0-.8.9-1.3 1.6-.9l9 5.6c.7.4.7 1.4 0 1.8l-9 5.6c-.7.4-1.6-.1-1.6-.9z" fill="currentColor" />
        }
        @case ('pause') {
          <rect x="6.6" y="5.2" width="3.6" height="13.6" rx="1.2" fill="currentColor" />
          <rect x="13.8" y="5.2" width="3.6" height="13.6" rx="1.2" fill="currentColor" />
        }
        @case ('moon') {
          <path d="M19.2 14.6A7.6 7.6 0 0 1 9.4 4.8a7.6 7.6 0 1 0 9.8 9.8z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" />
        }
        @case ('close') {
          <path d="M6.5 6.5l11 11M17.5 6.5l-11 11" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" />
        }
        @case ('back') {
          <path d="M14.5 5.5L8 12l6.5 6.5" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" />
        }
        @case ('plus') {
          <path d="M12 5.5v13M5.5 12h13" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" />
        }
        @case ('more') {
          <circle cx="6" cy="12" r="1.6" fill="currentColor" />
          <circle cx="12" cy="12" r="1.6" fill="currentColor" />
          <circle cx="18" cy="12" r="1.6" fill="currentColor" />
        }
        @case ('mute') {
          <path d="M4.5 9.5h3l4.5-3.8v12.6l-4.5-3.8h-3z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" />
          <path d="M16 9.5l4 5M20 9.5l-4 5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" />
        }
        @case ('listen') {
          <circle cx="12" cy="12" r="8.2" fill="none" stroke="currentColor" stroke-width="1.6" />
          <circle cx="12" cy="12" r="4.4" fill="none" stroke="currentColor" stroke-width="1.6" />
          <circle cx="12" cy="12" r="1.2" fill="currentColor" />
        }
        @case ('atelier') {
          <path d="M6 4.5v15M12 4.5v15M18 4.5v15" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" />
          <rect x="3.8" y="13" width="4.4" height="3" rx="1.2" fill="var(--bg, #fff)" stroke="currentColor" stroke-width="1.6" />
          <rect x="9.8" y="7" width="4.4" height="3" rx="1.2" fill="var(--bg, #fff)" stroke="currentColor" stroke-width="1.6" />
          <rect x="15.8" y="11" width="4.4" height="3" rx="1.2" fill="var(--bg, #fff)" stroke="currentColor" stroke-width="1.6" />
        }
        @case ('learn') {
          <path d="M4.5 6.2c2.6-1 5.2-.9 7.5.6 2.3-1.5 4.9-1.6 7.5-.6v12c-2.6-1-5.2-.9-7.5.6-2.3-1.5-4.9-1.6-7.5-.6z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" />
          <path d="M12 6.8v12" stroke="currentColor" stroke-width="1.6" />
        }
        @case ('settings') {
          <path d="M19.15,10.08 L21.48,10.50 L21.48,13.50 L19.15,13.92 L18.41,15.70 L19.77,17.64 L17.64,19.77 L15.70,18.41 L13.92,19.15 L13.50,21.48 L10.50,21.48 L10.08,19.15 L8.30,18.41 L6.36,19.77 L4.23,17.64 L5.59,15.70 L4.85,13.92 L2.52,13.50 L2.52,10.50 L4.85,10.08 L5.59,8.30 L4.23,6.36 L6.36,4.23 L8.30,5.59 L10.08,4.85 L10.50,2.52 L13.50,2.52 L13.92,4.85 L15.70,5.59 L17.64,4.23 L19.77,6.36 L18.41,8.30 Z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" />
          <circle cx="12" cy="12" r="3" fill="none" stroke="currentColor" stroke-width="1.6" />
        }
        @case ('chevron') {
          <path d="M9.5 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" />
        }
        @case ('edit') {
          <path d="M5 19l1-4.2L15.6 5.2a1.8 1.8 0 0 1 2.5 0l.7.7a1.8 1.8 0 0 1 0 2.5L9.2 18z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" />
          <path d="M13.8 7l3.2 3.2" stroke="currentColor" stroke-width="1.6" />
        }
        @case ('star') {
          <path d="M12 3.6l2.5 5.3 5.7.7-4.2 3.9 1.1 5.7L12 16.4l-5.1 2.8 1.1-5.7-4.2-3.9 5.7-.7z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" />
        }
        @case ('starFilled') {
          <path d="M12 3.6l2.5 5.3 5.7.7-4.2 3.9 1.1 5.7L12 16.4l-5.1 2.8 1.1-5.7-4.2-3.9 5.7-.7z" fill="currentColor" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" />
        }
        @case ('minus') {
          <path d="M5.5 12h13" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" />
        }
        @case ('up') {
          <path d="M6 14.5l6-6 6 6" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" />
        }
        @case ('down') {
          <path d="M6 9.5l6 6 6-6" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" />
        }
        @case ('check') {
          <path d="M5.5 12.5l4 4 9-9.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" />
        }
        @case ('share') {
          <circle cx="17.5" cy="6" r="2.4" fill="none" stroke="currentColor" stroke-width="1.6" />
          <circle cx="6.5" cy="12" r="2.4" fill="none" stroke="currentColor" stroke-width="1.6" />
          <circle cx="17.5" cy="18" r="2.4" fill="none" stroke="currentColor" stroke-width="1.6" />
          <path d="M8.6 10.8l6.8-3.6M8.6 13.2l6.8 3.6" stroke="currentColor" stroke-width="1.6" />
        }
        @case ('undo') {
          <path d="M9.5 6.5L5 11l4.5 4.5" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" />
          <path d="M5.5 11h9a4.5 4.5 0 0 1 0 9H11" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" />
        }
        @case ('redo') {
          <path d="M14.5 6.5L19 11l-4.5 4.5" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" />
          <path d="M18.5 11h-9a4.5 4.5 0 0 0 0 9H13" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" />
        }
        @case ('phone') {
          <rect x="6.8" y="2.8" width="10.4" height="18.4" rx="2.6" fill="none" stroke="currentColor" stroke-width="1.6" />
          <path d="M10.6 18h2.8" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" />
        }
        @case ('sound') {
          <path d="M4.5 9.5h3l4.5-3.8v12.6l-4.5-3.8h-3z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" />
          <path d="M15.5 9a4 4 0 0 1 0 6M18 6.8a7.2 7.2 0 0 1 0 10.4" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" />
        }
      }
    </svg>
  `,
  styles: `:host { display: inline-flex; line-height: 0; }`,
})
export class Icon {
  readonly name = input.required<IconName>();
  readonly size = input(24);
}
