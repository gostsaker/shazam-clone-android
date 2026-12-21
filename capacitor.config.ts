import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.local.shazamclone',
  appName: 'Shazam Clone',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
    allowNavigation: ['itunes.apple.com', '*.mzstatic.com', '*.itunes.apple.com'],
  },
  android: {
    allowMixedContent: false,
    captureInput: true,
    webContentsDebuggingEnabled: true,
  },
};

export default config;
