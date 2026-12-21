import React, { useEffect, useRef, useState } from 'react';
import {
  BarChart3,
  Disc3,
  Globe,
  Headphones,
  Layers,
  Radio,
  Search,
  Settings,
  Sparkles,
  Ticket,
  Upload,
} from 'lucide-react';
import { ShazamMark } from '../components/ShazamMark';
import { Track } from '../data/catalog';

interface AndroidHomeProps {
  libraryCount: number;
  indexedCount: number;
  recentTracks: Track[];
  autoShazam: boolean;
  popUpActive: boolean;
  onToggleAutoShazam: () => void;
  onTogglePopUp: () => void;
  onTapShazam: (initialMode?: 'mic' | 'demo' | 'upload') => void;
  onOpenSearch: () => void;
  onNavigate: (route: 'home' | 'charts' | 'concerts' | 'library' | 'fingerprint' | 'settings') => void;
  onSelectSong: (track: Track) => void;
}

/**
 * Shazam Android 17.3.0 home experience reconstructed from observed APK resources:
 * - fragment_home.xml: top bar (My Shazam / Search / Charts / Concerts), pager dots,
 *   central glowing Shazam button with ripple rings, tagging_label_flipper
 *   ("Tap to Shazam" / "Long press to Auto Shazam"), Auto Shazam pill, and audio source row.
 */
