import { inject, Injectable, signal } from '@angular/core';
import { Router } from '@angular/router';
import { App } from '@capacitor/app';
import { Share } from '@capacitor/share';
import { LayerSpec } from '../../dsp/types';
import { I18nService } from '../i18n/i18n.service';
import { LISTEN_URL } from '../platform';
import { LibraryService } from './library.service';
import { isNative } from './native-playback';
import { Playable, PlayerService } from './player.service';
import { decodeMix, SharedMix, shareUrl } from './share-link';
import { StoreService } from './store.service';
import { UiService } from './ui.service';

/**
 * Sharing a sound through a link. When sending, a ready-made message ("Listen to my Bruine sound...") and the
 * link. When receiving, the sound opens in its own tab, for as long as it takes to listen to it; it can then
 * be saved to the user's mixes, or not. On Android, the link opens the app directly if it is installed.
 */
@Injectable({ providedIn: 'root' })
export class SharedService {
  private readonly router = inject(Router);
  private readonly player = inject(PlayerService);
  private readonly store = inject(StoreService);
  private readonly library = inject(LibraryService);
  private readonly ui = inject(UiService);
  private readonly i18n = inject(I18nService);

  /** The sound received, until it is saved or dismissed. */
  readonly mix = signal<SharedMix | null>(null);
  /** The last link received was unreadable. */
  readonly invalid = signal(false);

  constructor() {
    if (!isNative()) return;
    void App.addListener('appUrlOpen', ({ url }) => void this.openLink(url));
    // The app was closed: it was launched by the link
    void App.getLaunchUrl().then((launch) => {
      if (launch?.url) void this.openLink(launch.url);
    });
  }

  /** The code of a link (what follows #): the received sound takes its place in the sharing tab. */
  async receive(code: string): Promise<void> {
    const mix = await decodeMix(code);
    this.invalid.set(!mix);
    if (mix) this.mix.set(mix);
  }

  private async openLink(url: string): Promise<void> {
    if (!/^https:\/\/bruine\.app\/shared/.test(url)) return;
    await this.receive(url);
    void this.router.navigateByUrl('/shared');
  }

  playable(): Playable | null {
    const mix = this.mix();
    if (!mix) return null;
    return {
      id: 'shared',
      title: mix.name || this.i18n.t('player.untitled'),
      kind: 'shared',
      layers: mix.layers.map((l) => ({ ...l, id: `shared/${l.id}` })),
      master: { gain: 1 },
    };
  }

  toggle(): void {
    const item = this.playable();
    if (!item) return;
    if (this.player.isCurrent('shared')) this.player.toggle();
    else void this.player.play(item);
  }

  /** Puts the sound in "My mixes". If it was playing, it continues under its new name. */
  save(): void {
    const mix = this.mix();
    if (!mix) return;
    const wasPlaying = this.player.isPlaying('shared');
    const name = mix.name || this.i18n.t('atelier.defaultName', { n: this.store.mixes().length + 1 });
    const saved = this.store.saveMix(name, mix.layers, null);
    const sound = this.library.find(`mix-${saved.id}`);
    if (sound && this.player.isCurrent('shared')) {
      this.store.lastSoundId.set(sound.id);
      if (wasPlaying) void this.player.play(this.library.playable(sound));
      else this.player.current.set(this.library.playable(sound));
    }
    this.mix.set(null);
    this.ui.listenTab.set('mine');
    void this.router.navigateByUrl(LISTEN_URL);
  }

  /** The sound is not kept: the tab disappears. */
  dismiss(): void {
    if (this.player.isCurrent('shared')) this.player.stop();
    this.mix.set(null);
    this.invalid.set(false);
    void this.router.navigateByUrl(LISTEN_URL);
  }

  /**
   * Sends a sound: the Android share sheet, the browser's, or failing that the copied link.
   * The message: "Listen to my Bruine sound "name"", followed by the link.
   */
  async share(name: string, layers: LayerSpec[]): Promise<void> {
    const url = await shareUrl({ name, layers });
    const text = this.i18n.t('shared.message', { name: name || this.i18n.t('player.untitled') });
    const title = this.i18n.t('shared.dialog');
    if (isNative()) {
      await Share.share({ title, text, url, dialogTitle: title });
      return;
    }
    if (navigator.share) {
      try {
        await navigator.share({ title, text, url });
        return;
      } catch (err) {
        // Sharing canceled by the user: nothing else to do
        if ((err as Error)?.name === 'AbortError') return;
      }
    }
    await navigator.clipboard.writeText(`${text} ${url}`);
    this.ui.notify(this.i18n.t('shared.copied'));
  }
}
