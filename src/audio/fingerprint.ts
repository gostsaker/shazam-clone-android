import { FFT } from './fft';

export const TARGET_SAMPLE_RATE = 11025;
export const FFT_SIZE = 1024;
export const HOP_SIZE = 256;
export const FRAME_DURATION_SEC = HOP_SIZE / TARGET_SAMPLE_RATE; // ~0.02322s

// Log-spaced frequency bands (~108 Hz to ~5380 Hz at 11025 Hz SR)
const BANDS: ReadonlyArray<readonly [number, number]> = [
  [10, 20],
  [20, 40],
  [40, 80],
  [80, 160],
  [160, 320],
  [320, 500],
];

const FAN_OUT = 5;
const MIN_DT = 2;
const MAX_DT = 64;

export interface ConstellationPeak {
  t: number; // frame index
  f: number; // frequency bin (0..511)
  mag: number;
  band: number;
}

export interface FingerprintHash {
  hash: number;
  anchorTime: number;
  f1: number;
  f2: number;
  t2: number;
}

export interface FingerprintResult {
  durationSec: number;
  frameCount: number;
  peaks: ConstellationPeak[];
  hashes: FingerprintHash[];
  /** Downsampled spectrogram energy matrix (frames x 64 freq bins) for visualization. */
  spectrogram: number[][];
}

export interface MatchCandidate {
  trackId: string;
  score: number; // peak aligned offset votes
  totalHits: number;
  bestOffsetFrames: number;
  matchedAtSec: number;
  confidence: number; // 0..99
  histogram: Array<{ offsetFrames: number; count: number }>;
  matchedPairs: Array<{ queryT: number; dbT: number; f1: number; f2: number; t2: number }>;
}

const fft = new FFT(FFT_SIZE);

/**
 * Downmix multi-channel AudioBuffer PCM to mono and resample to 11025 Hz
 * using a simple averaging anti-alias filter.
 */
export function downmixAndResample(
  channels: Float32Array[],
  sourceSampleRate: number,
  targetSampleRate = TARGET_SAMPLE_RATE
): Float32Array {
  const srcLen = channels[0].length;
  const mono = new Float32Array(srcLen);
  const chCount = channels.length;
  for (let c = 0; c < chCount; c++) {
    const ch = channels[c];
    for (let i = 0; i < srcLen; i++) {
      mono[i] += ch[i];
    }
  }
  if (chCount > 1) {
    const inv = 1 / chCount;
    for (let i = 0; i < srcLen; i++) mono[i] *= inv;
  }

  if (Math.abs(sourceSampleRate - targetSampleRate) < 1) {
    return mono;
  }

  const ratio = sourceSampleRate / targetSampleRate;
  const dstLen = Math.floor(srcLen / ratio);
  const out = new Float32Array(dstLen);

  for (let i = 0; i < dstLen; i++) {
    const start = i * ratio;
    const end = Math.min(srcLen, (i + 1) * ratio);
    const iStart = Math.floor(start);
    const iEnd = Math.max(iStart + 1, Math.floor(end));
    let sum = 0;
    let count = 0;
    for (let j = iStart; j < iEnd && j < srcLen; j++) {
      sum += mono[j];
      count++;
    }
    out[i] = count > 0 ? sum / count : 0;
  }
  return out;
}

/**
 * Compute constellation peaks & combinatorial Shazam hashes from mono 11025 Hz PCM samples.
 */
