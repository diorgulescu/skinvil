// @vitest-environment jsdom
// SPDX-License-Identifier: GPL-3.0-only
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

if (typeof globalThis.ImageData === 'undefined') {
  class ImageDataPolyfill {
    public readonly data: Uint8ClampedArray;
    public readonly width: number;
    public readonly height: number;
    constructor(
      dataOrWidth: Uint8ClampedArray | number,
      widthOrHeight: number,
      height?: number
    ) {
      if (typeof dataOrWidth === 'number') {
        this.width = dataOrWidth;
        this.height = widthOrHeight;
        this.data = new Uint8ClampedArray(this.width * this.height * 4);
      } else {
        this.data = dataOrWidth;
        this.width = widthOrHeight;
        this.height = height ?? dataOrWidth.length / (4 * widthOrHeight);
      }
    }
  }
  (globalThis as unknown as { ImageData: typeof ImageDataPolyfill }).ImageData =
    ImageDataPolyfill;
}

if (typeof globalThis.ResizeObserver === 'undefined') {
  class ResizeObserverStub {
    public observe(): void {}
    public unobserve(): void {}
    public disconnect(): void {}
  }
  (globalThis as unknown as { ResizeObserver: typeof ResizeObserverStub }).ResizeObserver =
    ResizeObserverStub;
}

vi.mock('three', async () => {
  const actual = await vi.importActual<typeof import('three')>('three');
  class MockWebGLRenderer {
    public readonly domElement: HTMLCanvasElement;
    public outputColorSpace = actual.SRGBColorSpace;
    public toneMapping = actual.NoToneMapping;

    constructor() {
      this.domElement = document.createElement('canvas');
      this.domElement.width = 800;
      this.domElement.height = 600;
    }

    public setPixelRatio(): void {}
    public setSize(): void {}
    public render(): void {}
    public dispose(): void {}
  }

  return {
    ...actual,
    WebGLRenderer: MockWebGLRenderer,
  };
});

import {
  AMBIENT_AUDIO_STORAGE_KEY,
  AMBIENT_THEMES,
  AmbientAudioEngine,
  PHRASE_INTERVAL_MAX_MS,
  PHRASE_INTERVAL_MIN_MS,
  THEME_CROSSFADE_SECONDS,
} from '../core/ambientAudio';
import { STAGE_BACKGROUNDS, type StageBackgroundId } from '../core/voxelBackgrounds';
import { SkinvilApp } from '../ui/appShell';

interface ParamRampRecord {
  method: 'setValueAtTime' | 'linearRampToValueAtTime' | 'exponentialRampToValueAtTime';
  value: number;
  time: number;
}

class MockAudioParam {
  public value = 0;
  public readonly events: ParamRampRecord[] = [];

  public setValueAtTime(value: number, time: number): this {
    this.value = value;
    this.events.push({ method: 'setValueAtTime', value, time });
    return this;
  }

  public linearRampToValueAtTime(value: number, time: number): this {
    this.value = value;
    this.events.push({ method: 'linearRampToValueAtTime', value, time });
    return this;
  }

  public exponentialRampToValueAtTime(value: number, time: number): this {
    this.value = value;
    this.events.push({ method: 'exponentialRampToValueAtTime', value, time });
    return this;
  }

  public cancelScheduledValues(): this {
    return this;
  }
}

class MockGainNode {
  public readonly gain = new MockAudioParam();
  public disconnected = false;
  public connect(): void {}
  public disconnect(): void {
    this.disconnected = true;
  }
}

class MockOscillatorNode {
  public type: OscillatorType = 'sine';
  public readonly frequency = new MockAudioParam();
  public readonly detune = new MockAudioParam();
  public started = false;
  public stopped = false;
  public onended: (() => void) | null = null;

  public connect(): void {}
  public disconnect(): void {}
  public start(): void {
    this.started = true;
  }
  public stop(): void {
    this.stopped = true;
  }
}

class MockBiquadFilterNode {
  public type: BiquadFilterType = 'lowpass';
  public readonly frequency = new MockAudioParam();
  public readonly Q = new MockAudioParam();
  public connect(): void {}
  public disconnect(): void {}
}

class MockConvolverNode {
  public buffer: AudioBuffer | null = null;
  public connect(): void {}
  public disconnect(): void {}
}

class MockBufferSourceNode {
  public buffer: AudioBuffer | null = null;
  public loop = false;
  public started = false;
  public stopped = false;
  public connect(): void {}
  public disconnect(): void {}
  public start(): void {
    this.started = true;
  }
  public stop(): void {
    this.stopped = true;
  }
}

