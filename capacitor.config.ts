import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'app.bruine',
  appName: 'Bruine',
  webDir: 'dist/bruine/browser',
  android: {
    // Fond de la WebView au démarrage, avant le premier rendu (le thème clair par défaut)
    backgroundColor: '#ffffff',
  },
};

export default config;
