import { Injectable, signal } from '@angular/core';
import { EngineCommand, EngineEvent, Scene } from '../../dsp/types';

/**
 * Fingerprint of the audio engine, set by the site build (scripts/build-web.mjs, --define option). Absent
 * from the Android app build and from the dev server, which always serve the current file.
 */
declare const WORKLET_VERSION: string | undefined;

/**
 * The engine file keeps the same name from one version to the next, unlike the rest of the site. On the site,
 * its address therefore carries its fingerprint: a browser cannot keep the old engine in its cache with the
 * new interface, whatever the server settings.
 */
const WORKLET_URL =
  typeof WORKLET_VERSION === 'string' ? `worklet/bruine-processor.js?v=${WORKLET_VERSION}` : 'worklet/bruine-processor.js';

/**
 * The Web Audio chain: an AudioWorkletNode that runs the engine, then an AnalyserNode for the spectra. A
 * single context for the whole app (mixer, Studio and lessons).
 */
@Injectable({ providedIn: 'root' })
export class AudioEngineService {
  private ctx: AudioContext | null = null;
  private node: AudioWorkletNode | null = null;
  private ready: Promise<void> | null = null;
  private listeners: ((e: EngineEvent) => void)[] = [];
  private lastScene: Scene | null = null;

  analyser: AnalyserNode | null = null;
  readonly sampleRate = signal(48000);
  readonly running = signal(false);
  readonly failure = signal<string | null>(null);

  get context(): AudioContext | null {
    return this.ctx;
  }

  /** Creates the context on the first user gesture (a browser rule). */
  ensure(): Promise<void> {
    if (this.ready) return this.ready;
    this.ready = this.init().catch((err) => {
      this.failure.set(String(err?.message ?? err));
      this.ready = null;
      throw err;
    });
    return this.ready;
  }

  private async init(): Promise<void> {
    // Large buffers: latency does not matter here, a robust stream does.
    const ctx = new AudioContext({ latencyHint: 'playback' });
    this.ctx = ctx;
    this.sampleRate.set(ctx.sampleRate);
    await ctx.audioWorklet.addModule(WORKLET_URL);
    const node = new AudioWorkletNode(ctx, 'bruine', {
      numberOfInputs: 0,
      numberOfOutputs: 1,
      outputChannelCount: [2],
    });
    node.port.onmessage = (e: MessageEvent<EngineEvent>) => {
      for (const cb of this.listeners) cb(e.data);
    };
    node.onprocessorerror = () => this.failure.set('Le moteur audio s\'est arrêté.');
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 8192;
    analyser.smoothingTimeConstant = 0.8;
    analyser.minDecibels = -120;
    analyser.maxDecibels = -20;
    node.connect(analyser);
    analyser.connect(ctx.destination);
    this.node = node;
    this.analyser = analyser;
    ctx.onstatechange = () => this.running.set(ctx.state === 'running');
    this.running.set(ctx.state === 'running');
    if (this.lastScene) this.post({ type: 'scene', scene: this.lastScene });
    // Access for the Playwright tests only (navigator.webdriver is only true under automation)
    if (navigator.webdriver) (window as unknown as { bruineAudio: AudioEngineService }).bruineAudio = this;
  }

  onEvent(cb: (e: EngineEvent) => void): () => void {
    this.listeners.push(cb);
    return () => (this.listeners = this.listeners.filter((l) => l !== cb));
  }

  setScene(scene: Scene): void {
    this.lastScene = scene;
    this.post({ type: 'scene', scene });
  }

  async play(fadeMs = 500): Promise<void> {
    await this.ensure();
    if (this.ctx && this.ctx.state !== 'running') await this.ctx.resume();
    this.running.set(this.ctx?.state === 'running');
    this.post({ type: 'play', fadeMs });
  }

  pause(fadeMs = 500): void {
    this.post({ type: 'pause', fadeMs });
  }

  /** After the pause fade: suspend the context so that nothing is computed anymore (battery). */
  async suspend(): Promise<void> {
    if (this.ctx && this.ctx.state === 'running') await this.ctx.suspend();
    this.running.set(this.ctx?.state === 'running');
  }

  setSleep(seconds: number | null, fadeSeconds?: number): void {
    this.post({ type: 'sleep', seconds, fadeSeconds });
  }

  private post(cmd: EngineCommand): void {
    this.node?.port.postMessage(cmd);
  }
}