class MockAudioContext {
  public sampleRate = 44100;
  public currentTime = 0;
  public state: AudioContextState = 'running';
  public readonly destination = {};

  public readonly gains: MockGainNode[] = [];
  public readonly oscillators: MockOscillatorNode[] = [];
  public readonly filters: MockBiquadFilterNode[] = [];
  public readonly convolvers: MockConvolverNode[] = [];
  public readonly bufferSources: MockBufferSourceNode[] = [];

  public resumeCalls = 0;
  public suspendCalls = 0;
  public closeCalls = 0;

  public createGain(): GainNode {
    const g = new MockGainNode();
    this.gains.push(g);
    return g as unknown as GainNode;
  }

  public createOscillator(): OscillatorNode {
    const o = new MockOscillatorNode();
    this.oscillators.push(o);
    return o as unknown as OscillatorNode;
  }

  public createBiquadFilter(): BiquadFilterNode {
    const f = new MockBiquadFilterNode();
    this.filters.push(f);
    return f as unknown as BiquadFilterNode;
  }

  public createConvolver(): ConvolverNode {
    const c = new MockConvolverNode();
    this.convolvers.push(c);
    return c as unknown as ConvolverNode;
  }

  public createBufferSource(): AudioBufferSourceNode {
    const s = new MockBufferSourceNode();
    this.bufferSources.push(s);
    return s as unknown as AudioBufferSourceNode;
  }

  public createBuffer(
    numberOfChannels: number,
    length: number,
    sampleRate: number
  ): AudioBuffer {
    const channels = Array.from(
      { length: numberOfChannels },
      () => new Float32Array(length)
    );
    return {
      numberOfChannels,
      length,
      sampleRate,
      duration: length / sampleRate,
      getChannelData: (ch: number) => channels[ch],
    } as unknown as AudioBuffer;
  }

  public async resume(): Promise<void> {
    this.resumeCalls += 1;
    this.state = 'running';
  }

  public async suspend(): Promise<void> {
    this.suspendCalls += 1;
    this.state = 'suspended';
  }

  public async close(): Promise<void> {
    this.closeCalls += 1;
    this.state = 'closed';
  }
}

