import rawCatalog from './catalog.raw.json';

export interface Track {
  id: string;
  title: string;
  artist: string;
  artistId: string;
  album: string;
  genre: string;
  year: number;
  durationMs: number;
  artworkUrl: string;
  artworkSmall: string;
  previewUrl: string;
  appleMusicUrl: string;
  explicit: boolean;
  shazamCount: number;
  rank?: number;
  trend?: 'up' | 'down' | 'new' | 'steady';
  accentColor: string;
  isCustom?: boolean;
}

export interface HeroCard {
  id: string;
  category: string;
  subtitle: string;
  trackId: string;
  dateLabel: string;
  themeGradient: string;
  accentHex: string;
}

export interface CityChart {
  id: string;
  title: string;
  region: string;
  subtitle: string;
  gradient: string;
  trackIds: string[];
}

const ACCENT_PALETTE = [
  '#5f4b32', // warm bronze (observed hero gradient)
  '#2f3d58', // slate blue
  '#3e2a50', // royal plum
  '#1f4954', // deep teal
  '#5e2729', // crimson velvet
  '#2c3a2d', // pine sage
  '#4a3c2f', // espresso
  '#1c3c6e', // cobalt
];

const SHAZAM_COUNTS: Record<string, number> = {
  '6838484084': 529152,
  '6812477273': 481209,
  '6796864754': 442810,
  '6832523739': 398144,
  '6824538714': 376520,
  '6835422883': 349012,
  '6794168373': 2104832,
  '6789752112': 288410,
  '887699536': 4192841,
  '6832957173': 241990,
  '6815463135': 612488,
  '1440098017': 14289104,
  '6828537514': 198422,
  '202117984': 18421009,
  '6805240960': 312904,
  '6769070199': 518229,
  '585972803': 26912440,
  '1845118686': 1842900,
  '1842957386': 3618640,
  '1883679876': 948120,
  '1752679787': 2523437,
};

function deterministicCount(id: string, idx: number): number {
  if (SHAZAM_COUNTS[id]) return SHAZAM_COUNTS[id];
  const hash = Array.from(id).reduce((acc, ch) => acc * 31 + ch.charCodeAt(0), 7);
  return 85000 + Math.abs(hash % 920000) + idx * 14200;
}

const rawList = rawCatalog as Array<{
  id: string;
  title: string;
  artist: string;
  artistId: string;
  album: string;
  genre: string;
  year: number;
  durationMs: number;
  artworkUrl: string;
  artworkSmall: string;
  previewUrl: string;
  appleMusicUrl: string;
  explicit: boolean;
}>;

export const INITIAL_TRACKS: Track[] = rawList.map((t, i) => ({
  ...t,
  shazamCount: deterministicCount(t.id, i),
  rank: i < 20 ? i + 1 : undefined,
  trend: i % 5 === 0 ? 'up' : i % 7 === 0 ? 'new' : i % 4 === 0 ? 'down' : 'steady',
  accentColor: ACCENT_PALETTE[i % ACCENT_PALETTE.length],
}));

export const GLOBAL_TOP_IDS = [
  '6838484084',
  '6812477273',
  '6796864754',
  '6832523739',
  '6824538714',
  '6835422883',
  '6794168373',
  '6789752112',
  '887699536',
  '6832957173',
  '6815463135',
  '1440098017',
  '6828537514',
  '202117984',
  '6805240960',
  '6769070199',
  '585972803',
  '1845118686',
  '1842957386',
  '1883679876',
];

export const DISCOVERY_IDS = [
  '6824538714',
  '6841624395',
  '6832523739',
  '6797433876',
  '6830628624',
  '6831057784',
  '6844851935',
  '6831576247',
  '6833130782',
  '6828485592',
];

function findOrFirst(id: string): string {
  return INITIAL_TRACKS.some((t) => t.id === id) ? id : INITIAL_TRACKS[0]?.id ?? '';
}

const gracieTrack = INITIAL_TRACKS.find((t) => t.artist.toLowerCase().includes('gracie abrams'));

