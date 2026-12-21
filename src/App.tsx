import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Calendar, ChevronRight, MapPin, Smartphone, Sparkles, X } from 'lucide-react';
import { preloadBundledFingerprints } from './audio/audioUtils';
import { MatchCandidate } from './audio/fingerprint';
import { PopUpShazam } from './plugins/popUpShazam';
import {
  CONCERTS_DATA,
  DISCOVERY_IDS,
  GLOBAL_TOP_IDS,
  HERO_CARDS,
  INITIAL_TRACKS,
  MORE_CHARTS,
  Track,
} from './data/catalog';
import { HeroCarousel } from './components/HeroCarousel';
import { MiniPlayer } from './components/MiniPlayer';
import { Navbar, PageRoute } from './components/Navbar';
import { RecognitionModal } from './components/RecognitionModal';
import { SearchOverlay } from './components/SearchOverlay';
import { ShazamMark } from './components/ShazamMark';
import { TrackRow } from './components/TrackRow';
import { ChartsPage } from './pages/ChartsPage';
import { FingerprintLabPage } from './pages/FingerprintLabPage';
import { SongPage } from './pages/SongPage';
import { AndroidHome } from './pages/AndroidHome';
import { DefaultPlatform, SettingsPage } from './pages/SettingsPage';

const LIBRARY_STORAGE_KEY = 'shazam_clone_library_v1';

