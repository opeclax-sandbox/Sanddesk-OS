export { COOKIE_NAME, ONE_YEAR_MS } from "@shared/const";

// Begin the app-owned GitHub OAuth flow. The server creates and validates the
// one-time CSRF state cookie before redirecting to GitHub.
export const startLogin = () => {
  window.location.assign("/api/oauth/callback?start=1");
};
