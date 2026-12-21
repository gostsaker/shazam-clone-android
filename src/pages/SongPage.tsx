import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Bookmark,
  Check,
  ExternalLink,
  Flame,
  Pause,
  Play,
  Share2,
  Sparkles,
  Ticket,
  Youtube,
} from 'lucide-react';
import {
  fingerprintCache,
  indexTrackFromUrl,
} from '../audio/audioUtils';
import { FingerprintResult } from '../audio/fingerprint';
import {
  formatDurationMs,
  formatShazamCount,
  generatePopularSegmentCurve,
  getPlatformLinks,
  Track,
} from '../data/catalog';
import { FingerprintVisualizer } from '../components/FingerprintVisualizer';
import { ShazamMark } from '../components/ShazamMark';
import { TrackRow } from '../components/TrackRow';

interface SongPageProps {
  track: Track;
  relatedTracks: Track[];
  isSaved: boolean;
  isPlaying: boolean;
  playingTrackId: string | null;
  onBack: () => void;
  onPlayToggle: (track: Track) => void;
  onToggleSave: (track: Track) => void;
  onSelectSong: (track: Track) => void;
  onMarkIndexed: (id: string) => void;
  onShare: (track: Track) => void;
}

export const SongPage: React.FC<SongPageProps> = ({
  track,
  relatedTracks,
  isSaved,
  isPlaying,
  playingTrackId,
  onBack,
  onPlayToggle,
  onToggleSave,
  onSelectSong,
  onMarkIndexed,
  onShare,
}) => {
  const [rightTab, setRightTab] = useState<'popular' | 'details'>('popular');
  const [fp, setFp] = useState<FingerprintResult | null>(() => fingerprintCache.get(track.id) ?? null);
  const [loadingFp, setLoadingFp] = useState(false);
  const [fpErr, setFpErr] = useState('');

  const curve = useMemo(() => generatePopularSegmentCurve(track.id, 36), [track.id]);
  const peakIdx = useMemo(() => curve.indexOf(Math.max(...curve)), [curve]);
  const peakTimeMs = Math.round((peakIdx / (curve.length - 1)) * track.durationMs);

  const areaPath = useMemo(() => {
    const w = 320;
    const h = 110;
    const step = w / (curve.length - 1);
    const pts = curve.map((v, i) => `${(i * step).toFixed(1)},${(h - v * 92).toFixed(1)}`);
    return `M 0,${h} L ${pts.join(' L ')} L ${w},${h} Z`;
  }, [curve]);

  const handleAnalyzeFingerprint = async () => {
    if (!track.previewUrl) return;
    setLoadingFp(true);
    setFpErr('');
    try {
      const result = await indexTrackFromUrl(track.id, track.previewUrl);
      setFp(result);
      onMarkIndexed(track.id);
    } catch (err) {
      setFpErr(err instanceof Error ? err.message : 'Unable to analyze audio preview.');
    } finally {
      setLoadingFp(false);
    }
  };

  const thisPlaying = playingTrackId === track.id && isPlaying;

  return (
    <div>
      <section className="song-hero">
        <div style={{ maxWidth: 1340, margin: '0 auto 24px' }}>
          <button
            onClick={onBack}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              background: 'none',
              border: 'none',
              color: '#636366',
              fontWeight: 600,
              fontSize: 14,
              padding: 0,
            }}
          >
            <ArrowLeft size={16} /> Back
          </button>
        </div>

        <div className="song-hero__inner">
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <h1 className="song-hero__title" style={{ margin: 0 }}>{track.title}</h1>
              {track.explicit && <span className="explicit-badge" style={{ width: 22, height: 22, fontSize: 12 }}>E</span>}
            </div>
            <div style={{ fontSize: 20, fontWeight: 600, color: '#48484a', margin: '8px 0 12px' }}>
              {track.artist}
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 14, color: '#636366', fontWeight: 600, marginBottom: 16 }}>
              <ShazamMark size={18} variant="white-on-dark" />
              <span>{formatShazamCount(track.shazamCount)}</span>
              <span>·</span>
              <span>{track.genre}</span>
              <span>·</span>
              <span>{track.year}</span>
            </div>

            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, background: '#e5e5ea', color: '#1c1c1e', borderRadius: 999, padding: '6px 14px', fontSize: 13, fontWeight: 600, marginBottom: 24 }}>
              <Ticket size={14} /> On Tour
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 14 }}>
              <a
                href={getPlatformLinks(track).youtube}
                target="_blank"
                rel="noreferrer"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 8,
                  background: '#ff0033',
                  color: '#fff',
                  height: 46,
                  padding: '0 22px',
                  borderRadius: 999,
                  fontWeight: 700,
                  fontSize: 15,
                }}
              >
                <Youtube size={18} />
                <span>Open on YouTube</span>
              </a>
              <button
                onClick={() => onPlayToggle(track)}
                style={{
                  width: 46,
                  height: 46,
                  borderRadius: '50%',
                  border: '1px solid #d1d1d6',
                  background: '#fff',
                  color: '#1c1c1e',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
                aria-label={thisPlaying ? 'Pause preview' : 'Play preview'}
              >
                {thisPlaying ? <Pause size={18} fill="currentColor" /> : <Play size={18} fill="currentColor" style={{ marginLeft: 2 }} />}
              </button>
              <button
                onClick={() => onToggleSave(track)}
                style={{
                  width: 46,
                  height: 46,
                  borderRadius: '50%',
                  border: '1px solid #d1d1d6',
                  background: isSaved ? '#0088ff' : '#fff',
                  color: isSaved ? '#fff' : '#1c1c1e',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
                aria-label={isSaved ? 'Saved to library' : 'Save to library'}
              >
                {isSaved ? <Check size={18} /> : <Bookmark size={18} />}
              </button>
            </div>

            <div className="platform-pills">
              <a className="platform-pill platform-pill--ytm" href={getPlatformLinks(track).youtubeMusic} target="_blank" rel="noreferrer">
                <ExternalLink size={12} /> YouTube Music
              </a>
              <a className="platform-pill platform-pill--spotify" href={getPlatformLinks(track).spotify} target="_blank" rel="noreferrer">
                <ExternalLink size={12} /> Spotify
              </a>
              <a className="platform-pill platform-pill--sc" href={getPlatformLinks(track).soundcloud} target="_blank" rel="noreferrer">
                <ExternalLink size={12} /> SoundCloud
              </a>
            </div>
          </div>

          <div className="song-hero__art">
            <img src={track.artworkUrl} alt={track.title} />
            <button
              className="icon-circle-dark"
              style={{ position: 'absolute', right: 14, bottom: 14, width: 42, height: 42, background: 'rgba(0,0,0,0.65)' }}
              onClick={() => onShare(track)}
              aria-label="Share song"
            >
              <Share2 size={18} />
            </button>
          </div>

          <div className="popular-segments-card">
            <div style={{ display: 'flex', gap: 22, borderBottom: '1px solid #e5e5ea', marginBottom: 18 }}>
              <button
                onClick={() => setRightTab('popular')}
                style={{
                  background: 'none',
                  border: 'none',
                  borderBottom: rightTab === 'popular' ? '2px solid #1c1c1e' : '2px solid transparent',
                  padding: '0 0 10px',
                  fontSize: 15,
                  fontWeight: 700,
                  color: rightTab === 'popular' ? '#1c1c1e' : '#8e8e93',
                }}
              >
                Popular Segments
              </button>
              <button
                onClick={() => setRightTab('details')}
                style={{
                  background: 'none',
                  border: 'none',
                  borderBottom: rightTab === 'details' ? '2px solid #1c1c1e' : '2px solid transparent',
                  padding: '0 0 10px',
                  fontSize: 15,
                  fontWeight: 700,
                  color: rightTab === 'details' ? '#1c1c1e' : '#8e8e93',
                }}
              >
                Song Details
              </button>
            </div>

            {rightTab === 'popular' ? (
              <div>
                <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, background: '#f2f2f7', borderRadius: 999, padding: '5px 12px', fontSize: 12.5, fontWeight: 700, marginBottom: 12 }}>
                  <Flame size={13} color="#fa233b" />
                  <span>{formatDurationMs(peakTimeMs)} · Most Popular</span>
                </div>
                <svg viewBox="0 0 320 112" style={{ width: '100%', height: 112, display: 'block' }}>
                  <defs>
                    <linearGradient id="segGrad" x1="0" y1="0" x2="1" y2="0">
                      <stop offset="0%" stopColor="#0088ff" />
                      <stop offset="50%" stopColor="#fa233b" />
                      <stop offset="100%" stopColor="#3b86f7" />
                    </linearGradient>
                  </defs>
                  <path d={areaPath} fill="#e5e5ea" />
                  <line x1="0" y1="110" x2="320" y2="110" stroke="url(#segGrad)" strokeWidth="4" strokeLinecap="round" />
                </svg>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: '#8e8e93', fontWeight: 600, marginTop: 6 }}>
                  <span>0:00</span>
                  <span>{formatDurationMs(track.durationMs)}</span>
                </div>
                <div style={{ marginTop: 14, fontSize: 11.5, fontWeight: 700, letterSpacing: '0.06em', color: '#8e8e93', textTransform: 'uppercase' }}>
                  Past 7 Days
                </div>
                <p style={{ margin: '4px 0 0', fontSize: 13.5, color: '#636366', lineHeight: 1.45 }}>
                  {track.title} was discovered most frequently around {formatDurationMs(peakTimeMs)} during the past week.
                </p>
              </div>
            ) : (
              <div style={{ display: 'grid', gap: 12, fontSize: 14 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid #f2f2f7', paddingBottom: 8 }}>
                  <span style={{ color: '#8e8e93' }}>Album</span>
                  <strong style={{ textAlign: 'right', maxWidth: 200 }}>{track.album || 'Single'}</strong>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid #f2f2f7', paddingBottom: 8 }}>
                  <span style={{ color: '#8e8e93' }}>Genre</span>
                  <strong>{track.genre}</strong>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid #f2f2f7', paddingBottom: 8 }}>
                  <span style={{ color: '#8e8e93' }}>Release Year</span>
                  <strong>{track.year}</strong>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid #f2f2f7', paddingBottom: 8 }}>
                  <span style={{ color: '#8e8e93' }}>Duration</span>
                  <strong>{formatDurationMs(track.durationMs)}</strong>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ color: '#8e8e93' }}>Track ID</span>
                  <strong>{track.id}</strong>
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      <section className="section">
        <div
          style={{
            borderRadius: 24,
            background: 'linear-gradient(125deg, #0b162c 0%, #102a5c 100%)',
            color: '#fff',
            padding: 32,
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 16 }}>
            <div>
              <div style={{ fontSize: 12, fontWeight: 700, letterSpacing: '0.1em', color: '#8ad4ff', textTransform: 'uppercase' }}>
                Acoustic Signature
              </div>
              <h2 style={{ margin: '4px 0 6px', fontSize: 24 }}>Inspect Real Spectrogram Fingerprint</h2>
              <p style={{ margin: 0, fontSize: 14, color: 'rgba(255,255,255,0.75)' }}>
                Decode the 30-second audio preview via Web Audio API, extract 6-band constellation peaks, and index its combinatorial hashes.
              </p>
            </div>
            <button className="btn-primary-blue" onClick={handleAnalyzeFingerprint} disabled={loadingFp}>
              <Sparkles size={16} />
              <span>{loadingFp ? 'Analyzing…' : fp ? 'Re-compute Fingerprint' : 'Analyze & Index Track'}</span>
            </button>
          </div>
          {fpErr && <p style={{ color: '#ff8a98', fontSize: 13.5, marginTop: 12 }}>{fpErr}</p>}
          {fp && <FingerprintVisualizer queryFp={fp} title={`${track.title} — 11.025 kHz Constellation`} />}
        </div>
      </section>

      <section className="section" style={{ paddingTop: 16 }}>
        <div className="section__header">
          <h2 className="section__heading">More Songs You Might Like</h2>
        </div>
        <div className="chart-grid-2col">
          {relatedTracks.slice(0, 6).map((t) => (
            <TrackRow
              key={t.id}
              track={t}
              isCurrent={playingTrackId === t.id}
              isPlaying={isPlaying}
              onPlayToggle={onPlayToggle}
              onSelectSong={onSelectSong}
              onSaveToLibrary={onToggleSave}
            />
          ))}
        </div>
      </section>
    </div>
  );
};