export function computeFingerprint(samples: Float32Array): FingerprintResult {
  const frameCount = Math.max(0, Math.floor((samples.length - FFT_SIZE) / HOP_SIZE) + 1);
  const frameBuf = new Float32Array(FFT_SIZE);
  const re = new Float32Array(FFT_SIZE);
  const im = new Float32Array(FFT_SIZE);
  const mag = new Float32Array(FFT_SIZE >> 1);

  // Per-frame top peak in each of the 6 log bands
  const bandPeakBin: Int16Array[] = Array.from({ length: BANDS.length }, () => new Int16Array(frameCount));
  const bandPeakMag: Float32Array[] = Array.from({ length: BANDS.length }, () => new Float32Array(frameCount));
  const frameAvg = new Float32Array(frameCount);

  const specBins = 48;
  const specStride = Math.max(1, Math.floor(frameCount / 160));
  const spectrogram: number[][] = [];

  for (let t = 0; t < frameCount; t++) {
    const offset = t * HOP_SIZE;
    frameBuf.set(samples.subarray(offset, offset + FFT_SIZE));
    fft.magnitudeSpectrum(frameBuf, re, im, mag);

    let sumPeak = 0;
    for (let b = 0; b < BANDS.length; b++) {
      const [lo, hi] = BANDS[b];
      let maxVal = 0;
      let maxBin = lo;
      for (let k = lo; k < hi; k++) {
        if (mag[k] > maxVal) {
          maxVal = mag[k];
          maxBin = k;
        }
      }
      bandPeakBin[b][t] = maxBin;
      bandPeakMag[b][t] = maxVal;
      sumPeak += maxVal;
    }
    frameAvg[t] = sumPeak / BANDS.length;

    if (t % specStride === 0) {
      const col = new Array<number>(specBins);
      for (let i = 0; i < specBins; i++) {
        // Log-mapped bin ranges from bin 4 to 480
        const lo = Math.floor(4 * Math.pow(120, i / specBins));
        const hi = Math.max(lo + 1, Math.floor(4 * Math.pow(120, (i + 1) / specBins)));
        let m = 0;
        for (let k = lo; k < hi && k < mag.length; k++) {
          if (mag[k] > m) m = mag[k];
        }
        col[i] = Math.log1p(m * 3);
      }
      spectrogram.push(col);
    }
  }

  // Compute global running band means for adaptive thresholding
  const bandMean = new Float32Array(BANDS.length);
  for (let b = 0; b < BANDS.length; b++) {
    let sum = 0;
    for (let t = 0; t < frameCount; t++) sum += bandPeakMag[b][t];
    bandMean[b] = frameCount > 0 ? sum / frameCount : 0;
  }

  // Pick temporal local maxima above adaptive threshold
  const peaks: ConstellationPeak[] = [];
  for (let t = 1; t < frameCount - 1; t++) {
    const localThresh = frameAvg[t] * 0.72;
    for (let b = 0; b < BANDS.length; b++) {
      const val = bandPeakMag[b][t];
      if (val <= 1e-3) continue;
      if (val < Math.max(localThresh, bandMean[b] * 1.15)) continue;
      if (val >= bandPeakMag[b][t - 1] && val > bandPeakMag[b][t + 1]) {
        peaks.push({
          t,
          f: bandPeakBin[b][t],
          mag: val,
          band: b,
        });
      }
    }
  }

  // Combinatorial anchor-target hashing
  const hashes: FingerprintHash[] = [];
  for (let i = 0; i < peaks.length; i++) {
    const anchor = peaks[i];
    let paired = 0;
    for (let j = i + 1; j < peaks.length && paired < FAN_OUT; j++) {
      const target = peaks[j];
      const dt = target.t - anchor.t;
      if (dt < MIN_DT) continue;
      if (dt > MAX_DT) break;
      const hash = ((anchor.f & 0x1ff) << 18) | ((target.f & 0x1ff) << 9) | (dt & 0x1ff);
      hashes.push({
        hash,
        anchorTime: anchor.t,
        f1: anchor.f,
        f2: target.f,
        t2: target.t,
      });
      paired++;
    }
  }

  return {
    durationSec: samples.length / TARGET_SAMPLE_RATE,
    frameCount,
    peaks,
    hashes,
    spectrogram,
  };
}

/**
 * In-memory inverted-index acoustic fingerprint database.
 */
export class FingerprintDatabase {
  // hash -> packed array of (trackIdIdx, anchorTime) stored as flat entries
  private index = new Map<number, Array<{ trackId: string; anchorTime: number }>>();
  public indexedTracks = new Map<string, { peakCount: number; hashCount: number; durationSec: number }>();

  public clear(): void {
    this.index.clear();
    this.indexedTracks.clear();
  }

  public has(trackId: string): boolean {
    return this.indexedTracks.has(trackId);
  }

  public addTrack(trackId: string, fp: FingerprintResult): void {
    if (this.indexedTracks.has(trackId)) return;
    for (const h of fp.hashes) {
      let bucket = this.index.get(h.hash);
      if (!bucket) {
        bucket = [];
        this.index.set(h.hash, bucket);
      }
      bucket.push({ trackId, anchorTime: h.anchorTime });
    }
    this.indexedTracks.set(trackId, {
      peakCount: fp.peaks.length,
      hashCount: fp.hashes.length,
      durationSec: fp.durationSec,
    });
  }

  /** Fast bulk loader for precomputed fingerprints.json packed [hash, anchorTime, ...] arrays. */
  public addPackedTrack(trackId: string, peakCount: number, durationSec: number, packedPairs: number[]): void {
    if (this.indexedTracks.has(trackId)) return;
    const len = packedPairs.length;
    for (let i = 0; i + 1 < len; i += 2) {
      const hash = packedPairs[i];
      const anchorTime = packedPairs[i + 1];
      let bucket = this.index.get(hash);
      if (!bucket) {
        bucket = [];
        this.index.set(hash, bucket);
      }
      bucket.push({ trackId, anchorTime });
    }
    this.indexedTracks.set(trackId, {
      peakCount,
      hashCount: Math.floor(len / 2),
      durationSec,
    });
  }

