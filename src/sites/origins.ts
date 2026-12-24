/** A match pattern that covers every page of one host. */
export type OriginPattern = `${'http' | 'https'}://${string}/*`;

/**
 * Returns the pattern for the host of a URL, or nothing for pages such as `about:blank`.
 *
 * The pattern leaves out the port. Firefox does not accept ports in patterns, and a pattern
 * without one covers all ports in every browser.
 */
export function toOriginPattern(url: string): OriginPattern | undefined {
  const parsed = URL.parse(url);
  if (parsed?.protocol !== 'http:' && parsed?.protocol !== 'https:') return undefined;
  return `${parsed.protocol === 'http:' ? 'http' : 'https'}://${parsed.hostname}/*`;
}

/** Understands what people type when asked for a forge. The scheme is optional. */
export function parseForgeAddress(input: string): OriginPattern | undefined {
  const address = input.trim();
  if (!address) return undefined;
  return toOriginPattern(address.includes('://') ? address : `https://${address}`);
}

/** Shortens a pattern for display. Only the unusual scheme is worth mentioning. */
export const describeOrigin = (pattern: string): string =>
  pattern.replace(/^https:\/\//, '').replace(/\/\*$/, '');
