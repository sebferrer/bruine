import { Injectable, signal } from '@angular/core';
import { EngineCommand, EngineEvent, Scene } from '../../dsp/types';

/**
 * Empreinte du moteur audio, posée par le build du site (scripts/build-web.mjs, option --define).
 * Absente du build de l'appli Android et du serveur de dev, qui servent toujours le fichier du moment.
 */
declare const WORKLET_VERSION: string | undefined;

/**
 * Le fichier du moteur garde le même nom d'une version à l'autre, contrairement au reste du site. Sur
 * le site, son adresse porte donc son empreinte : un navigateur ne peut pas garder l'ancien moteur en
 * cache avec la nouvelle interface, quel que soit le réglage du serveur.
 */
const WORKLET_URL =
  typeof WORKLET_VERSION === 'string' ? `worklet/bruine-processor.js?v=${WORKLET_VERSION}` : 'worklet/bruine-processor.js';

/**
 * La chaîne Web Audio : un AudioWorkletNode qui fait tourner le moteur, puis un AnalyserNode pour
 * les spectres. Un seul contexte pour toute l'appli (mixeur, atelier et leçons).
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

  /** Crée le contexte au premier geste de l'utilisateur (règle des navigateurs). */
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
    // De gros tampons : la latence ne compte pas ici, la robustesse du flux si.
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
    // Accès pour les tests Playwright seulement (navigator.webdriver n'est vrai que sous automatisation)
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

  /** Après le fondu de pause : on suspend le contexte pour ne plus rien calculer (batterie). */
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
