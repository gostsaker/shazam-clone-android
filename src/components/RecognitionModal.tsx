import React, { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Mic,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Sparkles,
  Upload,
  Volume2,
  X,
} from 'lucide-react';
import {
  computeFingerprint,
  extractNoisySnippet,
  FingerprintResult,
  formatTime,
  MatchCandidate,
} from '../audio/fingerprint';
import {
  decodedSampleCache,
  decodeAudioFile,
  fingerprintDb,
  indexTrackFromUrl,
  MicRecorderSession,
  playPcmSamples,
  startMicCapture,
} from '../audio/audioUtils';
import { formatShazamCount, getPlatformLinks, Track } from '../data/catalog';
import { FingerprintVisualizer } from './FingerprintVisualizer';
import { ShazamMark } from './ShazamMark';

type TabMode = 'mic' | 'demo' | 'upload' | 'add';

interface RecognitionModalProps {
  open: boolean;
  initialMode?: TabMode;
  tracks: Track[];
  indexedIds: Set<string>;
  onMarkIndexed: (id: string) => void;
  onAddCustomTrack: (track: Track) => void;
  onClose: () => void;
  onSelectSong: (track: Track) => void;
  onIdentified: (track: Track, candidate: MatchCandidate) => void;
  onPlayToggle: (track: Track) => void;
  playingTrackId: string | null;
  isPlaying: boolean;
}