describe('Procedural Offline Ambient Audio Engine & Skybox Synchronization', () => {
  let createdContexts: MockAudioContext[] = [];

  beforeEach(() => {
    vi.useFakeTimers();
    createdContexts = [];
    window.localStorage.clear();

    Object.defineProperty(document, 'hidden', {
      value: false,
      configurable: true,
    });
    Object.defineProperty(document, 'visibilityState', {
      value: 'visible',
      configurable: true,
    });

    (globalThis as unknown as { AudioContext: unknown }).AudioContext =
      class extends MockAudioContext {
        constructor() {
          super();
          createdContexts.push(this);
        }
      };

    vi.spyOn(window, 'requestAnimationFrame').mockImplementation(() => 1);
    vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => {});
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(() => {
      const buf = new Uint8ClampedArray(256 * 256 * 4);
      return {
        imageSmoothingEnabled: false,
        clearRect: () => {},
        fillRect: () => {},
        strokeRect: () => {},
        beginPath: () => {},
        closePath: () => {},
        setLineDash: () => {},
        moveTo: () => {},
        lineTo: () => {},
        arc: () => {},
        stroke: () => {},
        fill: () => {},
        fillText: () => {},
        save: () => {},
        restore: () => {},
        scale: () => {},
        drawImage: () => {},
        createLinearGradient: () => ({ addColorStop: () => {} }),
        getImageData: (_x: number, _y: number, w: number, h: number) =>
          new ImageData(buf.slice(0, w * h * 4), w, h),
        putImageData: () => {},
        createImageData: (w: number, h: number) => new ImageData(w, h),
      } as unknown as CanvasRenderingContext2D;
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    window.localStorage.clear();
    document.body.innerHTML = '';
  });

  it('defaults to OFF with zero AudioContext instantiation, starts/stops cleanly, and persists state in localStorage', () => {
    const engine = new AmbientAudioEngine();
    expect(engine.isEnabled).toBe(false);
    expect(engine.currentTheme).toBe('none');
    // Respects WebView2/WKWebView autoplay policy: no AudioContext created while OFF
    expect(createdContexts).toHaveLength(0);

    // Enable audio -> builds stereo ConvolverNode impulse response + filtered atmosphere + schedules phrases
    engine.toggle();
    expect(engine.isEnabled).toBe(true);
    expect(window.localStorage.getItem(AMBIENT_AUDIO_STORAGE_KEY)).toBe('true');
    expect(createdContexts).toHaveLength(1);

    const ctx = createdContexts[0];
    expect(ctx.convolvers).toHaveLength(1);
    expect(ctx.convolvers[0].buffer?.numberOfChannels).toBe(2);
    expect(ctx.bufferSources).toHaveLength(1);
    expect(ctx.bufferSources[0].loop).toBe(true);
    expect(ctx.bufferSources[0].started).toBe(true);

    // Trigger a melodic phrase and verify warm sine + detuned triangle oscillators + lowpass filter
    const oscCountBefore = ctx.oscillators.length;
    const notesPlayed = engine.triggerPhraseNow();
    expect(notesPlayed).toBeGreaterThanOrEqual(2);
    const voiceOscs = ctx.oscillators.slice(oscCountBefore);
    expect(voiceOscs.length).toBe(notesPlayed * 2);
    expect(voiceOscs.some((o) => o.type === 'sine')).toBe(true);
    expect(
      voiceOscs.some((o) => o.type === 'triangle' && o.detune.value !== 0)
    ).toBe(true);

    // Advance organic phrase timer (initial bloom + 5-12s subsequent phrase)
    const afterFirstCount = ctx.oscillators.length;
    vi.advanceTimersByTime(1500 + PHRASE_INTERVAL_MAX_MS);
    expect(ctx.oscillators.length).toBeGreaterThan(afterFirstCount);

    // Disable audio -> persists 'false', ramps master gain to 0, and suspends AudioContext
    engine.toggle();
    expect(engine.isEnabled).toBe(false);
    expect(window.localStorage.getItem(AMBIENT_AUDIO_STORAGE_KEY)).toBe('false');

    const masterGain = ctx.gains[0];
    const lastMasterRamp =
      masterGain.gain.events[masterGain.gain.events.length - 1];
    expect(lastMasterRamp.value).toBe(0);

    vi.advanceTimersByTime(700);
    expect(ctx.suspendCalls).toBe(1);
    engine.dispose();

    // Persisted 'true' restores ON state on subsequent instantiation
    window.localStorage.setItem(AMBIENT_AUDIO_STORAGE_KEY, 'true');
    const restoredEngine = new AmbientAudioEngine();
    expect(restoredEngine.isEnabled).toBe(true);
    expect(createdContexts).toHaveLength(2);
    restoredEngine.dispose();
  });

  it('defines all 7 skybox musical themes (5–12s intervals) and crossfades (~1.5s) when switching backgrounds', () => {
    const allIds: StageBackgroundId[] = STAGE_BACKGROUNDS.map((b) => b.id);
    expect(allIds).toEqual([
      'none',
      'overworldDay',
      'sunsetPlains',
      'starryNight',
      'snowyTaiga',
      'netherRealm',
      'endVoid',
    ]);

    for (const id of allIds) {
      const spec = AMBIENT_THEMES[id];
      expect(spec).toBeDefined();
      expect(spec.intervalMinMs).toBeGreaterThanOrEqual(PHRASE_INTERVAL_MIN_MS);
      expect(spec.intervalMaxMs).toBeLessThanOrEqual(PHRASE_INTERVAL_MAX_MS);
      expect(spec.voicings.length).toBeGreaterThanOrEqual(5);
    }
    expect(AMBIENT_THEMES.netherRealm.drone).toBeDefined();
    expect(AMBIENT_THEMES.endVoid.drone).toBeDefined();

    const engine = new AmbientAudioEngine();
    // Changing theme while OFF updates active theme without touching AudioContext
    engine.setTheme('starryNight');
    expect(engine.currentTheme).toBe('starryNight');
    expect(createdContexts).toHaveLength(0);

    // Enable -> starts directly in starryNight
    engine.setEnabled(true);
    const ctx = createdContexts[0];
    // Gains created so far: [0] masterGain, [1] wetGain, [2] starryNight busGain, ...
    const starryNightBus = ctx.gains[2];

    ctx.currentTime = 10;
    const gainsBeforeSwitch = ctx.gains.length;
    engine.setTheme('netherRealm');
    expect(engine.currentTheme).toBe('netherRealm');

    // Outgoing starryNight bus ramps linearly to 0 at currentTime + 1.5s
    expect(starryNightBus.gain.events).toContainEqual({
      method: 'linearRampToValueAtTime',
      value: 0,
      time: 10 + THEME_CROSSFADE_SECONDS,
    });

    // Incoming netherRealm bus ramps linearly from 0 to 1 at currentTime + 1.5s
    const netherBus = ctx.gains[gainsBeforeSwitch];
    expect(netherBus.gain.events).toContainEqual({
      method: 'linearRampToValueAtTime',
      value: 1,
      time: 10 + THEME_CROSSFADE_SECONDS,
    });

    // After 1.5s crossfade completes, outgoing session disconnects cleanly
    vi.advanceTimersByTime(1700);
    expect(starryNightBus.disconnected).toBe(true);
    expect(netherBus.disconnected).toBe(false);

    engine.dispose();
  });

  it('fades out automatically on document.visibilitychange when hidden and resumes smoothly when visible', () => {
    const engine = new AmbientAudioEngine();
    engine.setEnabled(true);
    const ctx = createdContexts[0];
    const masterGain = ctx.gains[0];

    Object.defineProperty(document, 'hidden', { value: true, configurable: true });
    Object.defineProperty(document, 'visibilityState', {
      value: 'hidden',
      configurable: true,
    });
    document.dispatchEvent(new Event('visibilitychange'));

    expect(engine.isHiddenPaused).toBe(true);
    expect(
      masterGain.gain.events[masterGain.gain.events.length - 1].value
    ).toBe(0);

    vi.advanceTimersByTime(600);
    expect(ctx.suspendCalls).toBe(1);

    // Return to foreground -> resumes context and fades masterGain back in
    Object.defineProperty(document, 'hidden', { value: false, configurable: true });
    Object.defineProperty(document, 'visibilityState', {
      value: 'visible',
      configurable: true,
    });
    document.dispatchEvent(new Event('visibilitychange'));

    expect(engine.isHiddenPaused).toBe(false);
    expect(ctx.resumeCalls).toBeGreaterThanOrEqual(1);
    expect(
      masterGain.gain.events[masterGain.gain.events.length - 1].value
    ).toBeGreaterThan(0);

    engine.dispose();
  });

  it('renders compact header 🔇 / 🔊 toggle next to RO | EN, updates bilingual tooltips, and syncs theme with 3D skybox selector', () => {
    const mount = document.createElement('div');
    document.body.appendChild(mount);
    const app = new SkinvilApp(mount);

    const audioBtn = mount.querySelector<HTMLButtonElement>(
      '.top-bar-primary button.audio-toggle-btn'
    )!;
    const langPill = mount.querySelector<HTMLElement>(
      '.top-bar-primary .lang-pill'
    )!;

    expect(audioBtn).not.toBeNull();
    expect(audioBtn.nextElementSibling).toBe(langPill);

    // Defaults to OFF (🔇) with English tooltip
    expect(audioBtn.textContent).toBe('🔇');
    expect(audioBtn.getAttribute('aria-pressed')).toBe('false');
    expect(audioBtn.title).toContain('Turn on calm ambient music');
    expect(app.audioEngine.isEnabled).toBe(false);

    // Click toggle -> ON (🔊), saved in localStorage
    audioBtn.click();
    expect(audioBtn.textContent).toBe('🔊');
    expect(audioBtn.getAttribute('aria-pressed')).toBe('true');
    expect(audioBtn.title).toBe('Mute ambient music');
    expect(window.localStorage.getItem(AMBIENT_AUDIO_STORAGE_KEY)).toBe('true');

    // Switch language to Romanian -> tooltip updates dynamically
    const roBtn = mount.querySelectorAll<HTMLButtonElement>('.lang-btn')[0];
    roBtn.click();
    expect(audioBtn.title).toBe('Oprește muzica ambientală');

    // Select 3D Skybox backgrounds from the viewport dropdown -> syncs audioEngine theme live
    const endOption = mount.querySelector<HTMLButtonElement>(
      'button.bg-option-btn[data-bg-id="endVoid"]'
    )!;
    endOption.click();
    expect(app.audioEngine.currentTheme).toBe('endVoid');

    const overworldOption = mount.querySelector<HTMLButtonElement>(
      'button.bg-option-btn[data-bg-id="overworldDay"]'
    )!;
    overworldOption.click();
    expect(app.audioEngine.currentTheme).toBe('overworldDay');

    app.dispose();

    // Remount SkinvilApp -> restores persisted ON (🔊) state from localStorage
    const mount2 = document.createElement('div');
    document.body.appendChild(mount2);
    const app2 = new SkinvilApp(mount2);
    const audioBtn2 = mount2.querySelector<HTMLButtonElement>(
      'button.audio-toggle-btn'
    )!;
    expect(audioBtn2.textContent).toBe('🔊');
    expect(audioBtn2.getAttribute('aria-pressed')).toBe('true');
    app2.dispose();
  });
});