export default function App() {
  const [tracks, setTracks] = useState<Track[]>(INITIAL_TRACKS);
  const [route, setRoute] = useState<PageRoute>('android');
  const [selectedSongId, setSelectedSongId] = useState<string | null>(null);
  const [chartsInitial, setChartsInitial] = useState<'top-200' | 'discovery'>('top-200');
  const [recognitionOpen, setRecognitionOpen] = useState(false);
  const [recognitionMode, setRecognitionMode] = useState<'mic' | 'demo' | 'upload' | 'add'>('mic');
  const [autoShazam, setAutoShazam] = useState(false);
  const [popUpActive, setPopUpActive] = useState(false);
  const [notifBarActive, setNotifBarActive] = useState(false);
  const [defaultPlatform, setDefaultPlatform] = useState<DefaultPlatform>(() => {
    try {
      const saved = localStorage.getItem('shazam_default_platform');
      if (saved === 'youtube' || saved === 'youtubeMusic' || saved === 'spotify' || saved === 'soundcloud') return saved;
    } catch {}
    return 'youtube';
  });
  const [libraryFilter, setLibraryFilter] = useState<'All' | 'Shazams' | 'Artists' | 'Playlists'>('All');
  const [searchOpen, setSearchOpen] = useState(false);
  const [showFabTooltip, setShowFabTooltip] = useState(true);
  const [indexedIds, setIndexedIds] = useState<Set<string>>(() => new Set());
  const [toast, setToast] = useState<string | null>(null);

  const [libraryIds, setLibraryIds] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem(LIBRARY_STORAGE_KEY);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  // Audio preview playback state
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playingTrack, setPlayingTrack] = useState<Track | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    try {
      localStorage.setItem(LIBRARY_STORAGE_KEY, JSON.stringify(libraryIds));
    } catch {}
  }, [libraryIds]);

  // Preload bundled 28-track (70,903-hash) fingerprint index on startup for instant matching
  useEffect(() => {
    preloadBundledFingerprints().then((ids) => {
      if (ids.length > 0) {
        setIndexedIds((prev) => {
          const next = new Set(prev);
          ids.forEach((id) => next.add(id));
          return next;
        });
      }
    });
    PopUpShazam.getStatus()
      .then((s) => {
        setPopUpActive(s.isRunning);
        setNotifBarActive(Boolean(s.notifBarRunning));
      })
      .catch(() => {});

    // Sync any songs matched by the floating Pop-up Shazam bubble into My Library
    const syncMatches = () => {
      PopUpShazam.consumePendingMatches()
        .then((pending) => {
          if (pending.length === 0) return;
          setLibraryIds((prev) => {
            const next = [...prev];
            for (const m of pending) {
              if (!next.includes(m.id)) next.unshift(m.id);
            }
            return next;
          });
          showToast(`Synced ${pending.length} Pop-up Shazam match${pending.length > 1 ? 'es' : ''}`);
        })
        .catch(() => {});
    };
    syncMatches();
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) syncMatches();
    });
  }, []);

  const handleToggleNotifBar = async () => {
    if (notifBarActive) {
      await PopUpShazam.stopNotificationBar();
      setNotifBarActive(false);
      showToast('Notification bar Shazam turned off');
    } else {
      await PopUpShazam.startNotificationBar();
      setNotifBarActive(true);
      showToast('Notification bar Shazam is on');
    }
  };

  const handleChangePlatform = (p: DefaultPlatform) => {
    setDefaultPlatform(p);
    try {
      localStorage.setItem('shazam_default_platform', p);
    } catch {}
    showToast(`Default platform: ${p === 'youtubeMusic' ? 'YouTube Music' : p[0].toUpperCase() + p.slice(1)}`);
  };

  const handleTogglePopUp = async () => {
    if (popUpActive) {
      await PopUpShazam.stopPopUp();
      setPopUpActive(false);
      showToast('Pop-Up Shazam bubble closed');
      return;
    }
    try {
      const res = await PopUpShazam.startPopUp();
      if (res.needsMicPermission) {
        showToast('Please allow Microphone permission for Pop-Up Shazam');
        return;
      }
      if (res.needsOverlayPermission) {
        showToast('Enable "Display over other apps", then tap Pop-Up Shazam again');
        return;
      }
      if (res.previewOnly) {
        setPopUpActive(true);
        showToast('Pop-Up Shazam preview active (on Android APK, floats over other apps)');
        return;
      }
      setPopUpActive(true);
      showToast('Pop-Up Shazam active! Open YouTube or Instagram and tap the bubble');
    } catch {
      showToast('Could not start Pop-Up Shazam');
    }
  };

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 2800);
  };

  useEffect(() => {
    const audio = new Audio();
    audio.crossOrigin = 'anonymous';
    audio.ontimeupdate = () => {
      if (audio.duration > 0) setProgress(audio.currentTime / audio.duration);
    };
    audio.onended = () => {
      setIsPlaying(false);
      setProgress(0);
    };
    audio.onerror = () => {
      setIsPlaying(false);
    };
    audioRef.current = audio;
    return () => {
      audio.pause();
      audio.src = '';
    };
  }, []);

  const handlePlayToggle = (track: Track) => {
    const audio = audioRef.current;
    if (!audio || !track.previewUrl) return;
    if (playingTrack?.id === track.id) {
      if (isPlaying) {
        audio.pause();
        setIsPlaying(false);
      } else {
        audio.play().catch(() => {});
        setIsPlaying(true);
      }
      return;
    }
    setPlayingTrack(track);
    setProgress(0);
    audio.src = track.previewUrl;
    audio
      .play()
      .then(() => setIsPlaying(true))
      .catch(() => {
        setIsPlaying(false);
        showToast('Audio preview could not autoplay.');
      });
  };

  const handleSelectSong = (track: Track) => {
    setTracks((prev) => (prev.some((t) => t.id === track.id) ? prev : [track, ...prev]));
    setSelectedSongId(track.id);
    setRoute('song');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleToggleSave = (track: Track) => {
    setTracks((prev) => (prev.some((t) => t.id === track.id) ? prev : [track, ...prev]));
    setLibraryIds((prev) => {
      if (prev.includes(track.id)) {
        showToast(`Removed "${track.title}" from Library`);
        return prev.filter((id) => id !== track.id);
      }
      showToast(`Saved "${track.title}" to My Library`);
      return [track.id, ...prev];
    });
  };

  const handleIdentified = (track: Track, cand: MatchCandidate) => {
    setLibraryIds((prev) => (prev.includes(track.id) ? prev : [track.id, ...prev]));
    showToast(`Matched "${track.title}" (${cand.confidence}% confidence) & saved to Library`);
  };

  const handleMarkIndexed = (id: string) => {
    setIndexedIds((prev) => {
      if (prev.has(id)) return prev;
      const next = new Set(prev);
      next.add(id);
      return next;
    });
  };

  const handleAddCustomTrack = (track: Track) => {
    setTracks((prev) => [track, ...prev]);
    setLibraryIds((prev) => [track.id, ...prev]);
    showToast(`Indexed "${track.title}" in fingerprint DB`);
  };

  const handleShare = (track: Track) => {
    const text = `${track.title} by ${track.artist}`;
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(text).catch(() => {});
    }
    showToast(`Copied "${text}" to clipboard`);
  };

  const globalTopTracks = useMemo(
    () =>
      GLOBAL_TOP_IDS.map((id) => tracks.find((t) => t.id === id)).filter((t): t is Track => Boolean(t)),
    [tracks]
  );

  const discoveryTracks = useMemo(
    () =>
      DISCOVERY_IDS.map((id) => tracks.find((t) => t.id === id)).filter((t): t is Track => Boolean(t)),
    [tracks]
  );

  const libraryTracks = useMemo(
    () => libraryIds.map((id) => tracks.find((t) => t.id === id)).filter((t): t is Track => Boolean(t)),
    [libraryIds, tracks]
  );

  const selectedSong = useMemo(
    () => tracks.find((t) => t.id === selectedSongId) ?? tracks[0],
    [tracks, selectedSongId]
  );

  const navigate = (next: PageRoute) => {
    setRoute(next);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openRecognition = (mode: 'mic' | 'demo' | 'upload' | 'add' = 'mic') => {
    setShowFabTooltip(false);
    setRecognitionMode(mode);
    setRecognitionOpen(true);
  };

  return (
    <div>
      {route !== 'android' && (
        <Navbar
          route={route}
          onNavigate={navigate}
          onOpenSearch={() => setSearchOpen(true)}
          libraryCount={libraryIds.length}
        />
      )}

      {route === 'android' && (
        <AndroidHome
          libraryCount={libraryIds.length}
          indexedCount={indexedIds.size}
          recentTracks={libraryTracks.length > 0 ? libraryTracks : globalTopTracks.slice(0, 3)}
          autoShazam={autoShazam}
          popUpActive={popUpActive}
          onToggleAutoShazam={() => {
            setAutoShazam((prev) => {
              const next = !prev;
              showToast(next ? 'Auto Shazam is on' : 'Auto Shazam is off');
              return next;
            });
          }}
          onTogglePopUp={handleTogglePopUp}
          onTapShazam={openRecognition}
          onOpenSearch={() => setSearchOpen(true)}
          onNavigate={navigate}
          onSelectSong={handleSelectSong}
        />
      )}

      {route === 'home' && (
        <main>
          <HeroCarousel
            cards={HERO_CARDS}
            tracks={tracks}
            playingTrackId={playingTrack?.id ?? null}
            isPlaying={isPlaying}
            onPlayToggle={handlePlayToggle}
            onSelectSong={handleSelectSong}
            onOpenShazam={() => {
              setShowFabTooltip(false);
              setRecognitionOpen(true);
            }}
            onNavigateCharts={() => {
              setChartsInitial('top-200');
              navigate('charts');
            }}
            onShare={handleShare}
          />

          {/* Blue Promo Banner matching observed Shazam band 2 */}
          <div className="promo-banner-wrap">
            <div className="promo-banner">
              <div className="promo-phones" aria-hidden="true">
                <div className="phone-mock">
                  <div style={{ fontSize: 10, color: '#00bbff', fontWeight: 700, marginBottom: 8 }}>MATCH FOUND</div>
                  <div style={{ height: 108, borderRadius: 12, background: 'linear-gradient(135deg,#0088ff,#36238a)', marginBottom: 12 }} />
                  <div style={{ fontSize: 15, fontWeight: 700 }}>Flower In A Hurricane</div>
                  <div style={{ fontSize: 11.5, opacity: 0.72, marginBottom: 14 }}>Justice, SZA &amp; Tame Impala</div>
                  <div style={{ background: '#ff0033', borderRadius: 999, padding: '8px 0', textAlign: 'center', fontSize: 11.5, fontWeight: 700 }}>
                    Open on YouTube
                  </div>
                </div>
                <div className="phone-mock phone-mock--blue">
                  <div style={{ display: 'flex', justifyContent: 'center', margin: '34px 0 38px' }}>
                    <ShazamMark size={74} variant="white" />
                  </div>
                  <div style={{ textAlign: 'center', fontSize: 13, fontWeight: 700, marginBottom: 18 }}>
                    Tap to Shazam
                  </div>
                  <div style={{ background: 'rgba(255,255,255,0.2)', borderRadius: 12, padding: 10, fontSize: 11 }}>
                    Recently Identified: {libraryIds.length} songs
                  </div>
                </div>
              </div>

              <div className="promo-copy">
                <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, background: 'rgba(255,255,255,0.18)', borderRadius: 999, padding: '6px 14px', fontSize: 12.5, fontWeight: 700, marginBottom: 14 }}>
                  <Smartphone size={14} /> Real Browser Fingerprinting
                </div>
                <h2>Name songs in seconds</h2>
                <p>Find music, inspect live constellation maps, and test noisy clips right inside your browser.</p>
                <div className="promo-cta-card">
                  <div
                    style={{
                      width: 68,
                      height: 68,
                      borderRadius: 14,
                      background: '#fff',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                    }}
                  >
                    <Sparkles size={32} color="#0088ff" />
                  </div>
                  <div>
                    <div style={{ fontWeight: 700, fontSize: 16 }}>Try the Fingerprint Lab</div>
                    <div style={{ fontSize: 13.5, opacity: 0.88, margin: '2px 0 8px' }}>
                      Benchmark Avery Wang&apos;s FFT peak-hashing algorithm on real tracks.
                    </div>
                    <button
                      onClick={() => navigate('fingerprint')}
                      style={{
                        background: '#fff',
                        color: '#0077ff',
                        border: 'none',
                        borderRadius: 999,
                        padding: '7px 16px',
                        fontSize: 13,
                        fontWeight: 700,
                      }}
                    >
                      Open Lab
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Global Top 200 Intro + Feature Card + 2-column chart grid */}
          <section className="section">
            <div className="centered-intro">
              <p className="centered-intro__eyebrow">Global Top 200</p>
              <h2 className="centered-intro__title">Top songs being discovered around the world right now</h2>
              <p className="centered-intro__sub">See who made it on the list of the top songs worldwide on Shazam</p>
            </div>

            <div
              className="collage-feature-card"
              onClick={() => {
                setChartsInitial('top-200');
                navigate('charts');
              }}
            >
              <div className="collage-feature-card__bg">
                {globalTopTracks.slice(0, 4).map((t) => (
                  <img key={t.id} src={t.artworkUrl} alt="" />
                ))}
              </div>
              <div className="collage-feature-card__scrim" />
              <div className="collage-feature-card__content">
                <div style={{ display: 'flex', alignItems: 'center', gap: 20 }}>
                  <div className="collage-mini-grid">
                    {globalTopTracks.slice(0, 4).map((t) => (
                      <img key={t.id} src={t.artworkSmall} alt="" />
                    ))}
                  </div>
                  <div>
                    <div style={{ fontSize: 12, fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase', opacity: 0.85 }}>
                      Global Top 200 Chart
                    </div>
                    <div style={{ fontSize: 22, fontWeight: 700, marginTop: 4 }}>
                      Featuring {globalTopTracks.slice(0, 3).map((t) => t.artist.split(',')[0]).join(', ')} and more
                    </div>
                  </div>
                </div>
                <button className="btn-ghost-light">View Chart</button>
              </div>
            </div>

            <div className="section__header">
              <h2 className="section__heading">Global Top 200 Chart</h2>
              <button
                className="see-all-link"
                onClick={() => {
                  setChartsInitial('top-200');
                  navigate('charts');
                }}
              >
                See All <ChevronRight size={16} />
              </button>
            </div>

            <div className="chart-grid-2col">
              {globalTopTracks.slice(0, 10).map((t, i) => (
                <TrackRow
                  key={t.id}
                  track={t}
                  rank={i + 1}
                  isCurrent={playingTrack?.id === t.id}
                  isPlaying={isPlaying}
                  onPlayToggle={handlePlayToggle}
                  onSelectSong={handleSelectSong}
                  onSaveToLibrary={handleToggleSave}
                />
              ))}
            </div>
          </section>

          {/* Featured Top Artists */}
          <section className="section" style={{ paddingTop: 12 }}>
            <div className="section__header">
              <h2 className="section__heading">Featured Top Artists</h2>
            </div>
            <div className="artist-strip">
              {globalTopTracks.slice(0, 7).map((t) => (
                <div key={t.id} className="artist-card" onClick={() => handleSelectSong(t)}>
                  <div className="artist-card__img">
                    <img src={t.artworkUrl} alt={t.artist} loading="lazy" />
                  </div>
                  <div className="artist-card__name">{t.artist.split(',')[0]}</div>
                </div>
              ))}
            </div>
          </section>

          {/* Discovery France Section (observed band 4/5) */}
          <section className="section section--alt">
            <div className="section__inner">
              <div className="centered-intro">
                <div className="discovery-avatars">
                  {discoveryTracks.slice(0, 3).map((t) => (
                    <img key={t.id} src={t.artworkUrl} alt={t.artist} />
                  ))}
                </div>
                <p className="centered-intro__eyebrow">Discovery France</p>
                <h2 className="centered-intro__title">Rising tracks from new and upcoming artists</h2>
                <p className="centered-intro__sub">Be the first to listen to these future hit songs</p>
              </div>

              <div className="section__header">
                <h2 className="section__heading">Discovery France Tracks</h2>
                <button
                  className="see-all-link"
                  onClick={() => {
                    setChartsInitial('discovery');
                    navigate('charts');
                  }}
                >
                  See All <ChevronRight size={16} />
                </button>
              </div>

              <div className="chart-grid-2col" style={{ background: '#fff', borderRadius: 20, padding: 12, overflow: 'hidden' }}>
                {discoveryTracks.slice(0, 6).map((t, i) => (
                  <TrackRow
                    key={t.id}
                    track={t}
                    rank={i + 1}
                    isCurrent={playingTrack?.id === t.id}
                    isPlaying={isPlaying}
                    onPlayToggle={handlePlayToggle}
                    onSelectSong={handleSelectSong}
                    onSaveToLibrary={handleToggleSave}
                  />
                ))}
              </div>
            </div>
          </section>

          {/* More Charts City Cards */}
          <section className="section">
            <div className="section__header">
              <h2 className="section__heading">More Charts</h2>
            </div>
            <div className="more-charts-grid">
              {MORE_CHARTS.map((chart) => (
                <div
                  key={chart.id}
                  className="city-chart-card"
                  style={{ background: chart.gradient }}
                  onClick={() => {
                    setChartsInitial('top-200');
                    navigate('charts');
                  }}
                >
                  <div className="city-chart-card__thumbs">
                    {chart.trackIds.slice(0, 3).map((id) => {
                      const tr = tracks.find((x) => x.id === id);
                      return tr ? <img key={id} src={tr.artworkSmall} alt="" /> : null;
                    })}
                  </div>
                  <h3>{chart.title}</h3>
                  <div className="region">{chart.region}</div>
                  <p>{chart.subtitle}</p>
                </div>
              ))}
            </div>
          </section>
        </main>
      )}

      {route === 'charts' && (
        <ChartsPage
          tracks={tracks}
          initialChart={chartsInitial}
          playingTrackId={playingTrack?.id ?? null}
          isPlaying={isPlaying}
          onPlayToggle={handlePlayToggle}
          onSelectSong={handleSelectSong}
          onToggleSave={handleToggleSave}
        />
      )}

      {route === 'song' && selectedSong && (
        <SongPage
          track={selectedSong}
          relatedTracks={globalTopTracks.filter((t) => t.id !== selectedSong.id)}
          isSaved={libraryIds.includes(selectedSong.id)}
          isPlaying={isPlaying}
          playingTrackId={playingTrack?.id ?? null}
          onBack={() => navigate('home')}
          onPlayToggle={handlePlayToggle}
          onToggleSave={handleToggleSave}
          onSelectSong={handleSelectSong}
          onMarkIndexed={handleMarkIndexed}
          onShare={handleShare}
        />
      )}

      {route === 'fingerprint' && (
        <FingerprintLabPage
          tracks={tracks}
          indexedIds={indexedIds}
          onMarkIndexed={handleMarkIndexed}
          onSelectSong={handleSelectSong}
        />
      )}

      {route === 'settings' && (
        <SettingsPage
          popUpActive={popUpActive}
          notifBarActive={notifBarActive}
          autoShazam={autoShazam}
          defaultPlatform={defaultPlatform}
          libraryCount={libraryIds.length}
          indexedCount={indexedIds.size}
          onBack={() => navigate('android')}
          onTogglePopUp={handleTogglePopUp}
          onToggleNotifBar={handleToggleNotifBar}
          onToggleAutoShazam={() => {
            setAutoShazam((prev) => {
              const next = !prev;
              showToast(next ? 'Auto Shazam is on' : 'Auto Shazam is off');
              return next;
            });
          }}
          onChangePlatform={handleChangePlatform}
          onClearLibrary={() => {
            setLibraryIds([]);
            showToast('Saved Shazams cleared');
          }}
        />
      )}

      {route === 'concerts' && (
        <section className="section" style={{ paddingTop: 112 }}>
          <h1 style={{ fontSize: 44, letterSpacing: '-0.03em', margin: '0 0 10px' }}>Concerts &amp; Live Shows</h1>
          <p style={{ color: '#636366', fontSize: 17, margin: '0 0 32px' }}>
            Upcoming tour dates for trending artists on the charts.
          </p>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))', gap: 20 }}>
            {CONCERTS_DATA.map((c) => {
              const t = tracks.find((x) => x.id === c.trackId) ?? tracks[0];
              return (
                <div
                  key={c.id}
                  onClick={() => t && handleSelectSong(t)}
                  style={{
                    border: '1px solid #e5e5ea',
                    borderRadius: 20,
                    overflow: 'hidden',
                    cursor: 'pointer',
                    background: '#fff',
                  }}
                >
                  <div style={{ height: 150, position: 'relative', overflow: 'hidden' }}>
                    <img src={t.artworkUrl} alt={c.artist} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                  </div>
                  <div style={{ padding: 18 }}>
                    <div style={{ fontSize: 20, fontWeight: 700, marginBottom: 6 }}>{c.artist}</div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, color: '#636366', fontSize: 14, marginBottom: 4 }}>
                      <MapPin size={14} /> {c.venue} · {c.city}
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, color: '#0088ff', fontSize: 13.5, fontWeight: 700 }}>
                      <Calendar size={14} /> {c.date}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {route === 'library' && (
        <section className="section" style={{ paddingTop: 112 }}>
          <div className="section__header">
            <div>
              <h1 style={{ fontSize: 'clamp(34px, 5vw, 44px)', letterSpacing: '-0.03em', margin: '0 0 6px' }}>My Shazam Tracks</h1>
              <p style={{ margin: 0, color: '#636366', fontSize: 16 }}>
                Identified matches and saved tracks stored locally on your device.
              </p>
            </div>
            <button className="btn-primary-blue" style={{ whiteSpace: 'nowrap', flexShrink: 0, padding: '11px 18px', fontSize: 13.5 }} onClick={() => openRecognition('mic')}>
              Tap to Shazam
            </button>
          </div>

          {/* Filter rail modeled on APK view_item_library_filter_rail.xml */}
          <div className="library-filter-rail" role="tablist" aria-label="Library filters">
            {(['All', 'Shazams', 'Artists', 'Playlists'] as const).map((tab) => (
              <button
                key={tab}
                role="tab"
                aria-selected={libraryFilter === tab}
                className={`library-filter-pill ${libraryFilter === tab ? 'library-filter-pill--active' : ''}`}
                onClick={() => setLibraryFilter(tab)}
              >
                {tab}
              </button>
            ))}
          </div>

          {/* Dark action card matching Shazam Android Library dark surface (#0f0f10 -> #1f1f20) */}
          <div className="library-upsell-card">
            <div>
              <div style={{ fontSize: 11.5, fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase', color: '#ff5f71', marginBottom: 4 }}>
                Shazam Library Sync
              </div>
              <div style={{ fontSize: 20, fontWeight: 700, marginBottom: 4 }}>
                Listen &amp; fingerprint any clip offline
              </div>
              <div style={{ fontSize: 13.5, color: 'rgba(255,255,255,0.72)' }}>
                Use the Acoustic Constellation Engine to match live mic input, noisy demos, or uploaded songs.
              </div>
            </div>
            <button className="btn-primary-blue" style={{ background: '#ff0033', boxShadow: 'none' }} onClick={() => navigate('fingerprint')}>
              Open Lab
            </button>
          </div>

          {libraryFilter === 'Artists' ? (
            <div className="artist-strip" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(140px, 1fr))', gap: 16 }}>
              {Array.from(
                new Map(
                  (libraryTracks.length > 0 ? libraryTracks : globalTopTracks.slice(0, 8)).map((t) => [t.artist, t])
                ).values()
              ).map((t) => (
                <div key={t.artist} className="artist-card" style={{ width: 'auto', flex: 'none' }} onClick={() => handleSelectSong(t)}>
                  <div className="artist-card__img">
                    <img src={t.artworkUrl} alt={t.artist} />
                  </div>
                  <div className="artist-card__name">{t.artist}</div>
                </div>
              ))}
            </div>
          ) : libraryFilter === 'Playlists' ? (
            <div className="more-charts-grid">
              {[
                { title: 'My Shazams', region: `${libraryTracks.length} saved`, subtitle: 'Songs identified with Shazam', grad: 'linear-gradient(135deg,#0088ff,#0324c8)', ids: (libraryTracks.length ? libraryTracks : globalTopTracks).slice(0, 3).map((x) => x.id), go: () => setLibraryFilter('Shazams') },
                { title: 'Global Top 200', region: `${globalTopTracks.length} tracks`, subtitle: 'Top songs discovered worldwide', grad: 'linear-gradient(135deg,#333742,#14151a)', ids: globalTopTracks.slice(0, 3).map((x) => x.id), go: () => { setChartsInitial('top-200'); navigate('charts'); } },
                { title: 'Discovery France', region: `${discoveryTracks.length} tracks`, subtitle: 'Rising tracks & future hits', grad: 'linear-gradient(135deg,#ff0033,#7a0b24)', ids: discoveryTracks.slice(0, 3).map((x) => x.id), go: () => { setChartsInitial('discovery'); navigate('charts'); } },
              ].map((pl) => (
                <div key={pl.title} className="city-chart-card" style={{ background: pl.grad }} onClick={pl.go}>
                  <div className="city-chart-card__thumbs">
                    {pl.ids.map((id) => {
                      const tr = tracks.find((x) => x.id === id);
                      return tr ? <img key={id} src={tr.artworkSmall} alt="" /> : null;
                    })}
                  </div>
                  <h3>{pl.title}</h3>
                  <div className="region">{pl.region}</div>
                  <p>{pl.subtitle}</p>
                </div>
              ))}
            </div>
          ) : libraryTracks.length > 0 ? (
            <div className="chart-grid-2col">
              {libraryTracks.map((t, idx) => (
                <TrackRow
                  key={t.id}
                  track={t}
                  rank={idx + 1}
                  isCurrent={playingTrack?.id === t.id}
                  isPlaying={isPlaying}
                  onPlayToggle={handlePlayToggle}
                  onSelectSong={handleSelectSong}
                  onSaveToLibrary={handleToggleSave}
                />
              ))}
            </div>
          ) : (
            <div style={{ background: '#f2f2f7', borderRadius: 24, padding: 56, textAlign: 'center' }}>
              <ShazamMark size={64} variant="white-on-blue" />
              <h3 style={{ fontSize: 22, margin: '18px 0 8px' }}>No saved Shazams yet</h3>
              <p style={{ color: '#636366', margin: '0 0 22px' }}>
                Tap Shazam to identify a song or save any track from the charts.
              </p>
              <button className="btn-primary-blue" onClick={() => openRecognition('demo')}>
                Try a Noisy Test Clip
              </button>
            </div>
          )}
        </section>
      )}

      {/* Footer matching observed Shazam footer */}
      {route !== 'android' && (
      <footer className="footer">
        <div className="footer__inner">
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 16 }}>
              <div style={{ width: 38, height: 38, borderRadius: '50%', background: 'rgba(255,255,255,0.2)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <ShazamMark size={26} variant="white" />
              </div>
              <span style={{ fontSize: 18, fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase' }}>Shazam</span>
            </div>
            <p style={{ color: '#aeaeb2', fontSize: 14, maxWidth: 360, lineHeight: 1.55, margin: 0 }}>
              Interactive music discovery &amp; acoustic fingerprinting clone with YouTube, YouTube Music, Spotify, and SoundCloud links.
            </p>
          </div>
          <div>
            <h4>Discover</h4>
            <ul>
              <li><button onClick={() => navigate('home')} style={{ background: 'none', border: 'none', color: '#fff', padding: 0, fontSize: 15 }}>Home</button></li>
              <li><button onClick={() => navigate('charts')} style={{ background: 'none', border: 'none', color: '#fff', padding: 0, fontSize: 15 }}>Global Top 200</button></li>
              <li><button onClick={() => navigate('fingerprint')} style={{ background: 'none', border: 'none', color: '#fff', padding: 0, fontSize: 15 }}>Fingerprint Lab</button></li>
              <li><button onClick={() => navigate('concerts')} style={{ background: 'none', border: 'none', color: '#fff', padding: 0, fontSize: 15 }}>Concerts</button></li>
            </ul>
          </div>
          <div>
            <h4>Engine</h4>
            <ul>
              <li style={{ color: '#aeaeb2' }}>Radix-2 Cooley-Tukey FFT</li>
              <li style={{ color: '#aeaeb2' }}>6-Band Log Peak Constellation</li>
              <li style={{ color: '#aeaeb2' }}>Combinatorial Anchor–Target Hashing</li>
              <li style={{ color: '#aeaeb2' }}>Time-Offset Coherence Histogram</li>
            </ul>
          </div>
        </div>
        <div className="footer__bottom">
          <div>Shazam Clone · Local Demo Build</div>
        </div>
      </footer>
      )}

      {/* Floating Shazam Button + Tooltip (on inner pages; Android home already centers the orb) */}
      {route !== 'android' && (
      <div className="fab-wrap">
        {showFabTooltip && !recognitionOpen && (
          <div className="fab-tooltip" role="status">
            <button
              className="fab-tooltip__close"
              onClick={() => setShowFabTooltip(false)}
              aria-label="Dismiss tooltip"
            >
              <X size={14} />
            </button>
            <strong>Click to Shazam</strong>
            <span>Identify songs playing around you</span>
          </div>
        )}
        <button
          className="fab-shazam"
          onClick={() => openRecognition('mic')}
          aria-label="Open Shazam recognition"
        >
          <ShazamMark size={44} variant="white" />
        </button>
      </div>
      )}

      {/* Mini Audio Player */}
      <MiniPlayer
        track={playingTrack}
        isPlaying={isPlaying}
        progress={progress}
        onTogglePlay={() => playingTrack && handlePlayToggle(playingTrack)}
        onOpenSong={handleSelectSong}
        onDismiss={() => {
          audioRef.current?.pause();
          setIsPlaying(false);
          setPlayingTrack(null);
        }}
      />

      {/* Recognition Modal */}
      <RecognitionModal
        open={recognitionOpen}
        initialMode={recognitionMode}
        tracks={tracks}
        indexedIds={indexedIds}
        onMarkIndexed={handleMarkIndexed}
        onAddCustomTrack={handleAddCustomTrack}
        onClose={() => setRecognitionOpen(false)}
        onSelectSong={handleSelectSong}
        onIdentified={handleIdentified}
        onPlayToggle={handlePlayToggle}
        playingTrackId={playingTrack?.id ?? null}
        isPlaying={isPlaying}
      />

      {/* Search Overlay */}
      <SearchOverlay
        open={searchOpen}
        localTracks={tracks}
        playingTrackId={playingTrack?.id ?? null}
        isPlaying={isPlaying}
        onClose={() => setSearchOpen(false)}
        onPlayToggle={handlePlayToggle}
        onSelectSong={handleSelectSong}
        onCacheTrack={(t) => setTracks((prev) => (prev.some((x) => x.id === t.id) ? prev : [t, ...prev]))}
      />

      {/* Toast notification */}
      {toast && (
        <div
          style={{
            position: 'fixed',
            bottom: 28,
            left: 28,
            zIndex: 120,
            background: '#1c1c1e',
            color: '#fff',
            padding: '11px 20px',
            borderRadius: 999,
            fontSize: 13.5,
            fontWeight: 600,
            boxShadow: '0 14px 36px rgba(0,0,0,0.36)',
            border: '1px solid rgba(255,255,255,0.14)',
          }}
        >
          {toast}
        </div>
      )}
    </div>
  );
}
