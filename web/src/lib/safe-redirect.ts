/**
 * Where to send someone after signing in, taken from `?redirect=`. Only a path on
 * this site is honoured. Without this, a link to our own login page could drop a
 * customer on a look-alike site the moment they signed in.
 *
 * Used in the browser, so it imports nothing.
 */
export function safeRedirectPath(value: string | null | undefined, fallback = "/account"): string {
  // One leading slash exactly: "//host" is another site. Backslashes and control
  // characters are refused because browsers rewrite or drop them, which can turn
  // a harmless-looking path into "//host".
  if (!value || !/^\/(?!\/)[^\\\u0000-\u001f]*$/.test(value)) return fallback;
  return value;
}