export const HERO_CARDS: HeroCard[] = [
  {
    id: 'new-and-rising',
    category: 'New and Rising',
    subtitle: 'Fresh releases gaining momentum',
    trackId: findOrFirst('6812477273'),
    dateLabel: 'December 2026',
    themeGradient: 'radial-gradient(circle at 68% 42%, #4a6b82 0%, #243647 45%, #121b24 100%)',
    accentHex: '#4a6b82',
  },
  {
    id: 'rediscovered',
    category: 'Rediscovered',
    subtitle: 'Catalog classics climbing back up',
    trackId: findOrFirst('887699536'),
    dateLabel: 'December 2026',
    themeGradient: 'radial-gradient(circle at 68% 42%, #7d5436 0%, #442b19 45%, #1c1109 100%)',
    accentHex: '#7d5436',
  },
  {
    id: 'artist-on-the-move',
    category: 'Artist on the Move',
    subtitle: 'Rising Fast on Shazam',
    trackId: findOrFirst('6815463135'),
    dateLabel: 'December 2026',
    themeGradient: 'radial-gradient(circle at 68% 42%, #595e5c 0%, #2b2e2d 48%, #151717 100%)',
    accentHex: '#595e5c',
  },
  {
    id: 'as-heard-on-screen',
    category: 'As Heard on Screen',
    subtitle: 'TV, Film, and Cultural Moments',
    trackId: gracieTrack?.id ?? findOrFirst('6838484084'),
    dateLabel: 'December 2026',
    themeGradient: 'radial-gradient(circle at 68% 42%, #9a7449 0%, #5b432a 48%, #281d13 100%)',
    accentHex: '#9a7449',
  },
  {
    id: 'radio-reaction',
    category: 'Radio Reaction',
    subtitle: 'Shazam discovery, driven by radio',
    trackId: findOrFirst('6838484084'),
    dateLabel: 'December 2026',
    themeGradient: 'radial-gradient(circle at 68% 42%, #6d6f73 0%, #3a3b3e 48%, #1c1d1f 100%)',
    accentHex: '#6d6f73',
  },
  {
    id: 'going-viral',
    category: 'Going Viral',
    subtitle: 'Exploding across social feeds',
    trackId: findOrFirst('6835422883'),
    dateLabel: 'December 2026',
    themeGradient: 'radial-gradient(circle at 68% 42%, #3a5b66 0%, #1c3138 48%, #0e191d 100%)',
    accentHex: '#3a5b66',
  },
  {
    id: 'discover-more',
    category: 'Discover More',
    subtitle: 'Curated tracks from the Global Top 200',
    trackId: findOrFirst('1842957386'),
    dateLabel: 'December 2026',
    themeGradient: 'radial-gradient(circle at 68% 42%, #4e5663 0%, #262b33 48%, #14171c 100%)',
    accentHex: '#4e5663',
  },
];

export const MORE_CHARTS: CityChart[] = [
  {
    id: 'france',
    title: 'Top 200',
    region: 'France',
    subtitle: 'Most Shazamed tracks in France',
    gradient: 'linear-gradient(135deg, #4b5d69 0%, #263139 100%)',
    trackIds: ['6796864754', '6812477273', '6794168373'],
  },
  {
    id: 'nyc',
    title: 'Top 50',
    region: 'New York City',
    subtitle: 'What New York is discovering right now',
    gradient: 'linear-gradient(135deg, #646a70 0%, #313438 100%)',
    trackIds: ['6838484084', '6796864754', '887699536'],
  },
  {
    id: 'la',
    title: 'Top 50',
    region: 'Los Angeles',
    subtitle: 'Rising across Southern California',
    gradient: 'linear-gradient(135deg, #5d4f43 0%, #2d251e 100%)',
    trackIds: ['6838484084', '887699536', '1842957386'],
  },
  {
    id: 'london',
    title: 'Top 50',
    region: 'London',
    subtitle: 'UK capital soundscapes & club IDs',
    gradient: 'linear-gradient(135deg, #40485e 0%, #1d222f 100%)',
    trackIds: ['6838484084', '6794168373', '1440098017'],
  },
  {
    id: 'paris',
    title: 'Top 50',
    region: 'Paris',
    subtitle: 'Top discoveries from Paris radio & clubs',
    gradient: 'linear-gradient(135deg, #53495c 0%, #241f29 100%)',
    trackIds: ['6796864754', '6838484084', '6832957173'],
  },
  {
    id: 'berlin',
    title: 'Top 50',
    region: 'Berlin',
    subtitle: 'Late-night electronic & global crossover',
    gradient: 'linear-gradient(135deg, #3c4d4d 0%, #1a2424 100%)',
    trackIds: ['6832523739', '6812477273', '1883679876'],
  },
];

