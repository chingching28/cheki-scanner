import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.oshivault.app',
  appName: '推藏 OshiVault',
  webDir: 'dist',
  server: {
    // Allow HTTPS/HTTP assets & local blob/data URLs cleanly inside WebView
    androidScheme: 'https',
    iosScheme: 'capacitor',
  },
  plugins: {
    CapacitorHttp: {
      // Enables native HTTP (zero CORS restrictions — ready for TimeTree public calendars!)
      enabled: true,
    },
    SplashScreen: {
      launchShowDuration: 900,
      launchAutoHide: true,
      backgroundColor: '#fff9fb',
      showSpinner: false,
    },
    StatusBar: {
      overlaysWebView: false,
      style: 'LIGHT',
      backgroundColor: '#ffffff',
    },
  },
};

export default config;
