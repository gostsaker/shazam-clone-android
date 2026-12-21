import React, { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Pause, Play, Radio, Share2 } from 'lucide-react';
import { formatShazamCount, HeroCard, Track } from '../data/catalog';
import { ShazamMark } from './ShazamMark';

interface HeroCarouselProps {
  cards: HeroCard[];
  tracks: Track[];
  playingTrackId: string | null;
  isPlaying: boolean;
  onPlayToggle: (track: Track) => void;
  onSelectSong: (track: Track) => void;
  onOpenShazam: () => void;
  onNavigateCharts: () => void;
  onShare: (track: Track) => void;
}

export const HeroCarousel: React.FC<HeroCarouselProps> = ({
  cards,
  tracks,
  playingTrackId,
  isPlaying,
  onPlayToggle,
  onSelectSong,
  onOpenShazam,
  onNavigateCharts,
  onShare,
}) => {
  const [activeIndex, setActiveIndex] = useState(3); // Default to "As Heard on Screen" like live Shazam capture!

  const activeCard = cards[activeIndex];
  const getTrack = (id: string) => tracks.find((t) => t.id === id) ?? tracks[0];

  const step = (delta: number) => {
    setActiveIndex((prev) => (prev + delta + cards.length) % cards.length);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === 'ArrowRight') step(1);
      if (e.key === 'ArrowLeft') step(-1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [cards.length]);

  return (
    <section className="hero" style={{ background: activeCard.themeGradient }}>
      <div className="hero__glow" />
      <div className="hero__inner">
        <div>
          <p className="hero__eyebrow">Updated Weekly</p>
          <h1 className="hero__title">What people are finding with Shazam right now</h1>
          <div className="hero__actions">
            <button className="btn-primary-blue" onClick={onOpenShazam}>
              <Radio size={18} />
              <span>Identify a Song</span>
            </button>
            <button className="btn-ghost-light" onClick={onNavigateCharts}>
              <span>Explore Top 200</span>
            </button>
          </div>
        </div>

        <div className="carousel" aria-label="Music discovery carousel">
          <div className="carousel__stage">
            <button
              className="carousel__nav-arrow carousel__nav-arrow--prev"
              onClick={() => step(-1)}
              aria-label="Previous discovery card"
            >
              <ChevronLeft size={20} />
            </button>

            {cards.map((card, i) => {
              let offset = i - activeIndex;
              if (offset > cards.length / 2) offset -= cards.length;
              if (offset < -cards.length / 2) offset += cards.length;
              const abs = Math.abs(offset);
              if (abs > 1) return null;

              const track = getTrack(card.trackId);
              if (!track) return null;
              const thisPlaying = playingTrackId === track.id && isPlaying;

              const translateX = offset * 255;
              const translateZ = -abs * 165;
              const rotateY = offset * -24;
              const scale = offset === 0 ? 1 : 0.8;
              const opacity = offset === 0 ? 1 : 0.72;

              return (
                <div
                  key={card.id}
                  className="carousel__card-wrap"
                  style={{
                    transform: `translateX(${translateX}px) translateZ(${translateZ}px) rotateY(${rotateY}deg) scale(${scale})`,
                    opacity,
                    zIndex: 10 - abs,
                    filter: abs > 0 ? 'brightness(0.84)' : 'none',
                  }}
                  onClick={() => {
                    if (offset !== 0) setActiveIndex(i);
                    else onSelectSong(track);
                  }}
                >
                  <div className="carousel__card-meta-top" style={{ opacity: abs <= 1 ? 1 : 0 }}>
                    <h2 className="carousel__category">{card.category}</h2>
                    <p className="carousel__subtitle">{card.subtitle}</p>
                  </div>

                  <article className="carousel__card">
                    <div className="carousel__art-box">
                      <img src={track.artworkUrl} alt={track.title} loading="eager" />
                      <div className={`carousel__play-overlay ${thisPlaying ? 'carousel__play-overlay--playing' : ''}`}>
                        <button
                          className="play-circle-btn"
                          onClick={(e) => {
                            e.stopPropagation();
                            onPlayToggle(track);
                          }}
                          aria-label={thisPlaying ? `Pause ${track.title}` : `Play preview of ${track.title}`}
                        >
                          {thisPlaying ? <Pause size={22} fill="currentColor" /> : <Play size={22} fill="currentColor" style={{ marginLeft: 2 }} />}
                        </button>
                      </div>
                    </div>

                    <div className="carousel__footer">
                      <div style={{ minWidth: 0 }}>
                        <h3 className="carousel__song-title">{track.title}</h3>
                        <p className="carousel__song-artist">{track.artist}</p>
                        <div className="carousel__count">
                          <ShazamMark size={15} variant="white-on-dark" />
                          <span>{formatShazamCount(track.shazamCount)}</span>
                        </div>
                      </div>
                      <button
                        className="icon-circle-dark"
                        onClick={(e) => {
                          e.stopPropagation();
                          onShare(track);
                        }}
                        aria-label={`Share ${track.title}`}
                      >
                        <Share2 size={15} />
                      </button>
                    </div>
                  </article>
                </div>
              );
            })}

            <button
              className="carousel__nav-arrow carousel__nav-arrow--next"
              onClick={() => step(1)}
              aria-label="Next discovery card"
            >
              <ChevronRight size={20} />
            </button>
          </div>

          <div className="carousel__dots" role="tablist" aria-label="Carousel pagination">
            {cards.map((card, i) => (
              <button
                key={card.id}
                role="tab"
                aria-selected={i === activeIndex}
                aria-label={card.category}
                className={`carousel__dot ${i === activeIndex ? 'carousel__dot--active' : ''}`}
                onClick={() => setActiveIndex(i)}
              />
            ))}
          </div>
        </div>
      </div>
    </section>
  );
};