export const CONCERTS_DATA = [
  { id: 'c1', artist: 'Tame Impala', venue: 'Accor Arena', city: 'Paris, FR', date: 'Jan 24, 2027', trackId: '1842957386' },
  { id: 'c2', artist: 'SIENNA SPIRO', venue: 'O2 Forum Kentish Town', city: 'London, UK', date: 'Feb 06, 2027', trackId: '6838484084' },
  { id: 'c3', artist: 'Sia', venue: 'Madison Square Garden', city: 'New York, US', date: 'Feb 19, 2027', trackId: '1440098017' },
  { id: 'c4', artist: 'KAROL G', venue: 'Stade de France', city: 'Paris, FR', date: 'Mar 04, 2027', trackId: '6796864754' },
  { id: 'c5', artist: 'BigXthaPlug', venue: 'The Novo', city: 'Los Angeles, US', date: 'Mar 15, 2027', trackId: '6815463135' },
  { id: 'c6', artist: 'HUGEL', venue: 'Ushuaïa Opening', city: 'Ibiza, ES', date: 'Apr 26, 2027', trackId: '1883679876' },
];

export function formatShazamCount(n: number): string {
  return n.toLocaleString('en-US');
}

export function formatDurationMs(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export function getPlatformLinks(track: Pick<Track, 'title' | 'artist'>) {
  const q = encodeURIComponent(`${track.artist} ${track.title}`.trim());
  return {
    youtube: `https://www.youtube.com/results?search_query=${q}`,
    youtubeMusic: `https://music.youtube.com/search?q=${q}`,
    spotify: `https://open.spotify.com/search/${q}`,
    soundcloud: `https://soundcloud.com/search?q=${q}`,
  };
}

export function generatePopularSegmentCurve(trackId: string, points = 40): number[] {
  let seed = 0;
  for (let i = 0; i < trackId.length; i++) {
    seed = (seed * 31 + trackId.charCodeAt(i)) >>> 0;
  }
  const peakPos = 0.12 + ((seed % 60) / 100);
  const out: number[] = [];
  for (let i = 0; i < points; i++) {
    const x = i / (points - 1);
    const bell = Math.exp(-Math.pow((x - peakPos) * 4.2, 2));
    const secondary = 0.45 * Math.exp(-Math.pow((x - ((peakPos + 0.35) % 0.9)) * 6, 2));
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const ripple = (seed / 0xffffffff) * 0.22;
    out.push(Math.min(1, 0.14 + bell * 0.65 + secondary * 0.35 + ripple));
  }
  return out;
}

/**
 * Live search against Apple iTunes public catalog (CORS enabled).
 */
export async function searchItunesSongs(query: string, limit = 12): Promise<Track[]> {
  if (!query.trim()) return [];
  const url = `https://itunes.apple.com/search?term=${encodeURIComponent(query.trim())}&entity=song&limit=${limit}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Search failed (${res.status})`);
  const data = await res.json();
  return (data.results ?? [])
    .filter((t: Record<string, unknown>) => t.wrapperType === 'track' && t.previewUrl)
    .map((t: Record<string, unknown>, i: number) => ({
      id: String(t.trackId),
      title: String(t.trackName ?? 'Unknown'),
      artist: String(t.artistName ?? 'Unknown Artist'),
      artistId: String(t.artistId ?? ''),
      album: String(t.collectionName ?? ''),
      genre: String(t.primaryGenreName ?? 'Pop'),
      year: typeof t.releaseDate === 'string' ? Number(t.releaseDate.slice(0, 4)) : 2026,
      durationMs: Number(t.trackTimeMillis ?? 200000),
      artworkUrl: String(t.artworkUrl100 ?? '').replace('100x100bb', '600x600bb'),
      artworkSmall: String(t.artworkUrl100 ?? '').replace('100x100bb', '200x200bb'),
      previewUrl: String(t.previewUrl),
      appleMusicUrl: String(t.trackViewUrl ?? ''),
      explicit: t.trackExplicitness === 'explicit',
      shazamCount: deterministicCount(String(t.trackId), i),
      accentColor: ACCENT_PALETTE[i % ACCENT_PALETTE.length],
    }));
}
