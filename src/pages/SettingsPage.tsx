import React from 'react';
import {
  ArrowLeft,
  Bell,
  Layers,
  Mic,
  Radio,
  Sliders,
  Trash2,
  Youtube,
} from 'lucide-react';

export type DefaultPlatform = 'youtube' | 'youtubeMusic' | 'spotify' | 'soundcloud';

interface SettingsPageProps {
  popUpActive: boolean;
  notifBarActive: boolean;
  autoShazam: boolean;
  defaultPlatform: DefaultPlatform;
  libraryCount: number;
  indexedCount: number;
  onBack: () => void;
  onTogglePopUp: () => void;
  onToggleNotifBar: () => void;
  onToggleAutoShazam: () => void;
  onChangePlatform: (p: DefaultPlatform) => void;
  onClearLibrary: () => void;
}

/**
 * Recreates Shazam 17.3.0 Android SettingsActivity:
 * Pop-up Shazam, Notification bar shortcut, Auto Shazam, Quick Settings Tile tip,
 * Audio Source info (Microphone — no screen recording required), and default platform.
 */
export const SettingsPage: React.FC<SettingsPageProps> = ({
  popUpActive,
  notifBarActive,
  autoShazam,
  defaultPlatform,
  libraryCount,
  indexedCount,
  onBack,
  onTogglePopUp,
  onToggleNotifBar,
  onToggleAutoShazam,
  onChangePlatform,
  onClearLibrary,
}) => {
  const rowStyle: React.CSSProperties = {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 16,
    padding: '16px 18px',
    borderBottom: '1px solid #e5e5ea',
  };

  const Toggle = ({ on, onClick, label }: { on: boolean; onClick: () => void; label: string }) => (
    <button
      role="switch"
      aria-checked={on}
      aria-label={label}
      onClick={onClick}
      style={{
        width: 50,
        height: 28,
        borderRadius: 999,
        border: 'none',
        padding: 3,
        background: on ? '#0088ff' : '#d1d1d6',
        display: 'flex',
        justifyContent: on ? 'flex-end' : 'flex-start',
        alignItems: 'center',
        flexShrink: 0,
        transition: 'background 0.18s ease',
      }}
    >
      <span
        style={{
          width: 22,
          height: 22,
          borderRadius: '50%',
          background: '#fff',
          boxShadow: '0 2px 6px rgba(0,0,0,0.2)',
        }}
      />
    </button>
  );

  return (
    <section className="section" style={{ paddingTop: 96, maxWidth: 780 }}>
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
          marginBottom: 16,
        }}
      >
        <ArrowLeft size={16} /> Back
      </button>

      <h1 style={{ fontSize: 'clamp(30px, 5vw, 40px)', letterSpacing: '-0.03em', margin: '0 0 6px' }}>
        Settings
      </h1>
      <p style={{ margin: '0 0 24px', color: '#636366', fontSize: 15 }}>
        Pop-up Shazam, notifications, recognition preferences, and default music platform.
      </p>

      <div style={{ border: '1px solid #e5e5ea', borderRadius: 20, overflow: 'hidden', background: '#fff', marginBottom: 22 }}>
        <div style={{ padding: '12px 18px', fontSize: 12, fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase', color: '#0088ff', background: '#f8f9fb' }}>
          In Other Apps (Android Overlay)
        </div>

        <div style={rowStyle}>
          <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }}>
            <Layers size={20} color="#0088ff" style={{ marginTop: 2, flexShrink: 0 }} />
            <div>
              <div style={{ fontWeight: 700, fontSize: 15 }}>Pop-up Shazam</div>
              <div style={{ fontSize: 13, color: '#636366' }}>
                Show a persistent floating Shazam bubble on your phone. Uses Display over other apps + Microphone only — no screen recording. Drag bubble to bottom × to dismiss.
              </div>
            </div>
          </div>
          <Toggle on={popUpActive} onClick={onTogglePopUp} label="Toggle Pop-up Shazam" />
        </div>

        <div style={rowStyle}>
          <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }}>
            <Bell size={20} color="#0088ff" style={{ marginTop: 2, flexShrink: 0 }} />
            <div>
              <div style={{ fontWeight: 700, fontSize: 15 }}>Shazam from notification bar</div>
              <div style={{ fontSize: 13, color: '#636366' }}>
                Add quick access to Pop-up Shazam directly from your phone&apos;s notification bar.
              </div>
            </div>
          </div>
          <Toggle on={notifBarActive} onClick={onToggleNotifBar} label="Toggle Notification Bar Shazam" />
        </div>

        <div style={{ ...rowStyle, borderBottom: 'none' }}>
          <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }}>
            <Radio size={20} color="#0088ff" style={{ marginTop: 2, flexShrink: 0 }} />
            <div>
              <div style={{ fontWeight: 700, fontSize: 15 }}>Auto Shazam</div>
              <div style={{ fontSize: 13, color: '#636366' }}>
                Tip: Long-press the Shazam button on the home screen to toggle Auto Shazam.
              </div>
            </div>
          </div>
          <Toggle on={autoShazam} onClick={onToggleAutoShazam} label="Toggle Auto Shazam" />
        </div>
      </div>

      <div style={{ border: '1px solid #e5e5ea', borderRadius: 20, overflow: 'hidden', background: '#fff', marginBottom: 22 }}>
        <div style={{ padding: '12px 18px', fontSize: 12, fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase', color: '#0088ff', background: '#f8f9fb' }}>
          Music Platform &amp; Audio
        </div>

        <div style={rowStyle}>
          <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
            <Youtube size={20} color="#ff0033" />
            <div>
              <div style={{ fontWeight: 700, fontSize: 15 }}>Default Platform</div>
              <div style={{ fontSize: 13, color: '#636366' }}>Where matched songs and searches open</div>
            </div>
          </div>
          <select
            value={defaultPlatform}
            onChange={(e) => onChangePlatform(e.target.value as DefaultPlatform)}
            style={{
              height: 38,
              borderRadius: 10,
              border: '1px solid #d1d1d6',
              padding: '0 10px',
              fontFamily: 'inherit',
              fontWeight: 600,
              background: '#fff',
              color: '#1c1c1e',
            }}
          >
            <option value="youtube">YouTube</option>
            <option value="youtubeMusic">YouTube Music</option>
            <option value="spotify">Spotify</option>
            <option value="soundcloud">SoundCloud</option>
          </select>
        </div>

        <div style={rowStyle}>
          <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }}>
            <Mic size={20} color="#1c1c1e" style={{ marginTop: 2 }} />
            <div>
              <div style={{ fontWeight: 700, fontSize: 15 }}>Audio Source</div>
              <div style={{ fontSize: 13, color: '#636366' }}>
                Microphone (recommended — works with every app without screen recording).
              </div>
            </div>
          </div>
          <span style={{ fontSize: 12, fontWeight: 700, color: '#047857', background: '#d1fae5', padding: '5px 11px', borderRadius: 999, whiteSpace: 'nowrap', flexShrink: 0 }}>
            Mic Only
          </span>
        </div>

        <div style={{ ...rowStyle, borderBottom: 'none' }}>
          <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }}>
            <Sliders size={20} color="#1c1c1e" style={{ marginTop: 2 }} />
            <div>
              <div style={{ fontWeight: 700, fontSize: 15 }}>Quick Settings Tile</div>
              <div style={{ fontSize: 13, color: '#636366' }}>
                Swipe down from the top of Android → Edit tiles → drag <strong>Pop-up Shazam</strong> to your Quick Settings bar.
              </div>
            </div>
          </div>
        </div>
      </div>

      <div style={{ border: '1px solid #e5e5ea', borderRadius: 20, overflow: 'hidden', background: '#fff' }}>
        <div style={rowStyle}>
          <div>
            <div style={{ fontWeight: 700, fontSize: 15 }}>Offline Fingerprint Index</div>
            <div style={{ fontSize: 13, color: '#636366' }}>{indexedCount} tracks precomputed on-device for instant matching</div>
          </div>
          <span style={{ fontWeight: 700, color: '#0088ff' }}>{indexedCount} songs</span>
        </div>
        <div style={{ ...rowStyle, borderBottom: 'none' }}>
          <div>
            <div style={{ fontWeight: 700, fontSize: 15 }}>Clear Saved Shazams</div>
            <div style={{ fontSize: 13, color: '#636366' }}>{libraryCount} tracks currently saved on this device</div>
          </div>
          <button
            onClick={onClearLibrary}
            disabled={libraryCount === 0}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              padding: '8px 14px',
              borderRadius: 999,
              border: '1px solid #fecaca',
              background: libraryCount === 0 ? '#f2f2f7' : '#fef2f2',
              color: libraryCount === 0 ? '#8e8e93' : '#dc2626',
              fontSize: 13,
              fontWeight: 700,
            }}
          >
            <Trash2 size={14} /> Clear
          </button>
        </div>
      </div>
    </section>
  );
};
