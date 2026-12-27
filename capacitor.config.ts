import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'app.bruine',
  appName: 'Bruine',
  webDir: 'dist/bruine/browser',
  android: {
    // WebView background at startup, before the first render (the light theme, used by default)
    backgroundColor: '#ffffff',
  },
};

export default config;