export const RecognitionModal: React.FC<RecognitionModalProps> = ({
  open,
  initialMode = 'mic',
  tracks,
  indexedIds,
  onMarkIndexed,
  onAddCustomTrack,
  onClose,
  onSelectSong,
  onIdentified,
  onPlayToggle,
  playingTrackId,
  isPlaying,
}) => {
  const [mode, setMode] = useState<TabMode>(initialMode);
  const [status, setStatus] = useState<'idle' | 'listening' | 'analyzing' | 'matched' | 'nomatch' | 'error'>('idle');
  const [statusMsg, setStatusMsg] = useState('Tap to Shazam');
  const [errorMsg, setErrorMsg] = useState('');
  const [micLevel, setMicLevel] = useState(0);
  const [queryFp, setQueryFp] = useState<FingerprintResult | null>(null);
  const [candidates, setCandidates] = useState<MatchCandidate[]>([]);
  const [noiseLevel, setNoiseLevel] = useState(0.18);
  const [selectedDemoId, setSelectedDemoId] = useState<string>('');
  const [indexingProgress, setIndexingProgress] = useState<string>('');
  const [customTitle, setCustomTitle] = useState('');
  const [customArtist, setCustomArtist] = useState('');
  const [actualSnippetInfo, setActualSnippetInfo] = useState<{ title: string; startSec: number } | null>(null);

  const micRef = useRef<MicRecorderSession | null>(null);
  const rafRef = useRef<number | null>(null);
  const timerRef = useRef<number | null>(null);
  const previewSrcRef = useRef<AudioBufferSourceNode | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const addInputRef = useRef<HTMLInputElement | null>(null);

  const stopAll = () => {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    if (timerRef.current) window.clearTimeout(timerRef.current);
    if (micRef.current) {
      micRef.current.cancel();
      micRef.current = null;
    }
    if (previewSrcRef.current) {
      try {
        previewSrcRef.current.stop();
      } catch {}
      previewSrcRef.current = null;
    }
    setMicLevel(0);
  };

  useEffect(() => {
    if (open) {
      setMode(initialMode);
    } else {
      stopAll();
      setStatus('idle');
      setStatusMsg('Tap to Shazam');
      setErrorMsg('');
    }
    return () => stopAll();
  }, [open, initialMode]);

  if (!open) return null;

  const ensureCatalogIndexed = async (subsetCount = 10) => {
    const targets = tracks.slice(0, subsetCount);
    const missing = targets.filter((t) => !fingerprintDb.has(t.id) && t.previewUrl);
    if (missing.length === 0) return;

    for (let i = 0; i < missing.length; i++) {
      const t = missing[i];
      setIndexingProgress(`Fingerprinting catalog (${i + 1}/${missing.length}): ${t.title}…`);
      try {
        await indexTrackFromUrl(t.id, t.previewUrl);
        onMarkIndexed(t.id);
      } catch {
        // Skip unreachable track
      }
    }
    setIndexingProgress('');
  };

  const runMatch = (samples: Float32Array, snippetMeta?: { title: string; startSec: number }) => {
    setStatus('analyzing');
    setStatusMsg('Matching acoustic constellation…');
    if (snippetMeta) setActualSnippetInfo(snippetMeta);
    else setActualSnippetInfo(null);

    const fp = computeFingerprint(samples);
    setQueryFp(fp);
    const results = fingerprintDb.match(fp);
    setCandidates(results);

    const best = results[0];
    if (best && best.score >= 4) {
      const matchedTrack = tracks.find((t) => t.id === best.trackId);
      if (matchedTrack) {
        setStatus('matched');
        setStatusMsg('Shazam Match Found');
        onIdentified(matchedTrack, best);
        return;
      }
    }
    setStatus('nomatch');
    setStatusMsg('No confident match found');
  };

  const handleStartMic = async () => {
    if (status === 'listening') {
      // Stop early & analyze what we captured
      if (micRef.current) {
        const session = micRef.current;
        micRef.current = null;
        if (rafRef.current) cancelAnimationFrame(rafRef.current);
        if (timerRef.current) window.clearTimeout(timerRef.current);
        const samples = await session.stop();
        runMatch(samples);
      }
      return;
    }

    stopAll();
    setErrorMsg('');
    setQueryFp(null);
    setCandidates([]);
    setActualSnippetInfo(null);

    try {
      await ensureCatalogIndexed(10);
      setStatus('listening');
      setStatusMsg('Listening… hold near audio');
      const session = await startMicCapture();
      micRef.current = session;

      const freqData = new Uint8Array(session.analyser.frequencyBinCount);
      const tick = () => {
        if (!micRef.current) return;
        session.analyser.getByteFrequencyData(freqData);
        let sum = 0;
        for (let i = 0; i < freqData.length; i++) sum += freqData[i];
        setMicLevel(Math.min(1, sum / (freqData.length * 140)));
        rafRef.current = requestAnimationFrame(tick);
      };
      tick();

      timerRef.current = window.setTimeout(async () => {
        if (micRef.current !== session) return;
        micRef.current = null;
        if (rafRef.current) cancelAnimationFrame(rafRef.current);
        const samples = await session.stop();
        runMatch(samples);
      }, 4500);
    } catch (err) {
      setStatus('error');
      setStatusMsg('Microphone access needed');
      setErrorMsg(
        err instanceof Error
          ? `${err.message}. No mic? Switch to "Test Clip" or "Upload Audio" to run the real fingerprinter!`
          : 'Enable microphone permission in your browser, or use Test Clip / Upload Audio.'
      );
    }
  };

  const handleRunDemoClip = async () => {
    stopAll();
    setErrorMsg('');
    setQueryFp(null);
    setCandidates([]);
    setStatus('analyzing');
    setStatusMsg('Loading audio preview…');

    try {
      // Pick chosen track or random track with a previewUrl
      const available = tracks.filter((t) => Boolean(t.previewUrl));
      if (available.length === 0) {
        throw new Error('No tracks with audio previews available.');
      }
      const chosen =
        (selectedDemoId && available.find((t) => t.id === selectedDemoId)) ||
        available[Math.floor(Math.random() * Math.min(available.length, 16))];

      // Always ensure this track's PCM waveform is decoded (even if hashes were preloaded!)
      let fullPcm = decodedSampleCache.get(chosen.id);
      if (!fullPcm) {
        await indexTrackFromUrl(chosen.id, chosen.previewUrl);
        onMarkIndexed(chosen.id);
        fullPcm = decodedSampleCache.get(chosen.id);
      }
      if (!fullPcm || fullPcm.length < 11025 * 5) {
        throw new Error(`Could not decode preview for ${chosen.title}.`);
      }

      const maxStart = Math.max(2, fullPcm.length / 11025 - 6);
      const startSec = 2 + Math.random() * Math.max(1, maxStart - 2);
      const snippet = extractNoisySnippet(fullPcm, startSec, 4.2, noiseLevel);

      setStatus('listening');
      setStatusMsg(`Sampling 4.2s clip (+${Math.round(noiseLevel * 100)}% noise)…`);
      try {
        previewSrcRef.current = playPcmSamples(snippet);
      } catch {}

      timerRef.current = window.setTimeout(() => {
        runMatch(snippet, { title: chosen.title, startSec });
      }, 900);
    } catch (err) {
      setStatus('error');
      setStatusMsg('Demo clip failed');
      setErrorMsg(err instanceof Error ? err.message : 'Unable to run demo clip.');
    }
  };

  const handleUploadFile = async (file: File) => {
    stopAll();
    setErrorMsg('');
    setStatus('analyzing');
    setStatusMsg(`Decoding ${file.name}…`);
    try {
      await ensureCatalogIndexed(10);
      const samples = await decodeAudioFile(file);
      // Use up to 12 seconds for fast responsive matching
      const clip = samples.length > 11025 * 12 ? samples.subarray(0, 11025 * 12) : samples;
      runMatch(clip);
    } catch (err) {
      setStatus('error');
      setStatusMsg('Could not decode audio file');
      setErrorMsg(err instanceof Error ? err.message : 'Unsupported audio format.');
    }
  };

  const handleAddCustomFile = async (file: File) => {
    stopAll();
    setErrorMsg('');
    setStatus('analyzing');
    setStatusMsg(`Indexing ${file.name}…`);
    try {
      const id = `custom-${Date.now()}`;
      const samples = await decodeAudioFile(file);
      const fp = computeFingerprint(samples);
      decodedSampleCache.set(id, samples);
      fingerprintDb.addTrack(id, fp);
      const objectUrl = URL.createObjectURL(file);
      const newTrack: Track = {
        id,
        title: customTitle.trim() || file.name.replace(/\.[^.]+$/, ''),
        artist: customArtist.trim() || 'Local Audio File',
        artistId: id,
        album: 'Custom Fingerprint Library',
        genre: 'Custom',
        year: new Date().getFullYear(),
        durationMs: Math.round((samples.length / 11025) * 1000),
        artworkUrl:
          'data:image/svg+xml;utf8,' +
          encodeURIComponent(
            `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 300"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#00bbff"/><stop offset="100%" stop-color="#0324c8"/></linearGradient></defs><rect width="300" height="300" fill="url(#g)"/><circle cx="150" cy="150" r="78" fill="none" stroke="rgba(255,255,255,0.4)" stroke-width="6"/><circle cx="150" cy="150" r="34" fill="#fff"/></svg>`
          ),
        artworkSmall:
          'data:image/svg+xml;utf8,' +
          encodeURIComponent(
            `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><rect width="120" height="120" fill="#0088ff"/><circle cx="60" cy="60" r="24" fill="#fff"/></svg>`
          ),
        previewUrl: objectUrl,
        appleMusicUrl: '',
        explicit: false,
        shazamCount: 1,
        accentColor: '#0088ff',
        isCustom: true,
      };
      onAddCustomTrack(newTrack);
      onMarkIndexed(id);
      setQueryFp(fp);
      setCandidates([]);
      setStatus('idle');
      setStatusMsg(`Indexed "${newTrack.title}" (${fp.hashes.length} hashes)! Try matching a clip.`);
      setCustomTitle('');
      setCustomArtist('');
    } catch (err) {
      setStatus('error');
      setStatusMsg('Could not index audio file');
      setErrorMsg(err instanceof Error ? err.message : 'Unsupported audio file.');
    }
  };

  const bestCandidate = candidates[0] ?? null;
  const bestTrack = bestCandidate ? tracks.find((t) => t.id === bestCandidate.trackId) : null;

  return (
    <div className="modal-backdrop" onClick={onClose} role="dialog" aria-modal="true" aria-label="Shazam audio recognition">
      <div className="shazam-modal" onClick={(e) => e.stopPropagation()}>
        <button className="shazam-modal__close" onClick={onClose} aria-label="Close recognition modal">
          <X size={20} />
        </button>

        <div style={{ textAlign: 'center', padding: '0 38px' }}>
          <div style={{ fontSize: 12, fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase', color: '#8ad4ff' }}>
            Acoustic Engine · {indexedIds.size} Tracks Indexed
          </div>
          <h2 style={{ fontSize: 28, fontWeight: 700, margin: '8px 0 4px', letterSpacing: '-0.02em' }}>
            {statusMsg}
          </h2>
          {indexingProgress && (
            <p style={{ fontSize: 13.5, color: '#bfe6ff', margin: '6px 0 0' }}>{indexingProgress}</p>
          )}
        </div>

        <div className="mode-tabs" role="tablist">
          <button className={`mode-tab ${mode === 'mic' ? 'mode-tab--active' : ''}`} onClick={() => setMode('mic')}>
            <Mic size={15} /> Live Mic
          </button>
          <button className={`mode-tab ${mode === 'demo' ? 'mode-tab--active' : ''}`} onClick={() => setMode('demo')}>
            <Sparkles size={15} /> Test Clip
          </button>
          <button className={`mode-tab ${mode === 'upload' ? 'mode-tab--active' : ''}`} onClick={() => setMode('upload')}>
            <Upload size={15} /> Upload Audio
          </button>
          <button className={`mode-tab ${mode === 'add' ? 'mode-tab--active' : ''}`} onClick={() => setMode('add')}>
            <Plus size={15} /> Index Song
          </button>
        </div>

        {mode === 'mic' && (
          <div>
            <div className="shazam-orb-wrap">
              <div className={`orb-ring ${status === 'listening' ? 'orb-ring--active' : ''}`} />
              <div className={`orb-ring orb-ring--d2 ${status === 'listening' ? 'orb-ring--active' : ''}`} />
              <div className={`orb-ring orb-ring--d3 ${status === 'listening' ? 'orb-ring--active' : ''}`} />
              <button
                className={`shazam-orb ${status === 'listening' ? 'shazam-orb--listening' : ''}`}
                onClick={handleStartMic}
                style={{
                  transform: status === 'listening' ? `scale(${1 + micLevel * 0.16})` : undefined,
                }}
                aria-label={status === 'listening' ? 'Stop listening and match' : 'Start listening with microphone'}
              >
                <ShazamMark size={74} variant="white" />
              </button>
            </div>
            <p style={{ textAlign: 'center', fontSize: 13.5, color: 'rgba(255,255,255,0.72)', margin: 0 }}>
              {status === 'listening'
                ? 'Capturing 4.5s mono PCM → 11.025 kHz FFT → combinatorial hashes. Click orb to match early.'
                : 'Click the Shazam orb to listen via microphone using the live Web Audio constellation fingerprinter.'}
            </p>
          </div>
        )}

        {mode === 'demo' && (
          <div style={{ background: 'rgba(255,255,255,0.06)', borderRadius: 20, padding: 20, border: '1px solid rgba(255,255,255,0.12)' }}>
            <div className="modal-demo-grid">
              <label style={{ display: 'grid', gap: 6, fontSize: 13, fontWeight: 600, minWidth: 0 }}>
                <span>Pick a track (or random)</span>
                <select
                  value={selectedDemoId}
                  onChange={(e) => setSelectedDemoId(e.target.value)}
                  style={{
                    width: '100%',
                    minWidth: 0,
                    height: 40,
                    borderRadius: 10,
                    border: '1px solid rgba(255,255,255,0.2)',
                    background: 'rgba(10,16,32,0.85)',
                    color: '#fff',
                    padding: '0 12px',
                    fontFamily: 'inherit',
                    textOverflow: 'ellipsis',
                  }}
                >
                  <option value="">Random indexed track</option>
                  {tracks.slice(0, 12).map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.title} — {t.artist}
                    </option>
                  ))}
                </select>
              </label>

              <label style={{ display: 'grid', gap: 10, fontSize: 13, fontWeight: 600, whiteSpace: 'nowrap', minWidth: 0 }}>
                <span>Ambient Noise: {Math.round(noiseLevel * 100)}%</span>
                <input
                  type="range"
                  min={0}
                  max={0.5}
                  step={0.05}
                  value={noiseLevel}
                  onChange={(e) => setNoiseLevel(Number(e.target.value))}
                  style={{ accentColor: '#00bbff', width: '100%' }}
                />
              </label>
            </div>

            <button
              className="btn-primary-blue"
              style={{ width: '100%', justifyContent: 'center' }}
              onClick={handleRunDemoClip}
              disabled={status === 'analyzing'}
            >
              {status === 'listening' ? <Volume2 size={18} /> : <RefreshCw size={18} />}
              <span>Play & Fingerprint 4.2s Noisy Snippet</span>
            </button>
            <p style={{ fontSize: 12.5, color: 'rgba(255,255,255,0.68)', margin: '10px 0 0', textAlign: 'center' }}>
              Extracts a real random 4.2-second slice from the song&apos;s audio preview, mixes white noise, hashes its spectrogram peaks, and matches against the inverted index!
            </p>
          </div>
        )}

        {mode === 'upload' && (
          <div
            className="dropzone"
            onClick={() => fileInputRef.current?.click()}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              const f = e.dataTransfer.files[0];
              if (f) handleUploadFile(f);
            }}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept="audio/*"
              hidden
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) handleUploadFile(f);
              }}
            />
            <Upload size={34} style={{ color: '#00bbff', marginBottom: 8 }} />
            <div style={{ fontSize: 16, fontWeight: 700 }}>Drop an audio clip to identify</div>
            <div style={{ fontSize: 13, color: 'rgba(255,255,255,0.68)', marginTop: 4 }}>
              Supports .mp3, .wav, .m4a, .ogg, .webm — decoded locally in your browser
            </div>
          </div>
        )}

        {mode === 'add' && (
          <div style={{ background: 'rgba(255,255,255,0.06)', borderRadius: 20, padding: 20, border: '1px solid rgba(255,255,255,0.12)' }}>
            <div className="modal-add-grid">
              <input
                type="text"
                placeholder="Song title (optional)"
                value={customTitle}
                onChange={(e) => setCustomTitle(e.target.value)}
                style={{
                  height: 40,
                  borderRadius: 10,
                  border: '1px solid rgba(255,255,255,0.2)',
                  background: 'rgba(10,16,32,0.75)',
                  color: '#fff',
                  padding: '0 12px',
                  fontFamily: 'inherit',
                }}
              />
              <input
                type="text"
                placeholder="Artist name (optional)"
                value={customArtist}
                onChange={(e) => setCustomArtist(e.target.value)}
                style={{
                  height: 40,
                  borderRadius: 10,
                  border: '1px solid rgba(255,255,255,0.2)',
                  background: 'rgba(10,16,32,0.75)',
                  color: '#fff',
                  padding: '0 12px',
                  fontFamily: 'inherit',
                }}
              />
            </div>
            <button
              className="btn-primary-blue"
              style={{ width: '100%', justifyContent: 'center' }}
              onClick={() => addInputRef.current?.click()}
            >
              <Plus size={18} />
              <span>Upload Audio File to Fingerprint Database</span>
            </button>
            <input
              ref={addInputRef}
              type="file"
              accept="audio/*"
              hidden
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) handleAddCustomFile(f);
              }}
            />
          </div>
        )}

        {errorMsg && (
          <div style={{ marginTop: 14, padding: '12px 16px', borderRadius: 14, background: 'rgba(250, 35, 59, 0.2)', border: '1px solid rgba(250, 35, 59, 0.4)', fontSize: 13.5 }}>
            {errorMsg}
          </div>
        )}

        {status === 'matched' && bestTrack && bestCandidate && (
          <div className="match-card">
            <img src={bestTrack.artworkUrl} alt={bestTrack.title} />
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: '#6ee7b7', fontSize: 12.5, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em' }}>
                <CheckCircle2 size={14} /> Verified Acoustic Match · {bestCandidate.confidence}% Confidence
              </div>
              <h3 style={{ fontSize: 24, margin: '6px 0 2px', letterSpacing: '-0.02em' }}>{bestTrack.title}</h3>
              <p style={{ fontSize: 15, color: 'rgba(255,255,255,0.78)', margin: 0 }}>{bestTrack.artist}</p>
              <div className="match-stats">
                <span className="stat-chip">Aligned at {formatTime(bestCandidate.matchedAtSec)}</span>
                <span className="stat-chip">{bestCandidate.score} offset votes</span>
                <span className="stat-chip">{formatShazamCount(bestTrack.shazamCount)} Shazams</span>
                {actualSnippetInfo && (
                  <span className="stat-chip" style={{ background: 'rgba(233,223,45,0.16)', borderColor: 'rgba(233,223,45,0.45)', color: '#fff7a8' }}>
                    Ground truth: {formatTime(actualSnippetInfo.startSec)}
                  </span>
                )}
              </div>
              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                <button className="btn-primary-blue" style={{ padding: '9px 18px', fontSize: 13.5 }} onClick={() => onPlayToggle(bestTrack)}>
                  {playingTrackId === bestTrack.id && isPlaying ? <Pause size={15} fill="currentColor" /> : <Play size={15} fill="currentColor" />}
                  <span>Preview</span>
                </button>
                <a
                  href={getPlatformLinks(bestTrack).youtube}
                  target="_blank"
                  rel="noreferrer"
                  className="btn-primary-blue"
                  style={{ padding: '9px 18px', fontSize: 13.5, background: '#ff0033', boxShadow: 'none' }}
                >
                  <span>YouTube</span>
                </a>
                <a
                  href={getPlatformLinks(bestTrack).spotify}
                  target="_blank"
                  rel="noreferrer"
                  className="btn-ghost-light"
                  style={{ padding: '9px 18px', fontSize: 13.5 }}
                >
                  <span>Spotify</span>
                </a>
                <button
                  className="btn-ghost-light"
                  style={{ padding: '9px 18px', fontSize: 13.5 }}
                  onClick={() => {
                    onClose();
                    onSelectSong(bestTrack);
                  }}
                >
                  Song Page
                </button>
              </div>
            </div>
          </div>
        )}

        <FingerprintVisualizer queryFp={queryFp} bestMatch={bestCandidate} />
      </div>
    </div>
  );
};
