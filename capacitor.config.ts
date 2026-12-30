import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "com.masir.app",
  appName: "مسیر",
  webDir: "out",
  backgroundColor: "#0f1020",
  android: {
    allowMixedContent: false,
    adjustMarginsForEdgeToEdge: "force",
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 700,
      launchAutoHide: true,
      backgroundColor: "#0f1020",
      showSpinner: false,
    },
    LocalNotifications: {
      smallIcon: "ic_stat_notify",
      iconColor: "#7c5cff",
    },
  },
};

export default config;
