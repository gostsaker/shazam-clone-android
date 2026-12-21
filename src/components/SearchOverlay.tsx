import React, { useEffect, useRef, useState } from 'react';
import { ExternalLink, Loader2, Pause, Play, Search, X, Youtube } from 'lucide-react';
import { getPlatformLinks, searchItunesSongs, Track } from '../data/catalog';

interface SearchOverlayProps {
  open: boolean;
  localTracks: Track[];
  playingTrackId: string | null;
  isPlaying: boolean;
  onClose: () => void;
  onPlayToggle: (track: Track) => void;
  onSelectSong: (track: Track) => void;
  onCacheTrack: (track: Track) => void;
}

export const SearchOverlay: React.FC<SearchOverlayProps> = ({
  open,
  localTracks,
  playingTrackId,
  isPlaying,
  onClose,
  onPlayToggle,
  onSelectSong,
  onCacheTrack,
}) => {
  const [query, setQuery] = useState('');
  const [remoteResults, setRemoteResults] = useState<Track[]>([]);
  const [loading, setLoading] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      setTimeout(() => inputRef.current?.focus(), 40);
    } else {
      setQuery('');
      setRemoteResults([]);
    }
  }, [open]);

  useEffect(() => {
    if (!query.trim()) {
      setRemoteResults([]);
      return;
    }
    const timer = window.setTimeout(async () => {
      setLoading(true);
      try {
        const res = await searchItunesSongs(query, 10);
        setRemoteResults(res);
      } catch {
        setRemoteResults([]);
      } finally {
        setLoading(false);
      }
    }, 300);
    return () => window.clearTimeout(timer);
  }, [query]);

  if (!open) return null;

  const q = query.trim().toLowerCase();
  const filteredLocal = q
    ? localTracks.filter((t) => t.title.toLowerCase().includes(q) || t.artist.toLowerCase().includes(q))
    : localTracks.slice(0, 6);

  const merged: Track[] = [...filteredLocal];
  for (const r of remoteResults) {
    if (!merged.some((m) => m.id === r.id)) merged.push(r);
  }

  const ytSearchUrl = `https://www.youtube.com/results?search_query=${encodeURIComponent(query.trim())}`;

  return (
    <div className="search-overlay" onClick={onClose} role="dialog" aria-modal="true" aria-label="Search for music on YouTube">
      <div className="search-panel" onClick={(e) => e.stopPropagation()}>
        <div className="search-panel__input-wrap">
          <Search size={20} color="#636366" />
          <input
            ref={inputRef}
            type="text"
            placeholder="Search songs or artists (opens on YouTube)…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => e.key === 'Escape' && onClose()}
          />
          {loading && <Loader2 size={18} className="spin" color="#0088ff" />}
          <button
            onClick={onClose}
            style={{ background: 'none', border: 'none', color: '#636366', display: 'flex' }}
            aria-label="Close search"
          >
            <X size={20} />
          </button>
        </div>

        <div className="search-results">
          {q && (
            <a
              href={ytSearchUrl}
              target="_blank"
              rel="noreferrer"
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 10,
                padding: '12px 14px',
                margin: '4px 0 8px',
                borderRadius: 14,
                background: '#ff0033',
                color: '#fff',
                fontWeight: 700,
                fontSize: 14,
              }}
            >
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                <Youtube size={18} />
                Search &ldquo;{query.trim()}&rdquo; on YouTube
              </span>
              <ExternalLink size={15} />
            </a>
          )}

          <div style={{ fontSize: 12, fontWeight: 700, color: '#8e8e93', textTransform: 'uppercase', letterSpacing: '0.06em', padding: '8px 10px' }}>
            {q ? `Results (${merged.length})` : 'Trending Now'}
          </div>
          {merged.map((track) => {
            const active = playingTrackId === track.id && isPlaying;
            return (
              <div
                key={track.id}
                className="chart-row"
                style={{ cursor: 'pointer' }}
                onClick={() => {
                  onCacheTrack(track);
                  onClose();
                  onSelectSong(track);
                }}
              >
                <button
                  className="chart-row__art"
                  onClick={(e) => {
                    e.stopPropagation();
                    onCacheTrack(track);
                    onPlayToggle(track);
                  }}
                >
                  <img src={track.artworkSmall || track.artworkUrl} alt={track.title} />
                  <div className={`chart-row__play-mask ${active ? 'chart-row__play-mask--active' : ''}`}>
                    {active ? <Pause size={18} fill="currentColor" /> : <Play size={18} fill="currentColor" style={{ marginLeft: 2 }} />}
                  </div>
                </button>
                <div className="chart-row__info">
                  <div className="chart-row__title">{track.title}</div>
                  <div className="chart-row__artist">
                    {track.artist} · {track.genre}
                  </div>
                </div>
                <a
                  className="music-pill-btn music-pill-btn--yt"
                  href={getPlatformLinks(track).youtube}
                  target="_blank"
                  rel="noreferrer"
                  onClick={(e) => e.stopPropagation()}
                  title={`Open ${track.title} on YouTube`}
                >
                  <Youtube size={13} />
                  <span>YouTube</span>
                </a>
              </div>
            );
          })}
          {merged.length === 0 && !loading && (
            <div style={{ padding: 28, textAlign: 'center', color: '#8e8e93' }}>No matching songs found.</div>
          )}
        </div>
      </div>
    </div>
  );
};
