export const EMAIL_VERIFIED_KEY = "bookit_email_verified";

export function announceEmailVerified() {
  try {
    window.localStorage.setItem(EMAIL_VERIFIED_KEY, String(Date.now()));
  } catch {
  }
}
