import React, { useEffect, useState } from 'react';
import { Disc3, Menu, Search, X } from 'lucide-react';
import { ShazamMark } from './ShazamMark';

export type PageRoute = 'android' | 'home' | 'charts' | 'concerts' | 'library' | 'song' | 'fingerprint' | 'settings';

interface NavbarProps {
  route: PageRoute;
  onNavigate: (route: PageRoute) => void;
  onOpenSearch: () => void;
  libraryCount: number;
  lightHeader?: boolean;
}

export const Navbar: React.FC<NavbarProps> = ({
  route,
  onNavigate,
  onOpenSearch,
  libraryCount,
  lightHeader = false,
}) => {
  const [scrolled, setScrolled] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 36);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const isLight =
    lightHeader ||
    scrolled ||
    route === 'song' ||
    route === 'library' ||
    route === 'concerts' ||
    route === 'fingerprint';

  const navItems: Array<{ id: PageRoute; label: string }> = [
    { id: 'android', label: 'Shazam App' },
    { id: 'home', label: 'Discover' },
    { id: 'concerts', label: 'Concerts' },
    { id: 'charts', label: 'Charts' },
    { id: 'fingerprint', label: 'Fingerprint Lab' },
    { id: 'library', label: 'My Library' },
    { id: 'settings', label: 'Settings' },
  ];

  const handleNav = (id: PageRoute) => {
    setMobileMenuOpen(false);
    onNavigate(id);
  };

  return (
    <>
      <header className={`nav ${isLight ? 'nav--scrolled' : ''}`}>
        <button className="nav__brand" onClick={() => handleNav('home')} aria-label="Navigate to Shazam Clone homepage">
          <div
            style={{
              width: 34,
              height: 34,
              borderRadius: '50%',
              background: isLight ? '#1c1c1e' : 'rgba(255,255,255,0.22)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <ShazamMark size={24} variant="white" />
          </div>
          <span className="nav__brand-word">Shazam</span>
        </button>

        <nav className="nav__links" aria-label="Primary navigation">
          {navItems.map((item) => (
            <button
              key={item.id}
              className={`nav__link ${route === item.id ? 'nav__link--active' : ''}`}
              onClick={() => handleNav(item.id)}
            >
              {item.label}
            </button>
          ))}
        </nav>

        <div className="nav__right">
          <button className="nav__search-btn" onClick={onOpenSearch} aria-label="Search for music">
            <Search size={18} />
          </button>
          <button className="nav__connect-btn nav__desktop-only" onClick={() => handleNav('library')}>
            <Disc3 size={16} />
            <span>Library</span>
            {libraryCount > 0 && <span className="nav__badge">{libraryCount}</span>}
          </button>
          <button
            className="nav__search-btn nav__mobile-menu-btn"
            onClick={() => setMobileMenuOpen((v) => !v)}
            aria-label="Open navigation menu"
          >
            {mobileMenuOpen ? <X size={18} /> : <Menu size={18} />}
          </button>
        </div>
      </header>

      {mobileMenuOpen && (
        <div className="mobile-drawer" role="dialog" aria-modal="true" aria-label="Mobile menu">
          <div className="mobile-drawer__backdrop" onClick={() => setMobileMenuOpen(false)} />
          <div className="mobile-drawer__panel">
            {navItems.map((item) => (
              <button
                key={item.id}
                className={`mobile-drawer__item ${route === item.id ? 'mobile-drawer__item--active' : ''}`}
                onClick={() => handleNav(item.id)}
              >
                <span>{item.label}</span>
                {item.id === 'library' && libraryCount > 0 && (
                  <span className="nav__badge">{libraryCount}</span>
                )}
              </button>
            ))}
          </div>
        </div>
      )}
    </>
  );
};