export const AndroidHome: React.FC<AndroidHomeProps> = ({
  libraryCount,
  indexedCount,
  recentTracks,
  autoShazam,
  popUpActive,
  onToggleAutoShazam,
  onTogglePopUp,
  onTapShazam,
  onOpenSearch,
  onNavigate,
  onSelectSong,
}) => {
  const [labelIdx, setLabelIdx] = useState(0);
  const longPressTimer = useRef<number | null>(null);
  const didLongPress = useRef(false);

  const labels = autoShazam
    ? ['Auto Shazam is on', 'Listening in progress']
    : ['Tap to Shazam', 'Long press to Auto Shazam'];

  useEffect(() => {
    const id = window.setInterval(() => {
      setLabelIdx((i) => (i + 1) % labels.length);
    }, 3200);
    return () => window.clearInterval(id);
  }, [labels.length]);

  const handlePressStart = () => {
    didLongPress.current = false;
    longPressTimer.current = window.setTimeout(() => {
      didLongPress.current = true;
      onToggleAutoShazam();
      if (navigator.vibrate) navigator.vibrate(40);
    }, 550);
  };

  const handlePressEnd = () => {
    if (longPressTimer.current) {
      window.clearTimeout(longPressTimer.current);
      longPressTimer.current = null;
    }
    if (!didLongPress.current) {
      onTapShazam('mic');
    }
  };

  const handlePressCancel = () => {
    if (longPressTimer.current) {
      window.clearTimeout(longPressTimer.current);
      longPressTimer.current = null;
    }
  };

  return (
    <div className={`android-home ${autoShazam ? 'android-home--auto' : ''}`}>
      {/* Top bar matching home_nav_container */}
      <header className="android-topbar">
        <button className="android-topbar__icon-btn" onClick={() => onNavigate('library')} aria-label="My Shazam Library">
          <Disc3 size={22} />
          <span className="android-topbar__label">Library</span>
          {libraryCount > 0 && <span className="android-topbar__badge">{libraryCount}</span>}
        </button>

        <div className="android-pager-dots" aria-hidden="true">
          <span className="android-pager-dot" onClick={() => onNavigate('library')} />
          <span className="android-pager-dot android-pager-dot--active" />
          <span className="android-pager-dot" onClick={() => onNavigate('charts')} />
        </div>

        <button className="android-topbar__icon-btn" onClick={() => onNavigate('charts')} aria-label="Charts">
          <BarChart3 size={22} />
          <span className="android-topbar__label">Charts</span>
        </button>
      </header>

      {/* Centerpiece matching tagging_button_container */}
      <main className="android-home__center">
        <div className="android-label-flipper" role="status" aria-live="polite">
          {labels[labelIdx]}
        </div>

        <div className="android-orb-stage">
          <div className={`android-ripple ${autoShazam ? 'android-ripple--fast' : ''}`} />
          <div className={`android-ripple android-ripple--d2 ${autoShazam ? 'android-ripple--fast' : ''}`} />
          <div className={`android-ripple android-ripple--d3 ${autoShazam ? 'android-ripple--fast' : ''}`} />
          <button
            className="android-orb-btn"
            onPointerDown={handlePressStart}
            onPointerUp={handlePressEnd}
            onPointerLeave={handlePressCancel}
            onContextMenu={(e) => {
              e.preventDefault();
              onToggleAutoShazam();
            }}
            aria-label="Tap to Shazam"
          >
            <ShazamMark size={108} variant="white" />
          </button>
        </div>

        {/* Auto Shazam + Pop-Up Shazam (Display Over Other Apps) pills */}
        <div className="android-mode-pills">
          <button
            className={`android-auto-pill ${autoShazam ? 'android-auto-pill--on' : ''}`}
            onClick={onToggleAutoShazam}
          >
            <Radio size={15} />
            <span>{autoShazam ? 'Auto Shazam On' : 'Auto Shazam'}</span>
          </button>
          <button
            className={`android-auto-pill ${popUpActive ? 'android-auto-pill--on' : ''}`}
            onClick={onTogglePopUp}
            title="Show floating Shazam bubble over YouTube, Instagram, and other apps"
          >
            <Layers size={15} />
            <span>{popUpActive ? 'Pop-Up Active' : 'Pop-Up Shazam'}</span>
          </button>
        </div>

        {/* Action circles row: Search, Audio Source (Test Clip), Upload */}
        <div className="android-quick-row">
          <button className="android-circle-action" onClick={onOpenSearch} aria-label="Search for music">
            <span className="android-circle-action__ring">
              <Search size={20} />
            </span>
            <span>Search</span>
          </button>
          <button className="android-circle-action" onClick={() => onTapShazam('demo')} aria-label="Test noisy audio clip">
            <span className="android-circle-action__ring android-circle-action__ring--glow">
              <Sparkles size={20} />
            </span>
            <span>Test Clip</span>
          </button>
          <button className="android-circle-action" onClick={() => onTapShazam('upload')} aria-label="Upload audio clip">
            <span className="android-circle-action__ring">
              <Upload size={20} />
            </span>
            <span>Upload</span>
          </button>
          <button className="android-circle-action" onClick={() => onNavigate('fingerprint')} aria-label="Open Fingerprint Lab">
            <span className="android-circle-action__ring">
              <Headphones size={20} />
            </span>
            <span>Lab</span>
          </button>
        </div>

        {/* Recent Shazams peek card (matching view_homecard_match / library history) */}
        {recentTracks.length > 0 && (
          <div className="android-recent-sheet">
            <div className="android-recent-sheet__hdr">
              <span>Recent Shazams</span>
              <button onClick={() => onNavigate('library')}>See all</button>
            </div>
            <div className="android-recent-sheet__row">
              {recentTracks.slice(0, 3).map((t) => (
                <button key={t.id} className="android-mini-card" onClick={() => onSelectSong(t)}>
                  <img src={t.artworkSmall || t.artworkUrl} alt={t.title} />
                  <div className="android-mini-card__title">{t.title}</div>
                  <div className="android-mini-card__artist">{t.artist}</div>
                </button>
              ))}
            </div>
          </div>
        )}
      </main>

      {/* Bottom quick nav pill bar (Concerts · Web Discover · Fingerprint DB badge) */}
      <footer className="android-bottom-bar">
        <button className="android-bottom-pill" onClick={() => onNavigate('concerts')}>
          <Ticket size={15} />
          <span>Concerts</span>
        </button>
        <button className="android-bottom-pill" onClick={() => onNavigate('home')}>
          <Globe size={15} />
          <span>Web Discover</span>
        </button>
        <button className="android-bottom-pill" onClick={() => onNavigate('settings')}>
          <Settings size={15} />
          <span>Settings</span>
        </button>
        <button className="android-bottom-pill" onClick={() => onNavigate('fingerprint')}>
          <span>{indexedCount} indexed</span>
        </button>
      </footer>
    </div>
  );
};
