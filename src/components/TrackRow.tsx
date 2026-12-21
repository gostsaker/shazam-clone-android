import React from 'react';
import { MoreVertical, Pause, Play, Youtube } from 'lucide-react';
import { getPlatformLinks, Track } from '../data/catalog';

interface TrackRowProps {
  track: Track;
  rank?: number;
  isCurrent: boolean;
  isPlaying: boolean;
  onPlayToggle: (track: Track) => void;
  onSelectSong: (track: Track) => void;
  onSaveToLibrary?: (track: Track) => void;
}

export const TrackRow: React.FC<TrackRowProps> = ({
  track,
  rank,
  isCurrent,
  isPlaying,
  onPlayToggle,
  onSelectSong,
  onSaveToLibrary,
}) => {
  const links = getPlatformLinks(track);

  return (
    <div className="chart-row">
      {rank !== undefined && <div className="chart-row__rank">{rank}</div>}
      <button
        className="chart-row__art"
        onClick={() => onPlayToggle(track)}
        aria-label={isCurrent && isPlaying ? `Pause ${track.title}` : `Play preview of ${track.title}`}
      >
        <img src={track.artworkSmall || track.artworkUrl} alt={track.title} loading="lazy" />
        <div className={`chart-row__play-mask ${isCurrent && isPlaying ? 'chart-row__play-mask--active' : ''}`}>
          {isCurrent && isPlaying ? (
            <Pause size={20} fill="currentColor" />
          ) : (
            <Play size={20} fill="currentColor" style={{ marginLeft: 2 }} />
          )}
        </div>
      </button>

      <div className="chart-row__info">
        <div className="chart-row__title" onClick={() => onSelectSong(track)}>
          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{track.title}</span>
          {track.explicit && <span className="explicit-badge">E</span>}
        </div>
        <div className="chart-row__artist">{track.artist}</div>
      </div>

      <a
        className="music-pill-btn music-pill-btn--yt"
        href={links.youtube}
        target="_blank"
        rel="noreferrer"
        onClick={(e) => e.stopPropagation()}
        title={`Open ${track.title} on YouTube`}
      >
        <Youtube size={13} />
        <span>YouTube</span>
      </a>

      <button
        className="row-more-btn"
        onClick={() => (onSaveToLibrary ? onSaveToLibrary(track) : onSelectSong(track))}
        title="Save to Library"
        aria-label={`More options for ${track.title}`}
      >
        <MoreVertical size={16} />
      </button>
    </div>
  );
};
