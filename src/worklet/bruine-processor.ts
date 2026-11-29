/**
 * AudioWorkletProcessor minimal : il ne fait qu'appeler le moteur (src/dsp).
 * Compilé à part par scripts/build-worklet.mjs vers public/worklet/bruine-processor.js.
 */
import { Engine } from '../dsp/engine';
import type { EngineCommand } from '../dsp/types';

declare const sampleRate: number;
declare function registerProcessor(name: string, ctor: unknown): void;
declare class AudioWorkletProcessor {
  readonly port: MessagePort;
  constructor();
}

class BruineProcessor extends AudioWorkletProcessor {
  private readonly engine: Engine;

  constructor() {
    super();
    this.engine = new Engine(sampleRate, (Math.random() * 0x7fffffff) | 0);
    this.engine.onEvent = (event) => this.port.postMessage(event);
    this.port.onmessage = (e: MessageEvent<EngineCommand>) => {
      try {
        this.engine.command(e.data);
      } catch (err) {
        this.port.postMessage({ type: 'error', message: String(err) });
      }
    };
  }

  process(_inputs: Float32Array[][], outputs: Float32Array[][]): boolean {
    const out = outputs[0];
    if (!out || out.length === 0) return true;
    const left = out[0];
    const right = out.length > 1 ? out[1] : out[0];
    this.engine.render(left, right, left.length);
    return true;
  }
}

registerProcessor('bruine', BruineProcessor);
