import React from 'react';
import { Pause, Play, X } from 'lucide-react';
import { Track } from '../data/catalog';

interface MiniPlayerProps {
  track: Track | null;
  isPlaying: boolean;
  progress: number; // 0..1
  onTogglePlay: () => void;
  onOpenSong: (track: Track) => void;
  onDismiss: () => void;
}

export const MiniPlayer: React.FC<MiniPlayerProps> = ({
  track,
  isPlaying,
  progress,
  onTogglePlay,
  onOpenSong,
  onDismiss,
}) => {
  if (!track) return null;

  return (
    <div className="mini-player" role="region" aria-label="Audio preview player">
      <img
        src={track.artworkSmall || track.artworkUrl}
        alt={track.title}
        style={{ cursor: 'pointer' }}
        onClick={() => onOpenSong(track)}
      />
      <div style={{ flex: 1, minWidth: 0, cursor: 'pointer' }} onClick={() => onOpenSong(track)}>
        <div style={{ fontSize: 13.5, fontWeight: 700, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
          {track.title}
        </div>
        <div style={{ fontSize: 12, color: 'rgba(255,255,255,0.68)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
          {track.artist}
        </div>
        <div className="mini-player__progress">
          <div style={{ width: `${Math.min(100, Math.max(0, progress * 100))}%` }} />
        </div>
      </div>

      <button
        onClick={onTogglePlay}
        style={{
          width: 34,
          height: 34,
          borderRadius: '50%',
          border: 'none',
          background: '#0088ff',
          color: '#fff',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          flexShrink: 0,
        }}
        aria-label={isPlaying ? 'Pause preview' : 'Play preview'}
      >
        {isPlaying ? <Pause size={16} fill="currentColor" /> : <Play size={16} fill="currentColor" style={{ marginLeft: 1 }} />}
      </button>
      <button
        onClick={onDismiss}
        style={{ background: 'none', border: 'none', color: 'rgba(255,255,255,0.6)', display: 'flex', padding: 2 }}
        aria-label="Close player"
      >
        <X size={16} />
      </button>
    </div>
  );
};
