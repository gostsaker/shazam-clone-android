/**
 * In-place iterative Radix-2 Cooley-Tukey FFT.
 * Optimized with precomputed twiddle tables for fast STFT computation in the browser.
 */
export class FFT {
  public readonly size: number;
  private readonly bitRev: Uint32Array;
  private readonly cosTable: Float32Array;
  private readonly sinTable: Float32Array;
  public readonly hann: Float32Array;

  constructor(size: number) {
    if ((size & (size - 1)) !== 0 || size < 2) {
      throw new Error(`FFT size must be a power of 2, got ${size}`);
    }
    this.size = size;
    this.bitRev = new Uint32Array(size);
    const bits = Math.log2(size);
    for (let i = 0; i < size; i++) {
      let x = i;
      let r = 0;
      for (let b = 0; b < bits; b++) {
        r = (r << 1) | (x & 1);
        x >>= 1;
      }
      this.bitRev[i] = r;
    }

    const half = size >> 1;
    this.cosTable = new Float32Array(half);
    this.sinTable = new Float32Array(half);
    for (let i = 0; i < half; i++) {
      const angle = (-2 * Math.PI * i) / size;
      this.cosTable[i] = Math.cos(angle);
      this.sinTable[i] = Math.sin(angle);
    }

    this.hann = new Float32Array(size);
    for (let i = 0; i < size; i++) {
      this.hann[i] = 0.5 * (1 - Math.cos((2 * Math.PI * i) / (size - 1)));
    }
  }

  /** Compute magnitude spectrum (length = size / 2) of a windowed real frame. */
  public magnitudeSpectrum(
    frame: Float32Array,
    re: Float32Array,
    im: Float32Array,
    outMag: Float32Array
  ): void {
    const n = this.size;
    const bitRev = this.bitRev;
    for (let i = 0; i < n; i++) {
      re[bitRev[i]] = frame[i] * this.hann[i];
      im[i] = 0;
    }

    for (let len = 2; len <= n; len <<= 1) {
      const half = len >> 1;
      const step = n / len;
      for (let i = 0; i < n; i += len) {
        let twIdx = 0;
        for (let j = 0; j < half; j++) {
          const cos = this.cosTable[twIdx];
          const sin = this.sinTable[twIdx];
          const idx1 = i + j;
          const idx2 = idx1 + half;
          const tRe = re[idx2] * cos - im[idx2] * sin;
          const tIm = re[idx2] * sin + im[idx2] * cos;
          re[idx2] = re[idx1] - tRe;
          im[idx2] = im[idx1] - tIm;
          re[idx1] += tRe;
          im[idx1] += tIm;
          twIdx += step;
        }
      }
    }

    const half = n >> 1;
    for (let i = 0; i < half; i++) {
      outMag[i] = Math.hypot(re[i], im[i]);
    }
  }
}
