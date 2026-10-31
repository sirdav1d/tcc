/** Public origin used in links sent by e-mail; null in production without NEXT_PUBLIC_APP_URL. */
export function getApplicationOrigin() {
  const configured = process.env.NEXT_PUBLIC_APP_URL;
  if (configured) return new URL(configured).origin;
  return process.env.NODE_ENV === "production" ? null : "http://localhost:3000";
}
