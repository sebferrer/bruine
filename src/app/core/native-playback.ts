import { Capacitor, PluginListenerHandle, registerPlugin } from '@capacitor/core';

export interface PlaybackState {
  title: string;
  subtitle?: string;
  playing: boolean;
  /** Heure de fin de la minuterie (ms depuis epoch), ou null. */
  endsAt?: number | null;
  /** Libellés de la notification, dans la langue de l'appli. `stopsAt` contient « {time} ». */
  labels?: { play: string; pause: string; stop: string; paused: string; stopsAt: string };
}

export type PlaybackAction = 'play' | 'pause' | 'stop';

/**
 * Plugin natif Android (android/app/src/main/java/app/bruine/PlaybackPlugin.java) : service au premier
 * plan de type mediaPlayback, notification de lecture, boutons du casque, verrou de veille partiel.
 */
export interface PlaybackPlugin {
  start(state: PlaybackState): Promise<void>;
  update(state: PlaybackState): Promise<void>;
  stop(): Promise<void>;
  batteryStatus(): Promise<{ ignoringOptimizations: boolean; manufacturer: string }>;
  openBatterySettings(): Promise<void>;
  addListener(event: 'action', cb: (e: { action: PlaybackAction }) => void): Promise<PluginListenerHandle>;
}

/** Dans le navigateur : la Media Session API (contrôles de l'écran verrouillé, touches média). */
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
      // Action non gérée par ce navigateur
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
