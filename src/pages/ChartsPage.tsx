import React, { useMemo, useState } from 'react';
import { Download, Play } from 'lucide-react';
import { DISCOVERY_IDS, GLOBAL_TOP_IDS, MORE_CHARTS, Track } from '../data/catalog';
import { TrackRow } from '../components/TrackRow';

interface ChartsPageProps {
  tracks: Track[];
  initialChart?: 'top-200' | 'discovery' | string;
  playingTrackId: string | null;
  isPlaying: boolean;
  onPlayToggle: (track: Track) => void;
  onSelectSong: (track: Track) => void;
  onToggleSave: (track: Track) => void;
}

export const ChartsPage: React.FC<ChartsPageProps> = ({
  tracks,
  initialChart = 'top-200',
  playingTrackId,
  isPlaying,
  onPlayToggle,
  onSelectSong,
  onToggleSave,
}) => {
  const [filter, setFilter] = useState<'top-200' | 'viral'>(initialChart === 'discovery' ? 'viral' : 'top-200');
  const [genre, setGenre] = useState<string>('All Genres');

  const genres = useMemo(() => {
    const set = new Set<string>(['All Genres']);
    tracks.forEach((t) => set.add(t.genre));
    return Array.from(set).slice(0, 9);
  }, [tracks]);

  const displayed = useMemo(() => {
    const ids = filter === 'top-200' ? GLOBAL_TOP_IDS : DISCOVERY_IDS;
    const base = ids
      .map((id) => tracks.find((t) => t.id === id))
      .filter((t): t is Track => Boolean(t));
    const list = base.length > 0 ? base : tracks;
    if (genre === 'All Genres') return list;
    return list.filter((t) => t.genre === genre);
  }, [tracks, filter, genre]);

  const leadTrack = displayed[0] ?? tracks[0];

  const handleDownloadCsv = () => {
    const rows = [
      ['Rank', 'Title', 'Artist', 'Album', 'Genre', 'Shazam Count'],
      ...displayed.map((t, i) => [String(i + 1), t.title, t.artist, t.album, t.genre, String(t.shazamCount)]),
    ];
    const csv = rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `shazam-${filter}-chart.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div>
      <section className="charts-banner">
        <div className="charts-banner__inner">
          <div>
            <div style={{ fontSize: 13, fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase', opacity: 0.9 }}>
              Global
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 18 }}>
              <button
                onClick={() => leadTrack && onPlayToggle(leadTrack)}
                style={{
                  width: 48,
                  height: 48,
                  borderRadius: '50%',
                  border: 'none',
                  background: '#1c1c1e',
                  color: '#fff',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
                aria-label="Play #1 song"
              >
                <Play size={20} fill="currentColor" style={{ marginLeft: 2 }} />
              </button>
              <h1>{filter === 'top-200' ? 'Top 200' : 'Discovery & Viral'}</h1>
            </div>
            <p style={{ margin: '6px 0 0', opacity: 0.85, fontSize: 16 }}>
              {filter === 'top-200'
                ? 'The top songs discovered around the world this week'
                : 'Rising tracks from new and upcoming artists'}
            </p>

            <div className="pill-filters">
              <button
                className={`pill-filter ${filter === 'top-200' ? 'pill-filter--active' : ''}`}
                onClick={() => setFilter('top-200')}
              >
                Top 200
              </button>
              <button
                className={`pill-filter ${filter === 'viral' ? 'pill-filter--active' : ''}`}
                onClick={() => setFilter('viral')}
              >
                Viral
              </button>
              <select
                value={genre}
                onChange={(e) => setGenre(e.target.value)}
                className="pill-filter"
                style={{ appearance: 'auto', paddingRight: 12 }}
                aria-label="Filter by genre"
              >
                {genres.map((g) => (
                  <option key={g} value={g} style={{ color: '#000' }}>
                    {g}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <button
            onClick={handleDownloadCsv}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 8,
              background: 'rgba(255,255,255,0.18)',
              border: '1px solid rgba(255,255,255,0.32)',
              color: '#fff',
              borderRadius: 999,
              padding: '10px 18px',
              fontSize: 13,
              fontWeight: 700,
              letterSpacing: '0.05em',
              textTransform: 'uppercase',
            }}
          >
            <Download size={15} />
            <span>Download CSV</span>
          </button>
        </div>
      </section>

      <section className="section">
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.35fr) minmax(300px, 0.85fr)', gap: 48, alignItems: 'start' }}>
          <div>
            {displayed.map((t, idx) => (
              <TrackRow
                key={t.id}
                track={t}
                rank={idx + 1}
                isCurrent={playingTrackId === t.id}
                isPlaying={isPlaying}
                onPlayToggle={onPlayToggle}
                onSelectSong={onSelectSong}
                onSaveToLibrary={onToggleSave}
              />
            ))}
            {displayed.length === 0 && (
              <p style={{ color: '#8e8e93', padding: '24px 0' }}>No tracks in this genre filter yet.</p>
            )}
          </div>

          {leadTrack && (
            <div style={{ position: 'sticky', top: 100 }}>
              <h2 style={{ fontSize: 22, fontWeight: 700, margin: '0 0 14px' }}>#1 Spotlight</h2>
              <div
                onClick={() => onSelectSong(leadTrack)}
                style={{
                  borderRadius: 24,
                  padding: 28,
                  background: 'linear-gradient(155deg, #2b2d30 0%, #141517 100%)',
                  color: '#fff',
                  cursor: 'pointer',
                }}
              >
                <img
                  src={leadTrack.artworkUrl}
                  alt={leadTrack.title}
                  style={{ width: '100%', aspectRatio: '1', borderRadius: 16, objectFit: 'cover', marginBottom: 18 }}
                />
                <div style={{ fontSize: 12, fontWeight: 700, color: '#00bbff', letterSpacing: '0.08em', textTransform: 'uppercase' }}>
                  #1 {filter === 'top-200' ? 'Top 200' : 'Discovery'}
                </div>
                <h3 style={{ fontSize: 24, margin: '6px 0 4px' }}>{leadTrack.title}</h3>
                <p style={{ margin: 0, color: 'rgba(255,255,255,0.72)' }}>{leadTrack.artist}</p>
              </div>
            </div>
          )}
        </div>
      </section>

      <section className="section" style={{ paddingTop: 0 }}>
        <h2 className="section__heading" style={{ marginBottom: 24 }}>City Charts</h2>
        <div className="more-charts-grid">
          {MORE_CHARTS.slice(0, 3).map((c) => (
            <div key={c.id} className="city-chart-card" style={{ background: c.gradient }} onClick={() => setFilter('top-200')}>
              <div className="city-chart-card__thumbs">
                {c.trackIds.slice(0, 2).map((id) => {
                  const t = tracks.find((x) => x.id === id);
                  return t ? <img key={id} src={t.artworkSmall} alt="" /> : null;
                })}
              </div>
              <h3>{c.title}</h3>
              <div className="region">{c.region}</div>
              <p>{c.subtitle}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};
