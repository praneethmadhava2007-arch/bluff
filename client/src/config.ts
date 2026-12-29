// Site-wide settings. Store links come from environment variables so they can be set per deployment
// without code changes (see client/.env.example). Leave a link empty and that button shows "Coming Soon".

const clean = (v: string | undefined) => (v && /^https:\/\//i.test(v.trim()) ? v.trim() : null);

export const STORE_LINKS = {
  appStore: clean(import.meta.env.VITE_APP_STORE_URL),
  googlePlay: clean(import.meta.env.VITE_GOOGLE_PLAY_URL),
};
