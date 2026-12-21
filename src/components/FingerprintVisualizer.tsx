import React, { useEffect, useRef } from 'react';
import { FingerprintResult, MatchCandidate } from '../audio/fingerprint';

interface FingerprintVisualizerProps {
  queryFp: FingerprintResult | null;
  bestMatch?: MatchCandidate | null;
  title?: string;
}

/**
 * Renders the spectrogram, extracted constellation peaks, anchor-target hash pairs,
 * and the time-offset coherence histogram proving real acoustic matching.
 */
export const FingerprintVisualizer: React.FC<FingerprintVisualizerProps> = ({
  queryFp,
  bestMatch,
  title = 'Acoustic Constellation Map',
}) => {
  const specCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const histCanvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = specCanvasRef.current;
    if (!canvas || !queryFp) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    // Background
    ctx.fillStyle = '#070b14';
    ctx.fillRect(0, 0, w, h);

    const spec = queryFp.spectrogram;
    const cols = spec.length;
    const rows = cols > 0 ? spec[0].length : 0;

    if (cols > 0 && rows > 0) {
      let maxVal = 0.001;
      for (let x = 0; x < cols; x++) {
        for (let y = 0; y < rows; y++) {
          if (spec[x][y] > maxVal) maxVal = spec[x][y];
        }
      }
      const cw = w / cols;
      const ch = h / rows;
      for (let x = 0; x < cols; x++) {
        for (let y = 0; y < rows; y++) {
          const norm = Math.min(1, spec[x][y] / maxVal);
          if (norm < 0.08) continue;
          const r = Math.floor(norm * norm * 65);
          const g = Math.floor(norm * 145);
          const b = Math.floor(90 + norm * 165);
          ctx.fillStyle = `rgba(${r},${g},${b},${0.25 + norm * 0.72})`;
          ctx.fillRect(x * cw, h - (y + 1) * ch, Math.ceil(cw), Math.ceil(ch));
        }
      }
    }

    const totalFrames = Math.max(1, queryFp.frameCount);
    const toX = (t: number) => (t / totalFrames) * w;
    const toY = (f: number) => h - (Math.min(500, Math.max(0, f)) / 500) * h;

    // Draw matched anchor-target hash edges first
    if (bestMatch && bestMatch.matchedPairs.length > 0) {
      ctx.strokeStyle = 'rgba(233, 223, 45, 0.55)';
      ctx.lineWidth = 1.25;
      for (const pair of bestMatch.matchedPairs) {
        ctx.beginPath();
        ctx.moveTo(toX(pair.queryT), toY(pair.f1));
        ctx.lineTo(toX(pair.t2), toY(pair.f2));
        ctx.stroke();
      }
    }

    // Draw all constellation peaks
    ctx.fillStyle = 'rgba(0, 210, 255, 0.85)';
    for (const p of queryFp.peaks) {
      ctx.beginPath();
      ctx.arc(toX(p.t), toY(p.f), 2.1, 0, Math.PI * 2);
      ctx.fill();
    }

    // Highlight matched peaks in bright gold
    if (bestMatch && bestMatch.matchedPairs.length > 0) {
      ctx.fillStyle = '#e9df2d';
      for (const pair of bestMatch.matchedPairs) {
        ctx.beginPath();
        ctx.arc(toX(pair.queryT), toY(pair.f1), 3.1, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }, [queryFp, bestMatch]);

  useEffect(() => {
    const canvas = histCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#070b14';
    ctx.fillRect(0, 0, w, h);

    if (!bestMatch || bestMatch.histogram.length === 0) {
      ctx.fillStyle = 'rgba(255,255,255,0.45)';
      ctx.font = '12px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('No hash collisions yet', w / 2, h / 2);
      return;
    }

    const hist = bestMatch.histogram;
    const maxCount = Math.max(1, ...hist.map((b) => b.count));
    const padX = 16;
    const padY = 20;
    const barW = Math.max(6, (w - padX * 2) / hist.length - 4);

    hist.forEach((bin, idx) => {
      const x = padX + idx * ((w - padX * 2) / hist.length);
      const barH = Math.max(4, (bin.count / maxCount) * (h - padY * 2));
      const isPeak = Math.abs(bin.offsetFrames - bestMatch.bestOffsetFrames) <= 1;
      ctx.fillStyle = isPeak ? '#e9df2d' : 'rgba(0, 155, 255, 0.72)';
      ctx.fillRect(x, h - padY - barH, barW, barH);
    });

    ctx.fillStyle = 'rgba(255,255,255,0.68)';
    ctx.font = '11px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`Peak Δt = ${bestMatch.bestOffsetFrames} frames (${bestMatch.score} votes)`, 10, 14);
  }, [bestMatch]);

  if (!queryFp) return null;

  return (
    <div className="fingerprint-panel">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
        <span style={{ fontSize: 13, fontWeight: 700, letterSpacing: '0.02em' }}>{title}</span>
        <span style={{ fontSize: 12, color: 'rgba(255,255,255,0.72)' }}>
          {queryFp.peaks.length} peaks · {queryFp.hashes.length} hashes · {queryFp.durationSec.toFixed(1)}s
        </span>
      </div>
      <div className="fingerprint-panel__grid">
        <div>
          <canvas
            ref={specCanvasRef}
            width={440}
            height={148}
            style={{ width: '100%', height: 148, borderRadius: 12, display: 'block', border: '1px solid rgba(255,255,255,0.08)' }}
          />
          <div style={{ fontSize: 11, color: 'rgba(255,255,255,0.58)', marginTop: 6 }}>
            Cyan dots = spectrogram peaks · Yellow edges = aligned hash matches
          </div>
        </div>
        <div>
          <canvas
            ref={histCanvasRef}
            width={240}
            height={148}
            style={{ width: '100%', height: 148, borderRadius: 12, display: 'block', border: '1px solid rgba(255,255,255,0.08)' }}
          />
          <div style={{ fontSize: 11, color: 'rgba(255,255,255,0.58)', marginTop: 6 }}>
            Offset coherence histogram (Δt = dbTime − queryTime)
          </div>
        </div>
      </div>
    </div>
  );
};
