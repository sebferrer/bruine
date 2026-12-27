import { Capacitor, PluginListenerHandle, registerPlugin } from '@capacitor/core';

export interface PlaybackState {
  title: string;
  subtitle?: string;
  playing: boolean;
  /** End time of the timer (ms since epoch), or null. */
  endsAt?: number | null;
  /** Notification labels, in the app's language. `stopsAt` contains "{time}". */
  labels?: { play: string; pause: string; stop: string; paused: string; stopsAt: string };
}

export type PlaybackAction = 'play' | 'pause' | 'stop';

/**
 * Native Android plugin (android/app/src/main/java/app/bruine/PlaybackPlugin.java): foreground service of
 * type mediaPlayback, playback notification, headset buttons, partial wake lock.
 */
export interface PlaybackPlugin {
  start(state: PlaybackState): Promise<void>;
  update(state: PlaybackState): Promise<void>;
  stop(): Promise<void>;
  batteryStatus(): Promise<{ ignoringOptimizations: boolean; manufacturer: string }>;
  openBatterySettings(): Promise<void>;
  addListener(event: 'action', cb: (e: { action: PlaybackAction }) => void): Promise<PluginListenerHandle>;
}

/** In the browser: the Media Session API (lock screen controls, media keys). */
class WebPlayback implements PlaybackPlugin {
  private listeners: ((e: { action: PlaybackAction }) => void)[] = [];

  private emit(action: PlaybackAction): void {
    for (const cb of this.listeners) cb({ action });
  }

  private apply(state: PlaybackState): void {
    const ms = navigator.mediaSession;
    if (!ms) return;
    ms.metadata = new MediaMetadata({ title: state.title, artist: state.subtitle ?? 'Bruine', album: 'Bruine' });
    ms.playbackState = state.playing ? 'playing' : 'paused';
    try {
      ms.setActionHandler('play', () => this.emit('play'));
      ms.setActionHandler('pause', () => this.emit('pause'));
      ms.setActionHandler('stop', () => this.emit('stop'));
    } catch {
      // Action not supported by this browser
    }
  }

  async start(state: PlaybackState): Promise<void> {
    this.apply(state);
  }

  async update(state: PlaybackState): Promise<void> {
    this.apply(state);
  }

  async stop(): Promise<void> {
    if (navigator.mediaSession) navigator.mediaSession.playbackState = 'none';
  }

  async batteryStatus(): Promise<{ ignoringOptimizations: boolean; manufacturer: string }> {
    return { ignoringOptimizations: true, manufacturer: '' };
  }

  async openBatterySettings(): Promise<void> {}

  async addListener(_event: 'action', cb: (e: { action: PlaybackAction }) => void): Promise<PluginListenerHandle> {
    this.listeners.push(cb);
    return {
      remove: async () => {
        this.listeners = this.listeners.filter((l) => l !== cb);
      },
    };
  }
}

export const Playback = registerPlugin<PlaybackPlugin>('Playback', {
  web: () => new WebPlayback(),
});

export const isNative = () => Capacitor.isNativePlatform();