  public match(query: FingerprintResult): MatchCandidate[] {
    // trackId -> Map<deltaFrames, count>
    const histograms = new Map<string, Map<number, number>>();
    const totalHits = new Map<string, number>();
    const rawPairs = new Map<
      string,
      Array<{ delta: number; queryT: number; dbT: number; f1: number; f2: number; t2: number }>
    >();

    for (const qh of query.hashes) {
      const bucket = this.index.get(qh.hash);
      if (!bucket) continue;
      for (const hit of bucket) {
        const delta = hit.anchorTime - qh.anchorTime;
        let hist = histograms.get(hit.trackId);
        if (!hist) {
          hist = new Map();
          histograms.set(hit.trackId, hist);
        }
        hist.set(delta, (hist.get(delta) ?? 0) + 1);
        totalHits.set(hit.trackId, (totalHits.get(hit.trackId) ?? 0) + 1);

        let pairs = rawPairs.get(hit.trackId);
        if (!pairs) {
          pairs = [];
          rawPairs.set(hit.trackId, pairs);
        }
        if (pairs.length < 400) {
          pairs.push({
            delta,
            queryT: qh.anchorTime,
            dbT: hit.anchorTime,
            f1: qh.f1,
            f2: qh.f2,
            t2: qh.t2,
          });
        }
      }
    }

    const candidates: MatchCandidate[] = [];
    for (const [trackId, hist] of histograms.entries()) {
      // Score each delta with ±1 frame tolerance to absorb slight timing drift
      let bestDelta = 0;
      let bestScore = 0;
      for (const [delta] of hist.entries()) {
        const smoothed =
          (hist.get(delta - 1) ?? 0) + (hist.get(delta) ?? 0) + (hist.get(delta + 1) ?? 0);
        if (smoothed > bestScore) {
          bestScore = smoothed;
          bestDelta = delta;
        }
      }

      // Build compact histogram centered around bestDelta for visualization
      const sortedEntries = Array.from(hist.entries())
        .map(([offsetFrames, count]) => ({ offsetFrames, count }))
        .sort((a, b) => b.count - a.count)
        .slice(0, 18)
        .sort((a, b) => a.offsetFrames - b.offsetFrames);

      const alignedPairs = (rawPairs.get(trackId) ?? [])
        .filter((p) => Math.abs(p.delta - bestDelta) <= 2)
        .slice(0, 80)
        .map(({ queryT, dbT, f1, f2, t2 }) => ({ queryT, dbT, f1, f2, t2 }));

      candidates.push({
        trackId,
        score: bestScore,
        totalHits: totalHits.get(trackId) ?? 0,
        bestOffsetFrames: bestDelta,
        matchedAtSec: Math.max(0, bestDelta * FRAME_DURATION_SEC),
        confidence: 0,
        histogram: sortedEntries,
        matchedPairs: alignedPairs,
      });
    }

    candidates.sort((a, b) => b.score - a.score);

    // Calibrate confidence based on peak score and margin over runner-up
    const runnerUp = candidates.length > 1 ? candidates[1].score : 0;
    for (let i = 0; i < candidates.length; i++) {
      const c = candidates[i];
      if (c.score < 4) {
        c.confidence = Math.min(28, c.score * 6);
      } else {
        const ratioScore = i === 0 ? c.score / Math.max(3, runnerUp * 1.15) : c.score / Math.max(1, candidates[0].score);
        const absScore = Math.min(1, c.score / 28);
        const raw = i === 0 ? Math.min(1, ratioScore * 0.55) * 45 + absScore * 54 : Math.round(ratioScore * 45);
        c.confidence = Math.max(10, Math.min(99, Math.round(raw)));
      }
    }

    return candidates.slice(0, 5);
  }
}

/**
 * Utility: extract a clipped & optionally noisy Float32Array snippet from mono samples
 * to test the acoustic fingerprinter against real-world ambient interference.
 */
export function extractNoisySnippet(
  samples: Float32Array,
  startSec: number,
  durationSec: number,
  noiseLevel: number // 0..0.6
): Float32Array {
  const start = Math.max(0, Math.floor(startSec * TARGET_SAMPLE_RATE));
  const len = Math.min(samples.length - start, Math.floor(durationSec * TARGET_SAMPLE_RATE));
  const out = new Float32Array(len);
  for (let i = 0; i < len; i++) {
    const noise = noiseLevel > 0 ? (Math.random() * 2 - 1) * noiseLevel * 0.45 : 0;
    out[i] = Math.max(-1, Math.min(1, samples[start + i] + noise));
  }
  return out;
}

/** Format seconds as m:ss */
export function formatTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${String(r).padStart(2, '0')}`;
}
