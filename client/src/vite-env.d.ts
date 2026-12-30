/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_SERVER_URL?: string;
  readonly VITE_SOCKET_PATH?: string;
  readonly VITE_APP_STORE_URL?: string;
  readonly VITE_GOOGLE_PLAY_URL?: string;
  readonly VITE_ADMOB_TESTING?: string;
  readonly VITE_GAM_BANNER_UNIT_PATH?: string;
  readonly VITE_GAM_INTERSTITIAL_UNIT_PATH?: string;
  readonly VITE_GAM_REWARDED_UNIT_PATH?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
