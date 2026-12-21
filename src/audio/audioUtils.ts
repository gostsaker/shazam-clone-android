import {
  computeFingerprint,
  downmixAndResample,
  FingerprintDatabase,
  FingerprintResult,
  TARGET_SAMPLE_RATE,
} from './fingerprint';

const audioCtxRef: { current: AudioContext | null } = { current: null };

export function getAudioContext(): AudioContext {
  if (!audioCtxRef.current || audioCtxRef.current.state === 'closed') {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    audioCtxRef.current = new Ctx();
  }
  return audioCtxRef.current;
}

export async function decodeAudioArrayBuffer(buffer: ArrayBuffer): Promise<Float32Array> {
  const ctx = getAudioContext();
  const decoded = await ctx.decodeAudioData(buffer.slice(0));
  const channels: Float32Array[] = [];
  for (let c = 0; c < decoded.numberOfChannels; c++) {
    channels.push(decoded.getChannelData(c));
  }
  return downmixAndResample(channels, decoded.sampleRate, TARGET_SAMPLE_RATE);
}

export async function decodeAudioFromUrl(url: string): Promise<Float32Array> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Failed to fetch audio (${res.status})`);
  const buf = await res.arrayBuffer();
  return decodeAudioArrayBuffer(buf);
}

export async function decodeAudioFile(file: File): Promise<Float32Array> {
  const buf = await file.arrayBuffer();
  return decodeAudioArrayBuffer(buf);
}

export function playPcmSamples(samples: Float32Array, sampleRate = TARGET_SAMPLE_RATE): AudioBufferSourceNode {
  const ctx = getAudioContext();
  if (ctx.state === 'suspended') {
    ctx.resume().catch(() => {});
  }
  const buffer = ctx.createBuffer(1, samples.length, sampleRate);
  buffer.getChannelData(0).set(samples);
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  src.connect(ctx.destination);
  src.start();
  return src;
}

/**
 * Shared singleton fingerprint database + cached PCM samples for instant clip testing.
 */
export const fingerprintDb = new FingerprintDatabase();
export const decodedSampleCache = new Map<string, Float32Array>();
export const fingerprintCache = new Map<string, FingerprintResult>();

let preloadedPromise: Promise<string[]> | null = null;

/**
 * Load the bundled 28-track (70,903-hash) precomputed fingerprint index once for instant matching.
 */
export async function preloadBundledFingerprints(): Promise<string[]> {
  if (preloadedPromise) return preloadedPromise;
  preloadedPromise = (async () => {
    try {
      const res = await fetch('/fingerprints.json');
      if (!res.ok) return [];
      const data = (await res.json()) as {
        tracks?: Array<{ id: string; peaks: number; durationSec: number; h: number[] }>;
      };
      const ids: string[] = [];
      for (const t of data.tracks ?? []) {
        fingerprintDb.addPackedTrack(t.id, t.peaks, t.durationSec, t.h);
        ids.push(t.id);
      }
      return ids;
    } catch {
      return [];
    }
  })();
  return preloadedPromise;
}

export async function indexTrackFromUrl(trackId: string, previewUrl: string): Promise<FingerprintResult> {
  const existing = fingerprintCache.get(trackId);
  if (existing && fingerprintDb.has(trackId)) return existing;
  const pcm = await decodeAudioFromUrl(previewUrl);
  const fp = computeFingerprint(pcm);
  decodedSampleCache.set(trackId, pcm);
  fingerprintCache.set(trackId, fp);
  fingerprintDb.addTrack(trackId, fp);
  return fp;
}

export async function indexTrackFromFile(trackId: string, file: File): Promise<{ fp: FingerprintResult; pcm: Float32Array }> {
  const pcm = await decodeAudioFile(file);
  const fp = computeFingerprint(pcm);
  decodedSampleCache.set(trackId, pcm);
  fingerprintCache.set(trackId, fp);
  fingerprintDb.addTrack(trackId, fp);
  return { fp, pcm };
}

/**
 * Record from the user's microphone for `durationMs` and return mono 11025 Hz samples + abort handle.
 */
export interface MicRecorderSession {
  stream: MediaStream;
  analyser: AnalyserNode;
  stop: () => Promise<Float32Array>;
  cancel: () => void;
}

export async function startMicCapture(): Promise<MicRecorderSession> {
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: {
      echoCancellation: false,
      noiseSuppression: false,
      autoGainControl: false,
    },
  });
  const ctx = getAudioContext();
  if (ctx.state === 'suspended') {
    await ctx.resume();
  }
  const source = ctx.createMediaStreamSource(stream);
  const analyser = ctx.createAnalyser();
  analyser.fftSize = 256;
  analyser.smoothingTimeConstant = 0.78;
  source.connect(analyser);

  const chunks: Float32Array[] = [];
  const processor = ctx.createScriptProcessor(4096, 1, 1);
  source.connect(processor);
  processor.connect(ctx.destination);
  const silentGain = ctx.createGain();
  silentGain.gain.value = 0;
  processor.disconnect();
  processor.connect(silentGain);
  silentGain.connect(ctx.destination);

  let active = true;
  processor.onaudioprocess = (e) => {
    if (!active) return;
    chunks.push(new Float32Array(e.inputBuffer.getChannelData(0)));
  };

  const cleanup = () => {
    active = false;
    try {
      processor.disconnect();
      silentGain.disconnect();
      source.disconnect();
      analyser.disconnect();
    } catch {}
    stream.getTracks().forEach((t) => t.stop());
  };

  return {
    stream,
    analyser,
    stop: async () => {
      cleanup();
      const totalLen = chunks.reduce((acc, c) => acc + c.length, 0);
      const merged = new Float32Array(totalLen);
      let off = 0;
      for (const c of chunks) {
        merged.set(c, off);
        off += c.length;
      }
      return downmixAndResample([merged], ctx.sampleRate, TARGET_SAMPLE_RATE);
    },
    cancel: () => {
      cleanup();
    },
  };
}
