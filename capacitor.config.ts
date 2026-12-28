import type { CapacitorConfig } from '@capacitor/cli';

const liveServerUrl = process.env.CAPACITOR_SERVER_URL?.trim();

const config: CapacitorConfig = {
  appId: 'com.alhafizattar.app',
  appName: 'Al Hafizattar',
  webDir: 'dist',
  backgroundColor: '#0B3B2B',
  ...(liveServerUrl
    ? {
        server: {
          url: liveServerUrl,
          cleartext: liveServerUrl.startsWith('http://'),
        },
      }
    : {
        server: {
          androidScheme: 'https',
        },
      }),
};

export default config;
