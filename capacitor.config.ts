import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.cooknology.app',
  appName: 'Cooknology',
  webDir: 'dist',
  server: {
    androidScheme: 'http'
  }
};

export default config;
