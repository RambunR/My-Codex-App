import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.hknovaxrproduction.lingying',
  appName: 'LingYing Drama',
  webDir: '../dist/client',
  backgroundColor: '#140d22',
  server: {
    androidScheme: 'https',
    iosScheme: 'capacitor',
    allowNavigation: [
      'lingyingdrama.com',
      '*.lingyingdrama.com',
      'checkout.stripe.com',
      'accounts.google.com',
      'appleid.apple.com',
    ],
  },
  ios: {
    contentInset: 'automatic',
    allowsLinkPreview: false,
    preferredContentMode: 'mobile',
  },
  android: {
    allowMixedContent: false,
    backgroundColor: '#140d22',
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 1200,
      launchAutoHide: true,
      backgroundColor: '#140d22',
      showSpinner: false,
    },
    StatusBar: {
      style: 'DARK',
      backgroundColor: '#140d22',
    },
  },
};

export default config;
