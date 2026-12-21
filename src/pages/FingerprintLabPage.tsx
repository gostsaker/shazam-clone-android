import React, { useState } from 'react';
import { CheckCircle2, Database, Play, Radio, Sparkles, Zap } from 'lucide-react';
import {
  decodedSampleCache,
  fingerprintDb,
  indexTrackFromUrl,
} from '../audio/audioUtils';
import {
  computeFingerprint,
  extractNoisySnippet,
  FingerprintResult,
  formatTime,
  MatchCandidate,
} from '../audio/fingerprint';
import { Track } from '../data/catalog';
import { FingerprintVisualizer } from '../components/FingerprintVisualizer';

interface FingerprintLabPageProps {
  tracks: Track[];
  indexedIds: Set<string>;
  onMarkIndexed: (id: string) => void;
  onSelectSong: (track: Track) => void;
}

export const FingerprintLabPage: React.FC<FingerprintLabPageProps> = ({
  tracks,
  indexedIds,
  onMarkIndexed,
  onSelectSong,
}) => {
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('Index catalog tracks to benchmark the acoustic matcher with noisy random slices.');
  const [noise, setNoise] = useState(0.2);
  const [clipSec, setClipSec] = useState(4);
  const [lastQuery, setLastQuery] = useState<FingerprintResult | null>(null);
  const [lastMatch, setLastMatch] = useState<MatchCandidate | null>(null);
  const [benchResults, setBenchResults] = useState<
    Array<{ title: string; matchedTitle: string; correct: boolean; score: number; confidence: number; offsetSec: number; actualSec: number; timeMs: number }>
  >([]);

  const handleIndexAll = async () => {
    setBusy(true);
    const list = tracks.slice(0, 12);
    for (let i = 0; i < list.length; i++) {
      const t = list[i];
      if (fingerprintDb.has(t.id)) continue;
      setStatus(`Fingerprinting ${i + 1}/${list.length}: ${t.title}…`);
      try {
        await indexTrackFromUrl(t.id, t.previewUrl);
        onMarkIndexed(t.id);
      } catch {}
    }
    setStatus(`Ready! ${fingerprintDb.indexedTracks.size} tracks indexed.`);
    setBusy(false);
  };

  const handleRunBenchmark = async () => {
    setBusy(true);
    const sampleTracks = tracks.filter((t) => Boolean(t.previewUrl)).slice(0, 6);
    for (let i = 0; i < sampleTracks.length; i++) {
      const t = sampleTracks[i];
      if (!decodedSampleCache.has(t.id)) {
        setStatus(`Decoding benchmark audio (${i + 1}/${sampleTracks.length}): ${t.title}…`);
        try {
          await indexTrackFromUrl(t.id, t.previewUrl);
          onMarkIndexed(t.id);
        } catch {}
      }
    }

    const pool = sampleTracks.filter((t) => decodedSampleCache.has(t.id));
    if (pool.length === 0) {
      setStatus('Could not download preview audio to benchmark. Check network connection.');
      setBusy(false);
      return;
    }

    const results: typeof benchResults = [];
    let latestFp: FingerprintResult | null = null;
    let latestCand: MatchCandidate | null = null;

    for (const track of pool) {
      const pcm = decodedSampleCache.get(track.id)!;
      const maxStart = Math.max(2, pcm.length / 11025 - clipSec - 1);
      const startSec = 2 + Math.random() * Math.max(1, maxStart - 2);
      const snippet = extractNoisySnippet(pcm, startSec, clipSec, noise);
      const t0 = performance.now();
      const qfp = computeFingerprint(snippet);
      const matches = fingerprintDb.match(qfp);
      const dtMs = performance.now() - t0;
      const best = matches[0];
      const matchedTrack = best ? tracks.find((x) => x.id === best.trackId) : null;
      latestFp = qfp;
      latestCand = best ?? null;

      results.push({
        title: track.title,
        matchedTitle: matchedTrack?.title ?? 'No Match',
        correct: matchedTrack?.id === track.id,
        score: best?.score ?? 0,
        confidence: best?.confidence ?? 0,
        offsetSec: best?.matchedAtSec ?? 0,
        actualSec: startSec,
        timeMs: Math.round(dtMs),
      });
    }

    setLastQuery(latestFp);
    setLastMatch(latestCand);
    setBenchResults(results);
    const hits = results.filter((r) => r.correct).length;
    setStatus(`Benchmark complete: ${hits}/${results.length} exact matches (+${Math.round(noise * 100)}% ambient noise, ${clipSec}s clips).`);
    setBusy(false);
  };

  const totalHashes = Array.from(fingerprintDb.indexedTracks.values()).reduce((s, x) => s + x.hashCount, 0);

  return (
    <section className="section" style={{ paddingTop: 112 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: 24, flexWrap: 'wrap', marginBottom: 32 }}>
        <div>
          <div style={{ fontSize: 12.5, fontWeight: 700, letterSpacing: '0.1em', color: '#0088ff', textTransform: 'uppercase' }}>
            Interactive Algorithm Lab
          </div>
          <h1 style={{ fontSize: 'clamp(34px, 4vw, 48px)', margin: '6px 0 8px', letterSpacing: '-0.03em' }}>
            Shazam Acoustic Fingerprinting
          </h1>
          <p style={{ margin: 0, color: '#636366', fontSize: 16, maxWidth: 680 }}>
            Real client-side implementation of Avery Wang&apos;s spectrogram constellation hashing algorithm: 11.025 kHz resampling, Radix-2 FFT, 6-band log peak picking, combinatorial anchor–target hashing, and Δt offset histogram voting.
          </p>
        </div>

        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
          <button className="btn-primary-blue" onClick={handleIndexAll} disabled={busy}>
            <Database size={16} />
            <span>Index Top 12 Tracks</span>
          </button>
          <button
            className="btn-primary-blue"
            style={{ background: '#1c1c1e', boxShadow: 'none' }}
            onClick={handleRunBenchmark}
            disabled={busy}
          >
            <Zap size={16} />
            <span>Run Noise Benchmark</span>
          </button>
        </div>
      </div>

      <div className="lab-stats-grid">
        <div style={{ background: '#f2f2f7', borderRadius: 20, padding: 20 }}>
          <div style={{ fontSize: 12.5, color: '#636366', fontWeight: 700, textTransform: 'uppercase' }}>Indexed Tracks</div>
          <div style={{ fontSize: 34, fontWeight: 700, marginTop: 4 }}>{indexedIds.size}</div>
        </div>
        <div style={{ background: '#f2f2f7', borderRadius: 20, padding: 20 }}>
          <div style={{ fontSize: 12.5, color: '#636366', fontWeight: 700, textTransform: 'uppercase' }}>Stored Hashes</div>
          <div style={{ fontSize: 34, fontWeight: 700, marginTop: 4 }}>{totalHashes.toLocaleString()}</div>
        </div>
        <div style={{ background: '#f2f2f7', borderRadius: 20, padding: 20 }}>
          <div style={{ fontSize: 12.5, color: '#636366', fontWeight: 700, textTransform: 'uppercase' }}>FFT Parameters</div>
          <div style={{ fontSize: 20, fontWeight: 700, marginTop: 10 }}>1024 · Hop 256 · 11kHz</div>
        </div>
      </div>

      <div style={{ background: '#f8f9fb', border: '1px solid #e5e5ea', borderRadius: 22, padding: 22, marginBottom: 28 }}>
        <div className="lab-controls-grid">
          <label style={{ fontSize: 13.5, fontWeight: 600 }}>
            <div>Ambient Noise: {Math.round(noise * 100)}%</div>
            <input type="range" min={0} max={0.5} step={0.05} value={noise} onChange={(e) => setNoise(Number(e.target.value))} style={{ width: '100%', accentColor: '#0088ff' }} />
          </label>
          <label style={{ fontSize: 13.5, fontWeight: 600 }}>
            <div>Snippet Length: {clipSec}s</div>
            <input type="range" min={2} max={8} step={1} value={clipSec} onChange={(e) => setClipSec(Number(e.target.value))} style={{ width: '100%', accentColor: '#0088ff' }} />
          </label>
          <div style={{ fontSize: 14, color: '#1c1c1e', fontWeight: 600, display: 'flex', alignItems: 'center', gap: 8 }}>
            <Radio size={18} color="#0088ff" />
            <span>{status}</span>
          </div>
        </div>
      </div>

      {lastQuery && (
        <div style={{ marginBottom: 28, background: '#0c1220', padding: 22, borderRadius: 24, color: '#fff' }}>
          <FingerprintVisualizer queryFp={lastQuery} bestMatch={lastMatch} title="Latest Benchmark Query Constellation & Δt Histogram" />
        </div>
      )}

      {benchResults.length > 0 && (
        <div style={{ border: '1px solid #e5e5ea', borderRadius: 22, overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 14 }}>
            <thead style={{ background: '#f2f2f7', textAlign: 'left' }}>
              <tr>
                <th style={{ padding: '14px 18px' }}>Ground Truth Track</th>
                <th style={{ padding: '14px 18px' }}>Identified Match</th>
                <th style={{ padding: '14px 18px' }}>Offset (Pred / True)</th>
                <th style={{ padding: '14px 18px' }}>Votes</th>
                <th style={{ padding: '14px 18px' }}>Confidence</th>
                <th style={{ padding: '14px 18px' }}>Latency</th>
              </tr>
            </thead>
            <tbody>
              {benchResults.map((r, i) => (
                <tr key={i} style={{ borderTop: '1px solid #e5e5ea' }}>
                  <td style={{ padding: '12px 18px', fontWeight: 600 }}>{r.title}</td>
                  <td style={{ padding: '12px 18px', color: r.correct ? '#047857' : '#dc2626', fontWeight: 600 }}>
                    {r.correct && <CheckCircle2 size={14} style={{ verticalAlign: 'middle', marginRight: 6 }} />}
                    {r.matchedTitle}
                  </td>
                  <td style={{ padding: '12px 18px' }}>
                    {formatTime(r.offsetSec)} / {formatTime(r.actualSec)}
                  </td>
                  <td style={{ padding: '12px 18px' }}>{r.score}</td>
                  <td style={{ padding: '12px 18px' }}>{r.confidence}%</td>
                  <td style={{ padding: '12px 18px' }}>{r.timeMs} ms</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div style={{ marginTop: 36 }}>
        <h2 className="section__heading" style={{ marginBottom: 18 }}>Indexed Track Status</h2>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: 14 }}>
          {tracks.slice(0, 12).map((t) => {
            const isIdx = indexedIds.has(t.id);
            const stats = fingerprintDb.indexedTracks.get(t.id);
            return (
              <div
                key={t.id}
                onClick={() => onSelectSong(t)}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 12,
                  padding: 12,
                  borderRadius: 16,
                  border: '1px solid #e5e5ea',
                  cursor: 'pointer',
                }}
              >
                <img src={t.artworkSmall} alt={t.title} style={{ width: 48, height: 48, borderRadius: 10, objectFit: 'cover' }} />
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div style={{ fontSize: 14, fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {t.title}
                  </div>
                  <div style={{ fontSize: 12, color: isIdx ? '#047857' : '#8e8e93', fontWeight: 600 }}>
                    {isIdx ? `✓ ${stats?.hashCount ?? 0} hashes` : 'Not indexed yet'}
                  </div>
                </div>
                <Play size={14} color="#8e8e93" />
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
};
